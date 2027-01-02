# Decision log of picture-kit

> Why picture-kit is built the way it is. Each entry: what was decided, why, what was rejected, and in its tail "— *Consequence:*" the files, by their paths, that a change of it edits.
>
> **Rule:** do not propose again what was rejected without new facts. If a decision has to change, ask the author and rewrite its entry in its place, and every entry the change touches: an entry is its text in force — what was decided, why, what was rejected and what a change of it edits —, git keeps the old text, and the commit says why. An entry's number stands in its heading alone: an entry cites no other entry and no section, says in words what it rests on, and carries no date of who decided it and no amendment; a fact that no run of ours checks cites its one record of [sources.md](sources.md).
>
> The repository was set up 2026-11-29 from the template of `spec` v0.23.2. How it comes to differ from the template — tools in the devcontainer, rules in RUN.md — is recorded here as a decision. Next number — R11.
>
> Open questions that concern several repositories — О-, П-, Т- — are in the registers of `spec`, in `spec/docs/product.md`, `spec/docs/privacy.md` and `spec/docs/repositories.md`. What is still to decide in the component itself is in [architecture.md](architecture.md).

**R01. The release of picture-kit is `.github`'s shared `release.yml`, in the line its `RELEASE_LINE` names, whose files `just release-files` writes: the npm archive of the package at the release's number, `LICENSE` and `SHA256SUMS`. The recipe checks the archive that goes out — what it holds, and a trial consumer of its declarations. After CI of a push to `main`, and by the button, a release goes out when one of its paths has changed, and npm gets the same archive; every pull request tries the release and publishes nothing. The first version goes to npm by hand, and every later one by trusted publishing, without a token.** As `skill-map`, the platform's other TypeScript package, releases its own.
- **`release.yml`** runs on `workflow_run` of CI on `main`, when CI passed on a push to the repository itself — the filter of branches lets the CI of a fork's branch named `main` through too —, on `pull_request` and by the button, with `contents: write`, `id-token: write` and `actions: read`, and `publish` false on a pull request. Its `npm-package` is `@altnovatrail/picture-kit` on every event: on a pull request the npm step checks the archive and tries its publishing without doing it, and a release publishes it.
- **The paths** are what a consumer gets and what it is built from: `src/*.ts`, the emoji of `src/noto.ts` among them; `package.json`, `tsconfig.base.json`, `tsconfig.build.json` and `justfile`; README, `LICENSE` and `NOTICE`, which the archive holds; `.devcontainer/Dockerfile`, whose stage `toolchain-core` runs npm; and `release.yml`, so that a change of the line gives a release. A change of one of them gives a version — of a tool of development in `package.json`, a recipe of the `justfile` or the Dockerfile too, Dependabot's bumps among them, since each takes part in building or holding the archive; the tests, the examples, the scripts, `docs/` and the lock file give none.
- **`release-files <version>`** runs in `toolchain-core` on the commit's tree alone, with no git, no submodule and no token: the number strictly `v<major>.<minor>.<patch>`; `scripts/package.ts`; a copy of what `npm pack` takes by its own list, its modes set to `u=rwX,go=rX`, since `npm pack` keeps the modes the builder's umask gave; the version without `v` set in the copy alone, so that the tree keeps `0.0.0`; `scripts/release.ts`, which checks the one archive — its name, version, file name and the build alone with `LICENSE` and `NOTICE` — and names it; `scripts/consumer.ts --release`, which type-checks `scripts/consumer/main.ts` against it under NodeNext and Bundler, strict, without `skipLibCheck` and with the types of neither Node nor the DOM; then `LICENSE` and `SHA256SUMS`. `npm pack` fixes the files' times and order, so the same commit gives the same sums.
- **npm.** A trusted publisher is set on a package the registry holds, and the shared release refuses a package npm lacks ([its release.yml at v0.1.36](https://github.com/altnovatrail/.github/blob/715094abb7c5d6dbcfa37f374ded17621d1288d5/.github/workflows/release.yml)), so the first version is the author's: the release's archive itself, from an empty folder — `npm publish ./altnovatrail-picture-kit-0.1.0.tgz --access public` —, then `npm trust github @altnovatrail/picture-kit --file release.yml --repository altnovatrail/picture-kit --allow-publish`, with two-factor authentication required and no bypass tokens. `package.json` names its repository as `git+https://github.com/altnovatrail/picture-kit.git`, which the registry checks for provenance.
- **Settings:** immutable releases, and the ruleset `v-tags` over `refs/tags/v*` with `update`, `deletion` and `non_fast_forward`, without bypass.

— *Why:*
- a release cannot be undone: an immutable release cannot be replaced, and a number npm once took never comes back, as the shared release says of both, so the trial of every pull request catches a recipe's error first;
- the paths hold what a consumer gets and what builds it, as `skill-map`'s do: a change of the documents, the tests or the lock file brings no consumer a new version, and a change of what builds the archive does, so that its release is the one its own commit built;
- the consumer in the recipe: a release whose declarations a consumer's TypeScript would refuse does not go out, and the package that draws in a browser and in Node alike is checked to need neither one's types;
- npm gets the release's own bytes, so that spec's `release-verify-npm` accepts a consumer's lock file.

— *Rejected:* a token for npm in the repository's secrets — trusted publishing needs none, and a token kept is a token to leak; a release on a tag pushed by hand — nobody tags by hand in NovaTrail; the line 0.0 — a first version that consumers pin starts the line 0.1, as `skill-map`'s does; a new number in the same line for a change that breaks a consumer — while the major is 0, a change of the API that a consumer's code must follow, as the topic solvers' options and scene-less tasks were, starts the next line.

— *Consequence:* `.github/workflows/release.yml`; `justfile`; `scripts/release.ts`, `scripts/consumer.ts`, `scripts/consumer/main.ts`, `scripts/tar.ts` and their tests; `package.json`; `docs/architecture.md`; `docs/README.md`; README.md.

**R02. A picture reaches the learner as a PNG file in the module's `media/`, which the writer of tasks in `modules` draws from picture-kit's SVG when the module is prepared: at twice the picture's size, on a white ground, with a font file the writer pins. The picture's text alternative is picture-kit's words. picture-kit draws SVG and rasterises nothing.** The platform settled it so for the module of grade 1 of the course "Olympiad tasks", which answers spec's question Т-43.
- **What the package gives** is what it gives already: `render` checks a scene and draws one SVG document with its emoji inside, its width, its height and its words; the writer turns the document into the PNG and the words into the picture's text alternative.
- **The font.** A number or a label in the PNG is drawn with the font file the writer pins, never with the fonts of the machine that prepares the module, so the same source gives the same bytes anywhere. The font is Golos Text, which picture-kit's SVG names first.
- **The theme.** The PNG has one look, its own white ground, in either theme of `app`: a PNG takes no colour of a theme.
- **No drawing on the device.** Neither `app` nor a module draws with the package while a learner works: a module's tasks are written when it is prepared, each key known when the module is checked.

— *Why:*
- the module format takes PNG, JPEG and WebP and holds no scene, so a PNG asks nothing new of the format, of `module-kit` or of `app`;
- the model that reads a learner's work reads no SVG, so the learner and that model see the same file;
- a font file pinned with the rasteriser makes the PNG the same bytes on any machine, as `render` gives the same SVG;
- with no rasteriser and no font file in it, the package keeps no dependency at run time and draws in a browser as in Node.

— *Rejected:* SVG as a media format of the module format — a version of the format, of `module-kit`, of `app` and of `canvas`, and a rasteriser in `api` for the model that reads a learner's work, for a picture that a PNG already gives; the scene in a task, drawn on the device — the most work, and needed only by generating tasks on the fly, which the platform does not do.

— *Consequence:* `docs/architecture.md`; README.md; CLAUDE.md.

**R03. The topics' solvers live in picture-kit, under `src/solve/`, behind one programming interface for every topic: a solver reads a scene, or, for a task with no picture of its kind — the order of children, the ways to choose, what one is sure to get —, only its givens, and answers a question of its topic with every fact it read, or says that the scene does not decide. picture-kit knows no skills: its gallery names, beside each example scene, the skills of the course "Olympiad tasks" that the scene suits, as examples, and the module keeps the list of skills.**
- **One interface.** The writer of tasks in `modules` proves the key of every task by it, whatever the topic: a task enters only when exactly one of its five options matches the solver's answer and that option is its key, whatever the order of the options, and when the solver read every fact of the scene — so the facts a solver read are part of its answer.
- **The same scene.** A solver reads the scene that `render` draws, so the key is proved from what the learner sees; its tests hold it to its kind's scenes, beside that kind's own tests.
- **The solver of balances** is the first, and comes under the interface with the rest.
- **Skills.** No export of the package names a skill; the skills beside a scene in the gallery are examples of the course for whoever writes its tasks, as a scene's grade is.

— *Why:*
- the solver reads what the kind defines, so a kind's check and the proof of a key read one scene in one home, tested together;
- one interface lets the writer prove every task the same way, a task with no picture among them;
- the list of a course's skills is the module's: in the package it would tie the library to one course, and each change of the skills would be a version of the package.

— *Rejected:* solvers in the module — a module is data, not code; solvers in the writer of tasks in `modules` — two homes for proofs, and the writer would need tests of its own of how a scene is read; skills in the package's programming interface — it ties the library to one course, and each change of the skills is a version of the package.

— *Consequence:* `src/solve/` and `src/index.ts` with their tests; `examples/`; `docs/architecture.md`; README.md.

**R04. picture-kit draws and words a picture in English or in Russian: `render(scene, emoji, { lang, texts })` and `describe(scene, { lang, texts })` take the language, English when none is given, and the scene is the same in every language. Each kind says in which languages it speaks; a picture in a language its kind lacks is refused. The words of the kinds, the objects, the colours and the shapes are the package's own in each language, the first names of people and creatures are its table of names, and any other text a scene writes of its own comes from the caller's texts, or is refused.**
- **The words.** Each kind's `describe` takes a tongue, and its `draw` the pen's: the words drawn inside the picture — a caption, a weekday, a rule — are in the same language as its text alternative. English stays what it was, byte for byte. Russian counts by the three forms a number takes, its adjectives agree with their nouns, and every object has its Russian noun in `src/ru-objects.ts`, held by a test to the same list as `src/objects.ts`.
- **A scene's own texts.** A label, a title or a caption that holds a word is translated by the table of names, `src/names.ts`, or by the caller's `texts`, which win over the table: one dictionary may serve every scene of a module. A letter, a sign or an expression with a letter stands as it is; a number takes a decimal comma and a true minus sign, and a unit after it its Russian abbreviation, while the scene keeps the point and the hyphen, so that a solver reads one scene. A text with a word and no translation is refused, so that a picture never mixes two languages.
- **The table of names** is exported, `names` and `creatures`, each English name with its Russian nominative, genitive and gender, so that a module's translation of its statements calls a child by the same name as its picture does. The names keep their sound in Russian, since they are made-up first names of many origins, and no two share their Russian words.
- **Which kinds.** The kinds the official modules draw speak English and Russian; every other kind speaks English alone until a task needs it in Russian.
- **A picture with words.** The caller tells a picture whose drawing changes with the language by comparing the two documents without their titles: such a picture needs a file of its own in each language, and any other one its words alone.

— *Why:*
- the solver reads the scene, so a key proved once holds in every language when the scene never changes;
- the package already knows every word a picture holds: its kinds, objects, colours and shapes, so a translation of them belongs beside the English;
- a scene's free text is the module's, and the module's translation knows it, so the caller gives it, once for the module;
- a refusal finds a missing word at the module's build, where a silent English word would reach a learner.

— *Rejected:* a scene translated by the caller, its labels and enumerations in Russian — two scenes for one key, and a solver that would have to read Russian; English words in a Russian picture where a word is missing — a silent gap a learner would see; Russian names that are Russian first names — the module's names are of many origins on purpose; every kind in Russian at once — the official modules need fewer than half of the kinds, and each kind's words are a task of their own.

— *Consequence:* `src/lang.ts`, `src/ru.ts`, `src/ru-objects.ts`, `src/names.ts`, `src/error.ts`, `src/kind.ts`, `src/pen.ts`, `src/render.ts`, `src/things.ts`, `src/index.ts`, the kinds under `src/kinds/` with their tests, `test/lang.test.ts`; `scripts/consumer/main.ts`; `docs/architecture.md`; `docs/kinds.md`.

**R05. The contract of a scene — the kinds, their members and limits, the objects, the colour words — lives in the package: a kind's `check` in TypeScript, and the closed lists `src/kinds/index.ts`, `src/objects.ts` and `src/style.ts`. Its version is the package's.** A consumer reads the lists from the package's exports and holds a scene to them with `check`.

— *Why:*
- one repository reads a scene, the writer of tasks in `modules`, and it reads it through the package: no second reader needs a contract beside the code;
- much of a check no schema says — a balance's tilt against its weights, a net that folds into a cube, a number that would not fit its box —, so a schema would be a second and weaker text of the same limits, and the two would part;
- a kind, its limits, its drawing and its words change together, in one change under one set of tests.

— *Rejected:* a JSON Schema in `spec` beside the module format — spec keeps what more than one repository reads, and each new kind would wait for a release of spec; a schema generated from the types — it would hold the members and not the limits, and nobody would read it.

— *Consequence:* `src/kinds/`, `src/objects.ts`, `src/style.ts`, `src/index.ts`; `docs/architecture.md`; `docs/kinds.md`.

**R06. The numbers and the labels of a picture are drawn in Golos Text. The SVG names it first in its stack of fonts, `font` of `src/style.ts`, and carries no font file; the writer of tasks in `modules` keeps the font's files, pinned by their sums, and its rasteriser takes them. A browser that shows the gallery takes the next font of the stack the device has, where Golos Text is not installed.**

— *Why:*
- the learner sees the writer's PNG, so the one font that has to be the same everywhere is the one the writer pins;
- Golos Text has Latin and Cyrillic drawn as one, which a picture in English and in Russian needs, and the SIL Open Font License 1.1 ([OFL.txt](https://github.com/googlefonts/golos-text/blob/58e7cb1b36693c4d017c33c2c52dc60027449053/OFL.txt)), under which its files lie in a repository beside its text;
- the gallery is for whoever writes scenes: another font there moves a label by a few pixels and changes no picture a learner sees.

— *Rejected:* the font inside each SVG — a font's bytes in every picture, for a document only the writer reads; letters as outlines — the package would hold a font and lay text out itself; the fonts of the machine — the same source would give other bytes on another machine.

— *Consequence:* `src/style.ts`, `textWidth` of `src/pen.ts`; `modules`' `tools/tasks/fonts/` and `tools/tasks/fonts.ts`; `docs/architecture.md`.

**R07. A picture keeps its white ground in the dark theme of `app` too: it has one look, and nothing in it follows a theme.**

— *Why:*
- a statement names the colours of a picture, and a word belongs to the colour it was given for: a red ball is red in either theme;
- ink on white is what every picture, its thin lines and its white things among them, is drawn and looked at for, by a program and by a person; a second look would need the same looking again, picture by picture;
- the learner and the model that reads a learner's work see one file.

— *Rejected:* a second PNG for the dark theme — twice the files of a module and twice the review, for the same picture; a ground with no colour — ink outlines and black numbers would vanish on a dark page.

— *Consequence:* `src/render.ts`; `docs/architecture.md`.

**R08. A new kind or a new thing enters the list with what makes it whole, and gives the next minor version of the package; a redraw of what is there gives a patch.** While the major is 0, a minor version is the next line, `RELEASE_LINE` of `.github/workflows/release.yml`, set in the change that brings the kind or the thing.
- **A kind** brings its file — members, check, drawing, words —, its tests, its example scenes with their grades, and its words in both languages if an official module draws it.
- **A thing** brings its id, its word in both languages, and its picture: the emoji of Noto Emoji that reads as the thing, or a drawing of the package's own.
- **A new member of a kind, a new value of one or a new export** is a new thing for whoever writes a scene, and counts as one.
- **A redraw** — another picture or other words of a scene that already passed — is a patch, a refusal of a scene whose picture would mislead among them. A module takes it by building its pictures anew: every changed file shows in its pull request, and the author looks at each.

— *Why:*
- the number tells a consumer what to do: after a minor version there is something new to write scenes with, after a patch the same scenes give other files;
- a list that grows by whole entries never holds a kind with no example, which nobody has looked at, nor a thing with no word.

— *Rejected:* a redraw as a minor version — every mended line would look like a new kind; a kind without examples or tests, to be finished later — a model would write scenes of it first.

— *Consequence:* `.github/workflows/release.yml`; `docs/kinds.md`; `docs/architecture.md`.

**R09. A thing is an emoji of Noto Emoji where one reads as the thing, and a drawing of the package's own where none does: `src/own.ts` holds these, each an SVG file in the palette, under a code of its own that `src/objects.ts` names as it names an emoji's.** The button, the brick, the whole jigsaw puzzle and the post are drawn so.

— *Why:*
- a child and a model that solved tasks from their pictures read the emoji of a round control as a tyre, not a button, a wall as many bricks, not one, and a single piece as no whole puzzle, which is a thing beside the piece; Noto Emoji has no post at all;
- a thing's id, its word and its place in a scene stay as they are, so a scene written before draws the better picture with no change;
- the script that writes the emoji holds each to Noto Emoji's bytes, so a drawing of our own cannot stand among them unmarked.

— *Rejected:* emoji changed by hand — they would no longer be the files their license's notice names; another set of icons — a second style and a second license for four things; leaving the things out — tasks of published modules name them.

— *Consequence:* `src/own.ts`, `src/objects.ts`, `src/ru-objects.ts`, `src/render.ts`, `scripts/noto.ts` and their tests; `docs/architecture.md`; `docs/kinds.md`; README.md; CLAUDE.md.

## The sheet a picture is laid out for

**R10. A picture is laid out for one of three sheets, `wide`, `narrow` or `phone`, and the caller names it; `wide` is the default, and none changes with another.**

— *Why:* a picture 640 px wide has words of 5 px on a phone, and the pictures released must keep their bytes. A narrow sheet is reckoned at 358 px, but the paper of a task leaves its picture some 255 px of a phone, where the words of many narrow pictures come to 6 or 7 px; `phone` is reckoned at those, at least 9 px a word.

— *Rejected:* larger sizes for all, which redraw every released picture; larger sizes on the narrow sheet, by which modules are released too; a member of the scene, which makes the same task another task.

— *Consequence:* `src/lang.ts`, `src/render.ts`, `src/index.ts`, `src/pen.ts`, `src/kinds/` and their tests; `docs/kinds.md`; `docs/architecture.md`.
