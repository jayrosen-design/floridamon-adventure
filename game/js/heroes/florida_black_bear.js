// The Florida black bear finds its food by smell, climbs trunks like a ladder, and leads two cubs through the day. A mother: in late May her cubs are four months old.
// p.larder, p.nose: bear_nose.js. p.cubs, p.sent, p.male: bear_family.js. p.tree, p.up, p.side: the trunk it holds, how far up and on which side; p.perch is set while it is up there.
// p.find: the food before its nose. p.trunk: the trunk it could climb. p.hive, p.rub, p.trash, p.bedding, p.truck: the other things of the day, drawn by bear_things.js. p.sting: how angry bees or wasps are, 1 is too much.
import { Ride } from '../props.js';
import { around, clamp, damp, smooth, turnTo } from '../util.js';
import { bark, cling, crawl, leave, mount, trunks } from './bear_climb.js';
import { call, gather, litter, visit } from './bear_family.js';
import { SCENTS, sniff, stock } from './bear_nose.js';
import Scene from './bear_things.js';
import { bed, eat } from './goals.js';

const DEEP = -0.5; // here it has to swim
const RUSH = 7.5; // m/s, for a moment
const [UP, DOWN] = [1.2, 1.0]; // m/s on a trunk
const MOUTH = 0.75; // m from the middle of its body to its mouth on a trunk
const LASTS = { meal: 1.5, scoop: 1.5, stand: 2.8, rub: 3.6, rake: 2.2, nurse: 30 }; // seconds
const ROAD = { pineland: [[138.5, -256], [143.6, -230.9], [149.7, -217.9], [157.9, -201.9], [171.2, -181.4], [189, -161.1], [208.4, -143.4], [227, -124.9], [246.5, -107.5], [256, -100]] }; // the sand road through the forest, where the laser survey shows it
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const near = (p, far) => p.cubs.length && p.cubs.every((c) => !c.tree && !c.lure && flat(c, p) < far);
const shade = (p, { x, z, h } = p) => (p.life.climate?.at(x, h, z, p.hero.look).shade ?? 1) > 0.45;
const soft = (p) => p.h > 0.05 && (p.life.land.coverAt(p.x, p.z, 0) > 0.42 || (p.shelter?.d ?? 9) < 2.4); // a thicket, or the foot of a big tree

// ---- what lies before it ----
function sense(p) {
  p.peer = (p.peer ?? 0) - 1; // steps until it looks round again
  if (p.peer <= 0) { p.peer = 5; p.shelter = trunks(p.life, p.x, p.z, 4)[0] ?? null; }
  const { shelter: t } = p;
  p.trunk = !p.perch && t && flat(t, p) - t.r < 1.15 && Math.abs(around(p.yaw, Math.atan2(t.x - p.x, t.z - p.z))) < 1.4 ? t : null;
  p.find = p.perch ? null : p.larder.filter((f) => f.left > 0 && SCENTS[f.kind].act && flat(f, p) < 1.45).sort((a, b) => flat(a, p) - flat(b, p))[0] ?? null;
}
const atHive = (p) => p.hive?.left > 0 && p.perch && p.tree.x === p.hive.tree.x && p.tree.z === p.hive.tree.z && Math.abs(p.up + MOUTH - p.hive.up) < 0.55;
const atRub = (p) => p.rub && !p.rubbed && !p.perch && flat(p, p.rub) < 1.5;

/** What the main button does here: the state it starts, its icon and its word. */
function does(p, goal) {
  if (p.perch) return atHive(p) ? ['scoop', 'paw', 'Scoop'] : ['stand', 'nose', 'Smell'];
  if (p.find) return ['meal', SCENTS[p.find.kind].act === 'Eat' ? 'bite' : 'paw', SCENTS[p.find.kind].act];
  if (atRub(p)) return ['rub', 'rub', 'Rub'];
  if (goal === 'nurse' && near(p, 5) && p.h > 0 && shade(p)) return ['nurse', 'heart', 'Nurse'];
  if (goal === 'bed' && soft(p) && (p.bedding?.k ?? 0) < 1 && !(p.bedding && flat(p.bedding, p) > 1.2)) return ['rake', 'leaf', 'Rake'];
  return p.h < DEEP ? ['', 'nose', 'Smell', { off: true }] : ['stand', 'nose', 'Smell'];
}

