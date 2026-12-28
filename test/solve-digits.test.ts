import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { keeps, type NumberClue } from "../src/solve/clues.ts";
import { dead, leftBy, ordered, placesAre, sumIs, tallied } from "../src/solve/digits.ts";
import { prove } from "../src/solve/index.ts";
import { examples } from "./uses.ts";

type Obj = Record<string, unknown>;
const proofOf = (ask: string, givens: Obj) => prove("enumerate", undefined, { ask }, givens);
const told = (ask: string, givens: Obj) => {
  const proof = proofOf(ask, givens);
  return proof.proved ? proof.answer : proof;
};
const refused = (kind: string, scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove(kind, scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const no = (ask: string, givens: Obj) => refused("enumerate", undefined, { ask }, givens);

const clues: NumberClue[][] = [
  [{ "digit-sum": 7 }, { parity: "even" }],
  [{ different: true }, { "ends-in": 5 }],
  [{ "has-digit": 9 }, { leaves: { by: 11, left: 3 } }],
  [{ "more-than": 23456 }, { "less-than": 31000 }, { leaves: { by: 97, left: 0 } }],
  [
    { place: "ten-thousands", is: 4 },
    { place: "ones", more: 3, of: "tens" },
  ],
  [{ place: "hundreds", times: 2, of: "thousands" }, { "digit-sum": 20 }],
];

test("numbers judged by their digits are those a search one by one keeps", () => {
  const [from, to] = [9_876, 45_678];
  for (const keep of clues) {
    const name = JSON.stringify(keep);
    const [whole, range] = [
      { places: 5, keep },
      { from, to, keep },
    ];
    // A clue of a place is asked of numbers of one length.
    const asked = keep.some((c) => "place" in c) ? [whole] : [whole, range];
    for (const given of asked) {
      const [low, high] = given === whole ? [10_000, 99_999] : [from, to];
      const all: number[] = [];
      for (let n = low; n <= high; n++) if (keep.every((c) => keeps(c, n))) all.push(n);
      assert.ok(all.length > 1, name);
      if (keep.length < 3)
        assert.deepEqual(told("how-many-numbers", given), { number: all.length }, name);
      assert.deepEqual(told("smallest-number", given), { number: all[0] }, name);
      assert.deepEqual(told("largest-number", given), { number: all.at(-1) }, name);
      const only = proofOf("only-number", given);
      assert.ok(!only.proved && only.why.startsWith(`${all.length} numbers keep every clue`), name);
      assert.deepEqual(
        only.candidates,
        all.slice(0, 10).map((number) => ({ number })),
        name,
      );
    }
  }
});

test("a number of six digits is told by its clues, and a range of a million is counted", () => {
  assert.deepEqual(
    told("largest-number", {
      places: 6,
      keep: [{ different: true }, { leaves: { by: 9, left: 0 } }],
    }),
    { number: 987651 },
  );
  assert.deepEqual(
    told("how-many-numbers", { from: 1, to: 1_000_000, keep: [{ "digit-sum": 5 }] }),
    {
      number: 252,
    },
  );
  assert.deepEqual(
    told("how-many-numbers", {
      from: 1,
      to: 1_000_000,
      keep: [{ leaves: { by: 4, left: 0 } }, { leaves: { by: 6, left: 0 } }],
      match: "one",
    }),
    { number: 250_000 - 83_333 + 166_666 - 83_333 },
  );
});

test("cards make numbers of many digits, each card once or again", () => {
  assert.deepEqual(told("how-many-numbers", { digits: [0, 1, 2, 3, 4], places: 5 }), {
    number: 96,
  });
  assert.deepEqual(told("how-many-numbers", { digits: [0, 1, 2], places: 6, repeat: true }), {
    number: 486,
  });
  assert.deepEqual(
    told("how-many-numbers", {
      digits: [1, 2, 3, 4, 5, 6],
      places: 6,
      keep: [{ leaves: { by: 5, left: 0 } }],
    }),
    { number: 120 },
  );
  assert.deepEqual(told("how-many-numbers", { digits: [3, 0], places: 2 }), { number: 1 });
});

test("clues of a whole number, and clues that tell too many numbers apart, are refused past 10 000", () => {
  assert.deepEqual(no("largest-number", { from: 1, to: 20_000, keep: [{ "goes-into": 36 }] }), [
    "givens.keep[0]: reads the whole number, which is tried up to 10000 one by one; ask it of fewer numbers",
  ]);
  const apart = [{ leaves: { by: 9_999, left: 1 } }, { leaves: { by: 9_973, left: 1 } }];
  assert.deepEqual(no("how-many-numbers", { places: 6, keep: apart }), [
    "givens.keep: the clues together tell too many numbers apart to judge them by their digits; give fewer, or fewer numbers",
  ]);
  assert.deepEqual(
    no("largest-number", { from: 1, to: 100_000, keep: [{ "more-than": 0 }, { parity: "odd" }] }),
    ["givens.keep[0]: every number from 1 to 100000 keeps it, so it tells nothing"],
  );
});

test("a judge drops a number as soon as no digit after it can mend it", () => {
  assert.equal(sumIs(3).step(2, 2, 0), dead);
  assert.equal(ordered(500, 3, (sign) => sign < 0).step(1, 6, 2), dead);
  // A number shorter than the bound is below it, and one longer above.
  assert.equal(ordered(500, 2, (sign) => sign < 0).start, 0);
  assert.equal(ordered(500, 4, (sign) => sign < 0).start, dead);
  const tens = placesAre([1], ([d]) => d === 7);
  const [even] = [leftBy(2, 0)];
  const kept = tallied([2], {}, () => ({ bounds: [tens], clues: [even!] }))!;
  assert.deepEqual(
    kept.map((t) => ({ ...t, low: t.low.slice(0, 2) })),
    [
      { kept: [true], count: 5, low: [70, 72], high: 78 },
      { kept: [false], count: 5, low: [71, 73], high: 79 },
    ],
  );
});

test("which-digit finds the digit that every mark stands for", () => {
  const by = (number: string, divisor: number) => ({
    number,
    keep: [{ leaves: { by: divisor, left: 0 } }],
  });
  assert.deepEqual(told("which-digit", by("7?32", 11)), { number: 8 });
  assert.deepEqual(told("which-digit", by("1?2?", 11)), { number: 7 });
  assert.deepEqual(proofOf("which-digit", by("7?32", 3)), {
    proved: false,
    candidates: [{ number: 0 }, { number: 3 }, { number: 6 }, { number: 9 }],
    why: "4 digits fit: 0, 3, 6, 9",
    reads: [],
  });
  assert.deepEqual(proofOf("which-digit", by("?1", 10)), {
    proved: false,
    candidates: [],
    why: "no digit makes the number keep every clue",
    reads: [],
  });
  // A mark at the front is no 0, though 021 is shared by 7 too.
  assert.deepEqual(told("which-digit", by("?21", 7)), { number: 7 });
  const form =
    'givens.number: must be 2 to 9 digits, "?" for the one to find, as "7?32", no 0 first';
  for (const number of ["732", "?", "0?2", "12345678?0", "a?", 73])
    assert.deepEqual(
      no("which-digit", { number, keep: [{ parity: "even" }] }),
      [form],
      `${number}`,
    );
  assert.deepEqual(no("which-digit", { number: "7?", keep: [] }), [
    "givens.keep: must hold at least 1",
  ]);
});

test("how-many-chosen counts the ways to choose some of a group, in order or not", () => {
  const chosen = (count: number, size: number, more: Obj = {}) =>
    told("how-many-chosen", { count, size, ...more });
  assert.deepEqual(chosen(10, 3), { number: 120 });
  assert.deepEqual(chosen(10, 3, { ordered: true }), { number: 720 });
  assert.deepEqual(chosen(100, 98), { number: 4950 });
  assert.deepEqual(chosen(7, 7), { number: 1 });
  assert.deepEqual(no("how-many-chosen", { count: 5, size: 6 }), [
    "givens.size: 6 cannot be chosen of 5",
  ]);
  assert.deepEqual(no("how-many-chosen", { count: 100, size: 50 }), [
    "givens.size: more than 1000000 ways; choose fewer, or of fewer",
  ]);
  assert.deepEqual(no("how-many-chosen", { count: 101, size: 1, ordered: 1 }).length, 2);
});

test("things in no order kept are ordered up to ten, and with rules up to seven", () => {
  const things = [..."ABCDEFGHIJ"];
  assert.deepEqual(told("how-many-orders", { things }), { number: 3_628_800 });
  const rules = [{ who: "A", is: "not-at", place: "left-end" }];
  assert.deepEqual(told("how-many-orders", { things: things.slice(0, 7), rules }), {
    number: 4320,
  });
  assert.deepEqual(no("how-many-orders", { things: things.slice(0, 8), rules }), [
    "givens.things: must hold at most 7",
  ]);
});

test("a digit is counted from one number to another a million apart", () => {
  const written = (from: number, to: number, digit?: number) => {
    const all = Array.from({ length: to - from + 1 }, (_, i) => String(from + i)).join("");
    return digit === undefined ? all.length : all.split(String(digit)).length - 1;
  };
  for (const [from, to] of [
    [1, 9],
    [95, 1_203],
    [990, 20_100],
    [1, 100_000],
  ] as const)
    for (const digit of [undefined, 0, 1, 9])
      assert.deepEqual(
        told("times-written", { from, to, ...(digit === undefined ? {} : { digit }) }),
        { number: written(from, to, digit) },
        `${from} to ${to}: ${digit}`,
      );
  assert.deepEqual(told("times-written", { from: 1, to: 1_000_000, digit: 7 }), {
    number: 600_000,
  });
});

const column = (
  operator: string,
  operands: (string | number)[],
  result: string | number,
  more = {},
) => ({
  kind: "column",
  operator,
  operands,
  result,
  ...more,
});
const filled = (scene: unknown, question: Obj) => {
  const proof = prove("column", scene, question);
  return proof.proved ? proof.answer : proof;
};

test("a column of six digits, of ten letters or with its partial products is filled", () => {
  const sum = column("+", ["SEND", "MORE"], "MONEY");
  assert.deepEqual(filled(sum, { ask: "number", row: "result" }), { number: 10652 });
  assert.deepEqual(filled(sum, { ask: "letter", letter: "Y" }), { number: 2 });
  const turning = column("×", ["1ABCDE", 3], "ABCDE1");
  assert.deepEqual(filled(turning, { ask: "number", row: 0 }), { number: 142857 });
  const long = examples("column").at(-1);
  assert.deepEqual(prove("column", long, { ask: "number", row: 0 }).reads, [
    "operands[0]",
    "operands[1]",
    "partials[0]",
    "partials[1]",
    "result",
  ]);
  const less = column("-", ["_00000", "123456"], "2_6__4");
  assert.deepEqual(filled(less, { ask: "number", row: 0 }), { number: 400000 });
});

test("the partial products hold a product a filling of its rows alone would let through", () => {
  // Each partial is the first number times one digit of the second, the ones first.
  const free = column("×", ["_2", "_3"], "___");
  const held = column("×", ["_2", "_3"], "___", { partials: ["__6", "_4"] });
  let [all, kept] = [0, 0];
  for (let a = 12; a < 100; a += 10)
    for (let b = 13; b < 100; b += 10) {
      if (String(a * b).length !== 3) continue;
      all++;
      const [ones, tens] = [String(a * 3), String(a * Math.floor(b / 10))];
      if (/^..6$/.test(ones) && /^.4$/.test(tens)) kept++;
    }
  assert.deepEqual(filled(free, { ask: "fillings" }), { number: all });
  assert.deepEqual(filled(held, { ask: "fillings" }), { number: kept });
  // A row longer than the product can be ends in an empty place, which no digit but 0 fills.
  for (const [operands, result, more] of [
    [["1_", "_"], "5____", {}],
    [["1_", "2"], "______", {}],
    [["12", "1_"], "___", { partials: ["__", "9____"] }],
  ] as const)
    assert.deepEqual(
      refused("column", column("×", [...operands], result, more), { ask: "fillings" }),
      ["scene: no filling makes it hold, so there is nothing to count"],
      result,
    );
  const wrong = column("×", [12, "_3"], "___", { partials: [36, "_5"] });
  assert.ok("why" in filled(wrong, { ask: "number", row: 1 }));
});

test("an open row names ten answers and how many more there are", () => {
  const proof = prove("column", column("+", ["__", "_"], "__"), { ask: "number", row: 0 });
  assert.ok(!proof.proved && proof.candidates.length === 10);
  assert.match(proof.why, / 10 or .* or 19, or \d+ more$/);
});
