import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { figureOf, type SectionsScene, sections } from "../src/kinds/sections.ts";
import {
  build,
  clip,
  cornerPlane,
  countsOf,
  fraction,
  holds,
  level,
  nameOf,
  onEdge,
  pieces,
  planeThrough,
  rat,
  type ShapeName,
  shapeNames,
  type V,
} from "../src/kinds/sections-parts.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { describe, render } from "../src/render.ts";
import { drawnWords, examples, latin } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  sections.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = sections.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;
const counts = (faces: number, edges: number, corners: number) => ({ faces, edges, corners });
/** A flat face in the square grid, its corners [x, y] in the plane z = 0. */
const face = (...pts: [number, number][]): V[] => pts.map(([x, y]) => [rat(x), rat(y), rat(0)]);

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  const scenes = examples("sections") as Obj[];
  assert.ok(scenes.length >= 9);
  for (const [i, scene] of scenes.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 640, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
  }
});

test("each solid has the faces, edges and corners it should, and Euler's sum", () => {
  const cases: [Parameters<typeof build>, ReturnType<typeof counts>][] = [
    [["cube", 4, [4]], counts(6, 12, 8)],
    [["cuboid", 4, [6, 4, 3]], counts(6, 12, 8)],
    [["prism", 3, [4, 5]], counts(5, 9, 6)],
    [["prism", 4, [4, 5]], counts(6, 12, 8)],
    [["prism", 6, [3, 5]], counts(8, 18, 12)],
    [["pyramid", 3, [4, 4]], counts(4, 6, 4)],
    [["pyramid", 4, [5, 4]], counts(5, 8, 5)],
    [["pyramid", 6, [3, 5]], counts(7, 12, 7)],
  ];
  for (const [args, want] of cases) {
    const solid = build(...args);
    assert.deepEqual(countsOf(solid), want, args.join(" "));
    // Every corner cut off at a third, or halfway, and Euler's sum still holds.
    for (const at of [rat(1, 3), rat(1, 2)]) {
      const planes = solid.points.map((_, i) => cornerPlane(solid, i, at)!);
      let cut = solid;
      for (const plane of planes) cut = clip(cut, plane).piece;
      const c = countsOf(cut);
      assert.equal(c.corners - c.edges + c.faces, 2, `${args.join(" ")} at ${at.n}/${at.d}`);
      assert.equal(c.faces, want.faces + want.corners);
    }
  }
  // Every corner of a cube cut off halfway along its edges leaves a cuboctahedron.
  const cube = build("cube", 4, [4]);
  let half = cube;
  for (const plane of cube.points.map((_, i) => cornerPlane(cube, i, rat(1, 2))!))
    half = clip(half, plane).piece;
  assert.deepEqual(countsOf(half), counts(14, 24, 12));
});

