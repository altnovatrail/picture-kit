import { SceneError } from "../error.ts";
import type { Kind } from "../kind.ts";
import { english, Tongue } from "../lang.ts";
import { numbersIn } from "../numbers.ts";
import type { Pen } from "../pen.ts";
import {
  int,
  isObj,
  largestNumber,
  list,
  type Obj,
  oneOf,
  only,
  type Problems,
  text,
} from "../read.ts";
import { colorsRu, coloured, listRu, noun } from "../ru.ts";
import { type ColorName, colorNames, colors, faint, ink, isColor, outline } from "../style.ts";
import { n, poly } from "../svg.ts";
import { article, capital, listOf } from "../words.ts";
import {
  type AcrossTitle,
  type AxesScene,
  acrossTitles,
  askedHeight,
  askSize,
  dotSize,
  isGraph,
  type Label,
  type Layout,
  layoutOf,
  lineColor,
  nameIn,
  nameSize,
  type Place,
  placeIn,
  sampleLong,
  shapeColor,
  type UpTitle,
  upTitles,
} from "./axes-parts.ts";
import { area, crossing, lerp } from "./plane-parts.ts";
import { arrowHead } from "./round.ts";

const stepsLeast = 2;
const stepsMost = 16;
const mostPoints = 8;
const mostLines = 3;
const mostShapes = 2;
const mostCorners = 12;
const letterMost = 6;
const nameMost = 12;
const acrossNames = Object.keys(acrossTitles) as AcrossTitle[];
const upNames = Object.keys(upTitles) as UpTitle[];
/** The colours that fade on the white paper, which no line takes. */
const pale: readonly ColorName[] = ["white", "yellow"];

// --- checking ---------------------------------------------------------------

function checkAxis(
  value: unknown,
  path: string,
  titles: readonly string[],
  problems: Problems,
): void {
  if (!isObj(value)) {
    problems.push(`${path}: must be a numbered line, as {"from": -8, "to": 4, "step": 1}`);
    return;
  }
  only(value, ["from", "to", "step", "title"], path, problems);
  const before = problems.length;
  const from = int(value.from, `${path}.from`, problems, -largestNumber, 0);
  const to = int(value.to, `${path}.to`, problems, 0, largestNumber);
  const step = int(value.step, `${path}.step`, problems, 1, largestNumber);
  if (value.title !== undefined) oneOf(value.title, titles, `${path}.title`, problems);
  if (problems.length > before) return;
  if (from % step !== 0 || to % step !== 0)
    problems.push(`${path}: from and to must be multiples of the step, ${step}, as 0 is`);
  const steps = (to - from) / step;
  if (steps < stepsLeast || steps > stepsMost)
    problems.push(
      `${path}: from ${from} to ${to} by ${step} is ${n(steps)} steps; must be ${stepsLeast} to ${stepsMost}`,
    );
  if (value.title !== undefined && from !== 0)
    problems.push(`${path}.from: a graph starts at 0; a line with a title goes from 0`);
}

/** checkPlace reads a place: on the paper, each number on a line of it or halfway between two. */
function checkPlace(value: unknown, path: string, s: AxesScene, problems: Problems): void {
  if (!Array.isArray(value) || value.length !== 2) {
    problems.push(`${path}: must be [across, up], two numbers`);
    return;
  }
  ([s.across, s.up] as const).forEach((axis, i) => {
    const v: unknown = value[i];
    const at = `${path}[${i}]`;
    if (typeof v !== "number" || !Number.isInteger((2 * v) / axis.step))
      problems.push(
        `${at}: must be a multiple of ${axis.step / 2}, on a line of the paper or halfway between two`,
      );
    else if (v < axis.from || v > axis.to)
      problems.push(`${at}: must be on the paper, from ${axis.from} to ${axis.to}`);
  });
}

const key = (at: Place) => at.join();

function checkPoints(s: AxesScene, problems: Problems): void {
  const labels = new Map<string, number>();
  const places = new Map<string, number>();
  const points = list(s.points, "points", problems, 1, mostPoints);
  points.forEach((p, i) => {
    const path = `points[${i}]`;
    if (!isObj(p)) {
      problems.push(`${path}: must be a point, as {"at": [2, 5], "label": "B"}`);
      return;
    }
    only(p, ["at", "label"], path, problems);
    const before = problems.length;
    checkPlace(p.at, `${path}.at`, s, problems);
    if (p.label !== undefined) text(p.label, `${path}.label`, problems, letterMost);
    if (problems.length > before) return;
    const twin = places.get(key(p.at as Place));
    if (twin !== undefined) problems.push(`${path}.at: points[${twin}] is there already`);
    places.set(key(p.at as Place), i);
    if (p.label === undefined) return;
    const same = labels.get(p.label as string);
    if (same !== undefined) problems.push(`${path}.label: points[${same}] has it already`);
    labels.set(p.label as string, i);
  });
}

