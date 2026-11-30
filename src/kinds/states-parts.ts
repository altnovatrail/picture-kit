// The reckoning of states and rules: which strips the walks along a diagram's arrows write, and
// which rows of symbols cards of rules make from a start. A symbol is named by a key, so that two
// symbols a scene writes alike in different orders of their members are the same symbol.

import type { Thing } from "../things.ts";

/** keyOf names a symbol — an object, a bead, a shape or a card — the same however it is written. */
export function keyOf(t: Thing): string {
  if (typeof t === "string") return t;
  if ("ball" in t) return `ball ${t.ball}`;
  if ("shape" in t) return `${t.color} ${t.shape}`;
  if ("card" in t) return `card ${t.card}${t.color ? ` ${t.color}` : ""}`;
  return "?";
}

// --- walks along a diagram ---------------------------------------------------------------------

/**
 * A graph of states: each state's symbol, the arrows, each with the symbol of its label when the
 * arrows are labelled, the start and the ends. A walk starts at the start, or at any state when
 * there is none, follows arrows, and stops at an end, or anywhere when there are none. It writes
 * the labels of the arrows it follows, when they are labelled; otherwise the states it passes,
 * the first among them.
 */
export type Graph = {
  looks: readonly string[];
  arrows: readonly { from: number; to: number; label?: string }[];
  start?: number;
  ends?: readonly number[];
};

/** labelled tells whether a graph's walks write the labels of their arrows. */
export function labelled(g: Graph): boolean {
  return g.arrows.some((a) => a.label !== undefined);
}

function firstStates(g: Graph): number[] {
  return g.start === undefined ? g.looks.map((_, i) => i) : [g.start];
}

/** outOf is the arrows out of each state, with what each writes. */
function outOf(g: Graph): { to: number; writes: string }[][] {
  const byLabel = labelled(g);
  return g.looks.map((_, i) =>
    g.arrows.flatMap((a) =>
      a.from === i ? [{ to: a.to, writes: byLabel ? a.label! : g.looks[a.to]! }] : [],
    ),
  );
}

function isEnd(g: Graph, state: number): boolean {
  return g.ends === undefined || g.ends.includes(state);
}

/** writes tells whether some walk writes the strip, a list of keys. */
export function writes(g: Graph, strip: readonly string[]): boolean {
  let at: Set<number>;
  let rest: readonly string[];
  if (labelled(g)) {
    at = new Set(firstStates(g));
    rest = strip;
  } else {
    at = new Set(firstStates(g).filter((i) => g.looks[i] === strip[0]));
    rest = strip.slice(1);
  }
  for (const sym of rest) {
    const next = new Set<number>();
    for (const a of g.arrows)
      if (at.has(a.from) && (labelled(g) ? a.label === sym : g.looks[a.to] === sym)) next.add(a.to);
    at = next;
  }
  return [...at].some((i) => isEnd(g, i));
}

/** fewest is the fewest symbols a walk to an end writes, or undefined when no walk reaches one. */
export function fewest(g: Graph): number | undefined {
  const far = g.looks.map(() => -1);
  let ring = firstStates(g);
  for (const i of ring) far[i] = 0;
  for (let d = 0; ring.length > 0; d++) {
    const done = ring.find((i) => isEnd(g, i));
    if (done !== undefined) return labelled(g) ? d : d + 1;
    const next: number[] = [];
    for (const a of g.arrows)
      if (ring.includes(a.from) && far[a.to] === -1) {
        far[a.to] = d + 1;
        next.push(a.to);
      }
    ring = next;
  }
  return undefined;
}

/**
 * longest is the most symbols a walk writes that passes no state twice and stops where a walk may
 * stop, or undefined when there is no such walk. It tries every such walk, and stops after tries
 * steps and says whether it stopped.
 */
