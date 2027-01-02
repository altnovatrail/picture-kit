// The parts of the kind axes that lay a picture out: the scene, the size of a square of the paper,
// where the numbers, the letters of the points and the names of the lines stand so that none covers
// another, and the words of the titles.

import { margin } from "../kind.ts";
import type { Lang, Tongue } from "../lang.ts";
import { numbersIn, pointIn } from "../numbers.ts";
import { textWidth } from "../pen.ts";
import { noun } from "../ru.ts";
import type { ColorName } from "../style.ts";
import type { P } from "../svg.ts";
import {
  around,
  type Box,
  boxAt,
  boxToSegment,
  edgesOf,
  gap,
  inside,
  lerp,
  toBox,
} from "./plane-parts.ts";

/** What the line across of a graph shows, by its title, with its Russian: a time. */
export const acrossTitles = {
  minutes: "минуты",
  seconds: "секунды",
  hours: "часы",
} as const;

/** What the line up of a graph shows, by its title, with its Russian: a distance or a speed. */
export const upTitles = {
  "metres from home": "метры от дома",
  "kilometres from home": "километры от дома",
  "metres apart": "метры между ними",
  "kilometres apart": "километры между ними",
  "metres each second": "метры в секунду",
  "metres each minute": "метры в минуту",
} as const;

export type AcrossTitle = keyof typeof acrossTitles;
export type UpTitle = keyof typeof upTitles;

/** A place on the paper: how far across, then how far up; below 0 is left of 0, or under it. */
export type Place = [number, number];

/**
 * One of the two numbered lines: it runs from `from`, 0 or less, to `to`, 0 or more, whole numbers
 * from -10000 to 10000, with a line of the paper at every `step`, 2 to 16 steps in all; 0 and both
 * ends stand on lines of the paper.
 */
export type Axis<T extends string> = { from: number; to: number; step: number; title?: T };

/** A point with a dot on it, and its letter or short name. */
export type AxesPoint = { at: Place; label?: string };

/**
 * A line drawn straight from each of its points to the next. In a graph each point is farther right
 * than the last. Its colour is blue, red and green by its place when none is given.
 */
export type AxesLine = {
  points: Place[];
  label?: string;
  color?: ColorName;
  dashed?: true;
  arrow?: true;
};

/** A figure by its corners in their order, yellow and then green when no colour is given. */
export type AxesShape = { corners: Place[]; color?: ColorName };

/**
 * Axes: squared paper with two numbered lines that meet at 0. Without titles it is a paper of
 * points, its squares as wide as high and its two steps equal; with a title on both lines it is a
 * graph over time, both lines from 0.
 *
 * - `across`, `up`: the numbered lines. `title` is left out on both, or given on both: `across`
 *   "minutes", "seconds" or "hours"; `up` "metres from home", "kilometres from home", "metres
 *   apart", "kilometres apart", "metres each second" or "metres each minute".
 * - `points`: up to 8 dots `{at, label}`, a label of up to 6 characters, no two the same.
 * - `lines`: up to 3 lines of 2 to 12 points, `{points, label, color, dashed, arrow}`, a label of up
 *   to 12 characters, no two the same; `arrow` puts a head on the last point. White and yellow are
 *   no colours of a line.
 * - `shapes`: up to 2 figures `{corners, color}` of 3 to 12 corners, whose sides do not cross.
 * - `fill`, in a graph: the index of a line; the area between it and the line across is coloured.
 * - `ask`, in a graph, "lines[0].points[2]": the height of this bend, and of every bend as high, is a
 *   "?", in the words too, and the line up has no number but 0. Every other bend is then at 0, and
 *   the scene has no points and no shapes. The height written in the scene is the true one.
 *
 * Every place is on a line of the paper or halfway between two, and on the paper.
 */
export type AxesScene = {
  kind: "axes";
  across: Axis<AcrossTitle>;
  up: Axis<UpTitle>;
  points?: AxesPoint[];
  lines?: AxesLine[];
  shapes?: AxesShape[];
  fill?: number;
  ask?: string;
};

export const isGraph = (s: AxesScene): boolean => s.across.title !== undefined;

/** askedHeight is the height that stands as a "?", when the scene asks one. */
export function askedHeight(s: AxesScene): number | undefined {
  const at = /^lines\[(\d+)\]\.points\[(\d+)\]$/.exec(s.ask ?? "");
  return at ? s.lines?.[Number(at[1])]?.points[Number(at[2])]?.[1] : undefined;
}