function checkColor(
  value: unknown,
  path: string,
  not: readonly ColorName[],
  problems: Problems,
): void {
  if (value === undefined) return;
  const may = colorNames.filter((c) => !not.includes(c));
  if (!isColor(value) || !may.includes(value))
    problems.push(`${path}: must be a colour: ${may.join(", ")}`);
}

function checkLines(s: AxesScene, problems: Problems): void {
  const labels = new Map<string, number>();
  list(s.lines, "lines", problems, 1, mostLines).forEach((l, i) => {
    const path = `lines[${i}]`;
    if (!isObj(l)) {
      problems.push(`${path}: must be a line, as {"points": [[0, 0], [10, 500]]}`);
      return;
    }
    only(l, ["points", "label", "color", "dashed", "arrow"], path, problems);
    for (const m of ["dashed", "arrow"])
      if (l[m] !== undefined && l[m] !== true)
        problems.push(`${path}.${m}: must be true, or left out`);
    checkColor(l.color, `${path}.color`, pale, problems);
    if (l.label !== undefined) {
      const label = text(l.label, `${path}.label`, problems, nameMost);
      const same = labels.get(label);
      if (same !== undefined) problems.push(`${path}.label: lines[${same}] has it already`);
      labels.set(label, i);
    }
    const before = problems.length;
    const points = list(l.points, `${path}.points`, problems, 2, mostCorners) as Place[];
    points.forEach((p, k) => {
      checkPlace(p, `${path}.points[${k}]`, s, problems);
    });
    if (problems.length > before) return;
    points.slice(1).forEach((p, k) => {
      const last = points[k]!;
      if (isGraph(s) && p[0] <= last[0])
        problems.push(
          `${path}.points[${k + 1}]: must be farther right than the point before it; a graph goes on in time`,
        );
      else if (key(p) === key(last))
        problems.push(`${path}.points[${k + 1}]: is where the point before it is`);
    });
  });
}

function checkShapes(s: AxesScene, problems: Problems): void {
  list(s.shapes, "shapes", problems, 1, mostShapes).forEach((f, i) => {
    const path = `shapes[${i}]`;
    if (!isObj(f)) {
      problems.push(`${path}: must be a figure, as {"corners": [[0, 0], [4, 0], [0, 3]]}`);
      return;
    }
    only(f, ["corners", "color"], path, problems);
    checkColor(f.color, `${path}.color`, [], problems);
    const before = problems.length;
    const corners = list(f.corners, `${path}.corners`, problems, 3, mostCorners) as Place[];
    corners.forEach((p, k) => {
      checkPlace(p, `${path}.corners[${k}]`, s, problems);
    });
    if (problems.length > before) return;
    const ps = corners.map(([x, y]) => ({ x, y }));
    if (crossing(ps, 1e-9) !== undefined || area(ps) === 0)
      problems.push(`${path}.corners: two sides cross or touch; give the corners in their order`);
  });
}

function checkAsk(s: AxesScene, problems: Problems): void {
  const height = typeof s.ask === "string" ? askedHeight(s) : undefined;
  if (height === undefined) {
    problems.push('ask: must name a bend of a line, as "lines[0].points[2]"');
    return;
  }
  if (height === 0) problems.push("ask: this bend is at 0, which the line up shows");
  s.lines!.forEach((l, i) => {
    l.points.forEach(([, y], k) => {
      if (y !== 0 && y !== height)
        problems.push(
          `lines[${i}].points[${k}]: with ask every bend is at 0 or as high as the one asked, for the line up has no number but 0`,
        );
    });
  });
  for (const m of ["points", "shapes"] as const)
    if (s[m] !== undefined)
      problems.push(`${m}: with ask the line up has no number but 0, so leave ${m} out`);
}

// --- drawing ------------------------------------------------------------------

/** ground puts a text on a white ground of its own, so that no line under it runs through it. */
function ground(pen: Pen, l: Label): void {
  const { x0, y0, x1, y1 } = l.box;
  pen.el("rect", {
    x: x0 - 2,
    y: y0 - 2,
    width: x1 - x0 + 4,
    height: y1 - y0 + 4,
    rx: 4,
    fill: "#ffffff",
    "fill-opacity": 0.85,
  });
  pen.text(l.at.x, l.at.y, l.words, { size: l.size });
}

