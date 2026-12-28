import assert from "node:assert/strict";
import { test } from "node:test";
import {
  attackedBy,
  boardOf,
  type ChessScene,
  chess,
  isMove,
  sayPieces,
} from "../src/kinds/chess.ts";
import {
  attacksOf,
  cellAt,
  cellName,
  indexOf,
  nameOf,
  shadeOf,
  stepsOf,
} from "../src/kinds/chess-parts.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { drawnWords, examples } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  chess.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = chess.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: cells, blocked cells, pieces, marks, dots and frames. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;

const board = (more: object): Obj => ({ kind: "chess", rows: 5, cols: 5, ...more });
const names = (s: ChessScene, cells: Iterable<number>) =>
  [...cells].map((i) => nameOf(boardOf(s), i)).sort((a, b) => a.localeCompare(b));

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  const scenes = examples("chess") as Obj[];
  assert.ok(scenes.length >= 16);
  for (const [i, scene] of scenes.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 650, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
  }
});

test("every cell, piece, mark and step of a path is drawn once, and no cell cut out", () => {
  const holes = paint(
    board({
      off: ["a5", "e5"],
      blocked: ["c3", "b2"],
      pieces: [
        { piece: "king", at: "a1", color: "white" },
        { piece: "queen", at: "e1" },
      ],
      marks: [
        { at: "c5", label: "B" },
        { at: "d4", label: "?" },
      ],
    }),
  ).svg;
  assert.equal(drawn(holes, "cell"), 25 - 2 - 2);
  assert.equal(drawn(holes, "blocked"), 2);
  assert.equal(drawn(holes, "piece"), 2);
  assert.equal(drawn(holes, "mark"), 2);
  for (const label of ["a", "e", "1", "5", "B", "?"])
    assert.ok(holes.includes(`>${label}</text>`), label);
  // A path: a ring where it starts and a dot at each cell after, the piece on its last.
  const path = paint((examples("chess") as Obj[])[18]!).svg;
  assert.equal(drawn(path, "visit"), 7);
  assert.equal(drawn(path, "piece"), 1);
  // The goal is a second board, its pieces drawn on it; the two side by side when they fit.
  const swap = paint((examples("chess") as Obj[])[13]!);
  assert.equal(drawn(swap.svg, "cell"), 18);
  assert.equal(drawn(swap.svg, "piece"), 8);
  assert.ok(swap.svg.includes(">Start</text>") && swap.svg.includes(">Goal</text>"));
  assert.ok(swap.width > swap.height);
  const wideGoal = paint({
    kind: "chess",
    rows: 3,
    cols: 8,
    pieces: [{ piece: "rook", at: "a1" }],
    goal: [{ piece: "rook", at: "h3" }],
  });
  assert.ok(wideGoal.width <= 640 && wideGoal.height > wideGoal.width / 2);
  // The attacked cells: a dot in each empty one, a frame round each piece attacked.
  const scene = (examples("chess") as Obj[])[8]! as unknown as ChessScene;
  const hit = attackedBy(boardOf(scene), "black");
  assert.ok(hit.size < attackedBy(boardOf(scene)).size);
  const marked = paint(scene as unknown as Obj).svg;
  assert.equal(drawn(marked, "attacked"), hit.size);
  // Two rooks on one column attack each other: each gets a frame, the empty cells a dot.
  const rooks = paint(
    board({
      attacked: true,
      pieces: [
        { piece: "rook", at: "a1" },
        { piece: "rook", at: "a5" },
      ],
    }),
  ).svg;
  assert.equal(drawn(rooks, "attacked"), 13);
  assert.equal(rooks.match(/<rect[^>]*class="attacked"/g)?.length, 2);
  // The biggest board keeps within the picture.
  const big = paint({ kind: "chess", rows: 10, cols: 10, shading: "stripes" });
  assert.ok(big.width <= 640 && big.height <= 560, `${big.width} by ${big.height}`);
});

