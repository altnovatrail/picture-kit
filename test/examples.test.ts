import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import type { Course } from "../examples/gallery.ts";
import { kinds } from "../src/kinds/index.ts";
import { check } from "../src/render.ts";

type Grade = { grade: number; why: string; skills?: string[] };

const read = <T>(path: string): T =>
  JSON.parse(readFileSync(resolve(import.meta.dirname, "../examples", path), "utf8")) as T;
const course = read<Course>("skills.json");
const examples = kinds.map((k) => ({
  kind: k.kind,
  scenes: read<unknown[]>(`scenes/${k.kind}.json`),
  grades: read<Grade[]>(`grades/${k.kind}.json`),
}));

test("each example scene passes the check and has its grade, in the same order", () => {
  for (const { kind, scenes, grades } of examples) {
    assert.equal(grades.length, scenes.length, kind);
    scenes.forEach((scene, i) => {
      assert.deepEqual(check(scene), [], `${kind} ${i + 1}`);
      const g = grades[i]!;
      assert.ok(Number.isInteger(g.grade) && g.grade >= 1 && g.grade <= 6, `${kind} ${i + 1}`);
      assert.ok(g.why.split(" ").length <= 12, `${kind} ${i + 1}: ${g.why}`);
    });
  }
});

test("the course names each grade once, with a module and skills of distinct ids in each grade", () => {
  assert.equal(course.course, "novatrail/olympiad-tasks");
  const grades = course.grades.map((g) => g.grade);
  assert.deepEqual(grades, [...new Set(grades)]);
  for (const g of course.grades) {
    const ids = g.skills.map((s) => s.id);
    assert.deepEqual(ids, [...new Set(ids)], `grade ${g.grade}`);
    assert.equal(g.module, `${course.course}-${g.grade}`);
    for (const s of g.skills) {
      assert.match(s.id, /^[a-z]+(-[a-z]+)*$/);
      assert.ok(s.title.length > 0, s.id);
    }
  }
  assert.deepEqual(
    course.grades.map((g) => [g.grade, g.skills.length]),
    [
      [1, 30],
      [2, 30],
      [3, 33],
      [4, 36],
      [5, 33],
      [6, 36],
    ],
  );
});

test("a scene of a grade with a module suits its skills, and each skill has four scenes", () => {
  const scenes = new Map<string, number>();
  for (const { kind, grades } of examples) {
    grades.forEach((g, i) => {
      const at = `${kind} ${i + 1}`;
      const own = course.grades.find((c) => c.grade === g.grade);
      if (!own) {
        assert.equal(g.skills, undefined, `${at}: grade ${g.grade} has no module yet`);
        return;
      }
      assert.ok(g.skills && g.skills.length > 0, `${at}: no skill`);
      assert.deepEqual(g.skills, [...new Set(g.skills)], at);
      for (const id of g.skills) {
        assert.ok(
          own.skills.some((s) => s.id === id),
          `${at}: ${id} is no skill of ${own.module}`,
        );
        const key = `${g.grade} ${id}`;
        scenes.set(key, (scenes.get(key) ?? 0) + 1);
      }
    });
  }
  for (const g of course.grades)
    for (const s of g.skills) {
      const key = `${g.grade} ${s.id}`;
      assert.ok((scenes.get(key) ?? 0) >= 4, `${key}: ${scenes.get(key) ?? 0} scenes`);
    }
});
