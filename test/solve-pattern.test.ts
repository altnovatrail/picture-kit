import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { patternSolver } from "../src/solve/pattern.ts";
import { examples, pictures, turns } from "./uses.ts";

const lines = examples("line");
const necklaces = examples("necklace");
const tiles = examples("tiles");
/** choices, when given, are the task's picture options, A first. */
const ask = (scene: unknown, question: unknown, givens?: unknown, choices?: unknown[]) =>
  prove("pattern", scene, question, givens, choices && pictures(choices));
const answer = (scene: unknown, question: unknown, givens?: unknown, choices?: unknown[]) => {
  const proof = ask(scene, question, givens, choices);
  assert.ok(proof.proved, JSON.stringify(proof));
  return proof.answer;
};
const refused = (scene: unknown, question: unknown, givens?: unknown, choices?: unknown[]) => {
  try {
    prove("pattern", scene, question, givens, choices && pictures(choices));
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const things = (...ts: string[]) => ts.map((thing) => ({ thing }));
const ball = (color: string) => ({ ball: color });
const balls = (...cs: string[]) => cs.map(ball);
const E = { empty: true };
const Q = { ask: true };
const row = (...ts: unknown[]) => ({ kind: "line", style: "row", things: ts });
const open = (...beads: unknown[]) => ({ kind: "necklace", necklaces: [{ open: true, beads }] });
const ring = (...beads: unknown[]) => ({ kind: "necklace", necklaces: [{ beads }] });
/** choices draws each tile as a picture option of its own, a row of one square tile. */
const choices = (...ts: object[]) =>
  ts.map((t) => ({ kind: "tiles", shape: "square", layout: "row", tiles: [t] }));
const quarter = (color: string, turn: number) => ({ parts: [{ part: "quarter", color }], turn });
const half = (color: string, turn: number) => ({ parts: [{ part: "half", color }], turn });

test("the gallery's rows go on by the part that repeats, round a ring as along a string", () => {
  assert.deepEqual(answer(lines[23], { ask: "next-in-row" }), { thing: "thing.bulb" });
  assert.deepEqual(answer(necklaces[0], { ask: "missing-in-row" }), { thing: ball("blue") });
  assert.deepEqual(answer(necklaces[1], { ask: "next-in-row" }), { thing: ball("red") });
  // A clasp starts the necklace, so it is read from the clasp to the "?" that ends it.
  assert.deepEqual(answer(necklaces[3], { ask: "next-in-row" }), {
    thing: { shape: "circle", color: "blue" },
  });
  const proof = ask(lines[23], { ask: "next-in-row" });
  assert.deepEqual(proof.reads, patternSolver.facts(lines[23] as never));
});

test("tiles go on by each of their rules at once: dots that grow, a turn, a colour", () => {
  assert.deepEqual(answer(tiles[3], { ask: "next-in-row" }), { number: 9 });
  // The red quarter turns one step a tile; the choice written turned the other way draws the same.
  const corner = choices(
    quarter("red", 2),
    quarter("blue", 3),
    { parts: [{ part: "quarter", color: "red", at: 3 }] },
    quarter("red", 1),
  );
  assert.deepEqual(answer(tiles[6], { ask: "next-in-row" }, undefined, corner), {
    letter: "C",
  });
  const fills = choices({ fill: "blue" }, { fill: "red" }, { fill: "yellow" });
  assert.deepEqual(answer(tiles[8], { ask: "missing-in-row" }, undefined, fills), {
    letter: "B",
  });
  // Round a ring of six hexagons the tile turns a step at a time, and the turns close.
  const arcs = [3, 0, 2].map((turn) => ({
    kind: "tiles",
    shape: "hexagon",
    layout: "row",
    tiles: [{ ...(tiles[2] as { tiles: object[] }).tiles[0], turn }],
  }));
  const hexes = ask(tiles[2], { ask: "missing-in-row" }, undefined, arcs);
  assert.deepEqual(hexes.proved && hexes.answer, { letter: "A" });
  assert.equal(hexes.reads.length, 6);
});

test("at-place reads a place past the row: a far tile, a bead after the string, an empty place", () => {
  const parts = choices(
    quarter("red", 0),
    { parts: [{ part: "half", color: "blue" }], turn: 2 },
    { parts: [{ part: "diagonal", color: "green", at: 1 }] },
  );
  assert.deepEqual(answer(tiles[14], { ask: "at-place" }, { place: 20 }, parts), {
    letter: "B",
  });
  const turning = choices(half("red", 3), half("blue", 3), half("blue", 1), half("yellow", 3));
  assert.deepEqual(answer(tiles[15], { ask: "at-place" }, { place: 20 }, turning), {
    letter: "B",
  });
  assert.deepEqual(
    answer(
      row("animal.cat", "animal.dog", "animal.cat", "animal.dog"),
      { ask: "at-place" },
      { place: 7 },
    ),
    {
      thing: "animal.cat",
    },
  );
  const string = open(...balls("red", "red", "blue", "red", "red", "blue"), E, E);
  assert.deepEqual(answer(string, { ask: "at-place" }, { place: 8 }), { thing: ball("red") });
  assert.deepEqual(answer(string, { ask: "at-place" }, { place: 12 }), { thing: ball("blue") });
});

test("number cards grow by a step, and a row past 10000, or one no rule tells, has no answer", () => {
  const cards = (...cs: unknown[]) =>
    row(...cs.map((c) => (typeof c === "string" ? { card: c } : c)));
  assert.deepEqual(answer(cards("2", "4", "6", Q), { ask: "next-in-row" }), { number: 8 });
  assert.deepEqual(answer(cards("9", Q, "5", "3"), { ask: "missing-in-row" }), { number: 7 });
  assert.deepEqual(answer(cards("1", "2", "1", "2", "1"), { ask: "at-place" }, { place: 8 }), {
    number: 2,
  });
  assert.deepEqual(answer(cards("19", "26", "33", Q), { ask: "next-in-row" }), { number: 40 });
  assert.deepEqual(answer(cards("84", "91", "98", Q), { ask: "next-in-row" }), { number: 105 });
  assert.deepEqual(answer(cards("9100", Q, "9500", "9700"), { ask: "missing-in-row" }), {
    number: 9300,
  });
  const past = ask(cards("9800", "9900", "10000", Q), { ask: "next-in-row" });
  assert.deepEqual(past, {
    proved: false,
    candidates: [],
    why: "the row would run past 10000 or below none",
    reads: ["things[0]", "things[1]", "things[2]", "things[3]"],
  });
  const word = ask(necklaces[6], { ask: "missing-in-row" });
  assert.equal(word.proved, false);
  assert.match(!word.proved ? word.why : "", /no part of up to 4 that repeats, nor a steady step/);
  const short = ask(row("animal.cat", "animal.dog", Q), { ask: "next-in-row" });
  assert.deepEqual(!short.proved && short.candidates, []);
  const updown = ask(tiles[10], { ask: "missing-in-row" });
  assert.equal(updown.proved, false);
  // A ring of 7 cannot hold a part of 2 a whole number of times.
  assert.equal(
    ask(ring(...balls("red", "blue", "red", "blue", "red", "blue"), Q), { ask: "missing-in-row" })
      .proved,
    false,
  );
  const none = ask(
    tiles[6],
    { ask: "next-in-row" },
    undefined,
    choices(quarter("red", 0), quarter("blue", 3)),
  );
  assert.deepEqual(!none.proved && none.why, "no picture option draws what the row puts there");
});

test("how-many-of fills the row's empty places, or runs it on to the length given, and counts", () => {
  assert.deepEqual(
    answer(open(...balls("red", "red", "blue"), ...balls("red", "red", "blue"), E, E, E), {
      ask: "how-many-of",
      of: ball("blue"),
    }),
    { number: 3 },
  );
  assert.deepEqual(
    answer(
      open(...balls("red", "red", "blue", "red", "red", "blue")),
      { ask: "how-many-of", of: ball("red") },
      { length: 16 },
    ),
    { number: 11 },
  );
  assert.deepEqual(
    answer(ring(...balls("red", "blue"), E, ball("blue"), ball("red"), E), {
      ask: "how-many-of",
      of: ball("red"),
    }),
    {
      number: 3,
    },
  );
});

test("part-of-ring finds the one string the closed necklace holds, either way round", () => {
  const strings = (...ss: string[][]) =>
    ss.map((beads, i) => ({
      open: true,
      label: "ABCDE"[i],
      beads: balls(...beads),
      ...(i === 0 ? { newRow: true } : {}),
    }));
  const necklace = {
    beads: balls("red", "blue", "blue", "red", "blue", "blue", "red", "blue", "blue"),
  };
  const scene = {
    kind: "necklace",
    necklaces: [
      necklace,
      ...strings(
        ["red", "blue", "red", "blue"],
        ["blue", "blue", "blue", "red"],
        ["red", "red", "blue", "blue"],
        ["blue", "red", "blue", "blue"],
        ["red", "blue", "blue", "blue"],
      ),
    ],
  };
  const proof = ask(scene, { ask: "part-of-ring" });
  assert.deepEqual(proof.proved && proof.answer, { text: "D" });
  assert.equal(proof.reads.length, 9 + 5 * 5);
  const two = {
    kind: "necklace",
    necklaces: [necklace, ...strings(["blue", "red"], ["red", "blue"], ["red", "red"])],
  };
  const both = ask(two, { ask: "part-of-ring" });
  assert.deepEqual(!both.proved && both.candidates, [{ text: "A" }, { text: "B" }]);
  const task = {
    solver: "pattern",
    scene: two,
    question: { ask: "part-of-ring" },
    options: [{ text: "A" }, { text: "B" }, { text: "C" }, { undecided: true }],
    key: 3,
  };
  for (const turned of turns(task)) assert.deepEqual(checkTask(turned), []);
  const nothing = ask(
    { kind: "necklace", necklaces: [necklace, ...strings(["red", "red"], ["green", "blue"])] },
    { ask: "part-of-ring" },
  );
  assert.deepEqual(!nothing.proved && nothing.why, "no string can be read round the necklace");
});

test("lands-on counts the places a jumper lands on, from its first jump to the end, or the others", () => {
  assert.deepEqual(answer(lines[14], { ask: "lands-on" }), { number: 4 });
  assert.deepEqual(answer(lines[14], { ask: "lands-on", not: true }), { number: 3 });
  const back = row(
    "nature.rock",
    "nature.rock",
    "nature.rock",
    "nature.rock",
    "nature.rock",
    "nature.rock",
  );
  assert.deepEqual(answer({ ...back, jumps: [{ from: 6, to: 3 }] }, { ask: "lands-on" }), {
    number: 2,
  });
  assert.deepEqual(
    ask({ ...back, jumps: [{ from: 6, to: 3 }] }, { ask: "lands-on" }).reads.at(-1),
    "jumps[0]",
  );
});

test("the topics' examples prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: row(
        ...["cat", "dog", "rabbit", "cat", "dog", "rabbit", "cat"].map((a) => `animal.${a}`),
        Q,
      ),
      question: { ask: "next-in-row" },
      options: things(...["cat", "dog", "rabbit", "mouse", "horse"].map((a) => `animal.${a}`)),
      key: 1,
    },
    {
      scene: {
        kind: "tiles",
        shape: "square",
        layout: "row",
        apart: true,
        tiles: [...[1, 3, 5, 7].map((count) => ({ dots: { count } })), Q],
      },
      question: { ask: "next-in-row" },
      options: numbers(7, 8, 9, 10, 11),
      key: 2,
    },
    {
      scene: {
        kind: "tiles",
        shape: "square",
        layout: "row",
        apart: true,
        tiles: [
          { parts: [{ part: "wedge", color: "red" }] },
          { parts: [{ part: "wedge", color: "blue" }], turn: 1 },
          { parts: [{ part: "wedge", color: "red" }], turn: 2 },
          Q,
        ],
      },
      question: { ask: "next-in-row" },
      ...pictures(
        choices(
          ...(
            [
              ["blue", 3],
              ["red", 3],
              ["blue", 0],
              ["blue", 2],
              ["blue", 1],
            ] as const
          ).map(([color, turn]) => ({
            parts: [{ part: "wedge", color }],
            turn,
          })),
        ),
      ),
      key: 0,
    },
    {
      scene: {
        kind: "necklace",
        necklaces: [
          {
            open: true,
            clasp: true,
            beads: [...balls("red", "red", "blue", "red", "red", "blue"), E, E, E, E, E, E],
          },
        ],
      },
      question: { ask: "how-many-of", of: ball("blue") },
      options: numbers(2, 3, 4, 6, 8),
      key: 2,
    },
    {
      scene: row("animal.cat", "animal.dog", "animal.cat", "animal.dog", E, E, E, E, E, E, E),
      question: { ask: "how-many-of", of: "animal.dog" },
      options: numbers(2, 5, 6, 7, 11),
      key: 1,
    },
    {
      scene: {
        ...row(...Array.from({ length: 11 }, () => "nature.tulip")),
        labels: Array.from({ length: 11 }, (_, i) => String(i + 1)),
        jumps: [{ from: 1, to: 3 }],
      },
      question: { ask: "lands-on", not: true },
      options: numbers(4, 5, 6, 10, 11),
      key: 1,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "pattern", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});