function start(p, state) {
  const { life, find: f } = p;
  const clip = { meal: 'dig', stand: p.perch ? 'cling' : 'stand' }[state] ?? (state === 'rake' ? 'dig' : state);
  Object.assign(p, { state, t: 0, v: 0, food0: f });
  if (state === 'meal') life.play(p, f.kind === 'palmetto' && f.left === 1 ? 'sit' : /berry/.test(f.kind) ? 'eat' : clip, /berry/.test(f.kind) ? 0.16 : 0); else if (!(state === 'stand' && p.perch)) life.play(p, clip, 0); // eslint-disable-line no-nested-ternary
  if (state === 'rake') p.bedding ??= { x: p.x, z: p.z, h: p.h, k: 0 };
  if (state === 'nurse') p.cubs.forEach((c) => { const a = p.yaw + (c.nth ? 0.55 : -0.55); c.at = { x: p.x + Math.sin(a) * 0.72, z: p.z + Math.cos(a) * 0.72 }; }); // eslint-disable-line no-param-reassign
  p.on(state, f);
}

/** The buttons. Second: up a trunk that stands before it, down again, or else a short sprint. */
function press(p, input) {
  if (input.took('second')) {
    if (p.perch) p.back = true;
    else if (p.trunk) { mount(p, p.trunk); Object.assign(p, { perch: { x: p.trunk.x, y: p.y, z: p.trunk.z }, back: false, climbs: 0, run: 0, low: p.up }); p.on('mount'); } else if (p.rest > 0.2 && p.h > DEEP) { p.run = 2; p.on('run'); }
  }
  if (!input.took('main')) return true;
  const [state] = does(p, p.wants);
  if (state) start(p, state);
  return true;
}

/** A mouthful is down. */
function bite(p, f, input) {
  const { sting = 0, feed, id } = SCENTS[f.kind];
  f.left -= 1;
  p.food = Math.min(1, p.food + feed);
  p.sting += sting;
  if (f.kind === 'trash') { p.lose('trash'); return; }
  if (p.sting >= 1) { p.sting = 0.5; p.lose('stings'); }
  if (f.left > 0) { p.on('bite', f); if (input.held.main && p.sting < 0.5 && p.alive) start(p, p.perch ? 'scoop' : 'meal'); return; }
  if (f.key) p.life.empty.set(f.key, p.life.time + 400); // a palmetto grows again
  p.on('eat', { s: { id, feed, far: 0 }, size: 0, x: f.x, y: f.y ?? f.h, z: f.z, h: f.h });
}

/** Whatever it was busy with is done, or it walks off. */
function finish(p, push, input) {
  const { state, food0: f } = p;
  if (p.t < LASTS[state] && !(push > 0.4 && p.t > 0.7 && ['stand', 'nurse'].includes(state))) return;
  p.state = 'free';
  if (state === 'meal') bite(p, f, input);
  if (state === 'scoop') bite(p, p.hive, input);
  if (state === 'rake') { p.bedding.k += 0.5; p.on('raked', p.bedding); }
  if (state === 'rub') { p.rubbed = true; p.on('rubbed'); }
  if (state === 'nurse') p.cubs.forEach((c) => { c.at = null; }); // eslint-disable-line no-param-reassign
}

// ---- moving ----
/** On a trunk: forward is up, back is down, and down it goes tail first. */
function climb(p, dt, way, push) {
  const { tree, life } = p;
  const off = way === null ? 0 : around(p.yaw, way);
  let want = way === null ? 0 : Math.cos(off) * push * (Math.cos(off) > 0 ? UP : DOWN);
  if (want > 0.3) p.back = false;
  if (p.back) want = -DOWN;
  if (p.state !== 'free' && p.state !== 'call') want = 0;
  p.climbs = damp(p.climbs, want, 7, dt);
  p.up = clamp(p.up + p.climbs * dt, p.low, tree.top);
  if (p.state === 'scoop') p.side += around(p.side, p.hive.side + 0.35) * Math.min(1, dt * 5); // beside the comb, not on it
  else if (way !== null && p.state === 'free') p.side -= (Math.sin(off) * push * 0.8 * dt) / Math.max(0.3, tree.r);
  cling(p, dt);
  p.h = p.land.height(p.x, p.z);
  if (p.state === 'scoop') life.advance(p, dt / life.length(p, 'scoop')); else crawl(life, p, p.up >= tree.top && p.climbs > 0 ? 0 : p.climbs, dt);
  if (p.up <= p.low && p.climbs < -0.05) { leave(p); Object.assign(p, { perch: null, back: false }); p.on('foot'); }
}

