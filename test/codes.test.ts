import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import {
  type CodesScene,
  cellsOf,
  codes,
  codeWords,
  encodeBy,
  fits,
  joinOf,
  keyOf,
  lettersOf,
  looksOf,
  parsesOf,
  readingsOf,
  spell,
  transpose,
} from "../src/kinds/codes.ts";
import { isLook, lookKey, lookWord } from "../src/kinds/codes-parts.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { colors } from "../src/style.ts";
import { drawnWords, examples, latin } from "./uses.ts";

function checked(scene: Obj): string[] {
  const problems: string[] = [];
  codes.check(scene, problems);
  return problems;
}

function drawn(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(checked(scene), []);
  const pen = new Pen();
  const size = codes.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

const parts = (svg: string, name: string) => svg.split(`class="${name}"`).length - 1;
const texts = (svg: string, t: string) => svg.split(`>${t}</text>`).length - 1;
const gallery = examples("codes") as CodesScene[];
const scene = (more: Obj): Obj => ({ kind: "codes", ...more });
const dots = { ".": "dot", "-": "dash" };
const morse = [
  { value: "A", code: ".-" },
  { value: "E", code: "." },
];
const glyphCount = (s: CodesScene): number => {
  const all = [
    ...(s.table ?? []).map((e) => e.code),
    ...(s.square ? [s.square.rows, s.square.columns] : []),
    ...(s.grid ? [] : [s.strip ?? []].flat()),
  ];
  return all.reduce((n, c) => n + [...c].length, 0);
};

test("every glyph, code, value, cell, arrow, letter and gap is drawn once", () => {
  const table = drawn(gallery[0] as unknown as Obj).svg;
  assert.equal(parts(table, "glyph"), 9 + 4);
  assert.equal(parts(table, "code"), 5);
  assert.equal(parts(table, "value"), 5);
  for (const v of ["A", "E", "N", "S", "T"]) assert.equal(texts(table, v), 1, v);
  assert.equal(parts(table, "key"), 1);
  assert.equal(parts(table, "strip"), 1);
  assert.equal(parts(table, "gap"), 2);

  const run = drawn(gallery[15] as unknown as Obj).svg;
  assert.equal(parts(run, "gap"), 0, "a message run together has no gaps");
  assert.equal(parts(run, "glyph"), 9 + 9);
  for (const d of ["0", "1"])
    assert.equal(
      texts(run, d),
      [...gallery[15]!.table!.map((e) => e.code).join(""), ...gallery[15]!.strip!].filter(
        (g) => g === d,
      ).length,
      d,
    );

  const smudged = drawn(gallery[5] as unknown as Obj).svg;
  assert.equal(parts(smudged, "glyph"), 16 + 6);
  assert.equal(texts(smudged, "?"), 1);

  const square = drawn(gallery[2] as unknown as Obj).svg;
  assert.equal(parts(square, "square"), 1);
  assert.equal(parts(square, "glyph"), 3 + 3 + 6);
  for (const l of "ABCDEFGHI") assert.equal(texts(square, l), 1, l);
  const gappy = drawn(
    scene({ glyphs: dots, square: { rows: ".-", columns: ".-", letters: ["A.", "BC"] } }),
  ).svg;
  assert.equal(texts(gappy, "."), 0, "an empty cell holds no letter");
  for (const l of "ABC") assert.equal(texts(gappy, l), 1, l);

  const grid = drawn(gallery[9] as unknown as Obj).svg;
  assert.equal(parts(grid, "cell"), 2 * 10);
  assert.equal(parts(grid, "flow"), 2 + 5);
  assert.equal(parts(grid, "letter"), 10);
  assert.equal(texts(grid, "write in"), 1);
  assert.equal(texts(grid, "read out"), 1);
  assert.equal(parts(drawn(gallery[14] as unknown as Obj).svg, "strip"), 0);

  const shuffled = drawn(gallery[12] as unknown as Obj).svg;
  assert.equal(parts(shuffled, "value"), 3 + 3);
  for (const m of ["1", "2", "3", "MOO", "MOON", "NOON"]) assert.equal(texts(shuffled, m), 1, m);

  const shapes = drawn(gallery[1] as unknown as Obj).svg;
  assert.equal(parts(shapes, "glyph"), 12 + 6);
  for (const [color, many] of [
    ["red", 7],
    ["blue", 4],
    ["yellow", 7],
  ] as const)
    assert.equal(shapes.split(`fill="${colors[color].fill}"`).length - 1, many, color);

  const circles = drawn(
    scene({
      glyphs: { o: "small", O: "big" },
      table: [
        { value: "A", code: "oO" },
        { value: "B", code: "Oo" },
      ],
    }),
  ).svg;
  assert.equal(parts(circles, "glyph"), 4);
  assert.equal(circles.split("<circle").length - 1, 4);
  assert.equal(circles.split('r="8.4"').length - 1, 2, "two big circles");

  const alone = drawn(scene({ glyphs: dots, strip: [".-", "-"] }));
  assert.equal(parts(alone.svg, "key"), 0);
  assert.equal(parts(alone.svg, "glyph"), 3);
  assert.equal(alone.width, 200 + 24, "a short message stands on the least width");
});

test("the code's own working: keys, readings, letters, grids and looks", () => {
  assert.deepEqual(keyOf(gallery[2]!).slice(0, 4), [
    { value: "A", code: "11" },
    { value: "B", code: "12" },
    { value: "C", code: "13" },
    { value: "D", code: "21" },
  ]);
  assert.equal(keyOf(gallery[13]!).length, 25);
  assert.deepEqual(keyOf(gallery[7]!), [], "a table by letters has no codes of values");
  assert.deepEqual(keyOf(gallery[9]!), []);
  assert.equal(joinOf(gallery[0]!.table!), "");
  assert.equal(joinOf(gallery[1]!.table!), " ");
  assert.ok(fits("-?", "-."));
  assert.ok(!fits("-?", "-"));
  assert.ok(!fits("--", "-."));
  assert.equal(parsesOf(gallery[11]!, keyOf(gallery[11]!)), 8);
  assert.equal(parsesOf(gallery[18]!, keyOf(gallery[18]!)), 13);
  assert.equal(readingsOf(gallery[11]!, keyOf(gallery[11]!)).length, 8);
  assert.equal(parsesOf(gallery[5]!, keyOf(gallery[5]!)), 2);
  assert.deepEqual(readingsOf(gallery[5]!, keyOf(gallery[5]!)), ["528", "538"]);
  assert.deepEqual(readingsOf(gallery[1]!, keyOf(gallery[1]!)), ["SUN CAT"]);
  const seat = lettersOf(gallery[7]!);
  assert.equal(seat.length, 1);
  assert.deepEqual(
    [...seat[0]!].sort((a, b) => a[0].localeCompare(b[0])),
    [
      ["a", "A"],
      ["e", "E"],
      ["s", "S"],
      ["t", "T"],
    ],
  );
  assert.equal(spell(["seat", "tea"], seat[0]!), "SEAT TEA");
  assert.equal(spell("sex", seat[0]!), undefined);
  assert.equal(lettersOf(gallery[17]!).length, 1, "only one pairing of the four words agrees");
  assert.equal(lettersOf(gallery[12]!).length, 1);
  assert.deepEqual(cellsOf({ rows: 2, columns: 3, write: "rows", read: "columns" }, "columns"), [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
    [0, 2],
    [1, 2],
  ]);
  const g = gallery[9]!.grid!;
  assert.equal(transpose(g, "LUNCHATSIX", "rows", "columns"), "LAUTNSCIHX");
  assert.equal(transpose(g, "LAUTNSCIHX", "columns", "rows"), "LUNCHATSIX");
  assert.deepEqual(encodeBy(gallery[0]!.table!, "TEA"), ["-", ".", ".-"]);
  assert.deepEqual(encodeBy(gallery[1]!.table!, "DOG BUS"), ["byr", "rrb"]);
  assert.equal(encodeBy(gallery[0]!.table!, "TEN Z"), undefined);
  assert.deepEqual(looksOf(gallery[5]!, ["?>", "^"]), ["?+right", "up"]);
  assert.deepEqual(looksOf(gallery[1]!, ["rb"]), ["red circle+blue circle"]);
  assert.deepEqual(looksOf(gallery[6]!, ["10"]), ["digit 1+digit 0"]);
  assert.equal(codeWords(gallery[6]!, "101"), "101");
  assert.equal(codeWords(gallery[22]!, "1?0"), "1, smudge, 0");
  assert.equal(codeWords(gallery[4]!, "st"), "short bar, tall bar");
  assert.ok(isLook({ shape: "circle", color: "red" }));
  assert.ok(!isLook({ shape: "circle", color: "red", size: 2 }));
  assert.ok(!isLook(["dot"]));
  assert.ok(!isLook(null));
  assert.equal(lookWord({ shape: "star", color: "yellow" }, "y"), "yellow star");
  assert.equal(lookWord("digit", "7"), "7");
  assert.equal(lookKey("digit", "7"), "digit 7");
  assert.equal(lookKey(undefined, "?"), "?");
  // Two symbols that draw the same glyph read as the same code.
  const twin = scene({ glyphs: { a: "dot", b: "dash" }, strip: ["ab"] });
  assert.deepEqual(looksOf(twin as unknown as CodesScene, ["ab"]), looksOf(gallery[0]!, [".-"]));
});

test("each limit refuses with its path", () => {
  const table = (entries: unknown, more: Obj = {}) =>
    scene({ glyphs: dots, table: entries, ...more });
  const square = (sq: unknown) => scene({ glyphs: dots, square: sq });
  const grid = (g: unknown, more: Obj = {}) => scene({ grid: g, ...more });
  const g23 = { rows: 2, columns: 3, write: "rows", read: "columns" };
  const cases: [Obj, string][] = [
    [scene({ glyphs: dots, table: morse, size: 3 }), "scene.size: not a member of this kind"],
    [scene({ glyphs: dots }), "table: give a table, a square, a grid or a strip"],
    [
      scene({ glyphs: dots, table: morse, square: { rows: ".-", columns: ".-", letters: [] } }),
      "square: a scene has one key, and table is one",
    ],
    [scene({ glyphs: dots, strip: ["."], by: "letter" }), "by: only a table has by"],
    [scene({ glyphs: dots, strip: ["."], shuffled: true }), "shuffled: only a table has shuffled"],
    [scene({ glyphs: 3, strip: ["."] }), "glyphs: must name each symbol's look"],
    [scene({ glyphs: { ".": "dot" }, strip: ["."] }), "glyphs: must name from 2 to 8 symbols"],
    [
      scene({ glyphs: { ab: "dot", "-": "dash" }, strip: ["-"] }),
      'glyphs.ab: a symbol is one character, not a space or "?"',
    ],
    [
      scene({ glyphs: { "?": "dot", "-": "dash" }, strip: ["-"] }),
      'glyphs.?: a symbol is one character, not a space or "?"',
    ],
    [
      scene({ glyphs: { x: "star", "-": "dash" }, strip: ["-"] }),
      "glyphs.x: must be one of dot, dash, up, down, left, right, short, tall, small, big, digit, or a shape and a colour",
    ],
    [
      scene({ glyphs: { x: "digit", "1": "digit" }, strip: ["1"] }),
      "glyphs.x: a digit's symbol is the digit itself",
    ],
    [
      scene({ glyphs: { ".": "dot", "-": "dot" }, strip: ["."] }),
      "glyphs.-: looks the same as glyphs..",
    ],
    [table(morse, { by: "word" }), "by: must be one of code, letter"],
    [table(morse, { by: "letter", shuffled: 1 }), "shuffled: must be true or false"],
    [
      table(morse, { shuffled: true }),
      'shuffled: only a table by "letter" has its meanings shuffled',
    ],
    [table([]), "table: must hold at least 1"],
    [
      table(Array.from({ length: 27 }, (_, i) => ({ value: `V${i}`, code: "." }))),
      "table: must hold at most 26",
    ],
    [
      table([{ value: "AB", code: ".-" }], { by: "letter", shuffled: true }),
      "table: must hold at least 2",
    ],
    [table([3]), 'table[0]: must be an entry, as {"value": "A", "code": ".-"}'],
    [table([{ value: "A", code: ".", size: 1 }]), "table[0].size: not a member of an entry"],
    [table([{ value: 3, code: "." }]), "table[0].value: must be a text"],
    [table([{ value: "ABCDEFGHI", code: "." }]), "table[0].value: at most 8 characters"],
    [table([{ value: "A B", code: "." }]), "table[0].value: must be letters or digits only"],
    [
      table([{ value: "sea", code: "..." }], { by: "letter" }),
      "table[0].value: must be capital letters only",
    ],
    [
      table([{ value: "A", code: "" }]),
      'table[0].code: must be a code, the glyphs\' symbols in a row, as ".-"',
    ],
    [table([{ value: "A", code: "......." }]), "table[0].code: at most 6 glyphs"],
    [table([{ value: "A", code: ".x" }]), 'table[0].code: "x" is not a symbol of glyphs: . -'],
    [table([{ value: "A", code: ".?" }]), 'table[0].code: "?" is not a symbol of glyphs: . -'],
    [
      table([
        { value: "A", code: "." },
        { value: "A", code: "-" },
      ]),
      "table[1].value: A is the value of table[0] too",
    ],
    [
      table([
        { value: "A", code: "." },
        { value: "B", code: "." },
      ]),
      "table[1].code: is the code of table[0] too",
    ],
    [
      table([{ value: "SEA", code: ".-" }], { by: "letter" }),
      "table[0].code: must have a glyph for each letter of SEA",
    ],
    [
      table(
        [
          { value: "AT", code: ".-" },
          { value: "TO", code: "-." },
        ],
        { by: "letter" },
      ),
      "table: a glyph stands for two letters, or a letter for two glyphs; each glyph is one letter",
    ],
    [
      table(
        [
          { value: "AT", code: ".-" },
          { value: "TA", code: "-." },
        ],
        { by: "letter", shuffled: true },
      ),
      "table: its meanings in alphabetical order are its own order; list the words in another",
    ],
    [
      square(3),
      'square: must be a square, as {"rows": "12", "columns": "12", "letters": ["AB", "CD"]}',
    ],
    [
      square({ rows: ".-", columns: ".-", letters: ["AB", "CD"], size: 2 }),
      "square.size: not a member of a square",
    ],
    [square({ rows: "", columns: ".-", letters: [] }), "square.rows: must be a code"],
    [square({ rows: ".", columns: ".-", letters: ["AB"] }), "square.rows: must mark at least 2"],
    [
      square({ rows: "..", columns: ".-", letters: ["AB", "CD"] }),
      "square.rows: a mark stands twice",
    ],
    [
      square({ rows: ".-", columns: ".x", letters: ["AB", "CD"] }),
      'square.columns: "x" is not a symbol',
    ],
    [
      square({ rows: ".-", columns: ".-", letters: ["AB"] }),
      "square.letters: must hold at least 2",
    ],
    [
      square({ rows: ".-", columns: ".-", letters: ["ABC", "DE"] }),
      'square.letters[0]: must be 2 letters, "." for an empty cell',
    ],
    [
      square({ rows: ".-", columns: ".-", letters: ["A!", "DE"] }),
      'square.letters[0]: "!" is not a letter',
    ],
    [
      square({ rows: ".-", columns: ".-", letters: ["AB", "CA"] }),
      "square.letters[1]: A stands twice",
    ],
    [
      grid(3),
      'grid: must be a grid, as {"rows": 3, "columns": 4, "write": "rows", "read": "columns"}',
    ],
    [grid({ ...g23, size: 2 }), "grid.size: not a member of a grid"],
    [grid({ ...g23, rows: 7 }), "grid.rows: must be from 2 to 6"],
    [grid({ ...g23, columns: 1 }), "grid.columns: must be from 2 to 6"],
    [
      grid({ ...g23, rows: 5, columns: 5 }),
      "grid: at most 24 cells, so that its message fits one strip",
    ],
    [grid({ ...g23, write: "spiral" }), "grid.write: must be one of rows, columns"],
    [grid({ ...g23, read: "rows" }), "grid.read: must differ from grid.write, or nothing moves"],
    [grid(g23, { glyphs: dots }), "glyphs: a grid's message is letters, not glyphs"],
    [grid(g23, { strip: ["ABCDEF"] }), "strip: a grid's message is a string of capital letters"],
    [grid(g23, { strip: "ABC" }), "strip: must have 6 letters, one for each cell of the grid"],
    [
      scene({ glyphs: dots, strip: ".x" }),
      'strip: "x" is not a symbol of glyphs: . -, or ? for a smudge',
    ],
    [scene({ glyphs: dots, strip: ".".repeat(25) }), "strip: at most 24 glyphs"],
    [scene({ glyphs: dots, strip: [] }), "strip: must hold at least 1"],
    [
      scene({ glyphs: dots, strip: Array.from({ length: 13 }, () => ".") }),
      "strip: must hold at most 12",
    ],
    [scene({ glyphs: dots, strip: [".", "-------"] }), "strip[1]: at most 6 glyphs"],
    [
      scene({ glyphs: dots, strip: Array.from({ length: 12 }, () => "-.-.-.") }),
      "strip: would be 1904 px wide, more than 616; make it shorter",
    ],
    [
      table(
        [
          { value: "A", code: "." },
          { value: "B", code: ".." },
        ],
        { strip: ".".repeat(24) },
      ),
      "strip: reads in 75025 ways, more than 5000 to list; make it shorter or show its gaps",
    ],
  ];
  for (const [s, problem] of cases) {
    const found = checked(s);
    assert.ok(
      found.some((p) => p.startsWith(problem)),
      `expected "${problem}", got ${JSON.stringify(found)}`,
    );
  }
});

test("the words give the key, every code glyph by glyph and the message, and never what it says", () => {
  assert.equal(
    codes.describe(gallery[0] as unknown as Obj),
    "A code table of 5 entries, each a value and its code: A is dot, dash; E is dot; N is dash, dot; S is dot, dot, dot; T is dash. A message of 3 codes, with gaps between them: dash, dot; dot; dash.",
  );
  assert.equal(
    codes.describe(gallery[4] as unknown as Obj),
    "A code table of 4 entries, each a value and its code: E is short bar, short bar; N is short bar, tall bar; O is tall bar, short bar; T is tall bar, tall bar.",
  );
  assert.equal(
    codes.describe(gallery[2] as unknown as Obj),
    "A code square of 3 rows and 3 columns. The rows are marked 1, 2 and 3 from the top, and the columns 1, 2 and 3 from the left; row 1 holds A, B and C; row 2 holds D, E and F; row 3 holds G, H and I. A letter's code is its row's mark, then its column's mark. A message of 3 codes, with gaps between them: 12; 22; 21.",
  );
  assert.match(
    codes.describe(
      scene({ glyphs: dots, square: { rows: ".-", columns: ".-", letters: ["A.", "BC"] } }),
    ),
    /row dot holds A and an empty cell; row dash holds B and C\./,
  );
  assert.equal(
    codes.describe(gallery[7] as unknown as Obj),
    "A table of 2 words in a code where each glyph stands for one letter: SEA is red circle, blue square, green triangle; TEA is yellow star, blue square, green triangle. A message of 1 code: red circle, blue square, green triangle, yellow star.",
  );
  assert.equal(
    codes.describe(gallery[12] as unknown as Obj),
    "3 words in a secret script, numbered 1 to 3, each glyph standing for one letter: word 1 is green triangle, yellow star, yellow star, green triangle; word 2 is blue circle, yellow star, yellow star; word 3 is blue circle, yellow star, yellow star, green triangle. Their meanings, in alphabetical order and not in the order of the words: MOO, MOON and NOON. A message of 2 codes, with gaps between them: green triangle, yellow star; blue circle, yellow star, yellow star, green triangle.",
  );
  assert.equal(
    codes.describe(gallery[9] as unknown as Obj),
    "A grid of 2 rows and 5 columns: a message is written into it row by row, each from left to right, the top row first, and read out column by column, each from top to bottom, the left column first, as the numbered arrows show. The message read out, 10 letters: LAUTNSCIHX.",
  );
  assert.match(
    codes.describe(scene({ grid: { rows: 2, columns: 2, write: "columns", read: "rows" } })),
    /written into it column by column, each from top to bottom, the left column first, and read out row by row/,
  );
  assert.equal(
    codes.describe(gallery[15] as unknown as Obj),
    "A code table of 4 entries, each a value and its code: A is 0; B is 10; D is 110; E is 111. A message of 9 glyphs in a row, with no gaps between the codes: 101110110.",
  );
  assert.equal(
    codes.describe(gallery[20] as unknown as Obj),
    "A code table of 5 entries, each a value and its code: A is dot, dash; E is dot; M is dash, dash; N is dash, dot; T is dash. A message of 5 glyphs in a row, with no gaps between the codes: dash, dot, smudge, dash, dot. A smudge is a glyph that cannot be read.",
  );
  assert.equal(
    codes.describe(scene({ glyphs: dots, strip: [".-", "-"] })),
    "A message of 2 codes, with gaps between them: dot, dash; dash.",
  );
  const said: [number, string][] = [
    [0, "NET"],
    [1, "SUN CAT"],
    [2, "BED"],
    [3, "548"],
    [6, "FACE"],
    [7, "SEAT"],
    [8, "HELP"],
    [9, "LUNCHATSIX"],
    [10, "HOT"],
    [12, "NO MOON"],
    [13, "HELLO"],
    [15, "BEAD"],
    [17, "BLOT"],
    [19, "THETREASUREISUNDERUS"],
    [21, "MOON SKY SUN STAR"],
    [22, "2017"],
  ];
  for (const [i, message] of said)
    assert.ok(!codes.describe(gallery[i] as unknown as Obj).includes(message), `example ${i}`);
});

test("every example passes, keeps to its width and draws the same bytes twice", () => {
  const scenes = gallery as unknown as Obj[];
  const grades = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/grades/codes.json"), "utf8"),
  ) as { grade: number; why: string; skills?: string[] }[];
  assert.ok(scenes.length >= 20);
  assert.equal(grades.length, scenes.length);
  const least = { 3: 3, 4: 8, 5: 6, 6: 6 } as Record<number, number>;
  for (const [g, most] of Object.entries(least))
    assert.ok(grades.filter((x) => x.grade === Number(g)).length >= most, `grade ${g}`);
  for (const [i, s] of scenes.entries()) {
    const a = drawn(s);
    assert.ok(a.width <= 640, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, drawn(structuredClone(s)).svg, `example ${i}`);
    for (const m of a.svg.matchAll(/font-size="([\d.]+)"/g))
      assert.ok(Number(m[1]) >= 14, `example ${i}: text of ${m[1]} px`);
    assert.ok(grades[i]!.why.split(" ").length <= 12, `example ${i}`);
    assert.equal(parts(a.svg, "glyph"), glyphCount(s as unknown as CodesScene), `example ${i}`);
  }
});

