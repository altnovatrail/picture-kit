// The questions of enumerate that count rows and sharings by what is left, never by a list:
// how-many-rows, how-many-shares and ways-to-lay.

import type { GroupsScene } from "../kinds/groups.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { sameThing, wordOf } from "../things.ts";
import { type AskedScene, type Asking, added } from "./enumerate-scenes.ts";
import { lineFacts } from "./gaps.ts";
import { solved, unsolved } from "./proof.ts";
import { flagOf, groupsFacts } from "./question.ts";

const waysMost = 1_000_000;

const tooMany = (ways: number, path: string, problems: Problems) => {
  if (ways > waysMost) problems.push(`${path}: more than ${waysMost} ways; give fewer`);
};

// --- rows --------------------------------------------------------------------

/**
 * A kind of things in `how-many-rows`: count, how many there are, 1 to 12, left out where a scene
 * shows them; different, true when no two of the kind look alike; apart, 1 to 3: between any two of
 * the kind stand at least so many things of the other kinds.
 */
export type RowKind = { count?: number; different?: boolean; apart?: number };

/**
 * The givens of `how-many-rows`: kinds, one to five of RowKind, 2 to 14 things in all, and, where it
 * is told, first and last, the number of the kind, from 1, that stands at that end. Beside a scene,
 * kinds may be left out, or tells a RowKind for each of its groups, `{}` for one with nothing to tell.
 * Or, in the place of these, length, how many places the row has, 2 to 20, and runs, two to four
 * colours, for each the most things of it that may stand side by side, 1 to length.
 */
export type HowManyRowsGivens = {
  kinds?: RowKind[];
  first?: number;
  last?: number;
  length?: number;
  runs?: number[];
};

/**
 * `how-many-rows`: in how many different ways things of several kinds stand in one row, every thing
 * used, a number; those of a kind look alike unless it is told different. 3 and 2 stand in 10 rows; 4
 * and 3 with last 1 in 20. With givens.length and givens.runs: how many rows of so many places there
 * are in those colours, any number of each, with no more of a colour side by side than it allows: 7
 * places with runs 1 and 7 in 34. It reads a scene of groups, each group one sort of thing, a kind, in
 * their order, every group, or the givens alone; runs reads no scene. It refuses apart of one thing
 * alone, two groups of the same thing and more than 1 000 000 rows, and has no answer where no row
 * fits.
 */
export type HowManyRowsQuestion = { ask: "how-many-rows" };

/** countsOf are how many things of each kind there are, drawn or told. */
const countsOf = (g: HowManyRowsGivens, scene: AskedScene | undefined): number[] =>
  scene
    ? (scene as GroupsScene).groups.map((gr) => gr.items[0]!.count)
    : g.kinds!.map((k) => k.count!);

/**
 * rowsOf counts the rows place by place, from how many of each kind are left and how soon a kind told
 * apart may stand again; the things of a kind that differ then change places among themselves.
 */
function rowsOf(g: HowManyRowsGivens, counts: readonly number[]): number {
  const apart = counts.map((_, i) => g.kinds?.[i]?.apart ?? 0);
  const all = added(counts);
  const known = new Map<string, number>();
  const walk = (left: readonly number[], waits: readonly number[], at: number): number => {
    if (at === all) return 1;
    const name = `${left} ${waits}`;
    const before = known.get(name);
    if (before !== undefined) return before;
    let ways = 0;
    left.forEach((n, i) => {
      if (n === 0 || waits[i]! > 0) return;
      if (at === 0 && g.first !== undefined && i !== g.first - 1) return;
      if (at === all - 1 && g.last !== undefined && i !== g.last - 1) return;
      ways += walk(
        left.map((m, j) => (i === j ? m - 1 : m)),
        waits.map((w, j) => (i === j ? apart[i]! : Math.max(0, w - 1))),
        at + 1,
      );
    });
    known.set(name, ways);
    return ways;
  };
  const alike = walk(
    counts,
    counts.map(() => 0),
    0,
  );
  const orders = counts.map((n, i) => {
    let ways = 1;
    for (let k = 2; k <= n; k++) if (g.kinds?.[i]?.different) ways *= k;
    return ways;
  });
  return orders.reduce((a, b) => a * b, alike);
}

/** colouredRows counts the rows of so many places by the colour at the end and how long it runs. */
function colouredRows(length: number, runs: readonly number[]): number {
  let ends = runs.map((most) => Array.from({ length: most }, (_, i) => Number(i === 0)));
  for (let at = 1; at < length; at++) {
    const all = added(ends.flat());
    ends = ends.map((run) => [all - added(run), ...run.slice(0, -1)]);
  }
  return added(ends.flat());
}

