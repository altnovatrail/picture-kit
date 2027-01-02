import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import type { Pen } from "../pen.ts";
import { isObj, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { counted, listRu, noun, ordinalRu } from "../ru.ts";
import { colors, ink, outline } from "../style.ts";
import { n } from "../svg.ts";
import { checkThing, drawThing, nounOf, sameThing, type Thing, wordOf } from "../things.ts";
import { article, capital } from "../words.ts";
import { ordinal, plural, sayList } from "./magic-parts.ts";

/**
 * Column: a sum, a difference or a product written in columns, the units
 * lined up on the right, or a division written out, some digits hidden. A row is a text of cells (or a
 * whole number): a digit; a letter, drawn as itself or, when masks names it,
 * as the thing masks gives it; "_" an empty box; "*" a star; "?" the digit
 * the question asks. operands are the numbers above the line, the top one
 * first: 2 to 4 for "+" and for "-", which takes every number but the top one away from that one, a
 * minus sign before each; 2 for "×" and "÷"; result is the number under it.
 * An operand holds at most 8 cells, the result and a partial at most 9, and
 * all the rows together take at most 9 columns. A product by a number of two
 * or more digits may show partials: one for each digit of the second operand
 * from its last, each one column further left, added under a line of their
 * own. carries writes small carried digits above the columns of a sum,
 * right-aligned, "." for none. facts may give every row in digits: the check
 * then proves that the shown digits agree, that a letter is one digit
 * wherever it stands and different letters are different digits, that the
 * arithmetic holds, and that the carries are the sum's.
 *
 * A division, "÷", leaves nothing over and stands on one line, "864 ÷ 12 = 72".
 * operands are the number shared, 2 to 6 cells, and the divisor, 1 or 2;
 * result is the answer, 1 to 4 cells and no more than the number shared; the
 * three take at most 8 cells together. partials and rests, both or neither,
 * write the work below the number shared, in its columns. partials are the
 * products taken away, one for each digit of the answer from its first; rests,
 * one fewer, are what each but the last leaves, with the next digit brought
 * down: of 864 ÷ 12 the partials are 84 and 24, and the one rest 24. The 0 left
 * at the end is not drawn. An answer of one digit has one partial and no rests,
 * left out or []. Refused with partials: a 0 in the answer, whose step takes
 * nothing away. A row of a division that shows a 0 before its other digits is
 * refused. facts then give the rests too.
 */
export const operators = ["+", "-", "×", "÷"] as const;
export type Operator = (typeof operators)[number];
export type Row = string | number;
export type ColumnScene = {
  kind: "column";
  operator: Operator;
  operands: Row[];
  result: Row;
  partials?: Row[];
  rests?: Row[];
  masks?: Record<string, Thing>;
  carries?: string;
  facts?: { operands: Row[]; result: Row; partials?: Row[]; rests?: Row[] };
};

const widest = 8;
const mostColumns = 9;
/** The most cells of a division: the number shared, the divisor, the answer, and all three. */
const mostShared = 6;
const mostDivisor = 2;
const mostAnswer = 4;
const mostLine = 8;
const col = 46;
const rowHeight = 52;
const carryHeight = 26;
const digitSize = 30;

const signs: Record<Operator, string> = { "+": "+", "-": "−", "×": "×", "÷": "÷" };
const names: Record<Operator, { what: string; sign: string; result: string }> = {
  "+": { what: "An addition", sign: "a plus sign", result: "the sum" },
  "-": { what: "A subtraction", sign: "a minus sign", result: "the difference" },
  "×": { what: "A multiplication", sign: "a times sign", result: "the product" },
  "÷": { what: "A division", sign: "a division sign", result: "the quotient" },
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
    ...(s.rests ?? []).map((row, i) => ({ row, path: `rests[${i}]` })),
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

/**
 * workOf works a division with nothing left over by hand: what is taken away for each digit of the
 * answer from its first, and what each but the last leaves with the next digit brought down.
 */
export function workOf(
  shared: string,
  divisor: number,
  answer: string,
): { partials: number[]; rests: number[] } {
  const partials: number[] = [];
  const rests: number[] = [];
  const first = shared.length - answer.length + 1;
  let left = Number(shared.slice(0, first));
  [...answer].forEach((digit, i) => {
    partials.push(Number(digit) * divisor);
    if (i === answer.length - 1) return;
    left = (left - partials[i]!) * 10 + Number(shared[first + i]);
    rests.push(left);
  });
  return { partials, rests };
}

function checkFacts(s: ColumnScene, facts: unknown, problems: Problems): void {
  if (!isObj(facts)) {
    problems.push("facts: must hold operands and result, in digits");
    return;
  }
  only(facts, ["operands", "result", "partials", "rests"], "facts", problems);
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
  for (const name of ["partials", "rests"] as const) {
    const shown = s[name] ?? [];
    if (shown.length > 0)
      list(facts[name], `facts.${name}`, problems, shown.length, shown.length).forEach((v, i) => {
        if (i < shown.length) take(v, shown[i]!, `facts.${name}[${i}]`);
      });
    else if (facts[name] !== undefined && !(Array.isArray(facts[name]) && facts[name].length === 0))
      problems.push(`facts.${name}: the scene shows no ${name}`);
  }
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
  if (s.operator === "÷") {
    checkDivided(s, ops, result, value, problems);
    return;
  }
  const shownOp = signs[s.operator];
  const want =
    s.operator === "+"
      ? ops.reduce((a, b) => a + b, 0n)
      : s.operator === "-"
        ? ops.reduce((a, b) => a - b)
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

/** checkDivided proves a division's facts: the answer times the divisor, and every row of the work. */
function checkDivided(
  s: ColumnScene,
  [shared, divisor]: readonly bigint[],
  answer: bigint,
  value: (path: string) => bigint,
  problems: Problems,
): void {
  if (answer * divisor! !== shared) {
    problems.push(
      `facts: ${shared} ÷ ${divisor} is not ${answer}, since ${answer} × ${divisor} is ${answer * divisor!}`,
    );
    return;
  }
  if (!s.partials) return;
  if (String(answer).includes("0")) {
    problems.push(`facts.result: ${zeroAnswer}`);
    return;
  }
  const work = workOf(String(shared), Number(divisor), String(answer));
  for (const name of ["partials", "rests"] as const)
    work[name].forEach((want, i) => {
      const given = value(`facts.${name}[${i}]`);
      if (given !== BigInt(want))
        problems.push(
          `facts.${name}[${i}]: ${name === "partials" ? "the division takes away" : "the division leaves, with the next digit brought down,"} ${want}, not ${given}`,
        );
    });
}

const zeroAnswer =
  "a 0 in the answer takes nothing away, and a division with partials has no row for that step";

/** checkFirst refuses a row of a division that shows a 0 as its first digit of two or more. */
function checkFirst(row: Row, path: string, problems: Problems): void {
  const cells = cellsOf(row);
  if (cells.length > 1 && cells[0] === "0")
    problems.push(`${path}: a number of two or more digits does not start with 0`);
}

/** checkDivision checks the rows of a division: their cells, and the room its work has. */
function checkDivision(scene: Obj, operands: readonly unknown[], problems: Problems): void {
  const before = problems.length;
  if (operands[0] !== undefined) checkRow(operands[0], "operands[0]", problems, mostShared);
  if (operands[1] !== undefined) checkRow(operands[1], "operands[1]", problems, mostDivisor);
  checkRow(scene.result, "result", problems, mostAnswer);
  if (problems.length > before || operands.length !== 2) return;
  operands.forEach((row, i) => {
    checkFirst(row as Row, `operands[${i}]`, problems);
  });
  checkFirst(scene.result as Row, "result", problems);
  const [shared, divisor] = operands.map((row) => cellsOf(row as Row).length);
  const answer = cellsOf(scene.result as Row);
  if (shared! < 2) problems.push("operands[0]: the number shared has at least 2 cells");
  if (answer.length > shared!)
    problems.push("result: the answer has no more cells than the number shared");
  const all = shared! + divisor! + answer.length;
  if (all > mostLine)
    problems.push(
      `operands: the number shared, the divisor and the answer take ${all} cells; at most ${mostLine}, so that the line fits a phone`,
    );
  if (scene.partials === undefined) {
    if (scene.rests !== undefined)
      problems.push("rests: a division shows them with its partials, or neither");
    return;
  }
  if (answer.includes("0")) problems.push(`result: ${zeroAnswer}`);
  const steps = answer.length;
  const rows = (name: "partials" | "rests", want: number, of: string, room: number) => {
    const drawn = scene[name];
    const given = Array.isArray(drawn) ? drawn : [];
    if (!Array.isArray(drawn) || drawn.length !== want)
      problems.push(`${name}: must be a list of ${plural(want, "row")}, one for ${of}`);
    given.slice(0, want).forEach((r, i) => {
      const path = `${name}[${i}]`;
      const good = problems.length;
      checkRow(r, path, problems);
      if (problems.length > good) return;
      if (cellsOf(r as Row).length <= room + i) {
        checkFirst(r as Row, path, problems);
        return;
      }
      problems.push(
        `${path}: at most ${plural(room + i, "cell")}, for it stands in the columns of the number shared`,
      );
    });
  };
  const first = shared! - steps + 1;
  rows("partials", steps, "each digit of the answer", first);
  if (steps > 1 || scene.rests !== undefined)
    rows("rests", steps - 1, "each digit of the answer but the last", first + 1);
}

function sayCell(c: string, masks: Record<string, Thing> | undefined): string {
  if (/[0-9]/.test(c)) return c;
  if (c === "_") return "an empty box";
  if (c === "*") return "a star";
  if (c === "?") return "a question mark";
  const thing = masks?.[c];
  return thing === undefined ? `the letter ${c}` : article(wordOf(thing));
}

function describeDivision(s: ColumnScene, say: (r: Row) => string): string {
  const out = [
    "A division written on one line: the number shared, a division sign, the divisor, an equals sign and the answer.",
    `The number shared: ${say(s.operands[0]!)}.`,
    `The divisor: ${say(s.operands[1]!)}.`,
    `The answer: ${say(s.result)}.`,
  ];
  if (s.partials)
    out.push(
      `Below the number shared, in its columns, the work from the top, a minus sign at the left of each number taken away: ${stepsOf(s, say, "taken away:", "a line", "left, with the next digit brought down:")}.`,
    );
  return out.join(" ");
}

const namesRu: Record<Operator, { what: string; sign: string; result: string }> = {
  "+": { what: "Сложение", sign: "знак плюс", result: "сумма" },
  "-": { what: "Вычитание", sign: "знак минус", result: "разность" },
  "×": { what: "Умножение", sign: "знак умножения", result: "произведение" },
  "÷": { what: "Деление", sign: "знак деления", result: "частное" },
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

/** stepsOf words the rows of a division's work from the top, a line under each number taken away but the last. */
function stepsOf(
  s: ColumnScene,
  say: (r: Row) => string,
  taken: string,
  line: string,
  left: string,
) {
  return (s.partials ?? [])
    .flatMap((r, i) => {
      const rest = s.rests?.[i];
      return [`${taken} ${say(r)}`, ...(rest === undefined ? [] : [line, `${left} ${say(rest)}`])];
    })
    .join("; ");
}

function describeDivisionRu(s: ColumnScene, say: (r: Row) => string): string {
  const out = [
    "Деление, записанное в строку: делимое, знак деления, делитель, знак равенства, частное.",
    `Делимое: ${say(s.operands[0]!)}.`,
    `Делитель: ${say(s.operands[1]!)}.`,
    `Частное: ${say(s.result)}.`,
  ];
  if (s.partials)
    out.push(
      `Под делимым, в его столбцах, запись деления сверху вниз, слева от каждого вычитаемого знак минус: ${stepsOf(s, say, "вычитаемое:", "черта", "остаток со снесённой цифрой:")}.`,
    );
  return out.join(" ");
}

function describeRu(s: ColumnScene, tongue: Tongue): string {
  const name = namesRu[s.operator];
  const say = (r: Row) =>
    cellsOf(r)
      .map((c) => sayCellRu(c, s.masks, tongue))
      .join(", ");
  if (s.operator === "÷") return describeDivisionRu(s, say);
  const k = s.operands.length;
  const out = [
    `${name.what} в столбик, единицы под единицами: ${counted(k, numberRu)} одно под другим, слева ${k > 2 && s.operator === "-" ? "перед каждым, кроме верхнего, " : ""}${name.sign}, черта, под ней ${name.result}.`,
  ];
  if (s.operator === "-")
    s.operands.forEach((r, i) => {
      const taken = k > 2 ? `${capital(ordinalRu(i, "n"))} вычитаемое` : "Вычитаемое";
      out.push(`${i === 0 ? "Уменьшаемое" : taken}: ${say(r)}.`);
    });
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

/** drawRule draws the line under a number, from x1 to x2. */
function drawRule(pen: Pen, x1: number, x2: number, y: number): void {
  pen.el("path", {
    d: `M${n(x1)} ${n(y)}H${n(x2)}`,
    stroke: ink,
    "stroke-width": 3,
    "stroke-linecap": "round",
  });
}

/** drawSign draws a sign in strokes, not as text: fonts draw the minus heavier than the plus. */
function drawSign(pen: Pen, sign: Operator | "=", x: number, y: number, half = 10): void {
  const across = (at: number) => `M${n(x - half)} ${n(at)}H${n(x + half)}`;
  const d = {
    "×": `M${n(x - 7.5)} ${n(y - 7.5)}L${n(x + 7.5)} ${n(y + 7.5)}M${n(x + 7.5)} ${n(y - 7.5)}L${n(x - 7.5)} ${n(y + 7.5)}`,
    "+": `${across(y)}M${n(x)} ${n(y - 10)}V${n(y + 10)}`,
    "-": across(y),
    "÷": across(y),
    "=": `${across(y - 5)}${across(y + 5)}`,
  }[sign];
  pen.el("path", {
    class: "sign",
    d,
    fill: "none",
    stroke: ink,
    "stroke-width": outline,
    "stroke-linecap": "round",
  });
  if (sign !== "÷") return;
  for (const cy of [y - 8, y + 8]) pen.el("circle", { cx: n(x), cy: n(cy), r: 2.4, fill: ink });
}

/** The room left of the number shared for the minus signs of the work. */
const minusRoom = 26;

/** drawDivision draws a division on one line and its work below the number shared, in its columns. */
function drawDivision(s: ColumnScene, pen: Pen): { width: number; height: number } {
  const left = margin + (s.partials ? minusRoom : 0);
  const xOf = (c: number) => left + (c + 0.5) * col;
  let y = margin;
  const row = (r: Row, from: number) => {
    cellsOf(r).forEach((c, k) => {
      drawCell(pen, c, xOf(from + k), y + rowHeight / 2, s.masks);
    });
  };
  const [shared, divisor] = s.operands.map((r) => cellsOf(r).length) as [number, number];
  const answer = cellsOf(s.result).length;
  row(s.operands[0]!, 0);
  drawSign(pen, "÷", xOf(shared), y + rowHeight / 2);
  row(s.operands[1]!, shared + 1);
  drawSign(pen, "=", xOf(shared + 1 + divisor), y + rowHeight / 2);
  row(s.result, shared + divisor + 2);
  y += rowHeight;
  // Each step ends one column further right, the first under as much of the number shared as its
  // first digit of the answer takes; from is where the number above starts.
  let from = 0;
  s.partials?.forEach((r, i) => {
    const end = shared - answer + i + 1;
    const start = end - cellsOf(r).length;
    const low = Math.min(from, start);
    drawSign(pen, "-", left + low * col - minusRoom / 2, y, 8);
    row(r, start);
    y += rowHeight;
    const rest = s.rests?.[i];
    if (rest === undefined) return;
    drawRule(pen, left + low * col + 4, left + end * col - 4, y + 5);
    y += 12;
    from = end + 1 - cellsOf(rest).length;
    row(rest, from);
    y += rowHeight;
  });
  return { width: left + (shared + divisor + answer + 2) * col + margin, height: y + margin };
}

export const column: Kind = {
  kind: "column",
  members: [
    ...["kind", "operator", "operands", "result", "partials", "rests", "masks", "carries", "facts"],
  ],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    const operator = oneOf(scene.operator, operators, "operator", problems);
    const operands = list(scene.operands, "operands", problems, 2, 4);
    if (operator !== "+" && operator !== "-" && operands.length > 2)
      problems.push(`operands: ${names[operator].result.replace("the ", "a ")} has 2 numbers`);
    if (operator !== "÷" && scene.rests !== undefined)
      problems.push("rests: only a division has rests");
    if (operator === "÷") checkDivision(scene, operands, problems);
    else {
      operands.forEach((r, i) => {
        checkRow(r, `operands[${i}]`, problems);
      });
      checkRow(scene.result, "result", problems, mostColumns);
    }
    if (operator !== "÷" && scene.partials !== undefined) {
      if (operator !== "×") problems.push("partials: only a product or a division has partials");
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
    // A division keeps to its own line, checked above.
    const columns = operator === "÷" ? 0 : columnsOf(typed);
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
    if (s.operator === "÷") return drawDivision(s, pen);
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
      drawRule(pen, margin + 4, right - 4, y + 5);
      y += 12;
    };
    const signAt = (sign: Operator, from: number, to: number) =>
      drawSign(pen, sign, margin + col / 2, (from + to) / 2);
    const top = y;
    for (const r of s.operands) row(r, 0);
    // A sign in the middle of the numbers adds them all; a minus takes away the one number after it.
    if (s.operator === "-")
      for (let i = 1; i < s.operands.length; i++)
        signAt("-", top + (i - 0.5) * rowHeight, top + (i + 0.5) * rowHeight);
    else signAt(s.operator, top + rowHeight / 2, y - rowHeight / 2);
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
    if (s.operator === "÷") return describeDivision(s, say);
    const k = s.operands.length;
    const out = [
      `${name.what} in columns, the units lined up on the right: ${plural(k, "number")} one under another with ${name.sign} at the left${k > 2 && s.operator === "-" ? " of each but the top one" : ""}, a line, and ${name.result} under it.`,
    ];
    if (s.operator === "-")
      s.operands.forEach((r, i) => {
        const taken = k > 2 ? `The ${ordinal(i)} number taken away` : "The number taken away";
        out.push(`${i === 0 ? "The number on top" : taken}: ${say(r)}.`);
      });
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
