import assert from "node:assert/strict";
import { test } from "node:test";
import type { CodesScene } from "../src/kinds/codes.ts";
import { SceneError } from "../src/render.ts";
import { codesSolver } from "../src/solve/codes.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { type Option, unread, type Value } from "../src/solve/proof.ts";
import { examples, pictures, turns } from "./uses.ts";

const gallery = examples("codes") as CodesScene[];
const ask = (scene: unknown, question: unknown, offered?: object) =>
  prove("codes", scene, question, undefined, offered);
const answer = (scene: unknown, question: unknown, offered?: object) => {
  const proof = ask(scene, question, offered);
  assert.ok(proof.proved, `${JSON.stringify(question)}: ${JSON.stringify(proof)}`);
  return proof.answer;
};
const unproved = (scene: unknown, question: unknown, offered?: object) => {
  const proof = ask(scene, question, offered);
  assert.ok(!proof.proved, `${JSON.stringify(question)}: ${JSON.stringify(proof)}`);
  return proof;
};
const refuses = (
  scene: unknown,
  question: unknown,
  problem: string,
  offered?: object,
  givens?: unknown,
) => {
  try {
    prove("codes", scene, question, givens, offered);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    assert.ok(
      error.problems.some((p) => p.startsWith(problem)),
      `expected "${problem}", got ${JSON.stringify(error.problems)}`,
    );
    return;
  }
  assert.fail(`${JSON.stringify(question)} was not refused`);
};
const text = (t: string): Value => ({ text: t });
const number = (n: number): Value => ({ number: n });
const texts = (...ts: string[]) => ts.map((t) => text(t));
const numbers = (...ns: number[]) => ns.map((n) => number(n));
const undecided: Option = { undecided: true };
const decode = { ask: "decode" } as const;
const dots = { ".": "dot", "-": "dash" } as const;
/** message is a picture option of encode: a scene of codes with a strip alone. */
const message = (strip: string | string[]) => ({ kind: "codes", glyphs: dots, strip });
/** The strips of a word in a key of four shapes, the right one first. */
const shapes = {
  c: { shape: "circle", color: "red" },
  t: { shape: "triangle", color: "blue" },
  q: { shape: "square", color: "green" },
  s: { shape: "star", color: "purple" },
};
const dog = ["ctq", "qtc", "cqt", "cts", "cq"].map((row) => ({
  kind: "codes",
  glyphs: shapes,
  strip: row.split(""),
}));
/** chosen is the picture options of a gallery scene that answers among them. */
const chosen = (n: number) => (n === 16 ? team : n === 25 ? dog : undefined);
const team = [
  message(["-", ".", ".-", "--"]),
  message(["-", ".", "-.", "--"]),
  message(["--", ".", ".-", "-"]),
  message(["-", ".", ".", "--"]),
  message("-.-.--"),
];

