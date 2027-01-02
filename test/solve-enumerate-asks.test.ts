import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { prove } from "../src/solve/index.ts";

type Obj = Record<string, unknown>;
const proofOf = (question: string | Obj, givens: Obj) =>
  prove(
    "enumerate",
    undefined,
    typeof question === "string" ? { ask: question } : question,
    givens,
  );
const is = (question: string | Obj, givens: Obj, number: number) =>
  assert.deepEqual(
    proofOf(question, givens),
    { proved: true, answer: { number }, reads: [] },
    JSON.stringify([question, givens]),
  );
const none = (question: string | Obj, givens: Obj, why: string) =>
  assert.deepEqual(proofOf(question, givens), { proved: false, candidates: [], why, reads: [] });
const no = (question: string | Obj, givens: Obj, problems: string[], scene?: unknown) => {
  const asked = typeof question === "string" ? { ask: question } : question;
  assert.throws(
    () => prove("enumerate", scene, asked, givens),
    (error) => {
      assert.ok(error instanceof SceneError, String(error));
      assert.deepEqual([...error.problems], problems);
      return true;
    },
  );
};

/** sets lists every set of so many numbers from one to another, each from its smallest up. */
function sets(count: number, from: number, to: number): number[][] {
  if (count === 0) return [[]];
  const out: number[][] = [];
  for (let n = from; n <= to; n++)
    for (const rest of sets(count - 1, n, to)) out.push([n, ...rest]);
  return out;
}
const sum = (ns: readonly number[]) => ns.reduce((a, b) => a + b, 0);
const product = (ns: readonly number[]) => ns.reduce((a, b) => a * b, 1);
const differ = (ns: readonly number[]) => new Set(ns).size === ns.length;
const same = (question: string | Obj, givens: Obj, number: number | undefined) => {
  if (number !== undefined) return is(question, givens, number);
  const proof = proofOf(question, givens);
  assert.ok(!proof.proved && proof.candidates.length === 0, JSON.stringify([question, givens]));
};

test("written-to finds the last number written from the count of the digits", () => {
  is("written-to", { from: 1, count: 423 }, 177);
  is("written-to", { from: 1, count: 1 }, 1);
  is("written-to", { from: 98, count: 7 }, 100);
  none("written-to", { from: 1, count: 424 }, "no number ends at 424 digits; 178 ends at 426");
  none("written-to", { from: 100, count: 2 }, "no number ends at 2 digits; 100 ends at 3");
  for (const from of [1, 7, 95, 996])
    for (let to = from; to < from + 60; to++) {
      const count = Array.from({ length: to - from + 1 }, (_, i) => from + i).join("").length;
      is("written-to", { from, count }, to);
    }
  // It is times-written the other way round, to the last digit it takes.
  const proof = proofOf("written-to", { from: 10_000, count: 100_000 });
  assert.deepEqual(proof.proved && proof.answer, { number: 29_999 });
  no("written-to", { from: 0, count: 100_001 }, [
    "givens.from: must be from 1 to 10000",
    "givens.count: must be from 1 to 100000",
  ]);
  no("written-to", { from: 1, count: 9, digit: 1 }, [
    "givens.digit: not a member of the givens of written-to",
  ]);
});

test("how-many-chosen multiplies the ways to choose from every part", () => {
  const parts = [
    { count: 6, size: 2 },
    { count: 4, size: 1 },
  ];
  is("how-many-chosen", { parts }, 60);
  is("how-many-chosen", { parts: [...parts, { count: 5, size: 5 }] }, 60);
  no("how-many-chosen", { parts, count: 6, size: 2, ordered: true }, [
    "givens.count: givens.parts stands in its place; leave it out",
    "givens.size: givens.parts stands in its place; leave it out",
    "givens.ordered: givens.parts stands in its place; leave it out",
  ]);
  no("how-many-chosen", { parts: [{ count: 3, size: 4 }, parts[0]] }, [
    "givens.parts[0].size: 4 cannot be chosen of 3",
  ]);
  no("how-many-chosen", { parts: [parts[0]] }, ["givens.parts: must hold at least 2"]);
  no("how-many-chosen", { parts: [6, { count: 1, size: 1, of: 2 }] }, [
    'givens.parts[0]: must be an object, as {"count": 6, "size": 2}',
    "givens.parts[1].of: not a member of one of givens.parts",
    "givens.parts[1].count: must be from 2 to 100",
  ]);
  // 1 000 000 ways are counted, and more are not.
  const hundred = { count: 100, size: 1 };
  is("how-many-chosen", { parts: [hundred, hundred, hundred] }, 1_000_000);
  no("how-many-chosen", { parts: [hundred, hundred, { count: 15, size: 2 }] }, [
    "givens.parts: more than 1000000 ways; choose fewer, or of fewer",
  ]);
});

