import assert from "node:assert/strict";
import { test } from "node:test";
import { edgeName, type FrameScene, shapeOf } from "../src/kinds/frame.ts";
import type { SolidSpec } from "../src/kinds/frame-parts.ts";
import { SceneError } from "../src/render.ts";
import { type FrameGivens, type FrameQuestion, frameSolver } from "../src/solve/frame.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("frame") as FrameScene[];
const answer = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = prove("frame", scene, question, givens);
  return proof.proved ? proof.answer : proof;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("frame", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const upTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const frameOf = (solid: SolidSpec, more: object = {}) => ({ kind: "frame", ...solid, ...more });
const cube = frameOf({ solid: "cube" });

/** The question each scene of the gallery is drawn for, its givens, and its answer. */
const asked: [number, FrameQuestion, FrameGivens | undefined, number | boolean][] = [
  [0, { ask: "fill", at: "G" }, { numbers: upTo(8), same: "face" }, 4],
  [1, { ask: "count-shortest", from: "A", to: "G" }, undefined, 6],
  [2, { ask: "can-trace", closed: true }, undefined, true],
  [3, { ask: "trace-length", from: "A" }, undefined, 15],
  [4, { ask: "can-fill" }, { numbers: upTo(9), same: "corner", on: "edges" }, false],
  [5, { ask: "fewest-colours" }, undefined, 4],
  [6, { ask: "fewest-pieces" }, undefined, 6],
  [7, { ask: "can-trace", from: "A" }, undefined, false],
  [8, { ask: "walk-length" }, undefined, 15],
  [9, { ask: "largest-face-sum" }, undefined, 22],
  [10, { ask: "count-walks", from: "A", to: "B", steps: 3 }, undefined, 7],
  [11, { ask: "wire-length" }, undefined, 40],
  [12, { ask: "common-sum" }, { numbers: upTo(12), same: "face" }, 26],
  [13, { ask: "fill", at: "BC" }, { numbers: upTo(12), same: "corner" }, 10],
  [14, { ask: "count-paths", from: "A", to: "G" }, undefined, 18],
];

test("every scene of the gallery proves the answer of its question, reading every fact", () => {
  assert.equal(asked.length, gallery.length);
  for (const [i, question, givens, value] of asked) {
    const proof = prove("frame", gallery[i], question, givens);
    const want = typeof value === "boolean" ? { truth: value } : { number: value };
    assert.deepEqual(proof.proved && proof.answer, want, `scene ${i}`);
    assert.deepEqual(unread(frameSolver.facts(gallery[i]!), proof.reads), [], `scene ${i}`);
  }
});

test("full tasks of five options prove their keys under every order of the options", () => {
  const tasks = [
    [0, numbers(2, 4, 6, 7, 8), 1],
    [1, numbers(3, 4, 6, 8, 9), 2],
    [3, numbers(12, 14, 15, 16, 18), 2],
    [5, numbers(2, 3, 4, 5, 6), 2],
    [6, numbers(1, 3, 6, 9, 12), 2],
    [8, numbers(10, 12, 13, 15, 17), 3],
    [9, numbers(12, 16, 18, 22, 25), 3],
    [10, numbers(3, 6, 7, 9, 27), 2],
    [11, numbers(10, 20, 30, 40, 60), 3],
    [12, numbers(13, 24, 26, 39, 78), 2],
    [13, numbers(5, 6, 9, 10, 11), 3],
    [14, numbers(6, 12, 15, 18, 24), 3],
  ] as const;
  for (const [i, options, key] of tasks) {
    const [, question, givens] = asked[i]!;
    const task = { solver: "frame", scene: gallery[i], question, givens, options, key };
    for (const turned of turns(task))
      assert.deepEqual(checkTask(turned), [], `scene ${i}: ${JSON.stringify(turned.options)}`);
  }
  for (const i of [2, 4, 7]) {
    const [, question, givens, value] = asked[i]!;
    const task = {
      solver: "frame",
      scene: gallery[i],
      question,
      givens,
      options: [{ truth: true }, { truth: false }],
      key: value ? 0 : 1,
    };
    for (const turned of turns(task)) assert.deepEqual(checkTask(turned), [], `scene ${i}`);
  }
  // A "?" whose number the shown ones do not fix cannot be told.
  const open = {
    solver: "frame",
    scene: frameOf({ solid: "cube" }, { letters: true, marks: [{ at: "G", ask: true }] }),
    question: { ask: "fill", at: "G" },
    givens: { numbers: upTo(8), same: "face" },
    options: [...numbers(1, 4, 8, 9), { undecided: true }],
    key: 4,
  };
  for (const turned of turns(open)) assert.deepEqual(checkTask(turned), []);
});

// --- the numbers placed by a rule against every way to place them ---------------------------------

/** Every order of a list, each once. */
function orders(xs: readonly number[]): number[][] {
  if (xs.length <= 1) return [[...xs]];
  return xs.flatMap((x, i) =>
    orders([...xs.slice(0, i), ...xs.slice(i + 1)]).map((rest) => [x, ...rest]),
  );
}

/** How many ways put the numbers at the places so that every group adds up to the same. */
function countWays(pool: readonly number[], groups: readonly number[][]): number {
  return orders(pool).filter((v) => {
    const sums = groups.map((g) => g.reduce((m, i) => m + v[i]!, 0));
    return sums.every((s) => s === sums[0]);
  }).length;
}

/** The groups of a rule: the corners of each face, the edges of each face, or the edges at each corner. */
function groupsOf(
  solid: SolidSpec,
  rule: "face-corners" | "face-edges" | "corner-edges",
): number[][] {
  const shape = shapeOf(solid);
  const edge = (a: number, b: number) =>
    shape.edges.findIndex(([u, v]) => (u === a && v === b) || (u === b && v === a));
  if (rule === "face-corners") return shape.faces;
  if (rule === "face-edges")
    return shape.faces.map((f) => f.map((a, k) => edge(a, f[(k + 1) % f.length]!)));
  return shape.names.map((_, c) =>
    shape.edges.flatMap(([u, v], e) => (u === c || v === c ? [e] : [])),
  );
}

test("the ways to place numbers agree with every order of them tried", () => {
  const cases: [SolidSpec, "face-corners" | "face-edges" | "corner-edges", number[]][] = [
    [{ solid: "cube" }, "face-corners", upTo(8)],
    [{ solid: "pyramid", sides: 4 }, "corner-edges", upTo(8)],
    [{ solid: "pyramid", sides: 4 }, "face-corners", upTo(5)],
    [{ solid: "pyramid", sides: 3 }, "corner-edges", upTo(6)],
    [{ solid: "pyramid", sides: 3 }, "face-edges", upTo(6)],
    [{ solid: "prism", sides: 3 }, "face-corners", upTo(6)],
    [{ solid: "prism", sides: 4 }, "face-corners", [1, 2, 3, 4, 5, 6, 7, 9]],
    [{ solid: "pyramid", sides: 5 }, "face-corners", [1, 1, 2, 2, 3, 3]],
  ];
  for (const [solid, rule, pool] of cases) {
    const givens = {
      numbers: pool,
      same: rule === "corner-edges" ? "corner" : "face",
      on: rule === "face-corners" ? "corners" : "edges",
    };
    const counted = answer(frameOf(solid), { ask: "count-fillings" }, givens);
    const want = countWays(pool, groupsOf(solid, rule));
    assert.deepEqual(counted, { number: want }, `${solid.solid} ${solid.sides ?? ""} ${rule}`);
    assert.deepEqual(answer(frameOf(solid), { ask: "can-fill" }, givens), { truth: want > 0 });
  }
  // The numbers shown fix where the others may go; the "?" holds the one number every way agrees on.
  const shown = frameOf(
    { solid: "cube" },
    {
      marks: [
        { at: "A", number: 3 },
        { at: "F", number: 1 },
        { at: "H", number: 5 },
        { at: "G", ask: true },
      ],
    },
  );
  const faces = { numbers: upTo(8), same: "face" };
  assert.deepEqual(answer(shown, { ask: "fill", at: "G" }, faces), { number: 4 });
  const lone = frameOf({ solid: "cube" }, { marks: [{ at: "G", ask: true }] });
  const told = prove("frame", lone, { ask: "fill", at: "G" }, faces);
  assert.equal(told.proved, false);
  assert.deepEqual(!told.proved && told.candidates, numbers(...upTo(8)));
  // Every face of a cube adds up to 18 with 1 to 8 at its corners, and no way puts 1 to 9 on a
  // triangular prism's edges so that every corner adds up to the same.
  assert.deepEqual(answer(cube, { ask: "common-sum" }, { ...faces, on: "corners" }), {
    number: 18,
  });
  const none = prove("frame", gallery[4], { ask: "common-sum" }, asked[4]![2]);
  assert.equal(none.proved, false);
  assert.match(
    !none.proved ? none.why : "",
    /^no way to place the numbers so that every corner adds/,
  );
  // A missing wire leaves one place fewer, and each corner adds the numbers on the wires still there.
  const gap = frameOf({ solid: "pyramid", sides: 4 }, { missing: ["AB"] });
  for (const pool of [upTo(7), [1, 2, 3, 4, 5, 6, 8], [1, 2, 3, 4, 5, 7, 8]]) {
    const groups = groupsOf({ solid: "pyramid", sides: 4 }, "corner-edges").map((g) =>
      g.filter((e) => e !== 0).map((e) => e - 1),
    );
    assert.deepEqual(
      answer(gap, { ask: "count-fillings" }, { numbers: pool, same: "corner", on: "edges" }),
      { number: countWays(pool, groups) },
      pool.join(","),
    );
  }
  // A search with too many ways to try stops, saying so.
  const big = prove(
    "frame",
    frameOf({ solid: "prism", sides: 6 }),
    { ask: "count-fillings" },
    { numbers: [...upTo(17), 19], same: "face", on: "edges" },
  );
  assert.equal(big.proved, false);
  assert.match(!big.proved ? big.why : "", /stops at 2000000 steps/);
});

// --- the walks against a search of every walk -----------------------------------------------------

type Graph = { corners: number; wires: [number, number, number][] };

/** graphOf reads a solid's wires, each with its length, from its shape alone. */
function graphOf(solid: SolidSpec, missing: string[] = [], lengths?: number[]): Graph {
  const shape = shapeOf(solid);
  return {
    corners: shape.names.length,
    wires: shape.edges.flatMap(([a, b], e) =>
      missing.includes(edgeName(shape, e))
        ? []
        : [[a, b, lengths?.[e] ?? 1] as [number, number, number]],
    ),
  };
}

/**
 * shortestCover finds the shortest walk along every wire at least once by trying every walk, a
 * state being the corner reached and the wires walked so far.
 */
function shortestCover(g: Graph, from?: number, closed = false): number {
  const all = (1 << g.wires.length) - 1;
  const starts = from === undefined ? [...Array(g.corners).keys()] : [from];
  let best = Number.POSITIVE_INFINITY;
  for (const s of starts) {
    // Lengths are whole numbers, so the states wait in one bucket for each length walked.
    const cost = new Map<number, number>([[s, 0]]);
    const buckets: [number, number][][] = [[[s, 0]]];
    for (let c = 0; c < buckets.length && c < best; c++)
      for (const [u, mask] of buckets[c] ?? []) {
        if (c > cost.get(mask * 16 + u)!) continue;
        if (mask === all && (!closed || u === s)) {
          best = Math.min(best, c);
          break;
        }
        g.wires.forEach(([a, b, len], w) => {
          if (a !== u && b !== u) return;
          const v = a === u ? b : a;
          const key = (mask | (1 << w)) * 16 + v;
          if (c + len < (cost.get(key) ?? Number.POSITIVE_INFINITY)) {
            cost.set(key, c + len);
            const bucket = buckets[c + len] ?? [];
            bucket.push([v, mask | (1 << w)]);
            buckets[c + len] = bucket;
          }
        });
      }
  }
  return best;
}

/** simplePaths lists the length and the number of wires of every walk that never comes to a corner twice. */
function simplePaths(g: Graph, a: number, b: number): { length: number; steps: number }[] {
  const out: { length: number; steps: number }[] = [];
  const seen = new Set<number>([a]);
  const go = (u: number, length: number, steps: number) => {
    if (u === b) {
      out.push({ length, steps });
      return;
    }
    for (const [x, y, len] of g.wires) {
      if (x !== u && y !== u) continue;
      const v = x === u ? y : x;
      if (seen.has(v)) continue;
      seen.add(v);
      go(v, length + len, steps + 1);
      seen.delete(v);
    }
  };
  go(a, 0, 0);
  return out;
}

/** walksOf counts the walks of so many wires, a wire walked again allowed, by listing them. */
function walksOf(g: Graph, a: number, b: number, steps: number): number {
  if (steps === 0) return a === b ? 1 : 0;
  return g.wires.reduce((m, [x, y]) => {
    if (x === a) return m + walksOf(g, y, b, steps - 1);
    if (y === a) return m + walksOf(g, x, b, steps - 1);
    return m;
  }, 0);
}

test("the walks agree with a search of every walk", () => {
  const sized = { solid: "cuboid", size: [4, 3, 2] } as SolidSpec;
  const measures = shapeOf(sized).edges.map(([a, b]) => {
    const [p, q] = [shapeOf(sized).points[a]!, shapeOf(sized).points[b]!];
    return Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]);
  });
  const cases: [SolidSpec, string[], number[] | undefined][] = [
    [{ solid: "cube" }, [], undefined],
    [{ solid: "cube" }, ["AB", "CG"], undefined],
    [sized, [], measures],
    [{ solid: "pyramid", sides: 3 }, [], undefined],
    [{ solid: "pyramid", sides: 4 }, ["AE"], undefined],
    [{ solid: "prism", sides: 3 }, [], undefined],
  ];
  for (const [solid, missing, lengths] of cases) {
    const scene = frameOf(solid, missing.length ? { missing } : {});
    const g = graphOf(solid, missing, lengths);
    const names = shapeOf(solid).names;
    const label = `${solid.solid} ${solid.sides ?? ""} ${missing.join(",")}`;
    assert.deepEqual(answer(scene, { ask: "trace-length" }), { number: shortestCover(g) }, label);
    assert.deepEqual(
      answer(scene, { ask: "trace-length", closed: true }),
      { number: shortestCover(g, undefined, true) },
      label,
    );
    assert.deepEqual(
      answer(scene, { ask: "trace-length", from: "B" }),
      { number: shortestCover(g, 1) },
      label,
    );
    const total = g.wires.reduce((m, w) => m + w[2], 0);
    assert.deepEqual(
      answer(scene, { ask: "can-trace", from: "B" }),
      { truth: shortestCover(g, 1) === total },
      label,
    );
    assert.deepEqual(
      answer(scene, { ask: "can-trace", closed: true }),
      { truth: shortestCover(g, undefined, true) === total },
      label,
    );
    assert.deepEqual(answer(scene, { ask: "wire-length" }), { number: total }, label);
    const to = names.length - 1;
    const paths = simplePaths(g, 0, to);
    const least = Math.min(...paths.map((p) => p.length));
    const q = { from: "A", to: names[to] };
    assert.deepEqual(answer(scene, { ask: "shortest", ...q }), { number: least }, label);
    assert.deepEqual(
      answer(scene, { ask: "count-shortest", ...q }),
      { number: paths.filter((p) => p.length === least).length },
      label,
    );
    if (lengths) continue;
    assert.deepEqual(answer(scene, { ask: "count-paths", ...q }), { number: paths.length }, label);
    assert.deepEqual(
      answer(scene, { ask: "count-paths", ...q, steps: 3 }),
      { number: paths.filter((p) => p.steps === 3).length },
      label,
    );
    for (const steps of [1, 2, 4, 5])
      assert.deepEqual(
        answer(scene, { ask: "count-walks", ...q, steps }),
        { number: walksOf(g, 0, to, steps) },
        `${label} ${steps}`,
      );
  }
});

