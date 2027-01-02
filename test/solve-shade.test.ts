import assert from "node:assert/strict";
import { test } from "node:test";
import { shade } from "../src/kinds/shade.ts";
import type { ShadeScene } from "../src/kinds/shade-parts.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { type Option, unread, type Value } from "../src/solve/proof.ts";
import { shadeSolver } from "../src/solve/shade.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("shade") as ShadeScene[];
const numbers = (...ns: number[]): Value[] => ns.map((number) => ({ number }));
const texts = (...ts: string[]): Value[] => ts.map((text) => ({ text }));
const undecided: Option = { undecided: true };

const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("shade", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail(`${JSON.stringify(question)} was not refused`);
};
const refuses = (scene: unknown, question: unknown, problem: string, givens?: unknown) => {
  const found = refused(scene, question, givens);
  assert.ok(
    found.some((p) => p.startsWith(problem)),
    `expected "${problem}", got ${JSON.stringify(found)}`,
  );
};
const answer = (scene: unknown, question: object, givens?: object) => {
  const proof = prove("shade", scene, question, givens);
  assert.ok(proof.proved, JSON.stringify(question));
  return proof.answer;
};

/** The task each gallery scene is drawn for: its question, givens, key and wrong options. */
const tasks: [number, object, object | undefined, Option, Option[]][] = [
  [0, { ask: "area" }, undefined, { number: 32 }, numbers(64, 16, 24, 48)],
  [1, { ask: "fraction" }, undefined, { text: "1/2" }, texts("1/4", "1/3", "2/3", "3/4")],
  [2, { ask: "fraction" }, undefined, { text: "1/2" }, texts("1/4", "1/3", "2/3", "3/4")],
  [3, { ask: "area" }, undefined, { number: 81 }, numbers(96, 15, 76, 86)],
  [4, { ask: "area" }, undefined, { number: 30 }, numbers(60, 18, 21, 9)],
  [5, { ask: "fraction" }, undefined, { text: "1/6" }, texts("1/3", "1/9", "2/9", "1/4")],
  [
    6,
    { ask: "compare", of: ["gray", "white"] },
    undefined,
    { text: "the same" },
    [...texts("grey", "white"), undecided],
  ],
  [7, { ask: "area" }, undefined, { number: 25 }, numbers(50, 12.5, 75, 20)],
  [8, { ask: "fraction" }, undefined, { text: "2/3" }, texts("1/3", "1/2", "3/4", "5/6")],
  [9, { ask: "area" }, undefined, { text: "4π" }, texts("16π", "2π", "8π", "16 - 4π")],
  [10, { ask: "fraction" }, undefined, { text: "1/2" }, texts("1/3", "2/3", "1/6", "3/4")],
  [11, { ask: "fraction" }, undefined, { text: "1/4" }, texts("1/2", "1/8", "1/3", "3/8")],
  [
    12,
    { ask: "area" },
    undefined,
    { text: "100 - 25π" },
    texts("25π", "100 - 10π", "100 - 20π", "50 - 25π"),
  ],
  [
    13,
    { ask: "area" },
    undefined,
    { text: "32π - 64" },
    texts("16π - 32", "64 - 16π", "32π", "64π - 128"),
  ],
  [14, { ask: "area" }, undefined, { text: "36π - 72" }, texts("36π - 36", "36π", "72", "12π")],
  [15, { ask: "shaded" }, { pi: 3.14 }, { number: 6.88 }, numbers(25.12, 12.56, 3.44, 19.44)],
  [16, { ask: "perimeter" }, { pi: "22/7" }, { number: 25 }, numbers(14, 11, 38.5, 36)],
  [17, { ask: "area" }, undefined, { text: "9√3/4" }, texts("9√3", "9√3/2", "3√3", "9/4")],
  [18, { ask: "fraction" }, undefined, { text: "1/6" }, texts("1/3", "1/4", "1/5", "1/2")],
  [
    19,
    { ask: "fraction" },
    undefined,
    { text: "1 - π/4" },
    texts("π/4", "1/4", "1 - π/8", "1 - π/2"),
  ],
  [20, { ask: "length" }, undefined, { number: 5 }, numbers(4, 3, 7, 6)],
  [
    21,
    { ask: "compare", of: ["red", "blue"] },
    undefined,
    { text: "red" },
    texts("blue", "the same"),
  ],
  [
    22,
    { ask: "compare", of: ["yellow", "green"] },
    undefined,
    { text: "green" },
    texts("yellow", "the same"),
  ],
  [
    23,
    { ask: "compare", of: ["orange", "purple"] },
    undefined,
    { text: "orange" },
    texts("purple", "the same"),
  ],
  [
    24,
    { ask: "compare", of: ["yellow", "green"] },
    undefined,
    { text: "the same" },
    [...texts("yellow", "green"), undecided],
  ],
  [25, { ask: "area" }, undefined, { number: 24 }, numbers(28, 20, 48, 34)],
  [26, { ask: "area" }, undefined, { number: 60 }, numbers(30, 45.87, 74.13, 120)],
  [
    27,
    { ask: "larger-by", a: "green", b: "white" },
    { pi: 3.14 },
    { number: 37 },
    numbers(41.5, 78.5, 80.75, 157),
  ],
  [28, { ask: "shaded" }, undefined, { number: 24 }, numbers(48, 12, 25, 39.25)],
  [
    29,
    { ask: "rolls", wheel: "P", round: ["O"], want: "turns" },
    undefined,
    { number: 6 },
    numbers(1, 7, 8, 12),
  ],
  [
    30,
    { ask: "rope-area", round: ["K", "L", "M", "N"], at: "G" },
    { rope: 10, pi: 3.14 },
    { number: 213.52 },
    numbers(157, 185.26, 270.04, 314),
  ],
  [31, { ask: "shaded" }, undefined, { number: 52 }, numbers(100, 16, 48, 40)],
  [32, { ask: "area" }, undefined, { number: 30 }, numbers(60, 20, 24, 36)],
  [33, { ask: "area" }, undefined, { number: 32 }, numbers(28, 30, 36, 48)],
  [
    34,
    { ask: "compare", of: ["green", "orange"] },
    undefined,
    { text: "the same" },
    [...texts("green", "orange"), undecided],
  ],
  [35, { ask: "area" }, undefined, { number: 36 }, numbers(9, 27, 54, 72)],
  [36, { ask: "area" }, undefined, { number: 90 }, numbers(18, 24, 84, 96)],
  [37, { ask: "length" }, undefined, { number: 13 }, numbers(5, 12, 14, 17)],
  [38, { ask: "fraction" }, undefined, { text: "1/4" }, texts("1/2", "1/3", "1/9", "3/4")],
  [39, { ask: "area" }, undefined, { number: 91 }, numbers(70, 97, 49, 100)],
  [40, { ask: "fraction" }, undefined, { text: "1/2" }, texts("1/4", "1/3", "5/8", "3/4")],
  [41, { ask: "length", of: ["A", "C"] }, undefined, { number: 15 }, numbers(13, 17, 21, 12)],
];

