import {
  graphOf,
  rowOf,
  rulesOf,
  type StatesScene,
  type Sym,
  symbolsOf,
  symWord,
} from "../kinds/states.ts";
import {
  after,
  countsAfter,
  fewest,
  keyOf,
  longest,
  madeIn,
  reach,
  rowAfter,
  strips,
  writes,
} from "../kinds/states-parts.ts";
import { int, isObj, type Problems } from "../read.ts";
import { checkThing, type Thing } from "../things.ts";
import { alike, choicesOf, pick } from "./choice-scenes.ts";
import {
  letters,
  noScene,
  type Offered,
  type Proof,
  type Solver,
  solved,
  unsolved,
} from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions of states and rules: of the strips the walks along a diagram's arrows write, and
 * of the rows cards of rules make from the row they start from.
 *
 * - `can-make`, `cannot-make`: among the task's picture options, each a scene of states that
 *   shows a strip alone, the letter of the one a walk writes, or no walk writes; with cards, the
 *   one that steps make from the start row, or no steps make.
 * - `missing`: the symbol the "?" of the strip beneath a diagram hides, the one that lets a walk
 *   write the strip, a thing.
 * - `longest`: the most symbols a walk writes that passes no state twice, a number.
 * - `fewest`: the fewest symbols a walk writes from the start to a double ring, a number; with
 *   cards, the fewest steps that make the goal row, the strip, from the start row.
 * - `count-walks`: how many different strips of `length` symbols the walks write, a number.
 * - `after`: in a diagram where every state has one arrow out, the state a walk from the start
 *   stands at after `steps` arrows, a thing; with cards in mode "all", the letter of the picture
 *   option that shows the row after `steps` steps.
 * - `before`: in a ring where every state has one arrow out and one arrow in, the state a walk
 *   started at that made `steps` moves and stopped at the one state with a double ring, a thing:
 *   the walk followed back along the arrows. The double ring marks only where the walk stopped, so
 *   more steps than the ring has states go round it, past the double ring, as a task of going
 *   round a ring of places asks. Such a ring, with no start, is drawn with the words "A walk
 *   followed the arrows and stopped at the double ring."
 * - `count-made`: with cards in mode "one", how many different rows exactly `steps` steps make,
 *   a number.
 * - `length-after`: with cards in mode "all", how many symbols the row holds after `steps` steps,
 *   a number.
 * - `count-after`: with cards in mode "all", how many of the symbol `of` the row holds after
 *   `steps` steps, a number.
 *
 * Cards in mode "all" are drawn with the words "Each step changes every <symbol> of the row at
 * once, by its card."; where a symbol no card starts from stays, the scene sets `kept`, true, and
 * the words name the symbols the cards change and say the rest stays.
 *
 * The walks are tried one by one, and the search stops after 1000000 tries. The rows are made
 * step by step, the fewest steps first, and the search stops once it holds more than 200000
 * rows; it does not follow a row longer than 24 symbols, and when a card makes a row shorter, a
 * row it did not follow may lead to a goal, so that it then proves no goal out of reach. Counts
 * after steps in mode "all" are reckoned by counts of each symbol, not by the row.
 */
export type StatesQuestion =
  | { ask: "can-make" | "cannot-make" | "missing" | "longest" | "fewest" }
  | { ask: "count-walks"; length: number }
  | { ask: "after" | "before" | "count-made" | "length-after"; steps: number }
  | { ask: "count-after"; steps: number; of: Sym };

const members = {
  "can-make": [],
  "cannot-make": [],
  missing: [],
  longest: [],
  fewest: [],
  "count-walks": ["length"],
  after: ["steps"],
  before: ["steps"],
  "count-made": ["steps"],
  "length-after": ["steps"],
  "count-after": ["steps", "of"],
} as const;
type Ask = keyof typeof members;

/** The walks the searches of a diagram try, at most. */
export const tries = 1000000;
/** The rows the search of cards holds, at most, and the longest row it follows. */
export const mostRows = 200000;
export const longestRow = 24;

