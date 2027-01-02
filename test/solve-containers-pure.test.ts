import assert from "node:assert/strict";
import { test } from "node:test";
import { checkTask, prove } from "../src/solve/index.ts";
import { refusals, told } from "./uses.ts";

type Vessel = { capacity: number; level: number };
const vessels = (...of: [number, number][]): Vessel[] =>
  of.map(([capacity, level]) => ({ capacity, level }));
/** Taken out of the vessel 0 and made up with water. */
const replaced = (amount: number | string) => [
  { from: 0, to: "out", amount },
  { from: "tap", to: 0, amount },
];
/** What is found at the end: how much juice the vessel of holds. */
// biome-ignore lint/suspicious/noThenProperty: a member of the givens, awaited nowhere
const end = (of: number, juice: number | string) => ({ then: { of, juice } });
const ask = (want: string, more: object = {}) => ({ ask: "pure-after", want, ...more });
const pure = (question: object, givens: object, scene?: unknown) =>
  told("containers", question, givens, scene);
const refused = (question: object, givens?: unknown, scene?: unknown, options?: object[]) =>
  refusals("containers", question, givens, scene, options);
const tank = {
  kind: "containers",
  unit: "l",
  liquid: "orange",
  vessels: [
    { type: "tank", capacity: 80 },
    { type: "jug", capacity: 20, ask: true },
  ],
  steps: [{ levels: [80, 0] }],
};
const twice = {
  pure: ["1", "0"],
  moves: replaced("?"),
  times: 2,
  ...end(0, 45),
};
const full = (capacity: number) => ({ vessels: vessels([capacity, capacity]), pure: ["1"] });

test("what is left of the juice is followed through the moves", () => {
  const juice = ask("juice", { of: 0 });
  assert.equal(pure(juice, { ...full(24), moves: replaced("1/2"), times: 3 }), 3);
  assert.equal(pure(juice, { ...full(50), moves: replaced(10), times: 2 }), 32);
  const thirds = ["1/3", "1/4", "1/5"].flatMap(replaced);
  assert.equal(pure(juice, { ...full(60), moves: thirds }), 24);
  assert.equal(pure(juice, { ...full(27), moves: replaced("1/3"), times: 3 }), 8);
  assert.equal(
    pure(juice, { ...full(25), moves: replaced("1/3") }),
    "the answer is 50/3, no whole number",
  );
  assert.equal(pure(ask("percent", { of: 0 }), { ...full(7), moves: replaced("30%") }), 70);
  const over = {
    vessels: vessels([16, 12], [16, 12]),
    pure: ["1", "0"],
    moves: [
      { from: 0, to: 1, amount: 4 },
      { from: 1, to: 0, amount: 4 },
    ],
  };
  assert.equal(pure(ask("water", { of: 0 }), over), 3);
  assert.equal(pure(ask("juice", { of: 1 }), over), 3);
  assert.equal(pure(ask("ratio", { of: 0 }), over), "3 : 1");
  const mixed = { ...over, pure: ["3/4", "1/4"], moves: over.moves.slice(0, 1) };
  assert.equal(pure(ask("percent", { of: 1 }), mixed), "the answer is 75/2, no whole number");
});