test("pieces, wires to take away and colours", () => {
  const cases: [SolidSpec, string[], number, number, number, number][] = [
    // solid, missing, fewest pieces, fewest removed, fewest removed back to the start, colours
    [{ solid: "cube" }, [], 4, 3, 4, 2],
    [{ solid: "octahedron" }, [], 1, 0, 0, 3],
    [{ solid: "pyramid", sides: 3 }, [], 2, 1, 2, 4],
    [{ solid: "pyramid", sides: 4 }, [], 2, 1, 2, 3],
    [{ solid: "pyramid", sides: 5 }, [], 3, 2, 3, 4],
    [{ solid: "prism", sides: 3 }, [], 3, 2, 3, 3],
    [{ solid: "prism", sides: 6 }, [], 6, 5, 6, 2],
    // Two loops apart: take one away whole.
    [{ solid: "cube" }, ["AE", "BF", "CG", "DH"], 2, 4, 4, 2],
  ];
  for (const [solid, missing, pieces, removed, removedClosed, colours] of cases) {
    const scene = frameOf(solid, missing.length ? { missing } : {});
    const label = `${solid.solid} ${solid.sides ?? ""}`;
    assert.deepEqual(answer(scene, { ask: "fewest-pieces" }), { number: pieces }, label);
    assert.deepEqual(answer(scene, { ask: "fewest-colours" }), { number: colours }, label);
    for (const [closed, want] of [
      [false, removed],
      [true, removedClosed],
    ] as const) {
      assert.deepEqual(
        answer(scene, { ask: "fewest-removed", closed }),
        { number: want },
        `${label} ${closed}`,
      );
    }
  }
  // Two loops of wire apart: no walk goes along them all, and none leads from one to the other.
  const apart = frameOf({ solid: "cube" }, { missing: ["AE", "BF", "CG", "DH"] });
  assert.deepEqual(answer(apart, { ask: "can-trace" }), { truth: false });
  for (const question of [
    { ask: "trace-length" },
    { ask: "shortest", from: "A", to: "G" },
    { ask: "count-shortest", from: "A", to: "G" },
  ]) {
    const proof = prove("frame", apart, question);
    assert.equal(proof.proved, false, question.ask);
  }
  assert.deepEqual(answer(apart, { ask: "count-paths", from: "A", to: "G" }), { number: 0 });
  // A corner with no wire left is no start.
  const bare = frameOf({ solid: "pyramid", sides: 3 }, { missing: ["AD", "BD", "CD"] });
  assert.deepEqual(answer(bare, { ask: "can-trace", closed: true }), { truth: true });
  assert.deepEqual(answer(bare, { ask: "can-trace", from: "D" }), { truth: false });
});

