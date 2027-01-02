// The games of claims, worked out. A position is a set of places, or one of each player, as a sum
// of powers of 2: place i is 2 ** i, and a board has at most 20 places.

/** The most positions a question looks at before it gives up. */
export const bounds = { positions: 2_000_000 };

const shift = 2 ** 20;

/** placesIn lists the places of a set. */
export function placesIn(set: number): number[] {
  const out: number[] = [];
  for (let left = set; left !== 0; left &= left - 1) out.push(31 - Math.clz32(left & -left));
  return out;
}

/** setOf is the set of some places. */
export const setOf = (places: readonly number[]): number =>
  places.reduce((set, p) => set | (1 << p), 0);

// --- whoever cannot move loses ----------------------------------------------------------------

/** Last is a game whose last move wins: a move takes so many places side by side, or one apart from all taken. */
export type Last = { near: readonly number[]; apart: boolean; take: readonly number[] };

/**
 * movesOf lists the sets of places a move can take where the places of shut cannot be: each free
 * place, and each two free neighbours, as take allows.
 */
export function movesOf({ near, take }: Last, shut: number): number[] {
  const free = placesIn(((1 << near.length) - 1) & ~shut);
  return take.flatMap((k) =>
    k === 1
      ? free.map((p) => 1 << p)
      : free.flatMap((p) =>
          placesIn(near[p]! & ~shut).flatMap((o) => (o > p ? [(1 << p) | (1 << o)] : [])),
        ),
  );
}

/** shutBy is the places no later move can take once some are taken: these, and apart their neighbours too. */
export function shutBy({ near, apart }: Last, taken: number): number {
  return apart ? placesIn(taken).reduce((shut, p) => shut | near[p]!, taken) : taken;
}

/** End is how a position ends: whether the player to move wins, and whether an even or an odd number of moves can still come. */
export type End = { wins: boolean; even: boolean; odd: boolean };

/** endings tells the end of every position of a game, each worked out once, back from those with no move. */
export function endings(game: Last): (shut: number) => End {
  const known = new Uint8Array(2 ** game.near.length);
  const moves = movesOf(game, 0).map((m) => ({ takes: m, shuts: shutBy(game, m) }));
  const look = (shut: number): number => {
    if (known[shut]) return known[shut]!;
    let end = moves.some((m) => (m.takes & shut) === 0) ? 1 : 1 | 4;
    for (const m of moves) {
      if ((m.takes & shut) !== 0) continue;
      const next = look(shut | m.shuts);
      if (!(next & 2)) end |= 2;
      if (next & 4) end |= 8;
      if (next & 8) end |= 4;
    }
    known[shut] = end;
    return end;
  };
  return (shut) => {
    const end = look(shut);
    return { wins: (end & 2) !== 0, even: (end & 4) !== 0, odd: (end & 8) !== 0 };
  };
}

/**
 * copies tells whether a player can answer every move of the other at its partner places, to the
 * end, from where the places of shut cannot be taken; partner gives a place's own, or none off the board.
 */
export function copies(
  game: Last,
  start: number,
  partner: (place: number) => number | undefined,
): boolean {
  const seen = new Set<number>();
  const open = [start];
  for (const shut of open)
    for (const m of movesOf(game, shut)) {
      const after = shut | shutBy(game, m);
      const answer = placesIn(m).map(partner);
      if (answer.includes(undefined)) return false;
      const set = setOf(answer as number[]);
      if (set & after) return false;
      const next = after | shutBy(game, set);
      if (!seen.has(next)) {
        seen.add(next);
        open.push(next);
      }
    }
  return true;
}

// --- sets of places that win ------------------------------------------------------------------

/**
 * Race is a game in which a set of places wins: has tells whether some places hold a set, both
 * whether a set of either player's wins, or the second player's alone.
 */
export type Race = { all: number; has: (places: number) => boolean; both: boolean };

/** Side is a player by number, 0 the first. */
export type Side = 0 | 1;

/** Held is the places of the first player and of the second. */
export type Held = readonly [number, number];

/** moverOf is whose turn it is: the first player's when both have as many places. */
export const moverOf = (held: Held): Side =>
  placesIn(held[0]).length === placesIn(held[1]).length ? 0 : 1;

/** The places that give a player a set at once. */
const winningOf = (race: Race, own: number, free: number): number[] =>
  placesIn(free).filter((p) => race.has(own | (1 << p)));

