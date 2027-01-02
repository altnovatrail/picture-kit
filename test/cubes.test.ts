import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { type At, cubes, cubesOf, faces, sight, tones } from "../src/kinds/cubes.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { drawnWords, examples, latin } from "./uses.ts";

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

test("the words give only the cubes in sight, and never a hidden cube's place or height", () => {
  // The cube at the back left stands behind the one at the front right, a level higher.
  const hidden = one({
    cubes: [
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
      [1, 1, 1],
    ],
  });
  const all = cubesOf((hidden.structures as Obj[])[0]!);
  assert.deepEqual(
    sight(all).map((s) => s.top + s.front + s.right > 0),
    [false, true, true, true, true],
  );
  assert.equal(
    cubes.describe(hidden),
    "A structure of cubes: stacks of white cubes on 2 rows of 2 places; seen from above, from the back row to the front row and from left to right, how many cubes high each place shows: out of sight, 1; 1, 2.",
  );
  const block = one({
    heights: [
      [2, 2],
      [2, 2],
    ],
  });
  assert.match(cubes.describe(block), /each place shows: 2, 2; 2, 2\.$/);
  // A cube with no face in sight under one in sight holds it up, so the words count it, unseen.
  const under = one({
    cubes: [
      { at: [0, 0, 0], color: "red" },
      { at: [0, 0, 1], color: "blue" },
      [1, 0, 0],
      [1, 0, 1],
      [0, 1, 0],
      [0, 1, 1],
      [1, 1, 0],
    ],
  });
  assert.match(
    cubes.describe(under),
    /\(their colours from the bottom up\): 2 \(not in sight, blue\), 2 \(white, white\); 2 \(white, white\), 1 \(white\)\. In sight, 1 blue cube and 5 white cubes\.$/,
  );
  const lone = one({ cubes: [[0, 0, 0]] });
  assert.equal(
    cubes.describe(lone),
    "A structure of cubes: one stack of 1 cube; from the bottom up: white.",
  );
  const bridge = one({
    cubes: [
      [0, 0, 0],
      [2, 0, 0],
      [0, 0, 1],
      [1, 0, 1],
      [2, 0, 1],
    ],
  });
  assert.equal(
    cubes.describe(bridge),
    "A structure of cubes: white cubes in sight on 2 levels from the table up, rows from the back to the front, places from left to right: level 1 — row 1: 2 cubes at places 1 and 3. Level 2 — row 1: 3 cubes at places 1, 2 and 3.",
  );
});

