import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { belowOf, said, streets } from "../src/kinds/streets.ts";
import {
  type At,
  atOf,
  distancesFrom,
  indexOf,
  pieceOf,
  walksOf,
} from "../src/kinds/streets-parts.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { drawnWords, examples, latin, uses } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  streets.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = streets.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: streets, blocks, barriers, arrows, things, places, letters. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;

const town: Obj = {
  kind: "streets",
  cols: 4,
  rows: 3,
  places: [
    { at: [0, 2], label: "A" },
    { at: [3, 0], label: "B", color: "green" },
    { at: [2, 0], label: "H", thing: "place.house" },
  ],
  missing: [
    [
      [1, 0],
      [1, 1],
    ],
  ],
  closed: [
    [
      [1, 1],
      [2, 1],
    ],
  ],
  oneway: [
    [
      [2, 2],
      [3, 2],
    ],
  ],
  things: [
    {
      at: [
        [0, 0],
        [1, 0],
      ],
      thing: "fruit.apple",
    },
    { at: [1, 2], thing: "thing.coin" },
  ],
  route: [
    [0, 2],
    [0, 1],
    [1, 1],
    [1, 2],
  ],
};

const word: Obj = { kind: "streets", style: "letters", letters: ["M", "AA", "TTT", "HH"] };

function variant(base: Obj, change: (s: Obj) => void): Obj {
  const s = structuredClone(base);
  change(s);
  return s;
}

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  const scenes = examples("streets") as Obj[];
  assert.ok(scenes.length >= 24);
  for (const [i, scene] of scenes.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 650, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
  }
});

test("every street, block, barrier, arrow, thing, place and letter is drawn once", () => {
  const svg = paint(town).svg;
  // A grid of 4 by 3 crossings has 3 + 3 + 3 pieces across and 4 + 4 down, one of them missing.
  assert.equal(drawn(svg, "street"), 17 - 1);
  assert.equal(drawn(svg, "block"), 6);
  assert.equal(drawn(svg, "closed"), 1);
  assert.equal(drawn(svg, "oneway"), 1);
  assert.equal(drawn(svg, "thing"), 2);
  assert.equal(drawn(svg, "place"), 3);
  assert.equal(drawn(svg, "route"), 1);
  assert.equal(uses(svg, "1f34e"), 1);
  assert.equal(uses(svg, "1f3e0"), 1);
  for (const label of ["A", "B", "H"]) assert.ok(svg.includes(`>${label}</text>`));
  const letters = paint(word).svg;
  assert.equal(drawn(letters, "letter"), 8);
  // Each letter is joined to the two below it in a growing row, and to those it touches in a shorter one.
  assert.equal(drawn(letters, "join"), 2 + 4 + 4);
  assert.equal(letters.split(">T</text>").length - 1, 3);
});

test("a missing street joins the blocks on either side of it, and the size follows the grid", () => {
  const plain = paint({ kind: "streets", cols: 3, rows: 3 });
  assert.equal(drawn(plain.svg, "block"), 4);
  // Each block alone rounds its four corners.
  assert.equal(plain.svg.split("A6 6").length - 1, 16);
  const park = paint({
    kind: "streets",
    cols: 3,
    rows: 3,
    missing: [
      [
        [1, 0],
        [1, 1],
      ],
      [
        [0, 1],
        [1, 1],
      ],
      [
        [1, 1],
        [2, 1],
      ],
      [
        [1, 1],
        [1, 2],
      ],
    ],
  });
  // Four blocks round a crossing with no street reach into the gaps and meet: each rounds only its outer corner.
  assert.equal(drawn(park.svg, "street"), 12 - 4);
  assert.equal(park.svg.split("A6 6").length - 1, 4);
  // Where the streets on two sides of a corner are missing and another still ends at its crossing,
  // the corner is cut back to where the blocks beside it stop, so that it keeps clear of that street.
  const centre: [number, number] = [1, 1];
  const side = {
    right: [centre, [2, 1]],
    down: [centre, [1, 2]],
    left: [[0, 1], centre],
    up: [[1, 0], centre],
  };
  const cut: [(keyof typeof side)[], string][] = [
    [["right", "down"], "M104 95H152V146A6 6 0 0 1 146 152H95V104H104V95Z"],
    [["down", "left"], "M40 95H88V104H97V152H46A6 6 0 0 1 40 146V95Z"],
    [["left", "up"], "M46 40H97V88H88V97H40V46A6 6 0 0 1 46 40Z"],
    [["up", "right"], "M95 40H146A6 6 0 0 1 152 46V97H104V88H95V40Z"],
  ];
  for (const [gone, path] of cut) {
    const svg = paint({ kind: "streets", cols: 3, rows: 3, missing: gone.map((g) => side[g]) }).svg;
    assert.ok(svg.includes(`<path d="${path}"`), gone.join(" and "));
  }
  const wide = paint({ kind: "streets", cols: 9, rows: 7 });
  assert.equal(wide.width, 2 * (12 + 20) + 8 * 64);
  assert.equal(wide.height, 2 * (12 + 20) + 6 * 64);
  const letters = paint({
    kind: "streets",
    style: "letters",
    letters: ["A", "BB", "CCC", "DDDD", "EEEEE", "FFFFFF", "GGGGGGG"],
  });
  assert.ok(letters.width < 400 && letters.height < 400);
});

