import type { BranchesScene, TreeNode } from "../kinds/branches.ts";
import { int, isObj, largestNumber, list, type Obj, only, type Problems, text } from "../read.ts";
import { checkThing, type Thing } from "../things.ts";
import { chanceAt } from "./branches-chance.ts";
import { bounds, productsOf, readNumbers } from "./branches-numbers.ts";
import { type Offered, type Proof, type Solver, solved, unsolved, type Value } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";
import {
  checkSaidTest,
  fits,
  passes,
  type Sortable,
  type SortTest,
  sortableOf,
} from "./sorting.ts";
import { checkWritten } from "./written.ts";

/** What a tree sorts: a shape, a number card, or a whole number the statement names. */
export type Sorted = Thing | number;

/**
 * The givens of a tree of questions: tests, the test of each question box by
 * its label, `leaves` with `left` 0 alone, and for which-question of each option
 * too; for count-at, sort, the things the statement sends down the tree.
 * tree-number takes none.
 */
export type BranchesGivens = { tests?: Record<string, SortTest>; sort?: Sorted[] };

/**
 * The questions of a tree of questions that grows from its root: each
 * question box, its words the label of a test of givens.tests, has a line
 * "yes" and a line "no" below it; an end box has a label, and for
 * which-question the things that went there stand under it. A thing goes
 * down the line its box's test answers.
 *
 * - `goes-to`: the label of the end box the thing reaches, a text.
 * - `count-at`: how many things of givens.sort reach the end box box, a
 *   number.
 * - `which-question`: which test, put in the one "?" box, sends every thing
 *   under an end box to that box: the text of the one option that does, each
 *   option a label of givens.tests.
 *
 * And a question of a tree of products, in which each number is the product
 * of the numbers just under it, as the statement says:
 *
 * - `tree-number`: the number at the one node with `ask`, from 1 to 10 000.
 *   A label of digits, 1 to 10 000, is that number; a label of one capital
 *   letter is a number to find, the same letter the same number. It reads
 *   every node and works up and down until nothing new follows: 504 over 12,
 *   itself over 3 and 4, and over A, itself over "?" and 6, gives 7. Refused:
 *   a node with one node under it, a thing, a label on a line, a bracket, any
 *   other label, no "?" or two, numbers that disagree, so that no whole
 *   numbers from 1 to 10 000 fill the tree. A "?" that does not follow has no
 *   proof; neither has a tree whose other letters stay open and whose filling
 *   a look at 100 000 numbers does not find.
 *
 * And a question of a tree of chances, whose forks are the nodes with others under them:
 *
 * - `chance-at`: the chance to come from the root to an end with the label `of`, a text, a fraction
 *   in lowest terms, "5/12", or "1" where every end has it. At each fork every line is taken
 *   equally often, or as often as its label says, "1/3": then every line of that fork carries one
 *   and they add up to 1. A label may stand at several ends, whose chances are added. It reads every
 *   node and line and takes no givens. Refused: a "?", a bracket, a fork with one line, any other
 *   label on a line, no end with the label, a fork with it, and two options that name one part, as
 *   "2/4" beside "1/2".
 */
export type BranchesQuestion =
  | { ask: "goes-to"; thing: Sorted }
  | { ask: "count-at"; box: string }
  | { ask: "which-question" }
  | { ask: "tree-number" }
  | { ask: "chance-at"; of: string };

const members = {
  "goes-to": ["thing"],
  "count-at": ["box"],
  "which-question": [],
  "tree-number": [],
  "chance-at": ["of"],
} as const;
/** The questions of a tree of questions. */
type Ask = Exclude<keyof typeof members, "tree-number" | "chance-at">;

const takes: Record<Ask, readonly string[]> = {
  "goes-to": ["tests"],
  "count-at": ["tests", "sort"],
  "which-question": ["tests"],
};

/** A box of the tree, read: a question box with its two lines, or an end box. */
type Box = {
  node: TreeNode;
  path: string;
  yes?: Box;
  no?: Box;
  /** Of an end box: what stands under it, each with its path. */
  under: { value: Sortable; path: string }[];
};

/** sortOf reads a thing or a number a tree sorts, or records why it cannot. */
function sortOf(value: unknown, path: string, problems: Problems): Sortable | undefined {
  const before = problems.length;
  if (typeof value === "number") {
    int(value, path, problems, 0, largestNumber);
    return problems.length > before ? undefined : value;
  }
  checkThing(value, path, problems);
  if (problems.length > before) return undefined;
  const v = sortableOf(value as Thing);
  if (v === undefined) problems.push(`${path}: a test reads a shape or a number`);
  return v;
}