test("a plane cuts a solid exactly, through corners and points on its edges", () => {
  const cube = build("cube", 4, [4]);
  const p = (letter: string) => cube.points[cube.names.indexOf(letter)]!;
  const mid = (a: string, b: string) =>
    onEdge(cube, cube.names.indexOf(a), cube.names.indexOf(b), rat(1, 2));
  const cases: [V, V, V, ShapeName, ReturnType<typeof counts>, ReturnType<typeof counts>][] = [
    [p("A"), p("C"), p("F"), "equilateral triangle", counts(4, 6, 4), counts(7, 12, 7)],
    [p("A"), p("C"), p("G"), "rectangle", counts(5, 9, 6), counts(5, 9, 6)],
    [
      mid("A", "B"),
      mid("B", "C"),
      mid("C", "G"),
      "regular hexagon",
      counts(7, 15, 10),
      counts(7, 15, 10),
    ],
    [mid("A", "B"), mid("B", "C"), p("H"), "pentagon", counts(7, 14, 9), counts(6, 12, 8)],
    [p("A"), p("C"), mid("F", "G"), "isosceles trapezium", counts(5, 9, 6), counts(7, 13, 8)],
  ];
  for (const [a, b, c, name, one, other] of cases) {
    const [x, y] = pieces(cube, planeThrough(a, b, c)!);
    const cutFace = x.face.map((i) => x.piece.points[i]!);
    assert.equal(nameOf("square", cutFace), name);
    assert.deepEqual(
      [countsOf(x.piece), countsOf(y.piece)].sort((m, k) => m.faces - k.faces || m.edges - k.edges),
      [one, other].sort((m, k) => m.faces - k.faces || m.edges - k.edges),
      name,
    );
  }
  assert.equal(planeThrough(p("A"), mid("A", "B"), p("B")), undefined);
  // A level cut of a hexagonal pyramid is a regular hexagon, of a triangular prism a regular triangle.
  const hex = pieces(build("pyramid", 6, [3, 5]), level(rat(2)))[0];
  assert.equal(
    nameOf(
      "sixty",
      hex.face.map((i) => hex.piece.points[i]!),
    ),
    "regular hexagon",
  );
  const tri = pieces(build("prism", 3, [4, 5]), level(rat(1)))[0];
  assert.equal(
    nameOf(
      "sixty",
      tri.face.map((i) => tri.piece.points[i]!),
    ),
    "equilateral triangle",
  );
});

test("a shape's names are every name true of it, the most particular first", () => {
  const cases: [V[], ShapeName, ShapeName[]][] = [
    [
      face([0, 0], [2, 0], [2, 2], [0, 2]),
      "square",
      ["rectangle", "rhombus", "parallelogram", "trapezium", "kite", "quadrilateral"],
    ],
    [
      face([0, 0], [3, 0], [3, 2], [0, 2]),
      "rectangle",
      ["parallelogram", "trapezium", "quadrilateral"],
    ],
    [face([0, 0], [5, 0], [8, 4], [3, 4]), "rhombus", ["parallelogram", "kite", "trapezium"]],
    [face([0, 0], [4, 0], [5, 2], [1, 2]), "parallelogram", ["trapezium"]],
    [face([0, 0], [6, 0], [4, 2], [2, 2]), "isosceles trapezium", ["trapezium"]],
    [face([0, 0], [6, 0], [4, 2], [1, 2]), "trapezium", ["quadrilateral"]],
    [face([0, 0], [2, -1], [5, 0], [2, 1]), "kite", ["quadrilateral"]],
    [face([0, 0], [4, 1], [5, 3], [1, 2]), "parallelogram", []],
    [face([0, 0], [5, 1], [4, 3], [1, 2]), "quadrilateral", []],
    [
      face([0, 0], [2, 0], [0, 2]),
      "right-angled isosceles triangle",
      ["isosceles triangle", "right-angled triangle", "triangle"],
    ],
    [face([0, 0], [3, 0], [0, 4]), "right-angled triangle", ["triangle"]],
    [face([0, 0], [4, 0], [2, 3]), "isosceles triangle", ["triangle"]],
    [face([0, 0], [4, 0], [1, 3]), "triangle", []],
    [face([0, 0], [2, 0], [3, 1], [1, 3], [-1, 1]), "pentagon", []],
    [face([0, 0], [2, 0], [3, 1], [2, 2], [0, 2], [-1, 1]), "hexagon", []],
  ];
  for (const [pts, name, also] of cases) {
    assert.equal(
      nameOf("square", pts),
      name,
      JSON.stringify(pts.map((p) => p.map((s) => Number(s)))),
    );
    for (const other of also) assert.ok(holds("square", pts, other), `${name} is a ${other}`);
  }
  assert.ok(!holds("square", face([0, 0], [3, 0], [3, 2], [0, 2]), "isosceles trapezium"));
  assert.ok(!holds("square", face([0, 0], [1, 0], [0, 1]), "circle"));
  assert.equal(shapeNames.length, 18);
});

