import assert from "node:assert/strict";
import { test } from "node:test";
import { checkTask } from "../src/solve/index.ts";
import { candidates, enumerated as found, once, rowOf, turns, unasked } from "./uses.ts";

const sum = (ns: readonly number[]) => ns.reduce((a, b) => a + b, 0);
const product = (ns: readonly number[]) => ns.reduce((a, b) => a * b, 1);
const sorted = (ns: Iterable<number>) => [...new Set(ns)].sort((a, b) => a - b);
/** turn gives numbers that look random and are the same on every run. */
const turn = (seed: number) => {
  let at = seed;
  return (from: number, to: number) => {
    at = (at * 48_271) % 2_147_483_647;
    return from + (at % (to - from + 1));
  };
};
/** sets lists every set of so many numbers from one to another, each from its smallest up. */
function sets(count: number, from: number, to: number): number[][] {
  if (count === 0) return [[]];
  const out: number[][] = [];
  for (let n = from; n <= to; n++)
    for (const rest of sets(count - 1, n, to)) out.push([n, ...rest]);
  return out;
}
/** agrees holds a question to the values a plain count gives: one, several or none. */
const agrees = (question: object, givens: object, values: readonly number[]) => {
  const [asked, all] = [JSON.stringify([question, givens]), sorted(values)];
  if (all.length === 1) assert.equal(found(question, givens), all[0], asked);
  else assert.deepEqual(candidates(question, givens), all.slice(0, 10), asked);
};

// --- two-numbers ---------------------------------------------------------------

const two = (want: string, which?: string) => ({
  ask: "two-numbers",
  want,
  ...(which === undefined ? {} : { which }),
});
/** term writes times × x…x × y…y by its letters: term(2, "xy"). */
const term = (times: number, letters: string) => ({
  times,
  x: letters.split("x").length - 1,
  y: letters.split("y").length - 1,
});

test("two-numbers finds the numbers of an equality with their product or squares", () => {
  const letters = { terms: [term(1, "xy"), term(1, "x"), term(1, "y")], total: 54 };
  assert.equal(found(two("x"), { ...letters, order: "x-larger" }), 10);
  assert.equal(found(two("y"), { ...letters, order: "x-larger" }), 4);
  assert.equal(found(two("x", "least"), letters), 4);
  assert.equal(
    found(two("x"), letters),
    "2 pairs keep the equality, and their answers differ: 4, 10",
  );
  assert.equal(found(two("difference"), letters), 6);
  assert.equal(
    found(two("sum"), { terms: [term(2, "xy"), term(1, "x"), term(1, "y")], total: 45 }),
    9,
  );
  const squares = { terms: [term(1, "xx"), term(16, "x"), term(-1, "yy")], total: 0 };
  assert.equal(found(two("ways"), squares), 2);
  assert.equal(found(two("x", "most"), squares), 9);
  const strips = { terms: [term(1, "xy"), term(2, "x"), term(3, "y")], total: 43 };
  assert.equal(found(two("x"), strips), 4);
  assert.equal(found(two("y"), strips), 5);
  const floor = { terms: [term(4, "x"), term(4, "y"), term(-1, "xy")], total: 8 };
  assert.equal(found(two("product", "most"), { ...floor, order: "not-smaller" }), 60);
  assert.equal(
    found(two("ways"), { terms: [term(1, "xx"), term(-1, "yy")], total: 50 }),
    "no two numbers keep the equality",
  );
});

test("two-numbers agrees with every pair tried", () => {
  const next = turn(13);
  const orders = {
    "x-larger": (x: number, y: number) => x > y,
    "not-smaller": (x: number, y: number) => x >= y,
    different: (x: number, y: number) => x !== y,
  };
  const names = [undefined, "x-larger", "not-smaller", "different"] as const;
  for (let i = 0; i < 300; i++) {
    const all = ["x", "y", "xy", "xx", "yy"].filter(() => next(0, 1) === 1);
    const terms = [...new Set([...all, i % 2 ? "xy" : "yy", "x"])].map((l) =>
      term(next(1, 5) * (next(0, 3) === 0 ? -1 : 1), l),
    );
    const worth = (x: number, y: number) => sum(terms.map((t) => t.times * x ** t.x * y ** t.y));
    const total = Math.abs(worth(next(1, 12), next(1, 12)));
    const order = names[i % 4];
    const pairs: [number, number][] = [];
    for (let x = 1; x <= 40; x++)
      for (let y = 1; y <= 40; y++)
        if (worth(x, y) === total && (!order || orders[order](x, y))) pairs.push([x, y]);
    const givens = { terms, total, to: 40, ...(order ? { order } : {}) };
    if (pairs.length > 0) assert.equal(found(two("ways"), givens), pairs.length);
    agrees(
      two("x"),
      givens,
      pairs.map(([x]) => x),
    );
    agrees(
      two("product"),
      givens,
      pairs.map(([x, y]) => x * y),
    );
  }
});

