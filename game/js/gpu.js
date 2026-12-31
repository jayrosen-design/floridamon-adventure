// Draws the game with WebGPU. It has the few methods of THREE.WebGLRenderer that the game uses, so that the rest of the game need not know which of the two draws.
// The shaders stay GLSL: tools/shaders.mjs translates them into data/shaders.json. As in GL the first row of a picture is its lowest one, so all but the canvas is drawn upside down (uFlip).
import * as THREE from 'three';
import Data from './gpu_data.js';
import { U } from './light.js';

const STEP = 256; // blocks of values start at multiples of this
const ROOM = 4 << 20; // bytes for the values of one frame // eslint-disable-line no-bitwise
const ALL = 7; // seen by every kind of shader

/** The name of a shader in data/shaders.json. */
export function keyOf({ vertex, fragment, defines }) {
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  const text = `${JSON.stringify(defines ?? {})}\n${vertex}\n${fragment}`;
  for (let i = 0; i < text.length; i += 1) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } // eslint-disable-line no-bitwise
  return [a, b].map((n) => (n >>> 0).toString(36)).join('_'); // eslint-disable-line no-bitwise
}

// ---- values for the shaders ----
/** Writes one value into a block. at: where, counted in numbers of four bytes. */
function put(f, whole, at, type, v, many) {
  if (type === 'float') f[at] = v; // eslint-disable-line no-param-reassign
  else if (type === 'int') whole[at] = v; // eslint-disable-line no-param-reassign
  else if (type === 'mat3') for (let i = 0; i < 9; i += 1) f[at + Math.floor(i / 3) * 4 + (i % 3)] = v.elements[i]; // eslint-disable-line no-param-reassign
  else if (v.toArray) v.toArray(f, at);
  else if (v[0]?.toArray) { const n = type === 'mat4' ? 16 : 4; for (let i = 0; i < Math.min(many, v.length); i += 1) v[i].toArray(f, at + i * n); } else f.set(v, at);
}

// ---- how a material is drawn ----
const FACTORS = { [THREE.ZeroFactor]: 'zero', [THREE.OneFactor]: 'one', [THREE.SrcColorFactor]: 'src', [THREE.OneMinusSrcColorFactor]: 'one-minus-src', [THREE.SrcAlphaFactor]: 'src-alpha', [THREE.OneMinusSrcAlphaFactor]: 'one-minus-src-alpha', [THREE.DstColorFactor]: 'dst', [THREE.OneMinusDstColorFactor]: 'one-minus-dst', [THREE.DstAlphaFactor]: 'dst-alpha', [THREE.OneMinusDstAlphaFactor]: 'one-minus-dst-alpha' };
const mix = (srcFactor, dstFactor) => ({ operation: 'add', srcFactor, dstFactor });

function blendOf(m) {
  if (m.blending === THREE.NoBlending || (m.blending === THREE.NormalBlending && !m.transparent)) return undefined;
  if (m.blending === THREE.NormalBlending) return { color: mix('src-alpha', 'one-minus-src-alpha'), alpha: mix('one', 'one-minus-src-alpha') };
  if (m.blending === THREE.AdditiveBlending) return { color: mix('src-alpha', 'one'), alpha: mix('one', 'one') };
  if (m.blending !== THREE.CustomBlending || m.blendEquation !== THREE.AddEquation) throw new Error('This blending is not made for WebGPU yet');
  return { color: mix(FACTORS[m.blendSrc], FACTORS[m.blendDst]), alpha: mix(FACTORS[m.blendSrcAlpha ?? m.blendSrc], FACTORS[m.blendDstAlpha ?? m.blendDst]) };
}

// the order of three.js: first by hand, then what shares a material, then near before far. What one can see through goes from far to near
const solidFirst = (a, b) => a.group - b.group || a.o.renderOrder - b.o.renderOrder || a.m.id - b.m.id || a.z - b.z || a.o.id - b.o.id;
const farFirst = (a, b) => a.group - b.group || a.o.renderOrder - b.o.renderOrder || b.z - a.z || a.o.id - b.o.id;

