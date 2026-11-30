import assert from "node:assert/strict";
import { test } from "node:test";
import { readNum } from "../src/kinds/numberline-parts.ts";
import {
  countOf,
  degreesOf,
  percentOf,
  pie,
  readShare,
  squareCells,
  writingOf,
} from "../src/kinds/pie.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { examples } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  pie.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = pie.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: parts, slices, small squares, swatches, question marks. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;
/** written tells whether a text is written as it stands. */
const written = (svg: string, words: string) => svg.includes(`>${words}</text>`);

const sports: Obj = {
  kind: "pie",
  charts: [
    {
      title: "Favourite sports",
      parts: [
        { share: "40%", color: "green", label: "Football" },
        { share: "25%", color: "blue", label: "Swimming" },
        { share: "12.5%", color: "yellow", label: "Tennis" },
        { share: "22.5%", color: "purple", label: "Chess", ask: true },
      ],
    },
  ],
};

const marbles: Obj = {
  kind: "pie",
  write: "count",
  unit: "marbles",
  charts: [
    {
      title: "Marbles",
      total: 48,
      parts: [
        { share: "1/4", color: "red", label: "Red" },
        { share: "3/8", color: "blue", label: "Blue", write: "fraction" },
        { share: "1/8", color: "green", label: "Green", write: "degrees" },
        { share: "1/4", color: "yellow", label: "Yellow", write: "none" },
      ],
    },
  ],
};

const bars: Obj = {
  kind: "pie",
  style: "bar",
  cells: 10,
  write: "fraction",
  charts: [
    {
      title: "Year 5",
      total: 30,
      parts: [
        { share: "3/10", color: "red" },
        { share: "1/2", color: "blue" },
        { share: "1/5", color: "green" },
      ],
    },
    {
      total: 40,
      writeTotal: "ask",
      parts: [
        { share: "0.4", color: "red" },
        { share: "0.6", color: "blue" },
      ],
    },
  ],
};

const square: Obj = {
  kind: "pie",
  style: "square",
  unit: "beads",
  charts: [
    {
      title: "Beads",
      total: 200,
      parts: [
        { share: "0.45", color: "green", label: "Green" },
        { share: "7/20", color: "orange", label: "Orange", write: "fraction" },
        { share: "20%", color: "purple", label: "Purple", ask: true },
      ],
    },
  ],
};

function variant(base: Obj, change: (s: Obj) => void): Obj {
  const s = structuredClone(base);
  change(s);
  return s;
}

const partsOf = (s: Obj, i = 0) => (s.charts as Obj[])[i]!.parts as Obj[];

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  const scenes = examples("pie") as Obj[];
  assert.ok(scenes.length >= 14);
  for (const [i, scene] of scenes.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 640, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
  }
});

test("every part, slice, small square, swatch and question mark is drawn once", () => {
  const one = paint(sports).svg;
  assert.equal(drawn(one, "part"), 4);
  assert.equal(drawn(one, "swatch"), 4);
  assert.equal(drawn(one, "ask"), 1);
  assert.equal(drawn(one, "slice"), 0);
  const two = paint(bars).svg;
  assert.equal(drawn(two, "part"), 5);
  // Each bar is cut into 10 slices: the lines inside its parts, 10 less the parts of each bar.
  assert.equal(drawn(two, "slice"), 10 - 3 + 10 - 2);
  assert.equal(drawn(two, "ask"), 1, "the total asked");
  assert.equal(drawn(two, "swatch"), 0, "parts with no names have no key");
  const hundred = paint(square).svg;
  assert.equal(drawn(hundred, "cell"), 100);
  assert.equal(drawn(hundred, "swatch"), 3);
  assert.deepEqual(squareCells((square.charts as never[])[0]!).slice(44, 46), ["green", "orange"]);
  const cut = paint({
    kind: "pie",
    cells: 12,
    write: "none",
    charts: [
      {
        parts: [
          { share: "5/12", color: "orange" },
          { share: "1/3", color: "pink" },
          { share: "1/4", color: "green" },
        ],
      },
    ],
  }).svg;
  assert.equal(drawn(cut, "slice"), 12 - 3);
  assert.equal(drawn(cut, "ask"), 0);
});

