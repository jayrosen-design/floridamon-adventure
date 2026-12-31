// The panels of a headset, where the page cannot be seen. They hold no truth of their own: words, pictures and buttons are read from the page, and a press here is a press there.
import * as THREE from 'three';
import { $ } from './dom.js';
import { around, clamp } from './util.js';
import { heading } from './xr_look.js';

const UP = new THREE.Vector3(0, 1, 0);
const [INK, PAPER, MIST, SUN, RED, TEAL] = ['#10302e', '#f6faf7', '#cbdbd4', '#ffce3a', '#c92c47', '#0f4c52'];
const SIGN = '"National Park", sans-serif';
const TEXT = 'Atkinson, sans-serif';
const [inverse, m] = [new THREE.Matrix4(), new THREE.Matrix4()];
const v = new THREE.Vector3();
const words = (id) => $(id).textContent;

/** A flat sheet that is painted like a picture and hangs in the room. */
class Board {
  constructor(w, h, wide, order = 100) {
    this.canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
    this.ink = this.canvas.getContext('2d');
    this.map = new THREE.CanvasTexture(this.canvas);
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.map.anisotropy = 4;
    this.size = [wide, (wide * h) / w];
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(...this.size), new THREE.MeshBasicMaterial({ map: this.map, transparent: true, depthTest: false, depthWrite: false }));
    Object.assign(this.mesh, { renderOrder: order, visible: false });
    this.buttons = [];
  }

  /** Paints again only when something has changed. */
  paint(key, draw) {
    if (this.key === key) return;
    this.key = key;
    this.buttons = [];
    this.ink.clearRect(0, 0, this.canvas.width, this.canvas.height);
    draw(this);
    this.map.needsUpdate = true;
  }

  /** Hangs it up so that it faces somebody. */
  hang(at, eye) {
    this.mesh.position.copy(at);
    this.mesh.quaternion.setFromRotationMatrix(m.lookAt(eye, at, UP));
    this.mesh.updateMatrix();
  }

  /** The place on the sheet for a point in the room, and how far in front of it that is. */
  on(at) {
    v.copy(at).applyMatrix4(inverse.copy(this.mesh.matrix).invert());
    const [x, y] = [(v.x / this.size[0] + 0.5) * this.canvas.width, (0.5 - v.y / this.size[1]) * this.canvas.height];
    return x < 0 || y < 0 || x > this.canvas.width || y > this.canvas.height ? null : { x, y, off: v.z, board: this, button: this.buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) };
  }

  box(x, y, w, h, r, fill, line = INK) {
    const { ink } = this;
    ink.beginPath();
    ink.roundRect(x, y, w, h, r);
    ink.fillStyle = fill;
    ink.fill();
    if (line) { ink.strokeStyle = line; ink.lineWidth = 5; ink.stroke(); }
  }

  /** Words on as many lines as they need. Returns where the next line would begin. */
  say(text, x, y, wide, { font, color = INK, high, align = 'left', most = 9 }) {
    const { ink } = this;
    Object.assign(ink, { font, fillStyle: color, textAlign: align, textBaseline: 'top' });
    const lines = [''];
    text.split(/\s+/).forEach((w) => { const next = `${lines.at(-1)} ${w}`.trim(); if (ink.measureText(next).width > wide && lines.at(-1)) lines.push(w); else lines[lines.length - 1] = next; });
    if (lines.length > most) { lines.length = most; lines[most - 1] += '…'; }
    lines.forEach((line, i) => ink.fillText(line, x, y + i * high));
    return y + lines.length * high;
  }

  button(x, y, w, h, { label, big = false, off = false, small = '', ...act }, lit) {
    this.box(x, y, w, h, Math.min(h / 2, 40), off ? '#cfd8c4' : lit ? '#ffffff' : big ? SUN : PAPER, lit ? RED : INK); // eslint-disable-line no-nested-ternary
    const high = big ? 44 : 36;
    this.say(label, x + w / 2, y + (h - high) / 2 + (small ? 12 : 2), w - 20, { font: `${big ? 800 : 700} ${big ? 42 : 34}px ${SIGN}`, high, align: 'center', most: 1 });
    if (small) this.say(small, x + w / 2, y + 9, w, { font: `400 22px ${TEXT}`, high: 24, align: 'center', color: TEAL, most: 1 });
    this.buttons.push({ x, y, w, h, label, ...act });
  }
}