export function longest(g: Graph, tries: number): { most?: number; stopped: boolean } {
  const on = g.looks.map(() => false);
  const out = outOf(g);
  const first = labelled(g) ? 0 : 1;
  let most: number | undefined;
  let left = tries;
  let stopped = false;
  const go = (i: number, arrows: number) => {
    if (--left < 0) {
      stopped = true;
      return;
    }
    if (isEnd(g, i)) most = Math.max(most ?? 0, arrows + first);
    on[i] = true;
    for (const a of out[i]!)
      if (!on[a.to]) {
        go(a.to, arrows + 1);
        if (stopped) break;
      }
    on[i] = false;
  };
  for (const i of firstStates(g)) {
    go(i, 0);
    if (stopped) break;
  }
  return { ...(most === undefined ? {} : { most }), stopped };
}

/**
 * strips counts the different strips of length symbols that walks write. It tries every walk
 * that writes so many, and stops after tries steps and says whether it stopped.
 */
export function strips(
  g: Graph,
  length: number,
  tries: number,
): { count: number; stopped: boolean } {
  const seen = new Set<string>();
  const wrote: string[] = [];
  const out = outOf(g);
  const byLabel = labelled(g);
  let left = tries;
  let stopped = false;
  const go = (i: number) => {
    if (--left < 0) {
      stopped = true;
      return;
    }
    if (wrote.length === length) {
      if (isEnd(g, i)) seen.add(wrote.join("|"));
      return;
    }
    for (const a of out[i]!) {
      wrote.push(a.writes);
      go(a.to);
      wrote.pop();
      if (stopped) return;
    }
  };
  for (const i of firstStates(g)) {
    if (!byLabel) wrote.push(g.looks[i]!);
    go(i);
    if (!byLabel) wrote.pop();
    if (stopped) break;
  }
  return { count: seen.size, stopped };
}

/**
 * after is the state a walk from the start stands at after steps arrows, in a graph where every
 * state has one arrow out: once it comes back to a state, it goes round the same loop again.
 */
export function after(g: Graph, steps: number): number {
  const next = g.looks.map((_, i) => g.arrows.find((a) => a.from === i)!.to);
  const when = g.looks.map(() => -1);
  let at = g.start!;
  for (let t = 0; t < steps; t++) {
    if (when[at]! >= 0) {
      const loop = t - when[at]!;
      for (let k = (steps - t) % loop; k > 0; k--) at = next[at]!;
      return at;
    }
    when[at] = t;
    at = next[at]!;
  }
  return at;
}

// --- rows made by cards of rules ---------------------------------------------------------------

/**
 * Cards of rules, each turning a run of symbols into another, maybe none. In mode "one" a step
 * uses one card at one place of the row where its left side stands; in mode "all" a step turns
 * every symbol of the row at once, each by the card whose left side it is, and keeps a symbol no
 * card starts from.
 */
export type Rules = {
  cards: readonly { from: readonly string[]; to: readonly string[] }[];
  mode: "one" | "all";
};

/** A row of symbols, as keys. */
export type Row = readonly string[];

const join = (row: Row) => row.join("|");

/** nextRows is every different row one step of mode "one" makes from a row. */
export function nextRows(r: Rules, row: Row): string[][] {
  const out = new Map<string, string[]>();
  for (const c of r.cards)
    for (let i = 0; i + c.from.length <= row.length; i++)
      if (c.from.every((s, k) => row[i + k] === s)) {
        const made = [...row.slice(0, i), ...c.to, ...row.slice(i + c.from.length)];
        out.set(join(made), made);
      }
  return [...out.values()];
}

/** stepAll is the row one step of mode "all" makes. */
export function stepAll(r: Rules, row: Row): string[] {
  return row.flatMap((s) => {
    const c = r.cards.find((k) => k.from[0] === s);
    return c ? [...c.to] : [s];
  });
}

/** growing tells whether no card makes a row shorter, so that a longer row never comes back. */
export function growing(r: Rules): boolean {
  return r.cards.every((c) => c.to.length >= c.from.length);
}

/**
 * A search of rows: for each goal, the fewest steps that make it, or undefined; whether it left a
 * row unfollowed that might lead to a goal, as a row too long to follow when cards make rows
 * shorter; and whether it stopped at its bound.
 */
