import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { type NeighboursGivens, neighboursSolver } from "../src/solve/neighbours.ts";
import { turns } from "./uses.ts";

type Cells = ("" | null)[][];
const ring = (count: number) => ({ kind: "round", count });
const board = (...rows: string[]) => ({
  kind: "grid",
  cells: rows.map((row) => [...row].map((x) => (x === "." ? "" : null))) as Cells,
});
const full = (rows: number, columns: number) =>
  board(...Array.from({ length: rows }, () => ".".repeat(columns)));
const answer = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = prove("neighbours", scene, question, givens);
  assert.ok(proof.proved, JSON.stringify(proof));
  return proof.answer;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("neighbours", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const differ = { ask: "can-differ" };
const places = { ask: "most-places" };
const window = { ask: "sure-window" };

/** besideOf lists the neighbours of each place by hand: of a ring, or of the squares of a board. */
function besideOf(scene: ReturnType<typeof ring> | ReturnType<typeof board>): number[][] {
  if ("count" in scene)
    return Array.from({ length: scene.count }, (_, i) => [
      (i + scene.count - 1) % scene.count,
      (i + 1) % scene.count,
    ]);
  const at = scene.cells.flatMap((row, r) => row.flatMap((c, k) => (c === null ? [] : [[r, k]])));
  return at.map(([r, c]) =>
    at.flatMap(([y, x], j) => (Math.abs(r! - y!) + Math.abs(c! - x!) === 1 ? [j] : [])),
  );
}

/** lists are all the ways to write a number from 1 to most on n places. */
function* lists(n: number, most: number): Generator<number[]> {
  if (n === 0) yield [];
  else for (const rest of lists(n - 1, most)) for (let v = 1; v <= most; v++) yield [...rest, v];
}
function* orders(left: readonly number[]): Generator<number[]> {
  if (left.length === 0) yield [];
  for (const v of left) for (const rest of orders(left.filter((o) => o !== v))) yield [v, ...rest];
}

test("the topic's examples prove their keys under every order of the options", () => {
  const means = {
    solver: "neighbours",
    scene: full(3, 4),
    question: differ,
    options: [{ truth: true }, { truth: false }],
    key: 1,
  };
  const windows = {
    solver: "neighbours",
    scene: { ...ring(8), look: "seats" },
    question: window,
    givens: { window: 4 },
    options: [14, 18, 19, 20, 26].map((number) => ({ number })),
    key: 2,
  };
  for (const task of [means, windows])
    for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
  assert.deepEqual(prove("neighbours", full(3, 4), differ).reads, ["cells"]);
  assert.deepEqual(prove("neighbours", ring(8), window, { window: 4 }).reads, ["count"]);
  assert.deepEqual(prove("neighbours", undefined, window, { ring: 8, window: 4 }).reads, []);
  assert.equal(neighboursSolver.solve(undefined, { ask: "can-differ" }, undefined).proved, false);
});

test("two numbers can differ once two places are free of the mean, wherever they stand", () => {
  for (const scene of [
    full(3, 4),
    full(4, 5),
    full(1, 2),
    ring(3),
    ring(16),
    board("..x", ".x.", "..."),
  ])
    for (const but of [0, 1, 2, 3]) {
      if (but === 3 && "cells" in scene && scene.cells[0]!.length === 2) continue;
      assert.deepEqual(answer(scene, differ, { but }), { truth: but > 1 }, JSON.stringify(scene));
    }
  assert.deepEqual(answer(undefined, differ, { ring: 7, but: 1 }), { truth: false });
  // Two pieces of a board hold two numbers of their own.
  assert.deepEqual(answer(board("..x.."), differ), { truth: true });
});

test("the numbers that differ are there, and with one free place a search finds none", () => {
  const keeps = (near: number[][], free: number[], x: number[]) =>
    near.every(
      (of, i) => free.includes(i) || of.length * x[i]! === of.reduce((sum, j) => sum + x[j]!, 0),
    );
  for (const scene of [ring(4), ring(5), full(2, 2), full(2, 3)]) {
    const near = besideOf(scene);
    const all = near.map((_, i) => i);
    const found = (free: number[]) => {
      for (const x of lists(near.length, 5))
        if (new Set(x).size > 1 && keeps(near, free, x)) return true;
      return false;
    };
    for (const a of all) {
      assert.equal(found([a]), false);
      if (near.length === 4)
        for (const b of all) if (b !== a) assert.equal(found([a, b]), true, `${a}, ${b}`);
    }
  }
  // 1 and 4 free, the steps between them even.
  assert.ok(keeps(besideOf(ring(6)), [0, 3], [1, 2, 3, 4, 3, 2]));
});

test("most-places is what trying every list of numbers gives", () => {
  const rules: Record<string, (x: number[], i: number, near: number[]) => boolean> = {
    "below-next": (x, i) => x[i]! < x[(i + 1) % x.length]!,
    "goes-into-next": (x, i) => x[(i + 1) % x.length]! % x[i]! === 0,
    between: (x, i, near) => near.some((j) => x[j]! > x[i]!) && near.some((j) => x[j]! < x[i]!),
    "below-mean": (x, i, near) => near.length * x[i]! < near.reduce((sum, j) => sum + x[j]!, 0),
  };
  const scenes: [ReturnType<typeof ring> | ReturnType<typeof board>, number][] = [
    [ring(3), 9],
    [ring(4), 9],
    [ring(5), 7],
    [full(2, 2), 9],
    [full(1, 4), 9],
    [full(2, 3), 6],
    [board(".x.", "...", "x.x"), 6],
    [board("..x.."), 9],
  ];
  for (const [scene, most] of scenes) {
    const near = besideOf(scene);
    for (const [rule, keeps] of Object.entries(rules)) {
      if (rule.endsWith("next") && "cells" in scene) continue;
      for (const different of [false, true]) {
        let best = 0;
        // Five different numbers of which four go into the next need the powers of 2 up to 16, and
        // six of which five are below their means need more than six numbers.
        const five = rule === "goes-into-next" && near.length === 5;
        const upTo = five ? 16 : rule === "below-mean" && near.length === 6 ? 10 : most;
        for (const x of lists(near.length, upTo)) {
          if (different && new Set(x).size < x.length) continue;
          best = Math.max(best, x.filter((_, i) => keeps(x, i, near[i]!)).length);
        }
        const givens = { rule, different };
        const name = `${JSON.stringify(scene)} ${JSON.stringify(givens)}`;
        assert.deepEqual(answer(scene, places, givens), { number: best }, name);
        assert.deepEqual(
          answer(scene, { ...places, all: true }, givens),
          { truth: best === near.length },
          name,
        );
      }
    }
  }
});

test("most-places on the rings and boards of the topic, up to the largest", () => {
  assert.deepEqual(answer(ring(7), places, { rule: "below-next" }), { number: 6 });
  assert.deepEqual(answer(ring(7), { ...places, all: true }, { rule: "below-next" }), {
    truth: false,
  });
  assert.deepEqual(answer(ring(9), places, { rule: "below-mean" }), { number: 8 });
  assert.deepEqual(answer(full(3, 4), places, { rule: "between" }), { number: 10 });
  assert.deepEqual(answer(full(4, 5), places, { rule: "between" }), { number: 18 });
  assert.deepEqual(
    answer(undefined, places, { ring: 16, rule: "goes-into-next", different: true }),
    {
      number: 15,
    },
  );
  assert.deepEqual(
    answer(undefined, { ...places, all: true }, { ring: 16, rule: "goes-into-next" }),
    { truth: true },
  );
  // Numbers below the mean of their neighbours on all places of 3 by 4 but one corner.
  const near = besideOf(full(3, 4));
  let x = near.map(() => 0);
  for (let k = 0; k < 2000; k++)
    x = x.map((_, i) =>
      i === 0 ? 0 : near[i]!.reduce((s, j) => s + x[j]!, 0) / near[i]!.length - 1,
    );
  assert.equal(
    x.filter((v, i) => v < near[i]!.reduce((s, j) => s + x[j]!, 0) / near[i]!.length - 0.5).length,
    11,
  );
});

test("sure-window is the best of every order of the numbers", () => {
  const brute = (n: number, windows: number[][]) => {
    let best = Number.POSITIVE_INFINITY;
    for (const order of orders(Array.from({ length: n }, (_, i) => i + 1)))
      best = Math.min(best, Math.max(...windows.map((w) => w.reduce((s, p) => s + order[p]!, 0))));
    return best;
  };
  for (const n of [6, 7])
    for (let size = 2; size < n; size++) {
      const windows = Array.from({ length: n }, (_, i) =>
        Array.from({ length: size }, (_, k) => (i + k) % n),
      );
      assert.deepEqual(answer(ring(n), window, { window: size }), { number: brute(n, windows) });
    }
  const six = { window: [2, 2] };
  assert.deepEqual(answer(full(2, 3), window, six), {
    number: brute(6, [
      [0, 1, 3, 4],
      [1, 2, 4, 5],
    ]),
  });
  // Side by side on a board is a row or a column, and a square left out breaks it.
  assert.deepEqual(answer(board("x..", "...", "..x"), window, { window: 2 }), {
    number: brute(7, [
      [0, 1],
      [2, 3],
      [3, 4],
      [5, 6],
      [0, 3],
      [1, 4],
      [2, 5],
      [3, 6],
    ]),
  });
  assert.deepEqual(answer(ring(8), window, { window: 4 }), { number: 19 });
  assert.deepEqual(answer(ring(9), window, { window: 3 }), { number: 16 });
  assert.deepEqual(answer(ring(10), window, { window: 5 }), { number: 28 });
  assert.deepEqual(answer(full(3, 3), window, { window: [2, 2] }), { number: 16 });
  for (const [below, truth] of [
    [19, false],
    [20, true],
  ])
    assert.deepEqual(answer(ring(8), { ...window, below }, { window: 4 }), { truth });
});

test("what the solver cannot read is refused with its path", () => {
  const refusals: [unknown, unknown, unknown, string][] = [
    [
      undefined,
      differ,
      undefined,
      "scene: can-differ reads empty places, a scene of round or grid, or givens.ring, and the task has none",
    ],
    [undefined, differ, { ring: 2 }, "givens.ring: must be from 3 to 16"],
    [undefined, differ, { ring: 17 }, "givens.ring: must be from 3 to 16"],
    [ring(5), differ, { ring: 5 }, "givens.ring: the scene shows the places; leave the number out"],
    [ring(17), differ, {}, "count: a ring of at most 16 places, not 17"],
    [ring(5), differ, 3, "givens: must be an object"],
    [ring(5), differ, { but: 4 }, "givens.but: must be from 0 to 3"],
    [ring(5), differ, { rule: "between" }, "givens.rule: not a member of the givens of can-differ"],
    [ring(5), { ...differ, all: true }, {}, "question.all: not a member of a question can-differ"],
    [
      { ...ring(5), numbers: true },
      differ,
      {},
      "numbers: the places are empty, and the scene shows nothing else",
    ],
    [
      { ...full(2, 2), walls: "all" },
      differ,
      {},
      "walls: the places are empty, and the scene shows nothing else",
    ],
    [
      { kind: "grid", cells: [["", "1"]] },
      differ,
      {},
      'cells[0][1]: must be "", an empty place, or null',
    ],
    [full(3, 7), differ, {}, "cells: a board of at most 20 squares, not 21"],
    [board(".x.", "..x"), differ, {}, "cells[0][2]: has no neighbour"],
    [
      ring(5),
      places,
      {},
      "givens.rule: must be one of below-next, goes-into-next, between, below-mean",
    ],
    [
      full(2, 2),
      places,
      { rule: "below-next" },
      "givens.rule: below-next speaks of the next place clockwise, and a board has none",
    ],
    [ring(5), places, { rule: "between", different: 1 }, "givens.different: must be true or false"],
    [ring(5), { ...places, all: 1 }, { rule: "between" }, "question.all: must be true or false"],
    [ring(5), window, { window: 2 }, "count: sure-window puts numbers on 6 to 10 places, not 5"],
    [full(1, 5), window, { window: 2 }, "cells: sure-window puts numbers on 6 to 10 places, not 5"],
    [
      undefined,
      window,
      { ring: 11, window: 2 },
      "givens.ring: sure-window puts numbers on 6 to 10 places, not 11",
    ],
    [ring(8), window, {}, "givens.window: must be a whole number"],
    [ring(8), window, { window: 1 }, "givens.window: must be from 2 to 6"],
    [ring(6), window, { window: 6 }, "givens.window: must be fewer than the 6 places of the ring"],
    [
      ring(8),
      window,
      { window: [2, 2] },
      "givens.window: [2, 2] is a square of a board, not of a ring",
    ],
    [
      full(3, 3),
      window,
      { window: [2, 3] },
      "givens.window: must be a number of places side by side, or [2, 2]",
    ],
    [full(3, 3), window, { window: 4 }, "givens.window: has no place on the board"],
    [full(1, 8), window, { window: [2, 2] }, "givens.window: has no place on the board"],
    [ring(8), { ...window, below: 0 }, { window: 4 }, "question.below: must be from 1 to 100"],
  ];
  for (const [scene, question, givens, problem] of refusals)
    assert.ok(
      refused(scene, question, givens).includes(problem),
      `${problem}: ${JSON.stringify(refused(scene, question, givens))}`,
    );
  const givens: NeighboursGivens = { window: 6 };
  assert.deepEqual(answer(ring(7), window, givens), { number: 27 });
});

test("can-differ refuses more free places than there are", () => {
  const two = full(1, 2);
  assert.deepEqual(answer(two, differ, { but: 1 }), { truth: false });
  assert.deepEqual(answer(two, differ, { but: 2 }), { truth: true });
  assert.deepEqual(refused(two, differ, { but: 3 }), [
    "givens.but: must be at most 2, for there are no more places",
  ]);
  assert.deepEqual(answer(undefined, differ, { ring: 4, but: 3 }), { truth: true });
});
