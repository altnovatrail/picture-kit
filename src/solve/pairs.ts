import {
  type Card,
  cardAt,
  counted,
  missingCount,
  mostCards,
  type Pairs,
  type PairsScene,
  pairsOf,
} from "../kinds/pairs.ts";
import { int, type Problems } from "../read.ts";
import { fewestGroups } from "./masks.ts";
import {
  noScene,
  type Offered,
  type Proof,
  type Solver,
  solved,
  unsolved,
  type Value,
} from "./proof.ts";
import { askOf, flagOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions of two columns of cards and the pairs they may make, each
 * pair one card of the left column and one of the right joined by a line. A
 * card is named by its label, or by its object when it has none,
 * "toy.kite"; an answer that is a card is its label, a text, or its object,
 * a thing; "nobody", a text, when it is no card.
 *
 * A pairing is a set of pairs, each joined by a line, no card in two. A
 * pairing of everyone gives each card of the left column a card of the
 * right. With `keep` true, a pairing holds every bold pair already made;
 * with `best` true, only the pairings of everyone that grant the most first
 * choices count.
 *
 * - `most-pairs`: the most pairs a pairing holds, a number.
 * - `count-pairings`: how many pairings of everyone there are, a number;
 *   0 when there is none. `own`, 0 to 6 and no more than a column holds, counts
 *   only those in which just so many cards of the left column take the card at
 *   their own place of the right one, the first the first; `swaps` false
 *   leaves out each in which two cards take one another's: one takes the card at
 *   the place of the other, and that one the card at its place. Both are refused
 *   where the columns are not of one length. Six cards a side, every line
 *   drawn, own 3: 40.
 * - `partner`: the card that the card `of` is paired with in every pairing
 *   of everyone, a card, or "nobody" for a card of the right column that
 *   every one of them leaves out; "it cannot be told" when they differ, and
 *   no answer when there is no pairing of everyone.
 * - `left-out`: the card of the right column that every pairing of
 *   everyone leaves over, a card, or "nobody" when each card of the right
 *   column has a partner in one of them; "it cannot be told" when more
 *   than one card is left over by every one of them, and no answer when
 *   there is no pairing of everyone.
 * - `most-first`: the most first choices that a pairing of everyone grants,
 *   a number.
 * - `fewest-groups`: the fewest groups for the cards of the right column so that no two joined to
 *   one card of the left are in one group, a number: clubs that no child has on one day. It reads
 *   every card and line, and refuses ranks, bold pairs and counts.
 * - `count-lines`: how many lines there are, a number: those drawn, or of a
 *   scene of counts, the sum of the counts of a column that shows no
 *   question mark.
 * - `missing-count`: the number that the count shown as a question mark
 *   stands for, a number.
 *
 * Every pairing is tried, each card of the left column taking one of its
 * lines or none: of up to 6 cards a column, at most 13 327 pairings, the
 * bound of the search.
 */
export type PairsQuestion =
  | { ask: "most-pairs" | "most-first"; keep?: boolean }
  | { ask: "count-pairings"; keep?: boolean; best?: boolean; own?: number; swaps?: boolean }
  | { ask: "partner"; of: string; keep?: boolean; best?: boolean }
  | { ask: "left-out"; keep?: boolean; best?: boolean }
  | { ask: "fewest-groups" | "count-lines" | "missing-count" };

const members = {
  "most-pairs": ["keep"],
  "count-pairings": ["keep", "best", "own", "swaps"],
  partner: ["of", "keep", "best"],
  "left-out": ["keep", "best"],
  "most-first": ["keep"],
  "fewest-groups": [],
  "count-lines": [],
  "missing-count": [],
} as const;
type Ask = keyof typeof members;

/** The asks that read the lines of the pairs allowed. */
const ofLines: readonly Ask[] = [
  "most-pairs",
  "count-pairings",
  "partner",
  "left-out",
  "most-first",
  "fewest-groups",
];

/** A card found by its name: its column and its index there. */
type Found = { side: "left" | "right"; at: number };

function find(s: PairsScene, name: string): Found | undefined {
  const l = cardAt(s.left, name);
  if (l >= 0) return { side: "left", at: l };
  const r = cardAt(s.right, name);
  return r >= 0 ? { side: "right", at: r } : undefined;
}

// --- the check --------------------------------------------------------------------------------

function check(
  question: unknown,
  givens: unknown,
  scene: PairsScene | undefined,
  _offered?: Offered,
): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  flagOf(q.keep, "question.keep", problems);
  flagOf(q.best, "question.best", problems);
  flagOf(q.swaps, "question.swaps", problems);
  if (q.own !== undefined) int(q.own, "question.own", problems, 0, mostCards);
  if (ask === "partner" && typeof q.of !== "string")
    problems.push("question.of: must name a card, by its label, or by its object when it has none");
  if (scene === undefined) {
    sceneless(ask, "a scene of pairs", problems);
    return problems;
  }
  if (ofLines.includes(ask) && (counted(scene) || scene.links === undefined))
    problems.push(`links: ${ask} reads the lines of the pairs allowed, and the scene draws none`);
  if (ask === "missing-count" && missingCount(scene) === undefined)
    problems.push(
      "scene: missing-count reads the count that a card shows as a question mark, and no card shows one",
    );
  if (q.keep === true && scene.chosen === undefined)
    problems.push("question.keep: keeps the bold pairs already made, and the scene draws none");
  const [left, right] = [scene.left.length, scene.right.length];
  for (const m of ["own", "swaps"] as const)
    if (q[m] !== undefined && left !== right)
      problems.push(
        `question.${m}: a card has its own place in the other column, and the columns hold ${left} and ${right}`,
      );
  if (left === right && typeof q.own === "number" && q.own > left && q.own <= mostCards)
    problems.push(`question.own: no more than ${left} cards can take their own`);
  if (ask === "fewest-groups" && scene.chosen !== undefined)
    problems.push("chosen: fewest-groups reads the lines alone; leave the bold pairs out");
  const ranked = (scene.links ?? []).some((k) => k.length === 3);
  if (ask === "fewest-groups" && ranked)
    problems.push("links: fewest-groups reads lines with no rank; leave the choices out");
  if (ask === "most-first" && !ranked)
    problems.push("links: most-first reads the first choices, and no line is ranked");
  if (q.best === true && !ranked)
    problems.push("question.best: reads the first choices, and no line is ranked");
  if (ask === "partner" && typeof q.of === "string" && find(scene, q.of) === undefined)
    problems.push(`question.of: no card is named ${q.of}`);
  return problems;
}