test("a piece attacks along its lines up to the first piece, and never a blocked cell", () => {
  const s = (more: object) => board(more) as unknown as ChessScene;
  const at = (scene: ChessScene, name: string) => {
    const [c, r] = cellAt(name, scene.rows, scene.cols)!;
    return indexOf(boardOf(scene), c, r);
  };
  const queen = s({ pieces: [{ piece: "queen", at: "c3" }] });
  assert.equal(attacksOf(boardOf(queen), "queen", at(queen, "c3")).length, 16);
  // A rook stops at a blocked cell, which it does not attack, and at a piece, which it does.
  const rook = s({
    blocked: ["a3"],
    pieces: [
      { piece: "rook", at: "c3" },
      { piece: "knight", at: "c5" },
    ],
  });
  assert.deepEqual(names(rook, attacksOf(boardOf(rook), "rook", at(rook, "c3"))), [
    "b3",
    "c1",
    "c2",
    "c4",
    "c5",
    "d3",
    "e3",
  ]);
  // A knight jumps over a blocked cell, but lands neither on one nor off the board.
  const knight = s({
    off: ["d2"],
    blocked: ["b2", "c3"],
    pieces: [{ piece: "knight", at: "b1" }],
  });
  assert.deepEqual(names(knight, attacksOf(boardOf(knight), "knight", at(knight, "b1"))), ["a3"]);
  // A king steps once; a bishop goes along its diagonals past nothing.
  const two = s({
    pieces: [
      { piece: "king", at: "a1" },
      { piece: "bishop", at: "c3" },
    ],
  });
  const b = boardOf(two);
  assert.deepEqual(names(two, attacksOf(b, "king", at(two, "a1"))), ["a2", "b1", "b2"]);
  assert.deepEqual(names(two, attacksOf(b, "bishop", at(two, "c3"))), [
    "a1",
    "a5",
    "b2",
    "b4",
    "d2",
    "d4",
    "e1",
    "e5",
  ]);
  // A move goes to an empty cell only: the bishop does not move onto the king it attacks.
  assert.ok(!stepsOf(b, "bishop", at(two, "c3")).includes(at(two, "a1")));
  assert.ok(isMove(b, at(two, "c3"), at(two, "e5")));
  assert.ok(!isMove(b, at(two, "b2"), at(two, "c3")));
  assert.deepEqual(names(two, attackedBy(b)), [
    "a1",
    "a2",
    "a5",
    "b1",
    "b2",
    "b4",
    "d2",
    "d4",
    "e1",
    "e5",
  ]);
  // Cells are named as a chessboard names them, and shaded alike.
  assert.equal(cellName(10, 10), "j10");
  assert.deepEqual(cellAt("j10", 10, 10), [10, 10]);
  assert.equal(cellAt("f1", 5, 5), undefined);
  assert.equal(cellAt("a0", 5, 5), undefined);
  assert.equal(cellAt(3, 5, 5), undefined);
  assert.ok(shadeOf("chess", 1, 1) && !shadeOf("chess", 2, 1));
  assert.ok(shadeOf("stripes", 2, 1) && !shadeOf("stripes", 1, 2));
  assert.ok(!shadeOf("none", 1, 1));
});