test("a part of a whole is read as p/q, below 1, at most twelfths", () => {
  assert.deepEqual(fraction("2/3"), rat(2, 3));
  assert.deepEqual(fraction("6/12"), rat(1, 2));
  for (const bad of ["1/13", "3/3", "0/2", "1/2/3", "0.5", 1, undefined])
    assert.equal(fraction(bad), undefined);
});

test("figureOf names a round solid's cut, and counts a solid's pieces", () => {
  const name = (scene: Obj) => figureOf(scene as SectionsScene).name;
  assert.equal(name({ kind: "sections", shape: "cylinder", cut: { level: "1/3" } }), "circle");
  assert.equal(name({ kind: "sections", shape: "cone", cut: { level: "1/3" } }), "circle");
  assert.equal(name({ kind: "sections", shape: "cylinder", cut: { slant: true } }), "ellipse");
  assert.equal(name({ kind: "sections", shape: "cylinder", cut: { upright: true } }), "rectangle");
  assert.equal(
    name({ kind: "sections", shape: "cylinder", size: [3, 3], cut: { upright: true } }),
    "square",
  );
  assert.equal(
    name({ kind: "sections", shape: "cone", size: [4, 2], cut: { upright: true } }),
    "right-angled isosceles triangle",
  );
  assert.equal(
    name({ kind: "sections", shape: "cone", cut: { upright: true } }),
    "isosceles triangle",
  );
  const level = figureOf({
    kind: "sections",
    shape: "cuboid",
    size: [6, 4, 3],
    cut: { level: "1/3" },
  });
  assert.equal(level.name, "rectangle");
  assert.deepEqual(countsOf(level.pieces![0].piece), counts(6, 12, 8));
  assert.equal(figureOf({ kind: "sections", shape: "cube", cut: { level: "1/2" } }).name, "square");
});

test("the drawing shows the cut face, the hidden edges, the points and the letters", () => {
  const cube = paint({
    kind: "sections",
    shape: "cube",
    letters: true,
    points: [{ label: "M", on: ["F", "G"] }],
    cut: { through: ["A", "C", "M"] },
  }).svg;
  assert.equal(drawn(cube, "section"), 1);
  assert.equal(drawn(cube, "point"), 1);
  // The three edges at the back corner D are hidden, and the cut's side AC on the bottom.
  assert.equal(drawn(cube, "hidden"), 3 + 1);
  for (const letter of "ABCDEFGHM") assert.ok(cube.includes(`>${letter}</text>`), letter);
  const plain = paint({ kind: "sections", shape: "prism", sides: 6 }).svg;
  assert.equal(drawn(plain, "section"), 0);
  assert.equal(drawn(plain, "face"), 4);
  assert.ok(!plain.includes("</text>"));
  // A corner cut off loses its letter.
  const cut = paint({
    kind: "sections",
    shape: "cube",
    letters: true,
    corners: { at: "1/3", of: ["F"] },
  }).svg;
  assert.ok(!cut.includes(">F</text>") && cut.includes(">G</text>"));
  for (const shape of ["cylinder", "cone"])
    for (const how of [
      { level: "1/2" },
      { upright: true },
      ...(shape === "cylinder" ? [{ slant: true }] : []),
    ]) {
      const round = paint({ kind: "sections", shape, cut: how }).svg;
      assert.equal(drawn(round, "section"), 1, `${shape} ${JSON.stringify(how)}`);
      assert.ok(drawn(round, "hidden") >= 1);
    }
});

