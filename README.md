# wordle_solver

A static web page that helps people who are stuck on the NYT Wordle. Enter each guess, tap the tiles to match the colors Wordle gave, and it lists the words that are still possible, ranked by score.

It also has a **Play** mode for practicing on a random word.

No server code or database: everything runs in the browser from `site/`.

## Layout

| Path | What it is |
| --- | --- |
| `data/` | Source word lists (see below) |
| `scripts/build_words.js` | Turns the word lists into `site/words.json` |
| `scripts/serve.js` | Tiny local web server for development |
| `site/` | The website: this folder is what gets uploaded |
| `site/.htaccess` | Apache settings: redirects HTTP and the old `wordlesolver.` address to https://wordlehelper.cateenterprises.com |
| `site/solver.js` | Word logic (colors, filtering, scoring), no UI code |
| `site/game.js` | Play-mode logic (checking guesses, hints, game links), no UI code |
| `site/app.js` | The UI: grid, keyboard, results, mode switching |
| `test/` | Tests for `solver.js` and `game.js` |

## Commands

Requires Node.js (no packages to install).

```
npm run build   # rebuild site/words.json after changing anything in data/
npm test        # run the solver tests
npm start       # serve the site at http://localhost:8000
```

Opening `site/index.html` directly from disk won't work, because browsers block loading `words.json` from a `file://` page. Use `npm start`.

## Scoring (version 1)

After each guess, the remaining *official* words are used to count how many contain each letter (a repeated letter counts once per word). A word's score is the sum of those counts for its unique letters. Official words are listed first, marked "likely". If none fit, the other words are scored instead.

## Play mode

The answer is picked at random from either list:

- **Official**: the known Wordle answers.
- **Obscure**: any word in either list, including some very unusual ones.

Guesses must be in the full word list. A word that isn't on the list is turned away without using up a guess.

The game is saved in the URL (`?play=official&w=...`), so refreshing keeps the same word and the link can be shared. The word is lightly scrambled so it can't be read at a glance. It isn't secret, and anyone can find it in the page's code.

**Hint** shows how many words could still be the answer. If there are `GO_FOR_IT_MAX` (2) or fewer, or the next guess is the 5th or 6th, it says to go for the word. Otherwise it names untried letters that appear in the most remaining words, since a guess built from those narrows things down fastest. Letters that are in every remaining word are skipped, because they don't narrow anything down.

When the game ends, it shows how many words were still possible after each guess, and **Open in solver** loads the guesses into Solve mode.

## Deploying

Upload the contents of `site/` to the folder your subdomain points at, including the hidden `.htaccess`.

The app lives at **https://wordlehelper.cateenterprises.com/**. The `wordlesolver.` subdomain points at the same folder, and `.htaccess` redirects it, and any plain-HTTP request, to that address with the path and query string kept. (`npm start` ignores `.htaccess`; it only matters on Ionos.)

## Word list sources

The "official" words came from https://gist.github.com/cfreshman/a03ef2cba789d8cf00c08f767e0fad7b#file-wordle-answers-alphabetical-txt

The all 5 letter words came from https://raw.githubusercontent.com/tabatkins/wordle-list/main/words
