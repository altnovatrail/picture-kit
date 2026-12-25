import { int, isObj, list, type Obj, only, type Problems, text } from "../read.ts";
import { type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf } from "./question.ts";

/**
 * A fact about ages the statement tells, every age a whole number of years. A time is now, or
 * `in` years from now, or `ago` years before now, never both.
 *
 * - `{who, age}`: who is age at the time.
 * - `{who, older, by}`: who is by years older than older, at every time; by 0 for twins.
 * - `{sum, is}`: the ages of the people of sum add up to is at the time.
 * - `{who, as-old-as}`: who, at the time, is as old as as-old-as is now.
 * - `{who, times, of}`: who, at the time, is times times as old as of at that same time, times 2 to 9.
 */
export type AgesClue =
  | { who: string; age: number; in?: number; ago?: number }
  | { who: string; older: string; by: number }
  | { sum: string[]; is: number; in?: number; ago?: number }
  | { who: string; "as-old-as": string; in?: number; ago?: number }
  | { who: string; times: number; of: string; in?: number; ago?: number };

/** The givens of ages: the people the statement names, and its clues. */
export type AgesGivens = { people: string[]; clues: AgesClue[] };

/** The time a question asks of: now, or in or ago so many years. */
type When = { in?: number; ago?: number };

/**
 * The questions of ages, told in words, which no scene draws. A world gives every person a whole
 * age now from 1 to 100; the worlds that keep every clue, and in which every person a clue or the
 * question names is at least 1 year old at the time it names, are tried one by one, and an answer
 * is proved when every one of them gives it.
 *
 * - `age`: how old who is at the time, a number.
 * - `age-gap`: how many years older a is than b at the time, a number; a no older than b has no
 *   answer.
 * - `sum-of-ages`: what the ages of the people of of add up to at the time, a number up to 400.
 * - `years-until`: in how many years who is age, or the ages of the people of sum add up to is, 2
 *   to 400, or who is times times as old as of, times 2 to 9, a number from 1; a time not reached in
 *   whole years from now, or one when who would be over 100, has no answer. Dad 33 and Nia 3: Dad is
 *   4 times as old as Nia in 7 years.
 * - `years-ago`: how many years ago who was age, or the ages of sum added up to is, or who was times
 *   times as old as of, a number from 1, everyone it names at least 1 year old then.
 *
 * Nobody of a sum is over 100 at the time asked: when someone would be in every world, there is no
 * answer. Where someone would be in some of the worlds alone, their answers count too, for no
 * statement tells of that limit: an answer that only the limit singles out is not proved.
 */
export type AgesQuestion =
  | ({ ask: "age"; who: string } & When)
  | ({ ask: "age-gap"; a: string; b: string } & When)
  | ({ ask: "sum-of-ages"; of: string[] } & When)
  | ({ ask: "years-until" } & Until)
  | ({ ask: "years-ago" } & Until);

/**
 * What a question of years waits for, one of three: who to be age; the ages of sum to add up to is;
 * who to be times times as old as of.
 */
type Until = {
  who?: string;
  age?: number;
  sum?: string[];
  is?: number;
  times?: number;
  of?: string;
};

const members = {
  age: ["who", "in", "ago"],
  "age-gap": ["a", "b", "in", "ago"],
  "sum-of-ages": ["of", "in", "ago"],
  "years-until": ["who", "age", "sum", "is", "times", "of"],
  "years-ago": ["who", "age", "sum", "is", "times", "of"],
} as const;

const oldest = 100;
const mostPeople = 4;
/** The most the ages of all the people add up to. */
const mostSum = mostPeople * oldest;
const mostClues = 3;
const mostYears = 50;
/** The most worlds tried before the search stops. */
const tries = 200000;

/** shiftOf is how many years a time lies after now: in years, or ago years before. */
const shiftOf = (w: When): number => (w.in ?? 0) - (w.ago ?? 0);

/** namesOf lists the people a clue or a question names. */
function namesOf(o: Obj): string[] {
  const one = ["who", "older", "as-old-as", "a", "b", "of"].flatMap((m) =>
    typeof o[m] === "string" ? [o[m] as string] : [],
  );
  const many = ["sum", "of"].flatMap((m) => (Array.isArray(o[m]) ? (o[m] as string[]) : []));
  return [...one, ...many];
}

function checkWhen(o: Obj, path: string, problems: Problems): void {
  if (o.in !== undefined) int(o.in, `${path}.in`, problems, 1, mostYears);
  if (o.ago !== undefined) int(o.ago, `${path}.ago`, problems, 1, mostYears);
  if (o.in !== undefined && o.ago !== undefined)
    problems.push(`${path}.ago: a time is in some years or some years ago, not both`);
}