const onDiagram: readonly Ask[] = ["missing", "longest", "count-walks"];
const onCards: readonly Ask[] = ["count-made", "length-after", "count-after"];
const picked: readonly Ask[] = ["can-make", "cannot-make"];

/** stripOf refuses a picture option that is not a strip alone. */
function stripOf(o: StatesScene, path: string, problems: Problems): void {
  if (o.states !== undefined || o.rules !== undefined || o.strip === undefined)
    problems.push(`${path}: a picture option is a scene of states that shows a strip alone`);
}

const stripKey = (o: StatesScene) => rowOf(o.strip ?? []).join("|");

function checkSteps(q: Record<string, unknown>, most: number, problems: Problems): void {
  int(q.steps, "question.steps", problems, 1, most);
}

function checkDiagram(ask: Ask, q: Record<string, unknown>, s: StatesScene, problems: Problems) {
  if (onCards.includes(ask)) {
    problems.push(`question.ask: ${ask} counts rows that cards make, and the picture is a diagram`);
    return;
  }
  const asked = (s.strip ?? []).some((t) => isObj(t) && "ask" in t);
  if (ask === "missing" && !asked)
    problems.push('strip: missing reads the "?" of a strip beneath, and the picture shows none');
  if (ask !== "missing" && s.strip !== undefined)
    problems.push(`strip: ${ask} reads no strip beneath; leave it out`);
  if (ask === "fewest" && s.ends === undefined)
    problems.push("ends: fewest counts a walk to a double ring, and the diagram has none");
  if (ask === "count-walks") int(q.length, "question.length", problems, 1, 12);
  if (ask === "before") checkBefore(q, s, problems);
  if (ask === "after") {
    checkSteps(q, 1000000, problems);
    if (s.start === undefined)
      problems.push("start: after follows the walk from the start, and the diagram has none");
    s.states!.forEach((_, i) => {
      const out = s.arrows!.filter((a) => a.from === i).length;
      if (out !== 1)
        problems.push(
          `arrows: after follows the one arrow out of each state, and states[${i}] has ${out}`,
        );
    });
  }
}

/** checkBefore refuses a walk back that is not one: a start, no one double ring, a state with no one arrow out and in. */
function checkBefore(q: Record<string, unknown>, s: StatesScene, problems: Problems): void {
  checkSteps(q, 100, problems);
  if (s.start !== undefined)
    problems.push("start: before asks where the walk started, so the diagram shows no start");
  if (s.ends?.length !== 1)
    problems.push(
      "ends: before walks back from one double ring, and the diagram needs exactly one",
    );
  s.states!.forEach((_, i) => {
    const out = s.arrows!.filter((a) => a.from === i).length;
    const into = s.arrows!.filter((a) => a.to === i).length;
    if (out !== 1 || into !== 1)
      problems.push(
        `arrows: before follows the one arrow into each state back, and states[${i}] has ${out} out and ${into} in`,
      );
  });
}

function checkCards(
  ask: Ask,
  q: Record<string, unknown>,
  s: StatesScene,
  problems: Problems,
): void {
  if (onDiagram.includes(ask) || ask === "before") {
    problems.push(`question.ask: ${ask} reads the walks of a diagram, and the picture shows cards`);
    return;
  }
  const mode = s.mode ?? "one";
  if (ask === "fewest" && s.strip === undefined)
    problems.push("strip: fewest makes the goal row, the strip, and the picture shows none");
  if (ask !== "fewest" && s.strip !== undefined)
    problems.push(`strip: ${ask} reads no goal row; leave it out`);
  if (ask === "count-made") {
    checkSteps(q, 20, problems);
    if (mode !== "one")
      problems.push('mode: count-made uses one card a step, and the cards are in mode "all"');
  }
  if (ask === "after" || ask === "length-after" || ask === "count-after") {
    checkSteps(q, ask === "after" ? 12 : 40, problems);
    if (mode !== "all")
      problems.push(`mode: ${ask} changes every symbol a step; the cards must be in mode "all"`);
  }
  if (ask === "count-after") {
    const before = problems.length;
    checkThing(q.of, "question.of", problems);
    if (problems.length > before) return;
    const shown = [...s.word!, ...s.rules!.flatMap((c) => [...c.from, ...c.to])];
    if (!shown.some((t) => keyOf(t) === keyOf(q.of as Thing)))
      problems.push("question.of: no card and not the start row shows it");
  }
}

