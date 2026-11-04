import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  encodeWord,
  decodeWord,
  pickAnswer,
  scoreGuess,
  gameStatus,
  remainingAfterEach,
  hint,
  GO_FOR_IT_MAX,
} from '../site/game.js';

const known = new Set(['crane', 'moldy', 'light', 'might', 'night', 'right', 'sight', 'fight', 'tight']);

test('encodeWord/decodeWord round-trip', () => {
  for (const word of ['crane', 'aaaaa', 'zzzzz', 'xylyl']) {
    assert.equal(decodeWord(encodeWord(word)), word);
  }
});

test('encodeWord hides the word', () => {
  assert.notEqual(encodeWord('crane'), 'crane');
  assert.match(encodeWord('crane'), /^[a-z]{5}$/);
});

test('decodeWord rejects bad codes', () => {
  assert.equal(decodeWord(''), null);
  assert.equal(decodeWord(null), null);
  assert.equal(decodeWord('abc'), null);
  assert.equal(decodeWord('ABCDE'), null);
  assert.equal(decodeWord('abcdef'), null);
});

test('pickAnswer uses the random number to choose', () => {
  const words = ['aaaaa', 'bbbbb', 'ccccc'];
  assert.equal(pickAnswer(words, () => 0), 'aaaaa');
  assert.equal(pickAnswer(words, () => 0.5), 'bbbbb');
  assert.equal(pickAnswer(words, () => 0.999), 'ccccc');
});

test('scoreGuess colors a known word', () => {
  assert.deepEqual(scoreGuess('crane', 'crane', known), { pattern: 'ggggg' });
  assert.deepEqual(scoreGuess('moldy', 'crane', known), { pattern: 'bbbbb' });
});

test('scoreGuess rejects short and unknown words', () => {
  assert.ok(scoreGuess('cra', 'crane', known).error);
  assert.ok(scoreGuess('zzzzz', 'crane', known).error);
});

test('gameStatus', () => {
  assert.equal(gameStatus([]), 'playing');
  assert.equal(gameStatus([{ word: 'crane', pattern: 'ggggg' }]), 'won');
  const misses = Array(6).fill({ word: 'moldy', pattern: 'bbbbb' });
  assert.equal(gameStatus(misses), 'lost');
  assert.equal(gameStatus(misses.slice(0, 5)), 'playing');
});

test('remainingAfterEach counts down after each guess', () => {
  const pool = ['light', 'might', 'night', 'crane'];
  const rows = [
    { word: 'moldy', pattern: 'bbybb' }, // answer has L, no M/O/D/Y
    { word: 'light', pattern: 'ggggg' },
  ];
  assert.deepEqual(remainingAfterEach(pool, rows), [1, 1]);
  assert.deepEqual(remainingAfterEach(pool, []), []);
});

test('hint: many words left suggests untried letters', () => {
  const pool = ['light', 'might', 'sight', 'fight', 'tight', 'wight', 'bight'];
  const rows = [{ word: 'crane', pattern: 'bbbbb' }];
  const h = hint(pool, rows);
  assert.equal(h.count, 7);
  assert.equal(h.goForIt, false);
  // I, G, H, T are in every word, so they don't help; C/R/A/N/E were tried.
  for (const l of h.letters) assert.ok('lmsftwb'.includes(l), l);
  assert.equal(h.letters.length, 4);
});

test('hint: few words left says go for it', () => {
  const pool = ['light', 'might'];
  const h = hint(pool, []);
  assert.ok(pool.length <= GO_FOR_IT_MAX);
  assert.equal(h.goForIt, true);
  assert.deepEqual(h.letters, []);
});

test('hint: late guesses say go for it', () => {
  const pool = ['light', 'might', 'sight', 'fight', 'tight', 'wight', 'bight'];
  const rows = Array(4).fill({ word: 'crane', pattern: 'bbbbb' });
  assert.equal(hint(pool, rows).goForIt, true);
});