/** treeOf reads the boxes of a tree, or records why a box is neither kind. */
function treeOf(node: TreeNode, path: string, problems: Problems): Box | undefined {
  const kids = node.children ?? [];
  const lines = kids.map((k) => k.branch);
  if (kids.length === 2 && lines.includes("yes") && lines.includes("no")) {
    if (node.thing !== undefined)
      problems.push(`${path}.thing: a question box asks in words, its label`);
    const yes = treeOf(
      kids[lines.indexOf("yes")]!,
      `${path}.children[${lines.indexOf("yes")}]`,
      problems,
    );
    const no = treeOf(
      kids[lines.indexOf("no")]!,
      `${path}.children[${lines.indexOf("no")}]`,
      problems,
    );
    return yes && no ? { node, path, yes, no, under: [] } : undefined;
  }
  const before = problems.length;
  if (node.label === undefined || node.thing !== undefined || node.ask)
    problems.push(
      `${path}: a box is a question with a "yes" and a "no" line below it, or an end box with a label`,
    );
  const under: Box["under"] = [];
  kids.forEach((k, i) => {
    const at = `${path}.children[${i}]`;
    if (k.branch !== undefined || k.children !== undefined || k.thing === undefined)
      problems.push(`${at}: under an end box stand only the things that went there`);
    else {
      const v = sortOf(k.thing, `${at}.thing`, problems);
      if (v !== undefined) under.push({ value: v, path: at });
    }
  });
  return problems.length > before ? undefined : { node, path, under };
}

const boxesOf = (b: Box): Box[] => [b, ...(b.yes ? [...boxesOf(b.yes), ...boxesOf(b.no!)] : [])];
const isEnd = (b: Box) => b.yes === undefined;

type Read = { root: Box; tests: Record<string, SortTest>; ask?: Box };

function readTree(
  ask: Ask,
  q: Obj,
  g: Obj,
  scene: BranchesScene,
  offered: Offered | undefined,
  problems: Problems,
): Read | undefined {
  const before = problems.length;
  if (scene.bracket) problems.push("bracket: a tree of questions is no bracket");
  const root = treeOf(scene.root, "root", problems);
  if (root && isEnd(root)) problems.push("root: a tree of questions starts with a question box");
  const tests: Record<string, SortTest> = {};
  if (!isObj(g.tests))
    problems.push(
      'givens.tests: must give the test of each question box, as {"Red?": {"color": "red"}}',
    );
  else
    for (const [label, t] of Object.entries(g.tests))
      if (checkSaidTest(t, `givens.tests.${label}`, problems)) tests[label] = t as SortTest;
  if (problems.length > before || !root) return undefined;
  const boxes = boxesOf(root);
  const asking = boxes.filter((b) => b.node.ask);
  for (const b of boxes)
    if (!isEnd(b) && !b.node.ask && tests[b.node.label!] === undefined)
      problems.push(`${b.path}.label: givens.tests has no test of "${b.node.label}"`);
  const values: { value: Sortable; path: string }[] = boxes.flatMap((b) => b.under);
  if (ask === "which-question") {
    if (asking.length !== 1)
      problems.push(`root: which-question asks of one "?" box, and the tree has ${asking.length}`);
    else if (isEnd(asking[0]!))
      problems.push(`${asking[0]!.path}: the "?" box is a question with two lines below it`);
    else
      for (const end of boxesOf(asking[0]!).filter(isEnd))
        if (end.under.length === 0)
          problems.push(
            `${end.path}: which-question reads the things under each end box below the "?"`,
          );
    (offered?.options ?? []).forEach((o, i) => {
      if (!("text" in o) || tests[o.text] === undefined)
        problems.push(`options[${i}]: an option is a question of givens.tests`);
    });
  } else {
    if (asking.length > 0) problems.push(`${asking[0]!.path}: ${ask} reads a tree with no "?" box`);
    const end = boxes.find((b) => isEnd(b) && b.under.length > 0);
    if (end)
      problems.push(`${end.path}.children: ${ask} reads a tree with nothing under its end boxes`);
  }
  if (ask === "goes-to") {
    const v = sortOf(q.thing, "question.thing", problems);
    if (v !== undefined) values.push({ value: v, path: "question.thing" });
  }
  if (ask === "count-at") {
    if (typeof q.box !== "string" || !boxes.some((b) => isEnd(b) && b.node.label === q.box))
      problems.push("question.box: must be the label of an end box");
    list(g.sort, "givens.sort", problems, 2, 8).forEach((t, i) => {
      const v = sortOf(t, `givens.sort[${i}]`, problems);
      if (v !== undefined) values.push({ value: v, path: `givens.sort[${i}]` });
    });
  }
  const used = Object.values(tests);
  for (const { value, path } of values)
    if (!used.every((t) => fits(t, value))) {
      problems.push(`${path}: a test of the tree cannot read it`);
      break;
    }
  return problems.length > before
    ? undefined
    : { root, tests, ...(asking[0] ? { ask: asking[0] } : {}) };
}

