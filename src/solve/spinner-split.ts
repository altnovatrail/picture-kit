// best-split, a question of chance: things of two sorts are shared among boxes, one of the boxes is
// chosen, each equally well, then one thing out of it. Every sharing is tried.

import { frac } from "../kinds/round.ts";

type Frac = ReturnType<typeof frac>;

/** Sharing is what is told: how many things are lucky and how many others, how many boxes, and the fewest in one. */
export type Sharing = { lucky: number; others: number; boxes: number; each: number };

/** Best is the best chance among all sharings, and how many things the fullest box holds in the sharings that give it. */
export type Best = { chance: Frac; fullest: number[] };

/**
 * bestOf tries every sharing that leaves no box with fewer than each things, and gives the largest
 * chance of a lucky thing, or the smallest; nothing where there are too few things for the boxes.
 */
export function bestOf({ lucky, others, boxes, each }: Sharing, least: boolean): Best | undefined {
  let best: Best | undefined;
  // sum adds up the lucky parts of the boxes filled so far.
  const fill = (a: number, b: number, left: number, sum: Frac, fullest: number) => {
    const last = left === 1;
    for (let x = last ? a : 0; x <= a; x++)
      for (let y = last ? b : 0; y <= b; y++) {
        const held = x + y;
        if (held < each) continue;
        const now = frac(sum.p * held + x * sum.q, sum.q * held);
        const most = Math.max(fullest, held);
        if (!last) fill(a - x, b - y, left - 1, now, most);
        else take(frac(now.p, now.q * boxes), most);
      }
  };
  const take = (chance: Frac, fullest: number) => {
    const gap = best ? chance.p * best.chance.q - best.chance.p * chance.q : 0;
    if (!best || (least ? gap < 0 : gap > 0)) best = { chance, fullest: [fullest] };
    else if (gap === 0 && !best.fullest.includes(fullest)) best.fullest.push(fullest);
  };
  fill(lucky, others, boxes, frac(0), 0);
  return best;
}
