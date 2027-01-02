import assert from "node:assert/strict";
import { test } from "node:test";
import { checkTask } from "../src/solve/index.ts";
import { asker, lot, offers, turns } from "./uses.ts";

const { found, refused } = asker("labels");
const where = { ask: "where-to-look" };
const fewest = { ask: "fewest-looks" };
const open = { ask: "fewest-looks", open: true };
/** boxes are the givens of boxes whose labels name "R B" and the like. */
const boxes = (...labels: string[]) => ({
  boxes: labels.map((label) => ({ label, holds: label.split(" ") })),
});
const colours: Record<string, string> = { R: "red", B: "blue", G: "green" };
const gridOf = (...labels: string[]) => ({
  kind: "grid",
  colLabels: [..."ABCDE"].slice(0, labels.length),
  cells: [0, 1].map((r) => labels.map((l) => ({ thing: { ball: colours[l.split(" ")[r]!] } }))),
});

test("labels finds the box with the mixed label, told or drawn", () => {
  const three = {
    boxes: [
      { label: "two red", holds: ["red", "red"] },
      { label: "two blue", holds: ["blue", "blue"] },
      { label: "red and blue", holds: ["red", "blue"] },
    ],
  };
  assert.equal(found(where, three), "red and blue");
  assert.equal(found(fewest, three), 1);
  const drawn = gridOf("R R", "B B", "R B");
  const task = {
    solver: "labels",
    scene: drawn,
    question: where,
    options: offers("A", "B", "C").options,
    key: 2,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
  assert.equal(found(fewest, {}, drawn), 1);
  const circles = structuredClone(drawn) as { cells: object[][] };
  circles.cells[0]![0] = { thing: { shape: "circle", color: "red" } };
  assert.equal(found(fewest, undefined, circles), 1);
});

test("labels counts the looks that are sure to tell all, whatever comes", () => {
  const four = ["R R", "B B", "R B", "G G"];
  assert.equal(found(fewest, boxes(...four)), 3);
  assert.equal(found(fewest, undefined, gridOf(...four)), 3);
  assert.equal(found(where, boxes(...four)), "from no box one thing always tells all");
  assert.equal(found(open, boxes("a", "b", "c", "d", "e")), 3);
  assert.equal(found(fewest, boxes("a", "b", "c", "d", "e")), 3);
  assert.equal(found(open, boxes("a", "b", "c")), 1);
  assert.equal(
    found(where, boxes("a", "b", "c")),
    "one thing tells all from several boxes: a, b, c",
  );
  // Labels that name more or fewer things are read by all but the count of things taken out.
  assert.equal(found(open, boxes("a", "b b", "c")), 1);
});

test("labels stops a search that is too long", () => {
  const long = boxes("a a c d", "a b c e", "a b f e", "g c d e", "b c h e");
  assert.equal(found(fewest, long), "the search for the fewest looks is longer than 100000 steps");
});

/** wrong lists every order of the boxes' contents with none at its own label. */
function wrong(size: number): number[][] {
  const out: number[][] = [];
  const walk = (way: number[]): void => {
    if (way.length === size) out.push(way);
    else for (let k = 0; k < size; k++) if (k !== way.length && !way.includes(k)) walk([...way, k]);
  };
  walk([]);
  return out;
}

test("labels agrees with a plain search of what each look can show", () => {
  const next = lot(13);
  for (let round = 0; round < 60; round++) {
    const size = 3 + next(2);
    const holds = Array.from({ length: size }, () => [..."ab"].map(() => "RBG"[next(3)]!));
    const keys = holds.map((h) => h.toSorted().join(" "));
    if (new Set(keys).size < size) continue;
    const ways = wrong(size);
    /** The most things that must come out, when what has come out of each box is known. */
    const need = (left: number[][], out: string[][], most: number): number => {
      if (left.length <= 1) return 0;
      let best = most;
      for (let box = 0; box < size && best > 1; box++) {
        let worst = 0;
        for (const thing of "RBG") {
          const taken = [...out[box]!, thing];
          const now = left.filter((way) => {
            const rest = [...holds[way[box]!]!];
            return taken.every((t) => {
              const at = rest.indexOf(t);
              if (at >= 0) rest.splice(at, 1);
              return at >= 0;
            });
          });
          if (now.length === 0) continue;
          worst = Math.max(
            worst,
            1 +
              need(
                now,
                out.map((o, b) => (b === box ? taken : o)),
                best - 1,
              ),
          );
        }
        if (worst > 0) best = Math.min(best, worst);
      }
      return best;
    };
    const givens = boxes(...keys);
    const label = keys.join(", ");
    const none = holds.map(() => []);
    assert.equal(found(fewest, givens), need(ways, none, 2 * size), label);
    const telling = keys.filter((_, box) =>
      [..."RBG"].every((t) => ways.filter((way) => holds[way[box]!]!.includes(t)).length <= 1),
    );
    const answer = found(where, givens);
    if (telling.length === 1) assert.equal(answer, telling[0], label);
    else assert.match(String(answer), /^from no box|^one thing tells all from several/, label);
  }
});

test("labels refuses what it does not read, each with its path", () => {
  const bad = (givens?: unknown, scene?: unknown, question: object = where) =>
    refused(question, givens, scene);
  assert.match(bad()[0]!, /^givens: must hold the boxes, as /);
  assert.deepEqual(bad(boxes("a", "b")), ["givens.boxes: must hold at least 3"]);
  assert.deepEqual(bad({ boxes: [5, { label: "", holds: [] }, { label: "c", holds: ["c"] }] }), [
    'givens.boxes[0]: must be a box, as {"label": "two red", "holds": ["red", "red"]}',
    "givens.boxes[1].label: must be a text",
    "givens.boxes[1].holds: must hold at least 1",
  ]);
  assert.deepEqual(bad(boxes("a b", "b a", "c")), [
    "givens.boxes[1]: names the same things as another label",
  ]);
  const named = boxes("a", "b", "c");
  named.boxes[2]!.label = "a";
  assert.deepEqual(bad(named), ["givens.boxes[2]: has the name of another box"]);
  assert.deepEqual(bad(boxes("a", "b b", "c"), undefined, fewest), [
    "givens.boxes[1]: names 2 things, and the first 1; fewest-looks takes things out of boxes that hold as many",
  ]);
  assert.deepEqual(refused({ ...where, open: true }, boxes("a", "b", "c")), [
    "question.open: not a member of a question where-to-look",
  ]);
  assert.deepEqual(refused({ ...fewest, open: 2 }, boxes("a", "b", "c")), [
    "question.open: must be true or false",
  ]);
  const drawn = gridOf("R R", "B B", "R B");
  assert.deepEqual(bad(boxes("a", "b", "c"), drawn), [
    "givens: the scene shows the boxes, and labels takes no more",
  ]);
  const grid = (more: object) => bad(undefined, { ...drawn, ...more });
  assert.deepEqual(grid({ rowLabels: ["1", "2"] }), [
    "rowLabels: labels reads the columns, their names and their cells alone",
  ]);
  assert.deepEqual(grid({ colLabels: undefined }), ["colLabels: must name the box of each column"]);
  assert.deepEqual(bad(undefined, gridOf("R R", "B B")), [
    "cells: labels reads 3 to 5 columns, a box each",
  ]);
  const red = { thing: { ball: "red" } };
  const tall = [0, 1, 2, 3, 4].map(() => [red, red, red]);
  assert.deepEqual(grid({ cells: tall }), [
    "cells: labels reads at most 4 rows, a thing of each box in each",
  ]);
  assert.deepEqual(grid({ cells: [["red", red, { thing: "animal.cat" }]] }), [
    'cells[0][0]: must be a coloured circle or ball, as {"thing": {"ball": "red"}}, or empty',
    'cells[0][2]: must be a coloured circle or ball, as {"thing": {"ball": "red"}}, or empty',
  ]);
  const blue = { thing: { ball: "blue" } };
  assert.deepEqual(
    grid({
      cells: [
        ["", red, null],
        [null, red, blue],
      ],
    }),
    ["cells: the column A holds nothing"],
  );
});
