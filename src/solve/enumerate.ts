import type { GroupsScene } from "../kinds/groups.ts";
import type { MapScene } from "../kinds/map.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { checkThing, sameThing, type Thing, wordOf } from "../things.ts";
import { choicesOf } from "./choice-scenes.ts";
import { permutations } from "./order.ts";
import {
  letters,
  noScene,
  type Offered,
  type Proof,
  type Solver,
  solved,
  unsolved,
} from "./proof.ts";
import { askOf, flagOf, sceneless } from "./question.ts";
import { checkTest, onShapes, passes, type SortTest } from "./sorting.ts";

/**
 * A rule of an order of things on a shelf: at and not-at put a thing at an
 * end or in a place counted from the left; next-to and not-next-to, left-of
 * and right-of, place it beside or anywhere left or right of another.
 */
export type ShelfRule =
  | { who: string; is: "at" | "not-at"; place: number | "left-end" | "right-end" }
  | { who: string; is: "next-to" | "not-next-to" | "left-of" | "right-of"; of: string };

/**
 * The givens of enumerate, each question's own:
 *
 * - `how-many-pairs`: counts, the number in each of two groups, when the
 *   statement tells them and there is no scene; none when the groups are drawn.
 * - `how-many-routes`: from, via and to, the ids of the map's start, stop and
 *   end; via may be left out.
 * - `how-many-pairs-within`: count, the number in the group, and eachWay,
 *   true when a pair is counted once from each side (a card from A to B and
 *   one from B to A).
 * - `which-is-missing`: kinds, the things of each kind a way takes one of.
 * - `how-many-orders`: things, the names of the things to order, and rules.
 * - `how-many-picks`: counts, the number in each of two or three groups,
 *   when there is no scene.
 * - `how-many-numbers`: digits, the digits of the cards when there is no
 *   scene; repeat, true when a digit may stand twice in a number; keep, the
 *   tests of a number, one or two, that every number counted passes.
 */
export type EnumerateGivens = {
  counts?: number[];
  from?: string;
  via?: string;
  to?: string;
  count?: number;
  eachWay?: boolean;
  kinds?: Thing[][];
  things?: string[];
  rules?: ShelfRule[];
  digits?: number[];
  repeat?: boolean;
  keep?: SortTest[];
};

/**
 * The questions of how many ways there are, each answered by listing every
 * way:
 *
 * - `how-many-pairs`: the ways to take one thing from each of two groups, a
 *   number; it reads the two groups of a scene of groups, each thing once,
 *   or givens.counts with no scene.
 * - `how-many-routes`: the ways along the roads of a map from givens.from
 *   to givens.to that pass givens.via, none of them through a place twice,
 *   an arrow taken only its way, a number. A map joins two places by one
 *   road at most, so a parallel road goes through a dot of its own. It reads
 *   every place and road.
 * - `how-many-pairs-within`: the pairs a group of givens.count makes, a
 *   number; it reads no scene.
 * - `which-is-missing`: the one way of all those that take one thing of
 *   each of givens.kinds that no group of the scene shows, each group a way,
 *   answered by the letter of the task's picture option that shows it, each
 *   a scene of groups of one group, a way.
 * - `how-many-orders`: the orders of givens.things, at most four, that keep
 *   every rule, a number; it reads no scene.
 * - `how-many-picks`: the ways to take one thing from each of two or three
 *   groups, a hat, a scarf and a bag, a number up to 36; it reads every group
 *   of a scene of groups, each thing once, or givens.counts with no scene.
 * - `how-many-numbers`: the different two-digit numbers whose tens come from
 *   one card and ones from another, a 0 never in the tens, that pass every
 *   test of givens.keep, a number; it reads the one group of a scene of
 *   groups, each item a card of one digit, or givens.digits with no scene.
 */
export type EnumerateQuestion = {
  ask:
    | "how-many-pairs"
    | "how-many-routes"
    | "how-many-pairs-within"
    | "which-is-missing"
    | "how-many-orders"
    | "how-many-picks"
    | "how-many-numbers";
};

const members = {
  "how-many-pairs": [],
  "how-many-routes": [],
  "how-many-pairs-within": [],
  "which-is-missing": [],
  "how-many-orders": [],
  "how-many-picks": [],
  "how-many-numbers": [],
} as const;

