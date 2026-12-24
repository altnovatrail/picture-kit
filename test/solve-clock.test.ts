import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { clockSolver } from "../src/solve/clock.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { examples, pictures, turns } from "./uses.ts";

const gallery = examples("clock");
const choices = examples("choices");
type Offer = { options?: readonly unknown[]; choices?: readonly unknown[] };
const refused = (scene: unknown, question: unknown, givens?: unknown, offer?: Offer) => {
  try {
    prove("clock", scene, question, givens, offer);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const answer = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = prove("clock", scene, question, givens);
  return proof.proved ? proof.answer : proof;
};
const times = (...ts: string[]) => ts.map((text) => ({ text }));
const one = (time: string) => ({ kind: "clock", clocks: [{ time }] });
const faces = (...ts: string[]) => ({ kind: "choices", options: ts.map(one) });
/** offer is a task's picture options, one clock each. */
const offer = (...ts: string[]) => pictures(ts.map(one));

test("the topic's examples prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: faces("12:20", "4:30", "4:00", "8:00", "3:00"),
      question: { ask: "which-clock" },
      givens: { time: "4:00" },
      options: ["A", "B", "C", "D", "E"].map((letter) => ({ letter })),
      key: 2,
    },
    {
      scene: one("7:30"),
      question: { ask: "later-by" },
      givens: { hours: [1] },
      options: times("8:30", "9:30", "8:00", "7:30", "6:30"),
      key: 0,
    },
    {
      scene: {
        kind: "clock",
        clocks: [
          { time: "8:30", label: "A" },
          { time: "11:30", label: "B" },
        ],
      },
      question: { ask: "how-long", from: "A", to: "B" },
      options: [2, 3, 4, 8, 11].map((number) => ({ number })),
      key: 1,
    },
    {
      scene: one("10:00"),
      question: { ask: "later-by" },
      givens: { hours: [4] },
      ...offer("2:00", "6:00", "12:00", "1:00", "3:00"),
      key: 0,
    },
    {
      question: { ask: "which-clock" },
      givens: { time: "4:00" },
      ...offer("12:20", "4:30", "4:00", "8:00", "3:00"),
      key: 2,
    },
    {
      scene: one("5:30"),
      question: { ask: "later-by" },
      givens: { hours: [2, 1] },
      options: times("8:30", "9:30", "7:30", "8:00", "2:30"),
      key: 0,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "clock", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});

test("a clock reads round 12 hours, as H:MM from 1 to 12", () => {
  assert.deepEqual(prove("clock", gallery[0], { ask: "read-time" }), {
    proved: true,
    answer: { text: "3:00" },
    reads: ["clocks[0]"],
  });
  assert.deepEqual(answer(gallery[15], { ask: "read-time" }), { text: "4:30" });
  assert.deepEqual(answer(one("12:30"), { ask: "read-time" }), { text: "12:30" });
  assert.deepEqual(answer(one("0:00"), { ask: "read-time" }), { text: "12:00" });
  assert.deepEqual(answer(one("15:30"), { ask: "read-time" }), { text: "3:30" });
  assert.deepEqual(answer(gallery[14], { ask: "read-time", clock: 1 }), { text: "9:00" });
  assert.deepEqual(answer(gallery[12], { ask: "later-by" }, { hours: [2] }), { text: "9:20" });
  assert.deepEqual(answer(gallery[15], { ask: "earlier-by" }, { hours: [5] }), { text: "11:30" });
  assert.deepEqual(answer(one("1:00"), { ask: "earlier-by" }, { hours: [1] }), { text: "12:00" });
  assert.deepEqual(answer(one("11:00"), { ask: "later-by" }, { hours: [12] }), { text: "11:00" });
  const toEnd = prove(
    "clock",
    {
      kind: "clock",
      clocks: [
        { time: "8:00", label: "start" },
        { ask: true, label: "end" },
      ],
    },
    { ask: "later-by", clock: "start" },
    { hours: [3] },
  );
  assert.deepEqual(toEnd, {
    proved: true,
    answer: { text: "11:00" },
    reads: ["clocks[0]", "clocks[1]"],
  });
});