test("the check refuses each limit with its path", () => {
  const cases: [Obj, string[]][] = [
    [
      { kind: "sections", shape: "sphere" },
      ["shape: must be one of cube, cuboid, prism, pyramid, cylinder, cone"],
    ],
    [
      {
        kind: "sections",
        shape: "cube",
        sides: 4,
        size: [2, 3],
        letters: "yes",
        color: "teal",
        tilt: 1,
      },
      [
        "scene.tilt: not a member of this kind",
        "sides: only a prism or a pyramid has a base of a number of sides",
        "size: must be the length of its edge, whole numbers from 1 to 8",
        "letters: must be true, or left out",
        "color: must be a colour: red, orange, yellow, green, blue, purple, pink, brown, gray, white, black",
      ],
    ],
    [{ kind: "sections", shape: "prism", sides: 5 }, ["sides: must be 3, 4 or 6, a regular base"]],
    [
      { kind: "sections", shape: "cuboid", size: [2, 9, 0] },
      ["size[1]: must be from 1 to 8", "size[2]: must be from 1 to 8"],
    ],
    [
      { kind: "sections", shape: "pyramid", size: 3 },
      ["size: must be [side of the base, height], whole numbers from 1 to 8"],
    ],
    [
      { kind: "sections", shape: "cone", size: [8, 1], letters: true, cut: { level: "1/2" } },
      [
        "size: a cone this flat cannot be drawn; make it at least a quarter as tall as it is wide",
        "letters: a cone has no corners",
      ],
    ],
    [{ kind: "sections", shape: "cylinder" }, ["cut: a cylinder is here to be cut; give the cut"]],
    [
      { kind: "sections", shape: "cube", points: [{ label: "M", on: ["A", "B"] }] },
      ["points: a point is marked on an edge between lettered corners; set letters: true"],
    ],
    [
      {
        kind: "sections",
        shape: "cube",
        letters: true,
        points: ["M", "N", "K", "L", "P"].map((label) => ({ label, on: ["A", "B"] })),
      },
      ["points: must hold at most 4"],
    ],
    [
      {
        kind: "sections",
        shape: "cube",
        letters: true,
        points: [
          1,
          { label: "B", on: ["A", "B"], at: "1/2", x: 1 },
          { label: "mm", on: ["A"], at: "3/2" },
          { label: "M", on: ["A", "Z"] },
        ],
      },
      [
        'points[0]: must be a point on an edge, as {"label": "M", "on": ["A", "B"]}',
        "points[1].x: not a member of a point",
        "points[1].label: B is a corner's letter",
        "points[2].label: must be a capital letter, with a digit or not",
        'points[2].at: must be a part of the edge, as "1/3", below 1, at most twelfths',
        'points[2].on: must be two corners\' letters, as ["A", "B"]',
        'points[3].on: must be two corners\' letters, as ["A", "B"]',
      ],
    ],
    [
      {
        kind: "sections",
        shape: "cube",
        letters: true,
        points: [
          { label: "M", on: ["A", "B"] },
          { label: "M", on: ["B", "C"] },
        ],
        cut: { through: ["M", "C", "H"] },
      },
      ["points[1].label: another point is M"],
    ],
    [
      { kind: "sections", shape: "cube", cut: "flat" },
      ['cut: must be a cut, as {"through": ["A", "C", "F"]} or {"level": "1/2"}'],
    ],
    [
      { kind: "sections", shape: "cube", cut: { level: "1/2", upright: true } },
      ["cut: must be one of through, level, upright and slant"],
    ],
    [
      { kind: "sections", shape: "cube", cut: { tilt: 1 } },
      ["cut.tilt: not a member of a cut", "cut: must be one of through, level, upright and slant"],
    ],
    [
      { kind: "sections", shape: "cone", cut: { through: ["A", "B", "C"] } },
      ["cut.through: a cone is cut level, upright or slanting"],
    ],
    [
      { kind: "sections", shape: "cube", letters: true, cut: { through: ["A", "A", "C"] } },
      ["cut.through: must be three different corners or points, by their letters"],
    ],
    [
      { kind: "sections", shape: "cube", cut: { level: "1/1" } },
      ['cut.level: must be a part of the height, as "1/2", below 1, at most twelfths'],
    ],
    [
      { kind: "sections", shape: "cube", cut: { upright: true } },
      ["cut.upright: true, for a cylinder or a cone, cut through its axis"],
    ],
    [
      { kind: "sections", shape: "cone", cut: { slant: true } },
      ["cut.slant: true, for a cylinder, cut by a slanting plane"],
    ],
    [
      { kind: "sections", shape: "cone", corners: { at: "1/3" }, cut: { level: "1/2" } },
      [
        "corners: a cone has no corners",
        "corners: a solid is either cut by a plane or has its corners cut off",
      ],
    ],
    [
      { kind: "sections", shape: "cube", corners: "all" },
      ['corners: must be the part of the edges to cut off, as {"at": "1/3"}'],
    ],
    [
      {
        kind: "sections",
        shape: "cube",
        letters: true,
        corners: { at: "2/3", of: ["A", "Z", "A"], by: 1 },
      },
      [
        "corners.by: not a member of corners",
        'corners.at: must be a part of the edges, as "1/3", at most a half',
        "corners.of[1]: must be a corner's letter, A, B, C, D, E, F, G and H",
        "corners.of[2]: A is cut off already",
      ],
    ],
    [
      {
        kind: "sections",
        shape: "cube",
        corners: { at: "1/3", of: ["A"] },
        letters: true,
        points: [{ label: "M", on: ["A", "B"] }],
      },
      ["points: a solid with its corners cut off takes no points"],
    ],
    [
      { kind: "sections", shape: "cube", corners: { at: "1/3", of: ["A"] } },
      ["corners.of: names corners by their letters; set letters: true"],
    ],
    [
      { kind: "sections", shape: "cube", cut: { level: "1/2", hidden: true } },
      ["cut.hidden: true, for a cut through three points that is not drawn"],
    ],
    [
      {
        kind: "sections",
        shape: "cube",
        letters: true,
        cut: { through: ["A", "C", "F"], hidden: false },
      },
      ["cut.hidden: true, for a cut through three points that is not drawn"],
    ],
    [
      { kind: "sections", shape: "cube", lines: [["A", "F"]] },
      ["lines: a line joins lettered corners or points; set letters: true"],
    ],
    [
      { kind: "sections", shape: "cone", cut: { upright: true }, lines: [["A", "B"]] },
      ["lines: a line joins lettered corners or points; set letters: true"],
    ],
    [
      {
        kind: "sections",
        shape: "cube",
        letters: true,
        corners: { at: "1/3", of: ["A"] },
        lines: [["A", "F"]],
      },
      ["lines: a solid with its corners cut off takes no lines"],
    ],
    [
      {
        kind: "sections",
        shape: "cube",
        letters: true,
        lines: [["A", "F"], "AF", ["F", "A"], ["A", "A"], ["A", "Z"]],
      },
      [
        "lines: must hold at most 4",
        'lines[1]: must be two different corners or points, by their letters, as ["A", "F"]',
        "lines[2]: A to F is drawn already",
        'lines[3]: must be two different corners or points, by their letters, as ["A", "F"]',
        'lines[4]: must be two different corners or points, by their letters, as ["A", "F"]',
      ],
    ],
  ];
  for (const [scene, problems] of cases)
    assert.deepEqual(refuse(scene), problems, JSON.stringify(scene));
});

