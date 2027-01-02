import assert from "node:assert/strict";
import { test } from "node:test";
import type { BitsScene } from "../src/kinds/bits.ts";
import { SceneError } from "../src/render.ts";
import { bitsSolver } from "../src/solve/bits.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { type Option, unread, type Value } from "../src/solve/proof.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("bits") as BitsScene[];
const ask = (scene: unknown, question: unknown, givens?: unknown) =>
  prove("bits", scene, question, givens);
const answer = (scene: unknown, question: unknown) => {
  const proof = ask(scene, question);
  assert.ok(proof.proved, `${JSON.stringify(question)}: ${JSON.stringify(proof)}`);
  return proof.answer;
};
const unproved = (scene: unknown, question: unknown) => {
  const proof = ask(scene, question);
  assert.ok(!proof.proved, `${JSON.stringify(question)}: ${JSON.stringify(proof)}`);
  return proof;
};
const refuses = (scene: unknown, question: unknown, problem: string, givens?: unknown) => {
  try {
    prove("bits", scene, question, givens);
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
const shown = { ask: "shown" };
const make = { ask: "make" };
const yes = { truth: true };
const no = { truth: false };

/** The task each gallery scene was drawn for: its question, its answer and four wrong options. */
const tasks: [number, object, Value, Option[]][] = [
  [0, shown, number(11), numbers(15, 12, 10, 4)],
  [1, make, text("8, 2 and 1"), texts("8 and 2", "4, 2 and 1", "8, 4 and 1", "8 and 1")],
  [2, shown, number(245), numbers(254, 542, 11, 425)],
  [3, { ask: "fewest", total: 13 }, number(3), numbers(2, 4, 5, 13)],
  [4, shown, number(6), numbers(8, 4, 7, 3)],
  [5, shown, number(21), numbers(31, 11, 23, 5)],
  [6, make, text("16, 2 and 1"), texts("16 and 2", "8, 4, 2 and 1", "16, 4 and 1", "16 and 1")],
  [7, { ask: "move", to: "largest" }, number(2305), numbers(1316, 2306, 1406, 2296)],
  [8, { ask: "pan", of: 3 }, text("left"), [...texts("right", "neither", "both"), undecided]],
  [9, { ask: "totals" }, number(15), numbers(16, 8, 14, 4)],
  [
    10,
    { ask: "make", total: 45 },
    text("A, C, D and F"),
    texts("A, B and F", "A, C and E", "B, C, D and F", "A, D and F"),
  ],
  [11, { ask: "totals" }, number(40), numbers(13, 27, 39, 80)],
  [12, { ask: "totals", beads: 3 }, number(10), numbers(3, 6, 9, 27)],
  [13, shown, number(90), numbers(75, 91, 45, 106)],
  [14, { ask: "fewest", total: 16 }, number(3), numbers(2, 4, 5, 6)],
  [15, { ask: "fewest" }, number(4), numbers(1, 2, 3, 5)],
  [16, { ask: "totals", on: 2 }, number(10), numbers(5, 20, 25, 31)],
  [17, shown, number(97), numbers(3, 342, 77, 92)],
  [18, { ask: "move", to: "smallest" }, number(1092), numbers(1091, 2091, 1191, 2082)],
  [19, { ask: "totals", pans: "one" }, number(15), numbers(8, 4, 16, 30)],
  [
    20,
    make,
    text("B, C, D and F"),
    texts("C, D and F", "A, B and F", "B, C and E", "A, C, D and F"),
  ],
  [21, { ask: "totals" }, number(15), numbers(16, 11, 14, 27)],
  [22, shown, number(23), numbers(31, 27, 40, 13)],
  [23, shown, number(53), numbers(8, 35, 50, 58)],
  [24, shown, number(52), numbers(16, 42, 53, 62)],
  [25, { ask: "totals", beads: 6 }, number(7), numbers(5, 6, 8, 12)],
  [26, { ask: "move", to: "largest" }, number(45), numbers(36, 27, 46, 44)],
  [27, { ask: "form", to: "difference", digits: 2 }, number(61), numbers(54, 64, 70, 81)],
  [28, { ask: "forms", digits: 2 }, number(9), numbers(12, 6, 8, 16)],
  [29, make, number(4), numbers(7, 3, 5, 40)],
  [30, { ask: "form", to: "largest", digits: 3 }, number(974), numbers(972, 947, 942, 249)],
  [
    31,
    { ask: "form", to: "smallest", digits: 3, parity: "even" },
    number(308),
    numbers(305, 350, 380, 530),
  ],
  [32, { ask: "form", to: "difference", digits: 3 }, number(446), numbers(396, 536, 401, 495)],
  [
    33,
    { ask: "form", to: "largest", digits: 4, parity: "even" },
    number(9742),
    numbers(9724, 9472, 7942, 2479),
  ],
  [34, { ask: "largest-left", strike: 2 }, number(8947), numbers(9847, 3897, 8194, 3947)],
  [35, { ask: "move", to: "largest" }, number(4904), numbers(4805, 3914, 31004, 4895)],
  [
    36,
    { ask: "form", to: "largest", digits: 4, keep: [{ leaves: { by: 5, left: 0 } }] },
    number(8650),
    numbers(8653, 8635, 8530, 6850),
  ],
  [
    37,
    { ask: "largest-left", strike: 4, keep: [{ parity: "even" }] },
    number(8392),
    numbers(8395, 9832, 8932, 7892),
  ],
  [38, { ask: "smallest-left", strike: 3 }, number(2013), numbers(1234, 2014, 143, 1023)],
  [
    39,
    { ask: "form", to: "largest", digits: 4, keep: [{ leaves: { by: 36, left: 0 } }] },
    number(8712),
    numbers(8742, 8721, 8172, 7812),
  ],
  [
    40,
    {
      ask: "form",
      to: "largest",
      digits: 4,
      keep: [{ leaves: { by: 8, left: 0 } }, { leaves: { by: 3, left: 0 } }],
    },
    number(6312),
    numbers(6321, 3216, 6132, 1632),
  ],
];

test("the task of every gallery scene is proved, and the gate holds its key among five options in every order", () => {
  assert.equal(tasks.length, gallery.length);
  for (const [n, question, key, others] of tasks) {
    assert.deepEqual(answer(gallery[n], question), key, `scene ${n}`);
    const task = { solver: "bits", scene: gallery[n], question, options: [key, ...others], key: 0 };
    for (const t of turns(task)) assert.deepEqual(checkTask(t), [], `scene ${n}`);
  }
});

test("which places make a total, how few, whether it can be made, and where a weight goes", () => {
  const rods = {
    kind: "bits",
    look: "rods",
    places: [
      { value: 10, beads: "?" },
      { value: 1, beads: 3 },
    ],
    total: 53,
  };
  assert.deepEqual(answer(rods, make), number(5));
  assert.deepEqual(answer(rods, { ask: "fewest" }), number(8));
  assert.deepEqual(answer(gallery[21], { ask: "can", total: 11 }), no);
  assert.deepEqual(answer(gallery[21], { ask: "can", total: 12 }), yes);
  assert.deepEqual(answer(gallery[8], { ask: "can" }), yes);
  for (const t of turns({
    solver: "bits",
    scene: gallery[21],
    question: { ask: "can", total: 11 },
    options: [no, yes],
    key: 0,
  }))
    assert.deepEqual(checkTask(t), []);
  assert.deepEqual(answer(gallery[8], { ask: "pan", of: 9 }), text("right"));
  assert.deepEqual(answer(gallery[15], { ask: "pan", of: 9 }), text("left"));
  assert.deepEqual(answer(gallery[15], { ask: "fewest" }), number(4));
  assert.deepEqual(answer(gallery[19], { ask: "totals" }), number(15));
  const labelled = {
    kind: "bits",
    look: "weights",
    thing: "food.cheese",
    mass: 2,
    places: [
      { value: 1, label: "X" },
      { value: 3, label: "Y" },
    ],
  };
  assert.deepEqual(answer(labelled, { ask: "pan", of: "X" }), text("left"));
  // Two weights of one value are told apart only by their labels.
  refuses(
    { ...labelled, places: [{ value: 1 }, { value: 1 }] },
    { ask: "pan", of: 1 },
    "question.of: must be a weight's label, or a value no other weight has",
  );
});

test("a question the places answer in several ways, or in none, is not proved", () => {
  const fib = {
    ...gallery[14]!,
    places: gallery[14]!.places.map((p) => ({ ...p, on: "?" })),
    total: 8,
  };
  const two = unproved(fib, make);
  assert.deepEqual(two.candidates, texts("8", "3 and 5", "1, 2 and 5"));
  assert.equal(two.why, '3 ways answer "8", "3 and 5", and "1, 2 and 5"');
  assert.deepEqual(answer(fib, { ask: "fewest" }), number(1));
  const none = unproved(gallery[3], { ask: "fewest", total: 19 });
  assert.equal(none.why, "no way of the places makes the total");
  assert.equal(
    unproved(gallery[3], { ask: "make", total: 19 }).why,
    "no way of the places makes the total",
  );
  const pair = {
    kind: "bits",
    look: "weights",
    thing: "food.cheese",
    mass: 3,
    places: [{ value: 1 }, { value: 2 }, { value: 3 }],
  };
  const either = unproved(pair, { ask: "pan", of: 3 });
  assert.deepEqual(either.candidates, texts("right", "neither"));
  const heavy = { ...pair, mass: 9 };
  assert.equal(
    unproved(heavy, { ask: "pan", of: 3 }).why,
    "no way of the weights weighs the thing",
  );
  assert.equal(unproved(heavy, { ask: "fewest" }).why, "no way of the places makes the total");
  assert.deepEqual(answer(heavy, { ask: "can" }), no);
});

test("each wrong question or givens is refused with its path", () => {
  const rods = gallery[12]!;
  const cases: [unknown, unknown, string, unknown?][] = [
    [gallery[0], { ask: "guess" }, "question.ask: must be one of"],
    [gallery[0], { ask: "shown", total: 3 }, "question.total: not a member"],
    [gallery[0], shown, "givens.x: not a member", { x: 1 }],
    [
      gallery[1],
      shown,
      'question.ask: shown reads the number the places show, and the scene\'s total is not "?"',
    ],
    [
      gallery[8],
      shown,
      'question.ask: shown reads the number the places show, and the scene\'s mass is not "?"',
    ],
    [gallery[8], make, "question.ask: make reads cards, lamps or rods; ask pan of weights"],
    [
      gallery[0],
      make,
      "question.ask: make needs a total to make, in the scene or as question.total",
    ],
    [
      gallery[1],
      { ask: "make", total: 5 },
      "question.total: the scene shows the places' states or a total already",
    ],
    [gallery[3], { ask: "fewest", total: 0 }, "question.total: must be from 1 to 99999"],
    [rods, { ask: "make", total: 5 }, 'question.ask: make reads the beads of one rod with "?"'],
    [
      gallery[11],
      { ask: "fewest" },
      "question.ask: fewest weighs the thing, and the scene shows none of a known mass",
    ],
    [
      gallery[4],
      { ask: "can" },
      "question.ask: can weighs the thing, and the scene shows none of a known mass",
    ],
    [
      { ...gallery[8]!, places: [{ value: 1, pan: "right" }, { value: 3 }, { value: 9 }] },
      { ask: "fewest" },
      "question.ask: fewest places the weights, so they lie beside the balance",
    ],
    [gallery[8], { ask: "fewest", total: 3 }, "question.total: the thing's mass is the total"],
    [
      gallery[8],
      { ask: "totals" },
      "question.ask: totals counts what the weights weigh, and the scene shows a thing",
    ],
    [
      gallery[0],
      { ask: "totals" },
      "question.ask: totals counts what the places can show, and the scene shows their states",
    ],
    [rods, { ask: "totals" }, "question.beads: give how many beads, as 3"],
    [rods, { ask: "totals", beads: 28 }, "question.beads: must be from 1 to 27"],
    [gallery[9], { ask: "totals", beads: 2 }, "question.beads: only rods have beads"],
    [gallery[9], { ask: "totals", on: 5 }, "question.on: must be from 1 to 4"],
    [rods, { ask: "totals", beads: 2, on: 1 }, "question.on: only cards and lamps are on"],
    [gallery[9], { ask: "totals", pans: "one" }, "question.pans: only weights have pans"],
    [gallery[11], { ask: "totals", pans: "two" }, "question.pans: must be one of one, both"],
    [gallery[9], { ask: "pan", of: 1 }, "question.ask: pan reads weights"],
    [
      gallery[8],
      { ask: "pan", of: 5 },
      "question.of: must be a weight's label, or a value no other weight has",
    ],
    [
      gallery[9],
      { ask: "move", to: "largest" },
      "question.ask: move reads rods that show their beads",
    ],
    [rods, { ask: "move", to: "largest" }, "question.ask: move reads rods that show their beads"],
    [gallery[7], { ask: "move", to: "middle" }, "question.to: must be one of largest, smallest"],
  ];
  for (const [scene, question, problem, givens] of cases) refuses(scene, question, problem, givens);
});

test("a task with no scene is refused, but by the questions that the givens alone answer", () => {
  const alone = ["fewest-weights-to", "fewest-rounds", "fewest-tests", "most-told"];
  for (const a of bitsSolver.questions.filter((q) => !alone.includes(q)))
    assert.ok(
      bitsSolver
        .check({ ask: a }, undefined, undefined)
        .includes(
          `scene: ${a} reads a scene of bits, its places and their values, and the task has none`,
        ),
      a,
    );
  assert.equal(bitsSolver.solve(undefined, { ask: "shown" }, undefined).proved, false);
});

test("the reads cover every fact of the places: each place, and the total or the mass", () => {
  for (const [n, question] of tasks) {
    const proof = ask(gallery[n], question);
    assert.deepEqual(unread(bitsSolver.facts(gallery[n]!), proof.reads), [], `scene ${n}`);
  }
  assert.deepEqual(bitsSolver.facts(gallery[1]!), [
    "places[0]",
    "places[1]",
    "places[2]",
    "places[3]",
    "total",
  ]);
  assert.deepEqual(bitsSolver.facts(gallery[0]!), [
    "places[0]",
    "places[1]",
    "places[2]",
    "places[3]",
  ]);
  assert.deepEqual(bitsSolver.facts(gallery[8]!), ["places[0]", "places[1]", "places[2]", "mass"]);
});

test("form and forms lay digit cards into numbers, none of two digits starting with 0", () => {
  const cards = gallery[27]; // 1, 0, 7
  assert.deepEqual(answer(cards, { ask: "form", to: "largest", digits: 2 }), number(71));
  assert.deepEqual(answer(cards, { ask: "form", to: "smallest", digits: 2 }), number(10));
  assert.deepEqual(
    answer(cards, { ask: "form", to: "largest", digits: 2, parity: "even" }),
    number(70),
  );
  assert.deepEqual(
    answer(cards, { ask: "form", to: "smallest", digits: 3, parity: "odd" }),
    number(107),
  );
  assert.deepEqual(answer(cards, { ask: "forms", digits: 2, parity: "odd" }), number(2));
  const alike = { kind: "bits", look: "cards", places: [{ value: 5 }, { value: 5 }, { value: 2 }] };
  assert.deepEqual(answer(alike, { ask: "forms", digits: 2 }), number(3));
  // A 0 card alone is the number 0.
  assert.deepEqual(answer(cards, { ask: "form", to: "smallest", digits: 1 }), number(0));
  assert.deepEqual(answer(cards, { ask: "forms", digits: 1, parity: "even" }), number(1));
  assert.deepEqual(ask(cards, { ask: "forms", digits: 1 }).reads, [
    "places[0]",
    "places[1]",
    "places[2]",
  ]);
});

test("form and forms are refused cards that are no digits, or that make no such number", () => {
  const cards = gallery[27];
  refuses(
    cards,
    { ask: "form", to: "middle", digits: 2 },
    "question.to: must be one of largest, smallest, difference",
  );
  refuses(
    cards,
    { ask: "forms", digits: 2, parity: "both" },
    "question.parity: must be one of even, odd",
  );
  refuses(cards, { ask: "forms", digits: 5 }, "question.digits: must be from 1 to 4");
  refuses(cards, { ask: "forms", digits: 4 }, "question.digits: there are only 3 cards");
  refuses(
    gallery[23],
    { ask: "forms", digits: 2 },
    "question.ask: forms lays digit cards, and the scene shows rods",
  );
  refuses(
    gallery[0],
    { ask: "forms", digits: 2 },
    "question.ask: forms lays digit cards, every one face up with no total and no dots",
  );
  const big = { kind: "bits", look: "cards", places: [{ value: 12 }, { value: 3 }] };
  refuses(
    big,
    { ask: "form", to: "largest", digits: 2 },
    "places[0].value: form lays digit cards, 0 to 9",
  );
  const zeros = { kind: "bits", look: "cards", places: [{ value: 0 }, { value: 0 }] };
  refuses(zeros, { ask: "forms", digits: 2 }, "question.digits: the cards make no such number");
});

const digits = (...values: number[]) => ({
  kind: "bits",
  look: "cards",
  places: values.map((value) => ({ value })),
});
const sharedBy = (by: number, left = 0) => ({ leaves: { by, left } });

test("form keeps the numbers that pass one or two tests of the whole number", () => {
  const form = (to: string, k: number, ...keep: object[]) => ({ ask: "form", to, digits: k, keep });
  assert.deepEqual(answer(digits(5, 0, 7, 2), form("smallest", 4, sharedBy(5))), number(2075));
  assert.deepEqual(answer(digits(7, 2, 9, 6), form("largest", 3, sharedBy(9))), number(972));
  // 972 and 279 are the ends of the numbers that 9 shares.
  assert.deepEqual(answer(digits(7, 2, 9, 6), form("difference", 3, sharedBy(9))), number(693));
  assert.deepEqual(
    answer(digits(7, 2, 9, 6), form("largest", 3, sharedBy(9), { parity: "odd" })),
    number(927),
  );
  assert.deepEqual(
    answer(digits(5, 0, 7, 2), form("largest", 2, { "less-than": 70 }, { "has-digit": 5 })),
    number(57),
  );
  refuses(
    digits(5, 0, 7, 2),
    { ...form("largest", 2, sharedBy(5)), parity: "odd" },
    'question.parity: stands among the tests of keep, as {"parity": "even"}',
  );
  refuses(
    digits(5, 0, 7, 2),
    form("largest", 2, { color: "red" }),
    "question.keep[0]: a number is kept by a test of a number",
  );
  refuses(
    digits(5, 0, 7, 2),
    form("largest", 2, sharedBy(5, 5)),
    "question.keep[0].leaves.left: must be from 0 to 4",
  );
  refuses(digits(5, 0, 7, 2), form("largest", 2), "question.keep: must hold at least 1");
  refuses(
    digits(1, 4, 7),
    form("largest", 3, sharedBy(9)),
    "question.digits: the cards make no such number",
  );
  refuses(
    digits(1, 4, 7),
    { ask: "forms", digits: 2, keep: [sharedBy(2)] },
    "question.keep: not a member of a question forms",
  );
});

test("largest-left and smallest-left take cards out of the row and keep the order of the rest", () => {
  const row = digits(3, 8, 2, 9, 1, 5);
  assert.deepEqual(answer(row, { ask: "largest-left", strike: 2 }), number(8915));
  assert.deepEqual(answer(row, { ask: "smallest-left", strike: 2 }), number(2915));
  assert.deepEqual(
    answer(row, { ask: "largest-left", strike: 3, keep: [{ parity: "even" }] }),
    number(382),
  );
  assert.deepEqual(answer(digits(4, 0, 2), { ask: "smallest-left", strike: 1 }), number(40));
  assert.deepEqual(answer(digits(1, 0, 0, 2), { ask: "smallest-left", strike: 1 }), number(100));
  assert.deepEqual(
    ask(row, { ask: "largest-left", strike: 2 }).reads,
    row.places.map((_, i) => `places[${i}]`),
  );
  for (const t of turns({
    solver: "bits",
    scene: row,
    question: { ask: "largest-left", strike: 2 },
    options: numbers(8915, 9815, 3895, 9851, 8295),
    key: 0,
  }))
    assert.deepEqual(checkTask(t), []);
});

test("a number left agrees with every choice of the cards that stay", () => {
  for (const values of [
    [2, 7, 0, 4, 7],
    [9, 0, 5, 1, 3, 3],
    [6, 1, 8, 0, 2, 7, 5, 4],
  ])
    for (let strike = 1; strike <= 5; strike++) {
      const stay = values.length - strike;
      if (stay < 2 || stay > 4) continue;
      for (const keep of [undefined, [sharedBy(3)], [{ parity: "odd" }, sharedBy(4, 3)]]) {
        const found: number[] = [];
        for (let mask = 0; mask < 2 ** values.length; mask++) {
          const kept = values.filter((_, i) => (mask >> i) & 1);
          if (kept.length !== stay || kept[0] === 0) continue;
          const k = kept.reduce((n, d) => n * 10 + d, 0);
          if (keep?.length === 1 && k % 3 !== 0) continue;
          if (keep?.length === 2 && k % 4 !== 3) continue;
          found.push(k);
        }
        const more = { strike, ...(keep ? { keep } : {}) };
        const name = JSON.stringify({ values, ...more });
        if (found.length === 0) {
          refuses(digits(...values), { ask: "largest-left", ...more }, "question.strike: no such");
          continue;
        }
        const get = (which: string) => answer(digits(...values), { ask: which, ...more });
        assert.deepEqual(get("largest-left"), number(Math.max(...found)), name);
        assert.deepEqual(get("smallest-left"), number(Math.min(...found)), name);
      }
    }
});

test("largest-left is refused cards that are no digits, and a strike that leaves no number", () => {
  const left = (strike: unknown, more: object = {}) => ({ ask: "largest-left", strike, ...more });
  refuses(digits(3, 8, 2), left(0), "question.strike: must be from 1 to 5");
  refuses(digits(3, 8, 2), left(undefined), "question.strike: must be a whole number");
  refuses(
    digits(3, 8, 2),
    left(2),
    "question.strike: 2 of 3 cards taken out leaves 1; a number of two to four is left",
  );
  refuses(digits(3, 8), left(4), "question.strike: 4 of 2 cards taken out leaves 0;");
  refuses(digits(3, 8, 2, 1, 1, 6), left(1), "question.strike: 1 of 6 cards taken out leaves 5;");
  refuses(digits(0, 0, 2), left(1), "question.strike: no such number is left");
  refuses(
    digits(3, 8, 1),
    left(1, { keep: [{ parity: "even" }, { "more-than": 40 }] }),
    "question.strike: no such number is left",
  );
  refuses(
    digits(3, 8, 1),
    left(1, { keep: [{ shape: "circle" }] }),
    "question.keep[0]: a number is kept by a test of a number",
  );
  refuses(digits(3, 12, 1), left(1), "places[1].value: largest-left reads digit cards, 0 to 9");
  refuses(
    { ...digits(3, 8, 1), dots: true },
    left(1),
    "question.ask: largest-left reads digit cards, every one face up with no total and no dots",
  );
  refuses(
    { kind: "bits", look: "lamps", places: [{ value: 3 }, { value: 2 }, { value: 1 }] },
    left(1),
    "question.ask: largest-left reads digit cards, and the scene shows lamps",
  );
  refuses(digits(3, 8, 1), left(1), "givens.keep: not a member", { keep: [] });
});

const weights = (...values: number[]) => ({
  kind: "bits",
  look: "weights",
  places: values.map((value) => ({ value })),
});

test("first-not finds the smallest mass the weights cannot weigh, reading every weight", () => {
  const both = { ask: "first-not", pans: "both" };
  const one = { ask: "first-not", pans: "one" };
  const proof = ask(weights(1, 3, 10), both);
  assert.deepEqual(proof, {
    proved: true,
    answer: { number: 5 },
    reads: ["places[0]", "places[1]", "places[2]"],
  });
  assert.deepEqual(answer(weights(1, 4, 9), both), number(2));
  assert.deepEqual(answer(weights(1, 3, 8, 24), both), number(37));
  assert.deepEqual(answer(weights(2, 3), both), number(4));
  assert.deepEqual(answer(weights(2, 3), one), number(1));
  assert.deepEqual(answer(weights(1, 2, 4), one), number(8));
  assert.deepEqual(answer(weights(1, 3, 9, 27), { ask: "first-not" }), number(41));
});

test("first-not agrees with laying every weight on every pan", () => {
  for (const values of [
    [1, 1],
    [1, 3, 7],
    [2, 5, 6],
    [1, 2, 6, 20],
    [1, 3, 9, 26, 80, 200],
  ])
    for (const pans of ["one", "both"]) {
      const sides = pans === "one" ? [0, 1] : [-1, 0, 1];
      const made = (mass: number, from = 0): boolean =>
        from === values.length
          ? mass === 0
          : sides.some((side) => made(mass - side * values[from]!, from + 1));
      let least = 1;
      while (made(least)) least++;
      assert.deepEqual(answer(weights(...values), { ask: "first-not", pans }), number(least));
    }
});

test("first-not is refused a thing or a weight on the pans, and places that are no weights", () => {
  refuses(
    gallery[9],
    { ask: "first-not" },
    "question.ask: first-not reads weights, and the scene shows cards",
  );
  refuses(
    weights(1, 3),
    { ask: "first-not", pans: "three" },
    "question.pans: must be one of one, both",
  );
  refuses(
    gallery[8],
    { ask: "first-not" },
    "question.ask: first-not asks what the weights can weigh, so nothing stands on the pans",
  );
});

test("fewest-weights-to is the fewest weights that weigh every mass up to one", () => {
  const fewest = (to: number, pans?: string) => {
    const proof = prove(
      "bits",
      undefined,
      { ask: "fewest-weights-to", ...(pans && { pans }) },
      { to },
    );
    return proof.proved ? (proof.answer as { number: number }).number : proof.why;
  };
  assert.deepEqual([fewest(40, "both"), fewest(40, "one")], [4, 6]);
  assert.deepEqual([fewest(41), fewest(63, "one"), fewest(64, "one")], [5, 6, 7]);
  assert.deepEqual([fewest(13, "both"), fewest(13, "one")], [3, 4]);
  assert.deepEqual([fewest(2, "both"), fewest(10000, "both"), fewest(10000, "one")], [2, 10, 14]);
  // Up to three weights chosen in every way: none fewer than the answer reaches the mass.
  const reach = { one: [0, 0, 0, 0], both: [0, 0, 0, 0] };
  for (const pans of ["one", "both"] as const)
    for (let a = 1; a <= 14; a++)
      for (let b = 0; b <= 14; b++)
        for (let c = 0; c <= 14; c++) {
          const values = [a, b, c].filter((v) => v > 0);
          const proof = prove("bits", weights(...values, ...(values.length < 2 ? [a] : [])), {
            ask: "first-not",
            pans,
          });
          if (values.length < 2 || !proof.proved) continue;
          const to = (proof.answer as { number: number }).number - 1;
          reach[pans][values.length] = Math.max(reach[pans][values.length]!, to);
        }
  assert.deepEqual(reach, { one: [0, 0, 3, 7], both: [0, 0, 4, 13] });
  for (const pans of ["one", "both"] as const)
    for (const k of [2, 3]) {
      assert.equal(fewest(reach[pans][k]!, pans), k);
      assert.equal(fewest(reach[pans][k]! + 1, pans), k + 1);
    }
  refuses(
    weights(1, 3),
    { ask: "fewest-weights-to" },
    "scene: fewest-weights-to asks of weights chosen freely; it takes no scene",
    { to: 4 },
  );
  refuses(undefined, { ask: "fewest-weights-to" }, 'givens: must be an object, as {"to": 40}');
  refuses(
    undefined,
    { ask: "fewest-weights-to", pans: "both" },
    "givens.to: must be from 2 to 10000",
    { to: 1 },
  );
});
