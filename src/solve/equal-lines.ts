// The lines of a figure whose sum nothing tells, as equations: every line adds up to one unknown
// sum. The system is reduced in whole numbers, so that what the lines alone decide is read off
// exactly, and a search over the places they leave free finds one whole filling.

import { largestNumber } from "../read.ts";

/**
 * Equation says that its places, each as often as counted in terms, add up to rest: terms[0] is
 * the unknown sum of a line, terms[1 + p] the unknown number p.
 */
export type Equation = { terms: number[]; rest: number };

/** Reduced is a system with one leading term in each equation, which no other equation has. */
export type Reduced = { rows: { lead: number; terms: number[]; rest: number }[]; width: number };

/** gcd is the largest whole number that goes into both. */
export function gcd(a: number, b: number): number {
  let [x, y] = [Math.abs(a), Math.abs(b)];
  while (y > 0) [x, y] = [y, x % y];
  return x;
}

/** less takes a leading term out of an equation by another one, in whole numbers with no common factor. */
function less(e: Equation, by: Equation, lead: number): Equation {
  const p = by.terms[lead]!;
  const q = e.terms[lead]!;
  if (q === 0) return e;
  const terms = e.terms.map((t, i) => t * p - by.terms[i]! * q);
  const rest = e.rest * p - by.rest * q;
  const factor = terms.reduce((a, b) => gcd(a, b), Math.abs(rest)) || 1;
  return { terms: terms.map((t) => t / factor), rest: rest / factor };
}

/** reduce solves a system as far as it goes, or gives undefined when its equations contradict each other. */
export function reduce(equations: readonly Equation[], width: number): Reduced | undefined {
  let rows = [...equations];
  const leads: number[] = [];
  for (let lead = 0; lead < width; lead++) {
    const done = leads.length;
    const at = rows.findIndex((r, i) => i >= done && r.terms[lead] !== 0);
    if (at < 0) continue;
    const row = rows[at]!;
    rows[at] = rows[done]!;
    rows[done] = row;
    rows = rows.map((r, i) => (i === done ? r : less(r, row, lead)));
    leads.push(lead);
  }
  if (rows.slice(leads.length).some((r) => r.rest !== 0)) return undefined;
  return {
    width,
    rows: leads.map((lead, i) => {
      const { terms, rest } = rows[i]!;
      const sign = terms[lead]! < 0 ? -1 : 1;
      return { lead, terms: terms.map((t) => t * sign), rest: rest * sign };
    }),
  };
}

/** decided is the number the equations alone give one unknown, which may be no whole one, or undefined. */
export function decided(system: Reduced, unknown: number): number | undefined {
  const row = system.rows.find((r) => r.lead === unknown);
  if (!row || row.terms.some((t, i) => i !== unknown && t !== 0)) return undefined;
  // A rest of 0 may carry a minus from the reduction; + 0 takes it off.
  return row.rest / row.terms[unknown]! + 0;
}

/** More than any line of a figure can add up to. */
const sumMost = 100 * largestNumber;

/** Steps is how many numbers a search may still try, shared by the searches of one question. */
export type Steps = { left: number };

/** The steps of the first look for a filling, among numbers no larger than near. */
const nearSteps = 20000;

/**
 * fill finds whole numbers from 0 to 10 000 for the unknown numbers that keep every equation, the
 * sum of a line any whole number: the unknowns, the sum first; undefined when there are none, or
 * when the steps are used up, which leaves steps.left below 0. It looks for a filling with no
 * number over near first, since narrow bounds cut the search short.
 */
export function fill(system: Reduced, steps: Steps, near: number): number[] | undefined {
  const first = { left: Math.min(nearSteps, steps.left) };
  const before = first.left;
  const found = fillWithin(system, first, Math.min(near, largestNumber));
  steps.left -= before - Math.max(0, first.left);
  if (found || (near >= largestNumber && first.left >= 0)) return found;
  return fillWithin(system, steps, largestNumber);
}

/** fillWithin is fill with a bound of its own on the numbers. */
function fillWithin(system: Reduced, steps: Steps, bound: number): number[] | undefined {
  const { rows, width } = system;
  const leads = new Set(rows.map((r) => r.lead));
  const free = Array.from({ length: width }, (_, i) => i).filter((i) => !leads.has(i));
  const most = (unknown: number) => (unknown === 0 ? sumMost : bound);
  // The least and the most that the free unknowns after the k-th can add to each equation.
  const after = rows.map((r) => {
    const ends: [number, number][] = [[0, 0]];
    for (const f of [...free].reverse()) {
      const [low, high] = ends[0]!;
      const reach = r.terms[f]! * most(f);
      ends.unshift([low + Math.min(0, reach), high + Math.max(0, reach)]);
    }
    return ends;
  });
  const value = Array<number>(width).fill(0);
  const go = (k: number, rests: readonly number[]): boolean => {
    if (k === free.length)
      return rows.every((r, i) => {
        const v = rests[i]! / r.terms[r.lead]!;
        value[r.lead] = v;
        return Number.isInteger(v) && v >= 0 && v <= most(r.lead);
      });
    const f = free[k]!;
    let [from, to] = [0, most(f)];
    rows.forEach((r, i) => {
      const [low, high] = after[i]![k + 1]!;
      // What the k-th must leave: 0 to the most of the leading unknown, with what comes after.
      const least = rests[i]! - r.terms[r.lead]! * most(r.lead) - high;
      const greatest = rests[i]! - low;
      const t = r.terms[f]!;
      if (t === 0) {
        if (least > 0 || greatest < 0) to = -1;
        return;
      }
      const [a, b] = t > 0 ? [least / t, greatest / t] : [greatest / t, least / t];
      from = Math.max(from, Math.ceil(a));
      to = Math.min(to, Math.floor(b));
    });
    for (let v = from; v <= to; v++) {
      if (--steps.left < 0) return false;
      value[f] = v;
      if (
        go(
          k + 1,
          rests.map((rest, i) => rest - rows[i]!.terms[f]! * v),
        )
      )
        return true;
      if (steps.left < 0) return false;
    }
    return false;
  };
  const found = go(
    0,
    rows.map((r) => r.rest),
  );
  return found ? value : undefined;
}
