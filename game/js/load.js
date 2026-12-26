// Fetches and opens the packed animals, plants and pictures.
import * as THREE from 'three';
import { MeshoptDecoder } from '../vendor/libs/meshopt_decoder.module.js';

const SIX_BITS = new Uint8Array(256);
[...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'].forEach((c, i) => { SIX_BITS[c.charCodeAt(0)] = i; });

let line = new AbortController();

/** Lets go of all that is still on its way, because somebody chose another place. */
export function drop() { line.abort(); line = new AbortController(); }

/** Fetches a file as 'json', 'blob' or 'arrayBuffer', and tries again if the line breaks on the way. */
export async function get(url, as, { signal } = line, tries = 3) {
  try {
    const r = await fetch(url, { signal });
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    return await r[as]();
  } catch (e) {
    if (tries <= 1 || signal.aborted) throw e;
    await new Promise((done) => { setTimeout(done, 1000 / (tries - 1)); });
    return get(url, as, { signal }, tries - 1);
  }
}

/** Base64 text back to bytes. */
function bytesOf(text) {
  let n = text.length;
  while (text[n - 1] === 61 || text[n - 1] === 10) n -= 1; // "=" and a line end
  const bytes = new Uint8Array(Math.floor(n * 0.75));
  for (let i = 0, o = 0; i < n; i += 4, o += 3) {
    const v = SIX_BITS[text[i]] * 262144 + SIX_BITS[text[i + 1]] * 4096 + SIX_BITS[text[i + 2]] * 64 + SIX_BITS[text[i + 3]];
    bytes[o] = v >> 16; bytes[o + 1] = v >> 8; bytes[o + 2] = v; // eslint-disable-line no-bitwise
  }
  return bytes;
}

/** Opens the survey of a place: a JSON head and its layers, packed with gzip. */
export async function readSurvey(text) {
  const plain = new Blob([bytesOf(text)]).stream().pipeThrough(new DecompressionStream('gzip'));
  const all = new Uint8Array(await new Response(plain).arrayBuffer());
  const size = new DataView(all.buffer).getUint32(0, true);
  return { head: JSON.parse(new TextDecoder().decode(all.subarray(4, 4 + size))), bytes: all.subarray(4 + size) };
}
export const openSurvey = async (url) => readSurvey(new Uint8Array(await get(url, 'arrayBuffer')));

/** Opens a packed file: a JSON head, then meshopt-compressed streams, all written as base64 text. */
export async function openPack(url) {
  const [text] = await Promise.all([get(url, 'arrayBuffer').then((b) => new Uint8Array(b)), MeshoptDecoder.ready]);
  const bytes = bytesOf(text);
  const size = new DataView(bytes.buffer).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + size)));
  const read = (name, Type) => {
    const [offset, length, count, stride] = head.views[name];
    const target = new Uint8Array(count * stride);
    MeshoptDecoder.decodeGltfBuffer(target, count, stride, bytes.subarray(4 + size + offset, 4 + size + offset + length), name === 'index' ? 'TRIANGLES' : 'ATTRIBUTES');
    return new Type(target.buffer);
  };
  return { head, read };
}

export async function openPicture(url, { colour = true, repeat = false } = {}) {
  const bitmap = await createImageBitmap(await get(url, 'blob'), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const t = new THREE.Texture(bitmap);
  t.flipY = false;
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

export async function openPixels(url) {
  const bitmap = await createImageBitmap(await get(url, 'blob'), { colorSpaceConversion: 'none' });
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(bitmap, 0, 0);
  return g.getImageData(0, 0, canvas.width, canvas.height);
}
