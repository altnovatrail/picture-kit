import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { build } from "../examples/gallery.ts";
import { kinds } from "../src/kinds/index.ts";

const out = mkdtempSync(join(tmpdir(), "gallery-"));
after(() => rmSync(out, { recursive: true, force: true }));

test("the gallery draws every example scene and the balance tasks, each key proved", () => {
  const built = build(out);
  const data = JSON.parse(readFileSync(join(out, "data.json"), "utf8")) as {
    kinds: { kind: string; count: number }[];
    scenes: { n: string; kind: string }[];
    tasks: { id: string; agrees: boolean }[];
  };
  assert.equal(built.scenes, data.scenes.length);
  assert.ok(built.scenes > 500);
  assert.deepEqual(built, { scenes: built.scenes, tasks: 10, proved: 10 });
  assert.deepEqual(data.kinds.map((k) => k.kind).sort(), kinds.map((k) => k.kind).sort());
  for (const { kind, count } of data.kinds) {
    assert.ok(count > 0, kind);
    const bundle = JSON.parse(readFileSync(join(out, "p", `k-${kind}.json`), "utf8"));
    const numbers = data.scenes.filter((s) => s.kind === kind).map((s) => s.n);
    assert.deepEqual(Object.keys(bundle).sort(), numbers, kind);
  }
  for (const task of data.tasks) assert.ok(existsSync(join(out, "p", `task-${task.id}.svg`)));
  assert.match(readFileSync(join(out, "index.html"), "utf8"), /^<!doctype html>/);
});
