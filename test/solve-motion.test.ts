import assert from "node:assert/strict";
import { test } from "node:test";
import type { MotionScene } from "../src/kinds/motion.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { motionSolver } from "../src/solve/motion.ts";
import { unread } from "../src/solve/proof.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("motion") as MotionScene[];
const answer = (scene: unknown, question: unknown) => {
  const proof = prove("motion", scene, question);
  return proof.proved ? proof.answer : proof;
};
const why = (scene: unknown, question: unknown) => {
  const proof = prove("motion", scene, question);
  assert.ok(!proof.proved, JSON.stringify(question));
  return proof.why;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("motion", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail(`${JSON.stringify(question)} was not refused`);
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const texts = (...ts: string[]) => ts.map((text) => ({ text }));

function variant(base: unknown, change: (s: MotionScene) => void): MotionScene {
  const s = structuredClone(base) as MotionScene;
  change(s);
  return s;
}

/** The question each scene of the gallery is drawn for, and its answer. */
const asked: [number, unknown, unknown, unknown?][] = [
  [0, { ask: "meet-time", of: [0, 1] }, { number: 1 }],
  [1, { ask: "arrive-time", of: 0, to: "B" }, { number: 12 }],
  [2, { ask: "apart-at", of: ["Mia", "Leo"], at: 3 }, { number: 27 }],
  [3, { ask: "meet-time", of: [0, 1], in: "clock" }, { text: "10:30" }],
  [4, { ask: "distance", from: "A", to: "B" }, { number: 120 }],
  [5, { ask: "round-trip", of: 0, to: "B" }, { number: 5 }],
  [6, { ask: "meet-time", of: ["Tom", "Ann"] }, { number: 50 }],
  [7, { ask: "meet-place", of: [0, 1], from: "A" }, { number: 120 }],
  [8, { ask: "speed", of: 0 }, { number: 50 }],
  [9, { ask: "first-to", to: "B" }, { thing: "animal.turtle" }],
  [10, { ask: "meet-time", of: [0, 1] }, { number: 150 }],
  [11, { ask: "meet-time", of: [0, 1] }, { number: 2.5 }],
  [12, { ask: "current" }, { number: 2 }],
  [13, { ask: "all-meet" }, { number: 120 }],
  [14, { ask: "length" }, { number: 400 }],
  [15, { ask: "count-meetings", of: ["Max", "Zoe"], until: 200 }, { number: 5 }],
  [16, { ask: "meet-time", of: ["Kim", "Sam"], in: "clock" }, { text: "8:06" }],
  [17, { ask: "start", of: 1, in: "clock" }, { text: "10:30" }],
  [18, { ask: "all-meet" }, { number: 4 }],
  [19, { ask: "count-meetings", of: [0, 1], until: 1 }, { number: 3 }],
  [20, { ask: "apart-at", of: ["Bea", "Pip"], at: 6 }, { number: 54 }],
  [21, { ask: "meet-time", of: ["Ben", "Ana"] }, { number: 10 }],
  [22, { ask: "meet-time", of: ["Mia", "Leo"] }, { number: 10 }],
  [23, { ask: "meet-time", of: ["Dot", "Pip"] }, { number: 9 }],
  [24, { ask: "pass-time", of: 0, over: ["A", "B"] }, { number: 30 }],
  [25, { ask: "pass-time", of: "Tom", by: "Max" }, { number: 9 }],
  [26, { ask: "pass-time", of: 0, past: "A" }, { number: 12 }],
  [27, { ask: "pass-time", of: "Sam", by: "Kim" }, { number: 18 }],
  [28, { ask: "meet-time", of: [0, 1] }, { number: 15 }],
  [29, { ask: "meet-time", of: [0, 1], in: "clock" }, { text: "12:00" }],
  [30, { ask: "meet-time", of: [0, 1], meeting: 2 }, { number: 9 }],
  [31, { ask: "meet-place", of: [0, 1], from: "A" }, { number: 8 }],
  [32, { ask: "hills", want: "length" }, { number: 16 }, { up: 3, down: 6, both: 8 }],
  [33, { ask: "lost-thing", want: "when" }, { text: "10:24" }, { lost: "10:00", turn: "10:12" }],
  [34, { ask: "ring-pair", want: "same" }, { number: 6 }, { fast: 4, slow: 12 }],
  [35, { ask: "usual-day", want: "walk" }, { number: 25 }, { late: 30, early: 0, home: -20 }],
];

test("every scene of the gallery proves the answer of its question, reading every fact", () => {
  assert.equal(asked.length, gallery.length);
  for (const [i, question, value, givens] of asked) {
    const proof = prove("motion", gallery[i], question, givens);
    assert.deepEqual(proof.proved && proof.answer, value, `scene ${i}`);
    assert.deepEqual(unread(motionSolver.facts(gallery[i]!), proof.reads), [], `scene ${i}`);
  }
});

test("full tasks of five options prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: gallery[0],
      question: { ask: "meet-time", of: [0, 1] },
      options: numbers(0.5, 1, 1.5, 2, 2.4),
      key: 1,
    },
    {
      scene: gallery[3],
      question: { ask: "meet-time", of: [0, 1], in: "clock" },
      options: texts("10:00", "10:30", "11:00", "11:30", "12:00"),
      key: 1,
    },
    {
      scene: gallery[6],
      question: { ask: "meet-time", of: ["Tom", "Ann"] },
      options: numbers(25, 40, 50, 80, 100),
      key: 2,
    },
    {
      scene: gallery[13],
      question: { ask: "all-meet" },
      options: numbers(20, 40, 60, 120, 240),
      key: 3,
    },
    {
      scene: gallery[9],
      question: { ask: "first-to", to: "B" },
      options: [
        { thing: "animal.rabbit" },
        { thing: "animal.turtle" },
        { thing: "animal.snail" },
        { thing: "animal.horse" },
        { undecided: true },
      ],
      key: 1,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "motion", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});

test("meetings, distances and times come out exact, in the unit asked", () => {
  const [
    road,
    ,
    walkers,
    catchUp,
    ,
    ship,
    ring,
    ,
    ,
    race,
    lapping,
    ,
    ,
    ,
    ,
    ,
    ring6,
    ,
    three,
    horse,
  ] = gallery;
  assert.deepEqual(answer(road, { ask: "meet-time", of: [0, 1], in: "min" }), { number: 60 });
  assert.deepEqual(answer(road, { ask: "meet-place", of: [1, 0], from: "B", in: "m" }), {
    number: 70000,
  });
  assert.deepEqual(answer(road, { ask: "where-at", of: 0, at: 2, from: "B" }), { number: 20 });
  assert.deepEqual(answer(road, { ask: "arrive-time", of: 0, to: "A" }), { text: "never" });
  assert.deepEqual(answer(road, { ask: "round-trip", of: 0, to: "B", in: "min" }), { number: 288 });
  assert.deepEqual(answer(road, { ask: "distance", from: "B", to: "A", in: "m" }), {
    number: 120000,
  });
  assert.deepEqual(answer(walkers, { ask: "meet-time", of: [0, 1] }), { text: "never" });
  assert.deepEqual(answer(walkers, { ask: "apart-at", of: [0, 1], at: 6 }), { number: 45 });
  assert.deepEqual(answer(catchUp, { ask: "meet-place", of: [0, 1], from: "A" }), { number: 18 });
  assert.deepEqual(answer(catchUp, { ask: "apart-at", of: [0, 1], at: "10:00" }), { number: 12 });
  assert.deepEqual(answer(ship, { ask: "round-trip", of: 0, to: "B", in: "min" }), { number: 300 });
  assert.deepEqual(answer(ring, { ask: "meet-place", of: [0, 1], from: "S" }), { number: 150 });
  assert.deepEqual(answer(ring, { ask: "where-at", of: "Tom", at: 20, from: "S" }), {
    number: 100,
  });
  assert.deepEqual(answer(ring, { ask: "arrive-time", of: "Tom", to: "S" }), { number: 80 });
  assert.deepEqual(answer(ring, { ask: "count-meetings", of: [0, 1], until: 100 }), { number: 2 });
  assert.deepEqual(answer(race, { ask: "arrive-time", of: 1, to: "B", in: "clock" }), {
    text: "12:15",
  });
  assert.deepEqual(answer(race, { ask: "meet-time", of: [0, 1], in: "clock" }), { text: "12:15" });
  assert.deepEqual(answer(lapping, { ask: "ahead-at", at: 100 }), { thing: "transport.bicycle" });
  assert.deepEqual(answer(lapping, { ask: "laps-at", of: 0, at: 100 }), { number: 2 });
  assert.deepEqual(answer(ring6, { ask: "distance", from: "A", to: "C", in: "m" }), {
    number: 4000,
  });
  assert.deepEqual(answer(ring6, { ask: "distance", from: "C", to: "A" }), { number: 2 });
  assert.deepEqual(answer(ring6, { ask: "meet-place", of: [0, 1], from: "A", in: "m" }), {
    number: 1500,
  });
  assert.deepEqual(answer(three, { ask: "ahead-at", at: 2 }), { thing: "transport.bus" });
  assert.deepEqual(answer(three, { ask: "first-to", to: "D" }), { thing: "transport.car" });
  assert.deepEqual(answer(horse, { ask: "laps-at", of: 0, at: 1 }), { number: 3 });
});

test("the value with a question mark is worked out from the marks, the spans and a lap", () => {
  const river = {
    kind: "motion",
    track: "river",
    current: { speed: 2, way: "right" },
    places: [
      { at: 0, label: "A" },
      { at: 30, label: "B" },
    ],
    spans: [{ from: "A", to: "B" }],
    movers: [{ thing: "transport.sailboat", from: "B", way: "left", speed: 12 }],
    marks: [{ mover: 0, at: "A" }],
  };
  assert.deepEqual(answer({ ...river, ask: "movers[0].speed" }, { ask: "speed", of: 0 }), {
    number: 12,
  });
  assert.deepEqual(answer({ ...river, ask: "current" }, { ask: "current" }), { number: 2 });
  assert.deepEqual(answer({ ...river, ask: "marks[0]" }, { ask: "arrive-time", of: 0, to: "A" }), {
    number: 3,
  });
  const down = variant(gallery[5], (s) => {
    s.marks = [{ mover: 0, at: "B" }];
    s.ask = "movers[0].speed";
  });
  assert.deepEqual(answer(down, { ask: "speed", of: 0 }), { number: 10 });
  const span = variant(gallery[4], (s) => (s.clock = "9:00"));
  assert.deepEqual(answer(span, { ask: "distance", from: "B", to: "A" }), { number: 120 });
  const late = variant(gallery[17], (s) => delete s.clock);
  assert.deepEqual(answer(late, { ask: "start", of: 1, in: "min" }), { number: 90 });
  const lap = variant(gallery[14], (s) => (s.marks = [{ mover: 0, at: "S" }]));
  assert.deepEqual(answer(lap, { ask: "length" }), { number: 400 });
  const spans = variant(gallery[14], (s) => {
    s.spans = [
      { from: "S", to: "M" },
      { from: "M", to: "S" },
    ];
    delete s.marks;
  });
  assert.deepEqual(answer(spans, { ask: "length" }), { number: 400 });
  assert.equal(
    why(
      variant(spans, (s) => s.spans!.pop()),
      { ask: "length" },
    ),
    "the picture does not tell how long the ring is",
  );
  assert.equal(
    why(
      variant(gallery[8], (s) => delete s.marks),
      { ask: "speed", of: 0 },
    ),
    "the picture does not tell the speed of the car: no mark of it ties to its place",
  );
  assert.equal(
    why(
      variant(gallery[12], (s) => delete s.marks),
      { ask: "current" },
    ),
    "the picture does not tell the current: no mark of it ties to its place",
  );
});

test("an answer the picture cannot settle has no proof, and says why", () => {
  const slow = variant(gallery[0], (s) => (s.movers[1]!.speed = 40));
  assert.equal(
    why(slow, { ask: "meet-time", of: [0, 1] }),
    "the answer is 4/3 h, which no decimal writes; ask it in another unit",
  );
  assert.deepEqual(answer(slow, { ask: "meet-time", of: [0, 1], in: "min" }), { number: 80 });
  const odd = variant(gallery[3], (s) => (s.movers[1]!.speed = 19));
  assert.match(why(odd, { ask: "meet-time", of: [0, 1], in: "clock" }), /not a whole minute/);
  const tie = variant(gallery[9], (s) => (s.movers[1]!.start = 2.5));
  const level = prove("motion", tie, { ask: "first-to", to: "B" });
  assert.ok(!level.proved);
  assert.equal(level.why, "the turtle and the rabbit get to B together");
  assert.deepEqual(level.candidates, [{ thing: "animal.turtle" }, { thing: "animal.rabbit" }]);
  assert.equal(why(gallery[2], { ask: "first-to", to: "T" }), "no mover gets to T");
  assert.match(why(gallery[18], { ask: "ahead-at", at: 5 }), /are furthest along together/);
  const apart = variant(gallery[18], (s) => {
    s.movers[2]!.from = "D";
    s.movers[2]!.way = "left";
  });
  assert.deepEqual(answer(apart, { ask: "all-meet" }), { text: "never" });
  const bare = variant(gallery[0], (s) => delete s.spans);
  assert.equal(
    why(bare, { ask: "meet-time", of: [0, 1] }),
    "the picture does not tell how far B is from A",
  );
  assert.equal(
    why(bare, { ask: "distance", from: "A", to: "B" }),
    "the picture does not tell how far A is from B",
  );
  const weak = {
    kind: "motion",
    track: "river",
    current: { speed: 3, way: "right" },
    places: [
      { at: 0, label: "A" },
      { at: 30, label: "B" },
    ],
    spans: [{ from: "A", to: "B" }],
    movers: [{ thing: "transport.ship", from: "A", way: "right", speed: 2 }],
  };
  assert.equal(
    why(weak, { ask: "round-trip", of: 0, to: "B" }),
    "the ship cannot come back against the current",
  );
  const spin = {
    kind: "motion",
    track: "ring",
    unit: "m",
    per: "s",
    length: 2,
    places: [{ at: 0, label: "S" }],
    movers: [
      { thing: "animal.dog", from: "S", way: "clockwise", speed: 999 },
      { thing: "animal.cat", from: "S", way: "anticlockwise", speed: 999 },
    ],
  };
  assert.equal(
    why(spin, { ask: "count-meetings", of: [0, 1], until: 999 }),
    "they meet more than 10000 times, and the count stops there",
  );
  const never = variant(gallery[13], (s) => {
    s.places.push({ at: 60, label: "M" });
    s.spans = [{ from: "S", to: "M" }];
    s.movers[2] = { thing: "animal.rabbit", from: "M", way: "clockwise", speed: 6 };
  });
  assert.match(why(never, { ask: "all-meet" }), /do not all meet within the first 10000 meetings/);
  assert.equal(motionSolver.solve(undefined, { ask: "length" }, {}).proved, false);
});

test("a question that does not fit the scene is refused, with what to ask instead", () => {
  const [road, , , catchUp, , ship, ring, , speed] = gallery;
  const cases: [unknown, unknown, string][] = [
    [road, 3, 'question: must be an object with ask, as {"ask": "meet-time"}'],
    [road, { ask: "speed-of" }, "question.ask"],
    [road, { ask: "length", of: 0 }, "question.of"],
    [
      road,
      { ask: "meet-time", of: [0, 1], in: "days" },
      "question.in: must be one of h, min, s, clock",
    ],
    [road, { ask: "meet-time", of: [0, 1], in: "clock" }, "question.in: the scene has no clock"],
    [
      road,
      { ask: "round-trip", of: 0, to: "B", in: "clock" },
      "question.in: must be one of h, min, s",
    ],
    [road, { ask: "apart-at", of: [0, 1], at: 1, in: "h" }, "question.in: must be one of km, m"],
    [road, { ask: "meet-time", of: 0 }, "question.of: must be two movers"],
    [road, { ask: "meet-time", of: [1, 1] }, "question.of: must be two movers, not one twice"],
    [road, { ask: "arrive-time", of: 4, to: "B" }, "question.of: there is no movers[4]"],
    [road, { ask: "arrive-time", of: 0, to: "Z" }, "question.to"],
    [
      road,
      { ask: "apart-at", of: [0, 1], at: -1 },
      "question.at: must be a time of h after the start",
    ],
    [
      road,
      { ask: "apart-at", of: [0, 1], at: "10:00" },
      "question.at: must be a number of h after the start",
    ],
    [
      catchUp,
      { ask: "apart-at", of: [0, 1], at: "8:00" },
      "question.at: must be a clock time from 9:00 on",
    ],
    [
      catchUp,
      { ask: "apart-at", of: [0, 1], at: "25:00" },
      "question.at: must be a clock time from 9:00 on",
    ],
    [
      road,
      { ask: "count-meetings", of: [0, 1], until: 0 },
      "question.until: must be after the start",
    ],
    [road, { ask: "laps-at", of: 0, at: 1 }, "question.ask: laps-at counts the laps of a ring"],
    [
      ring,
      { ask: "round-trip", of: 0, to: "S" },
      "question.ask: round-trip goes along a road or a river and back",
    ],
    [
      road,
      { ask: "all-meet" },
      "question.ask: all-meet needs three movers or more; ask meet-time of two",
    ],
    [gallery[1], { ask: "first-to", to: "B" }, "question.ask: first-to needs two movers or more"],
    [road, { ask: "ahead-at", at: 1 }, "question.ask: ahead-at needs every mover going one way"],
    [
      variant(ring, (s) => {
        s.places.push({ at: 200, label: "M" });
        s.movers[1]!.from = "M";
        s.movers[1]!.way = "clockwise";
      }),
      { ask: "ahead-at", at: 1 },
      "question.ask: ahead-at on a ring needs every mover setting off from one place",
    ],
    [
      ship,
      { ask: "round-trip", of: 0, to: "A" },
      "question.to: A is not ahead of the ship; name a place it goes to",
    ],
    [road, { ask: "distance", from: "A", to: "A" }, "question.to: must be another place than from"],
    [
      speed,
      { ask: "meet-time", of: [0, 1] },
      'question.ask: the picture shows "?" for the speed of the car; ask speed of it',
    ],
    [
      speed,
      { ask: "speed", of: 1 },
      'question.ask: the picture shows "?" for the speed of the car; ask speed of it',
    ],
    [
      road,
      { ask: "speed", of: 0 },
      'question.ask: speed asks what the picture shows as "?", and it shows no "?" there',
    ],
    [road, { ask: "current" }, "question.ask: only a river has a current"],
    [
      gallery[1],
      { ask: "arrive-time", of: 0, to: "A" },
      'the picture shows "?" for when the snail gets to B',
    ],
    [
      gallery[4],
      { ask: "arrive-time", of: 0, to: "B" },
      'the picture shows "?" for the distance from A to B',
    ],
    [gallery[17], { ask: "start", of: 0 }, 'the picture shows "?" for when the car sets off'],
    [gallery[14], { ask: "current" }, 'the picture shows "?" for the length round'],
    [gallery[12], { ask: "length" }, 'the picture shows "?" for the current'],
    [
      undefined,
      { ask: "meet-time", of: [0, 1] },
      "scene: meet-time reads a scene of motion, and the task has none",
    ],
  ];
  for (const [scene, question, problem] of cases) {
    const problems = refused(scene, question);
    assert.ok(
      problems.some((p) => p.includes(problem)),
      `${problem}\n${problems.join("\n")}`,
    );
  }
  assert.ok(
    refused(road, { ask: "meet-time", of: [0, 1] }, { x: 1 }).some((p) => p.startsWith("givens")),
  );
  // A span with "?" on a ring is answered only clockwise from its first place.
  const arc = variant(gallery[16], (s) => {
    s.spans!.push({ from: "C", to: "A" });
    s.ask = "spans[0]";
  });
  assert.ok(refused(arc, { ask: "distance", from: "B", to: "A" }).length > 0);
  assert.deepEqual(answer(arc, { ask: "distance", from: "A", to: "B" }), { number: 2 });
});

test("a mover goes on past an open end, and stops at a closed one", () => {
  const chase = gallery[21]!;
  const far = { ask: "where-at", of: "Ana", at: 100, from: "B" };
  assert.deepEqual(answer(chase, far), { number: 4200 });
  assert.deepEqual(answer(chase, { ask: "meet-place", of: ["Ben", "Ana"], from: "B" }), {
    number: 600,
  });
  // Ben alone goes right to A: on a closed road he stands there, on an open one he runs on.
  const alone = variant(chase, (s) => s.movers.splice(0, 1));
  const at10 = { ask: "where-at", of: "Ben", at: 10, from: "B" };
  assert.deepEqual(answer(alone, at10), { number: 600 });
  assert.deepEqual(
    answer(
      variant(alone, (s) => delete s.open),
      at10,
    ),
    { number: 200 },
  );
  assert.deepEqual(
    answer(
      variant(alone, (s) => (s.open = "left")),
      at10,
    ),
    { number: 200 },
  );
  // rate changes no answer.
  const short = variant(chase, (s) => delete s.rate);
  assert.deepEqual(answer(short, { ask: "meet-time", of: ["Ben", "Ana"] }), { number: 10 });
  const both = gallery[20]!;
  assert.deepEqual(answer(both, { ask: "meet-time", of: [0, 1] }), { text: "never" });
  assert.deepEqual(motionSolver.facts(both), [
    "movers[0].from",
    "movers[0].way",
    "movers[0].speed",
    "movers[1].from",
    "movers[1].way",
    "movers[1].speed",
    "open",
  ]);
  // Every chase on an open road against the same one minute by minute.
  for (let gap = 10; gap <= 60; gap += 10)
    for (let slow = 2; slow <= 9; slow++)
      for (let quick = 2; quick <= 9; quick++) {
        const scene = variant(chase, (s) => {
          s.places[1]!.at = gap;
          s.movers[0]!.speed = slow;
          s.movers[1]!.speed = quick;
        });
        let minute = 0;
        while (minute < 100 && quick * minute < gap + slow * minute) minute++;
        if (minute === 100)
          assert.deepEqual(answer(scene, { ask: "meet-time", of: [0, 1] }), { text: "never" });
        else if (quick * minute === gap + slow * minute)
          assert.deepEqual(answer(scene, { ask: "meet-time", of: [0, 1] }), { number: minute });
      }
});

// --- trains ------------------------------------------------------------------------------------

const bridge = gallery[24]!;
const trains = gallery[25]!;
/** passed asks a question of a scene with the givens of pass-length. */
const passed = (scene: unknown, question: unknown, time: number) =>
  prove("motion", scene, question, { time });

test("a train takes its own length more than a bridge, less inside it, and its length past a post", () => {
  const over = { ask: "pass-time", of: 0, over: ["A", "B"] };
  assert.deepEqual(answer(bridge, over), { number: 30 });
  assert.deepEqual(answer(bridge, { ...over, over: ["B", 0] }), { number: 30 });
  assert.deepEqual(answer(bridge, { ...over, in: "min" }), { number: 0.5 });
  assert.deepEqual(answer(bridge, { ...over, whole: "inside" }), { number: 14 });
  for (const post of ["A", "B"])
    assert.deepEqual(answer(bridge, { ask: "pass-time", of: 0, past: post }), { number: 8 });
  // A road closed past the bridge holds a train that stops inside it, and one that has got past.
  const closed = variant(bridge, (s) => {
    s.open = "left";
  });
  assert.deepEqual(answer(closed, { ...over, whole: "inside" }), { number: 14 });
  assert.deepEqual(refused(closed, over), [
    "open: the road ends before the locomotive is past; a road open right runs on",
  ]);
  const enough = variant(closed, (s) => s.places.push({ at: 600, label: "C" }));
  assert.deepEqual(answer(enough, over), { number: 30 });
  const short = variant(closed, (s) => s.places.push({ at: 599, label: "C" }));
  assert.equal(refused(short, over).length, 1);
  // The spans tell how long the bridge is, one after another too.
  const halves = variant(enough, (s) => {
    s.places.splice(1, 0, { at: 200, label: "M" });
    s.spans = [
      { from: "A", to: "M" },
      { from: "M", to: "B" },
    ];
  });
  assert.deepEqual(answer(halves, over), { number: 30 });
  const untold = variant(bridge, (s) => delete s.spans);
  assert.match(why(untold, over), /does not tell how far A is from B/);
  const same = variant(bridge, (s) => {
    s.movers[0]!.length = 440;
  });
  assert.match(why(same, { ...over, whole: "inside" }), /is not shorter than what it passes/);
  const third = variant(bridge, (s) => {
    s.movers[0]!.speed = 7;
  });
  assert.match(why(third, over), /the answer is 600\/7 s, which no decimal writes/);
});

test("two trains pass by both their lengths, a point by none, and the faster overtakes the slower", () => {
  const by = { ask: "pass-time", of: "Tom", by: "Max" };
  assert.deepEqual(answer(trains, by), { number: 9 });
  assert.deepEqual(answer(trains, { ...by, of: 1, by: 0 }), { number: 9 });
  const point = variant(trains, (s) => {
    s.movers[1] = { thing: "person.girl", label: "Max", from: "B", way: "left", speed: 1 };
  });
  assert.deepEqual(answer(point, by), { number: 10 });
  const along = variant(trains, (s) => {
    s.movers[0]!.speed = 30;
    s.movers[1]!.speed = 20;
    s.movers[1]!.way = "right";
  });
  assert.deepEqual(answer(along, by), { number: 36 });
  // Its front at the other's last carriage has just reached it; a metre further on it has not to.
  const touching = variant(along, (s) => {
    s.movers[1]!.length = 400;
  });
  assert.deepEqual(answer(touching, by), { number: 56 });
  const beside = variant(along, (s) => {
    s.movers[1]!.length = 401;
  });
  assert.match(refused(beside, by)[0]!, /the front of Tom is beside Max already/);
  assert.match(refused(along, { ...by, of: 1, by: 0 })[0]!, /Tom is behind Max/);
  const slow = variant(along, (s) => {
    s.movers[0]!.speed = 20;
  });
  assert.match(refused(slow, by)[0]!, /goes the same way as Max and no faster/);
  const apart = variant(trains, (s) => {
    s.movers[0]!.way = "left";
    s.movers[1]!.way = "right";
  });
  assert.match(refused(apart, by)[0]!, /Max is behind Tom, which never comes to it/);
  // They have passed after 760 / 40 = 19 seconds, in which Max has gone 665 m.
  const closed = variant(trains, (s) => {
    s.places = [
      { at: 0, label: "Z" },
      { at: 265, label: "A" },
      { at: 665, label: "B" },
      { at: 865, label: "Y" },
    ];
    s.movers[0]!.speed = 5;
    s.movers[1]!.speed = 35;
    delete s.open;
  });
  assert.deepEqual(answer(closed, by), { number: 9 });
  closed.places[0]!.at = 1;
  assert.deepEqual(refused(closed, by), [
    "open: the road ends before they are past each other; a road open left runs on",
  ]);
});

test("the pass of two trains is as long as a walk in small steps finds it", () => {
  for (const [la, lb, va, vb, same] of [
    [3, 5, 2, 1, true],
    [4, 1, 3, 1, true],
    [2, 6, 1, 3, false],
    [5, 5, 4, 1, false],
  ] as const) {
    const scene = variant(trains, (s) => {
      s.places[1]!.at = 20;
      Object.assign(s.movers[0]!, { length: la, speed: va });
      Object.assign(s.movers[1]!, { length: lb, speed: vb, way: same ? "right" : "left" });
    });
    // Steps of 1/40 s: the times and places here are whole numbers of them.
    let steps = 0;
    for (let t = 0; t <= 40 * 40; t++) {
      const front = (va * t) / 40;
      const other = 20 + ((same ? vb : -vb) * t) / 40;
      const [low, high] = same ? [other - lb, other] : [other, other + lb];
      if (front > low && front - la < high) steps++;
    }
    const got = answer(scene, { ask: "pass-time", of: 0, by: 1 }) as { number: number };
    assert.ok(Math.abs(got.number - steps / 40) < 2 / 40, `${la} ${lb}: ${got.number}`);
  }
});

test("the length of a train or of a bridge comes from the time and the other length", () => {
  const long = variant(bridge, (s) => {
    s.places[1]!.at = 350;
    Object.assign(s.movers[0]!, { speed: 25, length: 150 });
    s.ask = "movers[0].length";
  });
  const over = { ask: "pass-length", of: 0, over: ["A", "B"] };
  const proof = passed(long, over, 20);
  assert.deepEqual(proof.proved && proof.answer, { number: 150 });
  assert.deepEqual(unread(motionSolver.facts(long), proof.reads), []);
  const post = passed(long, { ask: "pass-length", of: 0, past: "A", in: "km" }, 6);
  assert.deepEqual(post.proved && post.answer, { number: 0.15 });
  const span = variant(long, (s) => {
    s.ask = "spans[0]";
  });
  const found = passed(span, over, 20);
  assert.deepEqual(found.proved && found.answer, { number: 350 });
  // The scene draws the train by the number under its "?", so another one proves nothing.
  const other = passed(long, over, 21);
  assert.match(other.proved ? "" : other.why, /comes to 175 m, and the scene has 150/);
  const less = passed(long, over, 14);
  assert.match(less.proved ? "" : less.why, /goes 350 m, which leaves 0 m/);

  assert.match(refused(bridge, over, { time: 20 })[0]!, /pass-length asks the length/);
  assert.match(refused(long, over)[0]!, /givens: must give how long/);
  assert.match(refused(long, over, { time: 0 })[0]!, /givens.time: must be from 1 to 10000/);
  assert.match(refused(long, over, { times: 3, time: 3 })[0]!, /givens.times: not a member/);
  assert.match(refused(long, { ...over, by: 0 }, { time: 3 })[0]!, /one of over, past and by/);
  assert.deepEqual(refused(long, { ask: "pass-time", of: 0, past: "A" }), [
    'question.ask: the picture shows "?" for how long the locomotive is; ask pass-length of it',
  ]);
  assert.match(
    refused(span, { ask: "pass-length", of: 0, past: "A" }, { time: 6 })[0]!,
    /"\?" for the distance from A to B; ask pass-length of it/,
  );
  const speed = variant(long, (s) => {
    s.ask = "movers[0].speed";
  });
  assert.match(refused(speed, over, { time: 20 })[0]!, /"\?" for the speed of the locomotive/);
});

test("a question of trains is refused where it names no train, nothing, too much or what is behind", () => {
  const time = { ask: "pass-time", of: 0 };
  const cases: [unknown, unknown, RegExp][] = [
    [bridge, time, /give exactly one of over, past and by/],
    [bridge, { ...time, past: "A", over: ["A", "B"] }, /give exactly one of/],
    [
      bridge,
      { ...time, past: "A", whole: "inside" },
      /question.whole: must be "inside", with over/,
    ],
    [bridge, { ...time, over: ["A", "B"], whole: true }, /question.whole/],
    [bridge, { ...time, over: "A" }, /question.over: must be the two ends of a bridge/],
    [bridge, { ...time, over: ["A", "Z"] }, /question.over\[1\]: none of places is labelled Z/],
    [bridge, { ...time, over: ["A", 0] }, /must be two places, not one twice/],
    [bridge, { ...time, past: "Z" }, /question.past: none of places/],
    [bridge, { ...time, of: 3, past: "A" }, /question.of: there is no movers\[3\]/],
    [bridge, { ...time, past: "A", in: "clock" }, /question.in: must be one of h, min, s/],
    [trains, { ...time, by: 0 }, /must be another mover than of/],
    [trains, { ...time, by: 7 }, /question.by: there is no movers\[7\]/],
    [gallery[23], { ...time, past: "B" }, /question.of: Dot has no length; give movers\[0\] one/],
    [trains, { ask: "meet-time", of: [0, 1] }, /movers\[0\].length: meet-time takes every mover/],
    [trains, { ask: "distance", from: "A", to: "B" }, /distance takes every mover for a point/],
    [
      variant(trains, (s) => {
        s.movers[1]!.start = 3;
      }),
      { ...time, by: 1 },
      /movers\[1\].start: a pass takes as long whenever it begins/,
    ],
    [
      variant(bridge, (s) => {
        s.movers[0]!.from = "B";
      }),
      { ...time, over: ["A", "B"] },
      /question.over: A is behind the front of the locomotive/,
    ],
  ];
  for (const [scene, question, problem] of cases)
    assert.match(refused(scene, question).join("\n"), problem, JSON.stringify(question));
  // A mark, or a clock, is a fact no pass reads: the gate refuses the picture.
  const marked = variant(bridge, (s) => {
    s.marks = [{ mover: 0, at: "B" }];
  });
  const proof = prove("motion", marked, { ...time, past: "A" });
  assert.deepEqual(unread(motionSolver.facts(marked), proof.reads), ["marks[0]"]);
});
