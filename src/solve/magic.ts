import { type MagicScene, magicLines, productMost, productOf } from "../kinds/magic.ts";
import { contentOf, type Entry, numberOf } from "../kinds/magic-parts.ts";
import { int, isObj, largestNumber, oneOf, only, type Problems } from "../read.ts";
import { check as checkScene } from "../render.ts";
import { thingKey } from "../things.ts";
import { decided, type Equation, fill, type Reduced, reduce, type Steps } from "./equal-lines.ts";
import { noScene, type Proof, type Solver, several, solved, unsolved } from "./proof.ts";
import { askOf, sceneless } from "./question.ts";

/**
 * The questions about a magic figure, whose lines each add up to a sum.
 *
 * - `slot`: the number of the asked place, the one {"ask": true}, a number.
 * - `line-sum`: what each line adds up to, all lines having one sum that
 *   nothing tells, a number.
 * - `largest-sum`: the largest sum that all lines can have together, or with
 *   which "least" the smallest, a number; it takes no givens and needs a pool.
 * - `asked-sum`: what the two to six places {"ask": true} make together, a
 *   number. It reads the figure and takes the givens as slot does, and is proved
 *   when every filling gives those places one total, though each alone may
 *   differ: a triangle of perSide 3, its corners asked, the cards 2 to 7 and
 *   givens.sum 13 give 12. One place alone is slot's. It refuses a figure of any
 *   rule, and places that are one whole line whose sum is told. Where the equations below prove
 *   it, it is a number up to 10 000.
 *
 * A line's sum is its tag in sums; where sums holds null, or the figure has
 * no sums, the statement gives it: givens.sum, the sum of every line with no
 * tag. With neither, every line adds up to one sum, which the figure does
 * not show. A place that shows a number gives it; an empty place, a text or
 * a thing takes a number, and places with the same text or the same thing
 * take the same one. With a pool, the open places take cards of the pool,
 * each card once, as the kind's check of facts has them; without one, any
 * whole number from 0 up to the sum of its line — given, or shown by a line of
 * numbers alone. The solver tries every way to fill the open places, place by
 * place, one that ends a line by the number the line lacks and first,
 * pruning a line that passes its sum, and keeps each filling under
 * which every line adds up, which passes the kind's own check of facts too;
 * the search stops after 1000000 tries. The answer is proved when every
 * filling gives the asked place one number; when they give it more, those
 * are the candidates. It reads the places, the sums and the pool.
 *
 * With no sums, no pool, no givens and no line of numbers alone, nothing tells
 * the sum: the lines are equations with one unknown sum, and slot is proved
 * when they alone give the asked place one whole number from 0 to 10 000, and
 * whole numbers from 0 to 10 000 in the other places make every line equal;
 * the others and the sum may be left open. When the equations leave the asked
 * place open, up to ten of the numbers it can take, the smallest first, are
 * the candidates. No answer when the lines contradict each other, or no whole
 * number fits. The search for the other numbers stops after 1000000 steps and
 * then proves nothing.
 *
 * line-sum and largest-sum ask no place and take no givens, and are refused
 * with sums, with the rule neighbours, with a line of numbers alone, which
 * tells the sum, and with a pool that has a card that is no number or another
 * count of cards than of open places. With a pool, every card goes in one
 * place, and the answer to line-sum is the one sum of every filling that makes
 * the lines equal: where the lines and the total of the cards fix the sum — a
 * star, a grid, any figure whose places lie on equally many lines — one
 * filling is enough, with up to 12 open places; elsewhere, and always for
 * largest-sum, every filling is tried, with at most 9. Fillings with different
 * sums give line-sum its candidates; largest-sum answers the largest or the
 * smallest of them. With no pool, line-sum is proved when the equations give
 * the sum one whole number and whole numbers from 0 to 10 000 fill the places,
 * which may repeat, as slot has them. No filling, no answer; the search with a
 * pool stops after 4000000 tries.
 *
 * In a figure of the rule neighbours each box, the middle of a side, is the
 * sum of the two circles beside it, the corners, and slot asks a circle or a
 * box, with no givens. The circles take whole numbers from 0, every number
 * the boxes shown allow, places with the same text or thing one number; the
 * boxes that show none follow, and a figure that only a box over 10 000
 * fills has no answer. An empty circle beside no box that shows a number is
 * refused. The answer is proved when every filling gives the asked place one
 * number, though the circles may take many; when fillings give it more, at
 * most the ten smallest are the candidates. This search stops after
 * 2000000 tries.
 *
 * In a figure of the rule product every line is multiplied, not added: givens.sum, 1 to 1 000 000, a
 * tag of sums and the answers of line-sum and largest-sum are products, and slot, line-sum and
 * largest-sum are asked of it with the refusals above, but that no equation helps. So slot needs a
 * pool, a product told or a line of numbers alone, line-sum needs a pool, and both answer from every
 * filling, line-sum with at most 9 open places in any figure. The places take whole numbers from 1 to
 * 10 000; every line's product is at most 1 000 000, and where the cards could make every line one
 * larger product, nothing is proved but the least product, where the cards make one that is no larger.
 * Refused too: cards so large that a line of them could multiply past 9 007 199 254 740 991. The cross
 * of arm 1 with the middle asked, the cards 2, 3, 4, 6, 12 and givens.sum 72 gives 3; the triangle of
 * perSide 3 with the cards 1, 2, 3, 4, 6, 12 gives largest-sum 72, and with "least" 24.
 */