/** The givens each question takes. */
const takes: Record<EnumerateQuestion["ask"], readonly string[]> = {
  "how-many-pairs": ["counts"],
  "how-many-routes": ["from", "via", "to"],
  "how-many-pairs-within": ["count", "eachWay"],
  "which-is-missing": ["kinds"],
  "how-many-orders": ["things", "rules"],
  "how-many-picks": ["counts"],
  "how-many-numbers": ["digits", "repeat", "keep"],
};

/** The scene each question reads: groups or a map, or none. */
const reading: Record<EnumerateQuestion["ask"], string | undefined> = {
  "how-many-pairs": "groups",
  "how-many-routes": "map",
  "how-many-pairs-within": undefined,
  "which-is-missing": "groups",
  "how-many-orders": undefined,
  "how-many-picks": "groups",
  "how-many-numbers": "groups",
};

/** The most ways how-many-picks counts. */
const picksMost = 36;

const orderMost = 4;
const shelfRules = ["at", "not-at", "next-to", "not-next-to", "left-of", "right-of"] as const;
type Scene = GroupsScene | MapScene;

const sameSet = (a: readonly Thing[], b: readonly Thing[]) =>
  a.length === b.length &&
  a.every((t) => b.some((u) => sameThing(t, u))) &&
  b.every((t) => a.some((u) => sameThing(t, u)));

/** waysOf lists every way that takes one thing of each kind. */
function waysOf(kinds: readonly Thing[][]): Thing[][] {
  return kinds.reduce<Thing[][]>(
    (ways, kind) => ways.flatMap((w) => kind.map((t) => [...w, t])),
    [[]],
  );
}

/**
 * groupThings lists the things of a group, refusing a thing that stands in it twice, and a fence,
 * which hides its things.
 */
function groupThings(scene: GroupsScene, i: number, problems: Problems, at = ""): Thing[] {
  const out: Thing[] = [];
  if (scene.groups[i]!.holder === "fence")
    problems.push(
      `${at}${at ? "." : ""}groups[${i}].holder: a fence hides what stands behind it; a choice is a thing in sight`,
    );
  scene.groups[i]!.items.forEach((item, j) => {
    const path = `${at}${at ? "." : ""}groups[${i}].items[${j}]`;
    if (item.count !== 1)
      problems.push(`${path}.count: each choice stands once; ${item.count} alike are one choice`);
    if (out.some((t) => sameThing(t, item.thing)))
      problems.push(`${path}: ${wordOf(item.thing)} stands in the group twice`);
    out.push(item.thing);
  });
  return out;
}

function checkThings(value: unknown, path: string, problems: Problems, least: number): Thing[] {
  const out: Thing[] = [];
  list(value, path, problems, least, 4).forEach((t, i) => {
    const before = problems.length;
    checkThing(t, `${path}[${i}]`, problems);
    if (problems.length > before) return;
    if (out.some((o) => sameThing(o, t as Thing)))
      problems.push(`${path}[${i}]: ${wordOf(t as Thing)} is named twice`);
    else out.push(t as Thing);
  });
  return out;
}

/** wayOf is the way a picture option shows: the things of its one group, each once. */
function wayOf(choice: GroupsScene): Thing[] {
  return choice.groups[0]!.items.map((item) => item.thing);
}

function checkMissing(
  g: Obj,
  scene: GroupsScene,
  offered: Offered | undefined,
  problems: Problems,
): void {
  const before = problems.length;
  const kinds = list(g.kinds, "givens.kinds", problems, 2, 3).map((k, i) =>
    checkThings(k, `givens.kinds[${i}]`, problems, 2),
  );
  const all = kinds.flat();
  all.forEach((t, i) => {
    if (all.findIndex((o) => sameThing(o, t)) !== i)
      problems.push(`givens.kinds: ${wordOf(t)} is in two kinds`);
  });
  choicesOf<GroupsScene>(
    offered,
    "which-is-missing",
    "groups",
    (o, path) => {
      if (o.groups.length !== 1) problems.push(`${path}: must be a scene of one group, a way`);
      else groupThings(o, 0, problems, path);
    },
    problems,
  );
  if (problems.length > before) return;
  const shown: Thing[][] = [];
  scene.groups.forEach((_, i) => {
    const way = groupThings(scene, i, problems);
    const fits =
      way.length === kinds.length &&
      kinds.every((kind) => way.filter((t) => kind.some((k) => sameThing(k, t))).length === 1);
    if (!fits) problems.push(`groups[${i}]: is not a way, one thing of each kind`);
    else if (shown.some((w) => sameSet(w, way)))
      problems.push(`groups[${i}]: shows the same way as another group`);
    shown.push(way);
  });
  if (waysOf(kinds).length > 12) problems.push("givens.kinds: at most 12 ways for the solver");
}