export default class Gpu {
  constructor(canvas, device, shaders) {
    this.domElement = canvas;
    this.device = device;
    this.shaders = shaders;
    this.autoClear = true;
    this.info = {
      autoReset: true, programs: [], memory: { geometries: 0, textures: 0 }, render: { frame: 0, calls: 0, triangles: 0 }, reset() { Object.assign(this.render, { calls: 0, triangles: 0 }); },
    };
    this.format = navigator.gpu.getPreferredCanvasFormat();
    this.context = canvas.getContext('webgpu');
    this.context.configure({ device, format: this.format, alphaMode: 'opaque' });
    this.turn = 1; // counts the lists of commands
    this.encoder = null;
    this.trash = []; // goes as soon as nothing drawn needs it any more
    this.data = new Data(this);
    this.missing = new Set(); // shaders that nobody translated
    this.clearColor = new THREE.Color(0);
    this.clearAlpha = 1;
    this.target = null;
    this.wipe = false; // clear() was called, and nothing drawn since
    this.ratio = 1;
    this.numbers = new Float32Array(ROOM / 4);
    this.whole = new Int32Array(this.numbers.buffer);
    this.at = 0;
    this.ring = device.createBuffer({ size: ROOM, usage: 0x48 }); // uniform, copy
    this.modules = [];
    this.layouts = new Map();
    this.materials = new WeakMap();
    this.commons = new Map();
    this.pointers = { frustum: new THREE.Frustum(), view: new THREE.Matrix4(), model: new THREE.Matrix4(), normal: new THREE.Matrix3(), at: new THREE.Vector4() };
    this.eye = new THREE.Vector3();
    const { shared } = shaders;
    this.common = this.layout(shared.size, shared.textures.map(([, kind], i) => [null, kind, i * 2 + 1, false]));
  }

  // ---- the same as in THREE.WebGLRenderer ----
  setPixelRatio(ratio) { this.ratio = ratio; }

  setSize(w, h) { Object.assign(this.domElement, { width: Math.floor(w * this.ratio), height: Math.floor(h * this.ratio) }); }

  setClearColor(colour, alpha = 1) { this.clearColor.set(colour); this.clearAlpha = alpha; }

  getClearColor(out) { return out.copy(this.clearColor); }

  getClearAlpha() { return this.clearAlpha; }

  getRenderTarget() { return this.target; }

  setRenderTarget(target) { if (target !== this.target) this.settle(); this.target = target; }

  clear() { this.wipe = true; }

  dispose() { this.over = true; this.flush(); this.device.destroy(); }

  // ---- commands ----
  /** The list of commands that is being written. It goes to the card when the game is done with the frame. */
  open() {
    if (!this.encoder) { this.encoder = this.device.createCommandEncoder(); queueMicrotask(() => this.flush()); }
    return this.encoder;
  }

  /** Sends all that was drawn so far. */
  flush() {
    this.settle();
    if (!this.encoder) return;
    if (this.at) this.device.queue.writeBuffer(this.ring, 0, this.numbers, 0, this.at / 4);
    this.device.queue.submit([this.encoder.finish()]);
    this.encoder = null;
    this.at = 0;
    this.turn += 1;
    this.trash.forEach((r) => r.destroy());
    this.trash.length = 0;
  }

  discard(resource) { if (this.encoder) this.trash.push(resource); else resource.destroy(); }

  /** Clears a target into which nothing was drawn after clear(). */
  settle() { if (this.wipe) this.begin(true).end(); }

  /** Room for a block of values. */
  room(size) { const { at } = this; this.at = Math.ceil((at + size) / STEP) * STEP; return at; }