/** A search gives undefined once it has looked at too many positions. */
type Search<T> = T | undefined;

/** Looked counts the positions of one question. */
export type Looked = { left: number };

/**
 * getsSet tells whether a player can be sure to get a set — before the other has one, where both
 * win by a set — with at most so many more places. A player who can complete a set does, and one
 * who cannot must stop the other's; two places to stop at once are one too many.
 */
export function getsSet(
  race: Race,
  held: Held,
  side: Side,
  looked: Looked,
  more = race.all,
): Search<boolean> {
  const known = new Map<number, boolean>();
  const other: Side = side === 0 ? 1 : 0;
  const go = (own: number, others: number, mine: boolean, left: number): boolean => {
    const free = race.all & ~(own | others);
    if (left === 0 || !race.has(own | free)) return false;
    const key = own * shift + others;
    const before = known.get(key);
    if (before !== undefined) return before;
    if (--looked.left < 0) return false;
    const mover = winningOf(race, mine ? own : others, free);
    const stops = winningOf(race, mine ? others : own, free);
    let sure: boolean;
    if (mine) {
      const forced = race.both ? stops : [];
      sure =
        mover.length > 0 ||
        (forced.length < 2 &&
          (forced.length === 1 ? forced : placesIn(free)).some((p) =>
            go(own | (1 << p), others, false, left - 1),
          ));
    } else
      sure =
        !(race.both && mover.length > 0) &&
        (stops.length > 1 ||
          (stops.length === 1 ? stops : placesIn(free)).every((p) =>
            go(own, others | (1 << p), true, left),
          ));
    known.set(key, sure);
    return sure;
  };
  const sure = go(held[side], held[other], moverOf(held) === side, more);
  return looked.left < 0 ? undefined : sure;
}

/** Won is who wins a race that is played well: a player, or nobody. */
export type Won = Side | "nobody";

/** wonBy is who wins a race from a position when both play as well as they can. */
export function wonBy(race: Race, held: Held, looked: Looked): Search<Won> {
  if (race.both) {
    const first = getsSet(race, held, 0, looked);
    if (first === undefined || first) return first === undefined ? undefined : 0;
  }
  const second = getsSet(race, held, 1, looked);
  if (second === undefined) return undefined;
  return second ? 1 : race.both ? "nobody" : 0;
}

/** winningMoves lists the places that make the player whose turn it is sure to win, when they are taken now. */
export function winningMoves(race: Race, held: Held, looked: Looked): Search<number[]> {
  const mover = moverOf(held);
  const out: number[] = [];
  for (const p of placesIn(race.all & ~(held[0] | held[1]))) {
    const own = held[mover] | (1 << p);
    const next: Held = mover === 0 ? [own, held[1]] : [held[0], own];
    const wins = (race.both || mover === 1) && race.has(own) ? mover : wonBy(race, next, looked);
    if (wins === undefined) return undefined;
    if (wins === mover) out.push(p);
  }
  return out;
}

/** settled tells whether every play from a position ends alike, whoever plays how: it stops at the first that does not. */
export function settled(race: Race, held: Held, looked: Looked): Search<boolean> {
  const seen = new Set<number>();
  const ends = new Set<Won>();
  const go = (first: number, second: number, mover: Side): void => {
    const key = first * shift + second;
    if (ends.size > 1 || looked.left < 0 || seen.has(key)) return;
    seen.add(key);
    looked.left--;
    const free = race.all & ~(first | second);
    if (free === 0) ends.add(race.both ? "nobody" : 0);
    for (const p of placesIn(free)) {
      const own = (mover === 0 ? first : second) | (1 << p);
      if ((race.both || mover === 1) && race.has(own)) ends.add(mover);
      else if (mover === 0) go(own, second, 1);
      else go(first, own, 0);
    }
  };
  go(held[0], held[1], moverOf(held));
  if (ends.size > 1) return false;
  return looked.left < 0 ? undefined : true;
}

/**
 * fewestTurns is how many places the first player holds at the latest when a set is complete, both
 * playing as well as they can for it; "never" when no set can be forced.
 */
export function fewestTurns(race: Race, held: Held, looked: Looked): Search<number | "never"> {
  const sure = getsSet(race, held, 0, looked);
  if (!sure) return sure === undefined ? undefined : "never";
  for (let more = 1; ; more++) {
    const now = getsSet(race, held, 0, looked, more);
    if (now === undefined) return undefined;
    if (now) return placesIn(held[0]).length + more;
  }
}