export default class Panel {
  constructor(xr) {
    this.xr = xr;
    this.menu = new Board(1200, 900, 1.0);
    this.hud = new Board(1024, 420, 0.6);
    this.pins = Object.fromEntries([['mark', 0], ['danger', 1], ['eye', 2]].map(([id, i]) => [id, new Board(200, 200, 1, 80 + i)]));
    this.boards = [this.menu, this.hud];
    [...this.boards, ...Object.values(this.pins)].forEach((b) => xr.group.add(b.mesh));
  }

  begin() {
    const { ui } = this.xr;
    this.way = null;
    const own = Object.getPrototypeOf(ui);
    ui.mark = (id, at, label) => { this.pins[id].at = at; this.pins[id].label = label; }; // the pins of the page hang in the world here
    ui.cheer = (text) => { this.cheer = { text, until: performance.now() + 2600 }; own.cheer.call(ui, text); };
  }

  end() {
    const { ui } = this.xr;
    delete ui.mark;
    delete ui.cheer;
    [...this.boards, ...Object.values(this.pins)].forEach((b) => { b.mesh.visible = false; b.at = null; });
  }

  get open() { return this.menu.mesh.visible; }

  /** What a pointer meets first. The small panel only listens to somebody who also looks at it, because hands that play often point there. */
  under(ray) {
    const hits = this.boards.filter((b) => b.mesh.visible && (b !== this.hud || this.looked)).map((b) => {
      const n = new THREE.Vector3(0, 0, 1).applyQuaternion(b.mesh.quaternion);
      const far = v.copy(b.mesh.position).sub(ray.from).dot(n) / ray.way.dot(n);
      const at = ray.from.clone().addScaledVector(ray.way, far);
      return far > 0 && ray.way.dot(n) < 0 ? { ...b.on(at), at, far } : null;
    }).filter((h) => h?.board).sort((a, b) => a.far - b.far);
    if (hits[0]?.button) this.lit = hits[0].button.label;
    return hits[0] ?? null;
  }

  /** The panel that a finger is near to, and the button there. */
  near(tip, close) { return this.boards.filter((b) => b.mesh.visible).map((b) => b.on(tip)).find((h) => h && Math.abs(h.off) < close) ?? null; }

  press(button, on) {
    if (button.act) this.xr.input.act(button.act, on); else if (on) button.run();
  }

  // ---- in every frame, after the hands have been read ----
  show() {
    const { xr, menu, hud } = this;
    const { head, g } = xr;
    const lit = this.lit ?? '';
    this.lit = null;
    const page = this.page();
    const eye = head.position;
    if (page) {
      // it opens before the eyes and then stays where it is, until somebody has turned away from it
      const off = menu.mesh.visible ? Math.abs(around(Math.atan2(menu.mesh.position.x - eye.x, menu.mesh.position.z - eye.z), heading(head.quaternion))) : 9;
      this.away = off > 1 || menu.mesh.position.distanceTo(eye) > 2.4 ? (this.away ?? 0) + xr.dt : 0;
      if (off === 9 || this.away > 1) { const a = heading(head.quaternion); menu.hang(new THREE.Vector3(eye.x + Math.sin(a) * 1.15, Math.max(eye.y - 0.1, xr.floor + 0.6), eye.z + Math.cos(a) * 1.15), eye); this.away = 0; }
      const { title, lines = [], cards = [], buttons } = page;
      menu.paint(JSON.stringify([title, lines, cards.map((c) => [c.label, c.on, c.picture.complete]), buttons, lit]), (b) => this.sheet(b, page, lit));
    }
    menu.mesh.visible = Boolean(page);
    hud.mesh.visible = !page && xr.live;
    if (hud.mesh.visible) this.small(lit);
    const seen = hud.mesh.visible && !xr.warm;
    Object.entries(this.pins).forEach(([id, b]) => this.pin(id, b, seen));
  }