function checkPerson(value: unknown, path: string, people: readonly string[], problems: Problems) {
  if (typeof value !== "string" || !people.includes(value))
    problems.push(`${path}: must be one of givens.people`);
}

function checkGroup(value: unknown, path: string, people: readonly string[], problems: Problems) {
  const names = list(value, path, problems, 2, mostPeople);
  names.forEach((n, i) => {
    checkPerson(n, `${path}[${i}]`, people, problems);
    if (names.indexOf(n) < i) problems.push(`${path}[${i}]: is named twice`);
  });
}

/** checkTimes checks who, times and of: a person so many times as old as another. */
function checkTimes(o: Obj, path: string, people: readonly string[], problems: Problems): void {
  int(o.times, `${path}.times`, problems, 2, 9);
  checkPerson(o.of, `${path}.of`, people, problems);
  if (o.of !== undefined && o.of === o.who) problems.push(`${path}.of: is the same person as who`);
}

function checkClue(c: unknown, path: string, people: readonly string[], problems: Problems): void {
  if (!isObj(c)) {
    problems.push(`${path}: must be a clue, as {"who": "Mila", "age": 8}`);
    return;
  }
  if (c.sum !== undefined) {
    only(c, ["sum", "is", "in", "ago"], path, problems, "a clue of a sum");
    checkGroup(c.sum, `${path}.sum`, people, problems);
    int(c.is, `${path}.is`, problems, 2, mostSum);
    checkWhen(c, path, problems);
    return;
  }
  checkPerson(c.who, `${path}.who`, people, problems);
  if (c.older !== undefined) {
    only(c, ["who", "older", "by"], path, problems, "a clue of who is older");
    checkPerson(c.older, `${path}.older`, people, problems);
    if (c.older === c.who) problems.push(`${path}.older: is the same person as who`);
    int(c.by, `${path}.by`, problems, 0, oldest);
  } else if (c["as-old-as"] !== undefined) {
    only(c, ["who", "as-old-as", "in", "ago"], path, problems, "a clue of as old as");
    checkPerson(c["as-old-as"], `${path}.as-old-as`, people, problems);
    if (c["as-old-as"] === c.who) problems.push(`${path}.as-old-as: is the same person as who`);
    checkWhen(c, path, problems);
    if (c.in === undefined && c.ago === undefined)
      problems.push(`${path}.in: as-old-as compares a time with now; give in or ago`);
  } else if (c.times !== undefined || c.of !== undefined) {
    only(c, ["who", "times", "of", "in", "ago"], path, problems, "a clue of times as old");
    checkTimes(c, path, people, problems);
    checkWhen(c, path, problems);
  } else {
    only(c, ["who", "age", "in", "ago"], path, problems, "a clue of an age");
    int(c.age, `${path}.age`, problems, 1, oldest);
    checkWhen(c, path, problems);
  }
}

function checkAsk(q: Obj, ask: string, people: readonly string[], problems: Problems): void {
  if (ask === "years-until" || ask === "years-ago") {
    const byTimes = q.times !== undefined || q.of !== undefined;
    const byAge = q.age !== undefined || (q.who !== undefined && !byTimes);
    const bySum = q.sum !== undefined || q.is !== undefined;
    if ([byTimes, byAge, bySum].filter(Boolean).length !== 1) {
      problems.push(`question: ${ask} takes who and age, or sum and is, or who, times and of`);
      return;
    }
    if (byTimes) {
      checkPerson(q.who, "question.who", people, problems);
      checkTimes(q, "question", people, problems);
    } else if (byAge) {
      checkPerson(q.who, "question.who", people, problems);
      int(q.age, "question.age", problems, 1, oldest);
    } else {
      checkGroup(q.sum, "question.sum", people, problems);
      int(q.is, "question.is", problems, 2, mostSum);
    }
    return;
  }
  checkWhen(q, "question", problems);
  if (ask === "age") checkPerson(q.who, "question.who", people, problems);
  if (ask === "age-gap") {
    checkPerson(q.a, "question.a", people, problems);
    checkPerson(q.b, "question.b", people, problems);
    if (q.a === q.b) problems.push("question.b: is the same person as question.a");
  }
  if (ask === "sum-of-ages") checkGroup(q.of, "question.of", people, problems);
}

type World = Map<string, number>;

/**
 * keeps tells whether a world keeps a clue, everyone it names at least 1 year old at its time; the
 * as-old-as person of a clue is named now, at any time of the clue.
 */
function keeps(w: World, c: AgesClue): boolean {
  const at = (name: string, shift: number) => w.get(name)! + shift;
  if ("older" in c) return w.get(c.who)! === w.get(c.older)! + c.by;
  const shift = shiftOf(c);
  if ("as-old-as" in c) return at(c.who, shift) === w.get(c["as-old-as"])!;
  if (namesOf(c as Obj).some((name) => at(name, shift) < 1)) return false;
  if ("sum" in c) return c.sum.reduce((all, name) => all + at(name, shift), 0) === c.is;
  if ("times" in c) return at(c.who, shift) === c.times * at(c.of, shift);
  return at(c.who, shift) === c.age;
}

