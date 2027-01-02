import type { LineScene } from "../kinds/line.ts";
import type { NecklaceScene } from "../kinds/necklace.ts";
import { hexEdges, squareEdges, type Tile, type TilesScene } from "../kinds/tiles.ts";
import {
  int,
  isObj,
  largestNumber,
  type Obj,
  oneOf,
  only,
  type Problems,
  wholeOf,
} from "../read.ts";
import type { ColorName } from "../style.ts";
import { checkThing, sameThing, type Thing, thingKey, wordOf } from "../things.ts";
import { choicesOf } from "./choice-scenes.ts";
import { lineFacts, necklaceFacts } from "./gaps.ts";
import {
  checkFractionRow,
  type FractionRowGivens,
  type FractionRowQuestion,
  fractionRowTakes,
  solveFractionRow,
} from "./pattern-fractions.ts";
import {
  checkMissingFromRow,
  type MissingFromRowGivens,
  type MissingFromRowQuestion,
  missingFromRowTakes,
  solveMissingFromRow,
} from "./pattern-missing.ts";
import {
  type ByRuleGivens,
  type ByRuleQuestion,
  byRuleTakes,
  checkByRule,
  solveByRule,
} from "./pattern-rule.ts";
import {
  halvesOf,
  type Known,
  multiplied,
  partOf,
  type Step,
  steady,
  stepOf,
  timesLeast,
  timesMost,
  turning,
} from "./pattern-steps.ts";
import {
  checkRowFromSum,
  type RowFromSumGivens,
  type RowFromSumQuestion,
  rowFromSumTakes,
  solveRowFromSum,
} from "./pattern-sum.ts";
import {
  checkTwoBefore,
  solveTwoBefore,
  type TwoBeforeGivens,
  twoBeforeTakes,
} from "./pattern-two-before.ts";
import { checkValue, solveValue } from "./pattern-value.ts";
import {
  letters,
  noScene,
  type Offered,
  type Proof,
  type Solver,
  sameValue,
  solved,
  unsolved,
  type Value,
} from "./proof.ts";
import { askOf, flagOf, sceneless } from "./question.ts";
import { checkAmounts } from "./written.ts";

/**
 * The questions of a row that repeats a part, grows by a step or multiplies:
 * things in a row (a line of style row), the beads of one string or necklace,
 * tiles in a row or round a ring. A closed necklace with no clasp, and a ring
 * of tiles, go round: the part that repeats runs on across the top, so it fits
 * the ring a whole number of times. A string, and a necklace read from its
 * clasp, run from the first place to the last.
 *
 * The solver keeps every rule that agrees with each place the picture fills: a
 * part of 1 to 4 that repeats, which the row shows whole once and then again
 * but for its last place — red, blue, red for a part of two; a part of one
 * shows twice —; or, from three places shown, a steady step: numbers that grow
 * or shrink by the same amount, a turn round the tile by the same steps.
 * at-place, how-many-of and place-of, which go far along a row, also try a part
 * of 5 or 6, shown whole once and then again but for its last place, where no
 * shorter part and no step tells the row, and so does row-sum; and at-place,
 * place-of-number, first-past and row-sum, on number cards, a growing step:
 * from four numbers side by side whose differences are not all equal, those
 * differences growing or shrinking by one same whole number — 2, 4, 7, 11 —,
 * followed past what the row shows until the numbers would turn from growing to
 * shrinking, or back: from there it tells none, and none at all where the shown
 * numbers turn so already, 5, 6, 6, 5, or where each of them is also the sum of
 * the two before it or of the two after it: 2, 3, 5, 8 goes on with 12 by its
 * step, and with 13 by its sums. A row of number cards also multiplies: from
 * four side by side, each the same whole number of times, 2 to 10, the one
 * before it — 5, 10, 20, 40 —; three alone, 5, 10, 20, tell nothing. at-place,
 * place-of-number, first-past and row-sum read that rule, and take `times` of
 * the givens, 2 to 10, where the statement tells how many times: then one card
 * is enough, with an empty place or, for at-place, a "?" beside it, since a
 * line holds two things or more; it must not be 0, no other rule is tried, and
 * a card that does not fit is refused. A tile is read by its shape, its
 * colours, its turn and its dots, each by a rule of its own, so that a mark
 * that moves while its colour changes follows two rules at once. A question is
 * proved when its rules give one answer; a row no rule tells has none, and the
 * different answers of rules that disagree are its candidates, so that "it
 * cannot be told" matches.
 *
 * - `next-in-row`: what stands at the "?" that ends a row: a thing; a number,
 *   for a row of number cards or of tiles of dots; or, for a row of tiles
 *   whose options are pictures, the letter of the task's picture option that
 *   draws it, each a tiles scene of one tile of the row's shape, which a row
 *   of tiles but for dots needs. Where the statement tells that every card from
 *   the third on is the sum of the two before it, the givens hold `rule`,
 *   "two-before", and no other rule is tried: the row is a line of style row of
 *   4 to 10 number cards, the "?" and empty places anywhere, whole numbers from
 *   0 to 10 000, and `total` of the givens, 1 to 10 000, tells the sum of all
 *   the cards, or is left out where a card shows a number. Every such row is
 *   tried that holds the numbers told, for which two of them are enough: 4, "?",
 *   three empty places, 57 has 9 at the "?". Not proved, the ten smallest its
 *   candidates, where they leave it open; no answer where no row holds them.
 * - `missing-in-row`: what stands at a "?" that does not end a row, or at a
 *   "?" round a ring, answered as next-in-row is, by a told rule too.
 * - `at-place`: what stands at the place `place` of the givens, counted from
 *   the start, 1 to 10 000, past what the row draws: an empty place, a place
 *   after the row, or a "?" that ends the row standing for it; answered as
 *   next-in-row is. A tile's label that is a number names its place. It takes
 *   `times` of the givens, or `turns`, 2: the row of number cards is two rows
 *   in one, the odd places one and the even places the other, each told by its
 *   own cards — three for a steady step, four side by side in it for a growing
 *   step or for one that multiplies —: 3, 50, 7, 46, 11, 42 puts 31 at place
 *   15. turns is refused beside times, where one rule tells the whole row, and
 *   where the cards of one of the two tell none, as cards that are all the same
 *   do.
 * - `how-many-of`: how many places of the row hold the thing `of`, a number,
 *   once its empty places are filled by its part, or once it runs on to
 *   `length` of the givens, up to 10 000.
 * - `place-of`: the place, counted from the start, of the `nth` copy of the
 *   thing `of`, 2 to 5000, once the row runs on by its part, a number up to
 *   10 000; it reads a row of things or beads that is no ring, with no "?" and
 *   no empty place, which shows fewer than `nth` copies of the thing, so that
 *   the picture does not answer. Number cards are read as things here: a
 *   row that grows repeats no part, and has no answer.
 * - `place-of-number`: the place, counted from the start, at which the number
 *   `number` of the givens, 1 to 10 000, stands once a row of number cards runs
 *   on by its step, steady, growing or multiplying, or by `times` of the
 *   givens, a number up to 10 000. It reads a line of style row of number cards
 *   alone, so two cards at least with times; a row that shows the number, one
 *   with a "?" or an empty place, and one that repeats a part are refused; a
 *   row that steps over the number, or tells no step, has no answer.
 * - `first-past`: the first number of a growing row strictly above `past` of
 *   the givens, 1 to 10 000: with `tell` "place" its place, counted from the
 *   start, with "number" the number itself. With `of` "sum" it is the sum of
 *   all the numbers up to a place that must be above, and tell gives that
 *   place or that sum. It reads a line of style row of number cards alone, with
 *   empty places or without and no "?", by its steady, growing or multiplying
 *   step or by `times`. Refused: a card, or with of the sum of the cards, that
 *   is above past already; a row that shrinks, and one that repeats a part. No
 *   answer, with either tell, where the number or the sum would be above
 *   10 000, or where the row's step runs out before.
 * - `row-sum`: the sum of the numbers from the first place to the place `upto`
 *   of the givens, 1 to 1000, or from the place `from`, 1 or more and below
 *   upto, a number. It reads a line of style row of number cards alone, with
 *   empty places or without and no "?", and goes on by every rule of at-place,
 *   `times` and `turns` too. Refused where the row shows every number that is
 *   added; no answer where a number would be below 0 or the sum above 10 000.
 *   In the place of upto the givens may tell `until`, the last number written,
 *   0 to 10 000, so that the numbers are counted too: 11, 18, 25, 32 until 95
 *   make 689. It is refused beside upto or turns, in a row that no step, and no
 *   times, tells, and where the row does not come to it by place 1000, or
 *   stands at it twice.
 * - `signed-sum`: the value of the numbers of a row from its first place on,
 *   some added and some taken away, a number: `signs`, 2 to 4 of "+" and "-",
 *   the keyboard's minus, read again and again along the row, the first "+" and
 *   one "-" at least. 60, 57, 54, 51 with "+-" until 3 make 30. Its givens are
 *   one of `upto`, here 3 to 1000, and `until`, as row-sum has it;
 *   it takes `turns`, with upto alone. It reads a line of style row of number
 *   cards alone and goes on by every rule of row-sum. Refused: a "?", an empty
 *   place, and a row that shows every number that is counted. No answer where
 *   the value, counted from the left, falls below 0 at any place, where it ends
 *   above 10 000, or where a number would be below 0 or above 10 000.
 * - `long-value`: the value of a sum of products as the statement writes it, a
 *   number up to 1 000 000. It reads no scene, and refuses one. Its givens:
 *   `terms`, 1 to 12 products, each a list of 1 to 4 factors, whole numbers 1 to
 *   10 000; `signs`, a list of "+" and "-", one for each term, the first "+",
 *   which may be left out where all are "+". 37 × 64 + 37 × 37 - 37 is {"terms":
 *   [[37, 64], [37, 37], [37]], "signs": ["+", "+", "-"]} and makes 3700.
 *   Refused: one term of one factor. No answer where the value falls below 0 at
 *   any term, or a term or the whole is above 1 000 000.
 * - `member-from-sum`: the number at `place` of a row with a steady step, from
 *   `sum`, the sum of all its `count` numbers, and either `step`, by which each
 *   is more than the one before, or `known`, {place, number}, one other number
 *   of the row, which may then shrink too; a number. It reads no scene, and
 *   refuses one. Its givens: count, 3 to 100; sum, 1 to 10 000; place, 1 to
 *   count; step, 1 to 10 000; known.place, 1 to count, and known.number, 0 to
 *   10 000. Refused with both or neither of step and known, where known is at
 *   the place asked, and where it is the middle number, which the sum gives by
 *   itself. No answer where a number of the row would be no whole one or below
 *   0, or where all would be the same.
 * - `part-of-ring`: which labelled string can be read on the closed necklace
 *   that comes first, from any bead, either way round, a text: its label.
 * - `lands-on`: how many places of a row a jumper lands on, from the place
 *   its first jump starts at, on by the jump's step to the last place it
 *   reaches, a number; with `not`, how many places it never lands on. Its
 *   jumps, one or more, each go on from where the one before lands.
 *
 * Number cards are whole numbers from 0 to 10 000, and so is a number that
 * answers: past that a row has none.
 *
 * Four more questions read the statement alone, and refuse a scene: `by-rule`, a
 * row made by a told rule until it runs round, in ByRuleQuestion;
 * `row-from-sum`, the rows of whole numbers with one step that make a told sum,
 * in RowFromSumQuestion; `fraction-row`, what a row of fractions makes, in
 * FractionRowQuestion; and `missing-from-row`, what was left out of 1, 2, 3 … or
 * counted twice, in MissingFromRowQuestion.
 */
