import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { type BlocksScene, blocks, inBox } from "../src/kinds/blocks.ts";
import {
  acrossOf,
  cornersOfTriangle,
  linesOf,
  pictureOfBlocks,
  readable,
  shownOf,
  sizeOf,
  unitsOf,
  viewKey,
  viewOf,
  wholly,
} from "../src/kinds/blocks-parts.ts";
import { faces, tones, triangles } from "../src/kinds/cubes.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { check, describe, render } from "../src/render.ts";
import { drawnWords, examples, latin, texts } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  blocks.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = blocks.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: faces, unit lines, edges, walls, rims, tags, squares. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;

type Xyz = [number, number, number];
const block = (at: Xyz, size?: Xyz, more: object = {}) => ({
  at,
  ...(size ? { size } : {}),
  ...more,
});
const table = (...b: unknown[]): Obj => ({ kind: "blocks", blocks: b });

/** A box with a blue bar painted on top in it and a red brick A beside it. */
const boxed: Obj = {
  kind: "blocks",
  box: [3, 2, 2],
  blocks: [
    block([0, 0, 0], [3, 1, 1], { color: "blue", painted: ["top"] }),
    block([4, 1, 0], [2, 1, 1], { color: "red", label: "A" }),
  ],
};
const die = {
  kind: "blocks",
  room: [3, 2, 2],
  blocks: [{ at: [0, 0, 0], die: { top: 1, front: 2, right: 3 } }],
};

test("every example scene passes the check, keeps its size and draws the same bytes twice", () => {
  const scenes = examples("blocks") as Obj[];
  assert.ok(scenes.length >= 24);
  for (const [i, s] of scenes.entries()) {
    const a = paint(s);
    assert.ok(a.width <= 640 && a.height <= 464, `example ${i}: ${a.width} by ${a.height}`);
    assert.equal(a.svg, paint(structuredClone(s)).svg, `example ${i}`);
  }
});

test("each face of a cube in sight is drawn once, the unit lines only on a ruled block", () => {
  const one = paint(table(block([0, 0, 0])));
  assert.equal(drawn(one.svg, "face"), 3);
  assert.equal(drawn(one.svg, "edge"), 1);
  for (const none of ["unit", "wall", "rule", "rim", "label"])
    assert.equal(drawn(one.svg, none), 0);
  // A bar of two cubes: two on top, two in front, one on the right, and one line between them.
  const bar = paint(table(block([0, 0, 0], [2, 1, 1], { color: "red", cubes: true }))).svg;
  assert.equal(drawn(bar, "face"), 5);
  assert.equal(drawn(bar, "unit"), 1);
  assert.equal(drawn(paint(table(block([0, 0, 0], [2, 1, 1]))).svg, "unit"), 0);
  // The box: floor and two walls ruled, its glass rims over the blocks in it, the tags over all.
  const box = paint(boxed).svg;
  assert.equal(drawn(box, "wall"), 3);
  assert.equal(drawn(box, "rule"), 1);
  assert.equal(drawn(box, "face"), 12);
  assert.equal(drawn(box, "rim"), 1);
  assert.equal(drawn(box, "label"), 1);
  assert.ok(box.includes(">A</text>"));
  assert.ok(box.indexOf('class="face"') < box.indexOf('class="rim"'));
  assert.ok(box.indexOf('class="rim"') < box.indexOf('class="label"'));
  // Painted on top alone: the top in its colour, the front and the right plain white.
  assert.ok(box.includes(`fill="${tones("blue").top}"`));
  assert.ok(box.includes(`fill="${tones("white").front}"`));
  assert.ok(!box.includes(`fill="${tones("blue").front}"`));
  // A room has walls and no rims; a die shows its pips, 1, 2 and 3 of them.
  const room = paint(die).svg;
  assert.equal(drawn(room, "wall"), 3);
  assert.equal(drawn(room, "rim"), 0);
  assert.equal(room.split("<circle").length - 1, 6);
});

