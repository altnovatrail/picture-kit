import { type MagicScene, magicLines } from "../kinds/magic.ts";
import { contentOf, type Entry, numberOf } from "../kinds/magic-parts.ts";
import { int, isObj, only, type Problems } from "../read.ts";
import { check as checkScene } from "../render.ts";
import { noScene, type Proof, type Solver, solved, unsolved } from "./proof.ts";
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
 * place, pruning a line that passes its sum, and keeps each filling under
 * which every line adds up, which passes the kind's own check of facts too;
 * the search stops after 1000000 tries. The answer is proved when every
 * filling gives the asked place one number; when they give it more, those
 * are the candidates. It reads the places, the sums and the pool.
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
  if (c.thing !== undefined) return `thing ${JSON.stringify(c.thing)}`;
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
      if (givens.sum !== undefined) int(givens.sum, "givens.sum", problems, 0, 9999);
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

type Found = { answers: Map<number, number[]>; stopped: boolean };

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
  const go = (p: number): void => {
    if (p === open.length) {
      const answer = value[asked]!;
      if (!out.answers.has(answer)) out.answers.set(answer, [...value]);
      return;
    }
    const i = open[p]!;
    const tie = ties[i];
    const held = tie === undefined ? undefined : tied.get(tie);
    const choices: [number, number | undefined][] = pool
      ? pool.flatMap((card, c): [number, number | undefined][] =>
          used![c] || pool.slice(0, c).some((d, b) => !used![b] && d === card) ? [] : [[card, c]],
        )
      : Array.from({ length: bound(i) + 1 }, (_, v): [number, number | undefined] => [
          v,
          undefined,
        ]);
    for (const [v, c] of choices) {
      if (held && held[0] !== v) continue;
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
      if (fits(i)) go(p + 1);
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
  go(0);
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
