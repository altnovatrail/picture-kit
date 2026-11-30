# picture-kit — architecture

> Status: the first release, 2026-11-30: the package, its kinds and objects, the solver of balances and the gallery are built and released; what the card left to decide is still open.
>
> What the component does, what it does not do, and what is still to decide about it. This is the detail of its card in `spec/docs/architecture.md`, the one its heading names `picture-kit`. The card stays the summary: if the detail changes what the card says, the card is changed in `spec` the same way as a question for its registers, by a row «В реестр spec».
>
> Why it was decided so and not otherwise is in [decisions.md](decisions.md); the work plan is in [RUN.md](../RUN.md). The concepts are the glossary of `spec/docs/concepts.md`. The documents and decisions of `spec` are under `spec/docs/`; a text here says in words what it takes from them, and cites none.
>
> A fact no run of ours checks — a provider's terms, a price, a law, a page with no version — becomes a record of [sources.md](sources.md), with its address, the date read and a quote, and a claim here cites the record; a library's documentation or code at a version or commit is a link beside the claim, a test or a measurement its evidence. The results of measurements — what was measured, how, and the numbers — go to `docs/measurements.md`, which the first measurement starts, and here goes only what was decided from them.

## 1. Purpose and bounds

- **Does:** draws the picture of a task from its scene. A scene names a kind of picture from a closed list — balances, groups of things in holders, a grid of cells, pieces of squares, structures of cubes, dice, nets of a cube, tiles, shapes with signs, a card turned or mirrored, a line, a map, clocks and the options of an answer — and gives its members as JSON. The library checks the scene against its kind and refuses it with the path of each problem, draws it as SVG, the same scene always the same bytes, and words it as the picture's text alternative, which a screen reader reads and a model solves from with no picture. The words say what the picture shows, never what a task asks.
- **Does not:** it calls no AI and does not go to the network; it writes no task and gives no verdict. A model or an author writes the scene; a topic's solver reads it to prove the key. It holds no learner's data.
- **Data and links:** its data are its kinds, its list of objects — each an emoji of Noto Emoji's SVGs, taken at a tag under Apache-2.0 ([2D/svg/LICENSE](https://github.com/googlefonts/noto-emoji/blob/e20cbc2bbec1926686be9f9bee7d1d2cfa1fea0e/2D/svg/LICENSE)), never its fonts — and its palette, whose every colour has a word. Its consumers are the pictures of the tasks of `modules`, and later a module's task generator and `app`; it calls no component. It is a TypeScript package with no dependency at run time, `@altnovatrail/picture-kit` on npm, released with the signature of the shared release of `.github`, and it belongs to stage 2.

## 2. To decide when detailed

The points of the card's *To decide when detailed* — a subsection for each. Each is decided by a task of its own in epic E1 of [RUN.md](../RUN.md). A decided point leaves for the design below, and its why goes into the log. A question that goes beyond this repository goes «в реестр spec».

### 2.1. How a picture reaches the learner

- **Gist:** whether a module carries a picture as a file drawn at its build — a PNG, or SVG once the format allows it — or carries the scene, which the device draws. It decides what the first consumer, `modules`, needs, and what the package must do in a browser.
- **What is known:** the module format's media are PNG, JPEG, WebP and MP3; no part of the format holds a scene. The question concerns the format, `modules` and `app`, so it is spec's open question Т-43, whose recommendation is SVG for the first pictures and the scene on the device once a generator writes tasks at run time.
- **What the code does:** `render` gives one SVG document with its emoji inside, and it runs in Node and in a browser alike, so the package serves either answer.
- **Options:** empty for now — the task brings them.

### 2.2. The home of the scene's contract

- **Gist:** where the kinds, their members and limits, the objects and the colour words are defined: a JSON Schema of spec beside the module format, or the package's own TypeScript types and checks.
- **What is known:** spec keeps the formats and contracts that more than one repository reads; a scene is written by a model or an author and read by this library and by a topic's solver. The checks of a scene that a schema cannot say — a balance's tilt against its weights, a net that folds into a cube — stay code.
- **What the code does:** the package holds the contract for now: each kind's members and limits are its `check` in TypeScript, and the closed lists are `src/kinds/index.ts`, `src/objects.ts` and the palette of `src/style.ts`.
- **Options:** empty for now — the task brings them.

### 2.3. The language of the words

