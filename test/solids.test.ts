import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { outlineOf, place, type SolidsScene, solids } from "../src/kinds/solids.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { drawnWords, examples, latin } from "./uses.ts";

function checked(scene: Obj): string[] {
  const problems: string[] = [];
  solids.check(scene, problems);
  return problems;
}

function drawn(scene: Obj): string {
  assert.deepEqual(checked(scene), []);
  const pen = new Pen();
  const { width, height } = solids.draw(scene, pen);
  assert.ok(width <= 640 && height > 0, `size ${width} × ${height}`);
  return pen.markup();
}

function parts(svg: string, name: string): number {
  return svg.split(`class="${name}"`).length - 1;
}

function texts(svg: string): string[] {
  return [...svg.matchAll(/>([^<>]+)<\/text>/g)].map((m) => m[1]!);
}

const scene = (list: unknown[], more: Obj = {}): Obj => ({ kind: "solids", solids: list, ...more });

test("each solid draws the faces in sight, and with hidden its hidden edges dashed", () => {
  const cases: [Obj, number, number, number][] = [
    [{ shape: "cube" }, 3, 0, 3],
    [{ shape: "cuboid", size: [3, 2, 1] }, 3, 0, 3],
    [{ shape: "prism", sides: 3 }, 3, 0, 1],
    [{ shape: "prism", sides: 4 }, 3, 0, 3],
    [{ shape: "prism", sides: 5, size: [3, 2] }, 4, 0, 3],
    [{ shape: "prism", sides: 6 }, 4, 0, 5],
    [{ shape: "prism", sides: 3, lying: true }, 2, 0, 3],
    [{ shape: "prism", sides: 4, lying: true }, 3, 0, 3],
    [{ shape: "prism", sides: 6, lying: true, size: [3, 3] }, 4, 0, 5],
    [{ shape: "pyramid", sides: 3 }, 2, 0, 1],
    [{ shape: "pyramid" }, 2, 0, 3],
    [{ shape: "pyramid", sides: 6, size: [3, 3] }, 3, 0, 5],
    [{ shape: "cylinder" }, 0, 2, 1],
    [{ shape: "cylinder", lying: true }, 0, 2, 1],
    [{ shape: "cone" }, 0, 1, 1],
    [{ shape: "sphere" }, 0, 1, 1],
  ];
  for (const [solid, faces, round, hidden] of cases) {
    const svg = drawn(scene([solid], { hidden: true }));
    const what = JSON.stringify(solid);
    assert.equal(parts(svg, "face"), faces, `${what} faces`);
    assert.equal(parts(svg, "round"), round, `${what} round`);
    assert.equal(parts(svg, "hidden"), hidden, `${what} hidden`);
    assert.equal(parts(drawn(scene([solid])), "hidden"), 0, `${what} without hidden`);
  }
});

test("a solid stands in the middle of the top it names, and towers stand apart", () => {
  const placed = place(
    scene([
      { shape: "cube", size: 3 },
      { shape: "cylinder", size: [2, 2], on: 1 },
      { shape: "cone", size: [2, 2], on: 2 },
      { shape: "sphere" },
    ]) as unknown as SolidsScene,
  );
  const [cube, cylinder, cone, sphere] = placed;
  assert.deepEqual(
    [cube!.cx, cube!.y0 + cube!.d / 2, cube!.z0],
    [cylinder!.cx, cylinder!.y0 + cylinder!.d / 2, 0],
  );
  assert.equal(cylinder!.z0, 3);
  assert.equal(cone!.z0, 5);
  assert.deepEqual(
    placed.map((p) => p.tower),
    [0, 0, 0, 1],
  );
  assert.ok(sphere!.cx - sphere!.w / 2 >= cube!.cx + cube!.w / 2 + 1);
  assert.equal(sphere!.z0, 0);
});

