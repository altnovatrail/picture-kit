import type { GroupsScene } from "../kinds/groups.ts";
import { q as part, type Q } from "../kinds/motion-parts.ts";
import {
  type Bag,
  bagChances,
  chancesOf,
  type Frac,
  isEqual,
  numberOf,
  pairsOf,
  type Sector,
  type Spinner,
  type SpinnerScene,
  sumOf,
  totalOf,
} from "../kinds/spinner.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { colors } from "../style.ts";
import { checkThing, sameThing, type Thing, thingKey, wordOf } from "../things.ts";
import { pigeonholeSolver } from "./pigeonhole.ts";
import {
  checkOption,
  noScene,
  type Offered,
  type Proof,
  type Solver,
  sameValue,
  say,
  solved,
  unsolved,
  type Value,
} from "./proof.ts";
import { askOf, flagOf, noGivens, refOf, sceneless } from "./question.ts";
import { type Best, bestOf } from "./spinner-split.ts";
import {
  type Come,
  chanceOf,
  checkCome,
  lengthOf,
  mostSteps,
  readPart,
  type Steps,
  sayPart,
} from "./spinner-steps.ts";
import { checkWritten } from "./written.ts";

/** A spinner or a jar named in a question: its index in its list, or its label. */
type Ref = number | string;

/**
 * The questions of chance. A question about one spinner or one jar names it
 * by `spinner` or `bag` — its index or its label — unless the scene holds
 * only that one. An outcome of a spinner is the part the arrow stops on: it
 * answers by what the part shows — a whole number as a number, another text
 * as a text, a thing as the thing, a bare part by its colour's word, "grey"
 * say, as a text —, or always by its colour's word when `by` is "colour".
 * An outcome of a jar is the thing taken out without looking, the thing
 * itself, {"ball": "red"} say. A chance answers as a text, the fraction in
 * its lowest terms, "3/8", or "0" and "1".
 *
 * - `most-likely`, `least-likely`: the outcome whose chance is the largest,
 *   or the smallest; outcomes alike in chance leave it untold.
 * - `chance`: the chance of the outcome `of`, or of any one of a list `of`
 *   of 2 to 6 different outcomes, each of which the spinner or the jar has.
 * - `better`: the label of the spinner or the jar, among all of the scene's,
 *   that gives the outcome `of` the largest chance.
 * - `count-result`: how many outcomes of two — the cells of the table, or
 *   the pairs of parts of two spinners of equal parts — give `result`, their
 *   sum, or what the table's op makes of them: their product, or their
 *   difference, the larger less the smaller, 0 where they are equal; a number.
 * - `chance-result`: the chance that the two give `result`, two spinners of
 *   unequal parts too.
 * - `likeliest-result`: the result the two give most likely, a number.
 * - `sure-k-of`: how many things to take out of a jar, without looking, to
 *   be sure of `k` alike, of any thing or of the thing `of`; "never" when no
 *   handful makes it sure.
 * - `sure-one-of-each`: how many to take to be sure of one of each thing,
 *   or of each of the things `of`.
 * - `chance-steps`: the chance that several steps, one after another, go as
 *   `come` says; a text. The steps are the two or three spinners of a scene,
 *   each spun once; or a scene's only spinner, spun `spins` times; or things
 *   taken out of a scene's only jar, `draws` of them; or, with no scene, the
 *   `steps` of the givens. `of` is the lucky outcome, or a list of 2 to 6, any
 *   of which will do, each one that some step can show; it is left out with
 *   `steps` and with "same". `by` is for spinners alone. `come` is "all",
 *   every step is lucky; "none"; "some", at least one; a number from 0, just so
 *   many of them; "same", all steps show the same outcome, whichever, not with
 *   `steps`; or "first", the first lucky step is `at`, its place from 1, or
 *   one of a list `at` of them. Refused: a scene that holds anything else, a
 *   table too; more draws than things; `at` past the last step or without
 *   "first". Spinners of 2, 4 and 5 equal parts, one green in each: "some"
 *   green 7/10.
 * - `best-split`: all the things, lucky ones and others, are put into the
 *   boxes of the givens, none left empty; one box is chosen, each equally well,
 *   then one thing out of it; the sharing is the one that gives a lucky thing
 *   the largest chance, with `least` the smallest, among all there are. The
 *   things are those of a scene's only jar, of two sorts, `of` the lucky one,
 *   {"thing": {"ball": "red"}}; or, with no scene and no `of`, `lucky` and
 *   `others` of the givens. `want` is "chance", that chance, a text;
 *   "fullest", how many things the fullest box then holds, a number, not proved
 *   where two best sharings differ in it; or "others", how many others there
 *   are, 1 to 12, when `lucky` and `chance` are given, a number, not proved
 *   where none gives that chance or several do. 8 red and 8 blue in 3 boxes: 17/21.
 *
 * Of these two and of the chance of a list, two options that name one part,
 * "2/4" beside "1/2", are refused.
 *
 * Every question reads at most 3 spinners of 12 parts, 3 jars of 24
 * things, or the 36 cells of a table: it tries every outcome.
 */