export type MagicQuestion =
  | { ask: "slot" }
  | { ask: "line-sum" }
  | { ask: "largest-sum"; which: "most" | "least" }
  | { ask: "asked-sum" };

export type MagicGivens = {
  /** The sum, or the product, of every line with no tag, as the statement gives it; for slot and asked-sum. */
  sum?: number;
};

const members = { slot: [], "line-sum": [], "largest-sum": ["which"], "asked-sum": [] } as const;

/** The fewest and the most places that asked-sum takes together. */
const askedLeast = 2;
const askedMost = 6;

const byProduct = (scene: MagicScene) => scene.rule === "product";

/** The search of slot stops after so many tries, and the search for equal lines after so many. */
const tries = 1000000;
const equalTries = 4000000;
/** The most open places whose fillings are all tried for the sums the lines can have. */
const openMost = 9;
/** How many numbers of a place the equations leave open are looked for. */
const candidatesMost = 10;

const openOf = (scene: MagicScene) =>
  scene.slots.flatMap((e, i) => (numberOf(e) === undefined ? [i] : []));

/** isUntold tells whether nothing tells slot a sum: no tag, no given sum, no full line, and no cards. */
const isUntold = (scene: MagicScene, givens: MagicGivens) =>
  scene.sums === undefined &&
  scene.pool === undefined &&
  givens.sum === undefined &&
  shared(scene, sumsOf(scene, givens)) === undefined;

/**
 * equalLines is the lines of a figure as equations with one unknown sum, unknown 0; of gives the
 * unknown of an open place, one for all places with the same text or thing. With a pool, the open
 * places hold its cards, so they add up to the cards' total. The places of asked, when there are any,
 * have what they make together for the last unknown.
 */
function equalLines(
  scene: MagicScene,
  asked: readonly number[] = [],
): { system: Reduced | undefined; of: Map<number, number>; all: number } {
  const open = openOf(scene);
  const ties = scene.slots.map(tieOf);
  const of = new Map<number, number>();
  let width = 1;
  for (const i of open) {
    const twin = open.find((j) => j < i && ties[j] !== undefined && ties[j] === ties[i]);
    of.set(i, twin === undefined ? width++ : of.get(twin)!);
  }
  const all = width;
  if (asked.length > 0) width++;
  const equation = (places: readonly number[], sum: -1 | 0, rest: number): Equation => {
    const terms = [sum, ...Array<number>(width - 1).fill(0)];
    for (const i of places) if (of.has(i)) terms[of.get(i)!]! += 1;
    return { terms, rest: rest - places.reduce((n, i) => n + (numberOf(scene.slots[i]!) ?? 0), 0) };
  };
  const equations = magicLines(scene).map((line) => equation(line, -1, 0));
  if (scene.pool) {
    const total = (scene.pool as number[]).reduce((a, b) => a + b, 0);
    equations.push(equation(open, 0, total));
  }
  if (asked.length > 0) {
    const terms = Array<number>(width).fill(0);
    for (const i of asked) terms[of.get(i)!]! += 1;
    terms[all] = -1;
    equations.push({ terms, rest: 0 });
  }
  return { system: reduce(equations, width), of, all };
}

