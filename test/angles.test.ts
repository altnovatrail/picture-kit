import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { angles } from "../src/kinds/angles.ts";
import {
  type AnglesScene,
  angleOf,
  chase,
  cornerOf,
  figureOf,
  heading,
  lettersOf,
  meaningOf,
  regularCorners,
  System,
  wrap,
} from "../src/kinds/angles-parts.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { drawnWords, examples, latin } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  angles.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = angles.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: shapes, lines, right marks, arcs, ticks, arrows, dots. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;
const texts = (svg: string) => [...svg.matchAll(/>([^<]+)<\/text>/g)].map((m) => m[1]);

const gallery = examples("angles") as Obj[];

/** A straight line AOB with a segment OC, the angle COB marked and AOC asked. */
const base: Obj = {
  kind: "angles",
  points: { A: [0, 6], O: [6, 6], B: [12, 6], C: [3, 1] },
  lines: [
    ["A", "O", "B"],
    ["O", "C"],
  ],
  angles: [
    { at: ["C", "O", "B"], label: "121°" },
    { at: ["A", "O", "C"], label: "?" },
  ],
};

/** A scene to change, its members open to the change. */
type Draft = {
  points: Record<string, unknown>;
  lines: unknown[][];
  angles: Record<string, unknown>[];
  [member: string]: unknown;
};

function variant(change: (s: Draft) => void, from: Obj = base): Obj {
  const s = structuredClone(from) as Draft;
  change(s);
  return s;
}

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  assert.ok(gallery.length >= 9);
  for (const [i, scene] of gallery.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 650, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
  }
});

test("every line, shape, mark and lettered point is drawn once", () => {
  const point = paint(gallery[1]!).svg;
  assert.equal(drawn(point, "line"), 4);
  assert.equal(drawn(point, "right"), 1);
  assert.equal(drawn(point, "arc"), 3);
  assert.equal(drawn(point, "dot"), 5);
  assert.deepEqual(texts(point), ["?", "80°", "115°", "O", "A", "B", "C", "D"]);
  const rhombus = paint(gallery[14]!).svg;
  assert.equal(drawn(rhombus, "shape"), 1);
  // The four sides of the shape and its diagonal.
  assert.equal(drawn(rhombus, "line"), 5);
  // One tick on each side; one arrow on each of the first pair, two on each of the second.
  assert.equal(drawn(rhombus, "tick"), 4);
  assert.equal(drawn(rhombus, "arrow"), 2 + 4);
  assert.equal(drawn(rhombus, "arc"), 2);
  // Two arcs, two arcs, three, three, and one for the angle asked.
  assert.equal(drawn(paint(gallery[15]!).svg, "arc"), 2 + 2 + 3 + 3 + 1);
  const tiles = paint(gallery[8]!).svg;
  assert.equal(drawn(tiles, "shape"), 3);
  // A square, a pentagon and a hexagon, two sides shared.
  assert.equal(drawn(tiles, "line"), 4 + 5 + 6 - 2);
  assert.equal(drawn(tiles, "dot"), 5);
  const octagons = paint(gallery[17]!).svg;
  assert.equal(drawn(octagons, "line"), 8 + 8 - 1);
  assert.equal(drawn(octagons, "dot"), 0);
  assert.deepEqual(texts(octagons), []);
  const star = paint(gallery[9]!).svg;
  assert.equal(drawn(star, "arc"), 5);
  assert.equal(drawn(star, "line"), 5);
});

test("a regular shape builds its corners clockwise from its side, and its angles are whole", () => {
  assert.deepEqual(
    [3, 4, 5, 6, 8, 9, 10, 12].map((n) => cornerOf(n)),
    [60, 90, 108, 120, 135, 140, 144, 150],
  );
  const square = regularCorners({ x: 0, y: 0 }, { x: 2, y: 0 }, 4);
  assert.deepEqual(
    square.map((p) => [Math.round(p.x * 1e6) / 1e6, Math.round(p.y * 1e6) / 1e6]),
    [
      [0, 0],
      [2, 0],
      [2, 2],
      [0, 2],
    ],
  );
  assert.equal(heading({ x: 0, y: 0 }, { x: 0, y: 1 }), 90);
  assert.equal(heading({ x: 0, y: 0 }, { x: -1, y: 0 }), 180);
  assert.equal(wrap(270), -90);
  assert.equal(wrap(-180), 180);
});