export type SpinnerQuestion =
  | { ask: "most-likely" | "least-likely"; spinner?: Ref; bag?: Ref; by?: "colour" }
  | { ask: "chance"; of: Value | Value[]; spinner?: Ref; bag?: Ref; by?: "colour" }
  | { ask: "better"; of: Value; by?: "colour" }
  | { ask: "count-result" | "chance-result"; result: number }
  | { ask: "likeliest-result" }
  | { ask: "sure-k-of"; bag?: Ref; k: number; of?: Thing }
  | { ask: "sure-one-of-each"; bag?: Ref; of?: Thing[] }
  | {
      ask: "chance-steps";
      of?: Value | Value[];
      by?: "colour";
      come: Come;
      at?: number | number[];
    }
  | { ask: "best-split"; of?: Value; want: "chance" | "fullest" | "others" };

/**
 * The givens of chance, which only chance-steps and best-split take.
 *
 * - Of chance-steps, with a scene of one spinner `spins`, 2 to 6, how many
 *   times it is spun; with a scene of one jar `draws`, 2 to 6, how many things
 *   are taken out one by one, none put back, or with `back` true each put back
 *   before the next; with no scene `steps`, 2 to 6 texts "1/2", the chance of
 *   the lucky outcome at each step, more than 0 and less than 1. With a scene
 *   of two or three spinners, none.
 * - Of best-split `boxes`, 2 or 3; `least`, true for the smallest chance;
 *   `each`, 1 to 12, the fewest things in a box, 1 when left out. With no scene
 *   also `lucky` and `others`, 1 to 12 each, or, where `want` is "others",
 *   `lucky` and `chance`, a text "5/6". Refused: too few things for the boxes.
 */
export type SpinnerGivens = {
  spins?: number;
  draws?: number;
  back?: boolean;
  steps?: string[];
  boxes?: number;
  least?: boolean;
  each?: number;
  lucky?: number;
  others?: number;
  chance?: string;
};

const members = {
  "most-likely": ["spinner", "bag", "by"],
  "least-likely": ["spinner", "bag", "by"],
  chance: ["of", "spinner", "bag", "by"],
  better: ["of", "by"],
  "count-result": ["result"],
  "chance-result": ["result"],
  "likeliest-result": [],
  "sure-k-of": ["bag", "k", "of"],
  "sure-one-of-each": ["bag", "of"],
  "chance-steps": ["of", "by", "come", "at"],
  "best-split": ["of", "want"],
} as const;
type Ask = keyof typeof members;

/** A source of outcomes: one spinner or one jar, by its index. */
type Source = { spinner: number } | { bag: number };

/** An outcome and its chance. */
type Outcome = { value: Value; chance: Frac };

/** partValue is what a spinner's part answers by. */
function partValue(x: Sector, byColour: boolean): Value {
  if (byColour || (x.text === undefined && x.thing === undefined))
    return { text: colors[x.color].word };
  const num = numberOf(x);
  if (num !== undefined) return { number: num };
  if (x.text !== undefined) return { text: x.text };
  return { thing: x.thing! };
}

const keyOf = (v: Value) => thingKey(v);

/**
 * outcomesOf are a source's outcomes, those alike joined, their chances added,
 * in the order they first come.
 */