const asksOf = (scene: MagicScene) => scene.slots.flatMap((e, i) => (contentOf(e).ask ? [i] : []));

function tieOf(e: Entry): string | undefined {
  if (numberOf(e) !== undefined) return undefined;
  const c = contentOf(e);
  if (c.text !== undefined) return `text ${c.text}`;
  if (c.thing !== undefined) return `thing ${thingKey(c.thing)}`;
  return undefined;
}

/**
 * sumsOf is the sum each line must add up to: its tag, or the sum the
 * statement gives; undefined for the one sum every line shares, unknown.
 */
function sumsOf(scene: MagicScene, givens: MagicGivens): (number | undefined)[] {
  return magicLines(scene).map((_, i) => {
    const tag = scene.sums?.[i];
    return typeof tag === "number" ? tag : givens.sum;
  });
}

/** shared is the one sum of the lines, when no line has a sum of its own and a line is all numbers. */
function shared(scene: MagicScene, sums: readonly (number | undefined)[]): number | undefined {
  if (sums.some((s) => s !== undefined)) return undefined;
  for (const line of magicLines(scene)) {
    const values = line.map((j) => numberOf(scene.slots[j]!));
    if (values.every((v) => v !== undefined))
      return byProduct(scene) ? productOf(values) : values.reduce((a, b) => a + b, 0);
  }
  return undefined;
}

function check(question: unknown, givens: unknown, scene: MagicScene | undefined): string[] {
  const problems: Problems = [];
  if (givens !== undefined) {
    if (!isObj(givens)) problems.push("givens: must be an object");
    else {
      only(givens, ["sum"], "givens", problems, "the givens of a magic figure");
      if (givens.sum !== undefined)
        if (scene && byProduct(scene)) int(givens.sum, "givens.sum", problems, 1, productMost);
        else int(givens.sum, "givens.sum", problems, 0, 99999);
    }
  }
  const read = askOf(question, members, problems);
  if (!read) return problems;
  if (!scene) sceneless(read.ask, "a scene of magic, the figure", problems);
  if (read.ask === "largest-sum")
    oneOf(read.q.which, ["most", "least"], "question.which", problems);
  if (!scene || problems.length > 0) return problems;
  if (read.ask === "line-sum" || read.ask === "largest-sum") {
    checkEqual(read.ask, scene, givens as MagicGivens | undefined, problems);
    if (problems.length === 0) checkCards(scene, problems);
    return problems;
  }
  const asks = asksOf(scene).length;
  if (read.ask === "asked-sum") {
    if (scene.rule)
      problems.push(`rule: asked-sum adds places up, and the figure has the rule ${scene.rule}`);
    if (asks < askedLeast || asks > askedMost)
      problems.push(
        `slots: asked-sum takes ${askedLeast} to ${askedMost} places {"ask": true} together; the figure has ${asks}${asks === 1 ? ", which slot asks" : ""}`,
      );
    if (scene.rule) return problems;
  } else if (asks !== 1)
    problems.push(
      `slots: slot needs exactly one {"ask": true}, the place it asks; the figure has ${asks}`,
    );
  if (scene.rule === "neighbours") {
    if ((givens as MagicGivens | undefined)?.sum !== undefined)
      problems.push("givens.sum: a figure of the rule neighbours has no line sums");
    const sides = ringOf(scene);
    scene.slots.forEach((e, i) => {
      if (i % 2 === 1 || numberOf(e) !== undefined) return;
      if (!sides.some((s) => (s.a === i || s.b === i) && s.shown !== undefined))
        problems.push(
          `slots[${i}]: a circle with no number, beside no box that shows one; nothing bounds it`,
        );
    });
    return problems;
  }
  const sum = (givens as MagicGivens | undefined)?.sum;
  scene.sums?.forEach((tag, i) => {
    if (isObj(tag))
      problems.push(`sums[${i}]: asks the sum of a line, and ${read.ask} asks a place`);
    else if (tag === null && sum === undefined)
      problems.push(`sums[${i}]: shows no sum; givens.sum gives the sum the statement names`);
  });
  if (sum !== undefined && scene.sums?.every((tag) => typeof tag === "number"))
    problems.push("givens.sum: every line shows its own sum");
  if (read.ask === "asked-sum") {
    const sums = sumsOf(scene, (givens as MagicGivens | undefined) ?? {});
    const whole = magicLines(scene).findIndex(
      (line, l) =>
        sums[l] !== undefined &&
        line.length === asks &&
        line.every((i) => contentOf(scene.slots[i]!).ask),
    );
    if (whole >= 0)
      problems.push(
        `slots: the places asked are one whole line, whose sum ${sums[whole]} is told, so nothing is left to find`,
      );
  }
  scene.pool?.forEach((card, i) => {
    if (typeof card !== "number") problems.push(`pool[${i}]: ${card} is no number to place`);
  });
  if (byProduct(scene) && isUntold(scene, (givens as MagicGivens | undefined) ?? {}))
    problems.push(
      "pool: with no cards, a figure of the rule product needs a product told or a line of numbers alone",
    );
  if (problems.length === 0) checkCards(scene, problems);
  return problems;
}

