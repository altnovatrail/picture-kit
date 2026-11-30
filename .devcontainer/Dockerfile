# Development container for NovaTrail's picture-kit.
# Exact versions only: the base image is pinned by digest, every tool below by an ARG default.
# Anything a builder understands: no heredocs, no RUN --mount, no TARGETARCH — architecture is
# detected at RUN time via dpkg instead, so any host that has Docker can build this.
#
# `toolchain-core` holds Node, just, Go and buf: what a release needs — its version and its files —
# and every check that runs no browser, and a release builds it alone. `toolchain` adds what
# the repository's tests need — in a copy, its kind's lines at the end of the stage — and is the
# stage the automated checks run inside. `devcontainer` adds what a person needs, and
# devcontainer.json names it as its target. spec's own file ends with `orchestrator`, the
# devcontainer with the Docker CLI and the Dev Containers CLI, which `just new-repo` leaves out of
# a copy: in a copy `devcontainer` is the last stage, the one a build with no target
# gives, and in spec every build names its stage.

# -- toolchain-core: releases the repository, checks it without a browser -----

FROM mcr.microsoft.com/devcontainers/base:3.0.14-noble@sha256:88171bb581e19bbb45db77a16a3a5475e2f9ddce025b044c2e5a69a6a1e24fa1 AS toolchain-core

SHELL ["/bin/bash", "-euo", "pipefail", "-c"]

# Node.js LTS: the checks of spec's justfile are npm packages, and a repository's TypeScript runs
# on it too.
ARG NODE_VERSION=24.21.0
ARG JUST_VERSION=1.58.0
# Go, in /usr/local/go, where the shared CodeQL workflow of .github looks for it: a repository's
# Go code is built, vetted, tested and read by CodeQL with it. In spec that code is its Go module
# and the Go tools in tools/, and the checks build the module's zip as the Go module proxy will.
# Every copy gets Go whatever its kind, unused where there is no Go code.
ARG GO_VERSION=1.27.4
# buf formats, lints, compares with the previous release and generates code from the protobuf
# API contracts, spec's contracts/. Every copy gets it as it gets Go, unused where there are
# no contracts: the other repositories take the generated code from a release of spec.
ARG BUF_VERSION=1.75.0
# Each archive's sha256 per architecture, as its publisher lists it: SHASUMS256.txt of the Node
# release, SHA256SUMS of just's, go.dev/dl for Go, sha256.txt of buf's, whose binary comes bare. A
# sum written here keeps a download from being swapped, and is raised with its version.
ARG NODE_SHA256_AMD64=6e1db87ef58b8819e5d5402eff1536491b18edd8eb7bee5ef7897876e88dc5ff
ARG NODE_SHA256_ARM64=724282c3b43aec998aa9527380465b45d229e021b58035f5f4f63095eabfe5d5
ARG JUST_SHA256_AMD64=4a5cc2f53e6f0f8c59092a6cc38291eb729d46a7dd95d3ae582008881b84931d
ARG JUST_SHA256_ARM64=748237128c4c40cbdabc65e841d05ceba13cc23a91eaba395495894c1d9764df
ARG GO_SHA256_AMD64=7226736c2339719cda28fbf3a54d71aa63bcefe376e98cef00034268dab24840
ARG GO_SHA256_ARM64=3392582988a273a87ab5043ee1b2c9c17a2c3c00580bf9326c47a2e0aaaeac92
ARG BUF_SHA256_AMD64=fad1e38d6909bbb583a4da81d8c02a01046e2cd663bde7e337dd24277393764b
ARG BUF_SHA256_ARM64=00eb190aa82df17f393e05b04889cc60a0b13b3259d336e21a87d5f23ab4fd26

