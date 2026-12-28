import type { LineScene } from "../kinds/line.ts";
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
import { checkThing, sameThing, type Thing, thingKey, wordOf } from "../things.ts";
import { article } from "../words.ts";
import { type Proof, type Solver, say, solved, unsolved, type Value } from "./proof.ts";
import { askOf, flagOf, readIf, sceneless } from "./question.ts";

/**
 * Who is a child or an animal of an order, as the givens name it: a name,
 * "Ana", the label it has in the row; or a thing of the row, "animal.hen",
 * where that thing stands in the row once with no name. A text that is an
 * object of the list is that thing; any other text is a name.
 */
export type Who = string | Thing;

/**
 * A clue about the start order, before any event. ahead and behind compare
 * two anywhere in the order, right-ahead and right-behind put one next to
 * the other; next-to and not-next-to put one beside the other, or not, on
 * either side; at and not-at put one in a place counted from the front, a
 * number or "last"; apart puts exactly `between` others between the two, on
 * either side, from 1 to 4 and at most the line less two. An order of heights
 * or ages is an order too: its front is the tallest or the oldest, so "Ana is
 * taller than Mei" is Ana ahead of Mei.
 */
export type PlainOrderClue =
  | {
      who: Who;
      is: "ahead" | "behind" | "right-ahead" | "right-behind" | "next-to" | "not-next-to";
      of: Who;
    }
  | { who: Who; is: "apart"; of: Who; between: number }
  | { who: Who; is: "at" | "not-at"; place: number | "last" };

/**
 * A clue of an order: a plain one, or two joined by "if", as `{"if": {"who":
 * "Ines", "is": "ahead", "of": "Juno"}, "then": {"who": "Kofi", "is": "at",
 * "place": "last"}}`. An order keeps a clue with "if" unless its first part
 * holds and its second does not: where the first part fails, the clue tells
 * nothing. Each part is a plain clue, never one with "if"; two parts that say
 * the same, as Ana ahead of Mei and Mei behind Ana, are refused. It is one
 * clue of the eight.
 */
export type OrderClue = PlainOrderClue | { if: PlainOrderClue; then: PlainOrderClue };

/**
 * An event changes the line after the clues, in the order given: one passes
 * another who is ahead of it and takes that one's place, the others between
 * moving back one; two swap places, wherever they stand, and nobody else
 * moves; one leaves the line; one new joins its end.
 */
export type OrderEvent =
  | { who: Who; does: "passes" | "swaps"; whom: Who }
  | { who: Who; does: "leaves" }
  | { who: Who; does: "joins" };

/** A place in a line, counted from its front or from its back. */
export type LinePlace = { fromFront: number } | { fromBack: number };

/**
 * The givens of an order. With no scene, children names everyone in the
 * order; with a scene, the row is the start order — its first thing the
 * front unless marker says that the first thing (an ice cream, a flag) only
 * marks the front and stands in no place —, and fill names who stands in
 * its question marks, in an order the clues decide: a place drawn as "?",
 * or a thing whose label is "?", a house waiting for its child. A label 1st, 2nd …
 * names a place and must be that place; any other label is a name.
 */
export type OrderGivens = {
  children?: Who[];
  fill?: Who[];
  marker?: boolean;
  clues?: OrderClue[];
  events?: OrderEvent[];
  /** at-place: the place asked, counted from the front after the events. */
  place?: number;
  /** place-of: the one whose place is asked. */
  child?: Who;
  /**
   * line-length: one child's place counted from the front and from the back; with between and
   * ahead, the places of two children. from-other-end: one of the two.
   */
  fromFront?: number;
  fromBack?: number;
  /** line-length of two children: how many others stand between them, 0 to 20. */
  between?: number;
  /** line-length of two children: which of them stands nearer the front, by the place given. */
  ahead?: "fromFront" | "fromBack";
  /** from-other-end and between-places: how many stand in the line. */
  length?: number;
  /** between-places: the two places. */
  places?: LinePlace[];
  /** fewest-swaps: the order the row is to be put in, front first. */
  target?: Who[];
};

