// The languages a picture is drawn and worded in. A picture's words — its text alternative and the
// words drawn inside it — are the package's own in each language: the words of the kinds, the
// objects, the colours and the shapes, and the names of people and creatures of src/names.ts. A
// scene is the same in every language, so that a solver proves a key from one scene whatever the
// language: what a scene writes of its own — a label, a title, a caption — is translated by the
// table of names, or by the texts the caller gives with the language.

import { SceneError } from "./error.ts";
import { creatures, type Name, names } from "./names.ts";
import { measuresRu } from "./ru.ts";

/** The languages the package words a picture in, English first: a language tag of BCP 47. */
export const languages = ["en", "ru"] as const;
export type Lang = (typeof languages)[number];

export function isLang(value: unknown): value is Lang {
  return (languages as readonly unknown[]).includes(value);
}

/**
 * Say is the language to draw and word a picture in, and the translations of the texts a scene
 * writes of its own that are no name of the table, each English text to its words in the language:
 * one dictionary may serve every scene of a module.
 */
export type Say = { lang?: Lang; texts?: Readonly<Record<string, string>> };

/**
 * A text of a scene needs words in another language when it holds a word: two Latin letters in a
 * row, one of them small. Capitals alone, as a point AB or a code XY, are letters, not words.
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
  private readonly texts: Readonly<Record<string, string>>;
  /** called holds each name said so far by its words, with the spelling the scene gave it. */
  private readonly called = new Map<string, string>();

  constructor(lang: Lang = "en", texts: Readonly<Record<string, string>> = {}) {
    this.lang = lang;
    this.texts = texts;
  }

  /**
   * own gives a text that a scene writes of its own — a label, a title, a caption — in the
   * language: in English as the scene writes it; in another language the text the caller gave,
   * else a name of the table by its name there, else the text as it stands when it holds no word —
   * a number, a letter, a sign —, its units after a number written in the language: "2 kg" is
   * "2 кг". A text that holds a word and has none of these is refused, so a
   * picture never mixes two languages; so are two spellings of one name in one picture, whose words
   * would call two people the same.
   */
  own(text: string): string {
    if (this.lang === "en") return text;
    if (Object.hasOwn(this.texts, text)) return this.texts[text]!;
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
    const measured = measuresRu(text);
    if (!wordy(measured)) return measured;
    throw new SceneError([
      `"${text}": no words in ${this.lang}; give them in the texts of the language`,
    ]);
  }
}

/** english is the tongue a picture is drawn in when none is given. */
export const english = new Tongue();

/** tongueOf makes the tongue of a Say, refusing a language the package does not speak. */
export function tongueOf(say: Say = {}): Tongue {
  const lang = say.lang ?? "en";
  if (!isLang(lang))
    throw new SceneError([`lang: must be one of ${languages.join(", ")}, not ${String(lang)}`]);
  return new Tongue(lang, say.texts ?? {});
}

/** nameOf finds a text of a scene in the table of names: a person's first name, or a creature's. */
export function nameOf(text: string): Name | undefined {
  return Object.hasOwn(names, text)
    ? names[text]
    : Object.hasOwn(creatures, text)
      ? creatures[text]
      : undefined;
}