function check(
  question: unknown,
  givens: unknown,
  scene: StatesScene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  const choosing = picked.includes(ask) || (ask === "after" && scene?.rules !== undefined);
  const choices = choosing ? choicesOf(offered, ask, "states", stripOf, problems) : [];
  if (choosing && problems.length === 0) alike(choices, stripKey, problems);
  if (!scene) {
    sceneless(ask, "a scene of states", problems);
    return problems;
  }
  if (scene.states) checkDiagram(ask, q, scene, problems);
  else if (scene.rules) checkCards(ask, q, scene, problems);
  else problems.push(`scene: ${ask} reads a diagram or cards, and the scene shows a strip alone`);
  return problems;
}

function diagramReads(s: StatesScene): string[] {
  return [
    ...s.states!.map((_, i) => `states[${i}]`),
    ...s.arrows!.map((_, k) => `arrows[${k}]`),
    ...(s.start === undefined ? [] : ["start"]),
    ...(s.ends === undefined ? [] : ["ends"]),
  ];
}

function cardReads(s: StatesScene): string[] {
  return [
    ...s.rules!.map((_, k) => `rules[${k}]`),
    "word",
    ...(s.mode === undefined ? [] : ["mode"]),
  ];
}

const stopped = (bound: string) => `the search stopped after ${bound}`;

function solveDiagram(s: StatesScene, q: StatesQuestion, offered: Offered): Proof {
  const g = graphOf(s);
  const reads = diagramReads(s);
  switch (q.ask) {
    case "can-make":
    case "cannot-make": {
      const answer = q.ask === "can-make" ? "yes" : "no";
      const what = q.ask === "can-make" ? "a strip a walk writes" : "a strip no walk writes";
      return pick(
        offered.choices as StatesScene[],
        answer,
        (o) => (writes(g, rowOf(o.strip!)) ? "yes" : "no"),
        reads,
        what,
      );
    }
    case "missing": {
      const strip = rowOf(s.strip!);
      const hole = strip.indexOf("?");
      const fits = symbolsOf(s).filter((t) =>
        writes(
          g,
          strip.map((k, i) => (i === hole ? keyOf(t) : k)),
        ),
      );
      const all = [...reads, "strip"];
      if (fits.length === 1) return solved({ thing: fits[0]! }, all);
      return unsolved(
        fits.length === 0
          ? 'no symbol in place of "?" makes a strip a walk writes'
          : `each of ${fits.map((t) => symWord(t)).join(", ")} makes a strip a walk writes`,
        all,
        fits.map((thing) => ({ thing })),
      );
    }
    case "longest": {
      const found = longest(g, tries);
      if (found.stopped) return unsolved(stopped(`${tries} tries`), reads);
      if (found.most === undefined) return unsolved("no walk ends where a walk may end", reads);
      return solved({ number: found.most }, reads);
    }
    case "fewest": {
      const found = fewest(g);
      if (found === undefined) return unsolved("no walk reaches a double ring", reads);
      return solved({ number: found }, reads);
    }
    case "count-walks": {
      const found = strips(g, q.length, tries);
      if (found.stopped) return unsolved(stopped(`${tries} tries`), reads);
      return solved({ number: found.count }, reads);
    }
    case "before": {
      let at = s.ends![0]!;
      for (let t = q.steps; t > 0; t--) at = s.arrows!.find((a) => a.to === at)!.from;
      return solved({ thing: s.states![at]! }, reads);
    }
    default: {
      const at = after(g, (q as { steps: number }).steps);
      return solved({ thing: s.states![at]! }, reads);
    }
  }
}

