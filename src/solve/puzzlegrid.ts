import {
  contentOf,
  type Item,
  latinOf,
  listNames,
  listsOf,
  marksOf,
  type PuzzlegridScene,
  plainWord,
  type Sym,
  symbolsOf,
  tourOf,
  valuesOf,
} from "../kinds/puzzlegrid.ts";
import { budget, searchLatin, searchMarks, searchTour } from "../kinds/puzzlegrid-parts.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { checkThing, sameThing, type Thing } from "../things.ts";
import { permutations } from "./order.ts";
import {
  noScene,
  type Proof,
  type Solver,
  sameValue,
  solved,
  unsolved,
  type Value,
} from "./proof.ts";
import { askOf, readIf, sceneless } from "./question.ts";

/**
 * The questions about a puzzle grid, by its rule: a Latin square with its
 * regions, cages, signs and towers seen; marks with their counts, windows
 * and noTouch; a numbered tour. Each fills the grid every way its rule and
 * its clues allow, by the searches of the kind, and stops after 2 000 000
 * steps or 1000 fillings: a question the search does not finish proves no
 * answer.
 *
 * - `in-cell`: what stands at the one "?" in every filling: a symbol of a
 *   Latin square — a number for digits, a text for letters, a thing —; for
 *   marks, whether it holds a mark, a truth; for a tour, its number. When the
 *   fillings put different things there, those are the candidates; with no
 *   filling at all, there is no answer.
 * - `asked-sum`: what the places with "?", two or three, of a Latin square of
 *   numbers add up to, a number: the same in every filling, though each place
 *   alone may differ. Sums that differ are the candidates; with no filling
 *   there is no answer. It takes no givens.
 * - `how-many-solutions`: how many fillings the grid has, a number, 0 too.
 * - `solvable`: whether the grid has a filling, a truth.
 * - `how-many-marks`: how many marks every filling of a grid of marks holds,
 *   a number.
 * - `most-marks`, `fewest-marks`: the most, or the fewest, marks a filling
 *   of a grid of marks can hold, a number; for a grid of at most 36 places.
 * - `whose`, `what-of`: on a table of rule match, which child has the item
 *   `of`, a text of the name, or which item the child `of` has, its thing
 *   or its word as a text. Every way of giving each child exactly one item,
 *   and each item to one child, that keeps the clues is tried: where they
 *   answer differently those are the candidates, so "it cannot be told"
 *   matches; where none keeps the clues, there is no answer. The table is
 *   empty: the kind draws it ticked and crossed for a solution's picture,
 *   which no question reads. With `second`, each child has one of each list,
 *   and with `third` one of each of three; `whose` takes `of` from any list.
 *   There `what-of` takes a name with `list`, 1 for the child's one of
 *   `items`, 2 for that of `second` and 3 for that of `third`; or an item of
 *   any list, and answers the one of another list that goes with it: with
 *   `second` alone that is the other list, and `list` is left out, with
 *   `third` `list` names it, never the item's own. `list` stands nowhere else.
 * - `pair-of`: on a table with `second` and no `third`, both items of the
 *   child `of`, a name: a text of the word of the first, "and" and the word of
 *   the second, with no article, "parrot and red"; ways that differ are the
 *   candidates. Two of `items` named by the same word are refused.
 *
 * Givens: for a grid of marks, `marks`, how many the whole grid holds, as a
 * statement may say; for a table of rule match, `clues`, one to four, one to
 * six with `second`, or one to eight with `third` or with five names, each
 * of one of these forms:
 *
 * - `{"who": <name>, "has": <item>}`, `{"who": <name>, "not": <item>}` or
 *   `{"who": <name>, "one-of": [<item>, …]}`, the child's item one of two or
 *   more of one list but not every one, an item a thing of the table or its
 *   word; no other. With `second`, `who` may be an item too, the child who has
 *   it, and what it has, has not or has one of is then of another list:
 *   `{"who": "animal.dog", "has": "red"}`.
 * - `{"who", "is", "of", "by"}`, a clue of places: `by`, 1 to 3, is a list
 *   whose items are places in the order the table writes them, first to last —
 *   the houses of a row, the places of a race, tallest to shortest —, and `is`
 *   compares the place of the child of `who` with that of the child of `of`:
 *   `before`, anywhere earlier; `right-before`, the place just before;
 *   `next-to`, one place off on either side. `who` and `of` are each a name or
 *   an item of any list but `by`, not the same one, and they are two different
 *   children. Two clues may go by two lists, as an order by age and one by
 *   height.
 * - `{"if": <clue>, "then": <clue>}`, each part a clue of one of the forms
 *   above and never one with `if`: a way keeps it unless the first part holds
 *   and the second does not, so where the first part fails it tells nothing.
 *   Two parts that say the same are refused. It is one clue.
 *
 * Every answer reads every given of the grid — each place that holds
 * something, the regions, cages, signs and numbers outside, a table's names
 * and lists —, for a filling keeps them all.
 */
