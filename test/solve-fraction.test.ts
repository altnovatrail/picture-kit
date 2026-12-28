import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { fractionSolver } from "../src/solve/fraction.ts";
import { prove } from "../src/solve/index.ts";
import { examples } from "./uses.ts";

const gallery = examples("fraction");
const answer = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = prove("fraction", scene, question, givens);
  return proof.proved ? proof.answer : proof.why;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("fraction", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const flags = gallery[11];
const bar = gallery[12];
const scene = (...figures: object[]) => ({ kind: "fraction", figures });

test("which-figure-share names the one figure coloured a half or a quarter, reading every figure", () => {
  assert.deepEqual(
    prove("fraction", flags, { ask: "which-figure-share", share: "1/4", color: "red" }),
    {
      proved: true,
      answer: { text: "A" },
      reads: [
        "figures[0]",
        "figures[1]",
        "figures[2]",
        "figures[3]",
        "figures[4]",
        "figures[0].label",
        "figures[1].label",
        "figures[2].label",
        "figures[3].label",
        "figures[4].label",
      ],
    },
  );
  // With no colour named, every part that is not white is coloured.
  const two = scene(
    { shape: "circle", parts: ["red", "blue", "white", "white"], label: "A" },
    { shape: "circle", parts: ["red", "white", "white", "white"], label: "B" },
  );
  assert.deepEqual(answer(two, { ask: "which-figure-share", share: "1/2" }), { text: "A" });
  assert.deepEqual(answer(two, { ask: "which-figure-share", share: "1/4", color: "blue" }), {
    text: "A",
  });
});

test("parts-to-colour counts the equal parts still to colour for a half or a quarter", () => {
  assert.deepEqual(prove("fraction", bar, { ask: "parts-to-colour", share: "1/2" }), {
    proved: true,
    answer: { number: 3 },
    reads: ["figures[0]"],
  });
  assert.deepEqual(answer(bar, { ask: "parts-to-colour", share: "1/4", color: "red" }), {
    number: 1,
  });
  const many = scene(
    { shape: "bar", parts: ["red", "white", "white", "white"], label: "A" },
    { shape: "rectangle", grid: [Array(4).fill("white"), Array(4).fill("white")], label: "B" },
  );
  assert.deepEqual(answer(many, { ask: "parts-to-colour", share: "1/4", figure: "B" }), {
    number: 2,
  });
  assert.deepEqual(answer(many, { ask: "parts-to-colour", share: "1/4", figure: 0 }), {
    number: 0,
  });
});

test("each wrong question or scene is refused with its path", () => {
  assert.deepEqual(refused(flags, { ask: "which-figure-share", share: "1/5" }), [
    'question.share: must be one of 1/2, 1/3, 1/4, or parts as {"parts": 3, "of": 8}',
  ]);
  assert.deepEqual(refused(flags, { ask: "which-figure-share", share: "1/2", color: "teal" }), [
    "question.color: must be a colour of the scene",
  ]);
  assert.deepEqual(refused(flags, { ask: "which-figure-share", share: "1/2", color: "blue" }), [
    "question.color: no part of the figures is blue",
  ]);
  assert.deepEqual(refused(flags, { ask: "which-figure-share", share: "1/2", color: "red" }), [
    "question.share: 2 figures are coloured 1/2; exactly one must be",
  ]);
  assert.deepEqual(refused(bar, { ask: "which-figure-share", share: "1/2" }), [
    "question.ask: which-figure-share needs two figures or more",
    "question.ask: which-figure-share names a figure by its label, and figures[0] has none",
  ]);
  assert.deepEqual(refused(flags, { ask: "parts-to-colour", share: "1/2" }), [
    "question.figure: the scene has several figures; name one",
  ]);
  assert.deepEqual(refused(flags, { ask: "parts-to-colour", share: "1/2", figure: "B" }), [
    "figures[1]: parts-to-colour counts parts, and its parts are not all equal",
  ]);
  assert.deepEqual(refused(flags, { ask: "parts-to-colour", share: "1/2", figure: "D" }), [
    "figures[3]: 3 parts make no 1/2 in whole parts",
  ]);
  assert.deepEqual(refused(flags, { ask: "parts-to-colour", share: "1/4", figure: "E" }), [
    "figures[4]: 2 parts are coloured already, more than 1/4",
  ]);
  assert.deepEqual(refused(flags, { ask: "parts-to-colour", share: "1/4", figure: 7 }), [
    "question.figure: there is no figures[7]",
  ]);
  assert.deepEqual(refused(undefined, { ask: "parts-to-colour", share: "1/2" }), [
    "scene: parts-to-colour reads a scene of fraction, its figures and their parts, and the task has none",
  ]);
});

test("the facts of fraction are its figures, and a missing scene proves nothing", () => {
  assert.deepEqual(fractionSolver.facts(bar as never), ["figures[0]"]);
  assert.equal(
    fractionSolver.solve(undefined, { ask: "parts-to-colour", share: "1/2" }, undefined).proved,
    false,
  );
});

const thirdRed = (n: number, red: number) =>
  Array.from({ length: n }, (_, i) => (i < red ? "red" : "white"));
const barOf = (n: number, red: number, label?: string) => ({
  shape: "bar",
  parts: thirdRed(n, red),
  ...(label ? { label } : {}),
});

test("a third is a share too, of a figure and of the parts still to colour", () => {
  assert.deepEqual(answer(scene(barOf(12, 1)), { ask: "parts-to-colour", share: "1/3" }), {
    number: 3,
  });
  const grid = [0, 1, 2].map((r) => thirdRed(8, r < 2 ? 1 : 0));
  const patches = scene({ shape: "rectangle", grid });
  assert.deepEqual(answer(patches, { ask: "parts-to-colour", share: "1/3" }), { number: 6 });
  const three = scene(barOf(6, 3, "A"), barOf(6, 2, "B"), barOf(8, 2, "C"));
  assert.deepEqual(answer(three, { ask: "which-figure-share", share: "1/3" }), { text: "B" });
  assert.deepEqual(refused(scene(barOf(8, 1)), { ask: "parts-to-colour", share: "1/3" }), [
    "figures[0]: 8 parts make no 1/3 in whole parts",
  ]);
});

const brown = scene({ shape: "rectangle", grid: Array(4).fill(Array(6).fill("brown")) });
const uncut = scene({ shape: "bar", color: "yellow" });
const third = { share: "1/3" };
const quarter = { share: "1/4" };
const half = { share: "1/2" };

test("left-after takes shares of what is left, or of the whole, one after another", () => {
  assert.deepEqual(prove("fraction", brown, { ask: "left-after" }, { takes: [third, quarter] }), {
    proved: true,
    answer: { number: 12 },
    reads: ["figures[0]"],
  });
  const takes = [third, quarter];
  assert.deepEqual(answer(brown, { ask: "left-after", taken: 1 }, { takes }), { number: 8 });
  assert.deepEqual(answer(brown, { ask: "left-after", taken: 2 }, { takes }), { number: 4 });
  const whole = [third, { share: "1/4", of: "whole" }];
  assert.deepEqual(answer(brown, { ask: "left-after" }, { takes: whole }), { number: 10 });
  assert.deepEqual(answer(uncut, { ask: "left-after" }, { takes: [half, half, half], whole: 8 }), {
    number: 1,
  });
  assert.deepEqual(answer(uncut, { ask: "left-after" }, { takes: [half], whole: 1000 }), {
    number: 500,
  });
});

test("whole-from-part goes back to the one whole that makes the story true", () => {
  const ask = { ask: "whole-from-part" };
  assert.deepEqual(answer(uncut, ask, { takes: [quarter, third, half], left: 9 }), { number: 36 });
  assert.deepEqual(answer(uncut, ask, { takes: [third], taken: { step: 1, count: 6 } }), {
    number: 18,
  });
  assert.deepEqual(answer(uncut, ask, { takes: [half], left: 5000 }), { number: 10000 });
  assert.deepEqual(refused(uncut, ask, { takes: [half], left: 5001 }), [
    "givens.left: the whole would be 10002, more than 10000",
  ]);
});

test("left-after and whole-from-part agree with every whole told step by step", () => {
  const steps = (["1/2", "1/3", "1/4"] as const).flatMap((share) =>
    (["whole", "rest"] as const).map((of) => ({ share, of })),
  );
  const stories = steps.flatMap((a) => [
    [a],
    ...steps.flatMap((b) => [
      [a, b],
      [a, b, half],
    ]),
  ]);
  /** told is the story by hand: whole numbers all the way, or no story. */
  const told = (whole: number, takes: { share: string; of?: string }[]) => {
    let left = whole;
    const taken: number[] = [];
    for (const t of takes) {
      const now = (t.of === "whole" ? whole : left) / Number(t.share[2]);
      if (!Number.isInteger(now) || now >= left) return undefined;
      taken.push(now);
      left -= now;
    }
    return { taken, left };
  };
  for (const takes of stories) {
    const all = Array.from({ length: 9999 }, (_, i) => ({
      whole: i + 2,
      story: told(i + 2, takes),
    }));
    for (const count of [1, 2, 6, 9, 250]) {
      const tries = [
        { givens: { takes, left: count }, fits: all.filter((w) => w.story?.left === count) },
        ...takes.map((_, i) => ({
          givens: { takes, taken: { step: i + 1, count } },
          fits: all.filter((w) => w.story?.taken[i] === count),
        })),
      ];
      for (const { givens, fits } of tries) {
        assert.ok(fits.length <= 1);
        if (fits.length === 0) refused(uncut, { ask: "whole-from-part" }, givens);
        else
          assert.deepEqual(
            answer(uncut, { ask: "whole-from-part" }, givens),
            { number: fits[0]!.whole },
            JSON.stringify(givens),
          );
      }
    }
    for (const { whole, story } of all.slice(0, 40)) {
      if (!story) refused(uncut, { ask: "left-after" }, { takes, whole });
      else
        assert.deepEqual(answer(uncut, { ask: "left-after" }, { takes, whole }), {
          number: story.left,
        });
    }
  }
});

test("a story that takes no whole number, or all of it, is refused with its step", () => {
  const cases: [unknown, unknown, unknown, string[]][] = [
    [
      brown,
      { ask: "left-after" },
      undefined,
      ['givens: must be an object with takes, as {"takes": [{"share": "1/3"}]}'],
    ],
    [
      brown,
      { ask: "left-after", taken: 2 },
      { takes: [third] },
      ["question.taken: must be from 1 to 1"],
    ],
    [
      brown,
      { ask: "left-after" },
      { takes: [third, half, third, half] },
      ["givens.takes: must hold at most 3"],
    ],
    [
      brown,
      { ask: "left-after" },
      { takes: ["1/3", { share: "2/3", of: "all", by: 1 }] },
      [
        'givens.takes[0]: must be a step, as {"share": "1/3"} or {"share": "1/4", "of": "whole"}',
        "givens.takes[1].by: not a member of a step",
        'givens.takes[1].share: must be one of 1/2, 1/3, 1/4, or parts as {"parts": 3, "of": 8}',
        "givens.takes[1].of: must be one of whole, rest",
      ],
    ],
    [
      brown,
      { ask: "left-after" },
      { takes: [third, third] },
      ["givens.takes[1]: of a whole of 24, 1/3 of 16 is no whole number"],
    ],
    [
      brown,
      { ask: "left-after" },
      { takes: [half, { share: "1/2", of: "whole" }] },
      [
        "givens.takes[1]: of a whole of 24, takes 12, and 12 are left before it: something must stay",
      ],
    ],
    [
      brown,
      { ask: "left-after" },
      { takes: [third], whole: 24 },
      ["givens.whole: the figure's 24 parts are the whole; draw it uncut, or leave whole out"],
    ],
    [
      uncut,
      { ask: "left-after" },
      { takes: [third] },
      ["givens.whole: the figure is uncut, so tell how many the whole holds"],
    ],
    [
      uncut,
      { ask: "left-after" },
      { takes: [third], whole: 10001 },
      ["givens.whole: must be from 2 to 10000"],
    ],
    [
      scene(barOf(6, 1)),
      { ask: "left-after" },
      { takes: [third] },
      ["figures[0]: left-after reads a figure all of one colour"],
    ],
    [
      scene({ shape: "bar", parts: ["red", "red"], sizes: [1, 2] }),
      { ask: "left-after" },
      { takes: [half] },
      ["figures[0]: left-after counts parts, and its parts are not all equal"],
    ],
    [
      flags,
      { ask: "left-after" },
      { takes: [half] },
      ["figures: left-after reads one figure, the whole"],
    ],
    [
      uncut,
      { ask: "whole-from-part" },
      { takes: [half] },
      ["givens: give exactly one of left and taken"],
    ],
    [
      uncut,
      { ask: "whole-from-part" },
      { takes: [half], left: 1, taken: 3 },
      [
        "givens: give exactly one of left and taken",
        'givens.taken: must be a step and its count, as {"step": 1, "count": 6}',
      ],
    ],
    [
      uncut,
      { ask: "whole-from-part" },
      { takes: [half], taken: { step: 2, count: 0 } },
      ["givens.taken.step: must be from 1 to 1", "givens.taken.count: must be from 1 to 10000"],
    ],
    [
      brown,
      { ask: "whole-from-part" },
      { takes: [half], left: 5 },
      ["figures[0]: is cut into 24 parts, which would tell the whole; draw it uncut"],
    ],
    [
      uncut,
      { ask: "whole-from-part" },
      { takes: [half, { share: "1/2", of: "whole" }], left: 5 },
      ["givens.takes[1]: takes all that is left or more; something must stay"],
    ],
    [
      uncut,
      { ask: "whole-from-part" },
      { takes: [third], left: 9 },
      ["givens.left: the whole would be 27/2, no whole number"],
    ],
    [
      uncut,
      { ask: "whole-from-part" },
      { takes: [half, half], taken: { step: 1, count: 5 } },
      ["givens.takes[1]: of a whole of 10, 1/2 of 5 is no whole number"],
    ],
    [
      uncut,
      { ask: "whole-from-part" },
      { takes: [half], taken: { step: 1, count: 5001 } },
      ["givens.taken.count: the whole would be 10002, more than 10000"],
    ],
    [
      undefined,
      { ask: "left-after" },
      { takes: [half], whole: 4 },
      [
        "scene: left-after reads a scene of fraction, its figures and their parts, and the task has none",
      ],
    ],
  ];
  for (const [s, question, givens, problems] of cases)
    assert.deepEqual(refused(s, question, givens), problems);
});

test("largest-share compares the shares of one shape, or the amounts of the wholes given", () => {
  const bars = scene(barOf(2, 1, "A"), barOf(3, 1, "B"), barOf(4, 1, "C"));
  const ask = { ask: "largest-share" };
  assert.deepEqual(prove("fraction", bars, ask), {
    proved: true,
    answer: { text: "A" },
    reads: [
      "figures[0]",
      "figures[1]",
      "figures[2]",
      "figures[0].label",
      "figures[1].label",
      "figures[2].label",
    ],
  });
  assert.deepEqual(answer(bars, { ...ask, color: "red" }, { wholes: [14, 24, 36] }), { text: "C" });
  const level = prove("fraction", bars, ask, { wholes: [18, 27, 32] });
  assert.ok(!level.proved);
  assert.equal(level.why, "the coloured parts of A and B are the same, and the most");
  assert.deepEqual(level.candidates, [{ text: "A" }, { text: "B" }]);
  const mixed = scene(barOf(2, 1, "A"), { shape: "circle", parts: thirdRed(3, 1), label: "B" });
  assert.deepEqual(answer(mixed, ask, { wholes: [10, 18] }), { text: "B" });
  assert.deepEqual(refused(mixed, ask), [
    "figures[1]: is a circle, and figures[0] a bar; give wholes to compare them",
  ]);
  // Half of a small rectangle may be less than a quarter of a large one: the shares do not tell.
  const sizes = scene(
    { shape: "rectangle", grid: [["red", "white"]], label: "A" },
    { shape: "rectangle", grid: [thirdRed(4, 1), thirdRed(4, 1)], label: "B" },
  );
  assert.deepEqual(refused(sizes, ask), [
    "figures[1]: is drawn at another size than figures[0]; give wholes to compare them",
  ]);
  assert.deepEqual(refused(bars, ask, { wholes: [15, 24] }), [
    "givens.wholes: must hold one whole for each figure, 3",
  ]);
  assert.deepEqual(refused(bars, ask, { wholes: [15, 24, 36] }), [
    "givens.wholes[0]: the coloured part of 15 is 15/2, no whole number",
  ]);
  assert.deepEqual(refused(bars, ask, 3), ["givens: must be an object"]);
  assert.deepEqual(refused(scene(barOf(2, 1, "A"), barOf(3, 0, "B")), ask), [
    "figures[1]: nothing of it is coloured; largest-share compares parts",
  ]);
  assert.deepEqual(refused(scene(barOf(2, 1, "A"), barOf(3, 1, "A")), ask), [
    "question.ask: largest-share names a figure by its label, and two figures share one",
  ]);
  assert.deepEqual(refused(undefined, ask), [
    "scene: largest-share reads a scene of fraction, its figures and their parts, and the task has none",
  ]);
});

test("largest-share compares a grid with a cut rectangle that sameSize draws as large", () => {
  const scene = {
    kind: "fraction",
    figures: [
      { shape: "rectangle", grid: [["red", "white", "white", "white"]], label: "A" },
      { shape: "rectangle", cut: "rows", parts: ["red", "white", "white"], label: "B" },
    ],
  };
  const question = { ask: "largest-share", color: "red" };
  assert.throws(
    () => prove("fraction", scene, question),
    /drawn at another size than figures\[0\]/,
  );
  const proof = prove("fraction", { ...scene, sameSize: true }, question);
  assert.ok(proof.proved);
});

const parts = (p: number, of: number) => ({ parts: p, of });

test("a share is so many parts of a figure too, of a tenth to nine tenths", () => {
  const blue = (n: number) =>
    Array.from({ length: 4 }, (_, r) =>
      Array.from({ length: 8 }, (_, c) => (r * 8 + c < n ? "blue" : "white")),
    );
  const colour = { ask: "parts-to-colour", share: parts(3, 8), color: "blue" };
  assert.deepEqual(answer(scene({ shape: "rectangle", grid: blue(5) }), colour), { number: 7 });
  assert.deepEqual(answer(scene({ shape: "rectangle", grid: blue(12) }), colour), { number: 0 });
  assert.deepEqual(refused(scene({ shape: "rectangle", grid: blue(13) }), colour), [
    "figures[0]: 13 parts are coloured already, more than 3/8",
  ]);
  assert.deepEqual(refused(scene(barOf(12, 1)), { ask: "parts-to-colour", share: parts(3, 8) }), [
    "figures[0]: 12 parts make no 3/8 in whole parts",
  ]);
  const three = scene(barOf(8, 2, "A"), barOf(8, 6, "B"), barOf(9, 6, "C"));
  const which = (share: unknown) => ({ ask: "which-figure-share", share });
  assert.deepEqual(answer(three, which(parts(3, 4))), { text: "B" });
  assert.deepEqual(answer(three, which(parts(2, 3))), { text: "C" });
  assert.deepEqual(answer(three, which(parts(1, 4))), answer(three, which("1/4")));
  assert.deepEqual(refused(three, which(parts(2, 5))), [
    "question.share: no figure are coloured 2/5; exactly one must be",
  ]);
});

test("steps take several parts of the whole or of the rest", () => {
  const green = scene({ shape: "rectangle", grid: Array(6).fill(Array(8).fill("green")) });
  const takes = [third, { share: parts(3, 8) }];
  assert.deepEqual(answer(green, { ask: "left-after" }, { takes }), { number: 20 });
  assert.deepEqual(answer(green, { ask: "left-after", taken: 2 }, { takes }), { number: 12 });
  const nine = { whole: 3600, takes: [{ share: parts(5, 9) }] };
  assert.deepEqual(answer(uncut, { ask: "left-after" }, nine), { number: 1600 });
  const percent = { whole: 2400, takes: [{ share: parts(15, 100) }] };
  assert.deepEqual(answer(uncut, { ask: "left-after" }, percent), { number: 2040 });
  // Parts of a hundred are percents, and stand as they are said.
  const grid = Array.from({ length: 4 }, () => Array(5).fill("white"));
  const colour = { ask: "parts-to-colour", share: parts(15, 100) };
  assert.deepEqual(answer(scene({ shape: "rectangle", grid }), colour), { number: 3 });
  const back = { ask: "whole-from-part" };
  const two = [{ share: parts(3, 5) }, { share: parts(2, 3) }];
  assert.deepEqual(answer(uncut, back, { takes: two, left: 8 }), { number: 60 });
  assert.deepEqual(answer(uncut, back, { takes: [...two, quarter], left: 12 }), { number: 120 });
  assert.deepEqual(answer(uncut, back, { takes: two, taken: { step: 2, count: 16 } }), {
    number: 60,
  });
  assert.deepEqual(refused(uncut, { ask: "left-after" }, { ...nine, whole: 100 }), [
    "givens.takes[0]: of a whole of 100, 5/9 of 100 is no whole number",
  ]);
  const most = [{ share: parts(2, 3) }, { share: parts(1, 2), of: "whole" }];
  assert.deepEqual(refused(uncut, back, { takes: most, left: 1 }), [
    "givens.takes[1]: takes all that is left or more; something must stay",
  ]);
});

test("steps of several parts lead back to the whole they were told of", () => {
  const all = Array.from({ length: 9 }, (_, i) => i + 2).flatMap((of) =>
    Array.from({ length: of - 1 }, (_, i) => parts(i + 1, of)).filter(({ parts: p }) =>
      [2, 3, 5, 7].every((k) => p % k !== 0 || of % k !== 0),
    ),
  );
  assert.equal(all.length, 31);
  const whole = 2520;
  for (const a of all)
    for (const b of all.slice(0, 12)) {
      const first = (whole / a.of) * a.parts;
      const second = ((whole - first) * b.parts) / b.of;
      const takes = [{ share: a }, { share: b }];
      if (!Number.isInteger(second)) {
        refused(uncut, { ask: "left-after" }, { whole, takes });
        continue;
      }
      const left = whole - first - second;
      assert.deepEqual(answer(uncut, { ask: "left-after" }, { whole, takes }), { number: left });
      assert.deepEqual(answer(uncut, { ask: "whole-from-part" }, { takes, left }), {
        number: whole,
      });
    }
});

test("a share of parts is refused outside its limits, or when it is a simpler one", () => {
  const why = (share: unknown) => refused(bar, { ask: "parts-to-colour", share });
  assert.deepEqual(why(parts(1, 101)), ["question.share.of: must be from 2 to 100"]);
  assert.deepEqual(why(parts(4, 4)), ["question.share.parts: must be from 1 to 3"]);
  assert.deepEqual(why(parts(0, 5)), ["question.share.parts: must be from 1 to 4"]);
  assert.deepEqual(why(parts(4, 10)), ["question.share: 4 parts of 10 are 2 of 5; write that"]);
  assert.deepEqual(why({ parts: 1.5, of: 4, color: "red" }), [
    "question.share.color: not a member of a share",
    "question.share.parts: must be a whole number",
  ]);
});

test("part-left tells the part of the whole that is left, or that a step takes, with no number told", () => {
  const uncut = scene({ shape: "bar", color: "blue" });
  const left = { ask: "part-left" };
  const first = [{ share: { parts: 1, of: 5 } }, { share: "1/4" }];
  const second = [{ share: { parts: 1, of: 5 } }, { share: { parts: 3, of: 4 } }];
  assert.deepEqual(answer(uncut, left, { takes: first }), { text: "3/5" });
  assert.deepEqual(answer(uncut, left, { takes: second }), { text: "1/5" });
  assert.deepEqual(answer(uncut, { ...left, taken: 2 }, { takes: second }), { text: "3/5" });
  assert.deepEqual(answer(uncut, left, { takes: [{ share: "1/2" }] }), { text: "1/2" });
  assert.deepEqual(prove("fraction", uncut, left, { takes: first }).reads, ["figures[0]"]);
  // Of the whole each time, 1/2 and 1/3 leave a sixth; 1/2 and 1/2 leave nothing.
  const wholes = (...shares: string[]) => shares.map((share) => ({ share, of: "whole" }));
  assert.deepEqual(answer(uncut, left, { takes: wholes("1/2", "1/3") }), { text: "1/6" });
  assert.deepEqual(refused(uncut, left, { takes: wholes("1/2", "1/2") }), [
    "givens.takes[1]: takes all that is left or more; something must stay",
  ]);
  const cases: [unknown, unknown, unknown, RegExp][] = [
    [uncut, left, undefined, /givens: must be an object with takes/],
    [uncut, left, {}, /givens.takes: must be a list/],
    [uncut, left, { takes: first, whole: 20 }, /givens.whole: not a member of the givens of part/],
    [uncut, { ...left, taken: 3 }, { takes: first }, /question.taken: must be from 1 to 2/],
    [uncut, left, { takes: [...first, ...second] }, /givens.takes: must hold at most 3/],
    [bar, left, { takes: first }, /figures\[0\]/],
    [undefined, left, { takes: first }, /scene: part-left reads a scene of fraction/],
    [flags, left, { takes: first }, /figures: part-left reads one figure, the whole/],
  ];
  for (const [s, question, givens, problem] of cases)
    assert.match(refused(s, question, givens).join("\n"), problem);
  const halves = scene({ shape: "circle", parts: ["blue", "blue"] });
  assert.deepEqual(refused(halves, left, { takes: first }), [
    "figures[0]: is cut into 2 parts, which would tell the whole; draw it uncut",
  ]);
  const options = ["3/5", "2/5", "6/10"].map((text) => ({ text }));
  assert.throws(
    () => prove("fraction", uncut, left, { takes: first }, { options }),
    /options\[2\]: 6\/10 is the same part as options\[0\], 3\/5/,
  );
});

test("part-left agrees with left-after of a whole that every step takes a whole number of", () => {
  const uncut = scene({ shape: "bar", color: "blue" });
  const steps = ["1/2", "1/3", { parts: 2, of: 5 }, { parts: 3, of: 4 }].flatMap((share) =>
    ["whole", "rest"].map((of) => ({ share, of })),
  );
  // 60 times 60 holds every share of a share here.
  const whole = 3600;
  let seen = 0;
  for (const a of steps)
    for (const b of steps)
      for (const taken of [undefined, 1, 2]) {
        const givens = { takes: [a, b] };
        const more = taken === undefined ? {} : { taken };
        let count: number;
        try {
          const found = answer(uncut, { ask: "left-after", ...more }, { ...givens, whole });
          count = (found as { number: number }).number;
        } catch {
          assert.match(
            refused(uncut, { ask: "part-left", ...more }, givens)[0]!,
            /all that is left/,
          );
          continue;
        }
        const { text } = answer(uncut, { ask: "part-left", ...more }, givens) as { text: string };
        const [top, bottom] = text.split("/").map(Number) as [number, number];
        assert.equal(top * whole, count * bottom, JSON.stringify(givens));
        seen++;
      }
  assert.ok(seen > 100);
});