function drawPaper(pen: Pen, s: AxesScene, lay: Layout): void {
  const { x0, y0, x1, y1 } = lay.paper;
  let grid = "";
  for (let v = s.across.from; v <= s.across.to; v += s.across.step)
    grid += `M${n(lay.place([v, 0]).x)} ${n(y0)}V${n(y1)}`;
  for (let v = s.up.from; v <= s.up.to; v += s.up.step)
    grid += `M${n(x0)} ${n(lay.place([0, v]).y)}H${n(x1)}`;
  pen.el("path", { d: grid, stroke: faint, "stroke-width": 1.5, fill: "none", class: "paper" });
}

function drawAxes(pen: Pen, lay: Layout): void {
  const { x0, y0, x1, y1 } = lay.paper;
  const zero = lay.place([0, 0]);
  pen.el("path", {
    d: `M${n(x0)} ${n(zero.y)}H${n(x1 + 8)}M${n(zero.x)} ${n(y1)}V${n(y0 - 8)}`,
    stroke: ink,
    "stroke-width": outline,
    fill: "none",
    class: "axes",
  });
  arrowHead(pen, { x: x1 + 14, y: zero.y }, { x: 1, y: 0 }, ink, 9);
  arrowHead(pen, { x: zero.x, y: y0 - 14 }, { x: 0, y: -1 }, ink, 9);
}

const stroke = (color: ColorName, dashed: boolean) => ({
  stroke: colors[color].dark,
  "stroke-width": 4,
  "stroke-linejoin": "round",
  "stroke-linecap": dashed ? "butt" : "round",
  ...(dashed ? { "stroke-dasharray": "10 6" } : {}),
  fill: "none",
});

function drawLine(pen: Pen, s: AxesScene, i: number, lay: Layout): void {
  const line = s.lines![i]!;
  const color = lineColor(s, i);
  const at = line.points.map(lay.place);
  const end = line.points.at(-1)!;
  // A head that ends at a point stops at the rim of its dot.
  if (line.arrow && s.points?.some((p) => key(p.at) === key(end))) {
    const [a, b] = [at.at(-2)!, at.at(-1)!];
    at[at.length - 1] = lerp(b, a, Math.min(0.5, (dotSize + 1) / Math.hypot(b.x - a.x, b.y - a.y)));
  }
  pen.el("path", { d: poly(at, false), ...stroke(color, line.dashed === true), class: "line" });
  at.forEach((p, k) => {
    const last = k === at.length - 1;
    if (last && line.arrow)
      arrowHead(pen, p, { x: p.x - at[k - 1]!.x, y: p.y - at[k - 1]!.y }, colors[color].fill, 14);
    else
      pen.el("circle", {
        cx: p.x,
        cy: p.y,
        r: 4.5,
        fill: colors[color].fill,
        stroke: colors[color].dark,
        "stroke-width": 2,
        class: "bend",
      });
  });
}

function drawFill(pen: Pen, s: AxesScene, lay: Layout): void {
  const points = s.lines![s.fill!]!.points;
  const ends = [points.at(-1)!, points[0]!].map(([x]): Place => [x, 0]);
  pen.el("path", {
    d: poly([...points, ...ends].map(lay.place)),
    fill: colors[lineColor(s, s.fill!)].fill,
    "fill-opacity": 0.3,
    class: "fill",
  });
}

function drawAsk(pen: Pen, s: AxesScene, lay: Layout): void {
  const height = askedHeight(s)!;
  const first = Math.min(
    ...s.lines!.flatMap((l) => l.points.filter(([, y]) => y === height).map(([x]) => x)),
  );
  const at = lay.ask!;
  pen.el("path", {
    d: `M${n(at.x)} ${n(at.y)}H${n(lay.place([first, height]).x)}`,
    stroke: ink,
    "stroke-width": 2,
    "stroke-dasharray": "3 5",
    fill: "none",
  });
  const r = askSize / 2 - 2;
  pen.el("circle", {
    cx: at.x,
    cy: at.y,
    r,
    fill: "#ffffff",
    stroke: ink,
    "stroke-width": outline,
    "stroke-dasharray": "5 4",
    class: "ask",
  });
  pen.text(at.x, at.y, "?", { size: 18 });
}

// --- words ------------------------------------------------------------------

const lineRu = noun("f", "линия", "линии", "линий", "линии");

