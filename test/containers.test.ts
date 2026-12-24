import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { containers, sizes, type Vessel } from "../src/kinds/containers.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { faint } from "../src/style.ts";

function checked(scene: Obj): string[] {
  const problems: string[] = [];
  containers.check(scene, problems);
  return problems;
}

function drawn(scene: Obj): string {
  assert.deepEqual(checked(scene), []);
  const pen = new Pen();
  const { width, height } = containers.draw(scene, pen);
  assert.ok(width <= 640 && height > 0, `size ${width} × ${height}`);
  return pen.markup();
}

function parts(svg: string, name: string): number {
  return svg.split(`class="${name}"`).length - 1;
}

function texts(svg: string): string[] {
  return [...svg.matchAll(/>([^<>]+)<\/text>/g)].map((m) => m[1]!);
}

/** pieces splits a picture at each vessel's outline: each piece ends with what one vessel draws. */
function pieces(svg: string): string[] {
  return svg.split('class="vessel"').slice(0, -1);
}

/** marksOf gives the heights of a vessel's marks, from the lowest up. */
function marksOf(piece: string): number[] {
  return [
    ...piece.matchAll(/d="M[\d.]+ ([\d.]+)H[\d.]+" stroke="[^"]+" stroke-width="2" class="mark"/g),
  ].map((m) => Number(m[1]));
}

/** surfaceOf gives the height of the top of a vessel's liquid. */
function surfaceOf(piece: string): number {
  const m = /d="M[\d.]+ ([\d.]+)[^"]*" fill="[^"]+" class="liquid"/.exec(piece);
  assert.ok(m, "no liquid");
  return Number(m[1]);
}

/** grounds gives the heights of the lines the rows stand on. */
function grounds(svg: string): number[] {
  return [...svg.matchAll(new RegExp(`d="M[\\d.]+ ([\\d.]+)H[\\d.]+" stroke="${faint}"`, "g"))].map(
    (m) => Number(m[1]),
  );
}

/** points lists the corners and ends of a path, to find how far it reaches. */
function points(d: string): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  let at = { x: 0, y: 0 };
  for (const [, cmd, rest] of d.matchAll(/([MLQCHVZ])([^MLQCHVZ]*)/g)) {
    const v = rest!.trim() ? rest!.trim().split(/[ ,]+/).map(Number) : [];
    if (cmd === "H") at = { x: v[0]!, y: at.y };
    else if (cmd === "V") at = { x: at.x, y: v[0]! };
    else
      for (let i = 0; i + 1 < v.length; i += 2) {
        at = { x: v[i]!, y: v[i + 1]! };
        if (i + 2 < v.length) out.push(at);
      }
    if (cmd !== "Z") out.push(at);
  }
  return out;
}

const scene = (vessels: unknown[], steps: unknown[], more: Obj = {}): Obj => ({
  kind: "containers",
  vessels,
  steps,
  ...more,
});

test("each row draws every vessel with all its marks and its liquid, each pour's arrow, the tap and the sink", () => {
  const vessels = [
    { type: "bucket", capacity: 8, label: "A" },
    { type: "jug", capacity: 5, label: "B" },
    { type: "glass", capacity: 3, label: "C" },
  ];
  const svg = drawn(
    scene(
      vessels,
      [
        { levels: [8, 0, 0] },
        {
          pours: [
            { from: 1, to: 2 },
            { from: 2, to: 3 },
          ],
          levels: [3, 2, 3],
        },
        {
          pours: [
            { from: 3, to: "out" },
            { from: "tap", to: 3 },
          ],
          levels: [3, 2, 3],
        },
      ],
      { unit: "l", marks: true },
    ),
  );
  assert.equal(parts(svg, "vessel"), 9);
  assert.equal(parts(svg, "mark"), (8 + 5 + 3) * 3);
  assert.equal(parts(svg, "liquid"), 1 + 3 + 3);
  assert.equal(parts(svg, "pour"), 4);
  assert.equal(parts(svg, "tap"), 1);
  assert.equal(parts(svg, "sink"), 1);
  assert.equal(grounds(svg).length, 3);
  // Three rows and more name the vessels under the first row only.
  assert.deepEqual(texts(svg), ["A: 8 l", "B: 5 l", "C: 3 l"]);
  const two = drawn(
    scene(vessels.slice(1), [{ levels: [5, 0] }, { pours: [{ from: 1, to: 2 }], levels: [2, 3] }], {
      unit: "l",
      marks: true,
    }),
  );
  assert.deepEqual(texts(two), ["B: 5 l", "C: 3 l", "B: 5 l", "C: 3 l"]);
});

