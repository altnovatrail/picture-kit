import assert from "node:assert/strict";
import { test } from "node:test";
import { check, SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { signsSolver } from "../src/solve/signs.ts";
import { turns } from "./uses.ts";

// The solver of signs under half-true, with sentences joined, with a race and with counts of at least.

type Says = Record<string, unknown>;
type Item = { label: string; says: unknown };
type Scene = { rule: string; items: Item[]; prize?: string; racers?: string[] };

const people = (rule: string, says: [string, unknown][], more: object = {}) => ({
  kind: "signs",
  look: "people",
  rule,
  items: says.map(([label, x]) => ({ label, says: x })),
  ...more,
});
const place = (n: number, of: string) => ({ place: n, of });
const liar = (of: string) => ({ is: "liar", of });
const at = (label: string) => ({ prize: "in", at: label });
const half = (says: [string, unknown][]) => people("half-true", says, { prize: "thing.key" });
const whistle: [string, unknown][] = [
  ["Ada", [{ prize: "not-here" }, { prize: "not-in", at: "Bo" }]],
  ["Bo", [at("Ada"), at("Cy")]],
  ["Cy", [{ prize: "not-here" }, at("Di")]],
  ["Di", [at("Ada"), { prize: "here" }]],
];
const race = people(
  "half-true",
  [
    ["Kay", [place(4, "Zip"), place(2, "Dot")]],
    ["Leo", [place(3, "Zip"), place(1, "Tab")]],
    ["May", [place(3, "Fizz"), place(4, "Tab")]],
  ],
  { racers: ["Fizz", "Dot", "Zip", "Tab"] },
);
const answer = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = prove("signs", scene, question, givens);
  return proof.proved ? proof.answer : proof.candidates;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("signs", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};

test("half-true pairs find the prize and the places of a race", () => {
  assert.deepEqual(answer(half(whistle), { ask: "where" }), { text: "Ada" });
  const order = ["Fizz", "Dot", "Zip", "Tab"];
  order.forEach((text, i) => {
    assert.deepEqual(answer(race, { ask: "at-place", place: i + 1 }), { text });
  });
  const task = {
    solver: "signs",
    scene: race,
    question: { ask: "at-place", place: 1 },
    options: [...order.map((text) => ({ text })), { undecided: true as const }],
    key: 0,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
  assert.deepEqual(signsSolver.facts(race as never).slice(0, 3), ["rule", "racers", "items[0]"]);
});

test("a race that leaves two orders cannot be told where they differ, and is told where they agree", () => {
  const two = people(
    "one-true",
    [
      ["Kay", place(1, "Dot")],
      ["Leo", { place: 1, of: "Dot", not: true }],
      ["May", { or: [place(1, "Zip"), place(2, "Zip")] }],
    ],
    { racers: ["Dot", "Zip", "Tab"] },
  );
  // Dot was first or was not, one of the two is true, so May is wrong and Zip was third.
  assert.deepEqual(answer(two, { ask: "at-place", place: 3 }), { text: "Zip" });
  assert.deepEqual(answer(two, { ask: "at-place", place: 1 }), [{ text: "Dot" }, { text: "Tab" }]);
  const proof = prove("signs", two, { ask: "at-place", place: 1 });
  assert.match(
    proof.proved ? "" : proof.why,
    /^2 orders and ways of telling truth from lies fit, and they answer "Dot" or "Tab"$/,
  );
  assert.deepEqual(answer(two, { ask: "how-many", are: "liars" }), { number: 2 });
});

test("sentences joined by and and or, and counts of at least, are weighed whole", () => {
  const three = people("knights-liars", [
    ["Ned", { and: [liar("Ola"), liar("Pia")] }],
    ["Ola", { or: [liar("Ned"), liar("Pia")] }],
    ["Pia", liar("Ola")],
  ]);
  assert.deepEqual(answer(three, { ask: "which", are: "knights" }), { text: "Ola" });
  const boxes = {
    kind: "signs",
    rule: "one-true",
    prize: "thing.key",
    items: [
      { label: "1", says: { or: [at("2"), at("3")] } },
      { label: "2", says: { prize: "not-here" } },
      { label: "3", says: at("1") },
    ],
  };
  assert.deepEqual(answer(boxes, { ask: "where" }), { text: "2" });
  const counting = (count: number) =>
    people(
      "knights-liars",
      Array.from({ length: count }, (_, i) => [`${i + 1}`, { liars: i + 1, least: true }]),
      count > 6 ? { layout: "grid", columns: 4 } : {},
    );
  assert.deepEqual(answer(counting(6), { ask: "how-many", are: "liars" }), { number: 3 });
  assert.deepEqual(answer(counting(12), { ask: "how-many", are: "liars" }), { number: 6 });
  // With an odd number of speakers the one in the middle can be neither.
  assert.deepEqual(check(counting(5)), [
    "items: no way of telling truth from lies fits every statement and the rule; change one",
  ]);
});

test("what half-true and a race do not answer is refused", () => {
  const pairs = half(whistle);
  for (const ask of ["which", "how-many", "most", "fewest"])
    assert.deepEqual(refused(pairs, { ask, are: "liars" }), [
      `question.ask: ${ask} asks who tells the truth, and under half-true each does with one sentence of two; ask where or at-place`,
    ]);
  assert.match(refused(pairs, { ask: "truthful", of: "Ada" })[0]!, /^question\.ask: truthful asks/);
  assert.deepEqual(refused(pairs, { ask: "where" }, { liars: 1 }), [
    "givens.liars: under half-true no one only lies or only tells the truth",
  ]);
  assert.deepEqual(refused(pairs, { ask: "at-place", place: 1 }), [
    "question.ask: at-place asks who had a place, and the scene has no racers",
  ]);
  assert.deepEqual(refused(race, { ask: "where" }), [
    "question.ask: where asks for the prize, and the scene has none",
  ]);
  assert.deepEqual(refused(race, { ask: "at-place", place: 5 }), [
    "question.place: must be from 1 to 4",
  ]);
  assert.match(refused(race, { ask: "at-place" })[0]!, /^question\.place: must be a whole number/);
});

/** trueIn is what a sentence says of a prize or an order and of who tells the truth, by the words alone. */
function trueIn(s: Scene, i: number, x: Says, prize: number, order: string[], truth: boolean[]) {
  const known = (y: Says): boolean => {
    if (y.and) return (y.and as Says[]).every(known);
    if (y.or) return (y.or as Says[]).some(known);
    if (y.place) return (order.indexOf(y.of as string) + 1 === y.place) !== (y.not === true);
    if (y.is) {
      const who = y.of === "me" ? i : s.items.findIndex((it) => it.label === y.of);
      return truth[who] === (y.is === "knight");
    }
    if (y.prize === "here") return prize === i;
    if (y.prize === "not-here") return prize !== i;
    if (y.prize === "in") return s.items[prize]!.label === y.at;
    if (y.prize === "not-in") return s.items[prize]!.label !== y.at;
    const lies = truth.filter((t) => !t).length;
    const told = (y.liars ?? y.knights) as number;
    const count = y.liars === undefined ? truth.length - lies : lies;
    return y.least ? count >= told : count === told;
  };
  return known(x);
}

test("random scenes answer what trying every order, place and way of lying answers", () => {
  let seed = 5;
  const random = (most: number) => {
    seed = (seed * 48271) % 2147483647;
    return seed % most;
  };
  const pick = <T>(xs: readonly T[]) => xs[random(xs.length)]!;
  const labels = ["Ada", "Bo", "Cy", "Di"];
  const names = ["Fizz", "Dot", "Zip", "Tab", "Pip"];
  const permutations = (xs: string[]): string[][] =>
    xs.length === 0
      ? [[]]
      : xs.flatMap((x) => permutations(xs.filter((y) => y !== x)).map((p) => [x, ...p]));
  const seen = { proved: 0, open: 0, none: 0 };
  for (let round = 0; round < 500; round++) {
    const k = 3 + random(2);
    const rule = pick(["half-true", "one-true", "one-false", "all-false", "knights-liars"]);
    const racers = random(2) ? names.slice(0, 3 + random(3)) : undefined;
    const others = labels.slice(0, k);
    const ofWhat = (): Says =>
      racers
        ? {
            place: 1 + random(racers.length),
            of: pick(racers),
            ...(random(3) ? {} : { not: true }),
          }
        : pick<Says>([
            { prize: "here" },
            { prize: "not-here" },
            at(pick(others)),
            { prize: "not-in", at: pick(others) },
          ]);
    const plain = (i: number): Says => {
      if (rule === "half-true" || random(2)) return ofWhat();
      const of = pick(others);
      if (random(3)) return { is: pick(["liar", "knight"]), of: of === others[i] ? "me" : of };
      const count = { [pick(["liars", "knights"])]: 1 + random(k) };
      return random(2) ? count : { ...count, least: true };
    };
    const two = (i: number) => {
      const first = plain(i);
      let second = plain(i);
      while (JSON.stringify(second) === JSON.stringify(first)) second = plain(i);
      return [first, second];
    };
    const items = others.map((label, i) => ({
      label,
      says:
        rule === "half-true" ? two(i) : random(2) ? { [pick(["and", "or"])]: two(i) } : plain(i),
    }));
    const scene: Scene & { kind: string; look: string } = {
      kind: "signs",
      look: "people",
      rule,
      items,
      ...(racers ? { racers } : { prize: "thing.key" }),
    };
    const want = new Set<string>();
    const asked = 1 + random(3);
    for (const order of racers ? permutations(racers) : [[]])
      for (let prize = 0; prize < (racers ? 1 : k); prize++)
        for (let mask = 0; mask < 2 ** k; mask++) {
          const truth = others.map((_, i) => Math.floor(mask / 2 ** i) % 2 === 1);
          const says = (i: number, x: Says) => trueIn(scene, i, x, prize, order, truth);
          const knights = truth.filter((t) => t).length;
          if (rule === "one-true" && knights !== 1) continue;
          if (rule === "one-false" && knights !== k - 1) continue;
          if (rule === "all-false" && knights !== 0) continue;
          const agrees = items.every(({ says: x }, i) =>
            Array.isArray(x) ? says(i, x[0]!) !== says(i, x[1]!) : says(i, x as Says) === truth[i],
          );
          if (agrees) want.add(racers ? order[asked - 1]! : others[prize]!);
        }
    // Two sentences that say the same in other words, as "here" and "in Ada" of Ada, stay allowed.
    const problems = check(scene);
    if (want.size === 0) {
      assert.match(problems.join(), /no way of telling truth from lies fits/);
      seen.none++;
      continue;
    }
    assert.deepEqual(problems, [], JSON.stringify(scene));
    const question = racers ? { ask: "at-place", place: asked } : { ask: "where" };
    const proof = prove("signs", scene, question);
    const got = proof.proved ? [proof.answer] : proof.candidates;
    assert.deepEqual(
      new Set(got.map((v) => (v as { text: string }).text)),
      want,
      JSON.stringify(scene),
    );
    if (proof.proved) seen.proved++;
    else seen.open++;
  }
  assert.ok(seen.proved > 50 && seen.open > 50 && seen.none > 50, JSON.stringify(seen));
});