export type PuzzlegridQuestion = {
  ask:
    | "in-cell"
    | "asked-sum"
    | "how-many-solutions"
    | "solvable"
    | "how-many-marks"
    | "most-marks"
    | "fewest-marks"
    | "whose"
    | "what-of"
    | "pair-of";
  of?: string | Thing;
  list?: 1 | 2 | 3;
};

/**
 * A clue of a table of rule match: a child, by the name or, with second, by an item, has an item,
 * has not, or has one of some; or the child's place, by the list by, is before the place of the
 * child of, right before it or next to it.
 */
export type PlainMatchClue = {
  who: string | Thing;
  has?: string | Thing;
  not?: string | Thing;
  "one-of"?: (string | Thing)[];
  is?: "before" | "right-before" | "next-to";
  of?: string | Thing;
  by?: 1 | 2 | 3;
};

/** A clue of a table: a plain one, or one with if, kept unless its first part holds and its second does not. */
export type MatchClue = PlainMatchClue | { if: PlainMatchClue; then: PlainMatchClue };

/** The givens of a grid of marks, how many marks it holds in all; of a table, its clues. */
export type PuzzlegridGivens = { marks?: number; clues?: MatchClue[] };

const members = {
  "in-cell": [],
  "asked-sum": [],
  "how-many-solutions": [],
  solvable: [],
  "how-many-marks": [],
  "most-marks": [],
  "fewest-marks": [],
  whose: ["of"],
  "what-of": ["of", "list"],
  "pair-of": ["of"],
} as const;
type Ask = keyof typeof members;

/** The most fillings a search counts before it stops. */
const mostFound = 1000;
/** The most places a search for the most or fewest marks fills. */
const mostPlaces = 36;
const markAsks: readonly Ask[] = ["how-many-marks", "most-marks", "fewest-marks"];
const matchAsks: readonly Ask[] = ["whose", "what-of", "pair-of"];
/** The most clues of a table of one list, of two and of three, and of a table of five names. */
const mostClues = [4, 6, 8] as const;
const mostCluesOfFive = 8;
/** The places with "?" that asked-sum adds. */
const [leastAdded, mostAdded] = [2, 3];

/** Whether the place a is, of the place b, what a clue of places says. */
const placings = {
  before: (a: number, b: number) => a < b,
  "right-before": (a: number, b: number) => a === b - 1,
  "next-to": (a: number, b: number) => Math.abs(a - b) === 1,
} as const;
const placingNames = Object.keys(placings) as (keyof typeof placings)[];

/** Where an item stands: in which list, from 0, and at which place of it. */
type ItemAt = { list: number; at: number };

/** itemAt finds the item a clue or a question names, by its word or its thing, if there is one. */
function itemAt(lists: readonly (readonly Item[])[], value: unknown): ItemAt | undefined {
  for (const [list, items] of lists.entries()) {
    const at = items.findIndex((item) => {
      if ("text" in item) return value === item.text;
      const problems: Problems = [];
      checkThing(value, "", problems);
      return problems.length === 0 && sameThing(value as Thing, item.thing);
    });
    if (at >= 0) return { list, at };
  }
  return undefined;
}