test("a view draws the squares the blocks fill, outlined where they end", () => {
  const top = paint({ ...table(block([0, 0, 0], [2, 1, 1]), block([1, 1, 0])), show: "top" });
  assert.equal(drawn(top.svg, "square"), 1);
  assert.equal(drawn(top.svg, "edge"), 1);
  const squares = /d="([^"]*)" fill="[^"]*" stroke="[^"]*" stroke-width="1.5" class="square"/.exec(
    top.svg,
  )![1]!;
  assert.equal(squares.split("Z").length - 1, 3);
  assert.deepEqual([top.width, top.height], [104, 104]);
  // The view of a lone cube is one square, as big as a view draws it.
  const lone = paint({ ...table(block([3, 2, 0])), show: "front" });
  assert.deepEqual([lone.width, lone.height], [64, 64]);
});

test("the words say the box or the room, every block, its size, place and marks, never a count", () => {
  assert.equal(
    blocks.describe(boxed),
    "A box 3 wide, 2 deep and 2 high, open at the top, its floor and its back and left walls ruled into squares of side 1, its front and right walls of glass; x runs to the right, y toward the front and z up, from its back left corner on the floor. In the box: a blue block 3 wide, 1 deep and 1 high at (0, 0, 0), painted on the top, the other faces plain white. Beside the box, on its right: a red block 2 wide, 1 deep and 1 high at (4, 1, 0), labelled A.",
  );
  assert.equal(
    blocks.describe(die),
    "The corner of a room: a floor 3 by 2 and its back and left walls 2 high, ruled into squares of side 1; x runs to the right, y toward the front and z up, from the corner on the floor. In the corner: a die at (0, 0, 0) showing 1 on top, 2 in front and 3 on the right.",
  );
  assert.equal(
    blocks.describe(
      table(
        block([0, 0, 0], [3, 3, 3], {
          color: "red",
          cubes: true,
          painted: ["top", "bottom", "front", "back", "left", "right"],
        }),
        block([3, 0, 0], undefined, { color: "orange", label: "B" }),
      ),
    ),
    "Blocks on a table; x runs to the right, y toward the front and z up, each block from its back left corner at the bottom. On the table: a red block 3 wide, 3 deep and 3 high at (0, 0, 0), ruled into cubes of side 1, painted on all six faces; an orange cube of side 1 at (3, 0, 0), labelled B.",
  );
  assert.equal(
    blocks.describe({ ...table(block([0, 0, 0], [2, 1, 1]), block([1, 1, 0])), show: "top" }),
    "The blocks seen from above: a flat shape of 3 squares of side 1, row by row from the top, the squares counted from the left: row 1, squares 1 to 2; row 2, square 2.",
  );
  assert.equal(
    blocks.describe({
      ...table(block([0, 0, 0], [1, 1, 3]), block([0, 2, 0]), block([0, 4, 0], [1, 1, 2])),
      show: "right",
    }),
    "The blocks seen from the right: a flat shape of 6 squares of side 1, row by row from the top, the squares counted from the left: row 1, square 5; row 2, squares 1 and 5; row 3, squares 1, 3 and 5.",
  );
  assert.match(
    blocks.describe({ ...table(block([0, 0, 0])), show: "front" }),
    /^The blocks seen from the front: a flat shape of 1 square of side 1, .*: row 1, square 1\.$/,
  );
  // The volume, the pips out of sight and the views of the gallery's scenes are never said.
  const gallery = examples("blocks") as Obj[];
  assert.doesNotMatch(blocks.describe(gallery[4]!), /24/);
  assert.doesNotMatch(blocks.describe(gallery[9]!), /39/);
  for (const s of gallery.filter((g) => g.show === undefined))
    assert.doesNotMatch(blocks.describe(s), /seen from|volume|pips/);
});