test("a mixture is a ratio of juice to water in the fewest whole parts", () => {
  const bowl = (...of: [number, string][]) => ({
    vessels: vessels(...of.map(([v]) => [v, v] as [number, number]), [30, 0]),
    pure: [...of.map(([, part]) => part), "0"],
    moves: of.map((_, from) => ({ from, to: of.length, amount: "all" })),
  });
  assert.equal(pure(ask("ratio", { of: 2 }), bowl([4, "3/4"], [8, "1/4"])), "5 : 7");
  const three = { ...bowl([10, "1/5"], [10, "3/10"], [10, "?"]), ...end(3, "2/5") };
  assert.equal(pure(ask("unknown"), three), "7 : 3");
  const counted = { ...three, ...end(3, 12) };
  assert.equal(pure(ask("unknown"), counted), "7 : 3");
  const most = { ...three, ...end(3, "90%") };
  assert.equal(pure(ask("unknown"), most), "no mixture gives what is there at the end");
  const clear = { ...three, ...end(3, 5) };
  assert.equal(pure(ask("unknown"), clear), "there is no juice in it, and no ratio");
  const same = { ...three, ...end(0, 0) };
  assert.equal(pure(ask("unknown"), same), "what is there at the end does not tell the mixture");
  const juice = bowl([4, "1"], [8, "1"]);
  assert.equal(pure(ask("ratio", { of: 2 }), juice), "there is no water in it, and no ratio");
  const thin = { ...full(5000), moves: replaced(4999) };
  assert.equal(
    pure(ask("ratio", { of: 0 }), thin),
    "the ratio is 1 : 4999, with a number above 100",
  );
  const gone = { ...full(10), moves: [{ from: 0, to: "out", amount: "all" }] };
  assert.equal(pure(ask("percent", { of: 0 }), gone), "the vessel is empty at the end");
  assert.equal(pure(ask("juice", { of: 0 }), gone), 0);
});

test("times counts until less than a part of the juice is left", () => {
  const times = (below: string, moves: object[], capacity = 10) =>
    pure(ask("times", { of: 0, below }), { ...full(capacity), moves });
  assert.equal(times("1/2", replaced("1/4")), 3);
  // A quarter left is not less than a quarter.
  assert.equal(times("1/4", replaced("1/2")), 3);
  assert.equal(times("25%", replaced("1/2")), 3);
  assert.equal(times("1/2", [{ from: 0, to: "out", amount: 2 }]), 3);
  assert.equal(times("1/2", replaced(1), 10_000), "so little juice is not left after 100 times");
  const back = {
    vessels: vessels([10, 10], [12, 0]),
    pure: ["1", "0"],
    moves: [{ from: 1, to: 0, amount: 1 }],
  };
  assert.deepEqual(refused(ask("times", { of: 0, below: "1/2" }), back), [
    "givens.moves[0]: vessels[1] does not hold so much",
  ]);
  const spilt = { ...full(10), moves: [{ from: 0, to: "out", amount: 4 }] };
  assert.equal(
    pure(ask("times", { of: 0, below: "1/100" }), spilt),
    "time 3 cannot be done: vessels[0] does not hold so much",
  );
});

test("the unknown amount is the one whole amount that fits", () => {
  assert.equal(pure(ask("unknown"), twice, tank), 20);
  const proof = prove("containers", tank, ask("unknown"), twice);
  // The picture shows "?" in place of the capacity asked, so the capacity is not reported.
  assert.deepEqual(proof.reads, [
    "vessels[0]",
    "vessels[1].type",
    "vessels[1].ask",
    "steps[0].levels[0]",
    "steps[0].levels[1]",
  ]);
  const jug = { ...tank, vessels: [tank.vessels[0], { ...tank.vessels[1], capacity: 30 }] };
  assert.equal(
    pure(ask("unknown"), twice, jug),
    "the amount is 20, and the vessel asked is drawn to hold 30",
  );
  const through = {
    ...twice,
    moves: [
      { from: 0, to: 1, amount: "?" },
      { from: 1, to: "out", amount: "all" },
      { from: "tap", to: 0, amount: "?" },
    ],
  };
  assert.equal(pure(ask("unknown"), through, tank), 20);
  assert.equal(
    pure(ask("unknown"), { ...twice, ...end(0, 44) }, tank),
    "only an amount between 20 and 21 gives what is there at the end",
  );
  const { then: _, ...open } = twice;
  const empty = { ...full(80), ...open, pure: ["1"] };
  assert.equal(
    pure(ask("unknown"), { ...empty, ...end(0, 81) }),
    "no amount gives what is there at the end",
  );
});

test("every jug is found from what two times leave of a full tank", () => {
  for (let capacity = 2; capacity <= 40; capacity++)
    for (let jug = 1; jug <= capacity; jug++) {
      const left = (capacity - jug) ** 2 / capacity;
      if (!Number.isInteger(left)) continue;
      const givens = { ...twice, ...full(capacity), ...end(0, left) };
      assert.equal(pure(ask("unknown"), givens), jug, `${capacity} ${jug}`);
    }
});