test("sums of the numbers shown, at the corners or on the wires", () => {
  const corners = frameOf(
    { solid: "pyramid", sides: 4 },
    {
      marks: [
        { at: "A", number: 2 },
        { at: "B", number: 7 },
        { at: "C", number: 4 },
        { at: "D", number: 9 },
        { at: "E", number: 3 },
      ],
    },
  );
  assert.deepEqual(answer(corners, { ask: "face-sum", face: "EBA" }), { number: 12 });
  assert.deepEqual(answer(corners, { ask: "face-sum", face: "ABCD" }), { number: 22 });
  assert.deepEqual(answer(corners, { ask: "largest-face-sum" }), { number: 22 });
  assert.deepEqual(answer(corners, { ask: "smallest-face-sum" }), { number: 12 });
  const shape = shapeOf({ solid: "cube" });
  const wired = frameOf(
    { solid: "cube" },
    {
      missing: ["CG"],
      marks: shape.edges.flatMap((_, e) =>
        e === 10 ? [] : [{ at: edgeName(shape, e), number: e + 1 }],
      ),
    },
  );
  // At B meet AB, BC and BF: 1 + 2 + 10. The face BCGF has no wire CG: 2 + 6 + 10.
  assert.deepEqual(answer(wired, { ask: "corner-sum", at: "B" }), { number: 13 });
  assert.deepEqual(answer(wired, { ask: "face-sum", face: "BCGF" }), { number: 18 });
  assert.deepEqual(answer(wired, { ask: "smallest-face-sum" }), { number: 10 });
  // Each wire's number is its length.
  assert.deepEqual(answer(wired, { ask: "wire-length" }), { number: 78 - 11 });
  assert.deepEqual(answer(wired, { ask: "shortest", from: "A", to: "G" }), {
    number: 1 + 10 + 6,
  });
  const proof = prove("frame", wired, { ask: "corner-sum", at: "B" });
  assert.deepEqual(proof.reads, ["marks[0]", "marks[1]", "marks[9]", "missing[0]"]);
});