test("a view shows each solid's outline and the edges in sight inside it", () => {
  const cases: [Obj, number[]][] = [
    [{ shape: "prism", sides: 6 }, [2, 0, 1]],
    [{ shape: "prism", sides: 3 }, [1, 0, 0]],
    [{ shape: "prism", sides: 3, lying: true }, [0, 1, 0]],
    [{ shape: "pyramid" }, [0, 4, 0]],
    [{ shape: "pyramid", sides: 3 }, [1, 3, 0]],
    [{ shape: "cuboid" }, [0, 0, 0]],
    [{ shape: "cone" }, [0, 0, 0]],
  ];
  for (const [solid, lines] of cases) {
    const svg = drawn(
      scene([solid], { views: [{ from: "front" }, { from: "top" }, { from: "right" }] }),
    );
    const panels = svg.split('class="panel"').slice(1);
    assert.deepEqual(
      panels.map((p) => parts(p, "line")),
      lines,
      JSON.stringify(solid),
    );
    assert.equal(parts(svg, "piece"), 3);
    assert.deepEqual(texts(svg), ["front", "top", "right"]);
  }
  const cone = drawn(scene([{ shape: "cone" }], { views: [{ from: "top" }] }));
  assert.equal(cone.split('r="3"').length - 1, 1, "the cone's apex is a dot");
  // From the top, a solid on another shows inside it; one that covers it hides it.
  const tower = (top: Obj) =>
    drawn(
      scene(
        [
          { shape: "cube", size: 3 },
          { ...top, on: 1 },
        ],
        { views: [{ from: "top" }] },
      ),
    );
  assert.equal(parts(tower({ shape: "cylinder", size: [2, 2] }), "piece"), 2);
  assert.match(
    solids.describe(
      scene(
        [
          { shape: "cube", size: 2 },
          { shape: "cube", size: 2, on: 1, color: "blue" },
        ],
        { views: [{ from: "top" }] },
      ),
    ),
    /from the top: a blue square of side 2\.$/,
  );
});

test("shadows are flat: one gray outline round all the solids, with no edges inside", () => {
  const svg = drawn(
    scene(
      [
        { shape: "cube", size: 3 },
        { shape: "pyramid", size: [3, 2], on: 1 },
      ],
      { shadows: true, views: [{ from: "front" }, { from: "top" }, { shape: "circle" }] },
    ),
  );
  assert.equal(parts(svg, "piece"), 5);
  assert.equal(parts(svg, "line"), 0);
  assert.equal(svg.split('stroke-width="5"').length - 1, 4);
  assert.deepEqual(texts(svg), ["front", "top"]);
});

test("a question mark stands in place of a view, and labels sit on the solids and under the panels", () => {
  const svg = drawn(
    scene(
      [
        { shape: "cube", size: 2, label: "A" },
        { shape: "cylinder", size: [2, 3], label: "B" },
      ],
      { views: [{ from: "front", label: "1" }, { from: "back", ask: true }, { ask: true }] },
    ),
  );
  assert.equal(parts(svg, "ask"), 2);
  assert.equal(parts(svg, "panel"), 1);
  assert.deepEqual(texts(svg), ["A", "B", "1", "?", "back", "?"]);
});

test("the words say every solid, its size, colour and place, and each picture by what it shows", () => {
  assert.equal(
    solids.describe(
      scene(
        [
          { shape: "cube", size: 3, color: "red", label: "A" },
          { shape: "cylinder", size: [2, 2], on: 1, label: "B" },
          { shape: "cone", size: [2, 2], on: 2, color: "yellow" },
          { shape: "prism", sides: 6, size: [2, 2], label: "C" },
        ],
        {
          hidden: true,
          views: [{ from: "front" }, { from: "top", label: "T" }, { from: "back", ask: true }],
        },
      ),
    ),
    "On a table, from left to right: solid A (a red cube with edges of 3) with solid B (a blue upright cylinder 2 across and 2 tall) on top, and a yellow cone 2 across and 2 tall on top of that; solid C (a purple hexagonal prism 2 tall, upright on a hexagon face 2 wide). Hidden edges are drawn dashed. Below, 3 pictures in a row: from the front: from left to right, a red square of side 3, on top of it a blue square of side 2, and on top of that a yellow triangle 2 wide and 2 high; a purple square of side 2, split by 2 upright lines; T: from left to right, a red square of side 3, inside it a yellow circle 2 across, with a dot in its middle; a purple regular hexagon 2 wide; from the back: a box with a question mark.",
  );
  // Options are told by what they show, never by the side they are seen from.
  const options = solids.describe(
    scene([{ shape: "prism", lying: true, size: [2, 3], color: "white" }], {
      shadows: true,
      views: [
        { from: "front", label: "1" },
        { from: "top", label: "2" },
        { shape: "ring", label: "3" },
        { from: "left", label: "4" },
      ],
    }),
  );
  assert.equal(
    options,
    "On a table: a white triangular prism 3 long, lying with a triangle face 2 wide to the front. Below, 4 shadows in a row: 1: a shadow shaped like a triangle with equal sides, 2 wide; 2: a shadow shaped like a rectangle 2 wide and 3 high; 3: a shadow shaped like a ring 2 across with a hole 1 across; 4: a shadow shaped like a rectangle 3 wide and about 1.7 high.",
  );
  assert.doesNotMatch(options, /front:|top:|left:/);
  assert.equal(
    solids.describe(
      scene(
        [
          { shape: "pyramid", sides: 3, size: [3, 2] },
          { shape: "cylinder", lying: true, size: [1, 3], color: "black" },
          { shape: "sphere", size: 1, color: "brown" },
        ],
        { views: [{ shape: "oval" }] },
      ),
    ),
    "On a table, from left to right: a green pyramid 2 tall on a triangular base 3 wide; a black cylinder 1 across and 3 long, lying with a round face to the front; a brown sphere 1 across. Below, one picture: a grey oval 3 wide and 2 high.",
  );
});