test("which clock shows a time: one option, by its letter", () => {
  assert.deepEqual(prove("clock", choices[15], { ask: "which-clock" }, { time: "7:00" }), {
    proved: true,
    answer: { letter: "C" },
    reads: ["options[0]", "options[1]", "options[2]", "options[3]", "options[4]"],
  });
  assert.deepEqual(answer(choices[10], { ask: "which-clock" }, { time: "16:15" }), { letter: "C" });
  const none = prove("clock", choices[15], { ask: "which-clock" }, { time: "2:00" });
  assert.deepEqual(none, {
    proved: false,
    candidates: [],
    why: "no option shows 2:00",
    reads: ["options[0]", "options[1]", "options[2]", "options[3]", "options[4]"],
  });
  const two = prove(
    "clock",
    faces("3:00", "15:00", "4:00"),
    { ask: "which-clock" },
    { time: "3:00" },
  );
  assert.deepEqual(!two.proved && two.candidates, [{ letter: "A" }, { letter: "B" }]);
  assert.match(!two.proved ? two.why : "", /2 options show 3:00/);
  assert.deepEqual(
    refused(
      { kind: "choices", options: [one("3:00"), gallery[14], "animal.cat", gallery[17]] },
      { ask: "which-clock" },
      { time: "3", at: 1 },
    ),
    [
      "givens.at: not a member of the givens of which-clock",
      'givens.time: must be a time "H:MM"',
      "options[1]: must be a clock scene of one clock",
      "options[2]: must be a clock scene of one clock",
      "options[3]: must be a clock scene of one clock",
    ],
  );
  assert.deepEqual(
    refused(
      { kind: "choices", options: [one("3:00"), { kind: "clock", clocks: [{ ask: true }] }] },
      { ask: "which-clock" },
    ),
    [
      'givens: must give the time, as {"time": "4:00"}',
      "options[1].clocks[0]: asks its time, and shows none",
    ],
  );
  assert.deepEqual(refused(gallery[0], { ask: "which-clock" }, { time: "3:00" }), [
    "scene.kind: which-clock reads a scene of choices, each option a clock",
  ]);
  assert.deepEqual(refused(choices[15], { ask: "read-time" }), [
    "scene.kind: read-time reads a scene of clocks",
  ]);
});

test("a time answered among clock pictures is the letter of the clock that shows it", () => {
  const later = prove(
    "clock",
    one("10:00"),
    { ask: "later-by" },
    { hours: [4] },
    offer("6:00", "2:00", "12:00"),
  );
  assert.deepEqual(later, { proved: true, answer: { letter: "B" }, reads: ["clocks[0]"] });
  const none = prove("clock", one("10:00"), { ask: "read-time" }, undefined, offer("6:00", "2:00"));
  assert.deepEqual(!none.proved && none.why, "no option shows 10:00");
  assert.deepEqual(
    prove("clock", undefined, { ask: "which-clock" }, { time: "2:00" }, offer("6:00", "2:00")),
    { proved: true, answer: { letter: "B" }, reads: [] },
  );
  assert.deepEqual(
    refused(
      one("10:00"),
      { ask: "later-by" },
      { hours: [4] },
      pictures([one("2:00"), gallery[14]]),
    ),
    ["choices[1]: must be a clock scene of one clock"],
  );
  assert.deepEqual(refused(gallery[14], { ask: "how-long" }, undefined, offer("6:00", "2:00")), [
    "choices: how-long answers with a number of hours, not a picture option",
  ]);
  assert.deepEqual(
    refused(choices[15], { ask: "which-clock" }, { time: "2:00" }, offer("6:00", "2:00")),
    ["choices: the scene of choices draws the clocks; offer them once"],
  );
  assert.deepEqual(refused(undefined, { ask: "which-clock" }, { time: "2:00" }), [
    "scene: which-clock reads clocks offered as options, a scene of choices or the task's picture options, and the task has none",
  ]);
  assert.deepEqual(
    refused(
      undefined,
      { ask: "which-clock" },
      { time: "2:00" },
      pictures([one("1:00"), gallery[2]]),
    ),
    ["choices[1]: must be a clock scene of one clock"],
  );
  assert.deepEqual(refused(undefined, { ask: "later-by" }, { hours: [1] }), [
    "scene: later-by reads a scene of clocks, and the task has none",
  ]);
  assert.equal(clockSolver.solve(undefined, { ask: "which-clock" }, {}).proved, false);
});