test("the labels read as sizes, a question mark, or a letter times a digit plus degrees", () => {
  assert.deepEqual(meaningOf("40°"), { degrees: 40 });
  assert.deepEqual(meaningOf("22.5°"), { degrees: 22.5 });
  assert.deepEqual(meaningOf("?"), { ask: true });
  assert.deepEqual(meaningOf("x"), { letter: "x", times: 1, plus: 0 });
  assert.deepEqual(meaningOf("2x"), { letter: "x", times: 2, plus: 0 });
  assert.deepEqual(meaningOf("x+30°"), { letter: "x", times: 1, plus: 30 });
  assert.deepEqual(meaningOf("3y-20°"), { letter: "y", times: 3, plus: -20 });
  for (const bad of ["0°", "180°", "40", "xy", "x+30", "X"])
    assert.equal(meaningOf(bad), undefined);
  assert.deepEqual(lettersOf(gallery[10] as AnglesScene), ["x"]);
});

test("the chase settles an angle from the marks, and leaves open what they do not fix", () => {
  const s = base as AnglesScene;
  const fig = figureOf(base, [])!;
  const { system, broken } = chase(s, fig);
  assert.equal(broken, undefined);
  assert.equal(Math.round(system.value(angleOf(fig, ["A", "O", "C"])!.expr)! * 1e6) / 1e6, 59);
  const open = { ...s, angles: [{ at: ["A", "O", "C"] }] } as AnglesScene;
  assert.equal(chase(open, fig).system.value(angleOf(fig, ["C", "O", "B"])!.expr), undefined);
  // A system takes a new equation, agrees with one it already holds, and says how far another is off.
  const sys = new System();
  assert.equal(sys.add({ c: new Map([["a", 1]]), base: 0 }, 5), 0);
  assert.equal(sys.add({ c: new Map([["a", 2]]), base: 0 }, 10), 0);
  assert.equal(sys.add({ c: new Map([["a", 1]]), base: 0 }, 7), 2);
});

test("the words say every point, shape, line, ray and mark, and never the angle asked", () => {
  assert.equal(
    angles.describe(base),
    "A figure of straight lines through the lettered points A, B, C and O, drawn roughly to size. Points on one straight line, in that order: A, O and B. Segment OC is drawn. Round O, going clockwise from the top, the rays point to B, A and C. Angle COB is marked 121°; angle AOC is marked a question mark.",
  );
  assert.equal(
    angles.describe(gallery[1]!),
    "A figure of straight lines through the lettered points A, B, C, D and O, drawn roughly to size. Segments OA, OB, OC and OD are drawn. Round O, going clockwise from the top, the rays point to A, B, C and D. Angle AOB is a right angle, with its square mark; angle BOC is marked 115°; angle COD is marked 80°; angle DOA is marked a question mark.",
  );
  assert.equal(
    angles.describe(gallery[14]!),
    "A figure of straight lines through the lettered points A, B, C and D, drawn roughly to size. A pink quadrilateral ABCD. Segment AC is drawn. Round A, going clockwise from the top, the rays point to D, C and B. AD and BC are marked parallel, with one arrow each. AB and DC are marked parallel, with two arrows each. AB, BC, CD and DA are marked equal, with one tick each. Angle ABC is marked 70°; angle CAD is marked a question mark.",
  );
  assert.equal(
    angles.describe(gallery[17]!),
    "A figure of straight lines with no lettered point, drawn roughly to size. Two shapes: the first, a purple regular octagon with no lettered corner; the second, a blue regular octagon with no lettered corner. The first and the second share a side. A regular shape has all its sides equal and all its angles equal.",
  );
  assert.equal(
    angles.describe(gallery[8]!),
    "A figure of straight lines through the lettered points A, B, C, D and O, drawn roughly to size. Three shapes: the first, a blue square with corners O, A, B and one more with no letter, going round; the second, a yellow regular pentagon with corners O, B, C and two more with no letter, going round; the third, a green regular hexagon with corners O, C, D and three more with no letter, going round. The first and the second share side BO; the second and the third share side CO. A regular shape has all its sides equal and all its angles equal. Round O, going clockwise from the top, the rays point to D, A, B and C. Angle DOA is marked a question mark.",
  );
  assert.equal(
    angles.describe(gallery[18]!),
    "A figure of straight lines through the lettered points A, B, C and D, drawn roughly to size. A green triangle ABC. Points on one straight line, in that order: A, D and C. Segment BD is drawn. Round B, going clockwise from the top, the rays point to A, D and C. AD, DB and BC are marked equal, with one tick each. Angle ABC is marked with two arcs; angle ACB is marked with two arcs; angle BAC is marked a question mark. Angles with the same number of arcs, two or more, are equal.",
  );
  assert.equal(
    angles.describe(gallery[10]!),
    "A figure of straight lines through the lettered points A, B, C and D, drawn roughly to size. An orange triangle ABC. Points on one straight line, in that order: B, C and D. Round C, going clockwise from the top, the rays point to D, B and A. Angle BAC is marked x; angle ABC is marked 2x; angle ACD is marked 120°.",
  );
  // The words of a scene that asks name its marks, and never the size the marks make.
  assert.ok(!angles.describe(gallery[0]!).includes("65"));
  assert.ok(!angles.describe(gallery[3]!).includes("118"));
});