export type PatternQuestion =
  | {
      ask:
        | "next-in-row"
        | "missing-in-row"
        | "part-of-ring"
        | "place-of-number"
        | "member-from-sum"
        | "long-value";
    }
  | TextQuestion
  | { ask: "at-place"; turns?: 2 }
  | { ask: "row-sum"; turns?: 2 }
  | { ask: "signed-sum"; signs: string; turns?: 2 }
  | { ask: "first-past"; tell: "place" | "number"; of?: "sum" }
  | { ask: "how-many-of"; of: Thing }
  | { ask: "place-of"; of: Thing; nth: number }
  | { ask: "lands-on"; not?: boolean };

/**
 * What the statement tells besides the picture; which a question takes is in PatternQuestion:
 * at-place takes place and times; how-many-of length; place-of-number number and times; first-past
 * past and times; row-sum upto or until, from and times; signed-sum upto or until;
 * member-from-sum count, sum, place, and step or known; long-value terms and signs. next-in-row and
 * missing-in-row take TwoBeforeGivens, and each question of the statement alone its own type.
 */
export type PatternGivens =
  | RowGivens
  | TwoBeforeGivens
  | ByRuleGivens
  | RowFromSumGivens
  | FractionRowGivens
  | MissingFromRowGivens;

/** The givens of the questions that PatternQuestion lists by name; which takes what is in PatternGivens. */
export type RowGivens = {
  place?: number;
  length?: number;
  number?: number;
  times?: number;
  past?: number;
  upto?: number;
  until?: number;
  from?: number;
  count?: number;
  sum?: number;
  step?: number;
  known?: { place: number; number: number };
  terms?: number[][];
  signs?: ("+" | "-")[];
};

/** The questions of a row that the statement alone tells. */
type TextQuestion =
  ByRuleQuestion | RowFromSumQuestion | FractionRowQuestion | MissingFromRowQuestion;

export type PatternScene = LineScene | NecklaceScene | TilesScene;

const members = {
  "next-in-row": [],
  "missing-in-row": [],
  "at-place": ["turns"],
  "how-many-of": ["of"],
  "part-of-ring": [],
  "lands-on": ["not"],
  "place-of": ["of", "nth"],
  "place-of-number": [],
  "first-past": ["tell", "of"],
  "row-sum": ["turns"],
  "signed-sum": ["signs", "turns"],
  "member-from-sum": [],
  "long-value": [],
  "by-rule": ["want"],
  "row-from-sum": ["want", "which"],
  "fraction-row": [],
  "missing-from-row": ["want"],
} as const;
type Ask = keyof typeof members;

const takes: Record<Ask, readonly string[]> = {
  "next-in-row": twoBeforeTakes,
  "missing-in-row": twoBeforeTakes,
  "at-place": ["place", "times"],
  "how-many-of": ["length"],
  "part-of-ring": [],
  "lands-on": [],
  "place-of": [],
  "place-of-number": ["number", "times"],
  "first-past": ["past", "times"],
  "row-sum": ["upto", "until", "from", "times"],
  "signed-sum": ["upto", "until"],
  "member-from-sum": ["count", "sum", "place", "step", "known"],
  "long-value": ["terms", "signs"],
  "by-rule": byRuleTakes,
  "row-from-sum": rowFromSumTakes,
  "fraction-row": fractionRowTakes,
  "missing-from-row": missingFromRowTakes,
};

/** The longest part that repeats, which the search for rules tries up to. */
const longest = 4;
/** The longest part of a question that goes far along a row, tried where no shorter one tells it. */
const longestFar = 6;
/** The furthest place asked or found, and the longest row a count runs on to. */
const farthest = 10_000;
/** The most dots a row of tiles of dots grows to. */
const dotsMost = 20;
/** The most copies place-of seeks. */
const nthMost = 5000;
/**
 * The furthest place row-sum and signed-sum count up to, the nearest of signed-sum, and the fewest
 * and the most numbers of member-from-sum.
 */
const uptoMost = 1000;
const signedLeast = 3;
const countLeast = 3;
const countMost = 100;

