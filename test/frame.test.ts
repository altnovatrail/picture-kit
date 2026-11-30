import assert from "node:assert/strict";
import { test } from "node:test";
import { edgeName, frame, markOf, missingOf, placeOf, shapeOf } from "../src/kinds/frame.ts";
import {
  facing,
  hiddenEdges,
  measuresOf,
  type P3,
  project,
  type SolidSpec,
  sidesOf,
} from "../src/kinds/frame-parts.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { examples, uses } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  frame.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = frame.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: wires, missing and hidden ones, dots, circles, boxes, things. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;

const solids: SolidSpec[] = [
  { solid: "cube" },
  { solid: "cuboid" },
  { solid: "cuboid", size: [4, 3, 2] },
  ...[3, 4, 5, 6].map((sides): SolidSpec => ({ solid: "prism", sides })),
  ...[3, 4, 5, 6].map((sides): SolidSpec => ({ solid: "pyramid", sides })),
  { solid: "octahedron" },
];

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  const scenes = examples("frame") as Obj[];
  assert.ok(scenes.length >= 9);
  for (const [i, scene] of scenes.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 640, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
  }
});

test("every solid has its corners, edges and faces, each face turned out and each edge on two faces", () => {
  const counts = solids.map((s) => {
    const shape = shapeOf(s);
    return [shape.names.length, shape.edges.length, shape.faces.length];
  });
  assert.deepEqual(counts, [
    [8, 12, 6],
    [8, 12, 6],
    [8, 12, 6],
    [6, 9, 5],
    [8, 12, 6],
    [10, 15, 7],
    [12, 18, 8],
    [4, 6, 4],
    [5, 8, 5],
    [6, 10, 6],
    [7, 12, 7],
    [6, 12, 8],
  ]);
  for (const s of solids) {
    const shape = shapeOf(s);
    const centre = [0, 1, 2].map(
      (k) => shape.points.reduce((m, p) => m + p[k]!, 0) / shape.points.length,
    );
    for (const f of shape.faces) {
      const [a, b, c] = [f[0]!, f[1]!, f[2]!].map((i) => shape.points[i]!) as [P3, P3, P3];
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [
        u[1]! * v[2]! - u[2]! * v[1]!,
        u[2]! * v[0]! - u[0]! * v[2]!,
        u[0]! * v[1]! - u[1]! * v[0]!,
      ];
      // The normal of a face turned out points away from the middle of the solid.
      const out = n.reduce((m, x, k) => m + x * (a[k]! - centre[k]!), 0);
      assert.ok(out > 0, `${s.solid} ${s.sides ?? ""}: face ${f.join(",")}`);
    }
    for (const [a, b] of shape.edges) {
      const on = shape.faces.filter((f) =>
        f.some((x, k) => {
          const y = f[(k + 1) % f.length];
          return (x === a && y === b) || (x === b && y === a);
        }),
      );
      assert.equal(on.length, 2, `${s.solid} ${s.sides ?? ""}: edge ${a}-${b}`);
    }
  }
  assert.equal(sidesOf({ solid: "prism" }), 3);
  assert.equal(sidesOf({ solid: "pyramid" }), 4);
  assert.equal(sidesOf({ solid: "cube" }), 4);
});

test("the eye sees three faces of a box, and a solid hides the three edges at its back corner", () => {
  const cube = shapeOf({ solid: "cube" });
  const seen = facing(cube);
  const name = (f: number[]) => f.map((i) => cube.names[i]).join("");
  assert.deepEqual(
    cube.faces.filter((_, i) => seen[i]).map((f) => name(f)),
    ["EFGH", "ABFE", "BCGF"],
  );
  const back = hiddenEdges(cube);
  assert.deepEqual(
    cube.edges.map((_, e) => edgeName(cube, e)).filter((_, e) => back[e]),
    ["CD", "DA", "DH"],
  );
  // Depth runs up and to the right at half scale.
  assert.deepEqual(project([1, 0, 0]), { x: 1, y: 0 });
  assert.ok(Math.abs(project([0, 1, 0]).x - Math.SQRT1_2 / 2) < 1e-12);
  assert.deepEqual(
    measuresOf({ solid: "cuboid", size: [4, 3, 2] }),
    [4, 3, 4, 3, 4, 3, 4, 3, 2, 2, 2, 2],
  );
  assert.equal(measuresOf({ solid: "cuboid" }), undefined);
  assert.equal(measuresOf({ solid: "cube" }), undefined);
});

