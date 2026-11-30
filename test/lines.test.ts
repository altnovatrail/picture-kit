import assert from "node:assert/strict";
import { test } from "node:test";
import {
  answersOf,
  askedSlot,
  crossingsOf,
  endsOf,
  hundredths,
  type LinesScene,
  lines,
  placesOf,
  puzzleOf,
  sumLines,
} from "../src/kinds/lines.ts";
import {
  boundOf,
  type Filling,
  fillings,
  meeting,
  offSegment,
  relabellings,
  rowsOf,
  sharedKnown,
} from "../src/kinds/lines-parts.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { examples, uses } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  lines.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = lines.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: lines, slots, dots, things' spots, tags, cards, lattice dots. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;

function variant(base: Obj, change: (s: Obj & Record<string, never>) => void): Obj {
  const s = structuredClone(base);
  change(s as never);
  return s;
}

/** Two lines with sums, a corner open between them and "?" on the first. */
const chain: Obj = {
  kind: "lines",
  points: [
    { at: [0, 2], slot: 7 },
    { at: [3, 2], slot: { ask: true } },
    { at: [6, 2], slot: null },
    { at: [6, 5], slot: 5 },
    { at: [6, 8], slot: 4 },
  ],
  lines: [
    { through: [0, 1, 2], sum: 20 },
    { through: [2, 3, 4], sum: 17 },
  ],
};

/** Three lines through a centre, one sum they share, cards to place. */
const star: Obj = {
  kind: "lines",
  points: [
    { at: [4, 4], slot: { ask: true } },
    { at: [4, 2], slot: 3 },
    { at: [4, 0], slot: 5 },
    { at: [2, 5], slot: null },
    { at: [0, 6], slot: null },
    { at: [6, 5], slot: null },
    { at: [8, 6], slot: null },
  ],
  lines: [{ through: [0, 1, 2] }, { through: [0, 3, 4] }, { through: [0, 5, 6] }],
  sum: "equal",
  pool: [1, 2, 4, 6, 7],
  facts: { values: [4, 3, 5, 1, 7, 2, 6] },
};

/** A triangle with the middles of two sides, its points named. */
const triangle: Obj = {
  kind: "lines",
  points: [
    { at: [0, 0], name: "A" },
    { at: [3, 0], name: "B" },
    { at: [6, 0], name: "C" },
    { at: [1.5, 3], name: "D" },
    { at: [4.5, 3], name: "E" },
    { at: [3, 6], name: "F" },
  ],
  lines: [{ through: ["A", "B", "C"] }, { through: ["A", "D", "F"] }, { through: ["C", "E", "F"] }],
};

/** Points on a circle, one of them a tree, and a diameter that runs on. */
const ring: Obj = {
  kind: "lines",
  points: [
    { at: { on: 0, angle: 0 }, name: "A" },
    { at: { on: 0, angle: 90 } },
    { at: { on: 0, angle: 180 }, thing: "nature.tree" },
    { at: { on: 0, angle: 270 } },
  ],
  lines: [
    { circle: { centre: [3, 3], radius: 2 }, through: [0, 1, 2, 3], dashed: true, color: "blue" },
    { through: [0, 2], run: true },
  ],
};

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  const scenes = examples("lines") as Obj[];
  assert.ok(scenes.length >= 14);
  for (const [i, scene] of scenes.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 650, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
  }
});