/** The task each gallery scene was drawn for: its question, its answer and four wrong options. */
const tasks: [number, object, Value, Option[]][] = [
  [0, decode, text("NET"), [...texts("TEN", "SET", "NAT"), undecided]],
  [1, decode, text("SUN CAT"), [...texts("CAT SUN", "SUN BUS", "DOG CAT"), undecided]],
  [2, decode, text("BED"), texts("DEB", "BAD", "HEB", "BEH")],
  [3, decode, text("548"), texts("584", "458", "568", "348")],
  [4, { ask: "length", text: "NOTE", of: "t" }, number(4), numbers(3, 5, 6, 8)],
  [5, { ask: "could-be" }, text("528"), texts("548", "518", "568", "588")],
  [6, decode, text("FACE"), [...texts("FADE", "CAFE", "BACE"), undecided]],
  [7, decode, text("SEAT"), [...texts("TEAS", "EATS", "SEA"), undecided]],
  [8, decode, text("HELP"), texts("HELL", "EHLP", "HEMP", "KELP")],
  [9, decode, text("LUNCHATSIX"), texts("LAUTNSCIHX", "LUNCHSATIX", "ATLUNCHSIX", "LUNCHATSXI")],
  [10, { ask: "mend" }, text("HOT"), [...texts("HST", "HNT", "HAT"), undecided]],
  [11, { ask: "readings" }, number(8), numbers(5, 6, 7, 9)],
  [12, decode, text("NO MOON"), [...texts("ON MOON", "NO NOON", "NO MOO"), undecided]],
  [13, decode, text("HELLO"), texts("HELLP", "HEMMO", "IELLO", "HFLLO")],
  [
    14,
    { ask: "encode", text: "MEET AT THE GYM" },
    text("MAEETGETYTHM"),
    texts("MEETATTHEGYM", "MAEETGETYTMH", "MEAETGETYTHM", "TEEMATTHEGYM"),
  ],
  [15, decode, text("BEAD"), [...texts("BADE", "BEDA", "DEAB"), undecided]],
  [16, { ask: "encode", text: "TEAM" }, { letter: "A" }, [...pictures(team).options.slice(1)]],
  [17, decode, text("BLOT"), [...texts("BOLT", "LOT", "TOOK"), undecided]],
  [18, { ask: "readings" }, number(13), numbers(8, 11, 12, 14)],
  [
    19,
    decode,
    text("THETREASUREISUNDERUS"),
    texts(
      "TEEDHAIEESSRTUUURRNS",
      "THETREASUREISUNDERSU",
      "TREASUREISUNDERUSTHE",
      "THETREASUREUSUNDERIS",
    ),
  ],
  [20, { ask: "could-be" }, text("TEEN"), texts("TEAM", "MEAN", "NEAT", "TENT")],
  [
    21,
    decode,
    text("MOON SKY SUN STAR"),
    [...texts("MOON SUN SKY STAR", "STAR SKY SUN MOON", "SKY MOON SUN STAR"), undecided],
  ],
  [22, { ask: "mend" }, text("2017"), [...texts("2015", "2011", "2019"), undecided]],
  [23, decode, text("CAT"), texts("TAC", "ACT", "CAP", "PAT")],
  [24, { ask: "length", text: "SUN" }, number(6), [3, 4, 5, 7].map(number)],
  [25, { ask: "encode", text: "DOG" }, { letter: "A" }, [...pictures(dog).options.slice(1)]],
  [26, { ask: "could-be" }, text("COT"), texts("TOC", "DOT", "COD", "ACT")],
  [27, { ask: "mend" }, text("DOG"), texts("DIG", "GOD", "FOG", "DOT")],
  [28, decode, text("83"), texts("38", "86", "11", "88")],
  [29, decode, text("HOUSE"), texts("HOSUE", "SHOE", "HOUES", "MOUSE")],
  [30, { ask: "readings" }, number(4), numbers(1, 2, 3, 5)],
];

test("the task of every gallery scene is proved, and the gate holds its key among five options in every order", () => {
  assert.equal(tasks.length, gallery.length);
  for (const [n, question, key, others] of tasks) {
    const options = [key, ...others];
    const choices = chosen(n);
    const offered = choices ? pictures(choices) : { options };
    assert.deepEqual(answer(gallery[n], question, offered), key, `scene ${n}`);
    const task = {
      solver: "codes",
      scene: gallery[n],
      question,
      options,
      ...(choices ? { choices } : {}),
      key: 0,
    };
    for (const t of turns(task)) assert.deepEqual(checkTask(t), [], `scene ${n}`);
  }
});

