import {
  arcValue,
  drawnPlaces,
  mostCount,
  opposite,
  placeAt,
  type RoundPlace,
  type RoundScene,
  turnsOf,
  type Way,
  ways,
  wrap,
} from "../kinds/round.ts";
import { isObject } from "../objects.ts";
import {
  int,
  isObj,
  largestNumber,
  list,
  type Obj,
  oneOf,
  only,
  type Problems,
  text,
} from "../read.ts";
import { checkThing, sameThing, type Thing, thingKey } from "../things.ts";
import { permutations } from "./order.ts";
import { noScene, type Proof, type Solver, say, solved, unsolved, type Value } from "./proof.ts";
import { askOf, sceneless } from "./question.ts";

/**
 * A place of a ring, as a question or a clue names it: its number, on a
 * numbered ring; its label; or a thing of the ring that stands at one place
 * alone.
 */
export type RoundRef = number | string | Thing;

/**
 * A clue about who sits where round a table: next to or not next to
 * another, opposite or not, or the next one clockwise or anticlockwise of
 * another — who sits right after `of`, going that way.
 */
export type RoundClue = {
  who: string;
  is: "next-to" | "not-next-to" | "opposite" | "not-opposite" | "clockwise-of" | "anticlockwise-of";
  of: string;
};

/**
 * The questions about places round a circle. A place answers by its label
 * as a text, by its number as a number on a numbered ring, or by the one
 * thing it holds; a place with none of them answers nothing, and the
 * question is refused.
 *
 * - `count-places`: how many places the ring has, a number: those drawn,
 *   on a ring drawn whole; on an unseen ring, twice the distance between
 *   two numbered places that a line through the centre joins, or the
 *   number of the last place, drawn next to place 1.
 * - `opposite`: the place opposite `of`, on a ring of an even count.
 * - `next-to`: the place next to `of`, the way `way` round.
 * - `after-jumps`: where a jumper lands after givens.jumps jumps from the
 *   start, each of the step the picture draws or givens.step, the way the
 *   picture shows or givens.way.
 * - `jumps-until`: how many jumps the jumper makes, by the step and the way
 *   of after-jumps, until it first stands at the place `at`, a number from 1
 *   to the ring's count; for the start itself, until it is home again. No
 *   answer where it never comes there. It reads a ring drawn whole.
 * - `last-left`: who is left last when, from the start, the way round,
 *   every givens.step-th still in the ring leaves — the start counts as
 *   1, and the count goes on from the next one after each who leaves;
 *   places crossed out have left already. `nth-out`: who leaves givens.nth.
 * - `after-turn`: what the "?" of the turned ring holds, from the turns
 *   that bring the shown places where they stand; `turn-by`: by how many
 *   places it turned clockwise, 0 to count − 1.
 * - `arc`: the length of the arc with "?", from the lengths of the other
 *   arcs and of the whole ring, solved exactly.
 * - `who-at`: who sits at the place with "?", when givens.fill names who
 *   sits at the places with no label, in an order givens.clues decide.
 * - `halves-by-turn`: whether half a turn carries every thing of the ring to the place of a thing of
 *   the other kind, a truth: then a line that winds out from the centre, and its copy by half a turn,
 *   part the two kinds. The ring is drawn whole and every place holds one thing, of two kinds in
 *   all; an odd count is refused, and so are a place with a label, a fill or a cross.
 *
 * An unseen ring does not show its count: a question that needs it takes
 * givens.count, which must be the scene's. The searches are bounded: a
 * count of at most 1000 places, at most 10 000 jumps, and at most seven names
 * to seat (5040 orders) with at most eight clues.
 */
export type RoundQuestion =
  | {
      ask:
        | "count-places"
        | "after-jumps"
        | "last-left"
        | "nth-out"
        | "after-turn"
        | "turn-by"
        | "arc"
        | "who-at"
        | "halves-by-turn";
    }
  | { ask: "opposite"; of: RoundRef }
  | { ask: "next-to"; of: RoundRef; way: Way }
  | { ask: "jumps-until"; at: RoundRef };

/** What the statement adds to the picture; which a question takes is in RoundQuestion. */
export type RoundGivens = {
  count?: number;
  jumps?: number;
  step?: number;
  way?: Way;
  nth?: number;
  fill?: string[];
  clues?: RoundClue[];
};