test("the last digit of several long products, added or multiplied", () => {
  const terms = [
    { factor: 2, count: 45 },
    { factor: 3, count: 31 },
  ];
  is("last-digit", { terms, does: "sum" }, 9);
  is("last-digit", { terms, does: "product" }, 4);
  is("last-digit", { terms: [...terms, { factor: 1000, count: 1 }], does: "product" }, 0);
  for (let a = 2; a < 14; a++)
    for (const [n, b, m] of [
      [1, 7, 10],
      [6, 19, 3],
      [9, 48, 12],
    ] as const) {
      const [x, y] = [BigInt(a) ** BigInt(n), BigInt(b) ** BigInt(m)];
      const both = [
        { factor: a, count: n },
        { factor: b, count: m },
      ];
      is("last-digit", { terms: both, does: "sum" }, Number((x + y) % 10n));
      is("last-digit", { terms: both, does: "product" }, Number((x * y) % 10n));
    }
  no("last-digit", { terms: [terms[0]] }, [
    "givens.terms: must hold at least 2",
    "givens.does: must be one of sum, product",
  ]);
  no("last-digit", { terms, does: "sum", factor: 2, count: 3 }, [
    "givens.factor: givens.terms stands in its place; leave it out",
    "givens.count: givens.terms stands in its place; leave it out",
  ]);
  no("last-digit", { terms, does: "difference" }, ["givens.does: must be one of sum, product"]);
  no("last-digit", { factor: 7, count: 50, does: "sum" }, [
    "givens.does: tells how givens.terms go together, and there are none",
  ]);
});

const factors = (want: string) => ({ ask: "factors-of", want });

test("factors-of finds the numbers of a product or a sum, when every set answers alike", () => {
  is(factors("smallest"), { product: 2310, sum: 29, count: 4 }, 5);
  is(factors("ways"), { product: 120, count: 3, to: 10 }, 4);
  is(factors("largest"), { product: 2184, count: 3, "in-a-row": true }, 14);
  is(factors("product"), { sum: 45, count: 2, prime: true }, 86);
  is(factors("largest"), { product: 9973, count: 5 }, 9973);
  assert.deepEqual(proofOf(factors("smallest"), { product: 2310, to: 12, count: 4 }), {
    proved: false,
    candidates: [{ number: 3 }, { number: 5 }],
    why: "2 sets of numbers fit, and their answers differ: 3, 5",
    reads: [],
  });
  const many = proofOf(factors("sum"), { product: 5040, count: 3 });
  assert.ok(!many.proved && many.candidates.length === 10);
  assert.match(many.why, / and \d+ more$/);
  for (const want of ["ways", "largest"])
    none(factors(want), { product: 97, count: 2, from: 2 }, "no numbers keep all the givens");
  none(factors("product"), { sum: 11, count: 2, prime: true }, "no numbers keep all the givens");
});