  /** The words and buttons that belong to what the page shows now. */
  page() {
    const { xr } = this;
    const { g } = xr;
    const press = (id, more) => { const e = typeof id === 'string' ? $(id) : id; return { label: e.textContent.trim(), run: () => e.click(), ...more }; };
    const leave = press('xrLeave');
    if (xr.placing) return { title: 'Where should the model stand?', lines: ['Point at the floor or at a table. Then pull the trigger, or pinch.', 'Pick a clear spot with room to walk round it.'], buttons: [{ label: 'Here in front of me', big: true, run: () => { xr.spotted = null; xr.put(); } }, leave] };
    if ($('day').open) return { title: words('dayTitle'), lines: [words('dayLine'), `${words('factTitle')}. ${words('factText')}`], buttons: [press('nextDay', { big: true }), press('dayQuit'), leave] };
    if ($('lost').open) return { title: words('lostTitle'), lines: [words('lostLine'), `${words('lostFact')}. ${words('lostText')}`], buttons: [press('again', { big: true }), press('lostQuit'), leave] };
    if ($('paused').open) return { title: 'Paused', buttons: [...$('paused').querySelectorAll('.column button')].filter((b) => !b.hidden && !b.dataset.xr && b.id !== 'pausedGuide').map((b) => press(b, { big: b.id === 'resume' })) };
    if (g.mode === 'title') return { title: $('title').querySelector('h1').textContent, buttons: [press('play', { big: true }), leave] };
    if (g.mode === 'map') return { title: words('mapTitle'), cards: [...$('places').querySelectorAll('.place')].map((e) => ({ label: e.querySelector('b').textContent, picture: e.querySelector('img'), run: () => e.click() })), buttons: [leave] };
    if (g.mode === 'select') {
      const cards = [...$('animals').querySelectorAll('.animal')].map((e) => { const input = e.querySelector('input'); return { label: e.querySelector('b').textContent, picture: e.querySelector('img'), on: input.checked, run: () => input.click() }; });
      return { title: words('selectPlace'), lines: [g.life ? words('selectLives') : `${words('loadText')} …`], cards, buttons: [...[...$('pick').children].filter((b) => b.matches('button:not([data-xr], .nerve)')).reverse().map((b) => press(b, { big: b.id === 'go', off: !g.life })), press('selectBack', { label: 'Back' }), leave] };
    }
    return xr.warm ? { title: 'Getting ready …', buttons: [leave] } : null;
  }

  sheet(b, { title, lines = [], cards = [], buttons }, lit) {
    b.box(6, 6, 1188, 888, 44, PAPER);
    let y = b.say(title, 60, 48, 1080, { font: `800 66px ${SIGN}`, high: 70, most: 2 }) + 12;
    lines.forEach((l) => { y = b.say(l, 60, y, 1080, { font: `400 36px ${TEXT}`, high: 46, most: cards.length ? 3 : 7 }) + 16; });
    const row = cards.length > 5 ? Math.ceil(cards.length / (cards.length > 8 ? 3 : 2)) : cards.length;
    const rows = Math.ceil(cards.length / Math.max(row, 1));
    const foot = 100;
    const lots = buttons.length > 4; // the pause card: two columns
    if (cards.length) {
      const [w, h] = [1080 / row, (900 - y - foot - 40) / rows];
      cards.forEach((c, i) => {
        const [x, top] = [60 + (i % row) * w, y + Math.floor(i / row) * h];
        b.box(x + 6, top + 4, w - 12, h - 12, 22, c.on ? SUN : lit === c.label ? '#ffffff' : '#e6efeb', lit === c.label ? RED : INK); // eslint-disable-line no-nested-ternary
        const { naturalWidth: pw, naturalHeight: ph, complete } = c.picture;
        const names = w < 300 ? 2 : 1; // lines for a name
        const k = Math.min((w - 36) / (pw || 1), (h - 44 - names * 30) / (ph || 1));
        if (complete && pw) b.ink.drawImage(c.picture, x + (w - pw * k) / 2, top + 12, pw * k, ph * k);
        b.say(c.label, x + w / 2, top + h - 26 - names * 30, w - 24, { font: `700 ${w < 300 ? 27 : 32}px ${SIGN}`, high: 30, align: 'center', most: names });
        b.buttons.push({ x: x + 6, y: top + 4, w: w - 12, h: h - 12, label: c.label, run: c.run });
      });
    }
    const [each, high] = lots ? [530, 96] : [1080 / buttons.length, foot];
    buttons.forEach((o, i) => b.button(60 + (lots ? (i % 2) * 550 : i * each) + (lots ? 0 : 8), lots ? y + 20 + Math.floor(i / 2) * 118 : 900 - foot - 36, each - (lots ? 0 : 16), high, o, lit === o.label));
  }