/** checkCards refuses cards of a figure of products so large that a line of them is not reckoned exactly. */
function checkCards(scene: MagicScene, problems: Problems): void {
  if (!byProduct(scene) || !scene.pool) return;
  const cards = [...(scene.pool as number[])].sort((a, b) => b - a);
  const largest = magicLines(scene).map((line) => {
    const shown = line.flatMap((i) => numberOf(scene.slots[i]!) ?? []);
    return productOf([...shown, ...cards.slice(0, line.length - shown.length)]);
  });
  if (Math.max(...largest) > Number.MAX_SAFE_INTEGER)
    problems.push("pool: the largest cards on one line multiply past what the solver reckons");
}

/** checkEqual records what keeps line-sum and largest-sum from a figure: what tells the sum, or cards that do not fill it. */
function checkEqual(
  ask: "line-sum" | "largest-sum",
  scene: MagicScene,
  givens: MagicGivens | undefined,
  problems: Problems,
): void {
  const before = problems.length;
  if (givens?.sum !== undefined)
    problems.push(`givens.sum: ${ask} asks for the sum of the lines; leave it out`);
  if (scene.rule === "neighbours") {
    problems.push(`rule: a figure of the rule neighbours has no line sums, and ${ask} asks them`);
    return;
  }
  if (scene.sums)
    problems.push(`sums: ${ask} asks for one sum of all lines that nothing tells; leave sums out`);
  for (const i of asksOf(scene))
    problems.push(`slots[${i}]: asks a place, and ${ask} asks no place; leave it empty`);
  if (shared(scene, []) !== undefined)
    problems.push(`slots: a line of numbers alone tells the sum that ${ask} asks`);
  const open = openOf(scene);
  if (!scene.pool) {
    if (ask === "largest-sum")
      problems.push("pool: largest-sum needs the cards that go in the open places");
    else if (byProduct(scene))
      problems.push(
        "pool: line-sum of a figure of the rule product needs the cards that go in the open places",
      );
    return;
  }
  scene.pool.forEach((card, i) => {
    if (typeof card !== "number") problems.push(`pool[${i}]: ${card} is no number to place`);
  });
  if (scene.pool.length !== open.length)
    problems.push(
      `pool: ${ask} puts every card in a place, and ${scene.pool.length} cards do not fill ${open.length} open places`,
    );
  if (problems.length > before || open.length <= openMost) return;
  if (ask === "largest-sum" || byProduct(scene) || !isFixed(scene))
    problems.push(
      `slots: ${ask} tries every way to fill the figure, at most ${openMost} open places, and there are ${open.length}`,
    );
}

/** isFixed tells whether the lines and the total of the cards leave no choice of the sum. */
function isFixed(scene: MagicScene): boolean {
  const { system } = equalLines(scene);
  return system === undefined || decided(system, 0) !== undefined;
}

/** A side of a ring of neighbours: its two circles, the box between them and the number it shows. */
type Side = { a: number; box: number; b: number; shown: number | undefined };

const ringOf = (scene: MagicScene): Side[] =>
  magicLines(scene).map((line) => {
    const [a, box, b] = line as [number, number, number];
    return { a, box, b, shown: numberOf(scene.slots[box]!) };
  });

/**
 * Found is what a search found: each answer with a filling, whether it stopped early, and whether a
 * filling makes the lines one product above the most.
 */
