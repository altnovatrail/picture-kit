import assert from "node:assert/strict";
import { test } from "node:test";
import type { NetFace } from "../src/kinds/net.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove, solvers } from "../src/solve/index.ts";
import { netSolver } from "../src/solve/net.ts";
import { unread } from "../src/solve/proof.ts";
import { type ColorName, colorNames } from "../src/style.ts";
import { pictures, turns } from "./uses.ts";

const paint = (...colors: string[]): NetFace[] => colors.map((color) => ({ color })) as NetFace[];
const stickers = (...things: string[]) => things.map((thing) => ({ thing }));
const dots = (...pips: number[]) => pips.map((p) => ({ pips: p }));
const blank = Array.from({ length: 6 }, () => ({}));
const one = (rows: string[], faces: readonly object[] = blank, more: object = {}) => ({
  kind: "net",
  nets: [{ rows, faces, ...more }],
});
/** shape is a picture option of which-net. */
const shape = (rows: string[], faces: readonly object[] = blank) =>
  one(rows, faces, { maybe: true });
const structure = (more: object) => ({ kind: "cubes", structures: [more] });
/** cube is one cube painted top, front, right. */
const cube = (top: string, front: string, right: string) =>
  structure({ cubes: [{ at: [0, 0, 0], faces: { top, front, right } }] });
const white = structure({ cubes: [[0, 0, 0]] });

const proof = (scene: unknown, question: unknown, choices?: unknown[]) =>
  prove("net", scene, question, undefined, choices && pictures(choices));
const answer = (scene: unknown, question: unknown, choices?: unknown[]) => {
  const p = proof(scene, question, choices);
  return p.proved ? p.answer : p.why;
};
const refused = (scene: unknown, question: unknown, choices?: unknown[], givens?: unknown) => {
  try {
    prove("net", scene, question, givens, choices && pictures(choices));
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};

const hooked = ["#...", "####", "..#."];
const sky = one(
  hooked,
  stickers(
    "nature.star",
    "fruit.apple",
    "nature.sun",
    "nature.cloud",
    "nature.moon",
    "nature.tulip",
  ),
);
const cross = [".#..", "####", ".#.."];
const paper = one(
  [".#..", "####", "...#"],
  paint("red", "blue", "yellow", "green", "orange", "purple"),
);

// --- folding by hand, apart from the kind's rolling -------------------------------------------

type V = [number, number, number];
const minus = (v: V): V => [-v[0], -v[1], -v[2]];
const cross3 = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const same = (a: V, b: V) => a.every((x, i) => x === b[i]);

/**
 * folded gives each square its outward direction and where the page's right and down point on it,
 * x to the right, y to the front, z up: the first square is the top, each next one turns down over
 * the edge it is joined along.
 */
function folded(rows: string[]): { at: [number, number]; out: V; right: V; down: V }[] {
  const cells = rows.flatMap((line, r) =>
    [...line].flatMap((c, x) => (c === "#" ? [[x, r] as [number, number]] : [])),
  );
  const done = [
    { at: cells[0]!, out: [0, 0, 1] as V, right: [1, 0, 0] as V, down: [0, 1, 0] as V },
  ];
  for (const s of done)
    for (const c of cells) {
      if (done.some((d) => d.at[0] === c[0] && d.at[1] === c[1])) continue;
      const [dx, dy] = [c[0] - s.at[0], c[1] - s.at[1]];
      if (dx === 1 && dy === 0)
        done.push({ at: c, out: s.right, right: minus(s.out), down: s.down });
      if (dx === -1 && dy === 0)
        done.push({ at: c, out: minus(s.right), right: s.out, down: s.down });
      if (dx === 0 && dy === 1)
        done.push({ at: c, out: s.down, right: s.right, down: minus(s.out) });
      if (dx === 0 && dy === -1)
        done.push({ at: c, out: minus(s.down), right: s.right, down: s.out });
    }
  return cells.map((c) => done.find((d) => d.at[0] === c[0] && d.at[1] === c[1])!);
}

const axes: V[] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

/** views lists, as "top front right" of the squares' places, the 24 ways a folded cube is turned. */
function views(rows: string[]): string[] {
  const squares = folded(rows);
  if (new Set(squares.map((s) => String(s.out))).size < 6) return [];
  const on = (v: V) => squares.findIndex((s) => same(s.out, v));
  // The right side, the front and the top are the axes x, y and z of a picture whose y runs to
  // the eye, so front × right is up.
  return axes.flatMap((front) =>
    axes
      .filter((right) => front.every((x, i) => x * right[i]! === 0))
      .map((right) => [on(minus(cross3(front, right))), on(front), on(right)].join(" ")),
  );
}

/** hexominoes are all fixed shapes of six squares joined edge to edge, as rows. */
function hexominoes(): string[][] {
  let shapes = new Set(["0,0"]);
  for (let k = 1; k < 6; k++) {
    const next = new Set<string>();
    for (const s of shapes) {
      const cells = s.split(";").map((c) => c.split(",").map(Number) as [number, number]);
      for (const [x, y] of cells)
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          if (cells.some((c) => c[0] === x + dx && c[1] === y + dy)) continue;
          const all = [...cells, [x + dx, y + dy]];
          const [left, top] = [0, 1].map((i) => Math.min(...all.map((c) => c[i]!)));
          next.add(
            all
              .map((c) => [c[0]! - left!, c[1]! - top!])
              .sort((a, b) => a[1]! - b[1]! || a[0]! - b[0]!)
              .join(";"),
          );
        }
    }
    shapes = next;
  }
  return [...shapes].map((s) => {
    const cells = s.split(";");
    return Array.from({ length: 6 }, (_, y) =>
      Array.from({ length: 6 }, (_, x) => (cells.includes(`${x},${y}`) ? "#" : ".")).join(""),
    );
  });
}
const all = hexominoes();
const nets = all.filter((rows) => views(rows).length > 0);

