import { SceneError } from "../error.ts";
import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, narrowWide, type Tongue } from "../lang.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import {
  coloured,
  counted,
  listRu,
  measureRu,
  measuresRu,
  type Noun,
  noun,
  numberRu,
  percentRu,
  plural,
} from "../ru.ts";
import { type ColorName, colorNames, colors, ink, isColor, outline } from "../style.ts";
import { n, type P, poly } from "../svg.ts";
import { checkThing, drawThing, nounOf, type Thing, thingKey, wordOf } from "../things.ts";
import { article, capital, listOf } from "../words.ts";
import { arrowHead, drawTap, tag } from "./containers.ts";
import { mix, tones } from "./cubes.ts";
import { drawArrow } from "./fold.ts";
import { q } from "./solids.ts";
import {
  add,
  type Body,
  cmp,
  div,
  type Filled,
  fill,
  fromNumber,
  type Load,
  litre,
  mul,
  type Q,
  rat,
  same,
  say,
  sub,
  toNumber,
  waterAt,
  zero,
} from "./tanks-parts.ts";

/**
 * Tanks: glass tanks shaped as cuboids, drawn as solids are — the front true
 * to size, the depth running up and to the right —, all to one scale, side by
 * side. A tank's length, width and height are written on its edges, or, on a
 * tank closed by a lid, the areas of its faces on them; the water in it
 * stands at a level marked on its left. On its bottom lie stones, each of a
 * volume, and blocks drawn to scale, which may stand out of the water; above
 * it things wait to be dropped in; a tap fills it and a drain at its bottom
 * empties it, so much a minute. A panel after an arrow shows the tank of the
 * panel before once its drop has fallen in, or, closed, turned onto another
 * face; a curved arrow pours all the water of one tank into another. The
 * check proves every level and volume the picture shows from the others
 * exactly, as fractions, and a question mark stands for a level or a
 * stone's volume, the one a question asks.
 */
export const units = ["cm", "dm", "m"] as const;
export type Unit = (typeof units)[number];
export const shows = ["edges", "faces", "none"] as const;
export type Show = (typeof shows)[number];
/** A size: length across the front, width from front to back, height. */
export type Size = [number, number, number];
/** A block, a cuboid or a cube drawn to scale, that sinks and stands on the bottom. */
export type Block = { block: Size; color?: ColorName; count?: number };
/** Stones that sink and lie under the water, each of a volume, or "?". */
export type Stone = { stone: number | "?"; thing?: Thing; count?: number };
export type Sinker = Block | Stone;
export type Tank = {
  label?: string;
  size?: Size;
  show?: Show;
  lid?: boolean;
  water?: number | "full" | "?";
  things?: Sinker[];
  drop?: Sinker[];
  tap?: number;
  drain?: number;
  after?: boolean;
};
export type TanksScene = {
  kind: "tanks";
  unit?: Unit;
  litres?: boolean;
  tanks: Tank[];
  pour?: { from: string; to: string };
};

/** The things that sink, besides balls, which stand for marbles. */
export const sinkers = [
  "nature.rock",
  "nature.shell",
  "thing.gem",
  "thing.coin",
  "thing.key",
  "thing.ring",
  "thing.magnet",
] as const;

const most = { tanks: 4, edge: 500, groups: 3, blocks: 4, stones: 12, volume: 100_000, rate: 1000 };
const tallest = 200;
const widest = 640 - 2 * margin;
/** The widths a narrow sheet tries, the narrowest first; to 570 its words are 9 px on a phone or more. */
const narrowWidths = [narrowWide, 460, 520, 570, widest] as const;
/** A stone of volume "?" is drawn this big, so that its size tells nothing. */
const askedStone = 30;
const panelGap = 34;
const afterGap = 28 + 2 * 14;
const glass = "#e9f4fc";
const back = mix(ink, "#ffffff", 0.55);
const water = colors.blue;
const lineStyle = { stroke: ink, "stroke-width": outline, "stroke-linejoin": "round" } as const;

export function isBlock(s: Sinker): s is Block {
  return "block" in s;
}

function isCube(b: Block): boolean {
  return b.block.every((v) => v === b.block[0]);
}

export function unitOf(scene: TanksScene): Unit {
  return scene.unit ?? "cm";
}

/** sizeOf is a panel's size: its own, or, after an arrow, the size of the panel before. */
export function sizeOf(scene: TanksScene, i: number): Size {
  let k = i;
  while (scene.tanks[k]!.size === undefined) k -= 1;
  return scene.tanks[k]!.size!;
}

/** turned tells whether a panel after an arrow shows its closed tank turned onto another face. */
export function turned(scene: TanksScene, i: number): boolean {
  if (scene.tanks[i]?.after !== true) return false;
  const a = sizeOf(scene, i - 1);
  const b = sizeOf(scene, i);
  return a.some((v, k) => v !== b[k]);
}

/** lidOf tells whether a panel's tank is closed: its own lid, or the lid of the panel before. */
export function lidOf(scene: TanksScene, i: number): boolean {
  const t = scene.tanks[i]!;
  return t.lid === true || (t.after === true && i > 0 && lidOf(scene, i - 1));
}

/** showOf is what a panel writes on its tank: its edges, the areas of its faces, or nothing. */
export function showOf(scene: TanksScene, i: number): Show {
  const t = scene.tanks[i]!;
  return t.show ?? (t.after === true && !turned(scene, i) ? "none" : "edges");
}

// --- the water, worked out exactly --------------------------------------------------------

/** cubic is a volume the scene writes — in litres when it says so — in cubic units of its length. */
export function cubic(scene: TanksScene, x: number): Q {
  return scene.litres ? mul(fromNumber(x), litre[unitOf(scene)]) : fromNumber(x);
}

/** stoneOf is one stone's volume in cubic units: its own, or v for a stone of volume "?". */
function stoneOf(scene: TanksScene, s: Stone, v: Q | undefined): Q | undefined {
  return s.stone === "?" ? v : cubic(scene, s.stone);
}

/**
 * loadOf is what sinkers put in a tank: each block, and the stones' volume
 * together, with v the volume of a stone of volume "?" — none when there is
 * such a stone and v is not known.
 */
export function loadOf(scene: TanksScene, items: readonly Sinker[], v?: Q): Load | undefined {
  const blocks: Body[] = [];
  let stones = zero;
  for (const s of items) {
    const k = s.count ?? 1;
    if (isBlock(s)) {
      const [l, w, h] = s.block;
      for (let j = 0; j < k; j++) blocks.push({ foot: rat(l * w), height: rat(h) });
      continue;
    }
    const each = stoneOf(scene, s, v);
    if (each === undefined) return undefined;
    stones = add(stones, mul(each, rat(k)));
  }
  return { blocks, stones };
}

function join(a: Load, b: Load): Load {
  return { blocks: [...a.blocks, ...b.blocks], stones: add(a.stones, b.stones) };
}

/**
 * State is a panel's tank at the moment it shows: the area of its bottom
 * and its height; its load; the level of its water and the water's volume,
 * each left out when the picture does not tell it; and, when things wait
 * above it, where the water stands once they have fallen in and what spills.
 */
export type State = {
  base: Q;
  height: Q;
  load?: Load;
  level?: Q;
  water?: Q;
  fallen?: Filled;
};

/**
 * statesOf works every panel out in turn, v the volume of a stone of volume
 * "?" when it is known: a panel's water from its level, and a panel after an
 * arrow's level from the water of the panel before, less what spilled.
 */
export function statesOf(scene: TanksScene, v?: Q): State[] {
  const out: State[] = [];
  scene.tanks.forEach((t, i) => {
    const [l, w, h] = sizeOf(scene, i);
    const base = rat(l * w);
    const height = rat(h);
    const load = loadOf(scene, t.things ?? [], v);
    let level: Q | undefined;
    let volume: Q | undefined;
    if (t.after === true) {
      const prev = out[i - 1]!;
      volume =
        prev.water === undefined
          ? undefined
          : prev.fallen
            ? sub(prev.water, prev.fallen.spill)
            : turned(scene, i)
              ? prev.water
              : undefined;
      level = volume && load ? fill(base, height, load, volume).level : undefined;
    } else {
      level =
        t.water === undefined
          ? zero
          : t.water === "full"
            ? height
            : t.water === "?"
              ? undefined
              : fromNumber(t.water);
      volume = level && load ? waterAt(base, load, level) : undefined;
    }
    const dropped = t.drop ? loadOf(scene, t.drop, v) : undefined;
    const fallen =
      volume && load && dropped ? fill(base, height, join(load, dropped), volume) : undefined;
    out.push({
      base,
      height,
      ...(load ? { load } : {}),
      ...(level ? { level } : {}),
      ...(volume ? { water: volume } : {}),
      ...(fallen ? { fallen } : {}),
    });
  });
  return out;
}