function checkKinds(g: Obj, scene: GroupsScene | undefined, problems: Problems): void {
  const before = problems.length;
  const counts: number[] = [];
  scene?.groups.forEach((gr, i) => {
    const [item] = gr.items;
    if (gr.holder === "fence" || !item || gr.items.length > 1) {
      problems.push(`groups[${i}]: how-many-rows reads a group of one sort of thing, a kind`);
      return;
    }
    const same = scene.groups.findIndex(
      (o) => o.items[0] && sameThing(o.items[0].thing, item.thing),
    );
    if (same < i) problems.push(`groups[${i}]: shows ${wordOf(item.thing, 2)} as groups[${same}]`);
    if (item.count > 12) problems.push(`groups[${i}].items[0].count: must be from 1 to 12`);
    counts.push(item.count);
  });
  const groups = scene?.groups.length;
  if (!scene || g.kinds !== undefined)
    list(g.kinds, "givens.kinds", problems, groups ?? 1, groups ?? 5).forEach((k, i) => {
      const path = `givens.kinds[${i}]`;
      if (!isObj(k)) {
        problems.push(`${path}: must be a kind, as {"count": 4}`);
        return;
      }
      only(k, ["count", "different", "apart"], path, problems, "a kind");
      if (!scene) counts.push(int(k.count, `${path}.count`, problems, 1, 12));
      else if (k.count !== undefined) problems.push(`${path}.count: the scene draws the things`);
      flagOf(k.different, `${path}.different`, problems);
      if (k.apart === undefined) return;
      int(k.apart, `${path}.apart`, problems, 1, 3);
      if (counts[i] === 1) problems.push(`${path}.apart: one thing alone is apart from none`);
    });
  for (const m of ["first", "last"])
    if (g[m] !== undefined) int(g[m], `givens.${m}`, problems, 1, Math.max(1, counts.length));
  const all = added(counts);
  if (problems.length > before) return;
  if (all < 2 || all > 14)
    problems.push(`${scene ? "groups" : "givens.kinds"}: ${all} in all; a row has 2 to 14 things`);
  else tooMany(rowsOf(g as HowManyRowsGivens, counts), "question.ask", problems);
}

export const howManyRows: Asking<HowManyRowsQuestion, HowManyRowsGivens> = {
  members: [],
  takes: ["kinds", "first", "last", "length", "runs"],
  reads: ["groups"],
  check(_q, g, scene, problems) {
    if (g.runs === undefined && g.length === undefined) {
      checkKinds(g, scene as GroupsScene | undefined, problems);
      return;
    }
    if (scene) problems.push("scene: how-many-rows with length and runs reads no scene");
    for (const m of ["kinds", "first", "last"])
      if (g[m] !== undefined)
        problems.push(`givens.${m}: does not go with givens.length and givens.runs`);
    const length = int(g.length, "givens.length", problems, 2, 20);
    const runs = list(g.runs, "givens.runs", problems, 2, 4).map((r, i) =>
      int(r, `givens.runs[${i}]`, problems, 1, Math.max(1, length)),
    );
    if (problems.length === 0) tooMany(colouredRows(length, runs), "givens.length", problems);
  },
  solve(_q, g, scene) {
    const reads = scene ? groupsFacts(scene as GroupsScene) : [];
    const number = g.runs ? colouredRows(g.length!, g.runs) : rowsOf(g, countsOf(g, scene));
    return number > 0 ? solved({ number }, reads) : unsolved("no row keeps what is told", reads);
  },
};

// --- shares ------------------------------------------------------------------

/**
 * The givens of `how-many-shares`: things, how many alike things are shared out, 1 to 60, or a list
 * of two or three such numbers, one for each sort; among, how many holders they go to, 2 to 6; both
 * left out where a scene shows them. Of one sort alone also what each holder gets: least, 0 when left
 * out, and most, 0 to 60, and parity, "odd" or "even".
 */
export type HowManySharesGivens = {
  things?: number | number[];
  among?: number;
  least?: number;
  most?: number;
  parity?: "odd" | "even";
};

/**
 * `how-many-shares`: in how many ways things are shared out among holders that differ, all of them
 * given away, a number; the things of a sort are alike, and a holder may get none unless the givens
 * tell a least. 8 among 3 go in 45 ways; 15 among 3, odd for each, in 28. It reads a scene of groups,
 * one group with no holder, of one to three sorts, and two to six empty holders, all of them, or the
 * givens. It refuses least, most and parity with more than one sort, and more than 1 000 000 ways, and
 * has no answer where no sharing fits.
 */
