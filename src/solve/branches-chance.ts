// A tree of chances: from the root a way goes on along one line of each fork, every line as often as
// the next or as its label says, and ends where nothing stands below.

import type { BranchesScene, TreeNode } from "../kinds/branches.ts";
import { type Problems, text } from "../read.ts";

/** A part of 1. */
type Part = { top: bigint; bottom: bigint };

const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? a : gcd(b, a % b));
const part = (top: bigint, bottom: bigint): Part => {
  const by = gcd(top, bottom);
  return { top: top / by, bottom: bottom / by };
};
const add = (a: Part, b: Part) => part(a.top * b.bottom + b.top * a.bottom, a.bottom * b.bottom);
const of = (a: Part, b: Part) => part(a.top * b.top, a.bottom * b.bottom);
const none: Part = { top: 0n, bottom: 1n };

/** sharesOf gives how often each line of a fork is taken, or records why its labels do not say. */
function sharesOf(kids: readonly TreeNode[], path: string, problems: Problems): Part[] {
  const even = kids.map(() => part(1n, BigInt(kids.length)));
  if (kids.length === 1)
    problems.push(`${path}.children: a fork of a tree of chances has two lines or more`);
  if (kids.every((k) => k.branch === undefined)) return even;
  const before = problems.length;
  const shares = kids.map((k, i) => {
    const said = /^([1-9]\d{0,2})\/([1-9]\d{0,2})$/.exec(k.branch ?? "");
    if (said) return part(BigInt(said[1]!), BigInt(said[2]!));
    problems.push(
      `${path}.children[${i}].branch: must be how often the line is taken, as "1/3", on every line of the fork or on none`,
    );
    return none;
  });
  if (problems.length > before) return even;
  const all = shares.reduce(add, none);
  if (all.top !== all.bottom)
    problems.push(
      `${path}.children: the lines are taken ${all.top}/${all.bottom} of the times in all; make them add up to 1`,
    );
  return shares;
}

/** chanceAt adds the chances of the ends with a label, a fraction in lowest terms, or records what is wrong with the tree. */
export function chanceAt(scene: BranchesScene, label: unknown, problems: Problems): string {
  const named = text(label, "question.of", problems, 16);
  if (scene.bracket) problems.push("bracket: a tree of chances is no bracket");
  let ends = 0;
  const walk = (node: TreeNode, path: string): Part => {
    if (node.ask) problems.push(`${path}.ask: chance-at reads every node; show what stands there`);
    const own = node.label === named;
    const kids = node.children ?? [];
    if (kids.length === 0) {
      if (own) ends++;
      return own ? part(1n, 1n) : none;
    }
    if (own && named !== "")
      problems.push(`${path}.label: a way goes on from here; only an end may have the label asked`);
    const shares = sharesOf(kids, path, problems);
    return kids.map((k, i) => of(shares[i]!, walk(k, `${path}.children[${i}]`))).reduce(add, none);
  };
  const chance = walk(scene.root, "root");
  if (ends === 0 && named !== "") problems.push(`question.of: no end has the label ${named}`);
  return chance.top === chance.bottom ? "1" : `${chance.top}/${chance.bottom}`;
}