/** Nine lines through O, every twenty degrees, which leave no room for its letter. */
const wheel = (() => {
  const points: Record<string, number[]> = { O: [6, 6] };
  const lines: string[][] = [];
  const names = "ABCDEFGHIJKLMNPQRS";
  const at = (v: number) => Math.round(v * 100) / 100;
  for (let k = 0; k < 9; k++) {
    const t = (k * 20 * Math.PI) / 180;
    points[names[k]!] = [at(6 + 5 * Math.cos(t)), at(6 + 5 * Math.sin(t))];
    points[names[k + 9]!] = [at(6 - 5 * Math.cos(t)), at(6 - 5 * Math.sin(t))];
    lines.push([names[k]!, "O", names[k + 9]!]);
  }
  return { points, lines };
})();

test("every limit refuses with its path", () => {
  const letters = "ABCDEFGHIJKLMNOPQRSTU";
  const cases: [Obj, string][] = [
    [
      variant((s) => Object.assign(s, { colour: "red" })),
      "scene.colour: not a member of this kind",
    ],
    [
      variant((s) => Object.assign(s, { points: [1, 2] })),
      'points: must be the points by their names, as {"A": [0, 0], "B": [6, 0]}',
    ],
    [
      { kind: "angles", points: { A: [0, 0] }, lines: [["A", "A"]] },
      "points: must hold at least 2",
    ],
    [
      {
        kind: "angles",
        points: Object.fromEntries([...letters].map((p, i) => [p, [i, 0]])),
        lines: [[...letters.slice(0, 2)]],
      },
      "points: must hold at most 20",
    ],
    [
      variant((s) => Object.assign(s.points, { AB: [1, 1] })),
      'points.AB: a name is a capital letter, maybe with a digit, as "A" or "B1", or a small one for a point with no letter, as "p"',
    ],
    [variant((s) => Object.assign(s.points, { C: [3] })), "points.C: must be [x, y], two numbers"],
    [variant((s) => Object.assign(s.points, { C: [41, 1] })), "points.C[0]: must be from 0 to 40"],
    [
      variant((s) => Object.assign(s.points, { C: [3.123, 1] })),
      "points.C[0]: at most 2 decimal places",
    ],
    [
      variant((s) =>
        Object.assign(s, {
          lines: [
            ["A", "O", "B"],
            ["O", "D"],
          ],
        }),
      ),
      "lines[1][1]: must name a point of the figure",
    ],
    [
      variant((s) =>
        Object.assign(s, {
          lines: [
            ["A", "O", "B"],
            ["O", "O"],
          ],
        }),
      ),
      "lines[1]: names a point twice",
    ],
    [
      variant((s) => Object.assign(s, { lines: [["A", "O", "B"], ["O"]] })),
      "lines[1]: must hold at least 2",
    ],
    [
      variant((s) => Object.assign(s, { lines: [["A", "O", "B", "C", "A", "O", "B"]] })),
      "lines[0]: must hold at most 6",
    ],
    [
      { kind: "angles", points: { A: [0, 0], B: [5, 0] } },
      "lines: a figure draws lines, shapes or both",
    ],
    [
      variant((s) => Object.assign(s, { lines: Array.from({ length: 13 }, () => ["A", "B"]) })),
      "lines: must hold at most 12",
    ],
    [
      variant((s) =>
        Object.assign(s, {
          lines: [
            ["A", "C", "B"],
            ["O", "C"],
          ],
        }),
      ),
      "lines[0][1]: C is not on the straight line from A to B",
    ],
    [
      variant((s) =>
        Object.assign(s, {
          lines: [
            ["A", "B", "O"],
            ["O", "C"],
          ],
        }),
      ),
      "lines[0][1]: B is out of order along the line",
    ],
    [
      variant((s) => Object.assign(s, { shapes: ["x"] })),
      'shapes[0]: must be a shape, as {"corners": ["A", "B", "C"]} or {"regular": 5, "on": ["A", "B"]}',
    ],
    [
      variant((s) => Object.assign(s, { shapes: [{ corners: ["A", "O", "C"], color: "teal" }] })),
      "shapes[0].color: must be a colour",
    ],
    [
      variant((s) => Object.assign(s, { shapes: [{ corners: ["A", "O", "A"] }] })),
      "shapes[0].corners: names a corner twice",
    ],
    [
      variant((s) => Object.assign(s, { shapes: [{ corners: ["A", "O"] }] })),
      "shapes[0].corners: must hold at least 3",
    ],
    [
      variant((s) => Object.assign(s, { shapes: [{ regular: 7, on: ["A", "O"] }] })),
      "shapes[0].regular: must be one of 3, 4, 5, 6, 8, 9, 10, 12, whose angles are whole degrees",
    ],
    [
      variant((s) => Object.assign(s, { shapes: [{ regular: 4, on: ["A", "A"] }] })),
      "shapes[0].on: two different points",
    ],
    [
      variant((s) => Object.assign(s, { shapes: [{ regular: 4, on: ["A", "O"], names: ["X"] }] })),
      "shapes[0].names: one name for each corner after the two of on, 2; null for a corner with no name",
    ],
    [
      variant((s) =>
        Object.assign(s, { shapes: [{ regular: 4, on: ["A", "O"], names: [3, null] }] }),
      ),
      'shapes[0].names[0]: must be a name, as "C", or null',
    ],
    [
      variant((s) => Object.assign(s, { shapes: [{ regular: 3, on: ["A", "O"], names: ["C"] }] })),
      "shapes[0].names[0]: C stands at [3, 1], but the shape's corner falls at [3, 11.2]",
    ],
    [
      variant((s) => {
        Object.assign(s.points, { D: [3, 11.2] });
        Object.assign(s, { shapes: [{ regular: 3, on: ["A", "O"], names: ["E"] }] });
      }),
      "shapes[0].names[0]: the corner falls on D; name it so",
    ],
    [
      variant((s) =>
        Object.assign(s, {
          shapes: Array.from({ length: 11 }, () => ({ corners: ["A", "O", "C"] })),
        }),
      ),
      "shapes: must hold at most 10",
    ],
    [
      {
        kind: "angles",
        points: { A: [0, 0], B: [2, 0], C: [10, 0], D: [12, 0] },
        shapes: [
          { regular: 12, on: ["A", "B"] },
          { regular: 12, on: ["C", "D"] },
          { regular: 12, on: ["B", "A"] },
          { regular: 12, on: ["D", "C"] },
        ],
      },
      "shapes: the figure has 44 points; at most 40",
    ],
    [
      variant((s) => {
        Object.assign(s.points, { D: [3.2, 1] });
        s.lines.push(["O", "D"]);
      }),
      "points: C and D stand 8 px apart; keep points at least 16 px apart",
    ],
    [
      variant((s) => {
        Object.assign(s.points, { D: [8, 6.1] });
        s.lines.push(["C", "D"]);
      }),
      "points.D: stands 4 px from the line through A, O, B; put it on the line or at least 7 px off it",
    ],
    [
      {
        kind: "angles",
        points: { A: [0, 0], B: [0.3, 0], C: [30, 30], D: [0, 30] },
        lines: [
          ["A", "B"],
          ["C", "D"],
        ],
      },
      "lines: the line through A, B is too short to draw",
    ],
    [
      variant((s) => Object.assign(s, { parallel: [["A", "B"]] })),
      'parallel[0][0]: must be a segment, two points, as ["A", "B"]',
    ],
    [
      variant((s) => Object.assign(s, { parallel: [[["A", "B"]]] })),
      "parallel[0]: must hold at least 2",
    ],
    [
      variant((s) => Object.assign(s, { parallel: Array.from({ length: 4 }, () => []) })),
      "parallel: must hold at most 3",
    ],
    [
      variant((s) =>
        Object.assign(s, {
          parallel: [
            [
              ["A", "O"],
              ["O", "B"],
            ],
          ],
        }),
      ),
      "parallel[0][1]: lies on the line of parallel[0][0]; mark lines apart from each other",
    ],
    [
      variant((s) =>
        Object.assign(s, {
          parallel: [
            [
              ["A", "B"],
              ["O", "C"],
            ],
          ],
        }),
      ),
      "parallel[0][1]: is drawn 59.04° off parallel to parallel[0][0]; draw parallel lines parallel",
    ],
    [
      variant((s) =>
        Object.assign(s, {
          parallel: [
            [
              ["A", "C"],
              ["O", "B"],
            ],
          ],
        }),
      ),
      "parallel[0][0]: no drawn line joins A and C",
    ],
    [
      variant((s) =>
        Object.assign(s, {
          parallel: [
            [
              ["A", "x"],
              ["O", "B"],
            ],
          ],
        }),
      ),
      "parallel[0][0][1]: must name a lettered point of the figure",
    ],
    [
      variant((s) =>
        Object.assign(s, {
          equal: [
            [
              ["A", "O"],
              ["O", "A"],
            ],
          ],
        }),
      ),
      "equal[0][1]: OA is marked in equal[0][0] already",
    ],
    [
      variant((s) =>
        Object.assign(s, {
          equal: [
            [
              ["A", "B"],
              ["O", "C"],
            ],
          ],
        }),
      ),
      "equal[0][1]: is drawn 5.83 long and equal[0][0] 12; draw segments marked equal equal",
    ],
    [
      variant((s) => Object.assign(s, { angles: ["x"] })),
      'angles[0]: must be a mark, as {"at": ["A", "O", "B"], "label": "40°"}',
    ],
    [
      variant((s) => Object.assign(s.angles[0]!, { size: 3 })),
      "angles[0].size: not a member of a mark of an angle",
    ],
    [
      variant((s) =>
        Object.assign(s, { angles: Array.from({ length: 13 }, () => ({ at: ["C", "O", "B"] })) }),
      ),
      "angles: must hold at most 12",
    ],
    [
      variant((s) => Object.assign(s, { angles: [{ at: ["C", "O", "B"], right: 1 }] })),
      "angles[0].right: must be true",
    ],
    [
      variant((s) => Object.assign(s, { angles: [{ at: ["C", "O", "B"], right: true, arcs: 2 }] })),
      "angles[0]: a right angle has its square mark, not arcs",
    ],
    [
      variant((s) => Object.assign(s.angles[0]!, { arcs: 4 })),
      "angles[0].arcs: must be from 1 to 3",
    ],
    [
      variant((s) => Object.assign(s.angles[0]!, { label: "180°" })),
      'angles[0].label: must be a size under 180°, as "40°"; "?"; or a letter, maybe times a digit and plus or minus some degrees, as "x", "2x" or "x+20°"',
    ],
    [
      variant((s) => Object.assign(s.angles[0]!, { label: "?" })),
      "angles[1].label: angles[0] asks already; ask one angle",
    ],
    [
      variant((s) => Object.assign(s.angles[1]!, { right: true })),
      "angles[1].label: a right angle shows its size; ask another",
    ],
    [
      variant((s) => Object.assign(s.angles[1]!, { right: true, label: "90°" })),
      "angles[1].label: a right angle shows its size by its mark alone",
    ],
    [
      variant((s) => Object.assign(s.angles[0]!, { at: ["C", "O"] })),
      'angles[0].at: must be an angle, three points with its corner in the middle, as ["A", "O", "B"]',
    ],
    [
      variant((s) => Object.assign(s.angles[0]!, { at: ["C", "O", "Z"] })),
      "angles[0].at[2]: must name a lettered point of the figure",
    ],
    [
      variant((s) => Object.assign(s.angles[0]!, { at: ["C", "O", "O"] })),
      "angles[0].at: no drawn line joins O and O",
    ],
    [
      variant((s) => Object.assign(s.angles[0]!, { at: ["A", "O", "B"] })),
      "angles[0].at: A, O and B lie on one line; mark only angles under 180°",
    ],
    [
      {
        kind: "angles",
        points: { A: [0, 0], O: [10, 0], C: [0, 1.5] },
        lines: [
          ["A", "O"],
          ["O", "C"],
        ],
        angles: [{ at: ["A", "O", "C"], label: "9°" }],
      },
      "angles[0].at: the angle is drawn 8.53°, too thin to mark; draw it at least 15°",
    ],
    [
      variant((s) => Object.assign(s.angles[1]!, { at: ["B", "O", "C"] })),
      "angles[1].at: angles[0] marks the same angle",
    ],
    [
      variant((s) => Object.assign(s, { angles: [{ at: ["C", "O", "B"], right: true }] })),
      "angles[0].right: the angle is drawn 120.96°, not a right angle",
    ],
    [
      variant((s) => Object.assign(s.angles[0]!, { label: "100°" })),
      "angles[0].label: says 100°, but the angle is drawn 120.96°; draw it within 10°",
    ],
    [
      variant((s) =>
        Object.assign(s, {
          angles: [
            { at: ["C", "O", "B"], arcs: 2 },
            { at: ["A", "O", "C"], arcs: 2 },
          ],
        }),
      ),
      "angles[1].arcs: angles with 2 arcs are equal, but this one is drawn 59.04° and angles[0] 120.96°",
    ],
    [
      variant((s) => Object.assign(s.angles[1]!, { label: "62°" })),
      "angles[1].label: says 62°, but the other marks make the angle 59°",
    ],
    [
      variant((s) =>
        Object.assign(s, {
          angles: [
            { at: ["C", "O", "B"], label: "2x" },
            { at: ["A", "O", "C"], label: "y" },
          ],
        }),
      ),
      "angles: the marks do not settle x; give another size or mark",
    ],
    [
      variant((s) => Object.assign(s, { angles: [{ at: ["A", "O", "C"], label: "?" }] })),
      "angles[0].label: the marks do not settle the angle asked; give another size or mark",
    ],
    [
      // Each size is drawn within ten degrees, and the two together put the third out of it.
      {
        kind: "angles",
        points: { A: [0, 8], B: [8, 8], C: [4, 1.07] },
        shapes: [{ corners: ["A", "B", "C"] }],
        angles: [
          { at: ["C", "A", "B"], label: "69°" },
          { at: ["A", "B", "C"], label: "69°" },
          { at: ["B", "C", "A"], label: "?" },
        ],
      },
      "angles[2]: the marks make it 42°, but it is drawn 59.99°; draw it within 10°",
    ],
    [
      variant((s) => {
        Object.assign(s.points, { D: [1.67, 3.5] });
        s.lines.push(["O", "D"]);
        Object.assign(s, {
          angles: [
            { at: ["C", "O", "B"], label: "y+179°" },
            { at: ["A", "O", "D"], label: "2y" },
            { at: ["D", "O", "C"], label: "y-2°" },
            { at: ["A", "O", "C"], label: "?" },
          ],
        });
      }),
      "angles[3].label: the marks make it 0.25°, which no angle drawn is",
    ],
    [
      {
        kind: "angles",
        points: { O: [0, 0], A: [0.6, 0], C: [0.3, 0.52], B: [10, 8], E: [4, 8] },
        lines: [
          ["O", "A"],
          ["O", "C"],
          ["A", "C"],
          ["B", "E"],
        ],
        angles: [
          { at: ["O", "A", "C"], label: "60°" },
          { at: ["O", "C", "A"], label: "60°" },
          { at: ["A", "O", "C"], label: "?" },
        ],
      },
      'angles[2].label: no room for "?" inside its angle; make its sides longer or the angle wider',
    ],
    [
      { kind: "angles", points: wheel.points, lines: wheel.lines },
      "points.O: no room for the letter beside its point; move the marks near it",
    ],
  ];
  for (const [scene, problem] of cases) {
    const problems = refuse(scene);
    assert.ok(
      problems.some((p) => p.startsWith(problem)),
      `expected "${problem}", got ${JSON.stringify(problems)}`,
    );
  }
});

