import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { build } from "../examples/gallery.ts";
import { kinds } from "../src/kinds/index.ts";

const out = mkdtempSync(join(tmpdir(), "gallery-"));
after(() => rmSync(out, { recursive: true, force: true }));

test("the gallery draws every example scene, a bundle for each kind", () => {
  const built = build(out);
  const data = JSON.parse(readFileSync(join(out, "data.json"), "utf8")) as {
    kinds: { kind: string; count: number }[];
    scenes: { n: string; kind: string; grades: number[]; skills: string[] }[];
    course: { course: string; grades: { grade: number }[] };
  };
  assert.equal(built.scenes, data.scenes.length);
  assert.ok(built.scenes > 500);
  assert.equal("tasks" in data, false);
  assert.equal(data.course.course, "novatrail/olympiad-tasks");
  assert.deepEqual(
    data.course.grades.map((g) => g.grade),
    [1, 2, 3, 4, 5, 6],
  );
  // Every grade has its module, so every scene carries the skills of its grade's module.
  assert.ok(data.scenes.every((s) => s.skills.length > 0));
  const byName = (a: string, b: string) => a.localeCompare(b);
  assert.deepEqual(
    data.kinds.map((k) => k.kind).sort(byName),
    kinds.map((k) => k.kind).sort(byName),
  );
  for (const { kind, count } of data.kinds) {
    assert.ok(count > 0, kind);
    const bundle = JSON.parse(readFileSync(join(out, "p", `k-${kind}.json`), "utf8"));
    const numbers = data.scenes.filter((s) => s.kind === kind).map((s) => s.n);
    // Numbers pass 999 and grow a digit, so they compare as numbers, not as text.
    const byNumber = (a: string, b: string) => Number(a) - Number(b);
    assert.deepEqual(Object.keys(bundle).sort(byNumber), numbers.sort(byNumber), kind);
  }
  assert.match(readFileSync(join(out, "index.html"), "utf8"), /^<!doctype html>/);
});