test("a level stands exactly on its mark, and the marks are evenly spaced", () => {
  for (const type of ["jug", "glass", "bottle", "bucket", "tank"])
    for (const [capacity, every, level] of [
      [10, 1, 7],
      [12, 3, 9],
      [100, 20, 40],
      [6, 2, 6],
    ] as const) {
      const svg = drawn(
        scene([{ type, capacity }], [{ levels: [level] }], { marks: every === 1 ? true : every }),
      );
      const [piece] = pieces(svg);
      const ys = marksOf(piece!);
      assert.equal(ys.length, Math.floor(capacity / every), `${type} ${capacity}`);
      const gaps = ys.slice(1).map((y, i) => ys[i]! - y);
      for (const g of gaps) assert.ok(Math.abs(g - gaps[0]!) <= 0.15, `${type} gaps ${gaps}`);
      assert.equal(surfaceOf(piece!), ys[level / every - 1], `${type} ${capacity} at ${level}`);
    }
});

test("with amounts, the liquid stands at its share of the body, and its amount is written on it", () => {
  const vessels: Vessel[] = [
    { type: "jug", capacity: 5 },
    { type: "jug", capacity: 3 },
    { type: "jug", capacity: 9 },
  ];
  const levels = [2, 3, 8];
  const svg = drawn(scene(vessels, [{ levels }], { unit: "l", amounts: true }));
  const base = grounds(svg)[0]! - 2;
  const h = sizes(vessels, 1).map((z) => z.h);
  pieces(svg).forEach((piece, i) => {
    const want = (h[i]! * levels[i]!) / vessels[i]!.capacity;
    assert.ok(Math.abs(base - surfaceOf(piece) - want) <= 0.1, `vessel ${i + 1}`);
  });
  assert.deepEqual(texts(svg), ["2 l", "3 l", "8 l", "5 l", "3 l", "9 l"]);
  const ask = drawn(scene([{ type: "glass", capacity: 4 }], [{ levels: ["?"] }]));
  assert.equal(parts(ask, "liquid"), 0);
  assert.deepEqual(texts(ask), ["?", "4"]);
});

test("a body's size follows its capacity, the largest as tall as the rows allow", () => {
  const vessels: Vessel[] = [
    { type: "jug", capacity: 8 },
    { type: "jug", capacity: 2 },
  ];
  const [big, small] = sizes(vessels, 1);
  assert.ok(Math.abs((big!.w * big!.h) / (small!.w * small!.h) - 4) < 1e-9);
  assert.ok(big!.h <= 180 && big!.w <= 92);
  assert.ok(sizes(vessels, 6)[0]!.h <= 72);
});

test("an arc of a pour passes over the vessels between, and below the row above", () => {
  const svg = drawn(
    scene(
      [
        { type: "glass", capacity: 2 },
        { type: "tank", capacity: 40 },
        { type: "glass", capacity: 2 },
      ],
      [{ levels: [2, 20, 0] }, { pours: [{ from: 1, to: 3, amount: 2 }], levels: [0, 20, 2] }],
      { unit: "l", marks: 10 },
    ),
  );
  const outline = [...svg.matchAll(/<path d="([^"]+)"[^>]*class="vessel"/g)].map((m) =>
    points(m[1]!),
  );
  const tank = outline[4]!;
  const top = Math.min(...tank.map((p) => p.y));
  const [left, right] = [Math.min(...tank.map((p) => p.x)), Math.max(...tank.map((p) => p.x))];
  const pour = /<path d="([^"]+)"[^>]*class="pour"/.exec(svg)![1]!;
  const [a, c1, c2, b] = points(pour);
  let highest = Number.POSITIVE_INFINITY;
  for (let i = 0; i <= 200; i++) {
    const t = i / 200;
    const u = 1 - t;
    const x = u ** 3 * a!.x + 3 * u * u * t * c1!.x + 3 * u * t * t * c2!.x + t ** 3 * b!.x;
    const y = u ** 3 * a!.y + 3 * u * u * t * c1!.y + 3 * u * t * t * c2!.y + t ** 3 * b!.y;
    highest = Math.min(highest, y);
    if (x >= left - 4 && x <= right + 4) assert.ok(y <= top - 10, `the arc at ${x}, ${y}`);
  }
  assert.ok(highest > grounds(svg)[0]! + 20, "the arc reaches into the row above");
  assert.deepEqual(texts(svg).slice(-1), ["2 l"]);
});

