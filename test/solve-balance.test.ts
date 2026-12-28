import assert from "node:assert/strict";
import { test } from "node:test";
import type { BalanceScene } from "../src/kinds/balance.ts";
import { SceneError } from "../src/render.ts";
import { balanceSolver, solve, worlds } from "../src/solve/balance.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { turns } from "./uses.ts";

const A = { ball: "red", label: "A" } as const;
const B = { ball: "blue", label: "B" } as const;
const C = { ball: "green", label: "C" } as const;
const D = { ball: "purple", label: "D" } as const;

function scene(...scales: BalanceScene["scales"]): BalanceScene {
  return { kind: "balance", scales };
}

test("one balance proves which of two things is heavier", () => {
  const s = scene({ left: ["fruit.pear"], right: ["fruit.apple"], tilt: "left" });
  assert.deepEqual(solve(s, { ask: "heaviest" }), { proved: true, answer: "fruit.pear" });
  assert.deepEqual(solve(s, { ask: "lightest" }), { proved: true, answer: "fruit.apple" });
});

test("a chain of balances proves the heaviest and the lightest", () => {
  const s = scene({ left: [A], right: [B], tilt: "left" }, { left: [B], right: [C], tilt: "left" });
  assert.deepEqual(solve(s, { ask: "heaviest" }), { proved: true, answer: A });
  assert.deepEqual(solve(s, { ask: "lightest" }), { proved: true, answer: C });
});

test("two balances that share the heaviest leave the lightest open", () => {
  const s = scene({ left: [A], right: [B], tilt: "left" }, { left: [A], right: [C], tilt: "left" });
  assert.deepEqual(solve(s, { ask: "heaviest" }), { proved: true, answer: A });
  const lightest = solve(s, { ask: "lightest" });
  assert.equal(lightest.proved, false);
});

test("level balances give how many of one thing balance another", () => {
  const s = scene(
    {
      left: ["fruit.watermelon"],
      right: ["fruit.pear", "fruit.pear", "fruit.pear"],
      tilt: "level",
    },
    { left: ["fruit.pear"], right: ["fruit.apple", "fruit.apple"], tilt: "level" },
  );
  assert.deepEqual(
    solve(s, { ask: "how-many", of: "fruit.apple", balance: ["fruit.watermelon"] }),
    {
      proved: true,
      answer: 6,
    },
  );
});

test("given weights prove which ball weighs 30 g, though not which weighs 10 g", () => {
  const s = scene(
    { left: [A, B], right: [C], tilt: "right" },
    { left: [D], right: [A, B], tilt: "level" },
  );
  const givens = { weights: [10, 20, 30, 40] };
  assert.deepEqual(solve(s, { ask: "weighs", weight: 30 }, givens), { proved: true, answer: D });
  assert.deepEqual(solve(s, { ask: "weighs", weight: 40 }, givens), { proved: true, answer: C });
  assert.equal(solve(s, { ask: "weighs", weight: 10 }, givens).proved, false);
});

test("balances that contradict each other prove nothing", () => {
  const s = scene({ left: [A], right: [B], tilt: "left" }, { left: [B], right: [A], tilt: "left" });
  assert.equal(solve(s, { ask: "heaviest" }).proved, false);
});

const ask = (s: unknown, question: unknown, givens?: unknown) =>
  prove("balance", s, question, givens);