/**
 * The questions about an order of children or animals, told by clues and
 * changed by events, each answered of the order after the events:
 *
 * - `first`, `last`: who is at the front or at the back — by name as a
 *   text, or a thing of the row with no name as a thing.
 * - `at-place`: who is at givens.place, counted from the front, or with
 *   from "right" from the back, the right end of a row.
 * - `place-of`: the place of givens.child counted from the front, or with
 *   from "right" from the back, a number.
 * - `line-length`: how many stand in a line where one child is
 *   givens.fromFront from the front and givens.fromBack from the back, each
 *   1 to 5000, a number. With givens.between and givens.ahead, both or neither,
 *   the places are of two children with exactly `between` others between
 *   them, and `ahead` names the one nearer the front: "fromFront" gives
 *   fromFront + between + fromBack, "fromBack" gives fromFront + fromBack -
 *   between - 2, and is refused where fromFront or fromBack is less than
 *   between + 2, a place the line would not have. It reads no scene and takes
 *   no other givens.
 * - `from-other-end`: the place from the back of a line of givens.length of
 *   one who is givens.fromFront from the front, or from the front of one
 *   givens.fromBack from the back, a number; it reads no scene.
 * - `between-places`: how many stand between the two places of
 *   givens.places, each counted from the front or from the back of a line of
 *   givens.length, which a place from the back needs, a number; it reads no
 *   scene.
 * - `fewest-swaps`: the fewest swaps that put the row the scene draws in the
 *   order of givens.target, a number: with swap "neighbours", the default,
 *   two who stand next to each other swap, and it takes as many swaps as
 *   pairs stand the wrong way round; with swap "any", any two swap, and it
 *   takes the row's length less the rings that the moves make.
 *
 * The questions of places in a row the scene draws, left and right as we
 * look at the picture, its front on the left:
 *
 * - `next-to`: who stands just beside of on side.
 * - `two-steps`: who stands at the end of steps, two or three of "left"
 *   and "right", one place each, from of.
 * - `between`: who stands between the two of of, the one; with count true,
 *   how many stand there, a number.
 * - `how-many-beside`: how many stand on side of of, a number.
 * - `their-side`: who stands on side of of, a child who faces us, whose
 *   left is our right.
 *
 * A step off the row, or none or several between two where one is asked,
 * has no answer.
 *
 * The solver tries every order of the children, or every way to fill the
 * row's question marks, that keeps every clue and lets every pass happen,
 * and proves an answer that holds in all of them; when they answer
 * differently, it cannot be told, and its candidates are those answers. The
 * search runs over at most six in an order (720 orders), with at most eight
 * clues and four events.
 */
export type OrderQuestion = {
  ask:
    | "first"
    | "last"
    | "at-place"
    | "place-of"
    | "line-length"
    | "from-other-end"
    | "between-places"
    | "fewest-swaps"
    | "next-to"
    | "two-steps"
    | "between"
    | "how-many-beside"
    | "their-side";
  of?: Who | Who[];
  side?: Side;
  steps?: Side[];
  count?: boolean;
  from?: Side;
  swap?: "neighbours" | "any";
};

const members = {
  first: [],
  last: [],
  "at-place": ["from"],
  "place-of": ["from"],
  "line-length": [],
  "from-other-end": [],
  "between-places": [],
  "fewest-swaps": ["swap"],
  "next-to": ["of", "side"],
  "two-steps": ["of", "steps"],
  between: ["of", "count"],
  "how-many-beside": ["of", "side"],
  "their-side": ["of", "side"],
} as const;

const sides = ["left", "right"] as const;
type Side = (typeof sides)[number];
/** The asks of places in a row the scene draws, each about one of it, of. */
const placeAsks = ["next-to", "two-steps", "between", "how-many-beside", "their-side"];

const most = 6;
const clueMost = 8;
const eventMost = 4;
const relations = [
  "ahead",
  "behind",
  "right-ahead",
  "right-behind",
  "at",
  "not-at",
  "next-to",
  "not-next-to",
  "apart",
] as const;
const doings = ["passes", "swaps", "leaves", "joins"] as const;
const swapKinds = ["neighbours", "any"] as const;
/** The most who stand between the two of a clue apart. */
const apartMost = 4;
/** The most who stand between the two children of line-length. */
const betweenMost = 20;
const ends = ["fromFront", "fromBack"] as const;
/** The longest line the statement counts along. */
const lineMost = largestNumber;
/** The asks the statement answers alone, with no scene and none of the clues of an order. */
const toldAsks = ["line-length", "from-other-end", "between-places"];
const placeLabel = /^([1-9][0-9]?)(st|nd|rd|th)$/;
/** The members of a line the order reads: its things and their labels. */
const rowMembers = ["kind", "style", "things", "labels"];

/** ordinal writes a place as a label writes it: 1st, 2nd, 3rd, 4th, 11th. */
function ordinal(p: number): string {
  const teen = p % 100 >= 11 && p % 100 <= 13;
  const end = teen ? "th" : p % 10 === 1 ? "st" : p % 10 === 2 ? "nd" : p % 10 === 3 ? "rd" : "th";
  return `${p}${end}`;
}

/** permutations gives every order of the items, each once. */
export function* permutations<T>(items: readonly T[]): Generator<T[]> {
  if (items.length <= 1) {
    yield [...items];
    return;
  }
  for (let i = 0; i < items.length; i++) {
    const rest = [...items.slice(0, i), ...items.slice(i + 1)];
    for (const tail of permutations(rest)) yield [items[i]!, ...tail];
  }
}

