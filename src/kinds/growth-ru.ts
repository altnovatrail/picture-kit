import { type Adjective, counted, described, formOf, listRu, type Noun, noun } from "../ru.ts";
import type { Family, RuleName } from "./growth-parts.ts";

/** The Russian words of the growing figures: what each is made of, and how each stage is shaped. */

const dot = noun("f", "точка", "точки", "точек", "точки");
const stick = noun("f", "спичка", "спички", "спичек", "спички");
const tile = noun("f", "плитка", "плитки", "плиток", "плитки");
const card = noun("f", "карта", "карты", "карт", "карты");
const row = noun("m", "ряд", "ряда", "рядов", "ряды");
const square = noun("m", "квадрат", "квадрата", "квадратов", "квадраты");
const pair = noun("f", "пара", "пары", "пар", "пары");
const storey = noun("m", "этаж", "этажа", "этажей", "этажи");

export const piecesRu: Readonly<Record<Family, Noun>> = {
  dots: dot,
  sticks: stick,
  tiles: tile,
  cards: card,
};

/** by says how many each holds: "по 1 точке", "по 3 точки", "по 5 точек"; one takes the dative. */
const by = (k: number, of: Noun, one: string) => `по ${k === 1 ? `1 ${one}` : counted(k, of)}`;
const dots = (k: number) => by(k, dot, "точке");
const sticks = (k: number) => by(k, stick, "спичке");
const tiles = (k: number) => by(k, tile, "плитке");

/** rows says rows of as many: "3 ряда по 4 точки", one row "1 ряд из 2 точек". */
const rows = (k: number, long: number, of: Noun) =>
  k === 1 ? `1 ряд из ${long} ${of.many}` : `${counted(k, row)} по ${counted(long, of)}`;

/** run lists k numbers from the first on, the noun by the last: "1, 3 и 5 плиток". */
function run(k: number, first: number, step: number, of: Noun): string {
  const numbers = Array.from({ length: k }, (_, i) => first + i * step);
  return `${listRu(numbers.map((v) => String(v)))} ${formOf(of, numbers.at(-1)!)}`;
}

/** The shape of stage k of each rule, as the rule's own shape says it in English. */
export const shapesOfRu: Readonly<Record<RuleName, (k: number, colour: Adjective) => string>> = {
  "dot-squares": (k) => (k === 1 ? "" : `квадрат: ${rows(k, k, dot)}`),
  "dot-rectangles": (k) => rows(k, k + 1, dot),
  "dot-triangles": (k) => (k === 1 ? "" : `треугольник из рядов по ${run(k, 1, 1, dot)}`),
  "dot-frames": (k) => `контур квадрата, ${dots(k + 1)} вдоль каждой стороны`,
  "dot-crosses": (k) => `крест: точка в середине и ${dots(k)} на каждом из четырёх концов`,
  "dot-hexagons": (k) =>
    k === 1 ? "" : `шестиугольник, заполненный точками, ${dots(k)} вдоль каждой стороны`,
  "dot-pentagons": (k) => {
    if (k === 1) return "";
    if (k === 2) return "пятиугольник из 5 точек, по 2 точки вдоль каждой стороны";
    return `пятиугольники один в другом с общим углом, вдоль каждой стороны по ${run(k - 1, 2, 1, dot)}`;
  },
  "dot-ells": (k) => `уголок: две стороны ${dots(k + 1)}, точка в углу у них общая`,
  "stick-squares": (k) => (k === 1 ? "1 квадрат" : `ряд из ${k} квадратов`),
  "stick-triangles": (k) =>
    k === 1 ? "1 треугольник" : `ряд из ${k} треугольников, вершиной то вверх, то вниз`,
  "stick-grids": (k) => (k === 1 ? "1 квадрат" : `сетка: ${rows(k, k, square)}`),
  "stick-ladders": (k) => `два ряда ${by(k, square, "квадрату")}, один на другом`,
  "stick-stairs": (k) =>
    k === 1
      ? "1 квадрат"
      : `лесенка из квадратов, столбики высотой слева направо ${run(k, k, -1, square)}`,
  "stick-big-triangles": (k) =>
    k === 1
      ? "1 треугольник"
      : `треугольник из маленьких треугольников, ${sticks(k)} вдоль каждой стороны`,
  "stick-hexagons": (k) => (k === 1 ? "1 шестиугольник" : `ряд из ${k} шестиугольников`),
  "stick-rhombi": (k) =>
    k === 1
      ? "ромб из 2 треугольников"
      : `ромб из маленьких треугольников, ${sticks(k)} вдоль каждой стороны`,
  "tile-squares": (k) => (k === 1 ? "" : `квадрат: ${rows(k, k, tile)}`),
  "tile-borders": (k, colour) =>
    `квадрат: ${rows(k + 2, k + 2, tile)}; в середине ${k === 1 ? "1 белая плитка" : `квадрат из белых плиток, ${rows(k, k, tile)}`}, вокруг рамка — ${described(colour, tile, 4 * k + 4)}`,
  "tile-stairs": (k) => (k === 1 ? "" : `лесенка из столбиков по ${run(k, 1, 1, tile)}`),
  "tile-crosses": (k) => `крест: плитка в середине и ${tiles(k)} на каждом из четырёх концов`,
  "tile-pyramids": (k) =>
    k === 1 ? "" : `ряды по ${run(k, 1, 2, tile)}, каждый над серединой следующего`,
  "tile-ells": (k) => `уголок: две стороны ${tiles(k + 1)}, плитка в углу у них общая`,
  "tile-rectangles": (k) => rows(k, k + 1, tile),
  "card-houses": (k) =>
    k === 1
      ? "карточный домик в 1 этаж: 2 карты прислонены друг к другу"
      : `карточный домик в ${counted(k, storey)}, на этажах снизу вверх ${run(k, k, -1, pair)} прислонённых друг к другу карт, и на каждом этаже, кроме верхнего, карты лежат плашмя`,
};
