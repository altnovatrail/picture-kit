import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { layoutOf } from "../src/kinds/axes-parts.ts";
import { gap } from "../src/kinds/plane-parts.ts";
import { type Say, tongueOf } from "../src/lang.ts";
import { check, describe, render, SceneError } from "../src/render.ts";
import { drawnWords, examples, latin, texts } from "./uses.ts";

/** way reads points written as "0,0 10,8". */
const way = (words: string) => words.split(" ").map((p) => p.split(",").map(Number));
const scenes = examples("axes") as Record<string, unknown>[];
const ru: Say = { lang: "ru", texts };
const line = (from: number, to: number, step = 1, title?: string) => ({
  from,
  to,
  step,
  ...(title ? { title } : {}),
});
const paper = (more: object, across = line(-8, 4), up = line(-1, 7)) => ({
  kind: "axes",
  across,
  up,
  ...more,
});
const graph = (more: object) =>
  paper(more, line(0, 40, 10, "seconds"), line(0, 12, 2, "metres each second"));
const A = { at: [-6, 1], label: "A" };
const wave = {
  points: way("0,0 10,8 30,8 40,0"),
};

test("a paper of points says both numbers of each, with the signs of its language", () => {
  assert.equal(
    describe(scenes[0]),
    "Squared paper with two numbered lines that meet at 0: the line across goes from −8 to 4, the line up from −1 to 7, with a line of the paper at every 1. Marked on it: point A at (−6, 1) and point B at (2, 5).",
  );
  assert.equal(
    describe(scenes[0], ru),
    "Клетчатая бумага и две числовые линии, которые пересекаются в нуле: вправо числа от −8 до 4, вверх от −1 до 7, сторона клетки 1. Отмечены точка A в (−6; 1) и точка B в (2; 5).",
  );
  const one = paper({ points: [{ at: [0.5, 1] }] });
  assert.match(describe(one), /Marked on it: a point at \(0\.5, 1\)\.$/);
  assert.match(describe(one, ru), /Отмечена точка в \(0,5; 1\)\.$/);
});

test("a graph says its titles, every bend, the looks of its lines and the area coloured", () => {
  assert.equal(
    describe(scenes[3]),
    "A graph on squared paper. The line across shows minutes, from 0 to 50, with a line of the paper at every 5; the line up shows metres from home, from 0 to 1600, with a line of the paper at every 200. A blue line goes from (0, 0) through (10, 500), (15, 100) and (35, 1500) to (45, 1500).",
  );
  assert.match(describe(scenes[4]), /A dashed red line "Wes" goes from \(10, 0\)/);
  assert.match(describe(scenes[4], ru), /Пунктирная красная линия «Уэс» идёт из \(10; 0\) через/);
  assert.match(
    describe(scenes[6]),
    /A red line "Tram" goes from \(0, 0\) straight to \(20, 12\)\. The area between it and the line across is coloured\./,
  );
  assert.match(describe(scenes[6], ru), /Область между ней и нижней линией закрашена\./);
  assert.match(describe(scenes[11]), /to \(0, 0\), with an arrowhead at its end\.$/);
  assert.match(describe(scenes[11], ru), /в \(0; 0\), на её конце стрелка\.$/);
  assert.match(describe(scenes[2]), /A yellow triangle has its corners at \(1, 1\), \(5, 1\) and/);
  assert.match(
    describe(scenes[2], ru),
    /Жёлтый треугольник с углами \(1; 1\); \(5; 1\) и \(5; 4\)/,
  );
  const square = paper({
    shapes: [
      {
        corners: way("0,0 2,0 2,2 0,2"),
        color: "orange",
      },
    ],
  });
  assert.match(describe(square), /An orange figure has its corners at/);
  assert.match(describe(square, ru), /Оранжевая фигура с углами/);
});

test("an asked height is a question mark at every bend as high, and the line up has 0 alone", () => {
  const scene = graph({ lines: [wave], ask: "lines[0].points[2]" });
  assert.deepEqual(check(scene), []);
  for (const say of [{}, ru]) {
    const { svg, alt } = render(scene, noto, say);
    assert.equal(alt.split("?").length - 1, 2);
    assert.doesNotMatch(alt, /\b(8|12)\b/);
    assert.deepEqual(
      drawnWords(svg).filter((w) => /[\d?]/.test(w)),
      ["?", "10", "20", "30", "40", "0"],
    );
  }
  assert.match(describe(scene), /the line up shows metres each second and has no number but 0\./);
  assert.match(describe(scene, ru), /метры в секунду, из чисел подписан только 0\./);
});

test("the picture has a dot for each point and bend, and a head where a line has one", () => {
  const count = (svg: string, name: string) => svg.split(`class="${name}"`).length - 1;
  scenes.forEach((scene, i) => {
    const { svg } = render(scene, noto);
    const lines = (scene.lines ?? []) as { points: unknown[]; arrow?: true }[];
    const bends = lines.reduce((m, l) => m + l.points.length - (l.arrow ? 1 : 0), 0);
    assert.equal(count(svg, "point"), ((scene.points ?? []) as unknown[]).length, `${i}`);
    assert.equal(count(svg, "bend"), bends, `${i}`);
    assert.equal(count(svg, "line"), lines.length, `${i}`);
    assert.equal(count(svg, "shape"), ((scene.shapes ?? []) as unknown[]).length, `${i}`);
    assert.equal(count(svg, "fill"), scene.fill === undefined ? 0 : 1, `${i}`);
  });
});