test("the hand folding of these tests turns as a page and a cube do", () => {
  const top = folded(cross);
  // The cross folded round its second square: the first is the top, the one below it the front.
  assert.deepEqual(top[0]!.out, [0, 0, 1]);
  assert.deepEqual(top[2]!.out, [0, 1, 0]);
  assert.deepEqual(top[3]!.out, [1, 0, 0]);
  assert.ok(views(cross).includes("0 2 3"));
  assert.ok(!views(cross).includes("0 3 2"));
  assert.equal(new Set(views(cross)).size, 24);
  // The 35 shapes of six squares laid every way, turned and flipped, and the 11 nets among them.
  assert.equal(all.length, 216);
  assert.equal(nets.length, 64);
});

test("opposite-face names the face across, by its word, its text, its colour or its pips", () => {
  assert.deepEqual(proof(sky, { ask: "opposite-face", of: "star" }), {
    proved: true,
    answer: { text: "tulip" },
    reads: ["nets[0].faces"],
  });
  assert.deepEqual(answer(sky, { ask: "opposite-face", of: 0 }), { text: "tulip" });
  assert.deepEqual(answer(sky, { ask: "opposite-face", of: "apple" }), { text: "cloud" });
  assert.deepEqual(answer(paper, { ask: "opposite-face", of: "blue" }), { text: "green" });
  const mixed = one(cross, [
    { thing: "nature.sun", color: "red" },
    { text: "B", color: "red" },
    { color: "red" },
    { color: "blue" },
    { thing: { shape: "star", color: "yellow" } },
    { color: "white" },
  ]);
  assert.deepEqual(answer(mixed, { ask: "opposite-face", of: "white" }), { text: "sun" });
  assert.deepEqual(answer(mixed, { ask: "opposite-face", of: "red" }), { text: "yellow star" });
  assert.deepEqual(answer(mixed, { ask: "opposite-face", of: 3 }), { text: "B" });
  const die = one(cross, dots(1, 2, 3, 5, 4, 6), { standard: true });
  assert.deepEqual(answer(die, { ask: "opposite-face", of: 1 }), { number: 5 });
  assert.deepEqual(answer(die, { ask: "opposite-face", of: "1" }), { number: 6 });
});

