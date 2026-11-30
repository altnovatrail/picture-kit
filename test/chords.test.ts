import assert from "node:assert/strict";
import { test } from "node:test";
import { type ChordsScene, chords, figureOf, numbered } from "../src/kinds/chords.ts";
import {
  type Chord,
  crosses,
  crossingsOf,
  cyclotomic,
  meet,
  regionCount,
  regionsOf,
  triangleCount,
} from "../src/kinds/chords-parts.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { examples, uses } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  chords.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = chords.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: chords, points, numbers, arcs. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;

const words = (scene: Obj) => chords.describe(scene);

/** Every two of n points, as chords. */
function every(n: number): Chord[] {
  const out: Chord[] = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) out.push([i, j]);
  return out;
}

const steps = (n: number) => Array.from({ length: n }, (_, i) => i);

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  const scenes = examples("chords") as Obj[];
  assert.ok(scenes.length >= 9);
  for (const [i, scene] of scenes.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 640, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
  }
});

test("each chord, point, thing, number and marked arc is drawn once", () => {
  const scene: Obj = {
    kind: "chords",
    points: 6,
    labels: true,
    things: ["person.girl", "person.boy", "person.girl", "person.boy", "person.girl", "person.boy"],
    chords: [
      ["A", "C"],
      [0, 3],
      ["B", "F"],
      ["C", "E"],
    ],
    numbers: true,
    arcs: [60, null, "?", 60, null, 60],
  };
  const svg = paint(scene).svg;
  assert.equal(drawn(svg, "chord"), 4);
  assert.equal(drawn(svg, "point"), 6);
  assert.equal(uses(svg, "1f467"), 3);
  assert.equal(uses(svg, "1f466"), 3);
  assert.equal(drawn(svg, "number"), figureOf(scene as ChordsScene).regions);
  assert.equal(drawn(svg, "arc"), 4);
  for (const label of ["A", "B", "C", "D", "E", "F", "60°", "?"])
    assert.ok(svg.includes(`>${label}</text>`), label);
  const all = paint({ kind: "chords", points: 8, all: true, meet: true });
  assert.equal(drawn(all.svg, "chord"), 28);
  assert.equal(drawn(all.svg, "point"), 8);
  assert.equal(drawn(all.svg, "number"), 0);
  // With no labels or arcs the picture keeps close to its circle.
  assert.equal(all.width, 2 * (12 + 10 + 150));
});

test("crossings are the turns of the chords' ends; three meet where the cyclotomic test says", () => {
  assert.deepEqual(cyclotomic(1), [-1, 1]);
  assert.deepEqual(cyclotomic(6), [1, -1, 1]);
  assert.deepEqual(cyclotomic(12), [1, 0, -1, 0, 1]);
  assert.deepEqual(cyclotomic(9), [1, 0, 0, 1, 0, 0, 1]);
  const at = steps(6);
  assert.ok(crosses(at, [0, 3], [1, 4]));
  assert.ok(!crosses(at, [0, 2], [3, 5]));
  assert.ok(!crosses(at, [0, 2], [2, 4]));
  // The three long diagonals of a regular hexagon meet at its centre; a short one does not.
  assert.ok(meet(6, [0, 3], [1, 4], [2, 5]));
  assert.ok(!meet(6, [0, 3], [1, 4], [2, 4]));
  // In a regular 12-gon, 0-5, 1-8 and 3-10 do not meet; the diameters 0-6, 3-9 and 1-7 do.
  assert.ok(meet(12, [0, 6], [3, 9], [1, 7]));
  // The diagonals of a regular polygon: the points where they cross, and the regions of the disc,
  // its segments outside the polygon included.
  const known: [number, number, number, number][] = [
    [4, 1, 8, 8],
    [5, 5, 16, 35],
    [6, 13, 30, 110],
    [7, 35, 57, 287],
    [8, 49, 88, 632],
    [9, 126, 163, 1302],
    [10, 161, 230, 2400],
    [12, 301, 456, 6956],
  ];
  for (const [n, points, regions, triangles] of known) {
    const c = crossingsOf(n, steps(n), every(n));
    assert.equal(c.points.length, points, `${n} points`);
    assert.equal(regionCount(every(n).length, c), regions, `${n} regions`);
    assert.equal(regionsOf(n, steps(n), every(n), c).length, regions, `${n} traced`);
    assert.equal(triangleCount(every(n), c), triangles, `${n} triangles`);
  }
  // Points in general position: no three chords meet, and n points cut the disc into
  // 1 + C(n, 2) + C(n, 4) regions.
  const loose = [0, 3, 7, 12, 16, 21];
  const c = crossingsOf(24, loose, every(6));
  assert.equal(c.points.length, 15);
  assert.equal(regionCount(15, c), 31);
  assert.equal(regionsOf(24, loose, every(6), c).length, 31);
  // A disc with no chords is one region.
  assert.equal(regionsOf(5, steps(5), [], { pairs: [], points: [] }).length, 1);
});

