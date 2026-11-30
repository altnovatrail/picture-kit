# picture-kit — architecture

> Status: a frame from the template of `spec`, 2026-11-29.
>
> What the component does, what it does not do, and what is still to decide about it. This is the detail of its card in `spec/docs/architecture.md`, the one its heading names `picture-kit`. The card stays the summary: if the detail changes what the card says, the card is changed in `spec` the same way as a question for its registers, by a row «В реестр spec».
>
> Why it was decided so and not otherwise is in [decisions.md](decisions.md); the work plan is in [RUN.md](../RUN.md). The concepts are the glossary of `spec/docs/concepts.md`. The documents and decisions of `spec` are under `spec/docs/`; a text here says in words what it takes from them, and cites none.
>
> A fact no run of ours checks — a provider's terms, a price, a law, a page with no version — becomes a record of [sources.md](sources.md), with its address, the date read and a quote, and a claim here cites the record; a library's documentation or code at a version or commit is a link beside the claim, a test or a measurement its evidence. The results of measurements — what was measured, how, and the numbers — go to `docs/measurements.md`, which the first measurement starts, and here goes only what was decided from them.

## 1. Purpose and bounds

- **Does:** draws the picture of a task from its scene. A scene names a kind of picture from a closed list — balances, groups of things in holders, a grid of cells, pieces of squares, structures of cubes, dice, nets of a cube, tiles, shapes with signs, a card turned or mirrored, a line, a map, clocks and the options of an answer — and gives its members as JSON. The library checks the scene against its kind and refuses it with the path of each problem, draws it as SVG, the same scene always the same bytes, and words it as the picture's text alternative, which a screen reader reads and a model solves from with no picture. The words say what the picture shows, never what a task asks.
- **Does not:** it calls no AI and does not go to the network; it writes no task and gives no verdict. A model or an author writes the scene; a topic's solver reads it to prove the key. It holds no learner's data.
- **Data and links:** its data are its kinds, its list of objects — each an emoji of Noto Emoji's SVGs, taken at a tag under Apache-2.0, never its fonts — and its palette, whose every colour has a word. Its consumers are the pictures of the tasks of `modules`, and later a module's task generator and `app`; it calls no component. It is a TypeScript package with no dependency at run time, `@altnovatrail/picture-kit` on npm, released with the signature of the shared release of `.github`, and it belongs to stage 2.

## 2. To decide when detailed

The points of the card's *To decide when detailed* — a subsection for each. Each is decided by a task of its own in epic E1 of [RUN.md](../RUN.md). A decided point leaves for the design below, and its why goes into the log. A question that goes beyond this repository goes «в реестр spec».

### 2.1. How a picture reaches the learner

- **Gist:** whether a module carries a picture as a file drawn at its build — a PNG, or SVG once the format allows it — or carries the scene, which the device draws. It decides what the first consumer, `modules`, needs, and what the package must do in a browser.
- **What is known:** the module format's media are PNG, JPEG, WebP and MP3; no part of the format holds a scene. The question concerns the format, `modules` and `app`, so it is spec's open question Т-43, whose recommendation is SVG for the first pictures and the scene on the device once a generator writes tasks at run time.
- **Options:** empty for now — the task brings them.

### 2.2. The home of the scene's contract

- **Gist:** where the kinds, their members and limits, the objects and the colour words are defined: a JSON Schema of spec beside the module format, or the package's own TypeScript types and checks.
- **What is known:** spec keeps the formats and contracts that more than one repository reads; a scene is written by a model or an author and read by this library and by a topic's solver. The checks of a scene that a schema cannot say — a balance's tilt against its weights, a net that folds into a cube — stay code.
- **Options:** empty for now — the task brings them.

### 2.3. The language of the words

- **Gist:** in which language the text alternative and a picture's own texts are written, and where the words of objects, colours and kinds are translated.
- **What is known:** a module has an explanation language; the platform's interface is translated by its shared rules of words. A picture's own texts — a label, a day of a calendar — come from the scene.
- **Options:** empty for now — the task brings them.

### 2.4. Text in a picture

- **Gist:** the font that a number or a label of a picture is drawn with, the same on every device.
- **What is known:** an SVG shown as an image loads no font of the page; a picture drawn at a build and one drawn on the device may differ in what fonts they can use, so the answer follows how a picture reaches the learner.
- **Options:** empty for now — the task brings them.

### 2.5. The dark theme

- **Gist:** whether a picture keeps its own white ground in the dark theme of `app` or takes its colours from the theme.
- **What is known:** `app` has a light and a dark theme; the colours of a picture carry words that a task may name, so a theme may change their tone but not their name. A file drawn at a build has one look; a picture drawn on the device can follow the theme, so the answer follows how a picture reaches the learner.
- **Options:** empty for now — the task brings them.

### 2.6. The topics' solvers

- **Gist:** whether a topic's solver — of balances, for one, which proves the heaviest thing or a weight from the scene — lives in this package beside its kind or in the module beside its topic.
- **What is known:** a solver reads only the scene and what the statement gives; a module is data, not code, and the module format's solvers are Starlark of task templates.
- **Options:** empty for now — the task brings them.

### 2.7. How a kind or an object comes into the list

- **Gist:** what a new kind or object needs to enter the list — its examples, its tests, its words — and which version of the package it is.
- **What is known:** a scene's kinds, objects and colours are closed lists, so that a model writes only what the program draws; the version of the package follows semantic versioning, and the answer depends on the home of the scene's contract.
- **Options:** empty for now — the task brings them.

## 3. Design

Empty for now. What is decided of the points above moves here: what parts the component is made of, its types and data, how it is linked with other repositories.