/** Unknown is the stone of volume "?": the panel it is dropped from, how many, and its volume when the levels give it. */
export type Unknown = { panel: number; count: number; volume?: Q };

/**
 * unknownOf finds the stone of volume "?" and its volume: the water of the
 * panel it is dropped from, and the level of the panel after it, below the
 * top so that nothing spilled, leave it one volume.
 */
export function unknownOf(scene: TanksScene): Unknown | undefined {
  const i = scene.tanks.findIndex((t) =>
    (t.drop ?? []).some((s) => !isBlock(s) && s.stone === "?"),
  );
  if (i < 0) return undefined;
  const count = (scene.tanks[i]!.drop ?? []).reduce(
    (k, s) => k + (!isBlock(s) && s.stone === "?" ? (s.count ?? 1) : 0),
    0,
  );
  const next = scene.tanks[i + 1];
  const before = statesOf(scene, zero)[i]!;
  if (next?.after !== true || typeof next.water !== "number" || before.water === undefined)
    return { panel: i, count };
  const [l, w, h] = sizeOf(scene, i + 1);
  const shown = fromNumber(next.water);
  if (cmp(shown, rat(h)) >= 0) return { panel: i, count };
  const known = loadOf(scene, next.things ?? [], zero)!;
  const room = sub(waterAt(rat(l * w), known, shown), before.water);
  return { panel: i, count, volume: div(room, rat(count)) };
}

/** indexOf is the place of the panel a label names. */
export function indexOf(scene: TanksScene, label: string): number {
  return scene.tanks.findIndex((t) => t.label === label);
}

/** pouredOf is where the water stands in the tank that all the water of another is poured into. */
export function pouredOf(scene: TanksScene, v?: Q): Filled | undefined {
  if (!scene.pour) return undefined;
  const states = statesOf(scene, v);
  const from = states[indexOf(scene, scene.pour.from)]!;
  const to = states[indexOf(scene, scene.pour.to)]!;
  if (!from.water || !to.water || !to.load) return undefined;
  return fill(to.base, to.height, to.load, add(to.water, from.water));
}

/** rateOf is the water a panel's tap brings and its drain lets out a minute, together, in cubic units. */
export function rateOf(scene: TanksScene, i: number): Q {
  const t = scene.tanks[i]!;
  return sub(cubic(scene, t.tap ?? 0), cubic(scene, t.drain ?? 0));
}

/** facesOf are the areas of a tank's front, top and right side. */
export function facesOf(size: Size): [number, number, number] {
  const [l, w, h] = size;
  return [l * h, l * w, w * h];
}

// --- the words ----------------------------------------------------------------------------

const lengthWord: Record<Unit, string> = { cm: "centimetres", dm: "decimetres", m: "metres" };

function len(scene: TanksScene, x: number | Q): string {
  const v = typeof x === "number" ? String(x) : say(x);
  return `${v} ${v === "1" ? lengthWord[unitOf(scene)].slice(0, -1) : lengthWord[unitOf(scene)]}`;
}

function area(scene: TanksScene, x: number): string {
  return `${x} square ${x === 1 ? lengthWord[unitOf(scene)].slice(0, -1) : lengthWord[unitOf(scene)]}`;
}

/** volumeWords says a volume as the scene writes it: litres, or cubic units. */
function volumeWords(scene: TanksScene, x: number): string {
  if (scene.litres) return `${x} ${x === 1 ? "litre" : "litres"}`;
  return `${x} cubic ${x === 1 ? lengthWord[unitOf(scene)].slice(0, -1) : lengthWord[unitOf(scene)]}`;
}

/** markIn writes a number and its unit in a tongue: "0.5 l/min" is "0,5 л/мин" in Russian. */
function markIn(tongue: Tongue, mark: string): string {
  if (tongue.lang === "en") return mark;
  return measuresRu(percentRu(mark)).replace("/min", "/мин");
}

function volumeMark(scene: TanksScene, x: number): string {
  return scene.litres ? `${x} l` : `${x} ${unitOf(scene)}³`;
}

function rateMark(scene: TanksScene, x: number): string {
  return scene.litres ? `${x} l/min` : `${x} ${unitOf(scene)}³/min`;
}

function blockMark(scene: TanksScene, b: Block): string {
  const [l, w, h] = b.block;
  return isCube(b) ? `${l} ${unitOf(scene)}` : `${l} × ${w} × ${h} ${unitOf(scene)}`;
}

function blockWords(scene: TanksScene, b: Block, many: boolean): string {
  const [l, w, h] = b.block;
  const c = colors[b.color ?? "red"].word;
  if (isCube(b)) return `${c} ${many ? "cubes" : "cube"} with edges of ${len(scene, l)}`;
  return `${c} ${many ? "blocks" : "block"} ${len(scene, l)} long, ${len(scene, w)} wide and ${len(scene, h)} tall`;
}

function thingOf(s: Stone): Thing {
  return s.thing ?? "nature.rock";
}

function sinkerWords(scene: TanksScene, s: Sinker): string {
  const k = s.count ?? 1;
  if (isBlock(s))
    return k === 1 ? article(blockWords(scene, s, false)) : `${k} ${blockWords(scene, s, true)}`;
  const what = k === 1 ? article(wordOf(thingOf(s))) : `${k} ${wordOf(thingOf(s), k)}`;
  const each = k === 1 ? "" : " each";
  if (s.stone === "?")
    return `${what} with a question mark for ${k === 1 ? "its volume" : "the volume of each"}`;
  return `${what} of ${volumeWords(scene, s.stone)}${each}`;
}

function sizeWords(scene: TanksScene, size: Size): string {
  const [l, w, h] = size;
  return `${len(scene, l)} long, ${len(scene, w)} wide and ${len(scene, h)} tall`;
}

function sayPanel(scene: TanksScene, i: number): string {
  const t = scene.tanks[i]!;
  const size = sizeOf(scene, i);
  const lid = lidOf(scene, i);
  const show = showOf(scene, i);
  const parts: string[] = [];
  const name = t.label === undefined ? "" : `${t.label}: `;
  if (t.after) {
    parts.push(
      turned(scene, i)
        ? `${name}an arrow leads to the same closed tank turned onto another face, now ${sizeWords(scene, size)}`
        : `${name}an arrow leads to the same tank once what was above it has fallen in`,
    );
  } else {
    const kind = lid ? "a closed glass tank" : "a glass tank open at the top";
    parts.push(`${name}${kind}${show === "edges" ? `, ${sizeWords(scene, size)}` : ""}`);
  }
  if (show === "faces") {
    const [front, top, side] = facesOf(size);
    parts.push(
      `the areas of its faces are written on them: the front ${area(scene, front)}, the top ${area(scene, top)} and the right side ${area(scene, side)}`,
    );
  }
  if (t.water === "?") parts.push("a question mark stands for how deep its water is");
  else if (t.water === "full") parts.push("it is full of water to the top");
  else if (t.water === undefined) {
    if (!t.after && show !== "faces") parts.push("it is empty");
  } else parts.push(`the water in it stands ${len(scene, t.water)} deep`);
  const things = t.things ?? [];
  if (things.length > 0)
    parts.push(
      `on its bottom ${things.length === 1 && (things[0]!.count ?? 1) === 1 ? "lies" : "lie"} ${listOf(things.map((s) => sinkerWords(scene, s)))}`,
    );
  const drop = t.drop ?? [];
  if (drop.length > 0)
    parts.push(
      `above it, with an arrow down into it, ${listOf(drop.map((s) => sinkerWords(scene, s)))}`,
    );
  if (t.tap !== undefined) parts.push(`a tap fills it with ${volumeWords(scene, t.tap)} a minute`);
  if (t.drain !== undefined)
    parts.push(`a drain at its bottom lets out ${volumeWords(scene, t.drain)} a minute`);
  return `${capital(parts[0]!)}${parts.length > 1 ? `; ${parts.slice(1).join("; ")}` : ""}.`;
}