test("nothing is proved where two amounts fit", () => {
  // What goes over at the end is x · (20 - x) ÷ 20 of juice, which rises and falls again.
  const arch = {
    vessels: vessels([20, 20], [40, 0]),
    pure: ["1", "0"],
    moves: [
      { from: 0, to: "out", amount: "?" },
      { from: "tap", to: 0, amount: "?" },
      { from: 0, to: 1, amount: "?" },
    ],
  };
  const two = prove("containers", undefined, ask("unknown"), {
    ...arch,
    ...end(1, 5),
  });
  assert.ok(two.proved, "10 alone, at the top of the arch");
  const both = { ...arch, vessels: vessels([25, 25], [40, 0]), ...end(1, 4) };
  const open = prove("containers", undefined, ask("unknown"), both);
  assert.ok(!open.proved);
  assert.deepEqual(open.candidates, [{ number: 5 }, { number: 20 }]);
  // Thinned twice, x · (64 - x) · (64 - x) ÷ 4096 is 9 at 16 and once more between 27 and 28.
  const [out, filled, over] = arch.moves;
  const thinned = {
    vessels: vessels([64, 64], [64, 0]),
    pure: ["1", "0"],
    moves: [out, filled, out, filled, over],
    ...end(1, 9),
  };
  assert.equal(pure(ask("unknown"), thinned), "16 fits, and so does one between 27 and 28");
});

test("nothing is proved where an amount that is not whole fits beside the whole one", () => {
  const found = (capacity: number, level: number, part: string, moves: object[], more: object) =>
    pure(ask("unknown"), { vessels: vessels([capacity, level]), pure: [part], moves, ...more });
  const [out, filled] = replaced("?");
  const no = (fits: number, from: number) =>
    `${fits} fits, and so does one between ${from} and ${from + 1}`;
  // No juice is there, whatever is poured, and more than 1 cannot be poured twice from 3.
  assert.equal(found(6, 3, "0", [out!], { times: 2, ...end(0, 0) }), no(1, 1));
  // Half an amount does what the whole one does: under 1, and over the last whole one, 3.
  const half = { from: 0, to: "out", amount: 2 };
  assert.equal(found(4, 3, "1", [filled!, half], { times: 2, ...end(0, "1/2") }), no(1, 0));
  const thrice = [out!, filled!, out!];
  assert.equal(found(8, 7, "1/4", thrice, { times: 2, ...end(0, "5/28") }), no(1, 3));
});

test("the exact run agrees with one in plain numbers, moves chosen at random", () => {
  let seed = 7;
  const next = (n: number) => {
    seed = (seed * 48271) % 2147483647;
    return seed % n;
  };
  let proved = 0;
  for (let k = 0; k < 400; k++) {
    const of = [0, 1, 2].map(() => {
      const capacity = 8 + next(13);
      return [capacity, 1 + next(capacity)] as [number, number];
    });
    const quarters = of.map(() => next(5));
    const moves = Array.from({ length: 1 + next(4) }, () => {
      const from = next(4);
      const to = (from + 1 + next(3)) % 4;
      return {
        from: from === 3 ? "tap" : from,
        to: to === 3 ? "out" : to,
        amount: 1 + next(6),
      };
    });
    if ([0, 1, 2].some((i) => !moves.some((m) => m.from === i || m.to === i))) continue;
    const level = of.map(([, l]) => l);
    const juice = level.map((l, i) => (l * quarters[i]!) / 4);
    let held = true;
    for (const { from, to, amount } of moves) {
      let part = 0;
      if (typeof from === "number") {
        held &&= level[from]! >= amount;
        part = juice[from]! / level[from]!;
        level[from]! -= amount;
        juice[from]! -= part * amount;
      }
      if (typeof to === "number") {
        level[to]! += amount;
        juice[to]! += part * amount;
        held &&= level[to]! <= of[to]![0];
      }
      if (!held) break;
    }
    const givens = { vessels: vessels(...of), pure: quarters.map((q) => `${q}/4`), moves };
    if (!held) {
      assert.match(refused(ask("juice", { of: 0 }), givens)[0]!, /^givens\.moves\[\d\]: vessels/);
      continue;
    }
    for (const at of [0, 1, 2]) {
      const said = pure(ask("juice", { of: at }), givens);
      if (Math.abs(juice[at]! - Math.round(juice[at]!)) < 1e-9) {
        assert.equal(said, Math.round(juice[at]!));
        proved++;
      } else assert.match(String(said), /no whole number/);
    }
  }
  assert.ok(proved > 50, `${proved}`);
});