function outcomesOf(s: SpinnerScene, source: Source, byColour: boolean): Outcome[] {
  const raw: Outcome[] =
    "spinner" in source
      ? spinnerOutcomes(s.spinners![source.spinner]!, byColour)
      : bagOutcomes(s.bags![source.bag]!);
  const joined = new Map<string, Outcome>();
  for (const o of raw) {
    const k = keyOf(o.value);
    const was = joined.get(k);
    joined.set(k, was ? { value: was.value, chance: sumOf([was.chance, o.chance]) } : o);
  }
  return [...joined.values()];
}

function spinnerOutcomes(sp: Spinner, byColour: boolean): Outcome[] {
  const chances = chancesOf(sp);
  return sp.sectors.map((x, j) => ({ value: partValue(x, byColour), chance: chances[j]! }));
}

function bagOutcomes(bag: Bag): Outcome[] {
  const chances = bagChances(bag);
  return bag.items.map((item, j) => ({ value: { thing: item.thing }, chance: chances[j]! }));
}

/** compare orders two chances: below 0 when a is the smaller. */
const compare = (a: Frac, b: Frac) => a.p * b.q - b.p * a.q;

/** chanceText says a chance: "3/8", "0" or "1". */
export function chanceText(c: Frac): string {
  return c.q === 1 ? String(c.p) : `${c.p}/${c.q}`;
}

/** nameOf is the path of a source in the scene, "spinners[0]" say. */
function nameOf(source: Source): string {
  return "spinner" in source ? `spinners[${source.spinner}]` : `bags[${source.bag}]`;
}

function readsOf(s: SpinnerScene, source: Source): string[] {
  if ("spinner" in source)
    return s.spinners![source.spinner]!.sectors.map(
      (_, j) => `spinners[${source.spinner}].sectors[${j}]`,
    );
  return s.bags![source.bag]!.items.map((_, j) => `bags[${source.bag}].items[${j}]`);
}

function resultReads(s: SpinnerScene): string[] {
  const spinners = (s.spinners ?? []).flatMap((_, i) => readsOf(s, { spinner: i }));
  return [...spinners, ...(s.table ? ["table"] : [])];
}

/**
 * extreme is the outcome of the largest chance, or of the smallest; alike in
 * chance, they are candidates.
 */
function extreme<T>(items: readonly T[], chanceOf: (t: T) => Frac, least: boolean): T[] {
  const sign = least ? -1 : 1;
  const best = items.reduce(
    (b, t) => (compare(chanceOf(t), chanceOf(b)) * sign > 0 ? t : b),
    items[0]!,
  );
  return items.filter((t) => compare(chanceOf(t), chanceOf(best)) === 0);
}

// --- the check --------------------------------------------------------------------------------

function sourceOf(
  q: Record<string, unknown>,
  s: SpinnerScene,
  ask: Ask,
  problems: Problems,
): Source | undefined {
  const spinners = s.spinners ?? [];
  const bags = s.bags ?? [];
  if (q.spinner !== undefined && q.bag !== undefined) {
    problems.push("question: name a spinner or a jar, not both");
    return undefined;
  }
  if (q.spinner !== undefined) {
    const i = refOf(
      q.spinner,
      spinners.map((sp) => sp.label),
      "spinners",
      "question.spinner",
      problems,
    );
    return i === undefined ? undefined : { spinner: i };
  }
  if (q.bag !== undefined) {
    const i = refOf(
      q.bag,
      bags.map((bag) => bag.label),
      "bags",
      "question.bag",
      problems,
    );
    return i === undefined ? undefined : { bag: i };
  }
  const many = ask.startsWith("sure") ? bags.length : spinners.length + bags.length;
  if (many === 1)
    return spinners.length === 1 && !ask.startsWith("sure") ? { spinner: 0 } : { bag: 0 };
  const what = ask.startsWith("sure") ? "jar" : "spinner or jar";
  problems.push(
    many === 0
      ? `scene: ${ask} reads a ${what}, and the scene has none`
      : `question: ${ask} reads one ${what} of ${many}; name it, as {"${ask.startsWith("sure") ? "bag" : "spinner"}": 0}`,
  );
  return undefined;
}

function checkBy(q: Record<string, unknown>, source: Source | undefined, problems: Problems): void {
  if (q.by === undefined) return;
  oneOf(q.by, ["colour"], "question.by", problems);
  if (source && "bag" in source)
    problems.push("question.by: a jar's things answer by themselves; leave by out");
}

