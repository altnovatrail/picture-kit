import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { bounds } from "../src/solve/pieces.ts";
import { turns } from "./uses.ts";

const answer = (scene: unknown, question: unknown, givens?: unknown) => {
  const proof = prove("pieces", scene, question, givens);
  return proof.proved ? proof.answer : proof.why;
};
const refused = (scene: unknown, question: unknown, givens?: unknown) => {
  try {
    prove("pieces", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError, String(error));
    return [...error.problems];
  }
  assert.fail("the question was not refused");
};
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));

type At = [number, number];
const rows = (...of: string[]): At[] =>
  of.flatMap((row, r) => [...row].flatMap((x, c) => (x === "#" ? [[r, c] as At] : [])));
const piece = (cells: unknown, label?: string) => ({
  cells,
  color: "orange",
  ...(label ? { label } : {}),
});
const sheet = (cells: unknown, board: object) => ({
  kind: "pieces",
  pieces: [piece(cells)],
  board,
});
const most = { ask: "most-copies" };
const covers = { ask: "which-piece-covers", flip: true };

/** layings are the ways a piece lies on a board, each a set of its squares, by brute force. */
function layings(cells: readonly At[], board: ReadonlySet<string>, flip: boolean): string[][] {
  const out = new Map<string, string[]>();
  for (const mirror of flip ? [1, -1] : [1]) {
    let now = cells.map(([r, c]): At => [r, c * mirror]);
    for (let k = 0; k < 4; k++) {
      now = now.map(([r, c]): At => [c, -r]);
      for (let y = -8; y <= 8; y++)
        for (let x = -8; x <= 8; x++) {
          const at = now.map(([r, c]) => `${r + y},${c + x}`).sort();
          if (at.every((s) => board.has(s))) out.set(at.join(" "), at);
        }
    }
  }
  return [...out.values()];
}

test("most-copies lays the most badges a sheet holds, and reads the piece and the board", () => {
  const badge = sheet(rows("###", "###"), { rows: 7, cols: 7 });
  const options = numbers(8, 6, 7, 9, 14);
  for (const turned of turns({ solver: "pieces", scene: badge, question: most, options, key: 0 }))
    assert.deepEqual(checkTask(turned), []);
  assert.deepEqual(prove("pieces", badge, most).reads, ["pieces[0]", "board"]);
  assert.deepEqual(answer(sheet(rows("###"), { rows: 5, cols: 5 }), most), { number: 8 });
  // The count allows 9 strips of 4 on 36 squares, and no drawing has them.
  assert.deepEqual(answer(sheet(rows("####"), { rows: 6, cols: 6 }), most), { number: 8 });
  // Only turned over does the second piece fit beside the first.
  const mirror = { cells: rows("####.", ".####") };
  assert.deepEqual(answer(sheet(rows("##.", ".##"), mirror), { ...most, flip: true }), {
    number: 2,
  });
});

test("most-copies is what trying every set of layings gives", () => {
  const pieces = [
    rows("##"),
    rows("##", "#."),
    rows("###"),
    rows("##.", ".##"),
    rows("###", ".#."),
    rows("###", "#.."),
    rows(".#.", "###", ".#."),
    rows("#.", "##", "#."),
  ];
  const boards = [
    rows("####", "####", "####"),
    rows("###.", "####", ".###"),
    rows("#####", "#...#", "#####"),
    rows("#####", "#####", "###.."),
  ];
  for (const cells of pieces)
    for (const board of boards)
      for (const flip of [false, true]) {
        const at = new Set(board.map(([r, c]) => `${r},${c}`));
        const all = layings(cells, at, flip);
        /** best takes each laying from a place on or leaves it out. */
        const best = (from: number, bare: ReadonlySet<string>): number => {
          let top = 0;
          for (let i = from; i < all.length; i++) {
            if (!all[i]!.every((s) => bare.has(s))) continue;
            const left = new Set([...bare].filter((s) => !all[i]!.includes(s)));
            top = Math.max(top, 1 + best(i + 1, left));
          }
          return top;
        };
        const scene = sheet(cells, { cells: board });
        const words = JSON.stringify([cells, board, flip]);
        if (all.length === 0)
          assert.deepEqual(refused(scene, { ...most, flip }), [
            "pieces[0]: fits the board in no place",
          ]);
        else assert.deepEqual(answer(scene, { ...most, flip }), { number: best(0, at) }, words);
      }
});

