import type { GroupsScene } from "../kinds/groups.ts";
import { int, isObj, list, type Obj, only, type Problems } from "../read.ts";
import { checkThing, sameThing, type Thing, wordOf } from "../things.ts";
import { listOf } from "../words.ts";
import { noScene, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, namedGroups, refOf, sceneless } from "./question.ts";

/** A holder of a scene of groups, by its index in groups or by its label. */
export type HolderRef = number | string;

/** Things a question names: one thing, or several that its word takes together, as "balls". */
export type Things = Thing | Thing[];

/**
 * A selection of the things of a scene: of some things, of, or of all but
 * some, not; in one holder, or in all. Whatever it counts, it reads every
 * item of its holders: a thing it passes over is one the learner tells apart
 * from the things counted, so a picture may show it.
 */
export type Selection = {
  of?: Things | undefined;
  not?: Things | undefined;
  in?: HolderRef | undefined;
};

/**
 * A move the statement tells: count things go from one holder to another
 * before the question is asked — of the thing named, or of the one thing the
 * holder holds. The picture shows the holders before every move.
 */
export type Move = { from: HolderRef; to: HolderRef; count: number; thing?: Thing };

/** How many parts each thing has, as the statement says: legs, wheels, the two cherries of a pair. */
export type Parts = { thing: Thing; count: number }[];

/** The givens of a question about groups: the moves the statement tells, and the parts of things. */
export type GroupsGivens = { moves?: Move[]; parts?: Parts };

/**
 * The questions about a scene of groups, every one answered by counting
 * what the picture shows, after the moves of the givens, if any.
 *
 * - `how-many`: how many things of the selection, a number.
 * - `how-many-kinds`: how many different things the selection holds, a number.
 * - `how-many-parts`: how many parts the things of the selection have in
 *   all, a number; the parts of the givens say how many each thing has, and
 *   name every thing of the selection.
 * - `difference`: by how many one selection outnumbers the other, as "how
 *   many more pears than apples" or "on tree A than on tree B", a number.
 * - `which-holder-most`, `which-holder-fewest`: the holder with the most or
 *   the fewest things of the selection, named by its label as a text; every
 *   group needs a label. A tie has no answer.
 * - `which-holder-holds`: the one holder with exactly count things of the
 *   selection, by its label; none, or more than one, has no answer.
 * - `which-thing-most`, `which-thing-fewest`: the thing there are most or
 *   fewest of, in a holder or in all, a thing. A tie has no answer.
 * - `to-equal`: how many things of the selection to move from the fuller of
 *   two holders to the other for them to hold the same, a number; an odd
 *   difference has no answer.
 * - `to-reach`: how many more things the selection needs to hold target, a
 *   number; a selection past target has no answer.
 */
export type GroupsQuestion =
  | ({ ask: "how-many" | "how-many-kinds" | "how-many-parts" } & Selection)
  | { ask: "difference"; a: Selection; b: Selection }
  | { ask: "which-holder-most" | "which-holder-fewest"; of?: Things; not?: Things }
  | { ask: "which-holder-holds"; count: number; of?: Things; not?: Things }
  | { ask: "which-thing-most" | "which-thing-fewest"; in?: HolderRef }
  | { ask: "to-equal"; a: HolderRef; b: HolderRef; of?: Things; not?: Things }
  | ({ ask: "to-reach"; target: number } & Selection);

const members = {
  "how-many": ["of", "not", "in"],
  difference: ["a", "b"],
  "which-holder-most": ["of", "not"],
  "which-holder-fewest": ["of", "not"],
  "which-thing-most": ["in"],
  "which-thing-fewest": ["in"],
  "to-equal": ["a", "b", "of", "not"],
  "to-reach": ["target", "of", "not", "in"],
  "how-many-kinds": ["of", "not", "in"],
  "how-many-parts": ["of", "not", "in"],
  "which-holder-holds": ["count", "of", "not"],
} as const;

type Ask = keyof typeof members;

/** The most things a group holds, as the kind allows; the most moves; the most parts of a thing. */
const most = 24;
const mostMoves = 6;
const mostParts = 100;

const labelsOf = (scene: GroupsScene) => scene.groups.map((g) => g.label);

/** A holding is what a holder holds of one thing, after the moves, with the items it came from. */
type Holding = { thing: Thing; count: number; paths: string[] };