const ru = new Tongue("ru");

test("the words in Russian name a segment by its ends and an angle by its vertex and rays", () => {
  assert.equal(
    angles.describe(examples("angles")[0] as Obj, ru),
    "Фигура из прямых линий, на ней буквами отмечены точки A, B, C, D и O; нарисована примерно в масштабе. Точки на одной прямой, по порядку: A, O и B. Проведены отрезки от O до C и от O до D. Вокруг O по часовой стрелке, начиная сверху, лучи идут к D, к B, к A и к C. Угол с вершиной O между лучами к A и к C подписан 47°; угол с вершиной O между лучами к D и к B подписан 68°; угол с вершиной O между лучами к C и к D подписан знаком вопроса.",
  );
});

test("the words in Russian say what every example shows", () => {
  const all = examples("angles").map((scene) => angles.describe(scene as Obj, ru));
  all.forEach((words, i) => {
    assert.deepEqual(latin(words, ["x", "2x"]), [], `example ${i + 1}`);
    const scene = examples("angles")[i] as AnglesScene;
    const marks = (scene.angles ?? []).length;
    assert.ok(words.split(/угол с вершиной/i).length - 1 >= marks, `example ${i + 1}`);
    if (scene.parallel) assert.match(words, /отмечены как параллельные: на каждом 1 стрелка\./);
    if (scene.equal) assert.match(words, /отмечены как равные: на каждом 1 чёрточка\./);
  });
  const said = all.join("\n");
  for (const part of [
    "— прямой, отмечен квадратиком",
    "правильн",
    "общая сторона",
    "Углы с одинаковым числом дуг",
  ])
    assert.ok(said.includes(part), part);
});

test("the label of an angle has the minus and the decimal mark of the language", () => {
  const scene = {
    kind: "angles",
    points: { A: [1, 7], O: [7, 7], B: [13, 7], C: [7, 1] },
    lines: [
      ["A", "O", "B"],
      ["O", "C"],
    ],
    angles: [
      { at: ["A", "O", "C"], label: "x-20°" },
      { at: ["C", "O", "B"], label: "89.5°" },
    ],
  };
  if (refuse(scene).length > 0) assert.fail(refuse(scene).join("\n"));
  const drawn = (lang: "en" | "ru") => drawnWords(render(scene, noto, { lang }).svg);
  assert.ok(drawn("en").includes("89.5°") && drawn("en").includes("x−20°"));
  assert.ok(drawn("ru").includes("89,5°") && drawn("ru").includes("x−20°"));
  assert.match(angles.describe(scene, ru), /подписан x − 20°; .* подписан 89,5°/);
});