test("the pours of every step are proved against the levels", () => {
  const two = [
    { type: "jug", capacity: 5, label: "A" },
    { type: "jug", capacity: 3 },
  ];
  const run = (start: unknown[], pour: Obj, after: unknown[]) =>
    checked(scene(two, [{ levels: start }, { pours: [pour], levels: after }], { amounts: true }));
  assert.deepEqual(run([5, 0], { from: 1, to: 2 }, [2, 3]), []);
  assert.deepEqual(run([5, 0], { from: 1, to: 2, amount: 2 }, [3, 2]), []);
  assert.deepEqual(run([5, 3], { from: 2, to: "out" }, [5, 0]), []);
  assert.deepEqual(run([0, 3], { from: "tap", to: 1 }, [5, 3]), []);
  assert.deepEqual(run(["?", 0], { from: 1, to: 2 }, ["?", "?"]), []);
  assert.deepEqual(run(["?", 0], { from: 1, to: 2 }, [2, 3]), []);
  assert.deepEqual(run([5, 0], { from: 1, to: 2 }, [3, 3]), [
    "steps[1].levels[0]: the pours leave 2 in vessel A, not 3",
  ]);
  assert.deepEqual(run([5, 0], { from: 1, to: 2 }, ["?", 2]), [
    "steps[1].levels[1]: the pours leave 3 in vessel 2, not 2",
  ]);
  assert.deepEqual(run([2, 0], { from: 1, to: 2, amount: 3 }, [0, 3]), [
    "steps[1].pours[0].amount: vessel A holds only 2",
  ]);
  assert.deepEqual(run([5, 1], { from: 1, to: 2, amount: 3 }, [2, 3]), [
    "steps[1].pours[0].amount: only 2 more fits in vessel 2",
  ]);
  assert.deepEqual(run([0, 0], { from: 1, to: 2 }, [0, 0]), [
    "steps[1].pours[0]: moves nothing, vessel A is empty",
  ]);
  assert.deepEqual(run([5, 3], { from: 1, to: 2 }, [5, 3]), [
    "steps[1].pours[0]: moves nothing, vessel 2 is full",
  ]);
  // A later row follows from the row above it, as drawn.
  const three = checked(
    scene(
      two,
      [
        { levels: [5, 0] },
        { pours: [{ from: 1, to: 2 }], levels: [2, 3] },
        { pours: [{ from: 2, to: "out" }], levels: [2, 0] },
        { pours: [{ from: 1, to: 2 }], levels: [0, 3] },
      ],
      { amounts: true },
    ),
  );
  assert.deepEqual(three, ["steps[3].levels[1]: the pours leave 2 in vessel 2, not 3"]);
  assert.deepEqual(
    checked(
      scene(
        two,
        [
          { levels: [5, 0] },
          { pours: [{ from: 1, to: 2 }], levels: [2, 3] },
          { pours: [{ from: 2, to: 1 }], levels: [4, 1] },
        ],
        { amounts: true },
      ),
    ),
    [
      "steps[2].levels[0]: the pours leave 5 in vessel A, not 4",
      "steps[2].levels[1]: the pours leave 0 in vessel 2, not 1",
    ],
  );
});

