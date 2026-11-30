import assert from "node:assert/strict";
import { test } from "node:test";
import { type PairsScene, pairsOf } from "../src/kinds/pairs.ts";
import { check, SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { type PairsQuestion, pairingsOf, pairsSolver } from "../src/solve/pairs.ts";
import { type Option, unread, type Value } from "../src/solve/proof.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("pairs") as PairsScene[];
const answer = (scene: unknown, question: unknown) => {
  const proof = prove("pairs", scene, question);
  return proof.proved ? proof.answer : proof;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("pairs", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const texts = (...ts: string[]) => ts.map((text) => ({ text }));
const things = (...ts: string[]) => ts.map((thing) => ({ thing }));
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const told: Option = { undecided: true };

/** The question each scene of the gallery is drawn for, and its answer. */
const asked: [number, PairsQuestion, Value][] = [
  [0, { ask: "count-pairings" }, { number: 2 }],
  [1, { ask: "missing-count" }, { number: 2 }],
  [2, { ask: "partner", of: "animal.monkey" }, { thing: "fruit.banana" }],
  [3, { ask: "most-pairs" }, { number: 3 }],
  [4, { ask: "most-first" }, { number: 2 }],
  [5, { ask: "count-pairings", keep: true }, { number: 3 }],
  [6, { ask: "partner", of: "toy.drum" }, { text: "Wes" }],
  [7, { ask: "count-pairings" }, { number: 4 }],
  [8, { ask: "left-out", best: true }, { thing: "toy.puzzle" }],
  [9, { ask: "partner", of: "Mo", best: true }, { text: "blue" }],
  [10, { ask: "most-first" }, { number: 2 }],
  [11, { ask: "missing-count" }, { number: 3 }],
  [12, { ask: "most-pairs" }, { number: 5 }],
  [13, { ask: "partner", of: "Kay", best: true }, { text: "Cob" }],
  [14, { ask: "partner", of: "Liv", keep: true }, { text: "seat 2" }],
  [15, { ask: "count-pairings", keep: true }, { number: 4 }],
];

test("every scene of the gallery proves the answer of its question, reading every fact", () => {
  assert.equal(asked.length, gallery.length);
  for (const [i, question, value] of asked) {
    const proof = prove("pairs", gallery[i], question);
    assert.deepEqual(proof.proved && proof.answer, value, `scene ${i}`);
    assert.deepEqual(unread(pairsSolver.facts(gallery[i]!), proof.reads), [], `scene ${i}`);
  }
});

test("full tasks of five options prove their keys under every order of the options", () => {
  const tasks: [number, Option[], number][] = [
    [0, numbers(1, 2, 3, 4, 6), 1],
    [2, [...things("veg.carrot", "fruit.banana", "fruit.apple"), told], 1],
    [6, [...texts("Uma", "Vic", "Wes"), told], 2],
    [8, [...things("toy.robot", "toy.rocket", "toy.balloon", "toy.puzzle"), told], 3],
    [12, numbers(3, 4, 5, 6, 2), 2],
    [13, [...texts("Ash", "Bay", "Cob", "Dun"), told], 2],
    [14, [...texts("seat 1", "seat 2", "seat 4", "seat 5"), told], 1],
  ];
  for (const [i, options, key] of tasks) {
    const task = { solver: "pairs", scene: gallery[i], question: asked[i]![1], options, key };
    for (const t of turns(task))
      assert.deepEqual(checkTask(t), [], `scene ${i}: ${JSON.stringify(t.options)}`);
  }
});

// --- the answers against another way of counting ----------------------------------------------------

/** A small random number source, the same every run. */
function random(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

/** A random scene of up to 5 cards a column, each line there by chance, the first two of a card ranked. */
function randomScene(next: () => number, rank: boolean): PairsScene {
  const left = Array.from({ length: 1 + Math.floor(next() * 5) }, (_, i) => ({ label: `L${i}` }));
  const right = Array.from({ length: 1 + Math.floor(next() * 5) }, (_, i) => ({ label: `R${i}` }));
  const links: [number, number, number][] | [number, number][] = [];
  for (let l = 0; l < left.length; l++) {
    const mine = right.flatMap((_, r) => (next() < 0.45 ? [r] : []));
    const own = rank ? mine.slice(0, 2) : mine;
    own.forEach((r, k) => {
      (links as unknown[]).push(rank ? [l, r, k + 1] : [l, r]);
    });
  }
  return { kind: "pairs", left, right, links: links.length > 0 ? links : [[0, 0]] } as PairsScene;
}

/** biggest finds the most pairs by growing a pairing along alternating paths, Kuhn's way. */
function biggest(s: PairsScene): number {
  const p = pairsOf(s);
  const owner = Array.from({ length: p.right }, () => -1);
  const grow = (l: number, seen: boolean[]): boolean => {
    for (const k of p.links) {
      if (k.l !== l || seen[k.r]) continue;
      seen[k.r] = true;
      if (owner[k.r]! < 0 || grow(owner[k.r]!, seen)) {
        owner[k.r] = l;
        return true;
      }
    }
    return false;
  };
  let count = 0;
  for (let l = 0; l < p.left; l++) if (grow(l, [])) count++;
  return count;
}

/** arrangements counts the pairings of everyone by trying every order of the right column's cards. */
function arrangements(s: PairsScene, keepFirst = false): { count: number; firsts: number } {
  const p = pairsOf(s);
  const joined = (l: number, r: number) => p.links.find((k) => k.l === l && k.r === r);
  const orders = (k: number, from: number[]): number[][] =>
    k === 0
      ? [[]]
      : from.flatMap((r) =>
          orders(
            k - 1,
            from.filter((x) => x !== r),
          ).map((o) => [r, ...o]),
        );
  const all = orders(
    p.left,
    Array.from({ length: p.right }, (_, r) => r),
  ).filter((o) => o.every((r, l) => joined(l, r) !== undefined));
  const firsts = all.map((o) => o.filter((r, l) => joined(l, r)!.rank === 1).length);
  const most = Math.max(-1, ...firsts);
  return {
    count: keepFirst ? firsts.filter((f) => f === most).length : all.length,
    firsts: most,
  };
}

test("the answers agree with counting another way, on random scenes", () => {
  const next = random(26);
  let tried = 0;
  for (let round = 0; round < 300; round++) {
    const rank = round % 3 === 0;
    const s = randomScene(next, rank);
    if (check(s).length > 0) continue;
    tried++;
    const about = JSON.stringify(s);
    const solve = (question: PairsQuestion) => pairsSolver.solve(s, question, {});
    const most = solve({ ask: "most-pairs" });
    assert.deepEqual(most.proved && most.answer, { number: biggest(s) }, about);
    const count = solve({ ask: "count-pairings" });
    assert.deepEqual(count.proved && count.answer, { number: arrangements(s).count }, about);
    if (!rank) continue;
    const firsts = solve({ ask: "most-first" });
    const other = arrangements(s, true);
    if (other.firsts < 0) assert.equal(firsts.proved, false, about);
    else assert.deepEqual(firsts.proved && firsts.answer, { number: other.firsts }, about);
    const best = solve({ ask: "count-pairings", best: true });
    assert.deepEqual(best.proved && best.answer, { number: other.count }, about);
  }
  assert.ok(tried > 250, `${tried} scenes tried`);
});

// --- questions and their edges ---------------------------------------------------------------------

const square = {
  kind: "pairs",
  left: [{ label: "A" }, { label: "B" }],
  right: [{ thing: "toy.kite" }, { thing: "toy.drum" }, { label: "box" }],
  links: [
    ["A", "toy.kite"],
    ["A", "toy.drum"],
    ["B", "toy.kite"],
    ["B", "toy.drum"],
  ],
};

test("partners, cards left over and pairings: one answer, several, or none", () => {
  // A and B share the kite and the drum two ways; the box is left over either way.
  assert.deepEqual(answer(square, { ask: "count-pairings" }), { number: 2 });
  const either = answer(square, { ask: "partner", of: "A" });
  assert.deepEqual("candidates" in either && either.candidates, things("toy.kite", "toy.drum"));
  assert.deepEqual(answer(square, { ask: "partner", of: "box" }), { text: "nobody" });
  assert.deepEqual(answer(square, { ask: "left-out" }), { text: "box" });
  const kite = answer(square, { ask: "partner", of: "toy.kite" });
  assert.deepEqual("candidates" in kite && kite.candidates, texts("A", "B"));
  // With a bold pair kept, the rest follows.
  const kept = { ...square, chosen: [["B", "toy.kite"]] };
  assert.deepEqual(answer(kept, { ask: "partner", of: "A", keep: true }), { thing: "toy.drum" });
  assert.deepEqual(answer(kept, { ask: "most-pairs", keep: true }), { number: 2 });
  // Every right card gets a partner in some pairing of everyone: nobody is left over.
  const full = { ...square, right: square.right.slice(0, 2) };
  assert.deepEqual(answer(full, { ask: "left-out" }), { text: "nobody" });
  // Three right cards and one on the left with one line: two are left over.
  const one = { ...square, left: [{ label: "A" }], links: [["A", "box"]] };
  const two = answer(one, { ask: "left-out" });
  assert.deepEqual("candidates" in two && two.candidates, things("toy.kite", "toy.drum"));
  assert.equal("why" in two && two.why, "every pairing of everyone leaves over more than one card");
  // Two cards on the left with one same line: no pairing of everyone at all.
  const none = {
    ...square,
    links: [
      ["A", "box"],
      ["B", "box"],
    ],
  };
  assert.deepEqual(answer(none, { ask: "count-pairings" }), { number: 0 });
  assert.deepEqual(answer(none, { ask: "most-pairs" }), { number: 1 });
  for (const question of [
    { ask: "partner", of: "A" },
    { ask: "left-out" },
    { ask: "most-first" },
  ]) {
    const proof = prove(
      "pairs",
      {
        ...none,
        links: [
          ["A", "box", 1],
          ["B", "box", 1],
        ],
      },
      question,
    );
    assert.equal(
      "why" in proof && proof.why,
      "no pairing gives each card of the left column a partner",
      JSON.stringify(question),
    );
  }
  // The lines drawn, and the lines counted.
  assert.deepEqual(answer(square, { ask: "count-lines" }), { number: 4 });
  const counted = {
    kind: "pairs",
    left: [
      { label: "A", count: "?" },
      { label: "B", count: 1 },
    ],
    right: [
      { label: "C", count: 2 },
      { label: "D", count: 1 },
    ],
  };
  assert.deepEqual(answer(counted, { ask: "count-lines" }), { number: 3 });
  assert.deepEqual(answer(counted, { ask: "missing-count" }), { number: 2 });
  const plain = {
    ...counted,
    left: [
      { label: "A", count: 2 },
      { label: "B", count: 1 },
    ],
  };
  assert.deepEqual(answer(plain, { ask: "count-lines" }), { number: 3 });
  // Every pairing of two and two lines, with one taken, the pairings of the bold pair kept.
  const p = pairsOf(kept as unknown as PairsScene);
  assert.deepEqual(pairingsOf(p, true), [
    [1, 0],
    [-1, 0],
  ]);
  assert.equal(pairingsOf(p, false).length, 7);
});

test("a question that the scene does not fit is refused, saying why", () => {
  const ranked = {
    ...square,
    links: [
      ["A", "toy.kite", 1],
      ["B", "toy.drum", 1],
    ],
  };
  const counts = {
    kind: "pairs",
    left: [{ label: "A", count: 1 }],
    right: [{ label: "B", count: 1 }],
  };
  const cases: [unknown, unknown, string[], unknown?][] = [
    [square, "pairs", ['question: must be an object with ask, as {"ask": "most-pairs"}']],
    [square, { ask: "most-pairs" }, ["givens: must be an object"], 3],
    [
      square,
      { ask: "most-pairs", of: "A" },
      ["question.of: not a member of a question most-pairs"],
    ],
    [square, { ask: "most-pairs", keep: 1 }, ["question.keep: must be true or false"]],
    [square, { ask: "count-pairings", best: "yes" }, ["question.best: must be true or false"]],
    [
      square,
      { ask: "partner" },
      ["question.of: must name a card, by its label, or by its object when it has none"],
    ],
    [square, { ask: "partner", of: "Zed" }, ["question.of: no card is named Zed"]],
    [
      counts,
      { ask: "most-pairs" },
      ["links: most-pairs reads the lines of the pairs allowed, and the scene draws none"],
    ],
    [
      { ...square, links: undefined },
      { ask: "left-out" },
      ["links: left-out reads the lines of the pairs allowed, and the scene draws none"],
    ],
    [
      square,
      { ask: "missing-count" },
      [
        "scene: missing-count reads the count that a card shows as a question mark, and no card shows one",
      ],
    ],
    [
      square,
      { ask: "most-first" },
      ["links: most-first reads the first choices, and no line is ranked"],
    ],
    [
      square,
      { ask: "partner", of: "A", best: true },
      ["question.best: reads the first choices, and no line is ranked"],
    ],
    [
      square,
      { ask: "count-pairings", keep: true },
      ["question.keep: keeps the bold pairs already made, and the scene draws none"],
    ],
    [
      ranked,
      { ask: "left-out", side: "left" },
      ["question.side: not a member of a question left-out"],
    ],
  ];
  for (const [scene, question, problems, givens] of cases)
    assert.deepEqual(refused(scene, question, givens), problems, JSON.stringify(question));
});

test("a task with no scene is refused, and the facts are every card, line and bold pair", () => {
  assert.deepEqual(pairsSolver.check({ ask: "most-pairs" }, undefined, undefined), [
    "scene: most-pairs reads a scene of pairs, and the task has none",
  ]);
  assert.equal(pairsSolver.solve(undefined, { ask: "most-pairs" }, {}).proved, false);
  assert.deepEqual(pairsSolver.facts(gallery[5]!), [
    "left[0]",
    "left[1]",
    "left[2]",
    "right[0]",
    "right[1]",
    "right[2]",
    "right[3]",
    "links[0]",
    "links[1]",
    "links[2]",
    "links[3]",
    "links[4]",
    "links[5]",
    "links[6]",
    "chosen[0]",
  ]);
  // A question that leaves the bold pair aside reads no fact of it: the gate refuses the task.
  const aside = {
    solver: "pairs",
    scene: gallery[5],
    question: { ask: "count-pairings" },
    options: numbers(2, 3, 4, 5, 6),
    key: 3,
  };
  assert.deepEqual(checkTask(aside), [
    "scene: chosen[0] is a fact the solver did not read; the task does not need it",
  ]);
});