function checkOf(value: unknown, problems: Problems, path = "question.of"): void {
  const before = problems.length;
  checkOption(value, path, problems);
  if (problems.length > before) return;
  const v = value as Record<string, unknown>;
  if (v.letter !== undefined || v.truth !== undefined || v.undecided !== undefined)
    problems.push(`${path}: an outcome is a number, a text or a thing, as {"text": "red"}`);
}

const mostOf = 6;

/** checkOfs reads one outcome, or a list of different ones, any of which will do. */
function checkOfs(value: unknown, problems: Problems): void {
  if (!Array.isArray(value)) {
    checkOf(value, problems);
    return;
  }
  const before = problems.length;
  list(value, "question.of", problems, 2, mostOf).forEach((v, i) => {
    checkOf(v, problems, `question.of[${i}]`);
  });
  if (problems.length > before) return;
  value.forEach((v, i) => {
    if (value.findIndex((o) => sameValue(o, v)) < i)
      problems.push(`question.of[${i}]: names one outcome twice`);
  });
}

/** checkShown refuses an outcome asked that nothing shows. */
function checkShown(
  of: Value | Value[],
  shown: readonly Value[],
  who: string,
  problems: Problems,
): void {
  [of].flat().forEach((v, i) => {
    if (!shown.some((o) => sameValue(o, v)))
      problems.push(
        `question.of${Array.isArray(of) ? `[${i}]` : ""}: ${who} shows ${say(v)} nowhere`,
      );
  });
}

/** checkResults refuses a question of two that the scene has no two for. */
function checkResults(
  s: SpinnerScene,
  ask: Ask,
  q: Record<string, unknown>,
  problems: Problems,
): void {
  const spinners = s.spinners ?? [];
  if (pairsOf(s).length === 0 && !(spinners.length === 2)) {
    problems.push(`scene: ${ask} reads two spinners, or a table of two dice`);
    return;
  }
  spinners.forEach((sp, i) => {
    sp.sectors.forEach((x, j) => {
      if (numberOf(x) === undefined)
        problems.push(
          `spinners[${i}].sectors[${j}]: ${ask} reads a whole number on every part, and this part has none`,
        );
    });
  });
  if (ask === "count-result" && !s.table)
    spinners.forEach((sp, i) => {
      if (!isEqual(sp))
        problems.push(
          `spinners[${i}].sectors: count-result counts outcomes alike in chance, and the parts are unequal; ask chance-result`,
        );
    });
  if (ask !== "likeliest-result") int(q.result, "question.result", problems, 0, 1000);
}

function checkSure(
  s: SpinnerScene,
  ask: Ask,
  q: Record<string, unknown>,
  i: number,
  problems: Problems,
): void {
  const bag = s.bags![i]!;
  const inside = (t: unknown, path: string) => {
    const before = problems.length;
    checkThing(t, path, problems);
    if (problems.length === before && !bag.items.some((item) => sameThing(item.thing, t as Thing)))
      problems.push(`${path}: the jar holds no ${wordOf(t as Thing, 2)}`);
  };
  if (ask === "sure-k-of") {
    int(q.k, "question.k", problems, 1, 24);
    if (q.of !== undefined) inside(q.of, "question.of");
  } else if (q.of !== undefined)
    list(q.of, "question.of", problems, 1, 4).forEach((t, i) => {
      inside(t, `question.of[${i}]`);
    });
  if (bag.items.length < 2 && q.of === undefined)
    problems.push(`bags[${i}]: holds one thing only, so every handful is alike`);
}

/** checkOnly refuses a scene that holds anything but the spinners, or the jar, that a question reads. */
function checkOnly(
  s: SpinnerScene,
  reads: "spinners" | "bags",
  ask: Ask,
  problems: Problems,
): void {
  for (const other of ["spinners", "bags", "table"] as const)
    if (other !== reads && s[other] !== undefined)
      problems.push(
        `${other}: ${ask} reads ${reads === "bags" ? "one jar" : "spinners"} alone here; leave ${other} out`,
      );
}

