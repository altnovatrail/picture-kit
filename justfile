# picture-kit's own recipes: the package's build, the gallery of the example scenes, and the four
# checks .github's typescript.yml runs in CI, one job each, in a new container of a stage of
# .devcontainer/Dockerfile — ci-test in toolchain, and ci-lint, ci-vuln and ci-licenses in
# toolchain-core — as the runner's user, with HOME=/tmp and with CI from the step's environment.
# The package has no code for a browser of its own to test, so it runs no tests in WebKit and
# Firefox and has no recipe ci-engines.
# Only ci-licenses reads spec/: it runs spec's recipes licenses-check-repo and release-verify-npm,
# and the licenses job alone gets the submodule. The code and its tests read nothing of spec/, and
# the documents are checked by spec's own recipe, just -f spec/justfile docs-check-repo. One more
# recipe is .github's shared release.yml's: release-files writes the files of a release.

set shell := ["bash", "-euo", "pipefail", "-c"]

# The tools are the packages package-lock.json pins, run from where npm ci puts them: nothing is
# fetched on the fly.
bin := "node_modules/.bin"

# Run the four checks CI runs, before a pull request.
ci: ci-lint ci-test ci-vuln ci-licenses

# Fail on code Biome would format or flag; on a type error in either program — the package's
# sources, which see neither Node nor the DOM, so that the package draws wherever JavaScript runs,
# and the tests, the scripts and the examples, which see Node too —; and on emoji and a NOTICE
# that are not what Noto Emoji gives at the commit scripts/noto.ts pins. That check reads the files
# from GitHub, so the network has to be reachable.
ci-lint: _install
    {{ bin }}/biome ci
    {{ bin }}/tsc --noEmit -p tsconfig.build.json
    {{ bin }}/tsc --noEmit -p tsconfig.json
    node scripts/noto.ts --check

# Build the package, run the tests in Node with the coverage of the package's sources, which
# .github's TypeScript wrapper sends to Codecov from coverage/lcov.info, and check the package the
# way a consumer takes it: its files and what it draws, and its declarations under a consumer's
# TypeScript. The tests print to the terminal, and the report goes to its file.
ci-test: build
    rm -rf coverage
    mkdir coverage
    node --test --experimental-test-coverage --test-coverage-include='src/**' \
        --test-reporter=spec --test-reporter-destination=stdout \
        --test-reporter=lcov --test-reporter-destination=coverage/lcov.info \
        'test/**/*.test.ts'
    node scripts/package.ts
    node scripts/consumer.ts

# Fail on a published advisory, high or above, for a package the package ships with: it ships
# with none, so the check holds the line for the first one. Of the tools of development,
# Dependabot's alerts tell. npm audit reads the lock file and asks the registry, so nothing is
# installed first.
ci-vuln:
    npm audit --omit=dev --audit-level=high

# The checks of package-lock.json. First, fail if a package of it, the tools of development too,
# carries a license that spec's list does not allow and is no exception that licenses.json names.
# The list, the reading of SPDX expressions and the rule of an exception are spec's, at the tag
# spec/ is on. That reads the lock file, licenses.json and spec/ at its tag, and installs nothing.
# Then, fail unless each package of @altnovatrail in the lock file is the signed file of its
# release, by spec's release-verify-npm; the lock file holds none yet, and the check is there for
# the first one. It installs spec/tools from spec's lock file and reads Sigstore, the registry and
# GitHub, so spec/ has to be checked out, and the network reachable. spec's recipes run under this
# same just.
ci-licenses:
    {{ quote(just_executable()) }} -f spec/justfile licenses-check-repo package-lock.json licenses.json
    {{ quote(just_executable()) }} -f spec/justfile release-verify-npm package-lock.json

# Build the package into lib/: JavaScript and its declarations. lib/ is emptied first, so that no
# file of an older build ships.
build: _install
    rm -rf lib
    {{ bin }}/tsc -p tsconfig.build.json