const noItem = "must be an item above a column of the table";

/** anyList says where a name or an item may come from, on a table of several lists. */
const anyList = (lists: readonly unknown[]) =>
  lists.length > 2 ? ", or an item of any list" : ", or an item of either list";

/** listWords names the lists of a table by their numbers: "1 for items or 2 for second". */
const listWords = (lists: readonly unknown[]) => {
  const all = lists.map((_, i) => `${i + 1} for ${listNames[i]}`);
  return `${all.slice(0, -1).join(", ")} or ${all.at(-1)}`;
};

/** checkOf reads what a question of a table asks about: of, and list where the table has several. */
function checkOf(ask: Ask, q: Obj, scene: PuzzlegridScene, problems: Problems): void {
  const names = scene.names ?? [];
  const lists = listsOf(scene);
  const named = names.includes(q.of as string);
  const oneOfNames = `must be a name of the table, one of ${names.join(", ")}`;
  if (ask === "whose") {
    if (!itemAt(lists, q.of)) problems.push(`question.of: ${noItem}`);
    return;
  }
  if (ask === "pair-of") {
    if (!scene.second)
      problems.push(
        "question.ask: pair-of asks for two items of a child, and the table has no second",
      );
    if (scene.third)
      problems.push(
        "question.ask: pair-of asks for both items of a child, and with third each has three",
      );
    if (!named) problems.push(`question.of: ${oneOfNames}`);
    // The kind keeps the words of second apart; items may name one thing by an object and a word.
    const words = lists[0]!.map(plainWord);
    const twice = words.findIndex((w, i) => words.indexOf(w) < i);
    if (twice >= 0)
      problems.push(
        `items[${twice}]: another item is a ${words[twice]} too, and pair-of tells them by their words`,
      );
    return;
  }
  const from = scene.second && !named ? itemAt(lists, q.of) : undefined;
  if (!named && !from)
    problems.push(`question.of: ${oneOfNames}${scene.second ? anyList(lists) : ""}`);
  if (scene.second && (named || (scene.third && from))) {
    if (!lists.some((_, i) => q.list === i + 1))
      problems.push(
        `question.list: must be ${listWords(lists)}, which of the child's ${lists.length === 2 ? "two" : "three"} is asked`,
      );
    else if (from && q.list === from.list + 1)
      problems.push(`question.list: is the list of question.of itself; name one of the two others`);
  } else if (scene.third) return;
  else if (q.list !== undefined)
    problems.push(
      scene.second
        ? "question.list: an item asks for the one of the other list; leave list out"
        : "question.list: the table has one list; leave list out",
    );
}

/** checkPlaces reads a clue of places: who and of, two owners named by no item of the list by. */
function checkPlaces(
  clue: Obj,
  path: string,
  names: readonly string[],
  lists: readonly (readonly Item[])[],
  problems: Problems,
): void {
  only(clue, ["who", "is", "of", "by"], path, problems, "a clue of places");
  oneOf(clue.is, placingNames, `${path}.is`, problems);
  const by = lists.findIndex((_, i) => clue.by === i + 1);
  if (by < 0)
    problems.push(
      `${path}.by: must be ${lists.length === 1 ? "1 for items" : listWords(lists)}, the list whose items are the places`,
    );
  const [who, of] = (["who", "of"] as const).map((m) => {
    const name = names.indexOf(clue[m] as string);
    if (name >= 0) return `name ${name}`;
    const at = lists.length > 1 ? itemAt(lists, clue[m]) : undefined;
    if (!at)
      problems.push(
        `${path}.${m}: must be a name of the table, one of ${names.join(", ")}${lists.length > 1 ? anyList(lists) : ""}`,
      );
    else if (at.list === by)
      problems.push(`${path}.${m}: is a place of the list by itself; name whose place it is`);
    return at && `item ${at.list} ${at.at}`;
  });
  if (who !== undefined && who === of)
    problems.push(`${path}.of: is the same as who; a clue of places compares two children`);
}

