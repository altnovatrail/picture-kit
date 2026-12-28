import assert from "node:assert/strict";
import { test } from "node:test";
import { type CubesScene, cubesOf } from "../src/kinds/cubes.ts";
import { check, SceneError } from "../src/render.ts";
import { cubesSolver } from "../src/solve/cubes.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("cubes") as CubesScene[];
const numbers = (list: number[]) => list.map((number) => ({ number }));
const count = (scene: unknown, givens: unknown, of?: number | string) => {
  const proof = prove(
    "cubes",
    scene,
    { ask: "how-many-cubes", ...(of === undefined ? {} : { of }) },
    givens,
  );
  return proof.proved ? proof.answer : proof.why;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("cubes", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const building = (heights: number[][]) => ({ kind: "cubes", structures: [{ heights }] });
const square = (x: number, y: number): [number, number] => [x, y];

test("the topic's examples prove their keys under every order of the options", () => {
  const tasks = [
    // One row of three towers, all in sight: 6.
    {
      scene: building([[2, 3, 1]]),
      question: { ask: "how-many-cubes" },
      givens: { on: "row" },
      options: numbers([3, 4, 5, 6, 7]),
      key: 3,
    },
    // A wall three long and three high from towers of 3, 1 and 2: 3 more.
    {
      scene: building([[3, 1, 2]]),
      question: { ask: "cubes-to-complete" },
      givens: { length: 3, height: 3 },
      options: numbers([2, 3, 4, 6, 9]),
      key: 1,
    },
    // On 4 squares, a cube hidden under the cube on top of the back tower: 5.
    {
      scene: building([
        [2, 1],
        [1, 1],
      ]),
      question: { ask: "how-many-cubes" },
      givens: { on: [square(0, 0), square(1, 0), square(0, 1), square(1, 1)] },
      options: numbers([3, 4, 5, 6, 7]),
      key: 2,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "cubes", ...task }))
      assert.deepEqual(checkTask(turned), []);
});

test("how-many-cubes counts the gallery's buildings on their squares, hidden cubes that hold one up too", () => {
  const onOwn = (scene: CubesScene) =>
    [...new Set(cubesOf(scene.structures[0]!).map((c) => `${c.x},${c.y}`))].map(
      (k) => k.split(",").map(Number) as [number, number],
    );
  const expected: [number, number][] = [
    [0, 10],
    [1, 5],
    [2, 7],
    [5, 8],
    [10, 10],
    [11, 7],
    [15, 17],
    [19, 3],
    [20, 4],
  ];
  for (const [n, cubes] of expected)
    assert.deepEqual(
      count(gallery[n], { on: onOwn(gallery[n]!) }),
      { number: cubes },
      `scene ${n}`,
    );
  assert.deepEqual(count(gallery[4], { on: "row" }), { number: 10 });
  const ben = prove(
    "cubes",
    gallery[3],
    { ask: "how-many-cubes", of: "Ben" },
    {
      on: [square(0, 0), square(1, 0), square(2, 0), square(0, 1), square(1, 1)],
    },
  );
  assert.deepEqual(ben, { proved: true, answer: { number: 5 }, reads: ["structures[1].heights"] });
  const both = { kind: "cubes", structures: [{ heights: [[2, 1]] }, { cubes: [[0, 0, 0]] }] };
  assert.deepEqual(prove("cubes", both, { ask: "how-many-cubes" }, { on: "row" }), {
    proved: true,
    answer: { number: 4 },
    reads: ["structures[0].heights", "structures[1].cubes"],
  });
});

test("a building where a cube could hide, or a hidden one be missing, is refused", () => {
  // A tower of 3 in front at the right hides the place behind it at the left, one level up.
  const hide = {
    kind: "cubes",
    structures: [
      {
        cubes: [
          [1, 1, 0],
          [1, 1, 1],
          [1, 1, 2],
          [0, 0, 0],
          [1, 0, 0],
          [0, 1, 0],
        ],
      },
    ],
  };
  const four = { on: [square(0, 0), square(1, 0), square(0, 1), square(1, 1)] };
  assert.deepEqual(refused(hide, { ask: "how-many-cubes" }, four), [
    "structures[0]: a cube could hide there, or a hidden one be missing: on that ground the picture shows 6 or 7 cubes alike; build it so that every place is in sight, or a hidden cube holds one up",
  ]);
  // The bottom cube of the back tower, hidden, holds up the cube on top: the count is proved.
  assert.deepEqual(
    count(
      building([
        [2, 1],
        [1, 1],
      ]),
      four,
    ),
    { number: 5 },
  );
  // A cube that stands on nothing cannot be held to the rule.
  assert.deepEqual(refused(gallery[8], { ask: "how-many-cubes" }, { on: "row" }), [
    "structures[0]: the cube at [1, 0, 1] stands on no cube; the count holds each cube on the table or on a cube",
  ]);
  const big = gallery[13]!;
  const squares = cubesOf(big.structures[0]!).flatMap((c) => (c.z === 0 ? [square(c.x, c.y)] : []));
  assert.deepEqual(refused(big, { ask: "how-many-cubes" }, { on: squares }), [
    "structures[0]: on that ground the picture leaves more than 100000 buildings to try; name fewer squares, or build it lower",
  ]);
});

test("the ground of how-many-cubes is the row, or the squares the building stands on, each used", () => {
  const two = building([
    [1, 1],
    [1, 0],
  ]);
  const ask = { ask: "how-many-cubes" };
  assert.deepEqual(refused(two, ask, { on: "row" }), [
    'givens.on: the cubes stand in more than one row, not "row"',
  ]);
  assert.deepEqual(refused(two, ask, { on: [square(0, 0), square(1, 0), square(1, 1)] }), [
    "givens.on: a cube stands on [0,1], which it does not name",
    "givens.on: no cube stands on [1,1]",
  ]);
  assert.deepEqual(
    refused(two, ask, {
      on: [
        [0, 0],
        [0, 0],
        [1, 0, 2],
        [10, 1],
      ],
    }),
    [
      "givens.on[1]: is named already",
      "givens.on[2]: must be [x, y], a square of the table as a cube's at has it",
      "givens.on[3][0]: must be from 0 to 9",
    ],
  );
  assert.deepEqual(refused(two, ask, { on: "anywhere" }), [
    'givens.on: must be "row", or the squares the building stands on, as [[0, 0], [1, 0]]',
  ]);
  assert.deepEqual(refused(two, ask), [
    'givens.on: say where the cubes stand, "row" or the squares of the table, as the statement does',
  ]);
  assert.deepEqual(refused(two, ask, { on: "row", length: 3 }), [
    "givens.length: not a member of the givens of how-many-cubes",
  ]);
  assert.deepEqual(refused(two, ask, 3), ["givens: must be an object"]);
  assert.deepEqual(refused(gallery[3], { ask: "how-many-cubes", of: "Cleo" }, { on: "row" }), [
    "question.of: none of structures is labelled Cleo",
  ]);
  assert.deepEqual(refused(two, { ask: "how-many-pips" }), [
    "question.ask: must be one of how-many-cubes, cubes-to-complete, cubes-left, surface, count-painted",
  ]);
  assert.deepEqual(refused(undefined, { ask: "how-many-cubes" }, { on: 4 }), [
    "scene: how-many-cubes reads a scene of cubes, the building, and the task has none",
    'givens.on: must be "row", or the squares the building stands on, as [[0, 0], [1, 0]]',
  ]);
});

test("marks on the cubes are facts no count reads", () => {
  const task = {
    solver: "cubes",
    scene: gallery[6],
    question: { ask: "how-many-cubes" },
    givens: { on: "row" },
    options: numbers([3, 4, 5, 6, 7]),
    key: 3,
  };
  assert.deepEqual(checkTask(task), [
    "scene: structures[0].marks[0] is a fact the solver did not read; the task does not need it",
  ]);
  assert.deepEqual(cubesSolver.facts(gallery[6]!), [
    "structures[0].heights",
    "structures[0].marks[0]",
  ]);
});

test("cubes-to-complete fills a wall of the givens' size, or of a wall drawn beside the building", () => {
  const complete = (scene: unknown, question: unknown, givens?: unknown) => {
    const proof = prove(
      "cubes",
      scene,
      { ask: "cubes-to-complete", ...(question as object) },
      givens,
    );
    return proof.proved ? proof.answer : proof.why;
  };
  assert.deepEqual(complete(gallery[4], {}, { length: 4, height: 4 }), { number: 6 });
  assert.deepEqual(complete(gallery[4], {}, { length: 5, height: 4 }), { number: 10 });
  const beside = {
    kind: "cubes",
    structures: [
      { heights: [[2, 1, 0]], label: "now" },
      { heights: [[3, 3, 3]], color: "red", label: "wall" },
    ],
  };
  const proof = prove("cubes", beside, { ask: "cubes-to-complete", to: "wall" });
  assert.deepEqual(proof, {
    proved: true,
    answer: { number: 6 },
    reads: ["structures[0].heights", "structures[1].heights"],
  });
  assert.deepEqual(complete(beside, { of: 0, to: 1 }), { number: 6 });
});

test("cubes-to-complete is refused for a building that is no part of such a wall", () => {
  const ask = (more: object) => ({ ask: "cubes-to-complete", ...more });
  assert.deepEqual(refused(gallery[0], ask({}), { length: 3, height: 3 }), [
    "structures[0]: stands on more than one row; a wall is one row of cubes",
  ]);
  assert.deepEqual(refused(gallery[4], ask({}), { length: 3, height: 3 }), [
    "structures[0]: is longer than the wall, 3 cubes",
    "structures[0]: is higher than the wall, 3 cubes",
  ]);
  assert.deepEqual(refused(gallery[4], ask({})), [
    "givens.length: must be a whole number",
    "givens.height: must be a whole number",
  ]);
  assert.deepEqual(refused(gallery[4], ask({}), { length: 4, height: 4, on: "row" }), [
    "givens.on: not a member of the givens of cubes-to-complete",
  ]);
  assert.deepEqual(refused(gallery[18], ask({ of: "A", to: "B" })), [
    "structures[0]: is higher than the wall, 2 cubes",
  ]);
  assert.deepEqual(refused(gallery[9], ask({ to: "C" })), [
    "question.of: name the structure to complete",
  ]);
  assert.deepEqual(refused(gallery[9], ask({ of: "A", to: "D" })), [
    "structures[3]: is no wall: one row of cubes, every place filled to one height",
  ]);
  assert.deepEqual(refused(gallery[9], ask({ of: "A", to: "A" }), { length: 4, height: 1 }), [
    "question.to: is the structure to complete itself",
    "givens: the wall drawn as question.to gives its size; give no givens",
  ]);
  assert.deepEqual(refused(gallery[9], ask({ of: "A", to: "Z" })), [
    "question.to: none of structures is labelled Z",
  ]);
  assert.equal(cubesSolver.solve(undefined, { ask: "how-many-cubes" }, {}).proved, false);
});

type Triple = [number, number, number];
type Out = "corners" | { tunnel: string; at: number[] } | Triple;

/** carved cuts items out of a whole block by hand, one cube after another, and gives those left. */
function carved([w, d, h]: Triple, out: readonly Out[]): Triple[] {
  const block = new Set<string>();
  for (let x = 0; x < w; x++)
    for (let y = 0; y < d; y++) for (let z = 0; z < h; z++) block.add(`${x},${y},${z}`);
  for (const item of out) {
    if (item === "corners") {
      for (const x of [0, w - 1])
        for (const y of [0, d - 1]) for (const z of [0, h - 1]) block.delete(`${x},${y},${z}`);
    } else if (Array.isArray(item)) block.delete(String(item));
    else {
      const [a, b] = item.at;
      if (item.tunnel === "front") for (let y = 0; y < d; y++) block.delete(`${a},${y},${b}`);
      if (item.tunnel === "right") for (let x = 0; x < w; x++) block.delete(`${x},${a},${b}`);
      if (item.tunnel === "top") for (let z = 0; z < h; z++) block.delete(`${a},${b},${z}`);
    }
  }
  return [...block].map((k) => k.split(",").map(Number) as Triple);
}
const glued = (cubes: Triple[]) => ({ kind: "cubes", structures: [{ cubes, color: "yellow" }] });
const left = { ask: "cubes-left" };
const cross: Out[] = [
  { tunnel: "front", at: [1, 1] },
  { tunnel: "right", at: [1, 1] },
];

test("cubes-left counts a block without its corners or its tunnels, a shared cube taken once", () => {
  const cases: [Triple, Out[], number][] = [
    [[3, 3, 3], cross, 22],
    [[4, 3, 2], ["corners"], 16],
    [[3, 3, 3], ["corners"], 19],
    [[3, 3, 3], [...cross, { tunnel: "top", at: [1, 1] }], 20],
    [[3, 3, 3], ["corners", cross[0]!], 16],
    [[2, 2, 2], [[1, 1, 1]], 7],
    [[5, 2, 3], ["corners", [4, 1, 2], [2, 0, 2]], 21],
  ];
  for (const [size, out, number] of cases) {
    const scene = glued(carved(size, out));
    assert.deepEqual(prove("cubes", scene, left, { size, out }), {
      proved: true,
      answer: { number },
      reads: ["structures[0].cubes"],
    });
  }
  const task = {
    solver: "cubes",
    scene: glued(carved([3, 3, 3], cross)),
    question: left,
    givens: { size: [3, 3, 3], out: cross },
    options: numbers([21, 22, 23, 24, 25]),
    key: 1,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
});

test("cubes-left agrees with blocks carved by hand, and refuses one cube more or one fewer", () => {
  const sizes: Triple[] = [
    [2, 2, 2],
    [3, 2, 2],
    [2, 3, 4],
    [3, 3, 3],
    [5, 3, 2],
    [2, 2, 6],
  ];
  let tried = 0;
  for (const size of sizes) {
    const [w, d, h] = size;
    const items: Out[] = ["corners"];
    for (let x = 0; x < w; x++)
      for (let z = 0; z < h; z++) items.push({ tunnel: "front", at: [x, z] });
    for (let y = 0; y < d; y++)
      for (let z = 0; z < h; z++) items.push({ tunnel: "right", at: [y, z] });
    for (let x = 0; x < w; x++)
      for (let y = 0; y < d; y++) items.push({ tunnel: "top", at: [x, y] });
    items.push([w - 1, 0, 0], [0, d - 1, 0], [0, 0, h - 1]);
    items.forEach((first, i) => {
      for (const second of items.slice(i)) {
        const out = [first, second];
        const cubes = carved(size, out);
        // A block that falls apart, or leaves the table, is no scene of cubes.
        if (cubes.length === 0 || check(glued(cubes)).length > 0) continue;
        const proof = prove("cubes", glued(cubes), left, { size, out });
        assert.deepEqual(proof.proved && proof.answer, { number: cubes.length });
        tried++;
        const fewer = glued(cubes.slice(0, -1));
        if (cubes.length > 1 && check(fewer).length === 0)
          assert.match(refused(fewer, left, { size, out })[0]!, /no cube is at .* leaves it$/);
      }
    });
  }
  assert.ok(tried > 500, `${tried}`);
});

test("cubes-left reads the structure of the question, and refuses one that is another block", () => {
  const givens = { size: [3, 2, 2], out: [[2, 1, 1]] };
  const rest = carved([3, 2, 2], [[2, 1, 1]]);
  const two = {
    kind: "cubes",
    structures: [
      { heights: [[1]], label: "A" },
      { cubes: rest, label: "B" },
    ],
  };
  assert.deepEqual(refused(two, left, givens), [
    "question.of: name the structure the cubes are taken out of",
  ]);
  assert.deepEqual(refused(two, { ...left, of: "C" }, givens), [
    "question.of: none of structures is labelled C",
  ]);
  for (const ref of [1, "B"])
    assert.deepEqual(prove("cubes", two, { ...left, of: ref }, givens), {
      proved: true,
      answer: { number: 11 },
      reads: ["structures[1].cubes"],
    });
  // The same solid as heights, and a whole block, which no longer holds the cube.
  const heights = [
    [2, 2, 2],
    [2, 2, 1],
  ];
  const proof = prove("cubes", building(heights), left, givens);
  assert.deepEqual(proof.proved && proof.reads, ["structures[0].heights"]);
  assert.deepEqual(refused(glued(carved([3, 2, 2], [])), left, givens), [
    "structures[0]: the cube at [2, 1, 1] is there, and givens.out takes it out",
  ]);
  const moved = glued(rest.map(([x, y, z]) => [x + 1, y, z]));
  assert.deepEqual(refused(moved, left, givens), [
    "structures[0]: the cube at [3, 0, 0] is outside the block of givens.size, whose back left bottom corner is at [0, 0, 0]",
    "structures[0]: the cube at [2, 1, 1] is there, and givens.out takes it out",
    "structures[0]: no cube is at [0, 0, 0], and givens.out leaves it",
  ]);
});

test("the givens of cubes-left are a block and what is taken out of it", () => {
  const scene = glued(carved([3, 3, 3], cross));
  const size = [3, 3, 3];
  const bad: [unknown, string[]][] = [
    [
      undefined,
      [
        "givens.size: must be [w, d, h], the cubes along, deep and high of the block",
        "givens.out: must be a list",
      ],
    ],
    [
      { size: [1, 3, 7], out: cross },
      ["givens.size[0]: must be from 2 to 6", "givens.size[2]: must be from 2 to 6"],
    ],
    [
      { size: [4, 4, 2], out: cross },
      ["givens.size: a block of 32 cubes; a structure holds at most 30"],
    ],
    [{ size, out: [] }, ["givens.out: must hold at least 1"]],
    [
      { size, out: Array.from({ length: 9 }, () => "corners") },
      ["givens.out: must hold at most 8"],
    ],
    [
      { size, out: ["edges"] },
      [
        'givens.out[0]: must be "corners", a tunnel, as {"tunnel": "front", "at": [1, 1]}, or a cube, as [2, 0, 1]',
      ],
    ],
    [
      { size, out: [{ tunnel: "left", at: [1, 1] }] },
      ["givens.out[0].tunnel: must be one of top, front, right"],
    ],
    [
      { size, out: [{ tunnel: "right", at: [1, 1], deep: 2 }] },
      ["givens.out[0].deep: not a member of a tunnel"],
    ],
    [
      { size, out: [{ tunnel: "right", at: [1, 1, 1] }] },
      ["givens.out[0].at: must be [y, z], places in the block from 0"],
    ],
    [{ size, out: [{ tunnel: "top", at: [1, 3] }] }, ["givens.out[0].at[1]: must be from 0 to 2"]],
    [{ size, out: [[0, 3, 0]] }, ["givens.out[0][1]: must be from 0 to 2"]],
    [{ size, out: [[0, 2]] }, ["givens.out[0]: must be [x, y, z], places in the block from 0"]],
    [
      { size, out: [[1, 1, 1]] },
      [
        "givens.out[0]: the cube at [1, 1, 1] is on none of the top, front and right faces, so the picture cannot show it gone",
      ],
    ],
    [
      { size: [2, 2, 2], out: ["corners"] },
      ["givens.out: takes the whole block out; leave some of it"],
    ],
    [{ size, out: cross, on: "row" }, ["givens.on: not a member of the givens of cubes-left"]],
  ];
  for (const [givens, expected] of bad) assert.deepEqual(refused(scene, left, givens), expected);
  assert.deepEqual(refused(undefined, left, { size, out: ["edge"] }).length, 2);
  assert.deepEqual(refused(undefined, left, { size, out: cross }), [
    "scene: cubes-left reads a scene of cubes, the building, and the task has none",
  ]);
  assert.equal(cubesSolver.solve(undefined, { ask: "cubes-left" }, {}).proved, false);
});

/** open counts by hand the sides of each cube of a list that no other touches. */
const open = (cubes: Triple[]) =>
  cubes.map((a) => {
    const touching = cubes.filter(
      (b) => a.reduce((sum, v, k) => sum + Math.abs(v - b[k]!), 0) === 1,
    );
    return 6 - touching.length;
  });
const middle: Out[] = [...cross, { tunnel: "top", at: [1, 1] }];

test("surface and count-painted read the block that is left, the walls of its holes too", () => {
  const size: Triple = [3, 3, 3];
  const ask = (question: object, out: Out[], of: Triple = size) => {
    const proof = prove("cubes", glued(carved(of, out)), question, { size: of, out });
    assert.deepEqual(proof.reads, ["structures[0].cubes"]);
    return proof.proved ? proof.answer : proof.why;
  };
  const surface = { ask: "surface" };
  const painted = (faces: number) => ({ ask: "count-painted", faces });
  const one = middle.slice(0, 1);
  assert.deepEqual(ask(surface, one), { number: 64 });
  assert.deepEqual(ask(surface, middle), { number: 72 });
  assert.deepEqual(ask(surface, ["corners"]), { number: 54 });
  assert.deepEqual(ask(painted(2), one), { number: 8 });
  assert.deepEqual(ask(painted(3), one), { number: 16 });
  assert.deepEqual(ask(painted(3), middle), { number: 8 });
  assert.deepEqual(ask(painted(4), middle), { number: 12 });
  assert.deepEqual(ask(painted(6), middle), { number: 0 });
  for (const [of, out] of [
    [[4, 3, 2], ["corners"]],
    [
      [5, 2, 3],
      ["corners", [4, 1, 2], [2, 0, 2]],
    ],
    [[2, 3, 4], [{ tunnel: "right", at: [1, 2] }]],
  ] as [Triple, Out[]][]) {
    const sides = open(carved(of, out));
    assert.deepEqual(ask(surface, out, of), { number: sides.reduce((sum, v) => sum + v, 0) });
    for (let faces = 0; faces <= 6; faces++)
      assert.deepEqual(ask(painted(faces), out, of), {
        number: sides.filter((v) => v === faces).length,
      });
  }
});

test("surface and count-painted refuse what cubes-left refuses", () => {
  const scene = glued(carved([3, 3, 3], cross));
  const givens = { size: [3, 3, 3], out: cross };
  assert.deepEqual(refused(scene, { ask: "surface" }, { ...givens, on: "row" }), [
    "givens.on: not a member of the givens of surface",
  ]);
  assert.match(refused(scene, { ask: "surface" }, { ...givens, out: middle })[0]!, /takes it out$/);
  assert.match(
    refused(scene, { ask: "count-painted", faces: 7 }, givens)[0]!,
    /^question\.faces: must be from 0 to 6/,
  );
  assert.deepEqual(refused(undefined, { ask: "surface" }, givens), [
    "scene: surface reads a scene of cubes, the building, and the task has none",
  ]);
});