function checkRules(g: Obj, problems: Problems): void {
  const before = problems.length;
  const things = list(g.things, "givens.things", problems, 2, orderMost);
  things.forEach((t, i) => {
    text(t, `givens.things[${i}]`, problems, 20);
    if (things.indexOf(t) !== i) problems.push(`givens.things[${i}]: ${String(t)} is named twice`);
  });
  if (problems.length > before || g.rules === undefined) return;
  const named = (value: unknown, path: string) => {
    if (typeof value !== "string" || !things.includes(value))
      problems.push(`${path}: must be one of givens.things`);
  };
  list(g.rules, "givens.rules", problems, 1, 6).forEach((r, i) => {
    const path = `givens.rules[${i}]`;
    if (!isObj(r)) {
      problems.push(
        `${path}: must be a rule, as {"who": "kite", "is": "not-at", "place": "left-end"}`,
      );
      return;
    }
    const b = problems.length;
    const is = oneOf(r.is, shelfRules, `${path}.is`, problems);
    if (problems.length > b) return;
    const place = is === "at" || is === "not-at";
    only(r, ["who", "is", place ? "place" : "of"], path, problems, `a rule ${is}`);
    named(r.who, `${path}.who`);
    if (place) {
      if (r.place !== "left-end" && r.place !== "right-end")
        int(r.place, `${path}.place`, problems, 1, things.length);
    } else {
      named(r.of, `${path}.of`);
      if (r.of === r.who) problems.push(`${path}.of: is the same as who`);
    }
  });
}

function checkPicks(g: Obj, scene: GroupsScene | undefined, problems: Problems): void {
  const before = problems.length;
  let sizes: number[];
  if (!scene) {
    sizes = list(g.counts, "givens.counts", problems, 2, 3).map((c, i) =>
      int(c, `givens.counts[${i}]`, problems, 1, 6),
    );
  } else {
    if (g.counts !== undefined) problems.push("givens.counts: the scene draws the groups");
    if (scene.groups.length < 2 || scene.groups.length > 3)
      problems.push("groups: how-many-picks reads two or three groups");
    const all: Thing[] = [];
    sizes = scene.groups.map((_, i) => {
      const things = groupThings(scene, i, problems);
      things.forEach((t, j) => {
        if (all.some((o) => sameThing(o, t)))
          problems.push(`groups[${i}].items[${j}]: ${wordOf(t)} stands in two groups`);
      });
      all.push(...things);
      return things.length;
    });
  }
  const ways = sizes.reduce((a, b) => a * b, 1);
  if (problems.length === before && ways > picksMost)
    problems.push(`question.ask: ${ways} ways; how-many-picks counts at most ${picksMost}`);
}

function checkNumbers(g: Obj, scene: GroupsScene | undefined, problems: Problems): void {
  flagOf(g.repeat, "givens.repeat", problems);
  if (g.keep !== undefined)
    list(g.keep, "givens.keep", problems, 1, 2).forEach((t, i) => {
      if (checkTest(t, `givens.keep[${i}]`, problems) && onShapes(t as SortTest))
        problems.push(`givens.keep[${i}]: a number is kept by a test of a number`);
    });
  const digits: number[] = [];
  const add = (d: number, path: string) => {
    if (digits.includes(d)) problems.push(`${path}: the digit ${d} stands twice`);
    digits.push(d);
  };
  if (!scene) {
    list(g.digits, "givens.digits", problems, 2, 4).forEach((d, i) => {
      add(int(d, `givens.digits[${i}]`, problems, 0, 9), `givens.digits[${i}]`);
    });
    return;
  }
  if (g.digits !== undefined) problems.push("givens.digits: the scene draws the cards");
  if (scene.groups.length !== 1) {
    problems.push("groups: how-many-numbers reads one group of digit cards");
    return;
  }
  const items = scene.groups[0]!.items;
  if (items.length < 2 || items.length > 4)
    problems.push("groups[0].items: how-many-numbers reads two to four cards");
  items.forEach((item, j) => {
    const path = `groups[0].items[${j}]`;
    const t = item.thing;
    if (typeof t !== "object" || !("card" in t) || !/^\d$/.test(t.card)) {
      problems.push(`${path}: must be a card of one digit, as {"card": "4"}`);
      return;
    }
    if (item.count !== 1) problems.push(`${path}.count: each card stands once`);
    add(Number(t.card), path);
  });
}