/** A person of the order: its value as an answer names it. */
type Person = { value: Value; thing?: Thing };

const keyOf = (v: Value) => thingKey(v);
const isAsk = (t: Thing) => typeof t === "object" && "ask" in t;
const isEmpty = (t: Thing) => typeof t === "object" && "empty" in t;

/** named is what a who of the givens names: a name, or a thing. */
function named(who: Who): Value {
  return typeof who === "string" && !isObject(who) ? { text: who } : { thing: who };
}

function checkWho(value: unknown, path: string, problems: Problems): boolean {
  const before = problems.length;
  if (typeof value === "string" && !isObject(value)) text(value, path, problems, 12);
  else checkThing(value, path, problems);
  if (problems.length > before) return false;
  if (isObj(value) && (value.ask === true || value.empty === true)) {
    problems.push(`${path}: must name a child or an animal, not ${wordOf(value as Thing)}`);
    return false;
  }
  return true;
}

/**
 * find is the person a who names among people: by its name, or by its
 * thing where one person has that thing.
 */
function find(
  who: Who,
  people: readonly Person[],
  among: readonly number[],
  path: string,
  problems: Problems,
): number | undefined {
  const v = named(who);
  const k = keyOf(v);
  const byValue = among.filter((i) => keyOf(people[i]!.value) === k);
  if (byValue.length === 1) return byValue[0];
  if ("thing" in v) {
    const byThing = among.filter((i) => {
      const t = people[i]!.thing;
      return t !== undefined && sameThing(t, v.thing);
    });
    if (byThing.length === 1) return byThing[0];
    if (byThing.length > 1) {
      problems.push(`${path}: more than one in the line is ${wordOf(v.thing)}; name one`);
      return undefined;
    }
  }
  problems.push(`${path}: ${say(v)} is not in the line`);
  return undefined;
}

/** The start of an order: its slots, each a person or a place to fill, and who fills them. */
type Start = { people: Person[]; slots: (number | undefined)[]; fills: number[] };

function startOf(scene: LineScene | undefined, g: Obj, problems: Problems): Start | undefined {
  const people: Person[] = [];
  const add = (p: Person, path: string): number | undefined => {
    if (people.some((o) => keyOf(o.value) === keyOf(p.value))) {
      problems.push(`${path}: ${say(p.value)} is in the line twice`);
      return undefined;
    }
    people.push(p);
    return people.length - 1;
  };
  if (!scene) {
    for (const m of ["fill", "marker"] as const)
      if (g[m] !== undefined) problems.push(`givens.${m}: is for a row the scene draws`);
    if (g.children === undefined) {
      problems.push("givens.children: name everyone in the order, as there is no scene");
      return undefined;
    }
    const before = problems.length;
    const kids = list(g.children, "givens.children", problems, 2, most);
    const fills: number[] = [];
    kids.forEach((c, i) => {
      const path = `givens.children[${i}]`;
      if (!checkWho(c, path, problems)) return;
      const at = add({ value: named(c as Who) }, path);
      if (at !== undefined) fills.push(at);
    });
    if (problems.length > before) return undefined;
    return { people, slots: fills.map(() => undefined), fills };
  }
  if (g.children !== undefined)
    problems.push("givens.children: the row is the start order; name who fills it in fill");
  const before = problems.length;
  if (scene.style !== "row")
    problems.push(`style: order reads a row of things, not ${scene.style}`);
  for (const key of Object.keys(scene))
    if (!rowMembers.includes(key))
      problems.push(`${key}: order reads the row's things and labels, not its ${key}`);
  flagOf(g.marker, "givens.marker", problems);
  if (problems.length > before) return undefined;
  const things = scene.things!;
  const labels = scene.labels ?? [];
  const front = g.marker === true ? 1 : 0;
  if (front === 1) {
    const t = things[0]!;
    if (isAsk(t) || isEmpty(t))
      problems.push(`things[0]: marks the front, so it must be a thing, not ${wordOf(t)}`);
    if (labels[0]) problems.push("labels[0]: the thing that marks the front stands in no place");
  }
  const slots: (number | undefined)[] = [];
  for (let i = front; i < things.length; i++) {
    const t = things[i]!;
    const label = labels[i] ?? "";
    const place = i - front + 1;
    const ordinalLabel = placeLabel.test(label);
    if (ordinalLabel && label !== ordinal(place))
      problems.push(`labels[${i}]: ${label} stands on the ${ordinal(place)} place`);
    if (isEmpty(t)) {
      problems.push(`things[${i}]: an empty place is no one in the line`);
      continue;
    }
    if (label === "?") {
      slots.push(undefined);
      continue;
    }
    if (isAsk(t)) {
      if (label !== "" && !ordinalLabel)
        problems.push(`labels[${i}]: a question mark is a place to fill, and carries no name`);
      slots.push(undefined);
      continue;
    }
    const value: Value = label !== "" && !ordinalLabel ? { text: label } : { thing: t };
    slots.push(add({ value, thing: t }, `things[${i}]`) ?? -1);
  }
  if (slots.length < 2) problems.push("things: a line needs two or more in it");
  const holes = slots.filter((s) => s === undefined).length;
  const fills: number[] = [];
  if (holes === 0 && g.fill !== undefined)
    problems.push("givens.fill: the row has no question mark to fill");
  if (holes > 0) {
    if (g.fill === undefined)
      problems.push(`givens.fill: name who stands in the row's ${holes} question marks`);
    else {
      const fill = list(g.fill, "givens.fill", problems);
      if (Array.isArray(g.fill) && g.fill.length !== holes)
        problems.push(`givens.fill: must name exactly ${holes}, one for each question mark`);
      fill.forEach((c, i) => {
        const path = `givens.fill[${i}]`;
        if (!checkWho(c, path, problems)) return;
        const at = add({ value: named(c as Who) }, path);
        if (at !== undefined) fills.push(at);
      });
    }
  }
  if (holes > most) problems.push(`things: at most ${most} question marks for the solver`);
  if (problems.length > before) return undefined;
  return { people, slots, fills };
}