/** checkSteps reads what the steps of chance-steps are, then what is asked of them. */
function checkSteps(
  q: Obj,
  givens: unknown,
  scene: SpinnerScene | undefined,
  problems: Problems,
): void {
  const g = givens ?? {};
  if (!isObj(g)) {
    problems.push("givens: must be an object");
    return;
  }
  const spun = scene?.spinners?.length ?? 0;
  const own = !scene ? ["steps"] : spun > 1 ? [] : spun === 1 ? ["spins"] : ["draws", "back"];
  const what = !scene
    ? "with no scene, which are its steps"
    : spun > 1
      ? "with several spinners, each spun once"
      : spun === 1
        ? "with one spinner"
        : "with one jar";
  only(g, own, "givens", problems, `the givens of chance-steps ${what}`);
  if (!scene) {
    list(g.steps, "givens.steps", problems, 2, mostSteps).forEach((c, i) => {
      readPart(c, `givens.steps[${i}]`, problems);
    });
    for (const m of ["of", "by"] as const)
      if (q[m] !== undefined)
        problems.push(`question.${m}: the steps given are of the lucky outcome; leave ${m} out`);
    if (q.come === "same")
      problems.push(
        "question.come: same reads every outcome of a step, and the steps given tell the lucky one alone",
      );
  } else if (spun > 0) {
    checkOnly(scene, "spinners", "chance-steps", problems);
    if (spun === 1) int(g.spins, "givens.spins", problems, 2, mostSteps);
    checkBy(q, undefined, problems);
  } else {
    checkOnly(scene, "bags", "chance-steps", problems);
    if (scene.bags?.length !== 1) {
      problems.push("bags: chance-steps reads two or three spinners, one spinner or one jar");
      return;
    }
    const before = problems.length;
    int(g.draws, "givens.draws", problems, 2, mostSteps);
    flagOf(g.back, "givens.back", problems);
    const held = totalOf(scene.bags[0]!);
    if (problems.length === before && g.back !== true && (g.draws as number) > held)
      problems.push(`givens.draws: the jar holds ${held} things, and none is put back`);
    checkBy(q, { bag: 0 }, problems);
  }
  if (scene && q.come === "same") {
    if (q.of !== undefined)
      problems.push("question.of: same is of whichever outcome comes; leave of out");
  } else if (scene && q.of === undefined)
    problems.push("question.of: chance-steps reads the lucky outcome, or outcomes");
  else if (scene) checkOfs(q.of, problems);
  if (problems.length > 0) return;
  const { steps, values } = stepsOf(scene, g as SpinnerGivens, q.by === "colour");
  checkCome(q.come, q.at, lengthOf(steps), problems);
  if (q.of !== undefined) checkShown(q.of as Value | Value[], values, "the scene", problems);
}

const mostShared = 12;

/** checkSplit reads the things and the boxes of best-split. */
function checkSplit(
  q: Obj,
  givens: unknown,
  scene: SpinnerScene | undefined,
  problems: Problems,
): void {
  const want = oneOf(q.want, ["chance", "fullest", "others"], "question.want", problems);
  if (!isObj(givens)) {
    problems.push('givens: must name the boxes, as {"boxes": 2}');
    return;
  }
  const told = scene ? [] : want === "others" ? ["lucky", "chance"] : ["lucky", "others"];
  only(
    givens,
    ["boxes", "least", "each", ...told],
    "givens",
    problems,
    `the givens of best-split for ${want}${scene ? " with a scene" : ""}`,
  );
  int(givens.boxes, "givens.boxes", problems, 2, 3);
  flagOf(givens.least, "givens.least", problems);
  if (givens.each !== undefined) int(givens.each, "givens.each", problems, 1, mostShared);
  if (scene) {
    if (want === "others")
      problems.push("scene: the jar shows how many others there are; ask it with no scene");
    checkOnly(scene, "bags", "best-split", problems);
    if (scene.bags?.length !== 1 || scene.bags[0]!.items.length !== 2)
      problems.push("bags: best-split reads one jar of two sorts of things");
    else if (q.of === undefined)
      problems.push("question.of: best-split reads which of the two sorts is the lucky one");
    else {
      checkOf(q.of, problems);
      if (problems.length === 0)
        checkShown(
          q.of as Value,
          outcomesOf(scene, { bag: 0 }, false).map((o) => o.value),
          "the jar",
          problems,
        );
    }
  } else {
    if (q.of !== undefined)
      problems.push("question.of: lucky and others tell the two sorts apart; leave of out");
    for (const m of ["lucky", "others"])
      if (told.includes(m)) int(givens[m], `givens.${m}`, problems, 1, mostShared);
    if (want === "others") readPart(givens.chance, "givens.chance", problems);
  }
  if (problems.length > 0 || want === "others") return;
  const { lucky, others, boxes, each } = sharedOf(scene, q.of as Value, givens as SpinnerGivens);
  if (lucky + others < boxes * each)
    problems.push(
      `givens.boxes: ${lucky + others} things cannot fill ${boxes} boxes with at least ${each} in each`,
    );
}