const members = {
  "count-places": [],
  opposite: ["of"],
  "next-to": ["of", "way"],
  "after-jumps": [],
  "jumps-until": ["at"],
  "last-left": [],
  "nth-out": [],
  "after-turn": [],
  "turn-by": [],
  arc: [],
  "who-at": [],
  "halves-by-turn": [],
} as const;
type Ask = keyof typeof members;

const takes: Record<Ask, readonly string[]> = {
  "count-places": [],
  opposite: ["count"],
  "next-to": ["count"],
  "after-jumps": ["count", "jumps", "step", "way"],
  "jumps-until": ["step", "way"],
  "last-left": ["count", "step", "way"],
  "nth-out": ["count", "step", "way", "nth"],
  "after-turn": [],
  "turn-by": [],
  arc: [],
  "who-at": ["fill", "clues"],
  "halves-by-turn": [],
};

const mostJumps = largestNumber;
const mostFill = 7;
const mostClues = 8;
const relations = [
  "next-to",
  "not-next-to",
  "opposite",
  "not-opposite",
  "clockwise-of",
  "anticlockwise-of",
] as const;

const isAsk = (t: Thing | undefined) => typeof t === "object" && "ask" in t;
const isEmpty = (t: Thing | undefined) => typeof t === "object" && "empty" in t;

/** valueAt is the answer that names a place: its label, its number on a numbered ring, or its one thing. */
function valueAt(s: RoundScene, at: number): Value | undefined {
  const p = placeAt(s.places ?? [], at);
  if (p?.label !== undefined) return { text: p.label };
  if (s.numbers) return { number: at };
  const t = p?.thing;
  if (t === undefined || isAsk(t) || isEmpty(t)) return undefined;
  const same = (s.places ?? []).filter((o) => o.thing !== undefined && sameThing(o.thing, t));
  return same.length === 1 ? { thing: t } : undefined;
}

/** refAt finds the place a reference names, or records why it names none. */
function refAt(s: RoundScene, ref: unknown, path: string, problems: Problems): number | undefined {
  if (typeof ref === "number") {
    if (!s.numbers) {
      problems.push(`${path}: the ring is not numbered; name the place by its label or its thing`);
      return undefined;
    }
    const before = problems.length;
    int(ref, path, problems, 1, s.count);
    if (problems.length > before) return undefined;
    if (!drawnPlaces(s).includes(ref)) {
      problems.push(`${path}: place ${ref} is not drawn`);
      return undefined;
    }
    if (!shows(s, ref)) {
      problems.push(`${path}: place ${ref} shows a question mark, not its number`);
      return undefined;
    }
    return ref;
  }
  const places = s.places ?? [];
  if (typeof ref === "string" && !isObject(ref)) {
    const found = places.filter((p) => p.label === ref);
    if (found.length === 1) return found[0]!.at;
    problems.push(
      `${path}: ${found.length === 0 ? "no place" : "more than one place"} is labelled ${ref}`,
    );
    return undefined;
  }
  const before = problems.length;
  checkThing(ref, path, problems);
  if (problems.length > before) return undefined;
  const found = places.filter((p) => p.thing !== undefined && sameThing(p.thing, ref as Thing));
  if (found.length === 1) return found[0]!.at;
  problems.push(
    `${path}: ${found.length === 0 ? "no place holds it" : "more than one place holds it"}; name the place by its number or label`,
  );
  return undefined;
}

/** countOf is the count a question may use: the drawn ring's, or on an unseen ring the one the statement gives. */
function countOf(s: RoundScene, g: Obj, problems: Problems): void {
  if (!s.unseen) {
    if (g.count !== undefined)
      problems.push("givens.count: the ring is drawn whole; it shows its count");
    return;
  }
  if (g.count === undefined) {
    problems.push(
      "givens.count: an unseen ring does not show how many places it has; give the count",
    );
    return;
  }
  const before = problems.length;
  int(g.count, "givens.count", problems, 3, mostCount);
  if (problems.length === before && g.count !== s.count)
    problems.push(`givens.count: is ${g.count}, and the scene's ring has ${s.count}`);
}