test("a fact the question does not read refuses the task: the picture distracts", () => {
  const labelled = {
    ...row("animal.cat", "animal.dog", "animal.cat", "animal.dog", Q),
    labels: ["1", "2", "3", "4", "5"],
  };
  const task = {
    solver: "pattern",
    scene: labelled,
    question: { ask: "next-in-row" },
    options: things("animal.cat", "animal.dog"),
    key: 0,
  };
  assert.deepEqual(checkTask(task), [
    "scene: labels is a fact the solver did not read; the task does not need it",
  ]);
  const hexes = {
    solver: "pattern",
    scene: tiles[2],
    question: { ask: "missing-in-row" },
    ...pictures(
      [0, 3].map((turn) => ({
        kind: "tiles",
        shape: "hexagon",
        layout: "row",
        tiles: [{ ...(tiles[2] as { tiles: object[] }).tiles[0], turn }],
      })),
    ),
    key: 1,
  };
  assert.deepEqual(checkTask(hexes), [
    "scene: centre is a fact the solver did not read; the task does not need it",
  ]);
});

test("a row that is not one, or a question it cannot ask, is refused with its path", () => {
  assert.deepEqual(refused(lines[0], { ask: "next-in-row" }), [
    "style: the pattern solver reads things in a row, style row, not fence",
  ]);
  assert.deepEqual(refused(lines[22], { ask: "missing-in-row" }), [
    "unseen: a row whose middle is not shown hides its places",
  ]);
  assert.deepEqual(refused(necklaces[2], { ask: "next-in-row" }), [
    "necklaces: the pattern solver reads one string or necklace; part-of-ring reads a necklace and labelled strings",
  ]);
  assert.deepEqual(refused(tiles[0], { ask: "next-in-row" }), [
    "layout: the pattern solver reads tiles in a row or round a ring, not a grid",
  ]);
  assert.deepEqual(refused(necklaces[10], { ask: "next-in-row" }), [
    'question.ask: next-in-row asks of one place, a "?", and the row has 0',
    "necklaces[0].beads[5]: next-in-row reads a whole row; leave out the empty places",
    "question.ask: a ring has no last place; ask missing-in-row",
  ]);
  assert.deepEqual(refused(necklaces[0], { ask: "next-in-row" }), [
    "question.ask: a ring has no last place; ask missing-in-row",
  ]);
  assert.deepEqual(refused(row("animal.cat", Q, "animal.cat"), { ask: "next-in-row" }), [
    'question.ask: the "?" does not end the row; ask missing-in-row',
  ]);
  assert.deepEqual(refused(lines[23], { ask: "missing-in-row" }), [
    'question.ask: the "?" ends the row; ask next-in-row',
  ]);
  assert.deepEqual(refused(lines[23], { ask: "next-in-row" }, { place: 3 }), [
    "givens.place: not a member of the givens of next-in-row",
  ]);
  assert.deepEqual(refused(lines[23], { ask: "next-in-row" }, 1), ["givens: must be an object"]);
  assert.deepEqual(refused(tiles[6], { ask: "next-in-row" }), [
    "choices: next-in-row answers by the letter of a picture option, and the task has none; give two or more",
  ]);
  assert.deepEqual(refused(lines[23], { ask: "skip" }), [
    "question.ask: must be one of next-in-row, missing-in-row, at-place, how-many-of, part-of-ring, lands-on, place-of, place-of-number",
  ]);
});