test("every limit refuses with its path", () => {
  const cube = (more: Obj) => scene([{ shape: "cube", ...more }]);
  const two = (second: Obj) => scene([{ shape: "cube", size: 3 }, second]);
  const view = (v: unknown, more: Obj = {}) => scene([{ shape: "cube" }], { views: [v], ...more });
  const colours =
    "must be a colour: red, orange, yellow, green, blue, purple, pink, brown, gray, white, black";
  const cases: [Obj, string][] = [
    [{ ...cube({}), size: 2 }, "scene.size: not a member of this kind"],
    [{ kind: "solids" }, "solids: must be a list"],
    [scene([]), "solids: must hold at least 1"],
    [
      scene(Array.from({ length: 6 }, () => ({ shape: "cube", size: 1 }))),
      "solids: must hold at most 5",
    ],
    [scene([3]), "solids[0]: must be a solid with a shape"],
    [cube({ size: 2, weight: 3 }), "solids[0].weight: not a member of this kind"],
    [
      scene([{ shape: "torus" }]),
      "solids[0].shape: must be one of cube, cuboid, cylinder, cone, pyramid, prism, sphere",
    ],
    [cube({ size: 6 }), "solids[0].size: must be a whole number from 1 to 5, the edge"],
    [cube({ size: [2, 2, 2] }), "solids[0].size: must be a whole number from 1 to 5, the edge"],
    [
      scene([{ shape: "sphere", size: 0 }]),
      "solids[0].size: must be a whole number from 1 to 5, the width across",
    ],
    [
      scene([{ shape: "cuboid", size: [3, 2] }]),
      "solids[0].size: must be [width, depth, height], whole numbers from 1 to 6",
    ],
    [
      scene([{ shape: "cuboid", size: [3, 2, 7] }]),
      "solids[0].size: must be [width, depth, height], whole numbers from 1 to 6",
    ],
    [
      scene([{ shape: "cylinder", size: [2, 1.5] }]),
      "solids[0].size: must be [width across, height], whole numbers from 1 to 6",
    ],
    [
      scene([{ shape: "cylinder", lying: true, size: 3 }]),
      "solids[0].size: must be [width across, length], whole numbers from 1 to 6",
    ],
    [
      scene([{ shape: "prism", lying: true, size: [2] }]),
      "solids[0].size: must be [width, length], whole numbers from 1 to 6",
    ],
    [
      scene([{ shape: "pyramid", size: [2, 0] }]),
      "solids[0].size: must be [width, height], whole numbers from 1 to 6",
    ],
    [cube({ sides: 4 }), "solids[0].sides: only a pyramid or a prism has sides to give"],
    [scene([{ shape: "prism", sides: 7 }]), "solids[0].sides: must be from 3 to 6"],
    [scene([{ shape: "prism", sides: 3.5 }]), "solids[0].sides: must be a whole number"],
    [
      scene([{ shape: "cone", lying: true }]),
      "solids[0].lying: only a cylinder or a prism can lie",
    ],
    [scene([{ shape: "prism", lying: false }]), "solids[0].lying: must be true, or left out"],
    [cube({ color: "teal" }), `solids[0].color: ${colours}`],
    [cube({ label: "ABCD" }), "solids[0].label: at most 3 characters"],
    [cube({ on: 1 }), "solids[0].on: the first solid stands on the table"],
    [two({ shape: "cube", on: 2 }), "solids[1].on: must be from 1 to 1"],
    [
      scene([{ shape: "cone" }, { shape: "cube", size: 1, on: 1 }]),
      "solids[1].on: solid 1 is a cone, with no flat top to stand on; stand it on a cube, a cuboid or an upright cylinder",
    ],
    [
      scene([
        { shape: "cylinder", lying: true, size: [2, 2] },
        { shape: "cube", size: 1, on: 1 },
      ]),
      "solids[1].on: solid 1 is a lying cylinder, with no flat top to stand on; stand it on a cube, a cuboid or an upright cylinder",
    ],
    [
      scene([
        { shape: "cube", size: 3 },
        { shape: "cube", size: 1, on: 1 },
        { shape: "sphere", size: 1, on: 1 },
      ]),
      "solids[2].on: solid 1 already carries solid 2; one solid stands on another",
    ],
    [
      two({ shape: "cuboid", size: [4, 1, 1], on: 1 }),
      "solids[1].size: wider or deeper than solid 1, which it stands on",
    ],
    [
      scene([{ shape: "cone", size: [6, 1] }]),
      "solids[0].size: a cone this flat cannot be drawn; make it at least a quarter as tall as it is wide",
    ],
    [view({ from: "front" }, { hidden: 1 }), "hidden: must be true or false"],
    [view({ from: "front" }, { shadows: "yes" }), "shadows: must be true or false"],
    [{ ...cube({}), shadows: true }, "shadows: there are no views to draw as shadows; give views"],
    [{ ...cube({}), views: [] }, "views: must hold at least 1"],
    [
      { ...cube({}), views: Array.from({ length: 6 }, () => ({ from: "top" })) },
      "views: must hold at most 5",
    ],
    [view("top"), "views[0]: must be a view, with from or shape"],
    [view({ from: "top", size: 2 }), "views[0].size: not a member of this kind"],
    [view({ from: "top", shape: "circle" }), "views[0]: give from or shape, not both"],
    [
      view({ label: "A" }),
      "views[0]: must give from, the side the solids are seen from, or shape, an outline by name",
    ],
    [view({ from: "below" }), "views[0].from: must be one of front, back, left, right, top"],
    [
      view({ shape: "star" }),
      "views[0].shape: must be one of circle, square, rectangle, triangle, semicircle, oval, ring, rhombus, trapezoid, pentagon, hexagon",
    ],
    [view({ from: "top", label: "the top!" }), "views[0].label: at most 6 characters"],
    [view({ from: "top", ask: "yes" }), "views[0].ask: must be true, or left out"],
    [
      view({ shape: "circle", ask: true }),
      "views[0].ask: a question mark stands for a view; leave shape out",
    ],
    [
      scene([{ shape: "cube" }, { shape: "sphere" }], { views: [{ from: "left" }] }),
      "views[0].from: from the left the solids hide one another; view them from the front, back or top",
    ],
    [
      scene(Array.from({ length: 5 }, () => ({ shape: "cuboid", size: [6, 6, 6] }))),
      "solids: too big to draw together; use fewer or smaller solids",
    ],
    [
      scene(
        [
          { shape: "cuboid", size: [6, 1, 1] },
          { shape: "cuboid", size: [6, 1, 1] },
        ],
        { views: [{ from: "front" }, { from: "top" }, { from: "back" }, { from: "front" }] },
      ),
      "views: too wide for one row; use fewer views or smaller solids",
    ],
    [
      scene([
        ...Array.from({ length: 4 }, () => ({ shape: "cuboid", size: [6, 1, 1] })),
        { shape: "cube", size: 1, label: "A" },
      ]),
      "solids[4].label: the solid is too small for its label; make it bigger or the label shorter",
    ],
  ];
  for (const [s, problem] of cases)
    assert.ok(checked(s).includes(problem), `${problem}\n got: ${checked(s).join(" | ")}`);
});