test("the check refuses a cut the kind could not show well", () => {
  const cube = (cut: Obj, points?: Obj[]): Obj => ({
    kind: "sections",
    shape: "cube",
    letters: true,
    cut,
    ...(points ? { points } : {}),
  });
  const m = (on: string[], at?: string) => ({ label: "M", on, ...(at ? { at } : {}) });
  const cases: [Obj, string[]][] = [
    [
      cube({ through: ["A", "B", "C"] }),
      ["cut.through: the plane through A, B and C holds a face of the solid"],
    ],
    [
      cube({ through: ["A", "M", "B"] }, [m(["A", "B"])]),
      ["cut.through: A, M and B stand in a line; a plane needs three apart"],
    ],
    [
      cube({ through: ["A", "D", "G"] }),
      ["cut: the cut face would be seen edge on, as a line; cut through other points"],
    ],
    [
      cube({ through: ["M", "B", "D"] }, [m(["A", "G"])]),
      ["points: M is on AG, which is not an edge of the solid"],
    ],
    [
      { kind: "sections", shape: "pyramid", size: [4, 2] },
      ["size: a face of the solid would be seen edge on; change its size"],
    ],
    [
      {
        kind: "sections",
        shape: "cuboid",
        size: [1, 1, 8],
        letters: true,
        points: [
          { label: "M", on: ["A", "B"] },
          { label: "N", on: ["E", "F"] },
        ],
        cut: { through: ["M", "N", "C"] },
      },
      [
        "letters: F would stand too close to a line or another letter; make the solid bigger or mark fewer points",
      ],
    ],
  ];
  for (const [scene, problems] of cases)
    assert.deepEqual(refuse(scene), problems, JSON.stringify(scene));
  // A plane through a corner and two points on its edges lies along a face of the cube.
  const touch = cube({ through: ["A", "M", "N"] }, [m(["A", "B"]), { label: "N", on: ["A", "D"] }]);
  assert.deepEqual(refuse(touch), [
    "cut.through: the plane through A, M and N holds a face of the solid",
  ]);
});

