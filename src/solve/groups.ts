import type { GroupsScene } from "../kinds/groups.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { checkThing, sameThing, type Thing, wordOf } from "../things.ts";
import { listOf } from "../words.ts";
import { noScene, type Proof, type Solver, solved, unsolved, type Value } from "./proof.ts";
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
 * - `which-holder-fits`: the one holder that holds exactly count of each
 *   thing of fits — 0 for none of it —, whatever else it holds, by its
 *   label; none, or more than one, has no answer.
 * - `parts-to-reach`: how many more of the thing of bring the parts of all
 *   the things in sight to target, a number; a target passed already, or
 *   one the parts of of do not reach exactly, has no answer.
 * - `which-holder-most-parts`: the holder whose things have the most parts,
 *   by its label; a tie has no answer.
 * - `things-from-parts`: how many of the thing of stand behind the scene's
 *   one fence, when they and the things in sight have parts-in-all parts, a
 *   number; none, or parts that no whole number of them makes, has no answer.
 * - `heads-and-legs`: of the two things whose parts the givens name, all
 *   behind the scene's one fence and some of each, how many are of, when
 *   they have heads heads and parts-in-all parts in all, a number.
 * - `total-in-groups`: how many things there are in groups groups, each
 *   holding as many of the selection as its one holder shows, a number up to
 *   100; the holder is in, left out when the scene has one group.
 * - `in-each`: how many things of the selection each of `into` groups gets when all
 *   of them are shared equally, a number; things left over have no answer.
 * - `how-many-groups`: how many groups of size the things of the selection
 *   make, a number: with round "up" a last group not full counts, as the
 *   boxes needed for all; with "down" only full groups count; left out,
 *   things left over have no answer.
 * - `double`, `half`, `quarter`: twice, half or a quarter of the things of
 *   the selection, a number; a double above 100, or a count that two or four
 *   does not share equally, has no answer.
 * - `even-out`: the fewest things of the selection that move from holder to
 *   holder so that every holder holds the same, a number: what the holders
 *   above the share hold above it; every group needs a label, and a total
 *   that does not share equally, or holders that hold the same already, have
 *   no answer.
 *
 * The questions of parts read the parts of each thing from the givens, one
 * entry for each thing they count. A fence hides what stands behind it, so
 * only things-from-parts and heads-and-legs take a scene with one; every
 * question of parts but how-many-parts takes no moves.
 */
export type GroupsQuestion =
  | ({ ask: "how-many" | "how-many-kinds" | "how-many-parts" } & Selection)
  | { ask: "difference"; a: Selection; b: Selection }
  | { ask: "which-holder-most" | "which-holder-fewest"; of?: Things; not?: Things }
  | { ask: "which-holder-holds"; count: number; of?: Things; not?: Things }
  | { ask: "which-thing-most" | "which-thing-fewest"; in?: HolderRef }
  | { ask: "to-equal"; a: HolderRef; b: HolderRef; of?: Things; not?: Things }
  | ({ ask: "to-reach"; target: number } & Selection)
  | { ask: "which-holder-fits"; fits: { of: Thing; count: number }[] }
  | { ask: "parts-to-reach"; of: Thing; target: number }
  | { ask: "which-holder-most-parts" }
  | { ask: "things-from-parts"; of: Thing; "parts-in-all": number }
  | { ask: "heads-and-legs"; of: Thing; heads: number; "parts-in-all": number }
  | ({ ask: "total-in-groups"; groups: number } & Selection)
  | ({ ask: "in-each"; into: number } & Selection)
  | ({ ask: "how-many-groups"; size: number; round?: "up" | "down" } & Selection)
  | ({ ask: "double" | "half" | "quarter" } & Selection)
  | { ask: "even-out"; of?: Things; not?: Things };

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
  "which-holder-fits": ["fits"],
  "parts-to-reach": ["of", "target"],
  "which-holder-most-parts": [],
  "things-from-parts": ["of", "parts-in-all"],
  "heads-and-legs": ["of", "heads", "parts-in-all"],
  "total-in-groups": ["in", "groups", "of", "not"],
  "in-each": ["into", "of", "not", "in"],
  "how-many-groups": ["size", "round", "of", "not", "in"],
  double: ["of", "not", "in"],
  half: ["of", "not", "in"],
  quarter: ["of", "not", "in"],
  "even-out": ["of", "not"],
} as const;

type Ask = keyof typeof members;