test("factors-of tries every set that a search of all numbers finds", () => {
  const prime = (n: number) => n > 1 && sets(1, 2, n - 1).every(([d]) => n % d! !== 0);
  const rules: [Obj, (ns: number[]) => boolean][] = [
    [{}, () => true],
    [{ different: true }, differ],
    [{ prime: true }, (ns) => ns.every(prime)],
    [{ "in-a-row": true }, (ns) => ns.every((n, i) => i === 0 || n === ns[i - 1]! + 1)],
    [{ from: 2, to: 12 }, (ns) => ns.every((n) => n >= 2 && n <= 12)],
  ];
  const matching = (all: number[][], given: Obj, keep: (ns: number[]) => boolean) => {
    const fits = all.filter(keep);
    same(factors("ways"), given, fits.length || undefined);
    for (const [want, of] of [
      ["smallest", (ns: number[]) => ns[0]!],
      ["largest", (ns: number[]) => ns.at(-1)!],
      ["sum", sum],
      ["product", product],
    ] as const) {
      if (given[want] !== undefined) continue;
      const answers = [...new Set(fits.map(of))].sort((a, b) => a - b);
      const proof = proofOf(factors(want), given);
      assert.deepEqual(
        proof.proved ? [proof.answer] : proof.candidates,
        answers.slice(0, 10).map((number) => ({ number })),
        JSON.stringify([want, given]),
      );
    }
  };
  for (const count of [2, 3]) {
    const all = sets(count, 1, 60);
    for (const [given, keep] of rules) {
      for (const p of [2, 24, 30, 36, 60])
        matching(
          all.filter((ns) => product(ns) === p),
          { count, product: p, ...given },
          keep,
        );
      matching(
        all.filter((ns) => product(ns) === 60 && sum(ns) === 16),
        { count, product: 60, sum: 16, ...given },
        keep,
      );
      if (given.prime)
        for (let s = 4; s <= 60; s++)
          matching(
            all.filter((ns) => sum(ns) === s),
            { count, sum: s, ...given },
            keep,
          );
    }
  }
  for (const count of [4, 5])
    for (const [given, keep] of rules)
      matching(
        sets(count, 1, 24).filter((ns) => product(ns) === 24),
        { count, product: 24, ...given },
        keep,
      );
});

test("factors-of refuses what tells too little, and what it is told already", () => {
  no(factors("smallest"), { count: 2 }, [
    "givens: factors-of needs the product of the numbers, their sum or both",
  ]);
  no(factors("smallest"), { count: 4, sum: 20 }, [
    "givens.sum: with no givens.product it tells only primes; give prime, true",
    "givens.count: at most three numbers are found with no givens.product",
  ]);
  no(factors("sum"), { count: 2, product: 12, sum: 8 }, [
    "question.want: givens.sum tells the sum; ask for something else",
  ]);
  no(factors("product"), { count: 7, product: 0, sum: 10_001 }, [
    "question.want: givens.product tells the product; ask for something else",
    "givens.count: must be from 2 to 6",
    "givens.product: must not be 0; a number that is 0 tells nothing of the others",
    "givens.sum: must be from -10000 to 10000",
  ]);
  no(factors("smallest"), { count: 2, sum: 1, prime: true, from: 0 }, [
    "givens.sum: must be from 2 to 10000",
    "givens.from: must be from 1 to 10000",
  ]);
  const row = { count: 2, product: 12, "in-a-row": true };
  no(factors("ways"), { ...row, different: true, prime: true }, [
    "givens.different: does not go with givens.in-a-row",
    "givens.prime: does not go with givens.in-a-row",
  ]);
  no(factors("ways"), { count: 2, product: 12, from: 5, to: 4, prime: "yes" }, [
    "givens.to: 4 is below the least a number may be, 5",
    "givens.prime: must be true or false",
  ]);
  no("factors-of", { count: 2, product: 12 }, [
    "question.want: must be one of smallest, largest, sum, product, ways, can",
  ]);
});

const shared = (ask: string, want: string, of?: number) => ({
  ask,
  want,
  ...(of === undefined ? {} : { of }),
});

