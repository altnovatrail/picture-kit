import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { ENTRY, manifestProblems, outsideProblems, packProblems } from "../scripts/package.ts";

const manifest = JSON.parse(
  readFileSync(resolve(import.meta.dirname, "../package.json"), "utf8"),
) as Record<string, unknown>;

test("package.json names one entry point and ships the build and NOTICE alone", () => {
  assert.deepEqual(manifestProblems(manifest), []);
  assert.deepEqual(
    manifestProblems({ ...manifest, exports: { ".": ENTRY, "./src": "./src/index.ts" } }),
    [`package.json's exports is not one entry point, ${JSON.stringify(ENTRY)}`],
  );
  assert.deepEqual(manifestProblems({ ...manifest, files: ["lib"], sideEffects: true }), [
    `package.json's files is not ["lib", "NOTICE"]`,
    "package.json's sideEffects is not false",
  ]);
});

test("npm pack takes the build, LICENSE and NOTICE, and nothing of the sources", () => {
  const shipped = [
    "LICENSE",
    "NOTICE",
    "README.md",
    "package.json",
    "lib/index.js",
    "lib/index.d.ts",
    "lib/noto.js",
    "lib/kinds/balance.js",
  ];
  assert.deepEqual(packProblems(shipped), []);
  assert.deepEqual(packProblems([...shipped.filter((p) => p !== "NOTICE"), "src/index.ts"]), [
    "npm pack takes src/index.ts, which is not part of the build",
    "npm pack leaves out NOTICE",
  ]);
});

test("the package loads its own build alone", () => {
  const lib = "file:///work/lib/";
  assert.deepEqual(outsideProblems([`${lib}index.js`, `${lib}kinds/index.js`], lib), []);
  assert.deepEqual(outsideProblems([`${lib}index.js`, "node:fs"], lib), [
    "the package loads node:fs, which is not its own build",
  ]);
});