/** checkMatch reads a question of a table of rule match and its clues against the table. */
function checkMatch(
  ask: Ask,
  q: Obj,
  givens: unknown,
  scene: PuzzlegridScene,
  problems: Problems,
): void {
  const names = scene.names ?? [];
  const lists = listsOf(scene);
  if (scene.cells.flat().some((cell) => contentOf(cell).is !== "open"))
    problems.push(
      "cells: the clues tell who has what, so the table is empty; ticks and crosses are a solution's picture",
    );
  checkOf(ask, q, scene, problems);
  if (!isObj(givens)) return;
  const most = names.length > 4 ? mostCluesOfFive : mostClues[lists.length - 1];
  list(givens.clues, "givens.clues", problems, 1, most).forEach((clue, i) => {
    const path = `givens.clues[${i}]`;
    const parts = readIf(clue, path, problems, (part, at) => {
      const before = problems.length;
      checkClue(part, at, scene, problems);
      return problems.length > before ? undefined : (part as PlainMatchClue);
    });
    if (parts?.when && saidBy(parts.when, names, lists) === saidBy(parts.clue, names, lists))
      problems.push(`${path}.then: says the same as if, so the clue tells nothing`);
  });
}

/** checkClue reads a plain clue of a table: of having, or of places. */
function checkClue(clue: unknown, path: string, scene: PuzzlegridScene, problems: Problems): void {
  const names = scene.names ?? [];
  const lists = listsOf(scene);
  if (!isObj(clue)) {
    problems.push(`${path}: must be {"who", "has"}, {"who", "not"} or {"who", "one-of"}`);
    return;
  }
  if (["is", "of", "by"].some((m) => clue[m] !== undefined)) {
    checkPlaces(clue, path, names, lists, problems);
    return;
  }
  only(clue, ["who", "has", "not", "one-of"], path, problems, "a clue");
  const holder =
    scene.second && !names.includes(clue.who as string) ? itemAt(lists, clue.who) : undefined;
  if (!holder && !names.includes(clue.who as string))
    problems.push(
      `${path}.who: must be a name of the table, one of ${names.join(", ")}${scene.second ? anyList(lists) : ""}`,
    );
  const apart = (at: ItemAt, where: string) => {
    if (holder && holder.list === at.list)
      problems.push(`${where}: is of the same list as who; a clue joins one of each list`);
  };
  const said = (["has", "not", "one-of"] as const).filter((m) => clue[m] !== undefined);
  if (said.length !== 1) problems.push(`${path}: says one of has, not and one-of`);
  for (const m of said) {
    if (m !== "one-of") {
      const at = itemAt(lists, clue[m]);
      if (at) apart(at, `${path}.${m}`);
      else problems.push(`${path}.${m}: ${noItem}`);
      continue;
    }
    const some = list(clue[m], `${path}.one-of`, problems, 2, names.length - 1);
    const seen: ItemAt[] = [];
    some.forEach((item, j) => {
      const where = `${path}.one-of[${j}]`;
      const at = itemAt(lists, item);
      if (!at) {
        problems.push(`${where}: ${noItem}`);
        return;
      }
      if (seen.some((o) => o.list === at.list && o.at === at.at))
        problems.push(`${where}: names an item twice`);
      else if (seen.some((o) => o.list !== at.list))
        problems.push(`${where}: is of another list; one-of names items of one`);
      else apart(at, where);
      seen.push(at);
    });
  }
}

const inOrder = (a: string, b: string) => a.localeCompare(b);

/**
 * saidBy writes what a plain clue says, the same for two clues that say the same: a child and an
 * item, or two items, that go together or not whichever is named first, and places in one order.
 */