function steer(p, dt, way, push, input) {
  const { hero, life, land } = p;
  if (p.tree && !p.perch) leave(p); // somebody else moved it
  if (LASTS[p.state]) finish(p, push, input);
  if (p.perch) { climb(p, dt, way, push); return; }
  const { clips } = life.herd.kinds[p.id].head;
  p.h = land.height(p.x, p.z);
  const swims = p.h < DEEP;
  if (swims) p.run = 0;
  let want = push * (swims ? hero.water : p.run > 0 ? RUSH : hero.land) * (1 - 0.35 * smooth(0, DEEP, p.h)) * (p.sick > 0 ? 0.6 : 1) * (p.rest < 0.08 ? 0.6 : 1); // eslint-disable-line no-nested-ternary
  if (p.state !== 'free' || way === null) want = 0;
  else { p.yaw = turnTo(p.yaw, way, hero.turn * dt * (0.45 + 0.55 * push)); want *= clamp(1.25 - Math.abs(around(p.yaw, way)) * 0.55, 0.2, 1); }
  if (p.state === 'meal') p.yaw = turnTo(p.yaw, Math.atan2(p.food0.x - p.x, p.food0.z - p.z), 5 * dt);
  p.v = damp(p.v, want, want > p.v ? 4 : 7, dt);
  p.x += Math.sin(p.yaw) * p.v * dt;
  p.z += Math.cos(p.yaw) * p.v * dt;
  if (p.state === 'rub') { // its back against the bark
    const at = bark(p.rub.tree, 1, p.rub.side);
    const k = 1 - Math.exp(-6 * dt);
    p.x += (at.x + Math.sin(p.rub.side) * 0.62 - p.x) * k;
    p.z += (at.z + Math.cos(p.rub.side) * 0.62 - p.z) * k;
    p.yaw = turnTo(p.yaw, p.rub.side, 6 * dt);
  } else land.clearOf(p, hero.width);
  p.h = land.height(p.x, p.z);
  p.y = damp(p.y, Math.max(p.h, DEEP), swims ? 4 : 16, dt);
  life.lean(p, dt);
  if (p.state !== 'free') { if (p.state === 'sleep') life.play(p, 'sleep'); life.advance(p, dt / clips[p.clip].seconds); return; }
  const clip = swims ? 'swim' : p.v < 0.09 ? 'idle' : p.v > 3 ? 'run' : 'move'; // eslint-disable-line no-nested-ternary
  life.play(p, clip);
  const { seconds, speed } = clips[clip];
  life.advance(p, (dt / seconds) * (speed && clip !== 'idle' ? clamp(p.v / (speed * p.size), clip === 'run' ? 0.62 : 0.35, 2.4) : 1));
}

function needs(p, dt) {
  const { hero, male } = p;
  p.seenTo = p.life.time;
  p.stir = (p.stir ?? 0) - dt;
  if (p.stir <= 0) { p.stir = 1.5; stock(p, 34, 62); }
  sniff(p, dt);
  gather(p, dt);
  p.nose = damp(p.nose, p.state === 'stand' ? 1 : 0, p.state === 'stand' ? 3 : 0.09, dt); // what it smelled standing up it keeps in mind for a while
  p.larder.forEach((f) => { if (f.left < SCENTS[f.kind].bites || (p.state === 'meal' && p.food0 === f)) f.rolled = Math.min(1, (f.rolled ?? 0) + dt * 1.4); }); // eslint-disable-line no-param-reassign
  if (!['meal', 'scoop'].includes(p.state)) p.sting = Math.max(0, p.sting - dt * (atHive(p) ? 0.02 : 0.17)); // bees calm down when it backs off
  if (p.state === 'nurse') p.food = Math.max(0.2, p.food - dt * 0.002);
  hero.call = male && p.sent && flat(male, p) < 16 ? 'huff' : 'call';
  if (p.state === 'call' && !p.hailed) call(p);
  p.hailed = p.state === 'call';
}

// ---- the day ----
/** A trunk for something to happen at: strong, on dry ground, some way off. */
function pick(p, from, to, wide, high = 4) {
  const { life } = p;
  const list = trunks(life, p.x, p.z, to, wide).filter((t) => t.top >= high && t.y > 0 && t.d > 4);
  return life.rnd.pick(list.filter((t) => t.d > from)) ?? list.at(-1) ?? trunks(life, p.x, p.z, 120).find((t) => t.top >= high);
}
/** Says the next step of a goal. */
const turn = (goal, text, hint) => Object.assign(goal, { text, hint, news: true });
/** How far a spot is from the middle of a road: positive on one side, negative on the other. */
function beside(road, p) {
  const { d } = road.nearest(p);
  const k = Math.min(d, road.long - 3);
  const [[ax, az], [bx, bz]] = [road.spot(k), road.spot(k + 3)];
  const [dx, dz] = [(bx - ax) / 3, (bz - az) / 3];
  return { off: dz * (p.x - ax) - dx * (p.z - az), x: ax, z: az, nx: dz, nz: -dx };
}
const there = (at, p, far = 3) => (flat(at, p) > far ? { x: at.x, y: (at.y ?? p.land.height(at.x, at.z)) + 0.9, z: at.z } : null);

