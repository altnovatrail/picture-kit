import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { type ColorName, colors, faint, ink, isColor, outline, soft } from "../style.ts";
import { byCodeUnit, n, type P, poly } from "../svg.ts";
import { listOf } from "../words.ts";
import { shapes } from "./matchsticks.ts";

/**
 * Display: digits of seven segments, as a digital clock or a calculator
 * shows them, on a dark screen or drawn on a white card. A panel is a row of
 * places, given as a text — digits, ":" for a colon, "-" for a minus and " "
 * for a dark place — or as cells, each such a character, a digit with some
 * of its segments marked broken, or the segments lit by name, for a place
 * that is no digit, as a digit seen in a mirror. A broken segment never
 * lights: it is drawn dark with a dashed outline and a cross. A digit lights
 * the segments matchsticks lays its matches at, so a 7 has three and a 9 six.
 * A strip may carry cuts, dashed lines with scissors between two places. Up
 * to four panels stand one under another, each with a label on its left.
 * The words list every place and the segments each digit lights, so a
 * question that counts the lit segments or reads the number finds its
 * answer in them.
 */
export const segments = [
  "top",
  "upper-left",
  "upper-right",
  "middle",
  "lower-left",
  "lower-right",
  "bottom",
] as const;
export type Segment = (typeof segments)[number];
export const styles = ["screen", "card"] as const;
export type Style = (typeof styles)[number];
export type DisplayCell =
  | string
  | { digit: string; broken?: Segment[] }
  | { lit: Segment[]; broken?: Segment[] };
export type Panel = { text?: string; cells?: DisplayCell[]; label?: string; cuts?: number[] };
export type DisplayScene = {
  kind: "display";
  panels: Panel[];
  style?: Style;
  color?: ColorName;
};

/** A place of a panel: a colon, or a digit place with the segments it lights and those broken. */
export type Place =
  | { colon: true }
  | { colon: false; lit: readonly Segment[]; broken: readonly Segment[] };

const members = ["kind", "panels", "style", "color"] as const;
const panelMembers = ["text", "cells", "label", "cuts"];
const chars = "0123456789:- ";
const mostPlaces = 12;
const mostPanels = 4;
/** The colours lit segments may take on each style: those that stand out from its ground. */
const lights: Record<Style, readonly ColorName[]> = {
  screen: ["red", "orange", "yellow", "green", "blue", "pink", "white"],
  card: ["red", "orange", "green", "blue", "purple", "pink", "brown", "black"],
};
const screen = colors.black.fill;
const dark = "#384054";

const size = { w: 44, h: 80, t: 9, gap: 1.6, colon: 16, space: 14, padX: 16, padY: 14 };
const label = 18;
const between = 20;
/** Room above a panel with cuts, for the scissors, and below it, for the end of the cut. */
const above = 46;
const below = 16;
const widest = 640;
/** The least a picture is drawn at, so that a label stays 14 px. */
const least = 0.8;

/** litOf gives the segments a character lights: a digit's, the minus's middle, a dark place's none. */
export function litOf(c: string): readonly Segment[] {
  if (c === "-") return ["middle"];
  if (c === " ") return [];
  return shapes[c] as readonly Segment[];
}

/** placesOf reads a panel's places, from the left. */
export function placesOf(panel: Panel): Place[] {
  const cells: DisplayCell[] = panel.text !== undefined ? [...panel.text] : (panel.cells ?? []);
  return cells.map((cell) => {
    if (cell === ":") return { colon: true };
    if (typeof cell === "string") return { colon: false, lit: litOf(cell), broken: [] };
    const lit = "digit" in cell ? litOf(cell.digit) : cell.lit;
    return { colon: false, lit, broken: cell.broken ?? [] };
  });
}

const key = (set: readonly string[]) => [...set].sort((a, b) => byCodeUnit(a, b)).join(" ");

/**
 * readOf names the character the lit segments of a place make: a digit, "-" for the middle alone,
 * " " for none; the two left segments alone are a 1 too, as a 1 turned or seen in a mirror is
 * read. A place that makes none of them gives undefined.
 */
export function readOf(lit: readonly Segment[]): string | undefined {
  const k = key(lit);
  if (k === "") return " ";
  if (k === "middle") return "-";
  if (k === key(["upper-left", "lower-left"])) return "1";
  return [..."0123456789"].find((d) => key(shapes[d]!) === k);
}