test("a mark is drawn once on its face, and the words say where", () => {
  const scene = one({
    heights: [[1, 2, 3]],
    color: "green",
    marks: [{ cube: [2, 0, 2], face: "top", thing: "animal.ladybug" }],
  });
  const svg = draw(scene);
  assert.equal(svg.split('href="#e1f41e"').length - 1, 1);
  assert.match(cubes.describe(scene), /how many cubes high each place shows: 1, 2, 3/);
  assert.match(
    cubes.describe(scene),
    /On the top face of the cube at row 1, place 3, level 3: a ladybird/,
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

test("a painted face is drawn in its colour's tone for that face, and the words say it", () => {
  const scene = one({
    color: "white",
    cubes: [
      { at: [0, 0, 0], faces: { front: "red" } },
      [0, 0, 1],
      { at: [1, 0, 0], color: "yellow", faces: { top: "blue", right: "green" } },
    ],
  });
  const svg = draw(scene);
  assert.equal(fills(svg, tones("red").front), 1);
  assert.equal(fills(svg, tones("blue").top), 1);
  assert.equal(fills(svg, tones("green").right), 1);
  // the yellow cube keeps its own colour on the face it does not paint
  assert.equal(fills(svg, tones("yellow").front), 1);
  assert.equal(fills(svg, tones("yellow").top), 0);
  // the white cube on top shows its own three faces; the one below paints its front
  assert.equal(fills(svg, white.top), 1);
  assert.equal(fills(svg, white.front), 1);
  assert.equal(fills(svg, white.right), 1);
  assert.match(
    cubes.describe(scene),
    /\. Painted faces: the cube at row 1, place 1, level 1 has its front face red; the cube at row 1, place 2, level 1 has its top face blue and its right face green\.$/,
  );
  const all = one({
    cubes: [{ at: [0, 0, 0], faces: { top: "red", front: "blue", right: "pink" } }],
  });
  assert.match(
    cubes.describe(all),
    /has its top face red, its front face blue and its right face pink\.$/,
  );
  // a structure with nothing painted says nothing of it
  assert.doesNotMatch(cubes.describe(one({ cubes: [[0, 0, 0]] })), /Painted/);
});

test("a painted face is a colour on a face in sight", () => {
  const cases: [Obj, string][] = [
    [
      one({ cubes: [{ at: [0, 0, 0], faces: { back: "red" } }] }),
      "structures[0].cubes[0].faces.back: not a member of this kind",
    ],
    [
      one({ cubes: [{ at: [0, 0, 0], faces: { top: "teal" } }] }),
      "structures[0].cubes[0].faces.top: must be a colour: red, orange, yellow, green, blue, purple, pink, brown, gray, white, black",
    ],
    [
      one({ cubes: [{ at: [0, 0, 0], faces: {} }] }),
      "structures[0].cubes[0].faces: must give a colour for any of top, front and right",
    ],
    [
      one({ cubes: [{ at: [0, 0, 0], faces: "red" }] }),
      "structures[0].cubes[0].faces: must give a colour for any of top, front and right",
    ],
    [
      one({ cubes: [{ at: [0, 0, 0], faces: { top: "red" } }, [0, 0, 1]] }),
      "structures[0].cubes[0].faces.top: the top face of this cube is not wholly in sight; paint a face no cube covers",
    ],
    [
      one({ cubes: [{ at: [0, 0, 0], faces: { right: "red" } }, [1, 0, 0]] }),
      "structures[0].cubes[0].faces.right: the right face of this cube is not wholly in sight; paint a face no cube covers",
    ],
  ];
  for (const [scene, problem] of cases)
    assert.ok(check(scene).includes(problem), `${problem}\n got ${check(scene).join("\n")}`);
});

test("the words of cubes in Russian give the stacks, the levels, the colours, the faces and the marks", () => {
  const ru = new Tongue("ru", { Tower: "Башня" });
  assert.equal(
    cubes.describe(
      one({
        cubes: [0, 1, 2].map((z) => ({ at: [0, 0, z], color: z ? "red" : "blue" })),
      }),
      ru,
    ),
    "Постройка из кубиков: одна стопка из 3 кубиков; снизу вверх: синий, красный, красный. Видно: 2 красных кубика и 1 синий кубик.",
  );
  assert.equal(
    cubes.describe(
      {
        kind: "cubes",
        structures: [
          {
            heights: [
              [2, 1],
              [1, 0],
            ],
            color: "green",
            label: "Zara",
          },
          { heights: [[1, 2]], label: "A" },
          {
            cubes: [
              { at: [0, 0, 0], color: "red" },
              { at: [1, 0, 0], color: "blue", faces: { top: "yellow", front: "pink" } },
              { at: [1, 0, 1], color: "red" },
            ],
            marks: [
              { cube: [0, 0, 0], face: "top", thing: "fruit.apple" },
              { cube: [1, 0, 1], face: "right", thing: { ask: true } },
            ],
          },
          { heights: [[1]], label: "Tower" },
        ],
      },
      ru,
    ),
    "4 постройки из кубиков, стоят рядом. Зара: стопки из зелёных кубиков, 2 ряда по 2 места; вид сверху — сколько кубиков стоит на каждом месте, от заднего ряда к переднему, слева направо: 2, 1; 1, 0. Постройка A: стопки из белых кубиков, 1 ряд по 2 места; вид сверху — сколько кубиков стоит на каждом месте, от заднего ряда к переднему, слева направо: 1, 2. Постройка 3: стопки из кубиков, 1 ряд по 2 места; вид сверху — сколько кубиков стоит на каждом месте, от заднего ряда к переднему, слева направо (в скобках их цвета снизу вверх): 1 (красный), 2 (синий, красный). Видно: 2 красных кубика и 1 синий кубик. Покрашенные грани: у кубика в ряду 1, на месте 2, на уровне 1 верхняя грань жёлтая и передняя грань розовая. На верхней грани кубика в ряду 1, на месте 1, на уровне 1: яблоко. На правой грани кубика в ряду 1, на месте 2, на уровне 2: знак вопроса. Башня: одна стопка из 1 кубика; снизу вверх: белый.",
  );
  assert.equal(
    cubes.describe(
      one({
        cubes: [
          [0, 0, 0],
          [1, 0, 0],
          [0, 1, 0],
          [0, 1, 1],
          [1, 0, 1],
          [2, 0, 1],
        ],
      }),
      ru,
    ),
    "Постройка из кубиков: видны белые кубики на 2 уровнях от стола вверх; ряды от заднего к переднему, места слева направо: уровень 1 — ряд 1: 1 кубик на месте 2; ряд 2: 1 кубик на месте 1. Уровень 2 — ряд 1: 2 кубика на местах 2 и 3; ряд 2: 1 кубик на месте 1.",
  );
  assert.match(
    cubes.describe(
      one({
        cubes: [
          { at: [0, 0, 0], color: "red" },
          { at: [1, 0, 1], color: "blue" },
          { at: [1, 0, 0], color: "red" },
          { at: [2, 0, 1], color: "red" },
        ],
      }),
      ru,
    ),
    /^Постройка из кубиков: видны кубики на 2 уровнях от стола вверх; .*уровень 1 — ряд 1: 2 кубика на местах 1 \(красный\) и 2 \(красный\)\. Уровень 2 — ряд 1: 2 кубика на местах 2 \(синий\) и 3 \(красный\)\. Видно: 3 красных кубика и 1 синий кубик\.$/,
  );
});

test("the Russian words count what shows where a cube may stand out of sight, and tell nothing of it", () => {
  const front = [
    [1, 0, 0],
    [1, 0, 1],
    [0, 1, 0],
    [1, 1, 0],
    [1, 1, 1],
  ];
  const ru = (s: Obj) => cubes.describe(s, new Tongue("ru"));
  const open = ru(one({ cubes: front }));
  assert.match(
    open,
    /вид сверху — какой высоты стопка видна на каждом месте, в кубиках, от заднего ряда к переднему, слева направо: не видно, 2; 1, 2\.$/,
  );
  assert.equal(ru(one({ cubes: [[0, 0, 0], ...front] })), open);
  // An empty place at the front is seen to be empty, so there the cubes that stand are counted.
  assert.match(
    ru(
      one({
        heights: [
          [2, 1],
          [1, 0],
        ],
      }),
    ),
    /сколько кубиков стоит на каждом месте, .*: 2, 1; 1, 0\.$/,
  );
});

test("every example of cubes has its words in Russian, its labels drawn in Russian", () => {
  const texts = { Anna: "Анна", piece: "деталь" };
  for (const [i, scene] of examples("cubes").entries()) {
    const ru = render(scene, noto, { lang: "ru", texts });
    assert.deepEqual(latin(ru.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(ru.svg).join(" ")), [], `example ${i + 1}`);
  }
  const named = render(
    {
      kind: "cubes",
      structures: [
        { heights: [[1]], label: "Ben" },
        { heights: [[2]], label: "Anna" },
      ],
    },
    noto,
    { lang: "ru", texts },
  );
  assert.deepEqual(drawnWords(named.svg), ["Бен", "Анна"]);
  assert.match(
    named.alt,
    /^2 постройки из кубиков, стоят рядом\. Бен: одна стопка из 1 кубика; .* Анна: одна стопка из 2 кубиков;/,
  );
});

/** A block of size less the lines and the cubes taken out, each given by a test of a place. */
function carved([w, d, h]: At, gone: (x: number, y: number, z: number) => boolean): At[] {
  const out: At[] = [];
  for (let z = 0; z < h; z++)
    for (let y = 0; y < d; y++) for (let x = 0; x < w; x++) if (!gone(x, y, z)) out.push([x, y, z]);
  return out;
}

test("the words name what is empty out of sight in a block with cubes taken out", () => {
  const ru = new Tongue("ru", {});
  const alt = (cubesLeft: At[]) => cubes.describe(one({ cubes: cubesLeft, color: "yellow" }));
  const crossing = carved([3, 3, 3], (x, y, z) => z === 1 && (x === 1 || y === 1));
  assert.match(
    alt(crossing),
    / Empty straight through: from the front to the back at place 2, level 2; from the right to the left at row 2, level 2\.$/,
  );
  assert.match(
    cubes.describe(one({ cubes: crossing }), ru),
    / Пусто насквозь: спереди назад на месте 2, на уровне 2; справа налево в ряду 2, на уровне 2\.$/,
  );
  // The corner at the back left under the block is empty, and no line through it is.
  const ends = (v: number) => v !== 1;
  const corners = carved(
    [3, 3, 3],
    (x, y, z) => (ends(x) && ends(y) && ends(z)) || (x === 1 && y === 1),
  );
  assert.match(
    alt(corners),
    / Empty straight through: from the top to the bottom at row 2, place 2\. Empty and out of sight: row 1, place 1, level 1\.$/,
  );
  assert.match(
    cubes.describe(one({ cubes: corners }), ru),
    / Пусто насквозь: сверху вниз в ряду 2, на месте 2\. Пусто и не видно: в ряду 1, на месте 1, на уровне 1\.$/,
  );
  // A whole block less a cube in sight has nothing empty out of sight; nor is a building, whose
  // cubes all stand on the table or on another, said to have it.
  for (const cubesLeft of [
    carved([3, 3, 3], (x, y, z) => x === 2 && y === 2 && z === 0),
    carved([3, 3, 3], (x, y, z) => x + y < 2 && z > 0),
  ])
    assert.doesNotMatch(alt(cubesLeft), /mpty/);
});

test("no hidden cube of a block with tunnels moves into them with the words unchanged", () => {
  const front = (a: number, b: number) => (x: number, _: number, z: number) => x === a && z === b;
  const right = (a: number, b: number) => (_: number, y: number, z: number) => y === a && z === b;
  const top = (a: number, b: number) => (x: number, y: number) => x === a && y === b;
  let moved = 0;
  for (const [size, lines] of [
    [[3, 3, 3], [front(1, 1)]],
    [[3, 3, 3], [right(1, 1)]],
    [
      [3, 3, 3],
      [front(1, 1), right(1, 1), top(1, 1)],
    ],
    [
      [3, 3, 3],
      [right(1, 0), top(1, 1)],
    ],
    [
      [4, 2, 3],
      [front(1, 1), front(2, 1)],
    ],
    [
      [3, 2, 5],
      [front(1, 1), front(1, 3), right(0, 2)],
    ],
  ] as [At, ((x: number, y: number, z: number) => boolean)[]][]) {
    const left = carved(size, (x, y, z) => lines.some((l) => l(x, y, z)));
    const alt = cubes.describe(one({ cubes: left }));
    const empty = carved(size, () => false).filter((a) => !left.some((c) => c.join() === a.join()));
    left.forEach((_, i) => {
      for (const to of empty) {
        const other = one({ cubes: left.with(i, to) });
        if (check(other).length > 0) continue;
        assert.notEqual(cubes.describe(other), alt, `${left[i]} to ${to}`);
        moved++;
      }
    });
  }
  assert.ok(moved > 300, `${moved}`);
});

test("a face painted yellow or orange on the right is a clearer tone than a cube's own", () => {
  const right = (color: string, painted: boolean) => {
    const cube = painted ? { at: [0, 0, 0], faces: { right: color } } : { at: [0, 0, 0], color };
    return [...draw(one({ cubes: [cube] })).matchAll(/fill="(#[0-9a-f]+)"/g)].map((m) => m[1]!);
  };
  for (const color of ["yellow", "orange"] as const) {
    assert.ok(right(color, false).includes(tones(color).right), color);
    assert.equal(right(color, true).includes(tones(color).right), false, color);
  }
  assert.ok(right("green", true).includes(tones("green").right));
});