test("pure-after refuses what it cannot read", () => {
  const juice = ask("juice", { of: 0 });
  const good = { ...full(24), moves: replaced(6) };
  assert.deepEqual(refused(ask("tea"), good), [
    "question.want: must be one of juice, water, percent, ratio, times, unknown",
  ]);
  assert.deepEqual(refused(juice), [
    'givens: must be an object, as {"pure": ["1"], "moves": [{"from": 0, "to": "out", "amount": 10}]}',
  ]);
  assert.deepEqual(refused(ask("juice", { of: 3, below: "1/2" }), { ...good, times: 11 }), [
    "givens.times: must be from 1 to 10",
    "question.of: there is no givens.vessels[3]",
    "question.below: only want times takes it",
  ]);
  const moves = [
    5,
    { from: 0, to: 0, amount: "1" },
    { from: "tap", to: "out", amount: "all" },
    { from: 7, to: "out", amount: 0 },
  ];
  const amount =
    'must be a whole number, a part of the capacity above 0 and below 1, as "1/3", "all" or "?"';
  assert.deepEqual(refused(juice, { ...good, moves }), [
    'givens.moves[0]: must be a move, as {"from": 0, "to": "out", "amount": 10}',
    `givens.moves[1].amount: ${amount}`,
    "givens.moves[1].to: must be another vessel than from",
    "givens.moves[2]: the tap pours into a vessel, not out",
    "givens.moves[2].amount: the tap has no end; give how much it pours",
    "givens.moves[3].from: there is no givens.vessels[7]",
    "givens.moves[3].amount: must be from 1 to 10000",
  ]);
  const odd = { vessels: [7, { capacity: 5, level: 6 }], pure: ["1", "3/2"], moves: replaced(1) };
  assert.deepEqual(refused(juice, odd).slice(0, 2), [
    'givens.vessels[0]: must be a vessel, as {"capacity": 16, "level": 12}',
    "givens.vessels[1].level: must be from 0 to 5",
  ]);
  const shares = { vessels: vessels([9, 9], [9, 0]), pure: ["1/101", "1"], moves: replaced(1) };
  assert.deepEqual(refused(juice, shares), [
    'givens.pure[0]: must be a part from 0 to 1, as "1", "1/4" or "30%", or "?"',
    'givens.pure[1]: the vessel is empty; write "0"',
  ]);
  assert.deepEqual(refused(juice, { ...good, moves: [{ from: "tap", to: 0, amount: 1 }] }), [
    "givens.moves[0]: vessels[0] runs over",
  ]);
  const dry = [{ from: 0, to: "out", amount: "all" }];
  assert.deepEqual(refused(juice, { ...good, moves: dry, times: 2 }), [
    "givens.moves[0]: vessels[0] is empty, and the move pours nothing",
  ]);
});

