// A tree in which each number is the product of the numbers just under it: reading it, and the
// number at its "?".

import type { BranchesScene, TreeNode } from "../kinds/branches.ts";
import { largestNumber, type Problems, wholeOf } from "../read.ts";

/** A split of the tree: the number at a node, or the name it is hidden by, and those just under it. */
type Split = { whole: Hidden | number; parts: (Hidden | number)[] };
/** The name of a number to find: a capital letter, or "?". */
type Hidden = string;
type Tree = { splits: Split[]; asks: number };
type Found = Map<Hidden, number>;

/** The most numbers a look for one whole filling of a tree tries. */
export const bounds = { tries: 100_000 };

/** termOf reads a node as its number or the name of the number it hides. */
function termOf(node: TreeNode, path: string, problems: Problems): Hidden | number {
  if (node.thing !== undefined)
    problems.push(`${path}.thing: tree-number reads numbers and letters, written as labels`);
  if (node.branch !== undefined)
    problems.push(`${path}.branch: the lines of a tree of products have no labels`);
  if (node.ask) return "?";
  if (node.label === undefined || /^[A-Z]$/.test(node.label)) return node.label ?? "?";
  const number = wholeOf(node.label);
  if (number !== undefined && number >= 1 && String(number) === node.label) return number;
  problems.push(
    `${path}.label: must be a whole number from 1 to ${largestNumber}, or one capital letter for a number to find`,
  );
  return "?";
}

/** productsOf reads a tree of products, or records why it is none. */
export function productsOf(scene: BranchesScene, problems: Problems): Tree {
  const tree: Tree = { splits: [], asks: 0 };
  if (scene.bracket) problems.push("bracket: a tree of products is no bracket");
  const walk = (node: TreeNode, path: string): Hidden | number => {
    const whole = termOf(node, path, problems);
    if (node.ask) tree.asks++;
    const kids = node.children ?? [];
    if (kids.length === 1)
      problems.push(`${path}.children: a number is split into two or more, and here is one`);
    const parts = kids.map((k, i) => walk(k, `${path}.children[${i}]`));
    if (parts.length > 0) tree.splits.push({ whole, parts });
    return whole;
  };
  walk(scene.root, "root");
  if (tree.asks !== 1)
    problems.push(`root: tree-number asks of one "?" box, and the tree has ${tree.asks}`);
  return tree;
}

/**
 * follow fills in all that follows from the numbers known, up and down the tree, until nothing new
 * does: a product whose parts are known, and the one part left, which may stand more than once,
 * where the product is. false when the numbers disagree: a product is not its parts', or a number
 * would be no whole one from 1 to 10 000.
 */
function follow(splits: readonly Split[], found: Found): boolean {
  const numberOf = (t: Hidden | number) => (typeof t === "number" ? t : found.get(t));
  for (let changed = true; changed; ) {
    changed = false;
    for (const { whole, parts } of splits) {
      const open = parts.filter((p) => numberOf(p) === undefined) as Hidden[];
      const known = parts.reduce<number>((product, p) => product * (numberOf(p) ?? 1), 1);
      const total = numberOf(whole);
      if (known > largestNumber) return false;
      if (total === undefined) {
        if (open.length > 0) continue;
        found.set(whole as Hidden, known);
        changed = true;
      } else if (open.length === 0) {
        if (total !== known) return false;
      } else {
        if (total % known !== 0) return false;
        if (new Set(open).size > 1) continue;
        const each = Math.round((total / known) ** (1 / open.length));
        if (each ** open.length * known !== total) return false;
        found.set(open[0]!, each);
        changed = true;
      }
    }
  }
  return true;
}

/**
 * fills tells whether whole numbers from 1 to 10 000 fill all of a tree that is still open; undefined
 * when it stops at the bound. A letter under a known product is one of its divisors.
 */
function fills(
  splits: readonly Split[],
  found: Found,
  steps: { left: number },
): boolean | undefined {
  if (!follow(splits, found)) return false;
  const isOpen = (t: Hidden | number) => typeof t === "string" && !found.has(t);
  const open = splits.filter((s) => s.parts.some(isOpen));
  if (open.length === 0) return true;
  const totalOf = (s: Split) => (typeof s.whole === "number" ? s.whole : found.get(s.whole));
  const split = open.find((s) => totalOf(s) !== undefined) ?? open[0]!;
  const most = totalOf(split) ?? largestNumber;
  const name = split.parts.find(isOpen) as Hidden;
  for (let v = 1; v <= most; v++) {
    if (totalOf(split) !== undefined && most % v !== 0) continue;
    if (--steps.left < 0) return undefined;
    const done = fills(splits, new Map(found).set(name, v), steps);
    if (done !== false) return done;
  }
  return false;
}

/** Read is what a tree of products tells: the number at "?" if it follows, and whether some numbers fill the rest. */
export type Read = { asked: number | undefined; filled: boolean | undefined };

/** readNumbers works a tree of products out. */
export function readNumbers(tree: Tree): Read {
  const found: Found = new Map();
  const filled = follow(tree.splits, found) && fills(tree.splits, found, { left: bounds.tries });
  return { asked: found.get("?"), filled };
}
