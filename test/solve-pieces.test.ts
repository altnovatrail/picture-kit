import assert from "node:assert/strict";
import { test } from "node:test";
import type { PiecesScene } from "../src/kinds/pieces.ts";
import type { TangramScene } from "../src/kinds/tangram.ts";
import type { TilesScene } from "../src/kinds/tiles.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { piecesSolver } from "../src/solve/pieces.ts";
import { examples, pictures, turns } from "./uses.ts";

const pieces = examples("pieces") as PiecesScene[];
const tangrams = examples("tangram") as TangramScene[];
const tiles = examples("tiles") as TilesScene[];
/** choices, when given, are the task's picture options, A first. */
const ask = (scene: unknown, question: unknown, choices?: unknown[]) =>
  prove("pieces", scene, question, undefined, choices && pictures(choices));
const answer = (scene: unknown, question: unknown, choices?: unknown[]) => {
  const proof = ask(scene, question, choices);
  return proof.proved ? proof.answer : proof.why;
};
const refused = (scene: unknown, question: unknown, choices?: unknown[], givens?: unknown) => {
  try {
    prove("pieces", scene, question, givens, choices && pictures(choices));
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const texts = (...ts: string[]) => ts.map((text) => ({ text }));
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
type Cells = ([number, number] | [number, number, string])[];
const piece = (cells: Cells, label?: string, color = "red") => ({
  cells,
  color,
  ...(label ? { label } : {}),
});
const option = (cells: Cells) => ({ kind: "pieces", pieces: [piece(cells, undefined, "blue")] });
const floor = (columns: number, empty: number[], count: number) => ({
  kind: "tiles",
  shape: "square",
  layout: "grid",
  columns,
  tiles: Array.from({ length: count }, (_, i) =>
    empty.includes(i) ? { empty: true } : { fill: "gray" },
  ),
});

// The examples of the topic of pieces, built as its words say.
const tree = {
  kind: "tangram",
  name: "tree",
  pieces: [
    { piece: "large triangle", at: [0, 0], turn: 270, color: "green" },
    { piece: "large triangle", at: [2, 0], missing: true },
    { piece: "square", at: [1.5, 2], color: "brown" },
  ],
  apart: [
    { piece: "medium triangle", label: "A" },
    { piece: "small triangle", label: "B" },
    { piece: "square", label: "C" },
    { piece: "large triangle", label: "D" },
    { piece: "parallelogram", label: "E" },
  ],
};
const domino = {
  kind: "pieces",
  pieces: [
    piece([
      [0, 0],
      [0, 1],
    ]),
  ],
  board: { rows: 2, cols: 4 },
};
const hole = floor(4, [5, 9, 10], 12);
const holeOptions = [
  option([
    [0, 0],
    [0, 1],
    [0, 2],
  ]),
  option([
    [0, 0],
    [0, 1],
    [1, 1],
  ]),
  option([
    [0, 0],
    [0, 1],
    [1, 0],
    [1, 1],
  ]),
  option([
    [0, 0],
    [0, 1],
  ]),
  option([
    [0, 0],
    [1, 0],
    [2, 0],
    [2, 1],
  ]),
];
const ells = {
  kind: "pieces",
  pieces: [
    piece(
      [
        [0, 0],
        [1, 0],
        [2, 0],
        [2, 1],
      ],
      "A",
    ),
    piece(
      [
        [0, 0],
        [0, 1],
        [1, 1],
        [2, 1],
      ],
      "B",
    ),
    piece(
      [
        [0, 0],
        [1, 0],
        [2, 0],
        [3, 0],
        [3, 1],
      ],
      "C",
    ),
    piece(
      [
        [0, 0],
        [0, 1],
        [0, 2],
        [1, 0],
      ],
      "D",
      "blue",
    ),
    piece(
      [
        [0, 2],
        [1, 0],
        [1, 1],
        [1, 2],
      ],
      "E",
    ),
  ],
};
const stairs = {
  kind: "pieces",
  pieces: [
    piece(
      [
        [0, 0],
        [1, 0],
        [1, 1],
      ],
      "A",
    ),
    piece(
      [
        [0, 0],
        [0, 1],
        [0, 2],
      ],
      "B",
      "blue",
    ),
    piece(
      [
        [0, 0],
        [0, 1],
        [1, 0],
        [1, 1],
      ],
      "C",
      "green",
    ),
    piece(
      [
        [0, 0],
        [0, 1],
      ],
      "D",
      "yellow",
    ),
    piece(
      [
        [0, 1],
        [0, 2],
        [1, 0],
        [1, 1],
      ],
      "E",
      "purple",
    ),
  ],
  board: {
    cells: [
      [0, 0],
      [1, 0],
      [1, 1],
      [2, 0],
      [2, 1],
      [2, 2],
    ],
    label: "stairs",
  },
};

test("the topic's examples of pieces prove their keys under every order of the options", () => {
  const tasks = [
    {
      scene: tree,
      question: { ask: "fills-gap" },
      options: texts("A", "B", "C", "D", "E"),
      key: 3,
    },
    { scene: domino, question: { ask: "how-many-cover" }, options: numbers(2, 3, 4, 6, 8), key: 2 },
    {
      scene: hole,
      question: { ask: "fills-gap" },
      ...pictures(holeOptions),
      key: 1,
    },
    {
      scene: ells,
      question: { ask: "odd-one-out", anyColor: true },
      options: texts("A", "B", "C", "D", "E"),
      key: 2,
    },
    {
      scene: stairs,
      question: { ask: "which-pair" },
      options: texts("A and B", "C and D", "D and E", "A and D", "B and C"),
      key: 0,
    },
  ];
  for (const task of tasks)
    for (const turned of turns({ solver: "pieces", ...task }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(task.question));
});

test("fills-gap in a tangram: the same piece, turned any way, the parallelogram not flipped", () => {
  assert.deepEqual(ask(tangrams[0], { ask: "fills-gap" }), {
    proved: true,
    answer: { text: "A" },
    reads: ["pieces[0]", "pieces[1]", "pieces[2]", "apart[0]", "apart[1]", "apart[2]"],
  });
  assert.deepEqual(answer(tangrams[2], { ask: "fills-gap" }), { text: "B" });
  assert.deepEqual(answer(tangrams[12], { ask: "fills-gap" }), { text: "B" });
  const sail = {
    kind: "tangram",
    pieces: [
      { piece: "parallelogram", at: [0, 0], missing: true },
      { piece: "square", at: [2, 0] },
    ],
    apart: [
      { piece: "parallelogram", flip: true, label: "A" },
      { piece: "square", label: "B" },
    ],
  };
  assert.match(String(answer(sail, { ask: "fills-gap" })), /no option fills the gap exactly/);
  assert.deepEqual(answer(sail, { ask: "fills-gap", flip: true }), { text: "A" });
  const twins = {
    ...sail,
    apart: [
      { piece: "parallelogram", turn: 180, label: "A" },
      { piece: "parallelogram", turn: 90, label: "B" },
    ],
  };
  const both = ask(twins, { ask: "fills-gap" });
  assert.equal(both.proved, false);
  assert.deepEqual(!both.proved && both.candidates, []);
  assert.match(!both.proved ? both.why : "", /A and B all fill the gap exactly/);
});

test("fills-gap on a floor: the option whose squares, turned, are the empty places", () => {
  assert.deepEqual(ask(hole, { ask: "fills-gap" }, holeOptions), {
    proved: true,
    answer: { letter: "B" },
    reads: hole.tiles.map((_, i) => `tiles[${i}]`),
  });
  const chequered = tiles[12]!; // an L of three empty places in a floor of white and grey
  assert.deepEqual(answer(chequered, { ask: "fills-gap" }, holeOptions), { letter: "B" });
  // An S of four is its own mirror image turned only once it may be flipped.
  const s = floor(3, [1, 2, 3, 4], 9);
  const z = [
    option([
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 2],
    ]),
    option([
      [0, 0],
      [0, 1],
    ]),
  ];
  assert.match(String(answer(s, { ask: "fills-gap" }, z)), /no option fills/);
  assert.deepEqual(answer(s, { ask: "fills-gap", flip: true }, z), { letter: "A" });
});

test("how-many-cover lays copies of the piece, turned, whole and half squares alike", () => {
  assert.deepEqual(ask(domino, { ask: "how-many-cover" }), {
    proved: true,
    answer: { number: 4 },
    reads: ["pieces[0]", "board"],
  });
  const halves = { ...pieces[8]!, pieces: [pieces[8]!.pieces[0]!] }; // four half squares
  assert.deepEqual(answer(halves, { ask: "how-many-cover" }), { number: 4 });
  const ell = {
    kind: "pieces",
    pieces: [
      piece([
        [0, 0],
        [1, 0],
        [1, 1],
      ]),
    ],
    board: { rows: 2, cols: 3 },
  };
  assert.deepEqual(answer(ell, { ask: "how-many-cover" }), { number: 2 });
  // The board's squares divide by the piece's, and still it cannot be covered.
  const tee = {
    kind: "pieces",
    pieces: [
      piece([
        [0, 0],
        [0, 1],
        [0, 2],
        [1, 1],
      ]),
    ],
    board: { rows: 2, cols: 4 },
  };
  const none = ask(tee, { ask: "how-many-cover" });
  assert.equal(none.proved, false);
  assert.match(!none.proved ? none.why : "", /cannot cover the board/);
  assert.match(
    String(answer({ ...domino, board: { rows: 3, cols: 3 } }, { ask: "how-many-cover" })),
    /cannot cover/,
  );
});

test("which-pair tries every two pieces on the board", () => {
  assert.deepEqual(ask(stairs, { ask: "which-pair" }), {
    proved: true,
    answer: { text: "A and B" },
    reads: ["pieces[0]", "pieces[1]", "pieces[2]", "pieces[3]", "pieces[4]", "board"],
  });
  assert.deepEqual(answer(pieces[6], { ask: "which-pair" }), { text: "1 and 2" });
  assert.match(String(answer(pieces[0], { ask: "which-pair" })), /no two pieces cover the board/);
  const two = {
    kind: "pieces",
    pieces: [
      piece(
        [
          [0, 0],
          [0, 1],
        ],
        "A",
      ),
      piece(
        [
          [0, 0],
          [1, 0],
        ],
        "B",
      ),
      piece(
        [
          [0, 0],
          [0, 1],
        ],
        "C",
      ),
    ],
    board: { rows: 2, cols: 2 },
  };
  assert.match(String(answer(two, { ask: "which-pair" })), /A and B; A and C; B and C each cover/);
});

test("odd-one-out finds the one shape apart, a piece turned is the same piece", () => {
  assert.deepEqual(ask(ells, { ask: "odd-one-out", anyColor: true }), {
    proved: true,
    answer: { text: "C" },
    reads: ["pieces[0]", "pieces[1]", "pieces[2]", "pieces[3]", "pieces[4]"],
  });
  assert.match(
    String(answer(pieces[2], { ask: "odd-one-out", anyColor: true })),
    /the pieces have 5 shapes \(A; B; C; D; E\); no one piece alone differs/,
  );
  // A mirror image is another piece, unless pieces may be flipped.
  const mirror = {
    kind: "pieces",
    pieces: [
      piece(
        [
          [0, 0],
          [1, 0],
          [2, 0],
          [2, 1],
        ],
        "A",
      ),
      piece(
        [
          [0, 1],
          [1, 1],
          [2, 1],
          [2, 0],
        ],
        "B",
      ),
      piece(
        [
          [0, 0],
          [0, 1],
          [0, 2],
          [1, 0],
        ],
        "C",
      ),
    ],
  };
  assert.deepEqual(answer(mirror, { ask: "odd-one-out" }), { text: "B" });
  assert.match(
    String(answer(mirror, { ask: "odd-one-out", flip: true })),
    /every piece has the same shape/,
  );
  const pairs = {
    kind: "pieces",
    pieces: [
      piece(
        [
          [0, 0],
          [0, 1],
        ],
        "A",
      ),
      piece(
        [
          [0, 0],
          [1, 0],
        ],
        "B",
      ),
      piece([[0, 0]], "C"),
      piece([[0, 0]], "D"),
    ],
  };
  assert.match(
    String(answer(pairs, { ask: "odd-one-out" })),
    /2 shapes \(A B; C D\); no one piece alone differs/,
  );
});

test("a question the scene does not fit is refused with its path", () => {
  assert.deepEqual(refused(ells, { ask: "odd-one-out" }), [
    "pieces[3].color: is blue, not red; a piece of another colour stands out, unless the question says anyColor",
  ]);
  assert.deepEqual(refused(ells, { ask: "odd-one-out", flip: 1, anyColor: "yes" }), [
    "question.flip: must be true or false",
    "question.anyColor: must be true or false",
    "pieces[3].color: is blue, not red; a piece of another colour stands out, unless the question says anyColor",
  ]);
  assert.deepEqual(refused(ells, { ask: "fits" }), [
    "question.ask: must be one of fills-gap, how-many-cover, which-piece-covers, most-copies, fewest-hits, which-pair, left-over, odd-one-out",
  ]);
  assert.deepEqual(refused(ells, { ask: "how-many-cover", anyColor: true }, undefined, {}), [
    "question.anyColor: not a member of a question how-many-cover",
    "givens: how-many-cover takes none",
    "pieces: how-many-cover counts copies of one piece",
    "board: how-many-cover needs the board to cover",
  ]);
  const big = { ...domino, board: { rows: 6, cols: 7 } };
  assert.deepEqual(refused(big, { ask: "how-many-cover" }), [
    "board: how-many-cover lays copies on a board of at most 36 squares",
  ]);
  assert.deepEqual(refused(pieces[1], { ask: "which-pair" }), [
    "pieces[0].label: which-pair names a piece by its label",
  ]);
  assert.deepEqual(refused(pieces[2], { ask: "which-pair" }), [
    "board: which-pair needs the board the two pieces cover",
  ]);
  const one = { ...stairs, pieces: [stairs.pieces[0]!] };
  assert.deepEqual(refused(one, { ask: "which-pair" }), [
    "pieces: which-pair needs two pieces or more",
  ]);
  const same = { ...ells, pieces: ells.pieces.map((p) => ({ ...p, label: "A", color: "red" })) };
  assert.deepEqual(refused(same, { ask: "odd-one-out" }), [
    "pieces: odd-one-out names a piece by its label, and two pieces share one",
  ]);
  assert.deepEqual(refused(pieces[6], { ask: "odd-one-out", anyColor: true }), [
    "pieces: odd-one-out needs three pieces or more",
  ]);
  assert.deepEqual(refused(ells, { ask: "fills-gap" }), [
    "scene.kind: fills-gap reads a tangram figure or a floor of tiles",
  ]);
  assert.deepEqual(refused(tree, { ask: "which-pair" }), [
    "scene.kind: which-pair reads a scene of pieces",
  ]);
});

test("fills-gap refuses a figure with no one gap, and a floor it cannot read", () => {
  assert.deepEqual(refused(tangrams[3], { ask: "fills-gap" }, holeOptions.slice(0, 2)), [
    "choices: fills-gap on a tangram figure reads its pieces apart, labelled",
    "pieces: fills-gap needs exactly one missing piece, not 0",
    "apart: fills-gap needs two pieces apart or more",
  ]);
  const bare = { ...tree, apart: tree.apart.map(({ label: _, ...p }) => p) };
  assert.deepEqual(refused(bare, { ask: "fills-gap" }), [
    "apart[0].label: fills-gap names a piece by its label",
  ]);
  assert.deepEqual(refused(tiles[18], { ask: "fills-gap" }), [
    "tiles[0].parts: fills-gap reads a floor of plain tiles and its gap",
    "tiles[1].parts: fills-gap reads a floor of plain tiles and its gap",
    "tiles[2].parts: fills-gap reads a floor of plain tiles and its gap",
    "tiles[3].ask: fills-gap reads a floor of plain tiles and its gap",
    "tiles: fills-gap needs the gap, empty places of the floor",
    "choices: fills-gap answers by the letter of a picture option, and the task has none; give two or more",
  ]);
  const row = {
    kind: "tiles",
    shape: "hexagon",
    layout: "row",
    tiles: [{ fill: "gray" }, { empty: true }],
  };
  assert.deepEqual(
    refused(row, { ask: "fills-gap" }, [option([[0, 0]]), option([[0, 0]])], { also: 1 }),
    ["givens: fills-gap takes none", "scene: fills-gap reads a floor of square tiles in a grid"],
  );
  assert.deepEqual(
    refused(hole, { ask: "fills-gap" }, [
      { kind: "tangram", apart: [{ piece: "square" }] },
      { ...domino },
      { kind: "pieces", pieces: [piece([[0, 0]]), piece([[0, 0]])] },
    ]),
    [
      "choices[0]: must be a scene of pieces",
      "choices[1].board: an option is a piece with no board",
      "choices[2].pieces: an option is one piece",
    ],
  );
  assert.deepEqual(refused(undefined, { ask: "fills-gap" }, holeOptions), [
    "scene: fills-gap reads a scene of pieces, a tangram or a floor of tiles, and the task has none",
  ]);
  assert.deepEqual(
    refused(hole, { ask: "fills-gap" }, [option([[0, 0]]), { kind: "pieces", pieces: [] }]),
    ["choices[1].pieces: must hold at least 1"],
  );
});

test("the solver lists its questions and facts, and reads no missing scene", () => {
  assert.deepEqual(piecesSolver.questions, [
    "fills-gap",
    "how-many-cover",
    "which-piece-covers",
    "most-copies",
    "fewest-hits",
    "which-pair",
    "left-over",
    "odd-one-out",
  ]);
  assert.deepEqual(piecesSolver.kinds, ["pieces", "tangram", "tiles"]);
  assert.equal(piecesSolver.solve(undefined, { ask: "how-many-cover" }, {}).proved, false);
  assert.deepEqual(piecesSolver.facts(pieces[6]!), ["pieces[0]", "pieces[1]", "board"]);
  assert.deepEqual(piecesSolver.facts(tangrams[11]!), [
    "apart[0]",
    "apart[1]",
    "apart[2]",
    "apart[3]",
  ]);
  assert.deepEqual(piecesSolver.facts(tangrams[0]!).slice(0, 3), [
    "pieces[0]",
    "pieces[1]",
    "pieces[2]",
  ]);
  const ring = tiles.find((t) => t.centre)!;
  assert.deepEqual(piecesSolver.facts(ring).slice(-1), ["centre"]);
  assert.equal(piecesSolver.facts(tiles[12]!).length, 15);
});

/** rows reads a piece drawn as rows, "#" a square. */
const rows = (...lines: string[]): Cells =>
  lines.flatMap((line, r) => [...line].flatMap((x, c): Cells => (x === "#" ? [[r, c]] : [])));
const tooMany = {
  kind: "pieces",
  pieces: [
    piece(rows("#.", "#.", "##"), "A"),
    piece(rows(".#.", "###", "#.."), "B", "blue"),
    piece(rows("####", ".#.#"), "C", "green"),
    piece(rows("###", "##."), "D", "yellow"),
    piece(rows("#.", "##", ".#", ".#"), "E", "orange"),
  ],
  board: { rows: 4, cols: 5 },
};

test("left-over names the one piece the others do without", () => {
  const task = {
    solver: "pieces",
    scene: tooMany,
    options: texts("A", "B", "C", "D", "E"),
    key: 1,
  };
  for (const flip of [undefined, true])
    for (const turned of turns({ ...task, question: { ask: "left-over", ...(flip && { flip }) } }))
      assert.deepEqual(checkTask(turned), []);
  // The L that fits must be turned over: a piece more is left over only with flip.
  const mirror = {
    kind: "pieces",
    pieces: [
      piece(rows("#.", "#.", "##"), "A"),
      piece(rows(".#", ".#", "##"), "B"),
      piece(rows("#"), "C"),
    ],
    board: { cells: rows("#..", "###", "###", "..#") },
  };
  assert.equal(
    answer(mirror, { ask: "left-over" }),
    "no piece can be left over: the others never cover the board",
  );
  const alike = {
    ...tooMany,
    board: { rows: 1, cols: 3 },
    pieces: [piece(rows("##"), "A"), piece(rows("#"), "B"), piece(rows("#"), "C", "blue")],
  };
  assert.deepEqual(ask(alike, { ask: "left-over" }), {
    proved: false,
    candidates: texts("B", "C"),
    why: "B, C can each be left over",
    reads: ["pieces[0]", "pieces[1]", "pieces[2]", "board"],
  });
});

test("left-over agrees with laying the other pieces in every place, one after another", () => {
  type At = [number, number];
  const turn = (cells: At[]): At[] => cells.map(([r, c]) => [c, -r]);
  /** laid tries the pieces in their order, each turned every way, at every place of the board. */
  const laid = (bare: Set<string>, left: At[][]): boolean => {
    const [first, ...rest] = left;
    if (!first) return bare.size === 0;
    if (left.flat().length !== bare.size) return false;
    let cells = first;
    for (let k = 0; k < 4; k++) {
      for (let r = -5; r <= 8; r++)
        for (let c = -5; c <= 8; c++) {
          const at = cells.map(([y, x]) => `${y + r},${x + c}`);
          if (!at.every((key) => bare.has(key))) continue;
          if (laid(new Set([...bare].filter((key) => !at.includes(key))), rest)) return true;
        }
      cells = turn(cells);
    }
    return false;
  };
  const shapes = [
    rows("##"),
    rows("###"),
    rows("##", "#."),
    rows("##", ".#", ".#"),
    rows(".##", "##."),
    rows("####"),
  ] as At[][];
  const board = { rows: 3, cols: 3 };
  const whole = new Set(rows("###", "###", "###").map(([r, c]) => `${r},${c}`));
  const seen = new Set<number>();
  for (let a = 0; a < shapes.length; a++)
    for (let b = a; b < shapes.length; b++)
      for (let c = b; c < shapes.length; c++)
        for (let d = c; d < shapes.length; d++) {
          const four = [a, b, c, d].map((i) => shapes[i]!);
          const want = "ABCD"
            .split("")
            .filter((_, i) =>
              laid(
                whole,
                four.filter((_, j) => j !== i),
              ),
            )
            .map((text) => ({ text }));
          const scene = {
            kind: "pieces",
            pieces: four.map((cells, i) => piece(cells, "ABCD"[i])),
            board,
          };
          const proof = ask(scene, { ask: "left-over" });
          const got = proof.proved ? [proof.answer] : proof.candidates;
          assert.deepEqual(got, want, `${a} ${b} ${c} ${d}`);
          seen.add(want.length);
        }
  assert.ok(seen.has(0) && seen.has(1) && seen.has(2));
});

test("left-over is refused without its board, its labels or its three to six pieces", () => {
  const { board, ...bare } = tooMany;
  assert.deepEqual(refused(bare, { ask: "left-over" }), [
    "board: left-over needs the board the other pieces cover",
  ]);
  const [a, b, c] = tooMany.pieces;
  assert.deepEqual(refused({ ...tooMany, pieces: [a, b] }, { ask: "left-over" }), [
    "pieces: left-over reads three to six pieces, not 2",
  ]);
  const seven = "ABCDEFG".split("").map((label) => piece(rows("#"), label));
  assert.deepEqual(refused({ ...tooMany, pieces: seven }, { ask: "left-over" }), [
    "pieces: left-over reads three to six pieces, not 7",
  ]);
  assert.deepEqual(refused({ ...tooMany, pieces: [a, b, a] }, { ask: "left-over" }), [
    "pieces: left-over names a piece by its label, and two pieces share one",
  ]);
  assert.deepEqual(
    refused({ ...tooMany, pieces: [a, b, { ...c, label: undefined }] }, { ask: "left-over" }),
    ["pieces[2].label: left-over names a piece by its label"],
  );
  assert.deepEqual(refused({ ...tooMany, board: { rows: 4, cols: 10 } }, { ask: "left-over" }), [
    "board: left-over lays pieces on a board of at most 36 squares",
  ]);
  assert.deepEqual(refused(tree, { ask: "left-over", flip: 1 }, undefined, {}), [
    "givens: left-over takes none",
    "question.flip: must be true or false",
    "scene.kind: left-over reads a scene of pieces",
  ]);
  assert.ok(board);
});
