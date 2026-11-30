# How to add a kind of scene

picture-kit draws the picture of a task from a scene: a JSON object of one kind from a closed list. A program draws it, so the picture shows exactly what the scene says. A generator — a model or an author — writes scenes; it never draws.

## The contract

A kind is a file `src/kinds/<kind>.ts` that exports one `Kind` (`src/kind.ts`):

- `kind` — the name, lowercase, as a scene writes it in `kind`.
- `members` — every member a scene of the kind may have, `kind` among them. `only(...)` refuses any other.
- `check(scene, problems)` — pushes one problem per wrong member, each starting with the member's path (`scales[1].tilt: …`). Words a generator can act on: what is wrong and what is allowed. Check every limit that drawing relies on (counts, sizes, lengths of labels), so that `draw` never fails on a checked scene. When a scene carries `facts` (hidden data the picture does not show, such as weights), check that the drawn parts agree with them.
- `draw(scene, pen)` — draws at the picture's natural size, origin top left, keeping `margin` (12 px) on every side, and returns `{ width, height }`. Widths up to about 640 px; text no smaller than 14 px at that size.
- `describe(scene)` — the picture in plain English words, complete enough to solve the task without the picture: every count, every colour, every label. This is the `alt` and the text a model solves from with no picture. It says what the picture shows, never what a task asks.

A kind enters the list in `src/kinds/index.ts`, the closed list by which `check` refuses any other kind; a kind that is not there draws nothing.

## Shared parts

A kind uses them as they are; a change to one changes every kind, and comes with its own tests.

- `src/style.ts` — the palette (`colors`, each with `fill`, `dark`, `word`), `ink`, `outline` (2.5), `font`, `textOn`. Flat fills, `ink` outlines of `outline` width, round joins. No gradients, no shadows other than a darker face of the same colour.
- `src/things.ts` — a `Thing`: an object id of `src/objects.ts` (a Noto Emoji), a `ball`, a `shape`, a `card`, a `weight`, `ask` ("?"), `empty`. `checkThing`, `drawThing(pen, thing, cx, cy, size)`, `wordOf`, `count`, `shapePath`.
- `src/pen.ts` — `pen.el(tag, attrs)`, `pen.text(x, y, words, { size, weight, fill, anchor })`, `pen.emoji(code, cx, cy, size)`, `pen.sub()` and `pen.place(sub, x, y, scale)` for a part drawn apart and then placed.
- `src/svg.ts` — `n`, `poly`, `el`; `src/read.ts` — `only`, `list`, `int`, `text`, `oneOf`, `isObj`.
- `src/words.ts` — `article` puts "a" or "an" before words by their sound ("an orange ball", "a unicorn", "an 8 by 3 rectangle"), and `capital` starts a sentence. `describe` writes no bare "a" before a word it does not know in advance — a colour, an object, a number, a label —, but `article(...)`.

The library runs wherever JavaScript does: nothing under `src/` imports a module of Node or uses the DOM, which the type check of `tsconfig.build.json` holds, since it sees neither.

## Objects

An object of `src/objects.ts` is an id, the code of its Noto Emoji and its word, singular and plural. Its emoji's SVG is in `src/noto.ts`, which `just noto` writes from Noto Emoji at the commit `scripts/noto.ts` pins: a new object is added to the list, then `just noto` writes the module and `NOTICE` again. Neither is edited by hand, and `ci-lint` fails unless both are what Noto Emoji gives.

## Exact by construction

- Every counted thing is drawn by a loop over the scene's count, each in a place of its own, whole and unhidden; nothing overlaps a counted thing.
- Colours come only from the palette, so that a statement can name them.
- The answer is never written on the picture; the place a question asks about is `ask` ("?").
- The same scene always gives the same bytes: no randomness, no time, no environment.

## A topic's solver

A kind may have a topic's solver, `src/solve/<kind>.ts`, which proves a task's key from the scene (`docs/architecture.md` describes the API). Its `facts(scene)` names, by path, every member of a scene that shows a fact — a count, a value, a point —, and every proof names in `reads` each member it read; the gate refuses a task whose scene shows a fact no read covers. A new member of a kind that shows a fact enters its solver's `facts`, and the solver reads it or refuses the question, so that no picture shows what its task does not need. A kind's own counting, as countfig's of its `facts`, is exported from the kind's file and called by the solver, never written twice.

## Tests and examples

- `test/<kind>.test.ts` (`node --test`): a good scene passes `check` and renders; each limit refuses with its path; counts in the SVG equal the scene's (count `<use href="#e<code>"` for emoji, by `uses` of `test/uses.ts`); `describe` says the counts. A test imports what tests share from `test/uses.ts`, never from another test file, which would run that file's tests again.
- `examples/scenes/<kind>.json` — a list of example scenes, each a different situation from an olympiad task (different objects, colours, sizes, edge cases), all passing `check`; `examples/grades/<kind>.json` — for each scene, in the same order, the grade whose tasks it suits and why, `{ "grade": 2, "why": "…" }`, and, for a grade whose module `examples/skills.json` names, the skills of that module whose tasks it suits, `"skills": ["coins"]`: at least one, and at least four scenes for each skill.
- Look at them: `just gallery` draws every example scene into `gallery/` and serves it at `http://127.0.0.1:5180/`, with a filter by kind, by grade and by skill.
- `just ci-lint` and `just ci-test` stay green.
