# The documents of picture-kit

What the [README](../README.md) of the repository leaves out, which says only what the component is and where it stands in NovaTrail. How to build and run the component, and anything else of the kind, is added here as it comes, or in a document of its own that this list names.

## Build, run and check

The repository opens in its devcontainer, which has Node.js and just; `just --list` names every recipe, and a recipe that runs the code installs the packages of `package-lock.json` first.

- `just gallery` — builds the gallery of the example scenes into `gallery/` and serves it at http://127.0.0.1:5180/ until Ctrl+C. The page fetches its data, so it opens from the server, not as a file; in VS Code the port is forwarded and the browser opens by itself.
- `just build` — the package into `lib/`.
- `just ci` — the four checks CI runs: `ci-lint`, `ci-test`, `ci-vuln` and `ci-licenses`. `ci-lint` and `ci-licenses` need the network, and `ci-licenses` needs `spec/` checked out.
- `just noto` — the emoji of the list of objects, `src/noto.ts`, and `NOTICE`, written anew from Noto Emoji after an object is added.
- `just fmt` — formats the code as `ci-lint` checks it.
- `just release-files v0.1.0` — the files of a release into `dist/`, as the shared release builds them: what a pull request's trial and a release run. Nobody tags by hand: a release comes out by itself after CI on `main`.

## Contributing

Report a bug or propose a change in an [issue](https://github.com/altnovatrail/picture-kit/issues), in English, and open one before a pull request unless the pull request fixes a typo or a broken link. How a change comes in, with every commit signed off, and what every change keeps to are in the organization's [CONTRIBUTING.md](https://github.com/altnovatrail/.github/blob/main/CONTRIBUTING.md); the rules every NovaTrail repository shares are in spec's [RULES.md](https://github.com/altnovatrail/spec/blob/main/RULES.md): code comes with its tests. Report a vulnerability privately, as the [security policy](https://github.com/altnovatrail/picture-kit/security/policy) says, never in a public issue.

## The documents

- [architecture.md](architecture.md) — the component: what it does and does not do, its data and links, what is still to decide, and how it is built and checked.
- [kinds.md](kinds.md) — how to add a kind of scene: its contract, the shared parts, its tests and examples.
- [decisions.md](decisions.md) — the decision log: what was decided, why, and what was rejected.
- [sources.md](sources.md) — the records of the facts no run checks that the documents rest on, each with its address, the date read and a quote.
- [RUN.md](../RUN.md) — the work plan, in epics.
- `run/` — the plan's other tables: [the epics for later](../run/EPICS.md), [the open questions](../run/QUESTIONS.md), [the technical debt](../run/DEBT.md) and [the tasks outside an epic](../run/TASKS.md).

The working rules, for people and coding agents alike, are in [CLAUDE.md](../CLAUDE.md) and [AGENTS.md](../AGENTS.md); those of the package's code are in [.claude/rules/package.md](../.claude/rules/package.md). The platform's shared vocabulary, formats, contracts and decisions are in [spec](https://github.com/altnovatrail/spec), checked out here as a git submodule: clone this repository with `git clone --recurse-submodules`.