test("the words say the solid, its letters, points and cut, never a count or the cut's shape", () => {
  const words = (scene: Obj) => sections.describe(scene);
  assert.equal(
    words({
      kind: "sections",
      shape: "pyramid",
      letters: true,
      points: [{ label: "M", on: ["A", "E"], at: "2/3" }],
      cut: { through: ["M", "B", "D"] },
    }),
    "An orange pyramid on a base that is a square of side 5, 4 high, its apex above the middle of the base. Its corners are lettered A, B, C and D round the base, from the front left, anticlockwise seen from above, and E at the apex. On its edges: M on AE, two thirds of the way from A. A plane cuts it through M, B and D; the cut face is shaded orange, the solid drawn as glass. Hidden edges are dashed.",
  );
  assert.equal(
    words({
      kind: "sections",
      shape: "prism",
      sides: 3,
      letters: true,
      corners: { at: "1/4", of: ["A", "B"] },
      color: "green",
    }),
    "A green prism standing on its base, a regular triangle of side 4, 5 high. Its corners are lettered A, B and C round the bottom, from the front left, anticlockwise seen from above, and D, E and F above them, in the same order. Corners A and B are cut off, each by a plane through the points a quarter of the way along its edges from it. Hidden edges are dashed.",
  );
  assert.equal(
    words({ kind: "sections", shape: "cuboid", corners: { at: "1/2" }, color: "blue" }),
    "A blue cuboid 6 wide, 4 deep and 3 high. Each of its corners is cut off by a plane through the points halfway along its edges from that corner. Hidden edges are dashed.",
  );
  assert.equal(
    words({ kind: "sections", shape: "cube", letters: true, corners: { at: "3/8", of: ["G"] } }),
    "An orange cube. Its corners are lettered A, B, C and D round the bottom, from the front left, anticlockwise seen from above, and E, F, G and H above them, in the same order. Corner G is cut off by a plane through the points 3/8 of the way along its edges from it. Hidden edges are dashed.",
  );
  assert.equal(
    words({ kind: "sections", shape: "cone", size: [4, 6], cut: { level: "3/4" }, color: "red" }),
    "A red cone 4 across and 6 high, standing on its base. A level plane cuts it three quarters of the way up; the cut face is shaded red, the solid drawn as glass. Hidden lines are dashed.",
  );
  assert.equal(
    words({ kind: "sections", shape: "cylinder", cut: { upright: true } }),
    "An orange cylinder 4 across and 5 high, standing on its base. An upright plane cuts it through its axis, parallel to the front; the cut face is shaded orange, the solid drawn as glass. Hidden lines are dashed.",
  );
  // The cut's shape is the reader's to find.
  const gallery = examples("sections") as Obj[];
  for (const i of [0, 1, 2, 8, 9, 10, 11, 12, 13]) {
    const name = figureOf(gallery[i] as SectionsScene).name!;
    assert.ok(!words(gallery[i]!).includes(name.split(" ").pop()!), `${i}: ${name}`);
  }
});