// --- the words in Russian -----------------------------------------------------------------

const cubeRu = noun("m", "куб", "куба", "кубов", "кубы");
const slabRu = noun("m", "брусок", "бруска", "брусков", "бруски");
const litreRu = noun("m", "литр", "литра", "литров", "литры");
const eachRu: Record<Noun["g"], { nom: string; gen: string }> = {
  m: { nom: "каждый", gen: "каждого" },
  f: { nom: "каждая", gen: "каждой" },
  n: { nom: "каждое", gen: "каждого" },
};
function blockRu(b: Block): Noun {
  return isCube(b) ? cubeRu : slabRu;
}

function lengthRu(scene: TanksScene, x: number, power?: "square" | "cubic"): string {
  return measureRu(x, unitOf(scene), power);
}

function volumeRu(scene: TanksScene, x: number): string {
  if (!scene.litres) return lengthRu(scene, x, "cubic");
  return `${numberRu(x)} ${plural(x, litreRu.one, litreRu.few, litreRu.many)}`;
}

function sizeRu(scene: TanksScene, size: Size): string {
  const [l, w, h] = size.map((x) => lengthRu(scene, x)) as [string, string, string];
  return `длиной ${l}, шириной ${w} и высотой ${h}`;
}

function sinkerRu(scene: TanksScene, s: Sinker, tongue: Tongue): string {
  const k = s.count ?? 1;
  const some = (word: Noun) => (k === 1 ? word.one : counted(k, word));
  if (isBlock(s)) {
    const how = isCube(s) ? `с ребром ${lengthRu(scene, s.block[0])}` : sizeRu(scene, s.block);
    return `${some(coloured(s.color ?? "red", blockRu(s)))} ${how}`;
  }
  const word = nounOf(thingOf(s), tongue);
  const each = eachRu[word.g];
  if (s.stone === "?")
    return `${some(word)} со знаком вопроса вместо объёма${k === 1 ? "" : ` ${each.gen}`}`;
  return `${some(word)}${k === 1 ? "" : `, ${each.nom}`} объёмом ${volumeRu(scene, s.stone)}`;
}

function waterRu(scene: TanksScene, t: Tank, show: Show): string[] {
  if (t.water === "?") return ["вместо глубины воды в нём знак вопроса"];
  if (t.water === "full") return ["он полон воды до краёв"];
  if (t.water !== undefined) return [`вода в нём стоит на высоте ${lengthRu(scene, t.water)}`];
  return !t.after && show !== "faces" ? ["воды в нём нет"] : [];
}

/** panelRu says a panel in Russian, the same facts as sayPanel, in its order. */
function panelRu(scene: TanksScene, i: number, tongue: Tongue): string {
  const t = scene.tanks[i]!;
  const size = sizeOf(scene, i);
  const show = showOf(scene, i);
  const some = (items: readonly Sinker[]) => listRu(items.map((s) => sinkerRu(scene, s, tongue)));
  const alone = (items: readonly Sinker[]) => items.length === 1 && (items[0]!.count ?? 1) === 1;
  const parts: string[] = [];
  if (!t.after)
    parts.push(
      `${lidOf(scene, i) ? "закрытый стеклянный бак" : "стеклянный бак, открытый сверху"}${show === "edges" ? `, ${sizeRu(scene, size)}` : ""}`,
    );
  else if (turned(scene, i))
    parts.push(
      `стрелка ведёт к тому же закрытому баку, повёрнутому на другую грань: теперь он ${sizeRu(scene, size)}`,
    );
  else parts.push("стрелка ведёт к тому же баку, когда в него упало то, что было над ним");
  if (show === "faces") {
    const [front, top, side] = facesOf(size).map((x) => lengthRu(scene, x, "square"));
    parts.push(`на гранях написаны их площади: передняя ${front}, верхняя ${top}, правая ${side}`);
  }
  parts.push(...waterRu(scene, t, show));
  if (t.things) parts.push(`на дне ${alone(t.things) ? "лежит" : "лежат"} ${some(t.things)}`);
  if (t.drop) parts.push(`над ним, со стрелкой вниз в бак, ${some(t.drop)}`);
  if (t.tap !== undefined) parts.push(`кран наливает в него ${volumeRu(scene, t.tap)} в минуту`);
  if (t.drain !== undefined)
    parts.push(`через слив у дна из него уходит ${volumeRu(scene, t.drain)} в минуту`);
  const name = t.label === undefined ? "" : `${tongue.own(t.label)}: `;
  return `${capital(`${name}${parts.join("; ")}`)}.`;
}

function sceneRu(s: TanksScene, tongue: Tongue): string {
  const k = s.tanks.length;
  const head =
    k === 1
      ? ""
      : `${k} ${plural(k, "рисунок", "рисунка", "рисунков")} баков рядом, слева направо, в одном масштабе. `;
  const panels = s.tanks.map((_, i) => panelRu(s, i, tongue)).join(" ");
  if (!s.pour) return `${head}${panels}`;
  const from = tongue.own(s.pour.from);
  const to = tongue.own(s.pour.to);
  return `${head}${panels} Изогнутая стрелка от бака ${from} к баку ${to}: всю воду из бака ${from} переливают в бак ${to}.`;
}

// --- the layout ---------------------------------------------------------------------------

type Spot = { x: number; y: number; z: number };
/** Inside is a thing on the bottom of a tank: a block by its front bottom left corner, or a stone by its centre and its size in the picture. */
type Inside = { sinker: Sinker; spot: Spot; px: number };
type Group = { sinker: Sinker; width: number; height: number; mark: string; px: number };

/** Geo is one panel laid out at a scale, about the front bottom left corner of its tank. */
type Geo = {
  i: number;
  size: Size;
  s: number;
  inside: Inside[];
  /** How far along the bottom its things reach, in units. */
  filled: number;
  groups: Group[];
  /** Whether the marks of the things dropped stand over them, not beside. */
  over: boolean;
  dropWidth: number;
  dropHeight: number;
  legend: { words: string; ask: boolean }[];
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** Where the bottom rows go: the length, the drain's rate if it goes under it, the legend, the label. */
  lengthY: number;
  drainBelow: boolean;
  legendY: number;
  captionY: number;
};

/** at puts a point of a tank, in units, on the page about its front bottom left corner. */
function at(s: number, x: number, y: number, z: number): P {
  return { x: s * (x + q * y), y: -s * (z + q * y) };
}

function levelMark(scene: TanksScene, t: Tank, tongue: Tongue): string | undefined {
  if (typeof t.water === "number") return markIn(tongue, `${t.water} ${unitOf(scene)}`);
  return undefined;
}

/**
 * stonePx is how big a stone is drawn: about as wide as a ball of its
 * volume, to the tank's scale, but never under 20 px or over 56 px.
 */
function stonePx(scene: TanksScene, st: Stone, s: number): number {
  if (st.stone === "?") return askedStone;
  const v = toNumber(cubic(scene, st.stone));
  return Math.min(56, Math.max(20, 1.24 * Math.cbrt(v) * s));
}

/** stoneMark writes the volume of a heap's stones beside it, "?" where it is asked. */
function stoneMark(scene: TanksScene, s: Stone, tongue: Tongue): string {
  if (s.stone === "?") return "?";
  const mark = markIn(tongue, volumeMark(scene, s.stone));
  if ((s.count ?? 1) === 1) return mark;
  return tongue.lang === "ru" ? `по ${mark}` : `${mark} each`;
}

function groupOf(scene: TanksScene, s: Sinker, scale: number, tongue: Tongue): Group {
  const k = s.count ?? 1;
  if (isBlock(s)) {
    const [l, w, h] = s.block;
    const one = (l + q * w) * scale;
    return {
      sinker: s,
      width: k * one + (k - 1) * 6,
      height: (h + q * w) * scale,
      mark: markIn(tongue, blockMark(scene, s)),
      px: 0,
    };
  }
  const px = stonePx(scene, s, scale);
  return {
    sinker: s,
    width: k * px + (k - 1) * 5,
    height: px,
    mark: stoneMark(scene, s, tongue),
    px,
  };
}