test("the words say the board, every piece and what else it shows, never an answer", () => {
  const scenes = examples("chess") as Obj[];
  assert.equal(
    chess.describe(scenes[0]!),
    "A board of 5 rows and 5 columns, shaded like a chessboard: cell a1, in the bottom left corner, is grey, and grey and white cells take turns along every row and column. Its columns are lettered a to e from the left, and its rows numbered 1 to 5 from the bottom; a cell is named by its column and its row, as b3. On the board stands a black knight on c2. A knight jumps two cells along a row or a column and then one cell across, over anything in between. A piece attacks every cell it could move to were that cell empty; the colours of the pieces do not change what they attack.",
  );
  assert.equal(
    chess.describe(
      board({
        rows: 2,
        shading: "stripes",
        off: ["e2"],
        blocked: ["c1", "a2"],
        pieces: [
          { piece: "rook", at: "a1", color: "white" },
          { piece: "rook", at: "e1", color: "white" },
          { piece: "bishop", at: "b2" },
          { piece: "queen", at: "d2" },
        ],
        attacked: true,
      }),
    ),
    "A board of 2 rows and 5 columns, in stripes: row 1 is grey and the others white. Its columns are lettered a to e from the left, and its rows numbered 1 and 2 from the bottom; a cell is named by its column and its row, as b3. Cell e2 is cut out of the board. Cells a2 and c1 are blocked, hatched: no piece stands on a blocked cell, and only a knight jumps over one. On the board stand 2 white rooks on a1 and e1, a black bishop on b2, and a black queen on d2. A queen moves any number of cells along a row, a column or a diagonal. A rook moves any number of cells along a row or a column. A bishop moves any number of cells along a diagonal. A queen, a rook or a bishop cannot move past a piece, a blocked cell or a gap in the board. A piece attacks every cell it could move to were that cell empty; the colours of the pieces do not change what they attack. A red dot marks each empty cell the pieces attack: b1, c2 and d1. A red frame marks each piece the pieces attack: the pieces on a1, b2 and e1.",
  );
  assert.match(
    chess.describe(board({ rows: 6, shading: "stripes" })),
    /in stripes: rows 1, 3 and 5 are grey and the others white\..* No piece stands on the board\.$/,
  );
  assert.match(
    chess.describe(board({ shading: "none" })),
    /^A board of 5 rows and 5 columns, every cell white\./,
  );
  assert.match(
    chess.describe(
      board({
        pieces: [
          { piece: "king", at: "a1" },
          { piece: "knight", at: "e5", color: "white" },
        ],
        attacked: true,
      }),
    ),
    /A red dot marks each empty cell the pieces attack: a2, b1, b2, c4 and d3\. No piece is attacked by the pieces\.$/,
  );
  assert.match(
    chess.describe(
      board({
        rows: 2,
        cols: 2,
        pieces: [
          { piece: "rook", at: "a1" },
          { piece: "rook", at: "b2" },
          { piece: "king", at: "a2", color: "white" },
          { piece: "knight", at: "b1", color: "white" },
        ],
        attacked: true,
      }),
    ),
    /lettered a and b from the left, and its rows numbered 1 and 2 from the bottom;.* No empty cell is attacked by the pieces\. A red frame marks each piece the pieces attack: the pieces on a1, a2, b1 and b2\.$/,
  );
  assert.match(
    chess.describe(
      board({
        pieces: [{ piece: "rook", at: "a1" }],
        marks: [
          { at: "e5", label: "B" },
          { at: "c3", label: "?" },
        ],
      }),
    ),
    /Cell e5 is marked B and cell c3 is marked \?\.$/,
  );
  assert.match(
    chess.describe(scenes[18]!),
    /A blue line shows the path the knight came along, move by move: a1, b3, c1, e2, c3, d1, e3, c4, where it stands now; it started on a1, which holds a ring\.$/,
  );
  assert.match(
    chess.describe(scenes[13]!),
    /The goal, drawn on the right, is the same board with 2 white knights on a3 and c3, and 2 black knights on a1 and c1\.$/,
  );
  assert.match(
    chess.describe({
      kind: "chess",
      rows: 3,
      cols: 8,
      pieces: [{ piece: "rook", at: "a1" }],
      goal: [{ piece: "rook", at: "h3" }],
    }),
    /The goal, drawn below, is the same board with a black rook on h3\.$/,
  );
  // The knight on c2 attacks six cells; the words list the pieces, never the count.
  assert.ok(!/\b6\b/.test(chess.describe(scenes[0]!)));
  assert.equal(
    sayPieces([
      { piece: "knight", at: "c3", color: "white" },
      { piece: "knight", at: "a1", color: "white" },
      { piece: "king", at: "e8" },
    ]),
    "2 white knights on a1 and c3, and a black king on e8",
  );
});

const inRu = (scene: Obj, texts: Record<string, string> = {}): string =>
  chess.describe(scene, new Tongue("ru", texts));