test("the examples pass, keep to the width and give the same bytes each time", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/solids.json"), "utf8"),
  ) as Obj[];
  assert.equal(scenes.length, 14);
  for (const s of scenes) assert.equal(drawn(s), drawn(structuredClone(s)));
});

test("viewsOnly draws the panels alone, and the words say them alone", () => {
  const tower = scene(
    [
      { shape: "cube", size: 3, color: "red" },
      { shape: "cylinder", size: [2, 3], color: "blue", on: 1 },
    ],
    { viewsOnly: true, views: [{ from: "front" }, { from: "top" }] },
  );
  const svg = drawn(tower);
  assert.equal(parts(svg, "panel"), 2);
  assert.doesNotMatch(svg, /stroke-dasharray/);
  assert.equal(
    solids.describe(tower),
    `2 pictures in a row of solids that are not drawn: ${
      solids.describe({ ...tower, viewsOnly: undefined }).split("in a row: ")[1]
    }`,
  );
  const one = scene([{ shape: "cube", size: 2 }], { viewsOnly: true, views: [{ from: "top" }] });
  assert.match(solids.describe(one), /^One picture of solids that are not drawn: /);
  assert.deepEqual(checked({ ...one, viewsOnly: false }), ["viewsOnly: must be true, or left out"]);
  assert.deepEqual(
    checked(scene([{ shape: "cube", label: "A" }], { viewsOnly: true, hidden: true })),
    [
      "viewsOnly: there are no views to draw alone; give views",
      "hidden: the solids are not drawn, so neither are their hidden edges",
      "solids[0].label: the solids are not drawn, so neither are their labels",
    ],
  );
});