const goals = {
  /** Its nose first; the mark only for who starves or has looked for long. */
  eat: { mark({ player: p, idle }) { const f = (p.food < 0.2 || idle > 22) && p.larder.filter((g) => g.left > 0 && SCENTS[g.kind].act && g.kind !== 'trash').sort((a, b) => flat(a, p) - flat(b, p))[0]; return f ? there(f, p, 1.4) : null; } },
  refuge: {
    step(story) {
      const { player: p, goal } = story;
      if (!p.cubs.length) return; // their body is still on its way
      if (!goal.went) { goal.went = true; visit(p); return; }
      if (p.male) return;
      if (goal.have < 0.5) { goal.have = 0.5; turn(goal, 'Call your cubs down', 'He is gone. Go to their tree and call.'); }
      if (!p.sent && near(p, 8)) story.done();
    },
    mark({ player: p }) { if (p.sent) return p.male ? null : there(p.sent, p, 6); const t = p.male && !p.perch && trunks(p.life, p.x, p.z, 40, 0.26)[0]; return t ? there(t, p, 3) : null; },
  },
  nurse: {
    step(story, dt) {
      const { player: p, goal } = story;
      if (p.state !== 'nurse') return;
      if (p.cubs.every((c) => c.at && flat(c, c.at) < 0.5)) goal.have = Math.min(1, goal.have + dt / 7);
      if (goal.have >= 1) { p.t = 99; story.done(); }
    },
    mark({ player: p, life, goal }) {
      if (p.state === 'nurse' || (shade(p) && p.h > 0)) return null;
      if (!goal.cool || flat(goal.cool, p) < 1) goal.cool = p.land.find(life.rnd, p.x, p.z, 2, 60, (h, x, z) => h > 0.05 && shade(p, { x, z, h }) && !p.land.clearOf({ x, z }, 0.8), 300);
      return goal.cool && there(goal.cool, p, 0.5);
    },
  },
  honey: {
    step(story) {
      const { player: p, goal } = story;
      if (!p.hive) {
        const tree = pick(p, 22, 48, 0.42, 7);
        if (!tree) { story.done(); return; }
        const [up, side] = [Math.min(5.6, tree.top - 0.4), story.rnd() * 6.28];
        const at = bark(tree, up, side);
        p.hive = { kind: 'honey', stays: true, left: goal.need, tree, up, side, x: at.x, y: at.y, z: at.z, h: tree.y };
        p.larder.push(p.hive);
      }
      goal.have = goal.need - p.hive.left;
      if (!p.hive.left) story.done();
    },
    mark({ player: p }) { const { hive: h } = p; return h && !atHive(p) ? { x: h.x + Math.sin(h.side) * 0.3, y: h.y + 0.5, z: h.z + Math.cos(h.side) * 0.3 } : null; },
  },
  rub: {
    step(story) {
      const { player: p } = story;
      if (!p.rub) {
        const tree = pick(p, 16, 42, 0.36);
        if (!tree) { story.done(); return; }
        const side = Math.atan2(p.x - tree.x, p.z - tree.z) + story.rnd.range(-0.7, 0.7);
        const at = bark(tree, 1.1, side);
        p.rub = { kind: 'mark', stays: true, tree, side, x: at.x + Math.sin(side) * 0.6, y: tree.y + 1, z: at.z + Math.cos(side) * 0.6 };
        p.larder.push(p.rub);
      }
      if (p.rubbed) { p.rub.smell = 25; story.done(); }
    },
    mark: ({ player: p }) => (p.rub ? there(p.rub, p, 1.5) : null),
  },
  resist: {
    step(story) {
      const { player: p, goal } = story;
      if (!p.cubs.length) return;
      if (!p.trash) {
        const at = p.land.find(story.rnd, p.x, p.z, 26, 34, (h, x, z) => h > 0.1 && !p.land.clearOf({ x, z }, 1.2), 200) ?? { x: p.x + 28, z: p.z, h: p.land.height(p.x + 28, p.z) };
        p.trash = { kind: 'trash', stays: true, left: 3, x: at.x, z: at.z, h: at.h, turn: story.rnd() * 6.28 };
        p.larder.push(p.trash);
        [p.cubs[0].lure] = [p.trash];
      }
      if (p.cubs[0].lure) return;
      if (!goal.told) { goal.told = true; goal.have = 0.3; turn(goal, 'Lead your cubs away', 'Good. Now walk far away from the trash, until you hardly smell it.'); }
      goal.have = Math.max(goal.have, 0.3 + 0.7 * clamp((flat(p, p.trash) - 12) / 26));
      if (goal.have >= 1) { p.trash.smell = 25; story.done(); }
    },
    mark: ({ player: p }) => (p.cubs[0]?.lure && p.trash ? there(p.cubs[0], p, 9) : null),
  },
  cross: {
    step(story, dt) {
      const { player: p, goal, life } = story;
      const car = (p.truck ??= Object.assign(new Ride(ROAD[life.place.id]), { wait: 3 }));
      const me = beside(car, p);
      goal.from ??= Math.sign(me.off);
      Object.assign(goal, { x: me.x - me.nx * goal.from * 13, z: me.z - me.nz * goal.from * 13 });
      car.wait -= dt;
      if (!car.on && car.wait <= 0 && Math.abs(me.off) < 45) { car.call(p, 110, 10); Object.assign(car, { hit: false, told: false, hum: 0 }); }
      if (car.on) {
        const stop = car.blocked(p, 1.9, 15) || p.cubs.some((c) => car.blocked(c, 2.2, 24)); // the driver brakes for whoever is on the road in good time
        car.step(dt, stop ? 0 : 10, stop ? 1.4 : 0.6);
        if (!car.on) car.wait = 15 + story.rnd() * 10;
        car.hum -= dt;
        if (car.hum <= 0) { car.hum = 0.16; p.on('truck', car); }
        if (flat(car, p) < 2.3 && car.v > 3 && !car.hit && p.grace <= 0) { car.hit = true; p.lose('road'); }
      }
      const over = (c) => beside(car, c).off * goal.from < -4;
      goal.have = over(p) ? 0.5 : 0;
      if (over(p) && p.cubs.every(over)) { p.on('over'); story.done(); }
    },
    mark: ({ goal, player: p }) => (goal.x === undefined ? null : there(goal, p, 2)),
  },
  bed: { mark({ player: p, life }) { if (p.bedding) return there(p.bedding, p, 1); if (soft(p)) return null; const t = trunks(life, p.x, p.z, 60).find((k) => k.y > 0.06); return t ? there(t, p, 1) : null; } },
};

