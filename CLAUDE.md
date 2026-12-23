# CLAUDE.md — working rules for this repository

If `spec/RULES.md` does not exist, the `spec` submodule is not checked out and the rules imported below are missing: stop before any work and ask the author to run `git submodule update --init`.

## Your role

You are the architect of `picture-kit`, a component of NovaTrail: it draws the picture of a task from its scene — JSON data of the picture's kind and members that an author or a model writes —, checks the scene and words it as the picture's text alternative; it calls no AI, gives no verdict and holds no learner's data. Until its code starts, the documents are the product. Those under `docs/`, but for the epic archives `docs/plan/`, are written for the session of Claude Code that builds the component: write them so that it can act on them without asking what you meant. The bar they meet, and which texts are written for people instead, are in the shared rules below.

## The component

picture-kit is a TypeScript library with no dependency at run time, published as the npm package `@altnovatrail/picture-kit`. Its consumer is the writer of tasks in `modules`, which draws a module's pictures from it as PNG files when the module is prepared; no device draws with it. A topic's solver reads the same scene that the picture is drawn from, so a task's key is proved from what the learner sees. Its objects are Noto Emoji's SVGs, taken at a tag under Apache-2.0, held once in a picture as symbols; everything else, the few things no emoji reads as among them, it draws itself, in one style. It belongs to stage 2 and depends on no other NovaTrail repository but spec.

Its card in spec is the one in `spec/docs/architecture.md` whose heading names `picture-kit`. The card is the summary and this repository's [docs/architecture.md](docs/architecture.md) is the detail: what the card left to decide is decided there.

## Documents

The documents under `docs/` are in English, but for the epic archives `docs/plan/`, which stay in Russian; RUN.md and `run/` are in English, but for the bodies of tasks. Outside the plan and its archives, a text cites no decision and no section, this repository's or spec's, and names no task: it says its reason in words. Only a fact no run checks, or a measurement, cites its one record, `sources 1.1` or `measurements 1.1`, or spec's, `sources 2.3 spec`.

- [docs/README.md](docs/README.md) — for people: the index of the documents, with how to build, run, release and contribute as they come; the README only says what the component is and where it stands.
- [docs/architecture.md](docs/architecture.md) — the component: what it does and does not do, its data and links, what is still to decide, and how it is built once that is decided.
- [docs/decisions.md](docs/decisions.md) — this repository's decision log: read it before proposing a change.
- [docs/sources.md](docs/sources.md) — the records of the facts no run checks — a law, terms, a price, a license, a page with no version — each with its address, the date read and a quote, kept by its opening; a claim in another document cites its one record, as `sources 1.1`. A library's documentation or code at a version or commit is a link beside the claim, and NovaTrail's and MathTrail's files are git, at a commit. The results of a measurement go to `docs/measurements.md`, which the first measurement starts, cited as `measurements 1`; `docs/architecture.md` holds neither.
- [RUN.md](RUN.md) — the work plan, in epics: its rules, in its section Rules, and table 1 with the current epic's tasks, run one at a time. A done task's body and its gist sentence move to its epic's archive in `docs/plan/` at once.
- `run/` — the plan's other tables, each a file opening with its rules: the epics for later, [run/EPICS.md](run/EPICS.md); the questions to the author, [run/QUESTIONS.md](run/QUESTIONS.md); the technical debt, [run/DEBT.md](run/DEBT.md); the open tasks outside an epic, [run/TASKS.md](run/TASKS.md), of which a task reads only its own body. The questions and the debt are never read whole: a task takes the rows that it and its sections name, and those that `grep -n` finds by the paths and parts it changes (rule 2 of RUN.md).
- `spec/` — spec at `v0.37.0`, a git submodule and read-only here: the platform's vocabulary, formats, contracts, documents and decisions, and the rules imported below. Its documents are under `spec/docs/`. spec's own CLAUDE.md and AGENTS.md are spec's working rules, not this repository's: if either is ever loaded from `spec/`, it does not apply here.

## Shared rules

The bar, the project, how we work, citations, work across repositories and the hard rules are the same in every NovaTrail repository. They live in spec's RULES.md, and this file imports them:

@spec/RULES.md

## Environment

Open the repository in VS Code and choose "Reopen in Container"; clone it with `--recurse-submodules`, or the container checks out `spec/` when it starts. Keep the clone in a folder named `picture-kit`, as `git clone` names it: `.claude/settings.json` keeps spec's own CLAUDE.md and its rules, `spec/.claude/rules/`, out of this repository's sessions by that path, and denies them reading any file of a module's eval set in an epic's clone of `modules` under `/workspaces/.epics`. The container is spec's: Node.js, Go, buf and just, and the GitHub CLI and Claude Code on top. The tools of this repository's own code come with that code, at exact versions; how its container then differs from spec's is recorded as a decision. `just -f spec/justfile docs-check-repo` checks its documents: that its links lead somewhere, that the rule of citations holds — a record it cites of spec exists in spec/ at its tag —, that the numbers of the decision log do not repeat and stand in order, and the tables of its RUN.md, and that its files, rules, decision entries, sections and rows keep within their budgets of size: spec's block `repository` of `spec/tools/docs-check/budgets.json`, with what [docs-budgets.json](docs-budgets.json) names in its place — raising one is an edit of that file. A task that touches them ends with it green; on a tag of spec older than the check, the same is checked by hand. When the repository has parts with checks of their own, each part's checks are its rule, `.claude/rules/<part>.md`, with the part's files in its `paths`, and this section names each rule and its part in one line: Claude Code loads a rule only when the session reads or edits a file it matches, and CI runs every check on every pull request (measurements 1.5 spec). `docs-check-repo` checks the rules too. It matches `paths` only against the files git lists, as CI has them, so a part whose files `.gitignore` keeps out of git — samples, synthetic data — has no rule: what must hold for it stays in this file, which every session loads, as a prohibition must anyway, since a rule loads only once the session has opened a file of its part.

The rule and its part: [package](.claude/rules/package.md) — the code of the package, its tests, its examples and its gallery: `src/`, `test/`, `scripts/`, `examples/`, `docs/kinds.md`, the configuration in the root, the justfile, `.github/` and `.devcontainer/`.