test("the walks go along open streets, one way only with the arrow", () => {
  const walks = walksOf(town as never);
  const at = (x: number, y: number) => indexOf(4, [x, y]);
  assert.deepEqual(atOf(4, at(3, 2)), [3, 2]);
  // From (2, 2): to (2, 1) and (1, 2), and along the one-way street to (3, 2).
  assert.deepEqual(
    walks.next[at(2, 2)]!.sort((a, b) => a - b),
    [at(1, 2), at(2, 1), at(3, 2)].sort((a, b) => a - b),
  );
  // Against the arrow, and through the barrier, there is no step.
  assert.ok(!walks.next[at(3, 2)]!.includes(at(2, 2)));
  assert.ok(!walks.next[at(1, 1)]!.includes(at(2, 1)));
  // The missing street is no piece; the closed one is.
  assert.ok(!walks.pieces.has(pieceOf([1, 0], [1, 1])));
  assert.ok(walks.pieces.has(pieceOf([2, 1], [1, 1])));
  assert.equal(pieceOf([2, 1], [1, 1]), pieceOf([1, 1], [2, 1]));
  const far = distancesFrom(walks, at(0, 2));
  assert.equal(far[at(3, 0)], 5);
  assert.equal(far[at(3, 2)], 3);
  const shut = walksOf({
    cols: 2,
    rows: 2,
    closed: [
      [
        [0, 0],
        [1, 0],
      ],
      [
        [0, 0],
        [0, 1],
      ],
    ],
  });
  assert.equal(distancesFrom(shut, 3)[0], -1);
  assert.deepEqual(belowOf(["A", "BB", "C"], 1, 1), [0]);
  assert.deepEqual(belowOf(["A", "BB", "CCC"], 1, 1), [1, 2]);
  assert.deepEqual(belowOf(["A", "BB"], 1, 0), []);
  assert.equal(said([0, 2] as At), "(1, 3)");
});

test("the words say every place, street, thing and route, and letters row by row", () => {
  assert.equal(
    streets.describe(town),
    "A grid of streets round 3 by 2 square blocks, 4 crossings across and 3 down. A crossing is written (column, row), each counted from 1 at the top left. Named places at crossings: A at (1, 3), B at (4, 1) and a house labelled H at (3, 1). There is no street between (2, 1) and (2, 2); the blocks there join. The street between (2, 2) and (3, 2) is closed, with a barrier. One way only, along the arrow: from (3, 3) to (4, 3). An apple on the street between (1, 1) and (2, 1); a coin at (2, 3). A route is drawn along the streets through (1, 3), (1, 2), (2, 2), (2, 3).",
  );
  assert.equal(
    streets.describe({
      kind: "streets",
      cols: 3,
      rows: 2,
      places: [{ at: [0, 0], label: "A" }],
      missing: [
        [
          [0, 0],
          [1, 0],
        ],
        [
          [1, 0],
          [2, 0],
        ],
      ],
      closed: [
        [
          [0, 1],
          [1, 1],
        ],
        [
          [1, 1],
          [2, 1],
        ],
      ],
    }),
    "A grid of streets round 2 by 1 square blocks, 3 crossings across and 2 down. A crossing is written (column, row), each counted from 1 at the top left. A named place at crossings: A at (1, 1). There is no street between (1, 1) and (2, 1); nor between (2, 1) and (3, 1); the blocks there join. The streets between (1, 2) and (2, 2); and between (2, 2) and (3, 2) are closed, with a barrier.",
  );
  assert.equal(
    streets.describe(word),
    "Letters in 4 rows, a diamond, each letter in a circle and joined to the letters that touch it in the row below. Row 1: M. Row 2: A, A. Row 3: T, T, T. Row 4: H, H.",
  );
  assert.match(
    streets.describe({ kind: "streets", style: "letters", letters: ["A", "BB"] }),
    /^Letters in 2 rows, a triangle,/,
  );
});