/** fromTo says the ends of a numbered line. */
function fromTo(axis: { from: number; to: number }, tongue: Tongue): string {
  const write = (v: number) => numbersIn(v, tongue.lang);
  return tongue.lang === "ru"
    ? `от ${write(axis.from)} до ${write(axis.to)}`
    : `from ${write(axis.from)} to ${write(axis.to)}`;
}

function sayHead(s: AxesScene, tongue: Tongue): string {
  const { across, up } = s;
  if (across.title === undefined || up.title === undefined)
    return `Squared paper with two numbered lines that meet at 0: the line across goes ${fromTo(across, tongue)}, the line up ${fromTo(up, tongue)}, with a line of the paper at every ${across.step}.`;
  const shown =
    askedHeight(s) === undefined
      ? `, ${fromTo(up, tongue)}, with a line of the paper at every ${up.step}`
      : " and has no number but 0";
  return `A graph on squared paper. The line across shows ${across.title}, ${fromTo(across, tongue)}, with a line of the paper at every ${across.step}; the line up shows ${up.title}${shown}.`;
}

function sayHeadRu(s: AxesScene, tongue: Tongue): string {
  const { across, up } = s;
  if (across.title === undefined || up.title === undefined)
    return `Клетчатая бумага и две числовые линии, которые пересекаются в нуле: вправо числа ${fromTo(across, tongue)}, вверх ${fromTo(up, tongue)}, сторона клетки ${across.step}.`;
  const shown =
    askedHeight(s) === undefined
      ? `, ${fromTo(up, tongue)}, шаг клетки ${up.step}`
      : ", из чисел подписан только 0";
  return `График на клетчатой бумаге. Вправо отложены ${acrossTitles[across.title]}, ${fromTo(across, tongue)}, шаг клетки ${across.step}; вверх — ${upTitles[up.title]}${shown}.`;
}

function sayPoints(s: AxesScene, tongue: Tongue): string[] {
  const ru = tongue.lang === "ru";
  const said = (s.points ?? []).map(({ at, label }) => {
    const place = placeIn(at, tongue.lang);
    if (ru) return `${label === undefined ? "точка" : `точка ${tongue.own(label)}`} в ${place}`;
    return `${label === undefined ? "a point" : `point ${tongue.own(label)}`} at ${place}`;
  });
  if (said.length === 0) return [];
  const marked = said.length === 1 ? "Отмечена" : "Отмечены";
  return [ru ? `${marked} ${listRu(said)}.` : `Marked on it: ${listOf(said)}.`];
}

function sayLine(s: AxesScene, i: number, tongue: Tongue): string {
  const line = s.lines![i]!;
  const ru = tongue.lang === "ru";
  const color = lineColor(s, i);
  const places = line.points.map((p) => placeIn(p, tongue.lang, askedHeight(s)));
  const [first, last, middle] = [places[0]!, places.at(-1)!, places.slice(1, -1)];
  const name = line.label === undefined ? "" : nameIn(line.label, tongue);
  if (ru) {
    const through = middle.length === 0 ? " прямо" : ` через ${listRu(middle)}`;
    const look = `${line.dashed ? "пунктирная " : ""}${coloured(color, lineRu).one}`;
    const filled = s.fill === i ? " Область между ней и нижней линией закрашена." : "";
    return `${capital(look)}${name && ` «${name}»`} идёт из ${first}${through} в ${last}${line.arrow ? ", на её конце стрелка" : ""}.${filled}`;
  }
  const through = middle.length === 0 ? " straight" : ` through ${listOf(middle)}`;
  const look = `${line.dashed ? "dashed " : ""}${colors[color].word} line`;
  const filled = s.fill === i ? " The area between it and the line across is coloured." : "";
  return `${capital(article(look))}${name && ` "${name}"`} goes from ${first}${through} to ${last}${line.arrow ? ", with an arrowhead at its end" : ""}.${filled}`;
}

function sayShape(s: AxesScene, i: number, tongue: Tongue): string {
  const places = s.shapes![i]!.corners.map((p) => placeIn(p, tongue.lang));
  const color = shapeColor(s, i);
  const three = places.length === 3;
  if (tongue.lang === "ru")
    return `${capital(three ? colorsRu[color].m : colorsRu[color].f)} ${three ? "треугольник" : "фигура"} с углами ${listRu(places)}.`;
  return `${capital(article(colors[color].word))} ${three ? "triangle" : "figure"} has its corners at ${listOf(places)}.`;
}