test("a place is a corner by its letter, or an edge by its two corners either way round", () => {
  const cube = shapeOf({ solid: "cube" });
  assert.deepEqual(placeOf(cube, "G"), { corner: 6 });
  assert.deepEqual(placeOf(cube, "AB"), { edge: 0 });
  assert.deepEqual(placeOf(cube, "BA"), { edge: 0 });
  for (const at of ["AC", "Z", "", "ABF", "AA"])
    assert.equal(placeOf(cube, at), undefined, `"${at}"`);
  const scene = {
    kind: "frame",
    solid: "cube",
    marks: [{ at: "FB", number: 4 }],
    missing: ["GC", "ZZ"],
  } as never;
  assert.deepEqual(markOf(scene, cube, { edge: 9 }), { at: "FB", number: 4 });
  assert.equal(markOf(scene, cube, { corner: 1 }), undefined);
  assert.deepEqual(
    missingOf(scene, cube).flatMap((gone, e) => (gone ? [edgeName(cube, e)] : [])),
    ["CG"],
  );
});

test("every wire, missing wire, hidden edge, dot, circle, box, thing, letter and walk is drawn once", () => {
  const cube = paint({
    kind: "frame",
    solid: "cube",
    letters: true,
    hidden: true,
    missing: ["AB", "CG"],
    marks: [
      { at: "A", number: 3 },
      { at: "G", ask: true },
      { at: "E", thing: "animal.ant" },
      { at: "BC", number: 12 },
      { at: "EF", ask: true },
    ],
    walk: ["A", "E", "F", "B"],
  }).svg;
  // Of 12 edges, 2 are missing and the solid hides DA, CD and DH behind it.
  assert.equal(drawn(cube, "missing"), 2);
  assert.equal(drawn(cube, "hidden"), 3);
  assert.equal(drawn(cube, "wire"), 7);
  assert.equal(drawn(cube, "face"), 3);
  assert.equal(drawn(cube, "corner"), 2);
  assert.equal(drawn(cube, "thing"), 1);
  assert.equal(uses(cube, "1f41c"), 1);
  assert.equal(drawn(cube, "dot"), 5);
  assert.equal(drawn(cube, "tag"), 2);
  assert.equal(drawn(cube, "walk"), 1);
  assert.equal(drawn(cube, "arrow"), 1);
  // The question marks are dashed, a circle and a box.
  assert.equal(cube.split('stroke-dasharray="4 3"').length - 1, 2);
  for (const letter of "ABCDEFGH") assert.ok(cube.includes(`>${letter}</text>`), letter);
  for (const said of [">3</text>", ">12</text>"]) assert.ok(cube.includes(said));
  assert.equal(cube.split(">?</text>").length - 1, 2);
  const box = paint({ kind: "frame", solid: "cuboid", size: [5, 3, 2] }).svg;
  // A cuboid with a size writes its three measures, and no letters unless asked.
  assert.equal(drawn(box, "tag"), 3);
  for (const said of [">5</text>", ">3</text>", ">2</text>"]) assert.ok(box.includes(said));
  assert.ok(!box.includes(">A</text>"));
  const octa = paint({ kind: "frame", solid: "octahedron", walk: ["B", "C"] }).svg;
  assert.equal(drawn(octa, "wire"), 12);
  assert.equal(drawn(octa, "dot"), 6);
  assert.equal(drawn(octa, "face"), 0);
  // A walk that starts at a circle rings it, and one that ends at a circle stops short of it.
  const ringed = paint({
    kind: "frame",
    solid: "cube",
    marks: [
      { at: "A", number: 1 },
      { at: "B", number: 2 },
    ],
    walk: ["A", "B"],
  }).svg;
  assert.ok(ringed.includes('r="20"'));
  assert.equal(drawn(ringed, "arrow"), 1);
  // A number of three digits is written smaller in its circle.
  assert.ok(
    paint({ kind: "frame", solid: "cube", marks: [{ at: "A", number: 125 }] }).svg.includes(
      'font-size="13.5"',
    ),
  );
});