/** sizeOn is the size of the lengths and the marks on a sheet: larger on a phone's. */
const sizeOn = (tongue: Tongue): number => (tongue.phone ? 20 : 15);

const captionOn = (tongue: Tongue): number => (tongue.phone ? 20 : 16);

function markWidth(mark: string, tongue: Tongue): number {
  return Math.max(mark === "?" ? 26 : 0, textWidth(mark, sizeOn(tongue)) + 10);
}

/** legendName names what a line of the legend measures: "the cube", "each rock"; in Russian "куб", "каждый камень". */
function legendName(s: Sinker, tongue: Tongue): string {
  const many = (s.count ?? 1) > 1;
  if (tongue.lang === "ru") {
    const word = isBlock(s) ? blockRu(s) : nounOf(thingOf(s), tongue);
    return many ? `${eachRu[word.g].nom} ${word.one}` : word.one;
  }
  const word = isBlock(s) ? (isCube(s) ? "cube" : "block") : wordOf(thingOf(s));
  return `${many ? "each" : "the"} ${word}`;
}

function legendOf(scene: TanksScene, t: Tank, tongue: Tongue): { words: string; ask: boolean }[] {
  if (t.after) return [];
  return (t.things ?? []).map((s) => {
    const name = legendName(s, tongue);
    if (!isBlock(s) && s.stone === "?") return { words: `${name}:`, ask: true };
    const mark = isBlock(s) ? blockMark(scene, s) : volumeMark(scene, s.stone as number);
    return { words: `${name}: ${markIn(tongue, mark)}`, ask: false };
  });
}

function legendWidth(line: { words: string; ask: boolean }, tongue: Tongue): number {
  return textWidth(line.words, sizeOn(tongue)) + (line.ask ? 34 : 0);
}

/** The room of a mark over what it measures. */
const markOver = 30;

/** slotOf is how wide a group of things dropped is with its mark. */
const slotOf = (g: Group, over: boolean, tongue: Tongue): number =>
  over ? Math.max(g.width, markWidth(g.mark, tongue)) : g.width + 6 + markWidth(g.mark, tongue);

function geoOf(scene: TanksScene, i: number, s: number, tongue: Tongue): Geo {
  const t = scene.tanks[i]!;
  const size = sizeOf(scene, i);
  const [l, w, h] = size;
  const show = showOf(scene, i);
  // things on the bottom, from the left: blocks to scale, then stones
  // Each thing stands clear of the one before on the page too, its right side included.
  const inside: Inside[] = [];
  const apart = 6 / s;
  let x = Math.max(l * 0.04, apart);
  let edge = Number.NEGATIVE_INFINITY;
  for (const sinker of t.things ?? []) {
    for (let k = 0; k < (sinker.count ?? 1); k++) {
      if (isBlock(sinker)) {
        const [bl, bw] = sinker.block;
        const y = (w - bw) / 2;
        x = Math.max(x, edge + apart - q * y);
        inside.push({ sinker, spot: { x, y, z: 0 }, px: 0 });
        edge = x + bl + q * (y + bw);
        x += bl + apart;
      } else {
        const px = stonePx(scene, sinker, s);
        const d = px / s;
        const y = Math.max(d / 2, w * 0.3);
        const c = Math.max(x + d / 2, edge + apart + d / 2 - q * y);
        inside.push({ sinker, spot: { x: c, y, z: 0 }, px });
        edge = c + d / 2 + q * y;
        x = c + d / 2 + 4 / s;
      }
    }
  }
  const groups = (t.drop ?? []).map((sinker) => groupOf(scene, sinker, s, tongue));
  // On a phone's sheet the marks of several things stand over them, so that they take less width.
  const over = tongue.phone && groups.length > 1;
  const dropWidth =
    groups.reduce((m, g) => m + slotOf(g, over, tongue), 0) + Math.max(0, groups.length - 1) * 16;
  const dropHeight = Math.max(0, ...groups.map((g) => g.height)) + (over ? markOver : 0);
  const legend = legendOf(scene, t, tongue);
  const level = levelMark(scene, t, tongue);
  // the extents about the tank's front bottom left corner
  const tankW = (l + q * w) * s;
  const rimBack = -(h + q * w) * s;
  let left = level ? -(textWidth(level, sizeOn(tongue)) + 26) : 0;
  let right = tankW;
  if (show === "edges") {
    const wm = at(s, l, w / 2, 0);
    const hm = at(s, l, w, h / 2);
    right = Math.max(
      right,
      wm.x + 10 + textWidth(len2(scene, w, tongue), sizeOn(tongue)),
      hm.x + 10 + textWidth(len2(scene, h, tongue), sizeOn(tongue)),
    );
  }
  if (show === "faces") {
    const [, , side] = facesOf(size);
    const face = q * w * s;
    const mark = areaMark(scene, side, tongue);
    if (markWidth(mark, tongue) + 6 > face)
      right = Math.max(right, tankW + 30 + markWidth(mark, tongue));
  }
  let top = rimBack - 6;
  if (groups.length > 0) {
    const cx = at(s, l / 2, w / 2, h).x;
    left = Math.min(left, cx - dropWidth / 2);
    right = Math.max(right, cx + dropWidth / 2);
    top = rimBack - 40 - dropHeight;
  }
  if (t.tap !== undefined) {
    const spout = at(s, l * 0.2, w / 2, h).x;
    const mark = markIn(tongue, rateMark(scene, t.tap));
    left = Math.min(left, spout - 36, spout - 14 - markWidth(mark, tongue) / 2);
    right = Math.max(right, spout - 14 + markWidth(mark, tongue) / 2);
    top = rimBack - 14 - 66;
  }
  if (show === "faces") {
    const topFace = q * w * s;
    if (topFace < 30) top = Math.min(top, rimBack - 30);
  }
  let y = 6;
  let lengthY = 0;
  if (show === "edges") {
    lengthY = y + 12;
    y += 26;
  }
  let drainBelow = false;
  if (t.drain !== undefined) {
    const px = l * s * 0.82;
    const mark = markIn(tongue, rateMark(scene, t.drain));
    const lw = show === "edges" ? textWidth(len2(scene, l, tongue), sizeOn(tongue)) : 0;
    drainBelow = show === "edges" && l * s * 0.5 + lw / 2 + 8 > px + 10;
    right = Math.max(right, px + 12 + markWidth(mark, tongue));
    y = Math.max(y, drainBelow ? 64 : 36);
  }
  const legendY = y + 10;
  y += legend.length * 22;
  for (const line of legend) {
    const lw = legendWidth(line, tongue);
    left = Math.min(left, tankW / 2 - lw / 2);
    right = Math.max(right, tankW / 2 + lw / 2);
  }
  const captionY = y + 14;
  if (t.label !== undefined) {
    y += 26;
    const cw = textWidth(tongue.own(t.label), captionOn(tongue));
    left = Math.min(left, (l * s) / 2 - cw / 2);
    right = Math.max(right, (l * s) / 2 + cw / 2);
  }
  return {
    i,
    size,
    s,
    inside,
    filled: x,
    groups,
    over,
    dropWidth,
    dropHeight,
    legend,
    left,
    right,
    top,
    bottom: y,
    lengthY,
    drainBelow,
    legendY,
    captionY,
  };
}

function len2(scene: TanksScene, x: number, tongue: Tongue): string {
  return markIn(tongue, `${x} ${unitOf(scene)}`);
}

function areaMark(scene: TanksScene, x: number, tongue: Tongue): string {
  return markIn(tongue, `${x} ${unitOf(scene)}²`);
}

/** Layout is every panel laid out at one scale, each with the x of its tank's corner. */
type Layout = {
  s: number;
  geos: Geo[];
  xs: number[];
  baseline: number;
  width: number;
  height: number;
  arcY?: number;
};

function gapBefore(scene: TanksScene, i: number): number {
  return scene.tanks[i]!.after ? afterGap : panelGap;
}

