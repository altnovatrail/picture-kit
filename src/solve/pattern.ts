import type { LineScene } from "../kinds/line.ts";
import type { NecklaceScene } from "../kinds/necklace.ts";
import { hexEdges, squareEdges, type Tile, type TilesScene } from "../kinds/tiles.ts";
import { int, isObj, type Obj, only, type Problems } from "../read.ts";
import type { ColorName } from "../style.ts";
import { checkThing, sameThing, type Thing, thingKey, wordOf } from "../things.ts";
import { choicesOf } from "./choice-scenes.ts";
import { lineFacts, necklaceFacts } from "./gaps.ts";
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

/**
 * The questions of a row that repeats a part or grows by a step: things in a
 * row (a line of style row), the beads of one string or necklace, tiles in a
 * row or round a ring. A closed necklace with no clasp, and a ring of tiles,
 * go round: the part that repeats runs on across the top, so it fits the ring
 * a whole number of times. A string, and a necklace read from its clasp, run
 * from the first place to the last.
 *
 * The solver keeps every rule that agrees with each place the picture
 * fills: a part of 1 to 4 that repeats, which the row shows whole once and
 * then again but for its last place — red, blue, red for a part of two; a
 * part of one shows twice —; or, from three places shown, a steady step:
 * numbers that grow or shrink by the same amount, a turn round the tile by
 * the same steps. at-place, how-many-of and place-of, which go far along a
 * row, also try a part of 5 or 6, shown whole once and then again but for its
 * last place, where no shorter part and no step tells the row; and at-place
 * and place-of-number, on number cards, a growing step: from four numbers
 * side by side whose differences are not all equal, those differences
 * growing or shrinking by one same whole number — 2, 4, 7, 11 —, followed
 * past what the row shows until the numbers would turn from growing to
 * shrinking, or back: from there it tells none, and none at all where the
 * shown numbers turn so already, 5, 6, 6, 5, or where each of them is also
 * the sum of the two before it or of the two after it: 2, 3, 5, 8 goes on
 * with 12 by its step, and with 13 by its sums. A tile is read by its shape,
 * its colours, its turn and its dots, each by a rule of its own, so that a
 * mark that moves while its colour changes follows two rules at once. A
 * question is proved when its rules give one answer; a row no rule tells has
 * none, and the different answers of rules that disagree are its candidates,
 * so that "it cannot be told" matches.
 *
 * - `next-in-row`: what stands at the "?" that ends a row: a thing; a number,
 *   for a row of number cards or of tiles of dots; or, for a row of tiles
 *   whose options are pictures, the letter of the task's picture option that
 *   draws it, each a tiles scene of one tile of the row's shape, which a row
 *   of tiles but for dots needs.
 * - `missing-in-row`: what stands at a "?" that does not end a row, or at a
 *   "?" round a ring, answered as next-in-row is.
 * - `at-place`: what stands at the place `place` of the givens, counted from
 *   the start, 1 to 1000, past what the row draws: an empty place, a place
 *   after the row, or a "?" that ends the row standing for it; answered as
 *   next-in-row is, but that cards of one to three digits are read as
 *   numbers, where the others read two, and a number from 0 to 1000 is an
 *   answer, where the others go to 99; past that there is none. A tile's
 *   label that is a number names its place.
 * - `how-many-of`: how many places of the row hold the thing `of`, a number,
 *   once its empty places are filled by its part, or once it runs on to
 *   `length` of the givens, up to 1000.
 * - `place-of`: the place, counted from the start, of the `nth` copy of the
 *   thing `of`, 2 to 500, once the row runs on by its part, a number up to
 *   1000; it reads a row of things or beads that is no ring, with no "?" and
 *   no empty place, which shows fewer than `nth` copies of the thing, so that
 *   the picture does not answer. Number cards are read as things here: a
 *   row that grows repeats no part, and has no answer.
 * - `place-of-number`: the place, counted from the start, at which the number
 *   `number` of the givens, 1 to 1000, stands once a row of number cards runs
 *   on by its steady or its growing step, a number up to 100. It reads a line
 *   of style row, its cards of one to three digits; a row that shows the
 *   number, one with a "?" or an empty place, and one that repeats a part are
 *   refused; a row that steps over the number, or tells no step, has no
 *   answer.
 * - `part-of-ring`: which labelled string can be read on the closed necklace
 *   that comes first, from any bead, either way round, a text: its label.
 * - `lands-on`: how many places of a row a jumper lands on, from the place
 *   its first jump starts at, on by the jump's step to the last place it
 *   reaches, a number; with `not`, how many places it never lands on. Its
 *   jumps, one or more, each go on from where the one before lands.
 */