/** wayOf is the way round a question goes: the picture's, or the statement's, one of the two. */
function wayOf(s: RoundScene, g: Obj, problems: Problems): Way {
  const drawn = s.way ?? (s.jumps ? "clockwise" : undefined);
  if (g.way !== undefined) {
    oneOf(g.way, ways, "givens.way", problems);
    if (drawn) problems.push("givens.way: the picture shows the way round; leave it out");
    return g.way as Way;
  }
  if (!drawn) problems.push("givens.way: the picture shows no way round; give it");
  return drawn ?? "clockwise";
}

/** checkStep reads the step of a jump: the picture's, or the statement's, one of the two. */
function checkStep(s: RoundScene, g: Obj, problems: Problems): void {
  if (s.jumps) {
    if (g.step !== undefined)
      problems.push("givens.step: the picture draws the step; leave it out");
  } else if (g.step === undefined)
    problems.push("givens.step: the picture draws no jump; give the step");
  else int(g.step, "givens.step", problems, 1, s.count);
}

function present(s: RoundScene): number[] {
  return drawnPlaces(s).filter((at) => !placeAt(s.places ?? [], at)?.out);
}

/** leaving gives the places in the order they leave when every step-th leaves, from the start, the way round. */
export function leaving(
  count: number,
  inRing: readonly number[],
  start: number,
  step: number,
  way: Way,
): number[] {
  const sign = way === "anticlockwise" ? -1 : 1;
  const order = Array.from({ length: count }, (_, i) => wrap(count, start + sign * i)).filter(
    (at) => inRing.includes(at),
  );
  const out: number[] = [];
  let i = 0;
  while (order.length > 0) {
    i = (i + step - 1) % order.length;
    out.push(order.splice(i, 1)[0]!);
  }
  return out;
}

function checkSeating(s: RoundScene, g: Obj, problems: Problems): void {
  const places = s.places ?? [];
  const asks = places.filter((p) => isAsk(p.thing));
  if (asks.length !== 1) {
    problems.push("places: who-at asks who sits at the one place with a question mark");
    return;
  }
  const open = drawnPlaces(s).filter((at) => placeAt(places, at)?.label === undefined);
  const names = places.flatMap((p) => (p.label === undefined ? [] : [p.label]));
  if (g.fill === undefined) {
    problems.push(`givens.fill: name who sits at the ${open.length} places with no label`);
    return;
  }
  const before = problems.length;
  const fill = list(g.fill, "givens.fill", problems, 1, mostFill);
  if (fill.length !== open.length)
    problems.push(
      `givens.fill: must name exactly ${open.length}, one for each place with no label`,
    );
  fill.forEach((f, i) => {
    text(f, `givens.fill[${i}]`, problems, 12);
    if (names.includes(f as string) || fill.indexOf(f) !== i)
      problems.push(`givens.fill[${i}]: ${String(f)} is named twice`);
  });
  if (problems.length > before) return;
  const everyone = [...names, ...(fill as string[])];
  if (g.clues === undefined) return;
  list(g.clues, "givens.clues", problems, 1, mostClues).forEach((c, i) => {
    const path = `givens.clues[${i}]`;
    if (!isObj(c)) {
      problems.push(`${path}: must be a clue, as {"who": "Ann", "is": "next-to", "of": "Ben"}`);
      return;
    }
    only(c, ["who", "is", "of"], path, problems, "a clue");
    oneOf(c.is, relations, `${path}.is`, problems);
    for (const m of ["who", "of"] as const)
      if (!everyone.includes(c[m] as string))
        problems.push(`${path}.${m}: ${String(c[m])} is not round the table`);
    if (c.who === c.of) problems.push(`${path}.of: is the same as who`);
  });
}

/** checkHalves refuses a ring whose things are not of two kinds, one at each place, or that half a turn does not lay on itself. */
function checkHalves(s: RoundScene, problems: Problems): void {
  if (s.unseen) problems.push("unseen: halves-by-turn needs every place drawn");
  if (s.count % 2 === 1)
    problems.push(`count: half a turn carries no place of a ring of ${s.count} to another place`);
  const places = s.places ?? [];
  const bare = drawnPlaces(s).find((at) => {
    const p = placeAt(places, at);
    return p?.thing === undefined || isAsk(p.thing) || isEmpty(p.thing);
  });
  if (bare !== undefined)
    problems.push(`places: place ${bare} holds no thing; give each place one`);
  places.forEach((p, i) => {
    for (const m of ["label", "fill", "out"] as const)
      if (p[m] !== undefined)
        problems.push(`places[${i}].${m}: halves-by-turn reads things alone; leave it out`);
  });
  const sorts = new Set(places.flatMap((p) => (p.thing === undefined ? [] : [thingKey(p.thing)])));
  if (bare === undefined && sorts.size !== 2)
    problems.push(`places: the things must be of two kinds, and they are of ${sorts.size}`);
}