test("every line, slot, dot, thing, tag, card and lattice dot is drawn once", () => {
  const two = paint(chain).svg;
  assert.equal(drawn(two, "line"), 2);
  assert.equal(drawn(two, "slot"), 5);
  assert.equal(drawn(two, "tag"), 2);
  for (const label of ["7", "5", "4", "?", "20", "17"]) assert.ok(two.includes(`>${label}</text>`));
  // The slot that asks is drawn dashed.
  assert.equal(two.split('stroke-dasharray="5 4"').length - 1, 1);
  const three = paint(star).svg;
  assert.equal(drawn(three, "line"), 3);
  assert.equal(drawn(three, "slot"), 7);
  assert.equal(drawn(three, "card"), 5);
  assert.ok(three.includes(">The numbers on each line add up to the same sum.</text>"));
  const round = paint(ring).svg;
  assert.equal(drawn(round, "line"), 2);
  assert.ok(round.includes("<circle") && round.includes('stroke-dasharray="8 6"'));
  assert.equal(drawn(round, "dot"), 3);
  assert.equal(drawn(round, "spot"), 1);
  assert.equal(uses(round, "1f333"), 1);
  assert.ok(round.includes(">A</text>"));
  const grid = paint({
    kind: "lines",
    lattice: true,
    points: [{ at: [0, 0] }, { at: [3, 2] }],
  }).svg;
  assert.equal(drawn(grid, "lattice"), 4 * 3);
  assert.equal(drawn(grid, "dot"), 2);
});

test("a circle with a sum has its tag beside it, and a wide picture shrinks to fit", () => {
  const wheel: Obj = {
    kind: "lines",
    points: [0, 120, 240].map((angle, i) => ({
      at: { on: 0, angle },
      slot: [3, { ask: true }, 5][i],
    })),
    lines: [{ circle: { centre: [3, 3], radius: 2 }, through: [0, 1, 2], sum: 12 }],
  };
  const round = paint(wheel);
  assert.equal(drawn(round.svg, "tag"), 1);
  assert.ok(round.svg.includes(">12</text>"));
  assert.ok(lines.describe(wheel).includes("its sum 12 in a tag beside it, up to the right"));
  // The tag stands up to the right of the circle, past its top.
  const tag = /class="tag" x="([\d.]+)" y="([\d.]+)"/.exec(round.svg);
  assert.ok(tag && Number(tag[1]) > 3 * 64 && Number(tag[2]) < 3 * 64 - 2 * 64);
  const long: Obj = {
    kind: "lines",
    points: [
      { at: [0, 0], slot: 1, name: "A" },
      { at: [10, 0], slot: 3 },
      { at: [20, 0], slot: { ask: true } },
    ],
    lines: [{ through: [0, 1, 2], sum: 1000, run: true }],
  };
  const wide = paint(long);
  assert.ok(wide.width <= 640 && wide.width > 600, `${wide.width} wide`);
});

test("the points stand at their places, to scale, and a line is drawn from end to end", () => {
  const a = paint(triangle);
  const dots = [...a.svg.matchAll(/class="dot" cx="([\d.]+)" cy="([\d.]+)"/g)].map((m) => [
    Number(m[1]),
    Number(m[2]),
  ]);
  // A at (0, 0), B at (3, 0), F at (3, 6): B is as far from A across as F is below B, halved.
  const [pa, pb, , , , pf] = dots as [number, number][] as [
    [number, number],
    [number, number],
    unknown,
    unknown,
    unknown,
    [number, number],
  ];
  assert.equal(pb[1], pa[1]);
  assert.ok(Math.abs(pf[1] - pb[1] - 2 * (pb[0] - pa[0])) < 0.01);
  const s = triangle as unknown as LinesScene;
  const places = placesOf(s);
  const [from, to] = endsOf(s, places, 1);
  assert.deepEqual([from, to], [places[0], places[5]]);
  // A line that runs on goes past a dot half a step, and past a thing farther.
  const r = ring as unknown as LinesScene;
  const [top, bottom] = endsOf(r, placesOf(r), 1);
  assert.ok(Math.abs(top.y - 0.5) < 1e-9 && Math.abs(bottom.y - 5.9) < 1e-9);
  const p = placesOf(r);
  assert.ok(Math.abs(p[1]!.x - 5) < 1e-9 && Math.abs(p[1]!.y - 3) < 1e-9);
});