/**
 * worldsOf lists the worlds that keep every clue: people are given ages one at a time, the one a
 * clue fixes first, and a clue is tried once everyone it names has an age.
 */
function worldsOf(g: AgesGivens): { worlds: World[]; stopped: boolean } {
  const out: World[] = [];
  let count = 0;
  const w: World = new Map();
  const ready = (c: AgesClue) => namesOf(c as Obj).every((name) => w.has(name));
  const fixed = (name: string): number | undefined => {
    for (const c of g.clues) {
      if ("age" in c && c.who === name) return c.age - shiftOf(c);
      if ("older" in c && c.who === name && w.has(c.older)) return w.get(c.older)! + c.by;
      if ("older" in c && c.older === name && w.has(c.who)) return w.get(c.who)! - c.by;
      if ("as-old-as" in c && c.who === name && w.has(c["as-old-as"]))
        return w.get(c["as-old-as"])! - shiftOf(c);
      if ("as-old-as" in c && c["as-old-as"] === name && w.has(c.who))
        return w.get(c.who)! + shiftOf(c);
      if ("times" in c && c.who === name && w.has(c.of))
        return c.times * (w.get(c.of)! + shiftOf(c)) - shiftOf(c);
      if ("times" in c && c.of === name && w.has(c.who)) {
        const then = w.get(c.who)! + shiftOf(c);
        // Who's age then that times does not share gives of no whole age: 0, which no world holds.
        return then % c.times === 0 ? then / c.times - shiftOf(c) : 0;
      }
      if ("sum" in c && c.sum.includes(name) && c.sum.every((o) => o === name || w.has(o)))
        return (
          c.is - shiftOf(c) * c.sum.length - c.sum.reduce((all, o) => all + (w.get(o) ?? 0), 0)
        );
    }
    return undefined;
  };
  /** rangeOf bounds a person's age by every sum it is in: the others of the sum still free are 1 to 100 each. */
  const rangeOf = (name: string): [number, number] => {
    let least = 1;
    let most = oldest;
    for (const c of g.clues) {
      if (!("sum" in c) || !c.sum.includes(name)) continue;
      const free = c.sum.filter((o) => o !== name && !w.has(o)).length;
      const left =
        c.is - shiftOf(c) * c.sum.length - c.sum.reduce((all, o) => all + (w.get(o) ?? 0), 0);
      least = Math.max(least, left - oldest * free);
      most = Math.min(most, left - free);
    }
    return [least, most];
  };
  const place = (): boolean => {
    const left = g.people.filter((name) => !w.has(name));
    if (left.length === 0) {
      out.push(new Map(w));
      return true;
    }
    const known = left.find((name) => fixed(name) !== undefined);
    const name = known ?? left[0]!;
    const one = known === undefined ? undefined : fixed(known)!;
    const [least, most] = one === undefined ? rangeOf(name) : [one, one];
    const ages = Array.from({ length: Math.max(0, most - least + 1) }, (_, k) => least + k);
    for (const age of ages) {
      if (age < 1 || age > oldest) continue;
      if (++count > tries) return false;
      w.set(name, age);
      if (g.clues.every((c) => !ready(c) || keeps(w, c)) && !place()) return false;
      w.delete(name);
    }
    return true;
  };
  return { worlds: out, stopped: !place() };
}

/** yearsTo is how many years from now, or before now, who is times times as old as of, or why never. */
function yearsTo(w: World, q: { ask: string } & Until): number | string {
  const who = w.get(q.who!)!;
  const of = w.get(q.of!)!;
  const times = q.times!;
  // who + years = times * (of + years), and before now the years are below 0.
  const years = (who - times * of) / (times - 1);
  const until = q.ask === "years-until";
  if (!Number.isInteger(years) || (until ? years < 1 : years > -1))
    return `${q.who} is not ${times} times as old as ${q.of} a whole number of years ${until ? "from now" : "before now"}`;
  if (of + years < 1) return "someone it names was not yet 1 year old then";
  return tooOld(w, [q.who!], years) ?? Math.abs(years);
}

/** tooOld says who of the names would be over 100 so many years from now, if anyone. */
function tooOld(w: World, names: readonly string[], years: number): string | undefined {
  const name = names.find((n) => w.get(n)! + years > oldest);
  if (name === undefined) return undefined;
  return `${name} would be ${w.get(name)! + years} then, more than ${oldest}`;
}

/** The answer of a world where someone of a sum would be over 100, with who. */
type Old = { old: string; number: number };