- **Gist:** in which language the text alternative and a picture's own texts are written, and where the words of objects, colours and kinds are translated.
- **What is known:** a module has an explanation language; the platform's interface is translated by its shared rules of words. A picture's own texts — a label, a day of a calendar — come from the scene.
- **What the code does:** the words are English: each kind's `describe`, and the words of the objects and the colours.
- **Options:** empty for now — the task brings them.

### 2.4. Text in a picture

- **Gist:** the font that a number or a label of a picture is drawn with, the same on every device.
- **What is known:** an SVG shown as an image loads no font of the page; a picture drawn at a build and one drawn on the device may differ in what fonts they can use, so the answer follows how a picture reaches the learner.
- **What the code does:** a label is SVG text in a stack of the device's own fonts, `font` of `src/style.ts`; a picture carries no font file.
- **Options:** empty for now — the task brings them.

### 2.5. The dark theme

- **Gist:** whether a picture keeps its own white ground in the dark theme of `app` or takes its colours from the theme.
- **What is known:** `app` has a light and a dark theme; the colours of a picture carry words that a task may name, so a theme may change their tone but not their name. A file drawn at a build has one look; a picture drawn on the device can follow the theme, so the answer follows how a picture reaches the learner.
- **What the code does:** a picture is drawn on a white ground of its own.
- **Options:** empty for now — the task brings them.

### 2.6. The topics' solvers

- **Gist:** whether a topic's solver — of balances, for one, which proves the heaviest thing or a weight from the scene — lives in this package beside its kind or in the module beside its topic.
- **What is known:** a solver reads only the scene and what the statement gives; a module is data, not code, and the module format's solvers are Starlark of task templates.
- **What the code does:** the solver of balances is in the package for now, `src/solve/balance.ts`, exported as `solveBalance`; its tests hold it to scenes of balances.
- **Options:** empty for now — the task brings them.

### 2.7. How a kind or an object comes into the list

- **Gist:** what a new kind or object needs to enter the list — its examples, its tests, its words — and which version of the package it is.
- **What is known:** a scene's kinds, objects and colours are closed lists, so that a model writes only what the program draws; the version of the package follows semantic versioning, and the answer depends on the home of the scene's contract.
- **What the code does:** [kinds.md](kinds.md) says what a kind brings — its file, its tests, its example scenes and their grades —, and an object comes with its emoji, which `just noto` writes.
- **Options:** empty for now — the task brings them.

## 3. Design

What the code is as built. The points above that it has not settled stay open there, and what the code does for now is named beside each.

### 3.1. The package

- **What it is:** the npm package `@altnovatrail/picture-kit`, ES modules, built by `tsc` from `src/` into `lib/` — JavaScript and its declarations — with one entry point, `lib/index.js`, and no dependency at run time. Nothing under `src/` imports a module of Node or uses the DOM: `tsconfig.build.json` sees neither, and `scripts/package.ts` checks that the build loads its own modules alone, so the package draws in Node at a module's build and in a browser alike. Importing it has no side effect.
- **What it gives:** `render(scene, emoji)` checks a scene and draws it — `{ svg, width, height, alt }` — or throws `SceneError` with the problems; `check(scene)` lists the problems, each with its path, an empty list when the scene can be drawn; `describe(scene)` words a checked scene; `noto` is the source of the emoji the package holds. With them come the closed lists — `kinds`, `objects`, `colorNames`, `shapeNames` —, `wordOf` and `sameThing` for a thing, and `solveBalance`. What `src/index.ts` does not export is the package's own.
- **Its release:** `.github/workflows/release.yml` calls `.github`'s shared `release.yml`, in the line its `RELEASE_LINE` sets: after CI of a push to `main`, when a path of the release has changed, the next patch of the line goes out, its files signed, and a pull request tries it, publishing nothing. `just release-files <version>` writes the files — the package's archive as `npm pack` makes it, at the release's number with `NOTICE` in it, `LICENSE` and `SHA256SUMS` —, checks the archive by `scripts/release.ts` and lets a trial consumer, `scripts/consumer.ts` with `scripts/consumer/main.ts`, type-check its declarations as NodeNext and as Bundler resolve modules, with the types of neither Node nor the DOM. The same commit gives the same sums. npm gets the release's archive itself, the same bytes, so that a consumer's lock file holds what spec's `release-verify-npm` accepts: the first version by the author's hand, and every later one by the release itself, through trusted publishing.
- **Install:** `npm install --save-exact @altnovatrail/picture-kit@<version>`, then `just -f spec/justfile release-verify-npm package-lock.json` in the consumer, before the package enters its code.