  /** Starts to draw into the target. */
  begin(clear) {
    const { target, clearColor: c, clearAlpha: a } = this;
    const loadOp = clear ? 'clear' : 'load';
    const clearValue = [c.r, c.g, c.b, a];
    this.wipe = false;
    const encoder = this.open();
    if (!target) return encoder.beginRenderPass({ colorAttachments: [{ view: this.context.getCurrentTexture().createView(), loadOp, clearValue, storeOp: 'store' }] });
    const t = this.data.target(target);
    const last = clear && this.autoClear; // of the many samples only their mean is kept
    const pass = encoder.beginRenderPass({
      colorAttachments: t.pictures.map((p, i) => ({ view: (t.many[i] ?? p).one, resolveTarget: t.many[i] && p.one, loadOp, clearValue, storeOp: t.many[i] && last ? 'discard' : 'store' })),
      ...(t.deep && { depthStencilAttachment: { view: t.deep.one, depthLoadOp: loadOp, depthClearValue: 1, depthStoreOp: last && !target.depthTexture ? 'discard' : 'store' } }),
    });
    const { x, y, z: w, w: h } = target.viewport;
    pass.setViewport(x, y, Math.min(w, t.width - x), Math.min(h, t.height - y), 0, 1);
    t.pictures.forEach((p) => { p.stale = p.mips > 1; p.used = this.turn; }); // eslint-disable-line no-param-reassign
    return pass;
  }

  // ---- shaders ----
  /** textures: name, kind, binding, and whether it is read without a sampler. stores: name, binding, and whether the shader writes into it. */
  layout(size, textures, stores = []) {
    const key = `${size > 0} ${textures.map(([, ...t]) => t)} ${stores.map(([, ...t]) => t)}`;
    if (!this.layouts.has(key)) {
      const entries = size ? [{ binding: 0, visibility: ALL, buffer: { hasDynamicOffset: true } }] : [];
      textures.forEach(([, kind, binding, bare]) => {
        entries.push({ binding, visibility: ALL, texture: { sampleType: kind === 'shadow' ? 'depth' : `${bare ? 'unfilterable-' : ''}float`, viewDimension: kind === 'array' ? '2d-array' : '2d' } }); // eslint-disable-line no-nested-ternary
        if (!bare) entries.push({ binding: binding + 1, visibility: ALL, sampler: { type: kind === 'shadow' ? 'comparison' : 'filtering' } });
      });
      stores.forEach(([, binding, writes]) => entries.push({ binding, visibility: writes ? 4 : 5, buffer: { type: writes ? 'storage' : 'read-only-storage' } }));
      this.layouts.set(key, this.device.createBindGroupLayout({ entries }));
    }
    return this.layouts.get(key);
  }

  /** The values and pictures of one shader, bound together. pictures: as many as textures. buffers: as many as stores. */
  bind(layout, size, textures, pictures, stores = [], buffers = []) {
    const entries = size ? [{ binding: 0, resource: { buffer: this.ring, size } }] : [];
    textures.forEach(([, , binding, bare], i) => { entries.push({ binding, resource: pictures[i].view }); if (!bare) entries.push({ binding: binding + 1, resource: pictures[i].sampler }); });
    stores.forEach(([, binding], i) => entries.push({ binding, resource: { buffer: buffers[i].buffer } }));
    return this.device.createBindGroup({ layout, entries });
  }

  module(i) { this.modules[i] ??= this.device.createShaderModule({ code: `diagnostic(off, derivative_uniformity);\n${this.shaders.code[i]}` }); return this.modules[i]; } // GL lets pictures be asked anywhere, also behind an if

  /** What is kept about a material: its shader, and how it is drawn. */
  material(m) {
    let r = this.materials.get(m);
    if (r) return r;
    const key = keyOf({ vertex: m.vertexShader, fragment: m.fragmentShader, defines: m.defines });
    const shader = this.shaders.shaders[key];
    if (!shader) { this.missing.add(key); console.error(`Shader ${key} is not in data/shaders.json. Run node tools/shaders.mjs.`, (m.fragmentShader || m.vertexShader).slice(-300)); r = { shader: null }; } else {
      if (!shader.name) {
        shader.name = key;
        shader.layout = this.layout(shader.size, shader.textures, shader.stores);
        const bare = !shader.size && !shader.textures.length && !shader.stores.length;
        shader.pipeline = this.device.createPipelineLayout({ bindGroupLayouts: bare ? [this.common] : [this.common, shader.layout] });
        shader.bare = bare;
        this.info.programs.push(key);
      }
      r = { shader, pipelines: new Map(), bound: [], group: null };
    }
    this.materials.set(m, r);
    return r;
  }

