import assert from "node:assert/strict";
import { test } from "node:test";
import type { PieScene } from "../src/kinds/pie.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { pieSolver } from "../src/solve/pie.ts";
import { type Option, unread, type Value } from "../src/solve/proof.ts";
import { examples, pictures, turns } from "./uses.ts";

const gallery = examples("pie") as PieScene[];
const ask = (scene: unknown, question: unknown, givens?: unknown, choices?: unknown[]) =>
  prove("pie", scene, question, givens, choices ? pictures(choices) : undefined);
const answer = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = ask(scene, question, givens);
  assert.ok(proof.proved, `${JSON.stringify(question)}: ${JSON.stringify(proof)}`);
  return proof.answer;
};
const refuses = (scene: unknown, question: unknown, givens: unknown, problem: string) => {
  try {
    prove("pie", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    assert.ok(
      error.problems.some((p) => p.startsWith(problem)),
      `expected "${problem}", got ${JSON.stringify(error.problems)}`,
    );
    return;
  }
  assert.fail(`${JSON.stringify(question)} was not refused`);
};
const text = (t: string): Value => ({ text: t });
const number = (n: number): Value => ({ number: n });
const texts = (...ts: string[]) => ts.map((t) => text(t));
const numbers = (...ns: number[]) => ns.map((n) => number(n));
const undecided: Option = { undecided: true };

/** A bar chart of the parts' names, a picture option of matching-chart. */
const barsOf = (cats: number, dogs: number, fish: number) => ({
  kind: "chart",
  bars: [
    { label: "Cats", value: cats },
    { label: "Dogs", value: dogs },
    { label: "Fish", value: fish },
  ],
});
const matching = [
  barsOf(6, 4, 2),
  barsOf(6, 3, 2),
  barsOf(5, 4, 2),
  barsOf(3, 2, 2),
  barsOf(4, 6, 2),
];

/** The task each gallery scene was drawn for: its question, givens, answer and four wrong options. */
const tasks: [number, object, unknown, Value, Option[]][] = [
  [0, { ask: "share", as: "percent" }, undefined, number(20), numbers(15, 25, 30, 80)],
  [1, { ask: "share", as: "percent" }, undefined, number(40), numbers(36, 24, 60, 4)],
  [2, { ask: "count" }, undefined, number(60), numbers(25, 75, 108, 72)],
  [3, { ask: "count" }, undefined, number(5), numbers(8, 10, 4, 35)],
  [
    4,
    { ask: "share", of: "Salad", as: "fraction" },
    undefined,
    text("1/4"),
    texts("1/5", "5/12", "3/4", "1/3"),
  ],
  [
    5,
    { ask: "which-chart", of: "Football" },
    undefined,
    text("Class 5B"),
    [...texts("Class 5A", "both", "neither"), undecided],
  ],
  [6, { ask: "share", as: "degrees" }, undefined, number(60), numbers(90, 30, 45, 120)],
  [7, { ask: "total" }, undefined, number(600), numbers(180, 540, 400, 720)],
  [8, { ask: "count" }, undefined, number(14), numbers(7, 12, 10, 21)],
  [
    9,
    { ask: "difference", of: ["Bus", "Car"], as: "count" },
    undefined,
    number(30),
    numbers(10, 35, 60, 105),
  ],
  [
    11,
    { ask: "share", as: "fraction" },
    undefined,
    text("7/20"),
    texts("7/10", "9/20", "1/5", "3/5"),
  ],
  [
    12,
    { ask: "which-chart", of: "Vanilla", least: true },
    undefined,
    text("Wednesday"),
    [...texts("Monday", "Tuesday", "all the same"), undecided],
  ],
  [13, { ask: "count" }, { total: 80 }, number(20), numbers(25, 10, 50, 60)],
  [14, { ask: "share", as: "percent" }, undefined, number(25), numbers(12, 75, 20, 36)],
];

test("the task of every gallery scene is proved, and the gate holds its key among five options in every order", () => {
  assert.equal(tasks.length + 1, gallery.length, "scene 10 asks with picture options, below");
  for (const [n, question, givens, key, others] of tasks) {
    assert.deepEqual(answer(gallery[n], question, givens), key, `scene ${n}`);
    const task = {
      solver: "pie",
      scene: gallery[n],
      question,
      ...(givens ? { givens } : {}),
      options: [key, ...others],
      key: 0,
    };
    for (const t of turns(task)) assert.deepEqual(checkTask(t), [], `scene ${n}`);
  }
  const task = {
    solver: "pie",
    scene: gallery[10],
    question: { ask: "matching-chart" },
    ...pictures(matching),
    key: 0,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), [], "scene 10");
});

