import type { Tongue } from "../lang.ts";
import { agree, colorsRu, coloured, counted, listRu, noun, ordinalRu } from "../ru.ts";
import type { ColorName } from "../style.ts";
import { nounOf } from "../things.ts";
import { capital } from "../words.ts";
import {
  type BarEnd,
  type BarLabel,
  type BarPart,
  type BarsScene,
  type Brace,
  isAsk,
  isAskShare,
  type Move,
  type Panel,
  panelOf,
  panels,
  type Which,
} from "./bars-parts.ts";

/** The Russian words of a bar model: a bar is a полоска, a unit a доля, a brace a скобка. */

/** What the words tell of a bar: the colour of the whole of it, if it has one, and its parts. */
export type ToldBar = { color?: ColorName; parts: readonly BarPart[] };

/** How bars.ts writes a label in the scene's unit, and what it tells of a bar. */
export type Told = {
  label: (l: BarLabel, of?: string) => string;
  bar: (w: Which, i: number) => ToldBar;
};

/** runsOf counts the parts of a bar in their order, those of one colour with no label in one run. */
export function runsOf(parts: readonly BarPart[]): { part: BarPart; count: number }[] {
  const bare = (p: BarPart) => p.units === undefined && p.label === undefined && !p.dashed;
  const out: { part: BarPart; count: number }[] = [];
  for (const part of parts) {
    const last = out.at(-1);
    if (last && bare(part) && bare(last.part) && part.color === last.part.color) last.count++;
    else out.push({ part, count: 1 });
  }
  return out;
}

type Case = "nom" | "gen" | "acc" | "loc";
const strip = noun("f", "полоска", "полоски", "полосок", "полоски");
const stripOf: Record<Case, string> = {
  nom: "полоска",
  gen: "полоски",
  acc: "полоску",
  loc: "полоске",
};
const partOf: Record<Case, string> = { nom: "часть", gen: "части", acc: "часть", loc: "части" };
const part = noun("f", "часть", "части", "частей", "части");
const unit = noun("f", "доля", "доли", "долей", "доли");

/** nth is an ordinal of a feminine noun in a case: "первая", "первой", "первую", "первой". */
function nth(k: number, form: Case): string {
  const word = ordinalRu(k + 1, "f");
  if (form === "nom") return word;
  if (form === "gen" || form === "loc")
    return word === "третья" ? "третьей" : word.replace(/ая$/, "ой");
  return word === "третья" ? "третью" : word.replace(/ая$/, "ую");
}

