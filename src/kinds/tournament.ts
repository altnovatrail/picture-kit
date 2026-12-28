import { SceneError } from "../error.ts";
import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import { names } from "../names.ts";
import { objects } from "../objects.ts";
import { type Pen, textWidth } from "../pen.ts";
import { type Obj, only, type Problems } from "../read.ts";
import { colorsRu, counted as countRu, listRu, noun } from "../ru.ts";
import { colors, faint, ink, outline, soft, textOn } from "../style.ts";
import { n } from "../svg.ts";
import { lettersWidth, nounOf } from "../things.ts";
import { article, capital, listOf } from "../words.ts";
import { label as drawLabel } from "./plane-parts.ts";
import { ownShort } from "./spoken.ts";
import {
  type Cell,
  checkPlaying,
  fillings,
  goalsOf,
  labelMost,
  labelOf,
  pointsOf,
  sayCell,
  type Table,
  type TournamentScene,
  tableOf,
} from "./tournament-parts.ts";

export type { TournamentScene } from "./tournament-parts.ts";

/**
 * Tournament: the table of a round robin, in which every team played every other team once, or,
 * where the scene is `playing`, plays it: an empty cell is a game not played yet.
 * The teams head the rows and the columns in the same order; the cell of a row and a column shows
 * the game of the row's team against the column's — the points it got, by the rule of the
 * tournament (3, 1 and 0 for a win, a draw and a loss; or 2, 1 and 0; or 1, ½ and 0, as in
 * chess), how it did ("W", "D" or "L"), or the score, its own goals first —, and the cells where
 * a team meets itself are shaded. A cell may be empty, or hold the "?" a question asks; a column
 * of points, and for scores a column of goals scored and let in, may follow, each with empty
 * cells or a "?". The check proves the table holds together: a game shows the same from either
 * side, and the empty games can be filled so that every points and goals shown add up.
 */
const narrowest = 54;
/** The widest a picture may be. */
const widest = 640;
const cellH = 42;
const sideW = 76;
/** The widest a table lies on a phone's sheet with its columns' names along them, and a column's width else. */
const phoneWide = 480;
const turnedW = 44;
const textSize = 20;
const headSize = 17;
const thingSize = 26;

function checkTotals(t: Table, problems: Problems): void {
  const keeps = t.points.some((p) => p !== undefined) || t.goals.some((g) => g !== undefined);
  if (!keeps || fillings(t).length > 0) return;
  // A team whose games all show gives its own reason; the rest share one.
  for (let i = 0; i < t.n; i++) {
    const full = t.erased.every(([a, b]) => a !== i && b !== i);
    if (!full) continue;
    const filled = t.games.map((row) => row.map((g) => g!));
    const p = t.points[i];
    if (p !== undefined && pointsOf(t, filled, i) !== p) {
      problems.push(
        `points[${i}]: says ${sayCell(p)}, but the games of row ${t.labels[i]} give ${sayCell(pointsOf(t, filled, i))}`,
      );
      return;
    }
    const g = t.goals[i];
    const own = t.show === "goals" ? goalsOf(t, filled, i) : undefined;
    if (g !== undefined && own && (own[0] !== g[0] || own[1] !== g[1])) {
      problems.push(
        `goals[${i}]: says ${g[0]}:${g[1]}, but the games of row ${t.labels[i]} give ${own[0]}:${own[1]}`,
      );
      return;
    }
  }
  problems.push("cells: no way of filling the empty cells makes the points and the goals add up");
}

/** labelsIn are the teams' labels as the picture writes them. */
const labelsIn = (s: TournamentScene, tongue: Tongue): string[] =>
  s.teams.map((t, i) =>
    ownShort(
      tongue,
      labelOf(t),
      labelMost,
      typeof t === "string" ? `teams[${i}]` : `teams[${i}].label`,
    ),
  );

/**
 * Layout is the sizes of a table. Its columns' names lie along their columns or, turned, stand up in
 * them: on a phone's sheet a table with long names is turned, its columns as narrow as their cells.
 */
type Layout = {
  turned: boolean;
  sideW: number;
  cellW: number;
  headW: number;
  headH: number;
  cols: ("points" | "goals")[];
};

function layoutOf(s: TournamentScene, tongue: Tongue): Layout {
  const lay = layoutIn(s, tongue, false);
  return tongue.phone && wideOf(s, lay) > phoneWide ? layoutIn(s, tongue, true) : lay;
}