test("the values written are exact: percents, fractions, degrees and counts from the total", () => {
  const one = paint(sports).svg;
  for (const v of ["40%", "25%", "12.5%", "Favourite sports"]) assert.ok(written(one, v), v);
  assert.ok(!written(one, "22.5%"), "the part asked shows a question mark only");
  const counts = paint(marbles).svg;
  // 1/4 of 48, 3/8 written as a fraction, 1/8 of a turn, and nothing on the last part.
  assert.ok(written(counts, "12"));
  assert.ok(written(counts, "3") && written(counts, "8"));
  assert.ok(written(counts, "45°"));
  assert.ok(written(counts, "Total: 48 marbles"));
  assert.ok(!written(counts, "18"), "a part written as a fraction shows no count");
  const two = paint(bars).svg;
  assert.ok(written(two, "Total: 30") && written(two, "Total: "));
  assert.ok(written(two, "Year 5"));
  const hundred = paint(square).svg;
  assert.ok(written(hundred, "45%") && written(hundred, "7") && written(hundred, "20"));
  assert.ok(written(hundred, "Total: 200 beads"));
  // The reading and writing of shares.
  assert.deepEqual(readShare("37.5%"), { p: 3, q: 8 });
  assert.deepEqual(readShare("135°"), { p: 3, q: 8 });
  assert.deepEqual(readShare("0.375"), { p: 3, q: 8 });
  assert.deepEqual(readShare("3/8"), { p: 3, q: 8 });
  assert.equal(readShare("3/8%x"), undefined);
  assert.equal(percentOf(readNum("1/8")!), "12.5%");
  assert.equal(percentOf(readNum("1/3")!), undefined);
  assert.equal(percentOf(readNum("1/400")!), "0.25%");
  assert.equal(degreesOf(readNum("1/8")!), 45);
  assert.equal(degreesOf(readNum("1/7")!), undefined);
  const chart = (marbles.charts as never[])[0]!;
  assert.equal(countOf(chart, partsOf(marbles)[1] as never), 18);
  assert.equal(countOf((sports.charts as never[])[0]!, partsOf(sports)[0] as never), undefined);
  assert.equal(writingOf(marbles as never, partsOf(marbles)[2] as never), "degrees");
  assert.equal(writingOf(sports as never, partsOf(sports)[3] as never), "ask");
  assert.equal(writingOf(sports as never, partsOf(sports)[0] as never), "percent");
});

test("a value that does not fit in its sector is written outside, by its arc", () => {
  const thin = paint({
    kind: "pie",
    write: "fraction",
    charts: [
      {
        parts: [
          { share: "1/12", color: "red" },
          { share: "11/12", color: "blue" },
        ],
      },
    ],
  });
  assert.ok(written(thin.svg, "1") && written(thin.svg, "12"));
  // The pointer from the arc out to the value.
  assert.ok(thin.svg.includes('stroke-width="1.6"'));
  assert.ok(thin.height > 2 * 118);
});

test("the words say every part, its colour, name and what is written, and never what is asked", () => {
  const words = pie.describe(sports);
  assert.equal(
    words,
    'A pie chart, titled "Favourite sports", cut from its centre into 4 sectors, the first starting at the top; going clockwise: green "Football", 40%; blue "Swimming", 25%; yellow "Tennis", 12.5%; purple "Chess", a question mark.',
  );
  assert.ok(!words.includes("22.5"));
  assert.equal(
    pie.describe(marbles),
    'A pie chart, titled "Marbles", cut from its centre into 4 sectors, the first starting at the top; going clockwise: red "Red", 12; blue "Blue", 3/8; green "Green", 45°; yellow "Yellow", nothing written. Under it: "Total: 48 marbles".',
  );
  assert.equal(
    pie.describe(bars),
    '2 percent bars, one under another, from the top. Bar 1, titled "Year 5", is cut across into 10 equal slices by thin lines, and into 3 coloured parts; from the left: red, 3 slices, 3/10; blue, 5 slices, 1/2; green, 2 slices, 1/5. Above it, on the right: "Total: 30". Bar 2 is cut across into 10 equal slices by thin lines, and into 2 coloured parts; from the left: red, 4 slices, 2/5; blue, 6 slices, 3/5. Above it, on the right: "Total: ?", with a question mark for the total.',
  );
  // A hundred square is counted in its small squares, so the words count them, the asked part too.
  assert.equal(
    pie.describe(square),
    'A hundred square, titled "Beads": 10 rows of 10 small squares, coloured row by row from the top left; the key beside it gives each colour with what is written: green "Green", 45 small squares, 45%; orange "Orange", 35 small squares, 7/20; purple "Purple", 20 small squares, a question mark. Under it: "Total: 200 beads".',
  );
  const pies = pie.describe(examples("pie")[5] as Obj);
  assert.ok(pies.startsWith("2 pie charts, side by side, from the left. Pie 1, titled"));
  const one = pie.describe({ ...(examples("pie")[2] as Obj) });
  assert.ok(one.startsWith('A percent bar, titled "Apples sold", cut across into 3 parts;'));
});

