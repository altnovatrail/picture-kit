import assert from "node:assert/strict";
import { test } from "node:test";
import { edgesOf, inside, toSegment } from "../src/kinds/plane-parts.ts";
import { SceneError } from "../src/render.ts";
import { prove } from "../src/solve/index.ts";
import { shadeSolver } from "../src/solve/shade.ts";
import type { P } from "../src/svg.ts";

const problemsOf = (scene: unknown, question: unknown, givens?: unknown): string[] => {
  try {
    prove("shade", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  return [];
};
const refuses = (scene: unknown, question: unknown, givens: unknown, problem: string) => {
  const found = problemsOf(scene, question, givens);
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

type Xy = [number, number];
const points = (all: Record<string, Xy>) => Object.entries(all).map(([name, xy]) => ({ name, xy }));
const cw = (arc: string, to: string) => ({ arc, to, way: "clockwise" });
const ac = (arc: string, to: string) => ({ arc, to, way: "anticlockwise" });
/** A figure on a sheet of paper of one side. */
const sheet = (side: number, at: Record<string, Xy>, more: object = {}) => ({
  kind: "shade",
  frame: { square: side },
  sheet: true,
  points: points(at),
  ...more,
});
const pi = { pi: 3.14 };

test("scaled: what goes with a thing grows as its length, its area or its volume", () => {
  const ask = (want: string, givens: object) => answer(undefined, { ask: "scaled", want }, givens);
  assert.deepEqual(ask("area", { sizes: [2, 1], amount: 120, copies: "as-much" }), { number: 240 });
  assert.deepEqual(ask("area", { sizes: [20, 50], amount: 40 }), { number: 250 });
  assert.deepEqual(ask("length", { of: "area", sizes: [4, 9], amount: 10 }), { number: 15 });
  assert.deepEqual(ask("area", { of: "volume", sizes: [8, 27], amount: 12 }), { number: 27 });
  assert.deepEqual(ask("volume", { sizes: [1, 3] }), { number: 27 });
  assert.deepEqual(ask("volume", { sizes: [1, 10], copies: 10 }), { number: 10_000 });
  const no = (givens: unknown, problem: string, want: unknown = "area") =>
    refuses(undefined, { ask: "scaled", want }, givens, problem);
  no({ sizes: [1, 10], copies: 11 }, "givens: the answer comes to 11000", "volume");
  no({ sizes: [2, 3] }, "givens: the answer comes to 9/4");
  no({ sizes: [2, 2] }, "givens.sizes: the two things are equal");
  no({ sizes: [1, 2, 3] }, "givens.sizes: must hold at most 2");
  no({ sizes: [1, 1001] }, "givens.sizes[1]: must be from 1 to 1000");
  no({ sizes: [1, 2], of: "area" }, "givens.sizes: from the areas 1 and 2");
  no({ sizes: [1, 4], of: "volume" }, "givens.sizes: from the volumes 1 and 4");
  no({ sizes: [1, 2], copies: "as-much" }, "givens.copies: what the first thing holds fills 1/8");
  no({ sizes: [1, 2], copies: "many" }, 'givens.copies: must be a whole number or "as-much"');
  no({ sizes: [1, 2], amount: 0 }, "givens.amount: must be from 1 to 10000");
  no({ sizes: [1, 2], pi: 3 }, "givens.pi: not a member of the givens of scaled");
  no(undefined, "givens.sizes: must be a list");
  no({ sizes: [1, 2] }, "question.want: must be one of length, area, volume", "weight");
  refuses(
    sheet(4, { P: [0, 0], Q: [4, 0], R: [0, 4] }, { regions: [{ path: ["P", "Q", "R"] }] }),
    { ask: "scaled", want: "area" },
    { sizes: [1, 2] },
    "scene: scaled reads no scene",
  );
  assert.deepEqual(
    shadeSolver.solve(undefined, { ask: "scaled", want: "area" }, { sizes: [1, 2] }),
    { proved: true, answer: { number: 4 }, reads: [] },
  );
});

/** Half circles on the sides 3, 4 and 5 of a right triangle, with no size in the picture. */
const halves = sheet(
  13,
  { P: [3, 6], C: [3, 3], Q: [7, 3], M: [5, 4.5], K: [3, 4.5], L: [5, 3] },
  {
    regions: [
      { path: ["C", cw("L", "Q")], label: "A" },
      { path: ["P", cw("K", "C")], label: "B" },
      { path: ["Q", cw("M", "P")], label: "?" },
    ],
  },
);
const small = [
  { ask: "area", of: "B", is: 18 },
  { ask: "area", of: "A", is: 32 },
];

test("known: a fact told in words fixes the size, and the others have to hold", () => {
  assert.deepEqual(answer(halves, { ask: "area" }, { known: small }), { number: 50 });
  assert.deepEqual(answer(halves, { ask: "area" }, { known: small, ...pi }), { number: 50 });
  assert.deepEqual(
    answer(
      halves,
      { ask: "length", of: ["P", "Q"] },
      { known: [{ ask: "length", of: ["P", "C"], is: 6 }] },
    ),
    {
      number: 10,
    },
  );
  // A square of 20 in a circle, 40 told: everything is twice as large, and the radius no fraction.
  const round = sheet(
    20,
    { P: [7, 9], Q: [11, 7], R: [13, 11], S: [9, 13] },
    {
      regions: [
        { path: ["P", "Q", "R", "S"], color: "blue" },
        ...[
          ["P", "Q"],
          ["Q", "R"],
          ["R", "S"],
          ["S", "P"],
        ].map(([a, b]) => ({ path: [a, cw("O", b!)], color: "blue" })),
      ],
    },
  );
  const forty = { known: [{ ask: "area", of: 0, is: 40 }], ...pi };
  assert.deepEqual(answer(round, { ask: "shaded" }, forty), { number: 62.8 });
  refuses(round, { ask: "shaded" }, { known: forty.known }, "givens.pi: the answer 20π holds π");
  refuses(round, { ask: "length", of: ["O", "P"] }, forty, "question.of: a side of it is no whole");
  assert.deepEqual(
    answer(round, { ask: "area", of: 0 }, { known: [{ ask: "shaded", is: 62.8 }], ...pi }),
    {
      number: 40,
    },
  );
  // The centres of three circles that touch: three distances, and the large radius between them.
  const tables = sheet(
    46,
    { P: [19.8, 10.4], Q: [34.2, 14.6], E: [10.4, 39.8] },
    {
      curves: [{ line: ["O", "E"] }],
      regions: [{ path: ["O", "P", "Q"] }],
      lengths: [{ from: "O", to: "E", label: "?" }],
    },
  );
  const apart = (...is: number[]) => ({
    known: [
      ["O", "P"],
      ["O", "Q"],
      ["P", "Q"],
    ].map((of, i) => ({ ask: "length", of, is: is[i] })),
  });
  assert.deepEqual(answer(tables, { ask: "length" }, apart(13, 14, 15)), { number: 21 });
  assert.deepEqual(answer(tables, { ask: "length" }, apart(6.5, 7, 7.5)), { number: 10.5 });
  refuses(tables, { ask: "length" }, apart(13, 14, 16), "givens.known[2].is: the figure makes it");
  // Distances of four coins, with no line between them: 6, 3 and 4 told.
  const coins = sheet(
    10,
    { P: [1, 1], Q: [7, 1], R: [4, 5], S: [1, 5] },
    { regions: [{ path: ["P", "Q", "R", "S"] }] },
  );
  const told = { known: [{ ask: "length", of: ["P", "Q"], is: 6 }] };
  assert.deepEqual(answer(coins, { ask: "length", of: ["Q", "R"] }, told), { number: 5 });
  refuses(coins, { ask: "length", of: ["Q", "S"] }, told, "question.of: a side of it is no whole");
  refuses(coins, { ask: "length", of: ["Q", "Q"] }, told, "question.of[1]: stands where Q does");
  refuses(coins, { ask: "length", of: ["Q", "Z"] }, told, "question.of[1]: must name a corner");
  refuses(
    coins,
    { ask: "length", of: ["Q", "P"] },
    told,
    "givens.known[0]: tells what the question",
  );
  refuses(
    coins,
    { ask: "length", of: ["Q", "R"] },
    undefined,
    "lengths: the picture shows no length",
  );
  refuses(
    coins,
    { ask: "length", of: ["Q", "R"] },
    { known: [{ ask: "length", of: ["P", "Q"], is: 7 }] },
    "question.ask: the answer comes to 35/6, no decimal",
  );
});

test("known: amounts with π tell one another with no π taken, and a label of the picture stays the size", () => {
  const ways = sheet(
    24,
    {
      P: [2, 11],
      Q: [22, 11],
      U: [8, 11],
      V: [18, 11],
      M: [12, 11],
      K: [5, 11],
      L: [13, 11],
      N: [20, 11],
    },
    { regions: [{ path: ["P", cw("M", "Q"), cw("N", "V"), cw("L", "U"), cw("K", "P")] }] },
  );
  const large = { ask: "path-length", path: ["P", cw("M", "Q")], is: 45 };
  assert.deepEqual(answer(ways, { ask: "perimeter" }, { known: [large] }), { number: 90 });
  refuses(ways, { ask: "area" }, { known: [large] }, "givens.pi: say what π is taken as");
  refuses(
    ways,
    { ask: "length", of: ["P", "Q"] },
    { known: [large] },
    "givens.pi: say what π is taken as",
  );
  assert.deepEqual(
    answer(ways, { ask: "length", of: ["P", "Q"] }, { known: [{ ...large, is: 62.8 }], ...pi }),
    { number: 40 },
  );
  refuses(halves, { ask: "perimeter" }, { known: small }, "givens.pi: say what π is taken as");
  refuses(
    halves,
    { ask: "area" },
    { known: [{ ask: "perimeter", of: 0, is: 20 }] },
    "givens.known[0]: the drawn figure makes it a number and a part of π together",
  );
  const marked = {
    ...ways,
    curves: [{ line: ["P", "Q"] }],
    lengths: [{ from: "P", to: "Q", label: 20 }],
  };
  const radius = (is: number | string) => ({
    known: [{ ask: "length", of: ["P", "M"], is }],
    ...pi,
  });
  assert.deepEqual(answer(marked, { ask: "perimeter" }, radius(10)), { number: 62.8 });
  refuses(marked, { ask: "perimeter" }, radius(11), "givens.known[0].is: the figure makes it");
  refuses(
    marked,
    { ask: "perimeter" },
    { known: [large] },
    "givens.known[0].is: the figure makes it 10π; say in givens.pi",
  );
  refuses(
    marked,
    { ask: "perimeter" },
    { known: [large], ...pi },
    "givens.known[0].is: the figure makes it 31.4, not 45",
  );
  // A fact beside a question that no size changes has to hold too.
  const shares = { ask: "compare", of: ["gray", "white"] };
  const two = {
    kind: "shade",
    frame: { square: 8 },
    regions: [{ path: ["A", "B", "C"] }, { path: ["A", "C", "D"], color: "white" }],
  };
  const both = (is: number) => ({
    known: [
      { ask: "area", of: 0, is: 5 },
      { ask: "area", of: 1, is },
    ],
  });
  assert.deepEqual(answer(two, shares, both(5)), { text: "the same" });
  refuses(two, shares, both(6), "givens.known[1].is: the figure makes it 5, not 6");
  assert.deepEqual(answer(two, { ask: "fraction", color: "gray" }, { ...both(5), ...pi }), {
    text: "1/2",
  });
  for (const [known, problem] of [
    [[], "givens.known: must hold at least 1"],
    [[3], "givens.known[0]: must be a fact"],
    [[{ ask: "fraction", is: 1 }], "givens.known[0].ask: must be one of"],
    [[{ ask: "area", of: 0 }], "givens.known[0].is: must be a number above 0"],
    [
      [{ ask: "area", of: 0, is: 10_001 }],
      "givens.known[0].is: must be a number above 0, at most 10000",
    ],
    [[{ ask: "area", of: 7, is: 1 }], "givens.known[0].of: there is no regions[7]"],
    [[{ ask: "area", color: "red", is: 1 }], "givens.known[0].color: not a member of a fact area"],
    [[{ ask: "area", is: 1 }], "givens.known[0].of: the figure has several regions"],
  ] as const)
    refuses(two, { ask: "shaded" }, { known }, problem);
  // A radius whose square alone is a number: a length with no way to compare it.
  const crooked = sheet(
    9,
    { P: [2, 4], R: [8, 6], S: [5, 5] },
    { regions: [{ path: ["P", cw("S", "R")] }] },
  );
  refuses(
    crooked,
    { ask: "area" },
    { known: [{ ask: "perimeter", is: 10 }], ...pi },
    "givens.known[0]: its length in the drawn figure is no number",
  );
  // A hexagon told whole: the root of 3 goes.
  const tile = {
    kind: "shade",
    frame: { hexagon: 4 },
    regions: [
      { path: ["A", "B", "O"] },
      { path: ["B", "C", "D", "E", "F", "A", "O"], color: "white" },
    ],
  };
  assert.deepEqual(
    answer(tile, { ask: "area", of: 1 }, { known: [{ ask: "area", of: 0, is: 7 }] }),
    { number: 35 },
  );
  refuses(
    { ...tile, lengths: [{ from: "A", to: "B", label: 4 }] },
    { ask: "larger-by", a: 1, b: 0 },
    undefined,
    "question.ask: the answer 16√3 holds √3",
  );
});

/** Two quarter circles of radius 10 in a lawn of 12 by 10: twice, once and not at all. */
const lawn = {
  kind: "shade",
  frame: { rectangle: [12, 10] },
  points: points({ X: [6, 2], E: [2, 10], F: [10, 10] }),
  regions: [
    { path: ["E", cw("C", "X"), cw("D", "F")], color: "green", label: "G" },
    { path: ["D", "A", cw("D", "X"), ac("C", "E")], color: "blue" },
    { path: ["C", "B", ac("C", "X"), cw("D", "F")], color: "blue" },
    { path: ["A", "B", ac("C", "X"), ac("D", "A")], color: "white" },
  ],
  lengths: [{ from: "D", to: "C", label: 12 }],
};

test("larger-by: loose arcs are added before they are refused", () => {
  const by = (a: unknown, b: unknown) => ({ ask: "larger-by", a, b });
  for (const [a, b] of [
    ["green", "white"],
    ["G", 3],
    [["G"], [3]],
  ])
    assert.deepEqual(answer(lawn, by(a, b), pi), { number: 37 });
  // A quarter circle against what it leaves of the lawn: 78.5 against 41.5.
  assert.deepEqual(answer(lawn, by([0, 1], [2, 3]), pi), { number: 37 });
  refuses(lawn, by("green", "white"), undefined, "givens.pi: the answer 50π - 120 holds π");
  refuses(lawn, by("white", "green"), pi, "question.a: does not cover more than b");
  refuses(lawn, by(1, 2), pi, "question.a: does not cover more than b");
  refuses(lawn, by(["G", 1], "green"), pi, "question.b: regions[0] is named twice");
  refuses(lawn, by("green", 1), pi, "question.a: arcs of the regions turn by no whole number");
  refuses(lawn, by("red", 1), pi, "question.a.color: no region is red");
  refuses(lawn, by([], 1), pi, "question.a: must hold at least 1");
  refuses(lawn, by(["G", 9], [1]), pi, "question.a[1]: there is no regions[9]");
  refuses(lawn, { ask: "area", of: 0 }, pi, "question.ask: arcs of the region turn by no whole");
  refuses(lawn, { ask: "shaded", color: "blue" }, pi, "question.ask: arcs of the regions turn");
  refuses(lawn, { ask: "fraction", of: 0 }, undefined, "question.ask: arcs of the region turn");
  refuses(lawn, { ask: "compare", of: ["green", "blue"] }, undefined, "question.of: arcs of the");
  refuses(lawn, { ask: "perimeter", of: 0 }, pi, "question.ask: an arc of regions[0] turns by no");
  assert.deepEqual(answer(lawn, { ask: "compare", of: ["green", "white"] }), { text: "green" });
});

test("path-length: a way that does not close, crosses itself or has no line in the picture", () => {
  const line = sheet(
    24,
    { P: [2, 11], U: [8, 11], V: [18, 11], Q: [22, 11], K: [5, 11], L: [13, 11], N: [20, 11] },
    {
      curves: [{ line: ["P", "Q"] }],
      regions: [{ path: ["P", cw("K", "U")] }],
      lengths: [{ from: "P", to: "Q", label: 20 }],
    },
  );
  const long = (...path: unknown[]) => ({ ask: "path-length", path });
  assert.deepEqual(answer(line, long("P", cw("K", "U"), cw("L", "V"), cw("N", "Q")), pi), {
    number: 31.4,
  });
  assert.deepEqual(answer(line, long("P", cw("K", "U"), ac("L", "V"), cw("N", "Q")), pi), {
    number: 31.4,
  });
  assert.deepEqual(answer(line, long("P", "Q", "U")), { number: 34 });
  // A string of 40 that unwinds from a peg with sides of 10: quarter circles of 40, 30, 20 and 10.
  const peg = sheet(
    100,
    {
      A: [50, 50],
      B: [60, 50],
      C: [60, 60],
      D: [50, 60],
      E: [100, 50],
      F: [60, 90],
      G: [30, 60],
      H: [50, 40],
    },
    { regions: [{ path: ["A", "B", "C", "D"] }], lengths: [{ from: "A", to: "B", label: 10 }] },
  );
  assert.deepEqual(
    answer(peg, long("E", cw("B", "F"), cw("C", "G"), cw("D", "H"), cw("A", "B")), pi),
    { number: 157 },
  );
  refuses(peg, long("E", cw("B", "F")), undefined, "givens.pi: the answer 20π holds π");
  refuses(peg, long("E"), pi, "question.path: must hold at least 2");
  refuses(peg, long("E", ...Array(12).fill("A")), pi, "question.path: must hold at most 12");
  refuses(peg, long("E", "Z"), pi, "question.path[1]: must name a corner");
  refuses(peg, long("A", "F"), pi, "question.path: a side of it is no whole number");
  refuses(lawn, long("E", cw("C", "X")), pi, "question.path: an arc of it turns by no whole");
});

/** Coins and a wheel, each of its radius, round points at whole steps of 30° from P. */
const coins = (round: object[], radii: Record<string, number | string>) => ({
  kind: "shade",
  frame: { square: 20 },
  sheet: true,
  points: [{ name: "P", xy: [9, 10] }, ...points({ U: [1, 1], V: [2, 1], T: [1, 2] }), ...round],
  curves: Object.entries(radii).map(([circle, radius]) => ({ circle, radius })),
  regions: [{ path: ["U", "V", "T"] }],
});
const at = (name: string, angle: number, radius: number | string, around = "P") => ({
  name,
  around,
  radius,
  angle,
});
const roll = (round: string[], want = "turns", wheel = "W") => ({
  ask: "rolls",
  wheel,
  round,
  want,
});

test("rolls: the way of a wheel's centre, outside and inside one circle", () => {
  const tray = (apart: number, r: number) =>
    sheet(
      60,
      { W: [30, 30 - apart], U: [31, 30], V: [30, 31] },
      {
        curves: [
          { circle: "O", radius: 10 },
          { circle: "W", radius: r },
        ],
        regions: [{ path: ["O", "U", "V"] }],
        lengths: [{ from: "O", to: "U", label: 1 }],
      },
    );
  assert.deepEqual(answer(tray(12, 2), roll(["O"])), { number: 6 });
  assert.deepEqual(answer(tray(8, 2), roll(["O"])), { number: 4 });
  assert.deepEqual(answer(tray(14, 4), roll(["O"])), { text: "7/2" });
  assert.deepEqual(answer(tray(12, 2), roll(["O"], "way"), pi), { number: 75.36 });
  refuses(tray(12, 2), roll(["O"], "way"), undefined, "givens.pi: the answer 24π holds π");
  refuses(tray(13, 2), roll(["O"]), undefined, "question.round: the wheel does not touch");
  refuses(tray(10, 20), roll(["O"]), undefined, "question.round: the wheel does not touch");
  refuses(tray(12, 2), roll(["U"]), undefined, "question.round[0]: no circle is drawn round U");
  refuses(tray(12, 2), roll(["O"], "turns", "U"), undefined, "question.wheel: no circle is drawn");
  refuses(tray(12, 2), roll(["O"], "times"), undefined, "question.want: must be one of turns, way");
  refuses(tray(12, 2), roll([]), undefined, "question.round: must hold at least 1");
  const both = { curves: [1, 10, 2].map((radius, i) => ({ circle: i < 2 ? "O" : "W", radius })) };
  refuses(
    { ...tray(12, 2), ...both },
    roll(["O"]),
    undefined,
    "question.round[0]: more than one circle is drawn round O",
  );
  const slanted = sheet(
    9,
    { W: [4, 4], U: [5, 5], V: [8, 8], X: [8, 7] },
    { regions: [{ path: ["U", cw("W", "U")] }, { path: ["V", "X", "U"] }] },
  );
  refuses(slanted, roll(["O"]), undefined, "question.wheel: the radius of the circle round W");
  // A frame that is a circle is one to roll in, and two half circles make a whole one.
  const hoop = {
    kind: "shade",
    frame: { circle: 9 },
    points: points({ W: [9, 15], U: [6, 15], V: [12, 15] }),
    regions: [{ path: ["U", cw("W", "V"), cw("W", "U")] }],
  };
  assert.deepEqual(answer(hoop, roll(["O"])), { number: 2 });
});

/** traced is how long the edge of the circles made larger by a wheel is, measured in small steps. */
function traced(round: readonly { x: number; y: number; r: number }[], wheel: number): number {
  const steps = 72_000;
  let way = 0;
  for (const c of round)
    for (let k = 0; k < steps; k++) {
      const t = ((k + 0.5) * 2 * Math.PI) / steps;
      const at = { x: c.x + (c.r + wheel) * Math.cos(t), y: c.y + (c.r + wheel) * Math.sin(t) };
      if (round.every((o) => o === c || Math.hypot(at.x - o.x, at.y - o.y) >= o.r + wheel))
        way += ((c.r + wheel) * 2 * Math.PI) / steps;
    }
  return way;
}

test("rolls: round two to four circles, an arc at each, as long as the edge measured", () => {
  const three = coins([at("Q", 0, 2), at("R", 60, 2), at("W", 120, 2)], { P: 1, Q: 1, R: 1, W: 1 });
  const way = { known: [{ ask: "length", of: ["P", "Q"], is: 20 }], ...pi };
  assert.deepEqual(answer(three, roll(["P", "Q", "R"])), { number: 3 });
  assert.deepEqual(answer(three, roll(["P", "Q", "R"], "way"), way), { number: 188.4 });
  const four = coins([at("Q", 0, 2), at("R", 90, 2, "Q"), at("S", 90, 2), at("W", 120, 2, "S")], {
    P: 1,
    Q: 1,
    R: 1,
    S: 1,
    W: 1,
  });
  const c = Math.sqrt(3);
  for (const [scene, round, key, places] of [
    [
      three,
      ["P", "R"],
      "8/3",
      [
        [0, 0],
        [1, c],
      ],
    ],
    [
      four,
      ["P", "Q", "S"],
      "19/6",
      [
        [0, 0],
        [2, 0],
        [0, 2],
      ],
    ],
    [
      four,
      ["P", "Q", "R", "S"],
      "10/3",
      [
        [0, 0],
        [2, 0],
        [2, 2],
        [0, 2],
      ],
    ],
  ] as const) {
    const turns = answer(scene, roll([...round]));
    assert.deepEqual(turns, { text: key }, round.join(" "));
    const [n, d] = key.split("/").map(Number) as [number, number];
    const edge = traced(
      places.map(([x, y]) => ({ x, y, r: 1 })),
      1,
    );
    assert.ok(Math.abs(n / d - edge / (2 * Math.PI)) < 1e-3, round.join(" "));
  }
  const wrong = (scene: object, problem: string, round = ["P", "Q"]) =>
    refuses(scene, roll(round), undefined, `question.round${problem}`);
  const two = (apart: number, wheel: object, radii: object = {}) =>
    coins([at("Q", 0, apart), wheel], { P: 1, Q: 1, W: 1, ...radii });
  wrong(two(3, at("W", 120, 2), { Q: 2 }), ": an arc of the centre's way turns by no whole number");
  wrong(two(5, at("W", 180, 2)), ": the wheel never comes to the circle round Q");
  wrong(two(1, at("W", 180, 2)), ": the circles round P and Q cross, or one lies inside");
  wrong(two(2, at("W", 180, 3)), ": the wheel does not touch the circles from outside");
  wrong(two(2, at("W", 30, 2)), ": the wheel does not touch the circles from outside");
  wrong(two(2, at("W", 180, 2)), "[1]: no circle is drawn round U", ["P", "U"]);
  // Four coins farther apart leave a gap in the middle, where the wheel may lie too.
  const gap = (angle: number) =>
    coins(
      [
        at("X", 30, 2),
        at("Q", 330, 2, "X"),
        at("Y", 60, 2),
        at("S", 120, 2, "Y"),
        at("Z", 60, 2, "Q"),
        at("R", 120, 2, "Z"),
        at("W", angle, 2),
      ],
      { P: 1, Q: 1, R: 1, S: 1, W: 1 },
    );
  assert.deepEqual(answer(gap(240), roll(["P", "Q", "R", "S"])), { text: "14/3" });
  wrong(gap(30), ": the wheel lies in the gap between the circles", ["P", "Q", "R", "S"]);
});

test("rolls: round a shape of straight sides, and inside one with four right angles", () => {
  const box = (side: number, w: [number, number], radius: number, more: Record<string, Xy> = {}) =>
    sheet(
      60,
      {
        A: [15, 15],
        B: [15 + side, 15],
        C: [15 + side, 15 + side],
        D: [15, 15 + side],
        W: w,
        ...more,
      },
      {
        curves: [{ circle: "W", radius }],
        regions: [{ path: ["A", "B", "C", "D"] }],
        lengths: [{ from: "A", to: "B", label: side }],
      },
    );
  const all = ["A", "B", "C", "D"];
  assert.deepEqual(answer(box(20, [18, 25], 3), roll(all, "way")), { number: 56 });
  assert.deepEqual(answer(box(20, [25, 12], 3), roll(all, "way"), pi), { number: 98.84 });
  // Past a corner, the wheel touches the corner itself.
  assert.deepEqual(answer(box(20, [12, 11], 5), roll(all, "way"), pi), { number: 111.4 });
  assert.deepEqual(answer(box(22, [20, 8], 7), roll(all), { pi: "22/7" }), { number: 3 });
  assert.deepEqual(answer(box(25, [22, 30], 7), roll(all), { pi: "22/7" }), { number: 1 });
  refuses(box(22, [20, 8], 7), roll(all), undefined, "givens.pi: how often the wheel turns along");
  refuses(box(22, [20, 8], 7), roll(all), pi, "givens.pi: with π as 157/50 the wheel turns");
  const no = (scene: object, problem: string, round = all, more: object = pi) =>
    refuses(scene, roll(round, "way"), more, problem);
  no(box(20, [25, 11], 3), "question.round: the wheel does not touch the shape");
  no(box(6, [18, 18], 3), "question.round: the shape is too narrow for the wheel");
  no(box(20, [18, 25], 3, { E: [25, 15] }), "question.round: the wheel rolls inside a shape", [
    "A",
    "E",
    "C",
    "D",
  ]);
  no(box(20, [25, 12], 3, { E: [25, 25] }), "question.round: a corner bends in", [
    "A",
    "B",
    "C",
    "E",
  ]);
  no(box(20, [25, 12], 3), "question.round: two sides cross or touch", ["A", "B", "D", "C"]);
  no(box(20, [25, 12], 3), "question.round[2]: must name a corner", ["A", "B", "Z"]);
  no(
    box(20, [25, 12], 3, { E: [1, 1], F: [2, 1] }),
    "question.round: at most 4 circles, or 3 to 6 corners",
    ["A", "B", "C", "D", "W"],
  );
  refuses(
    box(22, [26, 8], 7, { E: [26, 27] }),
    roll(["A", "B", "E"]),
    { pi: "22/7" },
    "question.round: a side is no whole number",
  );
});

test("rolls: with no scene, by how often the wheel's edge goes into each side", () => {
  const ask = { ask: "rolls", want: "turns" };
  assert.deepEqual(answer(undefined, ask, { sides: [1, 1, 1] }), { number: 4 });
  assert.deepEqual(answer(undefined, ask, { sides: [2, 3, 4, 5, 6, 7] }), { number: 28 });
  refuses(undefined, ask, { sides: [1, 1] }, "givens.sides: must hold at least 3");
  refuses(undefined, ask, { sides: [1, 1, 2] }, "givens.sides: no shape has these sides");
  refuses(undefined, ask, { sides: [1, 1, 0.5] }, "givens.sides[2]: must be a whole number");
  refuses(undefined, ask, { sides: [1, 1, 1], pi: 3 }, "givens.pi: not a member");
  refuses(undefined, { ...ask, want: "way" }, { sides: [1, 1, 1] }, "question.want: must be");
  refuses(undefined, { ...ask, wheel: "P" }, { sides: [1, 1, 1] }, "question.wheel: not a member");
  refuses(undefined, ask, undefined, "scene: rolls reads a scene of shade");
  refuses(lawn, ask, { sides: [1, 1, 1] }, "givens.sides: not a member of the givens of rolls");
});

/** A small sequence of numbers from 0 up to 1, the same every run. */
function sequence(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 48271) % 2147483647;
    return s / 2147483647;
  };
}

/** reached is what a rope tied at a point of a shape's edge reaches outside it, counted on a fine grid. */
function reached(shape: readonly P[], at: P, rope: number): number {
  const step = 0.05;
  const clear = (p: P, q: P) =>
    Array.from({ length: 60 }, (_, k) => (k + 0.5) / 60).every(
      (t) => !inside({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }, shape),
    );
  const far = (p: P, q: P) => Math.hypot(p.x - q.x, p.y - q.y);
  // How much rope takes it to each corner along the edge, either way round.
  const n = shape.length;
  const side = shape.findIndex((p, i) => {
    const q = shape[(i + 1) % n]!;
    return Math.abs(far(p, at) + far(at, q) - far(p, q)) < 1e-9;
  });
  const taken = shape.map(() => Number.POSITIVE_INFINITY);
  for (const way of [1, -1]) {
    let here = at;
    let sum = 0;
    for (let k = 0; k < n; k++) {
      const i = (((way > 0 ? side + 1 + k : side - k) % n) + n) % n;
      sum += far(here, shape[i]!);
      here = shape[i]!;
      taken[i] = Math.min(taken[i]!, sum);
    }
  }
  let count = 0;
  const x = [at.x - rope, at.x + rope];
  for (let a = x[0]! + step / 2; a < x[1]!; a += step)
    for (let b = at.y - rope + step / 2; b < at.y + rope; b += step) {
      const p = { x: a, y: b };
      if (far(p, at) > rope || inside(p, shape)) continue;
      if (clear(at, p) || shape.some((c, i) => taken[i]! + far(c, p) <= rope && clear(c, p)))
        count++;
    }
  return count * step * step;
}

test("rope-area: a sector at each corner the rope bends round, as a grid counts it", () => {
  const shed = (w: number, h: number, more: Record<string, Xy> = {}) =>
    sheet(
      30,
      { K: [8, 8], L: [8 + w, 8], M: [8 + w, 8 + h], N: [8, 8 + h], ...more },
      {
        regions: [{ path: ["K", "L", "M", "N"], color: "white" }],
        lengths: [{ from: "K", to: "L", label: w }],
      },
    );
  const tie = (tied: string, round = ["K", "L", "M", "N"]) => ({
    ask: "rope-area",
    round,
    at: tied,
  });
  assert.deepEqual(answer(shed(8, 6, { G: [12, 8] }), tie("G"), { rope: 10, ...pi }), {
    number: 213.52,
  });
  assert.deepEqual(answer(shed(4, 6), tie("K"), { rope: 10, ...pi }), { number: 276.32 });
  assert.deepEqual(answer(shed(4, 6), tie("K", ["N", "M", "L", "K"]), { rope: 10, ...pi }), {
    number: 276.32,
  });
  assert.deepEqual(answer(shed(4, 4), tie("M"), { rope: 6, ...pi }), { number: 91.06 });
  const plot = (w: number, h: number): P[] => [
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: w, y: h },
    { x: 0, y: h },
  ];
  for (const [w, h, x, rope] of [
    [8, 6, 4, 10],
    [4, 6, 0, 10],
    [10, 4, 0, 8],
    [6, 5, 2, 7],
  ] as const) {
    const key = answer(shed(w, h, x === 0 ? {} : { G: [8 + x, 8] }), tie(x === 0 ? "K" : "G"), {
      rope,
      ...pi,
    });
    assert.ok("number" in key);
    const counted = reached(plot(w, h), { x, y: 0 }, rope);
    assert.ok(Math.abs(counted / key.number - 1) < 0.01, `${w} by ${h}: ${key.number}, ${counted}`);
  }
  // A wall of corners cut off at 45°, and a triangle that turns by 90°, 135° and 135°.
  const hut = sheet(
    30,
    { K: [8, 8], L: [14, 8], M: [8, 14] },
    { regions: [{ path: ["K", "L", "M"] }], lengths: [{ from: "K", to: "L", label: 6 }] },
  );
  const round = ["K", "L", "M"];
  // 3/4 of a circle of 8 and, past each wall of 6, 135° of a circle of 2.
  assert.deepEqual(answer(hut, tie("K", round), { rope: 8, ...pi }), { number: 160.14 });
  refuses(
    hut,
    tie("L", round),
    { rope: 9, ...pi },
    "question.round: a side the rope lies on is no",
  );
  const no = (scene: object, question: object, givens: object, problem: string) =>
    refuses(scene, question, givens, problem);
  no(shed(4, 6), tie("K"), { rope: 10.5, ...pi }, "givens.rope: is longer than half the way round");
  no(hut, tie("K", round), { rope: 11, ...pi }, "givens.rope: is longer than half the way round");
  no(shed(4, 6), tie("K"), { rope: 5 }, "givens.pi: the answer");
  no(shed(4, 6), tie("K"), pi, "givens.rope: must be a number above 0");
  no(shed(4, 6, { G: [3, 3] }), tie("G"), { rope: 5, ...pi }, "question.at: G does not stand on");
  no(shed(4, 6), tie("Z"), { rope: 5, ...pi }, "question.at: must name a corner or a point");
  no(
    shed(4, 6),
    tie("K", ["K", "M", "L", "N"]),
    { rope: 5, ...pi },
    "question.round: two sides cross",
  );
  no(
    shed(6, 6, { G: [12, 10] }),
    tie("K", ["K", "L", "M", "G"]),
    { rope: 2, ...pi },
    "question.round: a corner bends in",
  );
  const tilted = sheet(
    30,
    { K: [8, 8], L: [16, 8], M: [13, 14] },
    { regions: [{ path: ["K", "L", "M"] }], lengths: [{ from: "K", to: "L", label: 8 }] },
  );
  no(
    tilted,
    tie("K", ["K", "L", "M"]),
    { rope: 2, ...pi },
    "question.round: the shape turns at K by no",
  );
  const open = { ...shed(4, 6), lengths: undefined };
  no(open, tie("K"), { rope: 10, ...pi }, "lengths: the picture shows no length or area");
  const told = (is: number, more: object = pi) => ({
    rope: 10,
    known: [{ ask: "area", of: 0, is }],
    ...more,
  });
  assert.deepEqual(answer(open, tie("K"), told(24)), { number: 276.32 });
  no(open, tie("K"), told(48), "question.round: a side the rope lies on is no");
  const way = { ask: "path-length", path: ["K", cw("L", "K")], is: 8 };
  no(open, tie("K"), { rope: 10, known: [way] }, "givens.pi: say what π is taken as");
});

