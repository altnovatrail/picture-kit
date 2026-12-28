import { SceneError } from "../error.ts";
import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, narrowWide, type Tongue } from "../lang.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { colorsRu, counted } from "../ru.ts";
import { type ColorName, colors, faint, ink, isColor } from "../style.ts";
import { n, poly } from "../svg.ts";
import { capital } from "../words.ts";
import {
  type Built,
  buildOf,
  countOf,
  type Family,
  type Pt,
  type RuleName,
  ruleNames,
  ruleOf,
} from "./growth-parts.ts";
import { piecesRu, shapesOfRu } from "./growth-ru.ts";
import { match } from "./matchsticks.ts";

/**
 * Growth: the first stages of a figure that grows by a rule — of dots, of
 * matches, of tiles or of playing cards — side by side, each labelled with
 * its number, and a later stage, if the scene asks of one, as a question
 * mark in a dashed box. The scene names the rule, and the kind builds each
 * stage from it: no stage is ever listed by hand. The stages drawn are 1, 2
 * and 3 unless the scene names others. A bordered square of tiles has its
 * border in the scene's colour and its middle white.
 */
export type GrowthScene = {
  kind: "growth";
  rule: RuleName;
  stages?: number[];
  ask?: number;
  color?: ColorName;
};

export { countOf, type Part, partNames, type RuleName, ruleNames, ruleOf } from "./growth-parts.ts";

/** The steps of each family drawn at their largest, and the smallest they may shrink to. */
const steps: Record<Family, { most: number; least: number }> = {
  dots: { most: 26, least: 13 },
  sticks: { most: 44, least: 26 },
  tiles: { most: 28, least: 13 },
  cards: { most: 48, least: 28 },
};
const plainColour: Record<Family, ColorName> = {
  dots: "orange",
  sticks: "orange",
  tiles: "blue",
  cards: "red",
};
const room = 640 - 2 * margin;
const tallest = 230;
const gap = 30;
/** The size of the stages' names, and on a narrow sheet. */
const labelSize = 15;
const narrowLabel = 18;
const phoneLabel = 20;
/** The rooms a narrow sheet tries before the whole one, the narrowest first. */
const narrowRooms = [narrowWide, 460, 520];
/** The least sizes of a stage's name once a narrow sheet has shrunk the picture, the best first. */
const leastShown = [14, 13, 0];
const labelGap = 22;
const askBox = 64;
const skipWidth = 34;
const lastStage = 8;
const lastAsk = 1000;

/** stagesOf is the stages a scene draws: its own, or 1, 2 and 3. */
export function stagesOf(scene: GrowthScene): number[] {
  return scene.stages ?? [1, 2, 3];
}

function colourOf(scene: GrowthScene): ColorName {
  return scene.color ?? plainColour[ruleOf(scene.rule).family];
}

// --- the layout --------------------------------------------------------------------------------

type Box = { minX: number; minY: number; w: number; h: number };

/** extentOf is the box round what a stage is built of, in steps. */
function extentOf(built: Built): Box {
  const pts: Pt[] = [
    ...built.dots,
    ...built.sticks.flat(),
    ...built.cards.flat(),
    ...built.tiles.flatMap((t): Pt[] => [t.at, [t.at[0] + 1, t.at[1] + 1]]),
  ];
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  return { minX, minY, w: Math.max(...xs) - minX, h: Math.max(...ys) - minY };
}

/** padOf is how far a family's drawing reaches past the points it is built on, at a step. */
function padOf(family: Family, step: number): number {
  if (family === "dots") return dotR(step) + 2;
  if (family === "tiles") return 2;
  return 6;
}

const dotR = (step: number) => step * 0.3;

type Column = { stage: number; built: Built; box: Box; x: number; width: number };
type Laid = {
  step: number;
  columns: Column[];
  /** The x of each row of three dots that stands for stages left out. */
  skips: number[];
  ask: { x: number; width: number } | undefined;
  base: number;
  width: number;
  height: number;
  label: number;
};

const labelOf = (stage: number, tongue: Tongue) =>
  `${tongue.lang === "ru" ? "Фигура" : "Stage"} ${stage}`;