test("shares, counts and totals follow from what is written, counted or given", () => {
  // Every share of a pie in percents, the one asked what the others leave.
  assert.deepEqual(answer(gallery[0], { ask: "share", as: "fraction" }), text("1/5"));
  assert.deepEqual(answer(gallery[0], { ask: "share", of: 0, as: "degrees" }), number(144));
  assert.deepEqual(answer(gallery[0], { ask: "most" }), text("Football"));
  assert.deepEqual(answer(gallery[0], { ask: "least" }), text("Tennis"));
  // A count with no total is not known; with the givens it is.
  const unknown = ask(gallery[0], { ask: "count", of: "Football" });
  assert.ok(!unknown.proved);
  assert.equal(unknown.why, "the picture does not tell how many Football is");
  assert.deepEqual(answer(gallery[0], { ask: "count", of: "Football" }, { total: 40 }), number(16));
  // The total from a part written as a count and its share.
  assert.deepEqual(answer(gallery[7], { ask: "count", of: "Science" }), number(150));
  assert.deepEqual(answer(gallery[7], { ask: "share", of: "Stories", as: "percent" }), number(30));
  // Counts written on every part give the total, and the total the shares.
  const counted = {
    kind: "pie",
    write: "count",
    charts: [
      {
        total: 20,
        writeTotal: "none",
        parts: [
          { share: "1/4", color: "red" },
          { share: "3/4", color: "blue" },
        ],
      },
    ],
  };
  assert.deepEqual(answer(counted, { ask: "share", of: 1, as: "percent" }), number(75));
  // A part's count from what the others leave of the total.
  assert.deepEqual(answer(gallery[14], { ask: "count" }), number(12));
  assert.deepEqual(answer(gallery[14], { ask: "most" }), text("Blue"));
  assert.deepEqual(
    answer(gallery[9], { ask: "difference", of: ["Bus", "Bike"], as: "percent" }),
    number(20),
  );
  assert.deepEqual(
    answer(gallery[9], { ask: "difference", of: ["Bike", "Bus"], as: "fraction" }),
    text("-1/5"),
  );
  assert.deepEqual(answer(gallery[5], { ask: "count", of: "Dance", chart: 1 }), number(14));
  assert.deepEqual(answer(gallery[5], { ask: "which-chart", of: "Running" }), text("Class 5B"));
  assert.deepEqual(answer(gallery[12], { ask: "count", of: "Vanilla", chart: 1 }), number(15));
  // The givens of every chart, one by one.
  const twoPies = {
    kind: "pie",
    charts: [
      {
        title: "A",
        parts: [
          { share: "1/2", color: "red", label: "Yes" },
          { share: "1/2", color: "blue", label: "No" },
        ],
      },
      {
        title: "B",
        parts: [
          { share: "1/4", color: "red", label: "Yes" },
          { share: "3/4", color: "blue", label: "No" },
        ],
      },
    ],
  };
  assert.deepEqual(
    answer(twoPies, { ask: "which-chart", of: "Yes" }, { totals: [20, 60] }),
    text("B"),
  );
  assert.deepEqual(
    answer(twoPies, { ask: "count", of: "No", chart: 1 }, { totals: [20, 60] }),
    number(45),
  );
});