test("every limit refuses with its path", () => {
  const grid = { kind: "streets", cols: 4, rows: 3 };
  const cases: [Obj, string][] = [
    [{ ...grid, colour: "red" }, "scene.colour: not a member of this kind"],
    [{ ...grid, style: "roads" }, "style: must be one of streets, letters"],
    [{ ...grid, cols: 1 }, "cols: must be from 2 to 9"],
    [{ ...grid, rows: 8 }, "rows: must be from 2 to 7"],
    [{ kind: "streets", rows: 3 }, "cols: must be a whole number"],
    [{ ...grid, letters: ["A", "BB"] }, 'letters: only the style "letters" holds letters'],
    [{ ...word, cols: 3 }, "cols: letters stand in rows, with no streets"],
    [{ ...word, letters: ["A"] }, "letters: must hold at least 2"],
    [
      { ...word, letters: Array.from({ length: 10 }, (_, i) => "A".repeat(i % 2 ? 2 : 1)) },
      "letters: must hold at most 9",
    ],
    [
      { ...word, letters: ["A", "bb"] },
      'letters[1]: must be a row of capital letters or digits, as "ABA"',
    ],
    [{ ...word, letters: ["AB", "C"] }, "letters[0]: the top row is one letter"],
    [
      { ...word, letters: ["A", "BBB"] },
      "letters[1]: a row is one letter longer or shorter than the row above",
    ],
    [
      { ...word, letters: ["A", "BB", "CCC", "DDDD", "EEEEE", "FFFFFF", "GGGGGGG", "HHHHHHHH"] },
      "letters[7]: at most 7 letters",
    ],
    [{ ...grid, missing: [] }, "missing: must hold at least 1"],
    [
      { ...grid, missing: [[0, 0]] },
      "missing[0]: must be a piece of street, two crossings, as [[0, 0], [1, 0]]",
    ],
    [
      { ...grid, missing: [[[0, 0], [0]]] },
      "missing[0][1]: must be a crossing, [column, row] from 0, as [2, 1]",
    ],
    [
      {
        ...grid,
        closed: [
          [
            [0, 0],
            [4, 0],
          ],
        ],
      },
      "closed[0][1][0]: must be from 0 to 3",
    ],
    [
      {
        ...grid,
        closed: [
          [
            [0, 0],
            [1, 1],
          ],
        ],
      },
      "closed[0]: (1, 1) and (2, 2) are not neighbouring crossings",
    ],
    [
      {
        ...grid,
        missing: [
          [
            [0, 0],
            [1, 0],
          ],
        ],
        oneway: [
          [
            [1, 0],
            [0, 0],
          ],
        ],
      },
      "oneway[0]: the street between (2, 1) and (1, 1) is in missing[0] too",
    ],
    [{ ...grid, places: [] }, "places: must hold at least 1"],
    [{ ...grid, places: ["A"] }, 'places[0]: must be a place, as {"at": [0, 3], "label": "A"}'],
    [
      { ...grid, places: [{ at: [0, 0], label: "A", name: "x" }] },
      "places[0].name: not a member of a place",
    ],
    [{ ...grid, places: [{ at: [0, 0], label: "HOME" }] }, "places[0].label: at most 3 characters"],
    [
      {
        ...grid,
        places: [
          { at: [0, 0], label: "A" },
          { at: [1, 0], label: "A" },
        ],
      },
      'places[1].label: "A" names another place too',
    ],
    [
      { ...grid, places: [{ at: [0, 0], label: "A", color: "teal" }] },
      "places[0].color: must be a colour",
    ],
    [
      { ...grid, places: [{ at: [0, 0], label: "A", color: "red", thing: "place.house" }] },
      "places[0].color: a place with a thing shows no colour",
    ],
    [
      { ...grid, places: [{ at: [0, 0], label: "A", thing: "house" }] },
      'places[0].thing: "house" is not an object of the list',
    ],
    [{ ...grid, places: [{ at: [0, 5], label: "A" }] }, "places[0].at[1]: must be from 0 to 2"],
    [
      {
        ...grid,
        places: [
          { at: [0, 0], label: "A" },
          { at: [0, 0], label: "B" },
        ],
      },
      "places[1].at: places[0] stands there too",
    ],
    [{ ...grid, things: [] }, "things: must hold at least 1"],
    [
      { ...grid, things: ["fruit.apple"] },
      'things[0]: must be a thing lying somewhere, as {"at": [1, 0], "thing": "fruit.apple"}',
    ],
    [
      { ...grid, things: [{ at: [0, 0], thing: "fruit.apple", count: 2 }] },
      "things[0].count: not a member of a thing on the streets",
    ],
    [
      { ...grid, things: [{ at: [0, 0], thing: "fruit.plum" }] },
      'things[0].thing: "fruit.plum" is not an object of the list',
    ],
    [
      {
        ...grid,
        missing: [
          [
            [0, 0],
            [1, 0],
          ],
        ],
        things: [
          {
            at: [
              [0, 0],
              [1, 0],
            ],
            thing: "fruit.apple",
          },
        ],
      },
      "things[0].at: no street runs between (1, 1) and (2, 1)",
    ],
    [
      {
        ...grid,
        closed: [
          [
            [0, 0],
            [1, 0],
          ],
        ],
        things: [
          {
            at: [
              [1, 0],
              [0, 0],
            ],
            thing: "fruit.apple",
          },
        ],
      },
      "things[0].at: a thing would hide the barrier or the arrow of this street",
    ],
    [
      {
        ...grid,
        places: [{ at: [1, 1], label: "A" }],
        things: [{ at: [1, 1], thing: "fruit.apple" }],
      },
      "things[0].at: places[0] stands there too",
    ],
    [
      {
        ...grid,
        things: [
          {
            at: [
              [0, 0],
              [0, 2],
            ],
            thing: "fruit.apple",
          },
        ],
      },
      "things[0].at: (1, 1) and (1, 3) are not neighbouring crossings",
    ],
    [{ ...grid, route: [[0, 0]] }, "route: must hold at least 2"],
    [
      {
        ...grid,
        route: [
          [0, 0],
          [2, 0],
        ],
      },
      "route[1]: a walker cannot step from (1, 1) to (3, 1): no open street leads there that way",
    ],
    [
      {
        ...grid,
        oneway: [
          [
            [1, 0],
            [0, 0],
          ],
        ],
        route: [
          [0, 0],
          [1, 0],
        ],
      },
      "route[1]: a walker cannot step from (1, 1) to (2, 1): no open street leads there that way",
    ],
    [
      {
        ...grid,
        route: [
          [0, 0],
          [9, 0],
          [1, 0],
        ],
      },
      "route[1][0]: must be from 0 to 3",
    ],
    [
      { ...grid, route: [[0, 0], "x", [1, 0]] },
      "route[1]: must be a crossing, [column, row] from 0, as [2, 1]",
    ],
  ];
  for (const [scene, problem] of cases)
    assert.ok(refuse(scene).includes(problem), `${problem}\n${refuse(scene).join("\n")}`);
  // A route whose step fails is not read further than that step.
  assert.deepEqual(refuse(variant(town, (s) => ((s.route as unknown[])[3] = [3, 2]))), [
    "route[3]: a walker cannot step from (2, 2) to (4, 3): no open street leads there that way",
  ]);
});