test("two-numbers finds every y where an x leaves it free, and large numbers exactly", () => {
  // (x − 4) × (y − 4) = 0: with x 4 any y will do, and with y 4 any x.
  const free = { terms: [term(4, "x"), term(4, "y"), term(-1, "xy")], total: 16, to: 10 };
  assert.equal(found(two("ways"), free), 19);
  const large = { terms: [term(1, "xx"), term(-1, "yy")], total: 9999 };
  assert.equal(found(two("x", "most"), large), 5000);
  assert.equal(found(two("y", "most"), large), 4999);
  const wide = { terms: [term(100, "xx"), term(-100, "yy")], total: 0, from: 9999, to: 10_000 };
  assert.equal(found(two("product", "most"), wide), 100_000_000);
});

test("two-numbers refuses what holds no x or y, and pairs past its end", () => {
  assert.deepEqual(unasked(two("x"), { terms: [term(1, "y"), term(-1, "y")], total: 0 }), [
    "givens.terms: put together, hold no x",
    "givens.terms: put together, hold no y",
  ]);
  const gap = { terms: [term(1, "x"), term(-1, "y")], total: 5 };
  assert.deepEqual(unasked(two("x", "least"), gap), [
    "givens.to: x 10001 and y 9996 keep the equality too; tell the most that the numbers may be",
  ]);
  assert.equal(found(two("x", "most"), { ...gap, to: 20 }), 20);
  assert.deepEqual(unasked(two("ways", "most"), { ...gap, from: 9, to: 8, order: "x" }), [
    "question.which: ways counts the pairs; leave it out",
    "givens.to: 8 is below the least a number may be, 9",
    "givens.order: must be one of x-larger, not-smaller, different",
  ]);
  const odd = [term(0, "x"), term(1, ""), term(1, "xxy"), 5];
  assert.deepEqual(unasked(two("x"), { terms: odd, total: 5 }), [
    "givens.terms[0].times: must not be 0",
    "givens.terms[1]: takes x and y as a factor once or twice together, not 0",
    "givens.terms[2]: takes x and y as a factor once or twice together, not 3",
    'givens.terms[3]: must be a term, as {"times": 2, "x": 1, "y": 1}',
  ]);
});

// --- long-digits ---------------------------------------------------------------

const long = (want: string, digit?: number) => ({
  ask: "long-digits",
  want,
  ...(digit === undefined ? {} : { digit }),
});
const block = (write: string, times: number) => ({ write, times });

test("long-digits reads the digits of a number too long to write", () => {
  const nines = { terms: [[[block("9", 30)], 46]] };
  assert.equal(found(long("count", 9), nines), 28);
  assert.equal(found(long("digit-sum"), nines), 270);
  assert.equal(found(long("length"), nines), 32);
  assert.equal(found(long("digit-sum"), { terms: [{ write: "9", "up-to": 12 }] }), 27);
  const square = { terms: [[[block("9", 20)], [block("9", 20)]]] };
  assert.equal(found(long("count", 0), square), 19);
  const less = { terms: [[[block("1", 1), block("0", 25)]], [8]], signs: ["+", "-"] };
  assert.equal(found(long("digit-sum"), less), 218);
  assert.equal(found(long("digit-sum"), { terms: [[[block("3", 24)], 27]] }), 216);
  assert.equal(found(long("count", 5), { terms: [[[block("12", 3)]]] }), 0);
  for (const t of turns({
    solver: "enumerate",
    question: long("length"),
    givens: nines,
    options: [{ number: 30 }, { number: 32 }],
    key: 1,
  }))
    assert.deepEqual(checkTask(t), []);
});

