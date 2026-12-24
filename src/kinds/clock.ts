import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, nameOf, type Tongue } from "../lang.ts";
import type { Pen } from "../pen.ts";
import { isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { type ColorName, colors, font, ink, isColor, outline } from "../style.ts";
import { esc, n } from "../svg.ts";

/**
 * A clock: one to six analog clock faces, up to four in a row, each showing a time with
 * an hour hand and a minute hand, or a "?" where the time is asked. The
 * minute hand turns 6 degrees a minute and the hour hand 30 degrees an hour
 * and half a degree a minute, so the hour hand stands between the hours as
 * on a real clock. A clock may show its time in digits below, and a label.
 * A mirrored clock is the clock as a mirror shows it: the face, its numbers
 * and its hands turned left for right, its time the time of the real clock.
 * The hour hand is short, wide and red, the minute hand long, thin and ink, so
 * that a child tells them apart at half past, when both point down; both lie
 * under the numbers, each number in a white rim, so that no hand hides the
 * number it points at.
 */
export const faces = ["numbers", "quarters", "ticks"] as const;
export type Face = (typeof faces)[number];
export type Clock = {
  time?: string;
  ask?: boolean;
  digital?: boolean;
  label?: string;
  color?: ColorName;
  mirror?: boolean;
};
export type ClockScene = { kind: "clock"; clocks: Clock[]; face?: Face };

const most = 6;
const perRow = 4;
/** How many clocks stand in a row on a narrow sheet, where four in one show numbers too small to read. */
const perNarrowRow = 2;
const gap = 12;
/** Half a digit's width on a face, and half its height, for each pixel of the numbers' size. */
const digitWidth = 0.3;
const digitHeight = 0.37;
/**
 * The hour hand's colour: red, at least 3:1 against both the white face and the ink of the
 * minute hand, so that the two hands differ by colour as well as by size.
 */
export const hourColor = colors.red.fill;

/** parse reads "H:MM", H from 0 to 23 and MM from 00 to 59. */
export function parse(time: string): { h: number; m: number } | undefined {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!match) return undefined;
  const h = Number(match[1]);
  const m = Number(match[2]);
  return h <= 23 && m <= 59 ? { h, m } : undefined;
}

/** angles are the turns of the hands from 12, clockwise, in degrees. */
export function angles(time: string): { hour: number; minute: number } {
  const { h, m } = parse(time)!;
  return { hour: (h % 12) * 30 + m * 0.5, minute: m * 6 };
}

/** across is how many clocks stand in a row: up to four, two on a narrow sheet, the rows as even as can be. */
function across(k: number, narrow: boolean): number {
  return Math.ceil(k / Math.ceil(k / (narrow ? perNarrowRow : perRow)));
}

function radiusOf(k: number, narrow: boolean): number {
  const a = across(k, narrow);
  return Math.min(84, Math.floor((616 - (a - 1) * gap) / a / 2) - 2);
}

function hand(
  pen: Pen,
  cx: number,
  cy: number,
  length: number,
  width: number,
  turn: number,
  name: string,
  fill: string,
): void {
  const w = width / 2;
  const tail = length * 0.16;
  pen.el("path", {
    d: `M${n(cx - w)} ${n(cy + tail)}L${n(cx - w * 0.7)} ${n(cy - length + w)}Q${n(cx)} ${n(cy - length - w * 0.6)} ${n(cx + w * 0.7)} ${n(cy - length + w)}L${n(cx + w)} ${n(cy + tail)}Z`,
    fill,
    stroke: ink,
    "stroke-width": 1.5,
    "stroke-linejoin": "round",
    transform: `rotate(${n(turn)} ${n(cx)} ${n(cy)})`,
    class: name,
  });
}

