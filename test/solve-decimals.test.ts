import assert from "node:assert/strict";
import { test } from "node:test";
import { decimalsSolver } from "../src/solve/decimals.ts";
import { checkTask } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { asks, numbers } from "./asks.ts";
import { spent } from "./uses.ts";

const { ask, answer, open, refused } = asks("decimals");
const none = undefined;

const endless = (givens: object, want = "value") =>
  answer(none, { ask: "endless-value", want }, givens);
const term = (start: string, round?: string, times?: number) => ({
  start,
  ...(round === undefined ? {} : { round }),
  ...(times === undefined ? {} : { times }),
});

test("endless-value is exact, and a number where it ends", () => {
  assert.deepEqual(endless({ terms: [term("0", "27")] }), { text: "3/11" });
  assert.deepEqual(endless({ terms: [term("0.41", "6")] }), { text: "5/12" });
  assert.deepEqual(endless({ terms: [term("3", "6")] }), { text: "11/3" });
  const thirds = { terms: [term("0", "3"), term("0", "6")] };
  assert.deepEqual(endless(thirds, "is-whole"), { truth: true });
  assert.deepEqual(endless(thirds), { number: 1 });
  assert.deepEqual(endless({ ...thirds, does: "product" }), { text: "2/9" });
  assert.deepEqual(endless({ ...thirds, does: "product" }, "is-whole"), { truth: false });
  assert.deepEqual(endless({ terms: [term("0", "9")] }), { number: 1 });
  assert.deepEqual(endless({ terms: [term("0.4", "9"), term("-0.25")] }), { number: 0.25 });
  assert.deepEqual(endless({ terms: [term("-0.1", "6", 2)] }), { text: "-1/3" });
  assert.deepEqual(endless({ terms: [term("0", "037", 27)] }), { number: 1 });
  // The digits that come round, written out far enough, come as near as a double can tell.
  for (const [start, round] of [
    ["1.20", "45"],
    ["7.0305", "801"],
    ["12", "04"],
  ] as const) {
    const found = endless({ terms: [term(start, round)] }) as { text: string };
    const [over, under] = found.text.split("/").map(Number) as [number, number];
    const far = Number(`${start}${start.includes(".") ? "" : "."}${round.repeat(6)}`);
    assert.ok(Math.abs(over / under - far) < 1e-12);
  }
  const long = { terms: ["007", "013", "011", "017"].map((r) => term("9999.0001", r)) };
  const q = { ask: "endless-value", want: "value" };
  assert.deepEqual(open(none, q, { ...long, does: "product" }), []);
});

test("endless-value refuses decimals that end, and rounds that are none", () => {
  const no = (terms: unknown, more: object = {}) =>
    refused(none, { ask: "endless-value", want: "value" }, { terms, ...more });
  assert.match(no([term("0.5")]), /every decimal ends/);
  assert.match(
    no([term("0", "99"), term("0", "00"), term("0", "1234")]),
    /"9".*\n.*change nothing.*\n.*1 to 3 digits/,
  );
  assert.match(
    no([term("0", "3", 0), term("00", "3"), 7]),
    /0 times.*\n.*start: must be.*\n.*must be a decimal/,
  );
  assert.match(no([term("-0", "3")]), /start: must be/);
  assert.match(no([term("0", "3")], { does: "less" }), /givens\.does/);
  assert.match(no([term("0", "3")], { to: 4 }), /givens\.to: not a member/);
  assert.match(refused(none, { ask: "endless-value", want: "value" }), /an object with terms/);
  const grid = { kind: "grid", cells: [["1", { ask: true }]] };
  const q = { ask: "endless-value", want: "value" };
  assert.match(refused(grid, q, { terms: [term("0", "3")] }), /reads no scene/);
  const options = [{ text: "1/3" }, { text: "2/6" }, { number: 3 }];
  assert.match(
    refused(none, q, { terms: [term("0", "3")] }, { options }),
    /options\[1\]: names the number that options\[0\] names/,
  );
});

/** What happens to the numbers next, as the givens hold it. */
const after = (next: unknown) => ({
  // biome-ignore lint/suspicious/noThenProperty: a given of from-mean, awaited nowhere
  then: next,
});
const mean = (want: string, givens: object, which?: string, scene?: object) =>
  answer(scene, { ask: "from-mean", want, ...(which ? { which } : {}) }, givens);
const row = (...cells: (number | "?" | null)[]) => ({
  kind: "grid",
  cells: [cells.map((c) => (c === "?" ? { ask: true } : c === null ? null : String(c)))],
});