const plan = (n, place) => {
  const refuge = { kind: 'refuge', need: 1, text: 'Get your cubs up a tree', hint: 'The dark red smell is a big male, and he can kill cubs. Lead them to a thick trunk and call. Up there they are safe.', nice: 'All safe' };
  const nurse = { kind: 'nurse', need: 1, text: 'Nurse your cubs in the shade', hint: 'A black coat gets hot. Find a shady trunk and tap Nurse. Your cubs hum while they drink.', nice: 'Full and sleepy' };
  const honey = { kind: 'honey', need: 4, text: 'Climb to the honey', hint: 'Follow the golden smell to a hollow tree and climb. When the bees get too angry, back down a little until they calm.', nice: 'Sweet' };
  const rub = { kind: 'rub', need: 1, text: 'Leave your scent on a tree', hint: 'The white smell is a tree where other bears rubbed. Rub your back on it, and they will know that you were here.', nice: 'Message left' };
  const resist = { kind: 'resist', need: 1, text: 'Fetch your cub from the trash', hint: 'Pink is an open trash can. It smells better than anything, and it is a trap. Your cub ran to it. Get close and call.', nice: 'Still a wild bear' };
  const cross = ROAD[place?.id] ? [{ kind: 'cross', need: 1, text: 'Cross the road with your cubs', hint: 'Cars kill more bears in Florida than anything else. Stop at the edge and listen. Cross when it is quiet.', nice: 'All across' }] : [];
  const food = eat(n, `Follow your nose to ${n} meals`, 'Every thread of color is a smell. Follow one to its end and eat. Tap Smell to stand up: then you smell farther.');
  return [
    food,
    ...({ 3: [refuge, nurse, honey], 4: [resist, rub, nurse, ...cross], 5: [honey, refuge, nurse, rub] }[n] ?? [resist, ...cross, refuge, nurse, honey]),
    bed('Make a bed for the night', 'Rake leaves together at the foot of a big tree or in a thicket. When it gets dark, lie down with your cubs.'),
  ];
};

// ---- what is seen and heard ----
const HURT = {
  male: 'He came too close! Your cubs climbed the nearest tree. Next time call them up earlier.',
  stings: 'Too many stings! Your fur is thick, but your nose and ears are bare. Back off until they calm down.',
  trash: 'It tastes wonderful, and that is the trap. With every bite you lose some of your fear of people.',
  road: 'A truck hit you! Listen before you step on a road.',
};
const SAYS = {
  up: ['Up they go! Black bear cubs are fast climbers.', 5200],
  down: ['Your cubs come down, tail first.', 3600],
  back: ['Your cub comes back to you.', 3600],
  bare: ['No strong trunk is close by. Go to the mark and call there.', 4200],
  looks: ['He looks up at them. Wait, or call to warn him off.', 6000],
  told: ['You huff and pop your jaws. He has understood, and he leaves.', 5200],
  over: ['Everybody is across. Some big roads in Florida have a tunnel for bears.', 7000],
  rubbed: ['Hair and scent stay on the bark. Other bears will read them.', 5600],
};
const crumbs = (effects, x, y, z, n, tone = -0.6) => { for (let i = 0; i < n; i += 1) effects.add('dust', x + (Math.random() - 0.5) * 0.7, y + 0.06, z + (Math.random() - 0.5) * 0.7, { size: 0.02 + Math.random() * 0.03, vx: (Math.random() - 0.5) * 1.6, vy: 1 + Math.random() * 1.3, vz: (Math.random() - 0.5) * 1.6, fall: 5, life: 0.4 + Math.random() * 0.4, tone, strong: 2.4 }); };

