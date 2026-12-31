// Plays in a room and in VR in a real browser, with a stand-in for the headset (xr-stub.js). Needs Playwright on the machine (npm install -g playwright), and is skipped without it.
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { after, before, describe, test } from 'node:test';
import serve from '../tools/serve.mjs';

let chromium = null;
try { ({ chromium } = createRequire(`${execSync('npm root -g').toString().trim()}/`)('playwright')); } catch { /* skipped below */ }

describe('in a room and in a headset', { skip: !chromium && 'no Playwright here', timeout: 240000 }, () => {
  let server;
  let browser;
  const faults = [];

  /** Opens the game on the reef. */
  const open = async (options, ...scripts) => {
    const context = await browser.newContext({ viewport: { width: 480, height: 640 }, ...options });
    const page = await context.newPage();
    page.on('pageerror', (e) => faults.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') faults.push(m.text().slice(0, 600)); });
    for (const s of scripts) await page.addInitScript(s); // eslint-disable-line no-await-in-loop, no-restricted-syntax
    await page.goto(`http://localhost:${server.address().port}/?quality=low`);
    await page.waitForFunction(() => window.game?.g.ready);
    await page.evaluate(async () => { await window.game.g.ready; window.game.g.animal = 'loggerhead_sea_turtle'; await window.game.select('reef'); });
    return page;
  };

  /** Helpers that live in the page. */
  const helpers = () => {
    const { fake } = window;
    const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
    window.help = {
      wait,
      async enter(kind, from) {
        const { game } = window;
        document.querySelector(`${from} [data-xr=${kind}]`).click();
        for (let i = 0; i < 100 && !game.xr.on; i += 1) await wait(50); // eslint-disable-line no-await-in-loop
        if (!game.xr.on) throw new Error(`the button "${kind}" starts nothing`);
        fake.frames(2);
        await wait(20);
        fake.frames(2);
      },
      async settle() { fake.frames(2); await window.game.xr.warm; fake.frames(2); },
      /** Points at a button of the panels, looks at it and pulls the trigger. */
      async press(source, name) {
        const { xr } = window.game;
        const { boards } = xr.panel;
        const board = boards.find((b) => b.mesh.visible && b.buttons.some((o) => o.label === name));
        if (!board) throw new Error(`no button ${name} on the panels: ${boards.filter((b) => b.mesh.visible).flatMap((b) => b.buttons.map((o) => o.label)).join(', ')}`);
        const o = board.buttons.find((b) => b.label === name);
        const at = board.mesh.position.clone().set(((o.x + o.w / 2) / board.canvas.width - 0.5) * board.size[0], (0.5 - (o.y + o.h / 2) / board.canvas.height) * board.size[1], 0).applyMatrix4(board.mesh.matrix);
        const { head } = fake;
        const was = head.pitch;
        head.pitch = Math.atan2(at.y - head.at.y, Math.hypot(at.x - head.at.x, at.z - head.at.z));
        fake.aim(source, { x: 0.2, y: 1.2, z: 0.1 }, at);
        fake.frames(2);
        const [trigger] = source.gamepad.buttons;
        trigger.pressed = true;
        fake.frames(2);
        trigger.pressed = false;
        head.pitch = was;
        fake.aim(source, { x: 0.2, y: 1.2, z: 0.1 }, { x: 3, y: 4, z: -1 });
        await wait(30); // a dialog tells a moment later that it was closed
        fake.frames(2);
      },
      /** What reaches the game: the deeds, and how far the animal has come. */
      watch() {
        const { input, g } = window.game;
        const own = Object.getPrototypeOf(input).act;
        const told = [];
        input.act = (act, on) => { if (on) told.push(act); own.call(input, act, on); };
        const [x, z] = [g.player.x, g.player.z];
        return () => { delete input.act; return { told, far: Math.hypot(g.player.x - x, g.player.z - z) }; };
      },
      /** How much of what the eyes see is clear, and how much the eyes differ. */
      seen() {
        const { width, height, data } = fake.look();
        const half = width / 2;
        let [clear, solid, other] = [0, 0, 0];
        const tones = new Set();
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] === 0) clear += 1; else if (data[i + 3] > 250) solid += 1;
          tones.add((data[i] >> 4) * 256 + (data[i + 1] >> 4) * 16 + (data[i + 2] >> 4)); // eslint-disable-line no-bitwise
          if ((i / 4) % width < half && Math.abs(data[i] - data[i + half * 4]) > 12) other += 1;
        }
        const n = width * height;
        return { clear: clear / n, solid: solid / n, other: other / (n / 2), tones: tones.size, corner: data[3] };
      },
    };
  };

  before(async () => {
    server = await serve(0);
    browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  });
  after(async () => { await browser?.close(); server?.close(); });

  describe('with a headset', () => {
    let page;
    before(async () => { page = await open({}, { path: new URL('xr-stub.js', import.meta.url).pathname }, helpers); await page.evaluate(() => { window.fake.size = [160, 160]; }); });
    after(() => page?.context().close());

    test('a model of the land stands in the room, and the rest of the room stays clear', async () => {
      const r = await page.evaluate(async () => {
        const { fake, game: { xr, g, view }, help } = window;
        const shown = [...document.querySelectorAll('[data-xr]')].map((b) => !b.hidden);
        fake.head = { at: { x: 0, y: 1.6, z: 0 }, yaw: 0, pitch: -0.75 };
        fake.floor = { x: 0.1, y: 0.4, z: -1.5 }; // a low table
        const right = fake.source('right', { gamepad: fake.pad() });
        fake.aim(right, { x: 0.2, y: 1.2, z: -0.2 }, fake.floor);
        await help.enter('room', '#pick');
        const asked = fake.asked[0];
        const placing = [xr.placing, xr.mark.visible, xr.panel.open];
        right.gamepad.buttons[0].pressed = true;
        fake.frames(1);
        right.gamepad.buttons[0].pressed = false;
        fake.frames(1);
        const spot = xr.spot.toArray();
        await help.settle();
        xr.panel.hud.mesh.material.visible = false; // only the model counts here
        fake.frames(1);
        const seen = help.seen();
        xr.panel.hud.mesh.material.visible = true;
        const [x, z] = [g.player.x, g.player.z];
        const { scale } = xr;
        await xr.stop();
        return { shown, asked, placing, spot, seen, scale, middle: [xr.mid.x - x, xr.mid.z - z], left: Boolean(view.xr) };
      });
      assert.deepEqual(r.shown, [true, true, true, true, true, true], 'every button is offered');
      assert.equal(r.asked[0], 'immersive-ar');
      ['local-floor', 'hand-tracking', 'hit-test', 'dom-overlay'].forEach((f) => assert.ok(r.asked[1].optionalFeatures.includes(f), f));
      assert.equal(r.asked[1].requiredFeatures, undefined, 'nothing is demanded that a device may lack');
      assert.deepEqual(r.placing, [true, true, true], 'it waits for a place, shows a ring, and tells what to do');
      assert.deepEqual(r.spot, [0.1, 0.4, -1.5], 'the model stands where the floor was found');
      assert.ok(r.seen.clear > 0.4 && r.seen.corner === 0, `most of the room is seen: ${JSON.stringify(r.seen)}`);
      assert.ok(r.seen.solid > 0.08 && r.seen.tones > 25, `the model is there: ${JSON.stringify(r.seen)}`);
      assert.ok(Math.hypot(...r.middle) < 0.2, 'with the animal in its middle');
      assert.equal(r.left, false);
      assert.deepEqual(faults, []);
    });

    test('in VR each eye sees the world, and only the head tilts the view', async () => {
      const r = await page.evaluate(async () => {
        const { fake, game: { xr, g, view, follow }, help } = window;
        fake.sources = [];
        fake.head = { at: { x: 0, y: 1.6, z: 0 }, yaw: 0.3, pitch: 0 };
        await help.enter('vr', '#paused');
        await help.settle();
        follow.shake = 1; // the page would shake now
        g.player.pitch = 0.6;
        const { look } = view;
        view.look = (at) => { view.camera.lookAt(1, 2, 3); view.camera.position.x += 50; look.call(view, at); }; // and some animals lead the camera themselves
        fake.frames(3);
        delete view.look;
        const { x, z } = view.camera.quaternion;
        const far = Math.hypot(view.camera.position.x - g.player.x, view.camera.position.z - g.player.z);
        return { far, mode: fake.asked.at(-1)[0], seen: help.seen(), level: [x, z], scale: xr.scale, open: xr.panel.open, hud: xr.panel.hud.mesh.visible };
      });
      assert.equal(r.mode, 'immersive-vr');
      assert.equal(r.seen.clear, 0, 'nothing of the room is seen');
      assert.ok(r.seen.other > 0.02 && r.seen.tones > 40, `two eyes, two pictures: ${JSON.stringify(r.seen)}`);
      assert.ok(Math.hypot(...r.level) < 1e-6 && r.far < 10, `a level head has a level view: ${r.level}, ${r.far} m behind`);
      assert.deepEqual([r.open, r.hud], [false, true]);
      assert.deepEqual(faults, []);
    });

    test('controllers move the animal, act, buzz and turn in steps', async () => {
      const r = await page.evaluate(async () => {
        const { fake, game: { xr, g }, help } = window;
        const [left, right] = ['left', 'right'].map((h) => fake.source(h, { gamepad: fake.pad() }));
        fake.aim(right, { x: 0.2, y: 1.2, z: 0 }, { x: 3, y: 4, z: -1 });
        fake.aim(left, { x: -0.2, y: 1.2, z: 0 }, { x: -3, y: 4, z: -1 });
        fake.frames(2);
        let done = help.watch();
        fake.frames(20, 50);
        const still = done().far;
        done = help.watch();
        left.gamepad.axes[3] = -1;
        fake.frames(20, 50);
        left.gamepad.axes[3] = 0;
        const stick = done();
        const deeds = {};
        [['main', 0], ['second', 1], ['extra', 4]].forEach(([act, i]) => {
          done = help.watch();
          right.gamepad.buttons[i].pressed = true;
          fake.frames(3);
          right.gamepad.buttons[i].pressed = false;
          fake.frames(3);
          deeds[act] = done().told;
        });
        const { turn } = xr;
        right.gamepad.axes[2] = 1;
        fake.frames(20); // held for long it still turns only once
        right.gamepad.axes[2] = 0;
        fake.frames(3);
        fake.pulses = [];
        xr.buzz(60);
        const pulses = fake.pulses.length;
        right.gamepad.buttons[5].pressed = true;
        fake.frames(2);
        right.gamepad.buttons[5].pressed = false;
        const paused = g.mode;
        fake.frames(2);
        await help.press(right, 'Keep going');
        return { still, stick, deeds, step: xr.turn - turn, pulses, paused, then: g.mode };
      });
      assert.ok(r.still < 0.03, `it stays when nothing is touched: ${r.still} m`);
      assert.ok(r.stick.far > 0.2, `the stick moves it: ${r.stick.far} m`);
      assert.deepEqual(r.deeds, { main: ['main'], second: ['second'], extra: ['extra'] });
      assert.ok(Math.abs(r.step + Math.PI / 6) < 1e-6, `one step to the right: ${r.step}`);
      assert.equal(r.pulses, 2);
      assert.deepEqual([r.paused, r.then], ['paused', 'play']);
      assert.deepEqual(faults, []);
    });

    test('bare hands do the same', async () => {
      const r = await page.evaluate(async () => {
        const { fake, game: { xr, g }, help } = window;
        const flat = { x: 0, y: 0, z: 0, w: 1 };
        const pose = (at) => fake.pose(at);
        /** A hand with its fingers open; near: the finger whose tip meets the thumb. */
        const shape = (x, y, z, near) => ({ wrist: { x, y, z: z + 0.15 }, turn: flat, 'thumb-tip': { x, y, z }, 'index-finger-tip': { x: x + (near === 'index' ? 0.01 : 0.07), y, z }, 'middle-finger-tip': { x: x - (near === 'middle' ? 0.01 : 0.07), y, z } });
        const move = (source, s) => Object.entries(s).forEach(([n, at]) => { if (n !== 'turn') source.hand.get(n).pose = pose(at); }); // eslint-disable-line no-param-reassign
        fake.sources = [];
        const hands = Object.fromEntries(['left', 'right'].map((h) => [h, fake.source(h, { hand: fake.hand(shape(h === 'left' ? -0.3 : 0.3, 1.1, -0.35)) })]));
        ['left', 'right'].forEach((h) => fake.aim(hands[h], { x: 0, y: 1.1, z: 0 }, { x: h === 'left' ? -3 : 3, y: 4, z: -1 }));
        fake.frames(3);
        const out = { bare: xr.hands.bare };
        let done = help.watch();
        move(hands.left, shape(-0.3, 1.1, -0.35, 'index'));
        fake.frames(2);
        move(hands.left, shape(-0.3, 1.1, -0.47, 'index')); // drawn away to the front
        fake.frames(20, 50);
        out.stick = done();
        move(hands.left, shape(-0.3, 1.1, -0.35));
        fake.frames(3);
        [['right', 'index', 'main'], ['right', 'middle', 'second'], ['left', 'middle', 'extra']].forEach(([h, finger, act]) => {
          done = help.watch();
          const x = h === 'left' ? -0.3 : 0.3;
          move(hands[h], shape(x, 1.1, -0.35, finger));
          fake.frames(4);
          move(hands[h], shape(x, 1.1, -0.35));
          fake.frames(4);
          out[act] = done().told;
        });
        // the palm before the eyes: the joints say which way it faces, straight down when flat
        const up = shape(0.05, 1.5, -0.3);
        move(hands.right, up);
        const { at, yaw } = fake.head;
        hands.right.hand.get('wrist').pose = fake.pose({ x: at.x, y: at.y - 0.35, z: at.z - 0.15 }, { x: 0, y: 0, z: 1, w: 0 });
        out.palm = [];
        fake.frames(15);
        out.palm.push(g.mode, yaw);
        fake.frames(45);
        out.palm.push(g.mode);
        // a finger that goes through the panel
        move(hands.right, shape(0.3, 1.1, 0.2));
        fake.frames(3);
        const { menu } = xr.panel;
        const o = menu.buttons.find((b) => b.label === 'Keep going');
        [0.06, 0.03, 0.004, 0.06].forEach((off) => {
          const tip = menu.mesh.position.clone().set(((o.x + 20) / menu.canvas.width - 0.5) * menu.size[0], (0.5 - (o.y + o.h / 2) / menu.canvas.height) * menu.size[1], off).applyMatrix4(menu.mesh.matrix);
          if (menu.mesh.visible) hands.right.hand.get('index-finger-tip').pose = fake.pose(tip);
          fake.frames(1);
        });
        await help.wait(30);
        out.touched = g.mode;
        return out;
      });
      assert.equal(r.bare, true);
      assert.ok(r.stick.far > 0.2, `a pinch that is drawn away moves it: ${r.stick.far} m`);
      assert.deepEqual(r.stick.told, [], 'and does nothing else');
      assert.deepEqual([r.main, r.second, r.extra], [['main'], ['second'], ['extra']]);
      assert.equal(r.palm[0], 'play', 'a short look at the palm is no pause');
      assert.equal(r.palm[2], 'paused');
      assert.equal(r.touched, 'play', 'a finger presses the button it goes through');
      assert.deepEqual(faults, []);
    });

    test('simple pointers do for the most important things', async () => {
      const r = await page.evaluate(async () => {
        const { fake, game: { g }, help } = window;
        fake.sources = [];
        fake.frames(2);
        const out = {};
        // a pinch that the headset itself has seen: it comes with the press and goes with it
        const s = fake.source('right', { targetRayMode: 'transient-pointer' });
        fake.aim(s, { x: 0, y: 1.6, z: 0 }, { x: 3, y: 4, z: -1 });
        let done = help.watch();
        fake.session.tell('selectstart', s);
        fake.frames(3);
        fake.session.tell('selectend', s);
        fake.frames(3);
        out.short = done().told;
        fake.frames(20);
        done = help.watch();
        fake.session.tell('selectstart', s);
        fake.frames(2);
        s.gripSpace.pose = fake.pose({ x: 0.2, y: 1.2, z: -0.45 });
        fake.frames(20, 50);
        fake.session.tell('selectend', s);
        fake.frames(2);
        out.drag = done();
        // a look and one button
        const { yaw } = fake.head;
        const eye = fake.source('none', { targetRayMode: 'gaze', gripSpace: null });
        eye.targetRaySpace.pose = fake.pose(fake.head.at, fake.turn(yaw, 0.6));
        fake.frames(20);
        done = help.watch();
        fake.session.tell('selectstart', eye);
        fake.frames(28, 50);
        fake.session.tell('selectend', eye);
        fake.frames(2);
        out.gaze = done();
        out.mode = g.mode;
        fake.sources = [];
        fake.frames(2);
        return out;
      });
      assert.deepEqual(r.short, ['main']);
      assert.ok(r.drag.far > 0.2 && !r.drag.told.length, `drag: ${JSON.stringify(r.drag)}`);
      assert.ok(r.gaze.far > 0.2 && !r.gaze.told.length, `gaze: ${JSON.stringify(r.gaze)}`);
      assert.equal(r.mode, 'play');
      assert.deepEqual(faults, []);
    });

    test('a visitor without a body stands where the game leads its camera, and goes where it looks', async () => {
      const r = await page.evaluate(async () => {
        const { fake, game: { xr, g, view, input, follow }, help } = window;
        const { player, mode } = g;
        const { step } = xr;
        // as in free roam: no species, no body, and a camera that the game itself sets in every step
        const eye = { x: player.x, y: 4, z: player.z };
        let way = 1;
        let tilt = 0.3;
        g.player = { s: null, x: player.x, y: 0, z: player.z, yaw: 1, v: 0, size: 1, hearts: 3, food: 1, rest: 1, flash: 0, hero: { back: 6 } };
        g.mode = 'roam';
        let body = null; // an animal that the visitor follows
        xr.step = (dt) => {
          const look = input.read(dt);
          if (body) view.under = follow.update(dt, body, look, g.life);
          way += look.turn;
          tilt += look.tilt;
          eye.x += (Math.sin(way) * look.y - Math.cos(way) * look.x) * dt * 3;
          eye.z += (Math.cos(way) * look.y + Math.sin(way) * look.x) * dt * 3;
          const far = 12 + 2 * Math.hypot(eye.x - player.x, eye.z - player.z); // the middle of the life lies ahead, now nearer, now farther
          Object.assign(g.player, { x: eye.x + Math.sin(way) * far, z: eye.z + Math.cos(way) * far });
          if (!body) {
            view.camera.position.copy(eye);
            view.camera.lookAt(eye.x + Math.sin(way), eye.y - Math.tan(tilt), eye.z + Math.cos(way));
            view.under = false;
          }
          view.look(view.focus.set(eye.x, 0, eye.z));
          view.draw(dt);
        };
        fake.sources = [];
        const left = fake.source('left', { gamepad: fake.pad() });
        fake.aim(left, { x: -0.2, y: 1.2, z: 0 }, { x: -3, y: 4, z: -1 });
        /** Pushes the stick to the front for half a second. Returns how far off its way was from where the head looks. */
        const walk = () => {
          fake.frames(4);
          const from = { ...eye, mid: xr.mid.clone() };
          left.gamepad.axes[3] = -1;
          fake.frames(10, 50);
          left.gamepad.axes[3] = 0;
          fake.frames(1);
          const c = view.camera;
          const front = c.getWorldDirection(c.position.clone());
          const [x, z] = [eye.x - from.x, eye.z - from.z];
          const slid = Math.hypot(xr.mid.x - from.mid.x - x, xr.mid.z - from.mid.z - z);
          return { slid, far: Math.hypot(x, z), off: Math.abs(x * front.z - z * front.x) / Math.hypot(x, z) / Math.hypot(front.x, front.z), ahead: x * front.x + z * front.z > 0 };
        };
        const out = {};
        fake.head = { at: { x: 0.2, y: 1.7, z: 0.1 }, yaw: 0.9, pitch: 0 }; // the wearer has turned and leans
        out.vr = walk();
        const gap = (at) => Math.hypot(view.camera.position.x - at.x, view.camera.position.y - at.y, view.camera.position.z - at.z);
        /** How far the eye wanders off while the game rests and the head only keeps its lean. */
        const rest = () => {
          const before = view.camera.position.clone();
          g.mode = 'paused';
          fake.frames(6);
          g.mode = 'roam';
          return gap(before);
        };
        out.stands = gap(eye);
        out.drift = rest();
        out.seen = help.seen();
        body = { x: eye.x + 20, y: 3, z: eye.z, yaw: 2, v: 0, hero: { back: 3, up: 1, look: 0.3, gap: 0.2 } };
        fake.frames(4, 50);
        out.follows = gap(body);
        out.still = rest();
        body = null;
        fake.frames(2, 50);
        out.back = gap(eye);
        // the same round a model
        xr.inside = false;
        Object.assign(xr, { home: null, placed: true });
        xr.rim.group.visible = true;
        fake.head.pitch = -0.7;
        fake.frames(3);
        out.room = walk();
        out.finite = [...xr.mid.toArray(), xr.scale, ...view.camera.position.toArray()].every(Number.isFinite);
        xr.inside = true;
        xr.rim.group.visible = false;
        Object.assign(xr, { step, home: null, scale: 1 });
        Object.assign(g, { player, mode });
        fake.sources = [];
        fake.head = { at: { x: 0, y: 1.6, z: 0 }, yaw: 0.3, pitch: 0 };
        fake.frames(20, 50); // until the panel is before the eyes again
        return out;
      });
      assert.ok(r.vr.far > 0.5 && r.vr.ahead && r.vr.off < 0.05, `VR: ${JSON.stringify(r.vr)}`);
      assert.ok(r.stands < 0.5, `it stands where the game has put it, and leans: ${r.stands} m`);
      assert.ok(r.drift < 1e-6, `it stays there on pause: ${r.drift} m`);
      assert.ok(r.follows < 5 && r.still < 0.01 && r.back < 0.5, `it follows an animal, on pause as well, and goes on alone: ${JSON.stringify(r)}`);
      assert.ok(r.seen.clear === 0 && r.seen.tones > 20, JSON.stringify(r.seen));
      assert.ok(r.finite && r.room.far > 0.5 && r.room.ahead && r.room.off < 0.05 && r.room.slid < 0.1, `room: ${JSON.stringify(r)}`);
      assert.deepEqual(faults, []);
    });

    test('pause, another animal, another start, and out: all of it on the panel', async () => {
      const r = await page.evaluate(async () => {
        const { fake, game: { xr, g, view, input, follow }, help } = window;
        const right = fake.source('right', { gamepad: fake.pad() });
        const modes = [];
        const note = () => modes.push([g.mode, xr.on]);
        fake.frames(2);
        await help.press(right, 'Stop'); note();
        await help.press(right, 'Back to the map'); note();
        const cards = xr.panel.menu.buttons.length;
        await help.press(right, 'Coral Reef');
        for (let i = 0; i < 100 && !(g.mode === 'select' && g.life); i += 1) { await help.wait(200); fake.frames(1); } // eslint-disable-line no-await-in-loop
        fake.frames(2); note();
        const other = xr.panel.menu.buttons.find((b) => /octopus/i.test(b.label)).label;
        await help.press(right, other);
        for (let i = 0; i < 50 && !g.life; i += 1) { await help.wait(200); fake.frames(1); } // eslint-disable-line no-await-in-loop
        fake.frames(2);
        await help.press(right, 'Start');
        await help.settle(); note();
        const hero = g.player.id ?? g.animal;
        await help.press(right, 'Stop');
        const scene = view.scene.children.length;
        await help.press(right, 'Leave VR');
        await help.wait(50);
        note();
        return {
          modes, cards, other, hero, left: [Boolean(view.xr), xr.session, Object.hasOwn(input, 'read'), Object.hasOwn(follow, 'update'), document.body.className.includes('room'), view.renderer.xr.isPresenting], paused: document.getElementById('paused').open, buttons: [...document.querySelectorAll('#paused [data-xr]')].map((b) => b.hidden), taken: scene - view.scene.children.length, clear: view.renderer.getClearAlpha(),
        };
      });
      assert.deepEqual(r.modes, [['paused', true], ['map', true], ['select', true], ['play', true], ['paused', false]]);
      assert.ok(r.cards > 8, 'every place is on the panel');
      assert.match(r.hero, /octopus/);
      assert.deepEqual(r.left, [false, null, false, false, false, false], 'nothing of it is left behind');
      assert.equal(r.taken, 3);
      assert.deepEqual([r.paused, r.clear], [true, 1]);
      assert.deepEqual(r.buttons, [false, false], 'and one can go back in');
      assert.deepEqual(faults, []);
    });
  });

  test('when something else than WebGL draws, the game opens again with WebGL and asks for one more tap', async () => {
    const page = await open({}, { path: new URL('xr-stub.js', import.meta.url).pathname });
    await page.evaluate(() => {
      Object.defineProperty(window.game.view.renderer, 'isWebGLRenderer', { value: false });
      document.querySelector('#pick [data-xr=vr]').click();
    });
    await page.waitForURL(/gpu=webgl/);
    await page.waitForFunction(() => window.game?.g.ready && /^Ready/.test(document.activeElement.textContent));
    const r = await page.evaluate(() => ({ asked: window.fake.asked.length, url: window.location.search, button: document.activeElement.textContent, all: [...document.querySelectorAll('[data-xr]')].filter((b) => /Ready/.test(b.textContent)).length }));
    assert.deepEqual(r, { asked: 0, url: '?quality=low&gpu=webgl&xr=vr', button: 'Ready. Play in VR', all: 1 });
    await page.click('#title [data-xr=vr]');
    await page.waitForFunction(() => window.fake.asked.length === 1);
    assert.deepEqual(faults, []);
    await page.context().close();
  });

  test('every dot on the map stands where the map was told to draw it', async () => {
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await page.goto(`http://localhost:${server.address().port}/?quality=low`);
    await page.waitForFunction(() => window.game?.g.ready);
    const off = await page.evaluate(async () => {
      await window.game.g.ready;
      document.getElementById('play').click();
      await new Promise((done) => { setTimeout(done, 600); });
      const { left } = document.querySelector('#chart svg').getBoundingClientRect();
      return [...document.querySelectorAll('#chart circle')].map((c) => { const r = c.getBoundingClientRect(); return Math.abs(r.left + r.width / 2 - left - c.getAttribute('cx')); });
    });
    await page.close();
    assert.ok(off.length > 11, `${off.length} dots`);
    assert.ok(Math.max(...off) < 1, `a dot stands ${Math.max(...off).toFixed(0)} pixels away from its place`);
  });

  test('the first screen of a phone is short: ways to play in two rows, things to read in one line, nothing cut off', async () => {
    const page = await open({ hasTouch: true, isMobile: true }, { path: new URL('xr-stub.js', import.meta.url).pathname });
    const look = () => page.evaluate(() => {
      const title = document.getElementById('title');
      document.body.dataset.view = 'title';
      const all = [...title.querySelectorAll('button')].filter((b) => b.checkVisibility()).map((b) => ({ id: b.id || b.dataset.xr, r: b.getBoundingClientRect() }));
      return { ids: all.map((b) => b.id).join(' '), rows: new Set(all.map((b) => Math.round(b.r.y + b.r.height / 2))).size, low: Math.max(...all.map((b) => b.r.bottom)) - window.innerHeight, wide: Math.max(...all.map((b) => b.r.right)) - window.innerWidth, small: Math.min(...all.map((b) => b.r.height)), spare: title.clientHeight - title.scrollHeight };
    });
    for (const [width, height, rows] of [[320, 568, 3], [360, 640, 3], [412, 915, 3], [740, 360, 2], [844, 340, 2]]) { // eslint-disable-line no-restricted-syntax
      await page.setViewportSize({ width, height }); // eslint-disable-line no-await-in-loop
      const r = await look(); // eslint-disable-line no-await-in-loop
      const at = `${width} x ${height}: ${JSON.stringify(r)}`;
      assert.equal(r.ids, 'play openRoam room openGuide openSchool openAbout', at);
      assert.ok(r.rows === rows && r.low <= 0 && r.wide <= 0 && r.spare >= 0 && r.small >= 44, at);
    }
    // the button that waits for a second tap is never hidden
    await page.evaluate(() => document.querySelector('#title [data-xr=vr]').classList.add('ready'));
    assert.match((await look()).ids, / vr /);
    assert.deepEqual(faults, []);
    await page.context().close();
  });

  test('without WebXR a phone shows its camera behind the model, and lets go of it at the end', async () => {
    const page = await open({ hasTouch: true, isMobile: true }, () => { Object.defineProperty(navigator, 'xr', { value: undefined }); });
    const shown = await page.evaluate(() => [...document.querySelectorAll('#pick [data-xr]')].map((b) => [b.dataset.xr, b.hidden]));
    assert.deepEqual(shown, [['room', false], ['vr', true]], 'a room is offered, VR is not');
    await page.tap('#pick [data-xr=room]');
    assert.match(await page.textContent('#camera'), /not recorded and not sent/);
    assert.equal(await page.evaluate(() => document.querySelectorAll('video').length), 0, 'the camera waits for a tap');
    await page.tap('#cameraGo');
    await page.waitForFunction(() => window.game.xr.placed && !window.game.xr.warm);
    const r = await page.evaluate(async () => {
      const { game: { xr, view, g } } = window;
      const film = document.querySelector('video.film');
      window.film = film.srcObject;
      window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 10, beta: 40, gamma: 0 }));
      let data;
      let high;
      const { tick } = xr;
      await new Promise((done) => {
        let n = 0;
        xr.tick = (now) => { // the canvas can only be read right after it was drawn
          tick.call(xr, now);
          n += 1;
          if (n < 4) return;
          const gl = view.renderer.getContext();
          high = view.ph;
          data = new Uint8Array(view.pw * view.ph * 4);
          gl.readPixels(0, 0, view.pw, view.ph, gl.RGBA, gl.UNSIGNED_BYTE, data);
          done();
        };
      });
      delete xr.tick;
      let [clear, solid] = [0, 0];
      for (let i = 3; i < data.length; i += 4) if (data[i] === 0) clear += 1; else if (data[i] > 250) solid += 1;
      return { clear: clear / (data.length / 4), solid: solid / (data.length / 4), high, live: window.film.active, sound: window.film.getAudioTracks().length, mode: g.mode, kind: xr.kind };
    });
    assert.deepEqual([r.kind, r.mode, r.live, r.sound], ['camera', 'play', true, 0]);
    assert.ok(r.clear > 0.3 && r.solid > 0.05, `the camera shows round the model: ${JSON.stringify(r)}`);
    await page.evaluate(() => window.game.xr.stop());
    assert.deepEqual(await page.evaluate(() => [window.game.xr.on, window.film.active, document.querySelectorAll('video').length, window.game.g.mode]), [false, false, 0, 'paused']);
    await page.context().close();
    assert.deepEqual(faults, []);
  });
});