/** wideOf is how wide the picture of a table is. */
const wideOf = (s: TournamentScene, l: Layout): number =>
  l.headW + s.teams.length * l.cellW + l.cols.length * l.sideW + 2 * margin;

function layoutIn(s: TournamentScene, tongue: Tongue, turned: boolean): Layout {
  const things = s.teams.some((t) => typeof t !== "string" && t.thing !== undefined);
  const measured = (l: string) =>
    Math.max(textWidth(l, headSize), turned ? lettersWidth(l) * headSize : 0);
  const longest = Math.max(...labelsIn(s, tongue).map(measured));
  return {
    turned,
    sideW: turned ? 64 : sideW,
    cellW: turned ? turnedW : Math.max(narrowest, Math.ceil(longest) + 12),
    headW: Math.max(64, Math.ceil(longest) + (turned ? 12 : 20) + (things ? thingSize + 6 : 0)),
    headH:
      (turned ? Math.max(cellH, Math.ceil(longest) + 16) : cellH) + (things ? thingSize + 4 : 0),
    cols: [
      ...(s.points !== undefined ? (["points"] as const) : []),
      ...(s.goals !== undefined ? (["goals"] as const) : []),
    ],
  };
}

/** tooWide is the refusal of a table wider than a picture may be, in the language of the tongue. */
function tooWide(s: TournamentScene, tongue: Tongue): string | undefined {
  const l = layoutOf(s, tongue);
  const wide = wideOf(s, l);
  return wide > widest
    ? `teams: the table is ${Math.ceil(wide)} px wide, more than ${widest}; give the teams shorter labels`
    : undefined;
}

/** The bounds of the table, whose corners are round. */
type Frame = { x0: number; y0: number; x1: number; y1: number };
const round = 10;

/** cell fills a cell, its corner rounded where it is a corner of the table. */
function fillCell(
  pen: Pen,
  cls: string,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  f: Frame,
): void {
  const r = (cx: boolean, cy: boolean) => (cx && cy ? round : 0);
  const tl = r(x === f.x0, y === f.y0);
  const tr = r(x + w === f.x1, y === f.y0);
  const br = r(x + w === f.x1, y + h === f.y1);
  const bl = r(x === f.x0, y + h === f.y1);
  const d =
    `M${n(x + tl)} ${n(y)}H${n(x + w - tr)}${tr ? `A${round} ${round} 0 0 1 ${n(x + w)} ${n(y + tr)}` : ""}` +
    `V${n(y + h - br)}${br ? `A${round} ${round} 0 0 1 ${n(x + w - br)} ${n(y + h)}` : ""}` +
    `H${n(x + bl)}${bl ? `A${round} ${round} 0 0 1 ${n(x)} ${n(y + h - bl)}` : ""}` +
    `V${n(y + tl)}${tl ? `A${round} ${round} 0 0 1 ${n(x + tl)} ${n(y)}` : ""}Z`;
  pen.el("path", { class: cls, d, fill });
}

function drawHead(
  pen: Pen,
  s: TournamentScene,
  i: number,
  [x, y]: [number, number],
  row: boolean,
  l: Layout,
  f: Frame,
): void {
  const team = s.teams[i]!;
  const w = row ? l.headW : l.cellW;
  const h = row ? cellH : l.headH;
  const color = typeof team === "string" ? undefined : team.color;
  fillCell(pen, "head", x, y, w, h, color ? colors[color].fill : soft, f);
  const thing = typeof team === "string" ? undefined : team.thing;
  const fill = color ? textOn(color) : ink;
  const name = labelsIn(s, pen.tongue)[i]!;
  if (!row && l.turned) {
    // Read from the bottom up, over the emoji of its team, if it has one.
    const under = thing ? thingSize + 4 : 0;
    pen.add(`<g transform="translate(${n(x + w / 2)} ${n(y + (h - under) / 2)}) rotate(-90)">`);
    pen.text(0, 0, name, { size: headSize, fill });
    pen.add("</g>");
    if (thing) pen.emoji(objects[thing]!.code, x + w / 2, y + h - 4 - thingSize / 2, thingSize);
    return;
  }
  if (!thing) {
    pen.text(x + w / 2, y + h / 2, name, { size: headSize, fill });
    return;
  }
  const code = objects[thing]!.code;
  if (row) {
    const tw = textWidth(name, headSize);
    const left = x + (w - (thingSize + 6 + tw)) / 2;
    pen.emoji(code, left + thingSize / 2, y + h / 2, thingSize);
    pen.text(left + thingSize + 6, y + h / 2, name, { size: headSize, fill, anchor: "start" });
  } else {
    pen.emoji(code, x + w / 2, y + 4 + thingSize / 2, thingSize);
    pen.text(x + w / 2, y + thingSize + 4 + cellH / 2, name, { size: headSize, fill });
  }
}