test("from-mean finds what whole numbers with a told mean may be", () => {
  const marks = row(9, 6, 8, 10, 7, "?");
  const eight = { mean: "8", rounded: true, most: 10 };
  assert.deepEqual(mean("hidden", eight, "least", marks), { number: 5 });
  assert.deepEqual(mean("hidden", eight, "most", marks), { number: 10 });
  assert.deepEqual(mean("sum", { mean: "3.4", rounded: true, count: 20 }, "how-many"), {
    number: 2,
  });
  assert.deepEqual(mean("count", { mean: "3.43", rounded: true }, "least"), { number: 7 });
  const eleven = { mean: "6.3", rounded: true, count: 40, "goes-into": 11 };
  assert.deepEqual(mean("sum", eleven), { number: 253 });
  assert.deepEqual(mean("count", { mean: "6.35", from: 1, to: 29 }), { number: 20 });
  const then = { mean: "4.25", from: 1, to: 30, most: 5, ...after({ add: "?", mean: "4.4" }) };
  assert.deepEqual(mean("count", then), { number: 4 });
  assert.deepEqual(mean("added", then), { number: 5 });
  const less = { add: -10, mean: "6", rounded: true };
  assert.deepEqual(
    mean("sum", { mean: "7", rounded: true, count: 8, ...after(less) }, "how-many"),
    {
      number: 4,
    },
  );
  assert.deepEqual(mean("count", { mean: "2.5", sum: 20 }), { number: 8 });
  assert.deepEqual(mean("hidden", { mean: "4" }, undefined, row(3, null, 5, "?")), { number: 4 });
  const read = ask(marks, { ask: "from-mean", want: "hidden", which: "least" }, eight);
  assert.deepEqual(unread(decimalsSolver.facts(marks as never), read.reads), []);
});

test("from-mean agrees with trying every count and every sum", () => {
  const near = (sum: number, count: number, tenths: number) =>
    Math.floor((20 * sum + count) / (2 * count)) === tenths;
  for (let k = 0; k < 40; k++) {
    const [tenths, next] = [7 + ((k * 13) % 50), 9 + ((k * 17) % 45)];
    const most = 3 + (k % 6);
    const text = (t: number) => `${Math.floor(t / 10)}.${t % 10}`;
    const then = after({ add: "?", mean: text(next), rounded: true });
    const givens = { mean: text(tenths), rounded: true, from: 2, to: 9, most, ...then };
    const found = { sum: new Set<number>(), count: new Set<number>(), added: new Set<number>() };
    for (let n = 2; n <= 9; n++)
      for (let sum = 0; sum <= n * most; sum++)
        for (let add = 0; add <= most; add++)
          if (near(sum, n, tenths) && near(sum + add, n + 1, next)) {
            found.sum.add(sum);
            found.count.add(n);
            found.added.add(add);
          }
    for (const want of ["sum", "count", "added"] as const) {
      assert.deepEqual(mean(want, givens, "how-many"), { number: found[want].size });
      if (found[want].size === 0)
        assert.deepEqual(open(none, { ask: "from-mean", want }, givens), []);
      else assert.deepEqual(mean(want, givens, "most"), { number: Math.max(...found[want]) });
    }
  }
});

test("from-mean proves nothing where several numbers fit, or none", () => {
  const q = { ask: "from-mean", want: "sum" };
  assert.deepEqual(open(none, q, { mean: "3.4", rounded: true, count: 20 }), numbers(67, 68));
  assert.deepEqual(open(none, q, { mean: "3.43", count: 20 }), []);
  // The one number there is cannot be taken away, and no number above the most is.
  const alone = { mean: "5", count: 1, ...after({ add: -5, mean: "0" }) };
  assert.deepEqual(open(none, q, alone), []);
  assert.deepEqual(mean("sum", { mean: "4.5", rounded: true, count: 1 }, "how-many"), {
    number: 0,
  });
  // A half is rounded up: 4.5 to 5, and 5.5 no longer.
  assert.deepEqual(open(none, q, { mean: "5", rounded: true, count: 2 }), numbers(9, 10));
});

