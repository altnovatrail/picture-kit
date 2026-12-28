import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { bounds } from "../src/solve/cut.ts";
import { fewestSquares } from "../src/solve/cut-squares.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { turns } from "./uses.ts";

const answer = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = prove("cut", scene, question, givens);
  return proof.proved ? proof.answer : proof.why;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("cut", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));

const ask = { ask: "fewest-squares" };
const figure = (cells: string[], more: object = {}) => ({ kind: "cut" as const, cells, ...more });
const full = (rows: number, cols: number) => figure(Array(rows).fill("#".repeat(cols)));

test("fewest-squares cuts rectangles and figures with a corner off", () => {
  const steps = figure(["####...", "####...", "####...", "#######", "#######", "#######"]);
  const thick = figure(["####..", "####..", "######", "######", "######"]);
  const cases: [object, number][] = [
    [full(6, 7), 5],
    [full(5, 6), 5],
    [full(4, 6), 3],
    [full(3, 5), 4],
    [full(7, 8), 7],
    [full(1, 8), 8],
    [steps, 4],
    [thick, 4],
  ];
  for (const [scene, number] of cases) assert.deepEqual(answer(scene, ask), { number });
  assert.deepEqual(prove("cut", steps, ask).reads, ["cells"]);
  const options = numbers(5, 7, 10, 4, 42);
  for (const turned of turns({ solver: "cut", scene: full(6, 7), question: ask, options, key: 0 }))
    assert.deepEqual(checkTask(turned), []);
});

test("fewest-squares is what trying every cut into squares gives", () => {
  /** least lays a square of every side at every place of the figure, whatever is left. */
  const least = (bare: ReadonlySet<string>): number => {
    if (bare.size === 0) return 0;
    const [r, c] = [...bare][bare.size - 1]!.split(",").map(Number) as [number, number];
    let best = Number.POSITIVE_INFINITY;
    for (let side = 1; side <= 5; side++)
      for (let up = 0; up < side; up++)
        for (let left = 0; left < side; left++) {
          const at = Array.from(
            { length: side * side },
            (_, i) => `${r - up + Math.floor(i / side)},${c - left + (i % side)}`,
          );
          if (!at.every((k) => bare.has(k))) continue;
          best = Math.min(best, 1 + least(new Set([...bare].filter((k) => !at.includes(k)))));
        }
    return best;
  };
  const cells: string[][] = [
    ["###", "##."],
    ["##.", "###", ".##"],
    ["####", "####", "##.."],
  ];
  // A figure under a stair from the left, of every depth of its four columns.
  for (let code = 0; code < 81; code += 2) {
    const deep = [
      3,
      1 + (code % 3),
      1 + (Math.floor(code / 3) % 3),
      1 + (Math.floor(code / 9) % 3),
    ];
    cells.push([0, 1, 2].map((r) => deep.map((d) => (d > r ? "#" : ".")).join("")));
  }
  let tried = 0;
  for (const rows of cells) {
    const bare = new Set(
      rows.flatMap((row, r) => [...row].flatMap((x, c) => (x === "#" ? [`${r},${c}`] : []))),
    );
    assert.deepEqual(answer(figure(rows), ask), { number: least(bare) }, rows.join(" "));
    tried++;
  }
  assert.ok(tried > 30);
});

test("a search of squares that stops at its bound proves nothing", () => {
  assert.equal(fewestSquares(full(6, 7), 10), undefined);
  const was = bounds.tries;
  bounds.tries = 10;
  try {
    assert.equal(answer(full(6, 7), ask), "the search stops at 10 placings");
  } finally {
    bounds.tries = was;
  }
});

test("fewest-squares is refused for anything but one uncut figure of whole squares", () => {
  const alone = "fewest-squares reads the uncut figure alone";
  const cases: [object, string][] = [
    [full(4, 4), "cells: is a square itself, and there is no cut"],
    [figure(["....", ".##.", ".##."]), "cells: is a square itself, and there is no cut"],
    [figure(["###", "#.#", "###"]), "cells: fewest-squares reads a figure with no hole"],
    [full(9, 4), "cells: fewest-squares cuts a figure of at most 8 rows and 8 columns"],
    [full(4, 9), "cells: fewest-squares cuts a figure of at most 8 rows and 8 columns"],
    [
      figure(["###", "###/."]),
      "cells: fewest-squares reads whole squares, and a half square is in no square",
    ],
    [
      figure(["####"], { lines: "diagonals" }),
      "lines: fewest-squares cuts along the grid lines alone",
    ],
    [figure(["####"], { parts: ["AABB"] }), `parts: ${alone}`],
    [figure(["####"], { piece: ["##"] }), `piece: ${alone}`],
    [figure(["####"], { target: ["##", "##"] }), `target: ${alone}`],
    [figure(["####"], { shaded: [[0, 0]] }), `shaded: ${alone}`],
    [figure(["####"], { marks: [{ at: [0, 0], thing: "nature.star" }] }), `marks: ${alone}`],
  ];
  for (const [scene, problem] of cases) assert.deepEqual(refused(scene, ask), [problem]);
  assert.deepEqual(refused(full(2, 3), { ...ask, k: 2 }), [
    "question.k: not a member of a question fewest-squares",
  ]);
});
