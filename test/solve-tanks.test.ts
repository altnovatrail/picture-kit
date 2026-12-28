import assert from "node:assert/strict";
import { test } from "node:test";
import type { TanksScene } from "../src/kinds/tanks.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { tanksSolver } from "../src/solve/tanks.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("tanks") as TanksScene[];
const answer = (scene: unknown, question: unknown) => {
  const proof = prove("tanks", scene, question);
  return proof.proved ? proof.answer : proof;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("tanks", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));

/** The question each scene of the gallery is drawn for, and its answer. */
const asked: [number, unknown, unknown][] = [
  [0, { ask: "level" }, { number: 14 }],
  [1, { ask: "volume", of: "stone" }, { number: 3000 }],
  [2, { ask: "level" }, { number: 10.5 }],
  [3, { ask: "level" }, { number: 7.2 }],
  [4, { ask: "time" }, { number: 15 }],
  [5, { ask: "time" }, { number: 30 }],
  [6, { ask: "level" }, { number: 6 }],
  [7, { ask: "volume", of: "tank" }, { number: 60 }],
  [8, { ask: "level" }, { number: 9 }],
  [9, { ask: "level" }, { number: 7.5 }],
  [10, { ask: "first-full" }, { text: "B" }],
  [11, { ask: "fewest-stones" }, { number: 12 }],
  [12, { ask: "area" }, { number: 124 }],
  [13, { ask: "time", until: "empty" }, { number: 8 }],
  [14, { ask: "volume", of: "spill" }, { number: 200 }],
  [15, { ask: "edge", which: "height" }, { number: 6 }],
  [16, { ask: "volume", of: "water" }, { number: 4200 }],
  [17, { ask: "level", tank: "B" }, { number: 5 }],
  [18, { ask: "volume", of: "stone" }, { number: 2400 }],
  [19, { ask: "level", tank: "B" }, { number: 6 }],
];

test("every scene of the gallery proves the answer of its question, reading every fact", () => {
  assert.equal(asked.length, gallery.length);
  for (const [i, question, value] of asked) {
    const proof = prove("tanks", gallery[i], question);
    assert.deepEqual(proof.proved && proof.answer, value, `scene ${i}`);
    assert.deepEqual(unread(tanksSolver.facts(gallery[i]!), proof.reads), [], `scene ${i}`);
  }
});

test("the facts are the measures, the levels, the things, the taps and the pour", () => {
  assert.deepEqual(tanksSolver.facts(gallery[1]!), [
    "tanks[0].size",
    "tanks[0].water",
    "tanks[0].drop[0]",
    "tanks[1].water",
    "tanks[1].things[0]",
  ]);
  assert.deepEqual(tanksSolver.facts(gallery[5]!), [
    "tanks[0].size",
    "tanks[0].water",
    "tanks[0].tap",
    "tanks[0].drain",
  ]);
  assert.deepEqual(tanksSolver.facts(gallery[17]!), [
    "tanks[0].size",
    "tanks[0].water",
    "tanks[1].size",
    "tanks[1].things[0]",
    "pour",
  ]);
  // A turned tank writes its edges again; a panel after a drop shows none of them.
  assert.deepEqual(tanksSolver.facts(gallery[9]!), [
    "tanks[0].size",
    "tanks[0].water",
    "tanks[1].size",
  ]);
});

