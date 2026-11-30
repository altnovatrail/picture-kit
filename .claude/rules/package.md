---
paths:
  - "src/**"
  - "test/**"
  - "examples/**"
  - "scripts/**"
  - "docs/kinds.md"
  - "/package.json"
  - "/package-lock.json"
  - "/tsconfig*.json"
  - "/biome.json"
  - "/licenses.json"
  - "/.npmrc"
  - "/.sonarcloud.properties"
  - "/justfile"
  - "/NOTICE"
  - ".github/**"
  - ".devcontainer/**"
---

# The package `@altnovatrail/picture-kit`

The code is the package `@altnovatrail/picture-kit` in the root: the library in `src/`, its tests in `test/`, the scripts of the emoji and of the package's check in `scripts/`, and the example scenes and the gallery in `examples/`. How it is built is in [docs/architecture.md](../../docs/architecture.md), and how a kind is added in [docs/kinds.md](../../docs/kinds.md). `just --list` names every recipe.

- **The checks.** `just ci` runs the four checks CI runs, each a job of `.github`'s shared `typescript.yml` in a stage of `.devcontainer/Dockerfile`: `ci-lint` — Biome, the types of the sources, which see neither Node nor the DOM, and of the tests, scripts and examples, and the emoji against Noto Emoji; `ci-test` — the build, the tests with the coverage of `src/`, and the package as a consumer takes it; `ci-vuln` — the advisories of what the package ships with; `ci-licenses` — the licenses of the lock file by spec's `licenses-check-repo`, with the exceptions of `licenses.json`, and each package of `@altnovatrail` by `release-verify-npm`. `ci-lint` and `ci-licenses` need the network, and `ci-licenses` needs `spec/`. A task that touches this part ends with `just ci` green.
- **Tests.** Code comes with its tests, and the merge waits for `codecov/patch`, at least 90% of the changed lines covered. A test takes what tests share from `test/uses.ts`, never from another test file.
- **Versions.** Exact, and a third-party one at least three days old when it is installed, transitive ones too.
- **Run time.** Nothing under `src/` imports a module of Node or another package, or uses the DOM: the package has no dependency at run time and draws in Node and in a browser alike. Biome's rule against non-null assertions is off: under `noUncheckedIndexedAccess`, an index the code has bounded is asserted with `!`.
- **Generated files.** After an object is added to `src/objects.ts`, or after a move to a new tag of Noto Emoji in `scripts/noto.ts`, `just noto` writes `src/noto.ts` and `NOTICE` anew. Neither is edited by hand.
- **The release.** `.github/workflows/release.yml` and `just release-files` write and check the files of a release; its paths name what a consumer gets, and a change of one of them gives a new version on its merge. A change of the package's public types changes `scripts/consumer/main.ts` too.
- **The gallery.** `just gallery` builds `gallery/` and serves it at `http://127.0.0.1:5180/`. It is never committed and never ships.
