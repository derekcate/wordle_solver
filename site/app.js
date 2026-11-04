// UI: renders the guess grid, keyboard and results; all word logic is in
// solver.js (solving) and game.js (playing).
import { solve, letterStatus } from './solver.js';
import {
  MAX_GUESSES,
  encodeWord,
  decodeWord,
  pickAnswer,
  scoreGuess,
  gameStatus,
  remainingAfterEach,
  hint,
} from './game.js';

const MAX_ROWS = MAX_GUESSES;
const NEXT_COLOR = { b: 'y', y: 'g', g: 'b' };
const COLOR_NAMES = { b: 'gray', y: 'yellow', g: 'green' };
const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', '+zxcvbnm-']; // + = enter, - = backspace
const POOLS = ['official', 'obscure'];

const TAGLINES = {
  solve: 'Type your guess, tap each tile to match the colors you got, then press ✓.',
  play: 'Guess the hidden word in 6 tries. Colors are filled in for you.',
};

const state = {
  mode: 'solve', // 'solve' or 'play'
  rows: [], // submitted guesses: [{ word, pattern }]
  letters: '', // the row being typed
  colors: ['b', 'b', 'b', 'b', 'b'], // only used in solve mode
};
const game = {
  pool: 'official', // where the answer came from: 'official' or 'obscure'
  answer: null,
  gaveUp: false,
};
let lists = null; // { official: [...], other: [...] }
let allWords = [];
let knownWords = new Set();

const $ = (id) => document.getElementById(id);
const els = {
  board: $('board'),
  message: $('message'),
  keyboard: $('keyboard'),
  undo: $('undo'),
  reset: $('reset'),
  hint: $('hint'),
  giveUp: $('give-up'),
  tagline: $('tagline'),
  modeSolve: $('mode-solve'),
  modePlay: $('mode-play'),
  solverPanel: $('solver-panel'),
  summary: $('summary'),
  suggestions: $('suggestions'),
  gamePanel: $('game-panel'),
  poolOfficial: $('pool-official'),
  poolObscure: $('pool-obscure'),
  poolNote: $('pool-note'),
  gameSummary: $('game-summary'),
  recap: $('recap'),
  endActions: $('end-actions'),
  toSolver: $('to-solver'),
  copyLink: $('copy-link'),
  newGame: $('new-game'),
};

const fmt = (n) => n.toLocaleString();
const plural = (n, word) => `${fmt(n)} ${word}${n === 1 ? '' : 's'}`;
const playing = () => state.mode === 'play';
const poolWords = () => (game.pool === 'official' ? lists.official : allWords);
const isSolved = () => state.rows.at(-1)?.pattern === 'ggggg';
const gameOver = () => game.gaveUp || gameStatus(state.rows) !== 'playing';

function canType() {
  if (!lists) return false;
  if (playing()) return Boolean(game.answer) && !gameOver();
  return !isSolved() && state.rows.length < MAX_ROWS;
}

// ---- Actions ----

function addLetter(letter) {
  if (!canType() || state.letters.length >= 5) return;
  state.colors[state.letters.length] = 'b';
  state.letters += letter;
  setMessage('');
  render();
}

function removeLetter() {
  if (!canType() || !state.letters) return;
  state.letters = state.letters.slice(0, -1);
  setMessage('');
  render();
}

function cycleColor(i) {
  state.colors[i] = NEXT_COLOR[state.colors[i]];
  render();
}

function submitRow() {
  if (!canType()) return;
  if (playing()) submitGuess();
  else submitSolverRow();
}

function submitSolverRow() {
  if (state.letters.length < 5) {
    setMessage('Enter all 5 letters first.');
    return;
  }
  const word = state.letters;
  state.rows.push({ word, pattern: state.colors.join('') });
  clearTyping();

  if (isSolved()) setMessage(`Solved in ${state.rows.length}!`);
  else if (!knownWords.has(word)) setMessage(`“${word.toUpperCase()}” isn’t in our word list, but it was used anyway.`);
  else setMessage('');
  render();
}