export type Reach = { steps: (number | undefined)[]; pruned: boolean; stopped: boolean };

/**
 * reach makes rows step by step from a start, the fewest steps first, until it has met every goal
 * or made every row it can. A row longer than longestRow symbols is not followed: when no card
 * makes a row shorter, a row longer than every goal never leads to one, so the search loses
 * nothing; otherwise it has pruned. It stops once it holds more than most rows.
 */
export function reach(
  r: Rules,
  start: Row,
  goals: readonly Row[],
  longestRow: number,
  most: number,
): Reach {
  const want = goals.map((g) => join(g));
  const steps: (number | undefined)[] = goals.map(() => undefined);
  const grows = growing(r);
  const cap = grows ? Math.min(longestRow, Math.max(...goals.map((g) => g.length))) : longestRow;
  const out: Reach = { steps, pruned: false, stopped: false };
  const mark = (row: Row, d: number) => {
    const k = join(row);
    want.forEach((w, i) => {
      if (w === k && steps[i] === undefined) steps[i] = d;
    });
  };
  const met = () => steps.every((s) => s !== undefined);
  if (r.mode === "all") {
    const seen = new Set<string>();
    let row: Row = start;
    for (let d = 0; !met() && !seen.has(join(row)); d++) {
      seen.add(join(row));
      mark(row, d);
      if (met()) break;
      if (row.length > cap) {
        out.pruned = !grows;
        break;
      }
      if (seen.size > most) {
        out.stopped = true;
        break;
      }
      row = stepAll(r, row);
    }
    return out;
  }
  const seen = new Set<string>([join(start)]);
  let ring: Row[] = [start];
  for (let d = 0; ring.length > 0; d++) {
    for (const row of ring) mark(row, d);
    if (met()) break;
    const next: Row[] = [];
    for (const row of ring)
      for (const made of nextRows(r, row)) {
        const k = join(made);
        if (seen.has(k)) continue;
        if (made.length > cap) {
          if (!grows) out.pruned = true;
          continue;
        }
        seen.add(k);
        next.push(made);
      }
    if (seen.size > most) {
      out.stopped = true;
      break;
    }
    ring = next;
  }
  return out;
}

/**
 * madeIn counts the different rows exactly steps steps of mode "one" make. It stops once a step
 * holds more than most rows, and says whether it stopped.
 */
export function madeIn(
  r: Rules,
  start: Row,
  steps: number,
  most: number,
): { count: number; stopped: boolean } {
  let ring = new Map<string, Row>([[join(start), start]]);
  for (let d = 0; d < steps; d++) {
    const next = new Map<string, Row>();
    for (const row of ring.values())
      for (const made of nextRows(r, row)) next.set(join(made), made);
    if (next.size > most) return { count: 0, stopped: true };
    ring = next;
  }
  return { count: ring.size, stopped: false };
}

/**
 * countsAfter is how many of each symbol the row holds after steps steps of mode "all", reckoned
 * by counts, not by the row itself, so that a row too long to write is counted too; undefined when
 * a count passes what a number holds exactly.
 */
export function countsAfter(r: Rules, start: Row, steps: number): Map<string, number> | undefined {
  let counts = new Map<string, number>();
  for (const s of start) counts.set(s, (counts.get(s) ?? 0) + 1);
  for (let d = 0; d < steps; d++) {
    const next = new Map<string, number>();
    for (const [s, n] of counts)
      for (const t of stepAll(r, [s])) next.set(t, (next.get(t) ?? 0) + n);
    if ([...next.values()].some((n) => n > Number.MAX_SAFE_INTEGER)) return undefined;
    counts = next;
  }
  return counts;
}

/** rowAfter is the row steps steps of mode "all" make, or undefined once it is longer than longest. */
export function rowAfter(r: Rules, start: Row, steps: number, longestRow: number): Row | undefined {
  let row = start;
  for (let d = 0; d < steps; d++) {
    row = stepAll(r, row);
    if (row.length > longestRow) return undefined;
  }
  return row;
}