/**
 * passed is what a shape passes over as it turns about the origin, added up ring by ring: the pieces
 * of each circle that lie in the shape, each made longer by the turn, and what two of them share once.
 */
function passed(shape: readonly P[], turn: number): number {
  const rings = 4000;
  const full = 2 * Math.PI;
  const far = Math.max(...shape.map((p) => Math.hypot(p.x, p.y)));
  let area = 0;
  for (let k = 0; k < rings; k++) {
    const r = ((k + 0.5) * far) / rings;
    const cuts = shape.flatMap((p, i) => {
      const q = shape[(i + 1) % shape.length]!;
      const [x, y] = [q.x - p.x, q.y - p.y];
      const [a, b, c] = [x * x + y * y, p.x * x + p.y * y, p.x * p.x + p.y * p.y - r * r];
      const root = b * b - a * c;
      if (root <= 0) return [];
      return [-1, 1]
        .map((sign) => (-b + sign * Math.sqrt(root)) / a)
        .filter((t) => t >= 0 && t < 1)
        .map((t) => (Math.atan2(p.y + y * t, p.x + x * t) + full) % full);
    });
    cuts.sort((a, b) => a - b);
    const pieces = cuts.flatMap((from, i) => {
      const to = i + 1 < cuts.length ? cuts[i + 1]! : cuts[0]! + full;
      const mid = (from + to) / 2;
      return inside({ x: r * Math.cos(mid), y: r * Math.sin(mid) }, shape)
        ? [[from, to] as const]
        : [];
    });
    const whole = cuts.length === 0 && inside({ x: r, y: 0 }, shape);
    // Each piece runs on by the turn, but no farther than where the next piece begins.
    const covered = pieces.reduce((sum, [from, to], i) => {
      const next = i + 1 < pieces.length ? pieces[i + 1]![0] : pieces[0]![0] + full;
      return sum + Math.min(to - from + (turn * Math.PI) / 180, next - from);
    }, 0);
    area += ((whole ? full : covered) * r * far) / rings;
  }
  return area;
}