test("long-digits agrees with numbers short enough to write", () => {
  const next = turn(17);
  for (let i = 0; i < 100; i++) {
    const [write, times, by, off] = [String(next(1, 99)), next(1, 3), next(1, 99), next(1, 9999)];
    const ladder = { write, "up-to": 2 + next(0, 1) };
    const terms = [[[block(write, times), block("05", 1)], by], [off], ladder];
    const climb = Array.from({ length: ladder["up-to"] }, (_, k) => Number(write.repeat(k + 1)));
    const worth = Number(`${write.repeat(times)}05`) * by - off + sum(climb);
    const givens = { terms, signs: ["+", "-", "+"] };
    if (worth < 1) assert.equal(found(long("length"), givens), "the value is below 1");
    else {
      assert.equal(found(long("length"), givens), String(worth).length);
      assert.equal(found(long("digit-sum"), givens), sum([...String(worth)].map(Number)));
      assert.equal(found(long("count", 1), givens), String(worth).split("1").length - 1);
    }
  }
});

test("long-digits refuses a number begun with 0, one too long and one plain number", () => {
  assert.deepEqual(unasked(long("length"), { terms: [[7]] }), [
    "givens.terms: one number alone is no sum and no product",
  ]);
  assert.deepEqual(unasked(long("length", 3), { terms: [[[block("0", 3)], [5, block("x", 2)]]] }), [
    "question.digit: goes with want count alone",
    "givens.terms[0][0][0].write: a number begins with no 0",
    'givens.terms[0][1][0]: must be a block, as {"write": "9", "times": 30}',
    'givens.terms[0][1][1].write: must be a text of 1 to 4 digits, as "9"',
  ]);
  assert.deepEqual(unasked(long("length"), { terms: [[[block("9999", 200), block("9", 201)]]] }), [
    "givens.terms[0][0][1].times: must be from 1 to 200",
  ]);
  const most = [block("9999", 200), block("9", 200)];
  assert.equal(found(long("length"), { terms: [[most]] }), 1000);
  assert.deepEqual(unasked(long("length"), { terms: [[most, 2]] }), [
    "givens.terms[0]: has more than 1000 digits",
  ]);
  assert.deepEqual(unasked(long("length"), { terms: [[most], [1]] }), [
    "givens.terms: the whole has more than 1000 digits",
  ]);
  const ladder = { write: "09", "up-to": 1 };
  assert.deepEqual(unasked(long("count"), { terms: [ladder, [1]], signs: ["-", "x"] }), [
    "question.digit: must be a whole number",
    "givens.terms[0].write: a number begins with no 0",
    "givens.terms[0].up-to: must be from 2 to 200",
    'givens.signs[1]: must be "+" or "-"',
    'givens.signs[0]: the first term is added, "+"',
  ]);
});

// --- amounts -------------------------------------------------------------------

const amounts = (want: unknown, which?: string) => ({
  ask: "amounts",
  want,
  ...(which === undefined ? {} : { which }),
});
const is = (n: number, ...times: number[]) => ({ times, is: n });
const least = (n: number, ...times: number[]) => ({ times, least: n });
const most = (n: number, ...times: number[]) => ({ times, most: n });