/** digitsOf are the digits of the cards, drawn or told. */
function digitsOf(scene: GroupsScene | undefined, g: EnumerateGivens): number[] {
  if (!scene) return g.digits!;
  return scene.groups[0]!.items.map((item) => Number((item.thing as { card: string }).card));
}

/** numbersOf counts the two-digit numbers the digits make that pass every test kept. */
function numbersOf(digits: readonly number[], repeat: boolean, keep: readonly SortTest[]): number {
  let found = 0;
  digits.forEach((tens, i) => {
    if (tens === 0) return;
    digits.forEach((ones, j) => {
      if (i === j && !repeat) return;
      if (keep.every((t) => passes(t, tens * 10 + ones))) found++;
    });
  });
  return found;
}

function placeOf(scene: MapScene, id: unknown, path: string, problems: Problems): void {
  if (typeof id !== "string" || !scene.places.some((p) => p.id === id))
    problems.push(`${path}: must be the id of a place of the map`);
}

function check(
  question: unknown,
  givens: unknown,
  scene: Scene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { ask } = read;
  if (givens !== undefined && !isObj(givens)) {
    problems.push("givens: must be an object");
    return problems;
  }
  const g: Obj = givens ?? {};
  only(g, takes[ask], "givens", problems, `the givens of ${ask}`);
  const wants = reading[ask];
  if (scene && scene.kind !== wants)
    problems.push(
      `scene.kind: ${ask} reads ${wants ? `a scene of ${wants}` : "no scene; the statement tells it all"}`,
    );
  if (problems.length > 0) return problems;
  switch (ask) {
    case "how-many-pairs":
      if (!scene) {
        list(g.counts, "givens.counts", problems, 2, 2).forEach((c, i) => {
          int(c, `givens.counts[${i}]`, problems, 1, 12);
        });
        break;
      }
      if (g.counts !== undefined) problems.push("givens.counts: the scene draws the groups");
      if ((scene as GroupsScene).groups.length !== 2)
        problems.push("groups: how-many-pairs reads two groups");
      else for (const i of [0, 1]) groupThings(scene as GroupsScene, i, problems);
      break;
    case "how-many-routes": {
      if (!scene) {
        sceneless(ask, "a map", problems);
        break;
      }
      const map = scene as MapScene;
      placeOf(map, g.from, "givens.from", problems);
      placeOf(map, g.to, "givens.to", problems);
      if (g.via !== undefined) placeOf(map, g.via, "givens.via", problems);
      if (g.from === g.to) problems.push("givens.to: is the same place as givens.from");
      if (g.via !== undefined && (g.via === g.from || g.via === g.to))
        problems.push("givens.via: is the start or the end");
      if (map.route !== undefined)
        problems.push("route: a highlighted way draws one of the ways counted");
      break;
    }
    case "how-many-pairs-within":
      int(g.count, "givens.count", problems, 2, 12);
      flagOf(g.eachWay, "givens.eachWay", problems);
      break;
    case "which-is-missing":
      if (!scene) sceneless(ask, "the ways shown, a scene of groups", problems);
      else checkMissing(g, scene as GroupsScene, offered, problems);
      break;
    case "how-many-orders":
      checkRules(g, problems);
      break;
    case "how-many-picks":
      checkPicks(g, scene as GroupsScene | undefined, problems);
      break;
    case "how-many-numbers":
      checkNumbers(g, scene as GroupsScene | undefined, problems);
      break;
  }
  return problems;
}

/**
 * routes counts the ways from one place to another along the roads, none
 * through a place twice, that pass via if it is given. The map holds at
 * most 12 places, so the search walks every such way.
 */
function routes(map: MapScene, from: string, to: string, via: string | undefined): number {
  const next = (id: string) =>
    map.roads.flatMap((r) => (r.from === id ? [r.to] : r.to === id && !r.arrow ? [r.from] : []));
  const seen = new Set<string>([from]);
  const walk = (at: string, passed: boolean): number => {
    if (at === to) return passed ? 1 : 0;
    let ways = 0;
    for (const id of next(at)) {
      if (seen.has(id)) continue;
      seen.add(id);
      ways += walk(id, passed || id === via);
      seen.delete(id);
    }
    return ways;
  };
  return walk(from, via === undefined);
}

function keepsRule(order: readonly string[], rule: ShelfRule): boolean {
  const at = order.indexOf(rule.who);
  if ("place" in rule) {
    const place =
      rule.place === "left-end"
        ? 0
        : rule.place === "right-end"
          ? order.length - 1
          : rule.place - 1;
    return rule.is === "at" ? at === place : at !== place;
  }
  const of = order.indexOf(rule.of);
  if (rule.is === "next-to") return Math.abs(at - of) === 1;
  if (rule.is === "not-next-to") return Math.abs(at - of) !== 1;
  return rule.is === "left-of" ? at < of : at > of;
}

