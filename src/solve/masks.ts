// Sets of up to 30 things held as the bits of one number, and the fewest groups of things some of
// which may not stand together.

/** ones counts the things of a set. */
export function ones(set: number): number {
  let left = set;
  let count = 0;
  for (; left !== 0; left &= left - 1) count++;
  return count;
}

/** placesIn lists the things of a set by their places, the first first. */
export function placesIn(set: number): number[] {
  const out: number[] = [];
  for (let left = set; left !== 0; left &= left - 1) out.push(31 - Math.clz32(left & -left));
  return out;
}

/** together is the most things any two of which may not share a group, found one by one: a bound from below. */
function together(near: readonly number[]): number {
  let best = 0;
  for (const first of near) {
    let size = 1;
    for (let left = first; left !== 0; size++) {
      const next = placesIn(left).reduce((a, b) =>
        ones(near[b]! & left) > ones(near[a]! & left) ? b : a,
      );
      left &= near[next]!;
    }
    best = Math.max(best, size);
  }
  return best;
}

/**
 * fewestGroups is the fewest groups for things, near giving for each the things that may not share
 * its group; nothing when the tries run out. It tries so many groups, then one more: each time the
 * thing that the most groups are closed to goes into each group open to it, and into one new group
 * alone, since the empty ones are alike.
 */
export function fewestGroups(near: readonly number[], tries: number): number | undefined {
  let left = tries;
  const sorts = (most: number): boolean => {
    const groups: number[] = [];
    const go = (open: number): boolean => {
      if (open === 0) return true;
      const closed = (v: number) => groups.filter((g) => (g & near[v]!) !== 0).length;
      const next = placesIn(open).reduce((a, b) => {
        const more = closed(b) - closed(a) || ones(near[b]! & open) - ones(near[a]! & open);
        return more > 0 ? b : a;
      });
      for (let g = 0; g < Math.min(groups.length + 1, most); g++) {
        if (--left < 0) return false;
        if (((groups[g] ?? 0) & near[next]!) !== 0) continue;
        const isNew = g === groups.length;
        groups[g] = (groups[g] ?? 0) | (1 << next);
        if (go(open & ~(1 << next))) return true;
        if (isNew) groups.pop();
        else groups[g]! &= ~(1 << next);
      }
      return false;
    };
    return go(2 ** near.length - 1);
  };
  for (let most = together(near); ; most++) {
    if (sorts(most)) return most;
    if (left < 0) return undefined;
  }
}