export const views = ["as-is", "half-turn", "mirror", "water"] as const;
export type View = (typeof views)[number];

/** Where each segment goes under a view: a half turn, a mirror beside the panel, water below it. */
const moved: Record<Exclude<View, "as-is">, Record<Segment, Segment>> = {
  "half-turn": {
    top: "bottom",
    bottom: "top",
    middle: "middle",
    "upper-left": "lower-right",
    "lower-right": "upper-left",
    "upper-right": "lower-left",
    "lower-left": "upper-right",
  },
  mirror: {
    top: "top",
    bottom: "bottom",
    middle: "middle",
    "upper-left": "upper-right",
    "upper-right": "upper-left",
    "lower-left": "lower-right",
    "lower-right": "lower-left",
  },
  water: {
    top: "bottom",
    bottom: "top",
    middle: "middle",
    "upper-left": "lower-left",
    "lower-left": "upper-left",
    "upper-right": "lower-right",
    "lower-right": "upper-right",
  },
};

/** turnPlace gives one place as a view shows it, its segments moved; a colon looks the same every way. */
export function turnPlace(place: Place, view: View): Place {
  if (view === "as-is" || place.colon) return place;
  const map = moved[view];
  return {
    colon: false,
    lit: place.lit.map((s) => map[s]),
    broken: place.broken.map((s) => map[s]),
  };
}

/**
 * viewed gives a panel's places as a view shows them: turned half round or seen in a mirror
 * beside it, the places run the other way and each turns with them; seen in water below it, each
 * place turns over and they keep their order.
 */
export function viewed(places: readonly Place[], view: View): Place[] {
  const turned = places.map((p) => turnPlace(p, view));
  return view === "as-is" || view === "water" ? turned : turned.reverse();
}

/** partsOf gives the places of each part a strip's cuts make, from the left. */
export function partsOf(panel: Panel): number[][] {
  const cuts = [0, ...(panel.cuts ?? []), placesOf(panel).length];
  return cuts
    .slice(1)
    .map((end, i) => Array.from({ length: end - cuts[i]! }, (_, k) => cuts[i]! + k));
}

function checkSegments(
  value: unknown,
  path: string,
  problems: Problems,
  least_: number,
): Segment[] {
  const out: Segment[] = [];
  list(value, path, problems, least_, 7).forEach((s, i) => {
    const before = problems.length;
    const segment = oneOf(s, segments, `${path}[${i}]`, problems);
    if (problems.length > before) return;
    if (out.includes(segment)) problems.push(`${path}[${i}]: names ${segment} twice`);
    out.push(segment);
  });
  return out;
}

function checkCell(cell: unknown, path: string, problems: Problems): void {
  if (typeof cell === "string") {
    if ([...cell].length !== 1 || !chars.includes(cell))
      problems.push(`${path}: must be one character: a digit, ":", "-" or " "`);
    return;
  }
  if (!isObj(cell)) {
    problems.push(`${path}: must be a character, or an object with digit or lit`);
    return;
  }
  only(cell, ["digit", "lit", "broken"], path, problems);
  let lit: readonly Segment[] = [];
  if (cell.digit !== undefined && cell.lit !== undefined)
    problems.push(`${path}: give digit or lit, not both`);
  else if (cell.digit !== undefined) {
    if (typeof cell.digit !== "string" || !/^[0-9-]$/.test(cell.digit))
      problems.push(`${path}.digit: must be a digit or "-"`);
    else lit = litOf(cell.digit);
  } else if (cell.lit !== undefined) lit = checkSegments(cell.lit, `${path}.lit`, problems, 0);
  else problems.push(`${path}: give digit, the digit it shows, or lit, the segments it lights`);
  if (cell.broken === undefined) return;
  checkSegments(cell.broken, `${path}.broken`, problems, 1).forEach((s, i) => {
    if (lit.includes(s))
      problems.push(`${path}.broken[${i}]: ${s} is lit; a broken segment never lights`);
  });
}