test("at-place and how-many-of refuse a place the picture shows, and a row they cannot run on", () => {
  const cats = row("animal.cat", "animal.dog", "animal.cat", "animal.dog");
  assert.deepEqual(refused(necklaces[0], { ask: "at-place" }, { place: 10001 }), [
    "givens.place: must be from 1 to 10000",
  ]);
  assert.deepEqual(refused(necklaces[0], { ask: "at-place" }), [
    "question.ask: at-place counts from the start of a row; a ring has none",
    'necklaces[0].beads[5]: the "?" stands for the place asked, so it ends the row',
    "givens.place: the statement tells the place asked, counted from the start",
  ]);
  assert.deepEqual(refused(cats, { ask: "at-place" }, { place: 3 }), [
    "givens.place: the row draws place 3, so the picture answers",
  ]);
  assert.deepEqual(
    refused(row("animal.cat", Q, "animal.cat", Q), { ask: "at-place" }, { place: 9 }),
    ['question.ask: at-place asks of one place; one "?" at most stands for it'],
  );
  assert.deepEqual(refused(row("animal.cat", Q, "animal.cat"), { ask: "at-place" }, { place: 9 }), [
    'things[1]: the "?" stands for the place asked, so it ends the row',
  ]);
  assert.deepEqual(refused(lines[23], { ask: "at-place" }, { place: 4 }), [
    "givens.place: the row draws place 4, so the picture answers",
  ]);
  const parts = choices(quarter("red", 0), half("blue", 2));
  assert.deepEqual(refused(tiles[14], { ask: "at-place" }, { place: 19 }, parts), [
    "tiles[7].label: names place 20, and the tile stands for place 19",
  ]);
  const shifted = {
    ...(tiles[14] as object),
    tiles: (tiles[14] as { tiles: object[] }).tiles.map((t, i) =>
      i === 0 ? { ...t, label: "2" } : t,
    ),
  };
  assert.deepEqual(refused(shifted, { ask: "at-place" }, { place: 20 }, parts), [
    "tiles[0].label: names place 2, and the tile stands for place 1",
  ]);
  assert.deepEqual(
    refused(tiles[3], { ask: "how-many-of", of: "fruit.apple" }, { length: 10001 }),
    ["givens.length: must be from 2 to 10000"],
  );
  assert.deepEqual(refused(tiles[3], { ask: "how-many-of" }), [
    'question.of: must be the thing counted, as {"ball": "blue"}',
  ]);
  assert.deepEqual(refused(tiles[3], { ask: "how-many-of", of: "fruit.nothing" }), [
    'question.of: "fruit.nothing" is not an object of the list',
  ]);
  assert.deepEqual(refused(tiles[3], { ask: "how-many-of", of: "fruit.apple" }), [
    "question.ask: how-many-of counts things of a row of things or beads",
    'tiles[4]: how-many-of fills a row\'s empty places; a "?" asks of one, as at-place does',
    "question.ask: the row draws every place, so how-many-of has none to fill; draw empty places or give the length",
    "question.of: no place of the row holds apples",
  ]);
  assert.deepEqual(
    refused(
      ring(...balls("red", "blue"), E),
      { ask: "how-many-of", of: ball("red") },
      { length: 6 },
    ),
    ["givens.length: a ring has as many places as it draws"],
  );
  assert.deepEqual(refused(cats, { ask: "how-many-of", of: "animal.cat" }, { length: 3 }), [
    "givens.length: the row draws 4 places already",
  ]);
  assert.deepEqual(refused(cats, { ask: "how-many-of", of: "animal.cat" }), [
    "question.ask: the row draws every place, so how-many-of has none to fill; draw empty places or give the length",
  ]);
});