// --- the row ---------------------------------------------------------------------------------

type Place = { cell?: Thing | Tile; ask: boolean; empty: boolean; path: string };
type Row = { places: Place[]; ring: boolean; shape?: TilesScene["shape"]; tiles?: Tile[] };

function thingPlace(t: Thing, path: string): Place {
  const ask = typeof t === "object" && "ask" in t;
  const empty = typeof t === "object" && "empty" in t;
  return { ...(ask || empty ? {} : { cell: t }), ask, empty, path };
}

/** rowOf reads a scene's places in order, or records why the scene is no row. */
function rowOf(scene: PatternScene, problems: Problems): Row | undefined {
  if (scene.kind === "line") {
    if (scene.style !== "row") {
      problems.push(
        `style: the pattern solver reads things in a row, style row, not ${scene.style}`,
      );
      return undefined;
    }
    if (scene.unseen !== undefined) {
      problems.push("unseen: a row whose middle is not shown hides its places");
      return undefined;
    }
    return { ring: false, places: scene.things!.map((t, i) => thingPlace(t, `things[${i}]`)) };
  }
  if (scene.kind === "necklace") {
    if (scene.necklaces.length !== 1) {
      problems.push(
        "necklaces: the pattern solver reads one string or necklace; part-of-ring reads a necklace and labelled strings",
      );
      return undefined;
    }
    const k = scene.necklaces[0]!;
    return {
      ring: k.open !== true && k.clasp !== true,
      places: k.beads.map((b, j) => thingPlace(b, `necklaces[0].beads[${j}]`)),
    };
  }
  if (scene.layout === "grid") {
    problems.push("layout: the pattern solver reads tiles in a row or round a ring, not a grid");
    return undefined;
  }
  return {
    ring: scene.layout === "ring",
    shape: scene.shape,
    tiles: scene.tiles,
    places: scene.tiles.map((t, i) => ({
      ...(t.ask || t.empty ? {} : { cell: t }),
      ask: t.ask === true,
      empty: t.empty === true,
      path: `tiles[${i}]`,
    })),
  };
}

/** cards tells whether a row holds number cards alone. */
const cards = (row: Row) =>
  row.shape === undefined &&
  row.places.every(
    (p) =>
      !p.cell ||
      (typeof p.cell === "object" && "card" in p.cell && wholeOf(p.cell.card) !== undefined),
  );

const onlyDots = (row: Row) =>
  row.shape !== undefined &&
  row.places.every((p) => {
    const t = p.cell as Tile | undefined;
    return !t || (t.dots !== undefined && !t.parts && !t.links && t.thing === undefined);
  });

// --- rules -----------------------------------------------------------------------------------

/**
 * A feature is what one rule reads of each place: undefined where the row
 * does not show it; numbers that may grow by a step, or a turn by steps
 * round a tile of mod sides. bends lets the step itself grow or multiply, far
 * lets a longer part repeat, times is the one rule the statement tells, and
 * turns reads two rows of numbers in one.
 */
type Feature = {
  values: (string | number | undefined)[];
  grows?: boolean;
  mod?: number;
  bends?: boolean;
  far?: boolean;
  times?: number | undefined;
  turns?: boolean;
};

const wrap = (x: number, m: number) => ((x % m) + m) % m;

/**
 * rules gives what each rule that agrees with a feature's shown values puts
 * at the targets: a part of up to longest values that repeats, fitting a ring
 * a whole number of times, whose places the shown values fill again, after
 * the first time, at least once and at least one fewer times than the part is
 * long; or, from three shown values, a steady step, of numbers along a row or
 * of turns round a tile; or a growing or multiplying step, of a feature that
 * bends. A part of more than longest values is tried for a far feature alone,
 * where no other rule tells the targets. What the task tells, times or turns,
 * is the only rule.
 */
function rules(f: Feature, n: number, ring: boolean, targets: number[]): (string | number)[][] {
  const out = new Map<string, (string | number)[]>();
  const add = (values: (string | number | undefined)[]) => {
    if (values.every((v) => v !== undefined)) out.set(JSON.stringify(values), values);
  };
  const known: Known = f.values.flatMap((v, i) => (v === undefined ? [] : [[i, v] as const]));
  if (f.times !== undefined || f.turns) {
    const told = f.turns ? turning(known) : multiplied(known, f.times!);
    if (told) add(targets.map((t) => told(t)));
    return [...out.values()];
  }
  const repeats = (from: number, to: number) => {
    for (let p = from; p <= to; p++) {
      const part = ring && n % p !== 0 ? undefined : partOf(known, p);
      if (part) add(targets.map((t) => part.get(t % p)));
    }
  };
  repeats(1, longest);
  if (f.mod !== undefined && known.length >= 3) {
    const [a, first] = known[0]! as readonly [number, number];
    for (let d = 1; d < f.mod; d++) {
      const at = (i: number) => wrap(first + (i - a) * d, f.mod!);
      if ((!ring || wrap(n * d, f.mod) === 0) && known.every(([i, v]) => at(i) === v))
        add(targets.map(at));
    }
  }
  const step: Step | undefined =
    f.grows && !ring ? (f.bends ? stepOf(known) : steady(known)) : undefined;
  if (step) add(targets.map((t) => step(t)));
  if (f.far && out.size === 0) repeats(longest + 1, longestFar);
  return [...out.values()];
}

// --- tiles -----------------------------------------------------------------------------------

/** formOf is a tile's pattern but for its colours, its turn and how many dots it has. */
function formOf(t: Tile): string {
  return JSON.stringify({
    parts: (t.parts ?? []).map((p) => [p.part, p.at ?? 0]),
    links: (t.links ?? []).map((l) => [l.from, l.to, l.straight === true]),
    dots: t.dots !== undefined,
    thing: t.thing === undefined ? null : thingKey(t.thing),
  });
}

/** coloursOf is a tile's colours: its fill, each part's, each line's and its dots'. */
function coloursOf(t: Tile): string {
  return JSON.stringify([
    t.fill ?? "white",
    ...(t.parts ?? []).map((p) => p.color),
    ...(t.links ?? []).map((l) => l.color),
    t.dots?.color ?? "black",
  ]);
}

/** tileOf puts a tile together from its form, colours, turn and dots; undefined if they do not fit. */
function tileOf(form: string, colours: string, turn: number, dots: number): Tile | undefined {
  const f = JSON.parse(form) as {
    parts: [string, number][];
    links: [string, string, boolean][];
    dots: boolean;
    thing: Thing | null;
  };
  const c = JSON.parse(colours) as ColorName[];
  if (c.length !== f.parts.length + f.links.length + 2) return undefined;
  if (f.dots && (dots < 1 || dots > 9)) return undefined;
  let k = 1;
  const tile: Tile = { fill: c[0]!, turn };
  if (f.parts.length > 0) tile.parts = f.parts.map(([part, at]) => ({ part, at, color: c[k++]! }));
  if (f.links.length > 0)
    tile.links = f.links.map(([from, to, straight]) => ({ from, to, straight, color: c[k++]! }));
  if (f.dots) tile.dots = { count: dots, color: c[k]! };
  if (f.thing !== null) tile.thing = f.thing;
  return tile;
}

/** dotsTurn is the turn of a tile's dots as they are drawn: some counts look the same turned. */
function dotsTurn(count: number, turn: number, shape: TilesScene["shape"]): number {
  if (shape === "hexagon") return count === 1 ? 0 : turn % 3;
  return [1, 4, 5, 8, 9].includes(count) ? 0 : turn % 2;
}

/**
 * drawnOf is a tile as the picture draws it: each part and line where the
 * turn puts it, so that two tiles that look the same are the same.
 */