// --- the pairings -------------------------------------------------------------------------------

/**
 * pairingsOf lists every pairing, each as the card of the right column that
 * each card of the left takes, -1 for none; with keep, those that hold
 * every bold pair.
 */
export function pairingsOf(p: Pairs, keep: boolean): number[][] {
  const fixed = keep ? p.chosen : [];
  const used = Array.from({ length: p.right }, (_, r) => fixed.some((c) => c.r === r));
  const now = Array.from({ length: p.left }, () => -1);
  const out: number[][] = [];
  const visit = (l: number): void => {
    if (l === p.left) {
      out.push([...now]);
      return;
    }
    const own = fixed.find((c) => c.l === l);
    if (own) {
      now[l] = own.r;
      visit(l + 1);
      return;
    }
    for (const k of p.links) {
      if (k.l !== l || used[k.r]) continue;
      used[k.r] = true;
      now[l] = k.r;
      visit(l + 1);
      used[k.r] = false;
    }
    now[l] = -1;
    visit(l + 1);
  };
  visit(0);
  return out;
}

/** firstsOf counts the first choices a pairing grants. */
function firstsOf(p: Pairs, pairing: readonly number[]): number {
  return pairing.filter(
    (r, l) => r >= 0 && p.links.some((k) => k.l === l && k.r === r && k.rank === 1),
  ).length;
}

/** everyone lists the pairings of everyone, with best only those with the most first choices. */
function everyone(p: Pairs, keep: boolean, best: boolean): number[][] {
  const full = pairingsOf(p, keep).filter((x) => x.every((r) => r >= 0));
  if (!best || full.length === 0) return full;
  const most = Math.max(...full.map((x) => firstsOf(p, x)));
  return full.filter((x) => firstsOf(p, x) === most);
}

/** swapped tells whether two cards of the left column take one another's place of the right one. */
const swapped = (x: readonly number[]): boolean => x.some((r, l) => r !== l && x[r] === l);

/** groupsFor is the fewest groups for the right column, no two cards joined to one card of the left in one. */
function groupsFor(p: Pairs): number {
  const near = Array.from({ length: p.right }, (_, r) =>
    p.links
      .filter((k) => p.links.some((own) => own.l === k.l && own.r === r) && k.r !== r)
      .reduce((set, k) => set | (1 << k.r), 0),
  );
  // Six cards take far fewer tries than these, whatever joins them.
  return fewestGroups(near, 1_000_000)!;
}