test("swept: a shape's own area and a part of a ring, as counted circle by circle, or refused", () => {
  const card = sheet(
    40,
    { P: [20, 20], Q: [28, 20], R: [28, 14], S: [20, 14], T: [24, 17], U: [10, 30], V: [38, 34] },
    {
      regions: [{ path: ["P", "Q", "R", "S"] }],
      lengths: [{ from: "P", to: "Q", label: 8 }],
    },
  );
  const turn = (shape: string[], about: string, degrees: unknown) => ({
    ask: "swept",
    shape,
    about,
    turn: degrees,
  });
  const all = ["P", "Q", "R", "S"];
  assert.deepEqual(answer(card, turn(all, "P", 90), pi), { number: 126.5 });
  assert.deepEqual(answer(card, turn(all, "P", 270), pi), { number: 283.5 });
  assert.deepEqual(answer(card, turn(all, "P", 360), pi), { number: 314 });
  assert.deepEqual(answer(card, turn(all, "T", 360), pi), { number: 78.5 });
  // A stick that hangs by its middle goes once round: its nearest point is the middle.
  assert.deepEqual(answer(card, turn(["S", "R"], "T", 360), pi), { number: 50.24 });
  // A slanting stick from 10 to 30.
  const blade = sheet(
    60,
    { P: [10, 10], Q: [10, 20], R: [28, 34], X: [20, 10] },
    { regions: [{ path: ["P", "Q", "R"] }], lengths: [{ from: "P", to: "Q", label: 10 }] },
  );
  assert.deepEqual(answer(blade, turn(["Q", "R"], "P", 90), pi), { number: 628 });
  assert.deepEqual(answer(blade, turn(["R", "Q"], "P", 90), pi), { number: 628 });
  assert.deepEqual(answer(blade, turn(["P", "Q"], "P", 45), pi), { number: 39.25 });
  const no = (question: object, problem: string, givens: unknown = pi, scene: object = card) =>
    refuses(scene, question, givens, problem);
  no(turn(all, "P", 300), "question.turn: the shape comes back onto its own first place");
  no(turn(all, "T", 90), "question.about: a circle about the point meets the shape in more than");
  no(turn(["S", "R"], "T", 90), "question.about: a circle about the point meets the shape in more");
  no(turn(all, "P", 20), "question.turn: must be a whole number of steps of 30° or of 45°");
  no(turn(all, "P", 390), "question.turn: must be a whole number of steps");
  no(turn(all, "P", "90"), "question.turn: must be a whole number of steps");
  no(turn(["P", "R", "Q", "S"], "P", 90), "question.shape: two sides cross or touch");
  no(turn(["P"], "P", 90), "question.shape: must hold at least 2");
  no(turn(all, "Z", 90), "question.about: must name a corner or a point");
  no(turn(all, "P", 90), "givens.pi: the answer 48 + 25π holds π", {});
  // Every turn that is answered is what the rings count, and every refusal is where the rule is wrong.
  const random = sequence(7);
  const whole = (least: number, most: number) => least + Math.floor(random() * (most - least + 1));
  let answered = 0;
  let wrong = 0;
  let close = 0;
  for (let k = 0; k < 400; k++) {
    const corners = Array.from({ length: whole(3, 5) }, (): Xy => [whole(1, 23), whole(1, 23)]);
    const at = Object.fromEntries(corners.map((c, i) => ["KLMNQ"[i]!, c]));
    const names = Object.keys(at);
    const about: Xy = k % 3 === 0 ? corners[0]! : [whole(1, 23), whole(1, 23)];
    const scene = {
      ...sheet(24, { ...at, W: about, U: [0, 0], V: [1, 0], T: [0, 1] }),
      regions: [{ path: ["U", "V", "T"] }],
      lengths: [{ from: "U", to: "V", label: 1 }],
    };
    const degrees = [30, 45, 90, 120, 180, 270, 315][whole(0, 6)]!;
    const question = turn(names, "W", degrees);
    const found = problemsOf(scene, question, pi);
    if (found.some((p) => p.includes("two sides cross") || p.includes("stands where"))) continue;
    const shape = corners.map(([x, y]) => ({ x: x - about[0], y: y - about[1] }));
    const counted = passed(shape, degrees);
    if (found.length === 0) {
      const key = shadeSolver.solve(scene as never, question as never, pi);
      assert.ok(key.proved && "number" in key.answer);
      const size = key.answer.number;
      assert.ok(
        Math.abs(counted - size) < 0.002 * size,
        `${JSON.stringify(question)}: ${size}, ${counted}`,
      );
      answered++;
    } else if (/^question\.(about|turn)/.test(found[0]!)) {
      wrong++;
      // The shape's own area and the part of the ring, the rule that fails here.
      const own = Math.abs(
        shape.reduce((sum, p, i) => {
          const q = shape[(i + 1) % shape.length]!;
          return sum + (p.x * q.y - q.x * p.y) / 2;
        }, 0),
      );
      const near = inside({ x: 0, y: 0 }, shape)
        ? 0
        : Math.min(...edgesOf(shape).map(([p, q]) => toSegment({ x: 0, y: 0 }, p, q)));
      const far = Math.max(...shape.map((p) => Math.hypot(p.x, p.y)));
      const rule = own + ((far ** 2 - near ** 2) * Math.PI * degrees) / 360;
      if (Math.abs(counted - rule) < 0.002 * rule) close++;
    } else assert.ok(found[0]!.startsWith("question.ask: the answer comes to"), found[0]);
  }
  assert.ok(answered >= 20 && wrong >= 20, `${answered} answered, ${wrong} refused`);
  // A second piece may be so small that the rule is wrong by next to nothing.
  assert.ok(close < wrong / 6, `${close} of ${wrong} refused where the rule nearly holds`);
});

