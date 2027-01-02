// The question talk-day of signs: what was said on days of the week by speakers each of whom lies on
// some weekdays and tells the truth on the others.

import { dayWords, type Weekday, weekdays } from "../kinds/calendar.ts";
import type { GridScene } from "../kinds/grid.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { notTwice } from "./enumerate-scenes.ts";
import { type Proof, solved, unsolved } from "./proof.ts";
import type { SignsAsking, SignsRead } from "./signs-scenes.ts";

/**
 * Said is one sentence of `talk-day`: by, who says it; on, 0 to 6, how many days after the first talk
 * it is said, 0 when left out; and one of:
 *
 * - of, off and lies: that on the day off days from that one, -3 to 3, 0 when left out, the speaker
 *   of, by himself or another, lies, true, or tells the truth, false. "Yesterday I lied", said by Rio,
 *   is `{"by": "Rio", "of": "Rio", "off": -1, "lies": true}`;
 * - is, one to six weekdays: that the day it is said on is one of them;
 * - lies-on, one to six weekdays: that the one day of the week on which the speaker himself lies is
 *   one of them. He must lie on one day alone.
 */
export type Said = { by: string; on?: number } & (
  | { of: string; off?: number; lies: boolean }
  | { is: Weekday[] }
  | { "lies-on": Weekday[] }
);

/**
 * The givens of `talk-day`: said, one to five sentences, no two the same; and lies, left out where a
 * scene shows it: for each of one to three speakers, by the name, up to 20 characters, the weekdays on
 * which he lies, each once, by their first three letters, as ["Mon", "Wed"], none as []; or how many
 * they are, 1 to 3, where nobody knows which. Everybody in lies speaks or is spoken of.
 */
export type TalkDayGivens = { lies?: Record<string, Weekday[] | number>; said: Said[] };

/**
 * `talk-day`: on a day on which a speaker lies all he says is false, and on any other day it is true. It
 * reads givens.lies, or a scene of grid, rows and cells alone: one to three rows, rowLabels the
 * speakers, seven columns, colLabels the weekdays by their first three letters, each once, and every
 * cell filled, all in one colour, on a day on which the speaker lies, or empty. Each of the seven days
 * for the first talk, with every choice of the days that are not known, is tried. What it asks is want:
 *
 * - `day`: the weekday of the first talk, a text, its whole English name, "Thursday".
 * - `lying-day`: the one weekday on which the one speaker lies whose day is not known, lies 1, a text,
 *   its whole English name. The days of all the others are told.
 * - `how-many`: on how many of the seven days all of it can be said, the first talk on that day, a
 *   number from 0. The lying days of all are told.
 *
 * day and lying-day are not proved where several days fit, those days the candidates, and have no answer
 * where none does. A row of the scene that nobody in said names is a fact not read.
 */
export type TalkDayQuestion = { ask: "talk-day"; want: "day" | "lying-day" | "how-many" };

const wants = ["day", "lying-day", "how-many"] as const;
const forms = ["lies", "is", "lies-on"] as const;
const nameMost = 20;

// --- the check ---------------------------------------------------------------

/** checkDays reads a list of weekdays, each once. */
function checkDays(value: unknown, path: string, problems: Problems, least: number, most: number) {
  const days = list(value, path, problems, least, most);
  days.forEach((d, i) => {
    oneOf(d, weekdays, `${path}[${i}]`, problems);
    if (days.indexOf(d) !== i) problems.push(`${path}[${i}]: ${String(d)} stands twice`);
  });
}

function checkTable(scene: GridScene, problems: Problems): void {
  for (const m of Object.keys(scene))
    if (!["kind", "cells", "rowLabels", "colLabels"].includes(m))
      problems.push(`${m}: talk-day reads the rows of the speakers and their cells alone`);
  const { cells, rowLabels: names = [], colLabels: days = [] } = scene;
  if (cells.length > 3) problems.push("cells: talk-day reads one to three rows, a speaker each");
  if (names.length !== cells.length || names.includes("") || new Set(names).size < names.length)
    problems.push("rowLabels: must name the speaker of each row, no two the same");
  if (days.length !== 7 || weekdays.some((d) => !days.includes(d)))
    problems.push(`colLabels: must be the seven weekdays, ${weekdays.join(", ")}`);
  const fills = new Set<string>();
  cells.forEach((row, r) => {
    row.forEach((cell, c) => {
      if (cell === "") return;
      const filled = typeof cell === "object" && cell !== null ? cell : undefined;
      if (!filled || Object.keys(filled).some((m) => m !== "fill"))
        problems.push(`cells[${r}][${c}]: must be empty, "", or filled on a day of lies`);
      else if (filled.fill !== undefined) fills.add(filled.fill);
    });
  });
  if (fills.size > 1) problems.push("cells: the days of lies are all filled in one colour");
}