type Found = { answers: Map<number, number[]>; stopped: boolean; over?: boolean };

/** The most a box of a ring of neighbours holds, and how many tries its search stops after. */
const boxMost = largestNumber;
const ringTries = 2000000;

/**
 * ringFillings finds every filling of a ring of neighbours and gives each number of the asked place
 * with a filling, one whose boxes keep to their limit where there is one. A circle follows from
 * the one before it through a box that shows its number, so only one circle of each run of such
 * boxes is tried; as every empty circle stands beside one, a square has at most two runs.
 */
function ringFillings(scene: MagicScene, asked: number): Found {
  const sides = ringOf(scene);
  const circles = scene.slots.flatMap((_, i) => (i % 2 === 0 ? [i] : []));
  const value: (number | undefined)[] = scene.slots.map((e, i) =>
    i % 2 === 0 ? numberOf(e) : undefined,
  );
  const ties = scene.slots.map(tieOf);
  const tied = ties.flatMap((t, i) => (t !== undefined && ties.indexOf(t) < i ? [i] : []));
  const answers = new Map<number, number[]>();
  const out: Found = { answers, stopped: false };
  let left = ringTries;
  const keep = () => {
    const filled = value.map((v) => v ?? 0);
    for (const s of sides) {
      filled[s.box] = filled[s.a]! + filled[s.b]!;
      if (s.shown !== undefined && s.shown !== filled[s.box]) return;
    }
    if (tied.some((i) => filled[i] !== filled[ties.indexOf(ties[i])])) return;
    const answer = filled[asked]!;
    if (!answers.has(answer) || !inBounds(answers.get(answer)!)) answers.set(answer, filled);
  };
  const go = (): void => {
    const open = circles.filter((i) => value[i] === undefined);
    if (open.length === 0) {
      keep();
      return;
    }
    for (const s of sides) {
      if (s.shown === undefined || (value[s.a] === undefined) === (value[s.b] === undefined))
        continue;
      const [from, to] = value[s.a] === undefined ? [s.b, s.a] : [s.a, s.b];
      const rest = s.shown - value[from]!;
      if (rest < 0) return;
      value[to] = rest;
      go();
      value[to] = undefined;
      return;
    }
    const i = open[0]!;
    const beside = sides.filter((s) => (s.a === i || s.b === i) && s.shown !== undefined);
    const most = Math.min(...beside.map((s) => s.shown!));
    for (let v = 0; v <= most && !out.stopped; v++) {
      if (--left < 0) {
        out.stopped = true;
        break;
      }
      value[i] = v;
      go();
    }
    value[i] = undefined;
  };
  go();
  return out;
}

const inBounds = (values: readonly number[]) => values.every((v) => v <= boxMost);

function solveRing(scene: MagicScene, reads: string[]): Proof {
  const { answers: found, stopped } = ringFillings(scene, asksOf(scene)[0]!);
  if (stopped) return unsolved(`the search stopped after ${ringTries} tries`, reads);
  // Every filling found holds by the kind's own check of facts, as a check of the solver itself.
  const told = [...found.keys()]
    .filter((a) => checkScene({ ...scene, facts: { values: found.get(a) } }).length === 0)
    .sort((a, b) => a - b);
  if (told.length === 0)
    return unsolved("no numbers in the circles make every box the sum of its two", reads);
  if (!told.some((a) => inBounds(found.get(a)!)))
    return unsolved(`every way to fill the figure puts more than ${boxMost} in a box`, reads);
  if (told.length > 1) return several(told, "the figure allows for the place asked each of", reads);
  return solved({ number: told[0]! }, reads);
}

/**
 * Search is how fillings goes: from which places first, and how many tries; with bySum an answer is
 * the one sum of the lines, and a sum that has a filling is not tried again.
 */
type Search = { order?: readonly number[]; tries: number; bySum?: true };

/**
 * Reckoning is how a line's numbers go together: what an empty line makes, which is the least number
 * of a place too, and the most of a place; a number put in or taken out; whether what a line makes so
 * far can still come to what it must, and what it lacks.
 */
