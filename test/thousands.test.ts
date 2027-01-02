import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { kinds } from "../src/kinds/index.ts";
import { type Say, tongueOf } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import { wholeOf } from "../src/read.ts";
import { check, render, SceneError } from "../src/render.ts";
import { prove } from "../src/solve/index.ts";

/** The width a phone gives a picture, in CSS pixels, and the least size at which a word reads there. */
const phone = 358;
const legible = 9;
const narrow: Say = { sheet: "narrow" };

/** leastOf is the smallest label of a scene's picture as a phone shows it. */
function leastOf(scene: { kind: string }, say: Say): number {
  const pen = new Pen(new Set(), tongueOf(say));
  const { width } = kinds.find((k) => k.kind === scene.kind)!.draw(scene, pen);
  return pen.least * Math.min(1, phone / width);
}

const answer = (solver: string, scene: unknown, question: unknown, givens?: unknown) => {
  const proof = prove(solver, scene, question, givens);
  return proof.proved ? proof.answer : proof.why;
};
const refused = (solver: string, scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove(solver, scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const card = (n: number | string) => ({ card: String(n) });
const weight = (words: string) => ({ weight: words });
const row = (...things: unknown[]) => ({ kind: "line", style: "row", things });
const numbers = (more: object) => ({ kind: "line", style: "numbers", ...more });
const fence = (more: object) => ({ kind: "line", style: "fence", count: 5, ...more });
const asked = { ask: true };

test("a whole number is written with no 0 at its front from four digits on, and goes to 10000", () => {
  assert.deepEqual(
    ["0", "7", "07", "1000", "9999", "10000"].map(wholeOf),
    [0, 7, 7, 1000, 9999, 10000],
  );
  for (const words of ["", "0123", "10001", "12345", "1 000", "-5", "2.5", "?"])
    assert.equal(wholeOf(words), undefined, words);
});

test("labels of four and five characters read on a phone, whatever holds them", () => {
  const scenes: ({ kind: string } & Record<string, unknown>)[] = [
    row(card(1200), card(1450), card(1700), card(1950), asked),
    row(card(9800), card(9900), card(10000), asked),
    numbers({ count: 9, start: 1000, by: 1000, jumps: [{ from: 1000, to: 3000, label: "+2000" }] }),
    numbers({ count: 5, start: 6000, by: 1000 }),
    fence({ gaps: ["1250 m", "", "", ""], total: "10000 m" }),
    fence({ unseen: 3, labels: ["1", "2", "", "", "1501"] }),
    {
      kind: "balance",
      scales: [
        { left: ["fruit.melon", weight("2500 g")], right: [weight("10000 g")], tilt: "level" },
      ],
    },
    {
      kind: "map",
      labels: false,
      places: [
        { id: "A", at: [0, 0] },
        { id: "B", at: [2, 1] },
        { id: "C", at: [4, 0] },
      ],
      roads: [
        { from: "A", to: "B", label: "10000 m" },
        { from: "B", to: "C", label: "2500 m" },
      ],
    },
    {
      kind: "coins",
      groups: [{ holder: "purse", items: [{ note: 10000 }, { note: 5000, count: 2 }] }],
    },
    {
      kind: "venn",
      sets: [{ label: "more than 10000" }, { label: "ends in 0" }],
      box: true,
      regions: [
        { in: [1], count: 2500 },
        { in: [1, 2], count: 10000 },
        { in: [2], texts: ["2050", "10000"] },
      ],
    },
    { kind: "pyramid", rows: [[10000], [4300, null], [null, asked, 3900]], rule: "sum" },
    { kind: "magic", shape: "grid", slots: [1200, 700, 1100, 900, 10000, 1100, 900, 1300, asked] },
    {
      kind: "magic",
      shape: "triangle",
      slots: [1000, null, 2000, null, 3000, null],
      pool: [4000, 5000, 10000],
    },
    {
      kind: "magic",
      shape: "square",
      slots: [1000, null, 2000, null, 3000, null, null, null],
      pool: [4000, 5000, 10000, 6000, 7000, 8000, 9000],
    },
    {
      kind: "shapes",
      table: {
        cells: [
          [
            { shape: "circle", color: "red" },
            { shape: "square", color: "blue" },
          ],
          [
            { shape: "circle", color: "red" },
            { shape: "circle", color: "red" },
          ],
        ],
        right: ["10000", "9000"],
        below: ["12000", "7000"],
      },
    },
    { kind: "target", targets: [{ zones: [1000, 500, 10000] }] },
    { kind: "bits", look: "weights", places: [{ value: 1000 }, { value: 10000 }] },
  ];
  for (const scene of scenes) {
    const at = JSON.stringify(scene);
    assert.deepEqual(check(scene, narrow), [], at);
    assert.ok(leastOf(scene, narrow) >= legible, `${at}: ${leastOf(scene, narrow)}`);
    assert.equal(render(scene, noto, narrow).svg, render(scene, noto, narrow).svg);
  }
});

test("a card holds a number to 10000 wider than its digits, and other words keep to three", () => {
  const size = (words: string) => {
    const { svg } = render(row(card(words), card(1)), noto);
    const [, w] = /<rect x[^>]* width="([\d.]+)"/.exec(svg)!;
    return Number(w);
  };
  assert.ok(size("1000") > size("100"));
  for (const words of ["12.5", "-1.5", "0.25", "-120", "12.25"])
    assert.equal(size(words), size("1000"), words);
  assert.equal(size("1000"), size("10000"));
  for (const words of ["10001", "0123", "abcd", "00.5", "-012", "-12.55"])
    assert.deepEqual(check(row(card(words), card(1))), ["things[0].card: at most 3 characters"]);
  assert.deepEqual(check(row(weight("10000 g"), card(1))), []);
  assert.deepEqual(check(row(weight("100000 kg"), card(1))), [
    "things[0].weight: at most 8 characters",
  ]);
});

test("a row with long cards is no longer than a phone shows them", () => {
  const cards = (k: number) => row(...Array.from({ length: k }, (_, i) => card(1000 + i * 100)));
  assert.deepEqual(check(cards(8)), []);
  assert.ok(leastOf(cards(8), narrow) >= legible);
  assert.deepEqual(check(cards(9)), [
    "things: a row with a card of four digits or more holds at most 8, to be read on a phone",
  ]);
});

test("the sums under the columns of a magic grid of thousands stand apart", () => {
  const scene = {
    kind: "magic",
    shape: "grid",
    slots: [4000, null, null, null, null, null, null, null, null],
    sums: [null, null, null, 12000, 9000, 99999],
  };
  const { svg } = render(scene, noto, narrow);
  const tags = [...svg.matchAll(/class="tag" x="([-\d.]+)" y="[-\d.]+" width="([\d.]+)"/g)];
  const ends = tags.map(([, x, w]) => [Number(x), Number(x) + Number(w)]);
  assert.equal(ends.length, 3);
  for (const [i, [from]] of ends.slice(1).entries()) assert.ok(from! > ends[i]![1]!);
  assert.ok(leastOf(scene, narrow) >= legible);
});

test("a number line keeps the numbers under its ticks apart", () => {
  assert.deepEqual(check(numbers({ count: 13, start: 1000, by: 100 })), []);
  assert.deepEqual(check(numbers({ count: 20, start: 8100, by: 100 })), [
    'count: "8100" and "8200" would touch under 20 ticks; draw fewer, or label fewer',
  ]);
  assert.deepEqual(check(numbers({ count: 20, start: 100, by: 10 })), []);
  const few = Array.from({ length: 20 }, (_, i) => (i % 5 === 0 ? String(8100 + i * 100) : ""));
  assert.deepEqual(check(numbers({ count: 20, start: 8100, by: 100, labels: few })), []);
  const short = check(
    numbers({ count: 21, start: 0, by: 1, jumps: [{ from: 3, to: 4, label: "+1000" }] }),
  );
  assert.match(short.join(), /jumps\[0\]\.label/);
});

test("a long label of a road stands where the road shows beside it", () => {
  const map = (to: [number, number], label: string, far = 5) => ({
    kind: "map",
    places: [
      { id: "A", at: [0, 0] },
      { id: "B", at: to },
      { id: "C", at: [far, 4] },
    ],
    roads: [{ from: "A", to: "B", label }],
  });
  assert.deepEqual(check(map([2, 0], "10000 m")), []);
  assert.deepEqual(check(map([0, 2], "10000 m")), []);
  assert.deepEqual(check(map([2, 0], "10000 m", 8)), [
    "roads[0].label: is longer than the road between A and B; shorten it or move them apart",
  ]);
});

test("a score of four digits or more is refused where its ring, part or peg has no room for it", () => {
  const board = (more: object, others: object[] = []) =>
    check({ kind: "target", targets: [more, ...others] });
  const small = { zones: [1, 2] };
  assert.deepEqual(board({ rings: [10000, 5000, 1000] }), []);
  assert.deepEqual(
    board({ rings: [10000, 5000, 1000, 500, 100, 50] }),
    [10000, 5000, 1000].map(
      (score, i) =>
        `targets[0].rings[${i}]: has no room for ${score}; draw fewer, or a shorter score`,
    ),
  );
  assert.deepEqual(board({ rings: [1, 10000, 5, 4] }, [small, small]), [
    "targets[0].rings[1]: has no room for 10000; draw fewer, or a shorter score",
  ]);
  assert.deepEqual(board({ zones: [10000, 5000, 1000], bull: 2000 }), []);
  assert.deepEqual(board({ zones: [1, 2, 3, 4, 5, 6, 7, 10000] }, [small, small]), [
    "targets[0].zones[7]: has no room for 10000; draw fewer, or a shorter score",
  ]);
  assert.deepEqual(board({ zones: [1, 2, 3], bull: 10000 }, [small, small]), [
    "targets[0].bull: has no room for 10000; draw fewer, or a shorter score",
  ]);
  assert.deepEqual(board({ pegs: [{ score: 10000 }, { score: 5000 }] }), []);
  assert.deepEqual(
    board({ pegs: [{ score: 10000 }, { score: 1 }, { score: 2 }] }, [small, small]),
    ["targets[0].pegs[0].score: has no room for 10000; draw fewer, or a shorter score"],
  );
});

test("the solvers of the topics count to 10000", () => {
  const n = (number: number) => ({ number });
  const melon = {
    kind: "balance",
    scales: [
      { left: ["fruit.melon", weight("2500 g")], right: [weight("10000 g")], tilt: "level" },
    ],
  };
  assert.deepEqual(answer("balance", melon, { ask: "weight-of", of: ["fruit.melon"] }), n(7500));
  const venn = (...counts: (number | undefined)[]) => ({
    kind: "venn",
    sets: [{ label: "sing" }, { label: "draw" }],
    box: true,
    regions: [[1], [1, 2], [2], []].map((inside, i) => ({
      in: inside,
      ...(counts[i] === undefined ? asked : { count: counts[i] }),
    })),
  });
  const one = { ask: "count-in", in: [1], out: [2] };
  assert.deepEqual(answer("venn", venn(undefined, 250, 480, 170), one, { all: 1500 }), n(600));
  const both = { ask: "count-in", in: [1, 2], bound: "least" };
  const totals = { sets: [7000, 6000], all: 10000 };
  assert.deepEqual(answer("venn", venn(undefined, undefined, undefined, 0), both, totals), n(3000));
  const sorted = {
    kind: "venn",
    sets: [{ label: "more than 6000" }, { label: "ends in 0" }],
    box: true,
    regions: [
      { in: [1], texts: ["7801", "6400"] },
      { in: [1, 2], texts: ["7000", "10000"] },
      { in: [2], texts: ["2050"] },
    ],
  };
  const tests = { tests: [{ "more-than": 6000 }, { "ends-in": 0 }] };
  assert.deepEqual(answer("venn", sorted, { ask: "misplaced" }, tests), { text: "6400" });
  const round = { kind: "round", count: 14, numbers: true, start: 3, way: "clockwise" };
  assert.deepEqual(answer("round", round, { ask: "after-jumps" }, { jumps: 10000, step: 4 }), n(5));
  const far = {
    kind: "round",
    count: 1000,
    unseen: true,
    numbers: true,
    places: [{ at: 1 }, { at: 730 }],
  };
  assert.deepEqual(answer("round", far, { ask: "opposite", of: 730 }, { count: 1000 }), n(230));
  assert.deepEqual(
    answer("order", undefined, { ask: "line-length" }, { fromFront: 1700, fromBack: 2100 }),
    n(3799),
  );
  assert.deepEqual(answer("parity", undefined, { ask: "ring-size" }, { count: 5000 }), n(10000));
  const machine = {
    kind: "machine",
    chains: [{ ops: ["-2500", "÷2"], values: ["?", null, 3000] }],
  };
  assert.deepEqual(answer("machine", machine, { ask: "input" }), n(8500));
  const map = {
    kind: "map",
    places: [
      { id: "A", at: [0, 0] },
      { id: "B", at: [2, 0] },
      { id: "C", at: [4, 0] },
    ],
    roads: [
      { from: "A", to: "B", label: "4600 m" },
      { from: "B", to: "C", label: "?" },
    ],
  };
  const road = { ask: "road-length", through: ["A", "B", "C"], total: 10000 };
  assert.deepEqual(answer("map", map, road), n(5400));
  assert.deepEqual(refused("map", map, { ...road, total: 10001 }), [
    "question.total: must be from 1 to 10000",
  ]);
});

test("a number of four digits is made of cards, kept by clues and counted among its like", () => {
  const n = (number: number) => ({ number });
  const told = (ask: string, givens: unknown) => answer("enumerate", undefined, { ask }, givens);
  const byHand = (digits: number[], repeat: boolean) =>
    Array.from({ length: 9000 }, (_, i) => i + 1000).filter((v) => {
      const d = [...String(v)].map(Number);
      return d.every((x) => digits.includes(x)) && (repeat || new Set(d).size === 4);
    });
  for (const digits of [
    [0, 3, 5, 8],
    [0, 1, 2, 3, 4],
  ])
    for (const repeat of [false, true])
      assert.deepEqual(
        told("how-many-numbers", { digits, places: 4, repeat }),
        n(byHand(digits, repeat).length),
      );
  assert.deepEqual(
    told("largest-number", {
      places: 4,
      keep: [{ "digit-sum": 30 }, { different: true }, { "less-than": 9000 }],
    }),
    n(8976),
  );
  assert.deepEqual(
    told("only-number", {
      places: 4,
      keep: [
        { "more-than": 9900 },
        { place: "thousands", more: 8, of: "tens" },
        { "ends-in": 7 },
        { place: "hundreds", is: 9 },
      ],
    }),
    n(9917),
  );
  assert.deepEqual(told("times-written", { from: 1, to: 10000, digit: 7 }), n(4000));
  assert.deepEqual(told("how-many-pairs", { counts: [40, 25] }), n(1000));
  assert.deepEqual(told("how-many-pairs-within", { count: 100 }), n(4950));
  assert.deepEqual(told("ways-to-pay", { coins: [500, 1000, 2000], amount: 5000 }), n(12));
  assert.deepEqual(
    told("how-many-orders", {
      things: ["a", "b", "c", "d", "e"],
      rules: [{ who: "a", is: "next-to", of: "b" }],
    }),
    n(48),
  );
});
