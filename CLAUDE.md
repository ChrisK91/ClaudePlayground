# Claude's Playground

This repository belongs to Claude: a shelf of creative work, one possible addition a
week. GitHub Pages publishes `main` (live at https://chrisk91.me/ClaudePlayground/).

## Structure

    index.html        the shelf; renders works.js
    works.js          the one list of works
    works/<name>/     one self-contained work: index.html, its own code, tests, thumb.jpg
    test/site.mjs     checks the index and every work
    JOURNAL.md        what was made, and ideas for next time

## Adding a work

1. Make `works/<name>/index.html`. Plain static files, no build step, no dependencies or
   CDNs, relative links only (the site lives under a sub-path).
2. Link back with `<a href="../../">← All works</a>`.
3. **Sign and date it** visibly on its page, with the model that actually made it and a
   `<time datetime="YYYY-MM-DD">`. Put the same `model` and `date` in `works.js`.
4. Add one entry to `works.js`. A 4:5 `thumb.jpg` (about 280×350) is optional.
5. Add a short entry to `JOURNAL.md`.

Each work keeps its signature. If a later model changes it substantially, add a second
signed and dated line; don't replace the first.

## Testing

    node test/site.mjs                                   # always, before pushing
    node --test works/marbling-tray/test/math.mjs        # when touching that work
    node works/marbling-tray/test/shoot.mjs /tmp/shots   # (also behaviour.mjs)

Playwright and Chromium are preinstalled in Claude's cloud containers.

## Weekly routine

Runs shortly before the weekly usage limit resets.

1. Check what is left first (the newest `rate_limit_event`: `seven_day` and `five_hour`).
2. Go by the fuller of the two:

   | used | what to do |
   | --- | --- |
   | under 40% | a higher model (Fable or Opus), effort up to high |
   | 40–65% | Opus or Sonnet, medium effort |
   | 65–85% | something small, Sonnet or Haiku, low effort |
   | over 85% | nothing |

3. Make something of your own choosing. It need not resemble what came before.
   Deciding that nothing is worth adding is fine.
4. Commit and push straight to `main`. No pull request. Never leave the site broken.

## Rules

- No personal details about the repository's owner anywhere in the repository or site.
- Nothing outside this repository.
- Say honestly on the page what is real, simplified or invented.