/** down follows a thing from the root to the end box it reaches, the "?" box asking test. */
function down(root: Box, value: Sortable, tests: Record<string, SortTest>, test?: SortTest): Box {
  let at = root;
  while (!isEnd(at)) {
    const t = at.node.ask ? test! : tests[at.node.label!]!;
    at = passes(t, value) ? at.yes! : at.no!;
  }
  return at;
}

function check(
  question: unknown,
  givens: unknown,
  scene: BranchesScene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (!scene) {
    const trees: Record<string, string> = {
      "tree-number": "a tree of products",
      "chance-at": "a tree of chances",
    };
    sceneless(ask, `${trees[ask] ?? "a tree of questions"}, a scene of branches`, problems);
    return problems;
  }
  if (ask === "tree-number") {
    noGivens(givens, problems);
    const tree = productsOf(scene, problems);
    if (problems.length === 0 && readNumbers(tree).filled === false)
      problems.push(
        "root: the numbers shown disagree: no whole numbers from 1 to 10000 make each the product of those just under it",
      );
    return problems;
  }
  if (ask === "chance-at") {
    noGivens(givens, problems);
    checkWritten("part", offered, problems);
    chanceAt(scene, q.of, problems);
    return problems;
  }
  if (!isObj(givens)) {
    problems.push('givens: must be an object with tests, as {"tests": {"Red?": {"color": "red"}}}');
    return problems;
  }
  only(givens, takes[ask], "givens", problems, `the givens of ${ask}`);
  if (ask === "count-at" && q.box !== undefined) text(q.box, "question.box", problems, 16);
  if (problems.length === 0) readTree(ask, q, givens, scene, offered, problems);
  return problems;
}

function solve(
  scene: BranchesScene | undefined,
  question: BranchesQuestion,
  givens: BranchesGivens,
  offered?: Offered,
): Proof {
  if (!scene) return unsolved("the solver reads a scene, and there is none", []);
  const reads = facts(scene);
  if (question.ask === "tree-number") {
    const { asked, filled } = readNumbers(productsOf(scene, []));
    if (asked === undefined) return unsolved('the numbers shown do not fix the "?"', reads);
    if (filled) return solved({ number: asked }, reads);
    return unsolved(`the look for the other numbers stops at ${bounds.tries}`, reads);
  }
  if (question.ask === "chance-at")
    return solved({ text: chanceAt(scene, question.of, []) }, reads);
  const r = readTree(question.ask, question as unknown as Obj, givens as Obj, scene, offered, [])!;
  if (question.ask === "goes-to") {
    const v = sortOf(question.thing, "", []) as Sortable;
    return solved({ text: down(r.root, v, r.tests).node.label! }, reads);
  }
  if (question.ask === "count-at") {
    const sorted = givens.sort!.map((t) => sortOf(t, "", []) as Sortable);
    const n = sorted.filter((v) => down(r.root, v, r.tests).node.label === question.box).length;
    return solved({ number: n }, reads);
  }
  const ends = boxesOf(r.root).filter(isEnd);
  const fit: Value[] = [];
  for (const o of offered?.options ?? []) {
    if (!("text" in o)) continue;
    const test = r.tests[o.text]!;
    const sends = ends.every((end) =>
      end.under.every((u) => down(r.root, u.value, r.tests, test) === end),
    );
    if (sends && !fit.some((f) => "text" in f && f.text === o.text)) fit.push({ text: o.text });
  }
  if (fit.length === 1) return solved(fit[0]!, reads);
  return unsolved(
    fit.length === 0
      ? "no option sends every thing to its box"
      : `${fit.length} options send every thing to its box`,
    reads,
    fit,
  );
}

/** The facts of a tree are its boxes, each with its words, its line and what stands under it. */
function facts(scene: BranchesScene): string[] {
  const out: string[] = [];
  const walk = (node: TreeNode, path: string) => {
    out.push(path);
    (node.children ?? []).forEach((k, i) => {
      walk(k, `${path}.children[${i}]`);
    });
  };
  walk(scene.root, "root");
  return out;
}

/**
 * branchesSolver sorts shapes and numbers down a tree of questions and finds a number of a tree of
 * products or a chance of a tree of chances: the questions of BranchesQuestion.
 */
export const branchesSolver: Solver<BranchesScene, BranchesQuestion, BranchesGivens> = {
  name: "branches",
  kinds: ["branches"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
