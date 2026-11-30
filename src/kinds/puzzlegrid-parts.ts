// The searches of puzzle grids: each fills the open places of a puzzle every way its rule allows,
// and gives each filling it finds to a visitor, which may stop it. Each counts its steps and stops
// at budget, so that a puzzle with too many fillings, or too few clues, ends in time; a search
// tells whether it ran to its end. The kinds puzzlegrid and trihex build their puzzles from a
// scene, and their solvers run these searches.

/** The most steps a search takes before it stops unfinished. */
export const budget = 2_000_000;

/**
 * A group of places that holds from least to most marks: the places round a count, a row with its
 * count beside it, a window, or two places that may not both hold one.
 */
export type MarkGroup = { readonly cells: readonly number[]; least: number; most: number };

/**
 * A puzzle of marks: places 0 to size − 1, each fixed — true, a mark given; false, a place that
 * holds none, as a count or a hole — or open, undefined; and the groups every filling keeps.
 */
export type MarksPuzzle = {
  readonly size: number;
  readonly fixed: readonly (boolean | undefined)[];
  readonly groups: readonly MarkGroup[];
};

/**
 * searchMarks fills the open places of a puzzle of marks every way its groups allow, the places in
 * their order, and gives each filling to visit, which returns false to stop. With best, it seeks
 * the filling with the most or the fewest marks: it passes over every filling that cannot beat
 * the best found so far, so each filling it visits has more, or fewer, marks than the last. What
 * a filling can still reach it bounds by groups that share no place, each holding at most its
 * most and at least its least. It gives true when it ran to its end, false when visit stopped it
 * or the budget ran out.
 */
export function searchMarks(
  p: MarksPuzzle,
  visit: (marks: readonly boolean[]) => boolean,
  best?: "most" | "fewest",
): boolean {
  const groupsOf: number[][] = Array.from({ length: p.size }, () => []);
  p.groups.forEach((g, k) => {
    for (const c of g.cells) groupsOf[c]!.push(k);
  });
  const marked = p.groups.map(() => 0);
  const open = p.groups.map(() => 0);
  const marks: boolean[] = Array.from({ length: p.size }, () => false);
  const free: number[] = [];
  let count = 0;
  for (let c = 0; c < p.size; c++) {
    const f = p.fixed[c];
    if (f === undefined) {
      free.push(c);
      for (const k of groupsOf[c]!) open[k]!++;
    } else if (f) {
      marks[c] = true;
      count++;
      for (const k of groupsOf[c]!) marked[k]!++;
    }
  }
  const fits = (k: number) => {
    const g = p.groups[k]!;
    return marked[k]! <= g.most && marked[k]! + open[k]! >= g.least;
  };
  // The groups that bound a best search, tightest first, none sharing a place with another; and
  // for each step, how many places still to fill lie in none of them.
  const part: number[] = [];
  const taken = new Set<number>();
  if (best) {
    const ratio = (k: number) => {
      const g = p.groups[k]!;
      return (best === "most" ? g.most : -g.least) / g.cells.length;
    };
    const order = p.groups
      .map((_, k) => k)
      .filter((k) => p.groups[k]!.cells.length > 0 && (best === "most" || p.groups[k]!.least > 0))
      .sort((a, b) => ratio(a) - ratio(b) || a - b);
    for (const k of order) {
      const cells = p.groups[k]!.cells;
      if (cells.some((c) => taken.has(c))) continue;
      part.push(k);
      for (const c of cells) taken.add(c);
    }
  }
  const outside: number[] = Array.from({ length: free.length + 1 }, () => 0);
  for (let i = free.length - 1; i >= 0; i--)
    outside[i] = outside[i + 1]! + (taken.has(free[i]!) ? 0 : 1);
  const most = (i: number) =>
    part.reduce((t, k) => t + Math.min(p.groups[k]!.most - marked[k]!, open[k]!), outside[i]!);
  const least = () => part.reduce((t, k) => t + Math.max(0, p.groups[k]!.least - marked[k]!), 0);
  if (!p.groups.every((_, k) => fits(k))) return true;
  let steps = 0;
  let stopped = false;
  let found: number | undefined;
  const go = (i: number): boolean => {
    if (++steps > budget) {
      stopped = true;
      return false;
    }
    if (best === "most" && found !== undefined && count + most(i) <= found) return true;
    if (best === "fewest" && found !== undefined && count + least() >= found) return true;
    if (i === free.length) {
      found = count;
      if (visit(marks)) return true;
      stopped = true;
      return false;
    }
    const c = free[i]!;
    const ks = groupsOf[c]!;
    for (const v of best === "fewest" ? [false, true] : [true, false]) {
      for (const k of ks) {
        open[k]!--;
        if (v) marked[k]!++;
      }
      let more = true;
      if (ks.every((v) => fits(v))) {
        marks[c] = v;
        if (v) count++;
        more = go(i + 1);
        if (v) count--;
        marks[c] = false;
      }
      for (const k of ks) {
        open[k]!++;
        if (v) marked[k]!--;
      }
      if (!more) return false;
    }
    return true;
  };
  go(0);
  return !stopped;
}