function saidBy(
  clue: PlainMatchClue,
  names: readonly string[],
  lists: readonly (readonly Item[])[],
): string {
  const one = (who: unknown) => {
    const name = names.indexOf(who as string);
    if (name >= 0) return `name ${name}`;
    const { list, at } = itemAt(lists, who)!;
    return `item ${list} ${at}`;
  };
  if (clue.is !== undefined) {
    const two = [one(clue.who), one(clue.of)];
    return [clue.is, clue.by, ...(clue.is === "next-to" ? two.sort(inOrder) : two)].join();
  }
  if (clue["one-of"])
    return ["one-of", one(clue.who), ...clue["one-of"].map(one).sort(inOrder)].join();
  const is = clue.not === undefined ? "has" : "not";
  return [is, ...[one(clue.who), one(clue[is])].sort(inOrder)].join();
}

/** askedOf gives the index, row by row, of the places that hold a "?". */
function askedOf(scene: PuzzlegridScene): number[] {
  return scene.cells.flat().flatMap((cell, i) => (contentOf(cell).is === "ask" ? [i] : []));
}

function check(question: unknown, givens: unknown, scene: PuzzlegridScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { ask } = read;
  const matching = matchAsks.includes(ask);
  if (matching && !isObj(givens))
    problems.push(
      `givens: must be an object with clues, as {"clues": [{"who": "Ana", "has": "animal.cat"}]}`,
    );
  if (givens !== undefined) {
    if (!isObj(givens)) {
      if (!matching) problems.push("givens: must be an object");
    } else {
      only(
        givens,
        matching ? ["clues"] : ["marks"],
        "givens",
        problems,
        matching ? `the givens of ${ask}` : "the givens of a puzzle grid",
      );
      if (givens.marks !== undefined) int(givens.marks, "givens.marks", problems, 0, 64);
    }
  }
  if (!scene) {
    sceneless(ask, "a scene of puzzlegrid", problems);
    return problems;
  }
  if (matching !== (scene.rule === "match")) {
    problems.push(
      matching
        ? `question.ask: ${ask} reads a table of rule match, and the grid is of rule ${scene.rule}`
        : `question.ask: ${ask} fills a grid of rule latin, marks or tour; a table of rule match answers ${scene.second && !scene.third ? "whose, what-of and pair-of" : "whose and what-of"}`,
    );
    return problems;
  }
  if (matching) {
    checkMatch(ask, read.q, givens, scene, problems);
    return problems;
  }
  const g = isObj(givens) ? givens : {};
  if (g.marks !== undefined && scene.rule !== "marks")
    problems.push("givens.marks: only a grid of marks holds marks");
  if (g.marks !== undefined && (ask === "most-marks" || ask === "fewest-marks"))
    problems.push(`givens.marks: ${ask} seeks the number of marks; the givens cannot tell it`);
  if (markAsks.includes(ask) && scene.rule !== "marks")
    problems.push(`question.ask: ${ask} counts the marks of a grid of rule marks`);
  const places = scene.cells.length * scene.cells[0]!.length;
  if ((ask === "most-marks" || ask === "fewest-marks") && places > mostPlaces)
    problems.push(
      `question.ask: ${ask} searches a grid of at most ${mostPlaces} places; this one has ${places}`,
    );
  const asked = askedOf(scene).length;
  if (ask === "in-cell" && asked !== 1)
    problems.push(
      `question.ask: in-cell asks about one place with a "?", and the grid has ${asked}`,
    );
  if (ask === "asked-sum") {
    if (scene.rule !== "latin" || !valuesOf(symbolsOf(scene)))
      problems.push("question.ask: asked-sum adds the numbers of a grid of rule latin");
    if (asked < leastAdded || asked > mostAdded)
      problems.push(
        `question.ask: asked-sum adds two or three places with a "?", and the grid has ${asked}`,
      );
  } else if (ask !== "in-cell" && asked > 0)
    problems.push(
      `question.ask: ${ask} asks about the whole grid; a "?" would ask about one place`,
    );
  return problems;
}

/** valueOf is the answer a filling puts at a place, as a question gives it. */
function symbolValue(sym: Sym, numbers: readonly number[] | undefined, i: number): Value {
  if (numbers) return { number: numbers[i]! };
  return "text" in sym ? { text: sym.text } : { thing: sym.thing };
}