function drawClock(pen: Pen, clock: Clock, face: Face, cx: number, cy: number, r: number): void {
  // A mirror turns everything left for right about the clock's upright middle line, the
  // numbers' glyphs too; the "?" of an asked clock stays readable, so it is drawn outside.
  if (clock.mirror) pen.add(`<g class="mirror" transform="translate(${n(2 * cx)} 0) scale(-1 1)">`);
  const c = colors[clock.color ?? "blue"];
  const rim = Math.max(6, r * 0.09);
  const inner = r - rim;
  pen.el("circle", { cx, cy, r, fill: c.fill, stroke: ink, "stroke-width": outline });
  pen.el("circle", { cx, cy, r: inner, fill: "#ffffff", stroke: ink, "stroke-width": outline });
  for (let i = 0; i < 60; i++) {
    const big = i % 5 === 0;
    const a = (i * Math.PI) / 30;
    const r1 = inner - 3;
    const r2 = r1 - (big ? Math.max(6, r * 0.11) : Math.max(3, r * 0.05));
    pen.el("path", {
      d: `M${n(cx + r1 * Math.sin(a))} ${n(cy - r1 * Math.cos(a))}L${n(cx + r2 * Math.sin(a))} ${n(cy - r2 * Math.cos(a))}`,
      stroke: ink,
      "stroke-width": big ? 3 : 1.5,
      "stroke-linecap": "round",
      class: "tick",
    });
  }
  let numbers = "";
  if (face !== "ticks") {
    const size = Math.max(14, r * 0.2);
    // Each number stands as near the hour marks as its box lets it, the box as wide as its
    // digits and as tall as a digit, a few pixels inside the marks: so 12 stands higher than 11
    // and 1, and the two-digit numbers at the top keep apart at every size a face is drawn at.
    const ring = inner - Math.max(6, r * 0.11) - 6;
    const shown = face === "numbers" ? [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] : [12, 3, 6, 9];
    for (const h of shown) {
      const a = (h * Math.PI) / 6;
      const half = { x: String(h).length * digitWidth * size, y: digitHeight * size };
      const rn = ring - half.x * Math.abs(Math.sin(a)) - half.y * Math.abs(Math.cos(a));
      const x = cx + rn * Math.sin(a);
      const y = cy - rn * Math.cos(a) + size * 0.36;
      numbers += `<text x="${n(x)}" y="${n(y)}" font-size="${n(size)}" font-weight="700" text-anchor="middle" fill="${ink}" stroke="#ffffff" stroke-width="4" stroke-linejoin="round" paint-order="stroke" font-family="${esc(font)}">${h}</text>`;
    }
  }
  // The numbers lie over the hands, a white rim round each, so that a hand never hides one.
  const showNumbers = () => {
    if (numbers) pen.add(`<g class="numbers">${numbers}</g>`);
  };
  if (clock.ask) {
    showNumbers();
    if (clock.mirror) pen.add("</g>");
    const q = r * 0.3;
    pen.el("circle", {
      cx,
      cy,
      r: q,
      fill: "#ffffff",
      stroke: ink,
      "stroke-width": 2,
      "stroke-dasharray": "5 4",
    });
    pen.text(cx, cy, "?", { size: q * 1.3 });
    return;
  }
  const turn = angles(clock.time!);
  hand(pen, cx, cy, r * 0.46, Math.max(8, r * 0.12), turn.hour, "hour", hourColor);
  hand(pen, cx, cy, inner * 0.86, Math.max(3, r * 0.04), turn.minute, "minute", ink);
  pen.el("circle", {
    cx,
    cy,
    r: Math.max(4, r * 0.05),
    fill: ink,
    stroke: ink,
    "stroke-width": 2,
  });
  showNumbers();
  if (clock.mirror) pen.add("</g>");
}

// --- words -------------------------------------------------------------------

function hourWord(h: number): number {
  return h % 12 === 0 ? 12 : h % 12;
}

/**
 * handsOf says where the hands of a time point, and never the time: reading it off the hands is what
 * a task asks, of a learner who hears the words as of one who sees the picture.
 */
export function handsOf(time: string): string {
  const { h, m } = parse(time)!;
  const at = hourWord(h);
  const next = hourWord(h + 1);
  const hour =
    m === 0
      ? `the hour hand points at ${at}`
      : `the hour hand is ${m === 30 ? "halfway " : ""}between ${at} and ${next}`;
  const mark = m / 5;
  const minute =
    m % 5 === 0
      ? `the minute hand points at ${mark === 0 ? 12 : mark}`
      : `the minute hand points between ${Math.floor(mark) === 0 ? 12 : Math.floor(mark)} and ${Math.ceil(mark) === 12 ? 12 : Math.ceil(mark)}, at minute ${m}`;
  return `${minute}, ${hour}`;
}

/** mirrored is the time a clock seems to show in a mirror: the hands turned left for right. */
export function mirrored(time: string): string {
  const { h, m } = parse(time)!;
  const seen = (720 - ((h % 12) * 60 + m)) % 720;
  const hours = Math.floor(seen / 60);
  return `${hours === 0 ? 12 : hours}:${String(seen % 60).padStart(2, "0")}`;
}