const lineColors: readonly ColorName[] = ["blue", "red", "green"];
const shapeColors: readonly ColorName[] = ["yellow", "green"];
export const lineColor = (s: AxesScene, i: number): ColorName =>
  s.lines![i]!.color ?? lineColors[i]!;
export const shapeColor = (s: AxesScene, i: number): ColorName =>
  s.shapes![i]!.color ?? shapeColors[i]!;

/**
 * placeIn writes a place: "(−2, 3)", and in Russian always with a semicolon, "(−2; 3)", since the
 * comma there is the decimal's. An asked height is a "?".
 */
export function placeIn([x, y]: Place, lang: Lang, asked?: number): string {
  if (lang === "en" && y !== asked) return pointIn([x, y], "en");
  const height = y === asked ? "?" : numbersIn(y, lang);
  return `(${numbersIn(x, lang)}${lang === "ru" ? ";" : ","} ${height})`;
}

/** nameIn is a label of a line in the language: a colour's name agrees with "линия". */
export function nameIn(label: string, tongue: Tongue): string {
  return tongue.naming(noun("f", "линия", "линии", "линий", "линии")).own(label);
}

export const numberSize = 16;
export const nameSize = 16;
export const letterSize = 18;
/** The radius of a point's dot. */
export const dotSize = 5.5;
export const askSize = 32;
const letterHigh = 0.78;

/** A text at its place: its middle, and the box it takes. */
export type Label = { words: string; size: number; at: P; box: Box };

export type Layout = {
  width: number;
  height: number;
  /** place turns a place of the scene into one of the picture. */
  place: (at: Place) => P;
  /** The sides of the paper on the picture. */
  paper: Box;
  numbers: Label[];
  letters: (Label | undefined)[];
  /** The names of the lines beside them; or, where one finds no room there, all in a legend above. */
  names: (Label | undefined)[];
  legend: { line: number; words: string; at: P }[];
  titles: { across?: P; up?: P };
  ask?: P;
  problems: string[];
};

export const sampleLong = 30;
const legendHigh = 24;
const titleHigh = 24;
/** The widths a picture takes, margins included, and the sides of a square of a paper of points. */
const wides = { wide: 640, narrow: 424 } as const;
const squares = { wide: 44, narrow: 40 } as const;
/** How high the paper is, and the sides of a square of a graph: the least height and the most. */
const highs = { points: 400, wide: 330, narrow: 290, least: 22, most: 48, across: 72 } as const;

const labelAt = (words: string, size: number, at: P): Label => ({
  words,
  size,
  at,
  box: boxAt(at, textWidth(words, size), size * letterHigh),
});

/** numbered are the places of a line's numbers other than 0: at every line of the paper, or so many apart. */
function numbered(axis: Axis<string>, fits: (every: number) => boolean): number[] {
  const steps = (axis.to - axis.from) / axis.step;
  const every = [1, 2, 4, 5, 8].find((k) => (steps <= 8 || k > 1) && fits(k)) ?? 8;
  const out: number[] = [];
  for (let k = -Math.floor(-axis.from / axis.step / every); k * every * axis.step <= axis.to; k++)
    if (k !== 0) out.push(k * every * axis.step);
  return out;
}

