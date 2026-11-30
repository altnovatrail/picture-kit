import assert from "node:assert/strict";
import { test } from "node:test";
import { endsOf, flowchart, goesOn, hasLoop, run, type Step } from "../src/kinds/flowchart.ts";
import { apply, checkOf, digitSum, holds, opOf, reverse } from "../src/kinds/flowchart-parts.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { examples } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  flowchart.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = flowchart.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: boxes, diamonds, hexagons, IN, OUT, ends, heads, meeting dots. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;
/** written counts a label written in the picture. */
const written = (svg: string, words: string) => svg.split(`>${words}</text>`).length - 1;

const gallery = examples("flowchart") as Obj[];
const chart = (steps: unknown[], more: Obj = {}): Obj => ({
  kind: "flowchart",
  input: 5,
  steps,
  ...more,
});

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  assert.ok(gallery.length >= 9);
  for (const [i, scene] of gallery.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 640, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
  }
});

test("each box works its operation, each diamond answers its question, and a run counts its way", () => {
  const box = (text: string, n: number) => apply(opOf(text)!, n);
  assert.deepEqual(
    ["+ 3", "- 3", "× 3", "÷ 3", "square", "reverse", "digit sum"].map((b) => box(b, 120)),
    [123, 117, 360, 40, 14400, 21, 3],
  );
  assert.equal(reverse(1050), 501);
  assert.equal(digitSum(98765), 35);
  for (const [text, why] of [
    ["÷ 7", /^120 ÷ 7 is no whole number$/],
    ["- 121", /^120 − 121 falls below 0$/],
    ["× 9000", /^120 × 9000 passes 1000000$/],
  ] as const)
    assert.throws(
      () => box(text, 120),
      (e: { said: string }) => why.test(e.said),
    );
  assert.throws(
    () => box("square", 1001),
    (e: { said: string }) => e.said === "1001 squared passes 1000000",
  );
  const asks = (test: string, n: number) => holds(checkOf(test)!, n);
  const at = [9, 10, 15, 20];
  const tests: [string, boolean[]][] = [
    ["even", [false, true, false, true]],
    ["odd", [true, false, true, false]],
    ["> 10", [false, false, true, true]],
    ["< 10", [true, false, false, false]],
    ["= 10", [false, true, false, false]],
    ["≥ 10", [false, true, true, true]],
    ["≤ 10", [true, true, false, false]],
    ["≠ 10", [true, false, true, true]],
    ["multiple of 5", [false, true, true, true]],
    ["ends in 5", [false, false, true, false]],
  ];
  for (const [t, want] of tests)
    assert.deepEqual(
      at.map((n) => asks(t, n)),
      want,
      t,
    );
  for (const wrong of ["prime", "> ten", "multiple of", "ends in 12", 5])
    assert.equal(checkOf(wrong), undefined);
  for (const wrong of ["+3", "plus 3", "× 12345", 3]) assert.equal(opOf(wrong), undefined);
  // 6, 3, 10, 5, 16, 8, 4, 2, 1: eight times round, the odd numbers through two boxes.
  const collatz: Step[] = [
    { while: "≠ 1", do: [{ if: "even", yes: ["÷ 2"], no: ["× 3", "+ 1"] }] },
  ];
  assert.deepEqual(run(collatz, 6), { output: 1, loops: 8, boxes: 10 });
  assert.deepEqual(run(collatz, 1), { output: 1, loops: 0, boxes: 0 });
  assert.deepEqual(run([{ until: "> 100", do: ["× 2", "- 3"] }], 5), {
    output: 131,
    loops: 6,
    boxes: 12,
  });
  assert.deepEqual(run([{ repeat: 3, do: ["square"] }], 2), { output: 256, loops: 3, boxes: 3 });
  const tree: Step[] = [
    {
      if: "even",
      yes: [{ end: "A" }],
      no: [{ while: "< 9", do: [{ if: "= 7", yes: [{ end: "B" }] }, "+ 2"] }],
    },
  ];
  assert.deepEqual(run(tree, 4), { end: "A", loops: 0, boxes: 0 });
  assert.deepEqual(run(tree, 3), { end: "B", loops: 3, boxes: 2 });
  assert.deepEqual(run(tree, 9), { output: 9, loops: 0, boxes: 0 });
  assert.deepEqual(run([{ until: "= 3", do: [{ end: "C" }] }], 1), {
    end: "C",
    loops: 1,
    boxes: 0,
  });
  assert.deepEqual(run([{ repeat: 2, do: [{ end: "D" }] }], 1), { end: "D", loops: 1, boxes: 0 });
  const long = run([{ while: "≥ 0", do: ["+ 1"] }], 0);
  assert.equal(long.halt?.why, "long");
  assert.equal(long.halt?.said, "the run takes more than 1000 steps");
  assert.deepEqual(endsOf(tree), ["A", "B"]);
  assert.deepEqual(
    endsOf([{ repeat: 2, do: [{ if: "odd", yes: [{ end: "A" }], no: [{ end: "A" }] }] }]),
    ["A"],
  );
  assert.equal(goesOn(tree), true);
  assert.equal(goesOn([{ if: "even", yes: [{ end: "A" }], no: [{ end: "B" }] }]), false);
  assert.equal(goesOn([{ if: "even", yes: [{ end: "A" }] }]), true);
  assert.equal(hasLoop(tree), true);
  assert.equal(hasLoop([{ if: "even", yes: ["+ 1"], no: [{ repeat: 2, do: ["+ 1"] }] }]), true);
  assert.equal(hasLoop([{ if: "even", yes: ["+ 1"], no: [{ end: "A" }] }]), false);
});