export type PatternQuestion =
  | { ask: "next-in-row" | "missing-in-row" | "at-place" | "part-of-ring" | "place-of-number" }
  | { ask: "how-many-of"; of: Thing }
  | { ask: "place-of"; of: Thing; nth: number }
  | { ask: "lands-on"; not?: boolean };

/** What the statement tells besides the picture; which a question takes is in PatternQuestion. */
export type PatternGivens = { place?: number; length?: number; number?: number };

export type PatternScene = LineScene | NecklaceScene | TilesScene;

const members = {
  "next-in-row": [],
  "missing-in-row": [],
  "at-place": [],
  "how-many-of": ["of"],
  "part-of-ring": [],
  "lands-on": ["not"],
  "place-of": ["of", "nth"],
  "place-of-number": [],
} as const;
type Ask = keyof typeof members;

const takes: Record<Ask, readonly string[]> = {
  "next-in-row": [],
  "missing-in-row": [],
  "at-place": ["place"],
  "how-many-of": ["length"],
  "part-of-ring": [],
  "lands-on": [],
  "place-of": [],
  "place-of-number": ["number"],
};

/** The longest part that repeats, which the search for rules tries up to. */
const longest = 4;
/** The longest part of a question that goes far along a row, tried where no shorter one tells it. */
const longestFar = 6;
/** The furthest place asked, and the longest row a count runs on to. */
const farthest = 1000;
/** The largest number a row of number cards grows to, where a card holds two digits, and in at-place. */
const largest = 99;
const largestFar = 1000;
/** The furthest place place-of-number finds. */
const numberPlaces = 100;
/** The most dots a row of tiles of dots grows to. */
const dotsMost = 20;
/** The most copies place-of seeks. */
const nthMost = 500;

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

/** cards tells whether a row holds number cards alone: of two digits, or of three where a question reads far. */
const cards = (row: Row, ask: Ask) => {
  const digits = ask === "at-place" || ask === "place-of-number" ? /^\d{1,3}$/ : /^\d{1,2}$/;
  return (
    row.shape === undefined &&
    row.places.every(
      (p) =>
        !p.cell || (typeof p.cell === "object" && "card" in p.cell && digits.test(p.cell.card)),
    )
  );
};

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
 * round a tile of mod sides. bends lets the step itself grow, and far lets a
 * longer part repeat.
 */
type Feature = {
  values: (string | number | undefined)[];
  grows?: boolean;
  mod?: number;
  bends?: boolean;
  far?: boolean;
};

const wrap = (x: number, m: number) => ((x % m) + m) % m;

type Known = readonly (readonly [number, string | number])[];

/** partOf is the part of p values that repeats through the shown ones, by place, if they show one. */
function partOf(known: Known, p: number): Map<number, string | number> | undefined {
  const part = new Map<number, string | number>();
  const fits = known.every(([i, v]) => {
    const was = part.get(i % p);
    if (was === undefined) part.set(i % p, v);
    return was === undefined || was === v;
  });
  return fits && known.length - part.size >= Math.max(1, p - 1) ? part : undefined;
}

/**
 * steady gives a row of numbers as its steady step puts them, a function of the place from 0, from
 * three shown; undefined when they show none.
 */
function steady(known: Known): ((i: number) => number) | undefined {
  if (known.length < 3) return undefined;
  const [a, first] = known[0]! as readonly [number, number];
  const [b, second] = known[1]! as readonly [number, number];
  const d = (second - first) / (b - a);
  const at = (i: number) => first + (i - a) * d;
  return Number.isInteger(d) && d !== 0 && known.every(([i, v]) => at(i) === v) ? at : undefined;
}

