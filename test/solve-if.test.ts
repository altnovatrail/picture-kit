import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { turns } from "./uses.ts";

/** when joins two clues with if: the second holds wherever the first does. */
const when = (first: object, second: object) => ({
  if: first,
  // biome-ignore lint/suspicious/noThenProperty: the member of a clue with if, awaited nowhere
  then: second,
});
const refused = (solver: string, scene: unknown, question: unknown, givens: unknown) => {
  try {
    prove(solver, scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
/** answers are what a solver proves, or else its candidates, each as its text or number. */
const answers = (solver: string, scene: unknown, question: unknown, givens: unknown) => {
  const proof = prove(solver, scene, question, givens);
  return (proof.proved ? [proof.answer] : proof.candidates)
    .map((v) => ("text" in v ? v.text : "number" in v ? String(v.number) : ""))
    .sort();
};
/** A small generator of its own, so that every run tries the same clues. */
const chance = (seed: number) => (k: number) => {
  seed = (seed * 48271) % 2147483647;
  return Math.floor((seed / 2147483647) * k);
};
const texts = (...ts: string[]) => ts.map((text) => ({ text }));
const undecided = { undecided: true };
const ordersOf = (n: number): number[][] =>
  n === 0
    ? [[]]
    : ordersOf(n - 1).flatMap((o) => o.concat(n - 1).map((_, i) => o.toSpliced(i, 0, n - 1)));

const climb = {
  kind: "line",
  style: "row",
  things: Array.from({ length: 5 }, () => ({ ask: true })),
};
const climbers = ["Ines", "Juno", "Kofi", "Lena", "Milo"];
const behind = { who: "Juno", is: "right-behind", of: "Kofi" };
const ahead = { who: "Ines", is: "ahead", of: "Juno" };
const kofiLast = { who: "Kofi", is: "at", place: "last" };
const told = {
  fill: climbers,
  clues: [
    behind,
    { who: "Lena", is: "right-ahead", of: "Milo" },
    { who: "Milo", is: "not-at", place: "last" },
    when(ahead, kofiLast),
  ],
};

test("a clue with if joins an order, and two orders left may end alike", () => {
  const task = {
    solver: "order",
    scene: climb,
    question: { ask: "last" },
    givens: told,
    options: [...texts("Ines", "Juno", "Kofi", "Milo"), undecided],
    key: 0,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
  const first = prove("order", climb, { ask: "first" }, told);
  assert.ok(!first.proved);
  assert.match(first.why, /^2 orders keep every clue/);
  assert.deepEqual(
    first.candidates.toSorted((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
    texts("Kofi", "Lena"),
  );
  // Every question that reads the clues takes it, with no scene too.
  const children = ["Ana", "Mei", "Raj"];
  const clues = [
    { who: "Mei", is: "at", place: 1 },
    when({ who: "Mei", is: "ahead", of: "Raj" }, { who: "Raj", is: "right-ahead", of: "Ana" }),
  ];
  const place = { children, clues, child: "Ana" };
  assert.deepEqual(answers("order", undefined, { ask: "place-of" }, place), ["3"]);
  // Where the first part fails, the clue tells nothing.
  const free = [when({ who: "Mei", is: "at", place: 1 }, { who: "Raj", is: "at", place: 2 })];
  const mei = { children, clues: [{ who: "Mei", is: "at", place: 2 }, ...free] };
  assert.deepEqual(answers("order", undefined, { ask: "first" }, mei), ["Ana", "Raj"]);
});

test("clues with if keep just the orders that every order tried one by one keeps", () => {
  const next = chance(11);
  const orders = ordersOf(5).map((o) => o.map((i) => climbers[i]!));
  assert.equal(new Set(orders.map(String)).size, 120);
  type Clue = { who: string; is: string; of?: string; place?: number };
  const keeps = (o: string[], c: Clue) => {
    const by = o.indexOf(c.who) - (c.of ? o.indexOf(c.of) : c.place! - 1);
    return {
      ahead: by < 0,
      "right-behind": by === 1,
      "next-to": Math.abs(by) === 1,
      at: by === 0,
      "not-at": by !== 0,
    }[c.is]!;
  };
  const plain = (): Clue => {
    const who = climbers[next(5)]!;
    const is = ["ahead", "right-behind", "next-to", "at", "not-at"][next(5)]!;
    if (is.endsWith("at")) return { who, is, place: 1 + next(5) };
    return { who, is, of: climbers.filter((c) => c !== who)[next(4)]! };
  };
  let decided = 0;
  for (let round = 0; round < 300; round++) {
    const truth = orders[next(120)]!;
    const clues: [Clue | undefined, Clue][] = [];
    const many = 4 + next(5);
    while (clues.length < many) {
      const [a, b] = [next(2) ? plain() : undefined, plain()];
      if (a && JSON.stringify(a) === JSON.stringify(b)) continue;
      if (a && a.is === "next-to" && b.is === "next-to") continue;
      if ((a && !keeps(truth, a)) || keeps(truth, b)) clues.push([a, b]);
    }
    const left = orders.filter((o) => clues.every(([a, b]) => (a && !keeps(o, a)) || keeps(o, b)));
    const found = [...new Set(left.map((o) => o[4]!))].sort();
    const givens = { fill: climbers, clues: clues.map(([a, b]) => (a ? when(a, b) : b)) };
    assert.deepEqual(answers("order", climb, { ask: "last" }, givens), found);
    if (found.length === 1) decided++;
  }
  assert.ok(decided > 20, String(decided));
});

test("a clue with if is refused where a part is no plain clue or both say the same", () => {
  const why = (...clues: unknown[]) =>
    refused("order", climb, { ask: "last" }, { fill: climbers, clues });
  assert.deepEqual(why(when(when(ahead, behind), kofiLast), when(ahead, when(ahead, behind))), [
    "givens.clues[0].if: is a clue with if itself; each part is a plain clue",
    "givens.clues[1].then: is a clue with if itself; each part is a plain clue",
  ]);
  const same = "says the same as if, so the clue tells nothing";
  assert.deepEqual(
    why(
      when(ahead, ahead),
      when(ahead, { who: "Juno", is: "behind", of: "Ines" }),
      when(behind, { who: "Kofi", is: "right-ahead", of: "Juno" }),
      when(kofiLast, { who: "Kofi", is: "at", place: 5 }),
      when(
        { who: "Ines", is: "apart", of: "Milo", between: 2 },
        { who: "Milo", is: "apart", of: "Ines", between: 2 },
      ),
    ),
    [0, 1, 2, 3, 4].map((i) => `givens.clues[${i}].then: ${same}`),
  );
  assert.deepEqual(why({ if: ahead }, { ...when(ahead, kofiLast), who: "Ines" }), [
    'givens.clues[0].then: must be a clue, as {"who": "Ana", "is": "ahead", "of": "Mei"}',
    "givens.clues[1].who: not a member of a clue with if",
  ]);
  assert.deepEqual(why(when({ ...ahead, of: "Ana" }, { ...kofiLast, place: 6 })), [
    'givens.clues[0].if.of: "Ana" is not in the line',
    "givens.clues[0].then.place: must be from 1 to 5",
  ]);
  assert.deepEqual(why(...Array.from({ length: 9 }, () => when(ahead, kofiLast))), [
    "givens.clues: must hold at most 8",
  ]);
});

const table = (names: string[], items: string[], second?: string[]) => ({
  kind: "puzzlegrid",
  rule: "match",
  cells: names.map(() => [...items, ...(second ?? [])].map(() => "")),
  names,
  items,
  ...(second ? { second } : {}),
});
const pets = table(["Ana", "Ben", "Cem"], ["animal.cat", "animal.dog", "animal.fish"]);
const anaCat = { who: "Ana", has: "animal.cat" };
const benDog = { who: "Ben", has: "animal.dog" };

test("a clue with if joins a table of who has what", () => {
  const clues = [
    when(anaCat, benDog),
    { who: "Ben", not: "animal.dog" },
    { who: "Ana", "one-of": ["animal.cat", "animal.dog"] },
    { who: "Cem", not: "animal.cat" },
  ];
  const whose = { ask: "whose", of: "animal.cat" };
  assert.deepEqual(answers("puzzlegrid", pets, whose, { clues }), ["Ben"]);
  // Without it Ana may have the cat, so it is what decides.
  const rest = { clues: clues.slice(1) };
  assert.deepEqual(answers("puzzlegrid", pets, whose, rest), ["Ana", "Ben"]);
  // A part may be a clue of places, and a part that fails tells nothing.
  const row = table(["Ana", "Ben", "Cem"], ["first", "second", "third"]);
  const before = { who: "Ana", is: "before", of: "Ben", by: 1 };
  const places = [when(before, { who: "Cem", has: "first" }), { who: "Ana", has: "first" }];
  assert.deepEqual(
    prove("puzzlegrid", row, { ask: "whose", of: "third" }, { clues: places }).proved,
    false,
  );
  const last = [when(before, { who: "Cem", has: "first" }), { who: "Ben", has: "third" }];
  assert.deepEqual(answers("puzzlegrid", row, { ask: "whose", of: "first" }, { clues: last }), [
    "Cem",
  ]);
});

test("a clue with if of a table is refused where a part is no plain clue or both say the same", () => {
  const hats = table(["Ana", "Ben", "Cem"], ["first", "second", "third"], ["blue", "red", "white"]);
  const why = (scene: object, ...clues: unknown[]) =>
    refused("puzzlegrid", scene, { ask: "whose", of: "first" }, { clues });
  const nested = "is a clue with if itself; each part is a plain clue";
  const same = "says the same as if, so the clue tells nothing";
  const next = { who: "Ana", is: "next-to", of: "red", by: 1 };
  const said = [
    when({ who: "red", has: "first" }, { who: "first", has: "red" }),
    when({ who: "Ana", "one-of": ["red", "blue"] }, { who: "Ana", "one-of": ["blue", "red"] }),
    when(next, { ...next, who: "red", of: "Ana" }),
  ];
  assert.deepEqual(
    why(hats, ...said),
    said.map((_, i) => `givens.clues[${i}].then: ${same}`),
  );
  const before = { ...next, is: "before" };
  const good = [
    when(before, { ...before, who: "red", of: "Ana" }),
    when({ who: "Ana", has: "red" }, { who: "Ben", not: "blue" }),
    when({ who: "Ana", not: "red" }, { who: "Ana", has: "blue" }),
  ];
  assert.deepEqual(why(hats, ...good, when(when(next, next), before), { if: next }), [
    `givens.clues[3].if: ${nested}`,
    'givens.clues[4].then: must be {"who", "has"}, {"who", "not"} or {"who", "one-of"}',
  ]);
  assert.deepEqual(why(hats, when({ who: "Ana", has: "green" }, { ...before, by: 3 })), [
    "givens.clues[0].if.has: must be an item above a column of the table",
    "givens.clues[0].then.by: must be 1 for items or 2 for second, the list whose items are the places",
  ]);
});

const houses = ["first", "second", "third", "fourth", "fifth"];
const colours = ["blue", "green", "red", "white", "yellow"];
const names = ["Ana", "Ben", "Cem", "Dot", "Eli"];
const five = table(names, houses, colours);

test("five names and two lists take eight clues", () => {
  const by = { is: "right-before", by: 1 };
  const clues = [
    { who: "Ana", of: "Ben", ...by },
    { who: "Ben", of: "red", ...by },
    { who: "Eli", of: "Dot", ...by },
    { who: "Cem", has: "fifth" },
    { who: "Eli", has: "blue" },
    { who: "Ana", has: "green" },
    { who: "white", is: "before", of: "yellow", by: 1 },
  ];
  const whose = { ask: "whose", of: "red" };
  assert.deepEqual(answers("puzzlegrid", five, whose, { clues }), ["Cem"]);
  assert.deepEqual(answers("puzzlegrid", { ...five, stacked: true }, whose, { clues }), ["Cem"]);
  const eight = [...clues, { who: "Dot", has: "white" }];
  assert.deepEqual(
    answers("puzzlegrid", five, { ask: "what-of", of: "yellow" }, { clues: eight }),
    ["fourth"],
  );
  assert.deepEqual(refused("puzzlegrid", five, whose, { clues: [...eight, clues[0]] }), [
    "givens.clues: must hold at most 8",
  ]);
  const one = table(names, colours);
  const not = colours.slice(1).map((item) => ({ who: "Ana", not: item }));
  const alone = [...not, { who: "Ben", "one-of": colours.slice(1) }];
  assert.deepEqual(answers("puzzlegrid", one, { ask: "what-of", of: "Ana" }, { clues: alone }), [
    "blue",
  ]);
  // A table of four names keeps its four clues.
  const four = table(names.slice(1), colours.slice(1));
  const more = refused("puzzlegrid", four, whose, {
    clues: names.slice(1).flatMap((who) => [0, 1].map(() => ({ who, not: "red" }))),
  });
  assert.deepEqual(more, ["givens.clues: must hold at most 4"]);
});

test("five names and two lists agree with trying every table, plain clues and clues with if", () => {
  const next = chance(5);
  const orders = ordersOf(5);
  type Clue = { who: string; has?: string; not?: string; is?: string; of?: string; by?: number };
  type Way = { place: number[]; hat: number[] };
  const child = (w: Way, who: string) => {
    if (names.includes(who)) return names.indexOf(who);
    return houses.includes(who)
      ? w.place.indexOf(houses.indexOf(who))
      : w.hat.indexOf(colours.indexOf(who));
  };
  const keeps = (w: Way, c: Clue) => {
    if (c.is) return w.place[child(w, c.who)]! + 1 === w.place[child(w, c.of!)]!;
    return (child(w, c.who) === child(w, (c.has ?? c.not)!)) === (c.has !== undefined);
  };
  const plain = (): Clue => {
    const [a, b] = [next(5), next(5)];
    switch (next(9)) {
      case 0:
      case 3:
      case 4:
        return { who: names[a]!, has: houses[b]! };
      case 1:
        return { who: colours[a]!, not: houses[b]! };
      case 2:
        return { who: names[a]!, is: "right-before", of: colours[b]!, by: 1 };
      default:
        return { who: names[a]!, has: colours[b]! };
    }
  };
  let decided = 0;
  for (let round = 0; round < 25; round++) {
    const truth = { place: orders[next(120)]!, hat: orders[next(120)]! };
    const clues: [Clue | undefined, Clue][] = [];
    while (clues.length < 8) {
      const [a, b] = [next(3) === 0 ? plain() : undefined, plain()];
      if (JSON.stringify(a) === JSON.stringify(b)) continue;
      if ((a && !keeps(truth, a)) || keeps(truth, b)) clues.push([a, b]);
    }
    const found = new Set<string>();
    for (const place of orders)
      for (const hat of orders) {
        const w = { place, hat };
        if (clues.every(([a, b]) => (a && !keeps(w, a)) || keeps(w, b)))
          found.add(names[child(w, "red")]!);
      }
    const givens = { clues: clues.map(([a, b]) => (a ? when(a, b) : b)) };
    assert.deepEqual(
      answers("puzzlegrid", five, { ask: "whose", of: "red" }, givens),
      [...found].sort(),
    );
    if (found.size === 1) decided++;
  }
  assert.ok(decided > 2, String(decided));
});
