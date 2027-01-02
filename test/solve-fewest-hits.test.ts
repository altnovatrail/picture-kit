import assert from "node:assert/strict";
import { test } from "node:test";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { bounds } from "../src/solve/pieces.ts";
import { turns } from "./uses.ts";

type At = [number, number];
const rows = (...of: string[]): At[] =>
  of.flatMap((row, r) => [...row].flatMap((x, c) => (x === "#" ? [[r, c] as At] : [])));
const sheet = (cells: unknown, board: object) => ({
  kind: "pieces",
  pieces: [{ cells, color: "orange" }],
  board,
});
const hits = { ask: "fewest-hits" };
const answer = (scene: unknown, question: unknown) => {
  const proof = prove("pieces", scene, question);
  return proof.proved ? Object.values(proof.answer)[0] : proof.why;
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

test("fewest-hits finds a ship wherever it lies, and the squares that can stay free", () => {
  const ship = sheet(rows("###"), { rows: 4, cols: 5 });
  const options = [5, 6, 7, 10, 20].map((number) => ({ number }));
  for (const turned of turns({ solver: "pieces", scene: ship, question: hits, options, key: 1 }))
    assert.deepEqual(checkTask(turned), []);
  assert.deepEqual(prove("pieces", ship, hits).reads, ["pieces[0]", "board"]);
  const hole = { cells: rows("#####", "#####", "##.##", "#####", "#####") };
  assert.equal(answer(sheet(rows("###"), hole), hits), 8);
  assert.equal(answer(sheet(rows("####"), { rows: 6, cols: 6 }), hits), 8);
  assert.equal(answer(sheet(rows("##", "##"), { rows: 5, cols: 7 }), hits), 6);
  const corner = sheet(rows("##", "#."), { rows: 4, cols: 6 });
  assert.equal(answer(corner, { ...hits, want: "free" }), 12);
  assert.equal(answer(corner, { ...hits, want: "hit" }), 12);
  // The worst corner of three, on the largest board.
  assert.equal(answer(sheet(rows("##", "#."), { rows: 6, cols: 6 }), hits), 18);
});

test("fewest-hits is what trying every set of squares gives", () => {
  const pieces = [
    rows("#"),
    rows("##"),
    rows("##", "#."),
    rows("###"),
    rows("##", "##"),
    rows("##.", ".##"),
    rows("###", "#.."),
    rows("###", ".#."),
  ];
  const boards = [
    rows("####", "####", "####"),
    rows("###.", "####", ".###"),
    rows("#####", "#.#.#", "#####"),
  ];
  for (const cells of pieces)
    for (const board of boards)
      for (const flip of [false, true]) {
        const number = new Map(board.map(([r, c], i) => [`${r},${c}`, i]));
        const places = new Set<number>();
        for (const mirror of flip ? [1, -1] : [1]) {
          let now = cells.map(([r, c]): At => [r, c * mirror]);
          for (let k = 0; k < 4; k++) {
            now = now.map(([r, c]): At => [c, -r]);
            for (let y = -5; y <= 5; y++)
              for (let x = -5; x <= 5; x++) {
                const at = now.map(([r, c]) => number.get(`${r + y},${c + x}`));
                if (!at.includes(undefined))
                  places.add(at.reduce((s: number, i) => s | (1 << i!), 0));
              }
          }
        }
        const scene = sheet(cells, { cells: board });
        if (places.size === 0) {
          assert.deepEqual(refused(scene, hits), ["pieces[0]: fits the board in no place"]);
          continue;
        }
        let best = board.length;
        for (let set = 0; set < 2 ** board.length; set++) {
          const count = set.toString(2).replaceAll("0", "").length;
          if (count < best && [...places].every((at) => at & set)) best = count;
        }
        const name = `${JSON.stringify(cells)} ${JSON.stringify(board)} ${flip}`;
        assert.equal(answer(scene, { ...hits, flip }), best, name);
        assert.equal(answer(scene, { ...hits, flip, want: "free" }), board.length - best, name);
      }
});

test("past so many steps there is no proof, and what cannot be read is refused", () => {
  const before = bounds.tries;
  const corner = sheet(rows("##", "#."), { rows: 4, cols: 6 });
  bounds.tries = 20;
  try {
    assert.equal(answer(corner, hits), "the search stops at 20 steps");
  } finally {
    bounds.tries = before;
  }
  const refusals: [unknown, unknown, unknown, string][] = [
    [corner, { ...hits, want: "most" }, undefined, "question.want: must be one of hit, free"],
    [corner, hits, {}, "givens: fewest-hits takes none"],
    [
      sheet(rows("##"), { rows: 1, cols: 1 }),
      hits,
      undefined,
      "pieces[0]: fits the board in no place",
    ],
    [
      sheet(rows("##"), { rows: 6, cols: 7 }),
      hits,
      undefined,
      "board: fewest-hits hits a piece on a board of at most 36 squares",
    ],
    [
      sheet(
        [
          [0, 0],
          [0, 1, "nw"],
        ],
        { rows: 3, cols: 3 },
      ),
      hits,
      undefined,
      "pieces[0].cells: fewest-hits reads whole squares, and one is a half",
    ],
    [
      sheet(rows("##"), {
        cells: [
          [0, 0],
          [0, 1],
          [0, 2, "nw"],
        ],
      }),
      hits,
      undefined,
      "board.cells: fewest-hits reads whole squares, and one is a half",
    ],
    [
      { kind: "pieces", pieces: corner.pieces },
      hits,
      undefined,
      "board: fewest-hits needs the board to lay the piece on",
    ],
    [
      { ...corner, pieces: [...corner.pieces, ...corner.pieces] },
      hits,
      undefined,
      "pieces: fewest-hits reads one piece",
    ],
  ];
  for (const [scene, question, givens, problem] of refusals) {
    const found = refused(scene, question, givens);
    assert.ok(found.includes(problem), `${problem}: ${JSON.stringify(found)}`);
  }
});
