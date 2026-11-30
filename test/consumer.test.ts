import assert from "node:assert/strict";
import { test } from "node:test";
import { configFor, RELEASED, RESOLUTIONS, releasedArchive } from "../scripts/consumer.ts";

test("the consumer is checked as Node and as a bundler resolve modules, strict, with no skipLibCheck", () => {
  assert.deepEqual(RESOLUTIONS, ["NodeNext", "Bundler"]);
  assert.deepEqual(configFor("NodeNext"), {
    compilerOptions: {
      target: "ES2024",
      module: "NodeNext",
      moduleResolution: "NodeNext",
      lib: ["ES2024"],
      types: [],
      strict: true,
      noEmit: true,
      skipLibCheck: false,
    },
    files: ["main.ts"],
  });
  const bundler = configFor("Bundler") as { compilerOptions: Record<string, unknown> };
  assert.equal(bundler.compilerOptions.module, "Preserve");
  assert.equal(bundler.compilerOptions.moduleResolution, "Bundler");
});

const NAME = "@altnovatrail/picture-kit";

test("the release's archive is the one archive of the package among its files, at any version", () => {
  assert.equal(
    releasedArchive(["LICENSE", "SHA256SUMS", "altnovatrail-picture-kit-0.1.3.tgz"], NAME),
    "altnovatrail-picture-kit-0.1.3.tgz",
  );
});

test("no archive of the package, or two, is no release to take", () => {
  assert.throws(() => releasedArchive(["LICENSE", "altnovatrail-canvas-0.1.0.tgz"], NAME), {
    message: `${RELEASED}/ holds 0 archives of ${NAME}, not one`,
  });
  assert.throws(
    () =>
      releasedArchive(
        ["altnovatrail-picture-kit-0.1.0.tgz", "altnovatrail-picture-kit-0.1.1.tgz"],
        NAME,
      ),
    /holds 2 archives/,
  );
});

test("an archive of another package whose name the stem begins, or of no version, is not the release's", () => {
  assert.throws(
    () =>
      releasedArchive(
        ["altnovatrail-picture-kit-extra-0.1.0.tgz", "altnovatrail-picture-kit-x.tgz"],
        NAME,
      ),
    /holds 0 archives/,
  );
});