# Write the files of the release of a version, v0.1.0 say, into dist/, as .github's shared
# release.yml runs it: in the toolchain-core stage, on the tree of the commit alone, with no git, no
# spec submodule and no token. They are the package's archive, as npm pack makes it, with the
# version without its v and NOTICE in it; LICENSE; and SHA256SUMS of the two. The archive is packed
# from a copy of what npm pack takes of the tree, by npm's own list, with the version set there, so
# that the package.json of the tree keeps 0.0.0. scripts/release.ts checks the archive itself and
# names it, and the trial consumer takes it as a consumer's TypeScript does, under NodeNext and
# Bundler: a release a consumer could not build with is no release. npm pack fixes every file's
# time and order, so a build of the same commit gives the same sums, and the sums are printed for
# whoever builds it again to compare.
release-files version: build
    #!/usr/bin/env bash
    set -euo pipefail
    version={{ quote(version) }}
    if ! [[ "$version" =~ ^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]]; then
        echo "release-files: the version is v<major>.<minor>.<patch>, as v0.1.0, not ${version}" >&2
        exit 1
    fi
    number="${version#v}"
    node scripts/package.ts
    rm -rf dist
    mkdir dist
    stage="$(mktemp -d)"
    trap 'rm -rf "$stage"' EXIT
    # What npm pack takes of the tree, copied as it is: the list is npm's own, from package.json.
    npm pack --dry-run --json --ignore-scripts \
        | node -e 'for (const { path } of JSON.parse(require("fs").readFileSync(0, "utf8"))[0].files) console.log(path)' \
        | while IFS= read -r path; do cp --parents -- "$path" "$stage"; done
    # npm pack keeps the modes of what it packs, which the umask of whoever built lib/ and copied it
    # gave: one set of modes, whoever builds, for the same sums.
    chmod -R u=rwX,go=rX "$stage"
    packed="$(cd "$stage" && npm pkg set version="$number" && npm pack --json --ignore-scripts --pack-destination "$OLDPWD/dist")"
    archive="$(node scripts/release.ts "$number" <<< "$packed")"
    node scripts/consumer.ts --release
    cp LICENSE dist/LICENSE
    (cd dist && sha256sum -- "$archive" LICENSE > SHA256SUMS)
    cat dist/SHA256SUMS

# Build the gallery of the example scenes anew into gallery/ — every scene of examples/scenes/,
# its words and its JSON — and serve it at
# http://127.0.0.1:5180/ until Ctrl+C. The page fetches its data, so it opens from the server, not
# as a file; VS Code forwards the port, and in its terminal the browser outside the container opens
# by itself. The gallery is never committed and never ships.
gallery: _install
    rm -rf gallery
    node examples/gallery.ts gallery
    node examples/serve.ts gallery

# Write the emoji of the list of objects, src/noto.ts, and NOTICE anew from Noto Emoji's SVGs at the
# commit scripts/noto.ts pins: after an object is added to src/objects.ts, or after a move to a new
# tag of Noto Emoji. The files are read from GitHub, so the network has to be reachable.
noto: _install
    node scripts/noto.ts

# Format and fix the code in place, the way ci-lint checks it.
fmt: _install
    {{ bin }}/biome check --write

# Install the packages from package-lock.json, again whenever package.json or the lock file changes:
# the stamp holds their hashes, as spec's _tools does. In CI each job starts from a fresh checkout,
# so it always installs. Package scripts never run: .npmrc sets ignore-scripts, and the flag says it
# again.
[private]
_install:
    #!/usr/bin/env bash
    set -euo pipefail
    stamp=node_modules/.installed-from
    wanted="$(sha256sum package.json package-lock.json)"
    if [[ ! -f "$stamp" || "$(cat "$stamp")" != "$wanted" ]]; then
        npm ci --ignore-scripts --no-audit --no-fund
        printf '%s\n' "$wanted" > "$stamp"
    fi