test("how long from one clock to a later one, in whole hours round 12", () => {
  assert.deepEqual(prove("clock", gallery[14], { ask: "how-long" }), {
    proved: true,
    answer: { number: 3 },
    reads: ["clocks[0]", "clocks[1]"],
  });
  const overTwelve = {
    kind: "clock",
    clocks: [
      { time: "10:30", label: "A" },
      { time: "1:30", label: "B" },
      { time: "4:00", label: "C" },
    ],
  };
  assert.deepEqual(answer(overTwelve, { ask: "how-long", from: "A", to: "B" }), { number: 3 });
  assert.deepEqual(answer(overTwelve, { ask: "how-long", from: 1, to: 0 }), { number: 9 });
  assert.deepEqual(refused(gallery[8], { ask: "how-long" }), [
    "question: the minutes of the two clocks differ, so no whole hours lie between",
  ]);
  assert.deepEqual(refused(overTwelve, { ask: "how-long", from: "A" }), [
    "question: name the clocks from and to, as the scene has more than two",
    "question.to: name the clock, as the scene shows 3",
  ]);
  assert.deepEqual(refused(overTwelve, { ask: "how-long", from: "A", to: "A" }), [
    "question.to: is the same clock as question.from",
    "question: the two clocks show the same time",
  ]);
  assert.deepEqual(refused(gallery[16], { ask: "how-long", from: "A", to: "D" }), [
    "question.to: clocks[3] asks its time, and shows none",
  ]);
});

test("the clock after a row that moves on by one step", () => {
  assert.deepEqual(prove("clock", gallery[1], { ask: "next-clock" }), {
    proved: true,
    answer: { text: "9:00" },
    reads: ["clocks[0]", "clocks[1]", "clocks[2]", "clocks[3]"],
  });
  assert.deepEqual(answer(gallery[16], { ask: "next-clock" }), { text: "5:00" });
  assert.deepEqual(answer(gallery[6], { ask: "next-clock" }), { text: "5:40" });
  const round = { kind: "clock", clocks: [{ time: "8:00" }, { time: "11:00" }] };
  assert.deepEqual(answer(round, { ask: "next-clock" }), { text: "2:00" });
  const uneven = prove("clock", gallery[11], { ask: "next-clock" });
  assert.equal(uneven.proved, false);
  assert.deepEqual(!uneven.proved && uneven.candidates, []);
  assert.deepEqual(
    refused({ kind: "clock", clocks: [{ ask: true }, { time: "1:00" }] }, { ask: "next-clock" }),
    [
      "clocks[0]: only the last clock of a row asks its time",
      "clocks: a row moves on by a step from two clocks or more",
    ],
  );
});

test("digits, mirrors and questions the scene does not fit are refused", () => {
  assert.deepEqual(refused(gallery[2], { ask: "read-time", clock: 0 }), [
    "clocks[0].digital: the digits read the clock for the learner",
    "clocks[1].digital: the digits read the clock for the learner",
    "clocks[2].digital: the digits read the clock for the learner",
  ]);
  assert.deepEqual(refused(gallery[18], { ask: "read-time" }), [
    "clocks[0].mirror: a clock in a mirror is a turn of a figure",
  ]);
  assert.deepEqual(refused(gallery[14], { ask: "read-time" }), [
    "question.clock: name the clock, as the scene shows 2",
  ]);
  assert.deepEqual(refused(gallery[16], { ask: "read-time", clock: "D" }), [
    "question.clock: clocks[3] asks its time, and shows none",
    "clocks[3]: asks a time that read-time does not answer",
  ]);
  assert.deepEqual(refused(gallery[0], { ask: "read-time" }, { hours: [1] }), [
    "givens.hours: not a member of the givens of this solver, which takes none",
  ]);
  assert.deepEqual(refused(gallery[0], { ask: "later-by" }), [
    'givens: must give hours, as {"hours": [2]}',
  ]);
  assert.deepEqual(refused(gallery[0], { ask: "earlier-by" }, { hours: [1, 2], time: "3:00" }), [
    "givens.time: not a member of the givens of earlier-by",
    "givens.hours: must hold at most 1",
  ]);
  assert.deepEqual(refused(gallery[0], { ask: "later-by" }, { hours: [0, 13, 1] }), [
    "givens.hours: must hold at most 2",
    "givens.hours[0]: must be from 1 to 12",
    "givens.hours[1]: must be from 1 to 12",
  ]);
  assert.deepEqual(
    refused(
      { kind: "clock", clocks: [{ time: "1:00" }, { ask: true }, { ask: true }] },
      { ask: "later-by" },
      { hours: [1] },
    ),
    ["clocks: more than one clock asks its time"],
  );
  assert.deepEqual(refused(gallery[0], { ask: "what-time" }), [
    "question.ask: must be one of read-time, which-clock, later-by, earlier-by, how-long, next-clock, time-after, time-before, duration, real-time",
  ]);
});