test("on every sheet, in both languages, no text covers another and each is legible", () => {
  for (const sheet of ["wide", "narrow", "phone"] as const)
    for (const lang of [{}, ru])
      scenes.forEach((scene, i) => {
        const say = { ...lang, sheet };
        assert.deepEqual(check(scene, say), [], `${i}`);
        const lay = layoutOf(scene as never, tongueOf(say));
        const boxes = [...lay.numbers, ...lay.letters, ...lay.names].flatMap((l) =>
          l ? [l.box] : [],
        );
        boxes.forEach((a, j) => {
          assert.ok(a.x0 >= 0 && a.x1 <= lay.width && a.y0 >= 0 && a.y1 <= lay.height, `${i}`);
          for (const b of boxes.slice(j + 1)) assert.ok(gap(a, b) > 0, `${sheet} ${i}`);
        });
        const { svg, width } = render(scene, noto, say);
        const sizes = [...svg.matchAll(/font-size="([\d.]+)"/g)].map((m) => Number(m[1]));
        const shown = sheet === "wide" ? 1 : Math.min(0.8, 255 / width);
        assert.ok(Math.min(...sizes) * shown >= 9, `${sheet} ${i}`);
        assert.ok(width <= (sheet === "wide" ? 640 : 425), `${sheet} ${i}: ${width}`);
        if (say.lang === "ru") assert.deepEqual(latin(drawnWords(svg).join(" ")), []);
      });
});

test("the numbers stand by their line, and along the edge where something would cover one", () => {
  const rows = (scene: object) => {
    const { numbers, paper } = layoutOf(scene as never, tongueOf());
    return numbers.filter((l) => l.at.y > paper.y1).length;
  };
  assert.equal(rows(paper({ points: [A] })), 0);
  assert.ok(rows(paper({ points: [{ at: [2, -0.5] }] })) > 0);
  // More than eight steps are numbered at every second line of the paper, or wider apart.
  const wide = layoutOf(
    paper({ points: [A] }, line(-16, 0, 2), line(0, 32, 2)) as never,
    tongueOf({ sheet: "phone" }),
  ).numbers.map((l) => l.words);
  assert.deepEqual(wide, [
    "−16",
    "−12",
    "−8",
    "−4",
    "4",
    "8",
    "12",
    "16",
    "20",
    "24",
    "28",
    "32",
    "0",
  ]);
});

test("names of lines with no room beside them stand in a legend, in as many rows as they need", () => {
  const close = (k: number) => ({
    points: [
      [0, k],
      [40, k],
    ],
  });
  const named = ["Hana", "Kay", "Noor"].map((label, k) => ({ ...close(k), label }));
  const scene = graph({ lines: named });
  assert.deepEqual(check(scene), []);
  const lay = layoutOf(scene as never, tongueOf());
  assert.deepEqual(lay.names, [undefined, undefined, undefined]);
  assert.deepEqual(
    lay.legend.map((l) => l.words),
    ["Hana", "Kay", "Noor"],
  );
  const long = named.map((l, i) => ({ ...l, label: `${"abc"[i]} long names` }));
  const narrow = layoutOf(graph({ lines: long }) as never, tongueOf({ sheet: "narrow" }));
  assert.equal(new Set(narrow.legend.map((l) => l.at.y)).size, 2);
  assert.match(render(graph({ lines: long }), noto, { sheet: "narrow" }).svg, /c long names/);
});