const cube = (more: object): Obj => ({ kind: "sections", shape: "cube", letters: true, ...more });
const [m, k] = [
  { label: "M", on: ["A", "B"] },
  { label: "K", on: ["B", "F"] },
];

test("a hidden cut draws the whole solid with its points, and the words say it is not drawn", () => {
  const through = ["A", "C", "F"];
  const shown = paint(cube({ cut: { through } }));
  const hidden = paint(cube({ cut: { through, hidden: true } }));
  assert.equal(drawn(shown.svg, "section"), 1);
  assert.equal(drawn(hidden.svg, "section"), 0);
  // The three hidden edges of a cube and no side of the cut.
  assert.equal(drawn(hidden.svg, "hidden"), 3);
  assert.deepEqual([hidden.width, hidden.height], [shown.width, shown.height]);
  assert.match(
    sections.describe(cube({ cut: { through, hidden: true } })),
    / It is cut by a plane through A, C and F, not drawn\. Hidden edges are dashed\.$/,
  );
  // Seen edge on it would be a line, which matters to a cut that is drawn alone.
  const edgeOn = ["A", "D", "G"];
  assert.equal(refuse(cube({ cut: { through: edgeOn } })).length, 1);
  assert.deepEqual(refuse(cube({ cut: { through: edgeOn, hidden: true } })), []);
  assert.deepEqual(refuse(cube({ cut: { through: ["A", "B", "C"], hidden: true } })), [
    "cut.through: the plane through A, B and C holds a face of the solid",
  ]);
});

test("a line is drawn on the face that holds both its ends, dashed where the face is out of sight", () => {
  const bold = (svg: string) => [...svg.matchAll(/<path[^>]*stroke-width="5"[^>]*>/g)].map(String);
  const svg = paint(
    cube({
      points: [m, k],
      lines: [
        ["M", "K"],
        ["A", "H"],
        ["A", "B"],
      ],
    }),
  ).svg;
  const lines = bold(svg);
  assert.equal(lines.length, 3);
  assert.deepEqual(
    lines.map((l) => l.includes("stroke-dasharray")),
    [false, true, false],
  );
  assert.equal(
    sections.describe(cube({ lines: [["C", "F"]] })).split("same order. ")[1],
    "A straight line is drawn on it from C to F. Hidden edges and lines are dashed.",
  );
  assert.match(
    sections.describe(
      cube({
        lines: [
          ["A", "F"],
          ["F", "C"],
        ],
      }),
    ),
    / Straight lines are drawn on its faces: from A to F and from F to C\. /,
  );
  // A face holds two corners when it is a face of both: every other pair runs through the cube.
  const inside: string[] = [];
  const names = [..."ABCDEFGH"];
  for (const a of names)
    for (const b of names)
      if (a < b && refuse(cube({ lines: [[a, b]] })).length > 0) inside.push(a + b);
  assert.deepEqual(inside, ["AG", "BH", "CE", "DF"]);
  assert.deepEqual(
    refuse(
      cube({
        points: [m, k],
        lines: [
          ["M", "G"],
          ["K", "D"],
        ],
      }),
    ),
    [
      "lines[0]: no face holds both M and G; the line would run inside the solid",
      "lines[1]: no face holds both K and D; the line would run inside the solid",
    ],
  );
  const twice = [m, { label: "N", on: ["B", "A"] }];
  assert.deepEqual(refuse(cube({ points: twice, lines: [["M", "N"]] })), [
    "lines[0]: M and N are one point of the solid",
  ]);
});

