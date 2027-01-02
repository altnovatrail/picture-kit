import assert from "node:assert/strict";
import { test } from "node:test";
import type { AnglesScene } from "../src/kinds/angles.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { type MirrorQuestion, mirrorSolver } from "../src/solve/mirror.ts";
import type { Value } from "../src/solve/proof.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("angles") as AnglesScene[];
const [posts, table] = gallery.slice(24, 26) as [AnglesScene, AnglesScene];
/** A figure on squared paper of its points, and no more unless given. */
const paper = (points: object, more: object = {}) => ({
  kind: "angles",
  grid: true,
  points,
  ...more,
});
const gate = paper(
  { H: [1, 6], A: [4, 6], B: [1, 3], T: [6, 1] },
  {
    lines: [
      ["H", "A"],
      ["H", "B"],
      ["A", "T"],
    ],
    angles: [{ at: ["A", "H", "B"], right: true }],
  },
);
const post = paper({ P: [10, 8], W: [10, 5], N: [7, 8], A: [10, 0], B: [1, 0] });
/** The square of side 12 with its diagonal, and a point on its right side. */
const square = paper({ A: [0, 0], B: [12, 0], C: [12, 12], E: [12, 7] }, { lines: [["A", "C"]] });

const ask = (scene: unknown, question: unknown, givens?: unknown) =>
  prove("mirror", scene, question, givens);
