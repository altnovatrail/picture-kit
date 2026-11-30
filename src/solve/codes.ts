import {
  type CodesScene,
  encodeBy,
  keyOf,
  lettersOf,
  looksOf,
  readingsOf,
  spell,
  transpose,
} from "../kinds/codes.ts";
import { isObj, type Problems, text } from "../read.ts";
import { listOf } from "../words.ts";
import {
  letters,
  noScene,
  nothing,
  type Offered,
  type Proof,
  type Solver,
  say,
  solved,
  unsolved,
  type Value,
} from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions about a code and its message. A reading of the message
 * puts a value of the key for each of its codes, a smudged glyph fitting any
 * glyph, and joins the values: one character each run together, words with
 * spaces between them. A message with no gaps is split into codes in every
 * way the key allows, at most 5000 — the kind's check keeps it within them
 * —; a shuffled table's words are paired with their meanings in every way
 * that gives each glyph one letter, at most 720.
 *
 * - `decode`: what the message says, a text: of a table or a square, its
 *   one reading; of a table by letters, the message spelt glyph by glyph,
 *   its codes as words, in capitals; of a grid, the message written back in
 *   the order it was read out and read in the order it was written. Not
 *   proved when it reads in several ways.
 * - `readings`: how many different texts the message can be read as, a
 *   number.
 * - `could-be`: which of the task's options is one of the message's
 *   readings, a text; not proved unless exactly one is.
 * - `mend`: the message's one code that is not in the key, with one glyph
 *   wrong: the reading once it is mended to the one code of the key that
 *   differs from it in one glyph, a text; not proved when two codes do.
 * - `encode`: the task's text in the code: the letter of the picture
 *   option whose message, each a scene of codes with a strip alone, shows
 *   its codes — with gaps, or run together with none —; of a grid, the
 *   letters read out once the text is written in, a text.
 * - `length`: how many glyphs the code of the task's text takes, or, with
 *   `of`, how many of that symbol's glyph, a number.
 */
export type CodesQuestion =
  | { ask: "decode" | "readings" | "could-be" | "mend" }
  | { ask: "encode"; text: string }
  | { ask: "length"; text: string; of?: string };

const members = {
  decode: [],
  readings: [],
  "could-be": [],
  mend: [],
  encode: ["text"],
  length: ["text", "of"],
} as const;
type Ask = keyof typeof members;

const keyName = (s: CodesScene): string =>
  s.grid ? "a grid" : s.square ? "a square" : s.table ? "a table" : "no key";

function checkStripAsk(ask: Ask, s: CodesScene, problems: Problems): void {
  if (s.strip === undefined) {
    problems.push(`question.ask: ${ask} reads the message, and the scene has no strip`);
    return;
  }
  if (!s.table && !s.square && !s.grid) {
    problems.push(`question.ask: ${ask} reads the message by its key, and the scene has none`);
    return;
  }
  const byCodes = keyOf(s).length > 0;
  if ((ask === "readings" || ask === "could-be" || ask === "mend") && !byCodes)
    problems.push(
      `question.ask: ${ask} reads codes of a table or a square, and the key is ${keyName(s)}${s.by === "letter" ? " by letters" : ""}`,
    );
  if (ask !== "mend" || !byCodes) return;
  const strip = s.strip;
  if (!Array.isArray(strip) || strip.some((c) => c.includes("?")))
    problems.push("question.ask: mend reads a message with gaps and no smudge");
  else if (strip.filter((c) => !keyOf(s).some((e) => e.code === c)).length !== 1)
    problems.push(
      "question.ask: mend needs exactly one code of the message that is not in the key",
    );
}