/** summed tells whether each number is the sum of the two before it, or each the sum of the two after it. */
const summed = (row: readonly number[]) =>
  [row, [...row].reverse()].some((r) => r.every((v, k) => k < 2 || v === r[k - 1]! + r[k - 2]!));

/**
 * bending gives a row of numbers as a step that itself grows by one same whole number puts them,
 * from four shown side by side; undefined when they show none. It goes on past the shown ones, the
 * way they went, up or down: where the step would turn them back, the row tells nothing. Shown
 * numbers that turn back themselves, or that go on by their sums as well, tell nothing either.
 */
function bending(known: Known): ((i: number) => number | undefined) | undefined {
  if (known.length < 4 || known.some(([i], k) => i !== known[0]![0] + k)) return undefined;
  const start = known[0]![0];
  const shown = known.map(([, v]) => v as number);
  const first = shown[1]! - shown[0]!;
  const more = shown[2]! - shown[1]! - first;
  const at = (k: number) => shown[0]! + k * first + (more * k * (k - 1)) / 2;
  if (more === 0 || !shown.every((v, k) => at(k) === v) || summed(shown)) return undefined;
  const last = shown.length - 1;
  const step = (k: number) => Math.sign(at(k) - at(k - 1));
  const way = step(last) || step(last - 1);
  if (shown.some((_, k) => k > 0 && step(k) === -way)) return undefined;
  return (i) => {
    const k = i - start;
    return k > last && step(k) !== -way ? at(k) : undefined;
  };
}

/**
 * rules gives what each rule that agrees with a feature's shown values puts
 * at the targets: a part of up to longest values that repeats, fitting a ring
 * a whole number of times, whose places the shown values fill again, after
 * the first time, at least once and at least one fewer times than the part is
 * long; or, from three shown values, a steady step, of numbers along a row or
 * of turns round a tile; or a growing step, of a feature that bends. A part of
 * more than longest values is tried for a far feature alone, where no other
 * rule tells the targets.
 */
function rules(f: Feature, n: number, ring: boolean, targets: number[]): (string | number)[][] {
  const out = new Map<string, (string | number)[]>();
  const add = (values: (string | number | undefined)[]) => {
    if (values.every((v) => v !== undefined)) out.set(JSON.stringify(values), values);
  };
  const known = f.values.flatMap((v, i) => (v === undefined ? [] : [[i, v] as const]));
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
  const step = f.grows && !ring ? (steady(known) ?? (f.bends && bending(known))) : undefined;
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
  if (givens.place !== undefined) int(givens.place, "givens.place", problems, 1, farthest);
  if (givens.length !== undefined) int(givens.length, "givens.length", problems, 2, farthest);
  return givens;
}

/** choiceKeys are what each picture option draws, in the terms a predicted tile is compared in. */
function choiceKeys(choices: readonly TilesScene[], row: Row): string[] {
  return choices.map((o) => drawnOf(o.tiles[0]!, row.shape!));
}