/** said is how the words would give the key away: a colour compared is named in them anyway. */
const said = (key: Option, question: object) =>
  "ask" in question && question.ask === "compare"
    ? "covers more"
    : "number" in key
      ? String(key.number)
      : "text" in key
        ? key.text
        : "";
const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

test("the task of every gallery scene is proved, reading every fact, its words never give the key, and its key holds among the options in every order", () => {
  assert.equal(tasks.length, gallery.length);
  for (const [n, question, givens, key, others] of tasks) {
    const options = [key, ...others];
    const proof = prove("shade", gallery[n], question, givens, { options });
    assert.deepEqual(proof.proved && proof.answer, key, `scene ${n}`);
    assert.deepEqual(unread(shadeSolver.facts(gallery[n]!), proof.reads), [], `scene ${n}`);
    const words = shade.describe(gallery[n]!);
    assert.doesNotMatch(
      words,
      new RegExp(`(^|[^\\d/.])${escaped(said(key, question))}($|[^\\d/.])`),
      `scene ${n}`,
    );
    const task = { solver: "shade", scene: gallery[n], question, givens, options, key: 0 };
    for (const t of turns(task)) assert.deepEqual(checkTask(t), [], `scene ${n}`);
  }
});

const square = (more: object = {}) => ({
  kind: "shade",
  frame: { square: 8 },
  lengths: [{ from: "A", to: "B", label: 8 }],
  ...more,
});
const named = square({
  points: [{ name: "P", on: ["A", "B"], at: "3/4" }],
  regions: [
    { path: ["A", "P", "D"], label: "R" },
    { path: ["P", "B", "C", "D"], color: "white", label: "S" },
  ],
});