/**
 * A Latin square to fill: n places a row, the places row by row, each given a symbol, by its
 * index, or open; each row and each column holds each symbol once, and each region too when
 * regions names one for every place. values are the numbers the symbols stand for, which cages
 * add up, less compares — the first place of each pair holds the smaller —, and views read as
 * heights, each a line of places from the side it is seen from and how many of them are seen,
 * a taller one hiding every lower one behind it.
 */
export type LatinPuzzle = {
  readonly n: number;
  readonly given: readonly (number | undefined)[];
  readonly values: readonly number[];
  readonly regions?: readonly number[];
  readonly cages: readonly { readonly cells: readonly number[]; readonly sum: number }[];
  readonly less: readonly (readonly [number, number])[];
  readonly views: readonly { readonly cells: readonly number[]; readonly count: number }[];
};

/** seenOf counts the heights seen along a line from its first place: each taller than all before. */
export function seenOf(heights: readonly number[]): number {
  let top = Number.NEGATIVE_INFINITY;
  let seen = 0;
  for (const h of heights)
    if (h > top) {
      top = h;
      seen++;
    }
  return seen;
}

/**
 * searchLatin fills a Latin square every way its rules allow, an open place with the fewest
 * symbols left first, and gives each filling — a symbol's index for every place — to visit, which
 * returns false to stop. It gives true when it ran to its end.
 */
export function searchLatin(p: LatinPuzzle, visit: (grid: readonly number[]) => boolean): boolean {
  const { n } = p;
  const size = n * n;
  const grid: number[] = Array.from({ length: size }, () => -1);
  const rows = Array.from({ length: n }, () => 0);
  const cols = Array.from({ length: n }, () => 0);
  const regs = Array.from({ length: n }, () => 0);
  const regionOf = (c: number) => p.regions?.[c] ?? -1;
  const cageOf: number[] = Array.from({ length: size }, () => -1);
  p.cages.forEach((cage, k) => {
    for (const c of cage.cells) cageOf[c] = k;
  });
  const sums = p.cages.map(() => 0);
  const left = p.cages.map((cage) => cage.cells.length);
  const lessOf: { other: number; smaller: boolean }[][] = Array.from({ length: size }, () => []);
  for (const [a, b] of p.less) {
    lessOf[a]!.push({ other: b, smaller: true });
    lessOf[b]!.push({ other: a, smaller: false });
  }
  const viewsOf: number[][] = Array.from({ length: size }, () => []);
  p.views.forEach((v, k) => {
    for (const c of v.cells) viewsOf[c]!.push(k);
  });
  const unseen = p.views.map((v) => v.cells.length);
  const low = Math.min(...p.values);
  const high = Math.max(...p.values);
  const full = (1 << n) - 1;
  const usedAt = (c: number) =>
    rows[Math.floor(c / n)]! | cols[c % n]! | (regionOf(c) >= 0 ? regs[regionOf(c)]! : 0);
  const fits = (c: number, s: number): boolean => {
    const v = p.values[s]!;
    const k = cageOf[c]!;
    if (k >= 0) {
      const sum = sums[k]! + v;
      const rest = left[k]! - 1;
      const want = p.cages[k]!.sum;
      if (sum + rest * low > want || sum + rest * high < want) return false;
    }
    for (const { other, smaller } of lessOf[c]!) {
      const o = grid[other]!;
      if (o < 0) continue;
      const w = p.values[o]!;
      if (smaller ? v >= w : v <= w) return false;
    }
    return true;
  };
  const put = (c: number, s: number, on: boolean) => {
    const bit = 1 << s;
    const r = Math.floor(c / n);
    rows[r] = on ? rows[r]! | bit : rows[r]! & ~bit;
    cols[c % n] = on ? cols[c % n]! | bit : cols[c % n]! & ~bit;
    const g = regionOf(c);
    if (g >= 0) regs[g] = on ? regs[g]! | bit : regs[g]! & ~bit;
    grid[c] = on ? s : -1;
    const k = cageOf[c]!;
    if (k >= 0) {
      sums[k]! += on ? p.values[s]! : -p.values[s]!;
      left[k]! += on ? -1 : 1;
    }
    for (const v of viewsOf[c]!) unseen[v]! += on ? -1 : 1;
  };
  const viewsKept = (c: number) =>
    viewsOf[c]!.every(
      (v) =>
        unseen[v]! > 0 ||
        seenOf(p.views[v]!.cells.map((x) => p.values[grid[x]!]!)) === p.views[v]!.count,
    );
  for (let c = 0; c < size; c++) {
    const s = p.given[c];
    if (s === undefined) continue;
    if (usedAt(c) & (1 << s) || !fits(c, s)) return true;
    put(c, s, true);
    if (!viewsKept(c)) return true;
  }
  let steps = 0;
  let stopped = false;
  const go = (): boolean => {
    if (++steps > budget) {
      stopped = true;
      return false;
    }
    let at = -1;
    let fewest = n + 1;
    for (let c = 0; c < size; c++) {
      if (grid[c]! >= 0) continue;
      let free = full & ~usedAt(c);
      let k = 0;
      while (free) {
        free &= free - 1;
        k++;
      }
      if (k < fewest) {
        fewest = k;
        at = c;
      }
    }
    if (at < 0) {
      if (visit(grid)) return true;
      stopped = true;
      return false;
    }
    const free = full & ~usedAt(at);
    for (let s = 0; s < n; s++) {
      if (!(free & (1 << s)) || !fits(at, s)) continue;
      put(at, s, true);
      const more = !viewsKept(at) || go();
      put(at, s, false);
      if (!more) return false;
    }
    return true;
  };
  go();
  return !stopped;
}

