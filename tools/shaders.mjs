// node tools/shaders.mjs   Translates every shader of the game for WebGPU: opens the game in a browser, visits all places and animals,
// collects what was drawn with, and writes game/data/shaders.json. Run it again whenever a shader changed; npm test tells when.
// Needs Playwright with Chromium, glslangValidator and spirv-opt (apt install glslang-tools spirv-tools), and naga (cargo install naga-cli).
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { keyOf } from '../game/js/gpu.js';
import PLACES from '../game/js/places.js';
import serve from './serve.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const run = promisify(execFile);
let work; // a folder for the texts on their way
let files = 0;

/** Runs a compiler on a text or on bytes; its answer comes from a file or from what it prints. */
async function tool(name, args, input, ending, out) {
  work ??= mkdtempSync(path.join(tmpdir(), 'shaders-'));
  files += 1;
  const from = path.join(work, `${files}.${ending}`);
  const to = out && path.join(work, `${files}.out.${out}`);
  writeFileSync(from, input);
  try {
    const { stdout } = await run(name, args(from, to), { maxBuffer: 1e8 });
    return out ? readFileSync(to) : stdout;
  } catch (e) { throw new Error(`${name}: ${e.stdout ?? ''}${e.stderr ?? e.message}`.slice(0, 1500)); }
}

// ---- the layout of the values ----
const SIZE = { float: [4, 4, 1], int: [4, 4, 1], vec2: [8, 8, 2], vec3: [16, 12, 3], vec4: [16, 16, 4], mat3: [16, 48, 9], mat4: [16, 64, 16] }; // alignment and size in bytes, both the same in std140 and in WGSL
const TEXTURES = { sampler2D: 'texture2D', sampler2DArray: 'texture2DArray', sampler2DShadow: 'texture2D', sampler2DMS: 'texture2DMS' };
const SHORT = { sampler2D: '2d', sampler2DArray: 'array', sampler2DShadow: 'shadow', sampler2DMS: 'many' };

/** Gives every value its place in a block: [name, type, offset in bytes, how many]. */
function block(list) {
  let at = 0;
  const fields = list.map(([name, type, many]) => {
    const [align, size] = SIZE[type] ?? (() => { throw new Error(`${name}: a value of type ${type} has no place in a block`); })();
    if (many && !/^(vec4|mat4)$/.test(type)) throw new Error(`${name}: only vec4 and mat4 can be lists`);
    at = Math.ceil(at / align) * align;
    const field = [name, type, at, many || 1];
    at += size * (many || 1);
    return field;
  });
  return { fields, size: Math.ceil(at / 16) * 16 };
}
const inside = (list) => list.map(([name, type, many]) => `${type} ${name}${many ? `[${many}]` : ''};`).join(' ');