test("full tasks of five options prove their keys under every order of the options", () => {
  const tasks = [
    { scene: gallery[0], question: { ask: "level" }, options: numbers(12, 13, 14, 15, 16), key: 2 },
    {
      scene: gallery[1],
      question: { ask: "volume", of: "stone" },
      options: numbers(300, 3000, 2100, 30_000, 1000),
      key: 1,
    },
    {
      scene: gallery[13],
      question: { ask: "time", until: "empty" },
      options: [...numbers(6, 8, 10, 12), { text: "never" }],
      key: 1,
    },
    {
      scene: gallery[13],
      question: { ask: "time" },
      options: [...numbers(2, 8, 16, 24), { text: "never" }],
      key: 4,
    },
    {
      scene: gallery[10],
      question: { ask: "first-full" },
      options: [{ text: "A" }, { text: "B" }],
      key: 1,
    },
    {
      scene: gallery[3],
      question: { ask: "level" },
      options: numbers(6, 7.2, 8, 9, 11),
      key: 1,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "tanks", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});

test("levels, rises, volumes, times and stones of the other questions", () => {
  assert.deepEqual(answer(gallery[0], { ask: "rise" }), { number: 2 });
  assert.deepEqual(answer(gallery[0], { ask: "volume", of: "room" }), { number: 9000 });
  assert.deepEqual(answer(gallery[2], { ask: "rise" }), { number: 1.5 });
  assert.deepEqual(answer(gallery[2], { ask: "volume", of: "water" }), { number: 1800 });
  // A tap runs a few minutes; the water stops at the top, or at the bottom.
  assert.deepEqual(answer(gallery[4], { ask: "level", minutes: 5 }), { number: 10 });
  assert.deepEqual(answer(gallery[4], { ask: "level", minutes: 20 }), { number: 30 });
  assert.deepEqual(answer(gallery[13], { ask: "level", minutes: 10 }), { number: 0 });
  assert.deepEqual(answer(gallery[5], { ask: "rise", minutes: 10 }), { number: 10 });
  // In litres, as the scene writes them.
  assert.deepEqual(answer(gallery[4], { ask: "volume", of: "tank" }), { number: 60 });
  assert.deepEqual(answer(gallery[5], { ask: "volume", of: "room" }), { number: 90 });
  assert.deepEqual(answer(gallery[5], { ask: "time", until: 20 }), { number: 10 });
  assert.deepEqual(answer(gallery[10], { ask: "time", tank: "A" }), { number: 4.8 });
  assert.deepEqual(answer(gallery[10], { ask: "time", tank: 1 }), { number: 4 });
  assert.deepEqual(answer(gallery[6], { ask: "volume", of: "spill" }), { number: 0 });
  assert.deepEqual(answer(gallery[7], { ask: "area" }), { number: 94 });
  assert.deepEqual(answer(gallery[8], { ask: "rise" }), { number: 1 });
  assert.deepEqual(answer(gallery[8], { ask: "volume", of: "water", tank: 1 }), { number: 3000 });
  assert.deepEqual(answer(gallery[11], { ask: "fewest-stones", level: 11 }), { number: 4 });
  assert.deepEqual(answer(gallery[11], { ask: "fewest-stones", level: 10 }), { number: 0 });
  assert.deepEqual(answer(gallery[12], { ask: "volume", of: "tank" }), { number: 120 });
  assert.deepEqual(answer(gallery[14], { ask: "level" }), { number: 15 });
  assert.deepEqual(answer(gallery[15], { ask: "edge", which: "length" }), { number: 8 });
  assert.deepEqual(answer(gallery[15], { ask: "edge", which: "width" }), { number: 4 });
  assert.deepEqual(answer(gallery[16], { ask: "volume", of: "room" }), { number: 6000 });
  assert.deepEqual(answer(gallery[13], { ask: "time" }), { text: "never" });
  // All of tank A does not fit in tank B round its block: some spills.
  const filled = { ...gallery[6]!, tanks: gallery[6]!.tanks.map((t) => ({ ...t })) };
  filled.tanks[1]!.size = [20, 15, 10];
  filled.tanks[1]!.things = [{ block: [10, 10, 8], color: "orange" }];
  assert.deepEqual(answer(filled, { ask: "volume", of: "spill" }), { number: 1400 });
  assert.deepEqual(answer(filled, { ask: "level" }), { number: 10 });
  assert.deepEqual(answer(filled, { ask: "rise" }), { number: 10 });
});

test("a tie, or taps that never fill, has no answer", () => {
  const twins = {
    kind: "tanks",
    tanks: [
      { label: "A", size: [20, 10, 10], tap: 100 },
      { label: "B", size: [10, 20, 10], tap: 100 },
    ],
  };
  const tie = prove("tanks", twins, { ask: "first-full" });
  assert.ok(!tie.proved);
  assert.equal(tie.why, "tanks A and B are full at once, after 20 minutes");
  assert.deepEqual(tie.candidates, []);
  const leaking = {
    kind: "tanks",
    tanks: [
      { label: "A", size: [20, 10, 10], water: 5, tap: 1, drain: 2 },
      { label: "B", size: [10, 20, 10], water: 5, tap: 3, drain: 3 },
    ],
  };
  const none = prove("tanks", leaking, { ask: "first-full" });
  assert.ok(!none.proved && none.why === "no tap ever fills its tank");
  assert.deepEqual(answer(leaking, { ask: "time", tank: "B" }), { text: "never" });
});

test("a question is refused when the scene cannot answer it", () => {
  const full = {
    ...gallery[1]!,
    tanks: [gallery[1]!.tanks[0]!, { ...gallery[1]!.tanks[1]!, water: "full" }],
  };
  const odd = {
    kind: "tanks",
    tanks: [{ size: [30, 30, 30], water: 10, drop: [{ block: [10, 10, 10], color: "red" }] }],
  };
  const tiny = {
    kind: "tanks",
    tanks: [{ size: [100, 100, 100], water: 50, drop: [{ stone: 0.5 }] }],
  };
  const cases: [unknown, unknown, string, unknown?][] = [
    [gallery[0], "level", 'question: must be an object with ask, as {"ask": "level"}'],
    [
      gallery[0],
      { ask: "depth" },
      "question.ask: must be one of level, rise, volume, time, first-full, fewest-stones, area, edge",
    ],
    [gallery[0], { ask: "level", of: "water" }, "question.of: not a member of a question level"],
    [
      gallery[0],
      { ask: "volume", of: "air" },
      "question.of: must be one of stone, water, tank, room, spill",
    ],
    [
      gallery[15],
      { ask: "edge", which: "depth" },
      "question.which: must be one of length, width, height",
    ],
    [
      gallery[4],
      { ask: "level", minutes: 0 },
      "question.minutes: must be a number of minutes above 0, up to 10000",
    ],
    [
      gallery[4],
      { ask: "time", until: "half" },
      'question.until: must be "full", "empty" or a level',
    ],
    [gallery[11], { ask: "fewest-stones", level: -1 }, "question.level: must be a level above 0"],
    [gallery[17], { ask: "level", tank: "C" }, "question.tank: none of tanks is labelled C"],
    [gallery[17], { ask: "level", tank: 5 }, "question.tank: there is no tanks[5]"],
    [
      gallery[10],
      { ask: "level" },
      "question.tank: there are several tanks; name one by its label",
    ],
    [
      gallery[12],
      { ask: "level" },
      "question.tank: nothing changes the water of the tank; its level is drawn",
    ],
    [
      gallery[1],
      { ask: "level", tank: "after" },
      'question.tank: the level of tank after is drawn; ask it of a "?"',
    ],
    [
      gallery[0],
      { ask: "level", minutes: 3 },
      "question.minutes: the tank has no tap or drain to run",
    ],
    [gallery[9], { ask: "rise" }, "question.ask: the water falls by 7.5; ask its level"],
    [
      gallery[0],
      { ask: "volume", of: "stone" },
      'question.of: no stone of volume "?" is dropped in',
    ],
    [
      gallery[4],
      { ask: "volume", of: "spill" },
      "question.of: nothing falls or is poured into that tank, so nothing spills",
    ],
    [gallery[0], { ask: "time" }, "question.tank: that tank has no tap or drain"],
    [
      gallery[5],
      { ask: "time", until: 41 },
      "question.until: a level of 41 is above the tank's top",
    ],
    [
      gallery[4],
      { ask: "first-full" },
      "question.ask: first-full needs two tanks with taps or more",
    ],
    [
      gallery[0],
      { ask: "fewest-stones" },
      "question.tank: fewest-stones reads one stone of a volume drawn above the tank, to stand for them all",
    ],
    [
      gallery[11],
      { ask: "fewest-stones", level: 20 },
      "question.level: a level of 20 is above the tank's top",
    ],
    [tiny, { ask: "fewest-stones" }, "question.ask: it takes more than 10000 stones"],
    [
      gallery[12],
      { ask: "edge", which: "width" },
      "question.tank: edge reads a closed tank that shows the areas of its faces",
    ],
    [
      odd,
      { ask: "level" },
      "question: the answer comes to 100/9, which no number of up to 3 decimal places writes; choose other numbers",
    ],
    [
      full,
      { ask: "volume", of: "stone" },
      "question.of: the levels before and after do not tell the stone's volume",
    ],
    [
      full,
      { ask: "volume", of: "water", tank: 1 },
      "question.tank: the pictures do not tell how much water that tank holds",
    ],
    [
      gallery[0],
      { ask: "level" },
      "givens.tank: not a member of the givens of this solver, which takes none",
      { tank: 0 },
    ],
    [undefined, { ask: "level" }, "scene: level reads a scene of tanks, and the task has none"],
  ];
  for (const [scene, question, problem, givens] of cases)
    assert.ok(
      refused(scene, question, givens).includes(problem),
      `${problem}\n${refused(scene, question, givens).join("\n")}`,
    );
});

test("the solver answers no question of a task with no scene", () => {
  assert.equal(tanksSolver.solve(undefined, { ask: "area" }, {}).proved, false);
});