const labelWidth = (stage: number, tongue: Tongue, label: number) =>
  textWidth(labelOf(stage, tongue), label) + 4;

/** layoutAt lays the stages out at a step in a room, or says that they do not fit at it. */
function layoutAt(
  scene: GrowthScene,
  step: number,
  tongue: Tongue,
  wide: number,
  label: number,
): Laid | undefined {
  const family = ruleOf(scene.rule).family;
  const pad = padOf(family, step);
  let x = margin;
  let tall = scene.ask === undefined ? 0 : askBox;
  const skips: number[] = [];
  /** leave puts three dots where the stages between two drawn ones are left out. */
  const leave = (before: number | undefined, after: number) => {
    if (before === undefined || after === before + 1) return;
    skips.push(x + skipWidth / 2 - gap / 2);
    x += skipWidth;
  };
  const columns = stagesOf(scene).map((stage, i): Column => {
    leave(stagesOf(scene)[i - 1], stage);
    const built = buildOf(scene.rule, stage);
    const box = extentOf(built);
    const drawn = box.w * step + 2 * pad;
    tall = Math.max(tall, box.h * step + 2 * pad);
    const width = Math.max(drawn, labelWidth(stage, tongue, label));
    const column = { stage, built, box, x, width };
    x += width + gap;
    return column;
  });
  let ask: Laid["ask"];
  if (scene.ask !== undefined) {
    leave(stagesOf(scene).at(-1), scene.ask);
    const width = Math.max(askBox, labelWidth(scene.ask, tongue, label));
    ask = { x, width };
    x += width + gap;
  }
  const width = x - gap + margin;
  if (width - 2 * margin > wide || tall > tallest) return undefined;
  const base = margin + tall;
  return { step, columns, skips, ask, base, width, height: base + labelGap + label, label };
}

/**
 * layout draws the stages at the largest step at which they fit, at least the family's least. For a
 * narrow sheet it takes the room in which the figures come out largest once the picture is shrunk to
 * the sheet, of those that leave the stages' names well legible there, or as nearly so as any does.
 */
function layout(scene: GrowthScene, tongue: Tongue = english): Laid | undefined {
  const { most, least } = steps[ruleOf(scene.rule).family];
  const fit = (wide: number, label: number) => {
    for (let step = most; step >= least; step -= 0.5) {
      const laid = layoutAt(scene, step, tongue, wide, label);
      if (laid) return laid;
    }
    return undefined;
  };
  if (!tongue.narrow) return fit(room, labelSize);
  const shrink = (l: Laid) => Math.min(1, narrowWide / l.width);
  const name = tongue.phone ? phoneLabel : narrowLabel;
  const all = [...narrowRooms, room].flatMap((wide) => fit(wide, name) ?? []);
  if (all.length === 0) return fit(room, labelSize);
  const read = leastShown.map((least) => all.filter((l) => l.label * shrink(l) >= least));
  const best = read.find((some) => some.length > 0)!;
  return best.reduce((a, b) => (b.step * shrink(b) > a.step * shrink(a) ? b : a), best[0]!);
}

// --- the check ---------------------------------------------------------------------------------

function checkStages(scene: Obj, problems: Problems): number[] {
  if (scene.stages === undefined) return [1, 2, 3];
  const before = problems.length;
  const stages = list(scene.stages, "stages", problems, 2, 4).map((v, i) =>
    int(v, `stages[${i}]`, problems, 1, lastStage),
  );
  if (problems.length > before) return [];
  stages.forEach((s, i) => {
    if (i > 0 && s <= stages[i - 1]!)
      problems.push(`stages[${i}]: must come after stages[${i - 1}], ${stages[i - 1]}`);
  });
  return problems.length > before ? [] : stages;
}

function checkColour(scene: Obj, family: Family, problems: Problems): void {
  if (scene.color === undefined) return;
  if (family === "sticks") problems.push("color: matches are drawn as wood, in no colour");
  else if (!isColor(scene.color) || scene.color === "white")
    problems.push("color: must be a colour other than white");
}

// --- the drawing -------------------------------------------------------------------------------

