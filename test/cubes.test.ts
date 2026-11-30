import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { cubes, cubesOf, faces, sight, tones } from "../src/kinds/cubes.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";

function check(scene: Obj): string[] {
  const problems: string[] = [];
  cubes.check(scene, problems);
  return problems;
}

function draw(scene: Obj): string {
  assert.deepEqual(check(scene), []);
  const pen = new Pen();
  const { width, height } = cubes.draw(scene, pen);
  assert.ok(width <= 640 && height > 0, `size ${width} × ${height}`);
  return pen.markup();
}

/** fills counts the faces drawn in a fill. */
function fills(svg: string, fill: string): number {
  return svg.split(`fill="${fill}"`).length - 1;
}

const white = tones("white");
const one = (structure: Obj): Obj => ({ kind: "cubes", structures: [structure] });

test("a staircase shows the top of every stack and only the faces in sight", () => {
  const svg = draw(
    one({
      heights: [
        [3, 2, 1],
        [2, 1, 0],
        [1, 0, 0],
      ],
    }),
  );
  assert.equal(fills(svg, white.top), 6);
  assert.equal(fills(svg, white.front), 6);
  assert.equal(fills(svg, white.right), 6);
});

test("a tower shows one top and a front and a right side for every cube", () => {
  const scene = one({
    cubes: [0, 1, 2, 3, 4].map((z) => ({ at: [0, 0, z], color: z % 2 ? "yellow" : "red" })),
  });
  const svg = draw(scene);
  assert.equal(fills(svg, tones("red").top), 1);
  assert.equal(fills(svg, tones("yellow").top), 0);
  assert.equal(fills(svg, tones("red").front), 3);
  assert.equal(fills(svg, tones("yellow").right), 2);
  assert.match(
    cubes.describe(scene),
    /one stack of 5 cubes; from the bottom up: red, yellow, red, yellow, red/,
  );
  assert.match(cubes.describe(scene), /3 red cubes and 2 yellow cubes/);
});

test("a cube hidden inside a block draws no face, and each face drawn is in sight", () => {
  const block = one({
    heights: [
      [2, 2],
      [2, 2],
    ],
  });
  const svg = draw(block);
  assert.equal(fills(svg, white.top) + fills(svg, white.front) + fills(svg, white.right), 12);
  for (const scene of [
    block,
    one({
      heights: [
        [1, 3],
        [2, 0],
        [1, 1],
      ],
    }),
    one({
      cubes: [
        [0, 0, 0],
        [0, 0, 1],
        [1, 0, 1],
        [2, 0, 1],
        [2, 0, 0],
      ],
    }),
  ]) {
    const st = (scene.structures as Obj[])[0]!;
    const all = cubesOf(st);
    const seen = sight(all);
    const drawn = draw(scene);
    for (const face of faces) {
      const shown = seen.filter((s) => s[face] > 0).length;
      assert.equal(fills(drawn, white[face]), shown, face);
    }
  }
});

test("a mark is drawn once on its face, and the words say where", () => {
  const scene = one({
    heights: [[1, 2, 3]],
    color: "green",
    marks: [{ cube: [2, 0, 2], face: "top", thing: "animal.ladybug" }],
  });
  const svg = draw(scene);
  assert.equal(svg.split('href="#e1f41e"').length - 1, 1);
  assert.match(cubes.describe(scene), /the number of cubes in each place: 1, 2, 3/);
  assert.match(
    cubes.describe(scene),
    /On the top face of the cube at row 1, place 3, level 3: a ladybug/,
  );
});

test("every limit refuses with its path", () => {
  const row = (k: number) => Array.from({ length: k }, (_, x) => [x % 10, Math.floor(x / 10), 0]);
  const cases: [Obj, string][] = [
    [one({ cubes: row(31) }), "structures[0].cubes: must hold at most 30"],
    [one({ heights: [[9, 9, 9, 9]] }), "structures[0].heights: at most 30 cubes in a structure"],
    [one({ cubes: [[10, 0, 0]] }), "structures[0].cubes[0][0]: must be from 0 to 9"],
    [
      one({ cubes: [[0, 0]] }),
      "structures[0].cubes[0]: must be [x, y, z], three whole numbers from 0 to 9",
    ],
    [
      one({
        cubes: [
          [0, 0, 0],
          [0, 0, 0],
        ],
      }),
      "structures[0].cubes[1]: the same place as structures[0].cubes[0]",
    ],
    [
      one({ cubes: [[0, 0, 1]] }),
      "structures[0].cubes: the lowest cube must stand on the table, at z 0",
    ],
    [
      one({
        cubes: [
          [0, 0, 0],
          [2, 0, 0],
        ],
      }),
      "structures[0].cubes[1]: the cubes of a structure must hold together face to face; this one is apart",
    ],
    [
      one({ cubes: [[0, 0, 0]], heights: [[1]] }),
      "structures[0]: must give either cubes or heights",
    ],
    [one({}), "structures[0]: must give either cubes or heights"],
    [one({ heights: [[0]] }), "structures[0].heights: must hold at least 1 cube"],
    [
      one({ heights: [[1]], color: "teal" }),
      "structures[0].color: must be a colour: red, orange, yellow, green, blue, purple, pink, brown, gray, white, black",
    ],
    [one({ heights: [[1]], label: "a long label" }), "structures[0].label: at most 10 characters"],
    [one({ heights: [[1]], size: 3 }), "structures[0].size: not a member of this kind"],
    [
      one({ heights: [[2]], marks: [{ cube: [0, 0, 0], face: "top", thing: "fruit.pear" }] }),
      "structures[0].marks[0].face: the top face of the cube at [0, 0, 0] is not wholly in sight; marks go on a face no cube covers",
    ],
    [
      one({ heights: [[1, 2]], marks: [{ cube: [0, 0, 0], face: "right", thing: "fruit.pear" }] }),
      "structures[0].marks[0].face: the right face of the cube at [0, 0, 0] is not wholly in sight; marks go on a face no cube covers",
    ],
    [
      one({ heights: [[1]], marks: [{ cube: [1, 0, 0], face: "top", thing: "fruit.pear" }] }),
      "structures[0].marks[0].cube: no cube of the structure at [1, 0, 0]",
    ],
    [
      one({ heights: [[1]], marks: [{ cube: [0, 0, 0], face: "back", thing: "fruit.pear" }] }),
      "structures[0].marks[0].face: must be one of top, front, right",
    ],
    [
      { kind: "cubes", structures: Array.from({ length: 5 }, () => ({ heights: [[1]] })) },
      "structures: must hold at most 4",
    ],
    [
      { kind: "cubes", structures: Array.from({ length: 4 }, () => ({ cubes: row(10) })) },
      "structures: too big to draw side by side with cubes of at least 18 pixels; use fewer structures, or narrower or lower ones",
    ],
  ];
  for (const [scene, problem] of cases)
    assert.ok(check(scene).includes(problem), `${problem}\n got ${check(scene).join("\n")}`);
});

test("the examples pass the check and draw", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/cubes.json"), "utf8"),
  ) as Obj[];
  assert.ok(scenes.length >= 10);
  for (const scene of scenes) draw(scene);
});