test("a message that reads in several ways, or a mend that two codes make, is not proved", () => {
  const morse = ask(gallery[11], decode);
  assert.ok(!morse.proved);
  assert.equal(morse.candidates.length, 8);
  assert.match(morse.why, /^the message reads as "AAE", /);
  // A message read in more ways than twelve names the first twelve of them.
  assert.equal(unproved(gallery[18], decode).candidates.length, 12);
  assert.deepEqual(answer(gallery[21], { ask: "readings" }), number(1));
  assert.deepEqual(answer(gallery[20], { ask: "readings" }), number(14));
  assert.deepEqual(answer(gallery[5], { ask: "readings" }), number(2));
  const smudged = ask(gallery[5], { ask: "could-be" }, { options: texts("528", "538") });
  assert.ok(!smudged.proved);
  assert.deepEqual(smudged.candidates, texts("528", "538"));
  const none = ask(gallery[5], { ask: "could-be" }, { options: texts("518", "548") });
  assert.ok(!none.proved);
  assert.equal(none.why, "no option is a reading of the message");
  // "-.-" is one glyph from "---" and from "-.." alike when both are codes of the key.
  const two = {
    ...gallery[10]!,
    table: [...gallery[10]!.table!, { value: "D", code: "-.." }],
  };
  const mended = ask(two, { ask: "mend" });
  assert.ok(!mended.proved);
  assert.deepEqual(mended.candidates, texts("HOT", "HDT"));
  const far = { ...gallery[10]!, strip: ["....", "...-.", "-"] };
  assert.equal(unproved(far, { ask: "mend" }).why, "no code of the key is one glyph from code 2");
  // A shuffled table whose pairings spell a message two ways tells neither.
  const pairs = {
    kind: "codes",
    glyphs: { a: "dot", b: "dash" },
    table: [
      { value: "ON", code: "ba" },
      { value: "NO", code: "ab" },
    ],
    by: "letter",
    shuffled: true,
    strip: ["ab"],
  };
  const spelt = ask(pairs, decode);
  assert.ok(!spelt.proved);
  assert.deepEqual(spelt.candidates, texts("NO", "ON"));
  // A glyph no word of the table holds spells nothing.
  const unknown = {
    ...gallery[7]!,
    glyphs: { ...gallery[7]!.glyphs, x: "dot" },
    strip: ["sex"],
  };
  assert.equal(
    unproved(unknown, decode).why,
    "the table shows no letter for a glyph of the message",
  );
});

test("encode shows the text's codes with gaps or run together, and a text the grid writes in", () => {
  const run = [message("-..---"), ...team.slice(1, 4)];
  assert.deepEqual(answer(gallery[16], { ask: "encode", text: "TEAM" }, pictures(run)), {
    letter: "A",
  });
  const both = ask(gallery[16], { ask: "encode", text: "TEAM" }, pictures([team[0], run[0]]));
  assert.ok(!both.proved);
  assert.equal(both.why, "2 picture options show them");
  const neither = unproved(
    gallery[16],
    { ask: "encode", text: "MEET" },
    pictures(team.slice(0, 2)),
  );
  assert.equal(neither.why, "no picture option shows the codes of the text");
  // A shuffled table encodes by the letters its words share with their meanings.
  const blot = { ...gallery[17]!, strip: undefined };
  const shapes = (strip: string[]) => ({ kind: "codes", glyphs: gallery[17]!.glyphs, strip });
  assert.deepEqual(
    answer(blot, { ask: "encode", text: "BOOK" }, pictures([shapes(["took"]), shapes(["book"])])),
    { letter: "B" },
  );
  assert.deepEqual(answer(gallery[9], { ask: "encode", text: "LUNCH AT SIX" }), text("LAUTNSCIHX"));
  assert.deepEqual(answer(gallery[4], { ask: "length", text: "TEN" }), number(6));
});

