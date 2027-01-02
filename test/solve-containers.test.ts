import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { containersSolver } from "../src/solve/containers.ts";
import { prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { examples } from "./uses.ts";

const gallery = examples("containers");
const answer = (scene: unknown, question: unknown) => {
  const proof = prove("containers", scene, question);
  return proof.proved ? proof.answer : proof.why;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("containers", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const jugs = (levels: number[], capacities = [10, 10]) => ({
  kind: "containers",
  unit: "cups",
  marks: true,
  vessels: capacities.map((capacity, i) => ({ type: "jug", capacity, label: "AB"[i] })),
  steps: [{ levels }],
});

test("how-many-fills counts the fills a vessel gives or takes, reading both vessels and their levels", () => {
  assert.deepEqual(prove("containers", gallery[27], { ask: "how-many-fills", of: 1, from: 0 }), {
    proved: true,
    answer: { number: 6 },
    reads: ["vessels[1]", "vessels[0]", "steps[0].levels[1]", "steps[0].levels[0]"],
  });
  assert.deepEqual(answer(gallery[29], { ask: "how-many-fills", of: 0, into: 1 }), { number: 3 });
  assert.equal(
    answer(jugs([7, 0], [10, 2]), { ask: "how-many-fills", of: "B", from: "A" }),
    "7 is no whole number of fills of 2",
  );
  assert.equal(
    answer(jugs([10, 0], [10, 2]), { ask: "how-many-fills", of: "B", into: "A" }),
    "0 is no whole number of fills of 2",
  );
});

test("pour-to-equal pours half the gap, when it is even and there is room", () => {
  assert.deepEqual(answer(gallery[28], { ask: "pour-to-equal", a: "A", b: "B" }), { number: 3 });
  assert.equal(
    answer(gallery[28], { ask: "pour-to-equal", a: "B", b: "A" }),
    "the vessel a holds no more than the vessel b",
  );
  assert.equal(
    answer(jugs([7, 2]), { ask: "pour-to-equal", a: 0, b: 1 }),
    "the levels differ by 5, an odd gap",
  );
  assert.equal(
    answer(jugs([12, 2], [12, 4]), { ask: "pour-to-equal", a: 0, b: 1 }),
    "the vessel b has no room for 5 more",
  );
});

test("each wrong question, scene or givens is refused with its path", () => {
  assert.deepEqual(refused(gallery[27], { ask: "how-many-fills", of: 1 }), [
    "question.from: give exactly one of from and into",
  ]);
  assert.deepEqual(refused(gallery[27], { ask: "how-many-fills", of: 1, from: 1 }), [
    "question.from: names a vessel the question names already",
  ]);
  assert.deepEqual(refused(gallery[27], { ask: "how-many-fills", of: 0, from: 1 }), [
    "question.of: the vessel filled starts empty, and the picture shows it holding some",
  ]);
  assert.deepEqual(refused(gallery[28], { ask: "pour-to-equal", a: "A", b: "C" }), [
    "question.b: none of vessels is labelled C",
  ]);
  assert.deepEqual(refused(gallery[28], { ask: "pour-to-equal", a: "A", b: 1 }, { cups: 2 }), [
    "givens.cups: not a member of the givens of this solver, which takes none",
  ]);
  assert.deepEqual(refused(jugs(["?", 2] as never), { ask: "pour-to-equal", a: 0, b: 1 }), [
    "steps[0].levels[0]: pour-to-equal reads the level of question.a; draw it",
  ]);
  const poured = gallery.find((s) => (s as { steps: unknown[] }).steps.length > 1) as object;
  assert.deepEqual(
    refused(poured, { ask: "pour-to-equal", a: 0, b: 1 })[0],
    ["steps: pour-to-equal reads the vessels before any pour, one row of levels and no more"][0],
  );
  const asked = {
    ...jugs([4, 2]),
    vessels: [
      { type: "jug", capacity: 10, ask: true },
      { type: "jug", capacity: 10 },
    ],
  };
  assert.deepEqual(refused(asked, { ask: "pour-to-equal", a: 0, b: 1 }), [
    "vessels[0].ask: pour-to-equal reads the capacity of question.a; draw it",
  ]);
  assert.deepEqual(refused(undefined, { ask: "pour-to-equal", a: 0, b: 1 }), [
    "scene: pour-to-equal reads a scene of containers, its vessels and their levels, and the task has none",
  ]);
});

test("the facts of containers are each vessel and its first level, and every row after", () => {
  assert.deepEqual(containersSolver.facts(gallery[28] as never), [
    "vessels[0]",
    "vessels[1]",
    "steps[0].levels[0]",
    "steps[0].levels[1]",
  ]);
  assert.equal(
    containersSolver.solve(undefined, { ask: "pour-to-equal", a: 0, b: 1 }, undefined).proved,
    false,
  );
});

type Row = { levels: (number | "?")[]; pours?: object[] };
const pots = (capacities: number[], levels: (number | "?")[], ...rows: Row[]) => ({
  kind: "containers",
  unit: "l",
  amounts: true,
  vessels: capacities.map((capacity, i) => ({ type: "jug", capacity, label: "ABCD"[i] })),
  steps: [{ levels }, ...rows],
});
const row = (...pours: object[]): Row => ({ levels: ["?", "?"], pours });
const told = (scene: unknown, question: unknown, givens?: unknown, numbers: number[] = []) => {
  const options = numbers.map((number) => ({ number }));
  const proof = prove("containers", scene, question, givens, { options });
  return proof.proved ? proof.answer : proof.why;
};
const after = { ask: "level-after", of: "A" };

test("level-after follows the pours drawn, or the moves told, until a vessel is empty or full", () => {
  const drawn = pots(
    [10, 4],
    [10, 0],
    row({ from: 1, to: 2 }),
    row({ from: 2, to: "out" }, { from: 1, to: 2 }),
  );
  const proof = prove("containers", drawn, after);
  assert.deepEqual(proof.proved && proof.answer, { number: 2 });
  assert.deepEqual(unread(containersSolver.facts(drawn as never), proof.reads), []);
  const start = pots([9, 4], [0, 0]);
  const moves = [
    { from: "tap", to: "B" },
    { from: "B", to: 0 },
    { from: "tap", to: 1 },
    { from: "B", to: "A" },
  ];
  assert.deepEqual(told(start, after, { moves }), { number: 8 });
  assert.deepEqual(told(start, { ...after, of: 1 }, { moves: moves.slice(0, 3) }), { number: 4 });
  assert.equal(told(start, after, { moves: [{ from: "A", to: "B" }] }), "move 1 moves nothing");
  assert.equal(told(start, after, { moves: [moves[0], moves[0]] }), "move 2 moves nothing");
  const amount = (label?: string) =>
    pots([10, 4], [10, 0], row({ from: 1, to: 2, amount: 3, ...(label ? { label } : {}) }));
  for (const label of [undefined, "3", "3 l"])
    assert.deepEqual(told(amount(label), after), { number: 7 });
  const wrong = (at: string, moved: number) =>
    `${at}.label: is not the amount the pour moves, ${moved}, which level-after reads; leave it out`;
  assert.deepEqual(refused(amount("?"), after), [wrong("steps[1].pours[0]", 3)]);
  // A pour with no amount fills B, 4 l, and then takes the 6 l that A still holds.
  const labelled = (first: string, second: string) =>
    pots(
      [10, 4],
      [10, 0],
      row({ from: 1, to: 2, label: first }),
      row({ from: 1, to: "out", label: second }),
    );
  assert.deepEqual(told(labelled("4 l", "6"), { ...after, of: "B" }), { number: 4 });
  assert.deepEqual(refused(labelled("3 l", "?"), after), [
    wrong("steps[1].pours[0]", 4),
    wrong("steps[2].pours[0]", 6),
  ]);
});

test("level-after refuses moves in both places or none, and a level it needs or gives away", () => {
  const start = pots([10, 4], [10, 0]);
  const pour = { from: "A", to: "B" };
  const drawn = pots([10, 4], [10, 0], row({ from: 1, to: 2 }));
  assert.deepEqual(refused(start, after), [
    "givens.moves: the picture draws no moves; draw rows of pours or give moves",
  ]);
  assert.deepEqual(refused(drawn, after, { moves: [pour] }), [
    "givens.moves: the rows of the picture hold the moves; give none",
  ]);
  assert.deepEqual(
    refused(pots([10, 4], [10, 0], row({ from: 1, to: 2 })), { ask: "level-after" }),
    ["question.of: name the vessel whose level is asked"],
  );
  assert.deepEqual(refused(pots([10, 4], [10, 0], { levels: ["?", "?"] }), after), [
    "steps: the rows draw no pour",
  ]);
  const shown = pots([10, 4], [10, 0], { levels: [6, "?"], pours: [{ from: 1, to: 2 }] });
  assert.deepEqual(refused(shown, after), [
    'steps[1].levels[0]: level-after asks this level; show "?" there',
  ]);
  assert.deepEqual(told(shown, { ...after, of: "B" }), { number: 4 });
  assert.deepEqual(refused(pots([10, 4], ["?", 0], row({ from: 1, to: 2 })), after), [
    "steps[0].levels[0]: level-after reads every level of the first row; draw it",
  ]);
  assert.deepEqual(
    refused(start, after, {
      moves: ["A", { from: "tap", to: "out" }, { from: "A", to: 0 }, { from: "C", to: "B", by: 1 }],
    }),
    [
      'givens.moves[0]: must be a move, as {"from": "tap", "to": "A"}',
      "givens.moves[1]: the tap pours into a vessel, not out",
      "givens.moves[2].to: must be another vessel than from",
      "givens.moves[3].by: not a member of a move",
      "givens.moves[3].from: none of vessels is labelled C",
    ],
  );
  assert.deepEqual(refused(start, after, 3)[0], "givens: must be an object");
});

test("fewest-pours finds the fewest moves to an amount, with a tap and without", () => {
  const fewest = { ask: "fewest-pours" };
  const jars = pots([6, 10], [0, 0]);
  const proof = prove("containers", jars, fewest, { measure: 2, tap: true });
  assert.deepEqual(proof.proved && proof.answer, { number: 4 });
  assert.deepEqual(unread(containersSolver.facts(jars as never), proof.reads), []);
  const three = pots([7, 4, 3], [7, 0, 0]);
  assert.deepEqual(told(three, fewest, { measure: 5, tap: false }), { number: 5 });
  assert.equal(told(jars, fewest, { measure: 3, tap: true }), "no vessel ever holds 3");
  assert.equal(told(jars, fewest, { measure: 6, tap: false }), "no vessel ever holds 6");
  assert.deepEqual(refused(jars, fewest, { measure: 11 }), [
    "givens.tap: say whether there is a tap, true or false",
    "givens.measure: no vessel holds as much as 11",
  ]);
  assert.deepEqual(refused(three, fewest, { measure: 7, tap: "no" }), [
    "givens.tap: must be true or false",
    "givens.measure: vessels[0] holds 7 at the start",
  ]);
  assert.deepEqual(refused(pots([21, 4, 3, 2], [0, 0, 0, 0]), fewest, { measure: 1, tap: true }), [
    "vessels: fewest-pours reads at most 3 vessels",
    "vessels[0].capacity: fewest-pours reads at most 20",
  ]);
  const asked = pots([6, 10], [0, "?"]);
  (asked.vessels[0] as { ask?: boolean }).ask = true;
  assert.deepEqual(refused(asked, fewest, { measure: 2, tap: true }), [
    "vessels[0].ask: fewest-pours reads every capacity; draw it",
    "steps[0].levels[1]: fewest-pours reads every level of the first row; draw it",
  ]);
  assert.deepEqual(
    refused(pots([6, 10], [6, 0], row({ from: 1, to: 2 })), fewest, { measure: 2, tap: true }),
    ["steps: fewest-pours reads the vessels before any pour, one row of levels and no more"],
  );
});

test("fewest-pours agrees with trying every row of moves", () => {
  // Every row of at most six moves of two jugs, by a rule of its own for each move.
  const tried = (a: number, b: number, tap: boolean, start: [number, number]) => {
    const least = new Map<number, number>();
    const go = (x: number, y: number, k: number) => {
      for (const v of [x, y]) if ((least.get(v) ?? 99) > k) least.set(v, k);
      if (k === 6) return;
      const right = Math.min(x, b - y);
      const left = Math.min(y, a - x);
      go(x - right, y + right, k + 1);
      go(x + left, y - left, k + 1);
      if (!tap) return;
      go(a, y, k + 1);
      go(x, b, k + 1);
      go(0, y, k + 1);
      go(x, 0, k + 1);
    };
    go(...start, 0);
    return least;
  };
  for (const [a, b, tap, start] of [
    [4, 9, true, [0, 0]],
    [5, 8, true, [0, 0]],
    [6, 10, true, [3, 0]],
    [7, 4, false, [6, 1]],
  ] as [number, number, boolean, [number, number]][]) {
    const least = tried(a, b, tap, start);
    for (let measure = 1; measure <= Math.max(a, b); measure++) {
      if (start.includes(measure)) continue;
      const found = told(pots([a, b], start), { ask: "fewest-pours" }, { measure, tap });
      const want = least.get(measure);
      if (want !== undefined) assert.deepEqual(found, { number: want }, `${a}, ${b}: ${measure}`);
      else assert.ok(typeof found === "string" || (found as { number: number }).number > 6);
    }
  }
});

test("can-measure tells whether an amount ever comes, by the pours of fewest-pours", () => {
  const can = { ask: "can-measure" };
  const full = (tank: number, a: number, b: number) => pots([tank, a, b], [tank, 0, 0]);
  const no = { tap: false };
  const proof = prove("containers", full(17, 8, 6), can, { measure: 9, ...no });
  assert.deepEqual(proof.proved && proof.answer, { truth: true });
  assert.deepEqual(unread(containersSolver.facts(full(17, 8, 6) as never), proof.reads), []);
  assert.deepEqual(told(full(17, 8, 6), can, { measure: 10, ...no }), { truth: false });
  assert.deepEqual(told(full(19, 12, 8), can, { measure: 16, ...no }), { truth: true });
  assert.deepEqual(told(full(19, 10, 5), can, { measure: 8, ...no }), { truth: false });
  for (const scene of [full(17, 8, 6), full(18, 10, 4), pots([5, 7], [0, 0]), pots([6, 9], [0, 0])])
    for (const tap of [true, false])
      for (let measure = 1; measure <= scene.vessels[0]!.capacity; measure++) {
        if (scene.steps[0]!.levels.includes(measure)) continue;
        const pours = told(scene, { ask: "fewest-pours" }, { measure, tap });
        const truth = typeof pours !== "string";
        assert.deepEqual(told(scene, can, { measure, tap }), { truth }, `${measure}`);
      }
  assert.deepEqual(refused(full(17, 8, 6), can, { measure: 17, ...no }), [
    "givens.measure: vessels[0] holds 17 at the start",
  ]);
  assert.deepEqual(refused(pots([21, 4], [0, 0]), can, { measure: 20 }), [
    "givens.tap: say whether there is a tap, true or false",
    "vessels[0].capacity: can-measure reads at most 20",
  ]);
});

test("cannot-measure finds the one number offered that no vessel ever holds", () => {
  const never = { ask: "cannot-measure" };
  const jars = pots([4, 10], [0, 0]);
  assert.deepEqual(told(jars, never, { tap: true }, [2, 4, 6, 7, 8]), { number: 7 });
  assert.equal(told(jars, never, { tap: true }, [2, 4, 6]), "every number offered can be measured");
  assert.equal(told(jars, never, { tap: true }, [2, 5, 7]), "5 and 7 can never be measured");
  assert.deepEqual(told(pots([4, 10], [3, 0]), never, { tap: false }, [3, 5]), { number: 5 });
  // Two empty jugs and a tap give the numbers in the times table of their common divisor alone.
  const divisor = (a: number, b: number): number => (b === 0 ? a : divisor(b, a % b));
  for (let a = 2; a <= 9; a++)
    for (let b = a; b <= 12; b++) {
      const by = divisor(a, b);
      for (let v = 1; v < b; v++) {
        const found = told(pots([a, b], [0, 0]), never, { tap: true }, [b, v]);
        if (v % by === 0) assert.equal(found, "every number offered can be measured");
        else assert.deepEqual(found, { number: v }, `${a}, ${b}: ${v}`);
      }
    }
  const options = [{ number: 2.5 }, { number: 11 }];
  assert.throws(
    () => prove("containers", jars, never, { tap: true }, { options }),
    (error) => {
      assert.deepEqual((error as SceneError).problems, [
        "options[0].number: must be a whole number",
        "options[1].number: must be from 1 to 10",
      ]);
      return true;
    },
  );
  assert.deepEqual(refused(jars, never, { tap: true, measure: 2 }), [
    "givens.measure: not a member of the givens of cannot-measure",
    "options: cannot-measure answers among the numbers offered; offer two or more",
  ]);
});
