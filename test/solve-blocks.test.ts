import assert from "node:assert/strict";
import { test } from "node:test";
import type { BlocksScene } from "../src/kinds/blocks.ts";
import { SceneError } from "../src/render.ts";
import { blocksSolver } from "../src/solve/blocks.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { examples, pictures, turns } from "./uses.ts";

const gallery = examples("blocks") as BlocksScene[];
const refused = (scene: unknown, question: unknown, choices?: unknown[], givens?: unknown) => {
  try {
    prove("blocks", scene, question, givens, choices && pictures(choices));
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const answer = (scene: unknown, question: unknown, choices?: unknown[]) => {
  const proof = prove("blocks", scene, question, undefined, choices && pictures(choices));
  return proof.proved ? proof.answer : proof;
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));

type Xyz = [number, number, number];
const block = (at: Xyz, size?: Xyz, more: object = {}) => ({
  at,
  ...(size ? { size } : {}),
  color: "red",
  cubes: true,
  ...more,
});
const table = (...b: object[]) => ({ kind: "blocks", blocks: b }) as BlocksScene;
const boxed = (box: Xyz, ...b: object[]) => ({ kind: "blocks", box, blocks: b }) as BlocksScene;
/** A view of towers in a row, each its height, the first at the left; from the right, the first at the front. */
const towers = (from: "front" | "right", ...heights: number[]) => ({
  kind: "blocks",
  show: from,
  blocks: heights.map((h, i) => ({
    at: from === "front" ? [i, 0, 0] : [0, heights.length - 1 - i, 0],
    size: [1, 1, h],
  })),
});

/** The view options of the gallery's buildings: the right one first, then four that look like it. */
const frontViews = [
  gallery[13],
  towers("front", 2, 1, 3),
  towers("front", 3, 3, 3),
  towers("front", 2, 3),
  towers("front", 3, 1, 1),
];
const rightViews = [
  gallery[20],
  towers("right", 3, 2, 1),
  towers("right", 3, 3),
  towers("right", 1, 3, 2),
  towers("right", 2, 2, 3),
];

const asked: [number, unknown, unknown][] = [
  [0, { ask: "count-painted", faces: 3 }, { number: 8 }],
  [1, { ask: "pips-seen" }, { number: 26 }],
  [2, { ask: "fill-count" }, { number: 14 }],
  [3, { ask: "volume" }, { number: 12 }],
  [4, { ask: "volume" }, { number: 24 }],
  [5, { ask: "view-count", from: "front" }, { number: 7 }],
  [6, { ask: "volume" }, { number: 9 }],
  [7, { ask: "count-painted", faces: 2 }, { number: 8 }],
  [8, { ask: "count-painted", faces: 0 }, { number: 2 }],
  [9, { ask: "pips-hidden" }, { number: 39 }],
  [10, { ask: "fit-count", of: "A" }, { number: 12 }],
  [11, { ask: "surface" }, { number: 32 }],
  [12, { ask: "view", from: "front" }, { letter: "A" }],
  [14, { ask: "count-painted", faces: 1 }, { number: 24 }],
  [15, { ask: "count-painted", faces: 2 }, { number: 10 }],
  [16, { ask: "surface" }, { number: 34 }],
  [17, { ask: "fit-count", of: "B" }, { number: 10 }],
  [18, { ask: "fill-count" }, { number: 24 }],
  [19, { ask: "view", from: "right" }, { letter: "A" }],
  [21, { ask: "pips-hidden" }, { number: 57 }],
  [22, { ask: "surface" }, { number: 48 }],
  [23, { ask: "view-count", from: "top" }, { number: 10 }],
  [24, { ask: "fill-count" }, { number: 22 }],
  [25, { ask: "fill-count" }, { number: 10 }],
];
const optionsOf = (i: number) => (i === 12 ? frontViews : i === 19 ? rightViews : undefined);

test("every scene of the gallery proves the answer of its question, reading every fact", () => {
  // The two views of the gallery are options of the questions about the buildings before them.
  assert.equal(asked.length, gallery.length - 2);
  for (const [i, question, value] of asked) {
    const choices = optionsOf(i);
    const proof = prove("blocks", gallery[i], question, undefined, choices && pictures(choices));
    assert.deepEqual(proof.proved && proof.answer, value, `scene ${i}`);
    assert.deepEqual(unread(blocksSolver.facts(gallery[i]!), proof.reads), [], `scene ${i}`);
  }
  // The same buildings, asked of their other views.
  assert.deepEqual(answer(gallery[12], { ask: "view-count", from: "front" }), { number: 6 });
  assert.deepEqual(answer(gallery[12], { ask: "view-count", from: "right" }), { number: 5 });
  assert.deepEqual(answer(gallery[19], { ask: "view-count", from: "top" }), { number: 6 });
  assert.deepEqual(answer(gallery[23], { ask: "volume" }), { number: 17 });
  assert.deepEqual(answer(gallery[23], { ask: "surface" }), { number: 56 });
  assert.deepEqual(answer(gallery[2], { ask: "volume" }), { number: 10 });
});

test("full tasks of five options prove their keys under every order of the options", () => {
  const tasks: [number, unknown[], number][] = [
    [0, numbers(4, 6, 8, 12, 27), 2],
    [5, numbers(7, 9, 11, 13, 6), 0],
    [10, numbers(8, 10, 11, 12, 24), 3],
    [17, numbers(8, 9, 10, 11, 12), 2],
    [21, numbers(27, 36, 57, 63, 84), 2],
  ];
  for (const [i, options, key] of tasks) {
    const task = {
      solver: "blocks",
      scene: gallery[i],
      question: asked.find((a) => a[0] === i)![1],
      options,
      key,
    };
    for (const turned of turns(task))
      assert.deepEqual(checkTask(turned), [], `scene ${i}: ${JSON.stringify(turned.options)}`);
  }
  for (const [i, from, views] of [
    [12, "front", frontViews],
    [19, "right", rightViews],
  ] as const) {
    const task = {
      solver: "blocks",
      scene: gallery[i],
      question: { ask: "view", from },
      ...pictures(views),
      key: 0,
    };
    for (const turned of turns(task)) assert.deepEqual(checkTask(turned), [], `scene ${i}`);
  }
});

test("volume, surface and the painted cubes of blocks glued and sawn", () => {
  // A bar of three on a slab of six: nine cubes; glued, two faces of three cubes are inside.
  const two = table(block([0, 0, 0], [3, 2, 1]), block([0, 0, 1], [3, 1, 1], { color: "blue" }));
  assert.deepEqual(answer(two, { ask: "volume" }), { number: 9 });
  assert.deepEqual(answer(two, { ask: "surface" }), { number: 9 * 6 - 2 * 12 });
  // A bar of four painted on top and on its right: one cube has two painted faces, three one.
  const bar = table(block([0, 0, 0], [4, 1, 1], { painted: ["top", "right"] }));
  assert.deepEqual(answer(bar, { ask: "count-painted", faces: 2 }), { number: 1 });
  assert.deepEqual(answer(bar, { ask: "count-painted", faces: 1 }), { number: 3 });
  assert.deepEqual(answer(bar, { ask: "count-painted", faces: 0 }), { number: 0 });
  // Two painted blocks are each sawn into their own cubes, their counts added.
  const pair = table(
    block([0, 0, 0], [2, 2, 2], { painted: ["top", "bottom", "front", "back", "left", "right"] }),
    block([2, 0, 0], [1, 1, 1], { painted: ["front"] }),
  );
  assert.deepEqual(answer(pair, { ask: "count-painted", faces: 3 }), { number: 8 });
  assert.deepEqual(answer(pair, { ask: "count-painted", faces: 1 }), { number: 1 });
  // A tower on the floor of a room, its units told by the ruled room alone.
  const room = { kind: "blocks", room: [3, 3, 3], blocks: [{ at: [0, 0, 0], size: [1, 2, 3] }] };
  assert.deepEqual(answer(room, { ask: "volume" }), { number: 6 });
  assert.deepEqual(answer(room, { ask: "view-count", from: "right" }), { number: 6 });
});

test("the blocks that fit in a box: turned any way, around the blocks in it, within a bound", () => {
  // Bricks of two lie flat on a floor of nine: four fit, one square stays empty.
  assert.deepEqual(
    answer(boxed([3, 3, 1], block([4, 2, 0], [2, 1, 1])), { ask: "fit-count", of: 0 }),
    {
      number: 4,
    },
  );
  // Cubes of two in a box of three: room for three by their size, yet one alone fits.
  assert.deepEqual(
    answer(boxed([3, 3, 3], block([5, 1, 0], [2, 2, 2])), { ask: "fit-count", of: 0 }),
    {
      number: 1,
    },
  );
  // Cubes of three in a box of eight: two along each side, eight at once.
  assert.deepEqual(
    answer(boxed([8, 8, 8], block([11, 5, 0], [3, 3, 3])), { ask: "fit-count", of: 0 }),
    {
      number: 8,
    },
  );
  // Around a block on the left of the box, in the room it leaves.
  assert.deepEqual(
    answer(
      boxed(
        [3, 3, 2],
        block([0, 0, 0], [1, 3, 2], { color: "blue" }),
        block([4, 2, 0], [2, 1, 1], { label: "A" }),
      ),
      { ask: "fit-count", of: "A" },
    ),
    { number: 6 },
  );
  // A bar of three fits a box two by two only stood on its end.
  assert.deepEqual(
    answer(boxed([2, 2, 3], block([3, 1, 0], [3, 1, 1])), { ask: "fit-count", of: 0 }),
    {
      number: 4,
    },
  );
  // Bricks of four by two by one in a box of five: the search passes its bound and proves nothing.
  const proof = prove("blocks", boxed([5, 5, 5], block([7, 3, 0], [4, 2, 1])), {
    ask: "fit-count",
    of: 0,
  });
  assert.equal(proof.proved, false);
  assert.ok(!proof.proved && proof.why === "the search stops at 2000000 steps");
});

test("the pips of dice in sight and out of sight", () => {
  const two = table(
    { at: [0, 0, 0], die: { top: 1, front: 2 } },
    { at: [1, 0, 0], die: { top: 6, front: 4, right: 5 } },
  );
  assert.deepEqual(answer(two, { ask: "pips-seen" }), { number: 18 });
  assert.deepEqual(answer(two, { ask: "pips-hidden" }), { number: 42 - 18 });
});

test("a view picks the option that shows it, and none when no option or two do", () => {
  const building = gallery[12]!;
  const front = { ask: "view", from: "front" };
  assert.deepEqual(answer(building, front, [towers("front", 1, 1), gallery[13]]), { letter: "B" });
  const none = answer(building, front, [towers("front", 1, 1), towers("front", 2, 2)]);
  assert.equal((none as { proved: boolean }).proved, false);
  assert.match((none as { why: string }).why, /the view from the front/);
  // Towers along the depth look the same from the front however they stand.
  assert.deepEqual(
    refused(building, front, [
      towers("front", 1, 2),
      { ...towers("front", 1, 2), blocks: [{ at: [0, 3, 0] }, { at: [1, 0, 0], size: [1, 1, 2] }] },
    ]),
    ["choices[1]: looks the same as choices[0]"],
  );
  assert.deepEqual(refused(building, front, [gallery[13], towers("right", 1, 2)]), [
    'choices[1].show: a picture option shows "front"',
  ]);
  assert.deepEqual(
    refused(building, front, [gallery[13], { kind: "cuts", shape: "circle", size: 3 }]),
    ["choices[1]: must be a scene of blocks"],
  );
  assert.deepEqual(blocksSolver.check(front, undefined, building), [
    "choices: view answers by the letter of a picture option, and the task has none; give two or more",
  ]);
});

test("every question reads only what the picture tells, and the scene it needs", () => {
  const cube = block([0, 0, 0]);
  const cases: [unknown, unknown, string][] = [
    [table(cube), { ask: "weight" }, "question.ask"],
    [table(cube), { ask: "volume", faces: 2 }, "question.faces"],
    [gallery[13], { ask: "volume" }, "show: volume reads the picture of the blocks, not a view"],
    [table(cube), { ask: "pips-seen" }, "blocks[0]: pips-seen reads dice, and this block is none"],
    [gallery[1], { ask: "volume" }, "blocks: volume reads no pips; leave the dice out"],
    [gallery[0], { ask: "count-painted", faces: 7 }, "question.faces: must be from 0 to 6"],
    [
      gallery[4],
      { ask: "count-painted", faces: 1 },
      "blocks[0]: count-painted reads blocks painted and ruled into the cubes they are sawn into",
    ],
    [gallery[4], { ask: "fill-count" }, "box: fill-count reads a box, and the scene has none"],
    [gallery[4], { ask: "fit-count", of: 0 }, "box: fit-count reads a box, and the scene has none"],
    [gallery[10], { ask: "fill-count" }, "blocks[0]: fill-count reads the blocks in the box"],
    [gallery[10], { ask: "fit-count", of: "C" }, "question.of: none of blocks is labelled C"],
    [gallery[17], { ask: "fit-count", of: 0 }, "question.of: the block to fit lies beside the box"],
    [
      gallery[17],
      { ask: "fit-count", of: 0 },
      "blocks[1]: fit-count reads one block beside the box",
    ],
    [
      boxed([3, 2, 1], { at: [4, 1, 0], size: [2, 1, 1], color: "red" }),
      { ask: "fit-count", of: 0 },
      "blocks[0].cubes: fit-count reads the size of the block to fit; rule it into cubes",
    ],
    [
      gallery[5],
      { ask: "view-count", from: "back" },
      "question.from: must be one of front, right, top",
    ],
    [
      table(block([0, 0, 0], [1, 1, 3]), block([1, 0, 0], [1, 1, 2]), block([1, 1, 0])),
      { ask: "volume" },
      "blocks[0]: volume reads its size, and it shows fewer than two of its faces whole",
    ],
    [
      table({ at: [0, 0, 0], size: [2, 1, 1], color: "red" }),
      { ask: "surface" },
      "blocks[0].cubes: surface reads its size in cubes of side 1; rule it into cubes, or stand it in a box or a room",
    ],
    [undefined, { ask: "volume" }, "scene: volume reads a scene of blocks, and the task has none"],
  ];
  for (const [scene, question, problem] of cases) {
    const problems = refused(scene, question);
    assert.ok(
      problems.some((p) => p.startsWith(problem)),
      `${problem}\n${problems.join("\n")}`,
    );
  }
  assert.ok(refused(table(cube), { ask: "volume" }, undefined, { n: 1 }).length > 0);
});