test("a question that the scene does not fit is refused, saying why", () => {
  const eight = { numbers: upTo(8), same: "face" };
  const fill = frameOf({ solid: "cube" }, { marks: [{ at: "G", ask: true }] });
  const corners = frameOf({ solid: "cube" }, { marks: [{ at: "A", number: 1 }] });
  const edges = frameOf({ solid: "cube" }, { marks: [{ at: "AB", number: 1 }] });
  const walked = frameOf({ solid: "cube" }, { walk: ["A", "B"] });
  const cases: [unknown, unknown, string[], unknown?][] = [
    [cube, "walk", ['question: must be an object with ask, as {"ask": "face-sum"}']],
    [
      cube,
      { ask: "fewest-colours", from: "A" },
      ["question.from: not a member of a question fewest-colours"],
    ],
    [cube, { ask: "fewest-colours" }, ["givens: must be an object"], 3],
    [
      cube,
      { ask: "fewest-colours" },
      ["givens.numbers: not a member of the givens of fewest-colours, which takes none"],
      { numbers: [1, 2] },
    ],
    [
      fill,
      { ask: "fill", at: "G" },
      [
        'givens: fill places numbers by a rule: give numbers, every number placed, and same, "face" or "corner"',
      ],
    ],
    [
      fill,
      { ask: "fill", at: "G" },
      ["givens.by: not a member of the givens of a frame"],
      { ...eight, by: 1 },
    ],
    [
      fill,
      { ask: "fill", at: "G" },
      ["givens.numbers: must hold at least 2"],
      { numbers: [1], same: "face", on: "corners" },
    ],
    [
      fill,
      { ask: "fill", at: "G" },
      ["givens.same: must be one of face, corner"],
      { numbers: upTo(8), same: "edge" },
    ],
    [
      corners,
      { ask: "can-fill" },
      ["givens.on: the picture's numbers stand on the corners"],
      { ...eight, on: "edges" },
    ],
    [
      cube,
      { ask: "can-fill" },
      ['givens.on: the picture shows no number; say where they stand, "corners" or "edges"'],
      eight,
    ],
    [
      cube,
      { ask: "can-fill" },
      ['givens.same: numbers at corners add up by faces; same "face"'],
      { numbers: upTo(8), same: "corner", on: "corners" },
    ],
    [
      cube,
      { ask: "can-fill" },
      ["givens.numbers: 7 numbers for 8 corners; give one for each"],
      { numbers: upTo(7), same: "face", on: "corners" },
    ],
    [
      edges,
      { ask: "can-fill" },
      [
        "givens.numbers: 11 numbers for 12 wires; give one for each",
        "marks[0]: 1 is shown, and it is not among givens.numbers",
      ],
      { numbers: upTo(12).slice(1), same: "face" },
    ],
    [
      fill,
      { ask: "common-sum" },
      ["marks[0]: a question mark stands at G, and common-sum asks of none"],
      eight,
    ],
    [
      fill,
      { ask: "fill", at: "Z" },
      ['question.at: must be a corner, as "G", or an edge, as "AB"'],
      eight,
    ],
    [
      fill,
      { ask: "fill", at: "H" },
      [
        "question.at: the picture shows no question mark at H",
        "marks[0]: a question mark stands at G, and fill asks of H",
      ],
      eight,
    ],
    [
      frameOf(
        { solid: "cube" },
        {
          marks: [
            { at: "G", ask: true },
            { at: "H", ask: true },
          ],
        },
      ),
      { ask: "fill", at: "G" },
      ["marks[1]: a question mark stands at H, and fill asks of G"],
      eight,
    ],
    [
      frameOf(
        { solid: "cube" },
        {
          marks: [
            { at: "A", number: 1 },
            { at: "AB", ask: true },
          ],
        },
      ),
      { ask: "fill", at: "AB" },
      [
        "marks: numbers stand at corners and on edges; a question reads one or the other",
        "question.at: the numbers stand on the corners",
      ],
      eight,
    ],
    [
      cube,
      { ask: "largest-face-sum" },
      ["marks: largest-face-sum adds numbers, and the picture shows none"],
    ],
    [
      corners,
      { ask: "corner-sum", at: "A" },
      ["marks: corner-sum adds the numbers on edges, and they stand at corners"],
    ],
    [
      edges,
      { ask: "corner-sum", at: "Z" },
      ["question.at: must be a corner's letter: A, B, C, D, E, F, G, H"],
    ],
    [
      edges,
      { ask: "corner-sum", at: "A" },
      ["marks: the corner A has 2 places with no number: DA, AE"],
    ],
    [
      edges,
      { ask: "corner-sum", at: "G" },
      ["marks: the corner G has 3 places with no number: FG, GH, CG"],
    ],
    [
      corners,
      { ask: "face-sum", face: "ABFE" },
      ["marks: the face ABFE has 3 places with no number: B, F, E"],
    ],
    [
      frameOf(
        { solid: "cube" },
        { marks: ["A", "B", "C"].map((at) => ({ at, number: 1 })), missing: ["CD"] },
      ),
      { ask: "face-sum", face: "ABCD" },
      ["marks: the face ABCD has a place with no number: D"],
    ],
    [
      cube,
      { ask: "shortest", from: "Z", to: "A" },
      ["question.from: must be a corner's letter: A, B, C, D, E, F, G, H"],
    ],
    [cube, { ask: "can-trace", closed: "yes" }, ["question.closed: must be true or false"]],
    [
      cube,
      { ask: "shortest", from: "A", to: "A" },
      ["question.to: a walk leads from one corner to another"],
    ],
    [
      cube,
      { ask: "count-walks", from: "A", to: "B", steps: 13 },
      ["question.steps: must be from 1 to 12"],
    ],
    [cube, { ask: "count-walks", from: "A", to: "B" }, ["question.steps: must be a whole number"]],
    [
      cube,
      { ask: "count-paths", from: "A", to: "B", steps: 8 },
      ["question.steps: must be from 1 to 7"],
    ],
    [cube, { ask: "walk-length" }, ["walk: walk-length reads the walk drawn, and none is"]],
    [
      edges,
      { ask: "wire-length" },
      [
        "marks: some wires carry numbers and some not; a length is each wire's number, so give every wire one, or none",
      ],
    ],
    [
      frameOf(
        { solid: "pyramid", sides: 3 },
        { marks: ["AB", "BC", "CA", "AD", "BD", "CD"].map((at, i) => ({ at, number: i })) },
      ),
      { ask: "trace-length" },
      ["marks: a wire's length is its number, at least 1"],
    ],
    [
      corners,
      { ask: "wire-length" },
      ["marks[0]: wire-length reads no number at a corner; leave it out"],
    ],
    [
      corners,
      { ask: "fewest-colours" },
      ["marks[0]: fewest-colours reads no number; leave it out"],
    ],
    [walked, { ask: "fewest-pieces" }, []],
  ];
  for (const [scene, question, problems, givens] of cases) {
    if (problems.length === 0) continue;
    assert.deepEqual(refused(scene, question, givens), problems, JSON.stringify(question));
  }
  assert.match(
    refused(corners, { ask: "face-sum", face: "ABC" })[0]!,
    /^question\.face: must be a face, by the letters of its corners: ABCD, /,
  );
});