// --- the kind -----------------------------------------------------------------

/** axes draws squared paper with two numbered lines, and the points, lines and figures on it: AxesScene. */
export const axes: Kind = {
  kind: "axes",
  members: ["kind", "across", "up", "points", "lines", "shapes", "fill", "ask"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    checkAxis(scene.across, "across", acrossNames, problems);
    checkAxis(scene.up, "up", upNames, problems);
    if (problems.length > before) return;
    const s = scene as unknown as AxesScene;
    if ((s.across.title === undefined) !== (s.up.title === undefined))
      problems.push(
        `${s.across.title === undefined ? "across" : "up"}.title: a graph has a title on both lines, and a paper of points on none`,
      );
    else if (!isGraph(s) && s.across.step !== s.up.step)
      problems.push(
        `up.step: must be the step across, ${s.across.step}; a paper of points has equal steps both ways`,
      );
    if (s.points === undefined && s.lines === undefined && s.shapes === undefined)
      problems.push("scene: the paper is empty; give points, lines or shapes");
    if (problems.length > before) return;
    if (s.points !== undefined) checkPoints(s, problems);
    if (s.lines !== undefined) checkLines(s, problems);
    if (s.shapes !== undefined) checkShapes(s, problems);
    for (const m of ["fill", "ask"] as const)
      if (s[m] !== undefined && !isGraph(s))
        problems.push(`${m}: only a graph, with a title on both lines, has ${m}`);
    if (problems.length > before) return;
    if (s.fill !== undefined && s.lines?.[s.fill] === undefined)
      problems.push("fill: must be the index of one of lines");
    if (s.ask !== undefined) checkAsk(s, problems);
    if (problems.length > before) return;
    for (const tongue of [english, new Tongue("en", {}, "narrow")]) {
      if (problems.length === before) problems.push(...layoutOf(s, tongue).problems);
    }
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as AxesScene;
    const { tongue } = pen;
    const lay = layoutOf(s, tongue);
    // The check laid the scene out in English; another language's words may need more room.
    if (lay.problems.length > 0) throw new SceneError(lay.problems);
    drawPaper(pen, s, lay);
    if (s.fill !== undefined) drawFill(pen, s, lay);
    s.shapes?.forEach((f, i) => {
      const color = colors[shapeColor(s, i)];
      pen.el("path", {
        d: poly(f.corners.map(lay.place)),
        fill: color.fill,
        "fill-opacity": 0.4,
        stroke: color.dark,
        "stroke-width": outline,
        "stroke-linejoin": "round",
        class: "shape",
      });
    });
    drawAxes(pen, lay);
    if (lay.ask) drawAsk(pen, s, lay);
    for (const l of lay.numbers) ground(pen, l);
    s.lines?.forEach((_, i) => {
      drawLine(pen, s, i, lay);
    });
    for (const p of s.points ?? []) {
      const at = lay.place(p.at);
      pen.el("circle", {
        cx: at.x,
        cy: at.y,
        r: dotSize,
        fill: ink,
        stroke: "#ffffff",
        "stroke-width": 1.5,
        class: "point",
      });
    }
    for (const l of [...lay.letters, ...lay.names]) if (l) ground(pen, l);
    for (const { line, words, at } of lay.legend) {
      const look = stroke(lineColor(s, line), s.lines![line]!.dashed === true);
      pen.el("path", { d: `M${n(at.x + 2)} ${n(at.y)}H${n(at.x + sampleLong)}`, ...look });
      pen.text(at.x + sampleLong + 8, at.y, words, { size: nameSize, anchor: "start" });
    }
    if (isGraph(s)) {
      const ru = tongue.lang === "ru";
      const [across, up] = [s.across.title!, s.up.title!];
      const look = { size: nameSize, weight: 600 } as const;
      const { titles } = lay;
      pen.text(titles.up!.x, titles.up!.y, ru ? upTitles[up] : up, { ...look, anchor: "start" });
      const word = ru ? acrossTitles[across] : across;
      pen.text(titles.across!.x, titles.across!.y, word, { ...look, anchor: "end" });
    }
    return { width: lay.width, height: lay.height };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as AxesScene;
    return [
      tongue.lang === "ru" ? sayHeadRu(s, tongue) : sayHead(s, tongue),
      ...sayPoints(s, tongue),
      ...(s.lines ?? []).map((_, i) => sayLine(s, i, tongue)),
      ...(s.shapes ?? []).map((_, i) => sayShape(s, i, tongue)),
    ].join(" ");
  },
};