test("most-copies stops at its bound with no proof, and refuses what it cannot lay", () => {
  const strips = sheet(rows("####"), { rows: 6, cols: 6 });
  const was = bounds.tries;
  bounds.tries = 5;
  try {
    assert.equal(answer(strips, most), "the search stops at 5 placings");
  } finally {
    bounds.tries = was;
  }
  const { board, ...bare } = strips;
  const half = [
    [0, 0],
    [0, 1, "nw"],
  ];
  const cases: [unknown, string][] = [
    [bare, "board: most-copies needs the board to lay the copies on"],
    [
      { ...strips, pieces: [piece(rows("##")), piece(rows("###"))] },
      "pieces: most-copies lays copies of one piece",
    ],
    [
      sheet(half, { rows: 4, cols: 4 }),
      "pieces[0].cells: most-copies reads whole squares, and one is a half",
    ],
    [
      sheet(rows("#"), { cells: half }),
      "board.cells: most-copies reads whole squares, and one is a half",
    ],
    [
      sheet(rows("##"), { rows: 5, cols: 10 }),
      "board: most-copies lays copies on a board of at most 49 squares",
    ],
    [sheet(rows("####"), { rows: 3, cols: 3 }), "pieces[0]: fits the board in no place"],
  ];
  for (const [scene, problem] of cases) assert.deepEqual(refused(scene, most), [problem]);
  assert.deepEqual(refused(strips, { ...most, flip: 1 }, {}), [
    "givens: most-copies takes none",
    "question.flip: must be true or false",
  ]);
  assert.ok(board);
});

const five = [
  rows(".#.", "###", ".#."),
  rows("###", ".#."),
  rows("###", "#..", "#.."),
  rows("###", "#.#", "#.."),
  rows("###.", ".###"),
];
const floor = (of: At[][], board: object) => ({
  kind: "pieces",
  pieces: of.map((cells, i) => piece(cells, "ABCDEF"[i])),
  board,
});

test("which-piece-covers names the one piece whose copies cover the board", () => {
  const scene = floor(five, { rows: 4, cols: 6 });
  const options = ["A", "B", "C", "D", "None of them"].map((text) => ({ text }));
  for (const turned of turns({ solver: "pieces", scene, question: covers, options, key: 3 }))
    assert.deepEqual(checkTask(turned), []);
  assert.equal(prove("pieces", scene, covers).reads.length, 6);
  // Each piece of a scene covers a board exactly when some set of its layings does.
  const boards = [
    rows("####", "####", "####"),
    rows("######", "######"),
    rows("####", "####", "##..", "##.."),
    rows("###", "###", "###"),
  ];
  const shapes = [rows("##"), rows("##", "#."), rows("###"), rows("####"), rows("##", "##")];
  const seen = new Set<number>();
  for (const board of boards)
    for (let a = 0; a < shapes.length; a++) {
      const three = [0, 1, 2].map((i) => shapes[(a + i) % shapes.length]!);
      const at = new Set(board.map(([r, c]) => `${r},${c}`));
      const fit = three.flatMap((cells, i) => {
        const all = layings(cells, at, true);
        const cover = (bare: ReadonlySet<string>): boolean => {
          const [first] = bare;
          if (first === undefined) return true;
          return all.some(
            (l) =>
              l.includes(first) &&
              l.every((s) => bare.has(s)) &&
              cover(new Set([...bare].filter((s) => !l.includes(s)))),
          );
        };
        return cover(at) ? [{ text: "ABC"[i]! }] : [];
      });
      const proof = prove("pieces", floor(three, { cells: board }), covers);
      assert.deepEqual(proof.proved ? [proof.answer] : proof.candidates, fit);
      seen.add(fit.length);
    }
  assert.ok(seen.has(0) && seen.has(1) && seen.has(2));
});

test("which-piece-covers has no proof of two pieces, or of none, and refuses other scenes", () => {
  const twice = prove(
    "pieces",
    floor([five[3]!, five[1]!, five[3]!], { rows: 4, cols: 6 }),
    covers,
  );
  assert.ok(!twice.proved);
  assert.equal(twice.why, "copies of A, C each cover the board");
  const none = prove("pieces", floor(five.slice(0, 3), { rows: 4, cols: 6 }), covers);
  assert.ok(!none.proved);
  assert.deepEqual(none.candidates, []);
  assert.equal(none.why, "copies of no one piece cover the board with no gap");
  const scene = floor(five, { rows: 4, cols: 6 });
  const { board, ...bare } = scene;
  const cases: [unknown, string][] = [
    [bare, "board: which-piece-covers needs the board to cover"],
    [
      { ...scene, pieces: scene.pieces.slice(0, 2) },
      "pieces: which-piece-covers reads three to six pieces, not 2",
    ],
    [
      { ...scene, board: { rows: 5, cols: 8 } },
      "board: which-piece-covers lays copies on a board of at most 36 squares",
    ],
    [
      { ...scene, pieces: [...scene.pieces.slice(1), piece(rows("##"))] },
      "pieces[4].label: which-piece-covers names a piece by its label",
    ],
  ];
  for (const [of, problem] of cases) assert.deepEqual(refused(of, covers), [problem]);
  assert.ok(board);
});