function check(question: unknown, givens: unknown, scene: RoundScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (givens !== undefined && !isObj(givens)) {
    problems.push("givens: must be an object");
    return problems;
  }
  const g: Obj = givens ?? {};
  only(g, takes[ask], "givens", problems, `the givens of ${ask}`);
  if (ask === "next-to") oneOf(q.way, ways, "question.way", problems);
  if (!scene) {
    sceneless(ask, "a scene of round, the places round a circle", problems);
    return problems;
  }
  const s = scene;
  const places = s.places ?? [];
  const named = (at: number | undefined, path: string) => {
    if (at !== undefined && !valueAt(s, at))
      problems.push(`${path}: place ${at} has no label, no number and no one thing that names it`);
  };
  switch (ask) {
    case "count-places":
      if (s.unseen && countFrom(s) === undefined)
        problems.push(
          "chords: an unseen ring tells its count by two places a line through the centre joins, or by its last place next to place 1; draw one",
        );
      break;
    case "opposite": {
      countOf(s, g, problems);
      const at = refAt(s, q.of, "question.of", problems);
      if (s.count % 2 === 1)
        problems.push(`count: a ring of ${s.count} places has none opposite another`);
      else if (at !== undefined) named(wrap(s.count, at + s.count / 2), "question.of");
      break;
    }
    case "next-to": {
      countOf(s, g, problems);
      const at = refAt(s, q.of, "question.of", problems);
      if (at !== undefined)
        named(wrap(s.count, at + (q.way === "anticlockwise" ? -1 : 1)), "question.of");
      break;
    }
    case "jumps-until":
      if (s.unseen) problems.push("unseen: jumps-until needs every place drawn");
      if (s.start === undefined) problems.push("start: the jumps start at the start; mark it");
      wayOf(s, g, problems);
      checkStep(s, g, problems);
      refAt(s, q.at, "question.at", problems);
      break;
    case "after-jumps":
      countOf(s, g, problems);
      if (s.start === undefined) problems.push("start: the jumps start at the start; mark it");
      wayOf(s, g, problems);
      int(g.jumps, "givens.jumps", problems, 1, mostJumps);
      checkStep(s, g, problems);
      if (problems.length === 0) {
        const land = jumpLand(s, g);
        if (!drawnPlaces(s).includes(land))
          problems.push(`givens.jumps: the jumper lands on place ${land}, which is not drawn`);
        else named(land, "givens.jumps");
      }
      break;
    case "last-left":
    case "nth-out": {
      countOf(s, g, problems);
      if (s.start === undefined) problems.push("start: the count starts at the start; mark it");
      else if (placeAt(places, s.start)?.out)
        problems.push("start: the start has left already; start at one still in");
      wayOf(s, g, problems);
      int(g.step, "givens.step", problems, 1, 100);
      const still = present(s);
      if (still.length < 2) problems.push("places: at least two must still be in the ring");
      if (ask === "nth-out") int(g.nth, "givens.nth", problems, 1, Math.max(1, still.length));
      if (s.unseen) problems.push("unseen: counting out needs every place drawn");
      if (problems.length === 0) {
        const order = leaving(s.count, still, s.start!, g.step as number, wayOf(s, g, []));
        named(
          ask === "last-left" ? order[order.length - 1] : order[(g.nth as number) - 1],
          "places",
        );
      }
      break;
    }
    case "after-turn":
    case "turn-by":
      if (!s.after) problems.push("after: the question is about the ring after a turn; draw it");
      else if (ask === "after-turn" && !s.after.some((p) => isAsk(p.thing)))
        problems.push("after: put a question mark on the place asked");
      break;
    case "arc":
      if (!(s.arcs ?? []).some((a) => a.ask)) problems.push("arcs: mark the arc asked with ask");
      break;
    case "who-at":
      if (s.unseen) problems.push("unseen: who-at needs every seat drawn");
      if (s.numbers)
        problems.push(
          "numbers: who-at names who sits where by their labels; leave the numbers out",
        );
      checkSeating(s, g, problems);
      break;
    case "halves-by-turn":
      checkHalves(s, problems);
      break;
  }
  return problems;
}