type PlainClue =
  | {
      who: number;
      is: "ahead" | "behind" | "right-ahead" | "right-behind" | "next-to" | "not-next-to";
      of: number;
    }
  | { who: number; is: "apart"; of: number; between: number }
  | { who: number; is: "at" | "not-at"; place: number | "last" };
/** A clue, and for one with if its first part, when. */
type ReadClue = { when?: PlainClue; clue: PlainClue };
type ReadEvent =
  | { who: number; does: "passes" | "swaps"; whom: number }
  | { who: number; does: "leaves" }
  | { who: number; does: "joins" };

/** What the check read of the givens, for solve: the start, the clues, the events, the asked. */
type Read = {
  start: Start;
  clues: ReadClue[];
  events: ReadEvent[];
  place?: number;
  child?: number;
  /** The question's own: the one or two it is about, and the end places are counted from. */
  of?: number[];
  fromRight?: boolean;
};

/** readClue reads a plain clue at its path. */
function readClue(
  c: unknown,
  path: string,
  start: Start,
  problems: Problems,
): PlainClue | undefined {
  if (!isObj(c)) {
    problems.push(`${path}: must be a clue, as {"who": "Ana", "is": "ahead", "of": "Mei"}`);
    return undefined;
  }
  const all = start.people.map((_, i) => i);
  const n = start.slots.length;
  const before = problems.length;
  const is = oneOf(c.is, relations, `${path}.is`, problems);
  if (problems.length > before) return undefined;
  const place = is === "at" || is === "not-at";
  const own = place ? ["place"] : is === "apart" ? ["of", "between"] : ["of"];
  only(c, ["who", "is", ...own], path, problems, `a clue ${is}`);
  const who = checkWho(c.who, `${path}.who`, problems)
    ? find(c.who as Who, start.people, all, `${path}.who`, problems)
    : undefined;
  if (place) {
    if (c.place !== "last") int(c.place, `${path}.place`, problems, 1, n);
    if (who === undefined || problems.length > before) return undefined;
    return { who, is, place: c.place as number | "last" };
  }
  const of = checkWho(c.of, `${path}.of`, problems)
    ? find(c.of as Who, start.people, all, `${path}.of`, problems)
    : undefined;
  if (who !== undefined && who === of) problems.push(`${path}.of: is the same as who`);
  if (is === "apart") {
    if (n < 3) problems.push(`${path}: no one stands between two in a line of ${n}`);
    else int(c.between, `${path}.between`, problems, 1, Math.min(apartMost, n - 2));
  }
  if (who === undefined || of === undefined || problems.length > before) return undefined;
  if (is === "apart") return { who, is, of, between: c.between as number };
  return { who, is: is as "ahead", of };
}

/** sameClue tells whether two plain clues say the same of a line of n, whichever of the two each names first. */
function sameClue(a: PlainClue, b: PlainClue, n: number): boolean {
  const said = (c: PlainClue) => {
    if ("place" in c) return [c.is, c.who, c.place === "last" ? n : c.place];
    if (c.is === "ahead") return ["behind", c.of, c.who];
    if (c.is === "right-ahead") return ["right-behind", c.of, c.who];
    if (c.is === "behind" || c.is === "right-behind") return [c.is, c.who, c.of];
    return [c.is, Math.min(c.who, c.of), Math.max(c.who, c.of), c.is === "apart" ? c.between : 0];
  };
  return said(a).join() === said(b).join();
}