/** checkLies reads the speakers of the givens, and who of them lies on days that are not known. */
function checkLies(value: unknown, problems: Problems): void {
  if (!isObj(value)) {
    problems.push(
      'givens.lies: must say when each speaker lies, as {"Kit": ["Mon", "Wed"]} or {"robot": 1}',
    );
    return;
  }
  const names = Object.keys(value);
  if (names.length < 1 || names.length > 3) problems.push("givens.lies: must name one to three");
  for (const name of names) {
    if (name.trim() === "" || [...name].length > nameMost)
      problems.push(`givens.lies: a name is a text of 1 to ${nameMost} characters`);
    if (Array.isArray(value[name])) checkDays(value[name], `givens.lies.${name}`, problems, 0, 7);
    else int(value[name], `givens.lies.${name}`, problems, 1, 3);
  }
}

/** howMany is on how many days of the week each speaker lies. */
function howMany(lies: Lies): Map<string, number> {
  return new Map(
    [...lies].map(([name, days]) => [name, typeof days === "number" ? days : days.length]),
  );
}

function checkSaid(value: unknown, path: string, lies: Lies, problems: Problems): void {
  const form = isObj(value) ? forms.filter((f) => value[f] !== undefined) : [];
  if (!isObj(value) || form.length !== 1) {
    problems.push(
      `${path}: must hold by and one of lies, is and lies-on, as {"by": "Rio", "of": "Rio", "off": -1, "lies": true}`,
    );
    return;
  }
  const f = form[0]!;
  const more = f === "lies" ? ["of", "off"] : [];
  only(value, ["by", "on", f, ...more], path, problems, `a sentence with ${f}`);
  const known = (name: unknown, at: string) => {
    if (typeof name !== "string" || !lies.has(name))
      problems.push(`${path}.${at}: must be one of the speakers: ${[...lies.keys()].join(", ")}`);
  };
  known(value.by, "by");
  if (value.on !== undefined) int(value.on, `${path}.on`, problems, 0, 6);
  if (f !== "lies") checkDays(value[f], `${path}.${f}`, problems, 1, 6);
  else {
    known(value.of, "of");
    if (value.off !== undefined) int(value.off, `${path}.off`, problems, -3, 3);
    if (typeof value.lies !== "boolean") problems.push(`${path}.lies: must be true or false`);
  }
  const days = howMany(lies).get(value.by as string) ?? 1;
  if (f === "lies-on" && days !== 1)
    problems.push(`${path}.lies-on: speaks of one day of lies, and ${value.by} has ${days}`);
}

/** written is a sentence in one form, whatever is left out of it and in whatever order its days stand. */
function written(s: Said): unknown[] {
  const head = [s.by, s.on ?? 0];
  if ("of" in s) return [...head, s.of, s.off ?? 0, s.lies];
  return "is" in s
    ? [...head, "is", ...s.is.toSorted()]
    : [...head, "on", ...s["lies-on"].toSorted()];
}

function check(q: Obj, g: Obj, scene: SignsRead | undefined, problems: Problems): void {
  const before = problems.length;
  const want = oneOf(q.want, wants, "question.want", problems);
  if (scene) {
    if (g.lies !== undefined) problems.push("givens.lies: the scene shows when each speaker lies");
    checkTable(scene as GridScene, problems);
  } else checkLies(g.lies, problems);
  const said = list(g.said, "givens.said", problems, 1, 5);
  if (problems.length > before) return;
  const lies = liesOf(g as TalkDayGivens, scene as GridScene | undefined);
  said.forEach((s, i) => {
    checkSaid(s, `givens.said[${i}]`, lies, problems);
  });
  if (problems.length > before) return;
  notTwice((said as Said[]).map(written), "givens.said", problems);
  const named = namedIn(said as Said[]);
  for (const name of Object.keys(g.lies ?? {}))
    if (!named.has(name)) problems.push(`givens.lies.${name}: nobody says anything of ${name}`);
  const unknown = [...lies.values()].filter((days) => typeof days === "number");
  if (want === "how-many" && unknown.length > 0)
    problems.push("givens.lies: how-many needs the days on which each speaker lies, not how many");
  if (want === "lying-day" && (unknown.length !== 1 || unknown[0] !== 1))
    problems.push("givens.lies: lying-day needs one speaker with lies 1, and the days of the rest");
}

