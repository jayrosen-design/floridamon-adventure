// Which song plays when, and whether every song is there.
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import test from 'node:test';
import PLACES from '../game/js/places.js';
import { choose } from '../game/js/score.js';

const day = { mode: 'play', place: PLACES.everglades, night: 0, rain: 0, danger: 0, photo: false, done: false };

test('every moment has its song', () => {
  ['title', 'select', 'map'].forEach((mode) => assert.equal(choose({ ...day, mode }), 'home'));
  assert.equal(choose(day), 'everglades');
  assert.equal(choose({ ...day, night: 1 }), 'night');
  assert.equal(choose({ ...day, night: 1, rain: 0.8 }), 'storm');
  assert.equal(choose({ ...day, danger: 0.6, rain: 0.8 }), 'hunted');
  assert.equal(choose({ ...day, mode: 'roam' }), 'roam');
  assert.equal(choose({ ...day, mode: 'roam', danger: 0.9 }), 'roam', 'nothing hunts a visitor');
  assert.equal(choose({ ...day, mode: 'roam', photo: true, night: 1 }), 'photo');
  assert.equal(choose({ ...day, mode: 'report', done: true }), 'rest');
  assert.equal(choose({ ...day, mode: 'report' }, 'hunted'), null, 'silence after death');
  assert.equal(choose({ ...day, mode: 'paused' }, 'storm'), 'storm');
});

test('songs do not flicker at the edge of two moments', () => {
  assert.equal(choose({ ...day, danger: 0.05 }, 'hunted', 3), 'hunted', 'a hunt that pauses for a moment');
  assert.equal(choose({ ...day, danger: 0.05 }, 'hunted', 8), 'everglades');
  assert.equal(choose({ ...day, rain: 0.2 }, 'storm'), 'storm');
  assert.equal(choose({ ...day, rain: 0.2 }, 'everglades'), 'everglades');
  assert.equal(choose({ ...day, night: 0.5 }, 'night'), 'night');
  assert.equal(choose({ ...day, night: 0.5 }, 'everglades'), 'everglades');
});

test('every song is in the game', () => {
  const songs = ['home', 'night', 'storm', 'hunted', 'roam', 'photo', 'rest', ...Object.values(PLACES).map((p) => choose({ ...day, place: p }))];
  new Set(songs).forEach((name) => assert.ok(statSync(new URL(`../game/data/music/${name}.mp3`, import.meta.url)).size > 4e5, name));
});
