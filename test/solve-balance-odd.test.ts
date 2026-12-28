import assert from "node:assert/strict";
import { test } from "node:test";
import type { BalanceScene, Scale } from "../src/kinds/balance.ts";
import { SceneError } from "../src/render.ts";
import { balanceSolver } from "../src/solve/balance.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import type { Thing } from "../src/things.ts";

const ball = (label: string): Thing => ({ ball: "yellow", label });
const balls = (labels: string) => [...labels].map(ball);
const weighing = (left: string, right: string, tilt: Scale["tilt"]): Scale => ({
  left: balls(left),
  right: balls(right),
  tilt,
});
const scene = (...scales: Scale[]): BalanceScene => ({ kind: "balance", scales });
const coins = (n: number, tilt: Scale["tilt"], thing: Thing = "thing.coin") =>
  scene({ left: Array(n).fill(thing), right: Array(n).fill(thing), tilt });

const ask = (s: unknown, name: string, givens?: unknown) =>
  prove("balance", s, { ask: name }, givens);
const answer = (s: unknown, name: string, givens?: unknown) => {
  const proof = ask(s, name, givens);
  return proof.proved ? proof.answer : proof.why;
};
const refused = (s: unknown, name: string, givens?: unknown) => {
  try {
    ask(s, name, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const none = "no single different thing explains the weighings";

test("odd-one names the one thing every weighing leaves, reading every balance", () => {
  const level = scene(weighing("ABC", "DEF", "level"), weighing("AG", "BH", "level"));
  const givens = { odd: "heavier", beside: balls("I") };
  assert.deepEqual(ask(level, "odd-one", givens), {
    proved: true,
    answer: { thing: ball("I") },
    reads: ["scales[0]", "scales[1]"],
  });
  const tilted = scene(weighing("ABC", "DEF", "left"), weighing("AD", "BE", "left"));
  assert.deepEqual(answer(tilted, "odd-one", { odd: "lighter" }), { thing: ball("E") });
  assert.deepEqual(answer(tilted, "odd-one", { odd: "heavier" }), { thing: ball("A") });
  const unknown = scene(weighing("AB", "CD", "left"), weighing("AC", "BE", "left"));
  assert.deepEqual(answer(unknown, "odd-one", { odd: "either" }), { thing: ball("A") });
  // One thing never weighed may be lighter or heavier, and it is still the one.
  const beside = { odd: "either", beside: balls("C") };
  assert.deepEqual(answer(scene(weighing("A", "B", "level")), "odd-one", beside), {
    thing: ball("C"),
  });
});

test("odd-one cannot be told when several things fit, and has no candidates when none does", () => {
  const s = scene(weighing("ABC", "DEF", "left"));
  assert.deepEqual(ask(s, "odd-one", { odd: "heavier" }), {
    proved: false,
    why: "each of 3 things can be the different one",
    candidates: balls("ABC").map((thing) => ({ thing })),
    reads: ["scales[0]"],
  });
  const task = {
    solver: "balance",
    scene: s,
    question: { ask: "odd-one" },
    givens: { odd: "heavier" },
    options: [{ thing: ball("A") }, { thing: ball("D") }, { undecided: true }],
    key: 2,
  };
  assert.deepEqual(checkTask(task), []);
  const clash = scene(weighing("AB", "CD", "left"), weighing("AB", "CD", "right"));
  const proof = ask(clash, "odd-one", { odd: "heavier" });
  assert.equal(!proof.proved && proof.why, none);
  assert.deepEqual(!proof.proved && proof.candidates, []);
  assert.equal(answer(scene(weighing("AB", "CD", "level")), "odd-one", { odd: "either" }), none);
});

test("odd-one reads sixteen things, shapes and cards too, past the limit of the weights' search", () => {
  const eight = scene(weighing("ABCDEFGH", "IJKLMNOP", "left"), weighing("BCDE", "FGHI", "level"));
  assert.deepEqual(answer(eight, "odd-one", { odd: "heavier" }), { thing: ball("A") });
  const card = (text: string): Thing => ({ card: text });
  const cards = scene({ left: [card("1")], right: [card("2")], tilt: "right" });
  assert.deepEqual(answer(cards, "odd-one", { odd: "lighter", beside: [card("3")] }), {
    thing: card("1"),
  });
});

test("odd-one, suspects and fewest-weighings agree with trying every thing as the different one", () => {
  let state = 5;
  const roll = (n: number) => {
    state = (state * 48271) % 2147483647;
    return state % n;
  };
  const seen = { one: 0, several: 0, none: 0 };
  for (let k = 0; k < 600; k++) {
    const total = 4 + roll(6);
    const all = [..."ABCDEFGHI"].slice(0, total);
    const scales = Array.from({ length: 1 + roll(3) }, () => {
      const order = all
        .map((l) => ({ l, by: roll(1000) }))
        .sort((a, b) => a.by - b.by)
        .map((o) => o.l);
      const pan = 1 + roll(Math.min(3, Math.floor(total / 2)));
      const tilt = (["left", "right", "level"] as const)[roll(3)]!;
      return { left: order.slice(0, pan), right: order.slice(pan, 2 * pan), tilt };
    });
    const s = scene(...scales.map((w) => weighing(w.left.join(""), w.right.join(""), w.tilt)));
    const on = new Set(scales.flatMap((w) => [...w.left, ...w.right]));
    const off = all.filter((l) => !on.has(l));
    // By hand: every thing weighs 10, the different one 9 or 11.
    const fitting = (weights: number[]) =>
      all.filter((odd) =>
        weights.some((w) =>
          scales.every(({ left, right, tilt }) => {
            const sum = (pan: string[]) => pan.reduce((a, l) => a + (l === odd ? w : 10), 0);
            const by = sum(left) - sum(right);
            return tilt === (by > 0 ? "left" : by < 0 ? "right" : "level");
          }),
        ),
      );
    const beside = off.length > 0 ? { beside: off.map(ball) } : {};
    for (const [odd, weights] of [
      ["lighter", [9]],
      ["heavier", [11]],
      ["either", [9, 11]],
    ] as const) {
      const fit = fitting([...weights]);
      const proof = ask(s, "odd-one", { odd, ...beside });
      seen[fit.length === 0 ? "none" : fit.length === 1 ? "one" : "several"]++;
      assert.deepEqual(
        proof.proved
          ? [proof.answer]
          : [...proof.candidates].sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1)),
        fit.map((l) => ({ thing: ball(l) })),
      );
      if (odd === "either") continue;
      const givens = { odd, things: total };
      const left = fit.length === 0 ? none : { number: fit.length };
      assert.deepEqual(answer(s, "suspects", givens), left);
      if (fit.length === 1)
        assert.deepEqual(refused(s, "fewest-weighings", givens), [
          "question.ask: the weighings drawn leave one thing; no more are needed",
        ]);
      else
        assert.deepEqual(
          answer(s, "fewest-weighings", givens),
          fit.length === 0
            ? none
            : { number: Math.ceil(Math.log(fit.length) / Math.log(3) - 1e-9) },
        );
    }
  }
  assert.ok(Math.min(...Object.values(seen)) >= 100, JSON.stringify(seen));
});

test("suspects and fewest-weighings count what lies beside, and things with no label", () => {
  const nine = scene(weighing("ABC", "DEF", "level"));
  assert.deepEqual(answer(nine, "suspects", { odd: "heavier", things: 9 }), { number: 3 });
  assert.deepEqual(answer(coins(5, "level"), "suspects", { odd: "lighter", things: 100 }), {
    number: 90,
  });
  assert.deepEqual(answer(coins(5, "right"), "suspects", { odd: "lighter", things: 100 }), {
    number: 5,
  });
  assert.equal(answer(coins(5, "level"), "suspects", { odd: "lighter", things: 10 }), none);
  const twenty = { odd: "heavier", things: 20 };
  assert.deepEqual(ask(coins(7, "left"), "fewest-weighings", twenty), {
    proved: true,
    answer: { number: 2 },
    reads: ["scales[0]"],
  });
  const plain: Thing = { ball: "red" };
  assert.deepEqual(answer(coins(1, "level", plain), "suspects", { odd: "heavier", things: 3 }), {
    number: 1,
  });
});

/** needed is the fewest weighings for n things, by trying every number on the pans at each step. */
const table = [0, 0];
for (let n = 2; n <= 100; n++) {
  const ways = Array.from({ length: Math.floor(n / 2) }, (_, i) => i + 1);
  table[n] = 1 + Math.min(...ways.map((x) => Math.max(table[x]!, table[n - 2 * x] ?? 0)));
}

test("with no scene the fewest weighings, the most things and the first weighing agree with every plan", () => {
  for (const odd of ["lighter", "heavier"]) {
    for (let things = 2; things <= 100; things++) {
      const givens = { odd, things };
      const least = table[things]!;
      assert.deepEqual(ask(undefined, "fewest-weighings", givens), {
        proved: true,
        answer: { number: least },
        reads: [],
      });
      const first = Array.from({ length: Math.floor(things / 2) }, (_, i) => i + 1).filter(
        (x) => 1 + Math.max(table[x]!, table[things - 2 * x]!) === least,
      );
      if (first.length === 1)
        assert.deepEqual(answer(undefined, "first-weighing", givens), { number: first[0] });
      else assert.match(refused(undefined, "first-weighing", givens)[0]!, /exactly one must$/);
      assert.equal(first.length === 1, [2, 3, 8, 9, 26, 27, 80, 81].includes(things));
    }
    for (let weighings = 1; weighings <= 4; weighings++)
      assert.deepEqual(answer(undefined, "most-things", { odd, weighings }), {
        number: weighings === 4 ? 81 : table.lastIndexOf(weighings),
      });
  }
  const ten = { odd: "lighter", things: 10000 };
  assert.deepEqual(answer(undefined, "fewest-weighings", ten), { number: 9 });
  assert.deepEqual(answer(undefined, "most-things", { odd: "lighter", weighings: 8 }), {
    number: 6561,
  });
  assert.deepEqual(refused(undefined, "first-weighing", { odd: "lighter", things: 4 }), [
    "givens.things: with 4 things 2 numbers on each pan do it, 1 and 2 among them; exactly one must",
  ]);
});

test("most-things adds the things of one level weighing to those the rest serve", () => {
  const two = { odd: "lighter", weighings: 2 };
  assert.deepEqual(ask(coins(5, "level"), "most-things", two), {
    proved: true,
    answer: { number: 19 },
    reads: ["scales[0]"],
  });
  const labelled = scene(weighing("AB", "CD", "level"));
  assert.deepEqual(answer(labelled, "most-things", { odd: "heavier", weighings: 1 }), {
    number: 7,
  });
  assert.deepEqual(refused(coins(5, "left"), "most-things", two), [
    "scales[0].tilt: a tilted weighing leaves the things of one pan, however many lie beside; most-things reads a level one",
  ]);
  const more = scene(weighing("AB", "CD", "level"), weighing("A", "B", "level"));
  assert.deepEqual(refused(more, "most-things", two), [
    "scales: most-things reads one weighing, a level one",
  ]);
});

test("the pans are refused when they do not hold things alike, as many on each", () => {
  const heavier = { odd: "heavier" };
  const pans = (left: Thing[], right: Thing[], tilt: Scale["tilt"] = "left") =>
    refused(scene({ left, right, tilt }), "odd-one", heavier);
  for (const strange of [{ weight: "5 g" }, { empty: true }, { ask: true }] as Thing[])
    assert.deepEqual(pans([strange], balls("A")), [
      'scales[0].left[0]: odd-one reads things alike, no weight, empty place or "?"',
    ]);
  assert.deepEqual(pans(balls("AB"), balls("C")), [
    "scales[0]: 2 things against 1; a weighing tells of one different thing only with as many on both pans",
  ]);
  assert.deepEqual(pans(balls("AB"), balls("CA")), [
    "scales[0].right[1]: yellow ball A is in this weighing twice",
  ]);
  assert.deepEqual(pans(balls("AB"), [ball("C"), { ball: "red", label: "D" }]), [
    "scales[0].right[1]: red ball D is of another sort than yellow ball A; things of odd-one are alike but for their labels",
  ]);
  const unnamed = ["scales[0].left[0]: has no label; odd-one names a thing by it"];
  assert.deepEqual(pans(["thing.coin"], ["thing.coin"]), unnamed);
  const four = scene(...Array(4).fill(weighing("AB", "CD", "left")));
  assert.deepEqual(refused(four, "odd-one", heavier), ["scales: odd-one reads at most 3 balances"]);
  assert.deepEqual(refused(scene(weighing("A", "B", "left")), "odd-one", heavier), [
    "question.ask: odd-one is asked of 3 to 16 things, and there are 2",
  ]);
  const nine = { odd: "heavier", things: 9 };
  const twice = scene(...coins(2, "level").scales, ...coins(2, "level").scales);
  const alone = "things with no label stand in a single weighing, all of them with none";
  assert.deepEqual(refused(twice, "suspects", nine), [`scales[0].left[0]: has no label; ${alone}`]);
  const mixed = scene({ left: [ball("A")], right: [{ ball: "yellow" }], tilt: "level" });
  assert.deepEqual(refused(mixed, "suspects", nine), [
    `scales[0].right[0]: has no label; ${alone}`,
  ]);
});

test("the things beside have a label each, are of the sort on the pans and on no pan", () => {
  const s = scene(weighing("AB", "CD", "level"));
  const beside = (...things: unknown[]) =>
    refused(s, "odd-one", { odd: "lighter", beside: things });
  assert.deepEqual(beside(ball("A")), [
    "givens.beside[0]: yellow ball A is on a pan; beside holds things never weighed",
  ]);
  assert.deepEqual(beside(ball("E"), ball("E")), ["givens.beside[1]: is named twice"]);
  assert.deepEqual(beside({ ball: "yellow" }), [
    "givens.beside[0]: has no label; odd-one names a thing by it",
  ]);
  assert.deepEqual(beside({ shape: "star", color: "yellow", label: "E" }), [
    "givens.beside[0]: yellow star E is of another sort than yellow ball A on the pans",
  ]);
  assert.deepEqual(beside("no.such"), ['givens.beside[0]: "no.such" is not an object of the list']);
  assert.deepEqual(beside(), ["givens.beside: must hold at least 1"]);
  const full = scene(weighing("ABCDEFGH", "IJKLMNOP", "level"));
  assert.deepEqual(refused(full, "odd-one", { odd: "lighter", beside: balls("Q") }), [
    "question.ask: odd-one is asked of 3 to 16 things, and there are 17",
  ]);
});

test("the givens are those of the question, and a scene is there or not as it needs", () => {
  const s = scene(weighing("AB", "CD", "level"));
  assert.deepEqual(refused(s, "odd-one"), ['givens: must be an object, as {"odd": "heavier"}']);
  assert.deepEqual(refused(undefined, "most-things", 3), [
    'givens: must be an object, as {"odd": "heavier", "weighings": 2}',
  ]);
  assert.deepEqual(refused(undefined, "suspects"), [
    "scene: suspects reads a scene of balances, and the task has none",
    'givens: must be an object, as {"odd": "heavier", "things": 9}',
  ]);
  assert.deepEqual(refused(undefined, "odd-one", { odd: "lighter", beside: balls("A") }), [
    "scene: odd-one reads a scene of balances, and the task has none",
  ]);
  assert.deepEqual(refused(s, "first-weighing", { odd: "lighter", things: 8 }), [
    "scene: first-weighing asks before anything is weighed; it takes no scene",
  ]);
  assert.deepEqual(refused(s, "suspects", { odd: "either", things: 101, weights: [1] }), [
    "givens.weights: not a member of the givens of suspects",
    "givens.things: must be from 3 to 100",
  ]);
  assert.deepEqual(refused(s, "suspects", { odd: "neither", things: 1 }), [
    "givens.odd: must be one of lighter, heavier, either",
    "givens.things: must be from 2 to 100",
  ]);
  assert.deepEqual(refused(undefined, "fewest-weighings", { odd: "lighter", things: 1 }), [
    "givens.things: must be from 2 to 10000",
  ]);
  assert.deepEqual(refused(undefined, "most-things", { odd: "lighter", weighings: 9 }), [
    "givens.weighings: must be from 1 to 8",
  ]);
  assert.deepEqual(refused(s, "suspects", { odd: "lighter", things: 3 }), [
    "givens.things: 3 is fewer than the 4 things on the pans",
  ]);
  assert.ok(balanceSolver.questions.includes("most-things"));
});
