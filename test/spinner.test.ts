import assert from "node:assert/strict";
import { test } from "node:test";
import {
  bagChances,
  chancesOf,
  pairsOf,
  type SpinnerScene,
  spinner,
  sumOf,
} from "../src/kinds/spinner.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { examples, uses } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  spinner.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = spinner.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;
/** balls counts the balls drawn: each has one shine. */
const balls = (svg: string) => svg.split('fill-opacity="0.6"').length - 1;
/** cells counts the numbers written in a table's cells, and degrees the angles written. */
const cells = (svg: string) => svg.split('font-weight="500"').length - 1;
const degrees = (svg: string) => svg.split('font-weight="600"').length - 1;

const four: Obj = {
  kind: "spinner",
  spinners: [
    { sectors: [{ color: "red" }, { color: "blue" }, { color: "red" }, { color: "yellow" }] },
  ],
};
const angled: Obj = {
  kind: "spinner",
  spinners: [
    {
      sectors: [
        { color: "red", angle: 150 },
        { color: "blue", angle: 120 },
        { color: "yellow", angle: 90 },
      ],
      pointer: "rim",
    },
  ],
  degrees: true,
};
const jars: Obj = {
  kind: "spinner",
  bags: [
    {
      items: [
        { thing: { ball: "red" }, count: 2 },
        { thing: { ball: "blue" }, count: 3 },
      ],
      label: "A",
    },
    { holder: "basket", items: [{ thing: "fruit.apple", count: 4 }], label: "B" },
  ],
};
const numbered = (texts: string[]) => ({
  sectors: texts.map((text, i) => ({
    color: (["red", "blue", "green", "orange"] as const)[i % 4],
    text,
  })),
});
const paired: Obj = {
  kind: "spinner",
  spinners: [
    { ...numbered(["1", "2", "3"]), label: "A" },
    { ...numbered(["1", "2", "3", "4"]), label: "B" },
  ],
  table: { op: "+" },
};
const dice: Obj = { kind: "spinner", table: { op: "×", blank: true } };

function variant(base: Obj, change: (s: Obj) => void): Obj {
  const s = structuredClone(base);
  change(s);
  return s;
}
const part = (s: Obj, i = 0) => (s.spinners as Obj[])[i]!.sectors as unknown[];

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  const scenes = examples("spinner") as Obj[];
  assert.ok(scenes.length >= 12);
  for (const [i, scene] of scenes.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 640, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
  }
});

test("every part, arrow, ball, angle and cell is drawn once", () => {
  const a = paint(four).svg;
  assert.equal(drawn(a, "part"), 4);
  assert.equal(drawn(a, "arrow"), 1);
  assert.equal(degrees(a), 0);
  const b = paint(angled).svg;
  assert.equal(drawn(b, "part"), 3);
  assert.equal(drawn(b, "arrow"), 1);
  assert.equal(degrees(b), 3);
  assert.match(b, />150°</);
  const c = paint(jars).svg;
  assert.equal(balls(c), 5);
  assert.equal(uses(c, "1f34e"), 4);
  const d = paint(paired).svg;
  assert.equal(drawn(d, "part"), 7);
  assert.equal(drawn(d, "arrow"), 2);
  assert.equal(cells(d), 12);
  const e = paint(dice).svg;
  assert.equal(cells(e), 0);
  assert.equal(cells(paint({ kind: "spinner", table: { op: "+" } }).svg), 36);
  // Three spinners and a table do not fit one row: the table goes under them.
  const three = paint({
    ...paired,
    spinners: [...(paired.spinners as Obj[]), { ...numbered(["5", "6"]), label: "C" }],
    table: undefined,
  });
  assert.ok(three.width <= 640);
  const wrapped = paint(paired);
  assert.ok(wrapped.width <= 640);
});