/** A state is what each holder holds after the moves, and the items of the holders they touched. */
type State = { held: Holding[][]; moved: string[] };

const asList = (things: Things): Thing[] => (Array.isArray(things) ? things : [things]);
const both = (...lists: string[][]) => [...new Set(lists.flat())];

function indexOf(scene: GroupsScene, ref: HolderRef): number {
  return typeof ref === "number" ? ref : labelsOf(scene).indexOf(ref);
}

/**
 * stateOf makes the moves of the givens one after another, and records in
 * problems a move the holders cannot make at its turn.
 */
function stateOf(scene: GroupsScene, moves: readonly unknown[], problems: Problems): State {
  const held = scene.groups.map((g, i) =>
    g.items.map((item, j) => ({
      thing: item.thing,
      count: item.count,
      paths: [`groups[${i}].items[${j}]`],
    })),
  );
  const moved = new Set<string>();
  const labels = labelsOf(scene);
  moves.forEach((m, k) => {
    if (!isObj(m)) return;
    const path = `givens.moves[${k}]`;
    const before = problems.length;
    const from = refOf(m.from, labels, "groups", `${path}.from`, problems);
    const to = refOf(m.to, labels, "groups", `${path}.to`, problems);
    if (from !== undefined && from === to)
      problems.push(`${path}.to: is the same group as ${path}.from`);
    const count = int(m.count, `${path}.count`, problems, 1, most);
    if (m.thing !== undefined) checkThing(m.thing, `${path}.thing`, problems);
    if (problems.length > before || from === undefined || to === undefined) return;
    const source = held[from]!.filter((h) => h.count > 0);
    const kinds = source.filter(
      (h, i) => source.findIndex((o) => sameThing(o.thing, h.thing)) === i,
    );
    const thing = (m.thing as Thing | undefined) ?? (kinds.length === 1 ? kinds[0]!.thing : null);
    if (thing === null) {
      problems.push(
        `${path}.thing: groups[${from}] holds ${kinds.length === 0 ? "nothing" : "more than one thing"} at this move; name the thing that moves`,
      );
      return;
    }
    const mine = source.filter((h) => sameThing(h.thing, thing));
    const there = mine.reduce((sum, h) => sum + h.count, 0);
    if (there < count) {
      problems.push(
        `${path}.count: groups[${from}] holds ${there} ${wordOf(thing, there)} at this move, fewer than ${count}`,
      );
      return;
    }
    for (const h of [...held[from]!, ...held[to]!]) for (const p of h.paths) moved.add(p);
    let left = count;
    const paths: string[] = [];
    for (const h of mine) {
      const take = Math.min(left, h.count);
      h.count -= take;
      left -= take;
      paths.push(...h.paths);
    }
    const into = held[to]!.find((h) => sameThing(h.thing, thing));
    if (into) {
      into.count += count;
      into.paths = both(into.paths, paths);
    } else held[to]!.push({ thing, count, paths });
  });
  return { held, moved: [...moved] };
}

/** counts tells whether a selection counts a thing. */
function counts(sel: Selection, thing: Thing): boolean {
  if (sel.of !== undefined && !asList(sel.of).some((t) => sameThing(t, thing))) return false;
  return !(sel.not !== undefined && asList(sel.not).some((t) => sameThing(t, thing)));
}

/**
 * select counts the things of a selection. It reads every item of the
 * selection's holders, counted or passed over, and every item of a holder
 * a move touched.
 */
function select(
  scene: GroupsScene,
  state: State,
  sel: Selection,
): { count: number; things: Holding[]; reads: string[] } {
  const at = sel.in === undefined ? undefined : indexOf(scene, sel.in);
  const all = state.held.flatMap((hs, i) => (at !== undefined && i !== at ? [] : hs));
  const things = all.filter((h) => h.count > 0 && counts(sel, h.thing));
  return {
    count: things.reduce((sum, h) => sum + h.count, 0),
    things,
    reads: both(
      all.flatMap((h) => h.paths),
      state.moved,
    ),
  };
}

/** thingsIn totals each different thing of a selection, in order of first place. */
function thingsIn(scene: GroupsScene, state: State, sel: Selection): Holding[] {
  const out: Holding[] = [];
  for (const h of select(scene, state, sel).things) {
    const one = out.find((o) => sameThing(o.thing, h.thing));
    if (one) one.count += h.count;
    else out.push({ ...h });
  }
  return out;
}