test("meets names the face along a free side of a square", () => {
  assert.deepEqual(proof(sky, { ask: "meets", of: "star", side: "top" }), {
    proved: true,
    answer: { text: "cloud" },
    reads: ["nets[0].faces"],
  });
  assert.deepEqual(answer(sky, { ask: "meets", of: "star", side: "right" }), { text: "sun" });
  assert.deepEqual(answer(sky, { ask: "meets", of: "star", side: "left" }), { text: "moon" });
  const die = one(cross, dots(1, 2, 3, 5, 4, 6));
  assert.deepEqual(answer(die, { ask: "meets", of: 0, side: "top" }), { number: 4 });
  assert.deepEqual(refused(sky, { ask: "meets", of: "star", side: "bottom" }), [
    "question.side: the bottom side of star is joined to apple on the net already; ask of a side that is free",
  ]);
  assert.deepEqual(refused(sky, { ask: "meets", of: "sun", side: "left" }), [
    "question.side: the left side of sun is joined to apple on the net already; ask of a side that is free",
  ]);
  assert.deepEqual(refused(sky, { ask: "meets", of: "star", side: "up" }), [
    "question.side: must be one of top, right, bottom, left",
  ]);
});

test("on every net, laid every way, both agree with a net folded by hand", () => {
  const faces = paint("red", "blue", "yellow", "green", "orange", "purple");
  const word = (j: number) => ({
    text: ["red", "blue", "yellow", "green", "orange", "purple"][j]!,
  });
  for (const rows of nets) {
    const scene = one(rows, faces);
    const squares = folded(rows);
    const on = (v: V) => word(squares.findIndex((s) => same(s.out, v)));
    squares.forEach((s, of) => {
      const what = `${rows.join("/")} of ${of}`;
      assert.deepEqual(answer(scene, { ask: "opposite-face", of }), on(minus(s.out)), what);
      const sides = { top: minus(s.down), right: s.right, bottom: s.down, left: minus(s.right) };
      const joined = { top: [0, -1], right: [1, 0], bottom: [0, 1], left: [-1, 0] };
      for (const side of ["top", "right", "bottom", "left"] as const) {
        const [x, y] = [s.at[0] + joined[side][0]!, s.at[1] + joined[side][1]!];
        const question = { ask: "meets", of, side };
        if (rows[y]?.[x] === "#") assert.equal(refused(scene, question).length, 1, what);
        else assert.deepEqual(answer(scene, question), on(sides[side]), `${what} ${side}`);
      }
    });
  }
});

test("a face with no name of its own, a question mark and more than one net are refused", () => {
  const ask = { ask: "opposite-face", of: 0 };
  const but = (j: number, f: object) =>
    one(
      cross,
      paint("red", "blue", "yellow", "green", "orange", "purple").map((g, i) => (i === j ? f : g)),
    );
  const cases: [object, string][] = [
    [{}, "nets[0].faces[4]: has no name for opposite-face; give it a thing, a text or a colour"],
    [
      { thing: { empty: true } },
      "nets[0].faces[4]: has no name for opposite-face; give it a thing, a text or a colour",
    ],
    [
      { pips: 3 },
      "nets[0].faces[4]: has pips and another face has none; opposite-face names a face by its pips only where every face has them",
    ],
    [{ ask: true }, 'nets[0].faces[4]: shows "?", which opposite-face has to read'],
    [{ text: "?" }, 'nets[0].faces[4]: shows "?", which opposite-face has to read'],
    [{ thing: { ask: true } }, 'nets[0].faces[4]: shows "?", which opposite-face has to read'],
    [{ thing: { card: "?" } }, 'nets[0].faces[4]: shows "?", which opposite-face has to read'],
    [{ text: "red" }, 'nets[0].faces[4]: has the same name, "red", as nets[0].faces[0]'],
  ];
  for (const [face, problem] of cases) assert.deepEqual(refused(but(4, face), ask), [problem]);
  assert.deepEqual(refused(one(cross, dots(1, 2, 3, 5, 4, 1)), ask), [
    'nets[0].faces[5]: has the same name, "1", as nets[0].faces[0]',
  ]);
  const two = { kind: "net", nets: [...sky.nets, ...paper.nets] };
  assert.deepEqual(refused(two, ask), ["nets: opposite-face reads one net, and the scene shows 2"]);
  assert.deepEqual(refused({ kind: "net", nets: [{ ...sky.nets[0], maybe: true }] }, ask), [
    "nets[0].maybe: opposite-face folds a net of a cube; maybe is for the options of which-net",
  ]);
  assert.deepEqual(refused(sky, { ask: "opposite-face", of: "fox" }), [
    "question.of: none of faces is labelled fox",
  ]);
  assert.deepEqual(refused(sky, { ask: "opposite-face", of: 6 }), [
    "question.of: there is no faces[6]",
  ]);
  assert.deepEqual(refused(sky, { ask: "opposite-face", of: 0, side: "top" }), [
    "question.side: not a member of a question opposite-face",
  ]);
  assert.deepEqual(refused(sky, { ask: "opposite-face", of: 0 }, undefined, { sum: 7 }).length, 1);
  assert.deepEqual(refused(white, ask), [
    "scene.kind: opposite-face reads a scene of one net, of kind net",
  ]);
  assert.deepEqual(refused(undefined, ask), [
    "scene: opposite-face reads a scene of one net, and the task has none",
  ]);
  assert.equal(refused(sky, { ask: "fold" }).length, 1);
});

