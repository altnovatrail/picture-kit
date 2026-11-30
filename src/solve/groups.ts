import type { GroupsScene } from "../kinds/groups.ts";
import { int, isObj, type Obj, only, type Problems } from "../read.ts";
import { checkThing, sameThing, type Thing, wordOf } from "../things.ts";
import { noScene, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, namedGroups, noGivens, refOf } from "./question.ts";

/** A holder of a scene of groups, by its index in groups or by its label. */
export type HolderRef = number | string;

/** A selection of the things of a scene: of one thing, or of all; in one holder, or in all. */
export type Selection = { of?: Thing | undefined; in?: HolderRef | undefined };

/**
 * The questions about a scene of groups, every one answered by counting
 * what the picture shows; the scene decides each, so none is undecided.
 *
 * - `how-many`: how many things of the selection — of a thing, in a holder,
 *   or in all —, a number.
 * - `difference`: by how many one selection outnumbers the other, as "how
 *   many more pears than apples" or "on tree A than on tree B", a number.
 * - `which-holder-most`, `which-holder-fewest`: the holder with the most or
 *   the fewest things (of one thing, if of names it), named by its label as a
 *   text; every group needs a label. A tie has no answer.
 * - `which-thing-most`, `which-thing-fewest`: the thing there are most or
 *   fewest of, in a holder or in all, a thing. A tie has no answer.
 * - `to-equal`: how many things (of one thing, if of names it) to move from
 *   the fuller of two holders to the other for them to hold the same, a
 *   number; an odd difference has no answer.
 * - `to-reach`: how many more things the selection needs to hold target, a
 *   number; a selection past target has no answer.
 *
 * It takes no givens.
 */
export type GroupsQuestion =
  | { ask: "how-many"; of?: Thing; in?: HolderRef }
  | { ask: "difference"; a: Selection; b: Selection }
  | { ask: "which-holder-most" | "which-holder-fewest"; of?: Thing }
  | { ask: "which-thing-most" | "which-thing-fewest"; in?: HolderRef }
  | { ask: "to-equal"; a: HolderRef; b: HolderRef; of?: Thing }
  | { ask: "to-reach"; target: number; of?: Thing; in?: HolderRef };

const members = {
  "how-many": ["of", "in"],
  difference: ["a", "b"],
  "which-holder-most": ["of"],
  "which-holder-fewest": ["of"],
  "which-thing-most": ["in"],
  "which-thing-fewest": ["in"],
  "to-equal": ["a", "b", "of"],
  "to-reach": ["target", "of", "in"],
} as const;

const labelsOf = (scene: GroupsScene) => scene.groups.map((g) => g.label);

function checkSelection(
  sel: Obj,
  path: string,
  scene: GroupsScene | undefined,
  problems: Problems,
): void {
  if (sel.of !== undefined) {
    const before = problems.length;
    checkThing(sel.of, `${path}.of`, problems);
    const of = sel.of as Thing;
    if (problems.length === before && scene)
      if (!scene.groups.some((g) => g.items.some((item) => sameThing(item.thing, of))))
        problems.push(`${path}.of: no group holds ${wordOf(of, 2)}`);
  }
  if (sel.in !== undefined && scene)
    refOf(sel.in, labelsOf(scene), "groups", `${path}.in`, problems);
}

function indexOf(scene: GroupsScene, ref: HolderRef): number {
  return typeof ref === "number" ? ref : labelsOf(scene).indexOf(ref);
}

/** itemsOf lists the items of a selection, each with its path in the scene. */
function itemsOf(
  scene: GroupsScene,
  sel: Selection,
): { thing: Thing; count: number; path: string }[] {
  const at = sel.in === undefined ? undefined : indexOf(scene, sel.in);
  return scene.groups.flatMap((g, i) =>
    at !== undefined && i !== at
      ? []
      : g.items.flatMap((item, j) =>
          sel.of !== undefined && !sameThing(item.thing, sel.of)
            ? []
            : [{ ...item, path: `groups[${i}].items[${j}]` }],
        ),
  );
}

/** select counts the things of a selection, and names every item it counted. */
function select(scene: GroupsScene, sel: Selection): { count: number; reads: string[] } {
  const items = itemsOf(scene, sel);
  return { count: items.reduce((sum, i) => sum + i.count, 0), reads: items.map((i) => i.path) };
}

/** thingsIn totals each different thing of a selection, in order of first place. */
function thingsIn(scene: GroupsScene, sel: Selection): { thing: Thing; count: number }[] {
  const out: { thing: Thing; count: number }[] = [];
  for (const item of itemsOf(scene, sel)) {
    const one = out.find((o) => sameThing(o.thing, item.thing));
    if (one) one.count += item.count;
    else out.push({ thing: item.thing, count: item.count });
  }
  return out;
}