const ru = new Tongue("ru");

test("the words of the gallery in Russian", () => {
  const scenes = examples("solids") as Obj[];
  // Grade 2: shadows of a cylinder from above and the side.
  assert.equal(
    solids.describe(scenes[1]!, ru),
    "На столе: зелёный вертикальный цилиндр диаметром 2 и высотой 2. Ниже в ряд 3 тени: A: тень — круг диаметром 2; B: тень — треугольник шириной 2 и высотой 2; C: тень — квадрат со стороной 2.",
  );
  assert.equal(
    solids.describe(scenes[3]!, ru),
    "На столе: красный куб с ребром 3, на нём синий вертикальный цилиндр диаметром 2 и высотой 2, а на нём жёлтый конус диаметром 2 и высотой 2. Ниже в ряд 3 картинки: A: красный квадрат со стороной 3, на нём синий квадрат со стороной 2, а на нём жёлтый треугольник шириной 2 и высотой 2; B: красный квадрат со стороной 3, внутри него жёлтый круг диаметром 2, с точкой в центре; C: серая трапеция шириной 3 внизу и 1 вверху, высотой 2.",
  );
  assert.equal(
    solids.describe(scenes[12]!, ru),
    "2 картинки в ряд с видами тел, которые сами не нарисованы: вид спереди: красный квадрат со стороной 3, на нём синий прямоугольник шириной 2 и высотой 3; вид сверху: красный квадрат со стороной 3, внутри него синий круг диаметром 2.",
  );
  for (const [i, s] of scenes.entries()) {
    const said = render(s, noto, { lang: "ru" });
    assert.deepEqual(latin(said.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(said.svg).join(" ")), [], `example ${i + 1}`);
  }
});

