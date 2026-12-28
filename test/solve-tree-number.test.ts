import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { bounds } from "../src/solve/branches-numbers.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { turns } from "./uses.ts";

const answer = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = prove("branches", scene, question, givens);
  return proof.proved ? proof.answer : proof.why;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("branches", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));

type Node = { label?: string; ask?: true; thing?: unknown; branch?: string; children?: Node[] };
const node = (label: string, ...children: Node[]): Node =>
  children.length > 0 ? { label, children } : { label };
const hidden: Node = { ask: true };
const tree = (root: Node, more: object = {}) => ({ kind: "branches", root, ...more });
const ask = { ask: "tree-number" };
const open = 'the numbers shown do not fix the "?"';
const disagree =
  "root: the numbers shown disagree: no whole numbers from 1 to 10000 make each the product of those just under it";

const orchard = tree(
  node(
    "504",
    node("12", node("3"), node("4", node("2"), node("2"))),
    node("A", hidden, node("6", node("2"), node("3"))),
  ),
);

test("tree-number works down and up a tree of products, and reads every node", () => {
  const proof = prove("branches", orchard, ask);
  assert.deepEqual(proof.proved && proof.answer, { number: 7 });
  assert.equal(proof.reads.length, 11);
  const task = {
    solver: "branches",
    scene: orchard,
    question: ask,
    options: numbers(6, 7, 42, 84, 36),
    key: 1,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
  const top: Node = { ask: true, children: [node("12"), node("15")] };
  assert.deepEqual(answer(tree(top), ask), { number: 180 });
  // The same letter is the same number, on another branch and twice under one product.
  const twice = node("360", node("A", node("2"), node("5")), node("36", node("A"), hidden));
  assert.equal(refused(tree(twice), ask)[0], disagree);
  const again = node("360", node("A", node("2"), node("5")), node("B", node("A"), hidden));
  assert.equal(refused(tree(again), ask)[0], disagree);
  const alike = node("400", node("A", node("2"), node("5")), node("B", node("A"), hidden));
  assert.deepEqual(answer(tree(alike), ask), { number: 4 });
  const square = node("A", node("36", node("B"), node("B")), node("C", node("B"), hidden));
  assert.equal(answer(tree(square), ask), open);
  const root = node("72", node("36", node("B"), node("B")), node("2"));
  root.children![1] = node("2", node("1"), hidden);
  assert.deepEqual(answer(tree(root), ask), { number: 2 });
  // The largest number a tree holds.
  const most: Node = { ask: true, children: [node("100"), node("100")] };
  assert.deepEqual(answer(tree(most), ask), { number: 10000 });
  const past: Node = { ask: true, children: [node("100"), node("101")] };
  assert.deepEqual(refused(tree(past), ask), [disagree]);
});

test("a tree that leaves its ? open has no proof", () => {
  assert.equal(answer(tree(node("36", hidden, node("A"))), ask), open);
  assert.equal(answer(tree(node("A", hidden, node("4"))), ask), open);
  assert.equal(answer(tree(hidden), ask), open);
  // The ? follows, and another letter stays open: some number fills it.
  const other = node("A", node("12", hidden, node("4")), node("B", node("C"), node("5")));
  assert.deepEqual(answer(tree(other), ask), { number: 3 });
  // The look for a filling stops at its bound.
  const was = bounds.tries;
  bounds.tries = 0;
  try {
    assert.equal(answer(tree(other), ask), "the look for the other numbers stops at 0");
  } finally {
    bounds.tries = was;
  }
  // No number fills the rest, though the ? follows.
  const none = node("A", node("12", hidden, node("4")), node("A", node("B"), node("5")));
  assert.deepEqual(refused(tree(none), ask), [disagree]);
});

test("tree-number is what trying every number in every place gives", () => {
  /** shapes are the trees tried, "" a place for a number, a letter or the ?. */
  type Plan = { n: number; kids: Plan[] };
  const leaf = (n: number): Plan => ({ n, kids: [] });
  const plans: Plan[] = [
    { n: 0, kids: [leaf(1), leaf(2)] },
    { n: 0, kids: [{ n: 1, kids: [leaf(2), leaf(3)] }, leaf(4)] },
    {
      n: 0,
      kids: [
        { n: 1, kids: [leaf(2), leaf(3)] },
        { n: 4, kids: [leaf(5), leaf(6)] },
      ],
    },
  ];
  let seed = 11;
  const pick = <T>(of: readonly T[]): T => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return of[Math.floor((seed / 2147483648) * of.length)]!;
  };
  const seen = { proved: 0, open: 0, refused: 0 };
  for (let round = 0; round < 400; round++) {
    const plan = pick(plans);
    const splits: [number, number[]][] = [];
    const walk = (p: Plan) => {
      if (p.kids.length > 0) splits.push([p.n, p.kids.map((k) => k.n)]);
      p.kids.forEach(walk);
    };
    walk(plan);
    const size = 1 + Math.max(...splits.flatMap(([, kids]) => kids));
    const asked = Math.floor(size * (pick([0, 1, 2, 3, 4, 5, 6, 7]) / 8));
    // The root is always a number, so that every number of a filling is one of its divisors.
    const labels = Array.from({ length: size }, (_, n) =>
      n === 0 ? pick(["12", "24", "36"]) : pick(["A", "A", "B", "1", "2", "3", "4", "6", "12"]),
    );
    if (asked === 0) continue;
    labels[asked] = "?";
    const names = [...new Set(labels.filter((l) => !/\d/.test(l)))];
    const divisors = [1, 2, 3, 4, 6, 8, 9, 12, 18, 24, 36];
    const values = new Set<number>();
    const fill = (k: number, of: Record<string, number>) => {
      if (k === names.length) {
        const at = (n: number) => of[labels[n]!] ?? Number(labels[n]);
        if (splits.every(([n, kids]) => at(n) === kids.reduce((p, q) => p * at(q), 1)))
          values.add(of["?"]!);
        return;
      }
      for (const v of divisors) fill(k + 1, { ...of, [names[k]!]: v });
    };
    fill(0, {});
    const build = (p: Plan): Node => ({
      ...(labels[p.n] === "?" ? { ask: true as const } : { label: labels[p.n]! }),
      ...(p.kids.length > 0 ? { children: p.kids.map(build) } : {}),
    });
    const scene = tree(build(plan));
    const words = JSON.stringify(scene.root);
    if (values.size === 0) {
      assert.deepEqual(refused(scene, ask), [disagree], words);
      seen.refused++;
      continue;
    }
    const got = answer(scene, ask);
    if (typeof got === "string") seen.open++;
    else {
      assert.deepEqual([...values], [(got as { number: number }).number], words);
      seen.proved++;
    }
    // Two answers never prove one.
    if (values.size > 1) assert.equal(got, open, words);
  }
  assert.ok(seen.proved > 20 && seen.open > 20 && seen.refused > 20, JSON.stringify(seen));
});