const five = [
  shape(["###", "###"]),
  shape(["####", "##.."]),
  shape(["##..", ".##.", "..##"]),
  shape(["####", "#..#"]),
  shape(["##.", ".#.", "###"]),
];
const coloured = (...colors: string[]) => shape(cross, paint(...colors));

test("which-net finds the shape that folds into the cube drawn, its colours the right way round", () => {
  assert.deepEqual(proof(white, { ask: "which-net" }, five), {
    proved: true,
    answer: { letter: "C" },
    reads: ["structures[0]"],
  });
  const drawn = cube("red", "blue", "yellow");
  const right = coloured("red", "green", "blue", "yellow", "orange", "purple");
  const mirror = coloured("red", "yellow", "blue", "green", "orange", "purple");
  assert.deepEqual(answer(drawn, { ask: "which-net" }, [mirror, right]), { letter: "B" });
  // The same net turned on the page is another picture, and right too.
  const turned = shape(
    ["..#.", "####", "..#."],
    paint("purple", "orange", "yellow", "blue", "green", "red"),
  );
  assert.equal(
    answer(drawn, { ask: "which-net" }, [right, turned, mirror]),
    "options A and B are each a net of the cube drawn",
  );
  assert.equal(
    answer(drawn, { ask: "which-net" }, [mirror, shape(["###", "###"])]),
    "no picture option is a net of the cube drawn",
  );
  // A cube of one colour, by its height; a face that carries a thing is no plain face.
  const red = structure({ heights: [[1]], color: "red" });
  const most = coloured("red", "red", "red", "blue", "blue", "blue");
  const spotted = shape(cross, [
    { color: "red", thing: "nature.sun" },
    { color: "red" },
    { color: "red" },
    { color: "blue" },
    { color: "blue" },
    { color: "blue" },
  ]);
  assert.deepEqual(answer(red, { ask: "which-net" }, [spotted, most]), { letter: "B" });
});

test("which-net refuses what it cannot read, and options alike", () => {
  const ask = { ask: "which-net" };
  assert.deepEqual(refused(white, ask, [one(cross), ...five.slice(0, 1)]), [
    "choices[0].nets[0].maybe: must be true, or the words of the option say that it is a net of a cube",
  ]);
  assert.deepEqual(
    refused(white, ask, [
      { kind: "net", nets: [...five[0]!.nets, ...five[1]!.nets] },
      shape(cross, [{ ask: true }, {}, {}, {}, {}, {}]),
      white,
    ]),
    [
      "choices[0].nets: a picture option of which-net is one net",
      'choices[1].nets[0].faces[0]: shows "?", which which-net has to read',
      "choices[2]: must be a scene of net",
    ],
  );
  const whites = paint("white", "white", "white", "white", "white", "white");
  assert.deepEqual(refused(white, ask, [five[0]!, shape(["....", ".###", ".###"], whites)]), [
    "choices[1]: looks the same as choices[0]",
  ]);
  assert.equal(refused(white, ask).length, 1);
  assert.deepEqual(refused(structure({ heights: [[2]] }), ask, five), [
    "structures: must be one structure of one cube",
  ]);
  assert.deepEqual(
    refused({ kind: "cubes", structures: [...white.structures, ...white.structures] }, ask, five),
    ["structures: must be one structure of one cube"],
  );
  const marked = structure({
    cubes: [[0, 0, 0]],
    marks: [{ cube: [0, 0, 0], face: "top", thing: "nature.star" }],
  });
  assert.deepEqual(refused(marked, ask, five), [
    "structures[0].marks: the cube has painted faces alone; a mark's way up is not proved",
  ]);
  assert.deepEqual(refused(paper, ask, five), [
    "scene.kind: which-net reads a scene of one cube, of kind cubes",
  ]);
});