/** The heads of the columns after the games. */
const heads = {
  en: { points: "Points", goals: "Goals" },
  ru: { points: "Очки", goals: "Голы" },
} as const;

function draw(scene: Obj, pen: Pen) {
  const s = scene as unknown as TournamentScene;
  const k = s.teams.length;
  const { tongue } = pen;
  const misfit = tooWide(s, tongue);
  if (misfit) throw new SceneError([misfit]);
  const l = layoutOf(s, tongue);
  const x0 = margin;
  const y0 = margin;
  const { sideW } = l;
  const width = l.headW + k * l.cellW + l.cols.length * sideW;
  const height = l.headH + k * cellH;
  const colX = (j: number) => x0 + l.headW + j * l.cellW;
  const rowY = (i: number) => y0 + l.headH + i * cellH;
  const f: Frame = { x0, y0, x1: x0 + width, y1: y0 + height };
  pen.el("rect", { x: x0, y: y0, width, height, rx: round, fill: "#ffffff" });
  for (let i = 0; i < k; i++) {
    drawHead(pen, s, i, [x0, rowY(i)], true, l, f);
    drawHead(pen, s, i, [colX(i), y0], false, l, f);
  }
  l.cols.forEach((c, m) => {
    const x = colX(k) + m * sideW;
    fillCell(pen, "head", x, y0, sideW, l.headH, soft, f);
    pen.text(x + sideW / 2, y0 + l.headH - cellH / 2, heads[tongue.lang][c], {
      size: headSize,
    });
  });
  for (let i = 0; i < k; i++) fillCell(pen, "self", colX(i), rowY(i), l.cellW, cellH, faint, f);
  if (s.sport !== undefined)
    pen.emoji(
      objects[s.sport]!.code,
      x0 + l.headW / 2,
      y0 + l.headH / 2,
      Math.min(34, l.headH - 8),
    );
  const put = (x: number, y: number, words: string) => {
    pen.add(`<g class="cell">`);
    drawLabel(pen, x, y, words, textSize);
    pen.add("</g>");
  };
  s.cells.forEach((row, i) => {
    row.forEach((cell, j) => {
      if (cell !== null) put(colX(j) + l.cellW / 2, rowY(i) + cellH / 2, cellIn(cell, tongue));
    });
  });
  l.cols.forEach((c, m) => {
    const values = (c === "points" ? s.points : s.goals) ?? [];
    values.forEach((v, i) => {
      if (v !== null) put(colX(k) + m * sideW + sideW / 2, rowY(i) + cellH / 2, sayCell(v));
    });
  });
  // The rules: thin between cells, thick round the heads, the table and the side columns.
  const lines: string[] = [];
  for (let j = 1; j < k + l.cols.length; j++) {
    const x = j <= k ? colX(j) : colX(k) + (j - k) * sideW;
    if (j !== k) lines.push(`M${x} ${y0}V${y0 + height}`);
  }
  for (let i = 1; i < k; i++) lines.push(`M${x0} ${rowY(i)}H${x0 + width}`);
  pen.el("path", {
    class: "rule",
    d: lines.join(""),
    stroke: ink,
    "stroke-width": 1.5,
    fill: "none",
  });
  const thick = [
    `M${x0 + l.headW} ${y0}V${y0 + height}`,
    `M${x0} ${y0 + l.headH}H${x0 + width}`,
    ...(l.cols.length > 0 ? [`M${colX(k)} ${y0}V${y0 + height}`] : []),
  ];
  pen.el("path", {
    class: "rule",
    d: thick.join(""),
    stroke: ink,
    "stroke-width": outline,
    "stroke-linecap": "round",
    fill: "none",
  });
  pen.el("rect", {
    class: "frame",
    x: x0,
    y: y0,
    width,
    height,
    rx: round,
    fill: "none",
    stroke: ink,
    "stroke-width": outline,
  });
  return { width: width + 2 * margin, height: height + 2 * margin };
}