function drawnOf(t: Tile, shape: TilesScene["shape"]): string {
  const sides = shape === "square" ? 4 : 6;
  const edges: readonly string[] = shape === "square" ? squareEdges : hexEdges;
  const turn = t.turn ?? 0;
  const turned = (k: number) => (k + turn) % sides;
  const parts = (t.parts ?? [])
    .map((p) => `${p.part} ${p.color} ${turned(p.at ?? 0)}`)
    .sort((a, b) => a.localeCompare(b));
  const links = (t.links ?? [])
    .map((l) => {
      const a = turned(edges.indexOf(l.from));
      const b = turned(edges.indexOf(l.to));
      const straight = l.straight === true || wrap(a - b, sides) === sides / 2;
      return `${Math.min(a, b)} ${Math.max(a, b)} ${l.color} ${straight}`;
    })
    .sort((a, b) => a.localeCompare(b));
  const dots = t.dots
    ? `${t.dots.count} ${t.dots.color ?? "black"} ${dotsTurn(t.dots.count, turn, shape)}`
    : "";
  const thing = t.thing === undefined ? "" : `${thingKey(t.thing)} ${turn}`;
  return JSON.stringify([t.fill ?? "white", parts, links, dots, thing]);
}

// --- the check -------------------------------------------------------------------------------

function givensOf(givens: unknown, ask: Ask, problems: Problems): Obj {
  if (givens === undefined) return {};
  if (!isObj(givens)) {
    problems.push("givens: must be an object");
    return {};
  }
  only(givens, takes[ask], "givens", problems, `the givens of ${ask}`);
  return givens;
}

/** checkPlaces reads the givens that more than one question of a drawn row takes. */
function checkPlaces(givens: Obj, problems: Problems): void {
  if (givens.place !== undefined) int(givens.place, "givens.place", problems, 1, farthest);
  if (givens.length !== undefined) int(givens.length, "givens.length", problems, 2, farthest);
  if (givens.times !== undefined)
    int(givens.times, "givens.times", problems, timesLeast, timesMost);
}

/** checkText checks a question that the statement alone tells; it gives false for any other. */
function checkText(
  { q, ask }: { q: Obj; ask: Ask },
  g: Obj,
  drawn: boolean,
  offered: Offered | undefined,
  problems: Problems,
): boolean {
  if (ask === "by-rule") checkByRule(q, g, drawn, problems);
  else if (ask === "row-from-sum") checkRowFromSum(q, g, drawn, problems);
  else if (ask === "missing-from-row") checkMissingFromRow(q, g, drawn, problems);
  else if (ask === "fraction-row") {
    checkFractionRow(g, drawn, problems);
    checkAmounts(offered, problems);
  } else return false;
  return true;
}

/** choiceKeys are what each picture option draws, in the terms a predicted tile is compared in. */
function choiceKeys(choices: readonly TilesScene[], row: Row): string[] {
  return choices.map((o) => drawnOf(o.tiles[0]!, row.shape!));
}

function checkChoices(row: Row, ask: Ask, offered: Offered | undefined, problems: Problems): void {
  const pictures = (offered?.choices ?? []).length > 0;
  if (pictures && row.shape === undefined) {
    problems.push(
      `choices: a row of ${cards(row) ? "numbers" : "things"} is answered by its ${cards(row) ? "number" : "thing"}, and its options are no pictures`,
    );
    return;
  }
  if (row.shape === undefined || ask === "how-many-of" || ask === "place-of") return;
  if (!pictures && onlyDots(row)) return;
  const before = problems.length;
  const choices = choicesOf<TilesScene>(
    offered,
    ask,
    "tiles",
    (o, path) => {
      if (o.shape !== row.shape || o.tiles.length !== 1)
        problems.push(`${path}: an option for a row of tiles is one ${row.shape} tile`);
      else if (o.tiles[0]!.ask || o.tiles[0]!.empty)
        problems.push(`${path}: an option shows a tile, not a "?" or an empty place`);
    },
    problems,
  );
  if (problems.length > before) return;
  const keys = choiceKeys(choices, row);
  keys.forEach((key, j) => {
    const i = keys.indexOf(key);
    if (i < j) problems.push(`choices[${j}]: draws what choices[${i}] draws`);
  });
}

function checkRow(row: Row, ask: Ask, q: Obj, g: Obj, problems: Problems): void {
  const asks = row.places.flatMap((p, i) => (p.ask ? [i] : []));
  const empties = row.places.flatMap((p, i) => (p.empty ? [i] : []));
  const last = row.places.length - 1;
  const at = (i: number) => row.places[i]!.path;
  if (ask === "next-in-row" || ask === "missing-in-row") {
    if (asks.length !== 1)
      problems.push(
        `question.ask: ${ask} asks of one place, a "?", and the row has ${asks.length}`,
      );
    if (empties.length > 0)
      problems.push(`${at(empties[0]!)}: ${ask} reads a whole row; leave out the empty places`);
    if (ask === "next-in-row" && row.ring)
      problems.push("question.ask: a ring has no last place; ask missing-in-row");
    else if (ask === "next-in-row" && asks.length === 1 && asks[0] !== last)
      problems.push('question.ask: the "?" does not end the row; ask missing-in-row');
    if (ask === "missing-in-row" && !row.ring && asks.length === 1 && asks[0] === last)
      problems.push('question.ask: the "?" ends the row; ask next-in-row');
  }
  if (ask === "at-place") {
    if (row.ring)
      problems.push("question.ask: at-place counts from the start of a row; a ring has none");
    if (asks.length > 1)
      problems.push('question.ask: at-place asks of one place; one "?" at most stands for it');
    else if (asks.length === 1 && asks[0] !== last)
      problems.push(`${at(asks[0]!)}: the "?" stands for the place asked, so it ends the row`);
    const place = g.place as number | undefined;
    if (place === undefined)
      problems.push("givens.place: the statement tells the place asked, counted from the start");
    else if (
      asks.length === 0 ? place - 1 <= last && !row.places[place - 1]!.empty : place - 1 < last
    )
      problems.push(`givens.place: the row draws place ${place}, so the picture answers`);
    if (row.shape !== undefined && place !== undefined)
      (row.tiles ?? []).forEach((t, i) => {
        // A label of more digits than any place here has names something else.
        const digits = Math.max(2, String(place).length);
        const label = t.label ?? "";
        const named = label.length <= digits ? (wholeOf(label) ?? 0) : 0;
        const stands = t.ask ? place : i + 1;
        if (named > 0 && named !== stands)
          problems.push(
            `${at(i)}.label: names place ${named}, and the tile stands for place ${stands}`,
          );
      });
  }
  if (ask === "place-of") {
    if (row.shape !== undefined)
      problems.push("question.ask: place-of finds a thing of a row of things or beads");
    if (row.ring)
      problems.push("question.ask: place-of counts from the start of a row; a ring has none");
    const odd = row.places.findIndex((p) => p.ask || p.empty);
    if (odd >= 0)
      problems.push(
        `${at(odd)}: place-of reads a whole row; leave out the "?" and the empty places`,
      );
    const of = q.of as Thing;
    const shown = row.places.filter((p) => p.cell !== undefined && sameThing(p.cell as Thing, of));
    if (shown.length === 0)
      problems.push(`question.of: no place of the row holds ${wordOf(of, 2)}`);
    else if (shown.length >= (q.nth as number))
      problems.push(
        `question.nth: the row shows ${shown.length} of ${wordOf(of, 2)}, so the picture answers`,
      );
  }
  if (ask === "how-many-of") {
    if (row.shape !== undefined)
      problems.push("question.ask: how-many-of counts things of a row of things or beads");
    if (asks.length > 0)
      problems.push(
        `${at(asks[0]!)}: how-many-of fills a row's empty places; a "?" asks of one, as at-place does`,
      );
    const length = g.length as number | undefined;
    if (row.ring && length !== undefined)
      problems.push("givens.length: a ring has as many places as it draws");
    else if (length !== undefined && length < row.places.length)
      problems.push(`givens.length: the row draws ${row.places.length} places already`);
    if (empties.length === 0 && (length ?? row.places.length) === row.places.length)
      problems.push(
        "question.ask: the row draws every place, so how-many-of has none to fill; draw empty places or give the length",
      );
    const of = q.of as Thing;
    if (!row.places.some((p) => p.cell !== undefined && sameThing(p.cell as Thing, of)))
      problems.push(`question.of: no place of the row holds ${wordOf(of, 2)}`);
  }
}