test("one step on from the largest and the first shared number", () => {
  is(shared("largest-shared", "sum"), { numbers: [36, 60] }, 8);
  is(shared("largest-shared", "sum"), { numbers: [48, 60, 84] }, 16);
  is(shared("largest-shared", "one", 3), { numbers: [48, 60, 84] }, 7);
  is(shared("first-shared", "product"), { numbers: [20, 15, 6] }, 120);
  is(shared("first-shared", "one", 1), { numbers: [6, 8] }, 4);
  is(shared("first-shared", "product"), { numbers: [12, 18] }, 6);
  for (const numbers of [
    [2, 2],
    [9, 24],
    [14, 21, 35],
    [8, 12, 18, 30],
  ]) {
    let largest = Math.min(...numbers);
    while (numbers.some((n) => n % largest !== 0)) largest--;
    let first = Math.max(...numbers);
    while (numbers.some((n) => first % n !== 0)) first++;
    for (const [ask, counts] of [
      ["largest-shared", numbers.map((n) => n / largest)],
      ["first-shared", numbers.map((n) => first / n)],
    ] as const) {
      is(shared(ask, "sum"), { numbers }, sum(counts));
      if (product(counts) <= 10_000) is(shared(ask, "product"), { numbers }, product(counts));
      counts.forEach((c, i) => {
        is(shared(ask, "one", i + 1), { numbers }, c);
      });
    }
  }
});

test("a shared number past 10 000, or a place that is none, is refused", () => {
  const above = ["question.want: the answer is above 10000; give other numbers"];
  no(shared("largest-shared", "product"), { numbers: [100, 100, 101] }, above);
  no(shared("first-shared", "one", 1), { numbers: [9999, 9998, 9997, 9995] }, above);
  is(shared("first-shared", "one", 1), { numbers: [3, 10_000] }, 10_000);
  no(shared("first-shared", "sum"), { numbers: [3, 10_000] }, above);
  no(shared("first-shared", "one"), { numbers: [6, 8] }, ["question.of: must be a whole number"]);
  no(shared("largest-shared", "one", 3), { numbers: [6, 8] }, ["question.of: must be from 1 to 2"]);
  no(shared("largest-shared", "sum", 1), { numbers: [6, 8] }, [
    "question.of: goes with want one alone; sum takes every number",
  ]);
  no(shared("largest-shared", "each"), { numbers: [1] }, [
    "question.want: must be one of one, sum, product",
    "givens.numbers: must hold at least 2",
    "givens.numbers[0]: must be from 2 to 10000",
  ]);
});

const spreads = ["least-largest", "most-largest", "least-smallest", "most-smallest"];

test("how small or large the largest or the smallest numbers of a sum can be", () => {
  is("least-largest", { count: 6, sum: 47, different: true }, 11);
  is("least-largest", { count: 8, sum: 95, different: true, together: 3 }, 45);
  is("most-smallest", { count: 5, sum: 62, different: true }, 10);
  is("most-largest", { count: 5, sum: 62, different: true }, 52);
  is("least-smallest", { count: 5, sum: 90, to: 20 }, 10);
  // Every set of three or four numbers up to 9 is tried beside them.
  for (const count of [2, 3, 4])
    for (const from of [undefined, 0, 2])
      for (const different of [undefined, true]) {
        const all = sets(count, from ?? 1, 9).filter((ns) => !different || differ(ns));
        for (let together = 1; together < count; together++)
          for (let s = 1; s <= 9 * count + 1; s++) {
            const fits = all.filter((ns) => sum(ns) === s);
            const given = {
              count,
              sum: s,
              to: 9,
              ...(from === undefined ? {} : { from }),
              ...(different ? { different } : {}),
              ...(together === 1 ? {} : { together }),
            };
            for (const ask of spreads) {
              const ends = fits.map((ns) =>
                sum(ask.endsWith("largest") ? ns.slice(-together) : ns.slice(0, together)),
              );
              const best = ask.startsWith("least") ? Math.min(...ends) : Math.max(...ends);
              same(ask, given, ends.length > 0 ? best : undefined);
            }
          }
      }
  none(
    "most-largest",
    { count: 3, sum: 5, different: true },
    "no 3 different whole numbers from 1 up add up to 5",
  );
  none(
    "least-largest",
    { count: 3, sum: 28, from: 2, to: 9 },
    "no 3 whole numbers from 2 to 9 add up to 28",
  );
  no("least-smallest", { count: 2, sum: 9, together: 2, different: 1 }, [
    "givens.different: must be true or false",
    "givens.to: least-smallest needs it, the most a number may be",
    "givens.together: must be from 1 to 1",
  ]);
  no("most-smallest", { count: 13, sum: 0, from: 4, to: 3 }, [
    "givens.count: must be from 2 to 12",
    "givens.sum: must be from 1 to 10000",
    "givens.to: 3 is below the least a number may be, 4",
  ]);
});