test("every limit refuses with its path", () => {
  const cube = block([0, 0, 0]);
  const cases: [Obj, string][] = [
    [{ ...table(cube), colour: "red" }, "scene.colour: not a member of this kind"],
    [{ kind: "blocks", blocks: "cube" }, "blocks: must be a list"],
    [{ kind: "blocks", blocks: [] }, "blocks: must hold at least 1"],
    [
      table(...Array.from({ length: 25 }, (_, i) => block([i % 5, Math.floor(i / 5), 0]))),
      "blocks: must hold at most 24",
    ],
    [table("cube"), 'blocks[0]: must be a block, as {"at": [0, 0, 0], "size": [2, 1, 1]}'],
    [table({ ...cube, weight: 2 }), "blocks[0].weight: not a member of a block"],
    [table({ at: [0, 0] }), "blocks[0].at: must be three whole numbers, as [1, 2, 0]"],
    [table({ at: [12, 0, 0] }), "blocks[0].at[0]: must be from 0 to 11"],
    [table({ at: [0, 0.5, 0] }), "blocks[0].at[1]: must be a whole number"],
    [table(block([0, 0, 0], [9, 1, 1])), "blocks[0].size[0]: must be from 1 to 8"],
    [table(block([0, 0, 0], [1, 1, 0])), "blocks[0].size[2]: must be from 1 to 8"],
    [table({ ...cube, color: "teal" }), "blocks[0].color: must be a colour"],
    [table({ ...cube, label: "ABCD" }), "blocks[0].label: at most 3 characters"],
    [table({ ...cube, cubes: "yes" }), "blocks[0].cubes: must be true or false"],
    [table({ ...cube, color: "red", painted: "top" }), "blocks[0].painted: must be a list"],
    [table({ ...cube, color: "red", painted: [] }), "blocks[0].painted: must hold at least 1"],
    [
      table({ ...cube, color: "red", painted: ["top", "side"] }),
      "blocks[0].painted[1]: must be one of top, bottom, front, back, left, right",
    ],
    [
      table({ ...cube, color: "red", painted: ["top", "top"] }),
      "blocks[0].painted[1]: names top twice",
    ],
    [
      table({ ...cube, painted: ["top"] }),
      "blocks[0].painted: white paint does not show; give the block a colour",
    ],
    [
      table({ ...cube, die: {} }),
      'blocks[0].die: must give the pips of any of top, front and right, as {"top": 3}',
    ],
    [table({ ...cube, die: { back: 3 } }), "blocks[0].die.back: not a member of a die"],
    [table({ ...cube, die: { top: 7 } }), "blocks[0].die.top: must be from 1 to 6"],
    [
      table({ ...cube, die: { top: 1, front: 6, right: 2 } }),
      "blocks[0].die.front: 6 and 1 cannot meet at a corner of a die, whose opposite faces make 7",
    ],
    [
      table({ ...cube, die: { top: 2, front: 2, right: 3 } }),
      "blocks[0].die.front: 2 and 2 cannot meet at a corner of a die, whose opposite faces make 7",
    ],
    [
      table({ at: [0, 0, 0], size: [2, 1, 1], die: { top: 1, front: 2, right: 3 } }),
      "blocks[0].die: a die is a cube of side 1",
    ],
    [
      table({ ...cube, color: "red", die: { top: 1, front: 2, right: 3 } }),
      "blocks[0].die: a die is white, plain and whole; leave out color, painted and cubes",
    ],
    [{ ...table(cube), box: [9, 1, 1] }, "box[0]: must be from 1 to 8"],
    [{ ...table(cube), room: [2, 2] }, "room: must be three whole numbers, as [1, 2, 0]"],
    [
      { ...table(cube), box: [2, 2, 2], room: [2, 2, 2] },
      "room: a scene has a box or a room, not both",
    ],
    [{ ...table(cube), show: "side" }, "show: must be one of picture, front, right, top"],
    [
      { ...table(cube), box: [2, 2, 2], show: "top" },
      "show: a view shows the blocks alone; leave the box or the room out",
    ],
    [
      { ...table({ ...cube, label: "A" }), show: "front" },
      "blocks[0].label: a view draws only the squares the blocks fill",
    ],
    [
      { ...table({ ...cube, die: { top: 1, front: 2, right: 3 } }), show: "right" },
      "blocks[0].die: a view draws only the squares the blocks fill",
    ],
    [table(block([0, 0, 0], [2, 1, 1]), block([1, 0, 0])), "blocks[1]: overlaps blocks[0]"],
    [
      table(block([0, 0, 0], [8, 8, 8]), block([8, 0, 0])),
      "blocks: at most 512 cubes of side 1 in all",
    ],
    [
      table(cube, block([1, 0, 1])),
      "blocks[1]: hangs in the air; stand it on the floor or on a block",
    ],
    [
      { ...table(block([2, 0, 0], [2, 1, 1])), box: [3, 2, 2] },
      "blocks[0]: lies across a wall of the box; put it in the box or beside it, on its right",
    ],
    [
      { ...table(block([0, 0, 0], [1, 1, 3])), box: [3, 2, 2] },
      "blocks[0]: lies across a wall of the box; put it in the box or beside it, on its right",
    ],
    [
      { ...table(block([4, 1, 0], [1, 1, 2])), box: [3, 2, 2] },
      "blocks[0]: stands in front of the box in the picture; lay it lower or further right",
    ],
    [
      { ...table(block([2, 0, 0], [2, 1, 1])), room: [3, 2, 2] },
      "blocks[0]: does not fit in the room",
    ],
    [
      table(
        block([0, 0, 0], [1, 1, 8]),
        block([0, 0, 8], [1, 1, 8]),
        block([11, 11, 0], [8, 8, 1]),
      ),
      "blocks: they spread too far to draw; keep them closer together",
    ],
    [
      table(cube, block([1, 1, 0], [1, 1, 2])),
      "blocks[0]: is hidden behind other blocks; a block in the scene is in sight",
    ],
    [
      table({ ...cube, die: { top: 3, front: 1, right: 2 } }, block([0, 1, 0])),
      "blocks[0].die.front: the front face is not wholly in sight; give pips only to faces in sight",
    ],
    [
      table({ ...cube, die: { top: 3 } }),
      "blocks[0].die: the front face is in sight; give its pips",
    ],
    [
      table({ ...cube, label: "A" }, block([1, 1, 0]), block([0, 0, 1])),
      "blocks[0].label: no face of the block is wholly in sight to carry it",
    ],
    [
      table(
        { ...cube, label: "A" },
        block([1, 0, 0], undefined, { label: "B" }),
        block([11, 0, 0], [8, 1, 1]),
      ),
      "blocks[1].label: its tag overlaps the tag of blocks[0]",
    ],
  ];
  for (const [s, problem] of cases)
    assert.ok(refuse(s).includes(problem), `${problem}\n${refuse(s).join("\n")}`);
  // Laid flat beside the box, a brick hides none of it; a tall one does, nearer than its height.
  assert.deepEqual(refuse({ ...table(block([4, 1, 0], [2, 1, 1])), box: [3, 2, 2] }), []);
  assert.deepEqual(refuse({ ...table(block([5, 0, 0], [1, 1, 2])), box: [3, 2, 2] }), []);
  // A view may hide a block behind another: it draws the squares alone.
  assert.deepEqual(refuse({ ...table(cube, block([1, 1, 0], [1, 1, 2])), show: "front" }), []);
});