function checkThings(
  value: unknown,
  path: string,
  scene: GroupsScene | undefined,
  problems: Problems,
): void {
  const many = Array.isArray(value);
  const things = many ? list(value, path, problems, 1, 8) : [value];
  things.forEach((t, i) => {
    const at = many ? `${path}[${i}]` : path;
    const before = problems.length;
    checkThing(t, at, problems);
    if (problems.length > before) return;
    const thing = t as Thing;
    if (things.findIndex((o) => JSON.stringify(o) === JSON.stringify(thing)) < i)
      problems.push(`${at}: is named twice`);
    else if (scene && !scene.groups.some((g) => g.items.some((x) => sameThing(x.thing, thing))))
      problems.push(`${at}: no group holds ${wordOf(thing, 2)}`);
  });
}

function checkSelection(
  sel: Obj,
  path: string,
  scene: GroupsScene | undefined,
  problems: Problems,
): void {
  if (sel.of !== undefined) checkThings(sel.of, `${path}.of`, scene, problems);
  if (sel.not !== undefined) checkThings(sel.not, `${path}.not`, scene, problems);
  if (sel.of !== undefined && sel.not !== undefined)
    problems.push(`${path}.not: a selection names either the things it counts or those it leaves`);
  if (sel.in !== undefined && scene)
    refOf(sel.in, labelsOf(scene), "groups", `${path}.in`, problems);
}

/** checkGivens records what is wrong with the givens, and gives the moves they tell. */
function checkGivens(givens: unknown, ask: Ask | undefined, problems: Problems): unknown[] {
  const needs = "givens.parts: how-many-parts needs how many parts each thing has";
  if (givens === undefined) {
    if (ask === "how-many-parts") problems.push(needs);
    return [];
  }
  if (!isObj(givens)) {
    problems.push("givens: must be an object");
    return [];
  }
  only(givens, ["moves", "parts"], "givens", problems, "the givens of groups");
  const moves =
    givens.moves === undefined ? [] : list(givens.moves, "givens.moves", problems, 1, mostMoves);
  moves.forEach((m, k) => {
    const path = `givens.moves[${k}]`;
    if (isObj(m)) only(m, ["from", "to", "count", "thing"], path, problems, "a move");
    else problems.push(`${path}: must be a move, as {"from": "A", "to": "B", "count": 2}`);
  });
  if (givens.parts === undefined) {
    if (ask === "how-many-parts") problems.push(needs);
  } else if (ask !== undefined && ask !== "how-many-parts")
    problems.push(`givens.parts: ${ask} counts things, not their parts`);
  else
    list(givens.parts, "givens.parts", problems, 1, 8).forEach((p, k) => {
      const path = `givens.parts[${k}]`;
      if (!isObj(p)) {
        problems.push(
          `${path}: must be a thing and its parts, as {"thing": "animal.duck", "count": 2}`,
        );
        return;
      }
      only(p, ["thing", "count"], path, problems, "the parts of a thing");
      checkThing(p.thing, `${path}.thing`, problems);
      int(p.count, `${path}.count`, problems, 1, mostParts);
    });
  return moves;
}

/** checkParts records a thing of the selection whose parts the givens leave out, and a part not needed. */
function checkParts(things: readonly Holding[], parts: Parts, problems: Problems): void {
  parts.forEach((p, k) => {
    const path = `givens.parts[${k}].thing`;
    if (parts.findIndex((o) => sameThing(o.thing, p.thing)) < k)
      problems.push(`${path}: the parts of ${wordOf(p.thing, 2)} are given already`);
    else if (!things.some((h) => sameThing(h.thing, p.thing)))
      problems.push(`${path}: the selection holds no ${wordOf(p.thing, 2)}`);
  });
  const said = new Set<string>();
  for (const h of things) {
    const key = JSON.stringify(h.thing);
    if (said.has(key) || parts.some((p) => sameThing(p.thing, h.thing))) continue;
    said.add(key);
    problems.push(`givens.parts: does not say how many parts ${wordOf(h.thing, 2)} have`);
  }
}