/** layoutOf lays a checked scene out on the sheet and in the language of a tongue. */
export function layoutOf(s: AxesScene, tongue: Tongue): Layout {
  const sheet = tongue.narrow ? "narrow" : "wide";
  const graph = isGraph(s);
  const problems: string[] = [];
  const asked = askedHeight(s);
  const write = (v: number) => numbersIn(v, tongue.lang);
  const steps = (a: Axis<string>) => (a.to - a.from) / a.step;
  const wideOf = (a: Axis<string>) =>
    Math.max(textWidth(write(a.from), numberSize), textWidth(write(a.to), numberSize));
  const upWide = asked === undefined ? wideOf(s.up) : askSize;
  const room = wides[sheet] - 2 * margin - upWide - 10 - Math.max(16, wideOf(s.across) / 2);
  const square = Math.min(room / steps(s.across), highs.points / steps(s.up), squares[sheet]);
  const w = graph ? Math.min(room / steps(s.across), highs.across) : square;
  const h = graph
    ? Math.max(highs.least, Math.min(highs[sheet] / steps(s.up), highs.most))
    : square;

  // The places are worked out from where the lines meet, at 0, 0, and moved as a whole at the end.
  const px = ([x, y]: Place): P => ({ x: (x / s.across.step) * w, y: (-y / s.up.step) * h });
  const low = px([s.across.from, s.up.from]);
  const high = px([s.across.to, s.up.to]);
  const paper: Box = { x0: low.x, y0: high.y, x1: high.x, y1: low.y };
  const lines = (s.lines ?? []).map((l) => l.points.map(px));
  const pairs = (ps: readonly P[]): [P, P][] => ps.slice(1).map((p, i) => [ps[i]!, p]);
  const figures = (s.shapes ?? []).map((f) => f.corners.map(px));
  const strokes: [P, P][] = [...lines.flatMap(pairs), ...figures.flatMap(edgesOf)];
  const dots = (s.points ?? []).map((p) => px(p.at));

  // Below 0 the first number keeps clear of the 0 in the corner too.
  const upRoom = s.up.from < 0 ? 29 : 20;
  const upNumbers = asked === undefined ? numbered(s.up, (k) => k * h >= upRoom) : [];
  const acrossRoom = Math.max(wideOf(s.across) + 8, s.across.from < 0 ? 29 : 0);
  const acrossNumbers = numbered(s.across, (k) => k * w >= acrossRoom);
  const below = (v: number, y: number) =>
    labelAt(write(v), numberSize, { x: px([v, 0]).x, y: y + 14 });
  const beside = (v: number, x: number, y = px([0, v]).y) => {
    const words = write(v);
    return labelAt(words, numberSize, { x: x - 7 - textWidth(words, numberSize) / 2, y });
  };
  const covered = (l: Label) =>
    dots.some((d) => toBox(d, l.box) < dotSize + 3) ||
    figures.some((f) => inside(l.at, f)) ||
    strokes.some(([a, b]) => boxToSegment(l.box, a, b) < 4);
  // The numbers stand by their lines; where something drawn would cover one, all of them stand along
  // the edges of the paper, each in the column or the row of its number.
  let numbers = [
    ...acrossNumbers.map((v) => below(v, 0)),
    ...upNumbers.map((v) => beside(v, 0)),
    beside(0, 0, 14),
  ];
  if (numbers.some(covered))
    numbers = [
      ...[0, ...acrossNumbers].map((v) => below(v, paper.y1 + 3)),
      ...[0, ...upNumbers].map((v) => beside(v, paper.x0 - 3)),
    ];

  const taken: Box[] = numbers.map((l) => l.box);
  const ask = asked === undefined ? undefined : { x: -askSize / 2 - 4, y: px([0, asked]).y };
  const axes: [P, P][] = [
    [
      { x: paper.x0, y: 0 },
      { x: paper.x1 + 12, y: 0 },
    ],
    [
      { x: 0, y: paper.y0 - 12 },
      { x: 0, y: paper.y1 },
    ],
  ];
  const fromTexts = (box: Box, own?: P) =>
    Math.min(
      40,
      ...taken.map((b) => gap(box, b)),
      ...dots.map((d) => toBox(d, box) - dotSize + (d === own ? 1 : 0)),
    );
  const fromStrokes = (box: Box) =>
    Math.min(40, ...[...strokes, ...axes].map(([a, b]) => boxToSegment(box, a, b) - 3));
  const letters = (s.points ?? []).map((p, i): Label | undefined => {
    if (p.label === undefined) return undefined;
    const words = tongue.own(p.label);
    const wide = textWidth(words, letterSize);
    const own = dots[i]!;
    const free = (box: Box) => Math.min(fromTexts(box, own), fromStrokes(box));
    const clear = { gaps: [9, 13, 18], up: -Math.PI / 4 };
    const tall = letterSize * letterHigh;
    let found = around(own, wide, tall, clear.up, free, 3, clear.gaps);
    // No place clear of the lines: over one of them, in its white ground, but over no other text.
    if (found.clear < 1)
      found = around(own, wide, tall, clear.up, (b) => fromTexts(b, own), 3, clear.gaps);
    if (found.clear < 1)
      problems.push(
        `points[${i}].label: there is no room for it beside the point; draw fewer points or a smaller paper`,
      );
    const label = labelAt(words, letterSize, found.at);
    taken.push(label.box);
    return label;
  });

  const named = (s.lines ?? []).map((l) => (l.label === undefined ? "" : nameIn(l.label, tongue)));
  let names = named.map((words, i): Label | undefined => {
    if (words === "") return undefined;
    const tall = nameSize * letterHigh;
    const wide = textWidth(words, nameSize);
    for (const [a, b] of pairs(lines[i]!).reverse())
      for (const t of [0.5, 0.7, 0.3, 0.85, 0.15])
        for (const side of [-1, 1]) {
          const on = lerp(a, b, t);
          const long = Math.hypot(b.x - a.x, b.y - a.y);
          // Square to the line, just as far as the box needs to clear it.
          const nx = ((b.y - a.y) / long) * -side;
          const ny = ((b.x - a.x) / long) * side;
          const far = (Math.abs(nx) * wide + Math.abs(ny) * tall) / 2 + 8;
          const label = labelAt(words, nameSize, { x: on.x + nx * far, y: on.y + ny * far });
          const { x0, y0, x1, y1 } = label.box;
          const within = x0 > paper.x0 && x1 < paper.x1 && y0 > paper.y0 && y1 < paper.y1;
          // Nearer to its own line by far than to another, so that it names one.
          const others = lines.flatMap((l, j) => (j === i ? [] : pairs(l)));
          const near = Math.min(...others.map(([c, d]) => boxToSegment(label.box, c, d)));
          if (!within || near < 18 || Math.min(fromTexts(label.box), fromStrokes(label.box)) < 2)
            continue;
          taken.push(label.box);
          return label;
        }
    return undefined;
  });
  const legend: Layout["legend"] = [];
  const left = Math.min(paper.x0, ...numbers.map((l) => l.box.x0), ask ? -askSize - 4 : 0);
  let top = paper.y0 - 16;
  if (named.some((words, i) => words !== "" && names[i] === undefined)) {
    names = named.map(() => undefined);
    let x = left;
    let row = 0;
    named.forEach((words, i) => {
      if (words === "") return;
      const wide = sampleLong + 8 + textWidth(words, nameSize);
      if (x > left && x + wide > left + wides[sheet] - 2 * margin) {
        x = left;
        row++;
      }
      legend.push({ line: i, words, at: { x, y: row * legendHigh } });
      x += wide + 20;
    });
    top -= (row + 1) * legendHigh;
    for (const l of legend) l.at.y += top + legendHigh / 2;
  }

  const titles: Layout["titles"] = {};
  const title = (en: string, ru: string) => (tongue.lang === "ru" ? ru : en);
  let bottom = Math.max(paper.y1, ...numbers.map((l) => l.box.y1));
  let right = Math.max(paper.x1 + 14, ...numbers.map((l) => l.box.x1));
  let begin = left;
  if (s.across.title !== undefined && s.up.title !== undefined) {
    const wide = (words: string) => textWidth(words, nameSize);
    titles.up = { x: left, y: top - titleHigh / 2 };
    top -= titleHigh;
    right = Math.max(right, left + wide(title(s.up.title, upTitles[s.up.title])));
    titles.across = { x: paper.x1, y: bottom + titleHigh / 2 + 2 };
    bottom += titleHigh;
    begin = Math.min(left, paper.x1 - wide(title(s.across.title, acrossTitles[s.across.title])));
  }
  const boxes = [...letters, ...names].flatMap((l) => (l ? [l.box] : []));
  for (const l of legend)
    right = Math.max(right, l.at.x + sampleLong + 8 + textWidth(l.words, nameSize));
  begin = Math.min(begin, ...boxes.map((b) => b.x0), ...dots.map((d) => d.x - dotSize));
  right = Math.max(right, ...boxes.map((b) => b.x1));
  top = Math.min(top, ...boxes.map((b) => b.y0));
  bottom = Math.max(bottom, ...boxes.map((b) => b.y1), ...dots.map((d) => d.y + dotSize));

  const by = { x: margin - begin, y: margin - top };
  const move = (p: P): P => ({ x: p.x + by.x, y: p.y + by.y });
  const shift = <T extends { at: P; box: Box }>(l: T): T => ({
    ...l,
    at: move(l.at),
    box: {
      x0: l.box.x0 + by.x,
      y0: l.box.y0 + by.y,
      x1: l.box.x1 + by.x,
      y1: l.box.y1 + by.y,
    },
  });
  return {
    width: right - begin + 2 * margin,
    height: bottom - top + 2 * margin,
    place: (at) => move(px(at)),
    paper: {
      x0: paper.x0 + by.x,
      y0: paper.y0 + by.y,
      x1: paper.x1 + by.x,
      y1: paper.y1 + by.y,
    },
    numbers: numbers.map(shift),
    letters: letters.map((l) => l && shift(l)),
    names: names.map((l) => l && shift(l)),
    legend: legend.map((l) => ({ ...l, at: move(l.at) })),
    titles: {
      ...(titles.across ? { across: move(titles.across) } : {}),
      ...(titles.up ? { up: move(titles.up) } : {}),
    },
    ...(ask ? { ask: move(ask) } : {}),
    problems,
  };
}