# One helper fetches every archive, so each is retried the same way and checked against its sum
# before anything unpacks it. --retry-all-errors is the point: a plain --retry does not repeat a
# transfer that dies partway, the failure a small tunnel MTU produces. An archive still short fails
# its sum.
RUN arch="$(dpkg --print-architecture)"; \
    case "$arch" in \
        amd64) node_arch=x64; gnu_arch=x86_64; \
            node_sha256="$NODE_SHA256_AMD64"; just_sha256="$JUST_SHA256_AMD64"; go_sha256="$GO_SHA256_AMD64"; \
            buf_sha256="$BUF_SHA256_AMD64" ;; \
        arm64) node_arch=arm64; gnu_arch=aarch64; \
            node_sha256="$NODE_SHA256_ARM64"; just_sha256="$JUST_SHA256_ARM64"; go_sha256="$GO_SHA256_ARM64"; \
            buf_sha256="$BUF_SHA256_ARM64" ;; \
        *) echo "unsupported architecture: $arch" >&2; exit 1 ;; \
    esac; \
    workdir="$(mktemp -d)"; \
    fetch() { \
        local url="$1" out="$2" sha256="$3"; \
        curl -fsSL --proto "=https" --proto-redir "=https" --retry 3 --retry-all-errors \
            -o "$out" "$url"; \
        echo "${sha256}  ${out}" | sha256sum --check --strict -; \
    }; \
    \
    echo "node ${NODE_VERSION}"; \
    mkdir -p /usr/local/node; \
    fetch "https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-${node_arch}.tar.gz" \
        "$workdir/node-${NODE_VERSION}-${node_arch}.tar.gz" "$node_sha256"; \
    tar -C /usr/local/node --strip-components=1 -xzf "$workdir/node-${NODE_VERSION}-${node_arch}.tar.gz"; \
    \
    echo "just ${JUST_VERSION}"; \
    fetch "https://github.com/casey/just/releases/download/${JUST_VERSION}/just-${JUST_VERSION}-${gnu_arch}-unknown-linux-musl.tar.gz" \
        "$workdir/just-${JUST_VERSION}-${gnu_arch}.tar.gz" "$just_sha256"; \
    tar -C "$workdir" -xzf "$workdir/just-${JUST_VERSION}-${gnu_arch}.tar.gz" just; \
    install -m 0755 "$workdir/just" /usr/local/bin/just; \
    \
    echo "go ${GO_VERSION}"; \
    fetch "https://go.dev/dl/go${GO_VERSION}.linux-${arch}.tar.gz" \
        "$workdir/go-${GO_VERSION}-${arch}.tar.gz" "$go_sha256"; \
    tar -C /usr/local -xzf "$workdir/go-${GO_VERSION}-${arch}.tar.gz"; \
    /usr/local/go/bin/go version; \
    \
    echo "buf ${BUF_VERSION}"; \
    fetch "https://github.com/bufbuild/buf/releases/download/v${BUF_VERSION}/buf-Linux-${gnu_arch}" \
        "$workdir/buf-${BUF_VERSION}-${gnu_arch}" "$buf_sha256"; \
    install -m 0755 "$workdir/buf-${BUF_VERSION}-${gnu_arch}" /usr/local/bin/buf; \
    buf --version; \
    \
    rm -rf "$workdir"

# GOTOOLCHAIN=local: the Go above runs every go command, and none downloads another Go because a
# go.mod asks for a newer one: a go.mod that does fails, which is the signal to raise GO_VERSION.
ENV PATH="/usr/local/node/bin:/usr/local/go/bin:/home/vscode/.local/bin:${PATH}" \
    GOTOOLCHAIN=local

# -- toolchain: the core, plus what the repository's tests need ---------------
#
# What the repository's tests need beyond the core: in spec, nothing; in a copy, the lines its kind
# adds at the end of this stage, if it adds any. What they install, a release never builds, and
# neither do the checks that run no browser: what the release and those ci- recipes call belongs in
# toolchain-core.

FROM toolchain-core AS toolchain

SHELL ["/bin/bash", "-euo", "pipefail", "-c"]

# The browsers the tests run in, one for each engine CI checks: Chromium, WebKit and Firefox.
# Playwright publishes no sums for its browser downloads, so they come from Playwright's own image,
# pinned by tag and digest, and only the builds a headless test starts: Chrome Headless Shell,
# WebKit and Firefox. The image's tag is the version of the playwright package in
# package-lock.json, and each revision is the one that version's browsers.json names: otherwise
# Playwright finds no browser, and ci-test fails on it. Dependabot reads FROM lines only, and this
# image is in none, so the tag, the digest and the three revisions are raised by hand, together:
# in spec's repo-template, which a move to its new tag brings here, or here first, in the pull
# request that raises the package. COPY takes a folder's contents, not the folder, so each
# browser has a COPY of its own, all three from the one image.
ARG PLAYWRIGHT_HEADLESS_SHELL_REVISION=1254
ARG PLAYWRIGHT_WEBKIT_REVISION=2388
ARG PLAYWRIGHT_FIREFOX_REVISION=1572
COPY --from=mcr.microsoft.com/playwright:v1.65.0-noble@sha256:9beb546099e11f52d62e505537914870e01a67e0e6b00ae41da4775324e73dbe \
    /ms-playwright/chromium_headless_shell-${PLAYWRIGHT_HEADLESS_SHELL_REVISION} \
    /ms-playwright/chromium_headless_shell-${PLAYWRIGHT_HEADLESS_SHELL_REVISION}
COPY --from=mcr.microsoft.com/playwright:v1.65.0-noble@sha256:9beb546099e11f52d62e505537914870e01a67e0e6b00ae41da4775324e73dbe \
    /ms-playwright/webkit-${PLAYWRIGHT_WEBKIT_REVISION} \
    /ms-playwright/webkit-${PLAYWRIGHT_WEBKIT_REVISION}