// Play mode: the colors come from the hidden answer, and words that aren't
// in the list are turned away without using up a guess.
function submitGuess() {
  const word = state.letters;
  const result = scoreGuess(word, game.answer, knownWords);
  if (result.error) {
    setMessage(result.error);
    return;
  }
  state.rows.push({ word, pattern: result.pattern });
  clearTyping();

  const status = gameStatus(state.rows);
  if (status === 'won') setMessage(`Got it in ${state.rows.length}!`);
  else if (status === 'lost') setMessage(`Out of guesses. The word was ${game.answer.toUpperCase()}.`);
  else setMessage('');
  render();
}

function clearTyping() {
  state.letters = '';
  state.colors = ['b', 'b', 'b', 'b', 'b'];
}

function fillWord(word) {
  if (!canType()) return;
  state.letters = word;
  state.colors = ['b', 'b', 'b', 'b', 'b'];
  setMessage('Now tap the tiles to set the colors Wordle gave you.');
  render();
}

function undo() {
  const last = state.rows.pop();
  if (!last) return;
  state.letters = last.word;
  state.colors = [...last.pattern];
  setMessage('');
  render();
}

function reset() {
  state.rows = [];
  clearTyping();
  setMessage('');
  render();
}

function setMode(mode) {
  if (!lists || mode === state.mode) return;
  state.mode = mode;
  if (mode === 'play') {
    startGame(game.pool);
  } else {
    reset();
    updateUrl();
  }
}

// Starts a game from `pool`, with a random answer unless one is given.
function startGame(pool, answer = null) {
  game.pool = pool;
  game.answer = answer || pickAnswer(poolWords());
  game.gaveUp = false;
  state.rows = [];
  clearTyping();
  setMessage('');
  updateUrl();
  render();
}

function giveUp() {
  if (!canType()) return;
  game.gaveUp = true;
  clearTyping();
  setMessage(`The word was ${game.answer.toUpperCase()}.`);
  render();
}

function showHint() {
  if (!canType()) return;
  const { count, goForIt, letters } = hint(poolWords(), state.rows);
  const left = `${plural(count, 'possible word')} left`;
  if (goForIt) setMessage(`${left}. Go for it!`);
  else setMessage(`${left}. Try a word with new letters, like ${letters.join(', ').toUpperCase()}.`);
}

// Takes the finished game's rows into solve mode.
function openInSolver() {
  state.mode = 'solve';
  clearTyping();
  setMessage('');
  updateUrl();
  render();
}

async function copyLink() {
  try {
    await navigator.clipboard.writeText(location.href);
    setMessage('Link copied. Anyone who opens it gets the same word.');
  } catch {
    setMessage(`Couldn’t copy. The link is: ${location.href}`);
  }
}

function setMessage(text) {
  els.message.textContent = text;
}

// ---- URL ----
// A game lives in the URL (?play=official&w=<code>) so refreshing keeps the
// same word and the link can be shared.

function updateUrl() {
  const url = new URL(location.href);
  url.search = '';
  if (playing()) {
    url.searchParams.set('play', game.pool);
    url.searchParams.set('w', encodeWord(game.answer));
  }
  history.replaceState(null, '', url);
}

function startFromUrl() {
  const params = new URLSearchParams(location.search);
  const pool = params.get('play');
  if (!POOLS.includes(pool)) return;

  state.mode = 'play';
  game.pool = pool;
  const answer = decodeWord(params.get('w'));
  if (answer && poolWords().includes(answer)) {
    startGame(pool, answer);
  } else {
    startGame(pool);
    if (params.has('w')) setMessage('That game link didn’t work, so here’s a new word.');
  }
}

// ---- Rendering ----

function render() {
  renderBoard();
  renderKeyboard();
  renderMode();
  if (playing()) renderGame();
  else renderResults();
}

