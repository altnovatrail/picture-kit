// Two kinds, A and B, side by side round a ring or along a row: how often the next one is of the
// other kind, and how many there are. Round a ring a change to B comes back as often as it goes.

import { int, type Obj, oneOf, only, type Problems } from "../read.ts";
import { type Proof, several, solved, unsolved } from "./proof.ts";
import { flagOf } from "./question.ts";

const counts = ["all", "a", "b", "aa", "bb", "ab", "ba"] as const;
type Count = (typeof counts)[number];
const wants = [...counts, "same"] as const;

/** What side-by-side asks; ParityQuestion says each. */
export type SideQuestion = {
  ask: "side-by-side";
  want: Count | "same";
  which?: "most" | "least";
};

/** What the statement tells of places of two kinds. */
export type SideGivens = { [count in Count]?: number } & {
  /** How many times as many as A there are of B. */
  times?: number;
  /** The places lie in a row, which has a first and a last, and not round a ring. */
  row?: boolean;
  first?: "A" | "B";
  last?: "A" | "B";
};

const facts = [...counts, "times"] as const;
const countMost = 1000;

/** Places are the counts of one ring or row. */
type Places = Record<Count | "same", number>;

/**
 * endless tells whether the facts leave rings without end: whether more places side by side alike,
 * or more changes there and back, can be added so that every fact still holds.
 */
function endless(told: readonly string[], times: number): boolean {
  const most = 10;
  for (let aa = 0; aa <= most; aa++)
    for (let bb = 0; bb <= most; bb++)
      for (let ab = 0; ab <= most; ab++) {
        if (aa + bb + ab === 0) continue;
        const more: Record<string, number> = { aa, bb, ab, ba: ab, a: aa + ab, b: bb + ab };
        more.all = more.a! + more.b!;
        more.times = more.b! - times * more.a!;
        if (told.every((f) => more[f] === 0)) return true;
      }
  return false;
}

/** checkSide checks a question side-by-side, which reads no scene. */
export function checkSide(q: Obj, g: Obj, problems: Problems): void {
  const want = oneOf(q.want, wants, "question.want", problems);
  if (q.which !== undefined) oneOf(q.which, ["most", "least"], "question.which", problems);
  only(g, [...facts, "row", "first", "last"], "givens", problems, "the givens of side-by-side");
  flagOf(g.row, "givens.row", problems);
  for (const end of ["first", "last"] as const)
    if (g[end] !== undefined) {
      oneOf(g[end], ["A", "B"], `givens.${end}`, problems);
      if (g.row !== true) problems.push(`givens.${end}: a ring has no ${end} place; give row true`);
    }
  const told = facts.filter((f) => g[f] !== undefined);
  for (const f of told)
    if (f === "times") int(g.times, "givens.times", problems, 2, 10);
    else int(g[f], `givens.${f}`, problems, 0, countMost);
  if (told.length < 2 || told.length > 4)
    problems.push(
      `givens: side-by-side takes two to four of ${facts.join(", ")}, and this tells ${told.length}`,
    );
  if ((told as readonly string[]).includes(want))
    problems.push(`question.want: givens.${want} tells it already`);
  if (problems.length === 0 && endless(told, (g.times as number | undefined) ?? 0))
    problems.push("givens: places without end can be added, and all of it still holds; tell more");
}

/**
 * placesFor gives every ring, of three places or more, or every row, of two or more, that the facts
 * allow: each number of changes in turn, and with it each way a row may begin and end.
 */
function placesFor(g: SideGivens): Places[] {
  const out = new Map<string, Places>();
  const ends = (["A", "B"] as const).flatMap((first) =>
    (["A", "B"] as const).map((last) => ({ first, last })),
  );
  const shapes = g.row
    ? ends.filter((e) => (g.first ?? e.first) === e.first && (g.last ?? e.last) === e.last)
    : [undefined];
  for (const shape of shapes)
    for (let ab = 0; ab <= countMost + 1; ab++) {
      const ahead = shape && shape.first !== shape.last ? (shape.first === "A" ? 1 : -1) : 0;
      const ba = ab - ahead;
      if (ba < 0) continue;
      // Every place but the last of a row has a next one.
      const more = { a: ab + (shape?.last === "A" ? 1 : 0), b: ba + (shape?.last === "B" ? 1 : 0) };
      for (const [aa, bb] of alikeFor(g, more)) {
        const [a, b] = [aa + more.a, bb + more.b];
        const now: Places = { all: a + b, a, b, aa, bb, ab, ba, same: aa + bb };
        // With no change there is one kind alone, and where a kind is not there, no two of it meet.
        if (ab + ba === 0 && (shape ? (shape.first === "A" ? bb : aa) : Math.min(aa, bb)) > 0)
          continue;
        if (now.all < (shape ? 2 : 3)) continue;
        if (counts.some((f) => g[f] !== undefined && g[f] !== now[f])) continue;
        if (g.times !== undefined && (a === 0 || b !== g.times * a)) continue;
        out.set(counts.map((f) => now[f]).join(), now);
      }
    }
  return [...out.values()];
}

/** alikeFor are the numbers of places with one of their own kind next, for A and for B, that the facts leave to try. */
function alikeFor(g: SideGivens, more: { a: number; b: number }): [number, number][] {
  const own = (pairs?: number, all?: number, changes = 0) =>
    pairs ?? (all === undefined ? undefined : all - changes);
  let aa = own(g.aa, g.a, more.a);
  let bb = own(g.bb, g.b, more.b);
  const left = g.all === undefined ? undefined : g.all - more.a - more.b;
  if (g.times !== undefined) {
    bb ??= aa === undefined ? undefined : g.times * (aa + more.a) - more.b;
    aa ??= bb === undefined ? undefined : (bb + more.b) / g.times - more.a;
  }
  if (left !== undefined) {
    bb ??= aa === undefined ? undefined : left - aa;
    aa ??= bb === undefined ? undefined : left - bb;
  }
  const tries: [number, number][] =
    aa !== undefined && bb !== undefined
      ? [[aa, bb]]
      : Array.from({ length: Math.max(0, (left ?? -1) + 1) }, (_, k) => [k, left! - k]);
  return tries.filter((t) => t.every((v) => v >= 0 && Number.isInteger(v)));
}

/** solveSide answers a question checkSide passed. */
export function solveSide(q: SideQuestion, g: SideGivens): Proof {
  const found = [...new Set(placesFor(g).map((p) => p[q.want]))].sort((a, b) => a - b);
  if (found.length === 0) return unsolved("no places side by side are so", []);
  if (found.length === 1) return solved({ number: found[0]! }, []);
  if (q.which) return solved({ number: q.which === "most" ? found.at(-1)! : found[0]! }, []);
  return several(found, "more than one number fits", []);
}