/** checkTimes refuses the times the statement tells where a card does not fit it. */
function checkTimes(row: Row, times: number, problems: Problems): void {
  const known = numbersOf(row);
  const first = known[0];
  if (!first) {
    problems.push("givens.times: a row that multiplies needs a card to start from");
    return;
  }
  const [a, v] = first;
  if (v === 0) {
    problems.push(`givens.times: ${row.places[a]!.path} shows 0, and 0 times ${times} stays 0`);
    return;
  }
  const odd = known.find((k) => !multiplied([first, k], times));
  if (odd)
    problems.push(
      `givens.times: ${row.places[odd[0]]!.path} shows ${odd[1]}, and ${v} at place ${a + 1}, ${times} times each place, gives ${v * times ** (odd[0] - a)} there`,
    );
}

/** checkTurns refuses two rows in one where one rule tells the whole row, or none tells one of the two. */
function checkTurns(row: Row, g: Obj, problems: Problems): void {
  if (g.times !== undefined) {
    problems.push(
      "question.turns: givens.times tells one rule for the whole row; leave one of the two out",
    );
    return;
  }
  const known = numbersOf(row);
  if (stepOf(known) || repeated(known) !== undefined) {
    problems.push("question.turns: one rule tells the whole row; leave turns out");
    return;
  }
  halvesOf(known).forEach((half, r) => {
    if (!stepOf(half))
      problems.push(
        `question.turns: the cards at the ${r === 0 ? "odd" : "even"} places tell no rule; show three for a steady step, four side by side among them for a growing one or for one that multiplies`,
      );
  });
}

/** checkRule reads what a task tells of the rule of a row of number cards: times, or turns. */
function checkRule(row: Row, q: Obj, g: Obj, problems: Problems): void {
  if (g.times === undefined && q.turns === undefined) return;
  const path = g.times === undefined ? "question.turns" : "givens.times";
  if (row.ring || !cards(row)) problems.push(`${path}: tells the rule of a row of number cards`);
  else if (q.turns !== undefined) checkTurns(row, g, problems);
  else checkTimes(row, g.times as number, problems);
}

/** repeated is the length of the shortest part that repeats through the shown numbers, if one does. */
function repeated(known: Known): number | undefined {
  return Array.from({ length: longestFar }, (_, k) => k + 1).find((p) => partOf(known, p));
}

/** numberRow reads a row for first-past and row-sum: number cards and empty places, no "?". */
function numberRow(scene: PatternScene, ask: Ask, problems: Problems): Row | undefined {
  if (scene.kind !== "line") {
    problems.push(`scene.kind: ${ask} reads a row of number cards, a line of style row`);
    return undefined;
  }
  const row = rowOf(scene, problems);
  if (!row) return undefined;
  const asked = row.places.find((p) => p.ask);
  if (asked) {
    problems.push(`${asked.path}: ${ask} asks of no one place; leave out the "?"`);
    return undefined;
  }
  if (!cards(row) || numbersOf(row).length === 0) {
    problems.push(`things: ${ask} reads number cards`);
    return undefined;
  }
  return row;
}

/** checkPast reads a row for first-past: it grows, and what it shows is not above the bound yet. */
function checkPast(scene: PatternScene, q: Obj, g: Obj, problems: Problems): void {
  const row = numberRow(scene, "first-past", problems);
  if (!row) return;
  const before = problems.length;
  checkRule(row, q, g, problems);
  if (problems.length > before) return;
  const known = numbersOf(row);
  const past = g.past as number;
  const part = repeated(known);
  if (part !== undefined) {
    problems.push(
      `things: the row repeats a part of ${part}, and first-past reads a row that grows`,
    );
    return;
  }
  if (
    known.at(-1)![1] < known[0]![1] &&
    known.every(([, v], k) => k === 0 || v <= known[k - 1]![1])
  ) {
    problems.push("things: the row shrinks, and first-past reads a row that grows");
    return;
  }
  if (q.of === "sum") {
    const sum = known.reduce((all, [, v]) => all + v, 0);
    if (sum > past) problems.push(`givens.past: the cards add up to ${sum}, above ${past} already`);
    return;
  }
  const over = known.find(([, v]) => v > past);
  if (over)
    problems.push(
      `givens.past: ${row.places[over[0]]!.path} shows ${over[1]}, above ${past}, so the picture answers`,
    );
}

/**
 * placesOf gives the places from 1, up to the furthest of a sum, at which a row of number cards
 * holds a number: those that show it, and those past them by the step, or the times told; undefined
 * where neither tells the row.
 */
function placesOf(row: Row, number: number, times: number | undefined): number[] | undefined {
  const known = numbersOf(row);
  const at = stepOf(known, times);
  if (!at) return undefined;
  const shown = new Map<number, string | number>(known);
  return Array.from({ length: uptoMost }, (_, i) => i + 1).filter(
    (place) => (shown.get(place - 1) ?? at(place - 1)) === number,
  );
}

/** checkEnd reads upto, or until, the last number of a sum, and gives its place, where one is told. */
function checkEnd(ask: Ask, q: Obj, g: Obj, problems: Problems): void {
  if (g.until === undefined || g.upto !== undefined) {
    int(g.upto, "givens.upto", problems, ask === "signed-sum" ? signedLeast : 1, uptoMost);
    if (g.until !== undefined)
      problems.push("givens.until: givens.upto tells the last place; leave one of the two out");
    return;
  }
  int(g.until, "givens.until", problems, 0, largestNumber);
  if (q.turns !== undefined)
    problems.push("givens.until: with turns the statement tells the last place, givens.upto");
}

/** checkSum reads a row for row-sum and signed-sum: at least one number that is counted is not shown. */
function checkSum(scene: PatternScene, ask: Ask, q: Obj, g: Obj, problems: Problems): void {
  const row = numberRow(scene, ask, problems);
  if (!row) return;
  const before = problems.length;
  const empty = row.places.find((p) => p.empty);
  if (ask === "signed-sum" && empty)
    problems.push(`${empty.path}: signed-sum reads a whole row; leave out the empty places`);
  checkRule(row, q, g, problems);
  if (problems.length > before) return;
  let upto = g.upto as number;
  const from = (g.from as number | undefined) ?? 1;
  if (g.until !== undefined) {
    const places = placesOf(row, g.until as number, g.times as number | undefined);
    if (places?.length !== 1) {
      const why = places
        ? places.length === 0
          ? `the row does not come to ${g.until} by place ${uptoMost}`
          : `the row holds ${g.until} at places ${places.join(" and ")}`
        : "the row shows no step, which counts its numbers; give upto";
      problems.push(`givens.until: ${why}`);
      return;
    }
    upto = places[0]!;
    if (from >= upto) {
      problems.push(`givens.from: must be below place ${upto}, where the row holds ${g.until}`);
      return;
    }
  }
  if (upto <= row.places.length && !row.places.slice(from - 1, upto).some((p) => p.empty))
    problems.push(
      `givens.${g.until === undefined ? "upto" : "until"}: the row shows every number from place ${from} to place ${upto}, so the picture answers`,
    );
}

