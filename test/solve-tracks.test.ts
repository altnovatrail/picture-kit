import assert from "node:assert/strict";
import { test } from "node:test";
import type { TracksScene } from "../src/kinds/tracks.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { tracksSolver } from "../src/solve/tracks.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("tracks") as TracksScene[];
const answer = (scene: unknown, question: unknown) => {
  const proof = prove("tracks", scene, question);
  return proof.proved ? proof.answer : proof;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("tracks", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail(`${JSON.stringify(question)} was not refused`);
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const texts = (...ts: string[]) => ts.map((text) => ({ text }));

/** The question each scene of the gallery is drawn for, and its answer. */
const asked: [number, unknown, unknown][] = [
  [0, { ask: "after", of: "7" }, { text: "1" }],
  [1, { ask: "place-of", of: "transport.tractor" }, { number: 5 }],
  [2, { ask: "fewest-moves" }, { number: 4 }],
  [3, { ask: "fewest-moves" }, { number: 4 }],
  [4, { ask: "order-out" }, { text: "1, 2, 5, 3, 4, 6, 7" }],
  [5, { ask: "kth-out", at: 6 }, { text: "8" }],
  [6, { ask: "kth-out", at: 5 }, { thing: "transport.truck" }],
  [7, { ask: "fewest-moves" }, { number: 7 }],
  [8, { ask: "fewest-moves" }, { number: 7 }],
  [9, { ask: "can-reach" }, { truth: false }],
  [10, { ask: "after", of: 8 }, { text: "2" }],
  [11, { ask: "place-of", of: "1" }, { number: 11 }],
  [12, { ask: "fewest-moves" }, { number: 11 }],
  [13, { ask: "fewest-moves" }, { number: 10 }],
  [14, { ask: "fewest-moves" }, { number: 10 }],
  [15, { ask: "fewest-moves" }, { number: 4 }],
  [16, { ask: "fewest-moves" }, { number: 10 }],
  [17, { ask: "fewest-moves" }, { number: 8 }],
  [18, { ask: "fewest-moves" }, { number: 11 }],
];

test("every scene of the gallery proves the answer of its question, reading every fact", () => {
  assert.equal(asked.length, gallery.length);
  for (const [i, question, value] of asked) {
    const proof = prove("tracks", gallery[i], question);
    assert.deepEqual(proof.proved && proof.answer, value, `scene ${i}`);
    assert.deepEqual(unread(tracksSolver.facts(gallery[i]!), proof.reads), [], `scene ${i}`);
  }
});

test("full tasks of five options prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: gallery[7],
      question: { ask: "fewest-moves" },
      options: numbers(3, 5, 6, 7, 9),
      key: 3,
    },
    {
      scene: gallery[0],
      question: { ask: "after", of: "7" },
      options: texts("1", "2", "3", "4", "6"),
      key: 0,
    },
    {
      scene: gallery[4],
      question: { ask: "order-out" },
      options: texts(
        "1, 5, 2, 6, 3, 7, 4",
        "1, 2, 5, 3, 4, 6, 7",
        "1, 2, 5, 6, 3, 4, 7",
        "5, 1, 2, 6, 3, 4, 7",
        "1, 2, 3, 4, 5, 6, 7",
      ),
      key: 1,
    },
    {
      scene: gallery[6],
      question: { ask: "kth-out", at: 5 },
      options: [
        "transport.bus",
        "transport.car",
        "transport.tractor",
        "transport.truck",
        "transport.scooter",
      ].map((thing) => ({ thing })),
      key: 3,
    },
    {
      scene: gallery[9],
      question: { ask: "can-reach" },
      options: [{ truth: true }, { truth: false }],
      key: 1,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "tracks", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});

test("a yard: the fewest moves, none needed, no way at all, and a yard too large to search", () => {
  const [, , , , , , , , , fixed, , , , , , passing] = gallery;
  assert.deepEqual(answer(passing, { ask: "can-reach" }), { truth: true });
  const done = { ...fixed!, goal: [{ track: "A", items: fixed!.tracks![0]!.items }] };
  assert.deepEqual(answer(done, { ask: "fewest-moves" }), { number: 0 });
  assert.deepEqual(answer(fixed, { ask: "fewest-moves" }), {
    proved: false,
    candidates: [],
    why: "no moves bring the yard to the goal",
    reads: ["tracks", "goal"],
  });
  const wide: TracksScene = {
    kind: "tracks",
    tracks: [
      ...["A", "B", "C"].map((label, k) => ({
        label,
        capacity: 3,
        items: [1, 2, 3].slice(0, k === 2 ? 2 : 3).map((w) => ({ wagon: `${3 * k + w}` })),
      })),
      { label: "D", capacity: 2, items: [], siding: { at: 0, toward: "left", side: "up" } },
      { label: "E", capacity: 2, items: [], siding: { at: 1, toward: "right", side: "up" } },
      { label: "F", capacity: 2, items: [], loop: { over: 1, side: "down" } },
    ],
    goal: [
      { track: "A", items: ["8", "7", "6"].map((wagon) => ({ wagon })) },
      { track: "B", items: ["5", "4", "3"].map((wagon) => ({ wagon })) },
      { track: "C", items: ["2", "1"].map((wagon) => ({ wagon })) },
    ],
  };
  assert.deepEqual(answer(wide, { ask: "can-reach" }), {
    proved: false,
    candidates: [],
    why: "the search goes over 200000 positions of the yard",
    reads: ["tracks", "goal"],
  });
});

test("queues: the order out, the car at a place, the next car and a car's place", () => {
  const [, vehicles, , , pairs, signs, , , , , longest] = gallery;
  assert.deepEqual(answer(vehicles, { ask: "order-out" }), {
    text: "car, lorry, bicycle, bus, tractor, scooter",
  });
  assert.deepEqual(answer(vehicles, { ask: "after", of: "transport.bicycle" }), {
    thing: "transport.bus",
  });
  assert.deepEqual(answer(pairs, { ask: "kth-out", at: 7 }), { text: "7" });
  assert.deepEqual(answer(signs, { ask: "place-of", of: 3 }), { number: 4 });
  assert.deepEqual(answer(longest, { ask: "order-out" }), { text: "3, 4, 7, 1, 5, 8, 2, 6, 9" });
  const proof = prove("tracks", longest, { ask: "kth-out", at: 1 });
  assert.deepEqual(proof.reads, ["lanes", "rule"]);
});

test("a question that does not fit the scene is refused, with what to ask instead", () => {
  const [lanes, , swap, , , , , , , fixed] = gallery;
  const cases: [unknown, unknown, string][] = [
    [lanes, 3, 'question: must be an object with ask, as {"ask": "fewest-moves"}'],
    [lanes, { ask: "longest" }, "question.ask"],
    [lanes, { ask: "after", of: "7", at: 2 }, "question.at: not a member of a question after"],
    [
      lanes,
      { ask: "fewest-moves" },
      "question.ask: fewest-moves asks of a railway yard, and the scene shows queues",
    ],
    [
      swap,
      { ask: "order-out" },
      "question.ask: order-out asks of queues, and the scene shows a railway yard",
    ],
    [
      { ...fixed, goal: undefined },
      { ask: "can-reach" },
      "question.ask: can-reach brings the yard to its goal, and it has none",
    ],
    [lanes, { ask: "kth-out", at: 0 }, "question.at: must be a place from 1 to 7"],
    [lanes, { ask: "kth-out", at: 8 }, "question.at: must be a place from 1 to 7"],
    [lanes, { ask: "kth-out" }, "question.at: must be a place from 1 to 7"],
    [
      lanes,
      { ask: "place-of", of: "9" },
      "question.of: must name a car of the lanes by its number or object: 5, 3, 2, 6, 7, 1, 4",
    ],
    [lanes, { ask: "place-of", of: true }, "question.of: must name a car"],
    [lanes, { ask: "after", of: 4 }, "question.of: leaves last, and no car comes after it"],
    [undefined, { ask: "order-out" }, "scene: order-out reads tracks, and the task has none"],
  ];
  for (const [scene, question, problem] of cases) {
    const problems = refused(scene, question);
    assert.ok(
      problems.some((p) => p.includes(problem)),
      `${problem}\n${problems.join("\n")}`,
    );
  }
  assert.ok(refused(lanes, { ask: "order-out" }, { lanes: 2 }).some((p) => p.includes("givens")));
});