test("the words say every vessel, level and pour, and never a hidden amount", () => {
  const steps = scene(
    [
      { type: "bucket", capacity: 8, label: "A", color: "red" },
      { type: "jug", capacity: 5, label: "B" },
      { type: "jug", capacity: 3, ask: true },
    ],
    [
      { levels: [8, 0, 0] },
      { pours: [{ from: 1, to: 2 }], levels: [3, 5, 0] },
      {
        pours: [
          { from: 2, to: 3, amount: 3, label: "?" },
          { from: 3, to: "out" },
        ],
        levels: [3, "?", 0],
      },
      { pours: [{ from: "tap", to: 3 }], levels: [3, "?", 3] },
    ],
    { unit: "l", marks: true },
  );
  assert.equal(
    containers.describe(steps),
    "3 vessels side by side with blue liquid: A, a red bucket that holds 8 l; B, a jug that holds 5 l; vessel 3, a jug with a question mark instead of its capacity; each vessel has a mark every 1 l, every fifth mark longer. At the start, A is full with 8 l, B is empty and vessel 3 is empty. Step 1: an arrow from A into B; after it, A holds 3 l, B is full with 5 l and vessel 3 is empty. Step 2: an arrow from B into vessel 3, marked with a question mark, then an arrow from vessel 3 into the sink; after them, A holds 3 l, B shows a question mark instead of its level and vessel 3 is empty. Step 3: an arrow from the tap into vessel 3; after it, A holds 3 l, B shows a question mark instead of its level and vessel 3 is full.",
  );
  const one = scene([{ type: "jug", capacity: 10, label: "K" }], [{ levels: [7] }], {
    unit: "dl",
    liquid: "white",
    marks: 1,
  });
  assert.equal(
    containers.describe(one),
    "A jug that holds 10 dl, named K, with white liquid; it has a mark every 1 dl, every fifth mark longer. Now K holds 7 dl.",
  );
  assert.equal(
    containers.describe(
      scene([{ type: "glass", capacity: 4 }], [{ levels: ["?"], label: "1" }], { amounts: true }),
    ),
    "A glass that holds 4, with blue liquid; the amount in it is written on it. Row 1: the vessel shows a question mark instead of its level.",
  );
  assert.equal(
    containers.describe(
      scene(
        [
          { type: "tank", capacity: 60 },
          { type: "bottle", capacity: 2 },
        ],
        [{ levels: [40, 2] }],
        { marks: 20 },
      ),
    ),
    "2 vessels side by side with blue liquid: vessel 1, a tank that holds 60; vessel 2, a bottle that holds 2; each vessel has a mark every 20 units. Now vessel 1 holds 40 and vessel 2 is full with 2.",
  );
});

