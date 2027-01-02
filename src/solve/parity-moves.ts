// Where moves, done as often as one likes, can lead: things of a few kinds that turn into one
// another, things that step round a ring, lamps pressed some side by side. Every state moves lead to
// is looked at once; of a number on a screen parity-screen tells.

import type { GroupsScene } from "../kinds/groups.ts";
import type { RoundScene } from "../kinds/round.ts";
import { int, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { type Thing, thingKey } from "../things.ts";
import { notTwice } from "./enumerate-scenes.ts";
import { checkScreen, solveScreen } from "./parity-screen.ts";
import { type Offered, type Proof, solved, unsolved, type Value } from "./proof.ts";
import { groupsFacts } from "./question.ts";
import { checkPlainRing, ringFacts } from "./ring.ts";

const wants = ["can", "most", "last", "which"] as const;

/** What can-come asks; ParityQuestion says each. */
export type ComeQuestion = { ask: "can-come"; want: (typeof wants)[number] };

/** What the statement tells of moves; which stand together is in ParityQuestion. */
export type ComeGivens = {
  /** How many there are of each kind, and what each kind is called. */
  kinds?: number[];
  names?: string[];
  /** The moves: what each adds to every kind, or what each button does to a number. */
  does?: number[][] | string[];
  /** How many things stand at each place of a ring, and how many of them step at each move. */
  places?: number[];
  "at-once"?: number;
  /** Lamps round a ring, 1 for one that is lit, and how many side by side a press turns over. */
  lamps?: number[];
  press?: number;
  /** The number on a screen. */
  number?: number;
  /** What want can asks for. */
  goal?: "one-kind" | "one-place" | "alike" | number | (number | null)[];
};

export type ComeScene = GroupsScene | RoundScene;

const forms = {
  kinds: { wants: ["can", "most", "last"], takes: ["does"], told: ["kinds", "names"] },
  places: { wants: ["can", "most"], takes: ["at-once"], told: ["places"] },
  lamps: { wants: ["can"], takes: ["press"], told: ["lamps"] },
  number: { wants: ["can", "which"], takes: ["does"], told: ["number"] },
} as const;
type Form = keyof typeof forms;

const kindsMost = 4;
const countMost = 99;
const stepMost = 9;
const ring = { least: 3, things: 10, lamps: 16 };
/** The most states a search looks at. */
const statesMost = 200_000;
const stopped = `the search stops at ${statesMost} states`;

// --- the check -------------------------------------------------------------------------------

/** formOf tells which of the four forms a task has, from its scene or from the givens that tell the start. */
function formOf(g: Obj, scene: ComeScene | undefined, problems: Problems): Form | undefined {
  if (scene?.kind === "groups") return "kinds";
  if (scene) return g.press === undefined ? "places" : "lamps";
  const told = (Object.keys(forms) as Form[]).filter((f) => g[f] !== undefined);
  if (told.length === 1) return told[0];
  problems.push(
    "givens: must tell the start by one of kinds, places, lamps and number, or a scene of groups or round shows it",
  );
  return undefined;
}

/** checkKinds reads two to four kinds, in one group or told, the moves and the goal. */
function checkKinds(q: Obj, g: Obj, scene: GroupsScene | undefined, problems: Problems): void {
  if (scene) {
    const items = scene.groups[0]!.items;
    if (scene.groups.length > 1)
      problems.push(`groups: can-come reads one group, and the scene has ${scene.groups.length}`);
    else if (scene.groups[0]!.holder === "fence" || items.length < 2)
      problems.push("groups[0].items: can-come reads two to four kinds of things in sight");
    else if (new Set(items.map((k) => thingKey(k.thing))).size < items.length)
      problems.push("groups[0].items: a kind stands there twice");
  } else
    list(g.kinds, "givens.kinds", problems, 2, kindsMost).forEach((v, i) => {
      int(v, `givens.kinds[${i}]`, problems, 0, countMost);
    });
  if (problems.length > 0) return;
  const count = scene ? scene.groups[0]!.items.length : (g.kinds as number[]).length;
  if (g.names !== undefined)
    list(g.names, "givens.names", problems, count, count).forEach((v, i, all) => {
      text(v, `givens.names[${i}]`, problems, 20);
      if (all.indexOf(v) < i) problems.push(`givens.names[${i}]: ${String(v)} is there already`);
    });
  else if (!scene && q.want === "last")
    problems.push("givens.names: want last answers with the name of a kind; tell them");
  const does = list(g.does, "givens.does", problems, 1, 6);
  does.forEach((move, i) => {
    const path = `givens.does[${i}]`;
    const before = problems.length;
    const adds = list(move, path, problems, count, count).map((v, k) =>
      int(v, `${path}[${k}]`, problems, -stepMost, stepMost),
    );
    if (problems.length > before) return;
    if (adds.reduce((sum, v) => sum + v, 0) > 0)
      problems.push(`${path}: a move never leaves more things than there were`);
    if (adds.every((v) => v === 0)) problems.push(`${path}: changes nothing`);
  });
  notTwice(does, "givens.does", problems);
  if (q.want !== "can" || g.goal === "one-kind") return;
  if (!Array.isArray(g.goal)) {
    problems.push('givens.goal: must be "one-kind" or a count for each kind, null for any');
    return;
  }
  const goal = list(g.goal, "givens.goal", problems, count, count);
  goal.forEach((v, i) => {
    if (v !== null) int(v, `givens.goal[${i}]`, problems, 0, kindsMost * countMost);
  });
  if (goal.every((v) => v === null)) problems.push("givens.goal: asks for no count");
}

/** checkPlaces reads the things round a ring, one at each place of a scene, or so many told, and a word for the goal. */
function checkPlaces(q: Obj, g: Obj, scene: RoundScene | undefined, problems: Problems): void {
  if (scene) checkRing(scene, ring.things, problems);
  else
    list(g.places, "givens.places", problems, ring.least, ring.things).forEach((v, i) => {
      int(v, `givens.places[${i}]`, problems, 0, ring.things);
    });
  if (problems.length > 0) return;
  const things = scene ? scene.count : (g.places as number[]).reduce((sum, v) => sum + v, 0);
  if (things > ring.things || things < 2)
    problems.push(`givens.places: must hold 2 to ${ring.things} things in all, not ${things}`);
  else int(g["at-once"], "givens.at-once", problems, 1, Math.min(3, things));
  if (q.want === "can") oneOf(g.goal, ["one-place"], "givens.goal", problems);
}

/** checkRing reads a ring with one thing at each of its places. */
function checkRing(scene: RoundScene, most: number, problems: Problems): void {
  checkPlainRing(scene, "can-come", problems);
  if (scene.count < ring.least || scene.count > most)
    problems.push(`count: can-come reads ${ring.least} to ${most} places, not ${scene.count}`);
  const bare = (t: Thing | undefined) =>
    t === undefined || (typeof t === "object" && ("ask" in t || "empty" in t));
  const held = (scene.places ?? []).filter((p) => !bare(p.thing)).length;
  if (held !== scene.count)
    problems.push(
      `places: can-come reads one thing at each place, and ${held} of ${scene.count} hold one`,
    );
}

/** checkLamps reads lamps lit and dark round a ring, things of two kinds or told, and how many a press turns over. */
function checkLamps(g: Obj, scene: RoundScene | undefined, problems: Problems): void {
  if (scene) {
    checkRing(scene, ring.lamps, problems);
    if (problems.length > 0) return;
    const kinds = new Set(scene.places!.map((p) => thingKey(p.thing!))).size;
    if (kinds !== 2)
      problems.push(`places: can-come with press reads things of two kinds, and here are ${kinds}`);
  } else {
    const lamps = list(g.lamps, "givens.lamps", problems, ring.least, ring.lamps);
    lamps.forEach((v, i) => {
      int(v, `givens.lamps[${i}]`, problems, 0, 1);
    });
    if (problems.length === 0 && new Set(lamps).size < 2)
      problems.push("givens.lamps: all are alike at the start");
  }
  if (problems.length > 0) return;
  const count = scene ? scene.count : (g.lamps as number[]).length;
  int(g.press, "givens.press", problems, 2, count - 1);
  oneOf(g.goal, ["alike"], "givens.goal", problems);
}

/** checkCome checks a question can-come. */
export function checkCome(
  q: Obj,
  givens: Obj,
  scene: ComeScene | undefined,
  offered: Offered,
  problems: Problems,
): void {
  const want = oneOf(q.want, wants, "question.want", problems);
  if (problems.length > 0) return;
  const form = formOf(givens, scene, problems);
  if (!form) return;
  const { takes, told } = forms[form];
  only(
    givens,
    [...(scene ? [] : told), ...takes, ...(want === "can" ? ["goal"] : [])],
    "givens",
    problems,
    `can-come with ${form}${scene ? " in the scene" : ""} and want ${want}`,
  );
  if (!(forms[form].wants as readonly string[]).includes(want))
    problems.push(
      `question.want: can-come with ${form} takes ${forms[form].wants.join(" or ")}, not ${want}`,
    );
  if (problems.length > 0) return;
  if (form === "kinds") checkKinds(q, givens, scene as GroupsScene | undefined, problems);
  else if (form === "places") checkPlaces(q, givens, scene as RoundScene | undefined, problems);
  else if (form === "lamps") checkLamps(givens, scene as RoundScene | undefined, problems);
  else checkScreen(want === "which", givens, offered, problems);
  if (problems.length > 0 || form === "number") return;
  const start = startOf(form, scene, givens as ComeGivens);
  if (want === "can" && comes(form, start, givens.goal as ComeGivens["goal"]))
    problems.push("givens.goal: it is so at the start already");
  else if (movesFrom(form, start, givens as ComeGivens).length === 0)
    problems.push("givens.does: no move can be made at the start, so nothing changes");
}

// --- the search ------------------------------------------------------------------------------

/** startOf is the state at the start: a count for each kind or place, or 1 and 0 for each lamp. */
function startOf(form: Form, scene: ComeScene | undefined, g: ComeGivens): number[] {
  if (scene?.kind === "groups") return scene.groups[0]!.items.map((k) => k.count);
  if (!scene) return g[form as "kinds" | "places" | "lamps"]!;
  const at = (k: number) => thingKey(scene.places!.find((p) => p.at === k + 1)!.thing!);
  return Array.from({ length: scene.count }, (_, k) =>
    form === "lamps" && at(k) !== at(0) ? 0 : 1,
  );
}

/** alone is the place of the one count above 0, or -1. */
const alone = (state: readonly number[]): number =>
  state.filter((v) => v > 0).length === 1 ? state.findIndex((v) => v > 0) : -1;

/** comes tells whether a state is what want can asks for. */
function comes(form: Form, state: readonly number[], goal: ComeGivens["goal"]): boolean {
  if (form === "lamps") return state.every((v) => v === state[0]);
  if (!Array.isArray(goal)) return alone(state) >= 0;
  return goal.every((v, i) => v === null || v === state[i]);
}

/** movesFrom are the states one move leads to. */
function movesFrom(form: Form, state: readonly number[], g: ComeGivens): number[][] {
  const count = state.length;
  if (form === "kinds")
    return (g.does as number[][])
      .map((move) => state.map((v, i) => v + move[i]!))
      .filter((next) => next.every((v) => v >= 0));
  if (form === "lamps")
    return state.map((_, from) =>
      state.map((v, i) => ((i - from + count) % count < g.press! ? 1 - v : v)),
    );
  const out: number[][] = [];
  // So many different things go on from each place in turn, some the one way and some the other.
  const go = (place: number, left: number, now: number[]) => {
    if (left === 0) out.push(now);
    if (left === 0 || place === count) return;
    const most = Math.min(left, state[place]!);
    for (let gone = 0; gone <= most; gone++)
      for (let ahead = 0; ahead <= gone; ahead++) {
        const next = [...now];
        next[place]! -= gone;
        next[(place + 1) % count]! += ahead;
        next[(place + count - 1) % count]! += gone - ahead;
        go(place + 1, left - gone, next);
      }
  };
  go(0, g["at-once"]!, [...state]);
  return out;
}

/**
 * turned are a ring and its mirror image turned to begin at every place. What is asked of things
 * round a ring holds for all of them or for none, and moves lead from each as from the others, so
 * the search looks at one of them for all.
 */
function turned(state: readonly number[]): number[][] {
  const back = state.toReversed();
  return state.flatMap((_, k) => [state, back].map((s) => [...s.slice(k), ...s.slice(0, k)]));
}

/**
 * explore looks at every state moves lead to from the start, the start too, until enough says stop.
 * It tells whether it has seen them all, or was told to stop: false when there are too many.
 */
function explore(
  form: Form,
  start: number[],
  g: ComeGivens,
  enough: (state: readonly number[]) => boolean,
): boolean {
  const base = Math.max(2, start.reduce((sum, v) => sum + v, 0) + 1);
  const keyOf = (state: readonly number[]) => state.reduce((key, v) => key * base + v, 0);
  const seen = new Set<number>();
  const todo: number[][] = [];
  const reach = (state: number[]) => {
    if (seen.has(keyOf(state))) return;
    for (const same of form === "kinds" ? [state] : turned(state)) seen.add(keyOf(same));
    todo.push(state);
  };
  reach(start);
  for (const state of todo) {
    if (enough(state)) return true;
    if (seen.size > statesMost) return false;
    for (const next of movesFrom(form, state, g)) reach(next);
  }
  return true;
}

// --- the answers -----------------------------------------------------------------------------

/** lastProof finds the kinds that alone can be left, and answers where one can. */
function lastProof(
  start: number[],
  g: ComeGivens,
  names: readonly Value[],
  reads: string[],
): Proof {
  const found = new Set<number>();
  const all = explore("kinds", start, g, (state) => {
    if (alone(state) >= 0) found.add(alone(state));
    return found.size === start.length;
  });
  const values = [...found].sort((a, b) => a - b).map((i) => names[i]!);
  if (values.length > 1) return unsolved("more than one kind can be left alone", reads, values);
  if (!all) return unsolved(stopped, reads);
  return values[0] ? solved(values[0], reads) : unsolved("no kind can be left alone", reads);
}

/** solveCome answers a question checkCome passed. */
export function solveCome(
  q: ComeQuestion,
  g: ComeGivens,
  scene: ComeScene | undefined,
  offered: Offered,
): Proof {
  const form = formOf(g as Obj, scene, [])!;
  if (form === "number") return solveScreen(q.want === "which", g, offered);
  const reads = scene ? comeFacts(scene) : [];
  const start = startOf(form, scene, g);
  if (q.want === "last") {
    const names: Value[] =
      scene?.kind === "groups"
        ? scene.groups[0]!.items.map((k) => ({ thing: k.thing }))
        : g.names!.map((name) => ({ text: name }));
    return lastProof(start, g, names, reads);
  }
  if (q.want === "most") {
    // No move leaves more things than there were, so that all of them are the most there can be.
    const total = start.reduce((sum, v) => sum + v, 0);
    let most = 0;
    const all = explore(form, start, g, (state) => {
      most = Math.max(most, ...state);
      return most === total;
    });
    return all ? solved({ number: most }, reads) : unsolved(stopped, reads);
  }
  let found = false;
  const all = explore(form, start, g, (state) => {
    found = comes(form, state, g.goal);
    return found;
  });
  return all ? solved({ truth: found }, reads) : unsolved(stopped, reads);
}

/** comeFacts are the members of a group or a ring that show a fact: its things, each kind or each place. */
export const comeFacts = (scene: ComeScene): string[] =>
  scene.kind === "groups" ? groupsFacts(scene) : ringFacts(scene);
