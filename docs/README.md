# The documents of picture-kit

What the [README](../README.md) of the repository leaves out, which says only what the component is and where it stands in NovaTrail. How to build and run the component, and anything else of the kind, is added here as it comes, or in a document of its own that this list names.

## Build, run and check

The repository opens in its devcontainer, which has Node.js and just; `just --list` names every recipe, and a recipe that runs the code installs the packages of `package-lock.json` first.

- `just gallery` — builds the gallery of the example scenes and the balance tasks into `gallery/` and serves it at http://127.0.0.1:5180/ until Ctrl+C. The page fetches its data, so it opens from the server, not as a file; in VS Code the port is forwarded and the browser opens by itself.
- `just build` — the package into `lib/`.
- `just ci` — the four checks CI runs: `ci-lint`, `ci-test`, `ci-vuln` and `ci-licenses`. `ci-lint` and `ci-licenses` need the network, and `ci-licenses` needs `spec/` checked out.
- `just noto` — the emoji of the list of objects, `src/noto.ts`, and `NOTICE`, written anew from Noto Emoji after an object is added.
- `just fmt` — formats the code as `ci-lint` checks it.

## The documents

- [architecture.md](architecture.md) — the component: what it does and does not do, its data and links, what is still to decide, and how it is built and checked.
- [kinds.md](kinds.md) — how to add a kind of scene: its contract, the shared parts, its tests and examples.
- [decisions.md](decisions.md) — the decision log: what was decided, why, and what was rejected.
- [sources.md](sources.md) — the records of the facts no run checks that the documents rest on, each with its address, the date read and a quote.
- [RUN.md](../RUN.md) — the work plan, in epics.
- `run/` — the plan's other tables: [the epics for later](../run/EPICS.md), [the open questions](../run/QUESTIONS.md), [the technical debt](../run/DEBT.md) and [the tasks outside an epic](../run/TASKS.md).

The working rules, for people and coding agents alike, are in [CLAUDE.md](../CLAUDE.md) and [AGENTS.md](../AGENTS.md); those of the package's code are in [.claude/rules/package.md](../.claude/rules/package.md). The platform's shared vocabulary, formats, contracts and decisions are in [spec](https://github.com/altnovatrail/spec), checked out here as a git submodule: clone this repository with `git clone --recurse-submodules`.