/** shows tells whether a place's number shows: an unseen ring draws a "?" in place of it. */
function shows(s: RoundScene, at: number): boolean {
  return !(s.unseen && isAsk(placeAt(s.places ?? [], at)?.thing));
}

/** countFrom is the count an unseen ring tells: by a line through the centre, or by its last place beside place 1. */
function countFrom(s: RoundScene): { count: number; reads: string[] } | undefined {
  const i = (s.chords ?? []).findIndex(
    ([a, b]) => opposite(s.count, a, b) && shows(s, a) && shows(s, b),
  );
  if (i >= 0) {
    const [a, b] = s.chords![i]!;
    return { count: 2 * Math.abs(a - b), reads: [`chords[${i}]`] };
  }
  const at = drawnPlaces(s);
  if (at.includes(1) && at.includes(s.count) && shows(s, 1) && shows(s, s.count))
    return { count: s.count, reads: [] };
  return undefined;
}

/** jumpLand is the place where a jumper stands after so many jumps from the start. */
function jumpLand(s: RoundScene, g: Obj, jumps = g.jumps as number): number {
  const step = s.jumps?.step ?? (g.step as number);
  const sign = wayOf(s, g, []) === "anticlockwise" ? -1 : 1;
  return wrap(s.count, s.start! + sign * step * jumps);
}

/** base is what every question reads: the ring's count, its places, and their numbers. */
function base(s: RoundScene): string[] {
  return [
    ...(s.unseen ? [] : ["count"]),
    ...(s.places ?? []).map((_, i) => `places[${i}]`),
    ...(s.numbers ? ["numbers"] : []),
  ];
}

/** jumpReads is what a question about jumps reads: the ring, the start, and the way and the jumps drawn. */
function jumpReads(s: RoundScene): string[] {
  return [...base(s), "start", ...(s.way ? ["way"] : []), ...(s.jumps ? ["jumps"] : [])];
}

function answer(s: RoundScene, at: number, reads: string[]): Proof {
  const v = valueAt(s, at);
  return v ? solved(v, reads) : unsolved(`place ${at} has no name`, reads);
}

/** keeps tells whether a seating keeps a clue: seat[i] is who sits at place i + 1. */
function keeps(seat: readonly string[], c: RoundClue): boolean {
  const k = seat.length;
  const a = seat.indexOf(c.who);
  const b = seat.indexOf(c.of);
  const apart = (((a - b) % k) + k) % k;
  switch (c.is) {
    case "next-to":
      return apart === 1 || apart === k - 1;
    case "not-next-to":
      return apart !== 1 && apart !== k - 1;
    case "opposite":
      return k % 2 === 0 && apart === k / 2;
    case "not-opposite":
      return !(k % 2 === 0 && apart === k / 2);
    case "clockwise-of":
      return apart === 1;
    default:
      return apart === k - 1;
  }
}

function whoAt(s: RoundScene, g: RoundGivens, reads: string[]): Proof {
  const places = s.places ?? [];
  const asked = places.find((p) => isAsk(p.thing))!.at;
  const open = drawnPlaces(s).filter((at) => placeAt(places, at)?.label === undefined);
  const found = new Map<string, Value>();
  let fitting = 0;
  for (const order of permutations(g.fill ?? [])) {
    const seat = drawnPlaces(s).map((at) => placeAt(places, at)?.label ?? order[open.indexOf(at)]!);
    if (!(g.clues ?? []).every((c) => keeps(seat, c))) continue;
    fitting++;
    const who = seat[asked - 1]!;
    found.set(who, { text: who });
  }
  if (fitting === 0) return unsolved("no seating keeps every clue", reads);
  const values = [...found.values()];
  if (values.length === 1) return solved(values[0]!, reads);
  return unsolved(
    `${fitting} seatings keep every clue, and they seat ${values.map((v) => say(v)).join(" or ")} there`,
    reads,
    values,
  );
}