test("what the picture does not decide is not proved, and says why", () => {
  const notWhole = ask(gallery[0], { ask: "count", of: "Swimming" }, { total: 30 });
  assert.ok(!notWhole.proved);
  assert.equal(notWhole.why, "Swimming is 7 1/2, not a whole number");
  const endless = ask(gallery[10], { ask: "share", of: "Dogs", as: "percent" });
  assert.ok(!endless.proved);
  assert.equal(endless.why, "the percent has no end to its decimal places");
  const unwritten = {
    kind: "pie",
    write: "none",
    charts: [
      {
        parts: [
          { share: "1/4", color: "red" },
          { share: "1/4", color: "blue" },
          { share: "1/2", color: "green" },
        ],
      },
    ],
  };
  const share = ask(unwritten, { ask: "share", of: 0, as: "percent" });
  assert.ok(!share.proved);
  assert.equal(share.why, "the picture does not tell the share of the red part");
  const total = ask(unwritten, { ask: "total" });
  assert.ok(!total.proved);
  assert.equal(total.why, "the picture does not tell how many the total is");
  const asked = ask(
    {
      ...unwritten,
      write: "percent",
      charts: [{ ...unwritten.charts[0], total: 40, writeTotal: "ask" }],
    },
    { ask: "total" },
  );
  assert.ok(!asked.proved);
  assert.equal(asked.why, "the picture does not tell how many the total is");
  assert.deepEqual(asked.reads, ["charts[0].parts", "charts[0].total"]);
  const shown = ask(
    { ...unwritten, charts: [{ ...unwritten.charts[0], total: 40 }] },
    {
      ask: "count",
      of: 1,
    },
  );
  assert.ok(!shown.proved);
  assert.equal(shown.why, "the picture does not tell how many the blue part is");
  assert.deepEqual(shown.reads, ["charts[0].parts", "charts[0].total"]);
  const named = structuredClone(unwritten) as PieScene;
  for (const [i, p] of named.charts[0]!.parts.entries()) p.label = ["P", "Q", "R"][i]!;
  const most = ask(named, { ask: "least", chart: 0 });
  assert.ok(!most.proved);
  assert.equal(most.why, "the picture does not tell every share");
  const tie = ask({ ...named, write: "percent" }, { ask: "least" });
  assert.ok(!tie.proved);
  assert.equal(tie.why, "P and Q are as large as each other");
  const counts = ask(named, { ask: "difference", of: ["P", "Q"], as: "count" });
  assert.ok(!counts.proved);
  assert.equal(counts.why, "the picture does not tell how many both parts are");
  const shares = ask(named, { ask: "difference", of: ["P", "Q"], as: "percent" });
  assert.ok(!shares.proved);
  assert.equal(shares.why, "the picture does not tell the shares of both parts");
  const twins = ask(gallery[5], { ask: "which-chart", of: "Running" }, undefined);
  assert.ok(twins.proved);
  const even = structuredClone(gallery[5]!);
  even.charts[1]!.total = 30;
  even.charts[1]!.parts = [
    { share: "1/5", color: "green", label: "Football" },
    { share: "2/5", color: "blue", label: "Running" },
    { share: "2/5", color: "orange", label: "Dance" },
  ];
  even.charts[0]!.total = 24;
  const tied = ask(even, { ask: "which-chart", of: "Football" });
  assert.ok(!tied.proved);
  assert.equal(tied.why, "Class 5A and Class 5B have as many");
  assert.deepEqual(tied.candidates, texts("Class 5A", "Class 5B"));
  const blind = structuredClone(named) as PieScene;
  blind.charts = [
    { ...blind.charts[0]!, title: "X" },
    { ...blind.charts[0]!, title: "Y" },
  ];
  const which = ask(blind, { ask: "which-chart", of: "P" });
  assert.ok(!which.proved);
  assert.equal(which.why, "the picture does not tell how many P X has");
  const none = ask(gallery[10], { ask: "matching-chart" }, undefined, [
    barsOf(1, 1, 1),
    barsOf(2, 2, 2),
  ]);
  assert.ok(!none.proved);
  assert.equal(none.why, "no picture option shows the parts in the same proportion");
  const both = ask(gallery[10], { ask: "matching-chart" }, undefined, [
    barsOf(6, 4, 2),
    barsOf(3, 2, 1),
    {
      kind: "chart",
      bars: [
        { label: "Cats", value: 1 },
        { label: "Dogs", value: 1 },
      ],
    },
  ]);
  assert.ok(!both.proved);
  assert.equal(both.why, "2 picture options show the parts in the same proportion");
  assert.deepEqual(both.candidates, [{ letter: "A" }, { letter: "B" }]);
  const pqr = (p: number, q: number, r: number) => ({
    kind: "chart",
    bars: [
      { label: "P", value: p },
      { label: "Q", value: q },
      { label: "R", value: r },
    ],
  });
  const unseen = ask(named, { ask: "matching-chart" }, undefined, [pqr(1, 1, 2), pqr(1, 1, 1)]);
  assert.ok(!unseen.proved);
  assert.equal(unseen.why, "the picture does not tell every share");
});