type Reckoning = {
  start: number;
  most: number;
  put: (total: number, v: number) => number;
  take: (total: number, v: number) => number;
  leads: (total: number, want: number) => boolean;
  lacks: (total: number, want: number) => number;
};
const adding: Reckoning = {
  start: 0,
  most: Number.POSITIVE_INFINITY,
  put: (total, v) => total + v,
  take: (total, v) => total - v,
  leads: (total, want) => total <= want,
  lacks: (total, want) => want - total,
};
const multiplying: Reckoning = {
  start: 1,
  most: largestNumber,
  put: (total, v) => total * v,
  take: (total, v) => total / v,
  leads: (total, want) => want % total === 0,
  lacks: (total, want) => want / total,
};

/** divisorsOf lists the numbers of a place, 1 to 10 000, that a product can be shared by. */
function divisorsOf(product: number): number[] {
  return Array.from({ length: Math.min(product, largestNumber) }, (_, i) => i + 1).filter(
    (v) => product % v === 0,
  );
}

/** fillings tries every way to fill the open places and gives each answer, read off a filling, with one. */
function fillings(
  scene: MagicScene,
  givens: MagicGivens,
  answerOf: (values: readonly number[]) => number,
  search: Search,
): Found {
  const lines = magicLines(scene);
  const sums = sumsOf(scene, givens);
  let one = shared(scene, sums);
  const product = byProduct(scene);
  const by = product ? multiplying : adding;
  const value = scene.slots.map((e) => numberOf(e) ?? by.start);
  const open = search.order ?? openOf(scene);
  const ties = scene.slots.map(tieOf);
  const on = scene.slots.map((_, i) => lines.flatMap((line, l) => (line.includes(i) ? [l] : [])));
  // What each line holds so far, and how many of its places are still open.
  const total = lines.map((line) => line.reduce((s, j) => by.put(s, value[j]!), by.start));
  const empty = lines.map((line) => line.filter((j) => open.includes(j)).length);
  const pool = scene.pool as number[] | undefined;
  const used = pool?.map(() => false);
  const bound = (i: number) =>
    Math.min(...on[i]!.map((l) => sums[l] ?? one ?? Number.POSITIVE_INFINITY));
  const divisors = new Map<number, number[]>();
  /** numbersFor lists the whole numbers a place may take with no cards, by the least its lines must come to. */
  const numbersFor = (i: number): number[] => {
    const most = bound(i);
    if (!product) return Array.from({ length: most + 1 }, (_, v) => v);
    if (!divisors.has(most)) divisors.set(most, divisorsOf(most));
    return divisors.get(most)!;
  };
  const tied = new Map<string, number[]>();
  const out: Found = { answers: new Map(), stopped: false };
  let left = search.tries;
  const fits = (i: number) =>
    on[i]!.every((l) => {
      const want = sums[l] ?? one;
      if (empty[l] === 0) return want === undefined || total[l] === want;
      return want === undefined || by.leads(total[l]!, want);
    });
  const put = (i: number, v: number, sign: 1 | -1) => {
    value[i] = sign === 1 ? v : by.start;
    for (const l of on[i]!) {
      total[l] = sign === 1 ? by.put(total[l]!, v) : by.take(total[l]!, v);
      empty[l]! -= sign;
    }
  };
  /** lacks is what the one open place of a line of known sum must hold, a place's on any such line. */
  const lacks = (i: number): number | undefined => {
    const l = on[i]!.find((k) => empty[k] === 1 && (sums[k] ?? one) !== undefined);
    return l === undefined ? undefined : by.lacks(total[l]!, (sums[l] ?? one)!);
  };
  const go = (places: readonly number[]): void => {
    if (places.length === 0) {
      if (product && total.some((t) => t > productMost)) {
        out.over = true;
        return;
      }
      const answer = answerOf(value);
      if (!out.answers.has(answer)) out.answers.set(answer, [...value]);
      return;
    }
    const i = places.find((k) => lacks(k) !== undefined) ?? places[0]!;
    const only = lacks(i);
    const rest = places.filter((k) => k !== i);
    const tie = ties[i];
    const held = tie === undefined ? undefined : tied.get(tie);
    const choices: [number, number | undefined][] = pool
      ? pool.flatMap((card, c): [number, number | undefined][] =>
          used![c] || pool.slice(0, c).some((d, b) => !used![b] && d === card) ? [] : [[card, c]],
        )
      : (only === undefined ? numbersFor(i) : [only]).map((v) => [v, undefined]);
    for (const [v, c] of choices) {
      if ((held && held[0] !== v) || (only !== undefined && only !== v)) continue;
      if (v < by.start || v > by.most || !Number.isInteger(v)) continue;
      if (--left < 0) {
        out.stopped = true;
        return;
      }
      put(i, v, 1);
      if (c !== undefined) used![c] = true;
      if (tie !== undefined) {
        if (held) held[1]!++;
        else tied.set(tie, [v, 1]);
      }
      // With one sum shared and unknown, the first line filled sets it.
      const before = one;
      if (one === undefined && sums.every((s) => s === undefined)) {
        const full = on[i]!.find((l) => empty[l] === 0);
        if (full !== undefined) one = total[full];
      }
      const sum = search.bySum ? (sums[0] ?? one) : undefined;
      if (fits(i) && (sum === undefined || !out.answers.has(sum))) go(rest);
      one = before;
      if (tie !== undefined) {
        const h = tied.get(tie)!;
        if (--h[1]! === 0) tied.delete(tie);
      }
      if (c !== undefined) used![c] = false;
      put(i, v, -1);
      if (out.stopped) return;
    }
  };
  go(open);
  return out;
}