  /** The buffers of a body in the order the shader wants them. */
  corners(g, shader) {
    g.shapes ??= new Map(); // eslint-disable-line no-param-reassign
    let c = g.shapes.get(shader);
    const now = shader.attributes.map(([name]) => { const a = g.attributes[name]; return a ? this.data.buffer(a) : null; });
    if (!c || now.some((b, i) => b !== c.list[i])) {
      const buffers = shader.attributes.map(([, shaderLocation], i) => { const b = now[i]; return b ? { arrayStride: b.stride, stepMode: b.step, attributes: [{ shaderLocation, offset: 0, format: b.format }] } : { arrayStride: 0, attributes: [{ shaderLocation, offset: 0, format: 'float32' }] }; });
      c = { list: now, buffers, key: buffers.map((b) => `${b.arrayStride}${b.stepMode?.[0]}${b.attributes[0].format}`).join() };
      g.shapes.set(shader, c);
    }
    return c;
  }

  pipeline(r, m, c, target, mirrored) {
    const key = `${c.key} ${target?.key} ${mirrored} ${m.side}`;
    let p = r.pipelines.get(key);
    if (p) return p;
    const { shader } = r;
    const upright = !target; // see uFlip
    const turned = mirrored !== (m.side === THREE.BackSide);
    const blend = blendOf(m);
    p = this.device.createRenderPipeline({
      layout: shader.pipeline,
      vertex: { module: this.module(shader.code[0]), buffers: c.buffers },
      fragment: { module: this.module(shader.code[1]), targets: (target?.formats ?? [this.format]).map((format, i) => ({ format, blend, writeMask: i && !shader.two ? 0 : 15 })) },
      primitive: { topology: 'triangle-list', frontFace: upright === turned ? 'cw' : 'ccw', cullMode: m.side === THREE.DoubleSide ? 'none' : 'back' },
      multisample: { count: target?.samples ?? 1 },
      ...(target?.deep && { depthStencil: { format: 'depth24plus', depthWriteEnabled: m.depthTest && m.depthWrite, depthCompare: m.depthTest ? 'less-equal' : 'always', ...(m.polygonOffset && { depthBias: m.polygonOffsetUnits, depthBiasSlopeScale: m.polygonOffsetFactor }) } }),
    });
    r.pipelines.set(key, p);
    return p;
  }

  // ---- one picture ----
  /** Everything in view, in the order in which it is drawn. */
  list(scene, camera) {
    const { frustum, view, at } = this.pointers;
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(view);
    const [solid, clear] = [[], []];
    const walk = (o, group) => {
      if (!o.visible) return;
      const on = o.layers.test(camera.layers);
      const g = on && o.isGroup ? o.renderOrder : group;
      if (on && o.isMesh && o.material.visible && (!o.frustumCulled || frustum.intersectsObject(o))) {
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        const { center: c } = o.geometry.boundingSphere;
        at.set(c.x, c.y, c.z, 1).applyMatrix4(o.matrixWorld).applyMatrix4(view);
        (o.material.transparent ? clear : solid).push({ o, m: o.material, g: o.geometry, group: g, z: at.z });
      }
      o.children.forEach((c) => walk(c, g));
    };
    walk(scene, 0);
    return [...solid.sort(solidFirst), ...clear.sort(farFirst)];
  }