function check(
  question: unknown,
  givens: unknown,
  scene: SpinnerScene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  const read = askOf<Ask>(question, members, problems);
  if (read?.ask !== "chance-steps" && read?.ask !== "best-split") noGivens(givens, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (ask === "chance-steps" || ask === "best-split") {
    (ask === "best-split" ? checkSplit : checkSteps)(q, givens, scene, problems);
    checkWritten("part", offered, problems);
    return problems;
  }
  if (Array.isArray(q.of) && ask === "chance") checkWritten("part", offered, problems);
  if (q.of !== undefined && ask === "chance") checkOfs(q.of, problems);
  if (q.of !== undefined && ask === "better") checkOf(q.of, problems);
  if (ask === "chance" || ask === "better")
    if (q.of === undefined) problems.push(`question.of: ${ask} reads the outcome it is asked of`);
  if (!scene) {
    sceneless(ask, "a scene of spinners, jars or a table", problems);
    return problems;
  }
  if (ask === "count-result" || ask === "chance-result" || ask === "likeliest-result") {
    checkResults(scene, ask, q, problems);
    return problems;
  }
  if (ask === "better") {
    checkBy(q, undefined, problems);
    const labels = [...(scene.spinners ?? []), ...(scene.bags ?? [])].map((o) => o.label);
    if (labels.length < 2)
      problems.push("question.ask: better compares two spinners or jars, or more");
    else if (labels.includes(undefined))
      problems.push("question.ask: better answers by a label, and a spinner or a jar has none");
    return problems;
  }
  const source = sourceOf(q, scene, ask, problems);
  if (ask === "sure-k-of" || ask === "sure-one-of-each") {
    if (source && "bag" in source) checkSure(scene, ask, q, source.bag, problems);
    return problems;
  }
  checkBy(q, source, problems);
  if (problems.length > 0 || !source) return problems;
  if (Array.isArray(q.of))
    checkShown(
      q.of,
      outcomesOf(scene, source, q.by === "colour").map((o) => o.value),
      nameOf(source),
      problems,
    );
  if (ask !== "chance" && outcomesOf(scene, source, q.by === "colour").length < 2)
    problems.push(`${nameOf(source)}: every outcome is alike, so none is more likely than another`);
  return problems;
}

// --- solving ----------------------------------------------------------------------------------

/**
 * sure answers a "sure" question by the pigeonhole solver, the jar read as the
 * one group of a scene of groups.
 */
function sure(
  s: SpinnerScene,
  i: number,
  question: SpinnerQuestion & { ask: "sure-k-of" | "sure-one-of-each" },
): Proof {
  const bag = s.bags![i]!;
  const groups: GroupsScene = {
    kind: "groups",
    groups: [{ holder: bag.holder ?? "jar", items: bag.items }],
  };
  const of = question.of === undefined ? {} : { of: question.of };
  const givens = question.ask === "sure-k-of" ? { k: question.k, ...of } : of;
  const proof = pigeonholeSolver.solve(groups, { ask: question.ask }, givens);
  const reads = proof.reads.map((r) => r.replace(/^groups\[0\]/, `bags[${i}]`));
  return { ...proof, reads };
}

/**
 * stepsOf is what the steps of chance-steps are worked from, and the outcomes they show, in the same
 * order; of steps given by their chances the one outcome is the lucky one, and it has no value.
 */
function stepsOf(
  s: SpinnerScene | undefined,
  g: SpinnerGivens,
  byColour: boolean,
): { steps: Steps; values: Value[] } {
  const exact = ({ p, q }: Frac): Q => part(p, q);
  if (!s) return { steps: { chances: [g.steps!.map((c) => readPart(c, "", [])!)] }, values: [] };
  if (!s.spinners) {
    const { items } = s.bags![0]!;
    const counts = items.map((item) => item.count);
    const values = items.map((item) => ({ thing: item.thing }));
    if (!g.back) return { steps: { counts, draws: g.draws! }, values };
    const chances = bagChances(s.bags![0]!).map((c) =>
      Array.from({ length: g.draws! }, () => exact(c)),
    );
    return { steps: { chances }, values };
  }
  const spun = s.spinners.map((_, i) => outcomesOf(s, { spinner: i }, byColour));
  const each = spun.length > 1 ? spun : Array.from({ length: g.spins! }, () => spun[0]!);
  const values = [...new Map(each.flat().map((o) => [keyOf(o.value), o.value])).values()];
  const chances = values.map((v) =>
    each.map((outcomes) =>
      exact(outcomes.find((o) => sameValue(o.value, v))?.chance ?? { p: 0, q: 1 }),
    ),
  );
  return { steps: { chances }, values };
}

function steps(
  s: SpinnerScene | undefined,
  question: SpinnerQuestion & { ask: "chance-steps" },
  g: SpinnerGivens,
): Proof {
  const { steps, values } = stepsOf(s, g, question.by === "colour");
  const of = [question.of ?? []].flat();
  const lucky = s ? values.flatMap((v, i) => (of.some((o) => sameValue(o, v)) ? [i] : [])) : [0];
  const sources: Source[] = !s
    ? []
    : s.spinners
      ? s.spinners.map((_, i) => ({ spinner: i }))
      : [{ bag: 0 }];
  return solved(
    { text: sayPart(chanceOf(steps, lucky, question.come, question.at)) },
    sources.flatMap((source) => readsOf(s!, source)),
  );
}

/** sharedOf reads the things and the boxes of best-split, from the jar or from the givens. */
function sharedOf(s: SpinnerScene | undefined, of: Value | undefined, g: SpinnerGivens) {
  const { boxes = 2, each = 1 } = g;
  if (!s) return { lucky: g.lucky!, others: g.others!, boxes, each };
  const bag = s.bags![0]!;
  const lucky = bag.items.find((item) => sameValue({ thing: item.thing }, of!))!.count;
  return { lucky, others: totalOf(bag) - lucky, boxes, each };
}

function split(
  s: SpinnerScene | undefined,
  { of, want }: SpinnerQuestion & { ask: "best-split" },
  g: SpinnerGivens,
): Proof {
  const shared = sharedOf(s, of, g);
  const least = g.least === true;
  const reads = s ? readsOf(s, { bag: 0 }) : [];
  if (want === "others") {
    const asked = readPart(g.chance, "", [])!;
    const gives = (best: Best | undefined) =>
      best !== undefined && asked.n * BigInt(best.chance.q) === asked.d * BigInt(best.chance.p);
    // More others never make the chance larger, and where one more leaves it as it is, so does every
    // other: one number past the most tells whether larger ones fit too.
    const found = Array.from({ length: mostShared + 1 }, (_, i) => i + 1).filter((others) =>
      gives(bestOf({ ...shared, others }, least)),
    );
    if (found.length === 1 && found[0]! <= mostShared) return solved({ number: found[0]! }, reads);
    return unsolved(
      found.length < 2
        ? `with no number of others from 1 to ${mostShared} is the ${least ? "smallest" : "largest"} chance ${g.chance}`
        : "several numbers of others give that chance",
      reads,
      found.length < 2 ? [] : found.map((number) => ({ number })),
    );
  }
  // The check has seen that there are things enough for the boxes.
  const best = bestOf(shared, least)!;
  if (want === "chance") return solved({ text: chanceText(best.chance) }, reads);
  if (best.fullest.length === 1) return solved({ number: best.fullest[0]! }, reads);
  return unsolved(
    "sharings with the same best chance fill the fullest box otherwise",
    reads,
    best.fullest.map((number) => ({ number })),
  );
}

function solve(
  scene: SpinnerScene | undefined,
  question: SpinnerQuestion,
  givens: SpinnerGivens | undefined,
): Proof {
  if (question.ask === "chance-steps") return steps(scene, question, givens ?? {});
  if (question.ask === "best-split") return split(scene, question, givens!);
  if (!scene) return noScene;
  const q = question as Record<string, unknown>;
  const byColour = q.by === "colour";
  switch (question.ask) {
    case "count-result":
    case "chance-result":
    case "likeliest-result":
      return results(scene, question);
    case "better": {
      const sources: Source[] = [
        ...(scene.spinners ?? []).map((_, i) => ({ spinner: i })),
        ...(scene.bags ?? []).map((_, i) => ({ bag: i })),
      ];
      const reads = sources.flatMap((src) => readsOf(scene, src));
      const chanceIn = (src: Source) =>
        outcomesOf(scene, src, byColour).find((o) => sameValue(o.value, question.of))?.chance ?? {
          p: 0,
          q: 1,
        };
      const labelOf = (src: Source) =>
        ("spinner" in src ? scene.spinners![src.spinner]!.label : scene.bags![src.bag]!.label)!;
      const best = extreme(sources, chanceIn, false);
      if (best.length === 1) return solved({ text: labelOf(best[0]!) }, reads);
      return unsolved(
        "two give the same best chance",
        reads,
        best.map((src) => ({ text: labelOf(src) })),
      );
    }
    case "sure-k-of":
    case "sure-one-of-each": {
      const source = resolve(scene, q, true) as { bag: number };
      return sure(scene, source.bag, question);
    }
  }
  const source = resolve(scene, q, false);
  const reads = readsOf(scene, source);
  const outcomes = outcomesOf(scene, source, byColour);
  if (question.ask === "chance") {
    const of = [question.of].flat();
    const hits = outcomes.filter((o) => of.some((v) => sameValue(o.value, v)));
    return solved({ text: chanceText(sumOf(hits.map((o) => o.chance))) }, reads);
  }
  const best = extreme(outcomes, (o) => o.chance, question.ask === "least-likely");
  if (best.length === 1) return solved(best[0]!.value, reads);
  return unsolved(
    "outcomes alike in chance",
    reads,
    best.map((o) => o.value),
  );
}

/** resolve finds the source a question checked: the one named, or the scene's only one. */
function resolve(s: SpinnerScene, q: Record<string, unknown>, jar: boolean): Source {
  const find = (ref: unknown, labels: readonly (string | undefined)[]) =>
    typeof ref === "string" ? labels.indexOf(ref) : (ref as number);
  if (q.spinner !== undefined)
    return {
      spinner: find(
        q.spinner,
        s.spinners!.map((sp) => sp.label),
      ),
    };
  if (q.bag !== undefined)
    return {
      bag: find(
        q.bag,
        s.bags!.map((b) => b.label),
      ),
    };
  return !jar && (s.spinners ?? []).length === 1 ? { spinner: 0 } : { bag: 0 };
}

function results(s: SpinnerScene, question: SpinnerQuestion): Proof {
  const pairs = pairsOf(s);
  const reads = resultReads(s);
  if (question.ask === "count-result")
    return solved({ number: pairs.filter((p) => p.result === question.result).length }, reads);
  if (question.ask === "chance-result")
    return solved(
      {
        text: chanceText(
          sumOf(pairs.filter((p) => p.result === question.result).map((p) => p.chance)),
        ),
      },
      reads,
    );
  const byResult = new Map<number, Frac>();
  for (const p of pairs)
    byResult.set(p.result, sumOf([byResult.get(p.result) ?? { p: 0, q: 1 }, p.chance]));
  const best = extreme([...byResult.entries()], ([, c]) => c, false);
  if (best.length === 1) return solved({ number: best[0]![0] }, reads);
  return unsolved(
    "results alike in chance",
    reads,
    best.map(([result]) => ({ number: result })),
  );
}

/** The facts of chance: every part of every spinner, every item of every jar, and the table. */
function facts(scene: SpinnerScene): string[] {
  const spinners = (scene.spinners ?? []).flatMap((sp, i) =>
    sp.sectors.map((_, j) => `spinners[${i}].sectors[${j}]`),
  );
  const bags = (scene.bags ?? []).flatMap((bag, i) =>
    bag.items.map((_, j) => `bags[${i}].items[${j}]`),
  );
  return [...spinners, ...bags, ...(scene.table ? ["table"] : [])];
}

/**
 * spinnerSolver answers the questions of SpinnerQuestion: chances of spinners,
 * jars and tables of outcomes, of several steps, and of things shared among boxes.
 */
export const spinnerSolver: Solver<SpinnerScene, SpinnerQuestion, SpinnerGivens | undefined> = {
  name: "spinner",
  kinds: ["spinner"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