test("from-mean refuses what its question does not take", () => {
  const no = (want: string, givens: object, scene?: object, which?: string) =>
    refused(scene, { ask: "from-mean", want, ...(which ? { which } : {}) }, givens);
  assert.match(no("sum", { mean: "3" }), /tell how many numbers there are/);
  assert.match(no("count", { mean: "3" }, none, "most"), /tell how many numbers there are/);
  assert.match(no("sum", { mean: "3", count: 4, sum: 12 }), /givens\.sum: tells/);
  assert.match(no("sum", { mean: "3", count: 4, from: 1 }), /count, or from and to/);
  assert.match(no("sum", { mean: "3", from: 5, to: 4 }), /is below givens\.from/);
  assert.match(no("sum", { mean: "-3", count: 4, rounded: 1 }), /not below 0\n.*true or false/);
  assert.match(no("sum", { mean: "3", count: 4, "goes-into": 1 }), /goes-into: must be from 2/);
  assert.match(no("added", { mean: "3", count: 4 }), /the number that "added" asks/);
  const then = (more: unknown) => no("sum", { mean: "3", count: 4, most: 5, ...after(more) });
  assert.match(then(7), /must be a number added/);
  assert.match(then({ add: 6, mean: "3" }), /each number is at most 5/);
  assert.match(then({ add: 2 }), /givens\.then\.mean/);
  assert.match(no("sum", { mean: "3", count: 4 }, row(1, 2)), /reads no scene/);
  assert.match(no("hidden", { mean: "3" }), /reads a scene of grid, the numbers and a "\?"/);
  assert.match(no("hidden", { mean: "3", count: 2 }, row(1, "?")), /the cells of the grid tell it/);
  const empty = {
    kind: "grid",
    cells: [
      ["", "9"],
      ["", ""],
      ["", ""],
      ["", ""],
    ],
  };
  assert.match(
    no("hidden", { mean: "3", most: 5 }, empty),
    /1 to 3 rows.*\n.*with 1 "\?".*\n.*is empty.*\n.*shows 9, more than/,
  );
  assert.match(no("mode", { mean: "3", count: 4 }), /question\.want/);
  assert.match(no("sum", { mean: "3", count: 4 }, none, "all"), /question\.which/);
});

const part = (times: number, name: string, more: object = {}) => ({ times, part: name, ...more });
const parts = (want: string, facts: object[], more: object = {}, which?: string) =>
  answer(none, { ask: "from-parts", want, ...(which ? { which } : {}) }, { facts, ...more });
const five = [{ terms: [part(5, "number"), part(-2, "whole")], is: "30.5" }];
const tails = [{ terms: [part(1, "whole"), part(-5, "tail")], is: "0" }];
const y = { of: "y" };
const two = [
  { terms: [part(1, "number"), part(1, "whole", y)], is: "8.8" },
  { terms: [part(1, "number", y), { part: "whole" }], is: "8.7" },
];

test("from-parts works the tails out for every whole part", () => {
  assert.deepEqual(parts("all", five), { number: 19.8 });
  assert.deepEqual(parts("count", five), { number: 2 });
  assert.deepEqual(
    open(none, { ask: "from-parts", want: "x" }, { facts: five }),
    numbers(9.7, 10.1),
  );
  assert.deepEqual(parts("x", tails, {}, "most"), { number: 4.8 });
  assert.deepEqual(parts("count", tails), { number: 5 });
  assert.deepEqual(parts("both", two), { number: 9.5 });
  assert.deepEqual(parts("count", two), { number: 9 });
  assert.deepEqual(parts("y", two, {}, "most"), { number: 8.7 });
  const moved = [{ terms: [part(1, "number", { move: 2 }), part(-1, "number")], is: "386.1" }];
  assert.deepEqual(parts("x", moved), { number: 3.9 });
  const back = [{ terms: [part(1, "number"), part(-1, "number", { move: -1 })], is: "4.5" }];
  assert.deepEqual(parts("x", back), { number: 5 });
  const seven = [{ terms: [part(7, "number")], is: "1" }];
  assert.deepEqual(parts("x", seven), { text: "1/7" });
});

test("from-parts agrees with trying every tail of two digits", () => {
  for (let k = 0; k < 30; k++) {
    const [a, b] = [1 + (k % 4), 1 + ((k * 7) % 5)];
    const is = [310 + 10 * k, 260 + 5 * k] as const;
    const facts = [
      { terms: [part(a, "number"), part(1, "whole", y)], is: String(is[0] / 100) },
      { terms: [part(b, "tail", y), part(1, "whole")], is: String(is[1] / 100) },
    ];
    const found = new Set<string>();
    // In hundredths, and the tails of y in parts of b of them, so that every one is whole.
    for (let x = 0; x <= 600; x++)
      for (let whole = 0; whole <= 6; whole++) {
        if (a * x + 100 * whole !== is[0]) continue;
        const tail = is[1] - 100 * Math.floor(x / 100);
        if (tail >= 0 && tail < 100 * b) found.add(`${x} ${whole}`);
      }
    // Numbers x of more digits than two fit too where a is 3: these are counted by thirds.
    if (a === 3) continue;
    assert.deepEqual(parts("count", facts, { to: 6 }), { number: found.size });
  }
});