function readClues(g: Obj, start: Start, problems: Problems): ReadClue[] {
  if (g.clues === undefined) return [];
  const out: ReadClue[] = [];
  list(g.clues, "givens.clues", problems, 1, clueMost).forEach((c, i) => {
    const path = `givens.clues[${i}]`;
    const parts = readIf(c, path, problems, (part, at) => readClue(part, at, start, problems));
    if (!parts) return;
    if (parts.when && sameClue(parts.when, parts.clue, start.slots.length))
      problems.push(`${path}.then: says the same as if, so the clue tells nothing`);
    out.push(parts);
  });
  return out;
}

function readEvents(
  g: Obj,
  start: Start,
  problems: Problems,
): { events: ReadEvent[]; in: number[] } {
  const inLine = start.people.map((_, i) => i);
  if (g.events === undefined) return { events: [], in: inLine };
  const out: ReadEvent[] = [];
  list(g.events, "givens.events", problems, 1, eventMost).forEach((e, i) => {
    const path = `givens.events[${i}]`;
    if (!isObj(e)) {
      problems.push(`${path}: must be an event, as {"who": "Raj", "does": "leaves"}`);
      return;
    }
    const before = problems.length;
    const does = oneOf(e.does, doings, `${path}.does`, problems);
    if (problems.length > before) return;
    const two = does === "passes" || does === "swaps";
    only(e, ["who", "does", ...(two ? ["whom"] : [])], path, problems, `an event ${does}`);
    if (!checkWho(e.who, `${path}.who`, problems)) return;
    if (does === "joins") {
      const value = named(e.who as Who);
      if (start.people.some((p) => keyOf(p.value) === keyOf(value))) {
        problems.push(`${path}.who: ${say(value)} is in the line already, or was`);
        return;
      }
      start.people.push({ value });
      const at = start.people.length - 1;
      inLine.push(at);
      if (problems.length === before) out.push({ who: at, does });
      return;
    }
    const who = find(e.who as Who, start.people, inLine, `${path}.who`, problems);
    if (does === "leaves") {
      if (who !== undefined) {
        inLine.splice(inLine.indexOf(who), 1);
        if (problems.length === before) out.push({ who, does });
      }
      return;
    }
    const whom = checkWho(e.whom, `${path}.whom`, problems)
      ? find(e.whom as Who, start.people, inLine, `${path}.whom`, problems)
      : undefined;
    if (who !== undefined && who === whom) problems.push(`${path}.whom: is the same as who`);
    if (who !== undefined && whom !== undefined && problems.length === before)
      out.push({ who, does: does as "passes" | "swaps", whom });
  });
  return { events: out, in: inLine };
}

/**
 * readQuestion reads the members of a question about places in a row: the one or two it is
 * about, among those in the line after the events, its side or steps, and the end it counts from.
 */
function readQuestion(
  ask: OrderQuestion["ask"],
  q: Obj,
  scene: LineScene | undefined,
  start: Start,
  after: readonly number[],
  read: Read,
  problems: Problems,
): void {
  if (q.from !== undefined) {
    if (!scene) problems.push("question.from: counts along a row the scene draws");
    else read.fromRight = oneOf(q.from, sides, "question.from", problems) === "right";
  }
  if (!placeAsks.includes(ask)) return;
  if (!scene) sceneless(ask, "a row of a line", problems);
  if (ask === "two-steps") {
    const steps = list(q.steps, "question.steps", problems, 2, 3);
    steps.forEach((step, i) => {
      if (step === "up" || step === "down")
        problems.push(`question.steps[${i}]: a row has no ${step}; a step goes left or right`);
      else oneOf(step, sides, `question.steps[${i}]`, problems);
    });
    if (steps.length > 0 && steps.every((s) => s === "left" || s === "right")) {
      const net = steps.reduce((sum: number, s) => sum + (s === "right" ? 1 : -1), 0);
      if (net === 0)
        problems.push("question.steps: come back to where they start, which names the answer");
    }
  } else if (ask === "between") flagOf(q.count, "question.count", problems);
  else oneOf(q.side, sides, "question.side", problems);
  const two = ask === "between";
  const whos: unknown[] = two
    ? list(q.of, "question.of", problems, 2, 2)
    : q.of === undefined
      ? []
      : [q.of];
  if (!two && q.of === undefined) problems.push(`question.of: name the one ${ask} starts from`);
  const of: number[] = [];
  whos.forEach((who, i) => {
    const path = two ? `question.of[${i}]` : "question.of";
    if (!checkWho(who, path, problems)) return;
    const at = find(who as Who, start.people, after, path, problems);
    if (at !== undefined) of.push(at);
  });
  if (two && of.length === 2 && of[0] === of[1])
    problems.push("question.of[1]: is the same as question.of[0]");
  if (ask === "their-side" && of.length === 1) {
    const thing = start.people[of[0]!]!.thing;
    if (thing !== undefined && !(typeof thing === "string" && thing.startsWith("person.")))
      problems.push(
        `question.of: their-side asks of a child who faces us, not ${article(wordOf(thing))}`,
      );
  }
  if (of.length === whos.length && whos.length > 0) read.of = of;
}