test("every shape, arrowhead and label is drawn once", () => {
  const collatz = paint(gallery[0]!).svg;
  for (const [what, count] of [
    ["in", 1],
    ["out", 1],
    ["diamond", 2],
    ["box", 3],
    ["meet", 1],
    ["head", 7],
    ["end", 0],
  ] as const)
    assert.equal(drawn(collatz, what), count, what);
  for (const words of ["IN 6", "OUT ?", "≠ 1?", "even?", "÷ 2", "× 3", "+ 1"])
    assert.equal(written(collatz, words), 1, words);
  assert.equal(written(collatz, "yes"), 2);
  assert.equal(written(collatz, "no"), 2);
  const tree = paint(gallery[4]!).svg;
  for (const [what, count] of [
    ["in", 1],
    ["out", 0],
    ["diamond", 3],
    ["end", 4],
    ["meet", 0],
    ["head", 7],
  ] as const)
    assert.equal(drawn(tree, what), count, what);
  for (const words of ["IN ?", "multiple of 3?", "&gt; 15?", "A", "B", "C", "D"])
    assert.equal(written(tree, words), 1, words);
  const repeat = paint(gallery[3]!).svg;
  for (const [what, count] of [
    ["repeat", 1],
    ["box", 2],
    ["head", 5],
  ] as const)
    assert.equal(drawn(repeat, what), count, what);
  for (const words of ["repeat 4 times", "done", "× 3", "− 2"])
    assert.equal(written(repeat, words), 1, words);
  const until = paint(gallery[9]!).svg;
  assert.equal(drawn(until, "head"), 5);
  assert.equal(drawn(until, "diamond"), 1);
  // Each box says its operation, the minus a true one.
  const words = paint(
    chart([{ repeat: 2, do: ["square", "reverse", "digit sum", "- 4"] }], { input: 12 }),
  ).svg;
  for (const w of ["square it", "reverse the digits", "add the digits", "− 4"])
    assert.equal(written(words, w), 1, w);
  // A branch with no else goes round, and the two ways meet at a dot.
  const round = paint(
    chart(
      [
        { if: "odd", yes: ["+ 1"] },
        { repeat: 2, do: ["÷ 2"] },
      ],
      { input: 3, output: 1 },
    ),
  ).svg;
  assert.equal(drawn(round, "meet"), 1);
  assert.equal(written(round, "OUT 1"), 1);
});

test("the chart grows as its steps nest, and stays within the width", () => {
  const small = paint(chart([{ while: "< 9", do: ["+ 1"] }]));
  const big = paint(gallery[4]!);
  assert.ok(small.width < big.width && small.height < paint(gallery[0]!).height);
  for (const scene of gallery) assert.ok(paint(scene).height <= 700);
});

