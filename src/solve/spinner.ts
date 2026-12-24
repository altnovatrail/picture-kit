import type { GroupsScene } from "../kinds/groups.ts";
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
} from "../kinds/spinner.ts";
import { int, list, oneOf, type Problems } from "../read.ts";
import { colors } from "../style.ts";
import { checkThing, sameThing, type Thing, thingKey, wordOf } from "../things.ts";
import { pigeonholeSolver } from "./pigeonhole.ts";
import {
  checkOption,
  noScene,
  type Proof,
  type Solver,
  sameValue,
  solved,
  unsolved,
  type Value,
} from "./proof.ts";
import { askOf, noGivens, refOf, sceneless } from "./question.ts";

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
 * - `chance`: the chance of the outcome `of`.
 * - `better`: the label of the spinner or the jar, among all of the scene's,
 *   that gives the outcome `of` the largest chance.
 * - `count-result`: how many outcomes of two — the cells of the table, or
 *   the pairs of parts of two spinners of equal parts — give `result`, their
 *   sum, or their product when the table multiplies; a number.
 * - `chance-result`: the chance that the two give `result`, two spinners of
 *   unequal parts too.
 * - `likeliest-result`: the result the two give most likely, a number.
 * - `sure-k-of`: how many things to take out of a jar, without looking, to
 *   be sure of `k` alike, of any thing or of the thing `of`; "never" when no
 *   handful makes it sure.
 * - `sure-one-of-each`: how many to take to be sure of one of each thing,
 *   or of each of the things `of`.
 *
 * Every question reads at most 3 spinners of 12 parts, 3 jars of 24
 * things, or the 36 cells of a table: it tries every outcome.
 */
export type SpinnerQuestion =
  | { ask: "most-likely" | "least-likely"; spinner?: Ref; bag?: Ref; by?: "colour" }
  | { ask: "chance"; of: Value; spinner?: Ref; bag?: Ref; by?: "colour" }
  | { ask: "better"; of: Value; by?: "colour" }
  | { ask: "count-result" | "chance-result"; result: number }
  | { ask: "likeliest-result" }
  | { ask: "sure-k-of"; bag?: Ref; k: number; of?: Thing }
  | { ask: "sure-one-of-each"; bag?: Ref; of?: Thing[] };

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

function checkOf(value: unknown, problems: Problems): void {
  const before = problems.length;
  checkOption(value, "question.of", problems);
  if (problems.length > before) return;
  const v = value as Record<string, unknown>;
  if (v.letter !== undefined || v.truth !== undefined || v.undecided !== undefined)
    problems.push('question.of: an outcome is a number, a text or a thing, as {"text": "red"}');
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

function check(question: unknown, givens: unknown, scene: SpinnerScene | undefined): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf<Ask>(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (q.of !== undefined && (ask === "chance" || ask === "better")) checkOf(q.of, problems);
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

function solve(scene: SpinnerScene | undefined, question: SpinnerQuestion): Proof {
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
    const hit = outcomes.find((o) => sameValue(o.value, question.of));
    return solved({ text: chanceText(hit?.chance ?? { p: 0, q: 1 }) }, reads);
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
 * jars and tables of outcomes.
 */
export const spinnerSolver: Solver<SpinnerScene, SpinnerQuestion, Record<string, never>> = {
  name: "spinner",
  kinds: ["spinner"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