/** kept gives the answers whose filling holds by the kind's own check of facts, as a check of the solver itself. */
const kept = (scene: MagicScene, found: Found) =>
  [...found.answers]
    .filter(([, values]) => checkScene({ ...scene, facts: { values } }).length === 0)
    .map(([answer]) => answer)
    .sort((a, b) => a - b);

const noFilling = "no way to fill the open places makes every line add up to one sum";
const noProduct = "no way to fill the open places makes every line multiply to one product";
const overMost = `the cards can make every line multiply to more than ${productMost}`;

/**
 * solveUntold answers from the equations alone: the asked place, what the asked places make together,
 * or the sum of the lines when none is asked.
 */
function solveUntold(scene: MagicScene, asked: readonly number[], reads: string[]): Proof {
  const { system, of, all } = equalLines(scene, asked.length > 1 ? asked : []);
  const what = ["the sum", "the place asked"][asked.length] ?? "what the places asked make";
  if (!system) return unsolved(`${noFilling}: the lines contradict each other`, reads);
  const unknown = asked.length === 0 ? 0 : asked.length > 1 ? all : of.get(asked[0]!)!;
  const steps: Steps = { left: tries };
  const shown = Math.max(0, ...scene.slots.map((e) => numberOf(e) ?? 0));
  const filled = (s: Reduced, held = 0): boolean => {
    const values = fill(s, steps, Math.max(2 * shown, held));
    if (!values) return false;
    const facts = { values: scene.slots.map((e, i) => numberOf(e) ?? values[of.get(i)!]!) };
    return checkScene({ ...scene, facts }).length === 0;
  };
  const answer = decided(system, unknown);
  if (answer !== undefined) {
    if (!Number.isInteger(answer) || answer < 0 || (asked.length > 0 && answer > largestNumber))
      return unsolved(`the lines give ${what} no whole number from 0 to ${largestNumber}`, reads);
    if (filled(system)) return solved({ number: answer }, reads);
    return unsolved(steps.left < 0 ? `the search stopped after ${tries} steps` : noFilling, reads);
  }
  const can: number[] = [];
  const most = asked.length === 0 ? largestNumber * scene.slots.length : largestNumber;
  for (let v = 0; v <= most && can.length < candidatesMost && steps.left >= 0; v++) {
    // Each number tried is so many steps, for it reduces the system anew.
    steps.left -= 50;
    const terms = Array.from({ length: system.width }, (_, i) => (i === unknown ? 1 : 0));
    const fixed = reduce([...system.rows, { terms, rest: v }], system.width);
    if (fixed && filled(fixed, v)) can.push(v);
  }
  if (can.length === 0 && steps.left >= 0) return unsolved(noFilling, reads);
  const some = can.length > 0 ? `; it can be ${can.join(", ")}` : "";
  return unsolved(
    `the lines do not decide ${what}${some}`,
    reads,
    can.map((number) => ({ number })),
  );
}

