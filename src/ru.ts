// The Russian words every kind's describe shares: how a noun goes with a number, how an adjective
// agrees with its noun, and the words of the colours, the shapes and the things the picture draws
// itself. A Russian noun after a number takes one of three forms — 1, 21 яблоко; 2, 3, 4, 22
// яблока; 5, 11, 12 яблок —, so a noun keeps all three, with its nominative plural for a list and
// its gender for the words that agree with it. The words of the objects are src/ru-objects.ts.

import { type ColorName, isColor } from "./style.ts";
import type { ShapeName } from "./things.ts";

export type Gender = "m" | "f" | "n";

/**
 * Noun is a Russian noun, or a phrase built on one: its gender; the form after 1 — the nominative
 * singular —, after 2 — the genitive singular —, after 5 — the genitive plural —; and its
 * nominative plural.
 */
export type Noun = {
  readonly g: Gender;
  readonly one: string;
  readonly few: string;
  readonly many: string;
  readonly pl: string;
};

export function noun(g: Gender, one: string, few: string, many: string, pl: string): Noun {
  return { g, one, few, many, pl };
}

/** plural picks the form a whole number takes: 1, 21, 101 → one; 2–4, 22–24 → few; else many. */
export function plural<T>(count: number, one: T, few: T, many: T): T {
  const n = Math.abs(count);
  if (!Number.isInteger(n)) return few;
  const ten = n % 10;
  const hundred = n % 100;
  if (ten === 1 && hundred !== 11) return one;
  if (ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14)) return few;
  return many;
}

/** formOf is a noun's form after a number: "яблоко", "яблока", "яблок". */
export function formOf(word: Noun, count: number): string {
  return plural(count, word.one, word.few, word.many);
}

/** counted says how many of a noun: "1 яблоко", "3 яблока", "5 яблок". */
export function counted(count: number, word: Noun): string {
  return `${count} ${formOf(word, count)}`;
}

/**
 * Adjective is a Russian adjective: its nominative singular in each gender, its nominative plural
 * and its genitive plural.
 */
export type Adjective = {
  readonly m: string;
  readonly f: string;
  readonly n: string;
  readonly pl: string;
  readonly gpl: string;
};

/** adjective makes an adjective from its masculine form: "красный", "синий", "большой". */
export function adjective(m: string): Adjective {
  const stem = m.slice(0, -2);
  const end = m.slice(-2);
  // After г, к, х, ж, ш, щ and ч the plural is и, not ы: "жёлтый" but "большой" → "большие".
  const soft = end === "ий" || /[гкхжшщч]$/.test(stem);
  const i = soft ? "и" : "ы";
  if (end === "ий" && !/[гкхжшщч]$/.test(stem))
    return { m, f: `${stem}яя`, n: `${stem}ее`, pl: `${stem}ие`, gpl: `${stem}их` };
  return {
    m,
    f: `${stem}ая`,
    n: /[жшщч]$/.test(stem) && end !== "ой" ? `${stem}ее` : `${stem}ое`,
    pl: `${stem}${i}е`,
    gpl: `${stem}${i}х`,
  };
}

/**
 * agree gives an adjective's form beside a noun: alone, in the noun's gender; after a number, as
 * Russian takes it — "1 красный шарик", "2 красных шарика", "2 красные звезды", "5 красных
 * шариков".
 */
export function agree(word: Adjective, of: Noun, count?: number): string {
  if (count === undefined) return word[of.g];
  return plural(count, word[of.g], of.g === "f" ? word.pl : word.gpl, word.gpl);
}

/** described joins an adjective and a noun after a number, or alone: "2 красных шарика". */
export function described(word: Adjective, of: Noun, count?: number): string {
  const both = `${agree(word, of, count)} ${count === undefined ? of.one : formOf(of, count)}`;
  return count === undefined ? both : `${count} ${both}`;
}

/**
 * commas joins the items of a list, with a semicolon where one of them has a decimal comma, which a
 * comma after it would run into: "0,5; 1".
 */
export function commas(items: readonly string[]): string {
  return items.join(items.some((item) => /\d,\d/.test(item)) ? "; " : ", ");
}

/** listRu says a list with "и" before the last: "яблоки, груши и лимоны", "0,5; 1 и 1,5". */
export function listRu(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  const sep = commas(items).includes("; ") ? "; " : ", ";
  return `${items.slice(0, -1).join(sep)} и ${items[items.length - 1]}`;
}

/** The colours of the palette in Russian. */
export const colorsRu: Readonly<Record<ColorName, Adjective>> = {
  red: adjective("красный"),
  orange: adjective("оранжевый"),
  yellow: adjective("жёлтый"),
  green: adjective("зелёный"),
  blue: adjective("синий"),
  purple: adjective("фиолетовый"),
  pink: adjective("розовый"),
  brown: adjective("коричневый"),
  gray: adjective("серый"),
  white: adjective("белый"),
  black: adjective("чёрный"),
};

/**
 * colourOf writes a label that is a colour's name as an adjective of what it names: "red" of a
 * змейка is "красная", of many of them "красные", and "Red" starts with a capital too. Any other
 * label gives undefined.
 */
export function colourOf(label: string, of: Noun, many: boolean): string | undefined {
  const name = `${label.charAt(0).toLowerCase()}${label.slice(1)}`;
  if (!isColor(name)) return undefined;
  const word = many ? colorsRu[name].pl : colorsRu[name][of.g];
  return name === label ? word : `${word.charAt(0).toUpperCase()}${word.slice(1)}`;
}

const ordinals = [
  "первый",
  "второй",
  "третий",
  "четвёртый",
  "пятый",
  "шестой",
  "седьмой",
  "восьмой",
  "девятый",
  "десятый",
  "одиннадцатый",
  "двенадцатый",
  "тринадцатый",
  "четырнадцатый",
  "пятнадцатый",
  "шестнадцатый",
  "семнадцатый",
  "восемнадцатый",
  "девятнадцатый",
  "двадцатый",
];