  render(scene, camera) {
    if (scene.matrixWorldAutoUpdate) scene.updateMatrixWorld();
    if (!camera.parent && camera.matrixWorldAutoUpdate) camera.updateMatrixWorld();
    if (this.info.autoReset) this.info.reset();
    this.info.render.frame += 1;
    const { data, target } = this;
    const goal = target && data.target(target);
    const list = this.list(scene, camera).filter((d) => { d.r = this.material(d.m); return d.r.shader; }); // eslint-disable-line no-param-reassign
    const [pictures, from] = this.ready(list, camera);
    const pass = this.begin(this.wipe || this.autoClear);
    pass.setBindGroup(0, this.group(pictures), [from]);
    let [last, bound] = [null, null];
    list.forEach((d) => {
      const { o, m, g, r } = d;
      const { shader } = r;
      const { index, drawRange } = g;
      const total = index ? index.count : g.attributes.position?.count ?? 0;
      const start = Math.max(0, drawRange.start);
      const count = Math.min(total, drawRange.start + drawRange.count) - start;
      const many = g.isInstancedBufferGeometry ? g.instanceCount : 1;
      if (count <= 0 || many <= 0) return;
      const c = this.corners(g, shader);
      const p = this.pipeline(r, m, c, goal, o.matrixWorld.determinant() < 0);
      if (p !== last) { pass.setPipeline(p); last = p; }
      if (!shader.bare) {
        pass.setBindGroup(1, this.own(d), shader.size ? [this.values(shader, m, o, camera)] : []);
      }
      if (bound !== c) { c.list.forEach((b, i) => { pass.setVertexBuffer(i, b?.buffer ?? data.nothing); if (b) b.used = this.turn; }); bound = c; }
      if (index) {
        const b = data.buffer(index, 'index');
        b.used = this.turn;
        pass.setIndexBuffer(b.buffer, b.format);
        if (g.indirect) pass.drawIndexedIndirect(data.buffer(g.indirect.counts, 'counts').buffer, g.indirect.offset); else pass.drawIndexed(count, many, start);
      } else pass.draw(count, many, start);
      this.info.render.calls += 1;
      if (!g.indirect) this.info.render.triangles += (count / 3) * many; // else only the card knows
    });
    pass.end();
  }

  /** Brings everything to the card that the list needs: this may send off what was drawn before. Then writes the values that all shaders share, and tells where they lie. */
  ready(list, camera) {
    const { data, target, numbers, whole, shaders: { shared } } = this;
    if (this.at + (list.length + 2) * STEP * 4 > ROOM) this.flush();
    const seen = new Set();
    const fresh = (t, kind) => (!t || (target && t.renderTarget === target) ? data.empty[kind] : data.texture(t, kind)); // nobody can read what is being drawn
    list.forEach((d) => {
      const { m, g, r: { shader } } = d;
      if (!seen.has(g)) { seen.add(g); data.geometry(g); }
      d.pictures = shader.textures.map(([name, kind]) => fresh(m.uniforms[name].value, kind)); // eslint-disable-line no-param-reassign
      d.buffers = shader.stores.map(([name]) => data.buffer(m.uniforms[name].value, m.uniforms[name].value === g.indirect?.counts ? 'counts' : 'store')); // eslint-disable-line no-param-reassign
    });
    const pictures = shared.textures.map(([name, kind]) => fresh(U[name].value, kind));
    this.open();
    [...pictures, ...list.flatMap((d) => [...d.pictures, ...d.buffers])].forEach((p) => { p.used = this.turn; });
    const from = this.room(shared.size);
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    const seenBy = { viewMatrix: camera.matrixWorldInverse, projectionMatrix: camera.projectionMatrix, cameraPosition: this.eye, uFlip: target ? -1 : 1 };
    shared.fields.forEach(([name, type, at, many]) => { const v = seenBy[name] ?? U[name]?.value; if (v !== undefined && v !== null) put(numbers, whole, (from + at) / 4, type, v, many); });
    return [pictures, from];
  }

  /** What belongs to one material: its pictures and buffers. */
  own({ r, pictures, buffers }) {
    const all = [...pictures, ...buffers];
    if (!r.group || all.some((x, i) => x !== r.bound[i])) { const { shader } = r; r.group = this.bind(shader.layout, shader.size, shader.textures, pictures, shader.stores, buffers); r.bound = all; } // eslint-disable-line no-param-reassign
    return r.group;
  }

