import assert from "node:assert/strict";
import { test } from "node:test";
import { kinds } from "../src/kinds/index.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";

const choices = kinds.find((k) => k.kind === "choices")!;

const strip = (k: number): Obj => ({
  kind: "commands",
  walker: "animal.cat",
  commands: Array(k).fill("right"),
});

test("the scenes of one choice are drawn at one scale, so a short strip looks short", () => {
  const problems: string[] = [];
  const scene = { kind: "choices", options: [strip(2), strip(9), strip(5)] };
  choices.check(scene, problems);
  assert.deepEqual(problems, []);
  const pen = new Pen();
  choices.draw(scene, pen);
  const placed = [
    ...pen.markup().matchAll(/<g transform="translate\(([\d.-]+) [\d.-]+\) scale\(([\d.]+)\)">/g),
  ];
  assert.equal(placed.length, 3);
  assert.equal(new Set(placed.map((m) => m[2])).size, 1, "one scale");
  assert.ok(Number(placed[0]![2]) < 1);
  // Each option is centred in its cell: the short strip starts further in than the long one.
  const cell = 160;
  const inset = placed.map((m, i) => Number(m[1]) - i * cell);
  assert.ok(inset[0]! > inset[2]! && inset[2]! > inset[1]!);
});