/** answerIn is a world's answer to a question, with who would be too old for it, or why the world gives none. */
function answerIn(w: World, q: AgesQuestion): number | string | Old {
  const at = (name: string, shift: number) => w.get(name)! + shift;
  if (q.ask === "years-until" || q.ask === "years-ago") {
    if (q.times !== undefined) return yearsTo(w, q);
    const names = q.who === undefined ? q.sum! : [q.who];
    const target = q.who === undefined ? q.is! : q.age!;
    const now = names.reduce((all, name) => all + w.get(name)!, 0);
    const gap = q.ask === "years-until" ? target - now : now - target;
    if (gap < 1 || gap % names.length !== 0)
      return `the ${q.who === undefined ? "sum" : "age"} is not reached in whole years ${q.ask === "years-until" ? "from now" : "before now"}`;
    const years = gap / names.length;
    if (q.ask === "years-ago" && names.some((name) => at(name, -years) < 1))
      return "someone it names was not yet 1 year old then";
    const old = q.ask === "years-until" ? tooOld(w, names, years) : undefined;
    return old === undefined ? years : { old, number: years };
  }
  const shift = shiftOf(q);
  if (namesOf(q as unknown as Obj).some((name) => at(name, shift) < 1))
    return "someone it names is not yet 1 year old at the time asked";
  if (q.ask === "age") return at(q.who, shift);
  if (q.ask === "age-gap") {
    const gap = w.get(q.a)! - w.get(q.b)!;
    return gap > 0 ? gap : `${q.a} is no older than ${q.b}`;
  }
  const old = tooOld(w, q.of, shift);
  const sum = q.of.reduce((all, name) => all + at(name, shift), 0);
  return old === undefined ? sum : { old, number: sum };
}

function prove(givens: AgesGivens, question: AgesQuestion): Proof {
  const { worlds, stopped } = worldsOf(givens);
  if (stopped) return unsolved(`the search stopped after ${tries} tries`, []);
  if (worlds.length === 0) return unsolved("no ages keep every clue", []);
  const all = worlds.map((w) => answerIn(w, question));
  if (all.every((a) => typeof a === "object")) return unsolved(all[0]!.old, []);
  const why = all.find((a) => typeof a === "string");
  if (why !== undefined) return unsolved(why, []);
  const found = (all as (number | Old)[]).map((a) => (typeof a === "object" ? a.number : a));
  const distinct = [...new Set(found)].sort((a, b) => a - b);
  if (distinct.length === 1) return solved({ number: distinct[0]! }, []);
  return unsolved(
    `the ages that keep every clue answer ${distinct.slice(0, 3).join(", ")}${distinct.length > 3 ? " and more" : ""}`,
    [],
    distinct.map((number) => ({ number })),
  );
}

function check(question: unknown, givens: unknown, scene: unknown): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!isObj(givens)) {
    problems.push('givens: must be an object with people and clues, as {"people": ["Mila"], …}');
    return problems;
  }
  only(givens, ["people", "clues"], "givens", problems, "the givens of ages");
  const people = list(givens.people, "givens.people", problems, 1, mostPeople);
  people.forEach((p, i) => {
    text(p, `givens.people[${i}]`, problems, 12);
    if (people.indexOf(p) < i) problems.push(`givens.people[${i}]: is named twice`);
  });
  const names = people.filter((p): p is string => typeof p === "string");
  const clues = list(givens.clues, "givens.clues", problems, 1, mostClues);
  clues.forEach((c, i) => {
    checkClue(c, `givens.clues[${i}]`, names, problems);
  });
  if (!read) return problems;
  checkAsk(read.q, read.ask, names, problems);
  if (problems.length > 0 || scene !== undefined) return problems;
  const named = new Set([...clues.flatMap((c) => namesOf(c as Obj)), ...namesOf(read.q)]);
  names.forEach((name, i) => {
    if (!named.has(name))
      problems.push(`givens.people[${i}]: no clue and not the question names ${name}`);
  });
  if (problems.length > 0) return problems;
  const g = givens as AgesGivens;
  const q = read.q as unknown as AgesQuestion;
  const proof = prove(g, q);
  if (!proof.proved) return problems;
  g.clues.forEach((_, i) => {
    const without = prove({ ...g, clues: g.clues.filter((_, k) => k !== i) }, q);
    if (without.proved)
      problems.push(`givens.clues[${i}]: the answer holds without it; the task does not need it`);
  });
  return problems;
}

function solve(_scene: unknown, question: AgesQuestion, givens: AgesGivens): Proof {
  return prove(givens, question);
}

/** agesSolver answers the questions of AgesQuestion from the statement alone, so it reads no scene. */
export const agesSolver: Solver<unknown, AgesQuestion, AgesGivens> = {
  name: "ages",
  kinds: [],
  questions: Object.keys(members),
  check,
  facts: () => [],
  solve,
};