test("a section is said in Russian, and drawn with letters a phone shows", () => {
  const ru = { lang: "ru" } as const;
  const said = (scene: object) => describe({ kind: "sections", ...scene }, ru);
  assert.equal(
    said({
      shape: "pyramid",
      letters: true,
      points: [{ label: "M", on: ["A", "E"], at: "2/3" }],
      cut: { through: ["M", "B", "D"] },
    }),
    "Оранжевая пирамида высотой 4; её основание — квадрат со стороной 5, верхняя вершина — над его серединой. Вершины основания обозначены A, B, C и D: от передней левой против часовой стрелки, если смотреть сверху; верхняя вершина — E. Точки на рёбрах: M — на AE, на двух третях пути от A. Плоскость разрезает её через точки M, B и D; срез закрашен, он оранжевый, а само тело прозрачное. Невидимые рёбра показаны пунктиром.",
  );
  assert.equal(
    said({
      shape: "prism",
      sides: 3,
      letters: true,
      corners: { at: "1/4", of: ["A", "B"] },
      color: "green",
    }),
    "Зелёная призма высотой 5 стоит на основании; её основание — правильный треугольник со стороной 4. Нижние вершины обозначены A, B и C: от передней левой против часовой стрелки, если смотреть сверху; над ними в том же порядке — D, E и F. Отрезаны вершины A и B, каждая — плоскостью через точки на её рёбрах, на четверти пути от этой вершины. Невидимые рёбра показаны пунктиром.",
  );
  assert.equal(
    said({
      shape: "cube",
      letters: true,
      points: [m, k],
      cut: { through: ["M", "K", "C"], hidden: true },
      lines: [
        ["M", "K"],
        ["K", "C"],
      ],
      color: "blue",
    }),
    "Синий куб. Нижние вершины обозначены A, B, C и D: от передней левой против часовой стрелки, если смотреть сверху; над ними в том же порядке — E, F, G и H. Точки на рёбрах: M — середина AB; K — середина BF. На гранях проведены отрезки: от M до K и от K до C. Его разрезает плоскость через точки M, K и C, она не нарисована. Невидимые рёбра и отрезки показаны пунктиром.",
  );
  assert.match(
    said({ shape: "cuboid", letters: true, corners: { at: "3/8", of: ["G"] } }),
    /^Оранжевый прямоугольный параллелепипед шириной 6, глубиной 4 и высотой 3\. .* Вершина G отрезана плоскостью через точки на её рёбрах, на 3\/8 пути от этой вершины\./,
  );
  assert.match(
    said({ shape: "cube", corners: { at: "1/2" } }),
    / Каждая вершина отрезана плоскостью через точки на её рёбрах, на половине пути от этой вершины\./,
  );
  assert.match(
    said({ shape: "cube", letters: true, lines: [["A", "F"]] }),
    / На гранях проведён отрезок от A до F\. Невидимые рёбра и отрезки /,
  );
  assert.equal(
    said({ shape: "cone", size: [4, 6], cut: { level: "3/4" }, color: "red" }),
    "Красный конус диаметром 4 и высотой 6 стоит на основании. Горизонтальная плоскость разрезает его на трёх четвертях высоты, считая снизу; срез закрашен, он красный, а само тело прозрачное. Невидимые линии показаны пунктиром.",
  );
  assert.match(said({ shape: "cylinder", cut: { upright: true } }), / Вертикальная плоскость /);
  assert.match(said({ shape: "cylinder", cut: { slant: true } }), / Наклонная плоскость /);
  for (const [i, scene] of examples("sections").entries())
    for (const sheet of ["wide", "narrow", "phone"] as const) {
      const { svg, alt, width } = render(scene, noto, { ...ru, sheet });
      assert.deepEqual(
        latin(alt).filter((w) => !/^[A-H]{2}$/.test(w)),
        [],
        `${i}`,
      );
      assert.deepEqual(latin(drawnWords(svg).join(" ")), [], `${i}`);
      const sizes = [...svg.matchAll(/font-size="([\d.]+)"/g)].map((t) => Number(t[1]));
      assert.ok(Math.min(99, ...sizes) * Math.min(1, 358 / width) >= 9, `${i}: ${width} wide`);
    }
});
