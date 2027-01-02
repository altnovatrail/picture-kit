// The question by-answers of enumerate: a hidden number, card or shape, asked about by yes and no of
// people each of whom always lies or never does.

import type { GridScene } from "../kinds/grid.ts";
import type { LineScene } from "../kinds/line.ts";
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
import { sameThing, type Thing, wordOf } from "../things.ts";
import { checkClue, checkTogether, keeps, type NumberClue } from "./clues.ts";
import {
  type AskedScene,
  type Asking,
  cardNumber,
  cardReads,
  checkCard,
  notTwice,
  rowAlone,
} from "./enumerate-scenes.ts";
import { type Offered, type Proof, several, solved, unsolved } from "./proof.ts";
import {
  checkTest,
  onShapes,
  passes,
  type Sortable,
  type SortTest,
  sortableOf,
} from "./sorting.ts";

/** A clue of what is hidden, in `by-answers`: of a number, a clue (NumberClue) but those of a digit's place and a try at a code; of a shape, `{"color": "red"}` or `{"shape": "circle"}`. */
export type HiddenClue = NumberClue;

/**
 * What is asked in `by-answers`, and through whom: by, one to five names of givens.people, who passes
 * it on to whom: `["Ida"]` is asked for Ida's own answer, `["Ida", "Jon"]` what Ida says that Jon
 * would say, `["Ida", "Ida"]` what she says she would say herself; and either keep, whether what is
 * hidden keeps the clue, or liar, true, whether the last of by lies.
 */
export type AskedThrough = { by: string[] } & ({ keep: HiddenClue } | { liar: true });

/**
 * The givens of `by-answers`: people, one to five different names of up to 20 characters; liars, how
 * many of them lie, 0 to all, left out where any number may; from and to, the least and the most that
 * the hidden number may be, 1 to 10 000, left out where a scene shows what may be hidden or no clue
 * asks about it. And answers, one to six of AskedThrough, each with said, "yes" or "no"; or, for want
 * question, in its place ask, two to five of AskedThrough, each with its text, up to 40 characters, as
 * the options of the task write it, and goal, the clue of which one wants to know whether the hidden
 * one keeps it, left out where one wants to know whether the one person lies.
 */
export type ByAnswersGivens = {
  people?: string[];
  liars?: number;
  from?: number;
  to?: number;
  answers?: (AskedThrough & { said: "yes" | "no" })[];
  ask?: (AskedThrough & { text: string })[];
  goal?: HiddenClue;
};

/**
 * `by-answers`: each of givens.people always lies or never does, and a liar turns what he passes on
 * round once, each time he stands in by. want, hidden when it is left out, is what fits every answer:
 *
 * - `hidden`: the hidden number, a number, or the hidden shape, a thing. Of 1 to 9, where one of Ida
 *   and Jon lies and Ida says that Jon would say "yes" to more than 5 and to even, and "no" to shared
 *   by 3, it is 3. Not proved where several fit, the ten first at most its candidates.
 * - `who`: the one name that is sure to be a liar's, a text. Where none is sure it is not proved, the
 *   names that may be liars' its candidates, and where several are it has no answer.
 * - `question`: the text of the one question of givens.ask whose yes or no tells for sure whether the
 *   hidden one keeps givens.goal, or, with no goal and one person, whether he lies, a text. It has no
 *   answer where none tells it, or several do. Where the task offers texts, they are those of ask.
 *
 * It reads, and then every one of them may be hidden, a scene of line, style row, or a grid with no
 * walls, path, fills or labels, of 4 to 12 different number cards from 0 to 10 000 or 4 to 12 different
 * coloured shapes with no label, a grid also of numbers written in its cells; or the givens alone. It
 * has no answer where nothing fits. A clue that all that may be hidden keep, or none, is allowed:
 * its answer is known beforehand and tells of the speaker; a goal is no such clue. It refuses a
 * scene or a range that no clue asks about, and an answer told twice.
 */
export type ByAnswersQuestion = { ask: "by-answers"; want?: "hidden" | "who" | "question" };

const wants = ["hidden", "who", "question"] as const;

/** Hidden is one thing that may be hidden: a number, or a shape as its scene draws it. */
export type Hidden = { value: Sortable; thing?: Thing };

/** cellsOf are the things and the texts of a grid's cells, each with its path, or what is no such cell. */
function cellsOf(scene: GridScene): { path: string; thing: Thing | undefined }[] {
  return scene.cells.flatMap((row, r) =>
    row.flatMap((cell, c) => {
      if (cell === null) return [];
      const path = `cells[${r}][${c}]`;
      if (typeof cell === "string") return [{ path, thing: cell ? { card: cell } : undefined }];
      if (cell.fill !== undefined) return [{ path, thing: undefined }];
      return [{ path, thing: cell.text === undefined ? cell.thing : { card: cell.text } }];
    }),
  );
}