test("one unknown is asked, and only by unknown", () => {
  const juice = ask("juice", { of: 0 });
  const unknown = ask("unknown");
  const { then, ...open } = twice;
  const known = { ...full(80), moves: replaced(20), times: 2 };
  assert.deepEqual(refused(unknown, { ...known, then }), [
    'question.want: unknown asks for the "?" of the givens, and there is none',
  ]);
  assert.deepEqual(refused(unknown, { ...known, pure: ["?"], moves: replaced("?"), then }), [
    'givens: hold two unknowns; give one "?"',
  ]);
  assert.deepEqual(refused(juice, open, tank), [
    'question.want: juice reads givens with no "?"; ask unknown for it',
  ]);
  assert.deepEqual(refused(juice, { ...known, then }), [
    "givens.then: only want unknown is found from what is there at the end",
  ]);
  assert.deepEqual(refused(ask("unknown", { of: 0 }), open, tank), [
    'givens.then: must be what is found at the end, as {"of": 0, "juice": 45}',
    'question.of: unknown asks for the one "?"; leave it out',
  ]);
  const over = { ...twice, ...end(0, "3/2") };
  assert.equal(
    refused(unknown, over, tank)[0],
    'givens.then.juice: must be a whole number, or a part from 0 to 1, as "2/5"',
  );
  const times = ask("times", { of: 0, below: "1" });
  assert.deepEqual(refused(times, known), [
    "givens.times: how many times is asked; leave it out",
    'question.below: must be a part above 0 and below 1, as "1/2"',
  ]);
  const water = { ...full(80), pure: ["0"], moves: replaced(20) };
  assert.deepEqual(refused(ask("times", { of: 0, below: "1/2" }), water), [
    "question.of: the vessel holds no juice at the start",
  ]);
  const ratios = [{ text: "1 : 3" }, { text: "2 : 6" }];
  assert.deepEqual(refused(ask("ratio", { of: 0 }), known, undefined, ratios), [
    "options[1]: 2 : 6 is the same ratio as options[0], 1 : 3",
  ]);
});

test("a scene shows one row, and no vessel that the moves leave out", () => {
  const juice = ask("juice", { of: 0 });
  const plain = (...of: [number, number][]) => ({
    kind: "containers",
    amounts: true,
    vessels: of.map(([capacity]) => ({ type: "glass", capacity })),
    steps: [{ levels: of.map(([, level]) => level) }],
  });
  const givens = { pure: ["1", "0"], moves: replaced(10), times: 2 };
  assert.equal(pure(juice, givens, plain([50, 50], [10, 0])), 32);
  const idle =
    "givens.moves: none names vessels[1]; such a vessel stands empty and holds as much as a move pours";
  assert.deepEqual(refused(juice, givens, plain([50, 50], [12, 0])), [idle]);
  assert.deepEqual(refused(juice, givens, plain([50, 50], [10, 4])), [idle]);
  assert.deepEqual(refused(juice, { ...givens, vessels: [] }, plain([50, 50], [10, 0])), [
    "givens.vessels: the scene draws the vessels; leave them out",
  ]);
  assert.deepEqual(refused(juice, givens, tank), [
    'vessels: a capacity is asked, and no move pours "?"',
    idle,
  ]);
  const asked = {
    ...tank,
    amounts: true,
    vessels: tank.vessels.map((v) => ({ ...v, ask: true })),
    steps: [{ levels: ["?", 5] }],
  };
  assert.deepEqual(refused(ask("unknown"), twice, asked).slice(0, 3), [
    "vessels: pure-after asks one capacity at most",
    "steps[0].levels[0]: pure-after reads every level; draw it",
    "steps[0].levels[1]: the vessel whose capacity is asked stands empty",
  ]);
  const five = plain([5, 5], [5, 5], [5, 5], [5, 5], [5, 5]);
  const rows = { ...five, steps: [...five.steps, { levels: five.steps[0]!.levels }] };
  assert.deepEqual(refused(juice, givens, rows).slice(0, 2), [
    "steps: pure-after reads the vessels before any pour, one row of levels",
    "vessels: pure-after reads at most 4 vessels",
  ]);
});

test("the gate proves the keys of tasks of a pure drink", () => {
  const numbers = [15, 20, 35, 45, 60].map((number) => ({ number }));
  const jug = { solver: "containers", scene: tank, question: ask("unknown"), givens: twice };
  assert.deepEqual(checkTask({ ...jug, options: numbers, key: 1 }), []);
  const bowl = {
    solver: "containers",
    question: ask("ratio", { of: 2 }),
    givens: {
      vessels: vessels([4, 4], [8, 8], [12, 0]),
      pure: ["3/4", "1/4", "0"],
      moves: [0, 1].map((from) => ({ from, to: 2, amount: "all" })),
    },
  };
  const texts = ["1 : 1", "1 : 3", "5 : 7", "5 : 12", "7 : 5"].map((text) => ({ text }));
  assert.deepEqual(checkTask({ ...bowl, options: texts, key: 2 }), []);
});
