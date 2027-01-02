// The game of heaps parted and joined: a move makes one or two heaps into some others, and whoever
// cannot move loses. Every position is a list of heaps, worked out once, back from the last ones.

import { int, list, type Obj, only, type Problems } from "../read.ts";

/**
 * The givens of a game of heaps that no scene draws, for the question outcome: `heaps`, how many
 * things each holds, 1 to 14 heaps of at least 1 and at most 30 in all; a move takes `of` heaps, 1
 * or 2, and makes them into `into` heaps, 1 to 4 and never as many as it took, in any way that
 * leaves none empty; whoever cannot move loses. 2 into 1 joins two, 1 into 2 parts one. And
 * `players`, two different names of at most 12 characters, the first of whom moves first, "first"
 * and "second" when they are left out.
 */
export type HeapsGivens = {
  heaps: number[];
  of: 1 | 2;
  into: 1 | 2 | 3 | 4;
  players?: [string, string];
};

const mostHeaps = 14;
const mostThings = 30;
const mostInto = 4;

/** partsOf lists the ways to part so many things into k heaps, none empty, the largest first. */
function partsOf(things: number, k: number, most = things): number[][] {
  if (k === 0) return things === 0 ? [[]] : [];
  const out: number[][] = [];
  for (let first = Math.min(most, things - k + 1); first * k >= things && first > 0; first--)
    for (const rest of partsOf(things - first, k - 1, first)) out.push([first, ...rest]);
  return out;
}

/** taken lists the ways to take one or two heaps: what they hold together, and the heaps left. */
function taken(heaps: readonly number[], of: 1 | 2): { things: number; left: number[] }[] {
  const out: { things: number; left: number[] }[] = [];
  heaps.forEach((a, i) => {
    // Equal heaps stand side by side, and taking another of them is the same move.
    if (heaps[i - 1] === a) return;
    const left = heaps.filter((_, k) => k !== i);
    if (of === 1) out.push({ things: a, left });
    else
      for (const { things: b, left: rest } of taken(left.slice(i), 1))
        out.push({ things: a + b, left: [...left.slice(0, i), ...rest] });
  });
  return out;
}

/** HeapsEnd is whether the player to move wins, and whether an even or an odd number of moves can still come. */
export type HeapsEnd = { wins: boolean; even: boolean; odd: boolean };

/** heapsEnd works out the game from its givens. */
export function heapsEnd({ heaps, of, into }: HeapsGivens): HeapsEnd {
  const known = new Map<string, HeapsEnd>();
  const ways = Array.from({ length: mostThings + 1 }, (_, things) => partsOf(things, into));
  const look = (at: readonly number[]): HeapsEnd => {
    const key = String.fromCharCode(...at);
    const before = known.get(key);
    if (before) return before;
    const next = taken(at, of).flatMap(({ things, left }) =>
      ways[things]!.map((made) => look([...left, ...made].sort((a, b) => b - a))),
    );
    const end = {
      wins: next.some((e) => !e.wins),
      even: next.length === 0 || next.some((e) => e.odd),
      odd: next.some((e) => e.even),
    };
    known.set(key, end);
    return end;
  };
  return look([...heaps].sort((a, b) => b - a));
}

/** checkHeaps refuses givens that tell no game of heaps, or one that is over. */
export function checkHeaps(givens: Obj, problems: Problems): void {
  only(givens, ["heaps", "of", "into", "players"], "givens", problems, "the givens of outcome");
  const before = problems.length;
  const heaps = list(givens.heaps, "givens.heaps", problems, 1, mostHeaps);
  heaps.forEach((heap, i) => {
    int(heap, `givens.heaps[${i}]`, problems, 1, mostThings);
  });
  const of = int(givens.of, "givens.of", problems, 1, 2);
  const into = int(givens.into, "givens.into", problems, 1, mostInto);
  if (problems.length > before) return;
  const all = (heaps as number[]).reduce((sum, h) => sum + h, 0);
  if (all > mostThings)
    problems.push(`givens.heaps: hold ${all} in all, and at most ${mostThings} are worked out`);
  if (of === into)
    problems.push("givens.into: must not be givens.of, for the game would never have to end");
  if (problems.length > before) return;
  if (!taken(heaps as number[], of as 1 | 2).some(({ things }) => things >= into))
    problems.push("givens.heaps: no move is left, and the game is over");
}