function readGivens(
  ask: OrderQuestion["ask"],
  givens: unknown,
  scene: LineScene | undefined,
  problems: Problems,
  q: Obj = {},
): Read | undefined {
  const g: Obj = givens === undefined ? {} : isObj(givens) ? givens : {};
  if (givens !== undefined && !isObj(givens)) {
    problems.push("givens: must be an object");
    return undefined;
  }
  if (toldAsks.includes(ask)) {
    if (scene) problems.push(`scene: ${ask} reads no scene; the statement tells the places`);
    readTold(ask, g, problems);
    return undefined;
  }
  if (ask === "fewest-swaps") {
    readSwaps(g, q, scene, problems);
    return undefined;
  }
  const own = ask === "at-place" ? ["place"] : ask === "place-of" ? ["child"] : [];
  only(
    g,
    ["children", "fill", "marker", "clues", "events", ...own],
    "givens",
    problems,
    `the givens of ${ask}`,
  );
  const start = startOf(scene, g, problems);
  if (!start) return undefined;
  const clues = readClues(g, start, problems);
  const { events, in: after } = readEvents(g, start, problems);
  const read: Read = { start, clues, events };
  readQuestion(ask, q, scene, start, after, read, problems);
  if (ask === "at-place") {
    const before = problems.length;
    const place = int(g.place, "givens.place", problems, 1, Math.max(1, after.length));
    if (problems.length === before) read.place = place;
  }
  if (ask === "place-of") {
    if (g.child === undefined) problems.push("givens.child: name the one whose place is asked");
    else if (checkWho(g.child, "givens.child", problems)) {
      const child = find(g.child as Who, start.people, after, "givens.child", problems);
      if (child !== undefined) read.child = child;
    }
  }
  if (after.length === 0) problems.push("givens.events: no one is left in the line");
  return read;
}

/** readTold reads the givens of a question the statement answers alone: places along a line. */
function readTold(ask: OrderQuestion["ask"], g: Obj, problems: Problems): void {
  if (ask === "line-length") {
    const before = problems.length;
    only(g, [...ends, "between", "ahead"], "givens", problems, "the givens of line-length");
    for (const m of ends) int(g[m], `givens.${m}`, problems, 1, lineMost / 2);
    if (g.between === undefined && g.ahead === undefined) return;
    if (g.between === undefined || g.ahead === undefined) {
      const [lone, other] = g.between === undefined ? ["ahead", "between"] : ["between", "ahead"];
      problems.push(`givens.${lone}: two children need ${other} too; give both or neither`);
      return;
    }
    const between = int(g.between, "givens.between", problems, 0, betweenMost);
    const ahead = oneOf(g.ahead, ends, "givens.ahead", problems);
    if (problems.length > before || ahead === "fromFront") return;
    for (const m of ends)
      if ((g[m] as number) < between + 2)
        problems.push(
          `givens.${m}: with the one counted from the back nearer the front and ${between} between them, must be ${between + 2} or more`,
        );
    return;
  }
  const before = problems.length;
  if (ask === "from-other-end") {
    only(g, ["length", "fromFront", "fromBack"], "givens", problems, `the givens of ${ask}`);
    const length = int(g.length, "givens.length", problems, 2, lineMost);
    const given = ends.filter((m) => g[m] !== undefined);
    if (given.length !== 1) problems.push("givens: give exactly one place, fromFront or fromBack");
    const upTo = problems.length > before ? lineMost : length;
    for (const m of given) int(g[m], `givens.${m}`, problems, 1, upTo);
    return;
  }
  only(g, ["length", "places"], "givens", problems, `the givens of ${ask}`);
  const length =
    g.length === undefined ? undefined : int(g.length, "givens.length", problems, 2, lineMost);
  const places = list(g.places, "givens.places", problems, 2, 2);
  const fronts: number[] = [];
  places.forEach((p, i) => {
    const path = `givens.places[${i}]`;
    if (!isObj(p) || Object.keys(p).length !== 1 || !("fromFront" in p || "fromBack" in p)) {
      problems.push(`${path}: must be a place, as {"fromFront": 4} or {"fromBack": 5}`);
      return;
    }
    const back = "fromBack" in p;
    if (back && g.length === undefined) {
      problems.push(`${path}.fromBack: a place from the back needs the line's length`);
      return;
    }
    const at = int(
      back ? p.fromBack : p.fromFront,
      `${path}.${back ? "fromBack" : "fromFront"}`,
      problems,
      1,
      length ?? lineMost,
    );
    fronts.push(back ? (length ?? 0) - at + 1 : at);
  });
  if (problems.length === before && fronts[0] === fronts[1])
    problems.push("givens.places: the two are the same place");
}