const hers = [
  cube("orange", "green", "red"),
  cube("yellow", "red", "orange"),
  cube("orange", "red", "green"),
  cube("blue", "yellow", "purple"),
  cube("red", "purple", "blue"),
];

test("which-cube finds the cube a net makes, a mirror image and opposite faces wrong", () => {
  assert.deepEqual(proof(paper, { ask: "which-cube" }, hers), {
    proved: true,
    answer: { letter: "C" },
    reads: ["nets[0].faces"],
  });
  assert.equal(
    answer(paper, { ask: "which-cube" }, [hers[0]!, hers[1]!]),
    "no picture option is a cube the net makes",
  );
  const two = proof(paper, { ask: "which-cube" }, [hers[2]!, cube("blue", "purple", "yellow")]);
  assert.ok(!two.proved);
  assert.deepEqual(two.candidates, [{ letter: "A" }, { letter: "B" }]);
});

test("which-cube refuses a net or a cube it cannot read, and two cubes of one corner", () => {
  const ask = { ask: "which-cube" };
  const faces = paint("red", "blue", "yellow", "green", "orange", "purple");
  const but = (f: object) => one(cross, [...faces.slice(0, 5), f]);
  assert.deepEqual(refused(but({ color: "pink", thing: "nature.sun" }), ask, hers), [
    "nets[0].faces[5].thing: which-cube reads a net whose faces carry colours alone",
  ]);
  assert.deepEqual(refused(but({}), ask, hers), [
    "nets[0].faces[5]: which-cube needs a colour on every face",
  ]);
  assert.deepEqual(refused(but({ color: "red" }), ask, hers), [
    "nets[0].faces[5].color: red is on nets[0].faces[0] too; give each face its own",
  ]);
  assert.deepEqual(refused(paper, ask, [hers[0]!, white, structure({ heights: [[2]] })]), [
    "choices[1].structures[0]: must paint the top, front and right faces of its cube",
    "choices[2].structures: must be one structure of one cube",
  ]);
  // Orange, red, green round one corner, told from another face.
  assert.deepEqual(refused(paper, ask, [hers[2]!, cube("red", "green", "orange")]), [
    "choices[1]: shows the same corner as choices[0], the same colours in the same order round it",
  ]);
  assert.equal(refused(paper, { ask: "which-cube", of: 0 }, hers).length, 1);
});

test("over every net and shape, the right pictures are those of a cube folded by hand", () => {
  const six: ColorName[] = ["red", "blue", "yellow", "green", "orange", "purple"];
  for (const rows of nets) {
    const seen = new Set(views(rows));
    const net = one(rows, paint(...six));
    for (const a of [0, 2, 5])
      for (let b = 0; b < 6; b++)
        for (let c = 0; c < 6; c++) {
          if (a === b || a === c || b === c) continue;
          const drawn = cube(six[a]!, six[b]!, six[c]!);
          // The wrong option shows a colour the net has not.
          const p = proof(net, { ask: "which-cube" }, [drawn, cube("pink", "brown", "gray")]);
          assert.equal(p.proved, seen.has(`${a} ${b} ${c}`), `${rows.join("/")} ${a} ${b} ${c}`);
        }
    for (const way of ["0 1 2", "1 0 2", "3 4 5"]) {
      const [a, b, c] = way.split(" ").map((j) => six[Number(j)]!);
      const p = proof(cube(a!, b!, c!), { ask: "which-net" }, [
        shape(rows, paint(...six)),
        shape(["###", "###"]),
      ]);
      assert.equal(p.proved, seen.has(way), `${rows.join("/")} ${way}`);
    }
  }
  const wide = shape(["###", "###"], paint("red", "red", "red", "red", "red", "red"));
  for (const rows of all) {
    const p = proof(white, { ask: "which-net" }, [shape(rows), wide]);
    assert.equal(p.proved, nets.includes(rows), rows.join("/"));
  }
});

test("the gate proves the topic's tasks, whatever the order of their options", () => {
  const letters = (scenes: unknown[]) => pictures(scenes);
  const tasks = [
    {
      solver: "net",
      scene: sky,
      question: { ask: "opposite-face", of: "star" },
      options: ["apple", "sun", "cloud", "moon", "tulip"].map((text) => ({ text })),
      key: 4,
    },
    { solver: "net", scene: white, question: { ask: "which-net" }, ...letters(five), key: 2 },
    { solver: "net", scene: paper, question: { ask: "which-cube" }, ...letters(hers), key: 2 },
  ];
  for (const task of tasks) for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
});

