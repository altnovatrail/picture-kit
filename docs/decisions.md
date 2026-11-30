# Decision log of picture-kit

> Why picture-kit is built the way it is. Each entry: what was decided, why, what was rejected, and in its tail "— *Consequence:*" the files, by their paths, that a change of it edits.
>
> **Rule:** do not propose again what was rejected without new facts. If a decision has to change, ask the author and rewrite its entry in its place, and every entry the change touches: an entry is its text in force — what was decided, why, what was rejected and what a change of it edits —, git keeps the old text, and the commit says why. An entry's number stands in its heading alone: an entry cites no other entry and no section, says in words what it rests on, and carries no date of who decided it and no amendment; a fact that no run of ours checks cites its one record of [sources.md](sources.md).
>
> The repository was set up 2026-11-29 from the template of `spec` v0.23.2. How it comes to differ from the template — tools in the devcontainer, rules in RUN.md — is recorded here as a decision. Next number — R04.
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
- **The font.** A number or a label in the PNG is drawn with the font file the writer pins, never with the fonts of the machine that prepares the module, so the same source gives the same bytes anywhere. Which font it is, how picture-kit's SVG names it so that the writer's rasteriser takes that file, and what the gallery shows in a browser meanwhile are still to decide, under text in a picture.
- **The theme.** The PNG has one look, its own white ground, in either theme of `app`; a PNG takes no colour of a theme, so whether its white ground is all the dark theme needs is still to decide.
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