function heard(what, data, p, game) {
  const { sound, effects, follow, ui, tell, meet, buzz } = game;
  const [x, z] = [p.x + Math.sin(p.yaw) * 0.8, p.z + Math.cos(p.yaw) * 0.8];
  const scratch = (wait, loud) => sound.burst({ type: 'highpass', from: 2300, to: 1300, long: 0.13, loud, wait, attack: 0.01 });
  const huff = (wait, loud = 0.5) => sound.burst({ type: 'bandpass', from: 520, to: 260, q: 0.7, long: 0.34, loud, wait, attack: 0.05 });
  if (SAYS[what]) { ui.hint(SAYS[what][0], { long: SAYS[what][1] }); if (['over', 'rubbed', 'told'].includes(what)) sound.chime(2); }
  if (what === 'hurt' && HURT[data.why]) { sound.hurt(); follow.shake = 1.4; buzz(120); if (p.alive) ui.hint(HURT[data.why], { bad: true, long: 6000 }); return true; }
  if (what === 'cubs') meet('florida_black_bear_cub'); // they are its own, not a find
  else if (what === 'smell') { const { say } = SCENTS[data.kind]; if (say) tell(`smell ${data.kind}`, say, { long: 5200 }); } else if (what === 'meal' || what === 'rake' || what === 'scoop') {
    const loud = /berry/.test(data?.kind) && what === 'meal' ? 0.1 : 0.3;
    [0.15, 0.6, 1.05].forEach((wait) => scratch(wait, loud));
    if (what !== 'scoop' && loud > 0.2) crumbs(effects, x, p.h, z, 14);
    if (what === 'scoop') tell('comb', 'You eat it all: honey, wax and the fat young bees inside.', { long: 5200 });
  } else if (what === 'bite') { sound.eat(); buzz(20); if (p.sting > 0.55) ui.hint(data.kind === 'honey' ? 'The bees are angry. Climb down a little and wait.' : 'The wasps are angry. Step back and wait a moment.', { bad: true, long: 3600 }); } else if (what === 'stand') { [0.2, 0.45, 0.7, 1.2, 1.45].forEach((wait) => sound.burst({ type: 'highpass', from: 1500, to: 2300, long: 0.12, loud: 0.13, wait, attack: 0.03 })); tell('stand', p.perch ? 'Up here the wind brings you every smell of the forest.' : 'On your hind legs you smell farther. A bear that stands up is curious, not angry.', { long: 5600 }); } else if (what === 'mount') {
    [0, 0.2, 0.42].forEach((wait) => scratch(wait, 0.3));
    tell('mount', 'Curved claws hold you. Push forward to climb, pull back or tap Down to come down tail first.', { long: 5600 });
  } else if (what === 'foot') { sound.burst({ type: 'lowpass', from: 260, to: 80, long: 0.16, loud: 0.4 }); effects.puff(p.x, p.h, p.z, 0.5); } else if (what === 'rub') [0.3, 0.9, 1.5, 2.1, 2.7].forEach((wait) => scratch(wait, 0.22)); else if (what === 'run') sound.burst({ type: 'lowpass', from: 420, to: 140, long: 0.3, loud: 0.4 }); else if (what === 'truck') { const far = clamp(flat(data, p) / 110); sound.burst({ type: 'lowpass', from: 300 + data.v * 26, to: 230 + data.v * 22, q: 0.8, long: 0.5, loud: 0.05 + 0.42 * (1 - far) ** 1.5, attack: 0.12 }); if (!data.told && far < 0.75) { data.told = true; ui.hint('A truck is coming. Wait!', { bad: true, long: 3600 }); } } else if (what === 'call') { // eslint-disable-line no-param-reassign
    if (p.hero.call === 'huff') { huff(0, 0.7); huff(0.42, 0.6); [0.8, 0.93, 1.06, 1.24].forEach((wait) => sound.burst({ from: 1900, to: 700, q: 2.2, long: 0.035, loud: 0.55, wait })); } else { [0, 0.3, 0.56].forEach((wait) => sound.burst({ type: 'lowpass', from: 230, to: 130, q: 2, long: 0.2, loud: 0.6, wait, attack: 0.03 })); sound.voice(p.id, 0.3, 0, { most: 2 }); }
    effects.signs('note', x, p.y + 0.9, z, 0.1, 3);
  } else return Boolean(SAYS[what]) || ['gone', 'nurse', 'raked'].includes(what);
  return true;
}

