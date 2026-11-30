import assert from "node:assert/strict";
import { test } from "node:test";
import type { DisplayScene } from "../src/kinds/display.ts";
import { SceneError } from "../src/render.ts";
import { displaySolver } from "../src/solve/display.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("display") as DisplayScene[];
const numbers = (...list: number[]) => list.map((number) => ({ number }));
const texts = (...list: string[]) => list.map((text) => ({ text }));
const answer = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = prove("display", scene, question, givens);
  return proof.proved ? proof.answer : { why: proof.why, candidates: proof.candidates };
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("display", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const one = (text: string) => ({ kind: "display", panels: [{ text }] });

test("tasks of displays prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: gallery[0],
      question: { ask: "lit-segments" },
      options: numbers(16, 20, 22, 24, 26),
      key: 2,
    },
    {
      scene: gallery[1],
      question: { ask: "reading", view: "half-turn" },
      options: numbers(1968, 8961, 8691, 6981, 1698),
      key: 1,
    },
    {
      scene: gallery[4],
      question: { ask: "changes" },
      options: numbers(7, 9, 10, 11, 13),
      key: 3,
    },
    {
      scene: gallery[5],
      question: { ask: "reading", view: "mirror" },
      options: texts("12:01", "10:51", "10:21", "15:01", "12:51"),
      key: 1,
    },
    {
      scene: gallery[7],
      question: { ask: "fewest-lit" },
      options: [...texts("A", "B", "C", "D"), { undecided: true as const }],
      key: 0,
    },
    {
      scene: gallery[9],
      question: { ask: "how-many-readings" },
      options: numbers(2, 3, 4, 6, 12),
      key: 3,
    },
    {
      scene: gallery[14],
      question: { ask: "ways-to-cut" },
      givens: { sum: 57 },
      options: numbers(0, 1, 2, 3, 4),
      key: 2,
    },
    {
      scene: gallery[16],
      question: { ask: "largest-reading" },
      givens: { anyBroken: true },
      options: texts("23:59", "23:29", "21:29", "19:59", "23:20"),
      key: 1,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "display", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});

test("the gallery's displays answer their questions", () => {
  const cases: [number, unknown, unknown, unknown][] = [
    [0, { ask: "lit-segments" }, undefined, { number: 22 }],
    [2, { ask: "stay-digits", view: "half-turn" }, undefined, { number: 7 }],
    [3, { ask: "lit-segments" }, undefined, { number: 20 }],
    [6, { ask: "sum-of-parts" }, undefined, { number: 116 }],
    [7, { ask: "most-lit" }, undefined, { text: "C" }],
    [8, { ask: "stay-digits", view: "mirror" }, undefined, { number: 3 }],
    [10, { ask: "largest-reading" }, { anyBroken: true }, { number: 998 }],
    [11, { ask: "reading", view: "water" }, undefined, { number: 5123 }],
    [12, { ask: "sum-of-parts" }, undefined, { number: 157 }],
    [13, { ask: "how-many-readings" }, { anyBroken: true }, { number: 16 }],
    [15, { ask: "how-many-readings" }, undefined, { number: 4 }],
    [15, { ask: "largest-reading" }, undefined, { text: "19:37" }],
    [16, { ask: "smallest-reading" }, { anyBroken: true }, { text: "00:20" }],
    [17, { ask: "how-many-readings" }, { clock: 12 }, { number: 4 }],
    [17, { ask: "smallest-reading" }, { clock: 12 }, { text: "8:06" }],
    [17, { ask: "largest-reading" }, { clock: 12 }, { text: "9:08" }],
    [18, { ask: "stay-digits", view: "water" }, undefined, { number: 6 }],
    [19, { ask: "reading", view: "half-turn" }, undefined, { text: "15:02" }],
  ];
  for (const [i, question, givens, value] of cases)
    assert.deepEqual(
      answer(gallery[i], question, givens),
      value,
      `${i} ${JSON.stringify(question)}`,
    );
});