test("every ask answers from the exact figure, π kept or taken as the givens say", () => {
  assert.deepEqual(answer(named, { ask: "area", of: "R" }), { number: 24 });
  assert.deepEqual(answer(named, { ask: "area", of: 1 }), { number: 40 });
  assert.deepEqual(answer(named, { ask: "fraction", of: "R" }), { text: "3/8" });
  assert.deepEqual(answer(named, { ask: "fraction", color: "white" }), { text: "5/8" });
  assert.deepEqual(answer(named, { ask: "fraction" }), { text: "3/8" });
  assert.deepEqual(answer(named, { ask: "shaded" }), { number: 24 });
  assert.deepEqual(answer(named, { ask: "shaded", color: "white" }), { number: 40 });
  assert.deepEqual(answer(named, { ask: "compare", of: ["gray", "white"] }), { text: "white" });
  assert.deepEqual(answer(named, { ask: "compare", of: ["white", "gray"] }), { text: "white" });
  assert.deepEqual(answer(gallery[0], { ask: "area" }, { pi: 3.14 }), { number: 32 });
  assert.deepEqual(answer(gallery[9], { ask: "area" }, { pi: 3 }), { number: 12 });
  assert.deepEqual(answer(gallery[9], { ask: "area" }, { pi: 3.14 }), { number: 12.56 });
  const third = square({
    frame: { square: 1 },
    lengths: [{ from: "A", to: "B", label: 1 }],
    points: [
      { name: "P", on: ["A", "D"], at: "1/3" },
      { name: "Q", on: ["B", "C"], at: "1/3" },
    ],
    regions: [{ path: ["A", "B", "Q", "P"] }],
  });
  assert.deepEqual(
    answer(third, { ask: "area" }),
    { text: "1/3" },
    "a fraction that is no decimal stays a fraction",
  );
  assert.deepEqual(answer(third, { ask: "area" }, { pi: 3 }), { text: "1/3" });
});

test("a perimeter adds every side and arc, holes too", () => {
  assert.deepEqual(answer(named, { ask: "perimeter", of: "R" }), { number: 24 });
  assert.deepEqual(answer(named, { ask: "perimeter", of: "S" }), { number: 28 });
  assert.deepEqual(answer(gallery[16], { ask: "perimeter" }), { text: "14 + 7π/2" });
  assert.deepEqual(answer(gallery[13], { ask: "perimeter" }), { text: "8π" });
  assert.deepEqual(answer(gallery[14], { ask: "perimeter" }), { text: "24√2 + 12π" });
});