test("the regions traced agree with the count on many sets of chords", () => {
  let seed = 7;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let round = 0; round < 60; round++) {
    const m = 12 + Math.floor(next() * 13);
    const n = 3 + Math.floor(next() * 6);
    const at = [0];
    while (at.length < n) {
      const k = 1 + Math.floor(next() * (m - 1));
      if (!at.includes(k)) at.push(k);
    }
    at.sort((a, b) => a - b);
    const pairs = every(n).filter(() => next() < 0.5);
    const scene = {
      kind: "chords",
      points: n,
      steps: m,
      at,
      chords: pairs,
      meet: true,
    } as unknown as ChordsScene;
    const c = crossingsOf(m, at, pairs);
    // Only scenes the check passes are traced; their crossings stand apart.
    const problems = refuse(scene as unknown as Obj).filter((p) => !p.startsWith("meet"));
    if (problems.length > 0) continue;
    assert.equal(regionsOf(m, at, pairs, c).length, regionCount(pairs.length, c), `round ${round}`);
  }
});

test("the check refuses each limit with its path", () => {
  const base: Obj = { kind: "chords", points: 6, labels: true, chords: [["A", "D"]] };
  const cases: [Obj, string[]][] = [
    [{ kind: "chords", points: 1 }, ["points: must be from 2 to 12"]],
    [{ kind: "chords", points: 6, wide: 2 }, ["scene.wide: not a member of this kind"]],
    [{ kind: "chords", points: 6, steps: 12 }, ["at: give the step of each point with steps"]],
    [
      { kind: "chords", points: 3, at: [0, 1, 2] },
      ["steps: give the steps the turn is split into with at"],
    ],
    [
      { kind: "chords", points: 3, steps: 12, at: [1, 4, 4] },
      [
        "at[0]: the first point stands at the top, step 0",
        "at[2]: the points go clockwise, each at a later step than the one before",
      ],
    ],
    [{ kind: "chords", points: 3, steps: 30, at: [0, 4, 8] }, ["steps: must be from 3 to 24"]],
    [
      { kind: "chords", points: 5, steps: 4, at: [0, 1, 2, 3, 3] },
      [
        "at[4]: the points go clockwise, each at a later step than the one before",
        "steps: at least 5, one for each point",
      ],
    ],
    [{ kind: "chords", points: 3, labels: ["A", "B"] }, ["labels: must hold at least 3"]],
    [
      { kind: "chords", points: 3, labels: ["A", "A", "Bee"] },
      ['labels[1]: "A" labels another point too', "labels[2]: at most 2 characters"],
    ],
    [
      { kind: "chords", points: 2, things: ["animal.dog", "fruit.kiwano"] },
      ['things[1]: "fruit.kiwano" is not an object of the list'],
    ],
    [{ ...base, chords: [["A", "Z"]] }, ['chords[0][1]: no point is labelled "Z"']],
    [{ ...base, chords: [[0, 9]] }, ["chords[0][1]: must be from 0 to 5"]],
    [{ ...base, chords: [[1, 1]] }, ["chords[0]: a chord joins two different points"]],
    [
      {
        ...base,
        chords: [
          ["A", "C"],
          [2, 0],
        ],
      },
      ["chords[1]: the same chord is drawn twice"],
    ],
    [
      { ...base, chords: ["AC"] },
      ['chords[0]: must be two points, by index from 0 or by label, as ["A", "C"]'],
    ],
    [{ ...base, all: true }, ["chords: all joins every two points already"]],
    [
      { kind: "chords", points: 9, all: true },
      ["all: at most 28 chords; every two of 9 points make more"],
    ],
    [{ kind: "chords", points: 4, all: false }, ["all: must be true, or left out"]],
    [
      { ...base, meet: 1, numbers: "yes", color: "teal" },
      [
        "meet: must be true, or left out",
        "numbers: must be true, or left out",
        "color: must be a colour: red, orange, yellow, green, blue, purple, pink, brown, gray, white, black",
      ],
    ],
    [
      { kind: "chords", points: 4, numbers: true },
      [
        "numbers: the words name a region by its sides; label the points",
        "numbers: there are no chords to cut the circle into regions",
      ],
    ],
    [
      { kind: "chords", points: 6, labels: true, all: true },
      [
        "chords: AD, BE and CF pass through one point inside; say so with meet: true, or move a point",
      ],
    ],
    [{ ...base, meet: true }, ["meet: no three chords pass through one point; leave meet out"]],
    [{ ...base, arcs: [60, 60] }, ["arcs: must hold at least 6"]],
    [
      { ...base, arcs: [60, 90, null, "?", 60, 0] },
      [
        "arcs[1]: the arc from point 2 to the next is 60 degrees as the points stand, not 90",
        "arcs[5]: must be from 1 to 359",
      ],
    ],
    [
      { kind: "chords", points: 3, steps: 7, at: [0, 2, 4], arcs: [null, "?", 100] },
      [
        'arcs[2]: the arc from point 3 to the next is no whole number of degrees; mark it null or "?"',
      ],
    ],
  ];
  for (const [scene, problems] of cases)
    assert.deepEqual(
      refuse(scene).sort((a, b) => a.localeCompare(b)),
      [...problems].sort((a, b) => a.localeCompare(b)),
      JSON.stringify(scene),
    );
});

