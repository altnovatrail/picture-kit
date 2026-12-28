import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { keeps, type NumberClue } from "../src/solve/clues.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { sumOf } from "../src/solve/sum-text.ts";
import { turns } from "./uses.ts";

type Obj = Record<string, unknown>;
const proofOf = (ask: string, givens: Obj, options?: unknown[]) =>
  prove("enumerate", undefined, { ask }, givens, options && { options });
const told = (ask: string, givens: Obj, options?: unknown[]) => {
  const proof = proofOf(ask, givens, options);
  return proof.proved ? proof.answer : proof;
};
/** found is the number a question answers. */
const found = (ask: string, givens: Obj, options?: unknown[]) => {
  const answer = told(ask, givens, options);
  assert.ok("number" in answer, JSON.stringify([ask, givens, answer]));
  return answer.number;
};
const no = (ask: string, givens: Obj, options?: unknown[]) => {
  try {
    proofOf(ask, givens, options);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
/** wrong is what is said of one clue asked of three-digit numbers. */
const wrong = (clue: unknown) =>
  no("only-number", { places: 3, keep: [clue] }).map((p) => p.replace("givens.keep[0]", "clue"));
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const texts = (...ts: string[]) => ts.map((text) => ({ text }));
const range = (from: number, to: number, ...keep: NumberClue[]) => ({ from, to, keep });
const whole = (places: number, ...keep: NumberClue[]) => ({ places, keep });
/** all are the numbers of a range that keep a clue, as the solver counts and lists them. */
const all = (givens: { keep: NumberClue[] } & Obj) => {
  const proof = proofOf("only-number", givens);
  if (proof.proved) return [(proof.answer as { number: number }).number];
  assert.equal(proof.candidates.length, found("how-many-numbers", givens));
  return proof.candidates.map((c) => (c as { number: number }).number);
};

test("each clue finds the numbers of its topic", () => {
  assert.equal(
    found(
      "only-number",
      whole(3, { "digit-product": 96 }, { "digit-sum": 15 }, { turned: { more: 396 } }),
    ),
    438,
  );
  assert.equal(found("smallest-number", range(1, 9999, { "digit-product": 120 })), 358);
  assert.deepEqual(all(whole(3, { "times-digit-sum": 11 })), [198]);
  assert.deepEqual(all(whole(2, { "times-digit-sum": 7 })), [21, 42, 63, 84]);
  assert.deepEqual(
    all(whole(2, { "times-digit-sum": 1, more: 45 })),
    [50, 51, 52, 53, 54, 55, 56, 57, 58, 59],
  );
  assert.deepEqual(all(range(1, 10_000, { struck: { place: "last", less: 1759 } })), [1954]);
  assert.deepEqual(all(whole(3, { struck: { place: "first", times: 9 } })), [225, 450, 675]);
  assert.deepEqual(all(range(1, 10_000, { struck: { place: "last", less: 342 } })), [379, 380]);
  assert.deepEqual(
    all(range(1, 10_000, { struck: { place: "last", less: 342 } }, { "ends-in": 0 })),
    [380],
  );
  assert.equal(found("smallest-number", range(2333, 9999, { turned: { more: 0 } })), 2442);
  const tries = [
    { number: "245", placed: 0, moved: 0 },
    { number: "986", placed: 0, moved: 2 },
    { number: "643", placed: 2, moved: 0 },
  ].map((tried) => ({ tried }));
  assert.equal(found("only-number", whole(3, { different: true }, ...tries)), 693);
  assert.equal(found("largest-number", range(1, 1000, { shares: { by: 12, each: 15 } })), 191);
  const rest = range(1, 1000, { shares: { by: 8, each: "rest" } });
  assert.equal(found("largest-number", rest), 63);
  assert.equal(found("how-many-numbers", rest), 7);
});

test("primes, divisors, what two numbers share and squares tell a number", () => {
  const prime = { prime: true } as const;
  assert.equal(found("which-keeps", { keep: [prime] }, numbers(51, 57, 59, 77, 91)), 59);
  assert.equal(found("only-number", range(84, 96, prime)), 89);
  assert.equal(found("largest-number", range(1, 2310, { "goes-into": 2310 }, prime)), 11);
  assert.equal(found("smallest-number", range(1, 10, prime)), 2);
  assert.equal(found("smallest-number", range(1, 100, { divisors: 6 })), 12);
  assert.equal(found("smallest-number", range(1, 100, { divisors: 12 })), 60);
  assert.deepEqual(all(range(1, 100, { divisors: 3 })), [4, 9, 25, 49]);
  assert.deepEqual(all(range(1, 100, { divisors: 1 })), [1]);
  const both = { "shares-with": { number: 18, largest: 6, first: 72 } };
  assert.equal(found("only-number", range(1, 500, both)), 24);
  assert.deepEqual(
    all(range(1, 60, { "shares-with": { number: 18, largest: 6 } })),
    [6, 12, 24, 30, 42, 48, 60],
  );
  assert.deepEqual(all(range(1, 100, { "shares-with": { number: 18, first: 72 } })), [8, 24, 72]);
  assert.equal(
    found("only-number", range(1, 1000, { square: { less: 8 } }, { square: { plus: 15 } })),
    129,
  );
  assert.equal(found("smallest-number", range(1, 100, { square: { times: 72 } })), 2);
  assert.equal(found("smallest-number", range(1, 1000, { square: { plus: 361 } })), 39);
  assert.equal(found("how-many-numbers", range(200, 900, { square: true })), 16);
  assert.equal(
    found("which-keeps", { keep: [{ square: true }] }, numbers(1332, 1434, 1444, 1459, 1482)),
    1444,
  );
  // 0 is no square of a number from 1 on, so 8 is not told by "8 less makes a square".
  assert.equal(found("smallest-number", range(1, 100, { square: { less: 8 } })), 9);
});

test("no two digits side by side alike counts the flags of cards and of all numbers", () => {
  const neighbours = { neighbours: "different" } as const;
  const flags = { digits: [1, 2, 3, 4], places: 3, repeat: true };
  assert.equal(found("how-many-numbers", { ...flags, keep: [neighbours] }), 36);
  const ends = { place: "ones", more: 0, of: "hundreds" };
  assert.equal(found("how-many-numbers", { ...flags, keep: [neighbours, ends] }), 12);
  assert.equal(found("how-many-numbers", whole(3, neighbours)), 729);
  assert.equal(found("how-many-numbers", whole(6, neighbours)), 9 ** 6);
  assert.deepEqual(no("how-many-numbers", { ...flags, repeat: false, keep: [neighbours] }), [
    "givens.keep[0]: cards each used once never put two alike side by side, so it tells nothing",
  ]);
  assert.deepEqual(no("largest-number", whole(1, neighbours)), [
    "givens.keep[0]: every one-digit number keeps it, so it tells nothing",
  ]);
});

/** Each clue with what a child would do by hand, written another way than the solver does it. */
const digits = (n: number) => String(n).split("").map(Number);
const goInto = (n: number) => Array.from({ length: n }, (_, i) => i + 1).filter((d) => n % d === 0);
const squares = new Set(Array.from({ length: 2000 }, (_, i) => (i + 1) * (i + 1)));
const without = (n: number, place: "first" | "last") =>
  place === "first" ? String(n).slice(1) : String(n).slice(0, -1);
const byHand: [NumberClue, (n: number) => boolean][] = [
  [{ "digit-product": 0 }, (n) => String(n).includes("0")],
  [{ "digit-product": 12 }, (n) => digits(n).reduce((a, b) => a * b) === 12],
  [{ neighbours: "different" }, (n) => digits(n).every((d, i, of) => i === 0 || d !== of[i - 1])],
  [{ shares: { by: 7, each: 30 } }, (n) => n >= 210 && n <= 216],
  [{ shares: { by: 7, each: 0 } }, (n) => n < 7],
  [{ shares: { by: 12, each: "rest" } }, (n) => n % 13 === 0 && n / 13 < 12],
  [
    { "times-digit-sum": 4, more: 9 },
    (n) => digits(n).reduce((left, d) => left - 4 * d, n - 9) === 0,
  ],
  [{ "times-digit-sum": 12 }, (n) => n === 108],
  [
    { struck: { place: "last", less: 342 } },
    (n) => n > 9 && Number(without(n, "last")) + 342 === n,
  ],
  [{ struck: { place: "last", times: 11 } }, (n) => n > 9 && Number(without(n, "last")) * 11 === n],
  [{ struck: { place: "first", less: 400 } }, (n) => /^4[1-9]\d$/.test(String(n))],
  [
    { struck: { place: "first", times: 5 } },
    (n) => !/^\d(0|$)/.test(String(n)) && Number(without(n, "first")) * 5 === n,
  ],
  [{ turned: { more: 0 } }, (n) => n % 10 > 0 && digits(n).reverse().join("") === String(n)],
  [{ prime: true }, (n) => goInto(n).length === 2],
  [{ divisors: 8 }, (n) => goInto(n).length === 8],
  [
    { "shares-with": { number: 60, largest: 12 } },
    (n) => Math.max(...goInto(60).filter((d) => n % d === 0)) === 12,
  ],
  [
    { "shares-with": { number: 60, first: 420 } },
    (n) => [1, 2, 3, 4, 5, 6, 7].find((k) => (60 * k) % n === 0) === 7,
  ],
  [{ square: true }, (n) => squares.has(n)],
  [{ square: { times: 12 } }, (n) => squares.has(12 * n)],
  [{ square: { plus: 45 } }, (n) => squares.has(n + 45)],
  [{ square: { less: 45 } }, (n) => squares.has(n - 45)],
];

test("each clue keeps the numbers a search by hand keeps, alone and beside another", () => {
  const [from, to] = [1, 1200];
  const kept = byHand.map(([clue, hand]) => {
    const want: number[] = [];
    for (let n = from; n <= to; n++) {
      if (hand(n)) want.push(n);
      assert.equal(keeps(clue, n), hand(n), `${JSON.stringify(clue)} of ${n}`);
    }
    assert.ok(want.length > 0, JSON.stringify(clue));
    return want;
  });
  byHand.forEach(([a], i) => {
    const b = byHand[(i + 5) % byHand.length]!;
    const want = kept[i]!.filter((n) => b[1](n));
    const given = range(from, to, a, b[0]);
    assert.equal(found("how-many-numbers", given), want.length, JSON.stringify(given));
    if (want.length === 0) return;
    assert.equal(found("smallest-number", given), want[0]);
    assert.equal(found("largest-number", given), want.at(-1));
  });
});

test("a try at a code keeps the codes that answer it so", () => {
  for (const [number, placed, moved] of [
    ["4071", 1, 2],
    ["1234", 0, 4],
    ["5678", 2, 0],
    ["903", 1, 1],
  ] as const) {
    const want: number[] = [];
    for (let n = 10 ** (number.length - 1); n < 10 ** number.length; n++) {
      const code = String(n);
      if (new Set(code).size < code.length) continue;
      let [here, there] = [0, 0];
      for (let i = 0; i < code.length; i++)
        for (let j = 0; j < code.length; j++) if (code[i] === number[j]) i === j ? here++ : there++;
      if (here === placed && there === moved) want.push(n);
    }
    const given = whole(number.length, { different: true }, { tried: { number, placed, moved } });
    assert.ok(want.length > 0);
    assert.equal(found("how-many-numbers", given), want.length, number);
    assert.equal(found("largest-number", given), want.at(-1), number);
  }
  const tried = { number: "986", placed: 0, moved: 2 };
  assert.deepEqual(no("only-number", whole(3, { tried })), [
    'givens.keep[0]: a try is at a code of different digits; add {"different": true}',
  ]);
  assert.deepEqual(no("only-number", whole(4, { different: true }, { tried })), [
    "givens.keep[1].tried.number: has 3 digits, and the number tried 4",
  ]);
  const placesOnly = "givens.keep[1]: a try is at a code of so many digits, givens.places 3 or 4";
  const keep = [{ different: true }, { tried }] as NumberClue[];
  assert.deepEqual(no("only-number", { from: 1, to: 999, keep }), [placesOnly]);
  assert.deepEqual(no("which-keeps", { keep }, numbers(693, 145)), [placesOnly]);
  assert.deepEqual(no("which-digit", { number: "6?3", keep }), [placesOnly]);
  // Cards make a code too.
  const cards = { digits: [3, 6, 9], places: 3, keep };
  assert.equal(found("how-many-numbers", cards), 3);
  assert.deepEqual(no("how-many-numbers", { ...cards, places: 2 }), [
    "givens.keep[1].tried.number: has 3 digits, and the number tried 2",
  ]);
});

test("numbers of six digits are judged by the product, the neighbours and what each gets", () => {
  assert.equal(found("smallest-number", whole(6, { "digit-product": 9 ** 6 })), 999_999);
  assert.equal(found("how-many-numbers", whole(6, { "digit-product": 0 })), 900_000 - 9 ** 6);
  const [from, to] = [9_500, 31_000];
  for (const clue of [
    { "digit-product": 0 },
    { "digit-product": 72 },
    { neighbours: "different" },
    { shares: { by: 9, each: 1500 } },
    { shares: { by: 100, each: 105 } },
  ] as NumberClue[]) {
    const want: number[] = [];
    for (let n = from; n <= to; n++) if (keeps(clue, n)) want.push(n);
    const [given, name] = [range(from, to, clue), JSON.stringify(clue)];
    assert.equal(found("how-many-numbers", given), want.length, name);
    assert.equal(found("smallest-number", given), want[0], name);
    assert.equal(found("largest-number", given), want.at(-1), name);
  }
  const rest = range(1, 20_000, { shares: { by: 100, each: "rest" } });
  assert.equal(found("largest-number", rest), 9_999);
  assert.equal(found("how-many-numbers", rest), 99);
});

const wholeClues: NumberClue[] = [
  { "times-digit-sum": 11 },
  { struck: { place: "last", less: 5000 } },
  { prime: true },
  { divisors: 6 },
  { "shares-with": { number: 18, largest: 6 } },
  { square: true },
];

test("a clue of the whole number is asked of numbers to 10 000 alone, whatever the question", () => {
  for (const clue of wholeClues) {
    const name = JSON.stringify(clue);
    for (const given of [range(1, 10_001, clue), whole(5, clue)])
      assert.deepEqual(
        no("largest-number", given),
        [
          "givens.keep[0]: reads the whole number, which is tried up to 10000 one by one; ask it of fewer numbers",
        ],
        name,
      );
    const larger = ["givens.keep[0]: is asked of numbers up to 10000, and one here may be larger"];
    assert.deepEqual(no("which-keeps", { keep: [clue] }, numbers(12, 10_001)), larger, name);
    assert.deepEqual(no("which-keeps", { keep: [clue] }, texts("9999 + 2", "5 + 7")), larger, name);
    assert.deepEqual(no("which-digit", { number: "1?234", keep: [clue] }), larger, name);
    assert.ok(
      !proofOf("which-keeps", { keep: [{ "digit-sum": 9 }, clue] }, numbers(1, 1e4)).proved,
    );
  }
  assert.equal(found("which-digit", { number: "14?4", keep: [{ square: true }] }), 4);
  assert.equal(found("which-digit", { number: "1234?6", keep: [{ "digit-product": 0 }] }), 0);
  // The two older clues of the whole number read a larger option as they did.
  assert.equal(
    found("which-keeps", { keep: [{ turned: { more: 0 } }] }, numbers(12_321, 45)),
    12_321,
  );
});

test("a clue that is not whole, or can hold of no number, is refused by its path", () => {
  assert.deepEqual(wrong({ "digit-product": 531_442 }), [
    "clue.digit-product: must be from 0 to 531441",
  ]);
  assert.deepEqual(wrong({ prime: true, parity: "odd" }), [
    "clue.parity: not a member of a clue prime",
  ]);
  assert.deepEqual(wrong({ prime: false }), ["clue.prime: must be true"]);
  assert.deepEqual(wrong({ divisors: 101 }), ["clue.divisors: must be from 1 to 100"]);
  assert.deepEqual(wrong({ neighbours: true }), [
    'clue.neighbours: must be "different", no two digits side by side alike',
  ]);
  assert.deepEqual(wrong({ "times-digit-sum": 1 }), [
    "clue: only a number of one digit is once the sum of its digits; give more",
  ]);
  assert.deepEqual(wrong({ "times-digit-sum": 0, more: 0, less: 1 }), [
    "clue.less: not a member of a clue times-digit-sum",
    "clue.times-digit-sum: must be from 1 to 1000",
    "clue.more: must be from 1 to 9999",
  ]);
  assert.deepEqual(wrong({ struck: "last" }), [
    'clue.struck: must be a digit struck out, as {"place": "last", "less": 1759}',
  ]);
  assert.deepEqual(wrong({ struck: { place: "middle", less: 3, times: 4 } }), [
    "clue.struck.place: must be one of first, last",
    "clue.struck: holds just one of less and times",
  ]);
  assert.deepEqual(wrong({ struck: { place: "first", times: 1 } }), [
    "clue.struck.times: must be from 2 to 100",
  ]);
  assert.deepEqual(wrong({ square: false }), ['clue.square: must be true, or as {"plus": 361}']);
  assert.deepEqual(wrong({ square: {} }), ["clue.square: holds just one of times, plus and less"]);
  assert.deepEqual(wrong({ square: { less: 0 } }), ["clue.square.less: must be from 1 to 10000"]);
  assert.deepEqual(wrong({ shares: 12 }), [
    'clue.shares: must be a sharing, as {"by": 12, "each": 15}',
  ]);
  assert.deepEqual(wrong({ shares: { by: 101, each: "all" } }), [
    "clue.shares.by: must be from 2 to 100",
    'clue.shares.each: must be a whole number, or "rest"',
  ]);
  assert.deepEqual(wrong({ shares: { by: 5, each: 10_001 } }), [
    "clue.shares.each: must be from 0 to 10000",
  ]);
  assert.deepEqual(wrong({ "shares-with": 18 }), [
    'clue.shares-with: must be what it shares with a number, as {"number": 18, "largest": 6}',
  ]);
  assert.deepEqual(wrong({ "shares-with": { number: 18 } }), [
    "clue.shares-with: holds largest, first or both",
  ]);
  assert.deepEqual(wrong({ "shares-with": { number: 1, largest: 0, first: 10_001 } }), [
    "clue.shares-with.number: must be from 2 to 10000",
    "clue.shares-with.largest: must be from 1 to 10000",
    "clue.shares-with.first: must be from 1 to 10000",
  ]);
  assert.deepEqual(wrong({ "shares-with": { number: 18, largest: 4, first: 60 } }), [
    "clue.shares-with.largest: 18 cannot be shared by 4, so no number keeps it",
    "clue.shares-with.first: 18 does not go into 60, so no number keeps it",
  ]);
  const code =
    'clue.tried.number: must be a text of three or four digits, no two alike and no 0 first, as "986"';
  for (const number of ["98", "98765", "988", "086", 986, "9a6"])
    assert.deepEqual(wrong({ tried: { number, placed: 0, moved: 1 } }), [code], `${number}`);
  const tried = (placed: number, moved: number) =>
    wrong({ tried: { number: "986", placed, moved } });
  assert.deepEqual(wrong({ tried: "986" }), [
    'clue.tried: must be a try, as {"number": "986", "placed": 0, "moved": 2}',
  ]);
  assert.deepEqual(tried(3, 0), ["clue.tried.placed: must be less than its 3 digits"]);
  assert.deepEqual(tried(1, 3), ["clue.tried: placed and moved are more than its 3 digits"]);
  assert.deepEqual(tried(2, 1), [
    "clue.tried.moved: with all the other digits placed, the last has no other place",
  ]);
  assert.deepEqual(tried(-1, 5), [
    "clue.tried.placed: must be from 0 to 3",
    "clue.tried.moved: must be from 0 to 4",
  ]);
});

test("clues that every number keeps, or that keep the same numbers, are refused", () => {
  assert.deepEqual(no("only-number", range(5, 6, { shares: { by: 7, each: 0 } })), [
    "givens.keep[0]: every number from 5 to 6 keeps it, so it tells nothing",
  ]);
  assert.deepEqual(no("only-number", whole(1, { turned: { more: 0 } })), [
    "givens.keep[0]: every one-digit number keeps it, so it tells nothing",
  ]);
  assert.deepEqual(no("how-many-numbers", range(1, 100, { prime: true }, { divisors: 2 })), [
    "givens.keep[1]: keeps the same numbers as givens.keep[0]",
  ]);
  assert.deepEqual(told("only-number", range(90, 96, { prime: true })), {
    proved: false,
    candidates: [],
    why: "no number from 90 to 96 keeps every clue",
    reads: [],
  });
});

test("which-keeps reads options that are sums, and answers the one as it is written", () => {
  const nine = { keep: [{ leaves: { by: 9, left: 0 } }] };
  const five = texts("7200 + 45", "8100 + 32", "6300 + 55", "5409 + 19", "9000 + 60");
  assert.deepEqual(told("which-keeps", nine, five), { text: "7200 + 45" });
  for (const t of turns({
    solver: "enumerate",
    question: { ask: "which-keeps" },
    givens: nine,
    options: five,
    key: 0,
  }))
    assert.deepEqual(checkTask(t), []);
  const large = texts("12 600 − 33", "999 999 + 1", "1 000 000 − 999 990 − 1");
  assert.deepEqual(told("which-keeps", nine, large), { text: "1 000 000 − 999 990 − 1" });
  assert.deepEqual(told("which-keeps", { keep: [{ "digit-sum": 1 }] }, large), {
    text: "999 999 + 1",
  });
  assert.deepEqual(told("which-keeps", nine, texts("9 + 9", "18 + 9", "3 + 1")), {
    proved: false,
    candidates: texts("9 + 9", "18 + 9"),
    why: "2 options keep every clue",
    reads: [],
  });
  const form = (i: number) =>
    `options[${i}]: options[0] is a text, so each is a sum or a difference of two or three numbers up to 1000000, never below 0 on the way, as "7200 + 45" or "12 600 − 33"`;
  assert.deepEqual(
    no("which-keeps", nine, [...texts("9 + 9", "18", "5 − 9 + 10"), { number: 9 }]),
    [form(1), form(2), form(3)],
  );
  assert.deepEqual(no("which-keeps", nine, texts("9 − 9", "1 000 000 + 1", "4 + 5")), [
    "options[0]: comes to 0, and must come to 1 to 1000000",
    "options[1]: comes to 1000001, and must come to 1 to 1000000",
  ]);
  assert.deepEqual(no("which-keeps", { keep: [{ place: "ones", is: 5 }] }, five), [
    "givens.keep[0]: a clue of a digit's place is asked of options that are numbers, not sums",
  ]);
  assert.deepEqual(no("which-keeps", { keep: [{ "digit-sum": 99 }] }, five), [
    "givens.keep[0].digit-sum: must be from 0 to 54",
  ]);
});

test("a sum is read as an option writes it, and nothing else is a sum", () => {
  const sums: [string, number][] = [
    ["7200 + 45", 7245],
    ["9900 − 33", 9867],
    ["12 600 + 45", 12_645],
    ["12\u00a0600 + 45", 12_645],
    ["45 − 45 + 7", 7],
    ["1 000 000 − 1", 999_999],
  ];
  for (const [text, sum] of sums) assert.equal(sumOf(text), sum, text);
  for (const text of [
    "7200",
    "7200+45",
    "7200 - 45",
    "7200 × 45",
    "7 200 + 45",
    "12600 + 45",
    "1 0000 + 45",
    "0 + 45",
    "045 + 45",
    "1 + 2 + 3 + 4",
    "1 + 2 +",
    "7 − 8",
    "1 000 001 − 1",
  ])
    assert.equal(sumOf(text), undefined, text);
});