function checkEncode(
  q: Record<string, unknown>,
  s: CodesScene,
  offered: Offered,
  problems: Problems,
): void {
  const words = text(q.text, "question.text", problems, 40);
  if (words === "") return;
  if (s.grid) {
    const cells = s.grid.rows * s.grid.columns;
    if (!/^[A-Z]+$/.test(words.replaceAll(" ", "")) || words.replaceAll(" ", "").length !== cells)
      problems.push(
        `question.text: must be ${cells} capital letters, one for each cell of the grid`,
      );
    return;
  }
  if (s.strip !== undefined)
    problems.push(
      "question.ask: encode shows the codes in the picture options, and the scene's own strip would show them too",
    );
  if (codesOf(s, words).length === 0)
    problems.push(`question.text: the key has no code for some of "${words}"`);
  if (offered.choices.length === 0)
    problems.push("question.ask: encode answers by a picture option, and the task offers none");
  offered.choices.forEach((c, i) => {
    if (!isObj(c) || c.kind !== "codes" || c.strip === undefined || c.table || c.square || c.grid)
      problems.push(
        `choices[${i}]: a picture option of encode is a scene of codes with a strip alone`,
      );
  });
}

function check(
  question: unknown,
  givens: unknown,
  scene: CodesScene | undefined,
  offered: Offered = nothing,
): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  noGivens(givens, problems);
  if (!scene) {
    sceneless(ask, "a scene of codes, its key and its message", problems);
    return problems;
  }
  const s = scene;
  if (ask === "encode") checkEncode(q, s, offered, problems);
  else if (ask === "length") checkLength(q, s, problems);
  else checkStripAsk(ask, s, problems);
  if (ask === "could-be" && !offered.options.some((o) => "text" in o))
    problems.push("question.ask: could-be answers among the options, and none is a text");
  return problems;
}

function checkLength(q: Record<string, unknown>, s: CodesScene, problems: Problems): void {
  if (keyOf(s).length === 0) {
    problems.push(
      `question.ask: length reads codes of a table or a square, and the key is ${keyName(s)}${s.by === "letter" ? " by letters" : ""}`,
    );
    return;
  }
  if (s.strip !== undefined)
    problems.push(
      "question.ask: length reads the key alone, and the scene shows a message it does not need",
    );
  const words = text(q.text, "question.text", problems, 40);
  if (words !== "" && encodeBy(keyOf(s), words) === undefined)
    problems.push(`question.text: the key has no code for some of "${words}"`);
  if (q.of !== undefined && (typeof q.of !== "string" || !Object.hasOwn(s.glyphs ?? {}, q.of)))
    problems.push(
      `question.of: must be a symbol of glyphs: ${Object.keys(s.glyphs ?? {}).join(" ")}`,
    );
}

/** keyReads are the members a key is read from: every entry of a table, a square or a grid. */
function keyReads(s: CodesScene): string[] {
  if (s.table) return s.table.map((_, i) => `table[${i}]`);
  if (s.square) return ["square"];
  return s.grid ? ["grid"] : [];
}

/** The facts of a scene of codes: every entry of its key, and its message. */
function facts(s: CodesScene): string[] {
  return [...keyReads(s), ...(s.strip === undefined ? [] : ["strip"])];
}

/** codesOf is the codes of a text by the key, one list for each way a shuffled table allows. */
function codesOf(s: CodesScene, words: string): string[][] {
  const key = keyOf(s);
  if (key.length > 0) {
    const c = encodeBy(key, words);
    return c ? [c] : [];
  }
  const out: string[][] = [];
  for (const map of lettersOf(s)) {
    const back = new Map([...map].map(([g, l]) => [l, g]));
    const codes = words.split(" ").map((w) => [...w].map((l) => back.get(l) ?? "").join(""));
    if (codes.every((c, i) => [...c].length === [...words.split(" ")[i]!].length)) out.push(codes);
  }
  return out;
}

function decided(found: readonly string[], reads: string[], why: string): Proof {
  const values: Value[] = found.map((t) => ({ text: t }));
  if (values.length === 1) return solved(values[0]!, reads);
  return unsolved(
    values.length === 0 ? why : `the message reads as ${listOf(values.map((v) => say(v)))}`,
    reads,
    values.slice(0, 12),
  );
}