test("the words say the board, the pieces and what else it shows in Russian", () => {
  const scenes = examples("chess") as Obj[];
  assert.equal(
    inRu(
      board({
        rows: 2,
        shading: "stripes",
        off: ["e2"],
        blocked: ["c1", "a2"],
        pieces: [
          { piece: "rook", at: "a1", color: "white" },
          { piece: "rook", at: "e1", color: "white" },
          { piece: "bishop", at: "b2" },
          { piece: "queen", at: "d2" },
        ],
        attacked: true,
      }),
    ),
    "Доска: 2 ряда по 5 клеток, раскрашена полосами: ряд 1 серый, остальные белые. Столбцы обозначены буквами от a до e слева направо, ряды — числами от 1 до 2 снизу вверх; клетку называют по столбцу и ряду, например b3. Клетка e2 вырезана из доски. Клетки a2 и c1 закрыты и заштрихованы: на закрытой клетке фигура не стоит, и перепрыгнуть её может только конь. На доске стоят 2 белые ладьи на a1 и e1, чёрный слон на b2, чёрный ферзь на d2. Ферзь ходит на любое число клеток по ряду, по столбцу или по диагонали. Ладья ходит на любое число клеток по ряду или по столбцу. Слон ходит на любое число клеток по диагонали. Ферзь, ладья и слон не проходят через фигуру, закрытую клетку и вырез в доске. Фигура бьёт каждую клетку, на которую могла бы пойти, если бы та была пуста; от цвета фигур это не зависит. Красной точкой отмечена каждая пустая клетка, которую бьют фигуры: b1, c2 и d1. Красной рамкой обведена каждая фигура, которую бьют фигуры: на a1, b2 и e1.",
  );
  assert.match(
    inRu(scenes[0]!),
    /^Доска: 5 рядов по 5 клеток, раскрашена как шахматная: клетка a1 .* На доске стоит чёрный конь на c2\. Конь прыгает на две клетки /,
  );
  assert.match(
    inRu(board({ rows: 6, shading: "stripes", off: ["a1", "b1"], blocked: ["c3"] })),
    /ряды 1, 3 и 5 серые, остальные белые\. .* Клетки a1 и b1 вырезаны из доски\. Клетка c3 закрыта и заштрихована: .* Фигур на доске нет\.$/,
  );
  assert.match(inRu(board({ shading: "none" })), /^Доска: 5 рядов по 5 клеток, все клетки белые\./);
  assert.match(
    inRu(scenes[8]!),
    /которую бьют чёрные фигуры: a2, .* Из фигур под боем чёрных фигур нет ни одной\. Клетка f6 отмечена «B»\.$/,
  );
  assert.match(
    inRu(
      board({
        rows: 2,
        cols: 2,
        pieces: [
          { piece: "rook", at: "a1" },
          { piece: "rook", at: "b2" },
          { piece: "king", at: "a2", color: "white" },
          { piece: "knight", at: "b1", color: "white" },
        ],
        attacked: true,
      }),
    ),
    /Из пустых клеток под боем нет ни одной\. Красной рамкой .* на a1, a2, b1 и b2\.$/,
  );
  assert.match(
    inRu(
      board({
        marks: [
          { at: "e5", label: "Ed" },
          { at: "c3", label: "?" },
        ],
      }),
      { Ed: "Эд" },
    ),
    /Клетка e5 отмечена «Эд» и клетка c3 отмечена знаком вопроса\.$/,
  );
  assert.match(
    inRu(scenes[18]!),
    /Синяя линия показывает путь коня, ход за ходом: a1, .* c4; там он и стоит\. Начал он на a1, где нарисовано кольцо\.$/,
  );
  assert.match(
    inRu(board({ pieces: [{ piece: "rook", at: "a5" }], path: ["a1", "a5"] })),
    /путь ладьи, ход за ходом: a1, a5; там она и стоит\. Начала она на a1, где нарисовано кольцо\.$/,
  );
  assert.match(
    inRu(scenes[13]!),
    /Цель нарисована справа: та же доска, на ней стоят 2 белых коня на a3 и c3, 2 чёрных коня на a1 и c1\.$/,
  );
  assert.match(
    inRu({
      kind: "chess",
      rows: 3,
      cols: 8,
      pieces: [{ piece: "rook", at: "a1" }],
      goal: [{ piece: "rook", at: "h3" }],
    }),
    /Цель нарисована ниже: та же доска, на ней стоит чёрная ладья на h3\.$/,
  );
});