function answerOf(card: Card): Value {
  return card.label === undefined ? { thing: card.thing! } : { text: card.label };
}

const nobody: Value = { text: "nobody" };

// --- the answers --------------------------------------------------------------------------------

function partner(
  s: PairsScene,
  p: Pairs,
  q: PairsQuestion & { ask: "partner" },
  reads: string[],
): Proof {
  const full = everyone(p, q.keep === true, q.best === true);
  if (full.length === 0)
    return unsolved("no pairing gives each card of the left column a partner", reads);
  const of = find(s, q.of)!;
  const partners = full.map((x) => (of.side === "left" ? x[of.at]! : x.indexOf(of.at)));
  const other = of.side === "left" ? s.right : s.left;
  const distinct = [...new Set(partners)].sort((a, b) => a - b);
  const values = distinct.map((i) => (i < 0 ? nobody : answerOf(other[i]!)));
  if (values.length === 1) return solved(values[0]!, reads);
  return unsolved("the pairings of everyone pair the card in different ways", reads, values);
}

function leftOut(
  s: PairsScene,
  p: Pairs,
  q: PairsQuestion & { ask: "left-out" },
  reads: string[],
): Proof {
  const full = everyone(p, q.keep === true, q.best === true);
  if (full.length === 0)
    return unsolved("no pairing gives each card of the left column a partner", reads);
  const over = s.right.flatMap((_, r) => (full.every((x) => !x.includes(r)) ? [r] : []));
  if (over.length === 0) return solved(nobody, reads);
  const values = over.map((r) => answerOf(s.right[r]!));
  if (over.length === 1) return solved(values[0]!, reads);
  return unsolved("every pairing of everyone leaves over more than one card", reads, values);
}

function countLines(s: PairsScene, p: Pairs): number {
  if (!counted(s)) return p.links.length;
  const side = s.left.some((c) => c.count === "?") ? s.right : s.left;
  return side.reduce((a, c) => a + (c.count as number), 0);
}

function readsOf(s: PairsScene, keep: boolean): string[] {
  return [
    ...s.left.map((_, i) => `left[${i}]`),
    ...s.right.map((_, i) => `right[${i}]`),
    ...(s.links ?? []).map((_, i) => `links[${i}]`),
    ...(keep ? (s.chosen ?? []).map((_, i) => `chosen[${i}]`) : []),
  ];
}

function solve(
  scene: PairsScene | undefined,
  question: PairsQuestion,
  _givens: Record<string, never>,
  _offered?: Offered,
): Proof {
  if (scene === undefined) return noScene;
  const q = question;
  const keep = "keep" in q && q.keep === true;
  const reads = readsOf(scene, keep);
  const p = pairsOf(scene);
  switch (q.ask) {
    case "most-pairs":
      return solved(
        { number: Math.max(...pairingsOf(p, keep).map((x) => x.filter((r) => r >= 0).length)) },
        reads,
      );
    case "count-pairings":
      return solved(
        {
          number: everyone(p, keep, q.best === true)
            .filter((x) => q.own === undefined || x.filter((r, l) => r === l).length === q.own)
            .filter((x) => q.swaps !== false || !swapped(x)).length,
        },
        reads,
      );
    case "partner":
      return partner(scene, p, q, reads);
    case "left-out":
      return leftOut(scene, p, q, reads);
    case "most-first": {
      const full = everyone(p, keep, false);
      if (full.length === 0)
        return unsolved("no pairing gives each card of the left column a partner", reads);
      return solved({ number: Math.max(...full.map((x) => firstsOf(p, x))) }, reads);
    }
    case "fewest-groups":
      return solved({ number: groupsFor(p) }, reads);
    case "count-lines":
      return solved({ number: countLines(scene, p) }, reads);
    case "missing-count":
      return solved({ number: missingCount(scene)! }, reads);
  }
}

/** The facts of two columns are every card, every line and every bold pair. */
function facts(scene: PairsScene): string[] {
  return [...readsOf(scene, true)];
}

/** pairsSolver answers the questions of PairsQuestion about two columns of cards. */
export const pairsSolver: Solver<PairsScene, PairsQuestion, Record<string, never>> = {
  name: "pairs",
  kinds: ["pairs"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
