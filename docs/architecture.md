# picture-kit — architecture

> Status: the first release, 2026-11-30: the package, its kinds and objects, the solver of balances and the gallery are built and released. Of what the card left to decide, how a picture reaches the learner and where the topics' solvers live are decided; the rest is still open.
>
> What the component does, what it does not do, and what is still to decide about it. This is the detail of its card in `spec/docs/architecture.md`, the one its heading names `picture-kit`. The card stays the summary: if the detail changes what the card says, the card is changed in `spec` the same way as a question for its registers, by a row «В реестр spec».
>
> Why it was decided so and not otherwise is in [decisions.md](decisions.md); the work plan is in [RUN.md](../RUN.md). The concepts are the glossary of `spec/docs/concepts.md`. The documents and decisions of `spec` are under `spec/docs/`; a text here says in words what it takes from them, and cites none.
>
> A fact no run of ours checks — a provider's terms, a price, a law, a page with no version — becomes a record of [sources.md](sources.md), with its address, the date read and a quote, and a claim here cites the record; a library's documentation or code at a version or commit is a link beside the claim, a test or a measurement its evidence. The results of measurements — what was measured, how, and the numbers — go to `docs/measurements.md`, which the first measurement starts, and here goes only what was decided from them.

## 1. Purpose and bounds

- **Does:** draws the picture of a task from its scene. A scene names a kind of picture from a closed list — balances, groups of things in holders, a grid of cells, pieces of squares, structures of cubes, dice, nets of a cube, tiles, shapes with signs, a card turned or mirrored, a line, a map, clocks and the options of an answer — and gives its members as JSON. The library checks the scene against its kind and refuses it with the path of each problem, draws it as SVG, the same scene always the same bytes, and words it as the picture's text alternative, which a screen reader reads and a model solves from with no picture. The words say what the picture shows, never what a task asks.
- **Does not:** it calls no AI and does not go to the network; it writes no task and gives no verdict. A model or an author writes the scene; a topic's solver reads it to prove the key. It holds no learner's data.
- **Data and links:** its data are its kinds, its list of objects — each an emoji of Noto Emoji's SVGs, taken at a tag under Apache-2.0 ([2D/svg/LICENSE](https://github.com/googlefonts/noto-emoji/blob/e20cbc2bbec1926686be9f9bee7d1d2cfa1fea0e/2D/svg/LICENSE)), never its fonts — and its palette, whose every colour has a word. Its consumer is the writer of tasks in `modules`, which draws the pictures of a module's tasks and proves their keys with it when the module is prepared; it calls no component. It is a TypeScript package with no dependency at run time, `@altnovatrail/picture-kit` on npm, released with the signature of the shared release of `.github`, and it belongs to stage 2.

## 2. To decide when detailed

The points of the card's *To decide when detailed* — a subsection for each. Each is decided by a task of its own in epic E1 of [RUN.md](../RUN.md). A decided point leaves for the design below, and its why goes into the log. A question that goes beyond this repository goes «в реестр spec».

### 2.1. The home of the scene's contract

- **Gist:** where the kinds, their members and limits, the objects and the colour words are defined: a JSON Schema of spec beside the module format, or the package's own TypeScript types and checks.
- **What is known:** spec keeps the formats and contracts that more than one repository reads; a scene is written by a model or an author and read by this library and by a topic's solver. The checks of a scene that a schema cannot say — a balance's tilt against its weights, a net that folds into a cube — stay code.
- **What the code does:** the package holds the contract for now: each kind's members and limits are its `check` in TypeScript, and the closed lists are `src/kinds/index.ts`, `src/objects.ts` and the palette of `src/style.ts`.
- **Options:** empty for now — the task brings them.

### 2.2. The language of the words

- **Gist:** in which language the text alternative and a picture's own texts are written, and where the words of objects, colours and kinds are translated.
- **What is known:** a module has an explanation language; the platform's interface is translated by its shared rules of words. A picture's own texts — a label, a day of a calendar — come from the scene.
- **What the code does:** the words are English: each kind's `describe`, and the words of the objects and the colours.
- **Options:** empty for now — the task brings them.

### 2.3. Text in a picture

- **Gist:** the font that a number or a label of a picture is drawn with, the same on every machine.
- **What is known:** the PNG a learner sees is drawn by the writer of tasks in `modules` with a font file it pins, so its bytes do not depend on the fonts of the machine that prepares the module. Still open: which font, with its license by a link to its version; how the package's SVG names it, so that the writer's rasteriser takes the pinned file; and what the gallery shows in a browser, where an SVG shown as an image loads no font of the page.
- **What the code does:** a label is SVG text in a stack of the device's own fonts, `font` of `src/style.ts`; a picture carries no font file.
- **Options:** empty for now — the task brings them.

### 2.4. The dark theme