COPY --from=mcr.microsoft.com/playwright:v1.65.0-noble@sha256:9beb546099e11f52d62e505537914870e01a67e0e6b00ae41da4775324e73dbe \
    /ms-playwright/firefox-${PLAYWRIGHT_FIREFOX_REVISION} \
    /ms-playwright/firefox-${PLAYWRIGHT_FIREFOX_REVISION}
# Where Playwright looks for its browsers, outside any home: in CI the checks run with HOME=/tmp.
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright

# The system libraries the browsers need: the lists chromium, webkit and firefox for Ubuntu 24.04 in
# Playwright's nativeDeps.ts at the same version, each package once — Chromium's first, then
# what WebKit and Firefox add —, and the fonts of its list tools, all but xvfb: a headless browser
# needs no X server, and without these fonts WebKit lays inline elements out zero high. apt pins no
# versions by itself, so they come from the Ubuntu archive as it was at one moment: a snapshot,
# whose ID is raised by hand like a version — with the image above, or when a newer base
# image needs a newer archive. apt checks the archive's signatures as it does on any update.
#
# apt reads the snapshot alone, from a source of its own that names the snapshot in its URI, with
# the suites and components of the base image's ubuntu.sources: apt-get update --snapshot reads
# the live archive's indexes as well as the snapshot's, twice the download, and resolves the same
# packages at the same versions. The base image's own sources stay as they are, for whoever
# runs apt in the devcontainer, and this RUN reads none of them. snapshot.ubuntu.com/ubuntu serves
# arm64 as well as amd64. The suites are those of noble, the base image's Ubuntu: a base image of a
# newer one changes them with the ID.
ARG UBUNTU_SNAPSHOT=20261021T000000Z
RUN sources="$(mktemp -d)"; \
    printf '%s\n' 'Types: deb' "URIs: https://snapshot.ubuntu.com/ubuntu/${UBUNTU_SNAPSHOT}/" \
        'Suites: noble noble-updates noble-backports noble-security' \
        'Components: main universe restricted multiverse' \
        'Signed-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg' > "$sources/snapshot.sources"; \
    apt_sources=(-o "Dir::Etc::SourceList=/dev/null" -o "Dir::Etc::SourceParts=$sources"); \
    apt-get "${apt_sources[@]}" update; \
    DEBIAN_FRONTEND=noninteractive apt-get "${apt_sources[@]}" install -y --no-install-recommends \
        libasound2t64 libatk-bridge2.0-0t64 libatk1.0-0t64 libatspi2.0-0t64 libcairo2 \
        libcups2t64 libdbus-1-3 libdrm2 libgbm1 libglib2.0-0t64 libnspr4 libnss3 \
        libpango-1.0-0 libx11-6 libxcb1 libxcomposite1 libxdamage1 libxext6 libxfixes3 \
        libxkbcommon0 libxrandr2 \
        gstreamer1.0-libav gstreamer1.0-plugins-bad gstreamer1.0-plugins-base \
        gstreamer1.0-plugins-good libatomic1 libavcodec60 libavif16 libcairo-gobject2 \
        libenchant-2-2 libepoxy0 libevent-2.1-7t64 libflite1 libgdk-pixbuf-2.0-0 libgles2 \
        libgstreamer-gl1.0-0 libgstreamer-plugins-bad1.0-0 libgstreamer-plugins-base1.0-0 \
        libgstreamer1.0-0 libgtk-3-0t64 libgtk-4-1 libharfbuzz-icu0 libharfbuzz0b libhyphen0 \
        libicu74 libjpeg-turbo8 liblcms2-2 libmanette-0.2-0 libopus0 libpangocairo-1.0-0 \
        libpng16-16t64 libsecret-1-0 libvpx9 libwayland-client0 libwayland-egl1 \
        libwayland-server0 libwebp7 libwebpdemux2 libwoff1 libx11-xcb1 libx264-164 libxcb-shm0 \
        libxcursor1 libxi6 libxml2 libxrender1 libxslt1.1 \
        fonts-noto-color-emoji fonts-unifont libfontconfig1 libfreetype6 xfonts-cyrillic \
        xfonts-scalable fonts-liberation fonts-ipafont-gothic fonts-wqy-zenhei fonts-tlwg-loma-otf \
        fonts-freefont-ttf; \
    rm -rf "$sources" /var/lib/apt/lists/*

# -- devcontainer: the toolchain, plus what a person works with --------------

FROM toolchain AS devcontainer

SHELL ["/bin/bash", "-euo", "pipefail", "-c"]

# The GitHub CLI: pull requests, the runs of the checks and their alerts live only on
# github.com and are invisible from inside a container otherwise.
ARG GH_VERSION=2.101.0
# The language server for justfiles: the just extension in devcontainer.json starts it, and
# warns on every justfile it opens when it is missing.
ARG JUST_LSP_VERSION=0.10.0
# Claude Code CLI. The VS Code extension in devcontainer.json must have the same version.
ARG CLAUDE_CODE_VERSION=2.1.331
# The sums, as above: gh_<version>_checksums.txt of the gh release, SHA256SUMS of just-lsp's.
# The helper below repeats toolchain-core's rather than leaving it in that image as a script: the
# checks run in the toolchain images, and nothing there needs it.
ARG GH_SHA256_AMD64=9bca2d1c16825f109907a23307628a2f0698fbf99662b73a5cf0b020293072b8
ARG GH_SHA256_ARM64=b57e8063f18862647c9d22727c32e9da1b963f8bf9db648fe123a6975695640f
ARG JUST_LSP_SHA256_AMD64=3c35e10e76db6cc1931495bb3abdaef02576eaeb406c217420f4fd37e1ebe22c
ARG JUST_LSP_SHA256_ARM64=88d83e1bfb29f5cf41be1d4056d56311bcdcad81aec57b7737cdd98147547478

RUN arch="$(dpkg --print-architecture)"; \
    case "$arch" in \
        amd64) gnu_arch=x86_64; gh_sha256="$GH_SHA256_AMD64"; just_lsp_sha256="$JUST_LSP_SHA256_AMD64" ;; \
        arm64) gnu_arch=aarch64; gh_sha256="$GH_SHA256_ARM64"; just_lsp_sha256="$JUST_LSP_SHA256_ARM64" ;; \
        *) echo "unsupported architecture: $arch" >&2; exit 1 ;; \
    esac; \
    workdir="$(mktemp -d)"; \
    fetch() { \
        local url="$1" out="$2" sha256="$3"; \
        curl -fsSL --proto "=https" --proto-redir "=https" --retry 3 --retry-all-errors \
            -o "$out" "$url"; \
        echo "${sha256}  ${out}" | sha256sum --check --strict -; \
    }; \
    \
    echo "gh ${GH_VERSION}"; \
    fetch "https://github.com/cli/cli/releases/download/v${GH_VERSION}/gh_${GH_VERSION}_linux_${arch}.tar.gz" \
        "$workdir/gh-${GH_VERSION}-${arch}.tar.gz" "$gh_sha256"; \
    tar -C "$workdir" --strip-components=2 \
        -xzf "$workdir/gh-${GH_VERSION}-${arch}.tar.gz" \
        "gh_${GH_VERSION}_linux_${arch}/bin/gh"; \
    install -m 0755 "$workdir/gh" /usr/local/bin/gh; \
    \
    echo "just-lsp ${JUST_LSP_VERSION}"; \
    fetch "https://github.com/terror/just-lsp/releases/download/${JUST_LSP_VERSION}/just-lsp-${JUST_LSP_VERSION}-${gnu_arch}-unknown-linux-musl.tar.gz" \
        "$workdir/just-lsp-${JUST_LSP_VERSION}-${gnu_arch}.tar.gz" "$just_lsp_sha256"; \
    tar -C "$workdir" -xzf "$workdir/just-lsp-${JUST_LSP_VERSION}-${gnu_arch}.tar.gz" ./just-lsp; \
    install -m 0755 "$workdir/just-lsp" /usr/local/bin/just-lsp; \
    \
    rm -rf "$workdir"

# Claude Code comes from the registry at an exact version, not from an installer script off the
# network: npm checks the archive against the hash the registry publishes, and no install script
# runs. The one step the package needs, install.cjs, which puts the native binary of its platform
# package in place of the stub it ships, runs by name afterwards; without it `claude` is a stub
# that says the binary is not installed and exits 1 (the Node wrapper is a fallback started by
# hand). install.cjs exits 0 even when the binary is missing, so claude --version stops the build
# on the stub. npm's cache under root's home goes in the same layer: the container runs as vscode.
RUN echo "claude code ${CLAUDE_CODE_VERSION}" \
    && npm install -g --ignore-scripts "@anthropic-ai/claude-code@${CLAUDE_CODE_VERSION}" \
    && node "$(npm root -g)/@anthropic-ai/claude-code/install.cjs" \
    && claude --version \
    && npm cache clean --force

# The dirs the named volumes are mounted over are created here so the volumes inherit vscode
# ownership — a dir Docker makes for a mount belongs to root, and VS Code Server could not write
# to its own home — and the image is left as that user: nothing in it needs root once it is built.
USER vscode
RUN mkdir -p /home/vscode/.claude /home/vscode/.codex /home/vscode/.config/gh \
        /home/vscode/.vscode-server/extensions