const answer = (scene: unknown, question: unknown, givens?: unknown): Value => {
  const proof = ask(scene, question, givens);
  assert.ok(proof.proved, `${JSON.stringify(question)}: ${JSON.stringify(proof)}`);
  return proof.answer;
};
const refused = (scene: unknown, question: unknown, givens?: unknown): string[] => {
  try {
    prove("mirror", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail(`${JSON.stringify(question)} was not refused`);
};
const refuses = (scene: unknown, question: unknown, givens: unknown, problem: string) => {
  const found = refused(scene, question, givens);
  assert.ok(
    found.some((p) => p.startsWith(problem)),
    `expected "${problem}", got ${JSON.stringify(found)}`,
  );
};
/** tried is the answer of a question, or undefined where it is refused. */
const tried = (scene: unknown, question: unknown, givens?: unknown): Value | undefined => {
  try {
    const proof = ask(scene, question, givens);
    return proof.proved ? proof.answer : undefined;
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return undefined;
  }
};
/** some gives a spread of numbers from 0 to less than n, the same each run. */
let seed = 7;
const some = (n: number) => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return Math.floor((seed / 2147483648) * n);
};
const spot = (): [number, number] => [some(17), some(13)];

test("the examples: the gate, the post, the image, the way that touches, the ball", () => {
  const same = { ask: "same-far", from: "T", was: "A", now: "B" };
  assert.deepEqual(answer(gate, { ...same, want: "reaches" }), { truth: true });
  assert.deepEqual(answer(gate, { ...same, want: "same" }), { truth: true });
  const farther = structuredClone(gate) as { points: Record<string, number[]> };
  farther.points.T = [7, 1];
  assert.deepEqual(answer(farther, { ...same, want: "reaches" }), { truth: false });
  assert.deepEqual(answer(farther, { ...same, want: "same" }), { truth: false });
  const back = { ...same, was: "B", now: "A" };
  assert.deepEqual(answer(farther, { ...back, want: "reaches" }), { truth: true });
  assert.deepEqual(answer(farther, { ...back, want: "same" }), { truth: false });
  const where = { ask: "same-far", want: "where", was: "W", now: "N", on: ["A", "B"] };
  assert.deepEqual(answer(post, where), { number: 8 });
  assert.deepEqual(answer(posts, { ask: "image", of: "P", over: ["A", "B"] }), { text: "C" });
  const touch = { ask: "shortest-touch", start: "B", end: "E", over: ["A", "C"] };
  assert.deepEqual(answer(square, touch), { number: 13 });
  const ball = { ask: "ball", start: "A" };
  assert.deepEqual(answer(table, { ...ball, want: "hits" }), { number: 9 });
  assert.deepEqual(answer(table, { ...ball, want: "squares" }), { number: 28 });
  assert.deepEqual(answer(table, { ...ball, want: "corner" }), { text: "D" });
  const given = { table: [8, 6] };
  assert.deepEqual(answer(undefined, { ask: "ball", want: "hits" }, given), { number: 5 });
  assert.deepEqual(answer(undefined, { ask: "ball", want: "squares" }, given), { number: 24 });
});

test("the gate holds the keys, and refuses a picture that asks or shows another thing", () => {
  const image = {
    solver: "mirror",
    scene: posts,
    question: { ask: "image", of: "P", over: ["A", "B"] },
    options: ["C", "D", "E", "F", "G"].map((text) => ({ text })),
    key: 0,
  };
  for (const t of turns(image)) assert.deepEqual(checkTask(t), []);
  const reaches = {
    solver: "mirror",
    scene: gate,
    question: { ask: "same-far", from: "T", was: "A", now: "B", want: "reaches" },
    options: [{ truth: true }, { truth: false }],
    key: 0,
  };
  assert.deepEqual(checkTask(reaches), []);
  const asks = { ...gate, angles: [{ at: ["A", "H", "B"], label: "?" }] };
  assert.deepEqual(checkTask({ ...reaches, scene: asks }), [
    "scene: angles[0] is a fact the solver did not read; the task does not need it",
  ]);
  const ball = {
    solver: "mirror",
    scene: table,
    question: { ask: "ball", start: "A", want: "corner" },
    options: ["D", "A", "B", "C"].map((text) => ({ text })),
    key: 0,
  };
  for (const t of turns(ball)) assert.deepEqual(checkTask(t), []);
  const crowded = { ...table, points: { ...table.points, E: [4, 3] }, lines: [["A", "E"]] };
  assert.deepEqual(checkTask({ ...ball, scene: crowded }), [
    "scene: points.E is a fact the solver did not read; the task does not need it",
    "scene: lines[0] is a fact the solver did not read; the task does not need it",
  ]);
});

/** rolled lets a ball roll square by square until it comes to a corner. */
function rolled(across: number, down: number, from: [number, number]) {
  let [x, y] = from;
  let [dx, dy] = [x === 0 ? 1 : -1, y === 0 ? 1 : -1];
  const crossed: string[] = [];
  for (let hits = 0; ; ) {
    crossed.push(`${Math.min(x, x + dx)},${Math.min(y, y + dy)}`);
    [x, y] = [x + dx, y + dy];
    const [side, end] = [x === 0 || x === across, y === 0 || y === down];
    if (side && end) return { hits, crossed, at: [x, y] };
    if (side) dx = -dx;
    if (end) dy = -dy;
    if (side || end) hits++;
  }
}

test("the ball is the one that rolls square by square, and crosses no square twice", () => {
  const of = (want: string) => ({ ask: "ball", want });
  for (let a = 2; a <= 24; a++)
    for (let b = 2; b <= 24; b++) {
      const way = rolled(a, b, [0, 0]);
      const given = { table: [a, b] };
      assert.equal(new Set(way.crossed).size, way.crossed.length);
      assert.deepEqual(answer(undefined, of("hits"), given), { number: way.hits }, `${a} by ${b}`);
      assert.deepEqual(answer(undefined, of("squares"), given), { number: way.crossed.length });
    }
  for (let a = 2; a <= 16; a += 1)
    for (let b = 2; b <= 12; b += 1) {
      const at: Record<string, [number, number]> = { A: [0, 0], B: [a, 0], C: [a, b], D: [0, b] };
      // The corners going round either way, and from any of them.
      const shapes = [{ corners: a % 2 === 0 ? ["A", "B", "C", "D"] : ["B", "A", "D", "C"] }];
      for (const [start, from] of Object.entries(at)) {
        const end = rolled(a, b, from).at;
        const [letter] = Object.entries(at).find(([, p]) => p[0] === end[0] && p[1] === end[1])!;
        const scene = paper(at, { shapes });
        const proof = mirrorSolver.solve(
          scene as AnglesScene,
          { ask: "ball", want: "corner", start },
          undefined,
        );
        assert.deepEqual(proof.proved && proof.answer, { text: letter }, `${a} by ${b}`);
      }
    }
});

test("an image, a far point and a way that touches are those a search finds", () => {
  const far = (p: readonly number[], q: readonly number[]) =>
    Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!);
  const found = { image: 0, where: 0, touch: 0 };
  for (let k = 0; k < 4000; k++) {
    let [a, b, p, q] = [spot(), spot(), spot(), spot()];
    if (k % 4 === 0) {
      // A line that slants by 45°, and the image in it, which chance seldom finds.
      b = [a[0] + 4, a[1] + 4];
      q = [a[0] + p[1] - a[1], a[1] + p[0] - a[0]];
      if (Math.min(...q) < 0 || Math.max(b[0], q[0]) > 16 || Math.max(b[1], q[1]) > 12) continue;
    }
    const points = { A: a, B: b, P: p, Q: q };
    if (new Set(Object.values(points).map(String)).size < 4) continue;
    const scene = paper(points);
    // An image is as far from both points of the line as its point.
    const image = tried(scene, { ask: "image", of: "P", over: ["A", "B"] });
    const mirrors = Math.abs(far(a, p) - far(a, q)) + Math.abs(far(b, p) - far(b, q)) < 1e-9;
    assert.deepEqual(image, mirrors ? { text: "Q" } : undefined, JSON.stringify(points));
    if (mirrors) found.image++;
    const on = (t: number) => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])] as const;
    const where = tried(scene, {
      ask: "same-far",
      want: "where",
      was: "P",
      now: "Q",
      on: ["A", "B"],
    });
    if (where && "number" in where) {
      found.where++;
      const ways = [where.number, -where.number].map((v) => on(v / far(a, b)));
      assert.ok(
        ways.some((v) => Math.abs(far(v, p) - far(v, q)) < 1e-9),
        JSON.stringify(points),
      );
    }
    const touch = tried(scene, { ask: "shortest-touch", start: "P", end: "Q", over: ["A", "B"] });
    if (touch && "number" in touch) {
      found.touch++;
      // The way is the shortest of those over ten thousand points of the segment.
      let least = Number.POSITIVE_INFINITY;
      for (let i = 0; i <= 10_000; i++)
        least = Math.min(least, far(p, on(i / 10_000)) + far(on(i / 10_000), q));
      assert.ok(Math.abs(least - touch.number) < 1e-4, `${JSON.stringify(points)}: ${least}`);
    }
  }
  assert.ok(Math.min(...Object.values(found)) > 10, JSON.stringify(found));
});