test("the words say every point, line, sum and card", () => {
  assert.equal(
    lines.describe(chain),
    '5 points and 2 lines, drawn to scale at their places. A place is (x, y), in steps of the grid, x counted to the right and y down. A slot showing 7 at (0, 2); a slot with "?" at (3, 2); an empty slot at (6, 2); a slot showing 5 at (6, 5); a slot showing 4 at (6, 8). Line 1, a straight line through the point at (0, 2), the point at (3, 2) and the point at (6, 2), its sum 20 in a tag at its end; line 2, a straight line through the point at (6, 2), the point at (6, 5) and the point at (6, 8), its sum 17 in a tag at its end.',
  );
  assert.equal(
    lines.describe(star),
    '7 points and 3 lines, drawn to scale at their places. A place is (x, y), in steps of the grid, x counted to the right and y down. A slot with "?" at (4, 4); a slot showing 3 at (4, 2); a slot showing 5 at (4, 0); an empty slot at (2, 5); an empty slot at (0, 6); an empty slot at (6, 5); an empty slot at (8, 6). Line 1, a straight line through the point at (4, 4), the point at (4, 2) and the point at (4, 0); line 2, a straight line through the point at (4, 4), the point at (2, 5) and the point at (0, 6); line 3, a straight line through the point at (4, 4), the point at (6, 5) and the point at (8, 6). Written beneath: the numbers on each line add up to the same sum. Below are number cards to place in the open slots, each card once: 1, 2, 4, 6 and 7.',
  );
  assert.equal(
    lines.describe(ring),
    "4 points and 2 lines, drawn to scale at their places. A place is (x, y), in steps of the grid, x counted to the right and y down. A, a dot on the circle of line 1, 0 degrees clockwise from its top; a dot on the circle of line 1, 90 degrees clockwise from its top; a tree on the circle of line 1, 180 degrees clockwise from its top; a dot on the circle of line 1, 270 degrees clockwise from its top. Line 1, a dashed blue circle with its centre at (3, 3) and radius 2, through A, the point at 90 degrees on circle 1, the point at 180 degrees on circle 1 and the point at 270 degrees on circle 1; line 2, a straight line through A and the point at 180 degrees on circle 1, running on past both ends.",
  );
  assert.equal(
    lines.describe({
      kind: "lines",
      lattice: true,
      points: [{ at: [1, 0], slot: { value: "A", fill: "yellow" } }, { at: [3, 2] }],
    }),
    '2 points, drawn to scale at their places. A place is (x, y), in steps of the grid, x counted to the right and y down. Faint dots mark every whole place from (1, 0) to (3, 2). A slot showing "A" on yellow at (1, 0); a dot at (3, 2).',
  );
  const tagged = {
    kind: "lines",
    points: [
      { at: [0, 0], slot: 2 },
      { at: [4, 0], slot: { ask: true } },
      { at: [2, 3], slot: 5 },
      { at: [4, 3], thing: "nature.tree" },
    ],
    lines: [{ through: [0, 1], sum: 9 }, { through: [1, 2] }],
    sum: 12,
  };
  assert.match(
    lines.describe(tagged),
    /Written beneath: each line with no sum of its own adds up to 12\.$/,
  );
  assert.match(lines.describe(tagged), /a tree at \(4, 3\)/);
  assert.ok(paint(tagged).svg.includes(">Each line with no sum of its own adds up to 12.</text>"));
  const asked = {
    ...star,
    sum: { ask: true },
    points: (star.points as Obj[]).map((p, i) => (i === 0 ? { ...p, slot: 4 } : p)),
  };
  assert.ok(paint(asked).svg.includes(">The numbers on each line add up to ?.</text>"));
});