// --- the words --------------------------------------------------------------------------------

/** The letters of a win, a draw and a loss in Russian tables: выигрыш, ничья, проигрыш. */
const lettersRu: Record<string, string> = { W: "В", D: "Н", L: "П" };

/** cellIn writes a cell in the picture's language: "W" in Russian is "В". */
const cellIn = (cell: Cell, tongue: Tongue): string =>
  tongue.lang === "ru" && typeof cell === "string" ? (lettersRu[cell] ?? cell) : sayCell(cell);

const counted = ["no", "one", "two", "three", "four", "five", "six"];

function sayRule(s: TournamentScene): string {
  if (s.rule === "1-½-0") return "A win gives 1 point, a draw half a point and a loss 0.";
  return `A win gives ${s.rule[0]} points, a draw 1 and a loss 0.`;
}

function sayShow(s: TournamentScene): string {
  const own = "the team of its row";
  if (s.show === "points")
    return `Each cell shows the points ${own} got against the team of its column.`;
  if (s.show === "results")
    return `Each cell shows how ${own} did against the team of its column: W for a win, D for a draw, L for a loss.`;
  return `Each cell shows the score of the game of ${own} against the team of its column, the goals of ${own} first.`;
}

const sayValue = (v: Cell | undefined): string =>
  v === "?" ? "a question mark" : v === null || v === undefined ? "empty" : sayCell(v);

/** toCome tells whether the table of a tournament that still goes on leaves a game to come. */
const toCome = (s: TournamentScene): boolean =>
  s.playing === true && s.cells.some((row, i) => row.some((c, j) => i !== j && c === null));

/**
 * ofPeople tells whether the table of a tournament that still goes on names people, not teams: they
 * may play chess, row or lead a team, so the words call them nothing. What such a table shows is
 * who won, and the words tell no more: not the points of its rule, and a draw only where one shows.
 */
const ofPeople = (s: TournamentScene): boolean =>
  s.playing === true &&
  s.show === "results" &&
  s.teams.every((t) => Object.hasOwn(names, labelOf(t)));

const hasDraw = (s: TournamentScene): boolean => s.cells.some((row) => row.includes("D"));

function describe(scene: Obj, tongue: Tongue = english): string {
  const s = scene as unknown as TournamentScene;
  if (tongue.lang === "ru") return describeRu(s, tongue);
  const labels = s.teams.map((t) => labelOf(t));
  const open = toCome(s);
  const people = ofPeople(s);
  const [team, other] = people ? ["", "of the others"] : [" team", "other team"];
  const out: string[] = [
    `A round-robin table of ${counted[s.teams.length]}${people ? ":" : " teams,"} ${listOf(labels)}${people ? ";" : ":"} each${team} ${open ? "plays" : "played"} each ${other} once.`,
    ...(open ? ["An empty cell is a game not played yet."] : []),
  ];
  const pictures = s.teams.flatMap((t) =>
    typeof t !== "string" && t.thing !== undefined
      ? [`${t.label} ${article(objects[t.thing]!.word)}`]
      : [],
  );
  if (pictures.length > 0) out.push(`Beside its name, ${listOf(pictures)}.`);
  const colored = s.teams.flatMap((t) =>
    typeof t !== "string" && t.color !== undefined ? [`${t.label} ${colors[t.color].word}`] : [],
  );
  if (colored.length > 0) out.push(`The name is coloured: ${listOf(colored)}.`);
  if (s.sport !== undefined)
    out.push(`The corner of the table shows ${article(objects[s.sport]!.word)}.`);
  if (people)
    out.push(
      `Each cell shows how the one named in its row did against the one named in its column: W for a win${hasDraw(s) ? ", D for a draw," : " and"} L for a loss.`,
    );
  else out.push(sayRule(s), sayShow(s));
  const shown = s.cells.some((row) => row.some((c) => c !== null));
  if (!shown) out.push("Every cell of the games is empty.");
  else
    s.cells.forEach((row, i) => {
      const parts = row.flatMap((c, j) => (i === j ? [] : [`${sayValue(c)} against ${labels[j]}`]));
      const empty = row.every((c) => c === null);
      out.push(`Row ${labels[i]}: ${empty ? "every cell empty" : listOf(parts)}.`);
    });
  if (s.points !== undefined)
    out.push(
      `The column of points: ${listOf(s.points.map((v, i) => `${labels[i]} ${sayValue(v)}`))}.`,
    );
  if (s.goals !== undefined)
    out.push(
      `The column of goals scored and let in: ${listOf(s.goals.map((v, i) => `${labels[i]} ${sayValue(v)}`))}.`,
    );
  return out.map((x) => capital(x)).join(" ");
}