test("the words follow the arrows: every box, diamond and end, each way, and IN and OUT", () => {
  assert.equal(
    flowchart.describe(gallery[1]!),
    'A flowchart, read from the top down along its arrows; a box changes the number, a diamond asks of it. IN shows a question mark: the number that goes in is not shown. Then a box "× 2", then a diamond "> 50?", whose yes leads down to (a box "− 50") and whose no leads right to (a box "+ 7"), the two ways meeting again below. At the bottom, OUT 31: the number 31 comes out.',
  );
  assert.equal(
    flowchart.describe(gallery[5]!),
    'A flowchart, read from the top down along its arrows; a box changes the number, a diamond asks of it. IN 58: the number 58 goes in. Then a box "add the digits", then a diamond "> 9?", whose yes leads down to (a box "add the digits") and whose no leads round them, the two ways meeting again below, then a diamond "even?", whose yes leads down to (an end "red", where the run stops) and whose no leads right to (an end "blue", where the run stops).',
  );
  assert.match(
    flowchart.describe(gallery[0]!),
    /IN 6: the number 6 goes in\. Then a loop: a diamond "≠ 1\?", whose yes leads down to \(a diamond "even\?", .*\) and then back up to the diamond, and whose no leads out of the loop\. At the bottom, OUT shows a question mark: the number that comes out is not shown\.$/,
  );
  assert.match(
    flowchart.describe(gallery[9]!),
    /Then a loop: \(a box "× 2", then a box "− 3"\), then a diamond "> 100\?", whose no leads back up to the loop's first step and whose yes leads on\./,
  );
  assert.match(
    flowchart.describe(gallery[3]!),
    /Then a loop: a hexagon "repeat 4 times" over \(a box "× 3", then a box "− 2"\), done 4 times, each time back up to the hexagon, and then "done" leads out of the loop\./,
  );
  assert.match(flowchart.describe(gallery[4]!), /"D", where the run stops\)\)\.$/);
});

