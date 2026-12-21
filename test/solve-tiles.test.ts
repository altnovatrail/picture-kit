import assert from "node:assert/strict";
import { test } from "node:test";
import type { TilesScene } from "../src/kinds/tiles.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { tilesSolver } from "../src/solve/tiles.ts";
import { examples, pictures, turns } from "./uses.ts";

const gallery = examples("tiles") as TilesScene[];
const refused = (scene: unknown, question: unknown, choices?: unknown[], givens?: unknown) => {
  try {
    prove("tiles", scene, question, givens, choices && pictures(choices));
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail(`${JSON.stringify(question)} was not refused`);
};
const answer = (scene: unknown, question: unknown, choices?: unknown[], givens?: unknown) => {
  const proof = prove("tiles", scene, question, givens, choices && pictures(choices));
  return proof.proved ? proof.answer : proof;
};
type Tile = Record<string, unknown>;
const row = (...tiles: Tile[]) => ({ kind: "tiles", shape: "square", layout: "row", tiles });
const hexRow = (...tiles: Tile[]) => ({ kind: "tiles", shape: "hexagon", layout: "row", tiles });
/** The topic's tile: a blue quarter circle at the bottom right, a red wedge to the left. */
const tile: Tile = {
  fill: "white",
  parts: [
    { part: "corner", at: 2, color: "blue" },
    { part: "wedge", at: 3, color: "red" },
  ],
};
const turned = (k: number, t: Tile = tile) => ({ ...t, turn: k });
const mirror: Tile = {
  fill: "white",
  parts: [
    { part: "corner", at: 3, color: "blue" },
    { part: "wedge", at: 1, color: "red" },
  ],
};
const swapped: Tile = {
  ...tile,
  turn: 1,
  parts: [
    { part: "corner", at: 2, color: "red" },
    { part: "wedge", at: 3, color: "blue" },
  ],
};
const hex: Tile = {
  fill: "white",
  parts: [
    { part: "third", at: 0, color: "green" },
    { part: "wedge", at: 3, color: "orange" },
  ],
  links: [{ from: "left", to: "bottom-left", color: "blue" }],
};
const options = [row(turned(3)), row(turned(2)), row(turned(1)), row(mirror), row(swapped)];

test("the topic's tile proves its key under every order of the options", () => {
  const task = {
    solver: "tiles",
    scene: gallery[20],
    question: { ask: "turned-tile" },
    givens: { turn: 1 },
    ...pictures(options),
    key: 2,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
  const quarter = {
    solver: "tiles",
    scene: gallery[21],
    question: { ask: "quarter-turns" },
    options: [1, 2, 3, 4].map((number) => ({ number })),
    key: 1,
  };
  for (const t of turns(quarter)) assert.deepEqual(checkTask(t), []);
  const proof = prove("tiles", gallery[21], { ask: "quarter-turns" });
  assert.deepEqual(unread(tilesSolver.facts(gallery[21]!), proof.reads), []);
});

test("turned-tile reads the tile as drawn: parts, lines and its own turn", () => {
  assert.deepEqual(answer(row(tile), { ask: "turned-tile" }, options, { turn: 3 }), {
    letter: "A",
  });
  assert.deepEqual(answer(row(turned(1)), { ask: "turned-tile" }, options, { turn: 1 }), {
    letter: "B",
  });
  const anyTurn = [row(mirror), row(turned(2)), row(swapped)];
  assert.deepEqual(answer(row(tile), { ask: "turned-tile" }, anyTurn), { letter: "B" });
  const lined: Tile = {
    fill: "yellow",
    parts: [{ part: "half", at: 0, color: "green" }],
    links: [
      { from: "left", to: "bottom", color: "red" },
      { from: "right", to: "top", color: "blue", straight: true },
    ],
  };
  const lines = [row(turned(1, lined)), row(turned(2, lined)), row(turned(3, lined))];
  assert.deepEqual(answer(row(lined), { ask: "turned-tile" }, lines, { turn: 2 }), {
    letter: "B",
  });
  const hexes = [hexRow(turned(1, hex)), hexRow(turned(4, hex)), hexRow(turned(5, hex))];
  assert.deepEqual(answer(hexRow(hex), { ask: "turned-tile" }, hexes, { turn: 4 }), {
    letter: "B",
  });
  const quarters = row(
    {
      fill: "white",
      parts: [
        { part: "quarter", at: 0, color: "red" },
        { part: "diagonal", at: 1, color: "blue" },
      ],
    },
    turned(3, {
      fill: "white",
      parts: [
        { part: "quarter", at: 0, color: "red" },
        { part: "diagonal", at: 1, color: "blue" },
      ],
    }),
  );
  assert.deepEqual(answer(quarters, { ask: "quarter-turns" }), { number: 3 });
});

test("a tile or options that do not tell a turn are refused, saying why", () => {
  const plain = {
    fill: "red",
    parts: [
      { part: "half", at: 0, color: "blue" },
      { part: "half", at: 2, color: "blue" },
    ],
  };
  assert.deepEqual(refused(row(plain), { ask: "turned-tile" }, options, { turn: 2 }), [
    "tiles[0]: its mirror image is one of its turns, so a turn cannot be told from it",
    "tiles[0]: looks the same after its turn, so the tile unturned is right as well",
  ]);
  const corner = { fill: "white", parts: [{ part: "corner", at: 0, color: "blue" }] };
  assert.deepEqual(refused(row(corner), { ask: "turned-tile" }, options), [
    "tiles[0]: its mirror image is one of its turns, so a turn cannot be told from it",
  ]);
  const halves = {
    fill: "white",
    parts: [
      { part: "wedge", at: 0, color: "blue" },
      { part: "wedge", at: 1, color: "red" },
      { part: "wedge", at: 2, color: "blue" },
      { part: "wedge", at: 3, color: "red" },
    ],
    links: [
      { from: "top", to: "right", color: "green" },
      { from: "bottom", to: "left", color: "green" },
    ],
  };
  assert.deepEqual(refused(row(halves), { ask: "turned-tile" }, options), [
    "tiles[0]: looks the same after 2 turns",
  ]);
  assert.deepEqual(refused(row(tile), { ask: "turned-tile" }, [row(tile), row(turned(1))]), [
    "choices[0]: looks like the tile unturned, which turns by no turn at all",
  ]);
  assert.deepEqual(
    refused(row(tile), { ask: "turned-tile" }, [row(turned(1)), row(turned(1))], { turn: 1 }),
    ["choices[1]: looks the same as choices[0]"],
  );
  assert.deepEqual(
    refused(
      row(tile),
      { ask: "turned-tile" },
      [
        row(turned(1), turned(2)),
        hexRow({ fill: "white", parts: [{ part: "wedge", at: 0, color: "red" }] }),
        row({ dots: { count: 2 } }),
      ],
      { turn: 1 },
    ),
    [
      "choices[0].tiles: a picture option is one tile",
      "choices[1].shape: a picture option is a tile of the scene's shape",
      "choices[2].tiles[0].dots: the question reads no dots on a tile",
    ],
  );
  assert.deepEqual(
    refused(
      {
        kind: "tiles",
        shape: "square",
        layout: "grid",
        columns: 2,
        tiles: [{ ask: true }, { thing: "animal.cat" }],
      },
      { ask: "turned-tile" },
      options,
    ),
    [
      "tiles: turned-tile reads one tile, and no other",
      "layout: turned-tile reads tiles in a row",
      'tiles[0]: is a "?"; the question reads a tile',
      "tiles[1].thing: the question reads no thing on a tile",
    ],
  );
  assert.deepEqual(refused(row({ empty: true }), { ask: "turned-tile" }, options), [
    "tiles[0]: is an empty place; the question reads a tile",
  ]);
  assert.deepEqual(refused(row(tile), { ask: "turned-tile" }, options, { turn: 4 }), [
    "givens.turn: must be from 1 to 3",
  ]);
  assert.deepEqual(refused(row(tile), { ask: "quarter-turns" }, undefined, { turn: 1 }), [
    "givens.turn: not a member of the givens of quarter-turns",
    "tiles: quarter-turns reads two tiles, and no other",
  ]);
  assert.deepEqual(refused(row(tile), { ask: "turned-tile" }, options, 1), [
    "givens: must be an object",
  ]);
  assert.deepEqual(refused(hexRow(hex, turned(1, hex)), { ask: "quarter-turns" }), [
    "shape: quarter-turns turns square tiles",
  ]);
  assert.deepEqual(refused(row(halves, halves), { ask: "quarter-turns" }), [
    "tiles[0]: looks the same after 2 quarter turns",
  ]);
  assert.deepEqual(refused(row(tile, tile), { ask: "quarter-turns" }), [
    "tiles[1]: looks the same as tiles[0], with no turn between them",
  ]);
  assert.deepEqual(refused(row(tile, mirror), { ask: "quarter-turns" }), [
    "tiles[1]: is no turn of tiles[0]",
  ]);
  assert.deepEqual(refused(undefined, { ask: "quarter-turns" }), [
    "scene: quarter-turns reads a scene of tiles, the tile, and the task has none",
  ]);
  assert.equal(tilesSolver.solve(undefined, { ask: "quarter-turns" }, undefined).proved, false);
});
