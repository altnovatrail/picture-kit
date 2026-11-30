import assert from "node:assert/strict";
import { test } from "node:test";
import { boardOf, type ChessScene } from "../src/kinds/chess.ts";
import { attacksOf, type Board, type PieceName, pieceNames } from "../src/kinds/chess-parts.ts";
import { SceneError } from "../src/render.ts";
import {
  bounds,
  type ChessQuestion,
  chessSolver,
  fewestCover,
  goalMoves,
  mostApart,
  tourOf,
} from "../src/solve/chess.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("chess") as ChessScene[];
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("chess", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const truths = [{ truth: true }, { truth: false }];

/** The question each scene of the gallery is drawn for, and its answer. */
const asked: [number, ChessQuestion, number | boolean][] = [
  [0, { ask: "attacks" }, 6],
  [1, { ask: "most", piece: "king" }, 4],
  [2, { ask: "fewest-moves", to: "e5" }, 6],
  [3, { ask: "reach-count" }, 7],
  [4, { ask: "safe-cells" }, 11],
  [5, { ask: "all-attacked" }, true],
  [6, { ask: "fewest-moves", to: "h8" }, 6],
  [7, { ask: "most", piece: "queen" }, 5],
  [8, { ask: "fewest-moves", of: "a1", to: "f6", safe: true }, 9],
  [9, { ask: "fewest-cover", piece: "king" }, 3],
  [10, { ask: "can-tour" }, true],
  [11, { ask: "reach-count", within: 2 }, 9],
  [12, { ask: "peaceful" }, true],
  [13, { ask: "fewest-moves" }, 16],
  [14, { ask: "can-tour" }, false],
  [15, { ask: "most", piece: "bishop" }, 10],
  [16, { ask: "fewest-cover", piece: "queen" }, 3],
  [17, { ask: "most", piece: "rook" }, 10],
  [18, { ask: "can-tour" }, false],
  [19, { ask: "fewest-moves" }, 16],
  [20, { ask: "fewest-moves", to: "g7" }, 6],
];

test("every scene of the gallery proves the answer of its question, reading every fact", () => {
  assert.equal(asked.length, gallery.length);
  for (const [i, question, value] of asked) {
    const proof = prove("chess", gallery[i], question);
    const want = typeof value === "boolean" ? { truth: value } : { number: value };
    assert.deepEqual(proof.proved && proof.answer, want, `scene ${i}`);
    assert.deepEqual(unread(chessSolver.facts(gallery[i]!), proof.reads), [], `scene ${i}`);
  }
});

test("full tasks of five options prove their keys under every order of the options", () => {
  const tasks = [
    [0, numbers(4, 5, 6, 7, 8), 2],
    [1, numbers(2, 3, 4, 5, 8), 2],
    [4, numbers(9, 10, 11, 12, 13), 2],
    [6, numbers(4, 5, 6, 7, 8), 2],
    [8, numbers(5, 7, 8, 9, 10), 3],
    [13, numbers(8, 12, 14, 16, 18), 3],
    [15, numbers(6, 8, 9, 10, 12), 3],
    [16, numbers(1, 2, 3, 4, 5), 2],
    [14, truths, 1],
    [12, truths, 0],
  ] as const;
  for (const [i, options, key] of tasks) {
    const task = { solver: "chess", scene: gallery[i], question: asked[i]![1], options, key };
    for (const turned of turns(task))
      assert.deepEqual(checkTask(turned), [], `scene ${i}: ${JSON.stringify(turned.options)}`);
  }
  // A path is read only by a tour: a task that asks of another leaves it unread, and is refused.
  const task = {
    solver: "chess",
    scene: gallery[18],
    question: { ask: "reach-count" },
    options: numbers(15, 16, 17, 18, 19),
    key: 0,
  };
  assert.ok(
    checkTask(task).includes(
      "scene: path is a fact the solver did not read; the task does not need it",
    ),
  );
});

// --- the searches against trying everything ---------------------------------------------------

const small = (rows: number, cols: number, more: object = {}) =>
  boardOf({ kind: "chess", rows, cols, ...more } as ChessScene);
const freeCells = (b: Board) => b.on.flatMap((on, i) => (on && !b.rock[i] ? [i] : []));
const subsets = (cells: readonly number[]) =>
  Array.from({ length: 1 << cells.length }, (_, m) => cells.filter((_, k) => (m >> k) & 1));
const placed = (b: Board, piece: PieceName, cells: readonly number[]): Board => ({
  ...b,
  piece: b.piece.map((_, i) => (cells.includes(i) ? piece : undefined)),
});

/** Boards with a gap and a blocked cell, small enough to try every set of their cells. */
const boards = [
  small(3, 3),
  small(3, 4, { blocked: ["b2"] }),
  small(4, 3, { off: ["c4"], blocked: ["b1"] }),
  small(4, 4, { off: ["a1", "d4"] }),
];

test("the most pieces apart and the fewest that cover are what trying every set gives", () => {
  for (const [k, b] of boards.entries())
    for (const piece of pieceNames) {
      const sets = subsets(freeCells(b));
      // With the pieces in place, each attacks along its lines up to the first piece in its way.
      const apart = sets.filter((cells) => {
        const on = placed(b, piece, cells);
        return cells.every((i) => attacksOf(on, piece, i).every((j) => !cells.includes(j)));
      });
      const covering = sets.filter((cells) => {
        const on = placed(b, piece, cells);
        const hit = new Set(cells.flatMap((i) => [i, ...attacksOf(on, piece, i)]));
        return freeCells(b).every((i) => hit.has(i));
      });
      const most = Math.max(...apart.map((cells) => cells.length));
      const fewest = Math.min(...covering.map((cells) => cells.length));
      assert.equal(mostApart(b, piece), most, `board ${k}: ${piece}s apart`);
      assert.equal(fewestCover(b, piece), fewest, `board ${k}: ${piece}s covering`);
    }
});

/** walks tries every walk of a piece from a cell over the cells not yet visited, with no shortcut. */
function walks(b: Board, piece: PieceName, at: number, done: boolean[], closed: number): boolean {
  const empty = placed(b, piece, []);
  if (freeCells(b).every((i) => done[i]))
    return closed < 0 || attacksOf(empty, piece, at).includes(closed);
  return attacksOf(empty, piece, at).some((j) => {
    if (done[j]) return false;
    done[j] = true;
    const found = walks(b, piece, j, done, closed);
    done[j] = false;
    return found;
  });
}

test("a tour is found exactly when trying every walk finds one", () => {
  for (const [k, b] of [...boards, small(4, 5, { off: ["e1", "e2", "e3", "e4", "d4"] })].entries())
    for (const piece of ["king", "knight"] as const)
      for (const from of freeCells(b))
        for (const closed of [false, true]) {
          const on = placed(b, piece, [from]);
          const done = b.piece.map((_, i) => i === from);
          const want = walks(b, piece, from, done, closed ? from : -1);
          assert.equal(tourOf(on, from, [], closed, from), want, `board ${k}: ${piece} ${from}`);
        }
  // The path drawn counts as visited, and a closed tour ends next to where the path started.
  const path = gallery[18]!;
  const b = boardOf(path);
  const visited = [0, 11, 2, 9, 12, 3, 14];
  const done = b.piece.map((_, i) => visited.includes(i) || i === 17);
  assert.equal(tourOf(b, 17, visited, false, 0), walks(b, "knight", 17, done, -1));
  assert.equal(tourOf(b, 17, visited, true, 0), walks(b, "knight", 17, done, 0));
});

/** placesTo tries every place of the pieces, each board written out in full, nearest first. */
function placesTo(s: ChessScene): number {
  const key = (pieces: readonly { piece: string; at: string; color?: string }[]) =>
    pieces
      .map((p) => `${p.color}${p.piece}${p.at}`)
      .sort((a, z) => a.localeCompare(z))
      .join();
  const want = key(s.goal!);
  let layer = [s.pieces!];
  const seen = new Set([key(layer[0]!)]);
  for (let depth = 0; layer.length > 0; depth++) {
    if (layer.some((pieces) => key(pieces) === want)) return depth;
    const next: (typeof layer)[number][] = [];
    for (const pieces of layer) {
      const b = boardOf(s, pieces);
      pieces.forEach((p, k) => {
        const from = b.piece.findIndex((_, i) => b.piece[i] && cellOf(s, i) === p.at);
        for (const to of attacksOf(b, p.piece, from)) {
          if (b.piece[to] !== undefined) continue;
          const moved = pieces.map((q, m) => (m === k ? { ...q, at: cellOf(s, to) } : q));
          if (seen.has(key(moved))) continue;
          seen.add(key(moved));
          next.push(moved);
        }
      });
    }
    layer = next;
  }
  return -1;
}
const cellOf = (s: ChessScene, i: number) =>
  `${"abcdefghij"[i % s.cols]}${Math.floor(i / s.cols) + 1}`;

test("the fewest moves to the goal are what trying every place of the pieces gives", () => {
  for (const i of [13, 19]) assert.equal(goalMoves(gallery[i]!).moves, placesTo(gallery[i]!));
  const rooks = {
    kind: "chess",
    rows: 3,
    cols: 3,
    blocked: ["b2"],
    pieces: [
      { piece: "rook", at: "a1", color: "white" },
      { piece: "king", at: "c3" },
    ],
    goal: [
      { piece: "rook", at: "c3", color: "white" },
      { piece: "king", at: "a1" },
    ],
  } as ChessScene;
  assert.equal(goalMoves(rooks).moves, placesTo(rooks));
  // The king steps down to b1, the rook goes round by a3 to c3, and the king steps into a1.
  assert.equal(goalMoves(rooks).moves, 5);
});

// --- what has no answer -----------------------------------------------------------------------

test("a cell no moves reach has no fewest moves, and a search past its bound proves nothing", () => {
  const corner = gallery[3]!;
  const proof = prove("chess", corner, { ask: "fewest-moves", to: "b2" });
  assert.equal(proof.proved, false);
  assert.equal("why" in proof && proof.why, "no moves take the knight to b2");
  assert.deepEqual("candidates" in proof && proof.candidates, []);
  assert.deepEqual(prove("chess", corner, { ask: "can-reach", to: "b2" }), {
    proved: true,
    answer: { truth: false },
    reads: ["rows", "cols", "pieces"],
  });
  // A bishop keeps to cells of its own colour: no moves take it to a cell of the other.
  const bishop = {
    kind: "chess",
    rows: 3,
    cols: 3,
    pieces: [{ piece: "bishop", at: "a1" }],
    goal: [{ piece: "bishop", at: "b1" }],
  };
  const none = prove("chess", bishop, { ask: "fewest-moves" });
  assert.equal("why" in none && none.why, "no moves take the pieces to the goal");
  assert.deepEqual(prove("chess", bishop, { ask: "can-reach" }).proved && "yes", "yes");
  // Each search stops at its bound, and has no proof then.
  assert.equal(goalMoves(gallery[13]!, 5).stopped, true);
  const stopped = (key: keyof typeof bounds, most: number, i: number, q: ChessQuestion) => {
    const kept = bounds[key];
    bounds[key] = most;
    try {
      const p = prove("chess", gallery[i], q);
      return !p.proved && p.why;
    } finally {
      bounds[key] = kept;
    }
  };
  assert.equal(
    stopped("places", 5, 13, { ask: "fewest-moves" }),
    "the search stops at 5 places of the pieces",
  );
  assert.equal(stopped("steps", 3, 10, { ask: "can-tour" }), "the search stops at 3 steps");
  assert.equal(stopped("tries", 3, 7, asked[7]![1]), "the search stops at 3 tries");
  assert.equal(stopped("tries", 3, 16, asked[16]![1]), "the search stops at 3 tries");
});

test("a question that the scene does not fit is refused, saying why", () => {
  const two = {
    kind: "chess",
    rows: 5,
    cols: 5,
    blocked: ["c2"],
    off: ["e1"],
    pieces: [
      { piece: "knight", at: "a1", color: "white" },
      { piece: "rook", at: "e5", color: "white" },
    ],
  };
  const empty = { kind: "chess", rows: 4, cols: 4 };
  const goal = gallery[13]!;
  const cases: [unknown, unknown, string[], unknown?][] = [
    [two, "go", ['question: must be an object with ask, as {"ask": "attacks"}']],
    [
      two,
      { ask: "attacks", of: "a1" },
      ["givens.n: not a member of the givens of this solver, which takes none"],
      { n: 1 },
    ],
    [
      two,
      { ask: "attacks", of: "a1", to: "b3" },
      ["question.to: not a member of a question attacks"],
    ],
    [two, { ask: "attacks", of: "d4" }, ["question.of: no piece stands on d4"]],
    [two, { ask: "attacks", of: "k1" }, ['question.of: must name a cell of the board, as "a1"']],
    [
      two,
      { ask: "attacks" },
      ["question.of: 2 pieces stand on the board; name the cell of the one asked about"],
    ],
    [
      empty,
      { ask: "attacks" },
      ["pieces: attacks reads a piece, and no piece stands on the board"],
    ],
    [
      empty,
      { ask: "safe-cells" },
      ["pieces: safe-cells reads the pieces, and no piece stands on the board"],
    ],
    [
      { ...two, attacked: true },
      { ask: "peaceful" },
      ["attacked: the picture marks the attacked cells, which answer peaceful"],
    ],
    [
      two,
      { ask: "fewest-moves", of: "a1" },
      ["question.to: name the cell to reach, or draw a goal"],
    ],
    [
      two,
      { ask: "fewest-moves", of: "a1", to: "a9" },
      ['question.to: must name a cell of the board, as "e5"'],
    ],
    [two, { ask: "fewest-moves", of: "a1", to: "c2" }, ["question.to: c2 is blocked"]],
    [two, { ask: "fewest-moves", of: "a1", to: "e1" }, ["question.to: e1 is cut out of the board"]],
    [two, { ask: "can-reach", of: "a1", to: "e5" }, ["question.to: e5 holds a piece"]],
    [
      goal,
      { ask: "fewest-moves", of: "a1", to: "b3", safe: true },
      [
        "question.to: the scene draws a goal; leave to out",
        "question.of: the goal moves every piece; leave of out",
        "question.safe: the goal moves every piece, and no piece stays to attack",
      ],
    ],
    [
      two,
      { ask: "can-reach", of: "a1", to: "b3", safe: 1 },
      ["question.safe: must be true or false"],
    ],
    [
      two,
      { ask: "can-reach", of: "a1", to: "b3", safe: true },
      ["question.safe: no black piece stands to attack a cell"],
    ],
    [
      { ...gallery[8], attacked: true },
      asked[8]![1],
      [
        'attacked: safe keeps off the cells the black pieces attack; show those, as "attacked": "black"',
      ],
    ],
    [gallery[3], { ask: "reach-count", within: 0 }, ["question.within: must be from 1 to 20"]],
    [
      two,
      { ask: "can-tour", of: "a1" },
      ["pieces: a tour is walked by one piece alone on the board"],
    ],
    [
      { ...empty, pieces: [{ piece: "rook", at: "a1" }] },
      { ask: "can-tour" },
      [
        "pieces[0].piece: a tour is walked by a king or a knight, one cell a move, and this is a rook",
      ],
    ],
    [gallery[10], { ask: "can-tour", closed: "no" }, ["question.closed: must be true or false"]],
    [
      two,
      { ask: "most", piece: "king" },
      ["pieces: most places its own pieces on an empty board; leave pieces out"],
    ],
    [
      empty,
      { ask: "fewest-cover", piece: "pawn" },
      ["question.piece: must be one of king, queen, rook, bishop, knight"],
    ],
  ];
  for (const [scene, question, problems, givens] of cases)
    assert.deepEqual(refused(scene, question, givens), problems, JSON.stringify(question));
});

test("a task with no scene is refused, and the facts are the board and what it shows", () => {
  assert.deepEqual(chessSolver.check({ ask: "attacks" }, undefined, undefined), [
    "scene: attacks reads a board of chess, and the task has none",
  ]);
  assert.equal(chessSolver.solve(undefined, { ask: "peaceful" }, {}).proved, false);
  assert.deepEqual(chessSolver.facts(gallery[1]!), ["rows", "cols"]);
  assert.deepEqual(chessSolver.facts(gallery[8]!), ["rows", "cols", "pieces", "attacked", "marks"]);
  assert.deepEqual(chessSolver.facts(gallery[13]!), ["rows", "cols", "pieces", "goal"]);
  assert.deepEqual(chessSolver.facts({ ...gallery[2]!, attacked: false }), [
    "rows",
    "cols",
    "blocked",
    "pieces",
    "marks",
  ]);
  assert.deepEqual(chessSolver.facts(gallery[20]!), ["rows", "cols", "off", "pieces", "marks"]);
});