/** What a scene that shows what may be hidden is, a row or a grid. */
type Shown = LineScene | GridScene;

const shownOf = (scene: Shown) =>
  scene.kind === "line"
    ? scene.things!.map((thing, i) => ({ path: `things[${i}]`, thing }))
    : cellsOf(scene);

/** shownFacts are the paths of all that may be hidden, as a row or a grid shows it. */
export const shownFacts = (scene: Shown): string[] =>
  scene.kind === "line" ? cardReads(scene) : cellFacts(scene);

/** hiddenIn lists what may be hidden, as a checked row or grid shows it. */
export const hiddenIn = (scene: Shown): Hidden[] =>
  shownOf(scene).map(({ thing }) =>
    typeof thing === "object" && "card" in thing
      ? { value: cardNumber(thing.card)! }
      : { value: sortableOf(thing!)!, thing: thing! },
  );

/** cellFacts are the cells of a grid, each of which shows one thing that may be hidden. */
export const cellFacts = (scene: GridScene): string[] => cellsOf(scene).map(({ path }) => path);

/** hiddenOf lists what may be hidden, drawn or told. */
function hiddenOf(g: ByAnswersGivens, scene: AskedScene | undefined): Hidden[] {
  if (scene) return hiddenIn(scene as Shown);
  if (g.from === undefined) return [];
  return Array.from({ length: g.to! - g.from + 1 }, (_, i) => ({ value: g.from! + i }));
}

/** holds tells whether what may be hidden keeps a clue of its own sort. */
const holds = (clue: HiddenClue, { value }: Hidden): boolean =>
  typeof value === "number" ? keeps(clue, value) : passes(clue as SortTest, value);

/** Case is one way it may be: what is hidden, if that is asked about, and which of the people lie. */
type Case = { hidden: Hidden | undefined; liars: ReadonlySet<string> };

/** answerOf is the answer, yes as true, that comes back through those of by, each liar turning it round. */
function answerOf(asked: AskedThrough, { hidden, liars }: Case): boolean {
  const truth = "keep" in asked ? holds(asked.keep, hidden!) : liars.has(asked.by.at(-1)!);
  return asked.by.reduce((said, name) => said !== liars.has(name), truth);
}

/** casesOf lists every way it may be before anybody answers. */
function casesOf(g: ByAnswersGivens, pool: readonly Hidden[]): Case[] {
  const people = g.people!;
  const crowds = Array.from(
    { length: 2 ** people.length },
    (_, set) => new Set(people.filter((_name, i) => (set >> i) & 1)),
  ).filter((liars) => g.liars === undefined || liars.size === g.liars);
  const hidden = pool.length === 0 ? [undefined] : pool;
  return hidden.flatMap((h) => crowds.map((liars) => ({ hidden: h, liars })));
}

// --- the check ---------------------------------------------------------------

/** The numbers or the shapes that may be hidden, as the check reads them: the ends of the numbers, or "shapes". */
type Pool = readonly [number, number] | "shapes" | undefined;

function checkClueOf(clue: unknown, pool: Pool, path: string, problems: Problems): void {
  const before = problems.length;
  if (pool === "shapes") {
    if (checkTest(clue, path, problems) && !onShapes(clue as SortTest))
      problems.push(`${path}: a shape is asked about by its colour or its shape`);
    return;
  }
  checkClue(clue, undefined, path, problems);
  if (problems.length > before || !pool) return;
  const found: Problems = [];
  checkTogether([clue as NumberClue], { ends: pool }, "", found);
  // The path of a clue alone, in the place of its place in the list of one.
  for (const p of found) problems.push(path + p.slice("[0]".length));
}

/**
 * checkShown reads what a scene shows that may be hidden, for a question, and tells whether it is
 * numbers or shapes: at least so many, at most 12, and no two alike but where the question lets them.
 */