function solveCards(s: StatesScene, q: StatesQuestion, offered: Offered): Proof {
  const r = rulesOf(s);
  const word = rowOf(s.word!);
  const reads = cardReads(s);
  const choices = offered.choices as StatesScene[];
  const tooLong = `the row grows past ${longestRow} symbols`;
  switch (q.ask) {
    case "can-make":
    case "cannot-make": {
      const goals = choices.map((o) => rowOf(o.strip!));
      const found = reach(r, word, goals, longestRow, mostRows);
      const open = goals.flatMap((_, i) =>
        found.steps[i] === undefined && (found.pruned || found.stopped) ? [letters[i]!] : [],
      );
      if (open.length > 0)
        return unsolved(
          `${found.stopped ? stopped(`${mostRows} rows`) : `the rows grow past ${longestRow} symbols and may shrink again`}, so it cannot tell whether ${open.join(" and ")} can be made`,
          reads,
        );
      const answer = q.ask === "can-make" ? "yes" : "no";
      return pick(
        choices,
        answer,
        (o) => (found.steps[choices.indexOf(o)] === undefined ? "no" : "yes"),
        reads,
        q.ask === "can-make" ? "a row the cards make" : "a row the cards cannot make",
      );
    }
    case "fewest": {
      const found = reach(r, word, [rowOf(s.strip!)], longestRow, mostRows);
      const all = [...reads, "strip"];
      const d = found.steps[0];
      if (d !== undefined && !found.pruned) return solved({ number: d }, all);
      if (d === undefined && !found.pruned && !found.stopped)
        return unsolved("no steps make the goal row", all);
      return unsolved(
        found.stopped
          ? stopped(`${mostRows} rows`)
          : `the rows grow past ${longestRow} symbols and may shrink again`,
        all,
      );
    }
    case "count-made": {
      const found = madeIn(r, word, q.steps, mostRows);
      if (found.stopped) return unsolved(stopped(`${mostRows} rows`), reads);
      return solved({ number: found.count }, reads);
    }
    case "after": {
      const row = rowAfter(r, word, q.steps, longestRow);
      if (!row) return unsolved(tooLong, reads);
      return pick(choices, row.join("|"), stripKey, reads, "the row after the steps");
    }
    default: {
      const counts = countsAfter(r, word, (q as { steps: number }).steps);
      if (!counts) return unsolved("the counts pass what a number holds exactly", reads);
      if (q.ask === "length-after")
        return solved({ number: [...counts.values()].reduce((a, b) => a + b, 0) }, reads);
      return solved({ number: counts.get(keyOf((q as { of: Sym }).of)) ?? 0 }, reads);
    }
  }
}

function solve(
  scene: StatesScene | undefined,
  question: StatesQuestion,
  _givens: unknown,
  offered?: Offered,
): Proof {
  if (!scene) return noScene;
  const o = offered ?? { options: [], choices: [] };
  return scene.states ? solveDiagram(scene, question, o) : solveCards(scene, question, o);
}

/**
 * The facts of states are each state and arrow, the start and the double rings; each card, the
 * start row and the mode; and the strip beneath.
 */
function facts(scene: StatesScene): string[] {
  return [
    ...(scene.states ?? []).map((_, i) => `states[${i}]`),
    ...(scene.arrows ?? []).map((_, k) => `arrows[${k}]`),
    ...(scene.start === undefined ? [] : ["start"]),
    ...(scene.ends === undefined ? [] : ["ends"]),
    ...(scene.rules ?? []).map((_, k) => `rules[${k}]`),
    ...(scene.word === undefined ? [] : ["word"]),
    ...(scene.mode === undefined ? [] : ["mode"]),
    ...(scene.strip === undefined ? [] : ["strip"]),
  ];
}

/** statesSolver answers the questions of StatesQuestion about diagrams of states and cards of rules. */
export const statesSolver: Solver<StatesScene, StatesQuestion, unknown> = {
  name: "states",
  kinds: ["states"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
