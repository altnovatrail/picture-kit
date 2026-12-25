import { type MagicScene, magicLines } from "../kinds/magic.ts";
import { contentOf, type Entry, numberOf } from "../kinds/magic-parts.ts";
import { int, isObj, largestNumber, only, type Problems } from "../read.ts";
import { check as checkScene } from "../render.ts";
import { thingKey } from "../things.ts";
import { noScene, type Proof, type Solver, several, solved, unsolved } from "./proof.ts";
import { askOf, sceneless } from "./question.ts";

/**
 * The question about a magic figure, whose lines each add up to a sum.
 *
 * - `slot`: the number of the asked place, the one {"ask": true}, a number.
 *
 * A line's sum is its tag in sums; where sums holds null, or the figure has
 * no sums, the statement gives it: givens.sum, the sum of every line with no
 * tag. With neither, every line adds up to one sum, which the figure does
 * not show. A place that shows a number gives it; an empty place, a text or
 * a thing takes a number, and places with the same text or the same thing
 * take the same one. With a pool, the open places take cards of the pool,
 * each card once, as the kind's check of facts has them; without one, any
 * whole number from 0, so every open place must lie on a line whose sum is
 * known — given, or shown by a line of numbers alone — and is never larger
 * than it. The solver tries every way to fill the open places, place by
 * place, one that ends a line by the number the line lacks and first,
 * pruning a line that passes its sum, and keeps each filling under
 * which every line adds up, which passes the kind's own check of facts too;
 * the search stops after 1000000 tries. The answer is proved when every
 * filling gives the asked place one number; when they give it more, those
 * are the candidates. It reads the places, the sums and the pool.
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
 */
export type MagicQuestion = { ask: "slot" };

export type MagicGivens = {
  /** The sum of every line with no tag, as the statement gives it. */
  sum?: number;
};

const members = { slot: [] } as const;

/** The search stops after so many tries. */
const tries = 1000000;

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
    if (values.every((v) => v !== undefined)) return values.reduce((a, b) => a! + b!, 0);
  }
  return undefined;
}

