// Numbers judged by their digits: every number of so many digits is built from its first digit to
// its last, and the numbers that stand alike with every clue are carried on as one, so that how
// many keep the clues, and which is the largest and the smallest, is known without trying each.

/**
 * Judge reads a number digit by digit, from the first: step gives the state after a digit at a
 * place, the ones 0, and holds tells whether the number that ended in a state keeps the clue. A
 * step that gives dead tells that no digit after it can mend the number.
 */
export type Judge = {
  readonly start: number;
  step(state: number, digit: number, place: number): number;
  holds(state: number): boolean;
};
export const dead = -1;

/** Tally is the numbers that keep the same clues, by the place of each: how many, and their ends. */
export type Tally = {
  readonly kept: readonly boolean[];
  readonly count: number;
  /** The smallest of them, the first ten at most. */
  readonly low: readonly number[];
  readonly high: number;
};

/** The most of the smallest numbers a tally names. */
export const lowMost = 10;
/** The most groups of numbers carried on from one digit to the next. */
export const groupsMost = 50_000;

type Group = { states: number[]; count: number; low: number[]; high: number };

/** The digits a number may have: any of 0 to 9, or the digits of cards, each once or again. */
export type Digits = { of?: readonly number[] | undefined };

const merged = (a: readonly number[], b: readonly number[]) =>
  [...a, ...b].sort((x, y) => x - y).slice(0, lowMost);

/**
 * grouped builds every number of so many digits, none with a 0 first, and gathers those that end in
 * the same states; only the judges that must hold, the first of them, drop a number that is dead.
 * It gives undefined when more groups are carried than groupsMost.
 */
function grouped(
  length: number,
  digits: Digits,
  judges: readonly Judge[],
  must: number,
): Group[] | undefined {
  const all = digits.of ?? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  let groups: Group[] = [{ states: judges.map((j) => j.start), count: 1, low: [0], high: 0 }];
  for (let place = length - 1; place >= 0; place--) {
    const next = new Map<string, Group>();
    for (const g of groups)
      for (const d of all) {
        if (d === 0 && place === length - 1) continue;
        const states = judges.map((j, i) =>
          g.states[i] === dead ? dead : j.step(g.states[i]!, d, place),
        );
        if (states.slice(0, must).includes(dead)) continue;
        const name = states.join();
        const low = g.low.map((n) => 10 * n + d);
        const high = 10 * g.high + d;
        const other = next.get(name);
        if (other) {
          other.count += g.count;
          other.low = merged(other.low, low);
          other.high = Math.max(other.high, high);
        } else next.set(name, { states, count: g.count, low, high });
        if (next.size > groupsMost) return undefined;
      }
    groups = [...next.values()];
  }
  return groups;
}

/**
 * tallied counts the numbers of the lengths given, of the digits they may have, by the clues each
 * keeps. bounds are judges that a number counted holds, clues those it is sorted by.
 */
export function tallied(
  lengths: readonly number[],
  digits: Digits,
  judgesOf: (length: number) => { bounds: readonly Judge[]; clues: readonly Judge[] },
): Tally[] | undefined {
  const out = new Map<string, Tally>();
  for (const length of lengths) {
    const { bounds, clues } = judgesOf(length);
    const groups = grouped(length, digits, [...bounds, ...clues], bounds.length);
    if (!groups) return undefined;
    for (const g of groups) {
      const held = [...bounds, ...clues].map(
        (j, i) => g.states[i] !== dead && j.holds(g.states[i]!),
      );
      if (held.slice(0, bounds.length).includes(false)) continue;
      const kept = held.slice(bounds.length);
      const name = kept.join();
      const other = out.get(name) ?? { kept, count: 0, low: [], high: 0 };
      out.set(name, {
        kept,
        count: other.count + g.count,
        low: merged(other.low, g.low),
        high: Math.max(other.high, g.high),
      });
    }
  }
  return [...out.values()];
}

/** sumIs holds a number whose digits add up to a sum. */
export const sumIs = (sum: number): Judge => ({
  start: 0,
  step: (s, d) => (s + d > sum ? dead : s + d),
  holds: (s) => s === sum,
});

