// Reads a skinned Floridamon model and works out where every bone is at any moment of a clip.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
import {
  Euler, Matrix4, Quaternion, Vector3,
} from 'three';

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const RAD = Math.PI / 180;

export default class Rig {
  static async read(file) {
    const doc = await io.read(file);
    await doc.transform(dequantize());
    return new Rig(doc);
  }

  constructor(doc) {
    this.doc = doc;
    const root = doc.getRoot();
    [this.skin] = root.listSkins();
    this.joints = this.skin.listJoints();
    this.names = this.joints.map((j) => j.getName());
    this.index = Object.fromEntries(this.names.map((n, i) => [n, i]));
    this.parents = this.joints.map((j) => this.joints.indexOf(j.getParentNode()));
    this.rest = this.joints.map((j) => ({ t: new Vector3(...j.getTranslation()), r: new Quaternion(...j.getRotation()), s: new Vector3(...j.getScale()) }));
    const ibm = this.skin.getInverseBindMatrices();
    this.inverse = this.joints.map((_, i) => new Matrix4().fromArray(ibm.getElement(i, [])));
    this.above = new Matrix4().fromArray(this.joints[0].getParentNode()?.getWorldMatrix?.() ?? new Matrix4().toArray());
    this.clips = {};
    root.listAnimations().forEach((a) => {
      const tracks = a.listChannels().filter((c) => this.joints.includes(c.getTargetNode())).map((c) => {
        const s = c.getSampler();
        return {
          joint: this.joints.indexOf(c.getTargetNode()), path: c.getTargetPath(), times: s.getInput().getArray(), step: s.getInterpolation() === 'STEP', values: s.getOutput(),
        };
      });
      this.clips[a.getName()] = { tracks, seconds: Math.max(...tracks.map((t) => t.times.at(-1))), ...a.getExtras() };
    });
    // what turns the stored vertices into metres in the resting pose
    this.metres = this.world(this.pose())[0].multiply(this.inverse[0]);
  }

  /** A pose is a list of moves, turns and sizes, one per bone, relative to its parent. */
  pose() { return this.rest.map(({ t, r, s }) => ({ t: t.clone(), r: r.clone(), s: s.clone() })); }

  sample(name, time) {
    const p = this.pose();
    const clip = this.clips[name];
    const e = [];
    const f = [];
    clip.tracks.forEach(({ joint, path, times, step, values }) => {
      let k = 0;
      while (k < times.length - 2 && times[k + 1] <= time) k += 1;
      const u = times.length < 2 || step ? 0 : Math.min(1, Math.max(0, (time - times[k]) / (times[k + 1] - times[k])));
      values.getElement(k, e);
      values.getElement(Math.min(k + 1, times.length - 1), f);
      if (path === 'rotation') p[joint].r.fromArray(e).slerp(new Quaternion().fromArray(f), u);
      else p[joint][path === 'scale' ? 's' : 't'].fromArray(e).lerp(new Vector3().fromArray(f), u);
    });
    return p;
  }

  /** Turns bones by degrees about the axes of the whole animal: x nods down, y turns left, z leans. */
  turn(pose, name, x = 0, y = 0, z = 0) {
    const i = this.index[name];
    if (i === undefined) throw new Error(`no bone ${name}`);
    pose[i].r.multiply(new Quaternion().setFromEuler(new Euler(x * RAD, y * RAD, z * RAD, 'ZYX')));
  }

  world(pose) {
    const out = [];
    pose.forEach(({ t, r, s }, i) => {
      const m = new Matrix4().compose(t, r, s);
      out[i] = this.parents[i] < 0 ? m.premultiply(this.above) : m.premultiply(out[this.parents[i]]);
    });
    return out;
  }

  /** Where the joint of a bone is, in metres. */
  at(pose, name) { return new Vector3().setFromMatrixPosition(this.world(pose)[this.index[name]]); }

  /** For each bone, what moves a vertex in metres from the resting pose to this one. */
  matrices(pose) {
    const back = this.metres.clone().invert();
    return this.world(pose).map((m, i) => m.multiply(this.inverse[i]).multiply(back));
  }

  mesh() {
    const parts = [];
    this.doc.getRoot().listNodes().filter((n) => n.getMesh()).forEach((n) => n.getMesh().listPrimitives().forEach((p) => parts.push(p)));
    return parts;
  }
}