test("choices are refused unless each draws one option the row could take, all different", () => {
  const corner = (c: unknown[]) => refused(tiles[6], { ask: "next-in-row" }, undefined, c);
  assert.deepEqual(corner(choices(quarter("red", 3))), ["choices: must hold at least 2"]);
  assert.deepEqual(
    corner([
      examples("die")[0],
      { kind: "tiles", shape: "hexagon", layout: "row", tiles: [{}] },
      { kind: "tiles", shape: "square", layout: "row", tiles: [{}, {}] },
    ]),
    [
      "choices[0]: must be a scene of tiles",
      "choices[1]: an option for a row of tiles is one square tile",
      "choices[2]: an option for a row of tiles is one square tile",
    ],
  );
  assert.deepEqual(corner(choices(Q, quarter("red", 3))), [
    'choices[0]: an option shows a tile, not a "?" or an empty place',
  ]);
  assert.deepEqual(
    corner(
      choices(quarter("red", 3), { parts: [{ part: "quarter", color: "red", at: 1 }], turn: 2 }),
    ),
    ["choices[1]: draws what choices[0] draws"],
  );
  assert.deepEqual(refused(lines[23], { ask: "next-in-row" }, undefined, choices(Q, Q)), [
    "choices: a row of things is answered by its thing, and its options are no pictures",
  ]);
  assert.deepEqual(
    refused(
      row({ card: "1" }, { card: "2" }, { card: "3" }, Q),
      { ask: "next-in-row" },
      undefined,
      choices(quarter("red", 3), quarter("red", 1)),
    ),
    ["choices: a row of numbers is answered by its number, and its options are no pictures"],
  );
  // A row of dots alone is answered by its number, or by the letter of a tile when it has choices.
  const dots = (n: number) => ({
    kind: "tiles",
    shape: "square",
    layout: "row",
    tiles: [{ dots: { count: n } }],
  });
  assert.deepEqual(answer(tiles[3], { ask: "next-in-row" }, undefined, [dots(8), dots(9)]), {
    letter: "B",
  });
  assert.deepEqual(
    refused(
      undefined,
      { ask: "next-in-row" },
      undefined,
      choices(quarter("red", 3), quarter("red", 1)),
    ),
    [
      "scene: next-in-row reads a row: a line of style row, a necklace or tiles, and the task has none",
    ],
  );
});