test("a board is drawn alike in Russian, its titles and marks in Russian words", () => {
  const drawnIn = (scene: Obj, tongue: Tongue): string => {
    const pen = new Pen(new Set(), tongue);
    chess.draw(scene, pen);
    return pen.markup();
  };
  const goal = (examples("chess") as Obj[])[13]!;
  const ru = drawnWords(drawnIn(goal, new Tongue("ru")));
  assert.ok(ru.includes("Начало") && ru.includes("Цель"));
  assert.ok(drawnWords(drawnIn(goal, new Tongue())).includes("Start"));
  const marked = board({ marks: [{ at: "e5", label: "Ed" }] });
  assert.ok(drawnWords(drawnIn(marked, new Tongue("ru", { Ed: "Эд" }))).includes("Эд"));
  const long = new Tongue("ru", { Ed: "Эдуард" });
  for (const say of [() => drawnIn(marked, long), () => chess.describe(marked, long)])
    assert.throws(say, /marks: e5: "Эдуард" has more than 2 characters in ru; give a shorter one/);
});

test("every limit refuses with its path", () => {
  const k = (at: string, more: object = {}) => ({ piece: "knight", at, ...more });
  const cases: [Obj, string][] = [
    [board({ colour: "red" }), "scene.colour: not a member of this kind"],
    [board({ rows: 1 }), "rows: must be from 2 to 10"],
    [board({ cols: 11 }), "cols: must be from 2 to 10"],
    [board({ cols: 2.5 }), "cols: must be a whole number"],
    [board({ shading: "dots" }), "shading: must be one of chess, stripes, none"],
    [board({ off: [] }), "off: must hold at least 1"],
    [
      board({
        off: Array.from({ length: 13 }, (_, i) => cellName((i % 5) + 1, Math.floor(i / 5) + 1)),
      }),
      "off: must hold at most 12",
    ],
    [
      board({ off: ["f1"] }),
      'off[0]: must name a cell of the board, a letter a to e and a number 1 to 5, as "b2"',
    ],
    [board({ off: ["a1", "a1"] }), "off[1]: a1 is listed already"],
    [board({ off: ["a1"], blocked: ["a1"] }), "blocked[0]: a1 is cut out of the board"],
    [
      board({ rows: 2, cols: 2, off: ["a1", "a2"], blocked: ["b1"] }),
      "blocked: leaves fewer than 2 cells a piece may stand on",
    ],
    [board({ pieces: [] }), "pieces: must hold at least 1"],
    [
      board({ pieces: ["knight"] }),
      'pieces[0]: must be a piece and its cell, as {"piece": "knight", "at": "b1"}',
    ],
    [board({ pieces: [k("a1", { size: 2 })] }), "pieces[0].size: not a member of a piece"],
    [
      board({ pieces: [{ piece: "pawn", at: "a1" }] }),
      "pieces[0].piece: must be one of king, queen, rook, bishop, knight",
    ],
    [
      board({ pieces: [k("a1", { color: "red" })] }),
      "pieces[0].color: must be one of white, black",
    ],
    [board({ pieces: [k("a1"), k("a1")] }), "pieces[1].at: a1 holds a piece already"],
    [board({ blocked: ["c3"], pieces: [k("c3")] }), "pieces[0].at: c3 is blocked"],
    [
      board({
        pieces: Array.from({ length: 21 }, (_, i) =>
          k(cellName((i % 5) + 1, Math.floor(i / 5) + 1)),
        ),
      }),
      "pieces: must hold at most 20",
    ],
    [
      board({ attacked: "yes", pieces: [k("a1")] }),
      "attacked: must be true, false, white or black",
    ],
    [
      board({ attacked: "white", pieces: [k("a1")] }),
      "attacked: marks the cells the white pieces attack, and no white piece stands",
    ],
    [board({ attacked: true }), "attacked: marks the cells the pieces attack, and no piece stands"],
    [board({ goal: [k("a1")] }), "goal: the pieces go to the goal, and no piece stands"],
    [
      board({ pieces: [k("a1")], goal: [k("b1"), k("c1")] }),
      "goal: must hold the same pieces as the board, each kind and colour as many",
    ],
    [
      board({ pieces: [k("a1")], goal: [k("b1", { color: "white" })] }),
      "goal: must hold the same pieces as the board, each kind and colour as many",
    ],
    [
      board({ pieces: [k("a1"), k("c1")], goal: [k("c1"), k("a1", { color: "black" })] }),
      "goal: is the board itself; the goal places the pieces elsewhere",
    ],
    [board({ blocked: ["b1"], pieces: [k("a1")], goal: [k("b1")] }), "goal[0].at: b1 is blocked"],
    [
      board({ pieces: [k("a1")], goal: [k("b1")], attacked: true }),
      "attacked: a board with a goal shows no attacked",
    ],
    [
      board({ pieces: [k("a1")], path: ["a1"] }),
      "path: must hold at least 2 cells, from where it starts to the piece",
    ],
    [
      board({ pieces: [k("a1")], path: ["b3", "c1"] }),
      "path: ends on c1, where a piece stands; none stands there",
    ],
    [board({ pieces: [k("a1")], path: ["c2", "a1", "a1"] }), "path[2]: a1 is listed already"],
    [board({ blocked: ["b3"], pieces: [k("a1")], path: ["b3", "a1"] }), "path[0]: b3 is blocked"],
    [
      board({ pieces: [k("a1"), k("c2")], path: ["c2", "a1"] }),
      "path[0]: c2 holds a piece; the path passes empty cells to its piece",
    ],
    [
      board({ pieces: [k("a1")], path: ["b1", "a1"] }),
      "path[1]: b1 to a1 is not a move of a knight",
    ],
    [
      board({ pieces: [{ piece: "rook", at: "a3" }, k("a2")], path: ["a1", "a3"] }),
      "path[1]: a1 to a3 is not a move of a rook",
    ],
    [
      board({ pieces: [k("a1")], path: ["c2", "a1"], attacked: true }),
      "attacked: a board shows either the attacked cells or a path",
    ],
    [board({ marks: [] }), "marks: must hold at least 1"],
    [
      board({ marks: ["B"] }),
      'marks[0]: must be a cell and its label, as {"at": "e5", "label": "B"}',
    ],
    [board({ marks: [{ at: "a1", label: "ABC" }] }), "marks[0].label: at most 2 characters"],
    [
      board({ marks: [{ at: "a1", label: "B", size: 3 }] }),
      "marks[0].size: not a member of a mark",
    ],
    [
      board({ marks: [{ at: "z9", label: "B" }] }),
      'marks[0].at: must name a cell of the board, a letter a to e and a number 1 to 5, as "b2"',
    ],
    [
      board({ pieces: [k("a1")], marks: [{ at: "a1", label: "B" }] }),
      "marks[0].at: a1 holds a piece",
    ],
    [
      board({
        marks: [
          { at: "a1", label: "B" },
          { at: "a1", label: "C" },
        ],
      }),
      "marks[1].at: a1 holds a mark already",
    ],
    [
      board({ pieces: [k("a1")], path: ["c2", "a1"], marks: [{ at: "c2", label: "B" }] }),
      "marks[0].at: c2 is on the path; a mark stands in a cell of its own",
    ],
    [
      board({ pieces: [k("a1")], attacked: true, marks: [{ at: "b3", label: "B" }] }),
      "marks[0].at: b3 is attacked, and holds a red dot",
    ],
  ];
  for (const [scene, problem] of cases)
    assert.ok(refuse(scene).includes(problem), `${problem}\n${refuse(scene).join("\n")}`);
  assert.deepEqual(
    refuse(
      board({
        pieces: [k("a1")],
        goal: [k("b1")],
        path: ["c2", "a1"],
        marks: [{ at: "e5", label: "B" }],
      }),
    ),
    ["path: a board with a goal shows no path", "marks: a board with a goal shows no marks"],
  );
});
