import assert from "node:assert/strict";
import { test } from "node:test";
import type { BalanceScene, Scale } from "../src/kinds/balance.ts";
import { SceneError } from "../src/render.ts";
import { type Aim, aims, can, fewestSure } from "../src/solve/balance-either.ts";
import { prove } from "../src/solve/index.ts";
import type { Thing } from "../src/things.ts";

const balls = (labels: string): Thing[] =>
  [...labels].map((label) => ({ ball: "yellow", label }) as Thing);
const weighing = (left: string, right: string, tilt: Scale["tilt"]): Scale => ({
  left: balls(left),
  right: balls(right),
  tilt,
});
const scene = (...scales: Scale[]): BalanceScene => ({ kind: "balance", scales });
const coins = (n: number, tilt: Scale["tilt"]) =>
  scene({ left: Array(n).fill("thing.coin"), right: Array(n).fill("thing.coin"), tilt });

const answer = (s: unknown, question: unknown, givens: unknown) => {
  const proof = prove("balance", s, question, givens);
  return proof.proved ? (proof.answer as { number: number }).number : proof.why;
};
const refused = (s: unknown, question: unknown, givens: unknown) => {
  try {
    prove("balance", s, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const of = (things: number) => ({ odd: "either", things });
const fewest = (things: number, find: Aim, s?: BalanceScene) =>
  answer(s, { ask: "fewest-weighings", find }, of(things));

test("suspects counts the things that may be the lighter or the heavier one", () => {
  const ask = { ask: "suspects" };
  const two = scene(weighing("ABC", "DEF", "left"), weighing("AD", "BE", "level"));
  assert.deepEqual(prove("balance", two, ask, of(9)), {
    proved: true,
    answer: { number: 2 },
    reads: ["scales[0]", "scales[1]"],
  });
  assert.equal(answer(coins(4, "left"), ask, of(12)), 8);
  assert.equal(answer(coins(4, "right"), ask, of(12)), 8);
  assert.equal(answer(coins(4, "level"), ask, of(12)), 4);
  assert.equal(answer(coins(1, "level"), ask, of(3)), 1);
  const none = "no single different thing explains the weighings";
  assert.equal(answer(coins(2, "level"), ask, of(4)), none);
  const clash = scene(weighing("AB", "CD", "left"), weighing("AB", "CD", "right"));
  assert.equal(answer(clash, ask, of(4)), none);
  assert.deepEqual(refused(coins(4, "left"), ask, of(7)), [
    "givens.things: 7 is fewer than the 8 things on the pans",
  ]);
  assert.deepEqual(refused(coins(1, "left"), { ...ask, find: "thing" }, of(3)), [
    "question.find: not a member of a question suspects",
  ]);
});

test("fewest-weighings tells the three aims apart, from the start and after weighings", () => {
  assert.deepEqual(prove("balance", undefined, { ask: "fewest-weighings", find: "kind" }, of(12)), {
    proved: true,
    answer: { number: 2 },
    reads: [],
  });
  for (const [things, want] of [
    [12, [3, 2, 3]],
    [13, [3, 2, 4]],
    [5, [3, 2, 3]],
    [3, [2, 2, 2]],
    [4, [2, 2, 3]],
  ] as const)
    assert.deepEqual(
      aims.map((find) => fewest(things, find)),
      want,
      `${things} things`,
    );
  assert.equal(fewest(12, "both", coins(4, "left")), 2);
  assert.equal(fewest(12, "kind", coins(4, "right")), 1);
  assert.equal(fewest(8, "thing", coins(3, "level")), 1);
  assert.equal(fewest(8, "both", coins(3, "level")), 2);
  const three = scene(weighing("ABC", "DEF", "left"), weighing("AD", "BE", "level"));
  assert.equal(fewest(9, "thing", three), 1);
  assert.equal(
    fewest(4, "both", coins(2, "level")),
    "no single different thing explains the weighings",
  );
});

test("fewest-weighings is refused where the weighings drawn leave nothing to find", () => {
  const ask = (find: Aim) => ({ ask: "fewest-weighings", find });
  assert.deepEqual(refused(coins(1, "level"), ask("thing"), of(3)), [
    "question.ask: the weighings drawn tell which thing it is; no more are needed",
  ]);
  assert.equal(fewest(3, "both", coins(1, "level")), 1);
  const heavy = scene(weighing("AB", "CD", "left"), weighing("AC", "BE", "left"));
  assert.deepEqual(refused(heavy, ask("both"), of(6)), [
    "question.ask: the weighings drawn tell which thing it is and its kind; no more are needed",
  ]);
  const kind = scene(
    weighing("ABC", "DEF", "left"),
    weighing("AB", "GH", "level"),
    weighing("DE", "GH", "right"),
  );
  assert.deepEqual(refused(kind, ask("kind"), of(8)), [
    "question.ask: the weighings drawn tell whether it is lighter or heavier; no more are needed",
  ]);
});

test("most-things and first-weighing answer for the thing alone and for both", () => {
  const most = (weighings: number, find: string, s?: BalanceScene) =>
    answer(s, { ask: "most-things", find }, { odd: "either", weighings });
  const both = (weighings: number, s?: BalanceScene) => [
    most(weighings, "thing", s),
    most(weighings, "both", s),
  ];
  assert.deepEqual(both(2), [4, 3]);
  assert.deepEqual(both(3), [13, 12]);
  assert.deepEqual(both(4), [40, 39]);
  assert.deepEqual(both(2, coins(4, "level")), [13, 12]);
  assert.deepEqual(both(1, coins(2, "level")), [6, 5]);
  assert.deepEqual(both(3, coins(4, "level")), [22, 21]);
  const first = (things: number, find: string) =>
    answer(undefined, { ask: "first-weighing", find }, of(things));
  assert.equal(first(12, "thing"), 4);
  assert.equal(first(12, "both"), 4);
  assert.equal(first(13, "thing"), 4);
  assert.equal(first(11, "both"), 4);
  assert.deepEqual(refused(undefined, { ask: "first-weighing", find: "both" }, of(10)), [
    "givens.things: with 10 things 2 numbers on each pan do it, 3 and 4 among them; exactly one must",
  ]);
});

test("find is needed with either and refused where the kind is known", () => {
  const heavier = { odd: "heavier", things: 9 };
  assert.deepEqual(refused(undefined, { ask: "fewest-weighings", find: "thing" }, heavier), [
    'question.find: only where givens.odd is "either"; else the kind is known, and the thing is found',
  ]);
  assert.deepEqual(refused(undefined, { ask: "fewest-weighings" }, of(12)), [
    "question.find: must be one of thing, kind, both",
  ]);
  assert.deepEqual(refused(undefined, { ask: "first-weighing", find: "kind" }, of(12)), [
    "question.find: must be thing or both; many first weighings tell the kind",
  ]);
  assert.deepEqual(
    refused(undefined, { ask: "most-things", find: "kind" }, { odd: "either", weighings: 3 }),
    [
      "question.find: must be thing or both; two weighings tell the kind of one thing among any number",
    ],
  );
  const ask = { ask: "fewest-weighings", find: "both" };
  for (const things of [2, 41])
    assert.deepEqual(refused(undefined, ask, of(things)), ["givens.things: must be from 3 to 40"]);
  const most = { ask: "most-things", find: "both" };
  for (const weighings of [1, 5])
    assert.deepEqual(refused(undefined, most, { odd: "either", weighings }), [
      "givens.weighings: must be from 2 to 4",
    ]);
  assert.deepEqual(refused(coins(4, "level"), most, { odd: "either", weighings: 4 }), [
    "givens.weighings: must be from 1 to 3",
  ]);
});

test("the plans for up to 40 things are as few as the known largest numbers say", () => {
  // Without a true thing at hand w weighings find one of (3^w - 1) / 2, and with its kind one fewer.
  const least = (things: number, less: number) => {
    let w = 1;
    while ((3 ** w - less) / 2 < things) w++;
    return w;
  };
  for (let things = 3; things <= 40; things++) {
    const left = { open: things, heavy: 0, light: 0, cleared: 0 };
    assert.equal(fewestSure(left, "thing"), least(things, 1), `${things} things`);
    assert.equal(fewestSure(left, "both"), least(things, 3), `${things} things, both`);
    assert.equal(fewestSure(left, "kind"), 2, `${things} things, kind`);
  }
});

test("a plan is there exactly when trying every weighing of every thing by name finds one", () => {
  // An answer is a thing and its kind: 2i heavier, 2i + 1 lighter; a set of answers is a bit mask.
  const named = (things: number, aim: Aim) => {
    const ways: [number, number, number][] = [];
    for (let code = 1; code < 3 ** things; code++) {
      const pans = Array.from({ length: things }, (_, i) => Math.floor(code / 3 ** i) % 3);
      const count = (pan: number) => pans.filter((p) => p === pan).length;
      if (count(1) !== count(2)) continue;
      const masks: [number, number, number] = [0, 0, 0];
      pans.forEach((p, i) => {
        masks[p === 1 ? 1 : p === 2 ? 2 : 0] |= 1 << (2 * i);
        masks[p === 1 ? 2 : p === 2 ? 1 : 0] |= 1 << (2 * i + 1);
      });
      ways.push(masks);
    }
    const done = (set: number) => {
      const answers = Array.from({ length: 2 * things }, (_, k) => k).filter((k) => set & (1 << k));
      const key = (k: number) => (aim === "both" ? k : aim === "kind" ? k % 2 : k >> 1);
      return new Set(answers.map(key)).size <= 1;
    };
    const known = new Map<string, boolean>();
    const sure = (set: number, w: number): boolean => {
      if (done(set)) return true;
      if (w === 0) return false;
      const key = `${set} ${w}`;
      const told = known.get(key);
      if (told !== undefined) return told;
      const found = ways.some((way) => way.every((mask) => sure(set & mask, w - 1)));
      known.set(key, found);
      return found;
    };
    return sure;
  };
  for (const things of [3, 4, 5])
    for (const aim of aims) {
      const sure = named(things, aim);
      const seen = new Set<string>();
      for (let set = 1; set < 4 ** things; set++) {
        const kinds = Array.from({ length: things }, (_, i) => (set >> (2 * i)) & 3);
        const count = (k: number) => kinds.filter((s) => s === k).length;
        const left = { open: count(3), heavy: count(1), light: count(2), cleared: count(0) };
        const key = Object.values(left).join();
        if (seen.has(key)) continue;
        seen.add(key);
        for (let w = 0; w <= 2; w++)
          assert.equal(can(left, w, aim), sure(set, w), `${key}, ${w} weighings, ${aim}`);
      }
    }
});

test("false-bag finds the bag whose coins change what the scales show", () => {
  const ask = { ask: "false-bag" };
  const givens = { take: [1, 2, 3, 4, 5], real: 10, false: 9, shows: 146 };
  assert.deepEqual(prove("balance", undefined, ask, givens), {
    proved: true,
    answer: { number: 4 },
    reads: [],
  });
  assert.equal(answer(undefined, ask, { ...givens, false: 12, shows: 160 }), 5);
  // A bag of which no coin lies on the scales is the one when they show what true coins weigh.
  assert.equal(answer(undefined, ask, { ...givens, take: [1, 0, 2], shows: 30 }), 2);
  for (let bag = 1; bag <= 5; bag++)
    assert.equal(answer(undefined, ask, { ...givens, shows: 150 - bag }), bag);
  for (const shows of [150, 144, 151])
    assert.equal(
      answer(undefined, ask, { ...givens, shows }),
      `no bag of false coins makes the scales show ${shows} g`,
    );
  assert.deepEqual(refused(coins(1, "level"), ask, givens), [
    "scene: false-bag asks of scales that show grams; it takes no scene",
  ]);
  assert.deepEqual(refused(undefined, ask, undefined), [
    'givens: must be an object, as {"take": [1, 2, 3], "real": 10, "false": 9, "shows": 58}',
  ]);
  assert.deepEqual(
    refused(undefined, ask, { take: [1, 2, 1, 21], real: 10, false: 10, shows: 0, bags: 4 }),
    [
      "givens.bags: not a member of the givens of false-bag",
      "givens.take[2]: as many coins as from bag 1, so the scales could not tell the two bags apart",
      "givens.take[3]: must be from 0 to 20",
      "givens.false: a false coin weighs otherwise than a true one",
      "givens.shows: must be from 1 to 10000",
    ],
  );
});