test("each wrong question or givens is refused with its path", () => {
  const two = gallery[5];
  const bare = {
    kind: "pie",
    charts: [
      {
        parts: [
          { share: "1/2", color: "red" },
          { share: "1/2", color: "blue" },
        ],
      },
    ],
  };
  const cases: [unknown, unknown, unknown, string][] = [
    [gallery[0], { ask: "ratio" }, undefined, "question.ask: must be one of"],
    [gallery[0], "share", undefined, "question: must be an object with ask"],
    [gallery[0], { ask: "total", of: "A" }, undefined, "question.of: not a member"],
    [
      gallery[0],
      { ask: "share", as: "tenths" },
      undefined,
      "question.as: must be one of percent, fraction, degrees",
    ],
    [
      gallery[0],
      { ask: "share", of: "Golf", as: "percent" },
      undefined,
      "question.of: none of charts[0].parts is labelled Golf",
    ],
    [
      gallery[9],
      { ask: "count" },
      undefined,
      'question.of: charts[0] has 0 parts marked "?"; name the part asked',
    ],
    [
      two,
      { ask: "count", of: "Dance" },
      undefined,
      "question.chart: the scene has 2 charts; name the one asked by its index",
    ],
    [
      two,
      { ask: "count", of: "Dance", chart: 2 },
      undefined,
      "question.chart: must be from 0 to 1",
    ],
    [
      gallery[9],
      { ask: "difference", of: ["Bus"], as: "count" },
      undefined,
      "question.of: must hold at least 2",
    ],
    [
      gallery[9],
      { ask: "difference", of: ["Bus", "Bus"], as: "count" },
      undefined,
      "question.of: names one part twice",
    ],
    [
      gallery[9],
      { ask: "difference", of: ["Bus", "Car"], as: "degrees" },
      undefined,
      "question.as: must be one of count, percent, fraction",
    ],
    [
      gallery[3],
      { ask: "most" },
      { total: 40 },
      "givens.total: charts[0] shows its total; the statement need not give it",
    ],
    [gallery[0], { ask: "most" }, 40, 'givens: must be an object, as {"total": 40}'],
    [gallery[0], { ask: "most" }, { size: 40 }, "givens.size: not a member"],
    [
      gallery[0],
      { ask: "most" },
      { total: 40, totals: [40] },
      "givens: give total or totals, not both",
    ],
    [gallery[0], { ask: "most" }, { totals: [40, 50] }, "givens.totals: must hold at most 1"],
    [gallery[0], { ask: "most" }, { total: 0 }, "givens.total: must be from 1 to 100000"],
    [
      gallery[12],
      { ask: "most", chart: 0 },
      { total: 40 },
      "givens.total: the scene has 3 charts; give totals, one each",
    ],
    [
      gallery[7],
      { ask: "total" },
      { total: 600 },
      "givens.total: charts[0] shows its total; the statement need not give it",
    ],
    [
      { ...gallery[7]!, charts: [{ ...gallery[7]!.charts[0]!, writeTotal: "none" }] },
      { ask: "total" },
      { total: 500 },
      "givens.total: the counts on charts[0] are of 600, not 500",
    ],
    [
      bare,
      { ask: "most" },
      undefined,
      "question.ask: most answers with a part's name, and the parts have none",
    ],
    [
      gallery[0],
      { ask: "which-chart", of: "Chess" },
      undefined,
      "question.ask: which-chart compares two charts or more",
    ],
    [
      two,
      { ask: "which-chart", of: "Golf" },
      undefined,
      "question.of: charts[0] has no part named Golf",
    ],
    [
      two,
      { ask: "which-chart", of: "Dance", least: "yes" },
      undefined,
      "question.least: must be true or false",
    ],
    [
      { ...two!, charts: two!.charts.map((c) => ({ ...c, title: "Same" })) },
      { ask: "which-chart", of: "Dance" },
      undefined,
      "question.ask: which-chart names a chart by its title, and every chart needs one of its own",
    ],
    [
      gallery[10],
      { ask: "matching-chart" },
      undefined,
      "choices: matching-chart reads the task's picture options, bar charts, and it has none",
    ],
  ];
  for (const [scene, question, givens, problem] of cases) refuses(scene, question, givens, problem);
  const picture = (choices: unknown[], problem: string, scene: unknown = gallery[10]) => {
    try {
      ask(scene, { ask: "matching-chart" }, undefined, choices);
    } catch (error) {
      assert.ok(error instanceof SceneError);
      assert.ok(
        error.problems.some((p) => p.startsWith(problem)),
        `expected "${problem}", got ${JSON.stringify(error.problems)}`,
      );
      return;
    }
    assert.fail(`${problem} was not refused`);
  };
  picture(
    [{ kind: "numberline", from: "0", step: "1", ticks: 3 }, barsOf(1, 2, 3)],
    "choices[0]: must be a scene of a bar chart or a picture chart",
  );
  picture(
    [
      {
        kind: "chart",
        bars: [
          { label: "Cats", value: 2 },
          { label: "Dogs", ask: true },
        ],
      },
      barsOf(1, 2, 3),
    ],
    "choices[0]: every bar is named and shows its value",
  );
  picture(
    [barsOf(1, 2, 3), barsOf(3, 2, 1)],
    "question.ask: matching-chart matches bars by the names of the parts, and the parts have none",
    bare,
  );
});