test("a task with no scene is refused, and the facts are its size, marks, missing wires and walk", () => {
  assert.deepEqual(frameSolver.check({ ask: "fewest-colours" }, undefined, undefined), [
    "scene: fewest-colours reads a wire frame, and the task has none",
  ]);
  assert.equal(frameSolver.check({ ask: "colour" }, undefined, undefined).length, 1);
  assert.equal(frameSolver.solve(undefined, { ask: "wire-length" }, undefined).proved, false);
  const scene = {
    kind: "frame",
    solid: "cuboid",
    size: [4, 3, 2],
    marks: [
      { at: "A", thing: "animal.ant" },
      { at: "B", ask: true },
      { at: "C", number: 4 },
    ],
    missing: ["CD"],
    walk: ["A", "B"],
  } as unknown as FrameScene;
  assert.deepEqual(frameSolver.facts(scene), [
    "size",
    "marks[0]",
    "marks[2]",
    "missing[0]",
    "walk",
  ]);
  assert.deepEqual(frameSolver.facts(gallery[2]!), []);
  // A thing at a corner the question does not name is a fact it does not read, and the gate refuses the task.
  const extra = {
    solver: "frame",
    scene: frameOf({ solid: "cube" }, { marks: [{ at: "C", thing: "animal.bee" }] }),
    question: { ask: "fewest-colours" },
    options: numbers(1, 2, 3, 4, 5),
    key: 1,
  };
  assert.deepEqual(checkTask(extra), [
    "scene: marks[0] is a fact the solver did not read; the task does not need it",
  ]);
});