test("every limit refuses with its path", () => {
  const loop = (body: unknown[]) => ({ while: "< 100", do: body });
  const ifs = (yes: unknown[], no?: unknown[]) => ({
    if: "even",
    yes,
    ...(no ? { no } : {}),
  });
  const ends = ifs([{ end: "A" }], [{ end: "B" }]);
  const many = (k: number) => Array.from({ length: k }, () => "+ 1");
  const cases: [Obj, string][] = [
    [{ ...chart([loop(["+ 1"])]), colour: 1 }, "scene.colour: not a member of this kind"],
    [chart("x" as unknown as unknown[]), "steps: must be a list"],
    [chart([]), "steps: must hold at least 1"],
    [chart(["+ 3"]), "steps: holds no diamond and no loop; a flowchart branches or loops"],
    [
      chart(["plus 3"]),
      'steps[0]: must be a box, as "+ 3", "- 2", "× 4", "÷ 2", "square", "reverse" or "digit sum"',
    ],
    [chart(["+ 0"]), 'steps[0]: the number of "+" must be from 1 to 1000'],
    [chart(["- 1001"]), 'steps[0]: the number of "-" must be from 1 to 1000'],
    [chart(["× 1"]), 'steps[0]: the number of "×" must be from 2 to 100'],
    [chart(["÷ 101"]), 'steps[0]: the number of "÷" must be from 2 to 100'],
    [chart([7]), 'steps[0]: must be a box, as "+ 3", or a step, as {"if": "even", "yes": ["÷ 2"]}'],
    [
      chart([{ if: "even", while: "odd", yes: ["+ 1"] }]),
      "steps[0]: must have one of if, while, until, repeat, end",
    ],
    [chart([{ when: "even" }]), "steps[0]: must have one of if, while, until, repeat, end"],
    [chart([{ if: "even", yes: ["+ 1"], do: ["+ 1"] }]), "steps[0].do: not a member of a step if"],
    [
      chart([{ if: "prime", yes: ["+ 1"] }]),
      'steps[0].if: must be a question, as "even", "odd", "> 50", "multiple of 3" or "ends in 5"',
    ],
    [
      chart([{ until: "multiple of 1", do: ["+ 1"] }]),
      "steps[0].until: must ask of a multiple of 2 to 100",
    ],
    [
      chart([{ while: "> 2000000", do: ["+ 1"] }]),
      "steps[0].while: must compare with a number from 0 to 1000000",
    ],
    [chart([{ if: "even", yes: [] }]), "steps[0].yes: must hold at least 1"],
    [chart([{ if: "even", yes: ["+ 1"], no: [] }]), "steps[0].no: must hold at least 1"],
    [chart([{ while: "even", do: "÷ 2" }]), "steps[0].do: must be a list"],
    [chart([{ repeat: 1, do: ["+ 1"] }]), "steps[0].repeat: must be from 2 to 10"],
    [chart([{ repeat: 11, do: ["+ 1"] }]), "steps[0].repeat: must be from 2 to 10"],
    [chart([{ end: "" }]), "steps[0].end: must be a text"],
    [chart([{ end: "a very long end" }]), "steps[0].end: at most 12 characters"],
    [
      chart([loop([ifs([loop([ifs(["+ 1"])])])])]),
      "steps[0].do[0].yes[0].do[0]: lies inside 3 others; a flowchart nests at most 3 deep",
    ],
    [chart([loop(many(13))]), "steps[0].do: must hold at most 12"],
    [
      chart([loop(many(11)), "+ 1"]),
      "steps: holds 13 boxes, diamonds, hexagons and ends; at most 12",
    ],
    [
      chart([{ end: "A" }, loop(["+ 1"])]),
      "steps[1]: every way above it stops at an end, so no run reaches it",
    ],
    [chart([ends, "+ 1"]), "steps[1]: every way above it stops at an end, so no run reaches it"],
    [
      chart([{ until: "> 10", do: [{ end: "A" }] }]),
      "steps[0].do: every way through it stops at an end, so the loop never comes round",
    ],
    [
      chart([{ repeat: 3, do: [ends] }]),
      "steps[0].do: every way through it stops at an end, so the loop never comes round",
    ],
    [
      chart([loop([ifs(["+ 1"], [{ end: "A" }, "+ 1"])])]),
      "steps[0].do[0].no[1]: every way above it stops at an end, so no run reaches it",
    ],
    [
      chart([ifs([{ end: "A" }, "+ 1"])]),
      "steps[0].yes[1]: every way above it stops at an end, so no run reaches it",
    ],
    [chart([loop(["+ 1"])], { input: -1 }), "input: must be from 0 to 1000000"],
    [chart([loop(["+ 1"])], { input: "x" }), "input: must be a whole number"],
    [chart([loop(["+ 1"])], { output: 2.5 }), "output: must be a whole number"],
    [chart([ends], { output: "?" }), "output: every way stops at an end, so nothing comes out"],
    [chart([ifs(["÷ 2"], ["÷ 2"])]), "input: 5 goes in, and then 5 ÷ 2 is no whole number"],
    [chart([ifs(["- 10"])], { input: 4 }), "input: 4 goes in, and then 4 − 10 falls below 0"],
    [
      chart([ifs(["square", "square", "square"])], { input: 100 }),
      "input: 100 goes in, and then 10000 squared passes 1000000",
    ],
    [
      chart([{ while: "> 0", do: ["+ 1"] }], { input: 3 }),
      "input: 3 goes in, and then the run takes more than 1000 steps",
    ],
    [
      chart([ifs([{ end: "A" }], ["+ 1"])], { input: 4, output: 5 }),
      'output: 4 goes in and stops at the end "A", so nothing comes out',
    ],
    [chart([loop(["× 2"])], { output: 100 }), "output: 5 goes in and 160 comes out, not 100"],
    [
      chart([
        {
          if: "multiple of 37",
          yes: ["reverse"],
          no: [
            {
              if: "multiple of 13",
              yes: ["reverse"],
              no: [{ if: "multiple of 17", yes: ["reverse"], no: ["reverse"] }],
            },
          ],
        },
      ]),
      "steps: too wide to draw; nest fewer diamonds side by side or ask shorter questions",
    ],
  ];
  for (const [scene, problem] of cases)
    assert.deepEqual(refuse(scene), [problem], `${problem}\n${refuse(scene).join("\n")}`);
  // A loop's steps that stop at an end on one way only still come round on the other.
  assert.deepEqual(refuse(chart([loop([ifs([{ end: "A" }]), "+ 1"])], { input: 99 })), []);
});
