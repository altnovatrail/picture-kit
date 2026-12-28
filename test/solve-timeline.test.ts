import assert from "node:assert/strict";
import { test } from "node:test";
import type { TimelineScene } from "../src/kinds/timeline.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { timelineSolver } from "../src/solve/timeline.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("timeline") as TimelineScene[];
const answer = (scene: unknown, question: unknown) => {
  const proof = prove("timeline", scene, question);
  return proof.proved ? proof.answer : proof;
};
const refused = (scene: unknown, question: unknown) => {
  try {
    prove("timeline", scene, question);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail(`${JSON.stringify(question)} was not refused`);
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const texts = (...ts: string[]) => ts.map((text) => ({ text }));

function variant(base: unknown, change: (s: TimelineScene) => void): TimelineScene {
  const s = structuredClone(base) as TimelineScene;
  change(s);
  return s;
}

/** The question each scene of the gallery is drawn for, and its answer. */
const asked: [number, unknown, unknown][] = [
  [0, { ask: "most-without-overlap" }, { number: 4 }],
  [1, { ask: "first-after", of: "Bus", at: "8:22" }, { text: "8:35" }],
  [2, { ask: "count-at", at: "15:15" }, { number: 2 }],
  [3, { ask: "first" }, { text: "Wake" }],
  [4, { ask: "shortest" }, { number: 65 }],
  [5, { ask: "next-together", after: "8:00" }, { text: "8:30" }],
  [6, { ask: "slot-start" }, { text: "11:00" }],
  [7, { ask: "most-at-once" }, { number: 3 }],
  [8, { ask: "shortest" }, { number: 50 }],
  [9, { ask: "most-without-overlap" }, { number: 4 }],
  [10, { ask: "next-together", after: "8:24" }, { text: "11:24" }],
  [11, { ask: "count-together", from: "7:00", until: "12:00" }, { number: 7 }],
  [12, { ask: "shortest" }, { number: 65 }],
  [13, { ask: "count-orders" }, { number: 6 }],
  [14, { ask: "earliest-finish", of: "Roof" }, { number: 12 }],
  [15, { ask: "slot-start" }, { text: "13:30" }],
  [16, { ask: "longest-gap" }, { number: 45 }],
  [17, { ask: "most-without-overlap" }, { number: 5 }],
  [18, { ask: "count-departures", of: 0 }, { number: 38 }],
  [19, { ask: "first-after", of: "Bus", at: "8:40" }, { text: "9:05" }],
  [20, { ask: "next-together", after: 0 }, { number: 24 }],
  [21, { ask: "next-together", after: 0 }, { number: 50 }],
];

test("every scene of the gallery proves the answer of its question, reading every fact", () => {
  assert.equal(asked.length, gallery.length);
  for (const [i, question, value] of asked) {
    const proof = prove("timeline", gallery[i], question);
    assert.deepEqual(proof.proved && proof.answer, value, `scene ${i}`);
    assert.deepEqual(unread(timelineSolver.facts(gallery[i]!), proof.reads), [], `scene ${i}`);
  }
});

test("full tasks of five options prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: gallery[0],
      question: { ask: "most-without-overlap" },
      options: numbers(2, 3, 4, 5, 6),
      key: 2,
    },
    {
      scene: gallery[5],
      question: { ask: "next-together", after: "8:00" },
      options: texts("8:15", "8:25", "8:30", "8:45", "9:00"),
      key: 2,
    },
    {
      scene: gallery[3],
      question: { ask: "first" },
      options: texts("Wake", "Wash", "Dress", "Eat", "Pack"),
      key: 0,
    },
    {
      scene: gallery[12],
      question: { ask: "shortest" },
      options: numbers(55, 60, 65, 70, 130),
      key: 2,
    },
    {
      scene: gallery[15],
      question: { ask: "slot-start" },
      options: [...texts("10:00", "12:00", "13:00", "13:30"), { text: "never" }],
      key: 3,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "timeline", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});

test("bars: counts at a time, gaps and slots, on a clock or a line of numbers", () => {
  const [zoo, , clubs, , , , busy, lessons] = gallery;
  assert.deepEqual(answer(zoo, { ask: "count-at", at: "10:00" }), { number: 2 });
  assert.deepEqual(answer(zoo, { ask: "most-at-once" }), { number: 2 });
  assert.deepEqual(answer(clubs, { ask: "most-at-once" }), { number: 2 });
  assert.deepEqual(answer(busy, { ask: "longest-gap" }), { number: 60 });
  assert.deepEqual(answer(lessons, { ask: "longest-gap" }), { number: 0 });
  const long = variant(busy, (s) => (s.slot!.length = 90));
  assert.deepEqual(answer(long, { ask: "slot-start" }), { text: "never" });
  const hours = {
    kind: "timeline",
    unit: "h",
    from: 0,
    to: 12,
    means: "free",
    rows: [
      { label: "Ann", bars: [{ start: 2, end: 8 }] },
      { label: "Ben", bars: [{ start: 4, end: 10 }] },
    ],
    slot: { label: "Walk", length: 3 },
  };
  assert.deepEqual(answer(hours, { ask: "slot-start" }), { number: 4 });
  assert.deepEqual(answer(hours, { ask: "longest-gap" }), { number: 4 });
  assert.deepEqual(answer(hours, { ask: "count-at", at: 8 }), { number: 1 });
});

test("buses: the next departure, the wait, and when they leave together", () => {
  const [, bus, , , , two, , , , , three, lines, , , , , , , ferry] = gallery;
  assert.deepEqual(answer(bus, { ask: "wait", of: 0, at: "8:22" }), { number: 13 });
  assert.deepEqual(answer(bus, { ask: "first-after", of: 0, at: "8:20" }), { text: "8:20" });
  assert.deepEqual(answer(ferry, { ask: "first-after", of: "Ferry", at: "21:40" }), {
    text: "never",
  });
  assert.deepEqual(answer(ferry, { ask: "count-departures", of: 0, from: "7:00", until: "8:00" }), {
    number: 3,
  });
  assert.deepEqual(answer(two, { ask: "next-together", of: ["Bus 1", "Bus 2"], after: "8:30" }), {
    text: "9:00",
  });
  assert.deepEqual(answer(three, { ask: "next-together", of: [0, 2], after: "8:00" }), {
    text: "8:24",
  });
  assert.deepEqual(answer(lines, { ask: "next-together", after: "11:48" }), { text: "never" });
  assert.deepEqual(
    answer(lines, { ask: "count-together", of: [0, 1], from: "8:00", until: "9:00" }),
    {
      number: 1,
    },
  );
  const apart = {
    kind: "timeline",
    from: 0,
    to: 60,
    rows: [
      { label: "A", first: 0, every: 4 },
      { label: "B", first: 2, every: 4 },
    ],
  };
  assert.deepEqual(answer(apart, { ask: "next-together", after: 0 }), { text: "never" });
  const far = {
    kind: "timeline",
    from: 0,
    to: 900,
    rows: [997, 991, 983, 977].map((every, i) => ({ label: `Bus ${i + 1}`, first: 0, every })),
  };
  const proof = prove("timeline", far, { ask: "next-together", after: 0 });
  assert.ok(!proof.proved && proof.why === "the search goes over 1000000 departures");
  const busy = prove("timeline", far, { ask: "count-together", from: 0, until: 9999 });
  assert.deepEqual(busy.proved && busy.answer, { number: 1 });
});

test("jobs: the shortest time, the earliest finish, the ends and the orders", () => {
  const [, , , morning, dinner, , , , cake, , , , , , house] = gallery;
  assert.deepEqual(answer(house, { ask: "shortest" }), { number: 13 });
  assert.deepEqual(
    answer(
      variant(house, (s) => (s.workers = 1)),
      { ask: "shortest" },
    ),
    { number: 19 },
  );
  assert.deepEqual(
    answer(
      variant(house, (s) => (s.workers = 1)),
      { ask: "earliest-finish", of: "Wood" },
    ),
    {
      number: 6,
    },
  );
  assert.deepEqual(answer(cake, { ask: "earliest-finish", of: "Lay" }), { number: 15 });
  assert.deepEqual(
    answer(
      variant(cake, (s) => (s.workers = 1)),
      { ask: "shortest" },
    ),
    { number: 75 },
  );
  assert.deepEqual(answer(dinner, { ask: "last" }), { text: "Eat" });
  assert.deepEqual(answer(house, { ask: "first" }), { text: "Plan" });
  assert.deepEqual(answer(morning, { ask: "count-orders" }), { number: 6 });
  const last = prove("timeline", morning, { ask: "last" });
  assert.ok(!last.proved);
  assert.equal(last.why, "Eat and Pack have no arrow leaving them, so any of them can be last");
  assert.deepEqual(last.candidates, [{ text: "Eat" }, { text: "Pack" }]);
  const loose = {
    kind: "timeline",
    style: "jobs",
    jobs: [{ label: "A" }, { label: "B" }, { label: "C" }],
  };
  assert.deepEqual(answer(loose, { ask: "count-orders" }), { number: 6 });
  const first = prove("timeline", loose, { ask: "first" });
  assert.ok(
    !first.proved &&
      first.why === "A, B and C have no arrow coming to them, so any of them can be first",
  );
  assert.equal(timelineSolver.solve(undefined, { ask: "first" }, {}).proved, false);
});

test("a question that does not fit the scene is refused, with what to ask instead", () => {
  const [zoo, bus, , morning, dinner, two] = gallery;
  const cases: [unknown, unknown, string][] = [
    [zoo, 3, 'question: must be an object with ask, as {"ask": "most-without-overlap"}'],
    [zoo, { ask: "busiest" }, "question.ask"],
    [zoo, { ask: "first" }, "question.ask: first asks of jobs, and the timeline shows bars"],
    [
      morning,
      { ask: "most-at-once" },
      "question.ask: most-at-once asks of a line of time, and the timeline shows jobs",
    ],
    [
      zoo,
      { ask: "wait", of: 0, at: "9:00" },
      "question.ask: wait asks of buses, and no row is a bus",
    ],
    [
      bus,
      { ask: "count-at", at: "8:00" },
      "question.ask: count-at counts bars, and no row holds any",
    ],
    [
      zoo,
      { ask: "slot-start" },
      "question.ask: slot-start places the slot, and the scene has none",
    ],
    [two, { ask: "wait", of: "Tram", at: "8:00" }, "question.of"],
    [
      { ...two, rows: [...two!.rows!, { label: "Shop", bars: [{ start: "8:00", end: "8:30" }] }] },
      { ask: "wait", of: "Shop", at: "8:00" },
      "question.of: Shop holds bars, not the departures of a bus",
    ],
    [
      bus,
      { ask: "next-together", after: "8:00" },
      "question.of: the scene has fewer than two buses",
    ],
    [
      two,
      { ask: "next-together", of: [0], after: "8:00" },
      "question.of: must be two buses or more",
    ],
    [two, { ask: "next-together", of: [0, 0], after: "8:00" }, "question.of: names a bus twice"],
    [
      two,
      { ask: "next-together", of: [0, 5], after: "8:00" },
      "question.of[1]: there is no rows[5]",
    ],
    [two, { ask: "next-together" }, "question.after: must be a time"],
    [two, { ask: "count-together", from: "8:00" }, "question.until: must be a time"],
    [two, { ask: "first-after", of: 0, at: 30 }, 'question.at: must be a clock time, as "9:30"'],
    [
      gallery[17],
      { ask: "count-at", at: "9:00" },
      "question.at: must be a whole number of h, 0 or more",
    ],
    [
      two,
      { ask: "count-departures", of: 0 },
      "question.until: the bus has no last departure; say until when to count",
    ],
    [dinner, { ask: "earliest-finish", of: "Nap" }, "question.of"],
    [
      morning,
      { ask: "shortest" },
      "question.ask: shortest needs how long each job takes, and the cards do not say",
    ],
    [undefined, { ask: "first" }, "scene: first reads a timeline, and the task has none"],
  ];
  for (const [scene, question, problem] of cases) {
    const problems = refused(scene, question);
    assert.ok(
      problems.some((p) => p.includes(problem)),
      `${problem}\n${problems.join("\n")}`,
    );
  }
});