test("a frame keeps to its size: the widest solid fits the page, a cuboid is drawn to its measures", () => {
  for (const s of solids) {
    const { width, height } = paint({ kind: "frame", ...s, letters: true } as Obj);
    assert.ok(width <= 520 && height <= 380, `${s.solid} ${s.sides ?? ""}: ${width} by ${height}`);
  }
  const long = paint({ kind: "frame", solid: "cuboid", size: [9, 2, 2] });
  const tall = paint({ kind: "frame", solid: "cuboid", size: [2, 2, 9] });
  assert.ok(long.width > 2 * long.height);
  assert.ok(tall.height > 2 * tall.width);
});

test("the words name the solid, its corners, edges, marks, missing wires and walk", () => {
  assert.equal(
    frame.describe({
      kind: "frame",
      solid: "cube",
      letters: true,
      missing: ["CG"],
      marks: [
        { at: "A", number: 3 },
        { at: "G", ask: true },
        { at: "E", thing: "animal.ant" },
        { at: "BC", number: 12 },
        { at: "EF", ask: true },
      ],
      walk: ["A", "E", "F"],
    }),
    "A wire frame of a cube. Its corners: A, B, C and D round the bottom, anticlockwise seen from above, starting at the front, and E, F, G and H above them in the same order. The letters are written beside the corners. Its 11 edges: AB, BC, CD, DA, EF, FG, GH, HE, AE, BF and DH. No wire runs along CG: that edge is missing, drawn faint and dotted. In circles at the corners: 3 at A and a question mark at G; the other 5 corners are empty. An ant at E. In boxes on the edges: 12 on BC and a question mark on EF. A walk is drawn along the wires, A to E to F, from a ring at its start to an arrow at its end.",
  );
  assert.equal(
    frame.describe({
      kind: "frame",
      solid: "pyramid",
      sides: 3,
      hidden: true,
      missing: ["AB", "CD"],
      marks: [
        { at: "A", number: 1 },
        { at: "B", number: 2 },
        { at: "C", number: 3 },
        { at: "D", number: 4 },
      ],
    }),
    "A wire frame of a triangular pyramid. Its corners: A, B and C round its base, anticlockwise seen from above, starting at the front, and D, its top, above the middle of the base. No letters are drawn; these name the corners here. Its 4 edges: BC, CA, AD and BD. No wire runs along AB and CD: those edges are missing, drawn faint and dotted. It is drawn as a solid, its faces in sight shaded, and the edges behind it dashed: BC and CA. In circles at the corners: 1 at A, 2 at B, 3 at C and 4 at D.",
  );
  assert.equal(
    frame.describe({ kind: "frame", solid: "octahedron", hidden: true, letters: true }),
    "A wire frame of an octahedron. Its corners: A at the top, B, C, D and E round its middle, anticlockwise seen from above, starting at the front, and F at the bottom. The letters are written beside the corners. Its 12 edges: AB, AC, AD, AE, BC, CD, DE, EB, BF, CF, DF and EF. It is drawn as a solid, its faces in sight shaded, and the edges behind it dashed: AD, CD, DE and DF.",
  );
  assert.match(
    frame.describe({ kind: "frame", solid: "cuboid", size: [4, 3, 2] }),
    /^A wire frame of a cuboid 4 wide, 3 deep and 2 tall, its width 4 written under AB, its depth 3 beside BC and its height 2 beside AE\. /,
  );
  assert.match(frame.describe({ kind: "frame", solid: "cuboid" }), /^A wire frame of a cuboid\. /);
  assert.match(
    frame.describe({ kind: "frame", solid: "prism", sides: 6 }),
    /^A wire frame of a hexagonal prism\. .* Its 18 edges: /,
  );
  assert.match(
    frame.describe({ kind: "frame", solid: "pyramid", sides: 5, hidden: true }),
    /^A wire frame of a pentagonal pyramid\. /,
  );
  assert.match(
    frame.describe({
      kind: "frame",
      solid: "cube",
      marks: [
        { at: "A", number: 1 },
        { at: "B", number: 2 },
        { at: "C", number: 3 },
        { at: "D", number: 4 },
        { at: "E", number: 5 },
        { at: "F", number: 6 },
        { at: "G", number: 7 },
      ],
    }),
    / and 7 at G; the other corner is empty\.$/,
  );
});