test("the check refuses what the drawing could not show well", () => {
  // Two crossings a hair apart, and a crossing hard by the circle.
  const near = refuse({
    kind: "chords",
    points: 7,
    steps: 14,
    at: [0, 2, 4, 7, 9, 11, 12],
    labels: true,
    chords: [
      ["A", "E"],
      ["B", "F"],
      ["C", "G"],
    ],
  });
  assert.ok(near.some((p) => p.startsWith("chords: two crossings stand too near to tell apart")));
  const edge = refuse({
    kind: "chords",
    points: 4,
    steps: 24,
    at: [0, 1, 2, 12],
    chords: [
      [0, 2],
      [1, 3],
    ],
  });
  assert.ok(
    edge.some((p) => p.includes("cross too near the circle")),
    edge.join("; "),
  );
  const crowded = refuse({
    kind: "chords",
    points: 3,
    steps: 24,
    at: [0, 1, 12],
    things: ["animal.dog", "animal.cat", "animal.fox"],
  });
  assert.deepEqual(crowded, [
    "at[0]: things at neighbouring points this close overlap; space them out",
  ]);
  const labelled = refuse({
    kind: "chords",
    points: 3,
    steps: 24,
    at: [0, 1, 12],
    labels: true,
    arcs: [15, "?", null],
  });
  assert.deepEqual(labelled, [
    "arcs[0]: overlaps labels[0]; space the points out",
    "arcs[0]: overlaps labels[1]; space the points out",
  ]);
  const small = refuse({
    kind: "chords",
    points: 6,
    labels: true,
    all: true,
    meet: true,
    numbers: true,
  });
  assert.ok(small.includes("numbers: region 13 is too small for its number; draw fewer chords"));
  const many = refuse({
    kind: "chords",
    points: 12,
    labels: true,
    chords: [
      ["A", "C"],
      ["B", "D"],
      ["C", "E"],
      ["D", "F"],
      ["E", "G"],
      ["F", "H"],
      ["G", "I"],
      ["H", "J"],
      ["I", "K"],
      ["J", "L"],
      ["K", "A"],
      ["L", "B"],
      ["A", "G"],
      ["D", "J"],
    ],
    numbers: true,
  });
  assert.ok(
    many.includes("numbers: at most 30 regions are numbered; draw fewer chords"),
    many.join("; "),
  );
});