test("of how many different numbers a sum is made, at most and at least", () => {
  is("most-count", { sum: 50 }, 9);
  is("fewest-count", { sum: 40, to: 9 }, 7);
  is("most-count", { sum: 10_000 }, 140);
  is("fewest-count", { sum: 9, to: 9 }, 1);
  for (const from of [0, 1, 3]) {
    const all = Array.from({ length: 2 ** (10 - from) - 1 }, (_, i) => i + 1).map((bits) =>
      Array.from({ length: 10 - from }, (_, k) => k + from).filter((_, k) => bits & (1 << k)),
    );
    for (let s = 1; s <= 46; s++) {
      const counts = all.filter((ns) => sum(ns) === s).map((ns) => ns.length);
      same(
        "fewest-count",
        { sum: s, from, to: 9 },
        counts.length ? Math.min(...counts) : undefined,
      );
      // With no bound above, a sum up to 9 takes no number past those tried.
      if (s < 10)
        same("most-count", { sum: s, from }, counts.length ? Math.max(...counts) : undefined);
    }
  }
  none("most-count", { sum: 4, from: 5 }, "no different numbers that the givens allow add up to 4");
  no("fewest-count", { sum: 40 }, ["givens.to: fewest-count needs it, the most a number may be"]);
  no("most-count", { sum: 40, to: 9 }, ["givens.to: not a member of the givens of most-count"]);
});

test("the largest product of a sum and the smallest sum of a product", () => {
  is("largest-product", { count: 3, sum: 20 }, 294);
  is("largest-product", { count: 3, sum: 20, different: true }, 280);
  is("largest-product", { count: 4, sum: 200 }, 6_250_000);
  is("smallest-sum", { count: 2, product: 96 }, 20);
  is("smallest-sum", { count: 2, product: 9973 }, 9974);
  for (const count of [2, 3, 4]) {
    const all = sets(count, 1, 24);
    for (const different of [false, true])
      for (let s = 2; s <= 24; s++) {
        const made = all.filter((ns) => sum(ns) === s && (!different || differ(ns))).map(product);
        same(
          "largest-product",
          { count, sum: s, different },
          made.length ? Math.max(...made) : undefined,
        );
      }
    if (count < 4)
      for (let p = 2; p <= 24; p++)
        is(
          "smallest-sum",
          { count, product: p },
          Math.min(...all.filter((ns) => product(ns) === p).map(sum)),
        );
  }
  none(
    "largest-product",
    { count: 4, sum: 9, different: true },
    "9 is too small a sum for 4 such numbers",
  );
  no("largest-product", { count: 5, sum: 201 }, [
    "givens.count: must be from 2 to 4",
    "givens.sum: must be from 2 to 200",
  ]);
  no("smallest-sum", { count: 4, product: 1 }, [
    "givens.count: must be from 2 to 3",
    "givens.product: must be from 2 to 10000",
  ]);
});

