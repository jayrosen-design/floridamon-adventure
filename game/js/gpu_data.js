// Buffers and pictures on the graphics card, for gpu.js. They follow the versions of three.js, so that the game changes its data in the usual way.
import * as THREE from 'three';

const { Float32BufferAttribute, SRGBColorSpace } = THREE;
const COPY = 0x08;
const USES = { vertex: 0x20, index: 0x10, store: 0x80, counts: 0x180 }; // counts: what drawIndexedIndirect reads
const TEXTURE = { COPY: 0x02, SAMPLED: 0x04, TARGET: 0x10 };

// ---- numbers of the corners ----
const DIRECT = { Int8Array: 'snorm8x', Uint8Array: 'unorm8x', Int16Array: 'snorm16x', Uint16Array: 'unorm16x' };

/** The format in which the card can read an attribute as it is, or null. */
function formatOf({ array, itemSize: n, normalized }) {
  if (array instanceof Float32Array) return n === 1 ? 'float32' : `float32x${n}`;
  const small = DIRECT[array.constructor.name];
  return normalized && small && (n === 4 || (n === 2 && array.BYTES_PER_ELEMENT === 2)) ? `${small}${n}` : null;
}

/** What no format fits becomes plain floats. */
function floats(a) {
  const list = new Float32Array(a.count * a.itemSize);
  for (let i = 0; i < a.count; i += 1) for (let k = 0; k < a.itemSize; k += 1) list[i * a.itemSize + k] = a.getComponent(i, k);
  return new Float32BufferAttribute(list, a.itemSize);
}

// ---- pictures ----
const WRAP = { [THREE.RepeatWrapping]: 'repeat', [THREE.MirroredRepeatWrapping]: 'mirror-repeat', [THREE.ClampToEdgeWrapping]: 'clamp-to-edge' };
const { HalfFloatType: HALF, FloatType: FLOAT, UnsignedByteType: BYTE, RGBAFormat: RGBA, RedFormat: RED } = THREE;
const KINDS = [[BYTE, RGBA, 'rgba8unorm', 4], [HALF, RGBA, 'rgba16float', 8], [FLOAT, RGBA, 'rgba32float', 16], [HALF, RED, 'r16float', 2], [BYTE, RED, 'r8unorm', 1], [FLOAT, RED, 'r32float', 4]];

/** The format of a picture and the bytes of one point. */
function kindOf(t) {
  const [, , format, bytes] = KINDS.find(([type, form]) => type === t.type && form === t.format) ?? (() => { throw new Error(`No WebGPU format for texture type ${t.type}, format ${t.format}`); })();
  return [t.colorSpace === SRGBColorSpace ? `${format}-srgb` : format, bytes];
}
const wantsMips = (t) => t.generateMipmaps && t.minFilter !== THREE.LinearFilter && t.minFilter !== THREE.NearestFilter;

// each size is made from the next larger one
const HALVE = /* wgsl */`
struct Corner { @builtin(position) at: vec4f, @location(0) uv: vec2f }
@vertex fn corner(@builtin(vertex_index) i: u32) -> Corner { let p = vec2f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0); return Corner(vec4f(p, 0.0, 1.0), vec2f(p.x, -p.y) * 0.5 + 0.5); }
@group(0) @binding(0) var from_: texture_2d<f32>;
@group(0) @binding(1) var soft: sampler;
@fragment fn point(c: Corner) -> @location(0) vec4f { return textureSampleLevel(from_, soft, c.uv, 0.0); }`;