test("a task with no scene is refused, for every question reads the chart", () => {
  for (const a of pieSolver.questions)
    assert.ok(
      pieSolver
        .check({ ask: a }, undefined, undefined)
        .includes(`scene: ${a} reads a scene of a chart of parts, and the task has none`),
      a,
    );
  assert.equal(pieSolver.solve(undefined, { ask: "total" }, undefined).proved, false);
});

test("the reads cover every fact of the chart: its parts and the total written under it", () => {
  for (const [n, question, givens] of tasks) {
    const proof = ask(gallery[n], question, givens);
    assert.deepEqual(unread(pieSolver.facts(gallery[n]!), proof.reads), [], `scene ${n}`);
  }
  assert.deepEqual(pieSolver.facts(gallery[2]!), [
    "charts[0].parts[0]",
    "charts[0].parts[1]",
    "charts[0].parts[2]",
    "charts[0].total",
  ]);
  // A share the picture tells without the total does not read the total written under it.
  assert.deepEqual(ask(gallery[2], { ask: "share", as: "percent" }).reads, ["charts[0].parts"]);
  assert.deepEqual(
    checkTask({
      solver: "pie",
      scene: gallery[2],
      question: { ask: "share", as: "percent" },
      options: numbers(25, 30, 45, 55, 75),
      key: 0,
    }),
    ["scene: charts[0].total is a fact the solver did not read; the task does not need it"],
  );
});