/** noTwoAlike holds a number with no digit twice: a state is the digits it has had, a bit for each. */
export const noTwoAlike: Judge = {
  start: 0,
  step: (seen, d) => (seen & (1 << d) ? dead : seen | (1 << d)),
  holds: () => true,
};

/** leftBy holds a number that, shared by so many, leaves so much. */
export const leftBy = (by: number, left: number): Judge => ({
  start: 0,
  step: (rest, d) => (10 * rest + d) % by,
  holds: (rest) => rest === left,
});

export const hasDigit = (digit: number): Judge => ({
  start: 0,
  step: (had, d) => (had === 1 || d === digit ? 1 : 0),
  holds: (had) => had === 1,
});

/** placesAre holds a number by its digits at one or two places, the ones 0. */
export function placesAre(
  places: readonly number[],
  fit: (digits: readonly number[]) => boolean,
): Judge {
  const none = 10;
  const read = (state: number) => places.map((_, i) => Math.floor(state / 11 ** i) % 11);
  return {
    start: places.reduce((sum, _, i) => sum + none * 11 ** i, 0),
    step: (state, d, place) => {
      const i = places.indexOf(place);
      return i < 0 ? state : state + (d - none) * 11 ** i;
    },
    holds: (state) => fit(read(state)),
  };
}

/** ordered holds a number of so many digits as it stands to a bound: below it, at it or above it. */
export function ordered(bound: number, length: number, fit: (sign: -1 | 0 | 1) => boolean): Judge {
  const told = String(bound);
  // A number with more digits than the bound is above it, and one with fewer below.
  if (told.length !== length) {
    const sign = length > told.length ? 1 : -1;
    return { start: fit(sign) ? 0 : dead, step: (s) => s, holds: () => fit(sign) };
  }
  const [below, at, above] = [0, 1, 2];
  return {
    start: at!,
    step: (state, d, place) => {
      const digit = Number(told[length - 1 - place]);
      const now = state !== at || d === digit ? state : d < digit ? below! : above!;
      return now !== at && !fit((now - 1) as -1 | 1) ? dead : now;
    },
    holds: (state) => fit((state - 1) as -1 | 0 | 1),
  };
}

/** productIs holds a number whose digits multiplied together make a product, 0 with a digit 0. */
export const productIs = (product: number): Judge => ({
  start: 1,
  step: (made, d) => {
    if (product === 0) return made * d === 0 ? 0 : 1;
    return d === 0 || product % (made * d) !== 0 ? dead : made * d;
  },
  holds: (made) => made === product,
});

/** noNeighbours holds a number with no two digits side by side alike: a state is its last digit. */
export const noNeighbours: Judge = {
  start: 10,
  step: (last, d) => (d === last ? dead : d),
  holds: () => true,
};

/** How the digits of a number stand from the first to the last; a hill rises to the middle one, then falls. */
export type Row = "rising" | "falling" | "not-falling" | "hill";

/** rowIs holds a number whose digits stand in a row: a state is its last digit. */
export function rowIs(row: Row, length: number): Judge {
  const middle = (length - 1) / 2;
  const goesOn = (last: number, d: number, place: number) => {
    if (row === "not-falling") return d >= last;
    return row === "rising" || (row === "hill" && place >= middle) ? d > last : d < last;
  };
  return {
    start: row === "falling" ? 10 : 0,
    step: (last, d, place) => (goesOn(last, d, place) ? d : dead),
    holds: () => true,
  };
}

/** both holds a number that two judges hold; the states of the second are below 1000. */
export function both(a: Judge, b: Judge): Judge {
  const size = 1000;
  const pair = (x: number, y: number) => (x === dead || y === dead ? dead : x * size + y);
  return {
    start: pair(a.start, b.start),
    step: (state, d, place) =>
      pair(a.step(Math.floor(state / size), d, place), b.step(state % size, d, place)),
    holds: (state) => a.holds(Math.floor(state / size)) && b.holds(state % size),
  };
}