function check(question: unknown, givens: unknown, scene: GroupsScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  const moves = checkGivens(givens, read?.ask, problems);
  if (!read) return problems;
  const { q, ask } = read;
  const labels = scene ? labelsOf(scene) : [];
  switch (ask) {
    case "difference":
      for (const side of ["a", "b"] as const) {
        const sel = q[side];
        if (!isObj(sel)) {
          problems.push(
            `question.${side}: must be a selection, as {"of": "fruit.apple", "in": "A"}`,
          );
          continue;
        }
        only(sel, ["of", "not", "in"], `question.${side}`, problems, "a selection");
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
    default:
      checkSelection(q, "question", scene, problems);
  }
  if (ask === "to-reach") int(q.target, "question.target", problems, 1, 100);
  if (ask === "which-holder-holds") int(q.count, "question.count", problems, 0, most);
  if (
    scene &&
    (ask === "which-holder-most" || ask === "which-holder-fewest" || ask === "which-holder-holds")
  )
    namedGroups(labels, ask, problems);
  if (!scene) {
    sceneless(ask, "a scene of groups", problems);
    return problems;
  }
  const state = stateOf(scene, moves, problems);
  if (problems.length > 0) return problems;
  if (ask === "which-thing-most" || ask === "which-thing-fewest")
    if (thingsIn(scene, state, q as Selection).length < 2)
      problems.push(`question.ask: ${ask} needs two different things or more in the selection`);
  if (ask === "how-many-parts")
    checkParts(
      select(scene, state, q as Selection).things,
      (givens as GroupsGivens).parts!,
      problems,
    );
  return problems;
}

function solve(
  scene: GroupsScene | undefined,
  question: GroupsQuestion,
  givens: GroupsGivens | undefined,
): Proof {
  if (!scene) return noScene;
  const state = stateOf(scene, givens?.moves ?? [], []);
  switch (question.ask) {
    case "how-many": {
      const { count, reads } = select(scene, state, question);
      return solved({ number: count }, reads);
    }
    case "how-many-kinds": {
      const { reads } = select(scene, state, question);
      return solved({ number: thingsIn(scene, state, question).length }, reads);
    }
    case "how-many-parts": {
      const { things, reads } = select(scene, state, question);
      const parts = givens!.parts!;
      const total = things.reduce(
        (sum, h) => sum + h.count * parts.find((p) => sameThing(p.thing, h.thing))!.count,
        0,
      );
      return solved({ number: total }, reads);
    }
    case "difference": {
      const a = select(scene, state, question.a);
      const b = select(scene, state, question.b);
      return solved({ number: Math.abs(a.count - b.count) }, both(a.reads, b.reads));
    }
    case "which-holder-most":
    case "which-holder-fewest":
    case "which-holder-holds": {
      const sel = { of: question.of, not: question.not };
      const all = scene.groups.map((_, i) => select(scene, state, { ...sel, in: i }));
      const reads = both(...all.map((c, i) => [...c.reads, `groups[${i}].label`]));
      const values = all.map((c) => c.count);
      const best =
        question.ask === "which-holder-holds"
          ? question.count
          : question.ask === "which-holder-most"
            ? Math.max(...values)
            : Math.min(...values);
      const at = scene.groups.filter((_, i) => values[i] === best).map((g) => g.label!);
      if (at.length === 1) return solved({ text: at[0]! }, reads);
      if (at.length === 0) return unsolved(`no group holds exactly ${best}`, reads);
      return unsolved(`${listOf(at)} hold ${best} each, a tie`, reads);
    }
    case "which-thing-most":
    case "which-thing-fewest": {
      const totals = thingsIn(scene, state, question);
      const reads = select(scene, state, { in: question.in }).reads;
      const values = totals.map((t) => t.count);
      const best = question.ask === "which-thing-most" ? Math.max(...values) : Math.min(...values);
      const at = totals.filter((t) => t.count === best);
      if (at.length === 1) return solved({ thing: at[0]!.thing }, reads);
      return unsolved(
        `${listOf(at.map((t) => wordOf(t.thing, 2)))} are ${best} each, a tie`,
        reads,
      );
    }
    case "to-equal": {
      const sel = { of: question.of, not: question.not };
      const a = select(scene, state, { ...sel, in: question.a });
      const b = select(scene, state, { ...sel, in: question.b });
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
      const { count, reads } = select(scene, state, question);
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
export const groupsSolver: Solver<GroupsScene, GroupsQuestion, GroupsGivens | undefined> = {
  name: "groups",
  kinds: ["groups"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
