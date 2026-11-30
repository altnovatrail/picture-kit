import assert from "node:assert/strict";
import { test } from "node:test";
import { archiveName, archiveProblems, type Packed } from "../scripts/release.ts";

const NAME = "@altnovatrail/picture-kit";

const archive: Packed = {
  name: NAME,
  version: "0.1.0",
  filename: "altnovatrail-picture-kit-0.1.0.tgz",
  files: [
    { path: "package.json" },
    { path: "LICENSE" },
    { path: "NOTICE" },
    { path: "README.md" },
    { path: "lib/index.js" },
    { path: "lib/index.d.ts" },
    { path: "lib/noto.js" },
    { path: "lib/kinds/balance.js" },
  ],
};

test("npm pack names the archive of a scoped package by its scope and name joined by a dash", () => {
  assert.equal(archiveName(NAME, "0.1.0"), "altnovatrail-picture-kit-0.1.0.tgz");
  assert.equal(archiveName("plain", "1.2.3"), "plain-1.2.3.tgz");
});

test("the release's archive, at its version and with the build alone, has no problem", () => {
  assert.deepEqual(archiveProblems([archive], NAME, "0.1.0"), []);
});

test("another version, name or file name than the release's is a problem, each of them", () => {
  assert.deepEqual(
    archiveProblems(
      [{ ...archive, name: "@altnovatrail/canvas", version: "0.0.0", filename: "kit.tgz" }],
      NAME,
      "0.1.0",
    ),
    [
      "the archive holds @altnovatrail/canvas, not @altnovatrail/picture-kit",
      "the archive holds version 0.0.0, not the release's 0.1.0",
      "the archive is kit.tgz, not altnovatrail-picture-kit-0.1.0.tgz",
    ],
  );
});

test("a file the build does not ship is a problem, and so is a file it leaves out, NOTICE too", () => {
  const files = [
    ...archive.files.filter(({ path }) => path !== "LICENSE" && path !== "NOTICE"),
    { path: "src/index.ts" },
  ];
  assert.deepEqual(archiveProblems([{ ...archive, files }], NAME, "0.1.0"), [
    "npm pack takes src/index.ts, which is not part of the build",
    "npm pack leaves out LICENSE",
    "npm pack leaves out NOTICE",
  ]);
});

test("no archive, or two, is a problem of its own", () => {
  assert.deepEqual(archiveProblems([], NAME, "0.1.0"), ["npm pack made 0 archives, not one"]);
  assert.deepEqual(archiveProblems([archive, archive], NAME, "0.1.0"), [
    "npm pack made 2 archives, not one",
  ]);
});
