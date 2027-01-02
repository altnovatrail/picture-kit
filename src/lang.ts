// The languages a picture is drawn and worded in. A picture's words — its text alternative and the
// words drawn inside it — are the package's own in each language: the words of the kinds, the
// objects, the colours and the shapes, and the names of people and creatures of src/names.ts. A
// scene is the same in every language, so that a solver proves a key from one scene whatever the
// language: what a scene writes of its own — a label, a title, a caption — is translated by the
// table of names, or by the texts the caller gives with the language.

import { SceneError } from "./error.ts";
import { creatures, type Name, names } from "./names.ts";
import { isExpression, numbersIn } from "./numbers.ts";
import { colourOf, measuresRu, type Noun } from "./ru.ts";

/** The languages the package words a picture in, English first: a language tag of BCP 47. */
export const languages = ["en", "ru"] as const;
export type Lang = (typeof languages)[number];

export function isLang(value: unknown): value is Lang {
  return (languages as readonly unknown[]).includes(value);
}

/**
 * The sheets a picture is drawn for: one as wide as a picture's own size, or a narrow one, a
 * phone's, that shows a wide picture so small that its words cannot be read. On a narrow sheet the
 * kinds whose pictures are wide draw them narrower, with larger words, in more lines. A phone sheet is
 * a narrow one on which more kinds do so: a new name, since a picture of a released module drawn for a
 * narrow sheet keeps its bytes.
 */
export const sheets = ["wide", "narrow", "phone"] as const;
export type Sheet = (typeof sheets)[number];

/** The width of the contents of a picture for a narrow sheet that a kind tries first, in pixels. */
export const narrowWide = 400;

/** The widths of a whole picture, margins included, and the sizes of its words that a phone's sheet tries, the words largest on the screen first. */
export const phoneLooks: readonly { wide: number; size: number }[] = [424, 448, 480, 520, 560]
  .flatMap((wide) => [18, 17, 16, 15].map((size) => ({ wide, size })))
  .sort((a, b) => b.size / b.wide - a.size / a.wide);

/**
 * Say is the language to draw and word a picture in, and the translations of the texts a scene
 * writes of its own that are no name of the table, each English text to its words in the language:
 * one dictionary may serve every scene of a module. sheet is what the picture is drawn for, a wide
 * sheet when none is given; the scene is the same on both, and so is what the words say of it.
 */
export type Say = { lang?: Lang; texts?: Readonly<Record<string, string>>; sheet?: Sheet };

/**
 * A text of a scene needs words in another language when it holds a word: two Latin letters in a
 * row, one of them small. Capitals alone, as a point AB or a code XY, are letters, not words, and so
 * are the letters of an expression, "12 - 3ab".
 */
function wordy(text: string): boolean {
  return /\p{Script=Latin}{2}/u.test(text) && /(?=\p{Script=Latin})\p{Ll}/u.test(text);
}

/**
 * Tongue is the language a picture is drawn and worded in: a kind reads it from its pen when it
 * draws, and gets it when it says the picture in words.
 */
export class Tongue {
  readonly lang: Lang;
  /** narrow tells whether the picture is drawn for a narrow sheet. */
  readonly narrow: boolean;
  /** phone tells whether it is drawn for a phone's sheet, a narrow one too. */
  readonly phone: boolean;
  private readonly texts: Readonly<Record<string, string>>;
  private readonly sheet: Sheet;
  /** colours is what the labels that are a colour's name are said of, if the scene tells it. */
  private colours: { of: Noun; many: boolean } | undefined;
  /** called holds each name said so far by its words, with the spelling the scene gave it. */
  private readonly called = new Map<string, string>();

  constructor(
    lang: Lang = "en",
    texts: Readonly<Record<string, string>> = {},
    sheet: Sheet = "wide",
  ) {
    this.lang = lang;
    this.narrow = sheet !== "wide";
    this.phone = sheet === "phone";
    this.texts = texts;
    this.sheet = sheet;
  }

  /** naming is this tongue where a label that is a colour's name agrees with what it is said of: "красная", not "красный". */
  naming(of: Noun, many = false): Tongue {
    const out = new Tongue(this.lang, this.texts, this.sheet);
    out.colours = { of, many };
    return out;
  }

  /** gives tells whether the caller gave the words of a text. */
  gives(text: string): boolean {
    return Object.hasOwn(this.texts, text);
  }

  /**
   * own gives a text that a scene writes of its own — a label, a title, a caption — in the
   * language: in English as the scene writes it, its numbers by numbersIn; in another language the
   * text the caller gave,
   * else a name of the table by its name there, else the text as it stands when it holds no word —
   * a number, a letter, a sign —, its numbers and the units after them written in the language:
   * "2.5 kg" is "2,5 кг". A text that holds a word and has none of these is refused, so a
   * picture never mixes two languages; so are two spellings of one name in one picture, whose words
   * would call two people the same.
   */
  own(text: string): string {
    if (this.lang === "en") return numbersIn(text, "en");
    const colour = this.colours && colourOf(text, this.colours.of, this.colours.many);
    if (colour !== undefined) return colour;
    if (this.gives(text)) return this.texts[text]!;
    const name = nameOf(text);
    if (name) {
      const { nom } = name[this.lang];
      const spelled = this.called.get(nom) ?? text;
      if (spelled !== text)
        throw new SceneError([
          `"${text}": ${nom} in ${this.lang}, as "${spelled}" is; give one of them another name`,
        ]);
      this.called.set(nom, text);
      return nom;
    }
    // Before the units: the m of "5 + 2m" is a letter, not metres.
    if (isExpression(text)) return numbersIn(text, this.lang);
    const measured = numbersIn(measuresRu(text), this.lang);
    if (!wordy(measured)) return measured;
    throw new SceneError([
      `"${text}": no words in ${this.lang}; give them in the texts of the language`,
    ]);
  }
}

/** english is the tongue a picture is drawn in when none is given. */
export const english = new Tongue();

/** tongueOf makes the tongue of a Say, refusing a language or a sheet the package does not know. */
export function tongueOf(say: Say = {}): Tongue {
  const lang = say.lang ?? "en";
  if (!isLang(lang))
    throw new SceneError([`lang: must be one of ${languages.join(", ")}, not ${String(lang)}`]);
  const sheet = say.sheet ?? "wide";
  if (!(sheets as readonly unknown[]).includes(sheet))
    throw new SceneError([`sheet: must be one of ${sheets.join(", ")}, not ${String(sheet)}`]);
  return new Tongue(lang, say.texts ?? {}, sheet);
}

/** nameOf finds a text of a scene in the table of names: a person's first name, or a creature's. */
export function nameOf(text: string): Name | undefined {
  return Object.hasOwn(names, text)
    ? names[text]
    : Object.hasOwn(creatures, text)
      ? creatures[text]
      : undefined;
}