test("part-of-ring and lands-on refuse a scene they do not read", () => {
  assert.deepEqual(refused(lines[23], { ask: "part-of-ring" }), [
    "scene.kind: part-of-ring reads a necklace and the labelled strings after it",
  ]);
  assert.deepEqual(refused(necklaces[2], { ask: "part-of-ring" }), [
    "necklaces[1].open: an option of part-of-ring is a string laid open",
    "necklaces[2].open: an option of part-of-ring is a string laid open",
    "necklaces[3].open: an option of part-of-ring is a string laid open",
    "necklaces[4].open: an option of part-of-ring is a string laid open",
  ]);
  const strings = {
    kind: "necklace",
    necklaces: [
      { open: true, clasp: true, beads: balls("red", "blue", "red") },
      { open: true, beads: [ball("red"), Q] },
      { open: true, label: "A", beads: balls("red", "blue", "red", "blue") },
      { open: true, label: "A", beads: balls("red", "blue") },
    ],
  };
  assert.deepEqual(refused(strings, { ask: "part-of-ring" }), [
    "necklaces[0].open: part-of-ring reads strings on a closed necklace, the first",
    "necklaces[0].clasp: a clasp breaks the necklace; part-of-ring reads one that goes round",
    "necklaces[1].label: an option is named by its label",
    "necklaces[2].beads: 4 beads, more than the necklace's 3",
    "necklaces[3].label: another string is labelled A too",
    'necklaces[1].beads[1]: part-of-ring reads every bead; a "?" or an empty place has none',
  ]);
  assert.deepEqual(
    refused(
      {
        kind: "necklace",
        necklaces: [
          { beads: balls("red", "blue", "red") },
          { open: true, label: "A", beads: balls("red", "blue") },
        ],
      },
      { ask: "part-of-ring" },
    ),
    ["necklaces: part-of-ring needs a necklace and two strings or more"],
  );
  assert.deepEqual(refused(necklaces[0], { ask: "lands-on" }), [
    "scene.kind: lands-on reads a row of things that a jumper jumps along, a line of style row",
  ]);
  assert.deepEqual(refused(lines[22], { ask: "lands-on" }), [
    "unseen: a row whose middle is not shown hides its places",
  ]);
  assert.deepEqual(refused(lines[23], { ask: "lands-on", not: 1 }), [
    "question.not: must be true or false",
  ]);
  assert.deepEqual(refused(lines[23], { ask: "lands-on" }), [
    "jumps: lands-on goes on from the first jump; draw it",
  ]);
  assert.deepEqual(refused(lines[17], { ask: "lands-on" }), [
    "jumps[1]: each jump goes on from where the one before lands, by the same step",
  ]);
});

test("the solver reads no missing scene, and lists its questions", () => {
  assert.equal(patternSolver.solve(undefined, { ask: "next-in-row" }, {}).proved, false);
  assert.deepEqual(patternSolver.questions, [
    "next-in-row",
    "missing-in-row",
    "at-place",
    "how-many-of",
    "part-of-ring",
    "lands-on",
    "place-of",
    "place-of-number",
  ]);
  assert.deepEqual(patternSolver.facts(tiles[2] as never).at(-1), "centre");
  assert.deepEqual(patternSolver.facts(necklaces[5] as never).slice(6, 8), [
    "necklaces[0].beads[6]",
    "necklaces[0].cut",
  ]);
});

