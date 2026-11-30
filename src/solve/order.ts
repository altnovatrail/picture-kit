import type { LineScene } from "../kinds/line.ts";
import { isObject } from "../objects.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { checkThing, type Thing, wordOf } from "../things.ts";
import { type Proof, type Solver, say, solved, unsolved, type Value } from "./proof.ts";
import { askOf, flagOf } from "./question.ts";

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
 * the other; at and not-at put one in a place counted from the front, a
 * number or "last". An order of heights or ages is an order too: its front
 * is the tallest or the oldest, so "Ana is taller than Mei" is Ana ahead of Mei.
 */
export type OrderClue =
  | { who: Who; is: "ahead" | "behind" | "right-ahead" | "right-behind"; of: Who }
  | { who: Who; is: "at" | "not-at"; place: number | "last" };

/**
 * An event changes the line after the clues, in the order given: one passes
 * another who is ahead of it and takes that one's place, the others between
 * moving back one; one leaves the line; one new joins its end.
 */
export type OrderEvent =
  | { who: Who; does: "passes"; whom: Who }
  | { who: Who; does: "leaves" }
  | { who: Who; does: "joins" };

/**
 * The givens of an order. With no scene, children names everyone in the
 * order; with a scene, the row is the start order — its first thing the
 * front unless marker says that the first thing (an ice cream, a flag) only
 * marks the front and stands in no place —, and fill names who stands in
 * its question marks, in an order the clues decide. A label 1st, 2nd …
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
  /** line-length: one child's place counted from the front and from the back. */
  fromFront?: number;
  fromBack?: number;
};

/**
 * The questions about an order of children or animals, told by clues and
 * changed by events, each answered of the order after the events:
 *
 * - `first`, `last`: who is at the front or at the back — by name as a
 *   text, or a thing of the row with no name as a thing.
 * - `at-place`: who is at givens.place, counted from the front.
 * - `place-of`: the place of givens.child counted from the front, a number.
 * - `line-length`: how many stand in a line where one child is
 *   givens.fromFront from the front and givens.fromBack from the back, a
 *   number; it reads no scene and takes no other givens.
 *
 * The solver tries every order of the children, or every way to fill the
 * row's question marks, that keeps every clue and lets every pass happen,
 * and proves an answer that holds in all of them; when they answer
 * differently, it cannot be told, and its candidates are those answers. The
 * search runs over at most six in an order (720 orders), with at most eight
 * clues and four events.
 */
export type OrderQuestion = {
  ask: "first" | "last" | "at-place" | "place-of" | "line-length";
};

const members = {
  first: [],
  last: [],
  "at-place": [],
  "place-of": [],
  "line-length": [],
} as const;

const most = 6;
const clueMost = 8;
const eventMost = 4;
const relations = ["ahead", "behind", "right-ahead", "right-behind", "at", "not-at"] as const;
const doings = ["passes", "leaves", "joins"] as const;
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

const keyOf = (v: Value) => JSON.stringify(v);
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
      return t !== undefined && JSON.stringify(t) === JSON.stringify(v.thing);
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

type ReadClue =
  | { who: number; is: "ahead" | "behind" | "right-ahead" | "right-behind"; of: number }
  | { who: number; is: "at" | "not-at"; place: number | "last" };
type ReadEvent =
  | { who: number; does: "passes"; whom: number }
  | { who: number; does: "leaves" }
  | { who: number; does: "joins" };

/** What the check read of the givens, for solve: the start, the clues, the events, the asked. */
type Read = {
  start: Start;
  clues: ReadClue[];
  events: ReadEvent[];
  place?: number;
  child?: number;
};

