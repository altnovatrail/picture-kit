import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { ropes } from "../src/kinds/ropes.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";

function checked(scene: Obj): string[] {
  const problems: string[] = [];
  ropes.check(scene, problems);
  return problems;
}

function drawn(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(checked(scene), []);
  const pen = new Pen();
  const size = ropes.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

function uses(svg: string, code: string): number {
  return svg.split(`href="#e${code}"`).length - 1;
}

function parts(svg: string, name: string): number {
  return svg.split(`class="${name}"`).length - 1;
}

const cross: Obj = {
  kind: "ropes",
  ropes: [
    {
      path: [
        [0, 1],
        [2, 1],
        [4, 1],
      ],
    },
    {
      path: [
        [2, 0],
        [2, 1, "under"],
        [2, 2],
      ],
    },
  ],
};

/** curl is a rope that crosses itself once, at (2, 4), with the pass marked "under" given. */
const curl = (under: 1 | 5): Obj => ({
  kind: "ropes",
  ropes: [
    {
      path: [
        [0.5, 4.5],
        [2, 4],
        [3, 3],
        [2, 2],
        [1, 3],
        [2, 4],
        [3.5, 4.5],
      ].map((p, i) => (i === under ? [...p, "under"] : p)),
    },
  ],
});

/** overPieces reads, for each crossing, which way the strand drawn on top runs: from its first point to its last. */
function overPieces(svg: string): { dx: number; dy: number }[] {
  return [...svg.matchAll(/<g class="over">(.*?)<\/g>/g)].map(([, inner]) => {
    const d = [...inner!.matchAll(/ d="([^"]+)"/g)].at(-1)![1]!;
    const xy = [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
    return { dx: xy.at(-1)![0]! - xy[0]![0]!, dy: xy.at(-1)![1]! - xy[0]![1]! };
  });
}

test("every rope, crossing, end, thing and peg is drawn once", () => {
  const { svg, width } = drawn(cross);
  assert.equal(parts(svg, "rope"), 2);
  assert.equal(parts(svg, "over"), 1);
  assert.equal(parts(svg, "end"), 4);
  assert.equal(parts(svg, "peg"), 0);
  assert.ok(width <= 640);
  const things = drawn({
    kind: "ropes",
    ropes: [
      {
        path: [
          [0, 2],
          [3, 2],
          [6, 2],
        ],
        start: "person.girl",
        end: { ball: "red" },
        label: "A",
      },
      {
        path: [
          [3, 0.5],
          [3, 2, "under"],
          [3, 3.5],
        ],
        end: "toy.kite",
      },
    ],
    pegs: [{ at: [1.5, 1], label: "P" }, { at: [4.5, 3] }],
  }).svg;
  assert.equal(parts(things, "rope"), 2);
  assert.equal(parts(things, "over"), 1);
  assert.equal(parts(things, "end"), 1);
  assert.equal(parts(things, "peg"), 2);
  assert.equal(uses(things, "1f467"), 1);
  assert.equal(uses(things, "1fa81"), 1);
  for (const label of ["A", "P"]) assert.equal(things.split(`>${label}</text>`).length - 1, 1);
  const rings = drawn({
    kind: "ropes",
    ropes: [
      {
        closed: true,
        path: [
          [2.5, 2],
          [4, 2.5],
          [4.5, 4],
          [4, 5.5, "under"],
          [2.5, 6],
          [1, 5.5],
          [0.5, 4],
          [1, 2.5],
        ],
      },
      {
        closed: true,
        path: [
          [5.5, 2],
          [7, 2.5],
          [7.5, 4],
          [7, 5.5],
          [5.5, 6],
          [4, 5.5],
          [3.5, 4],
          [4, 2.5, "under"],
        ],
      },
    ],
  }).svg;
  assert.equal(parts(rings, "rope"), 2);
  assert.equal(parts(rings, "over"), 2);
  assert.equal(parts(rings, "end"), 0);
});

test("where a rope crosses itself, the pass not marked under is drawn on top", () => {
  // The first pass runs up to the right, the second down to the right.
  const [first] = overPieces(drawn(curl(5)).svg);
  assert.ok(first!.dx > 0 && first!.dy < 0, JSON.stringify(first));
  const [second] = overPieces(drawn(curl(1)).svg);
  assert.ok(second!.dx > 0 && second!.dy > 0, JSON.stringify(second));
  const [across] = overPieces(drawn(cross).svg);
  assert.ok(Math.abs(across!.dy) < 0.5 && across!.dx > 40, "rope 1 lies on top, across");
});

test("each limit refuses with its path", () => {
  const one = (r: Obj, more: Obj = {}): Obj => ({
    kind: "ropes",
    ropes: [
      {
        path: [
          [0, 1],
          [4, 1],
        ],
        ...r,
      },
    ],
    ...more,
  });
  const cases: [Obj, string][] = [
    [{ kind: "ropes", ropes: [] }, "ropes: must hold at least 1"],
    [
      {
        kind: "ropes",
        ropes: Array.from({ length: 7 }, (_, i) => ({
          path: [
            [0, i],
            [4, i],
          ],
        })),
      },
      "ropes: must hold at most 6",
    ],
    [one({ path: [[0, 1]] }), "ropes[0].path: must hold at least 2"],
    [one({ closed: true }), "ropes[0].path: must hold at least 3"],
    [
      one({ path: Array.from({ length: 25 }, (_, i) => [i / 2, i % 2]) }),
      "ropes[0].path: must hold at most 24",
    ],
    [
      one({
        path: [
          [0, 1],
          [12.5, 1],
        ],
      }),
      "ropes[0].path[1][0]: must be a number from 0 to 12, in steps of 0.5",
    ],
    [
      one({
        path: [
          [0, 1],
          [4, 0.3],
        ],
      }),
      "ropes[0].path[1][1]: must be a number from 0 to 8, in steps of 0.5",
    ],
    [
      one({
        path: [
          [0, 1],
          [2, 1, "over"],
          [4, 1],
        ],
      }),
      'ropes[0].path[1][2]: may only be "under"',
    ],
    [
      one({ path: [[0, 1], [4]] }),
      'ropes[0].path[1]: must be [across, down] or [across, down, "under"]',
    ],
    [
      one({
        path: [
          [0, 1],
          [0, 1],
          [4, 1],
        ],
      }),
      "ropes[0].path[1]: is the same point as the one before",
    ],
    [
      one({
        closed: true,
        path: [
          [0, 0],
          [2, 0],
          [1, 2],
          [0, 0],
        ],
      }),
      "ropes[0].path: a closed rope comes back to its first point by itself",
    ],
    [one({ closed: "yes" }), "ropes[0].closed: must be true or false"],
    [one({ color: "teal" }), "ropes[0].color: must be a colour"],
    [
      one({
        closed: true,
        path: [
          [0, 0],
          [2, 0],
          [1, 2],
        ],
        start: "toy.kite",
      }),
      "ropes[0].start: a closed rope has no ends",
    ],
    [one({ start: "fruit.durian" }), 'ropes[0].start: "fruit.durian" is not an object of the list'],
    [one({ label: "ABCD" }), "ropes[0].label: at most 3 characters"],
    [one({ knot: true }), "ropes[0].knot: not a member of this kind"],
    [one({}, { pegs: [] }), "pegs: must hold at least 1"],
    [
      one({}, { pegs: Array.from({ length: 13 }, (_, i) => ({ at: [i % 12, 4] })) }),
      "pegs: must hold at most 12",
    ],
    [one({}, { pegs: [{ at: [13, 4] }] }), "pegs[0].at[0]: must be a number from 0 to 12"],
    [one({}, { pegs: [{ at: [2, 4], label: "ABC" }] }), "pegs[0].label: at most 2 characters"],
    [one({}, { pegs: [{ at: [2, 1] }] }), "pegs[0]: ropes[0] runs through the peg at (2, 1)"],
    [
      one({
        path: [
          [0, 1],
          [2, 1, "under"],
          [4, 1],
        ],
      }),
      'ropes[0].path[1]: is marked "under", but no other strand passes (2, 1)',
    ],
    [
      {
        kind: "ropes",
        ropes: [
          {
            path: [
              [0, 1],
              [2, 1],
              [4, 1],
            ],
          },
          {
            path: [
              [2, 0],
              [2, 1],
              [2, 2],
            ],
          },
        ],
      },
      'ropes[1].path[1]: two strands cross at (2, 1); mark exactly one of the two passes "under"',
    ],
    [
      {
        kind: "ropes",
        ropes: [
          {
            path: [
              [0, 1],
              [2, 1],
              [4, 1],
            ],
          },
          {
            path: [
              [2, 1, "under"],
              [2, 3],
            ],
          },
        ],
      },
      "ropes[1].path[0]: an end of a rope cannot be a crossing at (2, 1)",
    ],
    [
      {
        kind: "ropes",
        ropes: [
          {
            path: [
              [0, 1],
              [2, 1],
              [4, 1],
            ],
          },
          {
            path: [
              [2, 0],
              [2, 1, "under"],
              [2, 2],
            ],
          },
          {
            path: [
              [1, 0],
              [2, 1, "under"],
              [3, 2],
            ],
          },
        ],
      },
      "ropes[0].path[1]: 3 strands pass (2, 1); a crossing has two",
    ],
    [
      {
        kind: "ropes",
        ropes: [
          {
            path: [
              [0, 1],
              [2, 1],
              [4, 1],
            ],
          },
          {
            path: [
              [0, 1.5],
              [2, 1, "under"],
              [4, 0.5],
            ],
          },
        ],
      },
      "ropes[1].path[1]: the strands at (2, 1) run almost alongside",
    ],
    [
      {
        kind: "ropes",
        ropes: [
          {
            path: [
              [0, 1],
              [4, 1],
            ],
          },
          {
            path: [
              [2, 0],
              [2, 2],
            ],
          },
        ],
      },
      "ropes[0]: crosses ropes[1] near (2, 1), where no point of both paths is",
    ],
    [
      {
        kind: "ropes",
        ropes: [
          {
            path: [
              [0, 1],
              [2, 1],
              [5, 1],
            ],
          },
          {
            path: [
              [2, 0],
              [2, 1, "under"],
              [3.5, 1.5],
              [5, 1.5],
            ],
          },
        ],
      },
      "ropes[0]: comes too close to ropes[1] near (2.5, 1)",
    ],
    [
      {
        kind: "ropes",
        ropes: [
          {
            path: [
              [0, 1],
              [4, 1],
            ],
          },
          {
            path: [
              [2, 1.5],
              [2, 4],
            ],
            start: "toy.kite",
          },
        ],
      },
      "ropes[1].start: the end at (2, 1.5) touches ropes[0]",
    ],
    [
      {
        kind: "ropes",
        ropes: [
          {
            path: [
              [1, 2],
              [4, 2],
            ],
            label: "A",
          },
          {
            path: [
              [0.5, 1],
              [0.5, 4],
            ],
          },
        ],
      },
      "ropes[0].label: there is no room for the label",
    ],
  ];
  for (const [scene, problem] of cases) {
    const found = checked(scene);
    assert.ok(
      found.some((p) => p.startsWith(problem)),
      `expected "${problem}", got ${JSON.stringify(found)}`,
    );
  }
});

test("the words give every rope's way and crossing, the ends by place, and name no knot", () => {
  assert.equal(
    ropes.describe(cross),
    "2 ropes on a table. Places are given as (across, down), in steps of the grid from the top left corner. Rope 1: red, from (0, 1) through (2, 1) to (4, 1). Going along it from its start, it passes over rope 2 at (2, 1). Rope 2: blue, from (2, 0) through (2, 1) to (2, 2). Going along it from its start, it passes under rope 1 at (2, 1).",
  );
  assert.equal(
    ropes.describe({
      kind: "ropes",
      ropes: [
        {
          path: [
            [0, 3],
            [3, 3],
          ],
          start: "animal.dog",
          end: "person.girl",
          label: "A",
        },
      ],
      pegs: [{ at: [1.5, 1] }],
    }),
    "A rope on a table, and 1 peg. Places are given as (across, down), in steps of the grid from the top left corner. Rope A: red, from (0, 3) to (3, 3). It crosses nothing. At the ends of the ropes: a dog at (0, 3), a girl at (3, 3). Pegs: peg 1 at (1.5, 1).",
  );
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/ropes.json"), "utf8"),
  ) as Obj[];
  for (const s of scenes) {
    const words = ropes.describe(s);
    assert.doesNotMatch(
      words,
      /\b(knot|knots|knotted|linked|tangled|inside|outside|top of|holds)\b/,
      words,
    );
    // Each crossing is told twice, once from each pass.
    const visits = (s.ropes as { path: unknown[][] }[]).flatMap((r) =>
      r.path.filter((p) => p[2] === "under"),
    );
    assert.equal((words.match(/ under /g) ?? []).length, visits.length, words);
    assert.equal((words.match(/ over /g) ?? []).length, visits.length, words);
  }
});

test("every example passes, keeps to its width and draws the same bytes twice", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/ropes.json"), "utf8"),
  ) as Obj[];
  const grades = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/grades/ropes.json"), "utf8"),
  ) as { grade: number; why: string }[];
  assert.equal(scenes.length, 11);
  assert.equal(grades.length, scenes.length);
  for (const [i, scene] of scenes.entries()) {
    const a = drawn(scene);
    assert.ok(a.width <= 640, `example ${i + 1}: ${a.width} wide`);
    assert.equal(a.svg, drawn(structuredClone(scene)).svg, `example ${i + 1}`);
    const all = scene.ropes as { path: unknown[][] }[];
    assert.equal(parts(a.svg, "rope"), all.length, `example ${i + 1}`);
    const unders = all.flatMap((r) => r.path.filter((p) => p[2] === "under")).length;
    assert.equal(parts(a.svg, "over"), unders, `example ${i + 1}`);
    assert.equal(
      parts(a.svg, "peg"),
      ((scene.pegs as Obj[] | undefined) ?? []).length,
      `example ${i + 1}`,
    );
    for (const m of a.svg.matchAll(/font-size="([\d.]+)"/g))
      assert.ok(Number(m[1]) >= 14, `example ${i + 1}: text of ${m[1]} px`);
    const g = grades[i]!;
    assert.ok(Number.isInteger(g.grade) && g.grade >= 1 && g.grade <= 6, `example ${i + 1}`);
    assert.ok(g.why.split(" ").length <= 12, `example ${i + 1}: ${g.why}`);
  }
});