test("each wrong question or givens is refused with its path", () => {
  const strip = { kind: "codes", glyphs: dots, strip: ["-."] };
  const cases: [unknown, unknown, string, (object | undefined)?, unknown?][] = [
    [gallery[0], { ask: "spell" }, "question.ask: must be one of"],
    [gallery[0], { ask: "decode", text: "A" }, "question.text: not a member"],
    [gallery[0], decode, "givens.x: not a member", undefined, { x: 1 }],
    [gallery[4], decode, "question.ask: decode reads the message, and the scene has no strip"],
    [strip, decode, "question.ask: decode reads the message by its key, and the scene has none"],
    [
      gallery[7],
      { ask: "readings" },
      "question.ask: readings reads codes of a table or a square, and the key is a table by letters",
    ],
    [
      gallery[9],
      { ask: "mend" },
      "question.ask: mend reads codes of a table or a square, and the key is a grid",
    ],
    [gallery[11], { ask: "mend" }, "question.ask: mend reads a message with gaps and no smudge"],
    [gallery[5], { ask: "mend" }, "question.ask: mend reads a message with gaps and no smudge"],
    [
      gallery[0],
      { ask: "mend" },
      "question.ask: mend needs exactly one code of the message that is not in the key",
    ],
    [
      gallery[14],
      { ask: "encode", text: "MEET AT TEN" },
      "question.text: must be 12 capital letters, one for each cell of the grid",
    ],
    [gallery[14], { ask: "encode" }, "question.text: must be a text"],
    [
      gallery[0],
      { ask: "encode", text: "TEN" },
      "question.ask: encode shows the codes in the picture options, and the scene's own strip would show them too",
      pictures(team.slice(0, 2)),
    ],
    [
      gallery[16],
      { ask: "encode", text: "TEAMS" },
      'question.text: the key has no code for some of "TEAMS"',
      pictures(team.slice(0, 2)),
    ],
    [
      gallery[16],
      { ask: "encode", text: "TEAM" },
      "question.ask: encode answers by a picture option, and the task offers none",
    ],
    [
      gallery[16],
      { ask: "encode", text: "TEAM" },
      "choices[1]: a picture option of encode is a scene of codes with a strip alone",
      pictures([team[0], gallery[0]]),
    ],
    [
      gallery[7],
      { ask: "length", text: "SEA" },
      "question.ask: length reads codes of a table or a square, and the key is a table by letters",
    ],
    [
      gallery[9],
      { ask: "length", text: "SEA" },
      "question.ask: length reads codes of a table or a square, and the key is a grid",
    ],
    [
      gallery[0],
      { ask: "length", text: "SEA" },
      "question.ask: length reads the key alone, and the scene shows a message it does not need",
    ],
    [
      gallery[4],
      { ask: "length", text: "SET" },
      'question.text: the key has no code for some of "SET"',
    ],
    [
      gallery[4],
      { ask: "length", text: "TEN", of: "x" },
      "question.of: must be a symbol of glyphs: s t",
    ],
    [
      gallery[5],
      { ask: "could-be" },
      "question.ask: could-be answers among the options, and none is a text",
      { options: numbers(528, 538) },
    ],
  ];
  for (const [scene, question, problem, offered, givens] of cases)
    refuses(scene, question, problem, offered, givens);
});

test("a task with no scene is refused, for every question reads the code", () => {
  for (const a of codesSolver.questions)
    assert.ok(
      codesSolver
        .check({ ask: a }, undefined, undefined)
        .includes(
          `scene: ${a} reads a scene of codes, its key and its message, and the task has none`,
        ),
      a,
    );
  assert.equal(codesSolver.solve(undefined, decode, undefined).proved, false);
});

test("the reads cover every fact of the code: its key's entries and its message", () => {
  for (const [n, question] of tasks) {
    const choices = chosen(n);
    const offered = choices ? pictures(choices) : undefined;
    const proof = ask(gallery[n], question, offered ?? { options: texts("528", "TEEN") });
    assert.deepEqual(unread(codesSolver.facts(gallery[n]!), proof.reads), [], `scene ${n}`);
  }
  assert.deepEqual(codesSolver.facts(gallery[0]!), [
    "table[0]",
    "table[1]",
    "table[2]",
    "table[3]",
    "table[4]",
    "strip",
  ]);
  assert.deepEqual(codesSolver.facts(gallery[2]!), ["square", "strip"]);
  assert.deepEqual(codesSolver.facts(gallery[14]!), ["grid"]);
  assert.deepEqual(codesSolver.facts({ kind: "codes", glyphs: dots, strip: ["-"] } as CodesScene), [
    "strip",
  ]);
  assert.deepEqual(
    ask(gallery[4], { ask: "length", text: "NO" }).reads,
    codesSolver.facts(gallery[4]!),
  );
});