/** checkFromSum reads the givens of member-from-sum, which has no scene. */
function checkFromSum(g: Obj, scene: PatternScene | undefined, problems: Problems): void {
  if (scene) problems.push("scene: member-from-sum reads no scene; the statement tells the row");
  const before = problems.length;
  const count = int(g.count, "givens.count", problems, countLeast, countMost);
  int(g.sum, "givens.sum", problems, 1, largestNumber);
  if (problems.length > before) return;
  int(g.place, "givens.place", problems, 1, count);
  if ((g.step === undefined) === (g.known === undefined)) {
    problems.push(
      "givens: member-from-sum takes either step or known, {place, number}, one of the two",
    );
    return;
  }
  if (g.step !== undefined) {
    int(g.step, "givens.step", problems, 1, largestNumber);
    return;
  }
  if (!isObj(g.known)) {
    problems.push('givens.known: must be an object, as {"place": 2, "number": 20}');
    return;
  }
  const { known } = g;
  only(known, ["place", "number"], "givens.known", problems, "a known number of a row");
  int(known.place, "givens.known.place", problems, 1, count);
  int(known.number, "givens.known.number", problems, 0, largestNumber);
  if (known.place === g.place)
    problems.push("givens.known.place: the statement tells the number at the place asked");
  if (known.place === (count + 1) / 2)
    problems.push(
      "givens.known.place: the middle number follows from the sum alone, so no step is told",
    );
}

/** checkNumber reads a row for place-of-number: number cards alone, none of them the number sought. */
function checkNumber(scene: PatternScene, g: Obj, problems: Problems): void {
  if (scene.kind !== "line") {
    problems.push("scene.kind: place-of-number reads a row of number cards, a line of style row");
    return;
  }
  const row = rowOf(scene, problems);
  if (!row) return;
  const odd = row.places.findIndex((p) => p.ask || p.empty);
  if (odd >= 0) {
    problems.push(
      `${row.places[odd]!.path}: place-of-number reads a whole row; leave out the "?" and the empty places`,
    );
    return;
  }
  if (!cards(row)) {
    problems.push("things: place-of-number reads number cards");
    return;
  }
  const known = numbersOf(row);
  const shown = known.find(([, v]) => v === g.number);
  if (shown)
    problems.push(
      `givens.number: the row shows ${g.number} at place ${shown[0] + 1}, so the picture answers`,
    );
  const part = repeated(known);
  if (part !== undefined)
    problems.push(`things: the row repeats a part of ${part}, and place-of-number reads a step`);
  else checkRule(row, {}, g, problems);
}

/** numbersOf are the numbers a row of number cards shows, each with its place from 0. */
const numbersOf = (row: Row) =>
  row.places.flatMap((p, i) =>
    p.cell ? [[i, Number((p.cell as { card: string }).card)] as const] : [],
  );

function checkRing(scene: PatternScene, problems: Problems): void {
  if (scene.kind !== "necklace") {
    problems.push("scene.kind: part-of-ring reads a necklace and the labelled strings after it");
    return;
  }
  const [ring, ...strings] = scene.necklaces;
  if (ring!.open)
    problems.push("necklaces[0].open: part-of-ring reads strings on a closed necklace, the first");
  if (ring!.clasp)
    problems.push(
      "necklaces[0].clasp: a clasp breaks the necklace; part-of-ring reads one that goes round",
    );
  if (strings.length < 2)
    problems.push("necklaces: part-of-ring needs a necklace and two strings or more");
  const labels = strings.map((s) => s.label);
  strings.forEach((s, i) => {
    const path = `necklaces[${i + 1}]`;
    if (!s.open) problems.push(`${path}.open: an option of part-of-ring is a string laid open`);
    if (s.label === undefined) problems.push(`${path}.label: an option is named by its label`);
    else if (labels.indexOf(s.label) < i)
      problems.push(`${path}.label: another string is labelled ${s.label} too`);
    if (s.beads.length > ring!.beads.length)
      problems.push(
        `${path}.beads: ${s.beads.length} beads, more than the necklace's ${ring!.beads.length}`,
      );
  });
  scene.necklaces.forEach((k, i) => {
    const j = k.beads.findIndex((b) => typeof b === "object" && ("ask" in b || "empty" in b));
    if (j >= 0)
      problems.push(
        `necklaces[${i}].beads[${j}]: part-of-ring reads every bead; a "?" or an empty place has none`,
      );
  });
}

function checkLands(scene: PatternScene, problems: Problems): void {
  if (scene.kind !== "line" || scene.style !== "row") {
    problems.push(
      "scene.kind: lands-on reads a row of things that a jumper jumps along, a line of style row",
    );
    return;
  }
  if (scene.unseen !== undefined) {
    problems.push("unseen: a row whose middle is not shown hides its places");
    return;
  }
  const jumps = scene.jumps ?? [];
  if (jumps.length === 0) problems.push("jumps: lands-on goes on from the first jump; draw it");
  const step = jumps[0] ? jumps[0].to - jumps[0].from : 0;
  jumps.forEach((j, k) => {
    if (k > 0 && (j.from !== jumps[k - 1]!.to || j.to - j.from !== step))
      problems.push(
        `jumps[${k}]: each jump goes on from where the one before lands, by the same step`,
      );
  });
}

function check(
  question: unknown,
  givens: unknown,
  scene: PatternScene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  const g = givensOf(givens, ask, problems);
  if (checkText(read, g, scene !== undefined, offered, problems)) return problems;
  checkPlaces(g, problems);
  if (ask === "how-many-of" || ask === "place-of") {
    if (q.of === undefined)
      problems.push(
        `question.of: must be the thing ${ask === "place-of" ? "sought" : "counted"}, as {"ball": "blue"}`,
      );
    else checkThing(q.of, "question.of", problems);
  }
  if (ask === "place-of-number") int(g.number, "givens.number", problems, 1, largestNumber);
  if (ask === "place-of") int(q.nth, "question.nth", problems, 2, nthMost);
  if (ask === "lands-on") flagOf(q.not, "question.not", problems);
  if (q.turns !== undefined && q.turns !== 2)
    problems.push("question.turns: must be 2, for two rows in one, or left out");
  if (ask === "first-past") {
    oneOf(q.tell, ["place", "number"], "question.tell", problems);
    if (q.of !== undefined && q.of !== "sum")
      problems.push('question.of: must be "sum", or left out for the numbers themselves');
    int(g.past, "givens.past", problems, 1, largestNumber);
  }
  if (ask === "row-sum" || ask === "signed-sum") {
    checkEnd(ask, q, g, problems);
    const from = g.from === undefined ? 0 : int(g.from, "givens.from", problems, 1, uptoMost);
    if (g.from !== undefined && g.upto !== undefined && from >= (g.upto as number))
      problems.push("givens.from: must be below givens.upto");
    if (
      ask === "signed-sum" &&
      !(typeof q.signs === "string" && /^\+[+-]{1,3}$/.test(q.signs) && q.signs.includes("-"))
    )
      problems.push(
        'question.signs: must be 2 to 4 of "+" and "-", the first "+", with one "-" at least, as "+-"',
      );
  }
  if (ask === "long-value") {
    checkValue(g, scene !== undefined, problems);
    return problems;
  }
  if (ask === "member-from-sum") {
    checkFromSum(g, scene, problems);
    return problems;
  }
  if (!scene) {
    sceneless(ask, "a row: a line of style row, a necklace or tiles", problems);
    return problems;
  }
  if (problems.length > 0) return problems;
  if ((ask === "next-in-row" || ask === "missing-in-row") && Object.keys(g).length > 0) {
    checkTwoBefore(ask, g, scene, problems);
    return problems;
  }
  if (ask === "part-of-ring") checkRing(scene, problems);
  else if (ask === "lands-on") checkLands(scene, problems);
  else if (ask === "place-of-number") checkNumber(scene, g, problems);
  else if (ask === "first-past") checkPast(scene, q, g, problems);
  else if (ask === "row-sum" || ask === "signed-sum") checkSum(scene, ask, q, g, problems);
  else {
    const row = rowOf(scene, problems);
    if (row) {
      checkRow(row, ask, q, g, problems);
      checkRule(row, q, g, problems);
      checkChoices(row, ask, offered, problems);
    }
  }
  return problems;
}

// --- the solve -------------------------------------------------------------------------------