function spanOf(scene: TanksScene, geos: readonly Geo[]): number {
  return geos.reduce((m, g, i) => m + g.right - g.left + (i > 0 ? gapBefore(scene, i) : 0), 0);
}

/** layout lays the panels out in the words of a tongue, no wider than wide where they can be. */
export function layout(scene: TanksScene, tongue: Tongue = english, wide: number = widest): Layout {
  const sizes = scene.tanks.map((_, i) => sizeOf(scene, i));
  let s = Math.min(...sizes.map(([, w, h]) => tallest / (h + q * w)));
  for (let k = 0; k < 4; k++) {
    const geos = scene.tanks.map((_, i) => geoOf(scene, i, s, tongue));
    const span = spanOf(scene, geos);
    if (span <= wide) break;
    const tanks = sizes.reduce((m, [l, w]) => m + (l + q * w) * s, 0);
    const fixed = span - tanks;
    s = (s * Math.max(wide - fixed, wide * 0.2)) / tanks;
  }
  const geos = scene.tanks.map((_, i) => geoOf(scene, i, s, tongue));
  const xs: number[] = [];
  let x = margin;
  geos.forEach((g, i) => {
    if (i > 0) x += gapBefore(scene, i);
    xs.push(x - g.left);
    x += g.right - g.left;
  });
  let top = Math.min(...geos.map((g) => g.top));
  let arcY: number | undefined;
  if (scene.pour) {
    const a = geos[indexOf(scene, scene.pour.from)]!;
    const b = geos[indexOf(scene, scene.pour.to)]!;
    arcY = Math.min(a.top, b.top) - 44;
    top = Math.min(top, arcY - 4);
  }
  const baseline = margin - top;
  const bottom = Math.max(...geos.map((g) => g.bottom));
  return {
    s,
    geos,
    xs,
    baseline,
    width: x + margin,
    height: baseline + bottom + margin,
    ...(arcY === undefined ? {} : { arcY: baseline + arcY }),
  };
}

// --- the drawing --------------------------------------------------------------------------

function face(pen: Pen, pts: P[], fill: string, extra: Record<string, string | number> = {}): void {
  pen.el("path", { d: poly(pts), fill, ...lineStyle, "stroke-width": 2, ...extra });
}

/** drawBlock draws a cuboid from its front bottom left corner, from height z0 up to z1. */
function drawBlock(
  pen: Pen,
  to: (x: number, y: number, z: number) => P,
  b: Block,
  o: Spot,
  z0: number,
  z1: number,
): void {
  const [l, w] = b.block;
  const t = tones(b.color ?? "red");
  const x1 = o.x + l;
  const y1 = o.y + w;
  pen.add('<g class="block">');
  face(pen, [to(o.x, o.y, z0), to(x1, o.y, z0), to(x1, o.y, z1), to(o.x, o.y, z1)], t.front);
  face(pen, [to(x1, o.y, z0), to(x1, y1, z0), to(x1, y1, z1), to(x1, o.y, z1)], t.right);
  face(pen, [to(o.x, o.y, z1), to(x1, o.y, z1), to(x1, y1, z1), to(o.x, y1, z1)], t.top);
  pen.add("</g>");
}

function drawStone(pen: Pen, s: Stone, cx: number, cy: number, px: number): void {
  pen.add('<g class="stone">');
  drawThing(pen, thingOf(s), cx, cy, px);
  pen.add("</g>");
}

function drawMark(pen: Pen, x: number, y: number, mark: string): void {
  tag(pen, x, y, mark, sizeOn(pen.tongue));
}