### 3.2. The scene and the kinds

- **A scene** is a JSON object whose `kind` names one kind of the closed list in `src/kinds/index.ts`; a scene of any other kind is refused. A kind is a `Kind` of `src/kind.ts`: its name, its members, `check`, `draw` and `describe`, each kind in a file of its own under `src/kinds/`. What a kind must do, and how a new one comes in, is [kinds.md](kinds.md).
- **The check** reads a scene member by member with the helpers of `src/read.ts`, each problem with its path — `scales[1].tilt: must be one of left, right, level` — so that a model that wrote the scene can mend it. Draw runs only on a scene the check passed. A scene that carries `facts`, data the picture does not show, is refused when the picture contradicts them.
- **The renderer**, `src/render.ts`, draws a checked scene with a `Pen` of `src/pen.ts`, which collects the markup and the codes of the emoji it places. Noto Emoji's files give their gradients and clip paths ids that clash between files, so a picture holds each emoji once, as a `<symbol>` whose ids carry the emoji's code, and places it with `<use>`. The document has a white ground and its words as its `<title>`, and the same scene gives the same bytes: no randomness, no time, no environment.
- **The words**, `describe`, say what the picture shows — every count, colour and label — and never what a task asks, so that a screen reader reads them and a model solves the task from them with no picture.
- **The style**, `src/style.ts`: flat fills, one outline of `ink`, and a palette whose every colour has a word, so that a statement can name it.

### 3.3. The objects and their emoji

- **The list**, `src/objects.ts`: each object an id, as a scene writes it — `fruit.apple` —, the code of its Noto Emoji, and its word, singular and plural. A scene names nothing outside it.
- **The emoji**, `src/noto.ts`: the SVG file of each object's emoji, byte for byte as Noto Emoji's folder `2D/svg` gives it at the tag and commit `scripts/noto.ts` pins, and only those of the list. `just noto` writes it and `NOTICE` from GitHub at that commit; `ci-lint` runs the same script with `--check` and fails unless both are what it would write, and the script holds the folder's license to its sha256, so that files under other terms fail too. The package reads the emoji from its own module, with no file system and no network. `render` takes the source of the emoji as an argument, so a consumer may pass its own, one that loads an emoji when a picture needs it.

### 3.4. The solver of balances

`src/solve/balance.ts` reads a balance scene and a question — the heaviest, the lightest, which weighs so much, how many of one thing balance another, which of two is heavier — and the weights a statement gives, if any. It tries every assignment of whole weights to the things, or every order of the weights given, that agrees with every balance, and an answer is proved when it holds in all of them; otherwise the picture does not decide, and the solver says so with the candidates. Without given weights the search is bounded, so a proof stands beside a model's solving with no picture, not alone.

### 3.5. The examples and the gallery

- **Examples:** `examples/scenes/<kind>.json` holds a list of example scenes of each kind, and `examples/grades/<kind>.json`, in the same order, the grade each suits and why, and, where `examples/skills.json` names the module of that grade in a course, the skills of the module whose tasks it suits. The skills are examples the gallery shows; the package knows none. All of them are synthetic, written for the package.
- **The gallery:** `just gallery` builds `gallery/` by `examples/gallery.ts` — every example scene, its words and its JSON, with filters by kind, grade and skill — and serves it with `examples/serve.ts`, a server of Node's own on `127.0.0.1:5180`, until it is stopped. The page loads its data by fetch, so it opens from the server, not as a file. The gallery is never committed and never ships.

### 3.6. The checks

`just ci` runs what CI runs, each a job of `.github`'s shared `typescript.yml` in a stage of `.devcontainer/Dockerfile`: `ci-lint` — Biome, the types of the package's sources and of the tests and scripts, and the emoji against Noto Emoji; `ci-test` — the build, the tests by Node's test runner with the coverage of `src/`, which goes to Codecov from `coverage/lcov.info`, and the package as a consumer takes it; `ci-vuln` — the advisories of what the package ships with; `ci-licenses` — the licenses of the lock file by spec's `licenses-check-repo`, with the exceptions of `licenses.json`, and each package of `@altnovatrail` by `release-verify-npm`. `ci-lint` and `ci-licenses` need the network, and `ci-licenses` needs `spec/`.