test("amounts finds named whole numbers by their sums and bounds", () => {
  const jars = {
    names: ["moons", "stars"],
    facts: [is(23, 1, 1), least(7, 1, 0), least(1, -2, 1)],
  };
  assert.equal(found(amounts(["stars"]), jars), 16);
  const shop = { names: ["pens", "pads"], facts: [is(150, 13, 9)] };
  assert.equal(found(amounts(["pens", "pads"]), shop), 14);
  assert.equal(found(amounts(["pens"]), shop), 6);
  const camp = {
    names: ["came", "bus", "swim"],
    facts: [is(0, 5, -9, 0), is(-27, -9, 0, 20), most(199, 1, 0, 0)],
  };
  assert.equal(found(amounts(["swim"]), camp), 27);
  const quiz = {
    names: ["right", "wrong", "left"],
    facts: [is(20, 1, 1, 1), is(62, 7, -5, 0)],
    from: 0,
  };
  assert.equal(found(amounts(["left"]), quiz), 6);
  const coins = { names: ["a", "b", "c"], facts: [is(40, 1, 1, 1), is(150, 9, 5, 2)] };
  assert.equal(found(amounts("ways"), coins), 3);
  const heaps = (all: number) => ({
    names: ["a", "b", "c", "d"],
    facts: [
      is(all, 1, 1, 1, 1),
      least(1, -2, 1, 0, 0),
      least(1, 0, -2, 1, 0),
      least(1, 0, 0, -2, 1),
    ],
  });
  assert.equal(found(amounts("can"), heaps(25)), false);
  assert.equal(found(amounts("can"), heaps(26)), true);
  assert.equal(found(amounts(["bag"]), { names: ["bag"], facts: [least(51, 3), most(69, 4)] }), 17);
  const mats = { names: ["twice", "bare"], facts: [is(4, 1, -1), is(1, 0, 1)] };
  assert.equal(found(amounts(["twice"]), mats), 5);
  // More than 45 of 100 and fewer than half sing: the smallest class, told that it is no larger than 60.
  const choir = {
    names: ["class", "sing"],
    facts: [least(1, -45, 100), least(1, 1, -2), most(60, 1, 0)],
  };
  assert.equal(found(amounts(["class"], "least"), choir), 11);
});

test("amounts tells mixtures, moves, debts and paces by their facts alone", () => {
  const is = (value: number, ...times: number[]) => ({ times, is: value });
  const told = (names: string, want: string, ...facts: object[]) =>
    found(amounts(want.split(" ")), { names: names.split(" "), facts });
  assert.equal(told("weak strong", "strong", is(24, 1, 1), is(480, 10, 50)), 6);
  assert.equal(told("girls boys", "girls", is(30, 1, 1), is(0, 3, -2)), 12);
  const trip = [{ times: [1, 1], least: 33 }, { times: [1, 1], most: 39 }, is(0, 20, -5)];
  assert.equal(told("adults children", "children", ...trip), 28);
  const moved = [is(30, 1, 0, 1), is(15, 0, -1, 1)];
  assert.equal(told("stay blue mover", "stay blue", ...moved), 15);
  const many = { names: ["stay", "blue", "mover"], facts: moved };
  assert.deepEqual(candidates(amounts(["stay"]), many).slice(0, 3), [1, 2, 3]);
  assert.equal(told("Omar Ines", "Omar", is(0, 1, -4), is(60, 1, -2)), 120);
  const balls = [is(2, 2, -1, 0), is(1, 0, 1, -1), is(1, -1, 0, 1)];
  assert.equal(told("red blue green", "red blue green", ...balls), 15);
  const parts = [is(0, 3, -2, 0), is(0, 0, 5, -4), is(105, 1, 1, 1)];
  assert.deepEqual(
    ["a", "b", "c"].map((n) => told("a b c", n, ...parts)),
    [24, 36, 45],
  );
  assert.equal(told("a b c", "c", is(0, 1, 0, -4), is(0, 0, 1, -6), is(90, 1, 1, -1)), 10);
  assert.equal(told("ribbon side", "ribbon", is(12, 1, -4), is(24, 1, -3)), 60);
  assert.equal(told("first second", "second", is(300, 25, 0), is(0, 12, -1)), 144);
  assert.equal(told("first second", "first", is(26, 1, 1), is(420, 14, 18)), 12);
  const all = 1800;
  const pipes = [
    is(all, 9, 0, 0, 0),
    is(all, 0, 18, 0, 0),
    is(all, 0, 10, 10, 0),
    is(all, 6, 0, 6, 6),
  ];
  assert.equal(told("b d t n", "n", ...pipes), 20);
});

test("amounts is not proved where sets differ, and has no answer where none fits", () => {
  const ten = { names: ["a", "b"], facts: [is(10, 1, 1)] };
  assert.equal(
    found(amounts(["a"]), ten),
    "9 sets of numbers keep every fact, and their answers differ: 1, 2, 3, 4, 5, 6, 7, 8, 9",
  );
  assert.equal(found(amounts(["a"], "most"), { ...ten, from: 0 }), 10);
  assert.equal(found(amounts("ways"), { ...ten, different: true }), 8);
  const never = { names: ["a", "b"], facts: [is(7, 2, 4)] };
  assert.equal(found(amounts(["a"]), never), "no numbers keep every fact");
  assert.equal(found(amounts("ways"), never), 0);
});

