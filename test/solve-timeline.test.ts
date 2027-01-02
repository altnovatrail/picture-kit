import assert from "node:assert/strict";
import { test } from "node:test";
import type { TimelineScene } from "../src/kinds/timeline.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { timelineSolver } from "../src/solve/timeline.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("timeline") as TimelineScene[];
const answer = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = prove("timeline", scene, question, givens);
  return proof.proved ? proof.answer : proof;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("timeline", scene, question, givens);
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
  [22, { ask: "most-at-once" }, { number: 2 }],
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

/** line is a row of departures on a clock's scale. */
const line = (first: string, every: number, more: object = {}, from = first, to = "14:00") => ({
  kind: "timeline",
  unit: "clock",
  from,
  to,
  step: every,
  rows: [{ label: "Bus", first, every, ...more }],
});
const meets = (at: unknown, of: unknown = 0) => ({ ask: "oncoming", of, at });

test("one meets those on the road already and those that leave while one is on it", () => {
  assert.deepEqual(answer(line("10:00", 20), meets("12:00"), { ride: 50 }), { number: 5 });
  const early = line("6:00", 15, {}, "6:00", "8:00");
  assert.deepEqual(answer(early, meets("6:10", "Bus"), { ride: 40, own: 90 }), { number: 7 });
  const noon = line("11:00", 12);
  assert.deepEqual(answer(noon, meets("12:00"), { ride: 20, own: 60 }), { number: 6 });
  // Who arrives as one leaves, or leaves as one arrives, is met in the station.
  const hourly = line("8:00", 60);
  assert.deepEqual(answer(hourly, meets("10:00"), { ride: 120 }), { number: 3 });
  assert.deepEqual(answer(hourly, meets("10:00"), { ride: 120, ends: true }), { number: 5 });
  // None leaves after the last one, nor before the first one.
  assert.deepEqual(answer(line("8:00", 60, { last: "10:00" }), meets("10:00"), { ride: 120 }), {
    number: 2,
  });
  assert.deepEqual(answer(hourly, meets("8:00"), { ride: 120 }), { number: 2 });
  const proof = prove("timeline", noon, meets("12:00"), { ride: 20, own: 60 });
  assert.deepEqual(unread(timelineSolver.facts(noon as TimelineScene), proof.reads), []);
  const task = {
    solver: "timeline",
    scene: noon,
    question: meets("12:00"),
    givens: { ride: 20, own: 60 },
    options: numbers(4, 5, 6, 7, 8),
    key: 2,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
});

test("those met agree with going along the road and looking where each is", () => {
  const wall = (minutes: number) =>
    `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
  for (const every of [10, 15, 30])
    for (const [ride, own] of [
      [45, 45],
      [30, 60],
      [20, 10],
    ] as const)
      for (const at of [360, 370, 390, 415, 480])
        for (const last of [420, 540]) {
          let [way, ends] = [0, 0];
          for (let leaves = 360; leaves <= last; leaves += every) {
            // Both on the road at the time t, one at t - at of own and it at 1 - (t - leaves) of ride.
            const t = (1 + at / own + leaves / ride) / (1 / own + 1 / ride);
            const gone = (t - at) / own;
            if (gone > 1e-9 && gone < 1 - 1e-9) way++;
            if (gone > -1e-9 && gone < 1 + 1e-9) ends++;
          }
          const scene = line("6:00", every, { last: wall(last) }, "6:00", "9:00");
          const what = `${every} ${ride} ${own} ${at} ${last}`;
          const g = { ride, own };
          assert.deepEqual(answer(scene, meets(wall(at)), g), { number: way }, what);
          assert.deepEqual(answer(scene, meets(wall(at)), { ...g, ends: true }), { number: ends });
        }
});

test("oncoming refuses what tells no ride, a row with no departures, and givens of another question", () => {
  const bus = line("10:00", 20);
  for (const [question, givens, problem] of [
    [
      meets("12:00"),
      undefined,
      /^givens: must give how long each is on the way, as \{"ride": 50\}/,
    ],
    [meets("12:00"), { own: 50 }, /^givens\.ride: must be a whole number/],
    [meets("12:00"), { ride: 50, own: 0 }, /^givens\.own: must be from 1 to 10000/],
    [meets("12:00"), { ride: 50, ends: false }, /^givens\.ends: must be true, or left out/],
    [
      meets("12:00"),
      { ride: 50, back: 5 },
      /^givens\.back: not a member of the givens of oncoming/,
    ],
    [meets(12), { ride: 50 }, /^question\.at: /],
    [meets("12:00", 1), { ride: 50 }, /^question\.of: /],
    [
      { ask: "wait", of: 0, at: "12:05" },
      { ride: 50 },
      /^givens\.ride: not a member .* takes none/,
    ],
  ] as const)
    assert.match(refused(bus, question, givens).join("\n"), problem, JSON.stringify(givens));
  assert.notDeepEqual(refused(gallery[0], meets(1), { ride: 5 }), []);
});

/** Jobs A, B… with arrows between them. */
const jobs = (labels: string, arrows: string[]) => ({
  kind: "timeline",
  style: "jobs",
  jobs: [...labels].map((label) => ({ label })),
  ...(arrows.length > 0 ? { arrows: arrows.map(([from, to]) => ({ from, to })) } : {}),
});

test("places-of counts the places a job can stand at in the orders that keep the arrows", () => {
  const scene = jobs("ABCDEF", ["AC", "BC", "CE", "DE"]);
  const places = (of: number | string) => answer(scene, { ask: "places-of", of });
  assert.deepEqual(places("D"), { number: 5 });
  assert.deepEqual(places("F"), { number: 6 });
  assert.deepEqual(places("E"), { number: 2 });
  assert.deepEqual(places(2), { number: 3 });
  const proof = prove("timeline", scene, { ask: "places-of", of: "D" });
  assert.deepEqual(unread(timelineSolver.facts(scene as TimelineScene), proof.reads), []);
  assert.deepEqual(answer(jobs("AB", []), { ask: "places-of", of: "A" }), { number: 2 });
  assert.deepEqual(answer(jobs("ABC", ["AB", "BC"]), { ask: "places-of", of: "B" }), {
    number: 1,
  });
  // The most jobs, none waiting for another.
  assert.deepEqual(answer(jobs("ABCDEFGH", []), { ask: "places-of", of: "H" }), { number: 8 });
  const task = {
    solver: "timeline",
    scene,
    question: { ask: "places-of", of: "D" },
    options: numbers(2, 3, 4, 5, 6),
    key: 3,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
});

test("places-of is all the places but one for each job that must come before or after", () => {
  let seed = 9;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let k = 0; k < 40; k++) {
    const labels = "ABCDEF".slice(0, 2 + Math.floor(next() * 5));
    const all = [...labels].flatMap((a, i) => [...labels.slice(i + 1)].map((b) => a + b));
    const arrows = all.filter(() => next() < 0.25);
    const leads = (from: string, to: string): boolean =>
      arrows.some((w) => w[0] === from && (w[1] === to || leads(w[1]!, to)));
    for (const of of labels) {
      const tied = [...labels].filter((x) => leads(x, of) || leads(of, x)).length;
      assert.deepEqual(
        answer(jobs(labels, arrows), { ask: "places-of", of }),
        { number: labels.length - tied },
        `${of} in ${arrows.join()}`,
      );
    }
  }
});

test("places-of refuses a job that is not there, a timeline of bars and givens", () => {
  const scene = jobs("ABC", ["AB"]);
  assert.match(refused(scene, { ask: "places-of", of: "Z" }).join("\n"), /^question\.of: /);
  assert.match(refused(scene, { ask: "places-of" }).join("\n"), /^question\.of: /);
  assert.deepEqual(refused(gallery[0], { ask: "places-of", of: "A" }), [
    "question.ask: places-of asks of jobs, and the timeline shows bars",
  ]);
  assert.match(
    refused(scene, { ask: "places-of", of: "A" }, { ride: 5 }).join("\n"),
    /^givens\.ride: not a member/,
  );
});