function checkPanel(value: unknown, path: string, problems: Problems): void {
  if (!isObj(value)) {
    problems.push(`${path}: must be a panel with text or cells`);
    return;
  }
  only(value, panelMembers, path, problems);
  if (value.label !== undefined) text(value.label, `${path}.label`, problems, 12);
  let count = 0;
  let colon = false;
  if (value.text !== undefined && value.cells !== undefined)
    problems.push(`${path}: give text or cells, not both`);
  else if (value.text !== undefined) {
    const t = text(value.text, `${path}.text`, problems, mostPlaces);
    for (const c of new Set(t))
      if (!chars.includes(c))
        problems.push(`${path}.text: "${c}" cannot be shown; use digits, ":", "-" and " "`);
    count = [...t].length;
    colon = t.includes(":");
    if (t.trim() === "" && t !== "") problems.push(`${path}.text: lights nothing; show a digit`);
  } else if (value.cells !== undefined) {
    const cells = list(value.cells, `${path}.cells`, problems, 1, mostPlaces);
    cells.forEach((c, i) => {
      checkCell(c, `${path}.cells[${i}]`, problems);
    });
    count = cells.length;
    colon = cells.includes(":");
  } else problems.push(`${path}: give text, the characters shown, or cells`);
  if (value.cuts === undefined) return;
  if (colon) problems.push(`${path}.cuts: only a strip of digits is cut; this panel has a colon`);
  let last = 0;
  list(value.cuts, `${path}.cuts`, problems, 1, mostPlaces - 1).forEach((c, i) => {
    const before = problems.length;
    const at = int(c, `${path}.cuts[${i}]`, problems, 1, Math.max(1, count - 1));
    if (problems.length > before) return;
    if (at <= last)
      problems.push(`${path}.cuts[${i}]: cuts go from the left, each after a later place`);
    last = at;
  });
}

type Laid = {
  panels: {
    x: number;
    y: number;
    w: number;
    places: { place: Place; x: number; w: number }[];
    panel: Panel;
  }[];
  width: number;
  height: number;
  labelW: number;
};

/** lay places every panel at the picture's natural size, the labels' column on the left. */
function lay(s: DisplayScene): Laid {
  const labelW = Math.max(
    0,
    ...s.panels.map((p) => (p.label ? textWidth(p.label, label) + 12 : 0)),
  );
  let y = 0;
  let width = 0;
  const panels = s.panels.map((panel) => {
    let x = size.padX;
    const places = placesOf(panel).map((place) => {
      const w = place.colon ? size.colon : size.w;
      const at = { place, x, w };
      x += w + size.space;
      return at;
    });
    const w = x - size.space + size.padX;
    const cut = panel.cuts !== undefined;
    if (cut) y += above;
    const laid = { x: labelW, y, w, places, panel };
    y += size.h + 2 * size.padY + (cut ? below : 0) + between;
    width = Math.max(width, labelW + w);
    return laid;
  });
  return { panels, width, height: y - between, labelW };
}

/** scaleOf is the scale a picture is drawn at so that it keeps within the widest. */
function scaleOf(width: number): number {
  return Math.min(1, (widest - 2 * margin) / width);
}

/** The outline of a segment in a place whose top left is at x, y. */
function segmentPath(s: Segment, x: number, y: number): string {
  const { w, h, t, gap } = size;
  const xl = x + t / 2;
  const xr = x + w - t / 2;
  const yt = y + t / 2;
  const ym = y + h / 2;
  const yb = y + h - t / 2;
  const across = (y0: number): P[] => [
    { x: xl + gap, y: y0 },
    { x: xl + gap + t / 2, y: y0 - t / 2 },
    { x: xr - gap - t / 2, y: y0 - t / 2 },
    { x: xr - gap, y: y0 },
    { x: xr - gap - t / 2, y: y0 + t / 2 },
    { x: xl + gap + t / 2, y: y0 + t / 2 },
  ];
  const down = (x0: number, y0: number, y1: number): P[] => [
    { x: x0, y: y0 + gap },
    { x: x0 + t / 2, y: y0 + gap + t / 2 },
    { x: x0 + t / 2, y: y1 - gap - t / 2 },
    { x: x0, y: y1 - gap },
    { x: x0 - t / 2, y: y1 - gap - t / 2 },
    { x: x0 - t / 2, y: y0 + gap + t / 2 },
  ];
  const points: Record<Segment, P[]> = {
    top: across(yt),
    middle: across(ym),
    bottom: across(yb),
    "upper-left": down(xl, yt, ym),
    "upper-right": down(xr, yt, ym),
    "lower-left": down(xl, ym, yb),
    "lower-right": down(xr, ym, yb),
  };
  return poly(points[s]);
}

