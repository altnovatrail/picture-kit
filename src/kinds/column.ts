import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import type { Pen } from "../pen.ts";
import { isObj, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { counted, listRu, noun, ordinalRu } from "../ru.ts";
import { colors, ink, outline } from "../style.ts";
import { n } from "../svg.ts";
import { checkThing, drawThing, nounOf, sameThing, type Thing, wordOf } from "../things.ts";
import { article } from "../words.ts";
import { ordinal, plural, sayList } from "./magic-parts.ts";

/**
 * Column: a sum, a difference or a product written in columns, the units
 * lined up on the right, some digits hidden. A row is a text of cells (or a
 * whole number): a digit; a letter, drawn as itself or, when masks names it,
 * as the thing masks gives it; "_" an empty box; "*" a star; "?" the digit
 * the question asks. operands are the numbers above the line, the top one
 * first: 2 to 4 for "+", 2 for "-" and "×"; result is the number under it.
 * An operand holds at most 8 cells, the result and a partial at most 9, and
 * all the rows together take at most 9 columns. A product by a number of two
 * or more digits may show partials: one for each digit of the second operand
 * from its last, each one column further left, added under a line of their
 * own. carries writes small carried digits above the columns of a sum,
 * right-aligned, "." for none. facts may give every row in digits: the check
 * then proves that the shown digits agree, that a letter is one digit
 * wherever it stands and different letters are different digits, that the
 * arithmetic holds, and that the carries are the sum's.
 */
export const operators = ["+", "-", "×"] as const;
export type Operator = (typeof operators)[number];
export type Row = string | number;
export type ColumnScene = {
  kind: "column";
  operator: Operator;
  operands: Row[];
  result: Row;
  partials?: Row[];
  masks?: Record<string, Thing>;
  carries?: string;
  facts?: { operands: Row[]; result: Row; partials?: Row[] };
};

const widest = 8;
const mostColumns = 9;
const col = 46;
const rowHeight = 52;
const carryHeight = 26;
const digitSize = 30;

const signs: Record<Operator, string> = { "+": "+", "-": "−", "×": "×" };
const names: Record<Operator, { what: string; sign: string; result: string }> = {
  "+": { what: "An addition", sign: "a plus sign", result: "the sum" },
  "-": { what: "A subtraction", sign: "a minus sign", result: "the difference" },
  "×": { what: "A multiplication", sign: "a times sign", result: "the product" },
};
const places = [
  "units",
  "tens",
  "hundreds",
  "thousands",
  "ten thousands",
  "hundred thousands",
  "millions",
  "ten millions",
  "hundred millions",
];

const textOf = (row: Row): string => String(row);

/** cellsOf splits a row into its cells. */
const cellsOf = (row: Row): string[] => [...textOf(row)];

const isLetter = (c: string) => /^[A-Za-z]$/.test(c);

function checkRow(value: unknown, path: string, problems: Problems, most = widest): void {
  if (typeof value === "number") {
    if (!Number.isInteger(value) || value < 0)
      problems.push(`${path}: must be a whole number from 0, or a text of cells`);
    else if (String(value).length > most) problems.push(`${path}: at most ${most} digits`);
    return;
  }
  if (typeof value !== "string" || value === "") {
    problems.push(
      `${path}: must be a text of cells: digits, letters, "_" for an empty box, "*" for a star, "?" for the digit asked`,
    );
    return;
  }
  const bad = [...value].filter((c) => !/^[0-9A-Za-z_*?]$/.test(c));
  if (bad.length > 0)
    problems.push(
      `${path}: "${bad[0]}" is not a cell; a row holds digits, letters, "_" for an empty box, "*" for a star and "?" for the digit asked`,
    );
  if ([...value].length > most) problems.push(`${path}: at most ${most} cells`);
}

/** columnsOf is how many columns the rows take, the partials shifted. */
function columnsOf(s: ColumnScene): number {
  return Math.max(
    ...s.operands.map((r) => cellsOf(r).length),
    cellsOf(s.result).length,
    ...(s.partials ?? []).map((r, i) => cellsOf(r).length + i),
  );
}

/** The rows of a scene, each with the path a problem names it by. */
function rowsOf(s: ColumnScene): { row: Row; path: string }[] {
  return [
    ...s.operands.map((row, i) => ({ row, path: `operands[${i}]` })),
    ...(s.partials ?? []).map((row, i) => ({ row, path: `partials[${i}]` })),
    { row: s.result, path: "result" },
  ];
}

function digitsOf(value: unknown): string | undefined {
  if (typeof value === "number" && Number.isInteger(value) && value >= 0) return String(value);
  if (typeof value === "string" && /^[0-9]+$/.test(value)) return value;
  return undefined;
}

/** carriesOf works out the carries of a sum of digit rows: carries[j] goes into column j from the right. */
function carriesOf(rows: string[], columns: number): number[] {
  const out = [0];
  let carry = 0;
  for (let j = 0; j < columns - 1; j++) {
    let sum = carry;
    for (const r of rows) sum += Number(r[r.length - 1 - j] ?? "0");
    carry = Math.floor(sum / 10);
    out.push(carry);
  }
  return out;
}

function checkFacts(s: ColumnScene, facts: unknown, problems: Problems): void {
  if (!isObj(facts)) {
    problems.push("facts: must hold operands and result, in digits");
    return;
  }
  only(facts, ["operands", "result", "partials"], "facts", problems);
  const before = problems.length;
  const given: { shown: Row; digits: string; path: string }[] = [];
  const take = (value: unknown, shown: Row, path: string) => {
    const digits = digitsOf(value);
    const want = cellsOf(shown).length;
    if (digits === undefined || digits.length !== want) {
      problems.push(`${path}: must be the ${plural(want, "digit")} of the row it fills`);
      return;
    }
    if (digits.length > 1 && digits[0] === "0")
      problems.push(`${path}: a number of two or more digits does not start with 0`);
    given.push({ shown, digits, path });
  };
  const operands = list(
    facts.operands,
    "facts.operands",
    problems,
    s.operands.length,
    s.operands.length,
  );
  operands.forEach((v, i) => {
    take(v, s.operands[i]!, `facts.operands[${i}]`);
  });
  if (s.partials) {
    const partials = list(
      facts.partials,
      "facts.partials",
      problems,
      s.partials.length,
      s.partials.length,
    );
    partials.forEach((v, i) => {
      take(v, s.partials![i]!, `facts.partials[${i}]`);
    });
  } else if (facts.partials !== undefined)
    problems.push("facts.partials: the scene shows no partials");
  take(facts.result, s.result, "facts.result");
  if (problems.length > before) return;
  // Every shown digit agrees, and every letter is one digit.
  const letters = new Map<string, { digit: string; path: string }>();
  for (const { shown, digits, path } of given)
    cellsOf(shown).forEach((c, k) => {
      const d = digits[k]!;
      if (/[0-9]/.test(c) && c !== d)
        problems.push(
          `${path}: has ${d} in its ${ordinal(k + 1)} cell, where the picture shows ${c}`,
        );
      if (!isLetter(c)) return;
      const seen = letters.get(c);
      if (!seen) letters.set(c, { digit: d, path });
      else if (seen.digit !== d)
        problems.push(`${path}: makes ${c} ${d}, but ${seen.path} makes it ${seen.digit}`);
    });
  const byDigit = new Map<string, string>();
  for (const [letter, { digit }] of [...letters].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const other = byDigit.get(digit);
    if (other)
      problems.push(
        `facts: ${other} and ${letter} are both ${digit}; different letters stand for different digits`,
      );
    else byDigit.set(digit, letter);
  }
  if (problems.length > before) return;
  const value = (path: string) => BigInt(given.find((g) => g.path === path)!.digits);
  const result = value("facts.result");
  const ops = s.operands.map((_, i) => value(`facts.operands[${i}]`));
  const shownOp = signs[s.operator];
  const want =
    s.operator === "+"
      ? ops.reduce((a, b) => a + b, 0n)
      : s.operator === "-"
        ? ops[0]! - ops[1]!
        : ops[0]! * ops[1]!;
  if (want !== result)
    problems.push(`facts: ${ops.join(` ${shownOp} `)} is ${want}, not ${result}`);
  if (s.partials) {
    const multiplier = given.find((g) => g.path === "facts.operands[1]")!.digits;
    s.partials.forEach((_, i) => {
      const d = BigInt(multiplier[multiplier.length - 1 - i]!);
      const p = value(`facts.partials[${i}]`);
      if (ops[0]! * d !== p)
        problems.push(`facts.partials[${i}]: ${ops[0]} × ${d} is ${ops[0]! * d}, not ${p}`);
    });
  }
  if (s.operator === "+" && s.carries !== undefined) {
    const columns = columnsOf(s);
    const real = carriesOf(
      given.filter((g) => g.path.startsWith("facts.operands")).map((g) => g.digits),
      columns,
    );
    const shown = [...s.carries].reverse();
    for (let j = 1; j < columns; j++) {
      const c = shown[j] === undefined || shown[j] === "." ? 0 : Number(shown[j]);
      if (c !== real[j])
        problems.push(
          `carries: the sum carries ${real[j]} into the ${places[j]}, the picture shows ${c === 0 ? "none" : c}`,
        );
    }
  }
}

function sayCell(c: string, masks: Record<string, Thing> | undefined): string {
  if (/[0-9]/.test(c)) return c;
  if (c === "_") return "an empty box";
  if (c === "*") return "a star";
  if (c === "?") return "a question mark";
  const thing = masks?.[c];
  return thing === undefined ? `the letter ${c}` : article(wordOf(thing));
}

const namesRu: Record<Operator, { what: string; sign: string; result: string }> = {
  "+": { what: "Сложение", sign: "знак плюс", result: "сумма" },
  "-": { what: "Вычитание", sign: "знак минус", result: "разность" },
  "×": { what: "Умножение", sign: "знак умножения", result: "произведение" },
};
// The places in the case "над" takes: "над десятками".
const placesRu = [
  "единицами",
  "десятками",
  "сотнями",
  "тысячами",
  "десятками тысяч",
  "сотнями тысяч",
  "миллионами",
  "десятками миллионов",
  "сотнями миллионов",
];
const numberRu = noun("n", "число", "числа", "чисел", "числа");

function sayCellRu(c: string, masks: Record<string, Thing> | undefined, tongue: Tongue): string {
  if (/[0-9]/.test(c)) return c;
  if (c === "_") return "пустое окошко";
  if (c === "*") return "звёздочка";
  if (c === "?") return "знак вопроса";
  const thing = masks?.[c];
  return thing === undefined ? `буква ${c}` : nounOf(thing, tongue).one;
}

function describeRu(s: ColumnScene, tongue: Tongue): string {
  const name = namesRu[s.operator];
  const say = (r: Row) =>
    cellsOf(r)
      .map((c) => sayCellRu(c, s.masks, tongue))
      .join(", ");
  const k = s.operands.length;
  const out = [
    `${name.what} в столбик, единицы под единицами: ${counted(k, numberRu)} одно под другим, слева ${name.sign}, черта, под ней ${name.result}.`,
  ];
  if (s.operator === "-")
    out.push(`Уменьшаемое: ${say(s.operands[0]!)}.`, `Вычитаемое: ${say(s.operands[1]!)}.`);
  else
    s.operands.forEach((r, i) => {
      const place = ordinalRu(i + 1, "n");
      out.push(`${place[0]!.toUpperCase()}${place.slice(1)} число: ${say(r)}.`);
    });
  if (s.partials)
    out.push(
      `Под чертой неполные произведения, каждое на один столбец левее, слева знак плюс: ${s.partials
        .map((r, i) => `${ordinalRu(i + 1, "n")}: ${say(r)}`)
        .join("; ")}; под ними ещё одна черта.`,
    );
  out.push(`${name.result[0]!.toUpperCase()}${name.result.slice(1)}: ${say(s.result)}.`);
  if (s.carries) {
    const marks = [...s.carries]
      .reverse()
      .flatMap((c, j) => (c === "." ? [] : [`${c} над ${placesRu[j]}`]));
    out.push(`Над столбцами маленькие цифры переноса: ${listRu(marks)}.`);
  }
  return out.join(" ");
}

/** drawCell draws one cell of a row, centred at x, y. */
function drawCell(pen: Pen, c: string, x: number, y: number, masks: ColumnScene["masks"]): void {
  if (c === "_") {
    pen.el("rect", {
      class: "box",
      x: x - 16,
      y: y - 20,
      width: 32,
      height: 40,
      rx: 6,
      fill: colors.white.fill,
      stroke: ink,
      "stroke-width": outline,
    });
    return;
  }
  if (c === "*") {
    drawThing(pen, { shape: "star", color: "yellow" }, x, y, 40);
    return;
  }
  if (c === "?") {
    drawThing(pen, { ask: true }, x, y, 44);
    return;
  }
  const thing = masks?.[c];
  if (thing !== undefined) drawThing(pen, thing, x, y, 40);
  else pen.text(x, y, c, { size: digitSize });
}

export const column: Kind = {
  kind: "column",
  members: ["kind", "operator", "operands", "result", "partials", "masks", "carries", "facts"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    const operator = oneOf(scene.operator, operators, "operator", problems);
    const operands = list(scene.operands, "operands", problems, 2, 4);
    if (operator !== "+" && operands.length > 2)
      problems.push(`operands: ${names[operator].result.replace("the ", "a ")} has 2 numbers`);
    operands.forEach((r, i) => {
      checkRow(r, `operands[${i}]`, problems);
    });
    checkRow(scene.result, "result", problems, mostColumns);
    if (scene.partials !== undefined) {
      if (operator !== "×") problems.push("partials: only a product has partials");
      else {
        const second = operands[1];
        const k =
          typeof second === "string" || typeof second === "number" ? cellsOf(second).length : 0;
        if (k < 2)
          problems.push(
            "partials: a product by a one-digit number has none; its result is its only line",
          );
        else {
          const partials = Array.isArray(scene.partials) ? scene.partials : [];
          if (partials.length !== k)
            problems.push(
              `partials: must be a list of ${k} rows, one for each digit of operands[1]`,
            );
          partials.forEach((r, i) => {
            checkRow(r, `partials[${i}]`, problems, mostColumns);
          });
        }
      }
    }
    if (problems.length > before) return;
    const typed = scene as unknown as ColumnScene;
    const columns = columnsOf(typed);
    if (columns > mostColumns)
      problems.push(
        `partials: shifted one column further left each, they take ${columns} columns; at most ${mostColumns}`,
      );
    const used = new Set(rowsOf(typed).flatMap(({ row }) => cellsOf(row).filter(isLetter)));
    if (scene.masks !== undefined) {
      if (!isObj(scene.masks)) problems.push("masks: must map letters to things");
      else {
        const seen: { letter: string; thing: Thing }[] = [];
        for (const [letter, thing] of Object.entries(scene.masks)) {
          const path = `masks.${letter}`;
          if (!isLetter(letter)) {
            problems.push(`${path}: a mask is named by one letter of a row`);
            continue;
          }
          if (!used.has(letter)) problems.push(`${path}: no row holds the letter ${letter}`);
          if (
            typeof thing !== "string" &&
            !(isObj(thing) && ("ball" in thing || "shape" in thing))
          ) {
            problems.push(`${path}: must be an object id, a ball or a shape`);
            continue;
          }
          const before_ = problems.length;
          checkThing(thing, path, problems);
          if (problems.length > before_) continue;
          const twin = seen.find((one) => sameThing(one.thing, thing as Thing));
          if (twin)
            problems.push(
              `${path}: looks the same as masks.${twin.letter}; different letters need different things`,
            );
          seen.push({ letter, thing: thing as Thing });
        }
      }
    }
    if (scene.carries !== undefined) {
      const c = scene.carries;
      if (operator !== "+") problems.push("carries: only a sum shows carries");
      else if (typeof c !== "string" || !/^[1-9.]+$/.test(c))
        problems.push('carries: must be a text of carried digits 1 to 9, "." for none');
      else if (c.length > columns)
        problems.push(`carries: at most ${columns} places, one for each column`);
      else if (!c.endsWith("."))
        problems.push('carries: nothing is carried into the units column; end with "."');
    }
    if (scene.facts !== undefined && problems.length === before)
      checkFacts(typed, scene.facts, problems);
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as ColumnScene;
    const columns = columnsOf(s);
    const right = margin + (columns + 1) * col;
    const xOf = (j: number) => right - col / 2 - j * col;
    let y = margin;
    if (s.carries) {
      [...s.carries].reverse().forEach((c, j) => {
        if (c !== ".") pen.text(xOf(j), y + carryHeight / 2 + 2, c, { size: 17 });
      });
      y += carryHeight;
    }
    const row = (r: Row, shift: number) => {
      const cells = cellsOf(r);
      cells.forEach((c, k) => {
        drawCell(pen, c, xOf(cells.length - 1 - k + shift), y + rowHeight / 2, s.masks);
      });
      y += rowHeight;
    };
    const rule = () => {
      pen.el("path", {
        d: `M${n(margin + 4)} ${n(y + 5)}H${n(right - 4)}`,
        stroke: ink,
        "stroke-width": 3,
        "stroke-linecap": "round",
      });
      y += 12;
    };
    // A sign is drawn in strokes, not as text: fonts draw the minus heavier than the plus.
    const signAt = (sign: Operator, from: number, to: number) => {
      const x = margin + col / 2;
      const y0 = (from + to) / 2;
      const d =
        sign === "×"
          ? `M${n(x - 7.5)} ${n(y0 - 7.5)}L${n(x + 7.5)} ${n(y0 + 7.5)}M${n(x + 7.5)} ${n(y0 - 7.5)}L${n(x - 7.5)} ${n(y0 + 7.5)}`
          : sign === "+"
            ? `M${n(x - 10)} ${n(y0)}H${n(x + 10)}M${n(x)} ${n(y0 - 10)}V${n(y0 + 10)}`
            : `M${n(x - 10)} ${n(y0)}H${n(x + 10)}`;
      pen.el("path", {
        class: "sign",
        d,
        fill: "none",
        stroke: ink,
        "stroke-width": outline,
        "stroke-linecap": "round",
      });
    };
    const top = y;
    for (const r of s.operands) row(r, 0);
    signAt(s.operator, top + rowHeight / 2, y - rowHeight / 2);
    rule();
    if (s.partials) {
      const first = y;
      s.partials.forEach((r, i) => {
        row(r, i);
      });
      signAt("+", first + rowHeight / 2, y - rowHeight / 2);
      rule();
    }
    row(s.result, 0);
    return { width: right + margin, height: y + margin };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as ColumnScene;
    if (tongue.lang === "ru") return describeRu(s, tongue);
    const name = names[s.operator];
    const say = (r: Row) =>
      cellsOf(r)
        .map((c) => sayCell(c, s.masks))
        .join(", ");
    const k = s.operands.length;
    const out = [
      `${name.what} in columns, the units lined up on the right: ${plural(k, "number")} one under another with ${name.sign} at the left, a line, and ${name.result} under it.`,
    ];
    if (s.operator === "-")
      out.push(
        `The number on top: ${say(s.operands[0]!)}.`,
        `The number taken away: ${say(s.operands[1]!)}.`,
      );
    else
      s.operands.forEach((r, i) => {
        out.push(`The ${ordinal(i + 1)} number: ${say(r)}.`);
      });
    if (s.partials)
      out.push(
        `Under the line, the partial products, each one column further left, with a plus sign at the left: ${s.partials
          .map((r, i) => `the ${ordinal(i + 1)}: ${say(r)}`)
          .join("; ")}; then another line.`,
      );
    out.push(`${name.result[0]!.toUpperCase()}${name.result.slice(1)}: ${say(s.result)}.`);
    if (s.carries) {
      const marks = [...s.carries]
        .reverse()
        .flatMap((c, j) => (c === "." ? [] : [`${c} above the ${places[j]}`]));
      out.push(`Small carried digits stand above the columns: ${sayList(marks)}.`);
    }
    return out.join(" ");
  },
};