/** placesOf turns the places of between-places into places from the front. */
function placesOf(g: OrderGivens): number[] {
  return g.places!.map((p) => ("fromFront" in p ? p.fromFront : g.length! - p.fromBack + 1));
}

/** readSwaps reads fewest-swaps: a row of up to six with no question mark, and the order wanted. */
function readSwaps(
  g: Obj,
  q: Obj,
  scene: LineScene | undefined,
  problems: Problems,
): { from: number[]; to: number[] } | undefined {
  only(g, ["target"], "givens", problems, "the givens of fewest-swaps");
  if (q.swap !== undefined) oneOf(q.swap, swapKinds, "question.swap", problems);
  if (!scene) {
    sceneless("fewest-swaps", "a row of a line", problems);
    return undefined;
  }
  const before = problems.length;
  const labels = scene.labels ?? [];
  const hole = (scene.things ?? []).findIndex((t, i) => isAsk(t) || labels[i] === "?");
  if (hole >= 0) {
    problems.push(`things[${hole}]: fewest-swaps reads a row with no question mark`);
    return undefined;
  }
  const start = startOf(scene, {}, problems);
  if (!start) return undefined;
  if (start.slots.length > most)
    problems.push(`things: fewest-swaps reads a row of at most ${most}`);
  if (g.target === undefined) {
    problems.push("givens.target: name the order the row is put in, front first");
    return undefined;
  }
  const all = start.people.map((_, i) => i);
  const to: number[] = [];
  list(g.target, "givens.target", problems, start.slots.length, start.slots.length).forEach(
    (who, i) => {
      const path = `givens.target[${i}]`;
      if (!checkWho(who, path, problems)) return;
      const at = find(who as Who, start.people, all, path, problems);
      if (at === undefined) return;
      if (to.includes(at)) problems.push(`${path}: ${say(start.people[at]!.value)} is named twice`);
      to.push(at);
    },
  );
  if (problems.length > before) return undefined;
  return { from: start.slots as number[], to };
}

/** fewestSwaps counts the swaps that turn one order into another. */
function fewestSwaps(from: readonly number[], to: readonly number[], any: boolean): number {
  const want = from.map((p) => to.indexOf(p));
  if (!any) {
    let wrong = 0;
    for (let i = 0; i < want.length; i++)
      for (let j = i + 1; j < want.length; j++) if (want[i]! > want[j]!) wrong++;
    return wrong;
  }
  const seen = new Set<number>();
  let rings = 0;
  want.forEach((_, i) => {
    if (seen.has(i)) return;
    rings++;
    for (let k = i; !seen.has(k); k = want[k]!) seen.add(k);
  });
  return want.length - rings;
}

function check(question: unknown, givens: unknown, scene: LineScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const r = readGivens(read.ask, givens, scene, problems, read.q);
  // A row the clues and events leave as drawn has one answer or none, told here rather than proved.
  if (r && problems.length === 0 && r.start.fills.length === 0 && r.events.length === 0) {
    const answer = answerOf(read.q as OrderQuestion, r.start.slots as number[], r);
    if (typeof answer === "string") problems.push(`question.ask: ${answer}`);
  }
  return problems;
}

/** keeps tells whether an order keeps a plain clue. */
function keeps(line: readonly number[], clue: PlainClue): boolean {
  const at = line.indexOf(clue.who);
  if ("place" in clue) {
    const place = clue.place === "last" ? line.length - 1 : clue.place - 1;
    return clue.is === "at" ? at === place : at !== place;
  }
  const of = line.indexOf(clue.of);
  if (clue.is === "apart") return Math.abs(at - of) === clue.between + 1;
  switch (clue.is) {
    case "ahead":
      return at < of;
    case "behind":
      return at > of;
    case "right-ahead":
      return at === of - 1;
    case "right-behind":
      return at === of + 1;
    case "next-to":
      return Math.abs(at - of) === 1;
    default:
      return Math.abs(at - of) !== 1;
  }
}

/** happen applies the events to an order; undefined when a pass cannot happen in it. */
function happen(start: readonly number[], events: readonly ReadEvent[]): number[] | undefined {
  const line = [...start];
  for (const e of events) {
    if (e.does === "joins") line.push(e.who);
    else if (e.does === "leaves") line.splice(line.indexOf(e.who), 1);
    else if (e.does === "swaps") {
      const a = line.indexOf(e.who);
      const b = line.indexOf(e.whom);
      [line[a], line[b]] = [line[b]!, line[a]!];
    } else {
      const at = line.indexOf(e.who);
      const ahead = line.indexOf(e.whom);
      if (ahead > at) return undefined;
      line.splice(at, 1);
      line.splice(ahead, 0, e.who);
    }
  }
  return line;
}