test("the facts are the clocks, or the options, and no scene proves nothing", () => {
  assert.deepEqual(clockSolver.facts(gallery[1] as never), [
    "clocks[0]",
    "clocks[1]",
    "clocks[2]",
    "clocks[3]",
  ]);
  assert.equal(clockSolver.facts(choices[15] as never).length, 5);
  assert.equal(clockSolver.solve(undefined, { ask: "read-time" }, {}).proved, false);
  assert.equal(clockSolver.questions.length, 10);
});

test("grade 2 moves a clock on or back by hours and minutes, and says how long", () => {
  const ab = (a: string, b: string) => ({
    kind: "clock",
    clocks: [
      { time: a, label: "A" },
      { time: b, label: "B" },
    ],
  });
  const steps = (...s: object[]) => ({ steps: s });
  assert.deepEqual(answer(one("9:45"), { ask: "time-after" }, steps({ minutes: 30 })), {
    text: "10:15",
  });
  assert.deepEqual(
    answer(one("11:40"), { ask: "time-after" }, steps({ hours: 1 }, { minutes: 25 })),
    { text: "1:05" },
  );
  assert.deepEqual(answer(one("1:10"), { ask: "time-before" }, steps({ hours: 2, minutes: 15 })), {
    text: "10:55",
  });
  const asking = { kind: "clock", clocks: [{ time: "3:20", label: "A" }, { ask: true }] };
  const after = prove("clock", asking, { ask: "time-after", clock: "A" }, steps({ minutes: 50 }));
  assert.deepEqual(after, {
    proved: true,
    answer: { text: "4:10" },
    reads: ["clocks[0]", "clocks[1]"],
  });
  assert.deepEqual(answer(ab("8:40", "9:25"), { ask: "duration" }), { text: "45 minutes" });
  assert.deepEqual(answer(ab("10:00", "11:00"), { ask: "duration" }), { text: "1 hour" });
  assert.deepEqual(answer(ab("11:30", "1:30"), { ask: "duration" }), { text: "2 hours" });
  assert.deepEqual(answer(ab("7:50", "9:15"), { ask: "duration", from: "A", to: "B" }), {
    text: "1 hour 25 minutes",
  });
  assert.deepEqual(answer(ab("7:50", "9:15"), { ask: "duration", in: "minutes" }), {
    number: 85,
  });
  assert.deepEqual(answer(ab("2:00", "4:05"), { ask: "duration" }), { text: "2 hours 5 minutes" });
  assert.deepEqual(answer(one("8:05"), { ask: "real-time" }, { fast: 10 }), { text: "7:55" });
  assert.deepEqual(answer(one("12:50"), { ask: "real-time" }, { slow: 15 }), { text: "1:05" });
  const task = {
    solver: "clock",
    scene: one("9:45"),
    question: { ask: "time-after" },
    givens: steps({ minutes: 30 }),
    options: times("10:15", "9:15", "10:45", "9:75", "12:45"),
    key: 0,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
  const pick = {
    solver: "clock",
    scene: one("8:05"),
    question: { ask: "real-time" },
    givens: { fast: 10 },
    ...offer("8:15", "7:55", "8:05", "7:05", "9:05"),
    key: 1,
  };
  for (const t of turns(pick)) assert.deepEqual(checkTask(t), []);
});

test("the questions of grade 2 refuse bad steps and the wrong clocks", () => {
  const ab = { kind: "clock", clocks: [{ time: "8:40" }, { time: "8:40" }] };
  assert.deepEqual(
    refused(
      one("9:45"),
      { ask: "time-before" },
      { steps: [{ minutes: 60 }, {}, 2, { hours: 13 }] },
    ),
    [
      "givens.steps: must hold at most 3",
      "givens.steps[0].minutes: must be from 0 to 59",
      "givens.steps[1]: a step moves the time on",
      'givens.steps[2]: must be a step, as {"hours": 1, "minutes": 15}',
      "givens.steps[3].hours: must be from 0 to 12",
    ],
  );
  assert.deepEqual(refused(one("9:45"), { ask: "time-after" }), [
    'givens: must give the steps, as {"steps": [{"hours": 1, "minutes": 15}]}',
  ]);
  assert.deepEqual(refused(undefined, { ask: "time-after" }, { steps: [{ hours: 1 }] }), [
    "scene: time-after reads a scene of clocks, and the task has none",
  ]);
  assert.deepEqual(refused(ab, { ask: "duration" }), [
    "question: the two clocks show the same time",
  ]);
  assert.deepEqual(
    refused(
      { kind: "clock", clocks: [{ time: "8:00" }, { time: "1:01" }] },
      {
        ask: "duration",
        in: "minutes",
      },
    ),
    ["question.in: 301 minutes is more than 300; answer in hours and minutes"],
  );
  assert.deepEqual(
    refused(
      { kind: "clock", clocks: [{ time: "8:00" }, { time: "9:00" }] },
      { ask: "duration", in: "hours" },
    ),
    ['question.in: must be "minutes", or left out for hours and minutes'],
  );
  assert.deepEqual(
    refused(
      { kind: "clock", clocks: [{ time: "8:00" }, { time: "9:00" }] },
      { ask: "duration" },
      undefined,
      offer("1:00", "2:00"),
    ),
    ["choices: duration answers how long it is, not by a picture option"],
  );
  assert.deepEqual(refused(one("9:45"), { ask: "real-time" }, { fast: 10, slow: 5 }), [
    "givens: give exactly one of fast and slow",
  ]);
  assert.deepEqual(refused(one("9:45"), { ask: "real-time" }, { fast: 60 }), [
    "givens.fast: must be from 1 to 59",
  ]);
  assert.deepEqual(refused(one("9:45"), { ask: "real-time" }), [
    'givens: must say whether the clock is fast or slow, as {"fast": 10}',
  ]);
  assert.deepEqual(
    refused(
      { kind: "clock", clocks: [{ time: "9:45" }, { ask: true }] },
      { ask: "real-time" },
      { slow: 5 },
    ),
    ["clocks[1]: real-time reads a clock that shows its time"],
  );
});

const pair = (a: string, b: string) => ({ kind: "clock", clocks: [{ time: a }, { time: b }] });

test("times move and last to the single minute", () => {
  const steps = { steps: [{ minutes: 9 }, { minutes: 12 }] };
  assert.deepEqual(answer(one("2:47"), { ask: "time-after" }, steps), { text: "3:08" });
  assert.deepEqual(
    answer(one("4:05"), { ask: "time-before" }, { steps: [{ minutes: 25 }, { minutes: 8 }] }),
    { text: "3:32" },
  );
  assert.deepEqual(
    answer(one("12:00"), { ask: "time-before" }, { steps: [{ hours: 12, minutes: 59 }] }),
    { text: "11:01" },
  );
  assert.deepEqual(answer(one("12:59"), { ask: "real-time" }, { slow: 1 }), { text: "1:00" });
  assert.deepEqual(answer(one("1:00"), { ask: "real-time" }, { fast: 59 }), { text: "12:01" });
  assert.deepEqual(answer(pair("10:48", "3:10"), { ask: "duration" }), {
    text: "4 hours 22 minutes",
  });
  assert.deepEqual(answer(pair("3:10", "3:09"), { ask: "duration" }), {
    text: "11 hours 59 minutes",
  });
  assert.deepEqual(answer(pair("9:40", "12:05"), { ask: "duration", in: "minutes" }), {
    number: 145,
  });
  assert.deepEqual(answer(pair("8:00", "1:00"), { ask: "duration", in: "minutes" }), {
    number: 300,
  });
});

test("a duration leaves out the stretches that do not count", () => {
  const walk = pair("10:48", "3:10");
  const stops = { without: [{ minutes: 20 }, { minutes: 35 }] };
  assert.deepEqual(prove("clock", walk, { ask: "duration" }, stops), {
    proved: true,
    answer: { text: "3 hours 27 minutes" },
    reads: ["clocks[0]", "clocks[1]"],
  });
  assert.deepEqual(answer(walk, { ask: "duration", in: "minutes" }, stops), { number: 207 });
  assert.deepEqual(answer(walk, { ask: "duration" }, {}), { text: "4 hours 22 minutes" });
  // The most is of what is left, not of the whole time: 5 hours 20 minutes less 20.
  assert.deepEqual(
    answer(
      pair("8:00", "1:20"),
      { ask: "duration", in: "minutes" },
      { without: [{ minutes: 20 }] },
    ),
    { number: 300 },
  );
  assert.deepEqual(
    answer(walk, { ask: "duration" }, { without: [{ hours: 4, minutes: 20 }, { minutes: 1 }] }),
    { text: "1 minute" },
  );
  assert.deepEqual(refused(walk, { ask: "duration" }, { without: [{ hours: 4, minutes: 22 }] }), [
    "givens.without: 4 hours 22 minutes do not count, and from one clock to the other it is only 4 hours 22 minutes",
  ]);
  assert.deepEqual(refused(walk, { ask: "duration" }, { without: [], steps: [] }), [
    "givens.steps: not a member of the givens of duration",
    "givens.without: must hold at least 1",
  ]);
  assert.deepEqual(
    refused(walk, { ask: "duration" }, { without: [{ hours: 12 }, { minutes: 0 }, 5, {}] }),
    [
      "givens.without: must hold at most 3",
      "givens.without[0].hours: must be from 0 to 11",
      "givens.without[1]: a stretch that does not count lasts more than 0 minutes",
      'givens.without[2]: must be a stretch, as {"hours": 1, "minutes": 15}',
      "givens.without[3]: a stretch that does not count lasts more than 0 minutes",
    ],
  );
  assert.deepEqual(refused(walk, { ask: "duration" }, 20), ["givens: must be an object"]);
  assert.deepEqual(refused(walk, { ask: "how-long" }, stops), [
    "givens.without: not a member of the givens of this solver, which takes none",
    "question: the minutes of the two clocks differ, so no whole hours lie between",
  ]);
  const task = {
    solver: "clock",
    scene: walk,
    question: { ask: "duration" },
    givens: stops,
    options: times(
      "3 hours 27 minutes",
      "4 hours 22 minutes",
      "3 hours 47 minutes",
      "4 hours 5 minutes",
      "3 hours 67 minutes",
    ),
    key: 0,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
});

test("every minute round the face agrees with walking it minute by minute", () => {
  // The hands walked on: after 59 comes the next hour, after 12 comes 1.
  const next = (time: string) => {
    const [h, m] = time.split(":").map(Number) as [number, number];
    if (m < 59) return `${h}:${String(m + 1).padStart(2, "0")}`;
    return `${h === 12 ? 1 : h + 1}:00`;
  };
  let time = "12:00";
  for (let k = 1; k < 720; k++) {
    const from = time;
    time = next(from);
    const by = { steps: [{ hours: Math.floor(k / 60), minutes: k % 60 }] };
    assert.deepEqual(answer(one("12:00"), { ask: "time-after" }, by), { text: time });
    assert.deepEqual(answer(one(time), { ask: "time-before" }, by), { text: "12:00" });
    assert.deepEqual(answer(one(from), { ask: "real-time" }, { slow: 1 }), { text: time });
    if (k <= 300)
      assert.deepEqual(answer(pair("12:00", time), { ask: "duration", in: "minutes" }), {
        number: k,
      });
  }
});