test("a reading that is no number or time has no answer, and broken segments may leave several", () => {
  assert.deepEqual(answer(one("1234"), { ask: "reading", view: "half-turn" }), {
    why: "the panel shows no number or time it can read",
    candidates: [],
  });
  // Turned half round, 19:06 reads 90:61, which is no time.
  assert.deepEqual(answer(one("19:06"), { ask: "reading", view: "half-turn" }), {
    why: "the panel shows no number or time it can read",
    candidates: [],
  });
  assert.deepEqual(answer(one("0815"), { ask: "reading" }), { text: "0815" });
  assert.deepEqual(answer(one(" 815 "), { ask: "reading" }), { number: 815 });
  assert.deepEqual(answer(gallery[9], { ask: "reading" }), {
    why: "the broken segments let the panel read 6 ways",
    candidates: texts("13:50", "13:58", "18:50", "18:58", "19:50", "19:58"),
  });
  const once = {
    kind: "display",
    panels: [{ cells: ["1", { digit: "7", broken: ["bottom"] }] }],
  };
  assert.deepEqual(answer(once, { ask: "reading" }), { number: 17 });
  assert.deepEqual(answer(once, { ask: "smallest-reading" }), { number: 17 });
  // A place that cannot be any digit leaves the panel no reading at all.
  const none = { kind: "display", panels: [{ cells: [{ lit: ["top"], broken: ["bottom"] }] }] };
  assert.deepEqual(answer(none, { ask: "how-many-readings" }), { number: 0 });
  assert.deepEqual(answer(none, { ask: "largest-reading" }), {
    why: "the panel shows no number or time it can read",
    candidates: [],
  });
  const dark = { kind: "display", panels: [{ cells: [" ", { digit: "1", broken: ["top"] }] }] };
  assert.deepEqual(answer(dark, { ask: "how-many-readings" }), { number: 2 });
});

test("a 24-hour clock and one of 12 read different times", () => {
  const clock = {
    kind: "display",
    panels: [
      {
        cells: [
          { digit: "1", broken: ["top", "bottom", "upper-left", "lower-left"] },
          "6",
          ":",
          "3",
          "0",
        ],
      },
    ],
  };
  // 1, 7 or 0 may stand first: 16, 76 or 06 hours, of which a clock of 12 hours shows only 06.
  assert.deepEqual(answer(clock, { ask: "how-many-readings" }), { number: 2 });
  assert.deepEqual(answer(clock, { ask: "how-many-readings" }, { clock: 12 }), { number: 1 });
  assert.deepEqual(answer(clock, { ask: "smallest-reading" }), { text: "06:30" });
});

test("too many readings to try, and a tie between panels, prove nothing", () => {
  const blank = Array.from({ length: 6 }, () => ({ lit: [] as string[] }));
  assert.deepEqual(
    answer(
      { kind: "display", panels: [{ cells: blank }] },
      { ask: "how-many-readings" },
      { anyBroken: true },
    ),
    { why: "the panel may show more than 100000 readings, too many to try", candidates: [] },
  );
  const tie = {
    kind: "display",
    panels: [
      { label: "A", text: "12" },
      { label: "B", text: "21" },
      { label: "C", text: "1" },
    ],
  };
  assert.deepEqual(answer(tie, { ask: "most-lit" }), {
    why: "2 panels light 7 segments each",
    candidates: texts("A", "B"),
  });
  assert.deepEqual(answer(tie, { ask: "fewest-lit" }), { text: "C" });
  assert.deepEqual(answer(tie, { ask: "lit-segments" }), { number: 16 });
  assert.deepEqual(answer(one("88"), { ask: "stay-digits", view: "mirror" }), { number: 2 });
  assert.deepEqual(answer(one("- -"), { ask: "stay-digits", view: "mirror" }), {
    why: "the panel shows no digit",
    candidates: [],
  });
});

test("ways-to-cut keeps to the parts the givens name, and no number starts with 0", () => {
  const strip = one("1203");
  // 1 + 2 + 03 is no way; 1 + 20 + 3 and 12 + 0 + 3 are.
  assert.deepEqual(answer(strip, { ask: "ways-to-cut" }, { sum: 24 }), { number: 1 });
  assert.deepEqual(answer(strip, { ask: "ways-to-cut" }, { sum: 15 }), { number: 1 });
  assert.deepEqual(answer(strip, { ask: "ways-to-cut" }, { sum: 6 }), { number: 1 });
  assert.deepEqual(answer(gallery[14], { ask: "ways-to-cut" }, { sum: 57, parts: 4 }), {
    number: 1,
  });
  assert.deepEqual(answer(gallery[14], { ask: "ways-to-cut" }, { sum: 123456 }), { number: 0 });
});

test("every proof reads the places of its panels, and the cuts it adds up", () => {
  for (const [i, question, givens] of [
    [0, { ask: "lit-segments" }],
    [4, { ask: "changes" }],
    [6, { ask: "sum-of-parts" }],
    [7, { ask: "most-lit" }],
    [9, { ask: "how-many-readings" }],
    [14, { ask: "ways-to-cut" }, { sum: 57 }],
  ] as [number, unknown, unknown][]) {
    const scene = gallery[i]!;
    const proof = prove("display", scene, question, givens);
    assert.deepEqual(proof.reads, displaySolver.facts(scene), String(i));
  }
  assert.deepEqual(displaySolver.facts(gallery[6]!), ["panels[0].text", "panels[0].cuts"]);
  assert.deepEqual(displaySolver.facts(gallery[9]!), ["panels[0].cells"]);
  const cut = {
    solver: "display",
    scene: gallery[6],
    question: { ask: "lit-segments" },
    options: numbers(22, 23, 24, 25, 26),
    key: 2,
  };
  assert.deepEqual(checkTask(cut), [
    "scene: panels[0].cuts is a fact the solver did not read; the task does not need it",
  ]);
});