function renderMode() {
  const play = playing();
  els.tagline.textContent = TAGLINES[state.mode];
  els.modeSolve.setAttribute('aria-pressed', String(!play));
  els.modePlay.setAttribute('aria-pressed', String(play));
  els.solverPanel.hidden = play;
  els.gamePanel.hidden = !play;

  els.undo.hidden = play;
  els.reset.hidden = play;
  els.undo.disabled = state.rows.length === 0;
  els.hint.hidden = !play || !canType();
  els.giveUp.hidden = !play || !canType();
}

function tile(letter, color, extraClass = '') {
  const el = document.createElement('div');
  el.className = `tile ${color ? `c-${color}` : ''} ${extraClass}`;
  el.textContent = letter;
  return el;
}

function renderBoard() {
  els.board.replaceChildren();
  const activeRow = canType() ? state.rows.length : -1;

  for (let r = 0; r < MAX_ROWS; r++) {
    const row = document.createElement('div');
    row.className = 'row';

    if (r < state.rows.length) {
      const { word, pattern } = state.rows[r];
      for (let i = 0; i < 5; i++) row.append(tile(word[i], pattern[i]));
      row.append(spacer());
    } else if (r === activeRow) {
      row.classList.add('active');
      for (let i = 0; i < 5; i++) {
        const letter = state.letters[i];
        if (!letter) {
          row.append(tile('', null, 'empty'));
        } else if (playing()) {
          row.append(tile(letter, null, 'typed'));
        } else {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `tile c-${state.colors[i]}`;
          btn.textContent = letter;
          btn.setAttribute('aria-label', `${letter.toUpperCase()}, ${COLOR_NAMES[state.colors[i]]}. Tap to change color.`);
          btn.addEventListener('click', () => cycleColor(i));
          row.append(btn);
        }
      }
      const submit = document.createElement('button');
      submit.type = 'button';
      submit.className = 'submit';
      submit.textContent = '✓';
      submit.setAttribute('aria-label', 'Submit this row');
      submit.disabled = state.letters.length < 5;
      submit.addEventListener('click', submitRow);
      row.append(submit);
    } else {
      for (let i = 0; i < 5; i++) row.append(tile('', null, 'empty'));
      row.append(spacer());
    }
    els.board.append(row);
  }
}

function spacer() {
  const el = document.createElement('div');
  el.className = 'submit-spacer';
  return el;
}

function buildKeyboard() {
  for (const keys of KEY_ROWS) {
    const row = document.createElement('div');
    row.className = 'key-row';
    for (const k of keys) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'key';
      if (k === '+') {
        btn.textContent = 'Enter';
        btn.dataset.key = 'Enter';
        btn.classList.add('wide');
      } else if (k === '-') {
        btn.textContent = '⌫';
        btn.dataset.key = 'Backspace';
        btn.setAttribute('aria-label', 'Backspace');
        btn.classList.add('wide');
      } else {
        btn.textContent = k;
        btn.dataset.key = k;
      }
      row.append(btn);
    }
    els.keyboard.append(row);
  }
  els.keyboard.addEventListener('click', (e) => {
    const key = e.target.closest('.key')?.dataset.key;
    if (key) handleKey(key);
  });
}

function renderKeyboard() {
  const status = letterStatus(state.rows);
  for (const btn of els.keyboard.querySelectorAll('.key')) {
    const color = status[btn.dataset.key];
    btn.classList.remove('c-g', 'c-y', 'c-b');
    if (color) btn.classList.add(`c-${color}`);
  }
}