export function checkShown(
  scene: Shown,
  ask: string,
  problems: Problems,
  { least = 4, alike = false } = {},
): Pool {
  const before = problems.length;
  if (scene.kind === "line") rowAlone(scene, ask, problems);
  else
    for (const m of Object.keys(scene))
      if (m !== "kind" && m !== "cells")
        problems.push(`${m}: ${ask} reads the cells of the grid alone`);
  if (problems.length > before) return undefined;
  const shown = shownOf(scene);
  if (shown.length < least || shown.length > 12)
    problems.push(
      `${scene.kind === "line" ? "things" : "cells"}: ${ask} reads ${least} to 12 cards or shapes`,
    );
  const isShape = (t: Thing | undefined) =>
    typeof t === "object" && "shape" in t && t.label === undefined;
  const shapes = shown.some(({ thing }) => isShape(thing));
  const numbers = shown.map(({ path, thing }) => {
    if (shapes ? !isShape(thing) : typeof thing !== "object" || !("card" in thing))
      problems.push(`${path}: ${ask} reads number cards alone, or coloured shapes alone`);
    else if (!shapes)
      return checkCard((thing as { card: string }).card, [0, largestNumber], path, problems);
    return 0;
  });
  if (problems.length > before) return undefined;
  if (alike) return shapes ? "shapes" : [Math.min(...numbers), Math.max(...numbers)];
  shown.forEach(({ path, thing }, i) => {
    const same = shapes
      ? shown.findIndex((o) => sameThing(o.thing!, thing!))
      : numbers.indexOf(numbers[i]!);
    if (same < i) problems.push(`${path}: shows ${wordOf(thing!)} as ${shown[same]!.path} does`);
  });
  return shapes ? "shapes" : [Math.min(...numbers), Math.max(...numbers)];
}

/** checkPool reads what may be hidden from the scene or the givens, or refuses it where no clue asks. */
function checkPool(
  g: Obj,
  scene: AskedScene | undefined,
  needed: boolean,
  problems: Problems,
): Pool {
  const ranged = g.from !== undefined || g.to !== undefined;
  if (!needed) {
    if (scene) problems.push("scene: no clue asks about what it shows");
    if (ranged) problems.push("givens.from: no clue asks about the hidden number");
    return undefined;
  }
  if (scene) {
    if (ranged) problems.push("givens.from: the scene shows what may be hidden");
    return checkShown(scene as Shown, "by-answers", problems);
  }
  const before = problems.length;
  const from = int(g.from, "givens.from", problems, 1, largestNumber);
  const to = int(g.to, "givens.to", problems, 1, largestNumber);
  if (problems.length === before && to <= from)
    problems.push(`givens.to: must be above givens.from, ${from}`);
  return problems.length > before ? undefined : [from, to];
}

/** checkAsked reads what is asked and through whom, with the member that each of a list adds. */
function checkAsked(
  value: unknown,
  path: string,
  more: "said" | "text",
  people: readonly unknown[],
  pool: Pool,
  problems: Problems,
): void {
  if (!isObj(value) || (value.keep === undefined) === (value.liar === undefined)) {
    problems.push(
      `${path}: must hold by and one of keep and liar, as {"by": ["Ida"], "keep": {"more-than": 5}, "${more}": "${more === "said" ? "yes" : "More than 5?"}"}`,
    );
    return;
  }
  only(value, ["by", "keep", "liar", more], path, problems, "what is asked");
  list(value.by, `${path}.by`, problems, 1, 5).forEach((name, i) => {
    if (!people.includes(name)) problems.push(`${path}.by[${i}]: must be one of givens.people`);
  });
  if (more === "said") oneOf(value.said, ["yes", "no"], `${path}.said`, problems);
  else text(value.text, `${path}.text`, problems, 40);
  if (value.liar !== undefined) {
    if (value.liar !== true) problems.push(`${path}.liar: must be true`);
  } else checkClueOf(value.keep, pool, `${path}.keep`, problems);
}

/** checkOffered holds the texts that a list of the givens reads to the texts that the task offers. */
export function checkOffered(
  asked: readonly { text: string }[],
  offered: Offered | undefined,
  problems: Problems,
  path = "givens.ask",
): void {
  const texts = asked.map((a) => a.text);
  texts.forEach((t, i) => {
    if (texts.indexOf(t) !== i) problems.push(`${path}[${i}].text: stands twice`);
  });
  const options = (offered?.options ?? []).flatMap((o) => ("text" in o ? [o.text] : []));
  if (options.length === 0) return;
  for (const [i, t] of texts.entries())
    if (!options.includes(t)) problems.push(`${path}[${i}].text: is no option of the task`);
  for (const t of options)
    if (!texts.includes(t)) problems.push(`${path}: the option "${t}" is not among them`);
}