/** Where its nose is, for the threads and for angry bees. */
function snout(p) {
  const [s, c] = [Math.sin(p.yaw) * p.size, Math.cos(p.yaw) * p.size];
  if (p.perch) return { x: p.x - s * 0.24, y: p.y + 0.92 * p.size, z: p.z - c * 0.24 };
  const up = p.state === 'stand' ? smooth(0, 0.5, p.t) : 0;
  return { x: p.x + s * (0.86 - 0.62 * up), y: Math.max(p.y, DEEP) + (0.62 + 0.8 * up) * p.size, z: p.z + c * (0.86 - 0.62 * up) };
}

function show(dt, p, game) {
  const { g, ui, follow, sound, effects, ring, tell } = game;
  const { goal } = g.story ?? {};
  p.wants = goal?.kind;
  if (goal?.news) { goal.news = false; ui.goal(goal); ui.hint(goal.hint, { long: 6000 }); }
  g.people.bear ??= new Scene(g.people);
  g.people.bear.draw(dt, p, snout(p));
  if (p.perch) {
    if (follow.free > 0.6) follow.view += around(follow.view, p.yaw) * (1 - Math.exp(-dt * 1.8)); // the eye stays behind its back
    p.claws = (p.claws ?? 0) + Math.abs(p.climbs) * dt;
    if (p.claws > 0.45) { p.claws = 0; sound.burst({ type: 'highpass', from: 2100, to: 1200, long: 0.1, loud: 0.16 }); effects.add('dust', p.x, p.y + 0.4, p.z, { size: 0.03, fall: 4, life: 0.8, tone: -0.6, strong: 2 }); }
    if (p.up > 4) tell('high', 'From up here you smell and see much farther.');
    if (p.cubs.some((c) => c.up > 1)) tell('family', 'Your cubs climb after you.');
  }
  if (p.state === 'nurse') { p.purr = (p.purr ?? 0) - dt; if (p.purr <= 0) { p.purr = 0.55; sound.burst({ type: 'lowpass', from: 190, to: 170, q: 3, long: 0.5, loud: 0.16, attack: 0.15 }); if (Math.random() < 0.3) effects.signs('heart', p.x + Math.sin(p.yaw) * 0.7, p.y + 0.6, p.z + Math.cos(p.yaw) * 0.7, 0.06, 1); } }
  if (p.sting > 0.05) { p.hum = (p.hum ?? 0) - dt; if (p.hum <= 0) { p.hum = 0.18; sound.burst({ type: 'bandpass', from: 250, to: 235, q: 6, long: 0.3, loud: 0.12 + 0.3 * p.sting, attack: 0.05 }); } }
  if (p.h < -0.05 && p.v > 0.3 && g.life.view.frame % 8 === 0) ring(p.x + Math.sin(p.yaw) * 0.6, p.z + Math.cos(p.yaw) * 0.6, 0.24, -0.02);
}