test("a point of the line that is not whole, every point or none is refused, and a way off the segment", () => {
  const where = { ask: "same-far", want: "where", was: "P", now: "Q", on: ["A", "B"] };
  const line = { A: [0, 5], B: [10, 5] };
  refuses(
    paper({ ...line, P: [3, 2], Q: [3, 8] }),
    where,
    undefined,
    "question.ask: every point of the line AB is equally far from P and Q",
  );
  refuses(
    paper({ ...line, P: [3, 2], Q: [3, 9] }),
    where,
    undefined,
    "question.ask: no point of the line AB is equally far from P and Q",
  );
  refuses(
    paper({ ...line, P: [3, 2], Q: [4, 2] }),
    where,
    undefined,
    "question.ask: the point of AB equally far from P and Q lies no whole number of squares from A",
  );
  const touch = { ask: "shortest-touch", start: "P", end: "Q", over: ["A", "B"] };
  const way = (P: number[], Q: number[], over = line) =>
    refused(paper({ ...over, P, Q }), touch).join();
  const side = "question.ask: P and Q must lie on one side of the line AB, both off it";
  assert.equal(way([1, 2], [5, 6]), side);
  assert.equal(way([1, 2], [5, 5]), side);
  assert.equal(
    way([1, 2], [5, 4]),
    "question.ask: the shortest way is no whole number of squares long",
  );
  // From 3 above to 3 above, 8 farther on: the way touches halfway, at 4, so a segment that ends there is touched, one that ends at 3 is not.
  const short = (end: number) => ({ A: [0, 5], B: [end, 5] });
  const points = { P: [0, 2], Q: [8, 2] };
  assert.deepEqual(tried(paper({ ...short(4), ...points }), touch), { number: 10 });
  const off = "question.ask: the shortest way by the line AB touches it off the segment";
  assert.equal(way([0, 2], [8, 2], short(3)), off);
  assert.equal(way([0, 2], [8, 2], { A: [5, 5], B: [10, 5] }), off);
});