const ru = new Tongue("ru");

test("the words of codes in Russian name every glyph and the message, as the English do", () => {
  assert.equal(
    codes.describe(
      scene({
        glyphs: { ".": "dot", "-": "dash", s: "small", b: "big" },
        table: [
          { value: "A", code: ".-" },
          { value: "E", code: "." },
          { value: "T", code: "sb" },
        ],
        strip: [".-", "?", "sb"],
      }),
      ru,
    ),
    "Кодовая таблица из 3 строк, в каждой значение и его код: A — точка, тире; E — точка; T — маленький кружок, большой кружок. Сообщение из 3 кодов, с промежутками между ними: точка, тире; клякса; маленький кружок, большой кружок. Клякса — знак, который нельзя прочитать.",
  );
  assert.equal(
    codes.describe(gallery[15] as unknown as Obj, ru),
    "Кодовая таблица из 4 строк, в каждой значение и его код: A — 0; B — 10; D — 110; E — 111. Сообщение из 9 знаков подряд, без промежутков между кодами: 101110110.",
  );
  assert.equal(
    codes.describe(
      scene({
        glyphs: { u: "up", d: "down", "1": "digit" },
        table: [
          { value: "A", code: "u1" },
          { value: "B", code: "d" },
        ],
        strip: "u1d?",
      }),
      ru,
    ),
    "Кодовая таблица из 2 строк, в каждой значение и его код: A — стрелка вверх, 1; B — стрелка вниз. Сообщение из 4 знаков подряд, без промежутков между кодами: стрелка вверх, 1, стрелка вниз, клякса. Клякса — знак, который нельзя прочитать.",
  );
  assert.equal(
    codes.describe(
      scene({
        glyphs: { u: "up", d: "down", l: "left", r: "right" },
        square: { rows: "ud", columns: "lr", letters: ["AB", "C."] },
        strip: ["ul"],
      }),
      ru,
    ),
    "Кодовый квадрат из 2 рядов и 2 столбцов. Ряды отмечены сверху вниз: «стрелка вверх» и «стрелка вниз», а столбцы слева направо: «стрелка влево» и «стрелка вправо»; ряд «стрелка вверх»: A и B; ряд «стрелка вниз»: C и пустая клетка. Код буквы — знак её ряда, а за ним знак её столбца. Сообщение из 1 кода: стрелка вверх, стрелка влево.",
  );
  assert.match(
    codes.describe(gallery[2] as unknown as Obj, ru),
    /^Кодовый квадрат из 3 рядов и 3 столбцов\. Ряды отмечены сверху вниз: 1, 2 и 3, а столбцы слева направо: 1, 2 и 3; ряд 1: A, B и C;/,
  );
  assert.equal(
    codes.describe(gallery[7] as unknown as Obj, ru),
    "Таблица из 2 слов, записанных кодом, где каждый знак означает одну букву: SEA — красный круг, синий квадрат, зелёный треугольник; TEA — жёлтая звезда, синий квадрат, зелёный треугольник. Сообщение из 1 кода: красный круг, синий квадрат, зелёный треугольник, жёлтая звезда.",
  );
  assert.equal(
    codes.describe(
      scene({
        glyphs: { s: "short", t: "tall", x: { shape: "star", color: "red" } },
        table: [
          { value: "CAT", code: "stx" },
          { value: "ACT", code: "tsx" },
        ],
        by: "letter",
        shuffled: true,
      }),
      ru,
    ),
    "2 слова тайным письмом, с номерами от 1 до 2; каждый знак означает одну букву: слово 1 — низкая палочка, высокая палочка, красная звезда; слово 2 — высокая палочка, низкая палочка, красная звезда. Их значения, по алфавиту, а не в порядке слов: ACT и CAT.",
  );
  assert.equal(
    codes.describe(gallery[9] as unknown as Obj, ru),
    "Таблица из 2 рядов и 5 столбцов: сообщение записывают в неё по рядам, каждый ряд слева направо, начиная с верхнего, а читают по столбцам, каждый столбец сверху вниз, начиная с левого, как показывают пронумерованные стрелки. Прочитанное сообщение, 10 букв: LAUTNSCIHX.",
  );
  assert.equal(
    codes.describe(scene({ grid: { rows: 3, columns: 2, write: "columns", read: "rows" } }), ru),
    "Таблица из 3 рядов и 2 столбцов: сообщение записывают в неё по столбцам, каждый столбец сверху вниз, начиная с левого, а читают по рядам, каждый ряд слева направо, начиная с верхнего, как показывают пронумерованные стрелки.",
  );
});

test("every example of codes has its words in Russian, but the letters and words of its code", () => {
  for (const [i, s] of gallery.entries()) {
    const code = [
      ...(s.table ?? []).map((e) => e.value),
      ...(s.square?.letters ?? []),
      ...(s.grid ? [s.strip as string] : []),
    ].join(" ");
    const ru = render(s, noto, { lang: "ru" });
    assert.deepEqual(latin(ru.alt, latin(code)), [], `example ${i}`);
    assert.deepEqual(latin(drawnWords(ru.svg).join(" "), latin(code)), [], `example ${i}`);
  }
  const grid = render(gallery[9], noto, { lang: "ru" }).svg;
  assert.match(grid, />пишем<\/text>/);
  assert.match(grid, />читаем<\/text>/);
  assert.equal(render(gallery[9], noto).svg.includes(">write in</text>"), true);
});