test("the words say every part, thing and cell, and never a chance", () => {
  assert.equal(
    spinner.describe(four),
    "A spinner has 4 equal parts, from the top clockwise: red, blue, red and yellow; an arrow spins on a pin in its middle.",
  );
  assert.equal(
    spinner.describe(angled),
    "A spinner has 3 parts of 150°, 120° and 90°, from the top clockwise: red, blue and yellow, each part's angle written beside it; it spins under a pointer on its rim.",
  );
  assert.equal(
    spinner.describe(jars),
    "Jar A holds 2 red balls and 3 blue balls. Basket B holds 4 apples.",
  );
  assert.equal(
    spinner.describe(paired),
    "Spinner A has 3 equal parts, from the top clockwise: 1 on red, 2 on blue and 3 on green; an arrow spins on a pin in its middle. Spinner B has 4 equal parts, from the top clockwise: 1 on red, 2 on blue, 3 on green and 4 on orange; an arrow spins on a pin in its middle. A table of the outcomes of the two spinners: the numbers of spinner A down the side, those of spinner B along the top, and in each cell their sum.",
  );
  assert.equal(
    spinner.describe(dice),
    "A table of the outcomes of two dice: the faces of the first die, 1, 2, 3, 4, 5 and 6, down the side, those of the second, 1, 2, 3, 4, 5 and 6, along the top; its cells are empty, for their products.",
  );
  const unnamed = variant(paired, (s) => {
    for (const sp of s.spinners as Obj[]) delete sp.label;
  });
  assert.equal(
    spinner.describe(unnamed),
    "Two spinners. The first has 3 equal parts, from the top clockwise: 1 on red, 2 on blue and 3 on green; an arrow spins on a pin in its middle. The second has 4 equal parts, from the top clockwise: 1 on red, 2 on blue, 3 on green and 4 on orange; an arrow spins on a pin in its middle. A table of the outcomes of the two spinners: the numbers of the first spinner down the side, those of the second spinner along the top, and in each cell their sum.",
  );
  const odd: Obj = {
    kind: "spinner",
    spinners: [
      {
        sectors: [
          { color: "green", thing: "fruit.pear" },
          { color: "white", text: "A" },
          ...Array.from({ length: 5 }, () => ({ color: "gray" })),
        ],
      },
    ],
    bags: [{ holder: "box", items: [{ thing: { ball: "pink" }, count: 2 }] }],
    table: undefined,
  };
  delete odd.table;
  assert.equal(
    spinner.describe(odd),
    "A spinner has 7 equal parts, from the top clockwise: a pear on green, A on white, grey, grey, grey, grey and grey; an arrow spins on a pin in its middle. A box holds 2 pink balls.",
  );
  assert.match(
    spinner.describe({ ...odd, degrees: true }),
    /7 equal parts, from the top clockwise: .*, each part's angle written beside it/,
  );
  assert.match(paint({ ...odd, degrees: true }).svg, />51 3\/7°</);
});

test("chances are exact fractions", () => {
  const s = four as SpinnerScene;
  assert.deepEqual(chancesOf(s.spinners![0]!), [
    { p: 1, q: 4 },
    { p: 1, q: 4 },
    { p: 1, q: 4 },
    { p: 1, q: 4 },
  ]);
  assert.deepEqual(chancesOf((angled as SpinnerScene).spinners![0]!), [
    { p: 5, q: 12 },
    { p: 1, q: 3 },
    { p: 1, q: 4 },
  ]);
  assert.deepEqual(bagChances((jars as SpinnerScene).bags![0]!), [
    { p: 2, q: 5 },
    { p: 3, q: 5 },
  ]);
  const pairs = pairsOf(paired as SpinnerScene);
  assert.equal(pairs.length, 12);
  assert.deepEqual(pairs[5], { first: 2, second: 2, result: 4, chance: { p: 1, q: 12 } });
  assert.deepEqual(sumOf(pairs.map((p) => p.chance)), { p: 1, q: 1 });
  const special = pairsOf({ kind: "spinner", table: { op: "+", rows: [1, 1, 2, 2, 3, 3] } });
  assert.deepEqual(
    special.slice(0, 2).map((p) => p.result),
    [2, 3],
  );
  assert.deepEqual(pairsOf(four as SpinnerScene), []);
  assert.deepEqual(pairsOf({ kind: "spinner", bags: [] }), []);
});