type Run = { complete: boolean; count: number; values: Value[]; marks: number[] };

/**
 * run fills a scene's grid every way, keeping what a question reads of each filling: what stands
 * at the one place asked, or what several asked, of a Latin square of numbers, add up to.
 */
function run(scene: PuzzlegridScene, asked: readonly number[], givens: PuzzlegridGivens): Run {
  const at = asked[0];
  const out: Run = { complete: true, count: 0, values: [], marks: [] };
  const keep = (value: Value | undefined, marks?: number) => {
    out.count++;
    if (value !== undefined && !out.values.some((v) => sameValue(v, value))) out.values.push(value);
    if (marks !== undefined && !out.marks.includes(marks)) out.marks.push(marks);
    return out.count < mostFound;
  };
  let ran: boolean;
  if (scene.rule === "latin") {
    const symbols = symbolsOf(scene);
    const numbers = valuesOf(symbols);
    ran = searchLatin(latinOf(scene), (grid) => {
      if (at === undefined) return keep(undefined);
      if (asked.length > 1)
        return keep({ number: asked.reduce((sum, c) => sum + numbers![grid[c]!]!, 0) });
      return keep(symbolValue(symbols[grid[at]!]!, numbers, grid[at]!));
    });
  } else if (scene.rule === "marks")
    ran = searchMarks(marksOf(scene, givens.marks), (marks) =>
      keep(at === undefined ? undefined : { truth: marks[at]! }, marks.filter((v) => v).length),
    );
  else
    ran = searchTour(tourOf(scene), (numbers) =>
      keep(at === undefined ? undefined : { number: numbers[at]! }),
    );
  out.complete = ran;
  return out;
}

/**
 * best seeks the most or the fewest marks a filling of a grid of marks holds: undefined when the
 * grid has no filling, and whether the search ran to its end.
 */
function best(
  scene: PuzzlegridScene,
  ask: "most-marks" | "fewest-marks",
): { ran: boolean; found: number | undefined } {
  let found: number | undefined;
  const ran = searchMarks(
    marksOf(scene),
    (marks) => {
      found = marks.filter((v) => v).length;
      return true;
    },
    ask === "most-marks" ? "most" : "fewest",
  );
  return { ran, found };
}

/** The facts of a puzzle grid: each place that holds something, and every clue round them. */
function facts(scene: PuzzlegridScene): string[] {
  const cells = scene.cells.flatMap((row, r) =>
    row.flatMap((cell, c) => {
      const is = contentOf(cell).is;
      return is === "open" || is === "ask" ? [] : [`cells[${r}][${c}]`];
    }),
  );
  const many = (m: "cages" | "signs") => (scene[m] ?? []).map((_, i) => `${m}[${i}]`);
  const whole = (
    ["regions", "seen", "rowCounts", "colCounts", "names", "items", "second", "third"] as const
  ).filter((m) => scene[m] !== undefined);
  return [...cells, ...whole, ...many("cages"), ...many("signs")];
}

/**
 * match tries every way of giving each child of a table one item of each list, each item to one
 * child, keeps those its clues allow, and answers whose, what-of or pair-of in each of them.
 */