type Mode = "thing" | "number" | "dots" | "tile";

/** featuresOf are the features each place of a row is read by, in the mode the answer takes. */
function featuresOf(
  cells: (Thing | Tile | undefined)[],
  mode: Mode,
  row: Row,
  { ask, turns, times }: { ask: Ask; turns?: number | undefined; times?: number | undefined },
): Feature[] {
  const bends = ask === "at-place" || ask === "row-sum" || ask === "signed-sum";
  const far = bends || ask === "how-many-of" || ask === "place-of";
  const of = <T>(f: (c: never) => T) =>
    cells.map((c) => (c === undefined ? undefined : f(c as never)));
  if (mode === "thing") return [{ values: of((t: Thing) => thingKey(t)), far }];
  if (mode === "number")
    return [
      {
        values: of((t: { card: string }) => Number(t.card)),
        grows: true,
        bends,
        far,
        times,
        turns: turns !== undefined,
      },
    ];
  const dots: Feature = { values: of((t: Tile) => t.dots?.count ?? 0), grows: true, far };
  if (mode === "dots") return [dots];
  return [
    { values: of(formOf), far },
    { values: of(coloursOf), far },
    { values: of((t: Tile) => t.turn ?? 0), mod: row.shape === "square" ? 4 : 6, far },
    dots,
  ];
}

function product<T>(lists: T[][]): T[][] {
  return lists.reduce<T[][]>((acc, list) => acc.flatMap((a) => list.map((x) => [...a, x])), [[]]);
}

type Told = { values: Value[]; none: boolean };

function tell(found: (Value | undefined)[]): Told {
  const values: Value[] = [];
  for (const v of found) if (v && !values.some((o) => sameValue(o, v))) values.push(v);
  return { values, none: found.some((v) => v === undefined) };
}

function solveRow(
  scene: PatternScene,
  question: Exclude<PatternQuestion, TextQuestion>,
  g: RowGivens,
  choices: readonly TilesScene[],
): Proof {
  const row = rowOf(scene, [])!;
  const reads = row.places.map((p) => p.path);
  const askAt = row.places.findIndex((p) => p.ask);
  // A "?" that ends a row for at-place stands for the place asked, not for its own place.
  const shown = question.ask === "at-place" && askAt >= 0 ? row.places.slice(0, -1) : row.places;
  const length =
    question.ask === "how-many-of"
      ? (g.length ?? shown.length)
      : Math.max(shown.length, g.place ?? 0);
  const cells = Array.from({ length }, (_, i) => shown[i]?.cell);
  const targets =
    question.ask === "how-many-of"
      ? cells.flatMap((c, i) => (c === undefined ? [i] : []))
      : question.ask === "at-place"
        ? [g.place! - 1]
        : [askAt];
  const mode: Mode =
    question.ask === "how-many-of"
      ? "thing"
      : row.shape === undefined
        ? cards(row)
          ? "number"
          : "thing"
        : choices.length > 0
          ? "tile"
          : "dots";
  const far = question.ask === "at-place" || question.ask === "how-many-of";
  const most = mode === "dots" ? dotsMost : largestNumber;
  const turns = question.ask === "at-place" ? question.turns : undefined;
  const features = featuresOf(cells, mode, row, { ask: question.ask, turns, times: g.times });
  const found = features.map((f) => rules(f, length, row.ring, targets));
  if (found.some((f) => f.length === 0))
    return unsolved(
      `the row shows no part of up to ${far ? longestFar : longest} that repeats, nor a ${far && mode === "number" ? "steady, growing or multiplying" : "steady"} step, that tells it`,
      reads,
    );
  const keys = choices.length > 0 ? choiceKeys(choices, row) : [];
  const letterOf = (key: string): Value | undefined => {
    const i = keys.indexOf(key);
    return i < 0 ? undefined : { letter: letters[i]! };
  };
  const answers = product(found).map((vs): Value | undefined => {
    if (question.ask === "how-many-of") {
      const of = thingKey(question.of);
      const filled = [...features[0]!.values];
      targets.forEach((t, i) => {
        filled[t] = vs[0]![i];
      });
      return { number: filled.filter((v) => v === of).length };
    }
    const at = vs.map((v) => v[0]!);
    if (mode === "number" || mode === "dots") {
      const n = at[0] as number;
      return n >= 0 && n <= most ? { number: n } : undefined;
    }
    if (mode === "thing") return { thing: JSON.parse(at[0] as string) as Thing };
    const tile = tileOf(at[0] as string, at[1] as string, at[2] as number, at[3] as number);
    return tile ? letterOf(drawnOf(tile, row.shape!)) : undefined;
  });
  const told = tell(answers);
  if (told.values.length === 1 && !told.none) return solved(told.values[0]!, reads);
  // Each rule is shown once more than its length, so two rules that fit the same places rarely put
  // different things at the place asked; where they do, the candidates let "it cannot be told" match.
  const many = told.values.length > 1;
  const why = many
    ? "the row goes on in more than one way"
    : choices.length > 0
      ? "no picture option draws what the row puts there"
      : `the row would run past ${most} or below none`;
  return unsolved(why, reads, many ? told.values : []);
}

/**
 * solvePlace runs the row on to the furthest place by each part that repeats and agrees with it,
 * and finds where the nth copy of the thing stands in each.
 */
function solvePlace(scene: PatternScene, question: { of: Thing; nth: number }): Proof {
  const row = rowOf(scene, [])!;
  const reads = row.places.map((p) => p.path);
  const cells = Array.from({ length: farthest }, (_, i) => row.places[i]?.cell);
  const targets = cells.map((_, i) => i);
  const of = thingKey(question.of);
  const runs = rules(
    featuresOf(cells, "thing", row, { ask: "place-of" })[0]!,
    farthest,
    false,
    targets,
  );
  if (runs.length === 0)
    return unsolved(
      `the row shows no part of up to ${longestFar} that repeats, which tells it`,
      reads,
    );
  const places = runs.map((values) => {
    let seen = 0;
    const at = values.findIndex((v) => v === of && ++seen === question.nth);
    return at < 0 ? undefined : at + 1;
  });
  const found = tell(
    places.map((p): Value | undefined => (p === undefined ? undefined : { number: p })),
  );
  if (found.values.length === 1 && !found.none) return solved(found.values[0]!, reads);
  if (found.values.length > 1)
    return unsolved("the row goes on in more than one way", reads, found.values);
  return unsolved(
    `copy ${question.nth} of ${wordOf(question.of, 2)} stands past place ${farthest}`,
    reads,
  );
}

const noStep = "the row shows no steady, growing or multiplying step, which tells it";

/** solveNumber runs a row of number cards on by its step and finds the place of a number. */
function solveNumber(scene: PatternScene, g: RowGivens): Proof {
  const row = rowOf(scene, [])!;
  const reads = row.places.map((p) => p.path);
  const known = numbersOf(row);
  const at = stepOf(known, g.times);
  if (!at) return unsolved(noStep, reads);
  const places = Array.from({ length: farthest - known.length }, (_, k) => known.length + k)
    .filter((i) => at(i) === g.number)
    .map((i): Value => ({ number: i + 1 }));
  if (places.length === 1) return solved(places[0]!, reads);
  if (places.length > 1)
    return unsolved(`${g.number} stands at more than one place`, reads, places);
  return unsolved(`the row does not come to ${g.number} by place ${farthest}`, reads);
}