function drawCard(pen: Pen, a: Pt, b: Pt, colour: ColorName, step: number): void {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) - 2;
  const thick = Math.max(5, step * 0.13);
  const cx = (a[0] + b[0]) / 2;
  const cy = (a[1] + b[1]) / 2;
  const angle = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  pen.el("rect", {
    x: cx - length / 2,
    y: cy - thick / 2,
    width: length,
    height: thick,
    rx: 1.5,
    fill: colors[colour].fill,
    stroke: ink,
    "stroke-width": 1.5,
    transform: `rotate(${n(angle)} ${n(cx)} ${n(cy)})`,
    class: "card",
  });
}

function drawStage(pen: Pen, scene: GrowthScene, lay: Laid, column: Column): void {
  const family = ruleOf(scene.rule).family;
  const { step } = lay;
  const pad = padOf(family, step);
  const colour = colourOf(scene);
  const left = column.x + (column.width - (column.box.w * step + 2 * pad)) / 2 + pad;
  const top = lay.base - pad - column.box.h * step;
  const at = (p: Pt) => ({
    x: left + (p[0] - column.box.minX) * step,
    y: top + (p[1] - column.box.minY) * step,
  });
  for (const t of column.built.tiles) {
    const p = at(t.at);
    pen.el("rect", {
      x: p.x,
      y: p.y,
      width: step,
      height: step,
      fill: t.white ? "#ffffff" : colors[colour].fill,
      stroke: ink,
      "stroke-width": 1.8,
      class: t.white ? "tile white" : "tile",
    });
  }
  for (const [a, b] of column.built.lines) {
    const [p, q] = [at(a), at(b)];
    pen.el("path", {
      d: poly([p, q], false),
      stroke: faint,
      "stroke-width": 2,
      "stroke-linecap": "round",
      class: "guide",
    });
  }
  for (const d of column.built.dots) {
    const p = at(d);
    pen.el("circle", {
      cx: p.x,
      cy: p.y,
      r: dotR(step),
      fill: colors[colour].fill,
      stroke: ink,
      "stroke-width": 1.6,
      class: "dot",
    });
  }
  for (const [a, b] of column.built.sticks) match(pen, at(a), at(b), step * 0.1);
  for (const [a, b] of column.built.cards) {
    const [p, q] = [at(a), at(b)];
    drawCard(pen, [p.x, p.y], [q.x, q.y], colour, step);
  }
  pen.text(column.x + column.width / 2, lay.base + labelGap, labelOf(column.stage, pen.tongue), {
    size: lay.label,
    weight: 600,
  });
}

function drawGrowth(pen: Pen, scene: GrowthScene, lay: Laid): void {
  for (const column of lay.columns) drawStage(pen, scene, lay, column);
  const middle = lay.base - Math.min(lay.base - margin, askBox) / 2;
  for (const skip of lay.skips)
    for (const dx of [-9, 0, 9])
      pen.el("circle", {
        cx: skip + dx,
        cy: middle,
        r: 2.6,
        fill: ink,
        class: "skip",
      });
  if (lay.ask && scene.ask !== undefined) {
    const cx = lay.ask.x + lay.ask.width / 2;
    pen.el("rect", {
      x: cx - askBox / 2,
      y: lay.base - askBox,
      width: askBox,
      height: askBox,
      rx: 10,
      fill: "#ffffff",
      stroke: ink,
      "stroke-width": 2,
      "stroke-dasharray": "6 4",
      class: "ask",
    });
    pen.text(cx, lay.base - askBox / 2, "?", { size: 32 });
    pen.text(cx, lay.base + labelGap, labelOf(scene.ask, pen.tongue), {
      size: lay.label,
      weight: 600,
    });
  }
}

// --- the words ---------------------------------------------------------------------------------

const nouns: Record<Family, [string, string]> = {
  dots: ["dot", "dots"],
  sticks: ["match", "matches"],
  tiles: ["tile", "tiles"],
  cards: ["card", "cards"],
};