function solve(scene: RoundScene | undefined, question: RoundQuestion, givens: RoundGivens): Proof {
  if (!scene) return noScene;
  const s = scene;
  const g = (givens ?? {}) as Obj;
  const reads = base(s);
  switch (question.ask) {
    case "count-places": {
      if (!s.unseen)
        return solved(
          { number: s.count },
          reads.filter((r) => r !== "numbers"),
        );
      const from = countFrom(s)!;
      return solved({ number: from.count }, [...reads, ...from.reads]);
    }
    case "opposite": {
      const at = refAt(s, question.of, "", [])!;
      return answer(s, wrap(s.count, at + s.count / 2), [
        ...reads,
        ...(s.chords ?? []).map((_, i) => `chords[${i}]`),
      ]);
    }
    case "next-to": {
      const at = refAt(s, question.of, "", [])!;
      return answer(s, wrap(s.count, at + (question.way === "anticlockwise" ? -1 : 1)), reads);
    }
    case "after-jumps":
      return answer(s, jumpLand(s, g), jumpReads(s));
    case "jumps-until": {
      const at = refAt(s, question.at, "", [])!;
      // After as many jumps as places the jumper is home, and from there it only repeats.
      for (let k = 1; k <= s.count; k++)
        if (jumpLand(s, g, k) === at) return solved({ number: k }, jumpReads(s));
      return unsolved("the jumper never stands there", jumpReads(s));
    }
    case "last-left":
    case "nth-out": {
      const order = leaving(s.count, present(s), s.start!, givens.step!, wayOf(s, g, []));
      const at = question.ask === "last-left" ? order[order.length - 1]! : order[givens.nth! - 1]!;
      return answer(s, at, [...reads, "start", ...(s.way ? ["way"] : [])]);
    }
    case "after-turn":
    case "turn-by": {
      const r = [...reads, ...(s.after ?? []).map((_, i) => `after[${i}]`)];
      const turns = turnsOf(s);
      const values = new Map<string, Value>();
      for (const t of turns) {
        let v: Value | undefined;
        if (question.ask === "turn-by") v = { number: t };
        else {
          const asked = s.after!.find((p) => isAsk(p.thing))!;
          const was: RoundPlace | undefined = placeAt(s.places ?? [], wrap(s.count, asked.at - t));
          v =
            was?.label !== undefined
              ? { text: was.label }
              : was?.thing !== undefined && !isAsk(was.thing) && !isEmpty(was.thing)
                ? { thing: was.thing }
                : undefined;
        }
        if (v) values.set(thingKey(v), v);
        else return unsolved("the place asked held nothing before the turn", r);
      }
      const found = [...values.values()];
      if (found.length === 1) return solved(found[0]!, r);
      return unsolved(
        `${turns.length} turns fit what the turned ring shows, and they answer ${found.map((v) => say(v)).join(" or ")}`,
        r,
        found,
      );
    }
    case "arc": {
      const r = [
        ...reads,
        ...(s.arcs ?? []).map((_, i) => `arcs[${i}]`),
        ...(s.around !== undefined ? ["around"] : []),
      ];
      const asked = s.arcs!.find((a) => a.ask)!;
      const v = arcValue(s, asked);
      if (typeof v === "number") return solved({ number: v }, r);
      return unsolved("the lengths given leave the asked arc open", r);
    }
    case "who-at":
      return whoAt(s, givens, reads);
    case "halves-by-turn": {
      const thing = (at: number) => placeAt(s.places!, wrap(s.count, at))!.thing!;
      const truth = drawnPlaces(s).every((at) => !sameThing(thing(at), thing(at + s.count / 2)));
      return solved({ truth }, reads);
    }
  }
}

/** The facts of a ring: its count when drawn whole, its places and numbers, and every mark on it. */
function facts(s: RoundScene): string[] {
  return [
    ...base(s),
    ...(s.chords ?? []).map((_, i) => `chords[${i}]`),
    ...(s.arcs ?? []).map((_, i) => `arcs[${i}]`),
    ...(s.around !== undefined ? ["around"] : []),
    ...(s.start !== undefined ? ["start"] : []),
    ...(s.way !== undefined ? ["way"] : []),
    ...(s.jumps !== undefined ? ["jumps"] : []),
    ...(s.after ?? []).map((_, i) => `after[${i}]`),
  ];
}

/** roundSolver answers the questions of RoundQuestion about places round a circle. */
export const roundSolver: Solver<RoundScene, RoundQuestion, RoundGivens> = {
  name: "round",
  kinds: ["round"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