/** The middle of a segment, where a broken one's cross goes. */
function segmentMiddle(s: Segment, x: number, y: number): P {
  const { w, h, t } = size;
  const xs = { left: x + t / 2, mid: x + w / 2, right: x + w - t / 2 };
  const ys = {
    top: y + t / 2,
    upper: y + h / 4 + t / 4,
    mid: y + h / 2,
    lower: y + (3 * h) / 4 - t / 4,
    bottom: y + h - t / 2,
  };
  const at: Record<Segment, P> = {
    top: { x: xs.mid, y: ys.top },
    middle: { x: xs.mid, y: ys.mid },
    bottom: { x: xs.mid, y: ys.bottom },
    "upper-left": { x: xs.left, y: ys.upper },
    "upper-right": { x: xs.right, y: ys.upper },
    "lower-left": { x: xs.left, y: ys.lower },
    "lower-right": { x: xs.right, y: ys.lower },
  };
  return at[s];
}

function drawPlace(pen: Pen, place: Place, x: number, y: number, s: DisplayScene): void {
  const style = s.style ?? "screen";
  const color = colors[s.color ?? (style === "screen" ? "red" : "black")];
  if (place.colon) {
    for (const k of [0.3, 0.7])
      pen.el("circle", {
        class: "colon",
        cx: x + size.colon / 2,
        cy: y + size.h * k,
        r: 4.6,
        fill: color.fill,
        stroke: style === "card" ? ink : undefined,
        "stroke-width": style === "card" ? 1.5 : undefined,
      });
    return;
  }
  for (const seg of segments) {
    const d = segmentPath(seg, x, y);
    const lit = place.lit.includes(seg);
    const broken = place.broken.includes(seg);
    if (lit)
      pen.el("path", {
        class: "lit",
        d,
        fill: color.fill,
        stroke: style === "card" ? ink : color.fill,
        "stroke-width": style === "card" ? 1.5 : 1,
        "stroke-linejoin": "round",
      });
    else if (broken) {
      const mark = style === "card" ? ink : colors.gray.fill;
      pen.el("path", {
        class: "broken",
        d,
        fill: style === "card" ? "#ffffff" : dark,
        stroke: mark,
        "stroke-width": 1.6,
        "stroke-dasharray": "3 2.4",
        "stroke-linejoin": "round",
      });
      const m = segmentMiddle(seg, x, y);
      const r = 4.2;
      pen.el("path", {
        d: `M${n(m.x - r)} ${n(m.y - r)}L${n(m.x + r)} ${n(m.y + r)}M${n(m.x + r)} ${n(m.y - r)}L${n(m.x - r)} ${n(m.y + r)}`,
        stroke: mark,
        "stroke-width": 2,
        "stroke-linecap": "round",
      });
    } else
      pen.el("path", {
        class: "unlit",
        d,
        fill: style === "card" ? soft : dark,
        stroke: style === "card" ? faint : dark,
        "stroke-width": 1,
        "stroke-linejoin": "round",
      });
  }
}

const ordinal = (k: number) =>
  `${k}${k % 10 === 1 && k % 100 !== 11 ? "st" : k % 10 === 2 && k % 100 !== 12 ? "nd" : k % 10 === 3 && k % 100 !== 13 ? "rd" : "th"}`;
const words = (s: Segment) => s.replace("-", " ");
const panelWords = ["first", "second", "third", "fourth"];

/** sayPlace names what a place shows, its digit or its lit segments. */
function sayPlace(place: Place): string {
  if (place.colon) return "a colon";
  const c = readOf(place.lit);
  const digit = c !== undefined && /[0-9]/.test(c) && key(litOf(c)) === key(place.lit);
  const shown = digit
    ? c
    : c === "-"
      ? "a minus, the middle segment alone"
      : place.lit.length === 0
        ? "a dark place"
        : `a place lit at ${listOf(place.lit.map((v) => words(v)))}`;
  return place.broken.length > 0
    ? `${shown}, its ${listOf(place.broken.map((v) => words(v)))} marked broken`
    : shown;
}