/**
 * ordinalRu says a place in a row, 1 to 20, in a gender: "второй", "третья", "седьмое"; past 20,
 * as a number with its ending: "21-й", "21-я", "21-е".
 */
export function ordinalRu(place: number, g: Gender = "m"): string {
  const word = ordinals[place - 1];
  if (word === undefined) return `${place}-${g === "m" ? "й" : g === "f" ? "я" : "е"}`;
  if (word === "третий") return g === "m" ? word : g === "f" ? "третья" : "третье";
  const formed = adjective(word.endsWith("ой") ? `${word.slice(0, -2)}ый` : word);
  if (g === "m") return word;
  return g === "f" ? formed.f : formed.n;
}

/** ofPlaceRu says a feminine place in every case but the nominative and the accusative, which Russian says alike: "второй", "третьей", "21-й". */
export function ofPlaceRu(place: number): string {
  const word = ordinalRu(place, "f");
  if (word.endsWith("-я")) return `${place}-й`;
  return word.endsWith("ья") ? `${word.slice(0, -1)}ей` : `${word.slice(0, -2)}ой`;
}

/** The shapes the picture draws in Russian. */
export const shapesRu: Readonly<Record<ShapeName, Noun>> = {
  circle: noun("m", "круг", "круга", "кругов", "круги"),
  square: noun("m", "квадрат", "квадрата", "квадратов", "квадраты"),
  triangle: noun("m", "треугольник", "треугольника", "треугольников", "треугольники"),
  star: noun("f", "звезда", "звезды", "звёзд", "звёзды"),
  heart: noun("n", "сердечко", "сердечка", "сердечек", "сердечки"),
  diamond: noun("m", "ромб", "ромба", "ромбов", "ромбы"),
  hexagon: noun("m", "шестиугольник", "шестиугольника", "шестиугольников", "шестиугольники"),
  pentagon: noun("m", "пятиугольник", "пятиугольника", "пятиугольников", "пятиугольники"),
  oval: noun("m", "овал", "овала", "овалов", "овалы"),
  cross: noun("m", "крестик", "крестика", "крестиков", "крестики"),
  moon: noun("f", "луна", "луны", "лун", "луны"),
};

/** coloured is a noun with a colour before it, in every form: "красный шарик", "2 красные звезды". */
export function coloured(color: ColorName, of: Noun): Noun {
  const c = colorsRu[color];
  return noun(
    of.g,
    `${c[of.g]} ${of.one}`,
    `${of.g === "f" ? c.pl : c.gpl} ${of.few}`,
    `${c.gpl} ${of.many}`,
    `${c.pl} ${of.pl}`,
  );
}

/** tail puts words after every form of a noun: "карточка «A»", "3 карточки «A»". */
export function tail(of: Noun, words: string): Noun {
  return noun(
    of.g,
    `${of.one} ${words}`,
    `${of.few} ${words}`,
    `${of.many} ${words}`,
    `${of.pl} ${words}`,
  );
}

const unitsRu: Readonly<Record<string, string>> = {
  kg: "кг",
  t: "т",
  g: "г",
  km: "км",
  m: "м",
  cm: "см",
  mm: "мм",
  dm: "дм",
  l: "л",
  ml: "мл",
  h: "ч",
  min: "мин",
  s: "с",
  p: "п",
};

/** measuresRu writes the units after numbers in Russian: "2 kg" → "2 кг", "10 min" → "10 мин". */
export function measuresRu(text: string): string {
  return text.replace(
    /(\d) ?(kg|km|cm|mm|dm|ml|min|g|t|m|l|h|s|p)\b/g,
    (_, digit: string, unit: string) => `${digit} ${unitsRu[unit]}`,
  );
}

/** unitRu is a unit alone in Russian, "kg" → "кг", or undefined for a word that is none. */
export function unitRu(unit: string): string | undefined {
  return Object.hasOwn(unitsRu, unit) ? unitsRu[unit] : undefined;
}

/**
 * percentRu writes a percent, or a decimal, in Russian: "12.5%" → "12,5 %". Points that part more than
 * one decimal, or follow a number that starts with nought, are of a date, "01.09", and stay.
 */
export function percentRu(text: string): string {
  return text
    .replace(/(?<![\d.])(0|[1-9]\d*)\.(?=\d+(?![\d.]*\d))/g, "$1,")
    .replace(/(?<=[\d?])%/g, " %");
}

/** numberRu writes a number in Russian, with a decimal comma and a true minus sign. */
export function numberRu(x: number): string {
  return percentRu(String(x).replace(/^-/, "−"));
}

const metresRu = { mm: "миллиметр", cm: "сантиметр", dm: "дециметр", m: "метр" } as const;

/** The forms of an adjective before a unit: after 1, 2, 5 and a decimal. */
const powersRu = {
  square: ["квадратный", "квадратных", "квадратных", "квадратного"],
  cubic: ["кубический", "кубических", "кубических", "кубического"],
} as const;

/** measureRu says a length, or with a power an area or a volume: "2 метра", "0,5 кубического метра". */
export function measureRu(
  x: number,
  of: keyof typeof metresRu,
  power?: keyof typeof powersRu,
): string {
  const metre = metresRu[of];
  const unit = plural(x, metre, `${metre}а`, `${metre}ов`);
  if (!power) return `${numberRu(x)} ${unit}`;
  const [one, few, many, part] = powersRu[power];
  const word = Number.isInteger(x) ? plural(x, one, few, many) : part;
  return `${numberRu(x)} ${word} ${unit}`;
}