const grid = "Сетка улиц вокруг квадратных кварталов";
const written =
  "Перекрёсток обозначен как (столбец, строка), оба номера считаются от 1 с левого верхнего угла.";

test("the words of streets in Russian say the grid, the places, the streets, the things and the route", () => {
  const ru = new Tongue("ru");
  const scenes = examples("streets") as Obj[];
  // Grade 2: a closed street on the straight way.
  assert.equal(
    streets.describe(scenes[3]!, ru),
    `${grid}, 3 на 2 квартала; 4 перекрёстка по горизонтали и 3 по вертикали. ${written} Названные места: A на перекрёстке (1, 2); B на перекрёстке (4, 2). Улица между (2, 2) и (3, 2) закрыта, на ней заграждение.`,
  );
  // Grade 2: the things a drawn route passes.
  assert.equal(
    streets.describe(scenes[2]!, ru),
    `${grid}, 3 на 3 квартала; 4 перекрёстка по горизонтали и 4 по вертикали. ${written} Яблоко на улице между (1, 4) и (2, 4); яблоко на перекрёстке (2, 3); яблоко на улице между (3, 2) и (4, 2); яблоко на улице между (3, 3) и (3, 4); яблоко на перекрёстке (1, 1). По улицам нарисован маршрут через (1, 4), (2, 4), (2, 3), (2, 2), (3, 2), (4, 2), (4, 1).`,
  );
  assert.equal(
    streets.describe(scenes[7]!, ru),
    `${grid}, 4 на 3 квартала; 5 перекрёстков по горизонтали и 4 по вертикали. ${written} Названные места: дом с меткой H на перекрёстке (1, 4); замок с меткой S на перекрёстке (5, 1); палатка с меткой T на перекрёстке (2, 1). Улицы нет между (3, 2) и (3, 3) — кварталы там сливаются.`,
  );
  assert.match(
    streets.describe(scenes[13]!, ru),
    / Улицы между \(2, 3\) и \(3, 3\); между \(4, 2\) и \(4, 3\) закрыты, на них заграждения\.$/,
  );
  assert.match(
    streets.describe(scenes[16]!, ru),
    / Одностороннее движение, по стрелке: от \(3, 3\) к \(2, 3\); от \(3, 2\) к \(3, 3\)\. Гриб на улице /,
  );
  assert.equal(
    streets.describe(scenes[9]!, ru),
    "Буквы в 5 рядах, ромбом; каждая буква в кружке и соединена с буквами ряда ниже, которых она касается. Ряд 1: S. Ряд 2: U, U. Ряд 3: M, M, M. Ряд 4: U, U. Ряд 5: P.",
  );
  assert.match(streets.describe(scenes[6]!, ru), /^Буквы в 4 рядах, треугольником; /);
  assert.match(
    streets.describe(
      { kind: "streets", cols: 2, rows: 2, places: [{ at: [0, 0], label: "A" }] },
      ru,
    ),
    / Названное место: A на перекрёстке \(1, 1\)\.$/,
  );
});

