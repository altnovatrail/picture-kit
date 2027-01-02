import assert from "node:assert/strict";
import { test } from "node:test";
import type { SectionsScene } from "../src/kinds/sections.ts";
import { angleAt, type Grid, rat, type V } from "../src/kinds/sections-parts.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { type SectionsQuestion, sectionsSolver } from "../src/solve/sections.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("sections") as SectionsScene[];
const answer = (scene: unknown, question: unknown) => {
  const proof = prove("sections", scene, question);
  return proof.proved ? proof.answer : proof;
};
const refused = (scene: unknown, question: unknown, givens?: unknown, options?: unknown[]) => {
  try {
    prove("sections", scene, question, givens, options && { options });
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const texts = (...ts: string[]) => ts.map((text) => ({ text }));

/** The question each scene of the gallery is drawn for, and its answer. */
const asked: [number, SectionsQuestion, unknown][] = [
  [0, { ask: "cut-shape" }, { text: "equilateral triangle" }],
  [1, { ask: "cut-sides" }, { number: 6 }],
  [2, { ask: "cut-shape" }, { text: "rectangle" }],
  [3, { ask: "count", of: "corners" }, { number: 24 }],
  [4, { ask: "count", of: "edges" }, { number: 24 }],
  [5, { ask: "count", of: "faces", piece: "A" }, { number: 6 }],
  [6, { ask: "count", of: "edges" }, { number: 12 }],
  [7, { ask: "count", of: "edges" }, { number: 18 }],
  [8, { ask: "cut-shape" }, { text: "ellipse" }],
  [9, { ask: "cut-shape" }, { text: "isosceles triangle" }],
  [10, { ask: "cut-sides" }, { number: 5 }],
  [11, { ask: "cut-shape" }, { text: "isosceles trapezium" }],
  [12, { ask: "count", of: "faces", piece: "B" }, { number: 4 }],
  [13, { ask: "cut-shape" }, { text: "square" }],
  [14, { ask: "cut-shape" }, { text: "regular hexagon" }],
  [15, { ask: "cut-sides" }, { number: 5 }],
  [16, { ask: "cut-angle", at: "K" }, { number: 60 }],
];

test("every scene of the gallery proves the answer of its question, reading every fact", () => {
  assert.equal(asked.length, gallery.length);
  for (const [i, question, value] of asked) {
    const proof = prove("sections", gallery[i], question);
    assert.deepEqual(proof.proved && proof.answer, value, `scene ${i}`);
    assert.deepEqual(unread(sectionsSolver.facts(gallery[i]!), proof.reads), [], `scene ${i}`);
  }
});

test("the other asks count and name the same pictures", () => {
  assert.deepEqual(answer(gallery[0], { ask: "count", of: "faces", piece: "B" }), { number: 4 });
  assert.deepEqual(answer(gallery[0], { ask: "count", of: "corners", piece: "D" }), { number: 7 });
  assert.deepEqual(answer(gallery[0], { ask: "count", of: "edges", piece: "D" }), { number: 12 });
  assert.deepEqual(answer(gallery[1], { ask: "count", of: "corners", piece: "A" }), { number: 10 });
  assert.deepEqual(answer(gallery[2], { ask: "count", of: "faces", piece: "B" }), { number: 5 });
  assert.deepEqual(answer(gallery[3], { ask: "count", of: "faces" }), { number: 14 });
  assert.deepEqual(answer(gallery[4], { ask: "count", of: "corners" }), { number: 12 });
  assert.deepEqual(answer(gallery[5], { ask: "count", of: "faces", piece: "E" }), { number: 5 });
  assert.deepEqual(answer(gallery[5], { ask: "cut-shape" }), { text: "square" });
  assert.deepEqual(answer(gallery[10], { ask: "cut-shape" }), { text: "pentagon" });
  assert.deepEqual(answer(gallery[12], { ask: "cut-shape" }), { text: "isosceles triangle" });
  assert.deepEqual(answer(gallery[14], { ask: "cut-sides" }), { number: 6 });
});

test("full tasks of five options prove their keys under every order of the options", () => {
  const tasks: [number, SectionsQuestion, { number: number }[] | { text: string }[], number][] = [
    [
      0,
      { ask: "cut-shape" },
      texts("square", "rectangle", "equilateral triangle", "pentagon", "regular hexagon"),
      2,
    ],
    [1, { ask: "cut-sides" }, numbers(3, 4, 5, 6, 8), 3],
    [3, { ask: "count", of: "corners" }, numbers(8, 16, 20, 24, 32), 3],
    [4, { ask: "count", of: "edges" }, numbers(12, 18, 24, 30, 36), 2],
    [7, { ask: "count", of: "edges" }, numbers(12, 15, 18, 20, 24), 2],
    [8, { ask: "cut-shape" }, texts("circle", "ellipse", "rectangle", "square", "triangle"), 1],
    [
      11,
      { ask: "cut-shape" },
      texts("square", "rectangle", "isosceles trapezium", "rhombus", "pentagon"),
      2,
    ],
    [12, { ask: "count", of: "faces", piece: "B" }, numbers(3, 4, 5, 6, 7), 1],
  ];
  for (const [i, question, options, key] of tasks) {
    const task = { solver: "sections", scene: gallery[i], question, options, key };
    for (const turned of turns(task))
      assert.deepEqual(checkTask(turned), [], `scene ${i}: ${JSON.stringify(turned.options)}`);
  }
  // A count reads no size: the size of a solid is a fact the task does not need.
  assert.deepEqual(
    checkTask({
      solver: "sections",
      scene: { ...gallery[7]!, size: [3, 5] },
      question: { ask: "count", of: "edges" },
      options: numbers(12, 18, 24),
      key: 1,
    }),
    ["scene: size is a fact the solver did not read; the task does not need it"],
  );
});

test("a question the scene cannot answer is refused with its path", () => {
  const cases: [unknown, unknown, unknown, unknown[] | undefined, string[]][] = [
    [
      gallery[0],
      { ask: "volume" },
      undefined,
      undefined,
      ["question.ask: must be one of count, cut-sides, cut-shape, cut-angle"],
    ],
    [
      gallery[3],
      { ask: "count", of: "sides" },
      undefined,
      undefined,
      ["question.of: must be one of faces, edges, corners"],
    ],
    [
      gallery[3],
      { ask: "count", of: "faces" },
      { n: 1 },
      undefined,
      ["givens.n: not a member of the givens of this solver, which takes none"],
    ],
    [
      undefined,
      { ask: "cut-shape" },
      undefined,
      undefined,
      ["scene: cut-shape reads a scene of sections, and the task has none"],
    ],
    [
      gallery[8],
      { ask: "count", of: "faces" },
      undefined,
      undefined,
      ["shape: count counts what a solid with flat faces has, and a cylinder has a curved one"],
    ],
    [
      gallery[9],
      { ask: "cut-sides" },
      undefined,
      undefined,
      ["shape: cut-sides counts what a solid with flat faces has, and a cone has a curved one"],
    ],
    [
      gallery[3],
      { ask: "cut-sides" },
      undefined,
      undefined,
      ["cut: cut-sides reads the face a plane cuts, and the solid is not cut by one"],
    ],
    [
      gallery[7],
      { ask: "cut-shape" },
      undefined,
      undefined,
      ["cut: cut-shape reads the face a plane cuts, and the solid is not cut by one"],
    ],
    [
      gallery[3],
      { ask: "count", of: "faces", piece: "A" },
      undefined,
      undefined,
      ["question.piece: the solid is not cut in two; leave piece out"],
    ],
    [
      gallery[0],
      { ask: "count", of: "faces" },
      undefined,
      undefined,
      ['question.piece: the cut makes two pieces; name a corner of the one to count, as "B"'],
    ],
    [
      gallery[0],
      { ask: "count", of: "faces", piece: "Z" },
      undefined,
      undefined,
      ["question.piece: no corner is lettered Z"],
    ],
    [
      gallery[0],
      { ask: "count", of: "faces", piece: 1 },
      undefined,
      undefined,
      ["question.piece: no corner is lettered 1"],
    ],
    [
      gallery[0],
      { ask: "count", of: "faces", piece: "A" },
      undefined,
      undefined,
      ["question.piece: A is on the cut; name a corner off it"],
    ],
    [
      { kind: "sections", shape: "cube", cut: { level: "1/2" } },
      { ask: "count", of: "faces", piece: "A" },
      undefined,
      undefined,
      ["question.piece: no corner is lettered A"],
    ],
    [
      gallery[13],
      { ask: "cut-shape" },
      undefined,
      [...texts("square", "rectangle", "rhombus", "circle"), { number: 3 }],
      [
        'options[1]: a square is a rectangle too, so "rectangle" is true of the cut face as well; offer names of which one alone is true',
        'options[2]: a square is a rhombus too, so "rhombus" is true of the cut face as well; offer names of which one alone is true',
      ],
    ],
  ];
  for (const [scene, question, givens, options, problems] of cases)
    assert.deepEqual(refused(scene, question, givens, options), problems, JSON.stringify(question));
  assert.equal(sectionsSolver.solve(undefined, { ask: "cut-sides" }, {}).proved, false);
});

const cube = (more: object) =>
  ({ kind: "sections", shape: "cube", letters: true, ...more }) as SectionsScene;
const on = (label: string, a: string, b: string, at?: string) => ({
  label,
  on: [a, b],
  ...(at ? { at } : {}),
});

test("cut-angle tells the angle of the cut face at a corner of it", () => {
  const through = { cut: { through: ["A", "C", "F"] } };
  for (const at of ["A", "C", "F"])
    assert.deepEqual(answer(cube(through), { ask: "cut-angle", at }), { number: 60 });
  // Through six middles of edges, two of them named though the cut goes through three others.
  const six = cube({
    points: [on("M", "A", "B"), on("N", "B", "C"), on("K", "C", "G"), on("L", "E", "H")],
    cut: { through: ["M", "N", "K"] },
  });
  for (const at of ["M", "N", "K", "L"]) {
    const proof = prove("sections", six, { ask: "cut-angle", at });
    assert.deepEqual(proof.proved && proof.answer, { number: 120 }, at);
    assert.equal(proof.reads.includes("points[3]"), at === "L");
  }
  assert.deepEqual(answer(gallery[2], { ask: "cut-angle", at: "G" }), { number: 90 });
  // A cut that is told and not drawn is read as one that is, its two sides drawn as lines too.
  const hidden = cube({
    points: [on("M", "A", "B"), on("N", "B", "C"), on("K", "C", "G")],
    cut: { through: ["M", "N", "K"], hidden: true },
    lines: [
      ["M", "N"],
      ["K", "N"],
    ],
  });
  const proof = prove("sections", hidden, { ask: "cut-angle", at: "N" });
  assert.deepEqual(proof.proved && proof.answer, { number: 120 });
  assert.deepEqual(unread(sectionsSolver.facts(hidden), proof.reads), []);
  assert.deepEqual(answer(hidden, { ask: "cut-shape" }), { text: "regular hexagon" });
  // The size counts where the solid is no cube.
  const prism = {
    kind: "sections",
    shape: "prism",
    sides: 6,
    size: [3, 3],
    letters: true,
    lines: [
      ["A", "B"],
      ["A", "F"],
    ],
  };
  const corner = prove("sections", prism, { ask: "cut-angle", at: "A" });
  assert.deepEqual(corner.proved && corner.answer, { number: 120 });
  assert.deepEqual(corner.reads, ["shape", "sides", "size", "lines[0]", "lines[1]"]);
});

test("the angle of two lines is that of the triangle they close, for every two lines on a cube", () => {
  const at: Record<string, number[]> = {
    ...{ A: [0, 0, 0], B: [2, 0, 0], C: [2, 2, 0], D: [0, 2, 0] },
    ...{ E: [0, 0, 2], F: [2, 0, 2], G: [2, 2, 2], H: [0, 2, 2] },
  };
  const exact = [30, 45, 60, 90, 120, 135, 150];
  const names = Object.keys(at);
  const faced = (a: string, b: string) => at[a]!.some((v, k) => v === at[b]![k]);
  const found = new Set<number>();
  let refusals = 0;
  for (const p of ["A", "B", "F", "M"]) {
    const from = p === "M" ? [1, 0, 0] : at[p]!;
    const reach = names.filter(
      (a) => a !== p && (p === "M" ? at[a]![1] === 0 || at[a]![2] === 0 : faced(p, a)),
    );
    for (const a of reach)
      for (const b of reach) {
        if (a >= b) continue;
        const scene = cube({
          points: p === "M" ? [on("M", "A", "B")] : undefined,
          lines: [
            [p, a],
            [b, p],
          ],
        });
        if (p !== "M") delete (scene as { points?: unknown }).points;
        const [u, w] = [a, b].map((r) => at[r]!.map((v, k) => v - from[k]!));
        const dot = u!.reduce((sum, v, k) => sum + v * w![k]!, 0);
        const turn = (Math.acos(dot / Math.hypot(...u!) / Math.hypot(...w!)) * 180) / Math.PI;
        const want = exact.find((v) => Math.abs(v - turn) < 1e-6);
        const ask = { ask: "cut-angle", at: p };
        if (want === undefined) {
          refusals++;
          assert.match(refused(scene, ask)[0]!, /^question\.at: the angle at . is about /);
        } else {
          found.add(want);
          assert.deepEqual(answer(scene, ask), { number: want }, `${p} ${a} ${b}`);
        }
      }
  }
  assert.ok(refusals > 0);
  assert.deepEqual(
    [...found].sort((a, b) => a - b),
    [45, 60, 90],
  );
});

test("an angle is told by the squares of three lengths, blunt ones too", () => {
  const at = (x: number, y: number): V => [rat(x), rat(y), rat(0)];
  const told = (grid: Grid, a: V, b: V) => angleAt(grid, at(0, 0), a, b).exact;
  const sixty: [V, number][] = [
    [at(1, 1), 30],
    [at(0, 2), 60],
    [at(-1, 2), 90],
    [at(-1, 1), 120],
    [at(-2, 1), 150],
  ];
  for (const [b, angle] of sixty) assert.equal(told("sixty", at(3, 0), b), angle);
  assert.equal(told("square", at(3, 0), at(2, 2)), 45);
  assert.equal(told("square", at(3, 0), at(-2, 2)), 135);
  assert.equal(told("square", at(3, 0), at(-2, 0)), undefined);
  assert.equal(told("square", at(3, 0), at(1, 2)), undefined);
  const box = {
    kind: "sections",
    shape: "cuboid",
    size: [4, 3, 2],
    letters: true,
    points: [on("M", "A", "B")],
  };
  const lines = (a: string, b: string) => ({
    ...box,
    lines: [
      ["M", a],
      ["M", b],
    ],
  });
  assert.deepEqual(answer(lines("B", "E"), { ask: "cut-angle", at: "M" }), { number: 135 });
  assert.deepEqual(answer(lines("F", "E"), { ask: "cut-angle", at: "M" }), { number: 90 });
});

test("cut-angle refuses a corner it cannot read and an angle it does not name", () => {
  const ask = (at?: unknown) => ({ ask: "cut-angle", at });
  const points = [on("M", "A", "B"), on("N", "B", "C")];
  assert.deepEqual(refused(cube({ points, cut: { through: ["M", "N", "H"] } }), ask("H")), [
    "question.at: the angle at H is about 72.1 degrees; cut-angle answers 30, 45, 60, 90, 120, 135 or 150 alone",
  ]);
  const flat = cube({ points, cut: { through: ["A", "C", "F"] } });
  assert.deepEqual(refused(flat, ask("M")), [
    "question.at: M is no corner of the cut face; name one that is",
  ]);
  assert.deepEqual(refused(flat, ask("Z")), ["question.at: no corner or point is lettered Z"]);
  assert.deepEqual(refused(flat, ask()), ["question.at: no corner or point is lettered undefined"]);
  assert.deepEqual(refused({ kind: "sections", shape: "cube", cut: { level: "1/2" } }, ask("A")), [
    "question.at: no corner or point is lettered A",
  ]);
  assert.deepEqual(refused(cube({ lines: [["A", "F"]] }), ask("A")), [
    "question.at: cut-angle reads a cut, or two lines that meet at A, and the lines that end there are 1",
  ]);
  assert.deepEqual(refused(gallery[9], ask("A")), [
    "shape: cut-angle reads a corner by its letter, and a cone has none",
  ]);
  // Two lines along one edge make no angle.
  const along = cube({
    points: [on("M", "A", "B")],
    lines: [
      ["M", "A"],
      ["M", "B"],
    ],
  });
  assert.match(refused(along, ask("M"))[0]!, /is about 180\.0 degrees/);
});

test("a line off the cut is a fact that no question reads", () => {
  const options = numbers(3, 4, 5);
  const gate = (more: object, question: SectionsQuestion, key: number) =>
    checkTask({ solver: "sections", scene: cube(more), question, options, key });
  const cut = { through: ["A", "C", "F"] };
  assert.deepEqual(gate({ cut, lines: [["A", "C"]] }, { ask: "cut-sides" }, 0), []);
  assert.deepEqual(gate({ cut, lines: [["A", "H"]] }, { ask: "cut-sides" }, 0), [
    "scene: lines[0] is a fact the solver did not read; the task does not need it",
  ]);
});