test("tree-number refuses what is no tree of products", () => {
  const kids = [node("3"), hidden];
  const cases: [unknown, string][] = [
    [
      tree(node("12", hidden)),
      "root.children: a number is split into two or more, and here is one",
    ],
    [
      tree(node("12", node("3"), node("4"))),
      'root: tree-number asks of one "?" box, and the tree has 0',
    ],
    [tree(node("12", hidden, hidden)), 'root: tree-number asks of one "?" box, and the tree has 2'],
    [
      tree(node("12", hidden, { thing: { card: "3" } })),
      "root.children[1].thing: tree-number reads numbers and letters, written as labels",
    ],
    [
      tree(node("12", hidden, { label: "3", branch: "yes" })),
      "root.children[1].branch: the lines of a tree of products have no labels",
    ],
    [
      tree(node("3", hidden, node("3")), { bracket: true }),
      "bracket: a tree of products is no bracket",
    ],
  ];
  for (const [scene, problem] of cases) assert.deepEqual(refused(scene, ask), [problem]);
  for (const label of ["0", "007", "10001", "AB", "a", "3 x 4", "2.5"])
    assert.deepEqual(refused(tree(node(label, ...kids)), ask), [
      "root.label: must be a whole number from 1 to 10000, or one capital letter for a number to find",
    ]);
  assert.deepEqual(refused(orchard, ask, { tests: {} }), [
    "givens.tests: not a member of the givens of this solver, which takes none",
  ]);
  assert.deepEqual(refused(orchard, { ...ask, of: "A" }), [
    "question.of: not a member of a question tree-number",
  ]);
  assert.deepEqual(refused(undefined, ask), [
    "scene: tree-number reads a tree of products, a scene of branches, and the task has none",
  ]);
});
