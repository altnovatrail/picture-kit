# picture-kit

[![CI](https://github.com/altnovatrail/picture-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/altnovatrail/picture-kit/actions/workflows/ci.yml)
[![Release](https://github.com/altnovatrail/picture-kit/actions/workflows/release.yml/badge.svg)](https://github.com/altnovatrail/picture-kit/actions/workflows/release.yml)
[![CodeQL](https://github.com/altnovatrail/picture-kit/actions/workflows/codeql.yml/badge.svg)](https://github.com/altnovatrail/picture-kit/actions/workflows/codeql.yml)
[![Latest release](https://img.shields.io/github/v/release/altnovatrail/picture-kit)](https://github.com/altnovatrail/picture-kit/releases/latest)
[![TypeScript version](https://img.shields.io/github/package-json/dependency-version/altnovatrail/picture-kit/dev/typescript)](package.json)
[![Coverage](https://codecov.io/gh/altnovatrail/picture-kit/branch/main/graph/badge.svg)](https://codecov.io/gh/altnovatrail/picture-kit)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/17315/badge)](https://www.bestpractices.dev/projects/17315)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/altnovatrail/picture-kit/badge)](https://scorecard.dev/viewer/?uri=github.com/altnovatrail/picture-kit)
[![License](https://img.shields.io/github/license/altnovatrail/picture-kit)](LICENSE)

[![Code Smells](https://sonarcloud.io/api/project_badges/measure?project=altnovatrail_picture-kit&metric=code_smells)](https://sonarcloud.io/summary/new_code?id=altnovatrail_picture-kit)
[![Reliability Rating](https://sonarcloud.io/api/project_badges/measure?project=altnovatrail_picture-kit&metric=reliability_rating)](https://sonarcloud.io/summary/new_code?id=altnovatrail_picture-kit)
[![Security Rating](https://sonarcloud.io/api/project_badges/measure?project=altnovatrail_picture-kit&metric=security_rating)](https://sonarcloud.io/summary/new_code?id=altnovatrail_picture-kit)
[![Maintainability Rating](https://sonarcloud.io/api/project_badges/measure?project=altnovatrail_picture-kit&metric=sqale_rating)](https://sonarcloud.io/summary/new_code?id=altnovatrail_picture-kit)
[![Vulnerabilities](https://sonarcloud.io/api/project_badges/measure?project=altnovatrail_picture-kit&metric=vulnerabilities)](https://sonarcloud.io/summary/new_code?id=altnovatrail_picture-kit)

picture-kit draws the pictures of tasks from scenes. A scene is data, not a drawing: the kind of the picture — balances, groups of things, a grid, cubes, dice, a clock and others of a closed list — and its members, as JSON. The library checks a scene against its kind, draws it as SVG, the same scene always the same bytes, and words it as the picture's text alternative.

A model that writes a task writes its scene, and a program draws it, so the picture shows exactly what the task says, and a solver can read the same scene to prove the task's key. The objects in a picture are Noto Emoji's SVGs, but for a few that no emoji reads as; those and the rest the library draws in one style of its own.

A component of [NovaTrail](https://github.com/altnovatrail/spec), a universal open platform for adaptive learning, interactive lessons and AI tutoring.

It is a library for the writer of tasks in `modules`, which draws each picture as a PNG and proves each key with its topic solvers when a module is prepared; it calls no other component.

To see the pictures, open the repository in its devcontainer and run `just gallery`: it draws every example scene and serves them at http://127.0.0.1:5180/. `just ci` runs the checks CI runs.

Its card is in the architecture of [spec](https://github.com/altnovatrail/spec); its own documents, its decisions and its plan are in [docs/](docs/README.md).