test("grade 2 jumps far along a row: a place up to 100, a count to 100, the place of the nth", () => {
  const cards = (...cs: string[]) => row(...cs.map((card) => ({ card })));
  assert.deepEqual(
    answer(cards("4", "9", "6", "4", "9", "6"), { ask: "at-place" }, { place: 25 }),
    {
      number: 4,
    },
  );
  assert.deepEqual(
    answer(cards("4", "9", "6", "4", "9", "6"), { ask: "at-place" }, { place: 100 }),
    {
      number: 4,
    },
  );
  const beads = open(...balls("blue", "red", "red", "yellow", "blue", "red", "red", "yellow"));
  assert.deepEqual(answer(beads, { ask: "how-many-of", of: ball("blue") }, { length: 30 }), {
    number: 8,
  });
  const sky = row(
    ...Array.from({ length: 9 }, (_, i) => (i % 3 === 0 ? "nature.star" : "nature.moon")),
  );
  assert.deepEqual(answer(sky, { ask: "place-of", of: "nature.star", nth: 12 }), { number: 34 });
  const task = {
    solver: "pattern",
    scene: sky,
    question: { ask: "place-of", of: "nature.star", nth: 12 },
    options: numbers(12, 24, 33, 34, 36),
    key: 3,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
  const clasped = {
    kind: "necklace",
    necklaces: [{ clasp: true, beads: balls("red", "red", "blue", "red", "red", "blue") }],
  };
  assert.deepEqual(answer(clasped, { ask: "place-of", of: ball("blue"), nth: 5 }), { number: 15 });
  const far = ask(cards("1", "2", "1", "2"), { ask: "place-of", of: { card: "2" }, nth: 50 });
  assert.deepEqual(far, { proved: true, answer: { number: 100 }, reads: far.reads });
  const past = ask(
    row("animal.cat", "animal.cat", "animal.dog", "animal.cat", "animal.cat", "animal.dog"),
    {
      ask: "place-of",
      of: "animal.dog",
      nth: 3334,
    },
  );
  assert.equal(past.proved, false);
  assert.match(!past.proved ? past.why : "", /copy 3334 of dogs stands past place 10000/);
  const grows = ask(cards("2", "4", "6", "8"), { ask: "place-of", of: { card: "4" }, nth: 2 });
  assert.equal(grows.proved, false);
  assert.match(!grows.proved ? grows.why : "", /no part of up to 6 that repeats/);
});

test("place-of refuses a ring, tiles, a gap in the row and a row that already answers", () => {
  const cats = row("animal.cat", "animal.dog", "animal.cat", "animal.dog");
  assert.deepEqual(refused(cats, { ask: "place-of", of: "animal.cat", nth: 2 }), [
    "question.nth: the row shows 2 of cats, so the picture answers",
  ]);
  assert.deepEqual(refused(cats, { ask: "place-of", of: "animal.cow", nth: 3 }), [
    "question.of: no place of the row holds cows",
  ]);
  assert.deepEqual(refused(cats, { ask: "place-of", nth: 1 }), [
    'question.of: must be the thing sought, as {"ball": "blue"}',
    "question.nth: must be from 2 to 5000",
  ]);
  assert.deepEqual(
    refused(row("animal.cat", "animal.dog", Q), { ask: "place-of", of: "animal.cat", nth: 4 }),
    ['things[2]: place-of reads a whole row; leave out the "?" and the empty places'],
  );
  assert.deepEqual(
    refused(ring(...balls("red", "blue", "red", "blue")), {
      ask: "place-of",
      of: ball("red"),
      nth: 4,
    }),
    ["question.ask: place-of counts from the start of a row; a ring has none"],
  );
  assert.deepEqual(
    refused(tiles[3], { ask: "place-of", of: "fruit.apple", nth: 4 })[0],
    "question.ask: place-of finds a thing of a row of things or beads",
  );
  assert.deepEqual(refused(cats, { ask: "place-of", of: "animal.cat", nth: 3 }, { place: 3 }), [
    "givens.place: not a member of the givens of place-of",
  ]);
});

const fruits = ["fruit.apple", "fruit.banana", "fruit.lemon", "fruit.kiwi", "fruit.pear"];
const cards = (...cs: (number | object)[]) =>
  row(...cs.map((c) => (typeof c === "number" ? { card: String(c) } : c)));
const none = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = ask(scene, question, givens);
  assert.ok(!proof.proved, JSON.stringify(proof));
  return { why: proof.why, candidates: proof.candidates };
};