test("streets draw a place's name in Russian, and refuse a word with no Russian", () => {
  const named: Obj = {
    kind: "streets",
    cols: 3,
    rows: 2,
    places: [{ at: [0, 0], label: "Ben" }],
  };
  const circle = render(named, noto, { lang: "ru" });
  assert.match(circle.svg, />Бен<\/text>/);
  assert.match(circle.alt, / Названное место: Бен на перекрёстке \(1, 1\)\.$/);
  const house = render(
    { ...named, places: [{ at: [2, 1], label: "Ben", thing: "place.house" }] },
    noto,
    { lang: "ru" },
  );
  assert.match(house.svg, />Бен<\/text>/);
  assert.match(house.alt, /дом с меткой Бен на перекрёстке \(3, 2\)/);
  // English keeps the scene's own text.
  assert.match(render(named, noto).svg, />Ben<\/text>/);
  assert.throws(
    () => render({ ...named, places: [{ at: [0, 0], label: "Zoo" }] }, noto, { lang: "ru" }),
    /"Zoo": no words in ru/,
  );
});

test("every example of streets has its words in Russian, in the picture and in its text", () => {
  for (const [i, scene] of examples("streets").entries()) {
    const ru = render(scene, noto, { lang: "ru" });
    assert.deepEqual(latin(ru.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(ru.svg).join(" ")), [], `example ${i + 1}`);
  }
});