// --- the answer --------------------------------------------------------------

/** Lies is for each speaker the days of the week on which he lies, from Monday, 0, or how many they are. */
type Lies = Map<string, number[] | number>;

/** namedIn is who speaks or is spoken of. */
const namedIn = (said: readonly Said[]): Set<string> =>
  new Set(said.flatMap((s) => ("of" in s ? [s.by, s.of] : [s.by])));

function liesOf(g: TalkDayGivens, scene: GridScene | undefined): Lies {
  const placed = (days: readonly Weekday[]) => days.map((d) => weekdays.indexOf(d));
  if (!scene)
    return new Map(
      Object.entries(g.lies!).map(([name, days]) => [
        name,
        typeof days === "number" ? days : placed(days),
      ]),
    );
  const filled = (r: number) =>
    scene.colLabels!.filter((_, c) => {
      const cell = scene.cells[r]![c]!;
      return typeof cell === "object" && cell.fill !== undefined;
    });
  return new Map(scene.rowLabels!.map((name, r) => [name, placed(filled(r) as Weekday[])]));
}

/** setsOf lists every set of so many days of the week. */
function setsOf(size: number, from = 0): number[][] {
  if (size === 0) return [[]];
  return [0, 1, 2, 3, 4, 5, 6].flatMap((d) =>
    d < from ? [] : setsOf(size - 1, d + 1).map((rest) => [d, ...rest]),
  );
}

/** Week is one way it may be: the day of the first talk, and the days on which each speaker lies. */
type Week = { first: number; lies: ReadonlyMap<string, readonly number[]> };

function weeksOf(lies: Lies): Week[] {
  let ways: [string, readonly number[]][][] = [[]];
  for (const [name, days] of lies) {
    const sets = typeof days === "number" ? setsOf(days) : [days];
    ways = ways.flatMap((way) => sets.map((set) => [...way, [name, set] as [string, number[]]]));
  }
  return weekdays.flatMap((_, first) => ways.map((way) => ({ first, lies: new Map(way) })));
}

/** canSay tells whether the speaker can say it that week: a lie on a day of lies, the truth on another. */
function canSay(s: Said, { first, lies }: Week): boolean {
  const today = (first + (s.on ?? 0)) % 7;
  const among = (days: readonly Weekday[], day: number) => days.includes(weekdays[day]!);
  let truth: boolean;
  if ("is" in s) truth = among(s.is, today);
  else if ("lies-on" in s) truth = among(s["lies-on"], lies.get(s.by)![0]!);
  else truth = lies.get(s.of)!.includes((today + (s.off ?? 0) + 7) % 7) === s.lies;
  return lies.get(s.by)!.includes(today) !== truth;
}

function solve({ want }: TalkDayQuestion, g: TalkDayGivens, scene: SignsRead | undefined): Proof {
  const table = scene as GridScene | undefined;
  const lies = liesOf(g, table);
  const named = namedIn(g.said);
  const reads = (table?.rowLabels ?? []).flatMap((name, r) =>
    named.has(name) ? [`cells[${r}]`] : [],
  );
  const fit = weeksOf(lies).filter((week) => g.said.every((s) => canSay(s, week)));
  if (want === "how-many") return solved({ number: fit.length }, reads);
  const hidden = [...lies].find(([, days]) => typeof days === "number")?.[0];
  const days = new Set(fit.map((w) => (want === "day" ? w.first : w.lies.get(hidden!)![0]!)));
  const found = weekdays.filter((_, d) => days.has(d)).map((d) => ({ text: dayWords[d] }));
  if (found.length === 1) return solved(found[0]!, reads);
  if (found.length === 0) return unsolved("on no day of the week can all of it be said", reads);
  return unsolved(`several days fit: ${found.map((d) => d.text).join(", ")}`, reads, found);
}

export const talkDay: SignsAsking<TalkDayQuestion, TalkDayGivens> = {
  members: ["want"],
  takes: ["lies", "said"],
  reads: ["grid"],
  check,
  solve,
};