test("the Russian words say every solid, outline and line the English ones do", () => {
  assert.equal(
    solids.describe(
      scene(
        [
          { shape: "cube", size: 3, color: "red", label: "A" },
          { shape: "cylinder", size: [2, 2], on: 1, label: "B" },
          { shape: "cone", size: [2, 2], on: 2, color: "yellow" },
          { shape: "prism", sides: 6, size: [2, 2], label: "C" },
        ],
        {
          hidden: true,
          views: [{ from: "front" }, { from: "top", label: "T" }, { from: "back", ask: true }],
        },
      ),
      ru,
    ),
    "На столе слева направо: тело A (красный куб с ребром 3), на нём тело B (синий вертикальный цилиндр диаметром 2 и высотой 2), а на нём жёлтый конус диаметром 2 и высотой 2; тело C (фиолетовая шестиугольная призма высотой 2, стоящая на шестиугольной грани шириной 2). Невидимые рёбра показаны пунктиром. Ниже в ряд 3 картинки: вид спереди: слева направо красный квадрат со стороной 3, на нём синий квадрат со стороной 2, а на нём жёлтый треугольник шириной 2 и высотой 2; фиолетовый квадрат со стороной 2, разделённый 2 вертикальными линиями; T: слева направо красный квадрат со стороной 3, внутри него жёлтый круг диаметром 2, с точкой в центре; фиолетовый правильный шестиугольник шириной 2; вид сзади: рамка со знаком вопроса.",
  );
  const cases: [Obj, string][] = [
    [
      scene([{ shape: "prism", lying: true, size: [2, 3], color: "white" }], {
        shadows: true,
        views: [
          { from: "front", label: "1" },
          { from: "top", label: "2" },
          { shape: "ring", label: "3" },
          { from: "left", label: "4" },
        ],
      }),
      "На столе: белая треугольная призма длиной 3, лежащая на боку, треугольной гранью шириной 2 вперёд. Ниже в ряд 4 тени: 1: тень — равносторонний треугольник шириной 2; 2: тень — прямоугольник шириной 2 и высотой 3; 3: тень — кольцо диаметром 2 с отверстием диаметром 1; 4: тень — прямоугольник шириной 3 и высотой около 1,7.",
    ],
    [
      scene(
        [
          { shape: "pyramid", sides: 3, size: [3, 2] },
          { shape: "cylinder", lying: true, size: [1, 3], color: "black" },
          { shape: "sphere", size: 1, color: "brown" },
        ],
        { views: [{ shape: "oval" }, { shape: "rhombus" }] },
      ),
      "На столе слева направо: зелёная пирамида высотой 2 с треугольным основанием шириной 3; чёрный цилиндр диаметром 1 и длиной 3, лежащий на боку, круглым основанием вперёд; коричневый шар диаметром 1. Ниже в ряд 2 картинки: серый овал шириной 3 и высотой 2; серый ромб шириной 2 и высотой 3.",
    ],
    [
      scene([{ shape: "prism", lying: true, sides: 6, size: [2, 3] }], {
        views: [{ from: "left" }],
      }),
      "На столе: фиолетовая шестиугольная призма длиной 3, лежащая на боку, шестиугольной гранью шириной 2 вперёд. Ниже одна картинка: вид слева: фиолетовый прямоугольник шириной 3 и высотой около 1,7, разделённый 1 горизонтальной линией.",
    ],
    [
      scene([{ shape: "pyramid", sides: 5, size: [3, 2] }], {
        views: [{ from: "front" }, { from: "back" }, { from: "top" }],
      }),
      "На столе: зелёная пирамида высотой 2 с пятиугольным основанием шириной 3. Ниже в ряд 3 картинки: вид спереди: зелёный треугольник шириной 3 и высотой 2, с 1 линией от верхней вершины вниз к основанию; вид сзади: зелёный треугольник шириной 3 и высотой 2, с 2 линиями от верхней вершины вниз к основанию; вид сверху: зелёный правильный пятиугольник шириной 3, с линиями от углов к центру.",
    ],
    [
      scene([{ shape: "cube", size: 2 }], { viewsOnly: true, views: [{ from: "top" }] }),
      "Одна картинка с видом тел, которые сами не нарисованы: вид сверху: красный квадрат со стороной 2.",
    ],
    [
      scene([{ shape: "cube", size: 2 }], {
        viewsOnly: true,
        shadows: true,
        views: [{ from: "top" }, { from: "front" }],
      }),
      "2 тени в ряд от тел, которые сами не нарисованы: вид сверху: тень — квадрат со стороной 2; вид спереди: тень — квадрат со стороной 2.",
    ],
  ];
  for (const [s, words] of cases) {
    assert.deepEqual(checked(s), []);
    assert.equal(solids.describe(s, ru), words);
  }
  // The outline a solid shows is named in English whatever the language of the picture.
  const pyramid = cases[3]![0] as SolidsScene;
  assert.deepEqual(
    (["front", "top"] as const).map((dir) => outlineOf(pyramid, 0, dir)),
    ["triangle", "pentagon"],
  );
});

test("a Russian picture draws its captions in Russian and a scene's labels by its texts", () => {
  const tower = examples("solids")[8] as Obj;
  assert.deepEqual(drawnWords(render(tower, noto, { lang: "ru" }).svg), [
    "спереди",
    "сверху",
    "?",
    "сзади",
  ]);
  const named = scene([{ shape: "cube", size: 3, label: "Top" }], {
    views: [{ from: "top", label: "plan" }, { from: "front" }],
  });
  const texts = { Top: "Куб", plan: "план" };
  assert.deepEqual(drawnWords(render(named, noto, { lang: "ru", texts }).svg), [
    "Куб",
    "план",
    "спереди",
  ]);
  assert.match(
    render(named, noto, { lang: "ru", texts }).alt,
    /^На столе: тело Куб \(красный куб с ребром 3\)\. Ниже в ряд 2 картинки: план: /,
  );
  assert.throws(() => render(named, noto, { lang: "ru" }), /"plan": no words in ru/);
});