test("amounts agrees with every set tried", () => {
  const next = turn(19);
  for (let i = 0; i < 150; i++) {
    const count = next(1, 3);
    const names = ["a", "b", "c"].slice(0, count);
    const one = (k: number): number[] => names.map((_, j) => Number(j === k));
    const some = Array.from({ length: next(1, 3) }, () => {
      const times = names.map(() => next(-4, 6));
      if (sum(times.map(Math.abs)) === 0) times[0] = 1;
      const value = next(-10, 60);
      return [is(value, ...times), least(value, ...times), most(value, ...times)][next(0, 2)]!;
    });
    const facts = once([...some, ...names.map((_, k) => most(15, ...one(k)))]);
    const [from, different] = [next(0, 1), next(0, 1) === 1];
    let all: number[][] = [[]];
    for (const _ of names)
      all = all.flatMap((s) => Array.from({ length: 16 - from }, (_n, n) => [...s, from + n]));
    const right = all.filter(
      (s) =>
        (!different || new Set(s).size === count) &&
        facts.every((f) => {
          const made = sum(f.times.map((t, k) => t * s[k]!));
          if ("is" in f) return made === f.is;
          return "least" in f ? made >= f.least : made <= f.most;
        }),
    );
    const givens = { names, facts, from, different };
    assert.equal(found(amounts("ways"), givens), right.length, JSON.stringify(givens));
    assert.equal(found(amounts("can"), givens), right.length > 0);
    agrees(
      amounts(["a"]),
      givens,
      right.map((s) => s[0]!),
    );
    const totals = right.map(sum);
    if (right.length > 0) assert.equal(found(amounts(names, "most"), givens), Math.max(...totals));
  }
});

test("amounts refuses a number left free, too much to try and facts of no kind", () => {
  const free = { names: ["class", "sing"], facts: [least(1, -45, 100), least(1, 1, -2)] };
  assert.deepEqual(unasked(amounts(["class"], "least"), free), [
    "givens.facts: let class be above 10000; tell the most that it may be",
  ]);
  const wide = { names: ["a", "b", "c"], facts: [most(9000, 1, 1, 1)] };
  const start = performance.now();
  assert.deepEqual(unasked(amounts("ways"), wide), [
    "givens.facts: leave more than 5000000 sets of numbers to try; tell more of them",
  ]);
  // Each bound moves the other by one at a time, and never meets it.
  const creep = { names: ["a", "b"], facts: [least(1, 1, -1), least(1, -1, 1)] };
  assert.equal(found(amounts("can"), creep), false);
  // Even numbers alone never make an odd one, however many sets there are.
  const odd = { names: ["a", "b", "c", "d"], facts: [is(9999, 2, 4, 6, 8)] };
  assert.equal(found(amounts("can"), odd), false);
  assert.ok(performance.now() - start < 20_000);
  assert.deepEqual(
    unasked(amounts(["a", "a", "x"]), {
      names: ["a", "a"],
      facts: [is(5, 0, 0), { times: [1, 1] }, { times: [1], is: 1, least: 2 }, is(5, 1)],
      from: 2,
    }),
    [
      "givens.names[1]: a is named twice",
      "question.want[1]: a is named twice",
      "question.want[2]: must be one of givens.names",
      "givens.facts[0].times: are all 0, so the fact tells nothing",
      'givens.facts[1]: must be a fact with one of is, least and most, as {"times": [1, 2], "is": 23}',
      'givens.facts[2]: must be a fact with one of is, least and most, as {"times": [1, 2], "is": 23}',
      "givens.facts[3].times: must hold at least 2",
      "givens.from: must be from 0 to 1",
    ],
  );
  assert.deepEqual(unasked(amounts("all", "most"), { names: ["a"], facts: [is(5, 1)] }), [
    'question.want: must be a list of names, "ways" or "can"',
    "question.which: goes with a list of names alone",
  ]);
  assert.deepEqual(unasked(amounts("can"), { names: ["a"], facts: [is(5, 1)] }, rowOf("1", "2")), [
    "scene.kind: amounts reads no scene; the statement tells it all",
  ]);
});