test("a block tells its size when two of its faces are wholly in sight", () => {
  // A tower at the back left and a cube in front of it: the tower shows its top and its right.
  const two = [block([0, 0, 0], [1, 1, 3]), block([0, 1, 0])];
  const shown = shownOf(two, pictureOfBlocks(two));
  assert.deepEqual(shown[0], {
    top: { shown: 2, all: 2 },
    front: { shown: 4, all: 6 },
    right: { shown: 6, all: 6 },
  });
  assert.ok(readable(shown[0]!) && readable(shown[1]!));
  assert.ok(wholly(shown[0]!, "right") && !wholly(shown[0]!, "front"));
  // A block on its right and a cube in front of that leave the tower its top alone whole.
  const three = [block([0, 0, 0], [1, 1, 3]), block([1, 0, 0], [1, 1, 2]), block([1, 1, 0])];
  const hidden = shownOf(three, pictureOfBlocks(three));
  assert.ok(!readable(hidden[0]!));
  assert.ok(wholly(hidden[0]!, "top"));
  assert.ok(readable(hidden[1]!) && readable(hidden[2]!));
});

test("the triangles of the picture: their corners, their neighbours and the lines between faces", () => {
  // Each side of a triangle is shared with the triangle across it, which names it back.
  for (const face of faces)
    for (const name of triangles({ x: 1, y: 2, z: 0 }, face)) {
      const corners = cornersOfTriangle(name).map((c) => String(c));
      acrossOf(name).forEach((other, i) => {
        assert.ok(acrossOf(other).includes(name), `${name} and ${other}`);
        const theirs = cornersOfTriangle(other).map((c) => String(c));
        assert.ok(theirs.includes(corners[i]!) && theirs.includes(corners[(i + 1) % 3]!));
      });
    }
  // A cube's outline is a hexagon and three lines inside it between its faces: nine sides.
  const one = pictureOfBlocks([block([0, 0, 0])]);
  assert.equal(linesOf(one, () => false).length, 9);
  // A bar of two ruled cubes adds the lines between them on its top and its front.
  const bar = pictureOfBlocks([block([0, 0, 0], [2, 1, 1])]);
  const ruled = linesOf(bar, () => true);
  assert.equal(ruled.filter((l) => l.kind === "unit").length, 2);
  assert.equal(linesOf(bar, () => false).filter((l) => l.kind === "unit").length, 0);
  // Two blocks side by side part where one ends and the other begins.
  const pair = pictureOfBlocks([block([0, 0, 0]), block([1, 0, 0])]);
  assert.equal(linesOf(pair, () => false).length, linesOf(bar, () => false).length + 2);
});