test("a part of five or six goes on to far places, shown once and again but for its last place", () => {
  assert.deepEqual(answer(row(...fruits, ...fruits), { ask: "at-place" }, { place: 235 }), {
    thing: "fruit.pear",
  });
  const five = balls("red", "white", "green", "blue", "yellow");
  assert.deepEqual(
    answer(
      open(...balls("red", "white", "green", "blue"), ...balls("red", "white", "green", "blue")),
      { ask: "how-many-of", of: ball("green") },
      { length: 123 },
    ),
    { number: 31 },
  );
  assert.deepEqual(
    answer(open(...five, ...five.slice(0, 4)), { ask: "place-of", of: ball("yellow"), nth: 200 }),
    { number: 1000 },
  );
  const six = [...fruits, "fruit.cherries"];
  const shown = [...six, ...six.slice(0, 5)];
  assert.deepEqual(answer(row(...shown), { ask: "at-place" }, { place: 1000 }), {
    thing: "fruit.kiwi",
  });
  // One place fewer, and the part of six is not shown again.
  assert.match(
    none(row(...shown.slice(0, 10)), { ask: "at-place" }, { place: 12 }).why,
    /no part of up to 6 that repeats/,
  );
  // next-in-row and missing-in-row keep to a part of four.
  assert.match(
    none(row(...fruits, ...fruits, Q), { ask: "next-in-row" }).why,
    /no part of up to 4 that repeats, nor a steady step/,
  );
});

test("far places of every part of up to six agree with laying the row out", () => {
  const colors = ["red", "blue", "green", "yellow", "white", "black"];
  for (let p = 1; p <= 6; p++) {
    const part = colors.slice(0, p);
    const long = Array.from({ length: 1000 }, (_, i) => part[i % p]!);
    const scene = open(...balls(...long.slice(0, Math.max(3, 2 * p - 1))));
    for (const place of [50, 99, 100, 101, 617, 1000])
      assert.deepEqual(answer(scene, { ask: "at-place" }, { place }), {
        thing: ball(long[place - 1]!),
      });
    for (const of of part) {
      assert.deepEqual(answer(scene, { ask: "how-many-of", of: ball(of) }, { length: 500 + p }), {
        number: long.slice(0, 500 + p).filter((c) => c === of).length,
      });
      const nth = 100;
      const places = long.flatMap((c, i) => (c === of ? [i + 1] : []));
      assert.deepEqual(answer(scene, { ask: "place-of", of: ball(of), nth }), {
        number: places[nth - 1],
      });
    }
  }
});

test("at-place takes cards of four digits and a step that grows, up to 10000", () => {
  const at = (scene: unknown, place: number) => answer(scene, { ask: "at-place" }, { place });
  assert.deepEqual(at(cards(5, 14, 23), 40), { number: 356 });
  assert.deepEqual(at(cards(100, 200, 300), 10), { number: 1000 });
  assert.deepEqual(at(cards(1000, 2000, 3000), 10), { number: 10000 });
  assert.deepEqual(at(cards(1007, 1032, 1057, 1082), 301), { number: 8507 });
  assert.deepEqual(at(cards(120, 115, 110, Q), 25), { number: 0 });
  assert.deepEqual(at(cards(2, 4, 7, 11), 10), { number: 56 });
  assert.deepEqual(at(cards(2, 4, 7, 11, Q), 10), { number: 56 });
  assert.deepEqual(at(cards(50, 47, 43, 38), 8), { number: 8 });
  assert.deepEqual(none(cards(1000, 2000, 3000), { ask: "at-place" }, { place: 11 }), {
    why: "the row would run past 10000 or below none",
    candidates: [],
  });
  assert.equal(
    none(cards(50, 47, 43, 38), { ask: "at-place" }, { place: 9 }).why,
    "the row would run past 10000 or below none",
  );
  // Three numbers tell no growing step, nor do four with a place between them or no one change.
  for (const scene of [cards(2, 3, 5), cards(2, 3, 5, E, 12), cards(2, 3, 5, 9)])
    assert.match(
      none(scene, { ask: "at-place" }, { place: 10 }).why,
      /nor a steady or growing step/,
    );
  // The step runs out: 11, 7, 4, 2 goes on 1, 1 and would turn back up.
  assert.deepEqual(at(cards(11, 7, 4, 2), 5), { number: 1 });
  assert.deepEqual(at(cards(11, 7, 4, 2), 6), { number: 1 });
  assert.match(none(cards(11, 7, 4, 2), { ask: "at-place" }, { place: 7 }).why, /tells it/);
  assert.match(none(cards(6, 3, 1, 0, 0), { ask: "at-place" }, { place: 6 }).why, /tells it/);
  // Shown numbers that turn back already tell no step: 5, 6, 6, 5 may as well go on 5, 6 or 6, 6.
  for (const turned of [cards(5, 6, 6, 5), cards(4, 2, 1, 1, 2), cards(0, 3, 4, 3)])
    assert.match(none(turned, { ask: "at-place" }, { place: 7 }).why, /tells it/);
  // A row that goes on by its sums too tells none until it shows which: 12 or 13 after 2, 3, 5, 8,
  // 2 or 1 after 8, 5, 3, 2.
  for (const sums of [cards(2, 3, 5, 8), cards(4, 6, 10, 16, Q), cards(8, 5, 3, 2)])
    assert.deepEqual(none(sums, { ask: "at-place" }, { place: 6 }), {
      why: "the row shows no part of up to 6 that repeats, nor a steady or growing step, that tells it",
      candidates: [],
    });
  assert.deepEqual(at(cards(2, 3, 5, 8, 12), 10), { number: 47 });
  // next-in-row reads a steady step alone.
  assert.match(none(cards(2, 3, 5, 8, Q), { ask: "next-in-row" }).why, /nor a steady step/);
  // A far tile's label names its place too.
  const far = {
    kind: "tiles",
    shape: "square",
    layout: "row",
    tiles: [quarter("red", 0), quarter("red", 1), quarter("red", 2), { ask: true, label: "235" }],
  };
  const options = choices(quarter("red", 0), quarter("red", 1), quarter("red", 2));
  assert.deepEqual(answer(far, { ask: "at-place" }, { place: 235 }, options), { letter: "C" });
  assert.deepEqual(refused(far, { ask: "at-place" }, { place: 234 }, options), [
    "tiles[3].label: names place 235, and the tile stands for place 234",
  ]);
});