  /** Lets the card work something out before it is drawn. jobs: m, a material whose vertexShader is the program; g, the body it is for; groups, how often it runs. */
  compute(jobs, camera) {
    const list = jobs.map((j) => ({ ...j, r: this.material(j.m) })).filter((d) => d.r.shader);
    if (!list.length) return;
    const [pictures, from] = this.ready(list, camera);
    const pass = this.encoder.beginComputePass();
    pass.setBindGroup(0, this.group(pictures), [from]);
    list.forEach((d) => {
      const { shader } = d.r;
      shader.program ??= this.device.createComputePipeline({ layout: shader.pipeline, compute: { module: this.module(shader.code[0]) } });
      pass.setPipeline(shader.program);
      pass.setBindGroup(1, this.own(d), [this.values(shader, d.m, null, camera)]);
      pass.dispatchWorkgroups(...d.groups);
    });
    pass.end();
  }

  /** The pictures that all shaders share. They change only with the place. */
  group(pictures) {
    const { shared } = this.shaders;
    if (!this.commonGroup || pictures.some((p, i) => p !== this.commonGroup.pictures[i])) {
      const old = this.otherGroup;
      this.otherGroup = this.commonGroup; // the shadow map is drawn without itself, so there are two that take turns
      this.commonGroup = old && pictures.every((p, i) => p === old.pictures[i]) ? old : { pictures, group: this.bind(this.common, shared.size, shared.textures.map(([, kind], i) => [null, kind, i * 2 + 1, false]), pictures) };
    }
    return this.commonGroup.group;
  }

  /** The own values of a material and where the body stands. */
  values(shader, m, o, camera) {
    const { numbers, whole, pointers } = this;
    const from = this.room(shader.size);
    shader.fields.forEach(([name, type, at, many]) => {
      let v;
      if (name === 'modelMatrix') v = o.matrixWorld;
      else if (name === 'modelViewMatrix') v = pointers.model.multiplyMatrices(camera.matrixWorldInverse, o.matrixWorld);
      else if (name === 'normalMatrix') v = pointers.normal.getNormalMatrix(pointers.model.multiplyMatrices(camera.matrixWorldInverse, o.matrixWorld));
      else v = m.uniforms[name].value;
      if (v !== null && v !== undefined) put(numbers, whole, (from + at) / 4, type, v, many);
    });
    return from;
  }
}

// ---- the start ----
const NOTE = 'floridamon-adventures-gpu'; // the browser with which WebGPU failed, and when

/** WebGPU failed while the game ran: from now on WebGL draws, until the browser is a new one or a month has passed. */
function giveUp(why) {
  console.error('WebGPU failed, going on with WebGL.', why);
  try { localStorage.setItem(NOTE, JSON.stringify({ browser: navigator.userAgent, when: Date.now() })); } catch { /* storage is off */ }
  const url = new URL(window.location.href);
  url.searchParams.set('gpu', 'webgl');
  window.location.replace(url);
}

/** A renderer with WebGPU, or null when WebGL has to draw. forced: also where only the processor would draw, or where it failed before. */
export async function openGpu(canvas, forced) {
  try {
    const note = JSON.parse(localStorage.getItem(NOTE) ?? '{}');
    if (!forced && note.browser === navigator.userAgent && Date.now() - note.when < 30 * 864e5) return null;
  } catch { /* storage is off */ }
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter || (adapter.info?.isFallbackAdapter && !forced)) return null;
  const [device, shaders] = await Promise.all([adapter.requestDevice(), fetch('data/shaders.json').then((r) => r.json())]);
  device.onuncapturederror = ({ error }) => giveUp(error.message);
  // the canvas comes last: once it belongs to WebGPU, WebGL cannot have it any more
  let gpu;
  try { gpu = new Gpu(canvas, device, shaders); } catch (e) { giveUp(e); return new Promise(() => {}); }
  device.lost.then(({ message }) => { if (!gpu.over) giveUp(message); });
  return gpu;
}
