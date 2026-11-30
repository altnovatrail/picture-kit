import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { die } from "../src/kinds/die.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";

function check(scene: Obj): string[] {
  const problems: string[] = [];
  die.check(scene, problems);
  return problems;
}

function draw(scene: Obj): string {
  assert.deepEqual(check(scene), []);
  const pen = new Pen();
  const { width } = die.draw(scene, pen);
  assert.ok(width <= 640, `width ${width}`);
  return pen.markup();
}

const pips = (svg: string) => svg.split("<circle").length - 1;

test("a die shows exactly the pips of its three faces", () => {
  for (const [top, front, right] of [
    [1, 2, 3],
    [6, 5, 4],
    [2, 6, 4],
    [5, 3, 1],
  ]) {
    const scene = { kind: "die", standard: true, dice: [{ top, front, right }] };
    assert.equal(pips(draw(scene)), top! + front! + right!);
    assert.equal(
      die.describe(scene),
      `A die showing ${top} pip${top === 1 ? "" : "s"} on top, ${front} pips on the front and ${right} pips on the right. Every die is a standard die: opposite faces add up to 7.`.replace(
        "1 pips",
        "1 pip",
      ),
    );
  }
});

test("flat faces show their pips, and a question mark shows none", () => {
  const scene = {
    kind: "die",
    arrows: true,
    dice: [{ face: 1 }, { face: 2 }, { face: 3 }, { face: "?" }, { face: 5 }, { face: 6 }],
  };
  const svg = draw(scene);
  assert.equal(pips(svg), 17);
  assert.equal(svg.split(">?</text>").length - 1, 1);
  assert.match(
    die.describe(scene),
    /^6 dice in a row, an arrow from each to the next\. Die 1: one face, flat, with 1 pip\./,
  );
  const view = { kind: "die", dice: [{ top: "?", front: 4, right: 5 }] };
  assert.equal(pips(draw(view)), 9);
});

test("one die rolling shows views that one standard die can show", () => {
  const scene = {
    kind: "die",
    standard: true,
    same: true,
    arrows: true,
    dice: [
      { top: 1, front: 2, right: 3 },
      { top: 4, front: 2, right: 1 },
      { top: "?", front: 2, right: 4 },
    ],
  };
  assert.deepEqual(check(scene), []);
  assert.match(die.describe(scene), /All the pictures show one and the same die\./);
});

test("invalid dice are refused with their paths", () => {
  const cases: [Obj, string][] = [
    [{ kind: "die", dice: [{ top: 7, front: 2, right: 3 }] }, "dice[0].top: must be from 1 to 6"],
    [{ kind: "die", dice: [{ face: 0 }] }, "dice[0].face: must be from 1 to 6"],
    [
      { kind: "die", dice: [{ face: "six" }] },
      'dice[0].face: must be a number of pips from 1 to 6, or "?"',
    ],
    [
      { kind: "die", dice: [{ top: 1, front: 2 }] },
      'dice[0].right: must be a number of pips from 1 to 6, or "?"',
    ],
    [{ kind: "die", dice: [{ face: 1, top: 2 }] }, "dice[0].top: not a member of this kind"],
    [
      { kind: "die", dice: [{ top: 2, front: 2, right: 3 }] },
      "dice[0].front: 2 shows on the top too; a die has each of 1 to 6 once",
    ],
    [
      { kind: "die", standard: true, dice: [{ top: 1, front: 6, right: 3 }] },
      "dice[0].front: 1 and 6 are opposite faces of a standard die, they never show together",
    ],
    [
      { kind: "die", standard: true, dice: [{ top: 2, front: 3, right: 4 }] },
      "dice[0].right: 3 and 4 are opposite faces of a standard die, they never show together",
    ],
    [
      {
        kind: "die",
        same: true,
        dice: [
          { top: 1, front: 2, right: 3 },
          { top: 1, front: 3, right: 2 },
        ],
      },
      "dice[1]: no one die shows this view and the views before it; with same, every view is of one die",
    ],
    [
      {
        kind: "die",
        same: true,
        standard: true,
        dice: [
          { top: 1, front: 2, right: 3 },
          { top: 4, front: 2, right: 6 },
        ],
      },
      "dice[1]: no one die, standard, shows this view and the views before it; with same, every view is of one die",
    ],
    [
      { kind: "die", dice: Array.from({ length: 7 }, () => ({ face: 1 })) },
      "dice: must hold at most 6",
    ],
    [{ kind: "die", dice: [] }, "dice: must hold at least 1"],
    [{ kind: "die", standard: "yes", dice: [{ face: 1 }] }, "standard: must be true or false"],
    [
      { kind: "die", dice: [{ face: 1, label: "far too long" }] },
      "dice[0].label: at most 10 characters",
    ],
  ];
  for (const [scene, problem] of cases)
    assert.ok(check(scene).includes(problem), `${problem}\n got ${check(scene).join("\n")}`);
});

test("the examples pass the check and draw", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/die.json"), "utf8"),
  ) as Obj[];
  assert.ok(scenes.length >= 8);
  for (const scene of scenes) draw(scene);
});