test("the facts are the faces of the nets, or the cubes, and a proof reads them", () => {
  assert.ok(solvers.includes(netSolver as never));
  assert.equal(netSolver.facts(sky as never).length, 6);
  assert.deepEqual(netSolver.facts(white as never), ["structures[0]"]);
  assert.deepEqual(unread(netSolver.facts(sky as never), ["nets[0].faces"]), []);
  assert.ok(!netSolver.solve(undefined, { ask: "which-net" }, {}).proved);
  assert.ok(!netSolver.solve(white as never, { ask: "which-net" }, {}).proved);
  assert.ok(colorNames.includes("pink"));
});

test("corner-sum is the best corner of the net folded by hand, on every net", () => {
  const texts = (list: readonly (number | string)[]) => list.map((v) => ({ text: String(v) }));
  const sum = (want: string) => ({ ask: "corner-sum", want });
  const lena = one(cross, texts([5, 7, 2, 6, 3, 1]));
  assert.deepEqual(answer(lena, sum("largest")), { number: 15 });
  assert.deepEqual(answer(lena, sum("smallest")), { number: 9 });
  assert.deepEqual(unread(netSolver.facts(lena as never), proof(lena, sum("largest")).reads), []);
  assert.deepEqual(answer(one(cross, dots(1, 2, 3, 5, 4, 6)), sum("largest")), { number: 15 });
  for (const numbers of [
    [5, 7, 2, 6, 3, 1],
    [99, 1, 50, 50, 8, 13],
  ])
    for (const rows of nets) {
      const sums = views(rows).map((v) =>
        v.split(" ").reduce((total, j) => total + numbers[Number(j)]!, 0),
      );
      const scene = one(rows, texts(numbers));
      assert.deepEqual(answer(scene, sum("largest")), { number: Math.max(...sums) }, rows.join());
      assert.deepEqual(answer(scene, sum("smallest")), { number: Math.min(...sums) }, rows.join());
    }
});

test("corner-sum refuses a face with no number, a question mark and a shape that may not fold", () => {
  const ask = { ask: "corner-sum", want: "largest" };
  const faces = [5, 7, 2, 6, 3].map((v) => ({ text: String(v) }));
  const none =
    "nets[0].faces[5]: has no number for corner-sum; give every face a text from 1 to 99, or every face pips";
  for (const last of [{}, { text: "0" }, { text: "100" }, { text: "A" }, { pips: 4 }])
    assert.deepEqual(refused(one(cross, [...faces, last]), ask), [none], JSON.stringify(last));
  for (const last of [{ text: "?" }, { ask: true }])
    assert.deepEqual(refused(one(cross, [...faces, last]), ask), [
      'nets[0].faces[5]: shows "?", which corner-sum has to read',
    ]);
  const whole = [...faces, { text: "1" }];
  assert.match(refused(shape(cross, whole), ask)[0]!, /^nets\[0\]\.maybe: corner-sum folds a net/);
  assert.match(refused(one(cross, whole), { ask: "corner-sum" })[0]!, /^question\.want: /);
  assert.ok(refused(one(cross, whole), ask, undefined, { sum: 3 }).length > 0);
});