function drawTank(pen: Pen, scene: TanksScene, lay: Layout, i: number, state: State): void {
  const g = lay.geos[i]!;
  const t = scene.tanks[i]!;
  const s = lay.s;
  const [l, w, h] = g.size;
  const ox = lay.xs[i]!;
  const oy = lay.baseline;
  const to = (x: number, y: number, z: number): P => {
    const p = at(s, x, y, z);
    return { x: ox + p.x, y: oy + p.y };
  };
  const show = showOf(scene, i);
  const lid = lidOf(scene, i);
  const { tongue } = pen;
  // the walls behind, seen through the glass
  pen.add('<g class="tank">');
  face(pen, [to(0, w, 0), to(l, w, 0), to(l, w, h), to(0, w, h)], glass, { stroke: "none" });
  face(pen, [to(0, 0, 0), to(0, w, 0), to(0, w, h), to(0, 0, h)], glass, { stroke: "none" });
  face(pen, [to(0, 0, 0), to(l, 0, 0), to(l, w, 0), to(0, w, 0)], mix(glass, ink, 0.06), {
    stroke: "none",
  });
  pen.el("path", {
    d: `${poly([to(0, 0, 0), to(0, w, 0), to(l, w, 0)], false)}${poly([to(0, w, 0), to(0, w, h)], false)}`,
    fill: "none",
    stroke: back,
    "stroke-width": 1.6,
    "stroke-linejoin": "round",
  });
  // the water's level, as it is drawn: none for a question mark
  const level = t.water === "?" ? undefined : state.level;
  const lv = level === undefined ? 0 : toNumber(level);
  // things on the bottom: what the water hides, then the water, then what stands out of it
  const blocks = g.inside.filter((k) => isBlock(k.sinker));
  for (const k of blocks)
    drawBlock(
      pen,
      to,
      k.sinker as Block,
      k.spot,
      0,
      Math.min((k.sinker as Block).block[2], lv || Number.POSITIVE_INFINITY),
    );
  for (const k of g.inside)
    if (!isBlock(k.sinker)) {
      const c = to(k.spot.x, k.spot.y, 0);
      drawStone(pen, k.sinker, c.x, c.y - k.px / 2 - 1, k.px);
    }
  if (lv > 0) {
    const fronts = [to(0, 0, 0), to(l, 0, 0), to(l, 0, lv), to(0, 0, lv)];
    const side = [to(l, 0, 0), to(l, w, 0), to(l, w, lv), to(l, 0, lv)];
    const surface = [to(0, 0, lv), to(l, 0, lv), to(l, w, lv), to(0, w, lv)];
    pen.el("path", {
      d: poly(side),
      fill: mix(water.fill, "#ffffff", 0.25),
      "fill-opacity": 0.55,
      class: "water",
    });
    pen.el("path", {
      d: poly(surface),
      fill: mix(water.fill, "#ffffff", 0.62),
      "fill-opacity": 0.7,
    });
    pen.el("path", {
      d: poly(fronts),
      fill: mix(water.fill, "#ffffff", 0.42),
      "fill-opacity": 0.55,
    });
    pen.el("path", {
      d: poly([to(0, 0, lv), to(l, 0, lv), to(l, w, lv)], false),
      fill: "none",
      stroke: water.dark,
      "stroke-width": 2,
      "stroke-linejoin": "round",
    });
  }
  for (const k of blocks) {
    const b = k.sinker as Block;
    if (lv > 0 && b.block[2] > lv) drawBlock(pen, to, b, k.spot, lv, b.block[2]);
  }
  // the tap's stream runs into the water
  if (t.tap !== undefined) {
    const spout = to(l * 0.2, w / 2, h);
    const sy = to(0, w, h).y - 14;
    const end = to(l * 0.2, w / 2, lv).y;
    pen.el("rect", {
      x: spout.x - 2.5,
      y: sy + 2,
      width: 5,
      height: Math.max(0, end - sy - 2),
      fill: mix(water.fill, "#ffffff", 0.3),
      class: "stream",
    });
  }
  // the glass in front: its edges, the lid, the rim
  if (lid)
    face(
      pen,
      [to(0, 0, h), to(l, 0, h), to(l, w, h), to(0, w, h)],
      mix(colors.gray.fill, "#ffffff", 0.45),
      {
        "fill-opacity": 0.6,
        stroke: "none",
      },
    );
  pen.el("path", {
    d:
      poly([to(0, 0, 0), to(l, 0, 0), to(l, 0, h), to(0, 0, h)]) +
      poly([to(l, 0, 0), to(l, w, 0), to(l, w, h), to(l, 0, h)], false) +
      poly([to(0, 0, h), to(0, w, h), to(l, w, h)], false),
    fill: "none",
    ...lineStyle,
  });
  pen.add("</g>");
  if (t.water === "?") {
    const c = to(l / 2, 0, h * 0.62);
    pen.el("circle", {
      cx: c.x,
      cy: c.y,
      r: 16,
      fill: "#ffffff",
      stroke: ink,
      "stroke-width": 2,
      "stroke-dasharray": "4 3",
      class: "ask",
    });
    pen.text(c.x, c.y, "?", { size: 20 });
  }
  // the level, marked on the left
  const mark = levelMark(scene, t, tongue);
  if (mark && lv > 0) {
    const x = ox - 10;
    const y1 = oy - lv * s;
    pen.el("path", {
      d: `M${n(x - 4)} ${n(oy)}H${n(x + 4)}M${n(x)} ${n(oy)}V${n(y1)}M${n(x - 4)} ${n(y1)}H${n(x + 4)}`,
      stroke: ink,
      "stroke-width": 1.8,
      class: "level",
    });
    pen.text(x - 8, (oy + y1) / 2, mark, { size: sizeOn(tongue), anchor: "end" });
  }
  // the measures
  if (show === "edges") {
    pen.text(ox + (l * s) / 2, oy + g.lengthY, len2(scene, l, tongue), { size: sizeOn(tongue) });
    const wm = to(l, w / 2, 0);
    pen.text(wm.x + 10, wm.y + 8, len2(scene, w, tongue), {
      size: sizeOn(tongue),
      anchor: "start",
    });
    const hm = to(l, w, h / 2);
    pen.text(hm.x + 10, hm.y, len2(scene, h, tongue), { size: sizeOn(tongue), anchor: "start" });
  }
  if (show === "faces") {
    const [front, top, side] = facesOf(g.size);
    const fc = to(l / 2, 0, h / 2);
    drawMark(pen, fc.x, fc.y, areaMark(scene, front, tongue));
    const tc = to(l / 2, w / 2, h);
    const topRoom = q * w * s;
    drawMark(pen, tc.x, topRoom >= 30 ? tc.y : to(0, w, h).y - 16, areaMark(scene, top, tongue));
    const sm = areaMark(scene, side, tongue);
    const sc = to(l, w / 2, h / 2);
    if (markWidth(sm, tongue) + 6 <= q * w * s) drawMark(pen, sc.x, sc.y, sm);
    else {
      const x = ox + (l + q * w) * s + 26 + markWidth(sm, tongue) / 2;
      pen.el("path", {
        d: `M${n(sc.x)} ${n(sc.y)}H${n(x - markWidth(sm, tongue) / 2)}`,
        stroke: ink,
        "stroke-width": 1.5,
      });
      pen.el("circle", { cx: sc.x, cy: sc.y, r: 3, fill: ink });
      drawMark(pen, x, sc.y, sm);
    }
  }
  // what waits above, and the arrow down into the tank
  if (g.groups.length > 0) {
    const cx = to(l / 2, w / 2, h).x;
    const rim = to(0, w, h).y;
    const bottom = rim - 34;
    let x = cx - g.dropWidth / 2;
    for (const gr of g.groups) {
      const k = gr.sinker.count ?? 1;
      const slot = slotOf(gr, g.over, tongue);
      const from = x;
      if (g.over) x += (slot - gr.width) / 2;
      if (isBlock(gr.sinker)) {
        const [bl, bw, bh] = gr.sinker.block;
        const one = (bl + q * bw) * s;
        for (let j = 0; j < k; j++) {
          const bx = x + j * (one + 6);
          const up = (x0: number, y0: number, z0: number): P => {
            const p = at(s, x0, y0, z0);
            return { x: bx + p.x, y: bottom + p.y };
          };
          drawBlock(pen, up, gr.sinker, { x: 0, y: 0, z: 0 }, 0, bh);
        }
      } else
        for (let j = 0; j < k; j++)
          drawStone(pen, gr.sinker, x + gr.px / 2 + j * (gr.px + 5), bottom - gr.px / 2, gr.px);
      if (g.over) {
        drawMark(pen, from + slot / 2, bottom - gr.height - markOver / 2, gr.mark);
        x = from + slot + 16;
        continue;
      }
      x += gr.width + 6;
      drawMark(
        pen,
        x + markWidth(gr.mark, tongue) / 2,
        bottom - Math.min(gr.height, 40) / 2,
        gr.mark,
      );
      x += markWidth(gr.mark, tongue) + 16;
    }
    const tip = to(l / 2, w / 2, h).y - 4;
    pen.el("path", {
      d: `M${n(cx)} ${n(bottom + 6)}V${n(tip - 8)}`,
      stroke: ink,
      "stroke-width": 3,
      "stroke-linecap": "round",
      class: "drop",
    });
    arrowHead(pen, cx, tip, 0, 1);
  }
  if (t.tap !== undefined) {
    const spout = to(l * 0.2, w / 2, h);
    const sy = to(0, w, h).y - 14;
    drawTap(pen, spout.x, sy);
    drawMark(pen, spout.x - 14, sy - 54, markIn(tongue, rateMark(scene, t.tap)));
  }
  if (t.drain !== undefined) {
    const px = ox + l * s * 0.82;
    pen.el("path", {
      d: `M${n(px)} ${n(oy + 1)}V${n(oy + 18)}`,
      stroke: ink,
      "stroke-width": 11,
      "stroke-linecap": "round",
    });
    pen.el("path", {
      d: `M${n(px)} ${n(oy + 1)}V${n(oy + 18)}`,
      stroke: colors.gray.fill,
      "stroke-width": 6,
      "stroke-linecap": "round",
      class: "drain",
    });
    pen.el("rect", {
      x: px - 9,
      y: oy + 7,
      width: 18,
      height: 6,
      rx: 2,
      fill: colors.red.fill,
      stroke: ink,
      "stroke-width": 1.6,
    });
    pen.el("path", {
      d: `M${n(px)} ${n(oy + 24)}q-4 6 0 8q4 -2 0 -8Z`,
      fill: mix(water.fill, "#ffffff", 0.3),
      stroke: water.dark,
      "stroke-width": 1.2,
    });
    const mark = markIn(tongue, rateMark(scene, t.drain));
    const ty = g.drainBelow ? oy + 46 : oy + 16;
    drawMark(pen, px + 12 + markWidth(mark, tongue) / 2, ty, mark);
  }
  g.legend.forEach((line, k) => {
    const cx = ox + ((l + q * w) * s) / 2;
    const y = oy + g.legendY + k * 22;
    const lw = legendWidth(line, tongue);
    pen.text(cx - lw / 2, y, line.words, { size: sizeOn(tongue), weight: 600, anchor: "start" });
    if (line.ask) drawMark(pen, cx + lw / 2 - 14, y, "?");
  });
  if (t.label !== undefined)
    pen.text(ox + (l * s) / 2, oy + g.captionY, tongue.own(t.label), {
      size: captionOn(tongue),
    });
}

function drawPour(pen: Pen, scene: TanksScene, lay: Layout): void {
  if (!scene.pour || lay.arcY === undefined) return;
  const a = indexOf(scene, scene.pour.from);
  const b = indexOf(scene, scene.pour.to);
  const mid = (i: number) => {
    const [l, w, h] = lay.geos[i]!.size;
    const p = at(lay.s, l / 2, w / 2, h);
    return { x: lay.xs[i]! + p.x, y: lay.baseline - (h + q * w) * lay.s - 10 };
  };
  const from = mid(a);
  const to = mid(b);
  const top = lay.arcY;
  const c = { x: (from.x + to.x) / 2, y: 2 * top - (from.y + to.y) / 2 };
  pen.el("path", {
    d: `M${n(from.x)} ${n(from.y)}Q${n(c.x)} ${n(c.y)} ${n(to.x)} ${n(to.y - 6)}`,
    fill: "none",
    stroke: ink,
    "stroke-width": 3,
    "stroke-linecap": "round",
    class: "pour",
  });
  arrowHead(pen, to.x, to.y, to.x - c.x, to.y - 6 - c.y);
}

// --- the check ----------------------------------------------------------------------------

