// The arithmetic of a clock's face that every question of clocks shares: times as minutes round the
// 12 hours, how far one lies from another, and how a time and a duration are worded.

import { parse } from "../kinds/clock.ts";
import { type Proof, solved, unsolved } from "./proof.ts";

/** The minutes of one round of the face. */
export const round = 12 * 60;

/** minutesOf is a time as minutes round the face, from 12:00. */
export function minutesOf(time: string): number {
  const { h, m } = parse(time)!;
  return (h % 12) * 60 + m;
}

/** timeOf words minutes round the face as a time, "H:MM", H from 1 to 12. */
export function timeOf(minutes: number): string {
  const m = ((minutes % round) + round) % round;
  const h = Math.floor(m / 60);
  return `${h === 0 ? 12 : h}:${String(m % 60).padStart(2, "0")}`;
}

/** between is the minutes from one time round the face to the next time it is the other. */
export function between(from: number, to: number): number {
  return (((to - from) % round) + round) % round;
}

/** offBy is how many minutes a wrong clock is ahead of the right one, or behind it below 0, the nearer way round. */
export function offBy(wrong: number, real: number): number {
  const on = between(real, wrong);
  return on > round / 2 ? on - round : on;
}

/** spoken words minutes as a child says a duration: "45 minutes", "1 hour", "2 hours 5 minutes". */
export function spoken(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const hours = h === 0 ? "" : `${h} hour${h === 1 ? "" : "s"}`;
  const mins = m === 0 ? "" : `${m} minute${m === 1 ? "" : "s"}`;
  return [hours, mins].filter((w) => w !== "").join(" ");
}

/** timeProof answers a time some minutes round the face, if they are whole. */
export function timeProof(minutes: number, reads: string[]): Proof {
  if (Number.isInteger(minutes)) return solved({ text: timeOf(minutes) }, reads);
  return unsolved("the time lies between two minutes, which a clock face does not show", reads);
}

/** over is a / b, whole only when b goes into a: the numbers here are far below where that rounds. */
export const over = (a: number, b: number): number => (a % b === 0 ? a / b : Number.NaN);