function readClues(g: Obj, start: Start, problems: Problems): ReadClue[] {
  if (g.clues === undefined) return [];
  const out: ReadClue[] = [];
  const all = start.people.map((_, i) => i);
  const n = start.slots.length;
  list(g.clues, "givens.clues", problems, 1, clueMost).forEach((c, i) => {
    const path = `givens.clues[${i}]`;
    if (!isObj(c)) {
      problems.push(`${path}: must be a clue, as {"who": "Ana", "is": "ahead", "of": "Mei"}`);
      return;
    }
    const before = problems.length;
    const is = oneOf(c.is, relations, `${path}.is`, problems);
    if (problems.length > before) return;
    const place = is === "at" || is === "not-at";
    only(c, ["who", "is", place ? "place" : "of"], path, problems, `a clue ${is}`);
    const who = checkWho(c.who, `${path}.who`, problems)
      ? find(c.who as Who, start.people, all, `${path}.who`, problems)
      : undefined;
    if (place) {
      if (c.place !== "last") int(c.place, `${path}.place`, problems, 1, n);
      if (who !== undefined && problems.length === before)
        out.push({ who, is, place: c.place as number | "last" });
      return;
    }
    const of = checkWho(c.of, `${path}.of`, problems)
      ? find(c.of as Who, start.people, all, `${path}.of`, problems)
      : undefined;
    if (who !== undefined && who === of) problems.push(`${path}.of: is the same as who`);
    if (who !== undefined && of !== undefined && problems.length === before)
      out.push({ who, is: is as "ahead", of });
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
    only(
      e,
      ["who", "does", ...(does === "passes" ? ["whom"] : [])],
      path,
      problems,
      `an event ${does}`,
    );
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
      out.push({ who, does, whom });
  });
  return { events: out, in: inLine };
}

function readGivens(
  ask: OrderQuestion["ask"],
  givens: unknown,
  scene: LineScene | undefined,
  problems: Problems,
): Read | undefined {
  const g: Obj = givens === undefined ? {} : isObj(givens) ? givens : {};
  if (givens !== undefined && !isObj(givens)) {
    problems.push("givens: must be an object");
    return undefined;
  }
  if (ask === "line-length") {
    only(g, ["fromFront", "fromBack"], "givens", problems, "the givens of line-length");
    if (scene) problems.push("scene: line-length reads no scene; the statement tells the places");
    int(g.fromFront, "givens.fromFront", problems, 1, 12);
    int(g.fromBack, "givens.fromBack", problems, 1, 12);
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

function check(question: unknown, givens: unknown, scene: LineScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  readGivens(read.ask, givens, scene, problems);
  return problems;
}

/** keeps tells whether an order keeps a clue. */
function keeps(line: readonly number[], clue: ReadClue): boolean {
  const at = line.indexOf(clue.who);
  if ("place" in clue) {
    const place = clue.place === "last" ? line.length - 1 : clue.place - 1;
    return clue.is === "at" ? at === place : at !== place;
  }
  const of = line.indexOf(clue.of);
  switch (clue.is) {
    case "ahead":
      return at < of;
    case "behind":
      return at > of;
    case "right-ahead":
      return at === of - 1;
    default:
      return at === of + 1;
  }
}

/** happen applies the events to an order; undefined when a pass cannot happen in it. */
function happen(start: readonly number[], events: readonly ReadEvent[]): number[] | undefined {
  const line = [...start];
  for (const e of events) {
    if (e.does === "joins") line.push(e.who);
    else if (e.does === "leaves") line.splice(line.indexOf(e.who), 1);
    else {
      const at = line.indexOf(e.who);
      const ahead = line.indexOf(e.whom);
      if (ahead > at) return undefined;
      line.splice(at, 1);
      line.splice(ahead, 0, e.who);
    }
  }
  return line;
}

function answerOf(ask: OrderQuestion["ask"], line: readonly number[], r: Read): Value {
  const people = r.start.people;
  if (ask === "first") return people[line[0]!]!.value;
  if (ask === "last") return people[line[line.length - 1]!]!.value;
  if (ask === "at-place") return people[line[r.place! - 1]!]!.value;
  return { number: line.indexOf(r.child!) + 1 };
}

function solve(scene: LineScene | undefined, question: OrderQuestion, givens: OrderGivens): Proof {
  const reads = scene ? facts(scene) : [];
  if (question.ask === "line-length")
    return solved({ number: givens.fromFront! + givens.fromBack! - 1 }, reads);
  const r = readGivens(question.ask, givens, scene, [])!;
  const answers = new Map<string, Value>();
  let fitting = 0;
  for (const fill of permutations(r.start.fills)) {
    let k = 0;
    const start = r.start.slots.map((s) => s ?? fill[k++]!);
    if (!r.clues.every((c) => keeps(start, c))) continue;
    const line = happen(start, r.events);
    if (!line) continue;
    fitting++;
    const value = answerOf(question.ask, line, r);
    answers.set(keyOf(value), value);
  }
  if (fitting === 0) return unsolved("no order keeps every clue and lets every pass happen", reads);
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