  /** The small panel while playing: low in front of the eyes, or like a sign at the edge of the model. */
  small(lit) {
    const { xr, hud } = this;
    const { head, g: { player: p }, dt } = xr;
    const eye = head.position;
    const looks = heading(head.quaternion);
    if (xr.inside) {
      this.way ??= looks;
      if (Math.abs(around(this.way, looks)) > 0.5) this.turns = true;
      if (this.turns) { this.way += around(this.way, looks) * (1 - Math.exp(-dt * 4)); if (Math.abs(around(this.way, looks)) < 0.05) this.turns = false; }
      hud.hang(new THREE.Vector3(eye.x + Math.sin(this.way) * 0.68, eye.y - 0.6, eye.z + Math.cos(this.way) * 0.68), eye);
    } else {
      const a = Math.atan2(eye.x - xr.spot.x, eye.z - xr.spot.z);
      this.way ??= a;
      this.way += around(this.way, a) * (1 - Math.exp(-dt * 3));
      const r = xr.base * xr.size + 0.12;
      hud.hang(new THREE.Vector3(xr.spot.x + Math.sin(this.way) * r, xr.spot.y + 0.16, xr.spot.z + Math.cos(this.way) * r), eye);
    }
    this.looked = v.copy(hud.mesh.position).sub(eye).normalize().dot(new THREE.Vector3(0, 0, -1).applyQuaternion(head.quaternion)) > 0.86;
    const { mark } = this.pins;
    // which way the goal lies, in sixteen steps
    const to = mark.at ? Math.round((around(Math.atan2(mark.at.x - xr.view.camera.position.x, mark.at.z - xr.view.camera.position.z), looks + xr.turn) / Math.PI) * 8) : null;
    const [hint, bad] = [$('hint').classList.contains('show') ? words('hint') : '', $('hint').classList.contains('bad')];
    const cheer = this.cheer?.until > performance.now() ? this.cheer.text : '';
    const find = $('find').classList.contains('show') ? `${words('findName')}. ${words('findLine')}` : '';
    const danger = Boolean(this.pins.danger.at);
    const act = (id) => { const e = $(id); return { act: id, label: e.textContent.trim(), off: e.classList.contains('off'), want: e.classList.contains('want'), gone: e.hidden }; };
    const now = { body: p.s !== null, hearts: p.hearts, food: Math.round(p.food * 40) / 40, rest: Math.round((p.breath ?? p.rest) * 40) / 40, seen: words('seenText'), goal: words('goalText'), count: words('goalCount'), far: mark.at ? mark.label : '', to, time: words('time'), sky: words('sky'), say: hint || cheer || find, bad: hint && bad, danger, acts: ['extra', 'second', 'main'].map(act), bare: xr.hands.bare, lit, face: $('face').complete };
    hud.paint(JSON.stringify(now), (b) => this.sign(b, now));
  }

  sign(b, n) {
    if (n.say) { b.box(6, 6, 1012, 96, 40, n.bad ? RED : INK, n.bad ? '#ffffff' : MIST); b.say(n.say, 512, 16, 960, { font: `700 ${n.say.length > 64 ? 30 : 38}px ${TEXT}`, high: n.say.length > 64 ? 36 : 40, align: 'center', color: '#ffffff', most: 2 }); }
    b.box(6, 112, 1012, 302, 40, n.danger ? '#ffe3e6' : PAPER, n.danger ? RED : INK);
    b.say(`${n.time}  ${n.sky}`, 990, 134, 380, { font: `700 30px ${TEXT}`, high: 34, align: 'right', most: 1 });
    if (n.body) this.self(b, n); else if (!n.acts[0].gone) b.say(n.acts[0].label, 40, 190, 760, { font: `800 42px ${SIGN}`, high: 44, most: 2 }); // for a visitor: which animal can be followed
    const keys = n.bare ? ['Left, middle finger', 'Right, middle finger', 'Right pinch'] : ['A or X', 'Grip', 'Trigger'];
    n.acts.forEach((a, i) => { if (!a.gone) b.button(26 + i * 246, 318, 234, 82, { act: a.act, label: a.label, small: keys[i], off: a.off, big: a.want || i === 2 }, n.lit === a.label); });
    b.button(26 + 3 * 246, 318, 234, 82, { label: 'Stop', small: n.bare ? 'Show your palm' : 'B or Y', run: () => this.xr.pause() }, n.lit === 'Stop');
  }