- **Gist:** whether a picture's own white ground is all the dark theme of `app` needs.
- **What is known:** `app` has a light and a dark theme; the colours of a picture carry words that a task may name, so their names never change. The learner sees a PNG drawn on a white ground, which has one look and takes no colour of a theme.
- **What the code does:** a picture is drawn on a white ground of its own.
- **Options:** empty for now — the task brings them.

### 2.5. How a kind or an object comes into the list

- **Gist:** what a new kind or object needs to enter the list — its examples, its tests, its words — and which version of the package it is.
- **What is known:** a scene's kinds, objects and colours are closed lists, so that a model writes only what the program draws; the version of the package follows semantic versioning, and the answer depends on the home of the scene's contract.
- **What the code does:** [kinds.md](kinds.md) says what a kind brings — its file, its tests, its example scenes and their grades —, and an object comes with its emoji, which `just noto` writes.
- **Options:** empty for now — the task brings them.

## 3. Design

What the code is as built, and what is decided for it where the code is still to follow. The points above that are not settled stay open there, and what the code does for now is named beside each.

### 3.1. The package

- **What it is:** the npm package `@altnovatrail/picture-kit`, ES modules, built by `tsc` from `src/` into `lib/` — JavaScript and its declarations — with one entry point, `lib/index.js`, and no dependency at run time. Nothing under `src/` imports a module of Node or uses the DOM: `tsconfig.build.json` sees neither, and `scripts/package.ts` checks that the build loads its own modules alone, so the package draws in Node at a module's build and in a browser alike. Importing it has no side effect.
- **What it gives:** `render(scene, emoji)` checks a scene and draws it — `{ svg, width, height, alt }` — or throws `SceneError` with the problems; `check(scene)` lists the problems, each with its path, an empty list when the scene can be drawn; `describe(scene)` words a checked scene; `noto` is the source of the emoji the package holds. With them come the closed lists — `kinds`, `objects`, `colorNames`, `shapeNames` —, `wordOf` and `sameThing` for a thing, `solveBalance`, and the topics' solvers with their API: `solvers`, `prove`, `checkTask`, `matches`, `provesKey`, `unread` and `sameValue`. What `src/index.ts` does not export is the package's own.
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

### 3.4. The topics' solvers

A topic's solver proves a task's key from the same scene the picture is drawn from, so that the key is what the learner sees. A module's tasks are written by models, so the key a model gives is never trusted: the gate holds it to a proof.