export type HowManySharesQuestion = { ask: "how-many-shares" };

const thingsMost = 60;

/** Shared is what is shared out, by sorts, among how many. */
type Shared = { sorts: number[]; among: number };

function sharedOf(g: HowManySharesGivens, scene: AskedScene | undefined): Shared {
  if (!scene) return { sorts: [g.things!].flat(), among: g.among! };
  const { groups } = scene as GroupsScene;
  const sorts = groups.flatMap((gr) => gr.items.map((item) => item.count));
  return { sorts, among: groups.length - 1 };
}

/** sharesOf counts, holder by holder, the ways to have given so many things away. */
function sharesOf(g: HowManySharesGivens, { sorts, among }: Shared): number {
  const fits = (n: number) =>
    n >= (g.least ?? 0) &&
    n <= (g.most ?? thingsMost) &&
    (g.parity === undefined || n % 2 === (g.parity === "odd" ? 1 : 0));
  const waysOf = (things: number) => {
    let ways = Array.from({ length: things + 1 }, (_, n) => Number(n === 0));
    for (let k = 0; k < among; k++)
      ways = ways.map((_, n) => added(ways.slice(0, n + 1).filter((_w, gone) => fits(n - gone))));
    return ways[things]!;
  };
  return sorts.reduce((all, things) => all * waysOf(things), 1);
}

function checkSharedScene(g: Obj, scene: GroupsScene, problems: Problems): void {
  for (const m of ["things", "among"])
    if (g[m] !== undefined) problems.push(`givens.${m}: the scene draws it`);
  const full = scene.groups.flatMap((gr, i) => (gr.items.length > 0 ? [i] : []));
  const held = scene.groups.some((gr) => gr.items.length > 0 && (gr.holder ?? "none") !== "none");
  const fence = scene.groups.some((gr) => gr.holder === "fence");
  const among = scene.groups.length - full.length;
  if (full.length !== 1 || held || fence || among < 2 || among > 6) {
    problems.push(
      "groups: how-many-shares reads one group of things with no holder and two to six empty holders",
    );
    return;
  }
  const { items } = scene.groups[full[0]!]!;
  const path = `groups[${full[0]}].items`;
  if (items.length > 3) problems.push(`${path}: at most three sorts are shared out`);
  items.forEach((item, i) => {
    if (items.findIndex((o) => sameThing(o.thing, item.thing)) < i)
      problems.push(`${path}[${i}]: ${wordOf(item.thing)} stands in the group twice`);
    if (item.count > thingsMost)
      problems.push(`${path}[${i}].count: must be from 1 to ${thingsMost}`);
  });
}

export const howManyShares: Asking<HowManySharesQuestion, HowManySharesGivens> = {
  members: [],
  takes: ["things", "among", "least", "most", "parity"],
  reads: ["groups"],
  check(_q, g, scene, problems) {
    if (scene) checkSharedScene(g, scene as GroupsScene, problems);
    else {
      if (Array.isArray(g.things))
        list(g.things, "givens.things", problems, 2, 3).forEach((n, i) => {
          int(n, `givens.things[${i}]`, problems, 1, thingsMost);
        });
      else int(g.things, "givens.things", problems, 1, thingsMost);
      int(g.among, "givens.among", problems, 2, 6);
    }
    if (g.least !== undefined) int(g.least, "givens.least", problems, 0, thingsMost);
    if (g.most !== undefined) int(g.most, "givens.most", problems, 0, thingsMost);
    if (g.parity !== undefined) oneOf(g.parity, ["odd", "even"], "givens.parity", problems);
    if (problems.length > 0) return;
    const told = g as HowManySharesGivens;
    if ((told.most ?? thingsMost) < (told.least ?? 0))
      problems.push(`givens.most: ${told.most} is below givens.least, ${told.least}`);
    const shared = sharedOf(told, scene);
    if (shared.sorts.length > 1)
      for (const m of ["least", "most", "parity"])
        if (g[m] !== undefined)
          problems.push(`givens.${m}: tells what each gets of one sort, and there are more`);
    if (problems.length === 0) tooMany(sharesOf(told, shared), "question.ask", problems);
  },
  solve(_q, g, scene) {
    const reads = scene ? groupsFacts(scene as GroupsScene) : [];
    const number = sharesOf(g, sharedOf(g, scene));
    return number > 0
      ? solved({ number }, reads)
      : unsolved("no way to share the things out fits", reads);
  },
};