test("a fact told twice, and a length that the picture or the statement already tells, are refused", () => {
  const two = {
    kind: "shade",
    frame: { square: 8 },
    regions: [{ path: ["A", "B", "C"] }, { path: ["A", "C", "D"], color: "white" }],
  };
  const length = (...of: string[]) => ({ ask: "length", of });
  const way = (...path: string[]) => ({ ask: "path-length", path });
  const labelled = { ...two, lengths: [{ from: "A", to: "B", label: 8 }] };
  const shown = "lengths[0].label: shows what the question asks";
  for (const question of [length("A", "B"), length("B", "A"), way("B", "A")])
    refuses(labelled, question, undefined, shown);
  assert.deepEqual(answer(labelled, length("B", "C")), { number: 8 });
  const tells = (question: object, fact: object, is: number) =>
    refuses(
      two,
      question,
      { known: [{ ...fact, is }] },
      "givens.known[0]: tells what the question asks",
    );
  tells(length("A", "B"), way("B", "A"), 8);
  tells(way("A", "B"), length("A", "B"), 8);
  tells(way("A", "B", "C"), way("C", "B", "A"), 16);
  const known = (...facts: object[]) => ({ known: facts.map((fact) => ({ ...fact, is: 8 })) });
  refuses(
    two,
    { ask: "area", of: 0 },
    known(length("A", "B"), length("B", "A")),
    "givens.known[1]: tells what known[0] does",
  );
  assert.deepEqual(answer(two, { ask: "area", of: 0 }, known(length("A", "B"), length("B", "C"))), {
    number: 32,
  });
  // Two ways round one circle have the same ends, and are two ways.
  const round = sheet(
    20,
    { P: [2, 10], Q: [18, 10], M: [10, 10] },
    {
      regions: [{ path: ["P", cw("M", "Q"), cw("M", "P")] }],
    },
  );
  const half = (step: object) => ({ ask: "path-length", path: ["P", step] });
  assert.deepEqual(
    answer(round, half(cw("M", "Q")), { known: [{ ...length("P", "Q"), is: 10 }], ...pi }),
    { number: 15.7 },
  );
});
