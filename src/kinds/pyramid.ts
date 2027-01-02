import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import type { Pen } from "../pen.ts";
import { int, isObj, largestNumber, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { colorsRu, commas, counted, noun, ordinalRu } from "../ru.ts";
import { type ColorName, colorNames, colors, ink, isColor, outline, soft } from "../style.ts";
import { fitSize, roomyWidth } from "../things.ts";
import {
  checkEntry,
  contentOf,
  drawContent,
  type Entry,
  numberOf,
  ordinal,
  sayEntry,
  sayEntryRu,
} from "./magic-parts.ts";

/**
 * Pyramid: a number pyramid, a wall of bricks. rows go from the top down,
 * each one brick longer than the row above it, so that every brick rests on
 * two bricks of the row below; the top row may hold more than one brick. A
 * brick holds an entry: a number, a short text or an expression with a
 * letter, "5 + 2b", nothing, a thing, or the "?" of the question. rule names how a brick comes from the two under it, sum
 * or product; showRule draws a key with it at the top left. facts may give
 * every brick's value: the check then proves that the shown numbers agree and
 * that every brick above the bottom row follows the rule.
 */
export const rules = ["sum", "product"] as const;
export type Rule = (typeof rules)[number];
export type PyramidScene = {
  kind: "pyramid";
  rows: Entry[][];
  rule?: Rule;
  showRule?: boolean;
  color?: ColorName;
  facts?: { values: number[][] };
};

const limits = { biggest: largestNumber, chars: 8 };
/** The smallest an expression is written in a brick, and the room on its two sides. */
const least = { size: 14, pad: 12 };
const most = 8;
const brickHeight = 46;
const room = 640 - 2 * margin;
// The key: a small pyramid of three bricks in a soft frame.
const keyBrick = { w: 48, h: 28 };
const keyPad = 8;
const keyWidth = 2 * keyBrick.w + 2 * keyPad;
const keyHeight = 2 * keyBrick.h + 2 * keyPad;

const sign: Record<Rule, string> = { sum: "+", product: "×" };

function apply(rule: Rule, a: number, b: number): number {
  return rule === "sum" ? a + b : a * b;
}

type Layout = { w: number; shift: number; width: number; height: number };

/** layout finds the widest bricks that fit, and how far the key pushes the wall right. */
function layout(s: PyramidScene): Layout {
  const rows = s.rows.length;
  const bottom = s.rows[rows - 1]!.length;
  const top = s.rows[0]!.length;
  const narrowest = Math.max(
    50,
    ...s.rows.flat().map((e) => {
      const text = contentOf(e).text ?? "";
      return isLong(text) ? least.size * roomyWidth(text) + least.pad : 0;
    }),
  );
  for (let w = Math.max(80, narrowest); ; w -= 2) {
    let shift = 0;
    if (s.showRule)
      for (let i = 0; i < rows && i * brickHeight < keyHeight + 12; i++)
        shift = Math.max(shift, keyWidth + 14 - ((bottom - top - i) * w) / 2);
    const width = Math.max(shift + bottom * w, s.showRule ? keyWidth : 0);
    if (width <= room || w - 2 < narrowest) return { w, shift, width, height: rows * brickHeight };
  }
}

/** isLong tells an expression from a number of up to five digits: its letters are measured one by one. */
function isLong(text: string): boolean {
  return [...text].length > 5;
}

/** textFor is the size of a brick's text: as big as the brick allows, at most 24. */
function textFor(text: string, w: number): number {
  if (isLong(text)) return fitSize(text, 24, w - least.pad);
  return Math.min(24, (w - 12) / (0.62 * Math.max(2, [...text].length)));
}

function drawKey(pen: Pen, rule: Rule): void {
  const size = pen.tongue.phone ? 17 : 15;
  pen.el("rect", {
    x: 0,
    y: 0,
    width: keyWidth,
    height: keyHeight,
    rx: 10,
    fill: soft,
  });
  const { w, h } = keyBrick;
  const bricks: [number, number, string][] = [
    [keyPad + w / 2, keyPad, `a ${sign[rule]} b`],
    [keyPad, keyPad + h, "a"],
    [keyPad + w, keyPad + h, "b"],
  ];
  for (const [x, y, words] of bricks) {
    pen.el("rect", {
      x,
      y,
      width: w,
      height: h,
      rx: 4,
      fill: colors.white.fill,
      stroke: ink,
      "stroke-width": 2,
    });
    pen.text(x + w / 2, y + h / 2, words, { size, weight: 600 });
  }
}

const brickRu = noun("m", "кирпич", "кирпича", "кирпичей", "кирпичи");

function describeRu(s: PyramidScene): string {
  const k = s.rows.length;
  const top = s.rows[0]!.length;
  const bottom = s.rows[k - 1]!.length;
  const total = s.rows.reduce((sum, row) => sum + row.length, 0);
  const out = [
    `Стена: ${counted(total, brickRu)} в ${k} рядах, от ${bottom} внизу до ${top} наверху; каждый кирпич лежит на двух кирпичах ряда ниже.`,
  ];
  if (s.color && s.color !== "white") out.push(`Кирпичи ${colorsRu[s.color].pl}.`);
  for (let i = k - 1; i >= 0; i--) {
    const words = commas(s.rows[i]!.map(sayEntryRu));
    const ordinal = ordinalRu(k - i);
    const name =
      i === k - 1
        ? "Нижний ряд, слева направо"
        : i === 0
          ? top === 1
            ? "Верхний кирпич"
            : "Верхний ряд"
          : `${ordinal[0]!.toUpperCase()}${ordinal.slice(1)} ряд снизу`;
    out.push(`${name}: ${words}.`);
  }
  if (s.showRule && s.rule)
    out.push(
      `Подсказка слева сверху показывает правило: в кирпиче, который лежит на кирпичах a и b, стоит a ${sign[s.rule]} b.`,
    );
  return out.join(" ");
}

export const pyramid: Kind = {
  kind: "pyramid",
  members: ["kind", "rows", "rule", "showRule", "color", "facts"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    const rows = list(scene.rows, "rows", problems, 2, most);
    let top = 0;
    rows.forEach((row, i) => {
      const path = `rows[${i}]`;
      if (!Array.isArray(row)) {
        problems.push(`${path}: must be a list of bricks`);
        return;
      }
      if (i === 0) {
        top = row.length;
        if (row.length < 1) problems.push(`${path}: must hold at least 1 brick`);
      } else if (row.length !== top + i)
        problems.push(
          `${path}: must hold ${top + i} bricks, one more than rows[${i - 1}], so that each brick rests on two`,
        );
      row.forEach((e, j) => {
        checkEntry(e, `${path}[${j}]`, problems, limits);
      });
    });
    if (rows.length > 0 && top + rows.length - 1 > most && problems.length === before)
      problems.push(`rows: the bottom row may hold at most ${most} bricks`);
    let rule: Rule | undefined;
    if (scene.rule !== undefined) rule = oneOf(scene.rule, rules, "rule", problems);
    if (scene.showRule !== undefined && typeof scene.showRule !== "boolean")
      problems.push("showRule: must be true or false");
    if (scene.showRule === true && scene.rule === undefined)
      problems.push("showRule: needs a rule to show, sum or product");
    if (scene.color !== undefined && !isColor(scene.color))
      problems.push(`color: must be a colour: ${colorNames.join(", ")}`);
    if (problems.length > before || rule === undefined) {
      if (scene.facts !== undefined && scene.rule === undefined)
        problems.push("facts: needs the rule the bricks follow, sum or product");
      return;
    }
    const typed = scene as unknown as PyramidScene;
    const k = typed.rows.length;
    // Whatever the picture shows already must follow the rule.
    for (let i = 0; i < k - 1; i++)
      typed.rows[i]!.forEach((e, j) => {
        const v = numberOf(e);
        const a = numberOf(typed.rows[i + 1]![j]!);
        const b = numberOf(typed.rows[i + 1]![j + 1]!);
        if (v === undefined || a === undefined || b === undefined) return;
        if (apply(rule, a, b) !== v)
          problems.push(`rows[${i}][${j}]: ${v} is not the ${rule} of ${a} and ${b} under it`);
      });
    if (scene.facts === undefined || problems.length > before) return;
    if (!isObj(scene.facts)) {
      problems.push("facts: must hold values, row by row as rows");
      return;
    }
    only(scene.facts, ["values"], "facts", problems);
    const values = list(scene.facts.values, "facts.values", problems, k, k);
    if (values.length !== k) return;
    values.forEach((row, i) => {
      const width = typed.rows[i]?.length ?? 0;
      list(row, `facts.values[${i}]`, problems, width, width).forEach((v, j) => {
        int(v, `facts.values[${i}][${j}]`, problems, 0, 999999);
      });
    });
    if (problems.length > before) return;
    const known = values as number[][];
    typed.rows.forEach((row, i) => {
      row.forEach((e, j) => {
        const shown = numberOf(e);
        const v = known[i]![j]!;
        if (shown !== undefined && shown !== v)
          problems.push(`facts.values[${i}][${j}]: rows[${i}][${j}] shows ${shown}, not ${v}`);
        if (i === k - 1) return;
        const a = known[i + 1]![j]!;
        const b = known[i + 1]![j + 1]!;
        if (apply(rule, a, b) !== v)
          problems.push(
            `facts.values[${i}][${j}]: ${v} is not the ${rule} of ${a} and ${b} under it`,
          );
      });
    });
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as PyramidScene;
    const { w, shift, width, height } = layout(s);
    const bottom = s.rows[s.rows.length - 1]!.length;
    const base = s.color ?? "white";
    if (s.showRule && s.rule) {
      const key = pen.sub();
      drawKey(key, s.rule);
      pen.place(key, margin, margin);
    }
    s.rows.forEach((row, i) => {
      const y = margin + i * brickHeight;
      const left = margin + shift + ((bottom - row.length) * w) / 2;
      row.forEach((e, j) => {
        const x = left + j * w;
        const c = contentOf(e);
        const fill = c.fill ?? base;
        pen.el("rect", {
          class: "brick",
          x,
          y,
          width: w,
          height: brickHeight,
          rx: 5,
          fill: colors[fill].fill,
          stroke: ink,
          "stroke-width": outline,
          "stroke-linejoin": "round",
        });
        drawContent(pen, e, x + w / 2, y + brickHeight / 2, brickHeight, {
          base,
          ...(c.text !== undefined ? { text: textFor(c.text, w) } : {}),
        });
      });
    });
    return { width: width + 2 * margin, height: height + 2 * margin };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as PyramidScene;
    if (tongue.lang === "ru") return describeRu(s);
    const k = s.rows.length;
    const top = s.rows[0]!.length;
    const bottom = s.rows[k - 1]!.length;
    const total = s.rows.reduce((sum, row) => sum + row.length, 0);
    const out = [
      `A wall of ${total} bricks in ${k} rows, from ${bottom} at the bottom to ${top} at the top; each brick rests on two bricks of the row below.`,
    ];
    if (s.color && s.color !== "white") out.push(`The bricks are ${colors[s.color].word}.`);
    for (let i = k - 1; i >= 0; i--) {
      const words = s.rows[i]!.map(sayEntry).join(", ");
      const name =
        i === k - 1
          ? "The bottom row, from left to right"
          : i === 0
            ? top === 1
              ? "The top brick"
              : "The top row"
            : `The ${ordinal(k - i)} row from the bottom`;
      out.push(`${name}: ${words}.`);
    }
    if (s.showRule && s.rule)
      out.push(
        `A key at the top left shows the rule: the brick on two bricks a and b holds a ${sign[s.rule]} b.`,
      );
    return out.join(" ");
  },
};
