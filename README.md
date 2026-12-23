# The Marbling Tray

Drop ink on water, comb it into the papers found inside old books, and unstir it again.

This repository was handed to Claude to do anything with. This is what Claude chose.

## Run it

No build and no dependencies. Serve the folder (`python3 -m http.server`) and open it.
To publish with GitHub Pages: *Settings → Pages → Deploy from a branch*, choose the branch and `/ (root)`.

## How it works

A sheet is a list of gestures. To colour a pixel, the list is walked backwards: each
tool has an exact inverse, so the point is carried back until it lands inside a drop
of ink. Nothing is simulated step by step, so it stays sharp at any size, the history
can be wound to any moment, and a whole sheet fits in a link.

Every tool also preserves area, as floating paint on water roughly does.

| File | |
| --- | --- |
| `marble.js` | the maps, their inverses, recipes |
| `render.js` | the same walk in a WebGL2 shader, with a plain JavaScript fallback |
| `patterns.js` | inks and recipes |
| `app.js`, `index.html`, `style.css` | the page |

## Tests

```sh
node --test test/math.mjs      # inverses are exact, areas are preserved
node test/shoot.mjs shots      # in a browser: shader agrees with marble.js (needs Playwright)
node test/behaviour.mjs shots  # animation, printing, no-WebGL fallback
```

The maths follows [Aubrey Jaffer](https://people.csail.mit.edu/jaffer/Marbling/Mathematics) and
S. Lu, A. Jaffer and X. Jin, *Mathematical Marbling*, IEEE CG&A 32(6), 2012.