function checkChoices(row: Row, ask: Ask, offered: Offered | undefined, problems: Problems): void {
  const pictures = (offered?.choices ?? []).length > 0;
  if (pictures && row.shape === undefined) {
    problems.push(
      `choices: a row of ${cards(row, ask) ? "numbers" : "things"} is answered by its ${cards(row, ask) ? "number" : "thing"}, and its options are no pictures`,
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
        const digits = place > 100 ? /^\d{1,3}$/ : /^\d{1,2}$/;
        const named = t.label !== undefined && digits.test(t.label) ? Number(t.label) : 0;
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
  if (!cards(row, "place-of-number")) {
    problems.push("things: place-of-number reads cards of one to three digits");
    return;
  }
  const known = numbersOf(row);
  const shown = known.find(([, v]) => v === g.number);
  if (shown)
    problems.push(
      `givens.number: the row shows ${g.number} at place ${shown[0] + 1}, so the picture answers`,
    );
  for (let p = 1; p <= longestFar; p++)
    if (partOf(known, p)) {
      problems.push(`things: the row repeats a part of ${p}, and place-of-number reads a step`);
      return;
    }
}

/** numbersOf are the numbers of a whole row of number cards, each with its place from 0. */
const numbersOf = (row: Row) =>
  row.places.map((p, i) => [i, Number((p.cell as { card: string }).card)] as const);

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
  if (ask === "how-many-of" || ask === "place-of") {
    if (q.of === undefined)
      problems.push(
        `question.of: must be the thing ${ask === "place-of" ? "sought" : "counted"}, as {"ball": "blue"}`,
      );
    else checkThing(q.of, "question.of", problems);
  }
  if (ask === "place-of-number") int(g.number, "givens.number", problems, 1, largestFar);
  if (ask === "place-of") int(q.nth, "question.nth", problems, 2, nthMost);
  if (ask === "lands-on") flagOf(q.not, "question.not", problems);
  if (!scene) {
    sceneless(ask, "a row: a line of style row, a necklace or tiles", problems);
    return problems;
  }
  if (problems.length > 0) return problems;
  if (ask === "part-of-ring") checkRing(scene, problems);
  else if (ask === "lands-on") checkLands(scene, problems);
  else if (ask === "place-of-number") checkNumber(scene, g, problems);
  else {
    const row = rowOf(scene, problems);
    if (row) {
      checkRow(row, ask, q, g, problems);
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
  ask: Ask,
): Feature[] {
  const far = ask === "at-place" || ask === "how-many-of" || ask === "place-of";
  const of = <T>(f: (c: never) => T) =>
    cells.map((c) => (c === undefined ? undefined : f(c as never)));
  if (mode === "thing") return [{ values: of((t: Thing) => thingKey(t)), far }];
  if (mode === "number")
    return [
      {
        values: of((t: { card: string }) => Number(t.card)),
        grows: true,
        bends: ask === "at-place",
        far,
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
  question: PatternQuestion,
  g: PatternGivens,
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
        ? cards(row, question.ask)
          ? "number"
          : "thing"
        : choices.length > 0
          ? "tile"
          : "dots";
  const far = question.ask === "at-place" || question.ask === "how-many-of";
  const most = mode === "dots" ? dotsMost : far ? largestFar : largest;
  const features = featuresOf(cells, mode, row, question.ask);
  const found = features.map((f) => rules(f, length, row.ring, targets));
  if (found.some((f) => f.length === 0))
    return unsolved(
      `the row shows no part of up to ${far ? longestFar : longest} that repeats, nor a ${far && mode === "number" ? "steady or growing" : "steady"} step, that tells it`,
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
  const runs = rules(featuresOf(cells, "thing", row, "place-of")[0]!, farthest, false, targets);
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

/** solveNumber runs a row of number cards on by its step and finds the place of a number. */
function solveNumber(scene: PatternScene, g: PatternGivens): Proof {
  const row = rowOf(scene, [])!;
  const reads = row.places.map((p) => p.path);
  const known = numbersOf(row);
  const at = steady(known) ?? bending(known);
  if (!at) return unsolved("the row shows no steady or growing step, which tells it", reads);
  const places = Array.from({ length: numberPlaces - known.length }, (_, k) => known.length + k)
    .filter((i) => at(i) === g.number)
    .map((i): Value => ({ number: i + 1 }));
  if (places.length === 1) return solved(places[0]!, reads);
  if (places.length > 1)
    return unsolved(`${g.number} stands at more than one place`, reads, places);
  return unsolved(`the row does not come to ${g.number} by place ${numberPlaces}`, reads);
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
  givens?: PatternGivens,
  offered?: Offered,
): Proof {
  if (!scene) return noScene;
  if (question.ask === "part-of-ring") return solveRing(scene as NecklaceScene);
  if (question.ask === "lands-on") return solveLands(scene as LineScene, question);
  if (question.ask === "place-of") return solvePlace(scene, question);
  if (question.ask === "place-of-number") return solveNumber(scene, givens ?? {});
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