// --- strips ------------------------------------------------------------------

/** A piece of `ways-to-lay`: its length, a whole number from 1 to 40, and kinds, in how many colours it comes, 1 to 5, 1 when it is left out. */
export type LaidPiece = { length: number; kinds?: number };

/**
 * The givens of `ways-to-lay`: length, 1 to 40, how long the strip is or how many steps the stairs
 * have, left out where a scene shows the stairs; pieces, one to four of LaidPiece, each of another
 * length, as many of each as needed; never, left out or one to five different places, counted from 1
 * at the start, at which no piece may end, each below length.
 */
export type WaysToLayGivens = { length?: number; pieces?: LaidPiece[]; never?: number[] };

/**
 * `ways-to-lay`: in how many ways a strip is filled from its start to its end with pieces laid one
 * after another, or stairs are climbed in steps of those lengths, the order counted, a number, which is
 * 0 where nothing fits. 9 by pieces of 1 and 2 with no piece ending at 5 go in 15 ways. It reads a
 * scene of line, style stairs, in the place of givens.length — its steps, labels that are the steps'
 * own numbers, and marks at the foot, at the top or on a step that never names, and refuses any other
 * — or the givens alone. It refuses more than 1 000 000 ways.
 */
export type WaysToLayQuestion = { ask: "ways-to-lay" };

const lengthOf = (g: Obj | WaysToLayGivens, scene: AskedScene | undefined) =>
  scene?.kind === "line" ? scene.count! : (g.length as number);

function laysOf({ pieces, never }: WaysToLayGivens, length: number): number {
  const ways = [1];
  for (let at = 1; at <= length; at++)
    ways.push(
      never?.includes(at)
        ? 0
        : added(pieces!.map((p) => (p.length > at ? 0 : ways[at - p.length]! * (p.kinds ?? 1)))),
    );
  return ways[length]!;
}

function checkStairs(g: Obj, scene: AskedScene, problems: Problems): void {
  if (g.length !== undefined) problems.push("givens.length: the scene draws the stairs");
  if (scene.kind !== "line" || scene.style !== "stairs") {
    problems.push("style: ways-to-lay reads stairs, a line of style stairs");
    return;
  }
  scene.labels?.forEach((l, i) => {
    if (l !== "" && l !== String(i + 1))
      problems.push(`labels[${i}]: must be the step's own number, ${i + 1}, or none`);
  });
  const never = Array.isArray(g.never) ? g.never : [];
  scene.marks?.forEach((m, i) => {
    if (m.at !== 0 && m.at !== scene.count && !never.includes(m.at))
      problems.push(
        `marks[${i}]: stands on step ${m.at}, which givens.never does not name; a mark is at the foot, at the top or there`,
      );
  });
}

export const waysToLay: Asking<WaysToLayQuestion, WaysToLayGivens> = {
  members: [],
  takes: ["length", "pieces", "never"],
  reads: ["line"],
  check(_q, g, scene, problems) {
    if (scene) checkStairs(g, scene, problems);
    else int(g.length, "givens.length", problems, 1, 40);
    const lengths: number[] = [];
    list(g.pieces, "givens.pieces", problems, 1, 4).forEach((p, i) => {
      const path = `givens.pieces[${i}]`;
      if (!isObj(p)) {
        problems.push(`${path}: must be a piece, as {"length": 2}`);
        return;
      }
      only(p, ["length", "kinds"], path, problems, "a piece");
      const long = int(p.length, `${path}.length`, problems, 1, 40);
      if (lengths.includes(long))
        problems.push(`${path}.length: ${long} stands twice; kinds tells the colours of a length`);
      lengths.push(long);
      if (p.kinds !== undefined) int(p.kinds, `${path}.kinds`, problems, 1, 5);
    });
    if (problems.length > 0) return;
    const length = lengthOf(g, scene);
    if (g.never !== undefined) {
      const never = list(g.never, "givens.never", problems, 1, 5);
      never.forEach((at, i) => {
        int(at, `givens.never[${i}]`, problems, 1, length - 1);
        if (never.indexOf(at) !== i) problems.push(`givens.never[${i}]: ${at} is named twice`);
      });
    }
    if (problems.length === 0)
      tooMany(laysOf(g as WaysToLayGivens, length), "question.ask", problems);
  },
  solve: (_q, g, scene) =>
    solved(
      { number: laysOf(g, lengthOf(g, scene)) },
      scene?.kind === "line" ? lineFacts(scene) : [],
    ),
};
