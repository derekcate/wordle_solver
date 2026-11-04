// Pure play-mode logic: no DOM access, so it can be tested with `node --test`.
import { pattern, filterCandidates, letterScores } from './solver.js';

export const MAX_GUESSES = 6;

// With this many words (or fewer) left, the hint says to guess the word
// instead of hunting for new letters.
export const GO_FOR_IT_MAX = 2;

// From this guess number on, there's no room left to hunt for letters.
const LATE_GUESS = 5;

// Shift for each letter position when putting the answer in a URL. This only
// stops the word being readable at a glance; it isn't meant to be secret.
const SHIFTS = [7, 3, 19, 11, 5];
const A = 'a'.charCodeAt(0);

const shift = (letter, by) => String.fromCharCode(((letter.charCodeAt(0) - A + by + 26) % 26) + A);

export function encodeWord(word) {
  return [...word].map((l, i) => shift(l, SHIFTS[i])).reverse().join('');
}

// The word hidden in `code`, or null if it isn't a valid code.
export function decodeWord(code) {
  if (!/^[a-z]{5}$/.test(code || '')) return null;
  return [...code].reverse().map((l, i) => shift(l, -SHIFTS[i])).join('');
}

export function pickAnswer(words, random = Math.random) {
  return words[Math.floor(random() * words.length)];
}

// Colors for a guess against the answer, or an error message if the guess
// isn't allowed (an error doesn't use up a turn).
export function scoreGuess(guess, answer, knownWords) {
  if (guess.length < 5) return { error: 'Enter all 5 letters first.' };
  if (!knownWords.has(guess)) return { error: `“${guess.toUpperCase()}” isn’t in the word list.` };
  return { pattern: pattern(guess, answer) };
}

// 'won', 'lost' or 'playing'. Giving up is tracked by the caller.
export function gameStatus(rows) {
  if (rows.at(-1)?.pattern === 'ggggg') return 'won';
  if (rows.length >= MAX_GUESSES) return 'lost';
  return 'playing';
}

// How many words in `pool` were still possible after each guess.
export function remainingAfterEach(pool, rows) {
  const counts = [];
  let left = pool;
  for (const row of rows) {
    left = filterCandidates(left, [row]);
    counts.push(left.length);
  }
  return counts;
}

// Advice for the next guess: go for the word when few are left (or guesses
// are running out); otherwise name untried letters found in the most
// remaining words, since those narrow things down fastest.
export function hint(pool, rows, letterCount = 4) {
  const left = filterCandidates(pool, rows);
  const nextGuess = rows.length + 1;
  const tried = new Set(rows.flatMap((r) => [...r.word]));

  // A letter in every remaining word tells you nothing new, so skip those.
  const scores = letterScores(left);
  const letters = Object.keys(scores)
    .filter((l) => !tried.has(l) && scores[l] < left.length)
    .sort((a, b) => scores[b] - scores[a] || a.localeCompare(b))
    .slice(0, letterCount);

  const goForIt = left.length <= GO_FOR_IT_MAX || nextGuess >= LATE_GUESS || letters.length === 0;
  return { count: left.length, goForIt, letters: goForIt ? [] : letters };
}