export default class Data {
  /** gpu: the renderer. It has the device, the open list of commands, and flush(). */
  constructor(gpu) {
    this.gpu = gpu;
    this.device = gpu.device;
    this.buffers = new WeakMap(); // attribute: its buffer
    this.known = new WeakSet(); // geometries that say when they go
    this.textures = new WeakMap(); // texture: its picture on the card
    this.targets = new WeakMap();
    this.samplers = new Map();
    this.halvers = new Map();
    this.memory = gpu.info.memory;
    // what a shader gets where the game has nothing to give
    this.nothing = this.device.createBuffer({ size: 16, usage: USES.vertex });
    const make = (format, layers, usage) => this.device.createTexture({ size: [1, 1, layers], format, usage: TEXTURE.SAMPLED | usage }); // eslint-disable-line no-bitwise
    const black = make('rgba8unorm', 1, TEXTURE.COPY);
    this.device.queue.writeTexture({ texture: black }, new Uint8Array([0, 0, 0, 255]), {}, [1, 1]);
    const plain = this.sampler({ wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.empty = {
      '2d': { view: black.createView(), sampler: plain },
      array: { view: make('rgba8unorm', 1, 0).createView({ dimension: '2d-array' }), sampler: plain },
      many: { view: this.device.createTexture({ size: [1, 1], format: 'depth24plus', sampleCount: 4, usage: TEXTURE.SAMPLED | TEXTURE.TARGET }).createView(), sampler: null }, // eslint-disable-line no-bitwise
      shadow: { view: make('depth24plus', 1, TEXTURE.TARGET).createView(), sampler: this.sampler({ compareFunction: THREE.LessEqualCompare, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }) },
    };
  }

  // ---- buffers ----
  /** Brings an attribute up to date on the card. use: one of USES. */
  buffer(attribute, use = 'vertex') {
    let b = this.buffers.get(attribute);
    if (attribute.bytes) { // room for what the card works out itself
      if (!b) { b = { buffer: this.device.createBuffer({ size: attribute.bytes, usage: USES.store }) }; this.buffers.set(attribute, b); }
      return b;
    }
    if (b && b.version === attribute.version) return b;
    if (b && b.length === attribute.array.length) { this.refresh(b, attribute); return b; }
    if (b) this.gpu.discard(b.buffer);
    let format = use === 'vertex' ? formatOf(attribute) : { Uint16Array: 'uint16', Uint32Array: 'uint32' }[attribute.array.constructor.name] ?? 'numbers';
    const odd = !format; // it needs another shape than the game keeps it in
    const source = odd ? floats(attribute) : attribute;
    if (odd) format = formatOf(source);
    const { array } = source;
    const buffer = this.device.createBuffer({ size: Math.max(4, Math.ceil(array.byteLength / 4) * 4), usage: USES[use] | COPY, mappedAtCreation: true }); // eslint-disable-line no-bitwise
    new array.constructor(buffer.getMappedRange(0, buffer.size)).set(array);
    buffer.unmap();
    const step = attribute.isInstancedBufferAttribute ? 'instance' : 'vertex';
    b = { buffer, format, odd, step, stride: array.BYTES_PER_ELEMENT * source.itemSize, length: attribute.array.length, version: attribute.version, used: 0 };
    attribute.clearUpdateRanges();
    this.buffers.set(attribute, b);
    return b;
  }

  refresh(b, attribute) {
    if (b.used === this.gpu.turn) this.gpu.flush(); // what was drawn so far still needs the old numbers
    const { array, updateRanges } = attribute;
    const { queue } = this.device;
    if (b.odd) queue.writeBuffer(b.buffer, 0, floats(attribute).array);
    else if (array.BYTES_PER_ELEMENT === 4 && updateRanges.length) updateRanges.forEach(({ start, count }) => { if (count) queue.writeBuffer(b.buffer, start * 4, array, start, Math.min(count, array.length - start)); });
    else if (array.byteLength % 4) { const whole = new array.constructor(b.buffer.size / array.BYTES_PER_ELEMENT); whole.set(array); queue.writeBuffer(b.buffer, 0, whole); } else queue.writeBuffer(b.buffer, 0, array);
    attribute.clearUpdateRanges();
    b.version = attribute.version; // eslint-disable-line no-param-reassign
  }

  /** Everything a body needs, brought up to date. The buffers go when the game lets go of the body. */
  geometry(g) {
    if (!this.known.has(g)) {
      this.known.add(g);
      this.memory.geometries += 1;
      const gone = () => {
        g.removeEventListener('dispose', gone);
        this.known.delete(g);
        this.memory.geometries -= 1;
        [g.index, ...Object.values(g.attributes), ...(g.owns ?? [])].forEach((a) => { const b = a && this.buffers.get(a); if (b) { this.gpu.discard(b.buffer); this.buffers.delete(a); } });
      };
      g.addEventListener('dispose', gone);
    }
    if (g.index) this.buffer(g.index, 'index');
    Object.values(g.attributes).forEach((a) => this.buffer(a));
  }

  // ---- pictures ----
  sampler({ wrapS = THREE.ClampToEdgeWrapping, wrapT = THREE.ClampToEdgeWrapping, minFilter, magFilter, anisotropy = 1, compareFunction }) {
    const near = (f) => ([THREE.NearestFilter, THREE.NearestMipmapNearestFilter, THREE.NearestMipmapLinearFilter].includes(f) ? 'nearest' : 'linear');
    const flat = minFilter === THREE.LinearFilter || minFilter === THREE.NearestFilter; // it never looks at the smaller sizes
    const smooth = minFilter === THREE.LinearMipmapLinearFilter && magFilter === THREE.LinearFilter;
    const how = {
      addressModeU: WRAP[wrapS], addressModeV: WRAP[wrapT], minFilter: near(minFilter), magFilter: near(magFilter), mipmapFilter: minFilter === THREE.LinearMipmapLinearFilter || minFilter === THREE.NearestMipmapLinearFilter ? 'linear' : 'nearest', lodMaxClamp: flat ? 0 : 32, maxAnisotropy: smooth ? anisotropy : 1,
    };
    if (compareFunction) how.compare = 'less-equal';
    const key = JSON.stringify(how);
    if (!this.samplers.has(key)) this.samplers.set(key, this.device.createSampler(how));
    return this.samplers.get(key);
  }

  /** The picture of a texture, up to date and with all its sizes. kind: what the shader expects. */
  texture(t, kind) {
    let p = t && this.textures.get(t);
    if (!p || p.version !== t.version) {
      if (!t || (!t.renderTarget && !t.version) || (t.renderTarget && !p)) return this.empty[kind]; // nothing there yet
      if (!t.renderTarget) p = this.upload(t, p);
    }
    if (p.stale) this.halve(p);
    return p;
  }

  upload(t, old) {
    const { image } = t;
    const [format, bytes] = kindOf(t);
    const [width, height, layers] = [image.width, image.height, t.isDataArrayTexture ? image.depth : 1];
    let p = old;
    if (p && (p.width !== width || p.height !== height || p.layers !== layers)) { this.gpu.discard(p.texture); p = null; }
    if (!p) {
      if (!old) {
        this.memory.textures += 1;
        const gone = () => { t.removeEventListener('dispose', gone); this.memory.textures -= 1; this.gpu.discard(this.textures.get(t).texture); this.textures.delete(t); };
        t.addEventListener('dispose', gone);
      }
      p = this.picture({ width, height, layers, format, mips: wantsMips(t), sampler: this.sampler(t), array: t.isDataArrayTexture });
      this.textures.set(t, p);
    } else if (p.used === this.gpu.turn) this.gpu.flush();
    const { queue } = this.device;
    if (image.data) queue.writeTexture({ texture: p.texture }, image.data, { bytesPerRow: width * bytes, rowsPerImage: height }, [width, height, layers]);
    else queue.copyExternalImageToTexture({ source: image, flipY: t.flipY && !(image instanceof ImageBitmap) }, { texture: p.texture }, [width, height]);
    p.version = t.version;
    p.stale = p.mips > 1;
    return p;
  }

  /** An empty picture on the card. */
  picture({ width, height, layers = 1, format, mips = false, samples = 1, sampler = null, array = false }) {
    const mipLevelCount = mips ? Math.floor(Math.log2(Math.max(width, height))) + 1 : 1;
    const usage = samples > 1 ? TEXTURE.TARGET : TEXTURE.SAMPLED | TEXTURE.COPY | (/32float|^r8/.test(format) ? 0 : TEXTURE.TARGET); // eslint-disable-line no-bitwise, no-nested-ternary
    const texture = this.device.createTexture({ size: [width, height, layers], format, mipLevelCount, sampleCount: samples, usage: format.startsWith('depth') ? TEXTURE.TARGET | TEXTURE.SAMPLED : usage }); // eslint-disable-line no-bitwise
    return { texture, view: texture.createView({ dimension: array ? '2d-array' : '2d' }), one: texture.createView({ dimension: '2d', mipLevelCount: 1, arrayLayerCount: 1 }), width, height, layers, format, mips: mipLevelCount, sampler, stale: false, version: 0, used: 0 };
  }

  /** Makes the smaller sizes of a picture. */
  halve(p) {
    const { device } = this;
    const { format, texture } = p;
    if (!this.halvers.has(format)) {
      this.half ??= { module: device.createShaderModule({ code: HALVE }), soft: device.createSampler({ minFilter: 'linear', magFilter: 'linear' }) };
      const { module } = this.half;
      this.halvers.set(format, device.createRenderPipeline({ layout: 'auto', vertex: { module }, fragment: { module, targets: [{ format }] } }));
    }
    const pipeline = this.halvers.get(format);
    const encoder = this.gpu.open();
    for (let layer = 0; layer < p.layers; layer += 1) {
      for (let level = 1; level < p.mips; level += 1) {
        const view = (baseMipLevel) => texture.createView({ dimension: '2d', baseMipLevel, mipLevelCount: 1, baseArrayLayer: layer, arrayLayerCount: 1 });
        const pass = encoder.beginRenderPass({ colorAttachments: [{ view: view(level), loadOp: 'clear', storeOp: 'store' }] });
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: view(level - 1) }, { binding: 1, resource: this.half.soft }] }));
        pass.draw(3);
        pass.end();
      }
    }
    p.stale = false; // eslint-disable-line no-param-reassign
    p.used = this.gpu.turn; // eslint-disable-line no-param-reassign
  }

  /** What a render target is made of: pictures, several samples of each point, and the depth. */
  target(t) {
    let r = this.targets.get(t);
    if (r && r.width === t.width && r.height === t.height) return r;
    const { width, height } = t;
    const samples = t.samples > 1 ? 4 : 1;
    const depth = t.depthTexture;
    const gone = () => {
      t.removeEventListener('dispose', gone);
      const old = this.targets.get(t);
      old.all.forEach((p) => this.gpu.discard(p.texture));
      this.memory.textures -= t.textures.length;
      [...t.textures, depth].forEach((x) => x && this.textures.delete(x));
      this.targets.delete(t);
    };
    if (r) gone();
    t.addEventListener('dispose', gone);
    this.memory.textures += t.textures.length;
    const pictures = t.textures.map((x) => {
      const p = this.picture({ width, height, format: kindOf(x)[0], mips: wantsMips(x), sampler: this.sampler(x) });
      p.version = x.version;
      this.textures.set(x, p);
      return p;
    });
    const many = samples > 1 ? pictures.map((p) => this.picture({ width, height, format: p.format, samples })) : [];
    const deep = t.depthBuffer || depth ? this.picture({ width, height, format: 'depth24plus', samples, sampler: depth && this.sampler(depth) }) : null;
    if (depth) { deep.version = depth.version; this.textures.set(depth, deep); }
    r = { width, height, samples, pictures, many, deep, formats: pictures.map((p) => p.format), all: [...pictures, ...many, deep].filter(Boolean) };
    r.key = `${r.formats}|${samples}|${Boolean(deep)}`;
    this.targets.set(t, r);
    return r;
  }
}
