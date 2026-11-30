import assert from "node:assert/strict";
import { test } from "node:test";
import { type CubesScene, cubesOf, faces, sight } from "../src/kinds/cubes.ts";
import { SceneError } from "../src/render.ts";
import { cubesSolver, pictureOf } from "../src/solve/cubes.ts";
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

test("the picture the solver compares is the kind's sight, face by face, on every gallery structure", () => {
  for (const scene of gallery)
    for (const st of scene.structures) {
      const cubes = cubesOf(st);
      const picture = pictureOf(cubes);
      const seen = sight(cubes);
      cubes.forEach((_, i) => {
        for (const face of faces) {
          const mine = [...picture.values()].filter((t) => t.cube === i && t.face === face);
          assert.equal(mine.length, seen[i]![face]);
        }
      });
    }
});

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
    "question.ask: must be one of how-many-cubes, cubes-to-complete",
  ]);
  assert.deepEqual(cubesSolver.check({ ask: "how-many-cubes" }, { on: [[0, 0]] }, undefined), []);
  assert.deepEqual(cubesSolver.check({ ask: "how-many-cubes" }, { on: 4 }, undefined).length, 1);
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