test("a question the scene does not fit is refused, saying why", () => {
  refuses(undefined, { ask: "area" }, "scene: area reads a scene of shade, a shaded figure");
  refuses(gallery[0], { ask: "volume" }, "question.ask: must be one of");
  refuses(gallery[0], { ask: "area", color: "gray" }, "question.color: not a member");
  refuses(gallery[0], { ask: "area" }, "givens: must be an object", 3);
  refuses(gallery[0], { ask: "area" }, 'givens.pi: must be 3, 3.14 or "22/7"', { pi: 3.1 });
  refuses(gallery[1], { ask: "fraction" }, "givens.pi: not a member of the givens of fraction", {
    pi: 3,
  });
  refuses(
    gallery[1],
    { ask: "area" },
    "lengths: the picture shows no length or area to fix its size, so area has no answer",
  );
  refuses(gallery[6], { ask: "area" }, "question.of: the figure has several regions");
  refuses(gallery[6], { ask: "area", of: 5 }, "question.of:");
  refuses(named, { ask: "area", of: "T" }, "question.of:");
  refuses(gallery[0], { ask: "length" }, 'lengths: no length is marked "?"');
  refuses(gallery[6], { ask: "compare", of: "gray" }, "question.of: must name two colours");
  refuses(
    gallery[6],
    { ask: "compare", of: ["gray", "gray"] },
    "question.of: must name two colours",
  );
  refuses(
    gallery[6],
    { ask: "compare", of: ["gray", "blue"] },
    "question.of[1]: no region is blue",
  );
  refuses(
    gallery[6],
    { ask: "compare", of: ["teal", "gray"] },
    "question.of[0]: no region is teal",
  );
  refuses(gallery[6], { ask: "fraction", color: "teal" }, "question.color: must be one of");
  refuses(gallery[6], { ask: "fraction", color: "blue" }, "question.color: no region is blue");
  refuses(
    named,
    { ask: "fraction", of: "R", color: "gray" },
    "question.color: of names the region already",
  );
  refuses(
    square({ regions: [{ path: ["A", "B", "C"], color: "white" }] }),
    { ask: "shaded" },
    "regions: none is shaded",
  );
  refuses(
    gallery[17],
    { ask: "area" },
    "givens.pi: the answer 9√3/4 holds √3, which π alone cannot make a number",
    { pi: 3 },
  );
  refuses(
    gallery[9],
    { ask: "area" },
    "givens.pi: with π as 22/7 the answer comes to 88/7, no decimal; take π as 3.14",
    { pi: "22/7" },
  );
  const round = {
    kind: "shade",
    frame: { hexagon: 2 },
    points: [{ name: "P", around: "O", radius: 1, angle: 0 }],
    regions: [{ path: ["P", { arc: "O", to: "P", way: "clockwise" }] }],
  };
  refuses(
    round,
    { ask: "fraction" },
    "question.ask: the fraction is no number, root and π added up",
  );
  const slant = square({
    points: [{ name: "P", on: ["A", "B"], at: "1/4" }],
    regions: [{ path: ["P", "C", "D"] }],
  });
  refuses(slant, { ask: "perimeter" }, "regions[0]: a side of it is no whole number");
  assert.equal(shadeSolver.solve(undefined, { ask: "area" }, undefined).proved, false);
  assert.equal(shadeSolver.solve(gallery[1], { ask: "area" }, undefined).proved, false);
});

test("the facts are the frame and every point, curve, region and length", () => {
  assert.deepEqual(shadeSolver.facts(gallery[0]!), [
    "frame",
    "curves[0]",
    "regions[0]",
    "lengths[0]",
  ]);
  assert.deepEqual(shadeSolver.facts(gallery[2]!), [
    "frame",
    "points[0]",
    "points[1]",
    "points[2]",
    "points[3]",
    "regions[0]",
  ]);
});

test("the facts leave out what the picture shows no number of: a coordinate, a radius, the side asked", () => {
  const scene = {
    kind: "shade",
    frame: { rectangle: [20, 12] },
    points: [
      { name: "P", xy: [5, 12] },
      { name: "Q", around: "P", radius: 4, angle: 90 },
      { name: "R", on: ["A", "B"], at: "7/20" },
      { name: "S", xy: [1, 1] },
    ],
    curves: [{ line: ["P", "Q"] }, { line: ["Q", "R"] }],
    regions: [{ path: ["A", "B", "C"] }],
    lengths: [{ from: "B", to: "C", label: 12 }],
    letters: ["P", "Q", "R"],
  } as ShadeScene;
  const shared = ["curves[0]", "curves[1]", "regions[0]", "lengths[0]"];
  assert.deepEqual(shadeSolver.facts(scene), [
    "frame",
    "points[0].name",
    ...["name", "around", "angle"].map((member) => `points[1].${member}`),
    ...["name", "on"].map((member) => `points[2].${member}`),
    ...shared,
  ]);
  const asked = { ...scene, lengths: [{ from: "B", to: "C", label: "?" }] } as ShadeScene;
  assert.deepEqual(shadeSolver.facts(asked).slice(0, 3), [
    "frame.rectangle[0]",
    "points[0].name",
    "points[1].name",
  ]);
  const sheet = { ...scene, sheet: true, points: [...scene.points!.slice(0, 2)] } as ShadeScene;
  sheet.regions = [{ path: ["P", "Q", "O"] }];
  sheet.curves = [{ line: ["P", "Q"] }];
  sheet.lengths = [{ from: "P", to: "Q", label: 4 }];
  assert.ok(!shadeSolver.facts(sheet).some((fact) => fact.startsWith("frame")));
});