const shift = (side: Side) => (side === "left" ? -1 : 1);

/** answerOf answers a question of one order, or says why that order has no answer. */
function answerOf(q: OrderQuestion, line: readonly number[], r: Read): Value | string {
  const people = r.start.people;
  const n = line.length;
  const at = (p: number, why: string): Value | string =>
    p >= 0 && p < n ? people[line[p]!]!.value : why;
  const ask = q.ask;
  if (ask === "first") return people[line[0]!]!.value;
  if (ask === "last") return people[line[n - 1]!]!.value;
  if (ask === "at-place") return people[line[r.fromRight ? n - r.place! : r.place! - 1]!]!.value;
  if (ask === "place-of") {
    const p = line.indexOf(r.child!);
    return { number: r.fromRight ? n - p : p + 1 };
  }
  const of = r.of!.map((o) => line.indexOf(o));
  const from = of[0]!;
  const first = people[line[from]!]!.value;
  const name = "thing" in first ? `the ${say(first)}` : say(first);
  const end = (side: Side) => `${name} stands at the ${side} end; no one stands on its ${side}`;
  switch (ask) {
    case "next-to":
      return at(from + shift(q.side!), end(q.side!));
    case "their-side": {
      const ours: Side = q.side === "left" ? "right" : "left";
      return at(from + shift(ours), `${name} has no one on their ${q.side}`);
    }
    case "two-steps": {
      let p = from;
      for (const step of q.steps!) {
        p += shift(step);
        if (p < 0 || p >= n) return `the steps from ${name} leave the row`;
      }
      return at(p, "");
    }
    case "how-many-beside":
      return { number: q.side === "left" ? from : n - 1 - from };
    default: {
      const [a, b] = [Math.min(...of), Math.max(...of)];
      if (q.count === true) return { number: b - a - 1 };
      if (b - a === 2) return people[line[a + 1]!]!.value;
      return b - a === 1
        ? "no one stands between them"
        : `${b - a - 1} stand between them; ask how many, with count`;
    }
  }
}

/** lineLength counts a line from one child's two places, or from the places of two children. */
function lineLength(g: OrderGivens): number {
  const both = g.fromFront! + g.fromBack!;
  if (g.between === undefined) return both - 1;
  return g.ahead === "fromFront" ? both + g.between : both - g.between - 2;
}

function solve(scene: LineScene | undefined, question: OrderQuestion, givens: OrderGivens): Proof {
  const reads = scene ? facts(scene) : [];
  if (question.ask === "line-length") return solved({ number: lineLength(givens) }, reads);
  if (question.ask === "from-other-end")
    return solved({ number: givens.length! - (givens.fromFront ?? givens.fromBack!) + 1 }, reads);
  if (question.ask === "between-places") {
    const [a, b] = placesOf(givens);
    return solved({ number: Math.abs(a! - b!) - 1 }, reads);
  }
  if (question.ask === "fewest-swaps") {
    const r = readSwaps(givens as Obj, question as Obj, scene, [])!;
    return solved({ number: fewestSwaps(r.from, r.to, question.swap === "any") }, reads);
  }
  const r = readGivens(question.ask, givens, scene, [], question as unknown as Obj)!;
  const answers = new Map<string, Value>();
  const none = new Set<string>();
  let fitting = 0;
  for (const fill of permutations(r.start.fills)) {
    let k = 0;
    const start = r.start.slots.map((s) => s ?? fill[k++]!);
    if (!r.clues.every(({ when, clue }) => (when && !keeps(start, when)) || keeps(start, clue)))
      continue;
    const line = happen(start, r.events);
    if (!line) continue;
    fitting++;
    const value = answerOf(question, line, r);
    if (typeof value === "string") none.add(value);
    else answers.set(keyOf(value), value);
  }
  if (fitting === 0) return unsolved("no order keeps every clue and lets every pass happen", reads);
  if (none.size > 0) return unsolved([...none].join("; "), reads);
  const found = [...answers.values()];
  if (found.length === 1) return solved(found[0]!, reads);
  return unsolved(
    `${fitting} orders keep every clue, and they answer ${found.map(say).join(" or ")}`,
    reads,
    found,
  );
}

/** The facts of a row are its things and their labels. */
function facts(scene: LineScene): string[] {
  return [
    ...(scene.things ?? []).map((_, i) => `things[${i}]`),
    ...(scene.labels ?? []).flatMap((l, i) => (l === "" ? [] : [`labels[${i}]`])),
  ];
}

/**
 * orderSolver joins the clues about an order of children or animals: the
 * questions of OrderQuestion, the start order read from a row of a line or
 * told in givens.children.
 */
export const orderSolver: Solver<LineScene, OrderQuestion, OrderGivens> = {
  name: "order",
  kinds: ["line"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