test("every limit refuses with its path", () => {
  const jugs = [
    { type: "jug", capacity: 5 },
    { type: "jug", capacity: 3 },
  ];
  const at = (more: Obj) => scene(jugs, [{ levels: [5, 0] }], more);
  const vessel = (more: Obj) => scene([{ type: "jug", capacity: 5, ...more }], [{ levels: [5] }]);
  const step = (more: Obj) => scene(jugs, [{ levels: [5, 0], ...more }]);
  const pour = (p: unknown, pours?: unknown) =>
    scene(jugs, [{ levels: [5, 0] }, { pours: pours ?? [p], levels: ["?", "?"] }]);
  const colours =
    "must be a colour: red, orange, yellow, green, blue, purple, pink, brown, gray, white, black";
  const marks =
    "marks: must be true (a mark for every unit), false, or a whole number of units from 1 to 50 between marks";
  const cases: [Obj, string][] = [
    [at({ size: 2 }), "scene.size: not a member of this kind"],
    [at({ unit: "litres" }), "unit: at most 5 characters"],
    [at({ unit: 3 }), "unit: must be a text"],
    [at({ liquid: "teal" }), `liquid: ${colours}`],
    [at({ amounts: "yes" }), "amounts: must be true or false"],
    [at({ marks: 0 }), marks],
    [at({ marks: 51 }), marks],
    [at({ marks: 1.5 }), marks],
    [at({ marks: "1" }), marks],
    [{ kind: "containers", steps: [{ levels: [] }] }, "vessels: must be a list"],
    [scene([], [{ levels: [] }]), "vessels: must hold at least 1"],
    [
      scene(
        Array.from({ length: 6 }, () => ({ type: "glass", capacity: 1 })),
        [{ levels: [0, 0, 0, 0, 0, 0] }],
      ),
      "vessels: must hold at most 5",
    ],
    [scene([3], [{ levels: [0] }]), "vessels[0]: must be a vessel with a type and a capacity"],
    [vessel({ size: 2 }), "vessels[0].size: not a member of this kind"],
    [vessel({ type: "cup" }), "vessels[0].type: must be one of jug, glass, bottle, bucket, tank"],
    [vessel({ capacity: 0 }), "vessels[0].capacity: must be from 1 to 100"],
    [vessel({ capacity: 101 }), "vessels[0].capacity: must be from 1 to 100"],
    [vessel({ capacity: 2.5 }), "vessels[0].capacity: must be a whole number"],
    [vessel({ label: "ABCD" }), "vessels[0].label: at most 3 characters"],
    [vessel({ ask: false }), "vessels[0].ask: must be true, or left out"],
    [vessel({ color: "gold" }), `vessels[0].color: ${colours}`],
    [scene(jugs, undefined as unknown as Obj[]), "steps: must be a list"],
    [scene(jugs, []), "steps: must hold at least 1"],
    [
      scene(
        jugs,
        Array.from({ length: 7 }, () => ({ levels: [5, 0] })),
      ),
      "steps: must hold at most 6",
    ],
    [scene(jugs, [3]), "steps[0]: must be a step with the levels of the vessels"],
    [step({ note: "x" }), "steps[0].note: not a member of this kind"],
    [step({ label: "Step 1!" }), "steps[0].label: at most 6 characters"],
    [scene(jugs, [{}]), "steps[0].levels: must be a list"],
    [
      scene(jugs, [{ levels: [5] }]),
      "steps[0].levels: must hold one level for each of the 2 vessels",
    ],
    [
      scene(jugs, [{ levels: [6, 0] }]),
      'steps[0].levels[0]: must be a whole number from 0 to 5, or "?"',
    ],
    [
      scene(jugs, [{ levels: [-1, 0] }]),
      'steps[0].levels[0]: must be a whole number from 0 to 5, or "?"',
    ],
    [
      scene(jugs, [{ levels: [2.5, 0] }]),
      'steps[0].levels[0]: must be a whole number from 0 to 5, or "?"',
    ],
    [
      scene(jugs, [{ levels: [5, "x"] }]),
      'steps[0].levels[1]: must be a whole number from 0 to 3, or "?"',
    ],
    [
      scene(jugs, [{ levels: [2, 0] }]),
      "steps[0].levels[0]: a vessel neither empty nor full cannot be read; set marks or amounts",
    ],
    [
      scene(jugs, [{ levels: [3, 0] }], { marks: 2 }),
      "steps[0].levels[0]: stands between two marks, one every 2; set amounts, or a level on a mark",
    ],
    [
      step({ pours: [{ from: 1, to: 2 }] }),
      "steps[0].pours: the first step is the start; it has no pours",
    ],
    [pour(undefined, []), "steps[1].pours: must hold at least 1"],
    [
      pour(
        undefined,
        Array.from({ length: 4 }, () => ({ from: 1, to: 2 })),
      ),
      "steps[1].pours: must hold at most 3",
    ],
    [pour(3), "steps[1].pours[0]: must be a pour, from and to"],
    [pour({ from: 1, to: 2, speed: 1 }), "steps[1].pours[0].speed: not a member of this kind"],
    [
      pour({ from: 3, to: 2 }),
      `steps[1].pours[0].from: must be a vessel's number, 1 to 2, or "tap"`,
    ],
    [
      pour({ from: "sink", to: 2 }),
      `steps[1].pours[0].from: must be a vessel's number, 1 to 2, or "tap"`,
    ],
    [pour({ from: 1, to: 0 }), `steps[1].pours[0].to: must be a vessel's number, 1 to 2, or "out"`],
    [
      pour({ from: 1, to: "tap" }),
      `steps[1].pours[0].to: must be a vessel's number, 1 to 2, or "out"`,
    ],
    [pour({ from: 1, to: 1 }), "steps[1].pours[0].to: must be another vessel than from"],
    [pour({ from: "tap", to: "out" }), "steps[1].pours[0]: the tap pours into a vessel, not out"],
    [pour({ from: 1, to: 2, amount: 0 }), "steps[1].pours[0].amount: must be from 1 to 100"],
    [pour({ from: 1, to: 2, label: "1234567" }), "steps[1].pours[0].label: at most 6 characters"],
    [
      scene([{ type: "glass", capacity: 100 }], [{ levels: [0] }], { marks: true }),
      "vessels[0].capacity: too many marks for its size; leave marks out, or use smaller capacities",
    ],
    [
      scene(
        Array.from({ length: 5 }, () => ({ type: "tank", capacity: 100 })),
        [{ levels: [0, 0, 0, 0, 0] }],
      ),
      "vessels: too wide side by side; use fewer or narrower vessels, or shorter labels",
    ],
  ];
  for (const [s, problem] of cases)
    assert.ok(checked(s).includes(problem), `${problem}\n got: ${checked(s).join(" | ")}`);
});