test("corner-products adds the products at the eight corners, or finds the blank faces by them", () => {
  const texts = (list: readonly (number | undefined)[]) =>
    list.map((v) => (v === undefined ? {} : { text: String(v) }));
  const ask = (want: string) => ({ ask: "corner-products", want });
  const found = (scene: unknown, want: string, total?: number) => {
    const p = prove("net", scene, ask(want), total === undefined ? undefined : { total });
    return p.proved ? p.answer : p;
  };
  const told = one(cross, texts([4, 2, 6, undefined, undefined, undefined]));
  assert.deepEqual(found(told, "hidden", 1001), { number: 19 });
  assert.deepEqual(found(told, "all", 1001), { number: 31 });
  assert.deepEqual(
    unread(netSolver.facts(told as never), prove("net", told, ask("all"), { total: 1001 }).reads),
    [],
  );
  // The eight corners of the net folded by hand, each met three times among its 24 turns.
  for (const numbers of [
    [1, 1, 1, 1, 1, 1],
    [4, 2, 6, 9, 5, 3],
    [12, 1, 7, 100, 3, 8],
  ])
    for (const rows of nets) {
      const products = views(rows).reduce(
        (sum, v) => sum + v.split(" ").reduce((all, j) => all * numbers[Number(j)]!, 1),
        0,
      );
      assert.deepEqual(
        found(one(rows, texts(numbers)), "total"),
        { number: products / 3 },
        rows.join(),
      );
    }
  // Every filling of the blank faces, tried one by one: proved when all of them add up alike.
  const opposite = [
    [0, 5],
    [1, 3],
    [2, 4],
  ];
  let [proved, open] = [0, 0];
  for (const shown of [
    [4, 2, 6, undefined, undefined, undefined],
    [1, undefined, 2, 3, undefined, 4],
    [undefined, undefined, 2, 3, undefined, 4],
    [undefined, undefined, undefined, undefined, undefined, undefined],
  ])
    for (const total of [60, 90, 210, 385, 64]) {
      const sums = new Set<number>();
      const fill = (at: number, faces: number[]): void => {
        if (at === 6) {
          const product = opposite.reduce((all, [a, b]) => all * (faces[a!]! + faces[b!]!), 1);
          if (product === total) sums.add(faces.reduce((sum, v) => sum + v, 0));
          return;
        }
        if (shown[at] !== undefined) fill(at + 1, [...faces, shown[at]!]);
        else for (let v = 1; v <= (shown.includes(4) ? 40 : 12); v++) fill(at + 1, [...faces, v]);
      };
      const blanks = shown.filter((v) => v === undefined).length;
      if (blanks > 4) continue;
      fill(0, []);
      const scene = one(cross, texts(shown));
      if (sums.size === 0) {
        assert.match(
          refused(scene, ask("all"), undefined, { total })[0]!,
          /^givens\.total: no whole numbers on the blank faces/,
        );
        continue;
      }
      const p = prove("net", scene, ask("all"), { total });
      if (p.proved) proved++;
      else open++;
      const got = p.proved ? [p.answer] : p.candidates;
      const want = [...sums].sort((a, b) => a - b).map((number) => ({ number }));
      assert.deepEqual(got, want, `${shown} ${total}`);
    }
  assert.ok(proved > 0 && open > 0, `${proved} proved, ${open} open`);
});

test("corner-products refuses a face with no whole number, and givens that do not go with what it wants", () => {
  const ask = (want: string) => ({ ask: "corner-products", want });
  const faces = [5, 7, 2, 6, 3].map((v) => ({ text: String(v) }));
  const whole = one(cross, [...faces, { text: "1" }]);
  const blankOne = one(cross, [...faces, { color: "red" }]);
  assert.deepEqual(refused(blankOne, ask("total")), [
    "nets[0].faces: want total multiplies every face; fill the blank ones",
  ]);
  assert.deepEqual(refused(whole, ask("total"), undefined, { total: 60 }), [
    "givens.total: not a member of the givens of corner-products, want total, which takes none",
  ]);
  assert.deepEqual(refused(whole, ask("hidden"), undefined, { total: 60 }), [
    "nets[0].faces: want hidden finds blank faces, and every one holds a number",
  ]);
  assert.deepEqual(refused(blankOne, ask("all")), ["givens.total: must be a whole number"]);
  assert.deepEqual(refused(blankOne, ask("all"), undefined, { total: 7, n: 1 }), [
    "givens.n: not a member of the givens of corner-products, want all",
    "givens.total: must be from 8 to 10000",
  ]);
  for (const [face, problem] of [
    [{ text: "?" }, 'shows "?"; corner-products hides a number on a blank face'],
    [{ ask: true }, 'shows "?"; corner-products hides a number on a blank face'],
    [{ text: "0" }, "must be blank or carry a whole number from 1 for corner-products"],
    [{ text: "A" }, "must be blank or carry a whole number from 1 for corner-products"],
    [{ pips: 3 }, "must be blank or carry a whole number from 1 for corner-products"],
  ] as const)
    assert.equal(
      refused(one(cross, [...faces, face]), ask("all"), undefined, { total: 60 })[0],
      `nets[0].faces[5]: ${problem}`,
    );
  assert.match(
    refused(whole, ask("sum"))[0]!,
    /^question\.want: must be one of hidden, all, total/,
  );
  assert.ok(refused(shape(cross, faces.concat({ text: "1" })), ask("total")).length > 0);
});