function match(
  scene: PuzzlegridScene,
  question: PuzzlegridQuestion,
  clues: readonly MatchClue[],
  reads: string[],
): Proof {
  const names = scene.names ?? [];
  const lists = listsOf(scene);
  const answers: Value[] = [];
  let ways = 0;
  // A way gives, for each list, the place in it of each child's item.
  const orders = [...permutations(names.map((_, i) => i))];
  const all = lists.reduce<number[][][]>(
    (ways, _) => ways.flatMap((way) => orders.map((order) => [...way, order])),
    [[]],
  );
  // Who a clue or a question speaks of: a name, or an item, whose child each way tells.
  const childOf = (who: unknown): ((way: number[][]) => number) => {
    const name = names.indexOf(who as string);
    if (name >= 0) return () => name;
    const { list, at } = itemAt(lists, who)!;
    return (way) => way[list]!.indexOf(at);
  };
  const keeps = (clue: PlainMatchClue): ((way: number[][]) => boolean) => {
    const child = childOf(clue.who);
    if (clue.is !== undefined) {
      const placed = placings[clue.is];
      const other = childOf(clue.of);
      const by = clue.by! - 1;
      return (way: number[][]) => placed(way[by]![child(way)]!, way[by]![other(way)]!);
    }
    const said = clue["one-of"] ?? [(clue.has ?? clue.not)!];
    const some = said.map((item) => itemAt(lists, item)!);
    return (way: number[][]) =>
      some.some(({ list, at }) => way[list]![child(way)] === at) === (clue.not === undefined);
  };
  const kept = clues.map((clue) => {
    if (!("if" in clue)) return keeps(clue);
    const [first, second] = [keeps(clue.if), keeps(clue.then)];
    return (way: number[][]) => !first(way) || second(way);
  });
  const asked = childOf(question.of);
  const from = names.includes(question.of as string) ? undefined : itemAt(lists, question.of);
  for (const way of all) {
    if (!kept.every((holds) => holds(way))) continue;
    ways++;
    const child = asked(way);
    const itemOf = (list: number) => lists[list]![way[list]![child]!]!;
    let value: Value;
    if (question.ask === "whose") value = { text: names[child]! };
    else if (question.ask === "pair-of")
      value = { text: `${plainWord(itemOf(0))} and ${plainWord(itemOf(1))}` };
    else {
      // An item of a table of two lists asks for the other one, and any other question names it.
      const item = itemOf(from && !question.list ? 1 - from.list : (question.list ?? 1) - 1);
      value = "text" in item ? { text: item.text } : { thing: item.thing };
    }
    if (!answers.some((v) => sameValue(v, value))) answers.push(value);
  }
  if (ways === 0) return unsolved("no way of giving each child one item keeps every clue", reads);
  if (answers.length === 1) return solved(answers[0]!, reads);
  return unsolved(`${ways} ways keep the clues, and they answer differently`, reads, answers);
}

const stopped = `the search stopped after ${budget} steps or ${mostFound} fillings`;
const none = "no filling keeps the rule and the clues";

function solve(
  scene: PuzzlegridScene | undefined,
  question: PuzzlegridQuestion,
  givens: PuzzlegridGivens = {},
): Proof {
  if (!scene) return noScene;
  const reads = facts(scene);
  const ask = question.ask;
  if (matchAsks.includes(ask)) return match(scene, question, givens.clues ?? [], reads);
  if (ask === "most-marks" || ask === "fewest-marks") {
    const { ran, found } = best(scene, ask);
    if (!ran) return unsolved(stopped, reads);
    if (found === undefined) return unsolved(none, reads);
    return solved({ number: found }, reads);
  }
  // Only in-cell and asked-sum pass the check with a "?" in the grid.
  const r = run(scene, askedOf(scene), givens);
  if (ask === "solvable") {
    if (r.count > 0) return solved({ truth: true }, reads);
    return r.complete ? solved({ truth: false }, reads) : unsolved(stopped, reads);
  }
  if (!r.complete) return unsolved(stopped, reads);
  if (ask === "how-many-solutions") return solved({ number: r.count }, reads);
  if (r.count === 0) return unsolved(none, reads);
  const answers =
    ask === "in-cell" || ask === "asked-sum" ? r.values : r.marks.map((number) => ({ number }));
  if (answers.length === 1) return solved(answers[0]!, reads);
  return unsolved(`the grid has ${r.count} fillings, and they answer differently`, reads, answers);
}

/** puzzlegridSolver fills puzzle grids: the questions of PuzzlegridQuestion. */
export const puzzlegridSolver: Solver<PuzzlegridScene, PuzzlegridQuestion, PuzzlegridGivens> = {
  name: "puzzlegrid",
  kinds: ["puzzlegrid"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