// ---- from GLSL as three.js knows it to GLSL for Vulkan ----
/** Lets glslang resolve all #if and #define, so that only what is really used remains. */
async function plain(text, defines, stage) {
  const head = Object.entries(defines).map(([k, v]) => `#define ${k} ${v}`).join('\n');
  const out = await tool('glslangValidator', (f) => ['-E', '-S', stage, f], `#version 450\n${head}\n${text}`, stage);
  return out.replace(/^#.*$/gm, '').replace(/precision\s+\w+\s+\w+\s*;/g, '').replace(/\b(high|medium|low)p\s+/g, '').replace(/\n\s*\n+/g, '\n');
}

/** Takes the declarations of one kind out of a text: [name, type, how many, what stood before]. */
function take(text, word) {
  const list = [];
  const rest = text.replace(new RegExp(`(?:\\b(centroid|flat)\\s+)?\\b${word}\\s+(\\w+)\\s+([^;]+);`, 'g'), (_, before, type, names) => {
    names.split(',').forEach((n) => { const [, name, many] = n.trim().match(/^(\w+)(?:\s*\[\s*(\d+)\s*\])?$/); if (!list.some(([k]) => k === name)) list.push([name, type, Number(many ?? 0), before ?? '']); });
    return '';
  });
  return [list, rest];
}

const uses = (text, name) => new RegExp(`\\b${name}\\b`).test(text);
const CAMERA = [['viewMatrix', 'mat4', 0], ['projectionMatrix', 'mat4', 0], ['cameraPosition', 'vec3', 0], ['uFlip', 'float', 0]];
const OBJECT = [['modelMatrix', 'mat4', 0], ['modelViewMatrix', 'mat4', 0], ['normalMatrix', 'mat3', 0]];
const CORNER = [['position', 'vec3', 0, ''], ['normal', 'vec3', 0, ''], ['uv', 'vec2', 0, '']];

/** Takes out the buffers that lie in the shader as lists: [name, binding, does it write]. Only WebGPU has them. */
function stores(text, first) {
  const list = [];
  const rest = text.replace(/(readonly\s+)?\bbuffer\s+(\w+)\s*\{\s*(\w+)\s+(\w+)\[\]\s*;\s*\}\s*;/g, (all, only, block, type, name) => { list.push([name, first + list.length, !only]); return `layout(std430, set = 1, binding = ${first + list.length - 1}) ${only ?? ''}buffer ${block} { ${type} ${name}[]; };`; });
  return [list, rest];
}

/** Reads both halves of a shader: what each of them declares, and what is left. */
async function read({ vertex, fragment, defines, own }) {
  const works = Boolean(defines.COMPUTE); // the card only works something out, nothing is drawn
  const [v, f] = await Promise.all([plain(vertex, defines, works ? 'comp' : 'vert'), works ? '' : plain(fragment, defines, 'frag')]);
  const [attributes, v1] = take(v, 'attribute');
  const [out, v2] = take(v1, 'varying');
  const [vu, v3] = take(v2, 'uniform');
  const [into, f1] = take(f, 'varying');
  const [fu, f2] = take(f1, 'uniform');
  const uniforms = [...vu, ...fu.filter(([n]) => !vu.some(([k]) => k === n))];
  CORNER.forEach((c) => { if (uses(v3, c[0]) && !attributes.some(([n]) => n === c[0])) attributes.push(c); });
  const mine = [...OBJECT.filter(([n]) => uses(v3, n)), ...uniforms.filter(([n, type]) => own.includes(n) && !TEXTURES[type])]; // what lies in its own block
  const [lists, v4] = stores(v3, 31);
  return { body: { [works ? 'comp' : 'vert']: v4, ...(!works && { frag: f2 }) }, attributes, out, into, uniforms, own: new Set(own), mine, stores: lists };
}

/** Writes one half again for Vulkan. shared: the values and pictures that all shaders have in common. */
function write(s, stage, shared) {
  const text = s.body[stage];
  const vert = stage === 'vert';
  const lines = ['#version 450', '#extension GL_EXT_samplerless_texture_functions : require'];
  const names = []; // short names for what lies in a block
  const isOwn = ([n]) => s.own.has(n);
  lines.push(`layout(set = 0, binding = 0, std140) uniform Shared { ${inside(shared.values)} } S;`);
  if (s.mine.length) lines.push(`layout(set = 1, binding = 0, std140) uniform Mine { ${inside(s.mine)} } M;`);
  CAMERA.forEach(([n]) => names.push([n, `S.${n}`]));
  s.uniforms.filter((u) => !isOwn(u) && !TEXTURES[u[1]]).forEach(([n]) => names.push([n, `S.${n}`]));
  s.mine.forEach(([n]) => names.push([n, `M.${n}`]));
  const pictures = [...shared.textures.map((t, i) => [0, i, ...t]), ...s.uniforms.filter((u) => isOwn(u) && TEXTURES[u[1]]).map((t, i) => [1, i, ...t])];
  let body = text;
  pictures.forEach(([set, i, name, type]) => {
    if (set === 0 && s.own.has(name)) throw new Error(`${name} is shared elsewhere`);
    if (!uses(text, name)) return;
    lines.push(`layout(set = ${set}, binding = ${i * 2 + 1}) uniform ${TEXTURES[type]} ${name}_t;`, `layout(set = ${set}, binding = ${i * 2 + 2}) uniform ${type === 'sampler2DShadow' ? 'samplerShadow' : 'sampler'} ${name}_s;`);
    body = body.replace(new RegExp(`\\btexelFetch\\s*\\(\\s*${name}\\b`, 'g'), `texelFetch(${name}_t`);
    if (type === 'sampler2DShadow') body = body.replace(new RegExp(`\\btexture\\s*\\(\\s*${name}\\s*,`, 'g'), `shadeOf(`);
    else body = body.replace(new RegExp(`\\b${name}\\b`, 'g'), `${type}(${name}_t, ${name}_s)`);
  });
  if (body.includes('shadeOf(')) lines.push('float shadeOf(vec3 at) { return textureLod(sampler2DShadow(uShadow_t, uShadow_s), at, 0.0); }'); // without derivatives, so that blades can ask too
  body = body.replace(/\btexture2D\s*\(/g, 'texture(');
  // what goes from corners to pixels: each gets a number by its name
  const pass = [...new Set([...s.out, ...s.into].map(([n]) => n))];
  const between = []; // how the card blends from corner to corner, which naga forgets
  let at = 0;
  pass.forEach((n) => {
    const v = s.out.find(([k]) => k === n) ?? s.into.find(([k]) => k === n);
    const before = [...s.out, ...s.into].find(([k, , , b]) => k === n && b)?.[3] ?? '';
    if ((vert ? s.out : s.into).some(([k]) => k === n)) lines.push(`layout(location = ${at}) ${before} ${vert ? 'out' : 'in'} ${v[1]} ${n}${v[2] ? `[${v[2]}]` : ''};`);
    if (before) between.push([at, before === 'flat' ? 'flat' : 'perspective, centroid']);
    at += (v[1].startsWith('mat') ? Number(v[1][3]) : 1) * (v[2] || 1);
  });
  if (vert) s.attributes.forEach(([n, type], i) => lines.push(`layout(location = ${i}) in ${type} ${n};`));
  else if (stage === 'frag' && uses(body, 'gl_FragColor')) { lines.push('layout(location = 0) out vec4 outColour;'); body = body.replace(/\bgl_FragColor\b/g, 'outColour'); }
  names.forEach(([n, full]) => { if (uses(body, n)) lines.push(`#define ${n} ${full}`); });
  // GL has the depth from -1 to 1, and its first row of pixels at the bottom
  if (vert) body = `${body.replace(/\bvoid\s+main\s*\(\s*(?:void)?\s*\)/, 'void draw()')}\nvoid main() { draw(); gl_Position.y *= S.uFlip; gl_Position.z = (gl_Position.z + gl_Position.w) * 0.5; }`;
  return [`${lines.join('\n')}\n${body}`, between];
}

/** On to WGSL. The optimiser clears away what is never used and works out what is fixed: the texts get a third shorter. */
async function wgsl([text, between], stage) {
  const spirv = await tool('glslangValidator', (f, t) => ['-V', '--target-env', 'vulkan1.0', '-S', stage, '-o', t, f], text, stage, 'spv');
  const small = await tool('spirv-opt', (f, t) => ['-O', f, '-o', t], spirv, 'spv', 'spv');
  const out = (await tool('naga', (f, t) => ['--keep-coordinate-space', f, t], small, 'spv', 'wgsl')).toString();
  let clean = out.replace(/^ +/gm, '').replace(/\n+/g, '\n').replace(/(textureSample\w*\([^;]*?, i32\([^()]+)\)/g, '$1 + 0.5f)'); // GL takes the nearest layer of a stack, not the one below
  const [open, close] = stage === 'vert' ? [clean.indexOf('struct VertexOutput'), '}'] : [clean.indexOf('@fragment'), '->'];
  const end = clean.indexOf(close, open);
  between.forEach(([n, how]) => { clean = clean.slice(0, open) + clean.slice(open, end).replace(`@location(${n}) `, `@location(${n}) @interpolate(${how}) `) + clean.slice(end); });
  return clean;
}

// ---- what the game draws with ----
/** Goes through all places and animals and lists every shader that was made on the way. */
async function collect() {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const server = await serve();
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const three = readFileSync(path.join(root, 'game/vendor/three.module.js'), 'utf8');
  // every material reports itself, and the files that made it
  const spy = `const set = ShaderMaterial.prototype.setValues; globalThis.made = [];
    ShaderMaterial.prototype.setValues = function (v) { set.call(this, v); globalThis.made.push([this, new Error().stack]); };`;
  const visit = async (places, quality) => {
    const page = await browser.newPage({ viewport: { width: 96, height: 64 } });
    page.on('pageerror', (e) => { throw e; });
    await page.route('**/vendor/three.module.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `${three}\n${spy}` }));
    await page.goto(`http://localhost:${server.address().port}/?gpu=webgl&quality=${quality}&place=${places[0]}`);
    await page.waitForFunction(() => window.game?.g.life, null, { timeout: 60000 });
    const list = await page.evaluate(async (ids) => {
      const { game, made } = window;
      const { g } = game;
      window.requestAnimationFrame = () => 0; // from here on only we move the world, and nothing is drawn
      game.view.draw = () => {};
      for (const id of ids) {
        await game.open(id); // eslint-disable-line no-await-in-loop
        for (const animal of g.place.animals) {
          game.settle(animal);
          await game.view.herd.dress(animal).catch(() => {}); // eslint-disable-line no-await-in-loop
          // the game may be loading the sharp skin already, and only then its shader is made, with that of a coat
          const body = game.view.herd.kinds[animal];
          for (let i = 0; i < 200 && body?.hero && !body.lods[0].mesh.material.defines.BUMPS; i += 1) await new Promise((r) => { setTimeout(r, 50); }); // eslint-disable-line no-await-in-loop
          game.start();
          const p = g.player;
          // what is built only when it is needed
          if (animal === 'florida_panther') p.kill = { c: g.life.all[0], x: p.x, z: p.z, h: p.h, yaw: 0, t: 0, from: p, to: p, meals: 0, rakes: 1 };
          if (animal === 'marsh_rabbit') p.nest = { x: p.x, z: p.z, h: p.h, open: true, grass: 1, fur: false, shut: false };
          for (let i = 0; i < 30; i += 1) game.step(0.05);
        }
      }
      const { U } = await import('/js/light.js');
      // the finest grass is made only for WebGPU
      const [{ default: Grass }, { QUALITY }] = await Promise.all(['/js/grass.js', '/js/view.js'].map((f) => import(f)));
      new Grass(g.place, game.view.land, QUALITY.ultra); // eslint-disable-line no-new
      // the depth of many samples is read only by WebGPU
      made.filter(([m]) => m.defines?.AIR).forEach(([m, stack]) => made.push([{ ...m, uniforms: m.uniforms, vertexShader: m.vertexShader, fragmentShader: m.fragmentShader, defines: { ...m.defines, MANY: 1 } }, stack]));
      return made.map(([m, stack]) => ({
        vertex: m.vertexShader, fragment: m.fragmentShader, defines: m.defines, own: Object.keys(m.uniforms).filter((k) => m.uniforms[k] !== U[k]), from: [...stack.matchAll(/\/(js\/[\w/]+\.js)/g)].map((f) => f[1]),
      }));
    }, places);
    await page.close();
    return list;
  };
  try {
    const ids = Object.keys(PLACES);
    const third = Math.ceil(ids.length / 3);
    return (await Promise.all([visit(ids.slice(0, third), 'high'), visit(ids.slice(third, third * 2), 'high'), visit(ids.slice(third * 2), 'high'), visit(ids.slice(0, 1), 'low')])).flat();
  } finally { await browser.close(); server.close(); }
}

/** All files of the game that hold shaders, with their text. */
const holders = () => readdirSync(path.join(root, 'game/js'), { recursive: true }).filter((f) => f.endsWith('.js') && !/^xr/.test(f)).sort() // rooms and headsets are always drawn with WebGL
  .map((f) => [f.replaceAll('\\', '/'), readFileSync(path.join(root, 'game/js', f), 'utf8').replaceAll('\r', '')]).filter(([, text]) => /gl_Position|gl_FragColor|\buniform (float|int|vec|mat|sampler)/.test(text));

/** Changes with every shader; tests/shaders.test.mjs compares it. */
export const mark = () => createHash('sha256').update(holders().flat().join('\n')).digest('hex').slice(0, 16);

async function main() {
  const made = await collect();
  const never = holders().filter(([f, text]) => /new THREE\.ShaderMaterial\(|\bsurface\(\{|\bpaint\(/.test(text) && !made.some((m) => m.from.includes(`js/${f}`)));
  if (never.length) throw new Error(`Nothing was drawn with the shaders in ${never.map(([f]) => f).join(', ')}. Show collect() in this file how to reach them.`);
  const kinds = new Map();
  made.forEach((m) => {
    const key = keyOf(m);
    const old = kinds.get(key);
    if (old && old.own.join() !== m.own.join()) throw new Error(`One shader with different values of its own: ${old.own} and ${m.own}`);
    kinds.set(key, m);
  });
  const keys = [...kinds.keys()].sort();
  const all = await Promise.all(keys.map((k) => read(kinds.get(k))));
  // what several shaders have in common lies in one block
  const common = new Map();
  all.forEach((s) => s.uniforms.filter(([n]) => !s.own.has(n)).forEach((u) => {
    if (common.has(u[0]) && common.get(u[0]).join() !== u.join()) throw new Error(`${u[0]} is declared in two ways`);
    common.set(u[0], u);
  }));
  const list = [...common.values()].sort(([a], [b]) => (a < b ? -1 : 1));
  const shared = { values: [...CAMERA, ...list.filter((u) => !TEXTURES[u[1]])], textures: list.filter((u) => TEXTURES[u[1]]) };
  const { fields, size } = block(shared.values);
  const code = [];
  const put = (text) => { const i = code.indexOf(text); return i < 0 ? code.push(text) - 1 : i; };
  const shaders = {};
  const texts = await Promise.all(all.map((s) => Promise.all(Object.keys(s.body).map((stage) => wgsl(write(s, stage, shared), stage)))));
  all.forEach((s, i) => {
    const [vert, frag = ''] = texts[i];
    const own = s.uniforms.filter(([n, type]) => s.own.has(n) && TEXTURES[type]);
    const has = (n) => [vert, frag].some((t) => uses(t, n));
    const mine = block(s.mine);
    shaders[keys[i]] = {
      code: texts[i].map(put),
      two: /@location\(1\)/.test(frag.slice(frag.indexOf('@fragment')).split('->')[1] ?? '') || frag.includes('struct FragmentOutput'), // writes into two pictures at once
      size: mine.size,
      fields: mine.fields,
      // name, kind, binding, and whether it is looked up without a sampler
      textures: own.map(([n, type], k) => [n, SHORT[type], k * 2 + 1, !has(`${n}_s`)]).filter(([n]) => has(`${n}_t`)),
      stores: s.stores,
      attributes: s.body.comp ? [] : [...vert.slice(vert.indexOf('@vertex')).split('->')[0].matchAll(/@location\((\d+)\)/g)].map(([, n]) => [s.attributes[n][0], Number(n)]),
    };
  });
  writeFileSync(path.join(root, 'game/data/shaders.json'), JSON.stringify({ mark: mark(), shared: { size, fields, textures: shared.textures.map(([n, type]) => [n, SHORT[type]]) }, code, shaders }));
  console.log(`${keys.length} shaders, ${code.length} parts, ${Math.round(code.join('').length / 1024)} KB`);
}

// it tries to clear away more than once: after a mistake other parts may still be writing
if (process.argv[1] === fileURLToPath(import.meta.url)) try { await main(); } finally { if (work) rmSync(work, { recursive: true, maxRetries: 5 }); }