function decode(s: CodesScene, reads: string[]): Proof {
  if (s.grid)
    return solved({ text: transpose(s.grid, s.strip as string, s.grid.read, s.grid.write) }, reads);
  if (keyOf(s).length > 0)
    return decided(readingsOf(s, keyOf(s)), reads, "no reading of the message fits the key");
  const spelt = lettersOf(s).map((m) => spell(s.strip!, m));
  if (spelt.some((t) => t === undefined))
    return unsolved("the table shows no letter for a glyph of the message", reads);
  return decided([...new Set(spelt as string[])], reads, "no pairing of the words fits");
}

function mend(s: CodesScene, reads: string[]): Proof {
  const key = keyOf(s);
  const strip = s.strip as string[];
  const known = new Set(key.map((e) => e.code));
  const at = strip.findIndex((c) => !known.has(c));
  const wrong = strip[at]!;
  const near = key.filter(
    (e) =>
      [...e.code].length === [...wrong].length &&
      [...e.code].filter((g, i) => g !== [...wrong][i]).length === 1,
  );
  const found = near.flatMap((e) =>
    readingsOf({ ...s, strip: strip.map((c, i) => (i === at ? e.code : c)) }, key),
  );
  return decided([...new Set(found)], reads, `no code of the key is one glyph from code ${at + 1}`);
}

function encode(s: CodesScene, words: string, offered: Offered, reads: string[]): Proof {
  if (s.grid)
    return solved(
      { text: transpose(s.grid, words.replaceAll(" ", ""), s.grid.write, s.grid.read) },
      reads,
    );
  const shown = (c: CodesScene): string[] =>
    Array.isArray(c.strip) ? looksOf(c, c.strip) : looksOf(c, [...(c.strip as string)]);
  const hits = new Set<string>();
  for (const codes of codesOf(s, words)) {
    const apart = looksOf(s, codes).join("|");
    const run = looksOf(s, [...codes.join("")]).join("|");
    offered.choices.forEach((c, i) => {
      const choice = c as CodesScene;
      const want = Array.isArray(choice.strip) ? apart : run;
      if (shown(choice).join("|") === want) hits.add(letters[i]!);
    });
  }
  const found: Value[] = [...hits].map((l) => ({ letter: l }));
  if (found.length === 1) return solved(found[0]!, reads);
  return unsolved(
    found.length === 0
      ? "no picture option shows the codes of the text"
      : `${found.length} picture options show them`,
    reads,
    found,
  );
}

function solve(
  scene: CodesScene | undefined,
  question: CodesQuestion,
  _givens: unknown,
  offered: Offered = nothing,
): Proof {
  if (!scene) return noScene;
  const s = scene;
  const key = keyReads(s);
  const all = facts(s);
  switch (question.ask) {
    case "decode":
      return decode(s, all);
    case "readings":
      return solved({ number: readingsOf(s, keyOf(s)).length }, all);
    case "could-be": {
      const readings = new Set(readingsOf(s, keyOf(s)));
      const hits = offered.options.flatMap((o) =>
        "text" in o && readings.has(o.text) ? [o.text] : [],
      );
      return decided([...new Set(hits)], all, "no option is a reading of the message");
    }
    case "mend":
      return mend(s, all);
    case "encode":
      return encode(s, question.text, offered, key);
    default: {
      const codes = encodeBy(keyOf(s), question.text)!;
      const glyphs = codes.flatMap((c) => [...c]);
      const of = question.of;
      return solved(
        { number: of === undefined ? glyphs.length : glyphs.filter((g) => g === of).length },
        key,
      );
    }
  }
}

/** codesSolver answers the questions of CodesQuestion about a code and its message. */
export const codesSolver: Solver<CodesScene, CodesQuestion, unknown> = {
  name: "codes",
  kinds: ["codes"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