test("rows, crossings and the moves that keep lines are counted from the places", () => {
  const nine = [0, 2, 4].flatMap((y) => [0, 2, 4].map((x) => ({ x, y })));
  assert.equal(rowsOf(nine, 3).length, 8);
  assert.equal(rowsOf(nine, 2).length, 8 + 12);
  const crossing = {
    kind: "lines",
    points: [
      { at: [0, 0] },
      { at: [4, 4] },
      { at: [0, 4] },
      { at: [4, 0] },
      { at: [2, 2] },
      { at: [6, 2] },
    ],
    lines: [{ through: [0, 4, 1] }, { through: [2, 3] }, { through: [4, 5] }],
  } as unknown as LinesScene;
  // The diagonals meet at the point (2, 2), which the first lists: there they cross; the third
  // line starts at it, on the first and not the second, and crosses neither.
  assert.deepEqual(crossingsOf(crossing), [[0, 1]]);
  const meet = {
    ...crossing,
    lines: [{ through: [0, 4, 1] }, { through: [2, 4, 3] }],
  } as LinesScene;
  assert.deepEqual(crossingsOf(meet), []);
  assert.equal(meeting({ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 1 }, { x: 2, y: 1 }), undefined);
  assert.equal(offSegment({ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }), 1);
  // The triangle's six points keep its three lines under its six turns and flips.
  assert.deepEqual(
    relabellings(
      6,
      [
        [0, 1, 2],
        [0, 3, 5],
        [2, 4, 5],
      ],
      1000000,
    ),
    { ways: 6, stopped: false },
  );
  assert.deepEqual(
    relabellings(
      4,
      [
        [0, 1],
        [2, 3],
      ],
      1000000,
    ),
    { ways: 8, stopped: false },
  );
  assert.equal(
    relabellings(
      6,
      [
        [0, 1, 2],
        [0, 3, 5],
        [2, 4, 5],
      ],
      3,
    ).stopped,
    true,
  );
  assert.ok(hundredths(5.1) && hundredths(0.07) && !hundredths(0.125));
});

test("the slots fill so that every line adds up, and the search stops at its bound", () => {
  const s = star as unknown as LinesScene;
  assert.equal(askedSlot(s), 0);
  assert.deepEqual(sumLines(s), [0, 1, 2]);
  const found = answersOf(s, (f) => f.values[0]);
  assert.deepEqual([...found.values], [4]);
  // Two ways: the pairs 1 and 7, 2 and 6 on either arm, each pair either way round.
  assert.equal(found.count, 8);
  const p = puzzleOf(chain as unknown as LinesScene);
  assert.equal(sharedKnown(p), undefined);
  assert.equal(boundOf(p, 1), 20);
  assert.equal(boundOf(p, 2), 17);
  const seen: Filling[] = [];
  assert.equal(
    fillings(p, 1000000, (f) => seen.push(f)),
    false,
  );
  assert.deepEqual(seen, [{ values: [7, 5, 8, 5, 4] }]);
  assert.equal(
    fillings(p, 3, () => {}),
    true,
  );
  // A line of numbers alone tells the sum the others share; no line adds up when it cannot.
  const full = { values: [1, 2, undefined], lines: [{ slots: [0, 1] }, { slots: [0, 2] }] };
  assert.equal(sharedKnown(full), 3);
  const shared: number[] = [];
  fillings(full, 100, (f) => shared.push(f.values[2]!, f.shared!));
  assert.deepEqual(shared, [2, 3]);
  const never = { values: [1, 2, 4], lines: [{ slots: [0, 1], sum: 5 }] };
  let none = 0;
  fillings(never, 100, () => none++);
  assert.equal(none, 0);
  // With the shared sum unknown at the start, the first line filled sets it.
  const open = {
    values: [undefined, undefined],
    lines: [{ slots: [0] }, { slots: [1] }],
    pool: [3, 3, 5],
  };
  const sums: number[] = [];
  fillings(open, 100, (f) => sums.push(f.shared!));
  assert.deepEqual(sums, [3]);
});

