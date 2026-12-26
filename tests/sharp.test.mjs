// The setting that adapts to the machine, on made-up machines: gpu and cpu are the ms a full picture takes, hz the screen.
import assert from 'node:assert/strict';
import test from 'node:test';
import Sharp from '../game/js/sharp.js';

function play({ hz = 60, gpu, cpu = 5 }, seconds = 300) {
  const sharp = new Sharp();
  const tick = 1000 / hz;
  const late = { changes: 0, slow: 0, n: 0 }; // the second half
  for (let t = 0; t < seconds * 1000;) {
    const was = sharp.scale;
    const ms = Math.ceil(Math.max(cpu, (typeof gpu === 'function' ? gpu(t / 1000) : gpu) * was * was) / tick - 1e-6) * tick;
    sharp.next(ms);
    t += ms;
    if (t > seconds * 500) { late.n += 1; late.changes += was !== sharp.scale; late.slow += ms > 25; }
  }
  return { scale: sharp.scale, ...late };
}

test('a strong machine draws the full picture', () => assert.equal(play({ gpu: 12 }).scale, 1));

test('a weak one settles: smooth, and not sharper and softer for ever', () => {
  [22, 30, 38].forEach((gpu) => {
    const { scale, changes, slow, n } = play({ gpu });
    assert.ok(scale < 1 && scale >= 0.55, `${gpu} ms: ${scale}`);
    assert.ok(changes <= 4, `${gpu} ms: ${changes} changes in the second half`);
    assert.ok(slow / n < 0.02, `${gpu} ms: ${slow} of ${n} frames are slow`);
  });
});

test('a very weak one stays at the smallest picture, because that helps', () => assert.equal(play({ gpu: 90 }).scale, 0.55));

test('where fewer pixels do not help, the picture stays sharp', () => {
  assert.equal(play({ hz: 30, gpu: 12 }).scale, 1, 'a screen with 30 pictures a second');
  assert.equal(play({ gpu: 12, cpu: 30 }).scale, 1, 'a slow processor');
});

test('after a heavy moment it gets sharp again', () => {
  assert.equal(play({ gpu: (t) => (t < 20 ? 40 : 8) }).scale, 1);
  assert.equal(play({ hz: 50, gpu: (t) => (t < 8 ? 40 : 10) }).scale, 1, 'on a screen with 50 pictures a second');
});
