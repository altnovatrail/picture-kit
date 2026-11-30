import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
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
 */
export const faces = ["numbers", "quarters", "ticks"] as const;
export type Face = (typeof faces)[number];
export type Clock = {
  time?: string;
  ask?: boolean;
  digital?: boolean;
  label?: string;
  color?: ColorName;
};
export type ClockScene = { kind: "clock"; clocks: Clock[]; face?: Face };

const most = 6;
const perRow = 4;
const gap = 22;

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

/** across is how many clocks stand in a row: up to four, the rows as even as can be. */
function across(k: number): number {
  return Math.ceil(k / Math.ceil(k / perRow));
}

function radiusOf(k: number): number {
  const a = across(k);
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
): void {
  const w = width / 2;
  const tail = length * 0.16;
  pen.el("path", {
    d: `M${n(cx - w)} ${n(cy + tail)}L${n(cx - w * 0.7)} ${n(cy - length + w)}Q${n(cx)} ${n(cy - length - w * 0.6)} ${n(cx + w * 0.7)} ${n(cy - length + w)}L${n(cx + w)} ${n(cy + tail)}Z`,
    fill: ink,
    stroke: ink,
    "stroke-width": 1.5,
    "stroke-linejoin": "round",
    transform: `rotate(${n(turn)} ${n(cx)} ${n(cy)})`,
    class: name,
  });
}

function drawClock(pen: Pen, clock: Clock, face: Face, cx: number, cy: number, r: number): void {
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
  if (face !== "ticks") {
    const size = Math.max(14, r * 0.2);
    const rn = inner - Math.max(6, r * 0.11) - 6 - size * 0.7;
    const shown = face === "numbers" ? [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] : [12, 3, 6, 9];
    let numbers = "";
    for (const h of shown) {
      const a = (h * Math.PI) / 6;
      const x = cx + rn * Math.sin(a);
      const y = cy - rn * Math.cos(a) + size * 0.36;
      numbers += `<text x="${n(x)}" y="${n(y)}" font-size="${n(size)}" font-weight="700" text-anchor="middle" fill="${ink}" font-family="${esc(font)}">${h}</text>`;
    }
    pen.add(`<g class="numbers">${numbers}</g>`);
  }
  if (clock.ask) {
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
  hand(pen, cx, cy, r * 0.5, Math.max(6, r * 0.09), turn.hour, "hour");
  hand(pen, cx, cy, inner * 0.86, Math.max(4, r * 0.055), turn.minute, "minute");
  pen.el("circle", {
    cx,
    cy,
    r: Math.max(4, r * 0.06),
    fill: colors.red.fill,
    stroke: ink,
    "stroke-width": 2,
  });
}

// --- words -------------------------------------------------------------------

function hourWord(h: number): number {
  return h % 12 === 0 ? 12 : h % 12;
}

/** handsOf says where the hands of a time point, as a learner reads them. */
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

export const clock: Kind = {
  kind: "clock",
  members: ["kind", "clocks", "face"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    if (scene.face !== undefined) oneOf(scene.face, faces, "face", problems);
    list(scene.clocks, "clocks", problems, 1, most).forEach((c, i) => {
      const path = `clocks[${i}]`;
      if (!isObj(c)) {
        problems.push(`${path}: must be a clock with a time`);
        return;
      }
      only(c, ["time", "ask", "digital", "label", "color"], path, problems);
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
      if (c.label !== undefined) text(c.label, `${path}.label`, problems, 8);
      if (c.color !== undefined && !isColor(c.color))
        problems.push(`${path}.color: must be a colour: ${Object.keys(colors).join(", ")}`);
    });
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as ClockScene;
    const k = s.clocks.length;
    const a = across(k);
    const r = radiusOf(k);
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
      if (c.label) pen.text(cx, top + labelAt, c.label, { size: 18 });
    });
    return {
      width: margin * 2 + 4 + a * 2 * r + (a - 1) * gap,
      height: margin * 2 + rowsOf * rowH - 6,
    };
  },
  describe(scene: Obj) {
    const s = scene as unknown as ClockScene;
    const face =
      (s.face ?? "numbers") === "numbers"
        ? "with the numbers 1 to 12"
        : s.face === "quarters"
          ? "with only the numbers 12, 3, 6 and 9"
          : "with marks but no numbers";
    const one = (c: Clock) => {
      if (c.ask)
        return `no hands, a question mark in the middle${c.digital ? ", and ? in digits below" : ""}`;
      return `${c.time}: ${handsOf(c.time!)}${c.digital ? `; below it the time in digits, ${c.time}` : ""}`;
    };
    if (s.clocks.length === 1) {
      const c = s.clocks[0]!;
      return `A clock ${face}${c.label ? `, labelled ${c.label}` : ""}, showing ${one(c)}.`;
    }
    return `${s.clocks.length} clocks in a row, each ${face}. ${s.clocks
      .map((c, i) => `Clock ${c.label ?? i + 1}: ${one(c)}.`)
      .join(" ")}`;
  },
};