// The Russian words. A team's label is named in the nominative alone, between quotes.

const teamRu = noun("f", "команда", "команды", "команд", "команды");
const entrantRu = noun("m", "участник", "участника", "участников", "участники");

const ruleRu = (s: TournamentScene): string =>
  s.rule === "1-½-0"
    ? "За победу дают 1 очко, за ничью пол-очка, за поражение 0."
    : `За победу дают ${s.rule[0]} очка, за ничью 1, за поражение 0.`;

const showRu: Record<TournamentScene["show"], string> = {
  points: "В каждой клетке — очки, которые команда этого ряда получила в игре с командой столбца.",
  results:
    "В каждой клетке — как сыграла команда этого ряда с командой столбца: В — выиграла, Н — ничья, П — проиграла.",
  goals:
    "В каждой клетке — счёт игры команды этого ряда с командой столбца, сначала голы команды ряда.",
};

function describeRu(s: TournamentScene, tongue: Tongue): string {
  const labels = s.teams.map((t) => `«${tongue.own(labelOf(t))}»`);
  const open = toCome(s);
  const people = ofPeople(s);
  const everyone = people ? "Каждый участник" : "Каждая команда";
  const played = people ? "сыграл" : "сыграла";
  const say = (v: Cell | undefined): string => {
    if (v === "?") return "знак вопроса";
    return v === null || v === undefined ? "пусто" : cellIn(v, tongue);
  };
  const each = (values: readonly Cell[]) =>
    listRu(values.map((v, i) => `${labels[i]} — ${say(v)}`));
  const out = [
    `Таблица кругового турнира, ${countRu(s.teams.length, people ? entrantRu : teamRu)}: ${listRu(labels)}. ${everyone} ${open ? "играет" : played} с ${people ? "каждым другим" : "каждой другой"} один раз.`,
    ...(open ? ["Пустая клетка — игра, которой ещё не было."] : []),
  ];
  const pictures = s.teams.flatMap((t, i) =>
    typeof t !== "string" && t.thing !== undefined
      ? [`${labels[i]} — ${nounOf(t.thing, tongue).one}`]
      : [],
  );
  if (pictures.length > 0) out.push(`Рядом с названиями картинки: ${listRu(pictures)}.`);
  const colored = s.teams.flatMap((t, i) =>
    typeof t !== "string" && t.color !== undefined ? [`${labels[i]} — ${colorsRu[t.color].m}`] : [],
  );
  if (colored.length > 0) out.push(`У названий свой цвет: ${listRu(colored)}.`);
  if (s.sport !== undefined) out.push(`В углу таблицы нарисовано: ${nounOf(s.sport, tongue).one}.`);
  if (people)
    out.push(
      `В каждой клетке — как сыграл участник этого ряда с участником столбца: В — выиграл,${hasDraw(s) ? " Н — ничья," : ""} П — проиграл.`,
    );
  else out.push(ruleRu(s), showRu[s.show]);
  if (s.cells.every((row) => row.every((c) => c === null))) out.push("Все клетки игр пустые.");
  else
    s.cells.forEach((row, i) => {
      const parts = row.flatMap((c, j) => (i === j ? [] : [`с ${labels[j]} — ${say(c)}`]));
      const empty = row.every((c) => c === null);
      out.push(`Ряд ${labels[i]}: ${empty ? "все клетки пустые" : listRu(parts)}.`);
    });
  if (s.points !== undefined) out.push(`Столбец очков: ${each(s.points)}.`);
  if (s.goals !== undefined) out.push(`Столбец забитых и пропущенных голов: ${each(s.goals)}.`);
  return out.join(" ");
}

export const tournament: Kind = {
  kind: "tournament",
  languages: ["en", "ru"],
  members: ["kind", "rule", "show", "teams", "cells", "points", "goals", "sport", "playing"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    const t = tableOf(scene, problems);
    if (!t || problems.length > before) return;
    const s = scene as unknown as TournamentScene;
    const misfit = tooWide(s, english);
    if (misfit) problems.push(misfit);
    checkPlaying(s, t, problems);
    checkTotals(t, problems);
  },
  draw,
  describe,
};