function renderResults() {
  if (!lists) return;
  const { officialCount, otherCount, top } = solve(lists, state.rows);

  if (state.rows.length === 0) {
    els.summary.textContent = `${fmt(officialCount)} likely answers. Good words to start with:`;
  } else if (officialCount + otherCount === 0) {
    els.summary.textContent = 'No words match. Double-check the colors on each row.';
  } else if (officialCount === 0) {
    els.summary.textContent = `No likely answers left, but ${plural(otherCount, 'other word')} match:`;
  } else {
    const others = otherCount ? ` (plus ${plural(otherCount, 'less common word')})` : '';
    els.summary.textContent = `${plural(officialCount, 'likely answer')}${others}.`;
  }

  els.suggestions.replaceChildren();
  for (const { word, score, official } of top) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'suggestion';
    btn.innerHTML = `<span class="word"></span>${official ? '<span class="badge">likely</span>' : ''}<span class="score"></span>`;
    btn.querySelector('.word').textContent = word;
    btn.querySelector('.score').textContent = score;
    btn.setAttribute('aria-label', `Try ${word}${official ? ', likely answer' : ''}, score ${score}`);
    btn.disabled = !canType();
    btn.addEventListener('click', () => fillWord(word));
    li.append(btn);
    els.suggestions.append(li);
  }
}

function renderGame() {
  const official = game.pool === 'official';
  els.poolOfficial.setAttribute('aria-pressed', String(official));
  els.poolObscure.setAttribute('aria-pressed', String(!official));
  els.poolNote.textContent = official
    ? `The answer is one of ${fmt(lists.official.length)} known Wordle answers.`
    : `The answer can be any of ${fmt(allWords.length)} words, so expect some you’ve never heard of.`;

  const over = gameOver();
  els.endActions.hidden = !over;
  els.recap.replaceChildren();

  if (!over) {
    els.gameSummary.textContent = `Guess ${state.rows.length + 1} of ${MAX_GUESSES}. Stuck? Press Hint.`;
    return;
  }

  const answer = game.answer.toUpperCase();
  if (game.gaveUp) els.gameSummary.textContent = `You gave up. The word was ${answer}.`;
  else if (isSolved()) els.gameSummary.textContent = `You got ${answer} in ${state.rows.length}! How many words were left after each guess:`;
  else els.gameSummary.textContent = `The word was ${answer}. How many words were left after each guess:`;

  const counts = remainingAfterEach(poolWords(), state.rows);
  state.rows.forEach(({ word, pattern }, r) => {
    const li = document.createElement('li');
    const tiles = document.createElement('span');
    tiles.className = 'mini-row';
    for (let i = 0; i < 5; i++) tiles.append(tile(word[i], pattern[i], 'mini'));
    const note = document.createElement('span');
    note.className = 'recap-count';
    note.textContent = pattern === 'ggggg' ? 'Solved' : `${plural(counts[r], 'word')} left`;
    li.append(tiles, note);
    els.recap.append(li);
  });
}

// ---- Input ----

function handleKey(key) {
  if (key === 'Enter') submitRow();
  else if (key === 'Backspace') removeLetter();
  else if (/^[a-z]$/.test(key)) addLetter(key);
}

document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (key === 'Enter' || key === 'Backspace' || /^[a-z]$/.test(key)) {
    // Stops Enter from also "clicking" whichever on-screen button has focus.
    e.preventDefault();
    handleKey(key);
  }
});

els.undo.addEventListener('click', undo);
els.reset.addEventListener('click', reset);
els.hint.addEventListener('click', showHint);
els.giveUp.addEventListener('click', giveUp);
els.modeSolve.addEventListener('click', () => setMode('solve'));
els.modePlay.addEventListener('click', () => setMode('play'));
els.poolOfficial.addEventListener('click', () => startGame('official'));
els.poolObscure.addEventListener('click', () => startGame('obscure'));
els.newGame.addEventListener('click', () => startGame(game.pool));
els.toSolver.addEventListener('click', openInSolver);
els.copyLink.addEventListener('click', copyLink);

async function init() {
  buildKeyboard();
  render();
  try {
    const res = await fetch('words.json');
    if (!res.ok) throw new Error(res.statusText);
    lists = await res.json();
    allWords = [...lists.official, ...lists.other];
    knownWords = new Set(allWords);
  } catch (err) {
    els.summary.textContent = `Couldn’t load the word list (${err.message}).`;
    return;
  }
  startFromUrl();
  render();
}

init();