- **One interface:** every topic's solver is under `src/solve/`, behind one programming interface for every topic, by which the writer of tasks in `modules` proves the key of every task. A solver reads a scene — the same one `render` draws —, or, for a task with no picture of its kind — the order of children, the ways to choose, what one is sure to get —, only the givens of its statement, and answers a question of its topic with every fact it read, or says that the scene does not decide. The writer lets a task in only when exactly one of its five options matches the answer and that option is its key, whatever the order of the options, and when the solver read every fact of the scene. A solver's tests hold it to its kind's scenes, beside that kind's own tests.
- **No skills:** a solver, like every export of the package, names no skill of a course; the list of skills is the module's.
- **The API**, `src/solve/proof.ts` and `src/solve/index.ts`: a `Solver` has a name, the kinds of scene it reads, the asks of its questions, `check(question, givens, scene)` — problems with their paths —, `facts(scene)` and `solve`. A question is JSON, `{"ask": "how-many", "of": "fruit.pear"}`; givens are what the statement adds to the scene, such as the weights of balances, and a solver that needs none refuses any. `prove(name, scene, question, givens)` checks the scene as `render` does and that the solver reads its kind, then the question and the givens, and throws `SceneError` with every problem; otherwise it gives a `Proof`: proved, with the one answer, or not, with the candidates it cannot tell apart — none when the question has no answer, as a tie or an odd difference — and why.
- **Answers and options:** an answer is a `Value` — `{number}`, `{thing}`, `{text}` (a holder's label), `{letter}` (of a scene of choices) or `{truth}` —, and an option is a value or `{undecided: true}`, "it cannot be told". `matches(option, proof)` reads an option alone, never its place: a value matches the proved answer, and "it cannot be told" an unproved one with two candidates or more, so that the solver has seen the picture allow more than one answer rather than failed.
- **The facts:** every proof names in `reads` each member of the scene it read, `groups[1].items[0]`. `facts(scene)` names the members that carry what the picture shows; a fact no read covers is one the task does not need, a picture that distracts or lies, so the task is refused. A label, a holder's kind or a colour carries no fact; a `?` and `facts`, the hidden data of a scene, neither.
- **The gate**, `checkTask(task)`: the task's scene, question and givens pass as `prove` has them, its options are options, every fact is read, and exactly one option matches, the key — whatever the order of the options. It lists the problems, none when the key is proved.
- **The solvers:** `balance` tries every assignment of whole weights that agrees with every balance, or every order of the given weights, and proves an answer that holds in all of them; without given weights the search is bounded (whole weights up to 12, fewer for more things), so a proof holds within that range. `groups` counts: how many, the difference of two selections, the holder or the thing with the most or the fewest, how many to move to make two holders equal, how many more to reach a number. `coins` adds money: the total, whether it pays a price — enough, or exactly —, the fewest coins and notes that make a price, the change, the group with the most money. `countfig` counts the triangles, squares, rectangles or segments of a figure with the counting its kind checks a scene's facts by. The asks and their members are each solver's question type, `GroupsQuestion` say, in its doc comment. `solveBalance` answers in its own shape, `Answer`, which the solver `balance` wraps.
- **Mazes, programs and pieces:** `grid` walks a maze or a board of squares, through doors and round rocks: the one thing the walker reaches, the fewest steps to a goal. `commands` runs a program of arrows or blocks on a board: what stands where it stops, and which of the options' programs, given as their scenes, brings the walker to the target round obstacles and walls. `pieces` reads pieces of squared paper, a tangram and a floor of tiles, a piece turned the same piece and, when the question says so, flipped: which option fills a gap, how many copies of a piece cover a board — every way to lay them is tried, on a board of at most 36 squares —, which two pieces cover a board, which piece is the odd one out.
- **Orders, ways, sure things, days and clocks:** `order` tries every order of the children, or every way to fill a row's question marks, that keeps the clues and lets the events happen — a pass, one who leaves, one who joins —, and answers who is first, last or at a place, a child's place, or a line's length, "it cannot be told" when the orders answer differently; it reads a `line` row as the start order, its labels names or places, or no scene. `enumerate` lists the pairs of two groups, the routes of a map through a stop, the pairs within a group, the way the groups leave out, and the orders of up to four things that keep their rules. `pigeonhole` takes the unluckiest handful from one container of groups, and one more. `calendar` counts weekdays and dates from torn-off sheets, a month page or a strip; `clock` reads analog clocks round 12 hours. A question mark where an answer goes — an asked sheet, clock or date — is a fact these read with the answer, so a picture that asks what the task does not answer is refused. With no scene, prove and checkTask refuse a task of a solver that reads a kind, so `order` and `enumerate` answer such a task through `check` and `solve` alone.
- **A new solver** is a file of `src/solve/` that exports a `Solver`, enters `solvers`, and comes with tests on the gallery's scenes, on its refusals and on its reads.

### 3.5. The examples and the gallery

- **Examples:** `examples/scenes/<kind>.json` holds a list of example scenes of each kind, and `examples/grades/<kind>.json`, in the same order, the grade each suits and why, and, where `examples/skills.json` names the module of that grade in a course, the skills of the module whose tasks it suits. The skills are examples the gallery shows; the package knows none. All of them are synthetic, written for the package.
- **The gallery:** `just gallery` builds `gallery/` by `examples/gallery.ts` — every example scene, its words and its JSON, with filters by kind, grade and skill — and serves it with `examples/serve.ts`, a server of Node's own on `127.0.0.1:5180`, until it is stopped. The page loads its data by fetch, so it opens from the server, not as a file. The gallery is never committed and never ships.
- **Skills:** the package's programming interface names no skill: the gallery names, beside each example scene of a grade whose module a course has, the skills of that module the scene suits, as examples for whoever writes the course's tasks, and the module keeps the list.

### 3.6. How a picture reaches the learner

- **The path:** the writer of tasks in `modules`, in TypeScript with this package as its library, draws each picture when the module is prepared. `render` gives the SVG, and the writer turns it into a PNG file in the module's `media/`, at twice the picture's size, on a white ground, with a font file the writer pins, so that the same source gives the same bytes on any machine. The module format takes PNG, JPEG and WebP and holds no scene, and the model that reads a learner's work reads no SVG, so the learner and that model see the same file. The picture's text alternative is the package's words, the `alt` that `render` gives.
- **What the package does not do:** it rasterises nothing and holds no font file, so it keeps no dependency at run time and draws in a browser as in Node. Nothing draws a scene on the device: neither `app` nor a module draws with the package while a learner works, since a module's tasks are written when it is prepared.
- **Text and theme:** a number or a label in the PNG takes the writer's pinned font, not the machine's; which font, and how the SVG names it, is still to decide, under text in a picture. The PNG has one look, its white ground, in either theme of `app`; whether that is all the dark theme needs is still to decide too.

### 3.7. The checks

`just ci` runs what CI runs, each a job of `.github`'s shared `typescript.yml` in a stage of `.devcontainer/Dockerfile`: `ci-lint` — Biome, the types of the package's sources and of the tests and scripts, and the emoji against Noto Emoji; `ci-test` — the build, the tests by Node's test runner with the coverage of `src/`, which goes to Codecov from `coverage/lcov.info`, and the package as a consumer takes it; `ci-vuln` — the advisories of what the package ships with; `ci-licenses` — the licenses of the lock file by spec's `licenses-check-repo`, with the exceptions of `licenses.json`, and each package of `@altnovatrail` by `release-verify-npm`. `ci-lint` and `ci-licenses` need the network, and `ci-licenses` needs `spec/`.