test("every limit refuses with its path", () => {
  const cube = { kind: "frame", solid: "cube" };
  const cases: [Obj, string][] = [
    [{ ...cube, colour: "red" }, "scene.colour: not a member of this kind"],
    [
      { kind: "frame", solid: "sphere" },
      "solid: must be one of cube, cuboid, prism, pyramid, octahedron",
    ],
    [{ ...cube, sides: 4 }, "sides: only a prism or a pyramid has a base of so many sides"],
    [{ kind: "frame", solid: "prism", sides: 7 }, "sides: must be from 3 to 6"],
    [{ ...cube, size: [2, 2, 2] }, "size: only a cuboid has a size, [width, depth, height]"],
    [
      { kind: "frame", solid: "cuboid", size: [2, 2] },
      "size: must be [width, depth, height], whole numbers from 1 to 9",
    ],
    [
      { kind: "frame", solid: "cuboid", size: [2, 0, 2] },
      "size: must be [width, depth, height], whole numbers from 1 to 9",
    ],
    [{ ...cube, letters: "yes" }, "letters: must be true or false"],
    [{ ...cube, hidden: 1 }, "hidden: must be true or false"],
    [{ ...cube, missing: [] }, "missing: must hold at least 1"],
    [
      {
        ...cube,
        missing: ["AB", "BC", "CD", "DA", "EF", "FG", "GH", "HE", "AE", "BF", "CG", "DH"],
      },
      "missing: must hold at most 11",
    ],
    [
      { ...cube, missing: ["AC"] },
      'missing[0]: must be an edge, by the letters of its two corners, as "AB"',
    ],
    [
      { ...cube, missing: ["A"] },
      'missing[0]: must be an edge, by the letters of its two corners, as "AB"',
    ],
    [
      { ...cube, missing: [3] },
      'missing[0]: must be an edge, by the letters of its two corners, as "AB"',
    ],
    [{ ...cube, missing: ["AB", "BA"] }, "missing[1]: the edge BA is missing already"],
    [{ ...cube, marks: [] }, "marks: must hold at least 1"],
    [{ ...cube, marks: ["A"] }, 'marks[0]: must be a mark, as {"at": "A", "number": 3}'],
    [
      { ...cube, marks: [{ at: "A", number: 1, size: 2 }] },
      "marks[0].size: not a member of a mark",
    ],
    [
      { ...cube, marks: [{ at: "I", number: 1 }] },
      'marks[0].at: must be a corner, as "A", or an edge, as "AB": the corners are A, B, C, D, E, F, G, H',
    ],
    [{ ...cube, marks: [{ at: "A" }] }, "marks[0]: give one of number, ask or thing"],
    [
      { ...cube, marks: [{ at: "A", number: 1, ask: true }] },
      "marks[0]: give one of number, ask or thing",
    ],
    [{ ...cube, marks: [{ at: "A", number: 1000 }] }, "marks[0].number: must be from -99 to 999"],
    [{ ...cube, marks: [{ at: "A", number: 1.5 }] }, "marks[0].number: must be a whole number"],
    [{ ...cube, marks: [{ at: "A", ask: false }] }, "marks[0].ask: must be true"],
    [
      { ...cube, marks: [{ at: "A", thing: "animal.spider" }] },
      'marks[0].thing: must be an object of the list, as "animal.ant"',
    ],
    [
      { ...cube, marks: [{ at: "AB", thing: "animal.ant" }] },
      "marks[0].thing: a thing stands at a corner",
    ],
    [
      {
        ...cube,
        marks: [
          { at: "AB", number: 1 },
          { at: "BA", number: 2 },
        ],
      },
      "marks[1].at: marks[0] stands there too",
    ],
    [
      { ...cube, missing: ["AB"], marks: [{ at: "BA", number: 1 }] },
      "marks[0].at: the edge BA is missing",
    ],
    [
      { kind: "frame", solid: "cuboid", size: [3, 2, 2], marks: [{ at: "CD", number: 1 }] },
      "marks[0].at: a cuboid with a size has its measures on its edges; mark only corners",
    ],
    [{ ...cube, walk: ["A"] }, "walk: must hold at least 2"],
    [
      { ...cube, walk: Array.from({ length: 31 }, (_, i) => (i % 2 ? "B" : "A")) },
      "walk: must hold at most 30",
    ],
    [{ ...cube, walk: ["A", "Z"] }, "walk[1]: must be a corner's letter: A, B, C, D, E, F, G, H"],
    [{ ...cube, walk: ["A", "AB"] }, "walk[1]: must be a corner's letter: A, B, C, D, E, F, G, H"],
    [{ ...cube, walk: ["A", "C"] }, "walk[1]: no edge joins A and C"],
    [
      { ...cube, missing: ["BC"], walk: ["A", "B", "C"] },
      "walk[2]: the wire between B and C is missing",
    ],
    // A cuboid 1 deep draws its depth so short that circles at the back meet those at the front.
    [
      {
        kind: "frame",
        solid: "cuboid",
        size: [4, 1, 5],
        marks: [
          { at: "A", number: 1 },
          { at: "D", number: 2 },
        ],
      },
      "marks[1].at: its circle would lie on the one at A; mark fewer corners",
    ],
    [
      { kind: "frame", solid: "cuboid", size: [1, 2, 5], marks: [{ at: "D", number: 2 }] },
      "marks[0].at: its circle would lie on the edge BF",
    ],
    [
      { kind: "frame", solid: "cuboid", size: [1, 1, 4], marks: [{ at: "B", number: 2 }] },
      "size: the measure beside BC would lie on the mark at B; mark fewer corners or give other measures",
    ],
    // A depth whose slant matches the width draws the back edge DH on the front edge BF.
    [
      { kind: "frame", solid: "cuboid", size: [1, 3, 3] },
      "size: drawn, the corner D would lie on the edge BF; give the cuboid other measures",
    ],
    [
      { kind: "frame", solid: "cuboid", size: [1, 1, 9] },
      "size: drawn, the corners A and D would lie too close together; give measures nearer one another",
    ],
  ];
  for (const [scene, problem] of cases)
    assert.ok(refuse(scene).includes(problem), `${problem}\n${refuse(scene).join("\n")}`);
  // Boxes on every edge of a pentagonal prism, and circles at every corner, leave no room.
  const prism = shapeOf({ solid: "prism", sides: 5 });
  const crowded = {
    kind: "frame",
    solid: "prism",
    sides: 5,
    marks: [
      ...prism.names.map((at, i) => ({ at, number: 10 + i })),
      ...prism.edges.map((_, e) => ({ at: edgeName(prism, e), number: 100 + e })),
    ],
  };
  assert.ok(
    refuse(crowded).includes(
      "marks[11]: the number on BC would lie on the mark at B; mark fewer edges or corners",
    ),
    refuse(crowded).join("\n"),
  );
  // A wrong solid is read no further.
  assert.deepEqual(refuse({ kind: "frame", solid: "cube", sides: 3, missing: ["XY"] }), [
    "sides: only a prism or a pyramid has a base of so many sides",
  ]);
});