test("the words say every point, label, thing, chord, meeting, arc and region, and no count", () => {
  const scenes = examples("chords") as Obj[];
  const handshakes = words(scenes[0]!);
  assert.match(
    handshakes,
    /6 points on it, evenly spaced and lettered A to F clockwise from the top/,
  );
  assert.match(handshakes, /a girl; a boy; a girl; a boy; a girl; a boy\./);
  assert.match(handshakes, /5 blue chords are drawn: AC, AD, BE, BF and CE\./);
  assert.doesNotMatch(handshakes, /cross|region|triangle/);
  assert.match(
    words(scenes[2]!),
    /Every two of the points are joined by a blue chord, 15 chords in all\. Chords AD, BE and CF pass through one point inside the circle\./,
  );
  assert.match(words(scenes[3]!), /not evenly spaced/);
  assert.match(
    words(scenes[7]!),
    /No chords are drawn\. Arcs between neighbouring points are marked, clockwise: from A to B, 60°; from B to C, 90°; from C to D, 60°; from D to E, 60°; from E to A, a question mark\./,
  );
  assert.match(
    words(scenes[8]!),
    /the 1st at the top and the others clockwise from it\. At the points, in that order: a fox; a rabbit;/,
  );
  const regions = words(scenes[6]!);
  assert.match(regions, /region 3, bounded by chords AC, AD and BF;/);
  assert.match(regions, /region 2, bounded by chords AC and BF, and the arc from A to B;/);
  assert.equal(regions.split("region ").length - 1, figureOf(scenes[6] as ChordsScene).regions);
  const named = words({
    kind: "chords",
    points: 4,
    labels: ["P1", "P2", "Q", "R"],
    chords: [
      ["P1", "Q"],
      ["P2", "R"],
    ],
    numbers: true,
    things: ["animal.cat", { ask: true }, "animal.dog", "animal.owl"],
  });
  assert.match(named, /labelled P1, P2, Q and R clockwise from the top/);
  assert.match(named, /a cat; a question mark; a dog; an owl/);
  assert.match(named, /2 blue chords are drawn: P1–Q and P2–R\./);
  assert.match(named, /region 1, bounded by chords P1–Q and P2–R, and the arc from R to P1;/);
  const bare = words({ kind: "chords", points: 5, chords: [[0, 2]], color: "red" });
  assert.match(bare, /1 red chord is drawn: 1st–3rd\./);
  const unlabelled = words({
    kind: "chords",
    points: 4,
    chords: [
      [0, 2],
      [1, 3],
    ],
  });
  assert.doesNotMatch(unlabelled, /pass through/);
});

test("the numbers go from the top down, and each region's room holds its number", () => {
  const scene = (examples("chords") as Obj[])[6] as ChordsScene;
  const regions = numbered(scene);
  for (let i = 1; i < regions.length; i++)
    assert.ok(Math.round(regions[i]!.inside.y * 150) >= Math.round(regions[i - 1]!.inside.y * 150));
  for (const r of regions) assert.ok(r.room * 150 >= 9.5);
});