test("cards are laid as two numbers, the best of all the ways", () => {
  const best = (which: string, does: string) => ({ ask: "best-of-cards", which, does });
  const cards = { digits: [2, 3, 5, 8], places: [2, 2] };
  is(best("most", "product"), cards, 4346);
  is(best("least", "product"), cards, 950);
  is(best("most", "sum"), cards, 135);
  is(best("least", "difference"), cards, 7);
  is(best("most", "difference"), cards, 62);
  // Every pair of numbers of so many digits is tried beside the ways to lay the cards.
  for (const [digits, places] of [
    [
      [4, 0, 7, 7],
      [2, 2],
    ],
    [
      [9, 1, 0],
      [2, 1],
    ],
    [
      [3, 8, 1, 6, 0],
      [2, 3],
    ],
  ] as const) {
    const key = [...digits].sort().join("");
    const [first, second] = places.map((p) => [10 ** (p - 1), 10 ** p - 1] as const);
    const made: { sum: number; product: number; difference: number }[] = [];
    for (let a = first![0]; a <= first![1]; a++)
      for (let b = second![0]; b <= second![1]; b++)
        if ([...`${a}${b}`].sort().join("") === key)
          made.push({ sum: a + b, product: a * b, difference: Math.abs(a - b) });
    for (const does of ["sum", "product", "difference"] as const) {
      const all = made.map((m) => m[does]);
      is(best("most", does), { digits, places }, Math.max(...all));
      is(best("least", does), { digits, places }, Math.min(...all));
    }
  }
  // A 0 starts no number, nor stands alone as one.
  is(best("least", "sum"), { digits: [0, 4, 7], places: [1, 2] }, 47);
  is(best("least", "sum"), { digits: [0, 0, 7, 7], places: [2, 2] }, 140);
  is(best("least", "difference"), { digits: [6, 5, 4, 3, 2, 1], places: [3, 3] }, 47);
  none(
    best("most", "sum"),
    { digits: [0, 0, 5], places: [1, 2] },
    "every way to lay the cards starts a number with 0",
  );
  no(best("most", "sum"), { ...cards, places: [2, 3] }, [
    "givens.places: 2 and 3 digits are not the 4 cards; every card is used once",
  ]);
  no({ ask: "best-of-cards" }, { digits: [1, 12], places: 2 }, [
    "question.which: must be one of most, least",
    "question.does: must be one of sum, product, difference",
    "givens.digits: must hold at least 3",
    "givens.digits[1]: must be from 0 to 9",
    "givens.places: must be a list",
  ]);
});

test("rest-of shares a sum, a product or a difference by what its numbers leave", () => {
  is("rest-of", { by: 8, rests: [5, 6], does: "sum" }, 3);
  is("rest-of", { by: 9, rests: [4, 5, 8], does: "product" }, 7);
  is("rest-of", { by: 7, rests: [2, 5], does: "difference" }, 4);
  is("rest-of", { by: 7, rests: [5, 5], does: "difference" }, 0);
  is("rest-of", { by: 6, rests: [17], does: "sum" }, 5);
  is("rest-of", { by: 6, rests: [6], does: "sum" }, 0);
  for (const by of [2, 7, 24])
    for (const [a, b] of [
      [95, 38],
      [1000, 999],
      [77, 6],
    ] as const) {
      const rests = [a % by, b % by];
      is("rest-of", { by, rests, does: "sum" }, (a + b) % by);
      is("rest-of", { by, rests, does: "product" }, (a * b) % by);
      is("rest-of", { by, rests, does: "difference" }, (a - b) % by);
    }
  no("rest-of", { by: 6, rests: [5], does: "sum" }, [
    "givens.rests[0]: 5 is below givens.by, 6, so it is its own remainder",
  ]);
  no("rest-of", { by: 6, rests: [17], does: "product" }, [
    "givens.does: one number alone goes with sum",
  ]);
  for (const rests of [[17], [1, 2, 3]])
    no("rest-of", { by: 6, rests, does: "difference" }, [
      "givens.rests: a difference is of two numbers, the first less the second",
    ]);
  no("rest-of", { by: 101, rests: [-1] }, [
    "givens.by: must be from 2 to 100",
    "givens.rests[0]: must be from 0 to 10000",
    "givens.does: must be one of sum, product, difference",
  ]);
});

test("each of these questions refuses a scene", () => {
  const scene = {
    kind: "groups",
    groups: [{ holder: "none", items: [{ thing: "fruit.apple", count: 1 }] }],
  };
  for (const ask of [
    "written-to",
    "factors-of",
    "largest-shared",
    "first-shared",
    "most-count",
    "fewest-count",
    "largest-product",
    "smallest-sum",
    "best-of-cards",
    "rest-of",
  ])
    no(ask, {}, [`scene.kind: ${ask} reads no scene; the statement tells it all`], scene);
  for (const ask of spreads) no(ask, {}, [`scene.kind: ${ask} reads a scene of line`], scene);
});