function describeGrowth(scene: GrowthScene): string {
  const rule = ruleOf(scene.rule);
  const [one, many] = nouns[rule.family];
  const colour = colors[colourOf(scene)].word;
  const what =
    rule.family === "sticks"
      ? "matches"
      : scene.rule === "tile-borders"
        ? `${colour} tiles and white tiles`
        : rule.family === "cards"
          ? `${colour} playing cards`
          : `${colour} ${many}`;
  const out = [
    `Growing figures of ${what}, side by side, each stage built from the one before by the same rule.`,
  ];
  for (const stage of stagesOf(scene)) {
    const count = countOf(scene.rule, stage);
    const shape = rule.shape(stage, colour);
    out.push(`Stage ${stage}: ${count} ${count === 1 ? one : many}${shape ? `, ${shape}` : ""}.`);
  }
  const stages = stagesOf(scene);
  stages.slice(1).forEach((s, i) => {
    const before = stages[i]!;
    if (s > before + 1) out.push(missedWords(before, s));
  });
  if (scene.ask !== undefined) {
    const last = stages.at(-1)!;
    if (scene.ask > last + 1) out.push(missedWords(last, scene.ask));
    out.push(`Stage ${scene.ask} is not drawn: a question mark in a dashed box stands for it.`);
  }
  return out.join(" ");
}

function describeRu(scene: GrowthScene): string {
  const { family } = ruleOf(scene.rule);
  const colour = colorsRu[colourOf(scene)];
  const piece = piecesRu[family];
  const plain =
    family === "sticks"
      ? ""
      : `${colour.gpl}${scene.rule === "tile-borders" ? " и белых" : family === "cards" ? " игральных" : ""} `;
  const out = [
    `Растущие фигуры из ${plain}${piece.many} стоят рядом; каждая следующая построена из предыдущей по одному и тому же правилу.`,
  ];
  const stages = stagesOf(scene);
  for (const stage of stages) {
    const shape = shapesOfRu[scene.rule](stage, colour);
    out.push(
      `Фигура ${stage}: ${counted(countOf(scene.rule, stage), piece)}${shape ? `, ${shape}` : ""}.`,
    );
  }
  const missed = (before: number, after: number) =>
    after === before + 2
      ? `Фигура ${before + 1} пропущена.`
      : `Фигуры с ${before + 1}-й по ${after - 1}-ю пропущены.`;
  stages.slice(1).forEach((s, i) => {
    if (s > stages[i]! + 1) out.push(missed(stages[i]!, s));
  });
  if (scene.ask !== undefined) {
    const last = stages.at(-1)!;
    if (scene.ask > last + 1) out.push(missed(last, scene.ask));
    out.push(`Фигура ${scene.ask} не нарисована: вместо неё пунктирная рамка со знаком вопроса.`);
  }
  return out.join(" ");
}

function missedWords(before: number, after: number): string {
  return after === before + 2
    ? `Stage ${before + 1} is left out.`
    : `${capital(`stages ${before + 1} to ${after - 1}`)} are left out.`;
}

export const growth: Kind = {
  kind: "growth",
  members: ["kind", "rule", "stages", "ask", "color"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const before = problems.length;
    const rule = oneOf(scene.rule, ruleNames, "rule", problems);
    const stages = checkStages(scene, problems);
    if (scene.ask !== undefined) {
      const bad = problems.length;
      const ask = int(scene.ask, "ask", problems, 2, lastAsk);
      const last = stages.at(-1);
      if (last !== undefined && problems.length === bad && ask <= last)
        problems.push(`ask: must come after the last stage drawn, ${last}`);
    }
    if (problems.length > before) return;
    checkColour(scene, ruleOf(rule).family, problems);
    if (problems.length > before) return;
    if (!layout(scene as unknown as GrowthScene))
      problems.push(
        "stages: drawn side by side, these stages would not fit; draw fewer or earlier ones",
      );
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as GrowthScene;
    const lay = layout(s, pen.tongue);
    // The check laid the stages out in English; another language's labels may need more room.
    if (!lay)
      throw new SceneError([
        "stages: with their labels in ru, these stages would not fit side by side",
      ]);
    drawGrowth(pen, s, lay);
    return { width: lay.width, height: lay.height + margin };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as GrowthScene;
    return tongue.lang === "ru" ? describeRu(s) : describeGrowth(s);
  },
};