test("every limit refuses with its path", () => {
  const cases: [Obj, string][] = [
    [{ ...four, colour: "red" }, "scene.colour: not a member of this kind"],
    [{ kind: "spinner" }, "scene: give spinners, bags or a table"],
    [{ kind: "spinner", spinners: [] }, "spinners: must hold at least 1"],
    [{ kind: "spinner", spinners: [1, 2, 3, 4] }, "spinners: must hold at most 3"],
    [{ kind: "spinner", spinners: [3] }, "spinners[0]: must be an object with sectors"],
    [{ ...four, degrees: false }, "degrees: must be true, or left out"],
    [{ ...jars, degrees: true }, "degrees: there is no spinner to write them on"],
    [
      variant(four, (s) => ((s.spinners as Obj[])[0]!.label = "ABCD")),
      "spinners[0].label: at most 3 characters",
    ],
    [
      variant(four, (s) => ((s.spinners as Obj[])[0]!.pointer = "hand")),
      "spinners[0].pointer: must be one of arrow, rim",
    ],
    [
      variant(four, (s) => ((s.spinners as Obj[])[0]!.sectors = [{ color: "red" }])),
      "spinners[0].sectors: must hold at least 2",
    ],
    [
      variant(four, (s) => {
        (s.spinners as Obj[])[0]!.sectors = Array.from({ length: 13 }, () => ({ color: "red" }));
      }),
      "spinners[0].sectors: must hold at most 12",
    ],
    [
      variant(four, (s) => (part(s)[0] = 5)),
      "spinners[0].sectors[0]: must be an object with a color",
    ],
    [
      variant(four, (s) => (part(s)[0] = { color: "teal" })),
      "spinners[0].sectors[0].color: must be a colour of the palette",
    ],
    [
      variant(four, (s) => (part(s)[0] = { color: "red", size: 2 })),
      "spinners[0].sectors[0].size: not a member of a part of a spinner",
    ],
    [
      variant(four, (s) => (part(s)[0] = { color: "red", text: "1", thing: "fruit.pear" })),
      "spinners[0].sectors[0]: a part shows a text or a thing, not both",
    ],
    [
      variant(four, (s) => (part(s)[0] = { color: "red", text: "1234" })),
      "spinners[0].sectors[0].text: at most 3 characters",
    ],
    [
      variant(four, (s) => (part(s)[0] = { color: "red", thing: { ask: true } })),
      'spinners[0].sectors[0].thing: a part shows what is there: no "?" and no empty place',
    ],
    [
      variant(four, (s) => (part(s)[0] = { color: "red", thing: "fruit.plum" })),
      'spinners[0].sectors[0].thing: "fruit.plum" is not an object of the list',
    ],
    [
      variant(four, (s) => (part(s)[0] = { color: "red", thing: { ball: "red", label: "12" } })),
      "spinners[0].sectors[0].thing.label: its text would be 12.5 px, less than 14",
    ],
    [
      variant(four, (s) => (part(s)[0] = { color: "red", angle: 10 })),
      "spinners[0].sectors[0].angle: must be from 20 to 340",
    ],
    [
      variant(four, (s) => (part(s)[0] = { color: "red", angle: 90 })),
      "spinners[0].sectors: give every part its angle, or none of them for equal parts",
    ],
    [
      variant(angled, (s) => (part(s)[0] = { color: "red", angle: 160 })),
      "spinners[0].sectors: the angles add up to 370°, not 360°",
    ],
    [
      variant(angled, (s) => {
        delete s.degrees;
        part(s)[0] = { color: "red", angle: 140 };
        part(s)[1] = { color: "blue", angle: 130 };
      }),
      "spinners[0].sectors: the picture cannot show these angles; give all multiples of 30° or all of 45°, or degrees: true",
    ],
    [
      variant(four, (s) => {
        (s.spinners as Obj[])[0]!.sectors = Array.from({ length: 12 }, () => ({
          color: "red",
          text: "100",
        }));
      }),
      'spinners[0].sectors[0].text: "100" does not fit a part of 30°',
    ],
    [
      variant(four, (s) => {
        (s.spinners as Obj[])[0]!.sectors = Array.from({ length: 12 }, () => ({
          color: "red",
          thing: "fruit.pear",
        }));
      }),
      "spinners[0].sectors[0].thing: a thing does not fit a part of 30°",
    ],
    [{ kind: "spinner", bags: [] }, "bags: must hold at least 1"],
    [{ kind: "spinner", bags: [7] }, "bags[0]: must be an object with items"],
    [
      variant(jars, (s) => ((s.bags as Obj[])[0]!.holder = "sack")),
      "bags[0].holder: must be one of jar, box, basket",
    ],
    [
      variant(jars, (s) => ((s.bags as Obj[])[0]!.label = "LONG")),
      "bags[0].label: at most 3 characters",
    ],
    [
      variant(jars, (s) => ((s.bags as Obj[])[0]!.items = [])),
      "bags[0].items: must hold at least 1",
    ],
    [
      variant(jars, (s) => ((s.bags as Obj[])[0]!.items = [3])),
      "bags[0].items[0]: must be an object with a thing and a count",
    ],
    [
      variant(
        jars,
        (s) => ((s.bags as Obj[])[0]!.items = [{ thing: { ball: "red" }, count: 2, size: 1 }]),
      ),
      "bags[0].items[0].size: not a member of an item of a jar",
    ],
    [
      variant(jars, (s) => ((s.bags as Obj[])[0]!.items = [{ thing: { empty: true }, count: 2 }])),
      'bags[0].items[0].thing: a jar holds things: no "?" and no empty place',
    ],
    [
      variant(
        jars,
        (s) => ((s.bags as Obj[])[0]!.items = [{ thing: { ball: "red", label: "1" }, count: 2 }]),
      ),
      "bags[0].items[0].thing.label: its text would be 13.4 px, less than 14",
    ],
    [
      variant(jars, (s) => ((s.bags as Obj[])[0]!.items = [{ thing: { ball: "red" }, count: 25 }])),
      "bags[0].items[0].count: must be from 1 to 24",
    ],
    [
      variant(jars, (s) => {
        (s.bags as Obj[])[0]!.items = [
          { thing: { ball: "red" }, count: 2 },
          { thing: { ball: "red" }, count: 3 },
        ];
      }),
      "bags[0].items[1]: red balls stand in two items",
    ],
    [
      variant(jars, (s) => ((s.bags as Obj[])[0]!.items = [{ thing: { ball: "red" }, count: 1 }])),
      "bags[0].items: a jar holds from 2 to 24 things, not 1",
    ],
    [
      variant(jars, (s) => {
        (s.bags as Obj[])[0]!.items = [
          { thing: { ball: "red" }, count: 20 },
          { thing: { ball: "blue" }, count: 5 },
        ];
      }),
      "bags[0].items: a jar holds from 2 to 24 things, not 25",
    ],
    [
      variant(jars, (s) => ((s.bags as Obj[])[1]!.label = "A")),
      "scene: two spinners or jars share a label",
    ],
    [{ ...dice, table: 3 }, "table: must be an object with an op"],
    [{ ...dice, table: { op: "-" } }, "table.op: must be one of +, ×, difference"],
    [{ ...dice, table: { op: "+", blank: false } }, "table.blank: must be true, or left out"],
    [{ ...dice, table: { op: "+", rows: [1, 2] } }, "table.rows: must hold at least 6"],
    [
      { ...dice, table: { op: "+", cols: [1, 2, 3, 4, 5, 100] } },
      "table.cols[5]: must be from 0 to 99",
    ],
    [{ ...dice, table: { op: "+", size: 2 } }, "table.size: not a member of a table of outcomes"],
    [
      { ...four, table: { op: "+" } },
      "table: a table lists the outcomes of two spinners, or of two dice when there are none",
    ],
    [
      { ...paired, table: { op: "+", rows: [1, 2, 3] } },
      "table.rows: the table lists the numbers of the two spinners; leave rows out",
    ],
    [
      variant(paired, (s) => {
        (s.spinners as Obj[])[1]!.sectors = [
          { color: "red", text: "1", angle: 180 },
          { color: "blue", text: "2", angle: 180 },
        ];
      }),
      "spinners[1].sectors: the cells of a table are alike in chance only for spinners of equal parts",
    ],
    [
      variant(paired, (s) => {
        (s.spinners as Obj[])[1] = numbered(["1", "2", "3", "4", "5", "6", "7"]);
      }),
      "spinners[1].sectors: a table lists at most 6 parts of a spinner",
    ],
    [
      variant(paired, (s) => (part(s, 1)[2] = { color: "red", text: "C" })),
      "spinners[1].sectors[2].text: a table of outcomes reads a whole number on each part",
    ],
  ];
  for (const [scene, problem] of cases) {
    const problems = refuse(scene);
    assert.ok(problems.includes(problem), `${problem}\n${problems.join("\n")}`);
  }
});