const refused = (s: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("balance", s, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};

test("the solver of balances reads every balance and answers a thing, a number or a truth", () => {
  const s = scene({ left: [A], right: [B], tilt: "left" }, { left: [B], right: [C], tilt: "left" });
  assert.deepEqual(ask(s, { ask: "heaviest" }), {
    proved: true,
    answer: { thing: A },
    reads: ["scales[0]", "scales[1]"],
  });
  const heavier = ask(s, { ask: "heavier", a: C, b: A });
  assert.deepEqual(heavier.proved && heavier.answer, { truth: false });
  const level = scene(
    { left: ["fruit.watermelon"], right: ["fruit.pear", "fruit.pear"], tilt: "level" },
    { left: ["fruit.pear"], right: ["fruit.apple", "fruit.apple"], tilt: "level" },
  );
  const many = ask(level, { ask: "how-many", of: "fruit.apple", balance: ["fruit.watermelon"] });
  assert.deepEqual(many.proved && many.answer, { number: 4 });
  const givens = { weights: [10, 20, 30, 40] };
  const s4 = scene(
    { left: [A, B], right: [C], tilt: "right" },
    { left: [D], right: [A, B], tilt: "level" },
  );
  const weighs = ask(s4, { ask: "weighs", weight: 30 }, givens);
  assert.deepEqual(weighs.proved && weighs.answer, { thing: D });
  assert.deepEqual(balanceSolver.facts(s4), ["scales[0]", "scales[1]"]);
});

test("a possible tie leaves the heaviest or lightest undecided among the things it may be", () => {
  const s = scene({ left: [A], right: [B], tilt: "left" }, { left: [A], right: [C], tilt: "left" });
  const lightest = ask(s, { ask: "lightest" });
  assert.deepEqual(lightest, {
    proved: false,
    candidates: [{ thing: B }, { thing: C }],
    why: "a tie is possible, and the balances allow each of them",
    reads: ["scales[0]", "scales[1]"],
  });
  const task = {
    solver: "balance",
    scene: s,
    question: { ask: "lightest" },
    options: [{ thing: A }, { thing: B }, { thing: C }, { undecided: true }, { thing: D }],
    key: 3,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
});

test("candidates that solve names become values; reasons leave a proof with none", () => {
  const s = scene({ left: [A, B], right: [C], tilt: "level" });
  const open = ask(s, { ask: "heavier", a: A, b: B });
  assert.deepEqual(!open.proved && open.candidates, [{ truth: false }, { truth: true }]);
  const contradict = scene(
    { left: [A], right: [B], tilt: "left" },
    { left: [B], right: [A], tilt: "left" },
  );
  assert.deepEqual(ask(contradict, { ask: "heaviest" }), {
    proved: false,
    candidates: [],
    why: "the balances contradict each other",
    reads: ["scales[0]", "scales[1]"],
  });
  const nothing = ask(s, { ask: "weighs", weight: 40 }, { weights: [10, 20, 30, 40] });
  assert.deepEqual(!nothing.proved && nothing.why, "nothing weighs that");
  const half = scene({ left: [A, A], right: [B, B, B], tilt: "level" });
  const ratio = ask(half, { ask: "how-many", of: A, balance: [B] }, { weights: [2, 3] });
  assert.deepEqual(ratio, {
    proved: false,
    candidates: [],
    why: "no whole number of things balances",
    reads: ["scales[0]"],
  });
  assert.equal(balanceSolver.solve(undefined, { ask: "heaviest" }, {}).proved, false);
});

test("a question about balances that is wrong, or names a thing on no balance, is refused", () => {
  const s = scene({ left: [A], right: [B], tilt: "left" });
  assert.deepEqual(refused(s, { ask: "weighs", weight: 0 }), [
    "question.weight: must be from 1 to 10000",
  ]);
  assert.deepEqual(refused(s, { ask: "heavier", a: C, b: "fruit.nothing" }), [
    "question.a: green ball C is on no balance",
    'question.b: "fruit.nothing" is not an object of the list',
  ]);
  assert.deepEqual(refused(s, { ask: "how-many", of: A, balance: [] }), [
    "question.balance: must hold at least 1",
  ]);
  assert.deepEqual(refused(s, { ask: "heaviest" }, { weights: [1], order: true }), [
    "givens.order: not a member of the givens of balances",
    "givens.weights: 1 weights for 2 different things",
  ]);
  assert.deepEqual(refused(s, { ask: "heaviest" }, { weights: [0, 2] }), [
    "givens.weights[0]: must be from 1 to 10000",
  ]);
  assert.deepEqual(refused(s, { ask: "heaviest" }, []), ["givens: must be an object"]);
  const crowd = scene({
    left: [A, B, C, D],
    right: ["fruit.pear", "fruit.apple", "fruit.lemon", "fruit.kiwi"],
    tilt: "level",
  });
  assert.deepEqual(refused(crowd, { ask: "heaviest" }), [
    "scales: at most 7 different things for the solver",
  ]);
});

const g = (weight: string) => ({ weight });
const weigh = (s: unknown, question: object) => {
  const proof = ask(s, { ask: "weight-of", ...question });
  return proof.proved ? proof.answer : proof.why;
};
const pineapples = scene({
  left: ["fruit.pineapple", "fruit.pineapple", g("200 g")],
  right: [g("1 kg")],
  tilt: "level",
});
const melon = scene(
  { left: ["fruit.melon"], right: [g("800 g")], tilt: "level" },
  { left: ["fruit.melon"], right: [g("500 g")], tilt: "left" },
);

test("weight-of finds what things weigh together, or how much more, from the weights on the pans", () => {
  assert.deepEqual(ask(pineapples, { ask: "weight-of", of: ["fruit.pineapple"] }), {
    proved: true,
    answer: { number: 400 },
    reads: ["scales[0]"],
  });
  const pairs = scene(
    { left: [A, B], right: [g("240 g")], tilt: "level" },
    { left: [B, C], right: [g("160 g")], tilt: "level" },
    { left: [A, C], right: [g("200 g")], tilt: "level" },
  );
  assert.deepEqual(weigh(pairs, { of: [A, B, C] }), { number: 300 });
  assert.deepEqual(weigh(pairs, { of: [A, A, B] }), { number: 380 });
  assert.deepEqual(weigh(melon, { of: ["fruit.melon"], than: [g("500 g")] }), { number: 300 });
  const kilos = scene({ left: [A], right: [g("2 kg"), g("1000 g")], tilt: "level" });
  assert.deepEqual(weigh(kilos, { of: [A], unit: "kg" }), { number: 3 });
  assert.deepEqual(weigh(kilos, { of: [A], unit: "g" }), { number: 3000 });
  assert.deepEqual(solve(kilos, { ask: "weight-of", of: [A] }), { proved: true, answer: 3000 });
  const missing = scene({ left: [g("300 g"), { ask: true }], right: [g("1 kg")], tilt: "level" });
  assert.deepEqual(weigh(missing, { of: [{ ask: true }] }), { number: 700 });
  // Only the pair is settled, and only the pair is asked; and more things than a search could try.
  const pair = scene({ left: [A, B], right: [g("240 g")], tilt: "level" });
  assert.deepEqual(weigh(pair, { of: [B, A] }), { number: 240 });
  const cards = [..."abcdefgh"].map((card) => ({ card }));
  const many = scene({ left: cards, right: [g("1 kg")], tilt: "level" });
  assert.deepEqual(weigh(many, { of: cards, unit: "kg" }), { number: 1 });
});

test("weight-of proves nothing that the balances leave open or contradict", () => {
  const clash = "no weights above 0 agree with every balance";
  const level = (left: BalanceScene["scales"][0]["left"], ...right: string[]) =>
    ({ left, right: right.map(g), tilt: "level" }) as const;
  assert.equal(
    weigh(scene(level([A], "200 g"), level([A], "300 g")), { of: [A] }),
    clash,
    "the level balances disagree",
  );
  assert.equal(weigh(scene(level([A, g("200 g")], "200 g")), { of: [A] }), clash, "A weighs 0");
  assert.equal(weigh(scene(level([A, g("1 kg")], "200 g")), { of: [A] }), clash, "A weighs less");
  // C and D weigh 0 together, though neither is settled alone.
  assert.equal(
    weigh(scene(level([A, B], "200 g"), level([A, B, C, D], "200 g")), { of: [A, B] }),
    clash,
  );
  assert.equal(
    weigh(scene(level([A], "200 g"), { left: [A], right: [g("300 g")], tilt: "left" }), {
      of: [A],
    }),
    clash,
    "a tipped balance disagrees",
  );
  assert.equal(
    weigh(scene(level([A], "200 g"), { left: [A], right: [B], tilt: "left" }), { of: [A] }),
    "the level balances do not settle by how much scales[1] tips",
  );
  assert.equal(
    weigh(scene(level([A, B], "240 g")), { of: [A] }),
    "the level balances leave the weight asked open",
  );
  assert.equal(
    weigh(scene(level([A, A], "25 g")), { of: [A] }),
    "the answer is 25/2 g, no whole number above 0",
  );
  assert.equal(
    weigh(melon, { of: ["fruit.melon"], unit: "kg" }),
    "the answer is 4/5 kg, no whole number above 0",
  );
  assert.equal(
    weigh(melon, { of: [g("500 g")], than: ["fruit.melon"] }),
    "the answer is -300 g, no whole number above 0",
  );
  assert.equal(
    weigh(melon, { of: ["fruit.melon"], than: [g("800 g")] }),
    "the answer is 0 g, no whole number above 0",
  );
  const open = ask(scene(level([A, B], "240 g")), { ask: "weight-of", of: [A] });
  assert.deepEqual(open.proved ? undefined : open.candidates, []);
});

test("weight-of asked with no check before it says which weight it cannot read", () => {
  const why = (weight: string) => ({
    proved: false,
    candidates: [`the weight "${weight}" is not written as "200 g" or "1 kg"`],
  });
  const s = scene({ left: [A], right: [{ weight: "200g" }], tilt: "level" });
  assert.deepEqual(solve(s, { ask: "weight-of", of: [A] }), why("200g"));
  const read = scene({ left: [A], right: [{ weight: "200 g" }], tilt: "level" });
  assert.deepEqual(solve(read, { ask: "weight-of", of: [A], than: [{ weight: "5" }] }), why("5"));
});

test("weight-of refuses a weight written another way and what is on no balance", () => {
  const q = { ask: "weight-of", of: [A] };
  for (const weight of ["200g", "0 g", "10001 g", "1.5 kg", "05", "0", "10001", "200 ml"])
    assert.deepEqual(refused(scene({ left: [A], right: [g(weight)], tilt: "level" }), q), [
      'scales[0].right[0].weight: weight-of reads a whole number from 1 to 10000, a space, and g or kg, as "200 g", or in every weight the number alone, as "50"',
    ]);
  assert.deepEqual(
    refused(
      scene({ left: [A, { ask: true }], right: [{ ask: true }, { empty: true }], tilt: "level" }),
      q,
    ),
    [
      "scales[0].right[0]: a second question mark, and the two may weigh differently",
      "scales[0].right[1]: weight-of reads no empty place on a pan",
    ],
  );
  assert.deepEqual(
    refused(pineapples, {
      ask: "weight-of",
      of: ["fruit.apple"],
      than: [g("1000 g")],
      unit: "lb",
    }),
    [
      "question.unit: must be one of g, kg",
      "question.of[0]: apple is on no balance",
      "question.than[0]: weight of 1000 g is on no balance",
    ],
  );
  assert.deepEqual(refused(pineapples, { ask: "weight-of" }), ["question.of: must be a list"]);
  assert.deepEqual(
    refused(pineapples, { ask: "weight-of", of: ["fruit.pineapple"] }, { weights: [1, 2] }),
    ["givens.weights: not a member of the givens of this solver, which takes none"],
  );
  assert.deepEqual(refused(undefined, q), [
    "scene: weight-of reads a scene of balances, and the task has none",
  ]);
});

/** dice gives the same whole numbers from 0 below n in every run. */
const dice = (seed: number) => {
  let x = seed;
  return (n: number) => {
    x = (x * 48271) % 2147483647;
    return x % n;
  };
};

test("weight-of agrees with trying the weights near the true ones", () => {
  const roll = dice(7);
  const things = [A, B, C];
  const seen = { proved: 0, open: 0, unsettled: 0 };
  for (let k = 0; k < 150; k++) {
    const real = things.map(() => 200 * (1 + roll(3)));
    const total = (pan: readonly object[], w: readonly number[]) =>
      pan.reduce((sum, t) => sum + w[things.indexOf(t as typeof A)]!, 0);
    const pan = () => Array.from({ length: 1 + roll(2) }, () => things[roll(3)]!);
    const plain = Array.from({ length: 1 + roll(3) }, () => {
      const [left, right] = [pan(), pan()];
      return { left, right, gap: total(left, real) - total(right, real), even: roll(4) > 0 };
    });
    const s = scene(
      ...plain.map(({ left, right, gap, even }) => {
        if (gap === 0) return { left, right, tilt: "level" as const };
        if (!even) return { left, right, tilt: gap > 0 ? ("left" as const) : ("right" as const) };
        const more = g(`${Math.abs(gap)} g`);
        return gap > 0
          ? { left, right: [...right, more], tilt: "level" as const }
          : { left: [...left, more], right, tilt: "level" as const };
      }),
    );
    const of = plain[0]!.left;
    // Every world near the true weights in which the level balances stay level.
    const near: number[][] = [];
    for (let a = -7; a <= 7; a++)
      for (let b = -7; b <= 7; b++)
        for (let c = -7; c <= 7; c++) {
          const w = [real[0]! + 25 * a, real[1]! + 25 * b, real[2]! + 25 * c];
          if (
            plain.every(
              (p) => (p.gap !== 0 && !p.even) || total(p.left, w) - total(p.right, w) === p.gap,
            )
          )
            near.push(w);
        }
    const differ = (f: (w: number[]) => number) => new Set(near.map(f)).size > 1;
    const proof = ask(s, { ask: "weight-of", of });
    if (proof.proved) {
      seen.proved++;
      assert.deepEqual(proof.answer, { number: total(of, real) });
      assert.ok(!differ((w) => total(of, w)));
    } else if (proof.why.includes("leave")) {
      seen.open++;
      assert.ok(differ((w) => total(of, w)));
    } else {
      seen.unsettled++;
      const at = Number(/scales\[(\d)\] tips/.exec(proof.why)![1]);
      const p = plain[at]!;
      assert.ok(differ((w) => total(p.left, w) - total(p.right, w)));
    }
  }
  assert.ok(Math.min(...Object.values(seen)) >= 10, JSON.stringify(seen));
});

test("weight-of finds a contradiction exactly where no weights from 1 to 12 agree", () => {
  const roll = dice(11);
  const things = [A, B, C];
  const seen = { clash: 0, agree: 0 };
  for (let k = 0; k < 300; k++) {
    const pan = () => Array.from({ length: 1 + roll(2) }, () => things[roll(3)]!);
    const s = scene(
      ...Array.from({ length: 2 + roll(3) }, () => ({
        left: pan(),
        right: pan(),
        tilt: (["left", "right", "level"] as const)[roll(3)]!,
      })),
    );
    const some = worlds(s).length > 0;
    const why = weigh(s, { of: s.scales[0]!.left });
    assert.equal(why === "no weights above 0 agree with every balance", !some, JSON.stringify(s));
    seen[some ? "agree" : "clash"]++;
  }
  assert.ok(Math.min(...Object.values(seen)) >= 30, JSON.stringify(seen));
});

test("weight-of reads weights written as bare numbers, and answers with one", () => {
  const card = (name: string) => ({ card: name });
  const bare = (left: object[], weight: string) =>
    ({ left, right: [{ weight }], tilt: "level" }) as BalanceScene["scales"][0];
  const [pencil, notebook, ruler] = ["x", "y", "n"].map(card) as [object, object, object];
  const pairs = scene(
    bare([pencil, notebook], "50"),
    bare([notebook, ruler], "70"),
    bare([pencil, ruler], "60"),
  );
  assert.deepEqual(weigh(pairs, { of: [pencil, notebook, ruler] }), { number: 90 });
  assert.deepEqual(weigh(pairs, { of: [ruler], than: [pencil] }), { number: 20 });
  assert.deepEqual(weigh(scene(bare([pencil], "10000")), { of: [pencil, pencil] }), {
    number: 20000,
  });
  // A letter with a number beside it on one pan.
  const beside = scene(bare([pencil, { weight: "8" }], "50"));
  assert.deepEqual(weigh(beside, { of: [pencil] }), { number: 42 });
  assert.equal(
    weigh(scene(bare([pencil, pencil], "7")), { of: [pencil] }),
    "the answer is 7/2, no whole number above 0",
  );
  const q = { ask: "weight-of", of: [pencil] };
  assert.deepEqual(refused(pairs, { ...q, unit: "g" }), [
    "question.unit: the weights are bare numbers, and so is the answer",
  ]);
  const mixed = scene(bare([pencil, notebook], "50"), bare([notebook], "20 g"));
  assert.deepEqual(refused(mixed, q), [
    'scales[1].right[0].weight: "20 g" beside "50"; every weight of a scene has a unit, or none has',
  ]);
  // Asked with no check before it, solve says the same.
  const told = (s: BalanceScene, question: object) =>
    solve(s, { ask: "weight-of", of: [{ card: "x" }], ...question });
  assert.deepEqual(told(mixed, {}), {
    proved: false,
    candidates: ['the weight "20 g" is not written as "50"'],
  });
  assert.deepEqual(told(pairs, { unit: "kg" }), {
    proved: false,
    candidates: ["the weights are bare numbers and have no unit"],
  });
});