/** say words a scene in Russian. */
export function sayRu(s: BarsScene, tongue: Tongue, told: Told): string {
  const said = (l: BarLabel, of?: string): string => {
    if (isAsk(l)) return "знак вопроса";
    if (!isAskShare(l)) return told.label(l, of);
    const from = of === undefined ? "" : ` от полоски «${tongue.own(of)}»`;
    return `знак вопроса вместо числа процентов${from}`;
  };

  /** barName names a bar: "полоска «Энн»", or by its place, "вторая полоска", or alone, "полоска". */
  const barName = (p: Panel, i: number, form: Case): string => {
    const { label } = p.bars[i]!;
    if (label !== undefined) return `${stripOf[form]} «${tongue.own(label)}»`;
    return p.bars.length === 1 ? stripOf[form] : `${nth(i, form)} ${stripOf[form]}`;
  };

  const sayPart = (p: BarPart): string => {
    const count = p.units ?? 1;
    const of = p.units === undefined ? part : unit;
    const adjectives = [
      ...(count > 1 ? ["равные"] : []),
      ...(p.dashed ? [count > 1 ? "пунктирные" : "пунктирная"] : []),
      ...(p.color ? [agree(colorsRu[p.color as ColorName], of, count)] : []),
    ];
    // After 5 and more, a Russian adjective is in the genitive: "5 равных долей".
    const many = count % 10 >= 2 && count % 10 <= 4 && (count < 12 || count > 14);
    const words = adjectives.map((w) => (count > 1 && !many ? w.replace(/ые$/, "ых") : w));
    const mark =
      p.label === undefined
        ? p.units === undefined
          ? " без подписи"
          : ""
        : isAsk(p.label) || isAskShare(p.label)
          ? ` со ${said(p.label, p.of).replace("знак", "знаком")}`
          : ` с подписью ${said(p.label, p.of)}`;
    const not = p.dashed ? ` (в полоске ${count > 1 ? "их" : "её"} нет)` : "";
    const head = p.units === undefined ? "" : `${count} `;
    const word = count === 1 ? of.one : counted(count, of).slice(String(count).length + 1);
    return `${head}${[...words, word].join(" ")}${mark}${not}`;
  };

  /** together says a run of parts of one colour with no label once: "3 части без подписи". */
  const together = (parts: readonly BarPart[]): string[] =>
    runsOf(parts).map(({ part: p, count }) => {
      if (count === 1) return sayPart(p);
      const of = p.color ? coloured(p.color as ColorName, part) : part;
      return `${counted(count, of)} без подписи`;
    });

  const sayBar = (w: Which, i: number): string => {
    const p = panelOf(s, w);
    const bar = p.bars[i]!;
    const thing = bar.thing ? ` (рядом ${nounOf(bar.thing).one})` : "";
    const shift = bar.offset === undefined ? "" : ", начинается правее левого края";
    const { color, parts: own } = told.bar(w, i);
    const parts = together(own);
    const points = (bar.points ?? []).flatMap((name, k) => {
      if (name === "") return [];
      const at =
        k === 0
          ? "в начале"
          : k === bar.parts.length
            ? "в конце"
            : `после ${nth(k - 1, "gen")} части`;
      return [`${name} ${at}`];
    });
    const named = points.length > 0 ? ` На ней отмечены точки: ${listRu(points)}.` : "";
    const of = parts.length > 1 ? " по порядку" : "";
    // A bar with no colour of its own is told by its parts alone.
    const head =
      color !== undefined
        ? `${capital(barName(p, i, "nom"))}${thing} ${colorsRu[color].f}${shift}${of && `,${of}`}`
        : shift
          ? `${capital(barName(p, i, "nom"))}${thing} начинается правее левого края, в ней${of}`
          : `${i === 1 && bar.label === undefined ? "Во" : "В"} ${barName(p, i, "loc")}${thing}${of}`;
    return `${head}: ${listRu(parts)}.${named}`;
  };

  const sayEnd = (p: Panel, [i, k]: BarEnd, form: "nom" | "gen"): string => {
    const start = form === "nom" ? "начало" : "начала";
    const end = form === "nom" ? "конец" : "конца";
    const name = barName(p, i, "gen");
    if (k === 0) return `${start} ${name}`;
    if (k === p.bars[i]!.parts.length) return `${end} ${name}`;
    return `${end} ${nth(k - 1, "gen")} части ${name}`;
  };

  const sayRun = (p: Panel, i: number, a: number, z: number): string => {
    if (a === 0 && z === p.bars[i]!.parts.length) return `всю ${barName(p, i, "acc")}`;
    const name = barName(p, i, "gen");
    if (z - a === 1) return `${nth(a, "acc")} ${partOf.acc} ${name}`;
    if (z - a === 2) return `${nth(a, "acc")} и ${nth(z - 1, "acc")} части ${name}`;
    return `части ${name} ${a === 1 ? "со" : "с"} ${nth(a, "gen")} по ${nth(z - 1, "acc")}`;
  };

  const sayBrace = (p: Panel, b: Brace): string => {
    const side = b.below ? "снизу" : "сверху";
    const shows = `показывает ${said(b.label, b.of)}`;
    if (b.from[0] === b.to[0])
      return `Скобка ${side} охватывает ${sayRun(p, b.from[0], b.from[1], b.to[1])} и ${shows}.`;
    return `Скобка ${side} идёт от ${sayEnd(p, b.from, "gen")} до ${sayEnd(p, b.to, "gen")} и ${shows}.`;
  };

  const sayPanel = (w: Which): string[] => {
    const p = panelOf(s, w);
    const out = p.bars.map((_, i) => sayBar(w, i));
    for (const b of p.braces ?? []) out.push(sayBrace(p, b));
    if (p.total)
      out.push(
        `Скобка справа охватывает вместе ${listRu(p.total.bars.map((i) => barName(p, i, "acc")))} и показывает ${said(p.total.label)}.`,
      );
    for (const line of p.lines ?? [])
      out.push(
        `Пунктирная линия показывает, что ${listRu(line.map((e) => sayEnd(p, e, "nom")))} стоят точно друг под другом.`,
      );
    return out;
  };

  const sayMove = (m: Move): string => {
    const from = m.from === undefined ? undefined : `из полоски «${tongue.own(m.from)}»`;
    const to = m.to === undefined ? undefined : `полоску «${tongue.own(m.to)}»`;
    const v = said(m.label);
    if (from !== undefined && to !== undefined) return `${from} в ${to} переходит ${v}`;
    return from === undefined ? `в ${to} добавляют ${v}` : `${from} убирают ${v}`;
  };

  const count = (p: Panel) => counted(p.bars.length, strip);
  const shifted = panels(s).some((w) => panelOf(s, w).bars.some((b) => b.offset !== undefined));
  const start = shifted
    ? "начинаются у левого края, если не сказано иначе"
    : "начинаются у левого края";
  const head = s.after
    ? `Схема из полосок в двух рисунках, «Было» и «Стало», в одном масштабе; полоски лежат одна под другой и ${start}. Было: ${count(s)}.`
    : s.bars.length === 1
      ? "Схема из одной полоски, части нарисованы в масштабе."
      : `Схема в масштабе: ${count(s)} одна под другой, ${start}.`;
  const out = [head, ...sayPanel("bars")];
  if (s.mean)
    out.push(
      `Пунктирная линия отмечает среднее для ${s.bars.length} полосок и показывает ${said(s.mean.label)}.`,
    );
  if (s.after) {
    if (s.moves) out.push(`Затем ${listRu(s.moves.map((m) => sayMove(m)))}.`);
    out.push(`Стало: ${count(s.after)}.`, ...sayPanel("after"));
  }
  return out.join(" ");
}