test("a growing step agrees with adding it on, one place at a time", () => {
  for (let first = -4; first <= 6; first++)
    for (const more of [-2, -1, 1, 2, 3]) {
      const long = [60];
      const way = { up: false, down: false };
      const turnsAt = { place: 30 };
      for (let i = 0; i < 29; i++) {
        const step = first + i * more;
        if (step > 0) way.up = true;
        if (step < 0) way.down = true;
        if (way.up && way.down) turnsAt.place = Math.min(turnsAt.place, i + 1);
        long.push(long[i]! + step);
      }
      // Only a row that turns past its four shown numbers, or not at all, is laid out here.
      if (turnsAt.place < 4 || first + 2 * more === 0) continue;
      for (let place = 5; place <= 30; place++) {
        const proof = ask(cards(...long.slice(0, 4)), { ask: "at-place" }, { place });
        const value = long[place - 1]!;
        const told = place <= turnsAt.place && value >= 0 && value <= 10000;
        assert.equal(proof.proved, told, `${long.slice(0, 4)} at ${place}: ${value}`);
        if (proof.proved) assert.deepEqual(proof.answer, { number: value });
      }
    }
});

test("place-of-number goes back from a number to its place", () => {
  const q = { ask: "place-of-number" };
  assert.deepEqual(ask(cards(3, 10, 17), q, { number: 66 }), {
    proved: true,
    answer: { number: 10 },
    reads: ["things[0]", "things[1]", "things[2]"],
  });
  assert.deepEqual(answer(cards(2, 4, 7, 11), q, { number: 56 }), { number: 10 });
  assert.deepEqual(answer(cards(2, 3, 5, 8, 12), q, { number: 47 }), { number: 10 });
  assert.match(none(cards(2, 3, 5, 8), q, { number: 47 }).why, /no steady or growing step/);
  assert.deepEqual(answer(cards(90, 80, 70), q, { number: 10 }), { number: 9 });
  assert.deepEqual(answer(cards(1, 2, 3), q, { number: 100 }), { number: 100 });
  assert.deepEqual(answer(cards(7, 32, 57), q, { number: 9982 }), { number: 400 });
  const over = { why: "the row does not come to 65 by place 10000", candidates: [] };
  assert.deepEqual(none(cards(3, 10, 17), q, { number: 65 }), over);
  assert.match(none(cards(3, 5, 7), q, { number: 1000 }).why, /does not come to 1000/);
  assert.match(none(cards(2, 3, 5), q, { number: 8 }).why, /no steady or growing step/);
  // 11, 7, 4, 2, 1, 1: the number stands at two places.
  assert.deepEqual(none(cards(11, 7, 4, 2), q, { number: 1 }), {
    why: "1 stands at more than one place",
    candidates: [{ number: 5 }, { number: 6 }],
  });
  const cases: [unknown, unknown, string[]][] = [
    [
      cards(3, 10, 17),
      { number: 10 },
      ["givens.number: the row shows 10 at place 2, so the picture answers"],
    ],
    [cards(3, 10, 17), undefined, ["givens.number: must be a whole number"]],
    [cards(3, 10, 17), { number: 10001 }, ["givens.number: must be from 1 to 10000"]],
    [
      cards(3, 10, 17),
      { number: 24, place: 4 },
      ["givens.place: not a member of the givens of place-of-number"],
    ],
    [
      cards(3, 10, 17, Q),
      { number: 66 },
      ['things[3]: place-of-number reads a whole row; leave out the "?" and the empty places'],
    ],
    [
      cards(3, E, 17),
      { number: 66 },
      ['things[1]: place-of-number reads a whole row; leave out the "?" and the empty places'],
    ],
    [
      cards(3, 5, 3, 5),
      { number: 66 },
      ["things: the row repeats a part of 2, and place-of-number reads a step"],
    ],
    [
      row("animal.cat", "animal.dog"),
      { number: 66 },
      ["things: place-of-number reads cards of one to three digits"],
    ],
    [
      open(...balls("red", "blue")),
      { number: 66 },
      ["scene.kind: place-of-number reads a row of number cards, a line of style row"],
    ],
    [
      lines[0],
      { number: 66 },
      ["style: the pattern solver reads things in a row, style row, not fence"],
    ],
  ];
  for (const [scene, givens, problems] of cases)
    assert.deepEqual(refused(scene, q, givens), problems);
  const task = {
    solver: "pattern",
    scene: cards(3, 10, 17),
    question: q,
    givens: { number: 66 },
    options: numbers(7, 9, 10, 11, 63),
    key: 2,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
});