const mirrorFace: Record<Face, string> = {
  numbers:
    ": its numbers are drawn back to front and run anticlockwise, 12 at the top, 3 on the left, 6 at the bottom and 9 on the right;",
  quarters:
    ": its numbers are drawn back to front, 12 at the top, 3 on the left, 6 at the bottom and 9 on the right;",
  ticks: ";",
};

/** handsRu says where the hands of a time point, in Russian. */
export function handsRu(time: string): string {
  const { h, m } = parse(time)!;
  const at = hourWord(h);
  const next = hourWord(h + 1);
  const hour =
    m === 0
      ? `часовая стрелка указывает на ${at}`
      : `часовая стрелка — ${m === 30 ? "посередине " : ""}между ${at} и ${next}`;
  const mark = m / 5;
  const minute =
    m % 5 === 0
      ? `минутная стрелка указывает на ${mark === 0 ? 12 : mark}`
      : `минутная стрелка — между ${Math.floor(mark) === 0 ? 12 : Math.floor(mark)} и ${Math.ceil(mark) === 12 ? 12 : Math.ceil(mark)}, на ${m}-й минуте`;
  return `${minute}, ${hour}`;
}

const mirrorFaceRu: Record<Face, string> = {
  numbers:
    ": цифры нарисованы зеркально и идут против часовой стрелки, 12 сверху, 3 слева, 6 снизу и 9 справа;",
  quarters: ": цифры нарисованы зеркально, 12 сверху, 3 слева, 6 снизу и 9 справа;",
  ticks: ";",
};

/** Clocks are counted in Russian by the collective numeral: «двое часов». */
const howManyRu = ["", "", "Двое", "Трое", "Четверо", "Пятеро", "Шестеро"];

/**
 * clocksOf names the clocks of a label: a name in the genitive, «Часы Тома»; a word in quotes,
 * «Часы «начало»»; a letter or a number as it stands, «Часы A».
 */
function clocksOf(label: string, tongue: Tongue): string {
  const name = nameOf(label);
  if (name) return `Часы ${name.ru.gen}`;
  const own = tongue.own(label);
  return `Часы ${/\p{L}{2}/u.test(own) ? `«${own}»` : own}`;
}

function describeRu(s: ClockScene, tongue: Tongue): string {
  const face =
    (s.face ?? "numbers") === "numbers"
      ? "с цифрами от 1 до 12"
      : s.face === "quarters"
        ? "только с цифрами 12, 3, 6 и 9"
        : "с делениями без цифр";
  const one = (c: Clock, head: string) => {
    if (c.mirror) {
      const seen = c.ask
        ? "стрелок нет, в середине знак вопроса"
        : `${handsRu(mirrored(c.time!))}, места названы как на обычных часах`;
      return `${head} в зеркале${mirrorFaceRu[s.face ?? "numbers"]} ${seen}`;
    }
    if (c.ask)
      return `${head}: стрелок нет, в середине знак вопроса${c.digital ? ", а под часами вместо цифр знак ?" : ""}`;
    return `${head}: ${handsRu(c.time!)}${c.digital ? `; под часами время цифрами, ${c.time}` : ""}`;
  };
  if (s.clocks.length === 1) {
    const c = s.clocks[0]!;
    return `${one(c, `${c.label ? clocksOf(c.label, tongue) : "Часы"} ${face}${c.mirror ? "," : ""}`)}.`;
  }
  const rows = Math.ceil(s.clocks.length / across(s.clocks.length, tongue.narrow));
  const where = rows > 1 ? `в ${rows} ряда, по рядам, слева направо` : "в ряд";
  return `${howManyRu[s.clocks.length]} часов ${where}, все ${face}. ${s.clocks
    .map((c, i) => `${one(c, c.label ? clocksOf(c.label, tongue) : `Часы ${i + 1}`)}.`)
    .join(" ")}`;
}