test("the views from the front, the right and above, and the box or room a block lies in", () => {
  const building = [
    block([0, 0, 0], [3, 2, 1]),
    block([0, 0, 1], [1, 1, 2]),
    block([2, 0, 1], [1, 2, 1]),
  ];
  assert.equal(viewKey(viewOf(building, "front")), "0,0 0,1 0,2 1,2 2,1 2,2");
  assert.equal(viewKey(viewOf(building, "right")), "0,1 0,2 1,0 1,1 1,2");
  assert.equal(viewKey(viewOf(building, "top")), "0,0 0,1 1,0 1,1 2,0 2,1");
  // A view is the same wherever the blocks stand.
  const moved = building.map((b) => ({ ...b, at: [b.at[0] + 4, b.at[1] + 3, b.at[2]] as Xyz }));
  assert.equal(viewKey(viewOf(moved, "front")), viewKey(viewOf(building, "front")));
  assert.deepEqual(sizeOf(block([0, 0, 0])), [1, 1, 1]);
  assert.equal(unitsOf(block([1, 2, 3], [2, 2, 2])).length, 8);
  assert.ok(inBox(block([0, 0, 0], [3, 2, 2]) as BlocksScene["blocks"][number], [3, 2, 2]));
  assert.ok(!inBox(block([1, 0, 0], [3, 2, 2]) as BlocksScene["blocks"][number], [3, 2, 2]));
});

test("the glass box to fill is said in Russian: the box, each block, never the cubes missing", () => {
  const scene: Obj = {
    kind: "blocks",
    box: [4, 3, 3],
    blocks: [
      block([0, 0, 0], [4, 3, 1], { color: "blue", cubes: true }),
      block([0, 0, 1], [2, 1, 1], { color: "orange", cubes: true }),
    ],
  };
  const words = describe(scene, { lang: "ru" });
  assert.equal(
    words,
    "Коробка шириной 4, глубиной 3 и высотой 3, открытая сверху; её дно, задняя и левая стенки расчерчены на квадраты со стороной 1, передняя и правая стенки стеклянные; место блока — его задний левый нижний угол (x, y, z): x — вправо, y — к передней стороне, z — вверх, от заднего левого угла коробки на дне. В коробке: синий блок шириной 4, глубиной 3 и высотой 1 на месте (0, 0, 0), расчерчен на кубики со стороной 1; оранжевый блок шириной 2, глубиной 1 и высотой 1 на месте (0, 0, 1), расчерчен на кубики со стороной 1.",
  );
  assert.doesNotMatch(words, /14|22|36/);
});