test("the examples pass, keep to the width and give the same bytes each time", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/containers.json"), "utf8"),
  ) as Obj[];
  assert.equal(scenes.length, 33);
  for (const s of scenes) assert.equal(drawn(s), drawn(structuredClone(s)));
});

test("a full vessel with no marks and no amounts is full to its rim", () => {
  const scene = (more: Obj) => ({
    kind: "containers",
    vessels: [{ type: "jug", capacity: 8 }],
    steps: [{ levels: [8] }],
    ...more,
  });
  const top = (svg: string) => surfaceOf(pieces(svg)[0]!);
  const [plain, marked, written] = [{}, { marks: true }, { amounts: true }].map((more) =>
    top(drawn(scene(more))),
  );
  assert.equal(marked, written);
  assert.equal(Math.round((marked! - plain!) * 10) / 10, 7.5);
});

test("an arrow into a vessel and an arrow out of it stand apart along its mouth, and do not cross", () => {
  const ends = (pours: Obj[], levels: number[]) => {
    const svg = drawn({
      kind: "containers",
      amounts: true,
      vessels: [
        { type: "bucket", capacity: 11 },
        { type: "jug", capacity: 8 },
        { type: "jug", capacity: 5 },
      ],
      steps: [{ levels: [5, 5, 2] }, { levels, pours }],
    });
    return [
      ...svg.matchAll(
        /d="M([\d.]+) [\d.]+C[\d.]+ [\d.]+ [\d.]+ [\d.]+ ([\d.]+) [\d.]+"[^>]*class="pour"/g,
      ),
    ].map((m) => ({ from: Number(m[1]), to: Number(m[2]) }));
  };
  // From C into B and from B into A: B takes on its right and gives on its left.
  const [first, second] = ends(
    [
      { from: 2, to: 1 },
      { from: 3, to: 2 },
    ],
    [10, 2, 0],
  );
  assert.ok(second!.to - first!.from >= 24, `${second!.to} and ${first!.from}`);
  // From C into B and from A into C, both to the left of C: the longer one lands further right.
  const [short, long] = ends(
    [
      { from: 3, to: 2 },
      { from: 1, to: 3 },
    ],
    [0, 7, 5],
  );
  assert.ok(long!.to - short!.from >= 24, `${long!.to} and ${short!.from}`);
  // To and fro between two vessels: the later arrow is the outer at both.
  const [there, back] = ends(
    [
      { from: 1, to: 2 },
      { from: 2, to: 1 },
    ],
    [10, 0, 2],
  );
  assert.ok(back!.to < there!.from && there!.to < back!.from);
  // Two arrows into one vessel, as before, meet at its middle.
  const [left, right] = ends(
    [
      { from: 1, to: 2, amount: 1 },
      { from: 3, to: 2, amount: 1 },
    ],
    [4, 7, 1],
  );
  assert.equal(Math.round(right!.to - left!.to), 16);
});