test("a question of displays is refused where its picture or its givens do not fit it", () => {
  const two = gallery[4];
  const cases: [unknown, unknown, unknown, string[]][] = [
    [
      gallery[0],
      { ask: "glow" },
      undefined,
      [
        "question.ask: must be one of lit-segments, most-lit, fewest-lit, changes, reading, stay-digits, how-many-readings, largest-reading, smallest-reading, sum-of-parts, ways-to-cut",
      ],
    ],
    [gallery[0], { ask: "lit-segments" }, 3, ["givens: must be an object"]],
    [
      gallery[0],
      { ask: "lit-segments" },
      { sum: 3 },
      ["givens.sum: not a member of the givens of lit-segments"],
    ],
    [
      gallery[0],
      { ask: "reading", view: "upside" },
      undefined,
      ["question.view: must be one of as-is, half-turn, mirror, water"],
    ],
    [
      gallery[0],
      { ask: "stay-digits" },
      undefined,
      ["question.view: stay-digits turns the digits: half-turn, mirror or water"],
    ],
    [
      gallery[0],
      { ask: "reading" },
      { clock: 24 },
      ["givens.clock: the panel shows no colon, so it reads no time"],
    ],
    [
      gallery[3],
      { ask: "reading" },
      { clock: 10 },
      ["givens.clock: must be 12 or 24, the hours the clock shows"],
    ],
    [
      gallery[9],
      { ask: "how-many-readings" },
      { anyBroken: "yes" },
      ["givens.anyBroken: must be true or false"],
    ],
    [
      two,
      { ask: "reading" },
      undefined,
      ["question.ask: reading reads one panel, and the scene has 2"],
    ],
    [
      gallery[7],
      { ask: "changes" },
      undefined,
      ["question.ask: changes reads two panels, and the scene has 4"],
    ],
    [
      { kind: "display", panels: [{ text: "12:30" }, { text: "1230" }] },
      { ask: "changes" },
      undefined,
      [
        "panels[1]: changes needs as many places as the first panel, its colons where the first has them",
      ],
    ],
    [
      gallery[0],
      { ask: "most-lit" },
      undefined,
      [
        "question.ask: most-lit compares two panels or more",
        "panels[0].label: most-lit names a panel by its label",
      ],
    ],
    [
      {
        kind: "display",
        panels: [
          { label: "A", text: "1" },
          { label: "A", text: "2" },
        ],
      },
      { ask: "fewest-lit" },
      undefined,
      ["question.ask: fewest-lit names a panel by its label, and two share one"],
    ],
    [
      gallery[6],
      { ask: "reading" },
      undefined,
      ["panels[0].cuts: reading reads no cuts; leave them out"],
    ],
    [
      gallery[9],
      { ask: "reading", view: "mirror" },
      undefined,
      ["question.view: a panel with broken segments is read as it is"],
    ],
    [
      gallery[9],
      { ask: "stay-digits", view: "water" },
      undefined,
      ["question.ask: stay-digits turns whole digits; the panel has broken segments"],
    ],
    [
      gallery[0],
      { ask: "largest-reading" },
      undefined,
      [
        "question.ask: largest-reading reads a panel with broken segments, or with anyBroken in the givens",
      ],
    ],
    [
      gallery[3],
      { ask: "ways-to-cut" },
      { sum: 3 },
      ["question.ask: ways-to-cut reads a strip of whole digits, and this one has more"],
    ],
    [
      gallery[0],
      { ask: "sum-of-parts" },
      undefined,
      ["panels[0].cuts: sum-of-parts needs the cuts"],
    ],
    [
      { kind: "display", panels: [{ text: "1045", cuts: [1] }] },
      { ask: "sum-of-parts" },
      undefined,
      ["panels[0].cuts: part 2 starts with 0, which no number does"],
    ],
    [gallery[0], { ask: "ways-to-cut" }, undefined, ["givens.sum: ways-to-cut needs the sum"]],
    [gallery[0], { ask: "ways-to-cut" }, { sum: 1.5 }, ["givens.sum: must be a whole number"]],
    [
      gallery[0],
      { ask: "ways-to-cut" },
      { sum: 3, parts: 5 },
      ["givens.parts: the strip has 4 places"],
    ],
    [
      undefined,
      { ask: "lit-segments" },
      undefined,
      ["scene: lit-segments reads a scene of display, and the task has none"],
    ],
  ];
  for (const [scene, question, givens, problems] of cases)
    assert.deepEqual(refused(scene, question, givens), problems, JSON.stringify(question));
  assert.deepEqual(displaySolver.solve(undefined, { ask: "lit-segments" }, {}).proved, false);
});