test("a room, a table, dice, paint, labels and views are said in Russian", () => {
  const ru = (scene: Obj) => describe(scene, { lang: "ru" });
  assert.equal(
    ru(die),
    "Угол комнаты: пол 3 на 2, задняя и левая стены высотой 2, всё расчерчено на квадраты со стороной 1; место блока — его задний левый нижний угол (x, y, z): x — вправо, y — к передней стороне, z — вверх, от угла на полу. В углу: игральный кубик на месте (0, 0, 0), точек на гранях: сверху 1, спереди 2 и справа 3.",
  );
  assert.match(
    ru(boxed),
    /В коробке: синий блок шириной 3, глубиной 1 и высотой 1 на месте \(0, 0, 0\), покрашена верхняя грань, остальные грани белые\. Рядом с коробкой, справа: красный блок .* на месте \(4, 1, 0\), подпись A\.$/,
  );
  const sides = ["top", "bottom", "front", "back", "left", "right"];
  assert.equal(
    ru(
      table(
        block([0, 0, 0], [2, 2, 2], { color: "red", cubes: true, painted: sides }),
        block([2, 0, 0], undefined, { color: "green", painted: ["front", "right"], label: "Tom" }),
        { at: [3, 0, 0], label: "B", die: { top: 1, front: 2, right: 3 } },
      ),
    ),
    "Блоки на столе; место блока — его задний левый нижний угол (x, y, z): x — вправо, y — к передней стороне, z — вверх. На столе: красный блок шириной 2, глубиной 2 и высотой 2 на месте (0, 0, 0), расчерчен на кубики со стороной 1, покрашены все шесть граней; зелёный кубик со стороной 1 на месте (2, 0, 0), покрашены грани: передняя и правая, остальные грани белые, подпись Том; игральный кубик на месте (3, 0, 0), точек на гранях: сверху 1, спереди 2 и справа 3, подпись B.",
  );
  assert.equal(
    ru({
      ...table(block([0, 0, 0], [1, 1, 3]), block([0, 2, 0]), block([0, 4, 0], [1, 1, 2])),
      show: "right",
    }),
    "Блоки, вид справа: плоская фигура из 6 квадратов со стороной 1, по рядам сверху вниз, квадраты в ряду считаются слева: ряд 1 — квадрат 5; ряд 2 — квадраты 1 и 5; ряд 3 — квадраты 1, 3 и 5.",
  );
  assert.match(
    ru({ ...table(block([0, 0, 0], [2, 1, 1]), block([1, 1, 0])), show: "top" }),
    /^Блоки, вид сверху: плоская фигура из 3 квадратов .*: ряд 1 — квадраты 1–2; ряд 2 — квадрат 2\.$/,
  );
  assert.match(
    ru({ ...table(block([0, 0, 0])), show: "front" }),
    /^Блоки, вид спереди: плоская фигура из 1 квадрата /,
  );
});

test("every example draws and says itself in Russian, its words as many blocks as the scene", () => {
  for (const [i, scene] of (examples("blocks") as Obj[]).entries()) {
    const drawn = render(scene, noto, { lang: "ru", texts });
    assert.deepEqual(latin(drawn.alt), [], `example ${i}`);
    assert.deepEqual(latin(drawnWords(drawn.svg).join(" ")), [], `example ${i}`);
    if (scene.show === undefined && scene.blocks)
      assert.equal(
        drawn.alt.split("на месте (").length - 1,
        (scene.blocks as unknown[]).length,
        `example ${i}`,
      );
  }
});

test("a label is drawn in the picture's language, and refused where its words do not fit", () => {
  const pair = table(
    block([0, 0, 0], undefined, { label: "Tom" }),
    block([1, 0, 0], undefined, { label: "Ben" }),
  );
  assert.deepEqual(drawnWords(render(pair, noto, { lang: "ru" }).svg), ["Том", "Бен"]);
  assert.deepEqual(drawnWords(render(pair, noto).svg), ["Tom", "Ben"]);
  const long = { lang: "ru", texts: { Tom: "Тимофей", Ben: "Бенджамин" } } as const;
  assert.deepEqual(check(pair, long), ["blocks[0].label: too long in ru for the picture"]);
  const near = table(
    block([1, 0, 0], undefined, { label: "Tom" }),
    block([0, 1, 0], undefined, { label: "Ben" }),
    block([11, 0, 0], [8, 1, 1]),
  );
  assert.deepEqual(check(near, { lang: "ru" }), []);
  assert.deepEqual(check(near, { lang: "ru", texts: { Tom: "Томас", Ben: "Бенджи" } }), [
    "blocks[1].label: its tag overlaps the tag of blocks[0]",
    "blocks[1].label: too long in ru for the picture",
  ]);
});