/** solveCards finds the sums, or the products, that all lines can have with every card in a place. */
function solveCards(
  scene: MagicScene,
  question: Exclude<MagicQuestion, { ask: "slot" | "asked-sum" }>,
  reads: string[],
): Proof {
  const product = byProduct(scene);
  const none = product ? noProduct : noFilling;
  // No equation helps a figure of products; of sums, they may tell the one sum of the lines.
  const { system } = product ? { system: { rows: [], width: 1 } } : equalLines(scene);
  if (!system) return unsolved(noFilling, reads);
  const sum = decided(system, 0);
  if (sum !== undefined && (!Number.isInteger(sum) || sum < 0)) return unsolved(noFilling, reads);
  const lines = magicLines(scene);
  const open = new Set(openOf(scene));
  const openIn = (line: readonly number[]) => line.filter((i) => open.has(i));
  // Line after line, those with the fewest open places first: a full line tells the sum early.
  const order = new Set(
    [...lines]
      .map(openIn)
      .sort((a, b) => a.length - b.length)
      .flat(),
  );
  const found = fillings(
    scene,
    sum === undefined ? {} : { sum },
    (values) => {
      const first = lines[0]!.map((i) => values[i]!);
      return product ? productOf(first) : first.reduce((a, b) => a + b, 0);
    },
    { order: [...order], tries: equalTries, bySum: true },
  );
  if (found.stopped) return unsolved(`the search stopped after ${equalTries} tries`, reads);
  const sums = kept(scene, found);
  // A product above the most is larger than every one kept, so the smallest of these is the least of all.
  const least = question.ask === "largest-sum" && question.which === "least" && sums.length > 0;
  if (found.over && !least) return unsolved(overMost, reads);
  if (sums.length === 0) return unsolved(none, reads);
  if (question.ask === "largest-sum")
    return solved({ number: question.which === "most" ? sums.at(-1)! : sums[0]! }, reads);
  if (sums.length > 1)
    return several(sums, `the lines can all ${product ? "multiply" : "add up"} to each of`, reads);
  return solved({ number: sums[0]! }, reads);
}

function solve(
  scene: MagicScene | undefined,
  question: MagicQuestion,
  givens: MagicGivens = {},
): Proof {
  if (!scene) return noScene;
  const reads = [
    ...scene.slots.map((_, i) => `slots[${i}]`),
    ...(scene.sums ?? []).flatMap((tag, i) => (typeof tag === "number" ? [`sums[${i}]`] : [])),
    ...(scene.pool ? ["pool"] : []),
  ];
  if (question.ask === "line-sum" || question.ask === "largest-sum")
    return scene.pool ? solveCards(scene, question, reads) : solveUntold(scene, [], reads);
  if (scene.rule === "neighbours") return solveRing(scene, reads);
  const asked = asksOf(scene);
  if (isUntold(scene, givens ?? {})) return solveUntold(scene, asked, reads);
  const together = (values: readonly number[]) => asked.reduce((n, i) => n + values[i]!, 0);
  const found = fillings(scene, givens ?? {}, together, { tries });
  if (found.stopped) return unsolved(`the search stopped after ${tries} tries`, reads);
  if (found.over) return unsolved(overMost, reads);
  const told = kept(scene, found);
  if (told.length === 0)
    return unsolved(
      `no way to fill the open places makes every line ${byProduct(scene) ? "multiply to its product" : "add up"}`,
      reads,
    );
  if (told.length > 1)
    return unsolved(
      `the figure allows each of ${told.join(", ")} for the ${asked.length > 1 ? "places asked together" : "place asked"}`,
      reads,
      told.map((number) => ({ number })),
    );
  return solved({ number: told[0]! }, reads);
}

/** The facts of a magic figure are its places that show a number, its sums shown, and its cards. */
function facts(scene: MagicScene): string[] {
  return [
    ...scene.slots.flatMap((e, i) => (numberOf(e) === undefined ? [] : [`slots[${i}]`])),
    ...(scene.sums ?? []).flatMap((tag, i) => (typeof tag === "number" ? [`sums[${i}]`] : [])),
    ...(scene.pool ?? []).map((_, i) => `pool[${i}]`),
  ];
}

/** magicSolver fills a magic figure: the questions of MagicQuestion. */
export const magicSolver: Solver<MagicScene, MagicQuestion, MagicGivens> = {
  name: "magic",
  kinds: ["magic"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