function isDecimal(x: unknown, decimals: number): x is number {
  return (
    typeof x === "number" &&
    Number.isFinite(x) &&
    Math.abs(x * 10 ** decimals - Math.round(x * 10 ** decimals)) < 1e-9
  );
}

function checkAmount(
  value: unknown,
  path: string,
  problems: Problems,
  most_: number,
  what: string,
): void {
  if (!isDecimal(value, 2) || value <= 0 || value > most_)
    problems.push(
      `${path}: must be ${what}, a number above 0 and up to ${most_}, with at most 2 decimal places`,
    );
}

function checkSize(value: unknown, path: string, problems: Problems): void {
  if (
    !Array.isArray(value) ||
    value.length !== 3 ||
    !value.every((v) => Number.isInteger(v) && v >= 1 && v <= most.edge)
  )
    problems.push(`${path}: must be [length, width, height], whole numbers from 1 to ${most.edge}`);
}

function checkSinkers(value: unknown, path: string, problems: Problems): void {
  list(value, path, problems, 1, most.groups).forEach((s, k) => {
    const p = `${path}[${k}]`;
    if (!isObj(s) || (s.block === undefined && s.stone === undefined)) {
      problems.push(`${p}: must be a block, {"block": [l, w, h]}, or stones, {"stone": 20}`);
      return;
    }
    if (s.block !== undefined) {
      only(s, ["block", "color", "count"], p, problems, "a block");
      checkSize(s.block, `${p}.block`, problems);
      if (s.color !== undefined && !isColor(s.color))
        problems.push(`${p}.color: must be a colour: ${colorNames.join(", ")}`);
      if (s.count !== undefined) int(s.count, `${p}.count`, problems, 1, most.blocks);
      return;
    }
    only(s, ["stone", "thing", "count"], p, problems, "stones");
    if (s.stone !== "?")
      checkAmount(s.stone, `${p}.stone`, problems, most.volume, 'the volume of one, or "?"');
    if (s.thing !== undefined) {
      const before = problems.length;
      checkThing(s.thing, `${p}.thing`, problems);
      const ball = isObj(s.thing) && "ball" in s.thing;
      if (problems.length === before && !ball && !(sinkers as readonly unknown[]).includes(s.thing))
        problems.push(`${p}.thing: must be a ball or a thing that sinks: ${sinkers.join(", ")}`);
    }
    if (s.count !== undefined) int(s.count, `${p}.count`, problems, 1, most.stones);
  });
}

function checkTank(
  t: unknown,
  i: number,
  k: number,
  labels: Set<string>,
  problems: Problems,
): void {
  const path = `tanks[${i}]`;
  if (!isObj(t)) {
    problems.push(`${path}: must be a tank, as {"size": [30, 20, 25]}`);
    return;
  }
  only(
    t,
    ["label", "size", "show", "lid", "water", "things", "drop", "tap", "drain", "after"],
    path,
    problems,
    "a tank",
  );
  if (t.label !== undefined) {
    const label = text(t.label, `${path}.label`, problems, 8);
    if (labels.has(label)) problems.push(`${path}.label: "${label}" names another tank too`);
    labels.add(label);
  }
  if (t.after !== undefined && t.after !== true)
    problems.push(`${path}.after: must be true, or left out`);
  if (t.after === true && i === 0)
    problems.push(`${path}.after: the first tank has no tank before it to follow`);
  if (t.size !== undefined) checkSize(t.size, `${path}.size`, problems);
  else if (t.after !== true) problems.push(`${path}.size: must be [length, width, height]`);
  if (t.show !== undefined) oneOf(t.show, shows, `${path}.show`, problems);
  if (t.lid !== undefined) {
    if (t.lid !== true) problems.push(`${path}.lid: must be true, or left out`);
    else if (t.after === true)
      problems.push(`${path}.lid: a tank after an arrow is the tank before; leave lid out`);
  }
  if (t.water !== undefined && t.water !== "full" && t.water !== "?") {
    if (!isDecimal(t.water, 2) || t.water <= 0)
      problems.push(
        `${path}.water: must be a level above 0 with at most 2 decimal places, "full" or "?"`,
      );
  }
  if (t.things !== undefined) checkSinkers(t.things, `${path}.things`, problems);
  if (t.drop !== undefined) checkSinkers(t.drop, `${path}.drop`, problems);
  if (t.tap !== undefined)
    checkAmount(t.tap, `${path}.tap`, problems, most.rate, "how much it brings a minute");
  if (t.drain !== undefined)
    checkAmount(t.drain, `${path}.drain`, problems, most.rate, "how much it lets out a minute");
  if (k > 1 && t.label === undefined && t.after !== true)
    problems.push(`${path}.label: each of two tanks or more has a label, as "A"`);
}

/** units lists the sinkers one by one, so that two lists of them compare as heaps. */
function unitsOf(items: readonly Sinker[]): string[] {
  return items
    .flatMap((s) => {
      const one = isBlock(s)
        ? JSON.stringify({ block: s.block, color: s.color ?? "red" })
        : thingKey({ stone: s.stone, thing: thingOf(s) });
      return Array.from({ length: s.count ?? 1 }, () => one);
    })
    .sort((a, b) => a.localeCompare(b));
}

/** checkRules records what a tank may not hold, and what a tank after an arrow must keep. */
function checkRules(s: TanksScene, problems: Problems): void {
  let asks = 0;
  let unknown = false;
  s.tanks.forEach((t, i) => {
    const path = `tanks[${i}]`;
    const lid = lidOf(s, i);
    const [l, w, h] = sizeOf(s, i);
    if (showOf(s, i) === "faces" && !lid)
      problems.push(`${path}.show: only a closed tank, with a lid, shows the areas of its faces`);
    if (showOf(s, i) === "faces" && t.water !== undefined)
      problems.push(`${path}.water: a tank that shows the areas of its faces holds no water`);
    if (lid && (t.things || t.drop || t.tap !== undefined || t.drain !== undefined))
      problems.push(
        `${path}.lid: nothing goes into a closed tank or out of it; leave out things, drop, tap and drain`,
      );
    if (t.tap !== undefined && t.drop)
      problems.push(`${path}.tap: a tank has a tap or a drop above it, not both`);
    if (typeof t.water === "number" && t.water > h)
      problems.push(`${path}.water: a level of ${t.water} is above the tank's height, ${h}`);
    if (t.water === "?") asks += 1;
    if (t.water === "?" && t.after !== true)
      problems.push(
        `${path}.water: a "?" stands for where the water reaches after an arrow; before one, show the level`,
      );
    if ((t.drop ?? []).some((k) => !isBlock(k) && k.stone === "?")) unknown = true;
    for (const b of [...(t.things ?? []), ...(t.drop ?? [])])
      if (isBlock(b) && (b.block[0] > l || b.block[1] > w || b.block[2] > h))
        problems.push(
          `${path}: a block of ${b.block.join(" by ")} does not fit in a tank of ${l} by ${w} by ${h}`,
        );
    if (t.after !== true) {
      if ((t.things ?? []).some((k) => !isBlock(k) && k.stone === "?"))
        problems.push(
          `${path}.things: a stone of volume "?" is one dropped in from the tank before; give its volume`,
        );
      return;
    }
    const prev = s.tanks[i - 1]!;
    if (t.tap !== undefined || t.drain !== undefined)
      problems.push(
        `${path}: a tank after an arrow shows the tank before after its drop; it has no tap or drain`,
      );
    if (turned(s, i)) {
      const a = [...sizeOf(s, i - 1)].sort((x, y) => x - y).join(",");
      const b = [...sizeOf(s, i)].sort((x, y) => x - y).join(",");
      if (!lidOf(s, i - 1))
        problems.push(
          `${path}.size: only a closed tank turns onto another face; give it the size of the tank before`,
        );
      else if (a !== b)
        problems.push(
          `${path}.size: a turned tank keeps its edges, ${sizeOf(s, i - 1).join(", ")}, in another order`,
        );
      if (t.things || prev.things || prev.drop)
        problems.push(`${path}: a tank that is turned holds no things`);
      return;
    }
    if (!prev.drop)
      problems.push(
        `${path}.after: the tank before drops nothing in, so a panel after it shows nothing new`,
      );
    const want = unitsOf([...(prev.things ?? []), ...(prev.drop ?? [])]);
    if (JSON.stringify(unitsOf(t.things ?? [])) !== JSON.stringify(want))
      problems.push(
        `${path}.things: after the drop the tank holds what it held and what fell in, and nothing else`,
      );
  });
  if (asks + (unknown ? 1 : 0) > 1)
    problems.push("tanks: a picture shows one question mark at most, where its question asks");
  if (unknown) {
    const u = unknownOf(s)!;
    const next = s.tanks[u.panel + 1];
    if (next?.after !== true)
      problems.push(
        `tanks[${u.panel}].drop: a stone of volume "?" needs a panel after it that shows the tank once it has fallen in`,
      );
  }
  if (s.pour) {
    const from = indexOf(s, s.pour.from);
    const to = indexOf(s, s.pour.to);
    for (const [k, word] of [
      [from, "from"],
      [to, "to"],
    ] as const) {
      if (k < 0) {
        problems.push(`pour.${word}: must name a tank by its label`);
        continue;
      }
      const t = s.tanks[k]!;
      if (t.after || t.drop || t.tap !== undefined || t.drain !== undefined || lidOf(s, k))
        problems.push(
          `pour.${word}: a tank that pours or is poured into is open and has no drop, tap or drain, and follows no arrow`,
        );
    }
    if (from >= 0 && from === to) problems.push("pour.to: must name another tank than from");
    if (from >= 0 && s.tanks[from]!.water === undefined)
      problems.push("pour.from: the tank that pours must show its water");
  }
}