/** The asks that read how many parts each thing has, and those of them that read a fence. */
const partAsks: readonly Ask[] = [
  "how-many-parts",
  "parts-to-reach",
  "which-holder-most-parts",
  "things-from-parts",
  "heads-and-legs",
];
const fenceAsks: readonly Ask[] = ["things-from-parts", "heads-and-legs"];
/** The asks that share or gather the things of a selection, and the most a count of theirs reaches. */
const shareAsks: readonly Ask[] = [
  "total-in-groups",
  "in-each",
  "how-many-groups",
  "double",
  "half",
  "quarter",
  "even-out",
];
const mostShared = 100;
/** The most things of fits. */
const mostFits = 4;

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
  const parted = ask !== undefined && partAsks.includes(ask);
  const needs = `givens.parts: ${ask} needs how many parts each thing has`;
  if (givens === undefined) {
    if (parted) problems.push(needs);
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
  if (moves.length > 0 && parted && ask !== "how-many-parts")
    problems.push(`givens.moves: ${ask} takes no moves`);
  if (givens.parts === undefined) {
    if (parted) problems.push(needs);
  } else if (ask !== undefined && !parted)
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

function checkFits(value: unknown, problems: Problems): void {
  list(value, "question.fits", problems, 1, mostFits).forEach((f, k) => {
    const path = `question.fits[${k}]`;
    if (!isObj(f)) {
      problems.push(`${path}: must be a thing and a count, as {"of": "fruit.apple", "count": 3}`);
      return;
    }
    only(f, ["of", "count"], path, problems, "a thing of fits");
    const before = problems.length;
    checkThing(f.of, `${path}.of`, problems);
    int(f.count, `${path}.count`, problems, 0, most);
    if (problems.length > before) return;
    const earlier = (value as unknown[]).slice(0, k);
    if (earlier.some((o) => isObj(o) && sameThing(o.of as Thing, f.of as Thing)))
      problems.push(`${path}.of: is named twice`);
  });
}

/** fencesOf lists the indices of a scene's fences. */
const fencesOf = (scene: GroupsScene) =>
  scene.groups.flatMap((g, i) => (g.holder === "fence" ? [i] : []));

/** checkFences refuses a fence to a question that counts what the picture shows, and asks one of those that read it. */
function checkFences(scene: GroupsScene, ask: Ask, problems: Problems): void {
  const fences = fencesOf(scene);
  if (!fenceAsks.includes(ask)) {
    for (const i of fences)
      problems.push(
        `groups[${i}].holder: a fence hides what stands behind it, and ${ask} counts what the picture shows`,
      );
  } else if (fences.length !== 1)
    problems.push(
      `question.ask: ${ask} counts the things behind one fence, and the scene has ${fences.length === 0 ? "none" : fences.length}`,
    );
}

/** inSight totals each different thing the holders show, in order of first place. */
function inSight(state: State): Holding[] {
  const out: Holding[] = [];
  for (const h of state.held.flat()) {
    if (h.count === 0) continue;
    const one = out.find((o) => sameThing(o.thing, h.thing));
    if (one) one.count += h.count;
    else out.push({ ...h });
  }
  return out;
}

/**
 * checkPartsAsk checks the question of parts that takes no selection: the things the givens
 * must give the parts of are those in sight and the thing the question names, every one of them
 * and no other.
 */
function checkPartsAsk(
  scene: GroupsScene,
  state: State,
  q: Obj,
  ask: Ask,
  parts: Parts,
  problems: Problems,
): void {
  const seen = inSight(state).map((h) => h.thing);
  const of = q.of as Thing | undefined;
  if (ask === "things-from-parts" && seen.some((t) => sameThing(t, of!)))
    problems.push(
      `question.of: ${wordOf(of!, 2)} stand in sight, and things-from-parts counts those behind the fence`,
    );
  if (ask === "heads-and-legs") {
    const shown = scene.groups.findIndex((g) => g.items.length > 0);
    if (shown >= 0)
      problems.push(
        `groups[${shown}].items: heads-and-legs counts only the things behind the fence, and none stand in sight`,
      );
    if (parts.length !== 2)
      problems.push(
        "givens.parts: heads-and-legs needs the parts of two things, those behind the fence",
      );
    else if (parts[0]!.count === parts[1]!.count)
      problems.push(
        "givens.parts: the two things have as many parts each, so their parts cannot tell them apart",
      );
    if (!parts.some((p) => sameThing(p.thing, of!)))
      problems.push(`question.of: givens.parts names no ${wordOf(of!, 2)}`);
    if (problems.length > 0) return;
  }
  const needed = ask === "heads-and-legs" || of === undefined ? [...seen] : [...seen, of];
  const named = ask === "heads-and-legs" ? parts.map((p) => p.thing) : needed;
  parts.forEach((p, k) => {
    const path = `givens.parts[${k}].thing`;
    if (parts.findIndex((o) => sameThing(o.thing, p.thing)) < k)
      problems.push(`${path}: the parts of ${wordOf(p.thing, 2)} are given already`);
    else if (!named.some((t) => sameThing(t, p.thing)))
      problems.push(`${path}: neither the scene nor the question has ${wordOf(p.thing, 2)}`);
  });
  for (const t of needed.filter((t, i) => needed.findIndex((o) => sameThing(o, t)) === i))
    if (!parts.some((p) => sameThing(p.thing, t)))
      problems.push(`givens.parts: does not say how many parts ${wordOf(t, 2)} have`);
}

/** partsOf is how many parts the holdings have in all, by the parts the givens name. */
const partsOf = (holdings: readonly Holding[], parts: Parts) =>
  holdings.reduce((sum, h) => sum + h.count * partOf(parts, h.thing), 0);
const partOf = (parts: Parts, thing: Thing) => parts.find((p) => sameThing(p.thing, thing))!.count;

/** checkShare checks the numbers of a question that shares or gathers, and the count it shares. */
function checkShare(scene: GroupsScene, state: State, q: Obj, ask: Ask, problems: Problems): void {
  const before = problems.length;
  if (ask === "total-in-groups") {
    int(q.groups, "question.groups", problems, 2, 10);
    if (q.in === undefined && scene.groups.length > 1)
      problems.push("question.in: total-in-groups reads one holder; name it");
  }
  if (ask === "in-each") int(q.into, "question.into", problems, 2, 10);
  if (ask === "how-many-groups") {
    int(q.size, "question.size", problems, 2, 10);
    if (q.round !== undefined) oneOf(q.round, ["up", "down"], "question.round", problems);
  }
  if (ask === "even-out") {
    if (scene.groups.length > 4) problems.push("question.ask: even-out reads two to four groups");
    namedGroups(labelsOf(scene), ask, problems);
  }
  if (problems.length > before) return;
  const sel = { of: q.of as Things | undefined, not: q.not as Things | undefined };
  if (ask === "even-out") {
    const counts = scene.groups.map((_, i) => select(scene, state, { ...sel, in: i }).count);
    const total = counts.reduce((a, b) => a + b, 0);
    if (total % counts.length !== 0)
      problems.push(
        `question.ask: ${total} things do not share equally among ${counts.length} groups`,
      );
    else if (counts.every((c) => c === counts[0]))
      problems.push("question.ask: every group holds the same already");
    return;
  }
  const count = select(scene, state, { ...sel, in: q.in as HolderRef | undefined }).count;
  const by = { "in-each": q.into, "how-many-groups": q.size, half: 2, quarter: 4 }[
    ask as "in-each" | "how-many-groups" | "half" | "quarter"
  ] as number | undefined;
  if (ask === "total-in-groups" && count * (q.groups as number) > mostShared)
    problems.push(`question.groups: ${q.groups} groups of ${count} make more than ${mostShared}`);
  if (ask === "double" && 2 * count > mostShared)
    problems.push(`question.ask: the double of ${count} is more than ${mostShared}`);
  if (by !== undefined && count % by !== 0 && !(ask === "how-many-groups" && q.round !== undefined))
    problems.push(
      `question.ask: ${count} things do not share equally by ${by}; some are left over`,
    );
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
    case "which-holder-fits":
      checkFits(q.fits, problems);
      break;
    case "parts-to-reach":
    case "things-from-parts":
    case "heads-and-legs":
      checkThing(q.of, "question.of", problems);
      break;
    case "which-holder-most-parts":
      break;
    default:
      checkSelection(q, "question", scene, problems);
  }
  if (ask === "parts-to-reach") int(q.target, "question.target", problems, 1, mostParts);
  if (ask === "things-from-parts" || ask === "heads-and-legs")
    int(q["parts-in-all"], "question.parts-in-all", problems, 1, mostParts);
  if (ask === "heads-and-legs") int(q.heads, "question.heads", problems, 2, most);
  if (ask === "to-reach") int(q.target, "question.target", problems, 1, 100);
  if (ask === "which-holder-holds") int(q.count, "question.count", problems, 0, most);
  if (
    scene &&
    (ask === "which-holder-most" ||
      ask === "which-holder-fewest" ||
      ask === "which-holder-holds" ||
      ask === "which-holder-fits" ||
      ask === "which-holder-most-parts")
  )
    namedGroups(labels, ask, problems);
  if (!scene) {
    sceneless(ask, "a scene of groups", problems);
    return problems;
  }
  checkFences(scene, ask, problems);
  const state = stateOf(scene, moves, problems);
  if (problems.length > 0) return problems;
  if (partAsks.includes(ask) && ask !== "how-many-parts") {
    checkPartsAsk(scene, state, q, ask, (givens as GroupsGivens).parts!, problems);
    return problems;
  }
  if (ask === "which-thing-most" || ask === "which-thing-fewest")
    if (thingsIn(scene, state, q as Selection).length < 2)
      problems.push(`question.ask: ${ask} needs two different things or more in the selection`);
  if (shareAsks.includes(ask)) checkShare(scene, state, q, ask, problems);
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
    case "which-holder-fits":
    case "which-holder-most-parts": {
      const all = scene.groups.map((_, i) => select(scene, state, { in: i }));
      const reads = both(...all.map((c, i) => [...c.reads, `groups[${i}].label`]));
      const labels = labelsOf(scene) as string[];
      if (question.ask === "which-holder-fits") {
        const fits = question.fits;
        const at = labels.filter((_, i) =>
          fits.every(
            (f) =>
              all[i]!.things.filter((h) => sameThing(h.thing, f.of)).reduce(
                (sum, h) => sum + h.count,
                0,
              ) === f.count,
          ),
        );
        if (at.length === 1) return solved({ text: at[0]! }, reads);
        if (at.length === 0) return unsolved("no group holds exactly what fits says", reads);
        return unsolved(`${listOf(at)} each hold what fits says`, reads);
      }
      const values = all.map((c) => partsOf(c.things, givens!.parts!));
      const best = Math.max(...values);
      const at = labels.filter((_, i) => values[i] === best);
      if (at.length === 1) return solved({ text: at[0]! }, reads);
      return unsolved(`${listOf(at)} have ${best} parts each, a tie`, reads);
    }
    case "parts-to-reach": {
      const { things, reads } = select(scene, state, {});
      const parts = givens!.parts!;
      const have = partsOf(things, parts);
      const each = partOf(parts, question.of);
      if (have > question.target)
        return unsolved(
          `the things in sight have ${have} parts, more than ${question.target} already`,
          reads,
        );
      if ((question.target - have) % each !== 0)
        return unsolved(
          `${question.target - have} more parts are no whole number of ${wordOf(question.of, 2)}, ${each} parts each`,
          reads,
        );
      return solved({ number: (question.target - have) / each }, reads);
    }
    case "things-from-parts": {
      const { things, reads } = select(scene, state, {});
      const parts = givens!.parts!;
      const left = question["parts-in-all"] - partsOf(things, parts);
      const each = partOf(parts, question.of);
      const fence = [...reads, `groups[${fencesOf(scene)[0]!}].holder`];
      if (left <= 0)
        return unsolved(
          `the things in sight have ${question["parts-in-all"] - left} parts, leaving none behind the fence`,
          fence,
        );
      if (left % each !== 0)
        return unsolved(
          `${left} parts are no whole number of ${wordOf(question.of, 2)}, ${each} parts each`,
          fence,
        );
      return solved({ number: left / each }, fence);
    }
    case "heads-and-legs": {
      const parts = givens!.parts!;
      const mine = partOf(parts, question.of);
      const other = parts.find((p) => !sameThing(p.thing, question.of))!.count;
      const reads = [`groups[${fencesOf(scene)[0]!}].holder`];
      const ways: Value[] = [];
      for (let n = 1; n < question.heads; n++)
        if (n * mine + (question.heads - n) * other === question["parts-in-all"])
          ways.push({ number: n });
      if (ways.length === 1) return solved(ways[0]!, reads);
      return unsolved(
        `no ${question.heads} things, some of each, have ${question["parts-in-all"]} parts`,
        reads,
      );
    }
    case "total-in-groups":
    case "in-each":
    case "how-many-groups":
    case "double":
    case "half":
    case "quarter": {
      const { count, reads } = select(scene, state, question);
      const by =
        question.ask === "total-in-groups"
          ? count * question.groups
          : question.ask === "in-each"
            ? count / question.into
            : question.ask === "how-many-groups"
              ? (question.round === "down" ? Math.floor : Math.ceil)(count / question.size)
              : { double: 2 * count, half: count / 2, quarter: count / 4 }[question.ask];
      return solved({ number: by }, reads);
    }
    case "even-out": {
      const sel = { of: question.of, not: question.not };
      const all = scene.groups.map((_, i) => select(scene, state, { ...sel, in: i }));
      const reads = both(...all.map((c, i) => [...c.reads, `groups[${i}].label`]));
      const share = all.reduce((sum, c) => sum + c.count, 0) / all.length;
      const moved = all.reduce((sum, c) => sum + Math.max(0, c.count - share), 0);
      return solved({ number: moved }, reads);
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