test("every limit refuses with its path", () => {
  const point = (base: Obj, i: number, change: Obj) =>
    variant(base, (s) => Object.assign((s.points as unknown as Obj[])[i]!, change));
  const line = (base: Obj, k: number, change: Obj) =>
    variant(base, (s) => Object.assign((s.lines as unknown as Obj[])[k]!, change));
  const at = (base: Obj, i: number, change: Obj) =>
    variant(base, (s) => Object.assign((s.points as unknown as Obj[])[i]!.at as Obj, change));
  const cases: [Obj, string][] = [
    [
      variant(chain, (s) => Object.assign(s, { colour: 1 })),
      "scene.colour: not a member of this kind",
    ],
    [variant(chain, (s) => Object.assign(s, { points: [] })), "points: must hold at least 1"],
    [
      {
        kind: "lines",
        points: Array.from({ length: 26 }, (_, i) => ({ at: [i % 6, Math.floor(i / 6)] })),
      },
      "points: must hold at most 25",
    ],
    [
      variant(chain, (s) => {
        (s.points as unknown as unknown[])[0] = 1;
      }),
      'points[0]: must be a point, as {"at": [2, 1], "slot": 5}',
    ],
    [point(chain, 0, { size: 1 }), "points[0].size: not a member of a point"],
    [point(chain, 0, { at: [1] }), "points[0].at: must be a place [x, y], as [2, 1.5]"],
    [
      point(chain, 0, { at: [21, 0] }),
      "points[0].at[0]: must be a number from 0 to 20, with at most two decimals",
    ],
    [
      point(chain, 0, { at: [0.125, 0] }),
      "points[0].at[0]: must be a number from 0 to 20, with at most two decimals",
    ],
    [at(ring, 0, { r: 1 }), "points[0].at.r: not a member of a place on a circle"],
    [at(ring, 0, { on: 20 }), "points[0].at.on: must be from 0 to 15"],
    [
      at(ring, 0, { angle: 360 }),
      "points[0].at.angle: must be degrees clockwise from the top, from 0 to under 360, with at most two decimals",
    ],
    [at(ring, 0, { on: 1 }), "points[0].at.on: lines[1] is no circle to stand on"],
    [
      point(triangle, 0, { name: "a" }),
      'points[0].name: must be a capital letter, maybe with a digit, as "A" or "P2"',
    ],
    [point(triangle, 1, { name: "A" }), 'points[1].name: "A" names points[0] too'],
    [point(chain, 0, { slot: 1000 }), "points[0].slot: must be from 0 to 999"],
    [
      point(chain, 0, { thing: "nature.tree" }),
      "points[0].thing: a slot holds its thing; give the slot the thing",
    ],
    [point(triangle, 0, { thing: "tree" }), 'points[0].thing: "tree" is not an object of the list'],
    [variant(triangle, (s) => Object.assign(s, { lines: [] })), "lines: must hold at least 1"],
    [
      variant(triangle, (s) => {
        (s.lines as unknown as unknown[])[0] = 1;
      }),
      'lines[0]: must be a line, as {"through": [0, 1, 2]}',
    ],
    [line(triangle, 0, { width: 1 }), "lines[0].width: not a member of a line"],
    [line(triangle, 0, { through: ["A"] }), "lines[0].through: must hold at least 2"],
    [line(triangle, 0, { through: ["A", "A", "B"] }), "lines[0].through: names a point twice"],
    [
      line(triangle, 0, { through: ["A", "Z"] }),
      "lines[0].through[1]: must be the index of one of points, or its name",
    ],
    [line(ring, 0, { circle: 3 }), 'lines[0].circle: must be {"centre": [x, y], "radius": r}'],
    [
      line(ring, 0, { circle: { centre: [3, 3], radius: 2, c: 1 } }),
      "lines[0].circle.c: not a member of a circle",
    ],
    [
      line(ring, 0, { circle: { centre: [3, 3], radius: 11 } }),
      "lines[0].circle.radius: must be a number from 0.5 to 10, with at most two decimals",
    ],
    [line(ring, 0, { run: true }), "lines[0].run: a circle has no ends to run on past"],
    [line(triangle, 0, { run: 1 }), "lines[0].run: must be true, or left out"],
    [line(triangle, 0, { dashed: 1 }), "lines[0].dashed: must be true, or left out"],
    [line(triangle, 0, { color: "teal" }), "lines[0].color: must be a colour"],
    [line(chain, 0, { sum: 10000 }), "lines[0].sum: must be from 0 to 9999"],
    [
      variant(triangle, (s) => Object.assign(s, { lattice: 1 })),
      "lattice: must be true, or left out",
    ],
    [
      variant(triangle, (s) => Object.assign(s, { lattice: true })),
      "points[3].at: on a lattice, a point stands at a whole place",
    ],
    [
      variant(star, (s) => Object.assign(s, { sum: "same" })),
      'sum: must be a number, "equal", or {"ask": true}',
    ],
    [variant(star, (s) => Object.assign(s, { sum: 10000 })), "sum: must be from 0 to 9999"],
    [
      variant(triangle, (s) => {
        Object.assign((s.points as unknown as Obj[])[1]!, { at: [0.3, 0] });
        delete s.lines;
      }),
      "points[1]: stands where points[0] does; keep points half a step apart",
    ],
    [
      variant(ring, (s) => {
        (s.points as unknown as Obj[]).push({ at: [3, 0.5] });
        ((s.lines as unknown as Obj[])[0]!.through as number[]).push(4);
      }),
      "lines[0].through: points[4] is not on its circle",
    ],
    [
      variant(ring, (s) => {
        (s.points as unknown as Obj[]).push({ at: [4.8, 3.9] });
      }),
      "lines[0]: its circle runs through points[4], which it does not list",
    ],
    [
      point(triangle, 1, { at: [3, 0.5] }),
      "lines[0].through: points[1] is off the straight line from points[0] to points[2]",
    ],
    [
      line(triangle, 1, { through: ["A", "F"] }),
      "lines[1]: runs through points[3], which it does not list",
    ],
    [
      variant(triangle, (s) => {
        (s.lines as unknown as Obj[]).push({ through: ["C", "B", "A"] });
      }),
      "lines[3]: runs through the points lines[0] does",
    ],
    [
      variant(triangle, (s) => {
        (s.points as unknown as Obj[]).push({ at: [9, 0], name: "G" });
        (s.lines as unknown as Obj[]).push({ through: ["C", "G"] });
      }),
      "lines[3]: runs along lines[0], or on from its end; draw them as one line",
    ],
    [
      variant(triangle, (s) => {
        (s.points as unknown as Obj[]).push({ at: [3, 3.1] });
        delete s.lines;
      }),
      "points[6]: is all but in a row with points[3] and points[4]; put it in the row or move it off",
    ],
    [
      {
        kind: "lines",
        points: [{ at: [0, 0] }, { at: [4, 0] }, { at: [2, 0.7] }, { at: [2, 4] }],
        lines: [{ through: [0, 1] }, { through: [3, 2], run: true }],
      },
      "lines[1]: runs on to just short of lines[0]; let it cross or stop it shorter",
    ],
    [
      {
        kind: "lines",
        points: [
          { at: [0, 0] },
          { at: [4, 4] },
          { at: [0, 4] },
          { at: [4, 0] },
          { at: [2, 0] },
          { at: [2, 4] },
        ],
        lines: [{ through: [0, 1] }, { through: [2, 3] }, { through: [4, 5] }],
      },
      "lines[2]: crosses lines[0] at or near where lines[1] crosses lines[0]; move one, so that each crossing is of two lines",
    ],
    [line(triangle, 0, { sum: 3 }), "lines[0].sum: the line holds no slot to add up"],
    [
      variant(chain, (s) => Object.assign(s, { sum: 3 })),
      "sum: no line with slots is left without a sum of its own to take it",
    ],
    [
      point(chain, 0, { slot: "A" }),
      "points[0].slot: a line adds up numbers; give a number, or leave it empty",
    ],
    [
      point(chain, 0, { slot: { thing: "nature.tree" } }),
      "points[0].slot: a line adds up numbers, not things",
    ],
    [
      point(star, 3, { slot: { ask: true } }),
      'points: a picture asks one "?", in a slot or as the sum',
    ],
    [
      variant(star, (s) => {
        delete s.sum;
        delete s.facts;
        delete s.pool;
      }),
      "points[0].slot: asks a number, and no line has a sum to fix it",
    ],
    [
      variant(chain, (s) => {
        delete (s.lines as unknown as Obj[])[1]!.sum;
      }),
      "lines[1]: holds slots and shows no sum; give it one, or give sum for every such line",
    ],
    [
      variant(star, (s) => Object.assign(s, { pool: [1, 2, 4, 6, 1000] })),
      "pool[4]: must be from 0 to 999",
    ],
    [
      variant(star, (s) => Object.assign(s, { pool: [1, 2] })),
      "pool: holds 2 cards for 5 open slots",
    ],
    [
      variant(star, (s) => {
        delete s.pool;
        delete s.facts;
      }),
      "points[0].slot: lies on no line whose sum is known, and there is no pool; nothing bounds it",
    ],
    [
      variant(star, (s) => Object.assign(s, { facts: 1 })),
      "facts: must hold values, a number for each slot and null for each other point",
    ],
    [
      variant(star, (s) => Object.assign(s.facts as unknown as Obj, { more: 1 })),
      "facts.more: not a member of the facts of lines",
    ],
    [
      variant(star, (s) => Object.assign(s.facts as unknown as Obj, { values: [1] })),
      "facts.values: must hold at least 7",
    ],
    [
      variant(triangle, (s) =>
        Object.assign(s, { facts: { values: [1, null, null, null, null, null] } }),
      ),
      "facts.values[0]: points[0] is no slot; give null",
    ],
    [
      variant(star, (s) =>
        Object.assign(s.facts as unknown as Obj, { values: [4, 2, 5, 1, 7, 2, 6] }),
      ),
      "facts.values[1]: points[1] shows 3, not 2",
    ],
    [
      variant(star, (s) =>
        Object.assign(s.facts as unknown as Obj, { values: [4, 3, 5, 1, 6, 2, 6] }),
      ),
      "facts.values: lines[1] adds up to 11, not 12, the sum the lines share",
    ],
    [
      variant(chain, (s) => Object.assign(s, { facts: { values: [7, 6, 8, 5, 4] } })),
      "facts.values: lines[0] adds up to 21, not 20",
    ],
    [
      variant(star, (s) =>
        Object.assign(s.facts as unknown as Obj, { values: [4, 3, 5, 0, 8, 2, 6] }),
      ),
      "facts.values[3]: 0 goes in an open slot, but no card of the pool is left with it",
    ],
    [
      variant(star, (s) => {
        Object.assign(s, { pool: [1, 2, 4, 6, 9] });
        delete s.facts;
      }),
      "points[0].slot: no way to fill the slots makes every line add up",
    ],
    [
      variant(star, (s) => {
        Object.assign((s.points as unknown as Obj[])[1]!, { slot: null });
        Object.assign(s, { pool: [1, 2, 3, 4, 6, 7] });
        delete s.facts;
      }),
      'points[0].slot: the picture allows each of 1, 4 and 7 for the "?"; show one more number',
    ],
    [
      variant(chain, (s) => {
        (s.points as unknown as Obj[]).push({ at: [20, 0], slot: 1 }, { at: [20, 0.6], slot: 1 });
      }),
      "points[6]: stands too near points[5] to draw them apart; move them apart or the other points nearer",
    ],
    [
      {
        kind: "lines",
        points: [
          { at: [2, 2], name: "A" },
          { at: [0, 0] },
          { at: [4, 4] },
          { at: [2, 0] },
          { at: [2, 4] },
          { at: [0, 2] },
          { at: [4, 2] },
          { at: [4, 0] },
          { at: [0, 4] },
        ],
        lines: [
          { through: [1, 0, 2], run: true },
          { through: [3, 0, 4], run: true },
          { through: [5, 0, 6], run: true },
          { through: [7, 0, 8], run: true },
        ],
      },
      "points[0].name: no room beside the point for its name",
    ],
  ];
  for (const [scene, problem] of cases) {
    const problems = refuse(JSON.parse(JSON.stringify(scene)));
    assert.equal(problems[0], problem, JSON.stringify(scene));
  }
});