const both = (a: string[], b: string[]) => [...new Set([...a, ...b])];

function check(question: unknown, givens: unknown, scene: GroupsScene | undefined): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  const labels = scene ? labelsOf(scene) : [];
  switch (ask) {
    case "how-many":
    case "which-holder-most":
    case "which-holder-fewest":
    case "which-thing-most":
    case "which-thing-fewest":
    case "to-reach":
      checkSelection(q, "question", scene, problems);
      break;
    case "difference":
      for (const side of ["a", "b"] as const) {
        const sel = q[side];
        if (!isObj(sel)) {
          problems.push(
            `question.${side}: must be a selection, as {"of": "fruit.apple", "in": "A"}`,
          );
          continue;
        }
        only(sel, ["of", "in"], `question.${side}`, problems, "a selection");
        checkSelection(sel, `question.${side}`, scene, problems);
      }
      if (JSON.stringify(q.a) === JSON.stringify(q.b))
        problems.push("question.b: is the same selection as question.a");
      break;
    case "to-equal": {
      checkSelection(q, "question", scene, problems);
      if (!scene) break;
      const a = refOf(q.a, labels, "groups", "question.a", problems);
      const b = refOf(q.b, labels, "groups", "question.b", problems);
      if (a !== undefined && a === b) problems.push("question.b: is the same group as question.a");
      break;
    }
  }
  if (ask === "to-reach") int(q.target, "question.target", problems, 1, 100);
  if (scene && (ask === "which-holder-most" || ask === "which-holder-fewest"))
    namedGroups(labels, ask, problems);
  if (
    scene &&
    problems.length === 0 &&
    (ask === "which-thing-most" || ask === "which-thing-fewest")
  )
    if (thingsIn(scene, q as Selection).length < 2)
      problems.push(`question.ask: ${ask} needs two different things or more in the selection`);
  return problems;
}

function solve(scene: GroupsScene | undefined, question: GroupsQuestion): Proof {
  if (!scene) return noScene;
  switch (question.ask) {
    case "how-many": {
      const { count, reads } = select(scene, question);
      return solved({ number: count }, reads);
    }
    case "difference": {
      const a = select(scene, question.a);
      const b = select(scene, question.b);
      return solved({ number: Math.abs(a.count - b.count) }, both(a.reads, b.reads));
    }
    case "which-holder-most":
    case "which-holder-fewest": {
      const counts = scene.groups.map((_, i) => select(scene, { of: question.of, in: i }));
      const reads = counts.flatMap((c, i) => [...c.reads, `groups[${i}].label`]);
      const values = counts.map((c) => c.count);
      const best = question.ask === "which-holder-most" ? Math.max(...values) : Math.min(...values);
      const at = scene.groups.filter((_, i) => values[i] === best).map((g) => g.label!);
      if (at.length === 1) return solved({ text: at[0]! }, reads);
      return unsolved(`${at.join(" and ")} hold ${best} each, a tie`, reads);
    }
    case "which-thing-most":
    case "which-thing-fewest": {
      const totals = thingsIn(scene, question);
      const reads = select(scene, { in: question.in }).reads;
      const values = totals.map((t) => t.count);
      const best = question.ask === "which-thing-most" ? Math.max(...values) : Math.min(...values);
      const at = totals.filter((t) => t.count === best);
      if (at.length === 1) return solved({ thing: at[0]!.thing }, reads);
      return unsolved(
        `${at.map((t) => wordOf(t.thing, 2)).join(" and ")} are ${best} each, a tie`,
        reads,
      );
    }
    case "to-equal": {
      const a = select(scene, { of: question.of, in: question.a });
      const b = select(scene, { of: question.of, in: question.b });
      const reads = both(a.reads, b.reads);
      const d = Math.abs(a.count - b.count);
      if (d % 2 === 1)
        return unsolved(
          `the two hold ${a.count} and ${b.count}, an odd difference no move evens`,
          reads,
        );
      return solved({ number: d / 2 }, reads);
    }
    case "to-reach": {
      const { count, reads } = select(scene, question);
      if (count > question.target)
        return unsolved(
          `the selection holds ${count}, more than ${question.target} already`,
          reads,
        );
      return solved({ number: question.target - count }, reads);
    }
  }
}

/** The facts of a scene of groups are its items, each a thing and its count. */
function facts(scene: GroupsScene): string[] {
  return scene.groups.flatMap((g, i) => g.items.map((_, j) => `groups[${i}].items[${j}]`));
}

/** groupsSolver counts the things of a scene of groups: the questions of GroupsQuestion. */
export const groupsSolver: Solver<GroupsScene, GroupsQuestion, Record<string, never>> = {
  name: "groups",
  kinds: ["groups"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