export const clock: Kind = {
  kind: "clock",
  members: ["kind", "clocks", "face"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    if (scene.face !== undefined) oneOf(scene.face, faces, "face", problems);
    list(scene.clocks, "clocks", problems, 1, most).forEach((c, i) => {
      const path = `clocks[${i}]`;
      if (!isObj(c)) {
        problems.push(`${path}: must be a clock with a time`);
        return;
      }
      only(c, ["time", "ask", "digital", "label", "color", "mirror"], path, problems);
      if (c.ask !== undefined && c.ask !== true)
        problems.push(`${path}.ask: must be true, or left out`);
      if (c.ask === true) {
        if (c.time !== undefined) problems.push(`${path}.time: an asked clock shows no time`);
      } else if (typeof c.time !== "string" || parse(c.time) === undefined)
        problems.push(
          `${path}.time: must be a time "H:MM", hours 0 to 23, minutes 00 to 59, or ask: true`,
        );
      if (c.digital !== undefined && typeof c.digital !== "boolean")
        problems.push(`${path}.digital: must be true or false`);
      if (c.mirror !== undefined && typeof c.mirror !== "boolean")
        problems.push(`${path}.mirror: must be true or false`);
      if (c.mirror === true && c.digital === true)
        problems.push(
          `${path}.digital: a mirrored clock shows no digits; draw the clock as it is beside it for that`,
        );
      if (c.label !== undefined) text(c.label, `${path}.label`, problems, 8);
      if (c.color !== undefined && !isColor(c.color))
        problems.push(`${path}.color: must be a colour: ${Object.keys(colors).join(", ")}`);
    });
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as ClockScene;
    const k = s.clocks.length;
    const { narrow } = pen.tongue;
    const a = across(k, narrow);
    const r = radiusOf(k, narrow);
    const digital = s.clocks.some((c) => c.digital);
    const labelled = s.clocks.some((c) => c.label);
    // One row: the clock, its digits below, its label below them.
    const digitsAt = 2 * r + 2 + 8 + 20;
    const labelAt = 2 * r + 2 + 8 + (digital ? 46 : 0) + 16;
    const rowH = 2 * r + 2 + 8 + (digital ? 46 : 0) + (labelled ? 34 : 0) + 6;
    const rowsOf = Math.ceil(k / a);
    s.clocks.forEach((c, i) => {
      const row = Math.floor(i / a);
      const inRow = Math.min(a, k - row * a);
      const shift = ((a - inRow) * (2 * r + gap)) / 2;
      const cx = margin + 2 + r + (i % a) * (2 * r + gap) + shift;
      const top = margin + row * rowH;
      drawClock(pen, c, s.face ?? "numbers", cx, top + r + 2, r);
      if (c.digital) {
        const words = c.ask ? "?" : c.time!;
        const w = Math.max(64, words.length * 15 + 22);
        pen.el("rect", {
          x: cx - w / 2,
          y: top + digitsAt - 18,
          width: w,
          height: 36,
          rx: 8,
          fill: colors.black.fill,
          stroke: ink,
          "stroke-width": outline,
        });
        pen.text(cx, top + digitsAt, words, { size: 22, fill: colors.yellow.fill });
      }
      if (c.label) pen.text(cx, top + labelAt, pen.tongue.own(c.label), { size: 18 });
    });
    return {
      width: margin * 2 + 4 + a * 2 * r + (a - 1) * gap,
      height: margin * 2 + rowsOf * rowH - 6,
    };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as ClockScene;
    if (tongue.lang === "ru") return describeRu(s, tongue);
    const face =
      (s.face ?? "numbers") === "numbers"
        ? "with the numbers 1 to 12"
        : s.face === "quarters"
          ? "with only the numbers 12, 3, 6 and 9"
          : "with marks but no numbers";
    const one = (c: Clock) => {
      if (c.mirror) {
        // The words say what the mirror shows, so that the real time is worked out, not read.
        const seen = c.ask
          ? "no hands, a question mark in the middle"
          : `${handsOf(mirrored(c.time!))}, the places named as on an ordinary clock`;
        return `seen in a mirror${mirrorFace[s.face ?? "numbers"]} ${seen}`;
      }
      if (c.ask)
        return `no hands, a question mark in the middle${c.digital ? ", and ? in digits below" : ""}`;
      return `${handsOf(c.time!)}${c.digital ? `; below it the time in digits, ${c.time}` : ""}`;
    };
    if (s.clocks.length === 1) {
      const c = s.clocks[0]!;
      return `A clock ${face}${c.label ? `, labelled ${c.label}` : ""}, ${one(c)}.`;
    }
    const rows = Math.ceil(s.clocks.length / across(s.clocks.length, tongue.narrow));
    const where = rows > 1 ? `in ${rows} rows, read row by row, from the left` : "in a row";
    return `${s.clocks.length} clocks ${where}, each ${face}. ${s.clocks
      .map((c, i) => `Clock ${c.label ?? i + 1}: ${one(c)}.`)
      .join(" ")}`;
  },
};