test("an image where no letter stands is not proved, and a point of the line has none", () => {
  const proof = ask(posts, { ask: "image", of: "G", over: ["A", "B"] });
  assert.ok(!proof.proved);
  assert.deepEqual(proof.candidates, []);
  assert.equal(proof.why, "no lettered point stands at the mirror image of G");
  refuses(
    posts,
    { ask: "image", of: "E", over: ["A", "B"] },
    undefined,
    "question.of: E lies on the line AB itself",
  );
});

test("each wrong question, givens or scene is refused with its path", () => {
  const same = { ask: "same-far", from: "T", was: "A", now: "B", want: "same" };
  const ball = { ask: "ball", start: "A", want: "hits" };
  const slanted = paper(
    { A: [3, 0], B: [6, 3], C: [3, 6], D: [0, 3] },
    { shapes: [{ corners: ["A", "B", "C", "D"] }] },
  );
  const cases: [unknown, unknown, unknown, string][] = [
    [gate, { ask: "far" }, undefined, "question.ask: must be one of"],
    [gallery[0], same, undefined, "scene.grid: the solver mirror reads a figure on squared paper"],
    [
      undefined,
      same,
      undefined,
      "scene: same-far reads a figure of angles on squared paper, and the task has none",
    ],
    [gate, same, { table: [3, 4] }, "givens.table: not a member"],
    [gate, { ...same, want: "near" }, undefined, "question.want: must be one of"],
    [gate, { ...same, from: "Z" }, undefined, "question.from: must name a lettered point"],
    [gate, { ...same, from: "A" }, undefined, "question.from: A is question.was already"],
    [gate, { ...same, on: ["A", "B"] }, undefined, "question.on: same takes from in place of it"],
    [
      gate,
      { ...same, want: "where", on: ["T", "T"] },
      undefined,
      "question.from: where takes on in place of it",
    ],
    [
      gate,
      { ...same, want: "where", on: ["T", "T"] },
      undefined,
      "question.on: must name two different points",
    ],
    [posts, { ask: "image", of: "P" }, undefined, "question.over: must be a list"],
    [posts, { ask: "image", of: "P", over: ["A", "x"] }, undefined, "question.over[1]: must name"],
    [gate, ball, undefined, "shapes: ball needs one shape, a rectangle along the lines"],
    [slanted, ball, undefined, "shapes: ball needs one shape, a rectangle along the lines"],
    [
      paper(
        { a: [0, 0], B: [4, 0], C: [4, 3], D: [0, 3] },
        { shapes: [{ corners: ["a", "B", "C", "D"] }] },
      ),
      ball,
      undefined,
      "shapes[0]: every corner of the table needs a letter",
    ],
    [
      paper(
        { A: [0, 0], B: [4, 0], C: [4, 1], D: [0, 1] },
        { shapes: [{ corners: ["A", "B", "C", "D"] }] },
      ),
      ball,
      undefined,
      "shapes[0]: the table must be at least 2 squares across and down",
    ],
    [table, { ...ball, start: "E" }, undefined, "question.start: must be the letter of a corner"],
    [
      table,
      ball,
      { table: [7, 4] },
      "givens.table: not a member of the givens of ball with a scene",
    ],
    [undefined, ball, { table: [7, 4] }, "question.start: a table with no scene has no letters"],
    [
      undefined,
      { ask: "ball", want: "corner" },
      { table: [7, 4] },
      "question.want: corner names a corner by its letter, which needs a scene",
    ],
    [undefined, { ask: "ball", want: "hits" }, undefined, "givens.table: must be [across, down]"],
    [
      undefined,
      { ask: "ball", want: "hits" },
      { table: [1, 4] },
      "givens.table[0]: must be from 2",
    ],
  ];
  for (const [scene, question, givens, problem] of cases) refuses(scene, question, givens, problem);
  const none = mirrorSolver.solve(undefined, same as MirrorQuestion, undefined);
  assert.equal(none.proved, false);
});