// --- factors-of below zero -----------------------------------------------------

const factors = (want: string) => ({ ask: "factors-of", want });

test("factors-of takes numbers below zero", () => {
  const wide = (count: number, n: number) => ({
    count,
    product: n,
    from: -Math.abs(n),
    to: Math.abs(n),
    different: true,
  });
  assert.equal(found(factors("sum"), wide(5, -45)), -5);
  assert.equal(found(factors("sum"), wide(4, 9)), 0);
  assert.equal(found(factors("smallest"), wide(6, -36)), -3);
  assert.equal(found(factors("ways"), wide(3, -8)), 5);
  const ones = { count: 6, product: 1, from: -1, to: 1 };
  assert.equal(found(factors("can"), { ...ones, sum: 0 }), false);
  assert.equal(found(factors("can"), { ...ones, sum: 2 }), true);
  assert.equal(found(factors("ways"), { ...ones, count: 12 }), 7);
  assert.equal(found(factors("ways"), { ...ones, sum: 0 }), "no numbers keep all the givens");
  assert.equal(found(factors("can"), { count: 2, product: 10_000 }), true);
  assert.equal(found(factors("largest"), { count: 6, product: 64, from: 2 }), 2);
});

test("factors-of below zero agrees with every set tried", () => {
  const next = turn(23);
  for (let i = 0; i < 120; i++) {
    const count = next(2, 4);
    const [from, to] = [next(-9, 0), next(1, 9)];
    const n = [12, -12, 24, -36, 9, -1, 1, 30][next(0, 7)]!;
    const rule = [{}, { different: true }, { "in-a-row": true }, { prime: true }][next(0, 3)]!;
    const total = next(0, 2) === 0 ? { sum: next(-6, 9) } : {};
    const right = sets(count, from, to).filter(
      (ns) =>
        product(ns) === n &&
        (!("sum" in total) || sum(ns) === total.sum) &&
        (!("different" in rule) || new Set(ns).size === count) &&
        (!("in-a-row" in rule) || ns.every((v, k) => k === 0 || v === ns[k - 1]! + 1)) &&
        (!("prime" in rule) || ns.every((v) => [2, 3, 5, 7].includes(v))),
    );
    const givens = { count, product: n, from, to, ...rule, ...total };
    assert.equal(found(factors("can"), givens), right.length > 0, JSON.stringify(givens));
    if (right.length > 0) assert.equal(found(factors("ways"), givens), right.length);
    agrees(
      factors("smallest"),
      givens,
      right.map((ns) => ns[0]!),
    );
  }
});

test("factors-of needs from below zero, and counts past six only of −1 and 1", () => {
  assert.deepEqual(unasked(factors("ways"), { count: 3, product: -8 }), [
    "givens.from: a product below 0 needs it, the least that a number may be",
  ]);
  assert.deepEqual(unasked(factors("ways"), { count: 7, product: 1, from: -1, to: 2 }), [
    "givens.count: must be from 2 to 6",
  ]);
  assert.deepEqual(unasked(factors("ways"), { count: 13, product: 1, from: -1, to: 1 }), [
    "givens.count: must be from 2 to 12",
  ]);
});

test("amounts counts every narrowing among the tries, and refuses a fact told twice", () => {
  const names = ["a", "b", "c", "d"];
  const most = names.map((_, i) => ({ times: names.map((_n, j) => Number(i === j)), most: 250 }));
  const ask = { ask: "amounts", want: "ways" };
  // Few sets keep the sum, but to find them takes the numbers narrowed again and again.
  assert.deepEqual(
    unasked(ask, { names, facts: [{ times: [6, 10, 15, 30], is: 5001 }, ...most] }),
    ["givens.facts: leave more than 5000000 sets of numbers to try; tell more of them"],
  );
  const facts = [
    { times: [1, 1], is: 5 },
    { times: [1, -1], is: 1 },
    { times: [1, 1], is: 5 },
  ];
  assert.deepEqual(unasked(ask, { names: ["a", "b"], facts }), [
    "givens.facts[2]: tells what givens.facts[0] tells already",
  ]);
});