function check(question: unknown, givens: unknown, scene: MagicScene | undefined): string[] {
  const problems: Problems = [];
  if (givens !== undefined) {
    if (!isObj(givens)) problems.push("givens: must be an object");
    else {
      only(givens, ["sum"], "givens", problems, "the givens of a magic figure");
      if (givens.sum !== undefined) int(givens.sum, "givens.sum", problems, 0, 99999);
    }
  }
  const read = askOf(question, members, problems);
  if (!read) return problems;
  if (!scene) sceneless(read.ask, "a scene of magic, the figure", problems);
  if (!scene || problems.length > 0) return problems;
  const asks = asksOf(scene).length;
  if (asks !== 1)
    problems.push(
      `slots: slot needs exactly one {"ask": true}, the place it asks; the figure has ${asks}`,
    );
  if (scene.rule) {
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
  const lines = magicLines(scene);
  const sum = (givens as MagicGivens | undefined)?.sum;
  scene.sums?.forEach((tag, i) => {
    if (isObj(tag)) problems.push(`sums[${i}]: asks the sum of a line, and slot asks a place`);
    else if (tag === null && sum === undefined)
      problems.push(`sums[${i}]: shows no sum; givens.sum gives the sum the statement names`);
  });
  if (sum !== undefined && scene.sums?.every((tag) => typeof tag === "number"))
    problems.push("givens.sum: every line shows its own sum");
  scene.pool?.forEach((card, i) => {
    if (typeof card !== "number") problems.push(`pool[${i}]: ${card} is no number to place`);
  });
  if (problems.length > 0 || scene.pool) return problems;
  const sums = sumsOf(scene, { ...(sum !== undefined ? { sum } : {}) });
  const one = shared(scene, sums);
  scene.slots.forEach((e, i) => {
    if (numberOf(e) !== undefined) return;
    const bounded = lines.some((line, l) => line.includes(i) && (sums[l] ?? one) !== undefined);
    if (!bounded)
      problems.push(
        `slots[${i}]: lies on no line whose sum is known, and there is no pool; nothing bounds it`,
      );
  });
  return problems;
}

/** A side of a ring of neighbours: its two circles, the box between them and the number it shows. */
type Side = { a: number; box: number; b: number; shown: number | undefined };

const ringOf = (scene: MagicScene): Side[] =>
  magicLines(scene).map((line) => {
    const [a, box, b] = line as [number, number, number];
    return { a, box, b, shown: numberOf(scene.slots[box]!) };
  });

type Found = { answers: Map<number, number[]>; stopped: boolean };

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

/** fillings tries every way to fill the open places and gives each number of the asked place with a filling. */
function fillings(scene: MagicScene, givens: MagicGivens, asked: number): Found {
  const lines = magicLines(scene);
  const sums = sumsOf(scene, givens);
  let one = shared(scene, sums);
  const value = scene.slots.map((e) => numberOf(e) ?? 0);
  const open = scene.slots.flatMap((e, i) => (numberOf(e) === undefined ? [i] : []));
  const ties = scene.slots.map(tieOf);
  const on = scene.slots.map((_, i) => lines.flatMap((line, l) => (line.includes(i) ? [l] : [])));
  // What each line holds so far, and how many of its places are still open.
  const total = lines.map((line) => line.reduce((s, j) => s + value[j]!, 0));
  const empty = lines.map((line) => line.filter((j) => open.includes(j)).length);
  const pool = scene.pool as number[] | undefined;
  const used = pool?.map(() => false);
  const bound = (i: number) =>
    Math.min(...on[i]!.map((l) => sums[l] ?? one ?? Number.POSITIVE_INFINITY));
  const tied = new Map<string, number[]>();
  const out: Found = { answers: new Map(), stopped: false };
  let left = tries;
  const fits = (i: number) =>
    on[i]!.every((l) => {
      const want = sums[l] ?? one;
      if (empty[l] === 0) return want === undefined || total[l] === want;
      return want === undefined || total[l]! <= want;
    });
  const put = (i: number, v: number, sign: 1 | -1) => {
    value[i] = sign === 1 ? v : 0;
    for (const l of on[i]!) {
      total[l]! += sign * v;
      empty[l]! -= sign;
    }
  };
  /** lacks is what the one open place of a line of known sum must hold, a place's on any such line. */
  const lacks = (i: number): number | undefined => {
    const l = on[i]!.find((k) => empty[k] === 1 && (sums[k] ?? one) !== undefined);
    return l === undefined ? undefined : (sums[l] ?? one)! - total[l]!;
  };
  const go = (places: readonly number[]): void => {
    if (places.length === 0) {
      const answer = value[asked]!;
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
      : Array.from({ length: only === undefined ? bound(i) + 1 : 1 }, (_, v) => [
          only ?? v,
          undefined,
        ]);
    for (const [v, c] of choices) {
      if ((held && held[0] !== v) || (only !== undefined && only !== v) || v < 0) continue;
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
      if (fits(i)) go(rest);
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

function solve(
  scene: MagicScene | undefined,
  _question: MagicQuestion,
  givens: MagicGivens = {},
): Proof {
  if (!scene) return noScene;
  const reads = [
    ...scene.slots.map((_, i) => `slots[${i}]`),
    ...(scene.sums ?? []).flatMap((tag, i) => (typeof tag === "number" ? [`sums[${i}]`] : [])),
    ...(scene.pool ? ["pool"] : []),
  ];
  if (scene.rule) return solveRing(scene, reads);
  const found = fillings(scene, givens ?? {}, asksOf(scene)[0]!);
  if (found.stopped) return unsolved(`the search stopped after ${tries} tries`, reads);
  // Every filling found holds by the kind's own check of facts, as a check of the solver itself.
  const told = [...found.answers]
    .filter(([, values]) => checkScene({ ...scene, facts: { values } }).length === 0)
    .map(([answer]) => answer)
    .sort((a, b) => a - b);
  if (told.length === 0)
    return unsolved("no way to fill the open places makes every line add up", reads);
  if (told.length > 1)
    return unsolved(
      `the figure allows each of ${told.join(", ")} for the place asked`,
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

/** magicSolver fills a magic figure: the question of MagicQuestion. */
export const magicSolver: Solver<MagicScene, MagicQuestion, MagicGivens> = {
  name: "magic",
  kinds: ["magic"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