  /** How the animal is, and what it wants. */
  self(b, n) { // eslint-disable-line class-methods-use-this
    const { ink } = b;
    // food and rest as rings round the face, as on the page
    const ring = (r, wide, share, color) => { [[1, MIST], [share, color]].forEach(([k, c]) => { ink.beginPath(); ink.arc(104, 208, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(k)); ink.lineWidth = wide; ink.strokeStyle = c; ink.stroke(); }); };
    ring(76, 15, n.food, n.food < 0.2 ? RED : '#2d8a4e');
    ring(61, 7, n.rest, '#2f7fb0');
    if (n.face) ink.drawImage($('face'), 60, 164, 88, 88);
    const heart = new Path2D('M12 20.5S3.2 15 3.2 8.9A4.6 4.6 0 0 1 12 7.2a4.6 4.6 0 0 1 8.8 1.7C20.8 15 12 20.5 12 20.5z');
    [1, 2, 3].forEach((i) => { ink.save(); ink.translate(148 + i * 50, 126); ink.scale(2, 2); ink.fillStyle = n.hearts >= i ? RED : MIST; ink.fill(heart); ink.restore(); });
    b.say(n.danger ? 'Danger!' : n.seen, 370, 134, 260, { font: `700 32px ${TEXT}`, high: 34, color: n.danger ? RED : TEAL, most: 1 });
    const next = b.say(n.goal, 204, 188, n.to === null ? 780 : 640, { font: `800 42px ${SIGN}`, high: 44, most: 2 });
    b.say(n.count, 204, next + 2, 600, { font: `400 30px ${TEXT}`, high: 32 });
    if (n.to !== null) {
      ink.save();
      ink.translate(920, 212);
      ink.rotate((n.to / 8) * Math.PI);
      ink.beginPath();
      [[0, -36], [28, 26], [0, 12], [-28, 26]].forEach(([x, y]) => ink.lineTo(x, y));
      ink.closePath();
      Object.assign(ink, { fillStyle: SUN, strokeStyle: INK, lineWidth: 5 });
      ink.stroke();
      ink.fill();
      ink.restore();
      b.say(n.far ?? '', 920, 254, 170, { font: `700 26px ${TEXT}`, high: 28, align: 'center' });
    }
  }

  /** The goal, a hunter, or an eye that searches: they hang in the world and always look as large. */
  pin(id, b, on) {
    b.mesh.visible = Boolean(on && b.at);
    if (!b.mesh.visible) return;
    const eye = this.xr.head.position;
    const at = v.copy(b.at).applyMatrix4(inverse.copy(this.xr.group.matrix).invert()).clone();
    const far = at.distanceTo(eye);
    b.hang(at, eye);
    b.mesh.scale.setScalar(clamp(far * 0.09, 0.03, 40));
    b.paint(id === 'mark' ? b.label : id, () => {
      const { ink } = b;
      if (id === 'mark') { b.box(62, 20, 76, 76, [38, 38, 38, 8], SUN); b.say(b.label ?? '', 100, 116, 190, { font: `800 42px ${SIGN}`, high: 44, align: 'center', color: '#ffffff' }); return; }
      ink.beginPath();
      ink.arc(100, 60, 44, 0, 6.3);
      Object.assign(ink, { fillStyle: RED, strokeStyle: '#ffffff', lineWidth: 6 });
      ink.fill();
      ink.stroke();
      b.say(id === 'danger' ? '!' : '?', 100, 24, 80, { font: `800 72px ${SIGN}`, high: 70, align: 'center', color: '#ffffff' });
    });
  }
}