export const display: Kind = {
  kind: "display",
  members,
  check(scene: Obj, problems: Problems) {
    only(scene, members, "scene", problems);
    const style =
      scene.style === undefined ? "screen" : oneOf(scene.style, styles, "style", problems);
    if (scene.color !== undefined && !(isColor(scene.color) && lights[style].includes(scene.color)))
      problems.push(`color: lit segments on a ${style} take one of ${lights[style].join(", ")}`);
    const before = problems.length;
    list(scene.panels, "panels", problems, 1, mostPanels).forEach((p, i) => {
      checkPanel(p, `panels[${i}]`, problems);
    });
    if (problems.length > before) return;
    const { width } = lay(scene as unknown as DisplayScene);
    if (scaleOf(width) < least)
      problems.push(
        `panels: the widest panel, with the labels, is ${Math.round(width)} px wide, and a picture is drawn at no less than ${least} of its size within ${widest} px, so at most ${Math.round((widest - 2 * margin) / least)}; show fewer places or shorter labels`,
      );
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as DisplayScene;
    const style = s.style ?? "screen";
    const laid = lay(s);
    const sub = pen.sub();
    for (const p of laid.panels) {
      const h = size.h + 2 * size.padY;
      sub.el("rect", {
        class: "panel",
        x: p.x,
        y: p.y,
        width: p.w,
        height: h,
        rx: 10,
        fill: style === "screen" ? screen : "#ffffff",
        stroke: ink,
        "stroke-width": outline,
      });
      for (const at of p.places) drawPlace(sub, at.place, p.x + at.x, p.y + size.padY, s);
      if (p.panel.label)
        sub.text(laid.labelW - 12, p.y + h / 2, p.panel.label, { size: label, anchor: "end" });
      for (const c of p.panel.cuts ?? []) {
        const left = p.places[c - 1]!;
        const x = p.x + left.x + left.w + size.space / 2;
        sub.el("path", {
          class: "cut",
          d: `M${n(x)} ${n(p.y - above + 30)}L${n(x)} ${n(p.y + h + below)}`,
          stroke: ink,
          "stroke-width": outline,
          "stroke-dasharray": "6 5",
          "stroke-linecap": "round",
        });
        sub.emoji("2702", x, p.y - above + 14, 26);
      }
    }
    const scale = scaleOf(laid.width);
    pen.place(sub, margin, margin, scale);
    return {
      width: laid.width * scale + 2 * margin,
      height: laid.height * scale + 2 * margin,
    };
  },
  describe(scene: Obj) {
    const s = scene as unknown as DisplayScene;
    const style = s.style ?? "screen";
    const color = colors[s.color ?? (style === "screen" ? "red" : "black")].word;
    const many = s.panels.length > 1;
    const out: string[] = [
      style === "screen"
        ? `${many ? `${s.panels.length} digital displays, one under another, each` : "A digital display"} on a dark screen, the lit segments ${color} and the dark ones faintly seen.`
        : `${many ? `${s.panels.length} cards, one under another, each` : "A card"} with digits drawn as on a digital display, the lit segments ${color} and the others pale grey.`,
    ];
    const digits = new Set<string>();
    s.panels.forEach((panel, i) => {
      const places = placesOf(panel);
      for (const p of places)
        if (!p.colon) {
          const c = readOf(p.lit);
          if (c !== undefined && /[0-9]/.test(c) && key(litOf(c)) === key(p.lit)) digits.add(c);
        }
      const said = places.map((v) => sayPlace(v));
      const name = many
        ? `The ${panelWords[i]}${panel.label ? `, labelled "${panel.label}",` : ""} shows`
        : panel.label
          ? `Labelled "${panel.label}", it shows`
          : "It shows";
      out.push(
        `${name} ${places.length} place${places.length === 1 ? "" : "s"}, from the left: ${said.join(said.some((w) => w.includes(",")) ? "; " : ", ")}.`,
      );
      const cuts = panel.cuts ?? [];
      if (cuts.length > 0)
        out.push(
          `${cuts.length === 1 ? "A dashed cut line with scissors stands" : `${cuts.length} dashed cut lines with scissors stand`} after the ${listOf(cuts.map((v) => ordinal(v)))} place${cuts.length === 1 ? "" : "s"}.`,
        );
    });
    if (digits.size > 0)
      out.push(
        `Each place has seven segments, top, upper left, upper right, middle, lower left, lower right and bottom, and a digit lights them as on a digital clock: ${[
          ...digits,
        ]
          .sort((a, b) => byCodeUnit(a, b))
          .map((d) => `${d} lights ${listOf(litOf(d).map((v) => words(v)))}`)
          .join("; ")}.`,
      );
    return out.join(" ");
  },
};
