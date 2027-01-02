import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { keeps, type NumberClue } from "../src/solve/clues.ts";
import { enumerateSolver } from "../src/solve/enumerate.ts";
import { allWays, checkShare, shareText } from "../src/solve/enumerate-listed.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { enumerated, spent, turns, unasked } from "./uses.ts";

type Obj = Record<string, unknown>;
type Ask = string | Obj;
const proofOf = (ask: Ask, givens: Obj, options?: unknown[], scene?: unknown) =>
  prove(
    "enumerate",
    scene,
    typeof ask === "string" ? { ask } : ask,
    givens,
    options && { options },
  );
/** found is what a question answers, bare: a number, a text or a truth; or why it has no answer. */
const found = (ask: Ask, givens: Obj, options?: unknown[], scene?: unknown) => {
  const proof = proofOf(ask, givens, options, scene);
  return proof.proved ? Object.values(proof.answer)[0] : proof.why;
};
const no = (ask: Ask, givens: Obj, options?: unknown[], scene?: unknown) => {
  try {
    proofOf(ask, givens, options, scene);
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
const range = (from: number, to: number, ...keep: NumberClue[]) => ({ from, to, keep });
const whole = (places: number, ...keep: NumberClue[]) => ({ places, keep });
const shared = (by: number, left = 0): NumberClue => ({ leaves: { by, left } });
/** all are the numbers, at most ten, that keep the clues. */
const all = (givens: Obj) => {
  const proof = proofOf("only-number", givens);
  if (proof.proved) return Object.values(proof.answer);
  assert.equal(proof.candidates.length, found("how-many-numbers", givens));
  return proof.candidates.map((c) => Object.values(c)[0]);
};
const cards = (...digits: string[]) => ({
  kind: "groups",
  groups: [{ holder: "none", items: digits.map((card) => ({ thing: { card }, count: 1 })) }],
});
const square = { square: true } as const;
const cube = { cube: true } as const;
const prime = { prime: true } as const;

test("cubes, and the number times the next one", () => {
  const half = { square: { times: 2 } };
  assert.equal(found("smallest-number", range(1, 10_000, half, { cube: { times: 25 } })), 5000);
  const third = { cube: { times: 3 } };
  assert.equal(found("smallest-number", range(1, 10_000, half, third)), 72);
  const one = { ...range(1, 10_000, half, third), match: "one" };
  assert.equal(found("how-many-numbers", one), 76);
  assert.deepEqual(all(range(1, 1000, cube)), [1, 8, 27, 64, 125, 216, 343, 512, 729, 1000]);
  assert.deepEqual(all(range(1, 30, { cube: { less: 2 } })), [3, 10, 29]);
  for (const [by, least] of [
    [675, 324],
    [91, 13],
    [100, 24],
    [200, 24],
    [2000, 624],
  ] as const)
    assert.equal(found("smallest-number", range(2, 10_000, { "with-next": by })), least, `${by}`);
  assert.equal(found("how-many-numbers", range(1, 60, { "with-next": 21 })), 10);
});

test("a number written several times in a row, worked exactly", () => {
  const written = (times: number, keep: unknown) =>
    ({ written: { times, keeps: keep } }) as NumberClue;
  assert.equal(found("any-number", range(10, 99, written(3, square))), false);
  assert.equal(found("smallest-number", range(100, 999, written(2, shared(49)))), 105);
  assert.deepEqual(all(range(100, 999, written(2, { "in-a-row": 3 }))), [456, 474]);
  assert.equal(found("any-number", range(100, 999, written(2, { "in-a-row": 3 }))), true);
  // Every number, times and clue against the long number in BigInt and every power and product below it.
  const roots = (of: (a: bigint) => bigint) => {
    const out = new Set<bigint>();
    for (let a = 1n; of(a) < 10n ** 12n; a++) out.add(of(a));
    return out;
  };
  const made = new Map<string, Set<bigint>>([
    ['{"square":true}', roots((a) => a * a)],
    ['{"cube":true}', roots((a) => a * a * a)],
    ['{"in-a-row":2}', roots((a) => a * (a + 1n))],
    ['{"in-a-row":3}', roots((a) => a * (a + 1n) * (a + 2n))],
  ]);
  for (const times of [2, 3, 4])
    for (let n = 1; n <= 999; n++) {
      const long = BigInt(String(n).repeat(times));
      for (const [name, set] of made)
        assert.equal(keeps(written(times, JSON.parse(name)), n), set.has(long), `${long} ${name}`);
      assert.equal(keeps(written(times, shared(9973, 5)), n), long % 9973n === 5n, `${long}`);
    }
  const larger =
    "a number written several times in a row is asked of numbers up to 999, and one here may be larger";
  const clue = written(2, square);
  assert.deepEqual(no("any-number", range(1, 1000, clue)), [`givens.keep[0]: ${larger}`]);
  assert.deepEqual(no("any-number", range(1, 100_000, clue)), [`givens.keep[0]: ${larger}`]);
  assert.deepEqual(no("which-keeps", { keep: [clue] }, numbers(12, 1000)), [
    `givens.keep[0]: ${larger}`,
  ]);
  assert.deepEqual(no("which-digit", { number: "1?34", keep: [clue] }), [
    `givens.keep[0]: ${larger}`,
  ]);
  assert.deepEqual(no("how-many-numbers", { digits: [1, 2, 3, 4], places: 4, keep: [clue] }), [
    `givens.keep[0]: ${larger}`,
  ]);
  assert.equal(found("any-number", range(1, 999, clue)), false);
});

test("a number moved keeps a clue, with each number added", () => {
  const moved = (of: unknown) => ({ moved: of }) as NumberClue;
  const add = (list: number[]) => range(1, 10_000, prime, moved({ add: list, keeps: prime }));
  assert.equal(found("any-number", add([6, 12, 18, 24, 30])), false);
  assert.deepEqual(all(add([6, 8, 12, 24])), [5]);
  assert.equal(found("any-number", { ...add([6, 8, 12, 24]), from: 6 }), false);
  assert.equal(found("any-number", add([8, 22])), false);
  const both = [7].flatMap((a) => [2, 4].map((times) => moved({ times, add: a, keeps: prime })));
  assert.deepEqual(all(range(1, 10_000, prime, ...both)), [3]);
  for (const [times, more] of [
    [3, 2],
    [5, 10],
  ])
    assert.equal(
      found("any-number", range(1, 10_000, square, moved({ times, add: more, keeps: square }))),
      false,
    );
  // Less than 1 keeps nothing: 0 would be shared by 7 with nothing left.
  assert.deepEqual(all(range(1, 30, moved({ add: -7, keeps: shared(7) }))), [14, 21, 28]);
  assert.deepEqual(all(range(1, 30, moved({ times: 2, keeps: { divisors: 3 } }))), [2]);
  assert.deepEqual(wrong({ moved: { times: 1, add: 0, keeps: prime } }), [
    "clue.moved: once the number with nothing added is the number; give times or add",
  ]);
  assert.deepEqual(wrong({ moved: 3 }), [
    'clue.moved: must be the number moved, as {"times": 2, "add": 7, "keeps": {"prime": true}}',
  ]);
  assert.deepEqual(wrong({ moved: { times: 11, add: [1, 1, 1001], keeps: cube, by: 1 } }), [
    "clue.moved.by: not a member of a clue moved",
    "clue.moved.times: must be from 1 to 10",
    "clue.moved.add[1]: 1 is added twice",
    "clue.moved.add[2]: must be from -1000 to 1000",
    'clue.moved.keeps: must be a clue, one of {"prime"}, {"square"}, {"leaves"}, {"divisors"}',
  ]);
  assert.deepEqual(wrong({ moved: { add: -1001, keeps: { square: { times: 2 } } } }), [
    "clue.moved.add: must be from -1000 to 1000",
    "clue.moved.keeps.square: must be true",
  ]);
  assert.deepEqual(wrong({ moved: { add: 1, keeps: { divisors: 0, prime: true } } }), [
    "clue.moved.keeps.divisors: not a member of a clue prime",
  ]);
  assert.deepEqual(wrong({ moved: { add: 1, keeps: { divisors: 101 } } }), [
    "clue.moved.keeps.divisors: must be from 1 to 100",
  ]);
  assert.deepEqual(wrong({ moved: { add: 1, keeps: { leaves: { by: 3, left: 3 } } } }), [
    "clue.moved.keeps.leaves.left: must be from 0 to 2",
  ]);
});

test("a sum of two squares", () => {
  const two = { "two-squares": true } as const;
  const options = numbers(2011, 2019, 2023, 2027, 2029);
  assert.equal(found("which-keeps", { keep: [two] }, options), 2029);
  assert.deepEqual(all(range(1, 26, two)), [2, 5, 8, 10, 13, 17, 18, 20, 25, 26]);
});

test("the digits of a number in a row, rising, falling or a hill", () => {
  const row = (how: string) => ({ row: how }) as NumberClue;
  const count = (givens: Obj) => found("how-many-numbers", givens);
  assert.equal(count(whole(3, row("rising"))), 84);
  assert.equal(count(whole(3, row("falling"))), 120);
  assert.equal(count(whole(3, row("not-falling"))), 165);
  assert.equal(count(whole(4, row("rising"), { "ends-in": 8 })), 35);
  const nine = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  assert.equal(count({ digits: nine, places: 5, keep: [row("hill")] }), 756);
  assert.equal(count(range(100, 357, row("rising"))), 56);
  const hill = "a hill is of three digits, or of five, and the numbers here are not all so long";
  for (const given of [whole(4, row("hill")), range(100, 1000, row("hill"))])
    assert.deepEqual(no("how-many-numbers", given), [`givens.keep[0]: ${hill}`]);
  assert.deepEqual(no("any-number", range(9, 1000, row("rising"))), [
    "givens.keep[0]: the digits of a row are two or more, and a number here may have one",
  ]);
  assert.deepEqual(wrong(row("up")), [
    "clue.row: must be one of rising, falling, not-falling, hill",
  ]);
  assert.equal(found("which-digit", { number: "12?4", keep: [row("rising")] }), 3);
});

const text = String;
const pairs = (n: number, fit: (a: number, b: number) => boolean) =>
  [...text(n)].every((d, i, of) => i === 0 || fit(Number(of[i - 1]), Number(d)));
const isHill = (n: number) => {
  const s = text(n);
  const top = (s.length - 1) / 2;
  const [up, down] = [Number(s.slice(0, top + 1)), Number(s.slice(top))];
  return pairs(up, (a, b) => a < b) && pairs(down, (a, b) => a > b);
};
const goInto = (n: number) => Array.from({ length: n }, (_, i) => i + 1).filter((d) => n % d === 0);
const cubes = new Set(Array.from({ length: 300 }, (_, i) => (i + 1) ** 3));
/** Each new clue with what a child would do by hand, written another way than the solver does it. */
const byHand: [NumberClue, (n: number) => boolean][] = [
  [cube, (n) => cubes.has(n)],
  [{ cube: { times: 12 } }, (n) => cubes.has(12 * n)],
  [{ cube: { plus: 9 } }, (n) => cubes.has(n + 9)],
  [{ cube: { less: 27 } }, (n) => cubes.has(n - 27)],
  [{ "with-next": 15 }, (n) => (n * n + n) % 15 === 0],
  [
    { "two-squares": true },
    (n) =>
      Array.from({ length: 34 }, (_, i) => n - (i + 1) ** 2).some(
        (r) => r > 0 && Number.isInteger(Math.sqrt(r)),
      ),
  ],
  [
    { moved: { times: 2, add: [-5, 1], keeps: prime } },
    (n) => [2 * n - 5, 2 * n + 1].every((m) => m > 0 && goInto(m).length === 2),
  ],
  [{ moved: { add: 4, keeps: { divisors: 4 } } }, (n) => goInto(n + 4).length === 4],
];

test("each new clue keeps the numbers a search by hand keeps", () => {
  for (const [clue, hand] of byHand) {
    const want: number[] = [];
    for (let n = 1; n <= 900; n++) {
      if (hand(n)) want.push(n);
      assert.equal(keeps(clue, n), hand(n), `${JSON.stringify(clue)} of ${n}`);
    }
    assert.ok(want.length > 0, JSON.stringify(clue));
    const given = range(1, 900, clue);
    assert.equal(found("how-many-numbers", given), want.length, JSON.stringify(clue));
    assert.equal(found("largest-number", given), want.at(-1));
    const larger = `givens.keep[0]: reads the whole number, which is tried up to 10000 one by one; ask it of fewer numbers`;
    assert.deepEqual(no("any-number", range(1, 10_001, clue)), [larger]);
    assert.deepEqual(no("which-keeps", { keep: [clue] }, numbers(12, 10_001)), [
      "givens.keep[0]: is asked of numbers up to 10000, and one here may be larger",
    ]);
  }
});

test("rows and the larger of two digits are judged digit by digit as a search finds them", () => {
  const rows: [NumberClue, (n: number) => boolean][] = [
    [{ row: "rising" }, (n) => pairs(n, (a, b) => a < b)],
    [{ row: "falling" }, (n) => pairs(n, (a, b) => a > b)],
    [{ row: "not-falling" }, (n) => pairs(n, (a, b) => a <= b)],
    [{ row: "hill" }, isHill],
    [{ place: "hundreds", above: "ones" }, (n) => text(n).at(-3)! > text(n).at(-1)!],
  ];
  for (const [clue, hand] of rows)
    for (const places of [3, 5]) {
      const want: number[] = [];
      for (let n = 10 ** (places - 1); n < 10 ** places; n++) if (hand(n)) want.push(n);
      const name = `${JSON.stringify(clue)} ${places}`;
      assert.equal(found("how-many-numbers", whole(places, clue)), want.length, name);
      assert.equal(found("smallest-number", whole(places, clue)), want[0], name);
      assert.equal(found("largest-number", whole(places, clue)), want.at(-1), name);
      assert.ok(want.every((n) => keeps(clue, n)));
    }
  const wide = range(12_000, 35_791, { row: "rising" });
  const want = Array.from({ length: 23_792 }, (_, i) => 12_000 + i).filter((n) =>
    pairs(n, (a, b) => a < b),
  );
  assert.equal(found("how-many-numbers", wide), want.length);
});

test("the digit at one place is larger than at another, and three clues go beside cards", () => {
  const above = (place: string, other: string) => ({ place, above: other }) as NumberClue;
  const count = (givens: Obj) => found("how-many-numbers", givens);
  const ends = above("hundreds", "ones");
  const nine = { digits: [1, 2, 3, 4, 5, 6, 7, 8, 9], places: 3, keep: [ends] };
  assert.equal(count(nine), 252);
  assert.equal(count({ ...nine, repeat: true }), 324);
  const hill = [above("tens", "hundreds"), above("tens", "ones")];
  assert.equal(count(whole(3, ...hill)), 240);
  assert.equal(count(whole(3, ...hill, { different: true })), 204);
  assert.equal(count(whole(3, above("hundreds", "tens"), above("ones", "tens"))), 285);
  const has = [1, 2, 3].map((d) => ({ "has-digit": d }));
  assert.equal(count({ digits: [1, 2, 3], places: 6, repeat: true, keep: has }), 540);
  assert.deepEqual(wrong(above("tens", "tens")), ["clue.above: is the same as place"]);
  assert.deepEqual(wrong(above("tens", "thousands")), [
    "clue.above: a three-digit number has no thousands",
  ]);
  assert.deepEqual(wrong({ ...above("tens", "ones"), of: "ones" }), [
    "clue.of: not a member of a clue above",
  ]);
  assert.deepEqual(no("any-number", range(1, 99, above("tens", "ones"))), [
    "givens.keep[0]: a clue of a digit's place reads numbers of so many digits, givens.places, not a range",
  ]);
});

test("whether some number keeps every clue", () => {
  const some = (givens: Obj) => found("any-number", givens);
  assert.equal(some(range(1, 100, square, prime)), false);
  assert.equal(some(range(1, 10_000, square, { square: { plus: 50 } })), false);
  assert.equal(some(range(1, 999, square, shared(12, 8))), false);
  assert.equal(some(range(1, 999, square, shared(12, 4))), true);
  assert.equal(some(whole(4, { "digit-sum": 14 }, square)), false);
  // One number alone, and that at the end of the range.
  assert.equal(some(range(90, 97, prime)), true);
  assert.equal(some(range(90, 96, prime)), false);
  assert.deepEqual(no("any-number", range(5, 6, { "less-than": 7 })), [
    "givens.keep[0]: every number from 5 to 6 keeps it, so it tells nothing",
  ]);
  assert.deepEqual(no("any-number", whole(2, square), undefined, cards("1", "2")), [
    "scene.kind: any-number reads no scene; the statement tells it all",
  ]);
  for (const t of turns({
    solver: "enumerate",
    question: { ask: "any-number" },
    givens: range(1, 100, square, prime),
    options: [{ truth: false }, { truth: true }],
    key: 0,
  }))
    assert.deepEqual(checkTask(t), []);
});

test("the largest, the smallest, the one or any number that cards make and that keeps clues", () => {
  const cards4 = { digits: [1, 4, 6, 9], places: 4 };
  const square: NumberClue = { square: true };
  assert.equal(found("any-number", { ...cards4, keep: [square] }), false);
  assert.equal(found("any-number", { digits: [1, 2, 6, 9], places: 4, keep: [square] }), true);
  const odd = { digits: [1, 4, 6, 9], places: 3, keep: [{ parity: "odd" }] };
  assert.equal(found("largest-number", odd), 961);
  assert.equal(found("smallest-number", odd), 149);
  assert.equal(found("largest-number", { ...odd, repeat: true }), 999);
  assert.equal(
    found("only-number", { digits: [1, 2, 6, 9], places: 3, keep: [square, { "less-than": 190 }] }),
    169,
  );
  assert.deepEqual(no("any-number", { digits: [1, 4], keep: [square] }), [
    "givens.places: must be a whole number",
  ]);
  assert.deepEqual(no("any-number", cards4), ["givens.keep: must be a list"]);
  assert.deepEqual(no("any-number", { places: 4, repeat: true, keep: [square] }), [
    "givens.repeat: goes with givens.digits, the digits of cards; leave it out",
  ]);
  assert.deepEqual(no("any-number", { ...range(1, 9, square), digits: [1, 4] }), [
    "givens.digits: from and to tell the numbers tried; leave it out",
  ]);
  assert.deepEqual(no("largest-number", { ...odd, digits: [1, 3, 5, 7] }), [
    "givens.keep[0]: every three-digit number of these cards keeps it, so it tells nothing",
  ]);
  assert.match(
    no("largest-number", { ...odd, digits: [1, 4] }).join(),
    /two cards make no number of three/,
  );
});

test("the number at a place of the list", () => {
  const at = (place: number, givens: Obj) => found("number-at", { ...givens, at: place });
  const five = { digits: [1, 2, 3, 4, 5], places: 5 };
  assert.equal(at(50, five), 31_254);
  assert.equal(at(1, five), 12_345);
  assert.equal(at(120, five), 54_321);
  assert.equal(at(121, five), "120 numbers are counted, so none stands at place 121");
  const struck = (...keep: NumberClue[]) => ({ ...range(1, 10_000, ...keep), match: "none" });
  assert.equal(at(1000, struck(square, cube)), 1039);
  assert.equal(at(2000, struck(square)), 2045);
  assert.equal(at(200, struck(cube)), 205);
  assert.equal(at(50, struck(shared(4))), 66);
  assert.equal(at(100, struck(shared(3), shared(5))), 187);
  assert.equal(at(100, struck({ "has-digit": 4 })), 121);
  // Cards drawn are read, a 0 never first; the list of a wide range is as its count tells.
  const scene = cards("3", "0", "2");
  const proof = proofOf("number-at", { at: 3, places: 2 }, undefined, scene);
  assert.deepEqual(proof, {
    proved: true,
    answer: { number: 30 },
    reads: [0, 1, 2].map((i) => `groups[0].items[${i}]`),
  });
  const digits = { digits: [7, 0, 3], places: 6, repeat: true, keep: [shared(4)] };
  const made: number[] = [];
  for (let n = 100_000; n < 1_000_000; n++)
    if (n % 4 === 0 && /^[037]*$/.test(text(n))) made.push(n);
  assert.equal(found("how-many-numbers", digits), made.length);
  for (const i of [0, 17, made.length - 1]) assert.equal(at(i + 1, digits), made[i]);
  const late = range(1, 1_000_000, { "digit-sum": 1 });
  assert.equal(at(7, late), 1_000_000);
  assert.deepEqual(no("number-at", { ...five, at: 0 }), ["givens.at: must be from 1 to 10000"]);
  assert.deepEqual(no("number-at", { ...range(1, 9), keep: undefined, at: 2 }), [
    "givens.keep: must be a list",
  ]);
  assert.deepEqual(no("number-at", { from: 1, to: 9, keep: [square], at: 2 }, undefined, scene), [
    "scene: number-at with from and to reads no scene",
  ]);
});

test("the sum of all the numbers counted, or of their digits", () => {
  const sum = (givens: Obj, scene?: unknown) => found("sum-of-numbers", givens, undefined, scene);
  assert.equal(sum({ digits: [1, 4, 7, 8], places: 3 }), 13_320);
  assert.equal(sum({ places: 3 }, cards("1", "4", "7", "8")), 13_320);
  assert.equal(sum({ digits: [0, 2, 4, 7], places: 4 }), 83_772);
  assert.equal(sum({ digits: [2, 3, 4], places: 3 }), 1998);
  const odd = { digits: [1, 3, 5, 7, 9], repeat: true };
  assert.equal(sum({ ...odd, places: 2 }), 1375);
  assert.equal(sum({ ...odd, places: 3, keep: [{ turned: { more: 0 } }] }), 13_875);
  const ofDigits = { ask: "sum-of-numbers", of: "digits" };
  assert.equal(found(ofDigits, { from: 1, to: 999 }), 13_500);
  assert.equal(found(ofDigits, whole(2, prime)), 197);
  assert.equal(sum({ ...range(1, 10, square), match: "none" }), 55 - 14);
  assert.equal(sum(range(90, 96, prime)), "no number is counted, so there is no sum");
  assert.equal(sum({ from: 1, to: 10_000 }), 50_005_000);
  assert.deepEqual(no("sum-of-numbers", { from: 1, to: 10_001 }), [
    "question.ask: 10001 numbers are counted; sum-of-numbers adds at most 10000",
  ]);
  assert.deepEqual(no("sum-of-numbers", { from: 500_000, to: 509_999 }), [
    "question.ask: the sum is above 100000000; count fewer",
  ]);
  assert.deepEqual(no("sum-of-numbers", { from: 1, to: 9, match: "none" }), [
    "givens.match: tells how the clues of givens.keep go together, and there are none",
  ]);
  assert.deepEqual(no({ ask: "sum-of-numbers", of: "numbers" }, { from: 1, to: 9 }), [
    "question.of: must be one of digits",
  ]);
});

test("several numbers leave the same rest by one unknown number", () => {
  const ask = (want: string) => ({ ask: "same-rest", want });
  const three = { numbers: [260, 398, 651], from: 2, to: 260 };
  assert.equal(found(ask("divisor"), three), 23);
  assert.equal(found(ask("rest"), three), 7);
  assert.equal(found(ask("count"), three), 1);
  // 25 and 13 leave 1 by 2, 3, 4, 6 and 12: the rest is one, the number is not.
  const many = { numbers: [25, 13], from: 2, to: 20 };
  const proof = proofOf(ask("divisor"), many);
  assert.deepEqual(proof, {
    proved: false,
    candidates: numbers(2, 3, 4, 6, 12),
    why: "5 numbers leave the rests told: 2, 3, 4, 6, 12",
    reads: [],
  });
  assert.equal(found(ask("rest"), many), 1);
  assert.equal(found(ask("count"), many), 5);
  const none = { ...many, least: 2 };
  assert.equal(found(ask("rest"), none), "no number from 2 to 20 leaves the rests told");
  assert.equal(found(ask("count"), none), 0);
  // The second rest is twice the first; 0 is twice 0, and least 1 leaves that out.
  for (const least of [undefined, 1, 5])
    for (const times of [2, 3, 5]) {
      const [a, b] = [130, 176];
      const want: number[] = [];
      for (let by = 2; by <= 1000; by++)
        if (times * (a % by) === b % by && a % by >= (least ?? 0) && b % by >= (least ?? 0))
          want.push(by);
      const given = { numbers: [a, b], from: 2, to: 1000, times, ...(least && { least }) };
      assert.equal(found(ask("count"), given), want.length);
      if (want.length === 1) assert.equal(found(ask("divisor"), given), want[0]);
    }
  const twice = { numbers: [130, 176], from: 2, to: 200, times: 2 };
  assert.equal(found(ask("count"), twice), 5);
  assert.equal(found(ask("count"), { ...twice, least: 1 }), 4);
  assert.equal(found(ask("rest"), { ...twice, from: 14 }), 4);
  assert.deepEqual(
    no(ask("number"), { numbers: [1, 7, 7], from: 30, to: 20, times: 6, least: -1 }),
    [
      "question.want: must be one of divisor, rest, count",
      "givens.numbers[0]: must be from 2 to 10000",
      "givens.numbers[2]: 7 is named twice",
      "givens.to: 20 is below givens.from, 30",
      "givens.least: must be from 0 to 1000",
      "givens.times: must be from 2 to 5",
      "givens.times: compares the rests of two numbers, and there are not two",
    ],
  );
  assert.deepEqual(no(ask("rest"), three, undefined, cards("1", "2")), [
    "scene.kind: same-rest reads no scene; the statement tells it all",
  ]);
});

test("how many numbers go into a product of powers", () => {
  const count = (of: string | undefined, ...terms: [number, number][]) =>
    found(
      { ask: "divisor-count", ...(of && { of }) },
      { terms: terms.map(([factor, times]) => ({ factor, count: times })) },
    );
  assert.equal(count(undefined, [18, 4]), 45);
  assert.equal(count("square", [18, 4]), 15);
  assert.equal(count(undefined, [1001, 1], [113, 1]), 16);
  // Against a list of every divisor of products small enough to try.
  const is = (root: number) => (d: number) => Math.round(d ** (1 / root)) ** root === d;
  const fits = { odd: (d: number) => d % 2 === 1, square: is(2), cube: is(3), both: is(6) };
  for (const terms of [
    [[2, 12]],
    [
      [6, 3],
      [12, 2],
    ],
    [
      [72, 2],
      [3, 1],
    ],
    [[9973, 1]],
    [[10, 4]],
  ] as [number, number][][]) {
    const divisors = goInto(terms.reduce((n, [f, c]) => n * f ** c, 1));
    assert.equal(count(undefined, ...terms), divisors.length);
    for (const [of, fit] of Object.entries(fits))
      assert.equal(count(of, ...terms), divisors.filter(fit).length, `${of} ${terms}`);
  }
  assert.equal(count(undefined, [6, 99]), 10_000);
  const above = ["question.ask: the answer is above 10000; give a smaller product"];
  const six = (times: number) => ({ terms: [{ factor: 6, count: times }] });
  assert.deepEqual(no("divisor-count", six(100)), above);
  assert.equal(found({ ask: "divisor-count", of: "odd" }, six(100)), 101);
  assert.deepEqual(no({ ask: "divisor-count", of: "even" }, { terms: [] }), [
    "question.of: must be one of odd, square, cube, both",
    "givens.terms: must hold at least 1",
  ]);
  assert.deepEqual(no("divisor-count", { terms: [{ factor: 1, count: 101 }] }), [
    "givens.terms[0].factor: must be from 2 to 10000",
    "givens.terms[0].count: must be from 1 to 100",
  ]);
});

test("the part that the ways counted are of all the ways", () => {
  const share = (ask: string, givens: Obj, scene?: unknown) =>
    found({ ask, share: true }, givens, undefined, scene);
  const any = { ...range(1, 30, shared(3), shared(5)), match: "any" };
  assert.equal(share("how-many-numbers", any), "7/15");
  assert.equal(share("how-many-numbers", whole(3, { different: true })), "18/25");
  assert.equal(share("how-many-numbers", range(90, 96, prime)), "0");
  const odd = { places: 2, keep: [{ parity: "odd" }] };
  assert.equal(share("how-many-numbers", odd, cards("1", "2", "4")), "1/3");
  assert.equal(share("how-many-numbers", odd, cards("1", "3", "5")), "1");
  const things = ["Ana", "Ben", "Cem", "Dan", "Eva"];
  const rules = [{ who: "Ana", is: "next-to", of: "Ben" }];
  assert.equal(share("how-many-orders", { things, rules }), "2/5");
  assert.equal(found({ ask: "how-many-orders", share: false }, { things }), 120);
  const all = "question.share: is the part that the ways counted are of all the ways, and with no";
  assert.deepEqual(no({ ask: "how-many-orders", share: true }, { things }), [
    `${all} givens.rules all are counted`,
  ]);
  assert.deepEqual(no({ ask: "how-many-numbers", share: true }, { places: 3 }), [
    `${all} givens.keep all are counted`,
  ]);
  assert.deepEqual(no({ ask: "how-many-chosen", share: true }, { count: 7, size: 2 }), [
    `${all} givens.sum and no givens.product all are counted`,
  ]);
  assert.deepEqual(no({ ask: "how-many-orders", share: 1 }, { things }), [
    "question.share: must be true or false",
  ]);
  const offered = (...options: string[]) =>
    unasked(
      { ask: "how-many-numbers", share: true },
      any,
      undefined,
      options.map((text) => ({ text })),
    );
  assert.deepEqual(offered("7/15", "1/2", "14/30"), [
    "options[2]: 14/30 is the same part as options[0], 7/15",
  ]);
  // Of number cards told by the first and the last, two of 1 to 7, or any number of 1 to 9.
  const none = () => assert.fail("no number is tried");
  const sets = (numbers: number[], size?: number) =>
    allWays("how-many-chosen", { numbers, ...(size && { size }) }, none);
  assert.equal(shareText(12, sets([1, 7], 2)), "4/7");
  assert.equal(sets([1, 9]), 512);
  const problems: string[] = [];
  checkShare(
    "how-many-chosen",
    { numbers: [1, 7], size: 2, sum: { parity: "odd" } },
    undefined,
    problems,
  );
  assert.deepEqual(problems, []);
});

test("the numbers of a long list are not tried one by one", () => {
  // No number with a digit-sum above 3 is gone into, as soon as its first digits tell it.
  const keep = [{ "digit-sum": 3 }, { leaves: { by: 97, left: 3 } }, { parity: "odd" }];
  const time = spent(() => {
    for (const at of [1, 2, 3, 9000, 10_000])
      enumerateSolver.solve(
        undefined,
        { ask: "number-at" },
        { from: 1, to: 1_000_000, keep: keep as never, at },
      );
  });
  assert.ok(time < 1500, `${time} ms`);
});

test("the numbers of a long list are those that keep the clues", () => {
  for (const match of ["all", "any", "one", "none"]) {
    const keep = [{ different: true }, { leaves: { by: 7, left: 2 } }];
    const kept: number[] = [];
    for (let n = 9_500; n <= 12_345; n++) {
      const held = [new Set(String(n)).size === String(n).length, n % 7 === 2];
      const count = held.filter(Boolean).length;
      if ({ all: count === 2, any: count > 0, one: count === 1, none: count === 0 }[match])
        kept.push(n);
    }
    const givens = { from: 9_500, to: 12_345, keep, match };
    assert.equal(
      enumerated({ ask: "sum-of-numbers" }, givens),
      kept.reduce((a, b) => a + b, 0),
    );
    assert.equal(enumerated({ ask: "number-at" }, { ...givens, at: 80 }), kept[79]);
  }
});