test("every limit refuses with its path", () => {
  const cases: [Obj, string][] = [
    [{ ...sports, style: "ring" }, "style: must be one of pie, bar, square"],
    [
      { ...sports, write: "words" },
      "write: must be one of percent, fraction, degrees, count, none",
    ],
    [{ ...sports, unit: "a very long unit" }, "unit: at most 12 characters"],
    [{ ...square, cells: 50 }, "cells: a hundred square is always cut into 100 small squares"],
    [{ ...sports, cells: 37 }, "cells: must be from 2 to 36"],
    [{ ...bars, cells: 21 }, "cells: must be from 2 to 20"],
    [{ ...sports, colour: "red" }, "scene.colour: not a member of this kind"],
    [{ ...sports, charts: [] }, "charts: must hold at least 1"],
    [
      { ...square, charts: [...(square.charts as Obj[]), ...(square.charts as Obj[])] },
      "charts: must hold at most 1",
    ],
    [
      { ...sports, charts: Array.from({ length: 4 }, () => (sports.charts as Obj[])[0]) },
      "charts: must hold at most 3",
    ],
    [{ ...sports, charts: ["pie"] }, 'charts[0]: must be a chart, as {"parts":'],
    [
      variant(sports, (s) => ((s.charts as Obj[])[0]!.legend = true)),
      "charts[0].legend: not a member of a chart",
    ],
    [
      variant(sports, (s) => ((s.charts as Obj[])[0]!.title = "A title far too long for a chart")),
      "charts[0].title: at most 24 characters",
    ],
    [
      variant(sports, (s) => ((s.charts as Obj[])[0]!.total = 0)),
      "charts[0].total: must be from 1 to 100000",
    ],
    [
      variant(sports, (s) => ((s.charts as Obj[])[0]!.writeTotal = "ask")),
      "charts[0].writeTotal: the chart has no total to write",
    ],
    [
      variant(marbles, (s) => ((s.charts as Obj[])[0]!.writeTotal = "maybe")),
      "charts[0].writeTotal: must be one of number, ask, none",
    ],
    [
      variant(sports, (s) => ((s.charts as Obj[])[0]!.parts = [partsOf(sports)[0]])),
      "charts[0].parts: must hold at least 2",
    ],
    [
      variant(sports, (s) => ((partsOf(s) as unknown[])[0] = "40%")),
      'charts[0].parts[0]: must be a part, as {"share": "1/4", "color": "red"}',
    ],
    [
      variant(sports, (s) => (partsOf(s)[0]!.size = 3)),
      "charts[0].parts[0].size: not a member of a part",
    ],
    [
      variant(sports, (s) => (partsOf(s)[0]!.color = "teal")),
      "charts[0].parts[0].color: must be a colour",
    ],
    [
      variant(sports, (s) => (partsOf(s)[0]!.label = "Table tennis!")),
      "charts[0].parts[0].label: at most 12 characters",
    ],
    [
      variant(sports, (s) => (partsOf(s)[0]!.ask = false)),
      'charts[0].parts[0].ask: must be true, for "?" where a question asks',
    ],
    [
      variant(sports, (s) => (partsOf(s)[0]!.write = "words")),
      "charts[0].parts[0].write: must be one of",
    ],
    [
      variant(sports, (s) => (partsOf(s)[0]!.share = "forty")),
      "charts[0].parts[0].share: must be the part's exact share of the whole",
    ],
    [
      variant(sports, (s) => (partsOf(s)[0]!.share = 0.4)),
      "charts[0].parts[0].share: must be the part's exact share of the whole",
    ],
    [
      variant(sports, (s) => (partsOf(s)[0]!.share = "100%")),
      "charts[0].parts[0].share: must be more than 0 and less than the whole",
    ],
    [
      variant(sports, (s) => (partsOf(s)[0]!.share = "0%")),
      "charts[0].parts[0].share: must be more than 0 and less than the whole",
    ],
    [
      variant(sports, (s) => {
        partsOf(s)[0]!.share = "1/3";
        partsOf(s)[1]!.share = "6.66666%";
      }),
      "charts[0].parts[0].share: 1/3 is not a percent with at most two decimal places; write it as a fraction",
    ],
    [
      { ...variant(sports, (s) => (partsOf(s)[0]!.share = "40.1%")), write: "degrees" },
      "charts[0].parts[0].share: 40.1% is not a whole number of degrees",
    ],
    [
      { ...variant(sports, (s) => (partsOf(s)[0]!.share = "1/3")), cells: 12 },
      "charts[0].parts[0].share: 1/3 is not a percent",
    ],
    [
      { ...sports, cells: 8 },
      "charts[0].parts[0].share: 40% of 8 slices is not a whole number of them",
    ],
    [
      variant(square, (s) => {
        partsOf(s)[0]!.share = "45.5%";
        partsOf(s)[1]!.share = "34.5%";
      }),
      "charts[0].parts[0].share: 45.5% of 100 small squares is not a whole number of them",
    ],
    [
      { ...sports, write: "count" },
      "charts[0].parts[0].write: a count is worked out from the chart's total; give the total",
    ],
    [
      variant(marbles, (s) => ((s.charts as Obj[])[0]!.total = 50)),
      "charts[0].parts[0].share: 1/4 of 50 is not a whole number",
    ],
    [
      variant(sports, (s) => (partsOf(s)[1]!.color = "green")),
      "charts[0].parts[1].color: green is the colour of an earlier part",
    ],
    [
      variant(sports, (s) => (partsOf(s)[1]!.label = "Football")),
      "charts[0].parts[1].label: Football names an earlier part",
    ],
    [
      variant(sports, (s) => (partsOf(s)[1]!.share = "30%")),
      "charts[0].parts: the shares add up to 21/20, and the parts of a whole make 1",
    ],
    [
      variant(sports, (s) => {
        partsOf(s)[2]!.share = "2%";
        partsOf(s)[3]!.share = "33%";
      }),
      "charts[0].parts[2].share: a sector of less than 9° is too thin to see",
    ],
    [
      variant(sports, (s) => delete partsOf(s)[1]!.label),
      "charts[0].parts[1].label: name every part or none, so that the key names them all",
    ],
    [
      {
        ...sports,
        charts: [
          (sports.charts as Obj[])[0],
          variant((sports.charts as Obj[])[0]!, (c) => ((c.parts as Obj[])[0]!.color = "red")),
        ],
      },
      "charts[0].parts[0]: across the charts a name keeps one colour and a colour one name, as the key shows them; charts[1].parts[0] breaks it",
    ],
    [
      {
        kind: "pie",
        write: "fraction",
        charts: [
          {
            parts: [
              { share: "1/36", color: "red" },
              { share: "1/36", color: "blue" },
              { share: "17/18", color: "green" },
            ],
          },
        ],
      },
      "charts[0].parts[1]: its sector is too narrow for what is written on it, and outside the circle it meets another; make it larger or write none",
    ],
    [
      {
        kind: "pie",
        unit: "ice creams",
        charts: Array.from({ length: 3 }, (_, i) => ({
          title: `Day ${i + 1}`,
          total: 100000,
          parts: [
            { share: "1/2", color: "red" },
            { share: "1/2", color: "blue" },
          ],
        })),
      },
      "charts: the pies would be",
    ],
    [
      variant(bars, (s) => {
        const chart = (s.charts as Obj[])[0]!;
        chart.title = "W".repeat(24);
        chart.total = 100000;
        s.unit = "people asked";
      }),
      "charts[0].title: the title and the total do not fit above the bar together; shorten the title",
    ],
    [
      {
        kind: "pie",
        style: "bar",
        write: "none",
        charts: [
          {
            parts: [
              { share: "1%", color: "red" },
              { share: "99%", color: "blue" },
            ],
          },
        ],
      },
      "charts[0].parts[0]: too narrow to see in a bar; give it a larger share",
    ],
    [
      {
        kind: "pie",
        style: "bar",
        charts: [
          {
            parts: [
              { share: "3.75%", color: "red" },
              { share: "96.25%", color: "blue" },
            ],
          },
        ],
      },
      "charts[0].parts[0]: what is written does not fit in its part of the bar; make the part larger or write none",
    ],
  ];
  for (const [scene, problem] of cases) {
    const got = refuse(scene);
    assert.ok(
      got.some((p) => p.startsWith(problem)),
      `expected "${problem}", got ${JSON.stringify(got)}`,
    );
  }
});