function itemReads(scene: GroupsScene): string[] {
  return scene.groups.flatMap((g, i) => g.items.map((_, j) => `groups[${i}].items[${j}]`));
}

function solve(
  scene: Scene | undefined,
  question: EnumerateQuestion,
  givens: EnumerateGivens,
  offered?: Offered,
): Proof {
  const g = givens ?? {};
  switch (question.ask) {
    case "how-many-pairs": {
      if (!scene) return solved({ number: g.counts![0]! * g.counts![1]! }, []);
      const groups = (scene as GroupsScene).groups;
      return solved(
        { number: groups[0]!.items.length * groups[1]!.items.length },
        itemReads(scene as GroupsScene),
      );
    }
    case "how-many-routes": {
      const map = scene as MapScene;
      const reads = [...placeReads(map), ...map.roads.map((_, i) => `roads[${i}]`)];
      return solved({ number: routes(map, g.from!, g.to!, g.via) }, reads);
    }
    case "how-many-pairs-within": {
      const n = g.count!;
      return solved({ number: g.eachWay ? n * (n - 1) : (n * (n - 1)) / 2 }, []);
    }
    case "which-is-missing": {
      if (!scene) return noScene;
      const groups = scene as GroupsScene;
      const shown = groups.groups.map((gr) => gr.items.map((item) => item.thing));
      const missing = waysOf(g.kinds!).filter((w) => !shown.some((s) => sameSet(s, w)));
      const reads = itemReads(groups);
      const hits = ((offered?.choices ?? []) as GroupsScene[]).flatMap((o, i) =>
        missing.some((w) => sameSet(w, wayOf(o))) ? [{ letter: letters[i]! }] : [],
      );
      if (missing.length === 1 && hits.length === 1) return solved(hits[0]!, reads);
      const ways = missing.map((w) => w.map((t) => wordOf(t)).join(" and "));
      return unsolved(
        missing.length === 0
          ? "the groups show every way"
          : `${ways.join("; ")} ${missing.length === 1 ? "is" : "are"} missing, and ${hits.length} of the options show${hits.length === 1 ? "s" : ""} ${missing.length === 1 ? "it" : "one"}`,
        reads,
        hits,
      );
    }
    case "how-many-picks": {
      if (!scene) return solved({ number: g.counts!.reduce((a, b) => a * b, 1) }, []);
      const groups = (scene as GroupsScene).groups;
      return solved(
        { number: groups.reduce((a, gr) => a * gr.items.length, 1) },
        itemReads(scene as GroupsScene),
      );
    }
    case "how-many-numbers": {
      const cards = scene as GroupsScene | undefined;
      const found = numbersOf(digitsOf(cards, g), g.repeat === true, g.keep ?? []);
      return solved({ number: found }, cards ? itemReads(cards) : []);
    }
    case "how-many-orders": {
      let ways = 0;
      for (const order of permutations(g.things!))
        if ((g.rules ?? []).every((r) => keepsRule(order, r))) ways++;
      return solved({ number: ways }, []);
    }
  }
}

/**
 * What a map's places say: each place's name and look. Where a place stands
 * only draws it — the roads join places by their names —, so its `at` is no
 * fact.
 */
function placeReads(map: MapScene): string[] {
  return map.places.flatMap((p, i) =>
    (["id", "look", "label", "color"] as const)
      .filter((m) => p[m] !== undefined)
      .map((m) => `places[${i}].${m}`),
  );
}

/**
 * The facts of a scene of groups are its items; of a map, its places' names
 * and looks, its roads and its highlighted way.
 */
function facts(scene: Scene): string[] {
  if (scene.kind === "groups") return itemReads(scene);
  return [
    ...placeReads(scene),
    ...scene.roads.map((_, i) => `roads[${i}]`),
    ...(scene.route ? ["route"] : []),
  ];
}

/**
 * enumerateSolver lists the ways to choose, to go and to order: the
 * questions of EnumerateQuestion. Every way is listed, at most 12 of all
 * that take one thing of each kind and every order of at most four things;
 * a map holds at most 12 places, and every way through them is walked.
 */
export const enumerateSolver: Solver<Scene, EnumerateQuestion, EnumerateGivens> = {
  name: "enumerate",
  kinds: ["groups", "map"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