test("each limit of the scene is refused with its path", () => {
  const cases: [object, RegExp][] = [
    [{ kind: "axes", across: 3, up: line(0, 4), points: [A] }, /^across: must be a numbered line/],
    [paper({ points: [A] }, line(1, 4)), /^across\.from: must be from -10000 to 0/],
    [paper({ points: [A] }, line(-8, 4.5)), /^across\.to: must be a whole number/],
    [
      paper({ points: [A] }, line(-8, 5, 2), line(0, 6, 2)),
      /^across: from and to must be multiples/,
    ],
    [
      paper({ points: [A] }, line(-8, 9)),
      /^across: from -8 to 9 by 1 is 17 steps; must be 2 to 16/,
    ],
    [paper({ points: [A] }, line(0, 1)), /^across: from 0 to 1 by 1 is 1 steps/],
    [paper({ points: [A] }, line(-8, 4, 2)), /^up\.step: must be the step across, 2|^up: from/],
    [paper({ points: [A] }, line(-8, 4), line(-2, 6, 2)), /^up\.step: must be the step across, 1/],
    [paper({ points: [A] }, line(0, 4, 1, "minutes")), /^up\.title: a graph has a title on both/],
    [paper({ points: [A] }, line(0, 4), line(0, 4, 1, "metres apart")), /^across\.title: a graph/],
    [
      paper({ points: [A] }, line(0, 4, 1, "days")),
      /^across\.title: must be one of minutes, seconds/,
    ],
    [paper({ points: [A] }, line(-2, 4, 1, "hours")), /^across\.from: a graph starts at 0/],
    [paper({}), /^scene: the paper is empty/],
    [paper({ color: "red" }), /^scene\.color: not a member/],
    [paper({ points: [3] }), /^points\[0\]: must be a point/],
    [paper({ points: [{ at: 3 }] }), /^points\[0\]\.at: must be \[across, up\]/],
    [paper({ points: [{ at: [0.25, 1] }] }), /^points\[0\]\.at\[0\]: must be a multiple of 0\.5/],
    [
      paper({ points: [{ at: [0, 8] }] }),
      /^points\[0\]\.at\[1\]: must be on the paper, from -1 to 7/,
    ],
    [paper({ points: [A, { at: [-6, 1] }] }), /^points\[1\]\.at: points\[0\] is there already/],
    [paper({ points: [A, { at: [0, 1], label: "A" }] }), /^points\[1\]\.label: points\[0\] has it/],
    [
      paper({ points: Array.from({ length: 9 }, (_, i) => ({ at: [i - 8, 0] })) }),
      /^points: .* at most 8/,
    ],
    [paper({ lines: [3] }), /^lines\[0\]: must be a line/],
    [paper({ lines: [{ points: [[0, 0]] }] }), /^lines\[0\]\.points: must hold at least 2/],
    [
      paper({
        lines: [
          {
            points: way("0,0 0,0"),
          },
        ],
      }),
      /^lines\[0\]\.points\[1\]: is where/,
    ],
    [
      paper({
        lines: [
          {
            points: way("0,0 1,0"),
            color: "yellow",
          },
        ],
      }),
      /^lines\[0\]\.color: must be/,
    ],
    [
      paper({
        lines: [
          {
            points: way("0,0 1,0"),
            arrow: false,
          },
        ],
      }),
      /^lines\[0\]\.arrow: must be true/,
    ],
    [
      graph({
        lines: [
          { ...wave, label: "A" },
          { ...wave, label: "A" },
        ],
      }),
      /^lines\[1\]\.label: lines\[0\]/,
    ],
    [
      graph({
        lines: [
          {
            points: way("10,0 10,4"),
          },
        ],
      }),
      /^lines\[0\]\.points\[1\]: must be farther right/,
    ],
    [paper({ shapes: [3] }), /^shapes\[0\]: must be a figure/],
    [
      paper({
        shapes: [
          {
            corners: way("0,0 2,2 2,0 0,2"),
          },
        ],
      }),
      /^shapes\[0\]\.corners: two sides/,
    ],
    [
      paper({
        shapes: [
          {
            corners: way("0,0 1,1 2,2"),
          },
        ],
      }),
      /^shapes\[0\]\.corners: two sides/,
    ],
    [
      paper({
        shapes: [
          {
            corners: way("0,0 1,1 9,2"),
          },
        ],
      }),
      /^shapes\[0\]\.corners\[2\]\[0\]: must be on/,
    ],
    [
      paper({
        lines: [
          {
            points: way("0,0 1,0"),
          },
        ],
        fill: 0,
      }),
      /^fill: only a graph/,
    ],
    [graph({ lines: [wave], fill: 1 }), /^fill: must be the index of one of lines/],
    [paper({ points: [A], ask: "lines[0].points[1]" }), /^ask: only a graph/],
    [graph({ lines: [wave], ask: "lines[0]" }), /^ask: must name a bend/],
    [graph({ lines: [wave], ask: 3 }), /^ask: must name a bend/],
    [graph({ lines: [wave], ask: "lines[0].points[0]" }), /^ask: this bend is at 0/],
    [
      graph({
        lines: [
          wave,
          {
            points: way("0,4 40,4"),
          },
        ],
        ask: "lines[0].points[1]",
      }),
      /^lines\[1\]\.points\[0\]: with ask every bend is at 0 or as high/,
    ],
    [
      graph({ lines: [wave], points: [{ at: [10, 2] }], ask: "lines[0].points[1]" }),
      /^points: with ask/,
    ],
  ];
  for (const [scene, why] of cases) assert.match(check(scene)[0] ?? "none", why);
});

test("a letter with no room beside its point is refused, in Russian where only its word is too long", () => {
  const at = way("0,0 1,0 2,0 0,1 2,1 0,2 1,2");
  const crowd = (word: string) => ({
    kind: "axes",
    across: line(-8, 8),
    up: line(-8, 8),
    points: [...at.map((p) => ({ at: p })), { at: [1, 1], label: word }],
  });
  assert.match(check(crowd("Middle"))[0]!, /^points\[7\]\.label: there is no room/);
  const scene = crowd("o");
  assert.deepEqual(check(scene, { sheet: "narrow" }), []);
  const long: Say = { lang: "ru", texts: { o: "Середина пруда" } };
  assert.match(check(scene, long)[0]!, /^points\[7\]\.label: there is no room/);
  assert.throws(() => render(scene, noto, long), SceneError);
});