export default {
  name: 'Florida black bear', lives: 'Follows its nose, climbs for honey, sends its cubs up trees.',
  size: 0.96, main: ['nose', 'Smell'], back: 3.7, up: 1.3, look: 0.68, far: 4.7, high: 1.0, gap: 0.3,
  land: 1.9, water: 1.1, turn: 3.6, reach: 1.2, lunge: 0, cone: 1.2, width: 0.3,
  clip: 'eat', hit: 0.2, over: 0.6, meal: 0.3, hunger: 1 / 620, hunted: 3,
  near: { all: 1, soar: 1 },
  front: 0.75, thick: 0.25, wide: 0.55, push: 0.5, mouth: () => [0.8, 0.4, 0.4], call: 'call',
  fears: 'Cars, open trash, and big males near its cubs', flight: 'Climb a tree.',
  begin: 6.2, bed: [20.4, 5], alone: true, // nobody hunts a grown bear; what endangers its cubs comes in its own way: see bear_family.js
  plan, goals, sense, press, steer, needs, heard, show,
  leaves: { pineland: ['saw_palmetto'], cypress: ['saw_palmetto'], scrub: ['saw_palmetto'] },
  meets: ['shiny_blueberry', 'sand_blackberry', 'bess_beetle', 'florida_carpenter_ant', 'southern_yellowjacket', 'western_honey_bee'],
  bodies: () => ['florida_black_bear_cub'],
  icons: {
    nose: '<path d="M12 5c4.500 0 7 2.200 7 5 0 2.600-2.800 4.500-4.500 5.500-1 .6-1.500 1.500-2.500 1.500s-1.500-.9-2.500-1.500C7.800 14.500 5 12.600 5 10c0-2.800 2.500-5 7-5zM12 17v3.500M8.700 9.800c.9-.9 2-.6 2.300.6M15.300 9.800c-.9-.9-2-.6-2.300.6"/>',
    paw: '<path d="M12 12.500c3 0 5.500 2.300 5.500 4.700 0 2-1.700 2.600-3 2.300-1.700-.4-3.300-.4-5 0-1.300.3-3-.3-3-2.300 0-2.400 2.500-4.700 5.500-4.700z"/><path d="M5 9.500v2M9 5.500v3M15 5.500v3M19 9.500v2"/>',
    trunk: '<path d="M9 21c1-6 1-12 0-18M15 21c-1-6-1-12 0-18M9.600 8h2.600M12 13h2.400M9.700 17h2"/>',
    rub: '<path d="M6 3c1 6 1 12 0 18M10 4c5 1 7.500 4 7.500 8s-2.500 7-7.500 8M10.500 8.500l3 .5M11 12h3.500M10.500 15.500l3-.5"/>',
    heart: '<path d="M12 20C6 15.500 3.500 12.500 3.500 9A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 8.500 2c0 3.500-2.500 6.500-8.500 11z"/>',
    leaf: '<path d="M4 19c1-8 6-13.500 16-15 0 9.500-5 15-12.500 14.500M4 21c2-6 5.500-9.500 10-12"/>',
  },
  born(p) {
    p.hero = { ...p.hero }; // its own, because its call changes
    Object.assign(p, { larder: [], known: {}, nose: 0, sting: 0, cubs: [], sent: null, male: null, climbs: 0 });
    stock(p, 9, 40);
    litter(p);
  },
  buttons(p, story) {
    const kind = story.goal?.kind;
    const [state, icon, word, more] = does(p, kind);
    const lured = p.cubs.some((c) => c.lure && flat(c, p) < 14);
    const up = !p.sent && p.male && flat(p.male, p) < 40 && p.shelter;
    return {
      main: [icon, word, more ?? { want: p.find ? p.find.kind !== 'trash' && p.sting < 0.5 : state !== 'stand' && p.sting < 0.5 }],
      second: p.perch ? ['trunk', 'Down', { want: p.sting > 0.6 }] : p.trunk ? ['trunk', 'Climb', { want: kind === 'honey' && p.hive?.tree.x === p.trunk.x }] : ['run', 'Run'], // eslint-disable-line no-nested-ternary
      extra: ['call', 'Call', { want: Boolean(lured || up || (p.sent && !p.male && flat(p.sent, p) < 14)) }], ready: 0,
    };
  },
  rests: ({ player: p }) => p.still > 0.8 && p.bedding?.k >= 1 && flat(p.bedding, p) < 1.2,
  ends: {
    hunger: () => ['You ran out of strength', 'A mother has to find food for herself and make milk for her cubs. She needs a big forest where something is ripe in every season.'],
    male: () => ['He drove you away from your cubs', 'Big males are a danger for cubs in their first spring. A tree close by is their best protection.'],
    stings: () => ['The stings were too much', 'Bears put up with many stings for honey and grubs, and they run when it gets too bad.'],
    trash: () => ['You were not afraid of people any more', 'A bear that learns to eat trash comes back for it. Many such bears are killed, by cars or because they come too close to people. Lock up trash and pet food, and never feed a bear.'],
    road: () => ['A truck hit you', 'Cars kill more than 200 bears in Florida in an average year. Drive slowly at dusk and dawn. In some places bears can now walk through a tunnel under the road.'],
  },
  lessons: {
    pineland: ['Back from a few hundred', 'In the 1970s only a few hundred black bears were left in Florida. The state protected them, and big public forests like this one gave them room. Today there are about 4,000.', 'florida_black_bear'],
    cypress: ['A gardener with fur', 'A bear swallows berries whole, and the seeds come out unharmed somewhere else, with a heap of fertilizer. That way a bear can plant new bushes wherever it walks.', 'saw_palmetto'],
    scrub: ['Many small forests', 'The bears round Lake Wales Ridge live in pieces of forest and scrub between ranches and groves. They walk from one to the next, so it helps them when a ranch stays a ranch and is not covered with houses.', 'florida_black_bear'],
  },
  changed: 'Nobody can see a smell. The threads of color show what a bear knows through its nose, which finds food more than a mile away. Honey, trash, a male and a road rarely come on one day, and berries and bees are drawn a little larger than they are.',
};