test("from-parts holds the numbers to the largest told, and asks for it where it matters", () => {
  const half = [{ terms: [part(1, "tail")], is: "0.5" }];
  assert.deepEqual(parts("count", half, { to: 20 }), { number: 20 });
  assert.deepEqual(open(none, { ask: "from-parts", want: "count" }, { facts: half }), []);
  const whole = [{ terms: [part(1, "tail")], is: "0" }];
  assert.deepEqual(parts("x", whole, { to: 20 }, "most"), { number: 20 });
  const loose = [
    { terms: [part(1, "tail")], is: "0.5" },
    { terms: [part(1, "tail", y)], is: "0.5" },
  ];
  assert.deepEqual(
    open(none, { ask: "from-parts", want: "count" }, { facts: loose, to: 1000 }),
    [],
  );
  assert.deepEqual(parts("count", loose, { to: 20 }), { number: 400 });
  const never = [{ terms: [part(1, "tail")], is: "1.5" }];
  assert.deepEqual(open(none, { ask: "from-parts", want: "x" }, { facts: never }), []);
  assert.deepEqual(parts("count", never), { number: 0 });
});

test("from-parts refuses facts that leave a tail free, and asks it does not know", () => {
  const no = (want: string, givens: object, which?: string) =>
    refused(none, { ask: "from-parts", want, ...(which ? { which } : {}) }, givens);
  const whole = [{ terms: [part(1, "whole")], is: "3" }];
  assert.match(no("x", { facts: whole }), /leave the tail of the number free/);
  assert.match(no("x", { facts: two.slice(0, 1) }), /leave the tails of the two numbers free/);
  assert.match(no("y", { facts: five }), /no fact names y/);
  assert.match(no("all", { facts: two }), /and the facts name y/);
  const alone = [{ terms: [part(1, "number", y)], is: "3" }];
  assert.match(no("y", { facts: alone }), /name the number x/);
  assert.match(no("count", { facts: five }, "most"), /leave which out/);
  const terms = [
    4,
    part(0, "tail"),
    part(1, "tail", { move: 1 }),
    part(1, "half", { of: "z", move: 3 }),
  ];
  assert.match(
    no("x", { facts: [{ terms, is: "1" }] }),
    /must be a term.*\n.*0 times.*\n.*of no part.*\n.*part: must be.*\n.*of: must be.*\n.*from -2 to 2/,
  );
  assert.match(
    no("x", { facts: [5, { terms: [part(1, "tail")], is: 1 }] }),
    /must be a fact.*\n.*is: must be/,
  );
  assert.match(no("x", { facts: five, to: 0 }), /givens\.to: must be from 1/);
});

test("a task of decimals proves its key among options written as numbers and as fractions", () => {
  const task = {
    solver: "decimals",
    question: { ask: "endless-value", want: "value" },
    givens: { terms: [term("0", "27")] },
    options: [{ text: "27/100" }, { text: "3/11" }, { number: 0.27 }, { number: 3 }],
  };
  assert.match(checkTask({ ...task, key: 1 }).join("\n"), /options\[2\]: names the number/);
  const options = [{ text: "27/10" }, { text: "3/11" }, { number: 0.27 }, { number: 3 }];
  assert.deepEqual(checkTask({ ...task, options, key: 1 }), []);
});

test("what is taken away from the numbers of a grid is one of them", () => {
  const q = { ask: "from-mean", want: "hidden" };
  const gone = { mean: "5", ...after({ add: -9, mean: "3" }) };
  // With 4 and 1 the mean 5 hides a 10, and then no 9 is there to be taken away.
  assert.deepEqual(open(row(4, 1, "?"), q, gone), []);
  assert.deepEqual(mean("hidden", gone, undefined, row(2, 4, "?")), { number: 9 });
  assert.deepEqual(mean("hidden", gone, undefined, row(9, 4, "?")), { number: 2 });
});

test("from-mean adds a number to up to a thousand others without trying each pair", () => {
  const then = after({ add: "?", mean: "3", rounded: true });
  const givens = { mean: "3", rounded: true, from: 1, to: 1000, ...then };
  const time = spent(() => {
    for (let i = 0; i < 4; i++) assert.deepEqual(mean("added", givens, "most"), { number: 1003 });
  });
  assert.ok(time < 1500, `${time} ms`);
});

test("from-parts refuses a fact told twice", () => {
  const fact = { terms: [{ part: "whole" }, { times: -5, part: "tail" }], is: "0" };
  assert.match(
    refused(none, { ask: "from-parts", want: "count" }, { facts: [fact, fact] }),
    /facts\[1\]: tells what givens\.facts\[0\] tells already/,
  );
});