/** solvePast runs a row that grows on to its first number, or its first sum, above the bound. */
function solvePast(
  scene: PatternScene,
  question: { tell: "place" | "number"; of?: "sum" },
  g: RowGivens,
): Proof {
  const row = rowOf(scene, [])!;
  const reads = row.places.map((p) => p.path);
  const known = numbersOf(row);
  const at = stepOf(known, g.times);
  if (!at) return unsolved(noStep, reads);
  const shown = new Map(known);
  const what = question.of === "sum" ? "sum" : "number";
  let sum = 0;
  for (let i = 0; i < farthest; i++) {
    const v = shown.get(i) ?? at(i);
    if (v === undefined || v < 0)
      return unsolved(
        `the row puts no number at place ${i + 1}, before one is above ${g.past}`,
        reads,
      );
    sum += v;
    const held = question.of === "sum" ? sum : v;
    if (held > largestNumber)
      return unsolved(`the first ${what} above ${g.past} is above ${largestNumber}`, reads);
    if (held > g.past!) return solved({ number: question.tell === "place" ? i + 1 : held }, reads);
  }
  return unsolved(`no ${what} up to place ${farthest} is above ${g.past}`, reads);
}

/** signedValue adds numbers up from the left, by their signs; undefined where the value falls below 0. */
function signedValue(numbers: readonly number[], signs: string): number | undefined {
  let value = 0;
  for (const [i, v] of numbers.entries()) {
    value += signs[i % signs.length] === "-" ? -v : v;
    if (value < 0) return undefined;
  }
  return value;
}

/**
 * solveSum adds up a row's numbers from one place to another, or adds and takes them away by the
 * signs of signed-sum, by each rule that tells them.
 */
function solveSum(
  scene: PatternScene,
  question: { ask: "row-sum" | "signed-sum"; turns?: 2; signs?: string },
  g: RowGivens,
): Proof {
  const row = rowOf(scene, [])!;
  const reads = row.places.map((p) => p.path);
  const upto = g.upto ?? placesOf(row, g.until!, g.times)![0]!;
  const length = Math.max(row.places.length, upto);
  const cells = Array.from({ length }, (_, i) => row.places[i]?.cell);
  const added = Array.from({ length: upto }, (_, i) => i).slice((g.from ?? 1) - 1);
  const targets = added.filter((i) => cells[i] === undefined);
  const told = { ask: question.ask, turns: question.turns, times: g.times } as const;
  const [feature] = featuresOf(cells, "number", row, told);
  const runs = rules(feature!, length, false, targets) as number[][];
  if (runs.length === 0)
    return unsolved(
      "the row shows no part that repeats, nor a step, that tells every number",
      reads,
    );
  const found = tell(
    runs.map((values): Value | undefined => {
      if (values.some((v) => v < 0 || v > largestNumber)) return undefined;
      const filled = new Map([
        ...numbersOf(row),
        ...targets.map((t, i): [number, number] => [t, values[i]!]),
      ]);
      const number = signedValue(
        added.map((i) => filled.get(i)!),
        question.signs ?? "+",
      );
      return number === undefined || number > largestNumber ? undefined : { number };
    }),
  );
  if (found.values.length === 1 && !found.none) return solved(found.values[0]!, reads);
  if (found.values.length > 1)
    return unsolved("the row goes on in more than one way", reads, found.values);
  if (question.ask === "signed-sum")
    return unsolved(`the value or a number would run past ${largestNumber}, or below none`, reads);
  return unsolved(`the sum would run past ${largestNumber}, or the row below none`, reads);
}

/**
 * solveFromSum finds a number of a steady row from the sum of all. The sum is the count times the
 * mean of the first and the last, so with a step it gives the first number, and with one number
 * known it gives the step.
 */
function solveFromSum(g: RowGivens): Proof {
  const n = g.count!;
  const sum = g.sum!;
  const known = g.known;
  // Twice the way from the known number to the middle, in steps: never 0, as check has it.
  const step = known ? (2 * (sum - n * known.number)) / (n * (n + 1 - 2 * known.place)) : g.step!;
  if (step === 0) return unsolved("every number of the row would be the same", []);
  const first = (2 * sum - n * (n - 1) * step) / (2 * n);
  if (!Number.isInteger(step) || !Number.isInteger(first))
    return unsolved("a number of the row would be no whole one", []);
  if (Math.min(first, first + step * (n - 1)) < 0)
    return unsolved("a number of the row would be below 0", []);
  return solved({ number: first + step * (g.place! - 1) }, []);
}

function solveRing(scene: NecklaceScene): Proof {
  const [ring, ...strings] = scene.necklaces;
  const beads = ring!.beads;
  const n = beads.length;
  const reads = [
    ...beads.map((_, j) => `necklaces[0].beads[${j}]`),
    ...strings.flatMap((s, i) => [
      ...s.beads.map((_, j) => `necklaces[${i + 1}].beads[${j}]`),
      `necklaces[${i + 1}].label`,
    ]),
  ];
  const fits = (s: Thing[]) =>
    beads.some((_, start) =>
      [1, -1].some((way) => s.every((b, j) => sameThing(beads[wrap(start + way * j, n)]!, b))),
    );
  const yes = strings.filter((s) => fits(s.beads)).map((s): Value => ({ text: s.label! }));
  if (yes.length === 1) return solved(yes[0]!, reads);
  if (yes.length === 0) return unsolved("no string can be read round the necklace", reads);
  return unsolved("more than one string can be read round the necklace", reads, yes);
}

function solveLands(scene: LineScene, question: { not?: boolean }): Proof {
  const n = scene.things!.length;
  const jumps = scene.jumps!;
  const reads = [
    ...scene.things!.map((_, i) => `things[${i}]`),
    ...(scene.labels?.some((l) => l !== "") ? ["labels"] : []),
    ...jumps.map((_, k) => `jumps[${k}]`),
  ];
  const step = jumps[0]!.to - jumps[0]!.from;
  let landed = 0;
  for (let at = jumps[0]!.from; at >= 1 && at <= n; at += step) landed++;
  return solved({ number: question.not ? n - landed : landed }, reads);
}

function solve(
  scene: PatternScene | undefined,
  question: PatternQuestion,
  told?: PatternGivens,
  offered?: Offered,
): Proof {
  if (question.ask === "by-rule") return solveByRule(question, told as ByRuleGivens);
  if (question.ask === "row-from-sum") return solveRowFromSum(question, told as RowFromSumGivens);
  if (question.ask === "fraction-row") return solveFractionRow(told as FractionRowGivens);
  if (question.ask === "missing-from-row")
    return solveMissingFromRow(question, told as MissingFromRowGivens);
  const givens = told as RowGivens | undefined;
  if (question.ask === "member-from-sum") return solveFromSum(givens ?? {});
  if (question.ask === "long-value") return solveValue(givens ?? {});
  if (!scene) return noScene;
  if (told && "rule" in told) return solveTwoBefore(scene as LineScene, told as TwoBeforeGivens);
  if (question.ask === "part-of-ring") return solveRing(scene as NecklaceScene);
  if (question.ask === "lands-on") return solveLands(scene as LineScene, question);
  if (question.ask === "place-of") return solvePlace(scene, question);
  if (question.ask === "place-of-number") return solveNumber(scene, givens ?? {});
  if (question.ask === "first-past") return solvePast(scene, question, givens ?? {});
  if (question.ask === "row-sum" || question.ask === "signed-sum")
    return solveSum(scene, question, givens ?? {});
  return solveRow(scene, question, givens ?? {}, (offered?.choices ?? []) as TilesScene[]);
}

/**
 * The facts of a row are each of its places — a thing, a bead, a tile —, and
 * what else its picture shows: a line's labels, gaps, jumps and marks, a
 * necklace's label and cut, the middle tile of a ring of tiles.
 */
function facts(scene: PatternScene): string[] {
  if (scene.kind === "line") return lineFacts(scene);
  if (scene.kind === "necklace") return necklaceFacts(scene);
  return [...scene.tiles.map((_, i) => `tiles[${i}]`), ...(scene.centre ? ["centre"] : [])];
}

/** patternSolver continues rows that repeat a part or grow by a step: the questions of PatternQuestion. */
export const patternSolver: Solver<PatternScene, PatternQuestion, PatternGivens> = {
  name: "pattern",
  kinds: ["line", "necklace", "tiles"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