function check(
  q: Obj,
  g: Obj,
  scene: AskedScene | undefined,
  problems: Problems,
  offered?: Offered,
): void {
  const want = q.want === undefined ? "hidden" : oneOf(q.want, wants, "question.want", problems);
  const people = list(g.people, "givens.people", problems, 1, 5);
  people.forEach((name, i) => {
    text(name, `givens.people[${i}]`, problems, 20);
    if (people.indexOf(name) !== i)
      problems.push(`givens.people[${i}]: ${String(name)} is named twice`);
  });
  if (g.liars !== undefined) int(g.liars, "givens.liars", problems, 0, people.length);
  const member = want === "question" ? "ask" : "answers";
  for (const m of want === "question" ? ["answers"] : ["ask", "goal"])
    if (g[m] !== undefined) problems.push(`givens.${m}: does not go with want ${want}`);
  const [least, most] = want === "question" ? [2, 5] : [1, 6];
  const asked = list(g[member], `givens.${member}`, problems, least, most);
  const clued = asked.some((a) => isObj(a) && a.keep !== undefined) || g.goal !== undefined;
  const pool = checkPool(g, scene, clued || want === "hidden", problems);
  asked.forEach((a, i) => {
    const more = want === "question" ? "text" : "said";
    checkAsked(a, `givens.${member}[${i}]`, more, people, pool, problems);
  });
  if (g.goal !== undefined) checkClueOf(g.goal, pool, "givens.goal", problems);
  else if (want === "question" && people.length !== 1)
    problems.push(
      "givens.goal: with none the question shows whether the one person lies; name one",
    );
  if (problems.length > 0) return;
  if (want === "hidden" && !clued)
    problems.push("givens.answers: none asks about what is hidden; give one with keep");
  if (want !== "question") notTwice(asked, "givens.answers", problems);
  if (want !== "question") return;
  checkOffered(asked as { text: string }[], offered, problems);
  if (problems.length > 0) return;
  const read = g as ByAnswersGivens;
  const goals = goalsOf(read, casesOf(read, hiddenOf(read, scene)));
  if (new Set(goals).size < 2)
    problems.push(
      read.goal
        ? "givens.goal: all that may be hidden keep it, or none, so nothing is to be found out"
        : "givens.liars: tells already whether the one person lies",
    );
}

// --- the answer --------------------------------------------------------------

/** goalsOf tells for each case what one wants to know: whether the goal is kept, or whether the one person lies. */
const goalsOf = ({ goal, people }: ByAnswersGivens, cases: readonly Case[]): boolean[] =>
  cases.map((c) => (goal ? holds(goal, c.hidden!) : c.liars.has(people![0]!)));

/** tells tells whether the yes and the no to a question each go with one value of what one wants to know. */
function tells(asked: AskedThrough, cases: readonly Case[], goals: readonly boolean[]): boolean {
  const known = new Map<boolean, boolean>();
  return cases.every((c, i) => {
    const said = answerOf(asked, c);
    if (!known.has(said)) known.set(said, goals[i]!);
    return known.get(said) === goals[i];
  });
}

function solve(
  { want = "hidden" }: ByAnswersQuestion,
  g: ByAnswersGivens,
  scene: AskedScene | undefined,
): Proof {
  const reads = scene?.kind === "grid" ? cellFacts(scene) : cardReads(scene);
  const cases = casesOf(g, hiddenOf(g, scene));
  if (want === "question") {
    const goals = goalsOf(g, cases);
    const right = g.ask!.filter((a) => tells(a, cases, goals)).map((a) => a.text);
    if (right.length === 1) return solved({ text: right[0]! }, reads);
    const which = right.map((t) => `"${t}"`).join(", ");
    return unsolved(
      right.length === 0 ? "no question tells it for sure" : `several questions tell it: ${which}`,
      reads,
    );
  }
  const fit = cases.filter((c) => g.answers!.every((a) => answerOf(a, c) === (a.said === "yes")));
  if (fit.length === 0) return unsolved("nothing fits all the answers", reads);
  if (want === "who") {
    const sure = g.people!.filter((name) => fit.every((c) => c.liars.has(name)));
    if (sure.length === 1) return solved({ text: sure[0]! }, reads);
    if (sure.length > 1) return unsolved(`${sure.join(" and ")} are all sure to lie`, reads);
    const may = g.people!.filter((name) => fit.some((c) => c.liars.has(name)));
    return unsolved(
      "no one of the people is sure to lie",
      reads,
      may.map((name) => ({ text: name })),
    );
  }
  const found = [...new Set(fit.map((c) => c.hidden!))];
  const things = found.flatMap((h) => (h.thing === undefined ? [] : [{ thing: h.thing }]));
  const numbers = found.flatMap((h) => (typeof h.value === "number" ? [h.value] : []));
  if (things.length === 1) return solved(things[0]!, reads);
  if (numbers.length === 1) return solved({ number: numbers[0]! }, reads);
  if (things.length > 0)
    return unsolved(
      `${things.length} things fit the answers: ${things.map((t) => wordOf(t.thing)).join(", ")}`,
      reads,
      things.slice(0, 10),
    );
  const sorted = numbers.sort((a, b) => a - b);
  return several(sorted, `${sorted.length} numbers fit the answers`, reads);
}

export const byAnswers: Asking<ByAnswersQuestion, ByAnswersGivens> = {
  members: ["want"],
  takes: ["people", "liars", "from", "to", "answers", "ask", "goal"],
  reads: ["line", "grid"],
  check,
  solve,
};