/**
 * A numbered tour: the places of a board, those of it open, each place's neighbours — those a
 * step reaches —, and the numbers given at some places. A tour numbers every open place from 1
 * on, each number a step from the one before.
 */
export type TourPuzzle = {
  readonly open: readonly boolean[];
  readonly next: readonly (readonly number[])[];
  readonly given: readonly (number | undefined)[];
};

/** distancesOf gives the fewest steps between every two places of a board, open places only. */
function distancesOf(p: TourPuzzle): number[][] {
  return p.open.map((_, from) => {
    const out: number[] = p.open.map(() => Number.POSITIVE_INFINITY);
    if (!p.open[from]) return out;
    out[from] = 0;
    const todo = [from];
    for (let i = 0; i < todo.length; i++) {
      const here = todo[i]!;
      for (const c of p.next[here]!)
        if (p.open[c] && out[c] === Number.POSITIVE_INFINITY) {
          out[c] = out[here]! + 1;
          todo.push(c);
        }
    }
    return out;
  });
}

/**
 * searchTour numbers the open places of a board every way a tour can, keeping the numbers given,
 * and gives each numbering — 0 for a place that is not open — to visit, which returns false to
 * stop. A number given further from another than their difference in steps cuts a way short. It
 * gives true when it ran to its end.
 */
export function searchTour(p: TourPuzzle, visit: (numbers: readonly number[]) => boolean): boolean {
  const last = p.open.filter((v) => v).length;
  const at: number[] = Array.from({ length: last + 2 }, () => -1);
  p.given.forEach((k, c) => {
    if (k !== undefined) at[k] = c;
  });
  const dist = distancesOf(p);
  const nextGiven: number[] = Array.from({ length: last + 2 }, () => 0);
  for (let k = last; k >= 1; k--) nextGiven[k] = at[k + 1]! >= 0 ? k + 1 : nextGiven[k + 1]!;
  const numbers: number[] = p.open.map(() => 0);
  const reaches = (c: number, k: number) => {
    const g = nextGiven[k]!;
    return g === 0 || dist[c]![at[g]!]! <= g - k;
  };
  let steps = 0;
  let stopped = false;
  const go = (c: number, k: number): boolean => {
    if (++steps > budget) {
      stopped = true;
      return false;
    }
    numbers[c] = k;
    let more = true;
    if (k === last) {
      if (!visit(numbers)) {
        stopped = true;
        more = false;
      }
    } else if (at[k + 1]! >= 0) {
      const d = at[k + 1]!;
      if (numbers[d] === 0 && p.next[c]!.includes(d)) more = go(d, k + 1);
    } else
      for (const d of p.next[c]!) {
        if (!p.open[d] || numbers[d] !== 0 || p.given[d] !== undefined || !reaches(d, k + 1))
          continue;
        if (!go(d, k + 1)) {
          more = false;
          break;
        }
      }
    numbers[c] = 0;
    return more;
  };
  if (at[1]! >= 0) {
    if (reaches(at[1]!, 1)) go(at[1]!, 1);
  } else
    for (let c = 0; c < p.open.length; c++) {
      if (!p.open[c] || p.given[c] !== undefined || !reaches(c, 1)) continue;
      if (!go(c, 1)) break;
    }
  return !stopped;
}
