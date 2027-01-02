// The question best-of-places of enumerate: cards laid on the places of a row from which several
// numbers are read, a card in as many of them as its place.

import { int, list, type Obj, oneOf, type Problems } from "../read.ts";
import { type Asking, added, ascending } from "./enumerate-scenes.ts";
import { permutations } from "./order.ts";
import { several, solved, unsolved } from "./proof.ts";

/**
 * The givens of `best-of-places`: digits, the digits of three to seven cards, 0 to 9, some of which
 * may be alike but not all, as many as the row has places; numbers, two to eight lists of places,
 * each the one to six different places, counted from 1, that a number is read from, its first digit
 * first, `[[1, 2], [2, 3, 4]]`; less, left out or one to four such lists, whose numbers are taken
 * away, and with it numbers may be one list alone. Every place stands in some list.
 */
export type BestOfPlacesGivens = { digits?: number[]; numbers?: number[][]; less?: number[][] };

/**
 * `best-of-places`: the cards of givens.digits are laid on the places of a row, one on each, and the
 * numbers of givens.numbers are read from them and added, those of givens.less taken away: the
 * largest or the smallest total, as which says, a number; or with at, a place from 1, the digit that
 * stands there in the best row. Every order of the cards is tried, and one that begins a number of
 * two places or more with a 0 is left out. 2, 5, 7 and 9 read as the first two and the last three
 * make 1031 at the most, with 9 at place 2. It reads no scene. It has no answer where every order
 * begins a number with 0, or the best total is below 0; with at it is not proved where the best
 * orders put different digits there, those digits its candidates.
 */
export type BestOfPlacesQuestion = { ask: "best-of-places"; which: "most" | "least"; at?: number };

const placesMost = 6;

/** readLists reads lists of places, each a number's from its first digit on. */
function readLists(
  value: unknown,
  path: string,
  [least, most]: readonly [number, number],
  places: number,
  problems: Problems,
): number[][] {
  return list(value, path, problems, least, most).map((l, i) => {
    const at = `${path}[${i}]`;
    const read = list(l, at, problems, 1, placesMost).map((p, j) =>
      int(p, `${at}[${j}]`, problems, 1, Math.max(1, places)),
    );
    if (new Set(read).size < read.length)
      problems.push(`${at}: a number reads each of its places once`);
    return read;
  });
}

function check(q: Obj, g: Obj, _scene: unknown, problems: Problems): void {
  oneOf(q.which, ["most", "least"], "question.which", problems);
  const digits = list(g.digits, "givens.digits", problems, 3, 7).map((d, i) =>
    int(d, `givens.digits[${i}]`, problems, 0, 9),
  );
  if (q.at !== undefined) int(q.at, "question.at", problems, 1, Math.max(1, digits.length));
  const before = problems.length;
  const less =
    g.less === undefined ? [] : readLists(g.less, "givens.less", [1, 4], digits.length, problems);
  const fewest = g.less === undefined ? 2 : 1;
  const read = readLists(g.numbers, "givens.numbers", [fewest, 8], digits.length, problems);
  if (problems.length > before) return;
  const all = new Set([...read, ...less].flat());
  digits.forEach((_, i) => {
    if (!all.has(i + 1))
      problems.push(`givens.numbers: place ${i + 1} stands in no number; every card is read`);
  });
  if (digits.length > 0 && new Set(digits).size === 1)
    problems.push("givens.digits: the cards are all alike, so there is one way to lay them");
}

export const bestOfPlaces: Asking<BestOfPlacesQuestion, BestOfPlacesGivens> = {
  members: ["which", "at"],
  takes: ["digits", "numbers", "less"],
  check,
  solve({ which, at }, g) {
    const less = g.less ?? [];
    const long = [...g.numbers!, ...less].filter((l) => l.length > 1);
    let best: number | undefined;
    let there: number[] = [];
    for (const order of permutations(g.digits!)) {
      if (long.some((l) => order[l[0]! - 1] === 0)) continue;
      const total = (lists: readonly number[][]) =>
        added(lists.map((l) => l.reduce((n, p) => 10 * n + order[p - 1]!, 0)));
      const made = total(g.numbers!) - total(less);
      if (best === undefined || (which === "most" ? made > best : made < best)) {
        best = made;
        there = [];
      }
      if (made === best && at !== undefined) there.push(order[at - 1]!);
    }
    if (best === undefined)
      return unsolved("every way to lay the cards starts a number with 0", []);
    if (best < 0) return unsolved(`the best total, ${best}, is below 0`, []);
    if (at === undefined) return solved({ number: best }, []);
    const found = ascending(there);
    if (found.length === 1) return solved({ number: found[0]! }, []);
    return several(found, `the best rows have different digits at place ${at}`, []);
  },
};