/**
 * checkWater proves every level the picture shows from the others, and that stones lie under water,
 * as a layout draws them.
 */
function checkWater(s: TanksScene, lay: Layout, problems: Problems): void {
  const u = unknownOf(s);
  if (u && u.volume !== undefined && cmp(u.volume, zero) <= 0)
    problems.push(
      `tanks[${u.panel + 1}].water: the water does not rise, so the stone dropped in has no volume; raise the level after it`,
    );
  const states = statesOf(s, u?.volume);
  s.tanks.forEach((t, i) => {
    const path = `tanks[${i}]`;
    const st = states[i]!;
    if (st.water !== undefined && cmp(st.water, zero) < 0)
      problems.push(
        `${path}.water: at this level the things on the bottom take more room than there is; raise the level or take things out`,
      );
    if (t.after === true && st.level !== undefined) {
      const prev = states[i - 1]!;
      const spilt = prev.fallen !== undefined && cmp(prev.fallen.spill, zero) > 0;
      if (typeof t.water === "number" && !same(st.level, fromNumber(t.water)))
        problems.push(
          `${path}.water: the water before stands so that it reaches ${say(st.level)} now${spilt ? ", the top, and spills" : ""}, not ${t.water}`,
        );
      if (t.water === "full" && !same(st.level, st.height))
        problems.push(`${path}.water: the water reaches ${say(st.level)} now, not the top`);
      if (t.water === undefined)
        problems.push(
          `${path}.water: the water of the tank before is still in it; show its level, "full" or "?"`,
        );
    }
    const level = st.level;
    const tallest = Math.max(0, ...lay.geos[i]!.inside.map((k) => k.px));
    if (tallest > 0 && level !== undefined && cmp(level, zero) > 0) {
      const top = tallest / lay.s;
      if (toNumber(level) < top - 1e-9)
        problems.push(
          `${path}.things: the stones are drawn ${Math.round(top * 10) / 10} ${unitOf(s)} tall and would stand out of water ${say(level)} deep; stones lie under water, so raise the level`,
        );
    }
  });
}

function checkDrawing(s: TanksScene, lay: Layout, wide: number, problems: Problems): void {
  const most_ = wide + 2 * margin;
  if (lay.width > most_ + 1e-9)
    problems.push(
      `tanks: ${s.tanks.length} tanks with their labels and lines are ${Math.round(lay.width)} px across, more than ${most_}; use fewer tanks, shorter labels or fewer things`,
    );
  lay.geos.forEach((g, i) => {
    const path = `tanks[${i}]`;
    const [l, w, h] = g.size;
    if (Math.min(l, h) * lay.s < 48 || w * q * lay.s < 9)
      problems.push(
        s.tanks.length > 1
          ? `${path}.size: drawn to the scale of the others it is too small; make the tanks closer in size`
          : `${path}.size: it is too flat or too thin to draw; make its edges closer in size`,
      );
    if (g.filled > l + 1e-9)
      problems.push(
        `${path}.things: they do not fit side by side on the bottom; use fewer or smaller things, or a longer tank`,
      );
    const t = s.tanks[i]!;
    for (const b of [...(t.things ?? []), ...(t.drop ?? [])])
      if (isBlock(b) && Math.min(...b.block) * lay.s < 10)
        problems.push(
          `${path}: a block of ${b.block.join(" by ")} is too small to draw beside the tank; make it bigger`,
        );
    if (g.inside.some((k) => k.px > w * lay.s))
      problems.push(
        `${path}.size: the tank is too narrow for its stones to lie in it; make it wider`,
      );
  });
}

/** layoutFor lays a scene out in a tongue, in the first width of its sheet that holds it. */
function layoutFor(s: TanksScene, tongue: Tongue): Layout {
  let problems: string[] = [];
  for (const wide of tongue.narrow ? narrowWidths : [widest]) {
    const lay = layout(s, tongue, wide);
    problems = [];
    checkDrawing(s, lay, wide, problems);
    if (problems.length === 0) checkWater(s, lay, problems);
    if (problems.length === 0) return lay;
  }
  throw new SceneError(problems);
}

// --- the kind -----------------------------------------------------------------------------

export const tanks: Kind = {
  kind: "tanks",
  languages: ["en", "ru"],
  members: ["kind", "unit", "litres", "tanks", "pour"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    if (scene.unit !== undefined) oneOf(scene.unit, units, "unit", problems);
    if (scene.litres !== undefined && typeof scene.litres !== "boolean")
      problems.push("litres: must be true or false");
    const items = list(scene.tanks, "tanks", problems, 1, most.tanks);
    const labels = new Set<string>();
    const distinct = items.filter((t) => !isObj(t) || t.after !== true).length;
    items.forEach((t, i) => {
      checkTank(t, i, distinct, labels, problems);
    });
    if (scene.pour !== undefined) {
      if (!isObj(scene.pour)) problems.push('pour: must be {"from": "A", "to": "B"}');
      else {
        only(scene.pour, ["from", "to"], "pour", problems, "a pour");
        text(scene.pour.from, "pour.from", problems, 8);
        text(scene.pour.to, "pour.to", problems, 8);
      }
    }
    if (problems.length > 0) return;
    const s = scene as unknown as TanksScene;
    checkRules(s, problems);
    if (problems.length > 0) return;
    const lay = layout(s);
    checkDrawing(s, lay, widest, problems);
    if (problems.length > 0) return;
    checkWater(s, lay, problems);
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as TanksScene;
    const lay = layoutFor(s, pen.tongue);
    const states = statesOf(s, unknownOf(s)?.volume);
    s.tanks.forEach((t, i) => {
      drawTank(pen, s, lay, i, states[i]!);
      if (t.after) {
        const g = lay.geos[i - 1]!;
        const x = lay.xs[i - 1]! + g.right + (afterGap - 28) / 2;
        const [, w, h] = sizeOf(s, i);
        const mid = lay.baseline - ((h + q * w) * lay.s) / 2;
        drawArrow(pen, x, mid);
      }
    });
    drawPour(pen, s, lay);
    return { width: lay.width, height: lay.height };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as TanksScene;
    if (tongue.lang === "ru") return sceneRu(s, tongue);
    const k = s.tanks.length;
    const head =
      k === 1
        ? ""
        : `${k} pictures of tanks side by side, from left to right, drawn to one scale. `;
    const panels = s.tanks.map((_, i) => sayPanel(s, i));
    const pour = s.pour
      ? ` A curved arrow from tank ${s.pour.from} to tank ${s.pour.to}: all the water of tank ${s.pour.from} is poured into tank ${s.pour.to}.`
      : "";
    return `${head}${panels.join(" ")}${pour}`;
  },
};
