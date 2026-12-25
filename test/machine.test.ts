import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import {
  family,
  fits,
  inputsFor,
  type MachineScene,
  machine,
  opOf,
  opsFor,
  run,
  runChain,
  sayOp,
  written,
} from "../src/kinds/machine.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { drawnWords, examples, latin } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  machine.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = machine.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;
const texts = (svg: string, t: string) => svg.split(`>${t}</text>`).length - 1;
const one = (ops: string[], values: unknown[], more: Obj = {}): Obj => ({
  kind: "machine",
  chains: [{ ops, values, ...more }],
});

/** refuses holds a scene to a problem that starts with the words given. */
function refuses(scene: Obj, problem: string): void {
  const found = refuse(scene);
  assert.ok(
    found.some((p) => p.startsWith(problem)),
    `expected "${problem}", got ${JSON.stringify(found)}`,
  );
}

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  const scenes = examples("machine") as Obj[];
  assert.ok(scenes.length >= 21);
  for (const [i, scene] of scenes.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 640, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
  }
});

test("every box, tile and arrow is drawn once, a tile between boxes only when it shows a number", () => {
  const a = paint(one(["+5", "×2"], [7, null, "?"])).svg;
  assert.equal(drawn(a, "box"), 2);
  assert.equal(drawn(a, "tile"), 2);
  assert.equal(drawn(a, "arrow"), 3);
  for (const t of ["7", "?", "+5", "×2", "in", "out"]) assert.equal(texts(a, t), 1, t);
  const b = paint(one(["×3", "+8"], [5, "?", 23])).svg;
  assert.equal(drawn(b, "tile"), 3);
  assert.equal(drawn(b, "arrow"), 4);
  assert.equal(b.split('stroke-dasharray="6 4"').length - 1, 1, "the tile asked is dashed");
  const minus = paint(one(["-4", "?"], [9, 5, 10])).svg;
  assert.equal(texts(minus, "−4"), 1, "a minus sign, not a hyphen");
  assert.equal(texts(minus, "?"), 1);
  const empty = paint(one(["×2", "+1"], [null, null, null])).svg;
  assert.equal(drawn(empty, "tile"), 2, "the tiles in and out stand, empty");
  const two = paint({
    kind: "machine",
    chains: [
      { label: "A", ops: ["×2"], values: ["?", null] },
      { label: "B", ops: ["+4", "halve"], values: ["?", null, null] },
    ],
  }).svg;
  assert.equal(drawn(two, "box"), 3);
  assert.equal(drawn(two, "tile"), 4);
  assert.equal(drawn(two, "arrow"), 2 + 3);
  for (const t of ["A", "B"]) assert.equal(texts(two, t), 1, t);
});

test("a chain too long for a row turns down at the right and goes on to the left", () => {
  const long = examples("machine")[12] as Obj;
  const { svg, width, height } = paint(long);
  assert.equal(drawn(svg, "box"), 6);
  assert.equal(drawn(svg, "tile"), 7);
  assert.equal(drawn(svg, "arrow"), 12);
  assert.ok(width <= 640 && height > 180, `${width} by ${height}`);
  assert.match(machine.describe(long), /turns down at the right and goes on from right to left/);
  const short = examples("machine")[0] as Obj;
  assert.doesNotMatch(machine.describe(short), /turns down/);
  // The tile out, alone under the last box, has its word at its left.
  const turned = paint(examples("machine")[5] as Obj).svg;
  assert.match(turned, /text-anchor="end"[^>]*>out<\/text>/);
});

test("the words say every number, box and question mark, and never the number asked", () => {
  const scenes = examples("machine") as MachineScene[];
  assert.equal(
    machine.describe(scenes[0]!),
    "A number machine, read from left to right: a number goes in, each box does its operation to the number in turn, and the last number comes out. 7 goes in; first a box that adds 5 (+5); then a box that multiplies by 2 (×2); a question mark comes out.",
  );
  const middle = machine.describe(scenes[2]!);
  assert.match(middle, /multiplies by 3 \(×3\), and the tile after it shows a question mark/);
  assert.doesNotMatch(middle, /15/);
  const box = machine.describe(scenes[3]!);
  assert.match(box, /then a box with a question mark; 20 comes out/);
  const two = machine.describe(scenes[7]!);
  assert.match(two, /^Two number machines, A and B/);
  assert.match(two, /Machine B: A question mark goes in; first a box that multiplies by 4 \(×4\)/);
  assert.match(two, /the tile where the number comes out is empty/);
  const empty = machine.describe(one(["+1"], [null, 4]));
  assert.match(empty, /The tile where the number goes in is empty/);
  for (const [op, words] of [
    ["-3", "takes away 3"],
    ["÷4", "divides by 4"],
    ["halve", "halves"],
    ["double", "doubles"],
    ["reverse", "digits the other way round"],
    ["digit sum", "adds up the digits"],
    ["square", "multiplies the number by itself"],
  ] as const)
    assert.match(sayOp(op), new RegExp(words), op);
});

test("each operation runs on whole numbers, and stops where it would leave them", () => {
  const at = (w: string, v: number) => run(opOf(w)!, v);
  assert.equal(at("+3", 4), 7);
  assert.equal(at("-3", 4), 1);
  assert.equal(at("-5", 4), undefined, "never below 0");
  assert.equal(at("×6", 7), 42);
  assert.equal(at("÷4", 36), 9);
  assert.equal(at("÷4", 30), undefined, "no remainder");
  assert.equal(at("halve", 18), 9);
  assert.equal(at("halve", 17), undefined);
  assert.equal(at("double", 18), 36);
  assert.equal(at("reverse", 120), 21, "the zero it ended in drops");
  assert.equal(at("reverse", 7), 7);
  assert.equal(at("digit sum", 4096), 19);
  assert.equal(at("square", 12), 144);
  assert.equal(at("square", 1000), undefined, "never past 999 999");
  for (const w of ["+0", "×1", "÷1", "-10001", "×101", "+03", "+", "half", "x2", "*2", "/2"])
    assert.equal(opOf(w), undefined, w);
  for (const w of ["+1000", "-10000", "-7", "×100", "÷12", "halve", "square"])
    assert.equal(written(opOf(w)!), w);
  assert.deepEqual(runChain([opOf("+3")!, opOf("×2")!], 4), [4, 7, 14]);
  assert.equal(runChain([opOf("-9")!, opOf("×2")!], 4), undefined);
  assert.ok(fits([4, null, "?"], [4, 7, 14]));
  assert.ok(!fits([4, 8, "?"], [4, 7, 14]));
  assert.deepEqual(inputsFor([opOf("reverse")!], ["?", 21]), [12, 120, 1200, 12000]);
  assert.deepEqual(inputsFor([opOf("digit sum")!], ["?", 2], 3), [2, 11, 20]);
  const ops = opsFor({ ops: ["+6", "?"], values: [4, 10, 20] }).map((o) => written(o));
  assert.deepEqual(ops, ["double", "+10", "×2"]);
  assert.deepEqual(opsFor({ ops: ["+6"], values: [4, 10] }), [], "no box asked");
  assert.equal(family().length, 5 + 200 + 22);
});

test("every limit refuses with its path", () => {
  refuses({ kind: "machine" }, "chains: must be a list");
  refuses({ kind: "machine", chains: [], size: 2 }, "scene.size: not a member");
  refuses({ kind: "machine", chains: [] }, "chains: must hold at least 1");
  const chain = { ops: ["+1"], values: [1, 2] };
  refuses({ kind: "machine", chains: [chain, chain, chain] }, "chains: must hold at most 2");
  refuses({ kind: "machine", chains: [3] }, "chains[0]: must be a chain");
  refuses(one(["+1"], [1, 2], { colour: "red" }), "chains[0].colour: not a member");
  refuses(one([], [1]), "chains[0].ops: must hold at least 1");
  refuses(one(Array(7).fill("+1"), Array(8).fill(null)), "chains[0].ops: must hold at most 6");
  refuses(one(["+0"], [1, 1]), "chains[0].ops[0]: must be");
  refuses(one(["add 2"], [1, 3]), "chains[0].ops[0]: must be");
  refuses(one(["+1", "+1"], [1, 3]), "chains[0].values: must hold one more than ops, 3");
  refuses(one(["+1"], [1, 100000]), "chains[0].values[1]: must be from 0 to 99999");
  refuses(one(["+1"], [1.5, null]), "chains[0].values[0]: must be a whole number");
  refuses(one(["+1"], ["?", "?"]), "chains[0]: holds 2 question marks");
  refuses(one(["?"], ["?", 4]), "chains[0]: holds 2 question marks");
  refuses(one(["+1"], [1, 2], { label: "Machine" }), "chains[0].label: at most 6 characters");
  refuses(one(["+1"], [1, 2], { color: "teal" }), "chains[0].color: must be a colour");
  refuses(
    { kind: "machine", chains: [chain, { ...chain, label: "B" }] },
    "chains: two machines each need a label",
  );
  refuses(
    {
      kind: "machine",
      chains: [
        { ...chain, label: "A" },
        { ...chain, label: "A" },
      ],
    },
    "chains[1].label: names the other machine too",
  );
  refuses(one(["÷4", "+1"], [30, null, null]), "chains[0].ops[0]: ÷4 does not run");
  refuses(one(["+1", "-9"], [3, null, null]), "chains[0].ops[1]: -9 does not run");
  refuses(one(["+3", "×2"], [4, 8, "?"]), "chains[0].values[1]: the boxes make it 7, not 8");
  refuses(one(["×2"], ["?", 7]), "chains[0].values: no number from 0 to 99999");
  refuses(one(["?"], [null, 7]), "chains[0].values[0]: a box with a question mark needs");
  refuses(one(["+1", "?"], [5, 6, 1000]), "chains[0].ops[1]: no operation in this box");
  refuses(
    one(
      ["digit sum", "digit sum", "digit sum", "digit sum", "digit sum", "digit sum"],
      [99999, 45, 9, 9, 9, 9, 9],
    ),
    "chains[0]: too long for two rows",
  );
  // A long label leaves less room for the other machine too.
  const both = (label: string): Obj => ({
    kind: "machine",
    chains: [
      { label, ops: ["+1"], values: [1, 2] },
      { label: "B", ops: Array(4).fill("reverse"), values: [12345, 54321, 12345, null, 12345] },
    ],
  });
  assert.deepEqual(refuse(both("A")), []);
  refuses(both("Hopper"), "chains[1]: too long for two rows");
});

test("the words of number machines in Russian, in the picture and in its text", () => {
  const texts = { Bob: "Боб" };
  const two: Obj = {
    kind: "machine",
    chains: [
      { label: "Tom", ops: ["+3", "double", "?"], values: [2, 5, 10, 13] },
      {
        label: "Bob",
        ops: ["halve", "reverse", "digit sum", "square", "÷3"],
        values: [null, null, 21, 3, 9, null],
      },
    ],
  };
  assert.deepEqual(refuse(two), []);
  assert.equal(
    machine.describe(two, new Tongue("ru", texts)),
    "Две числовые машины, Том и Боб, каждую читают слева направо: число входит, каждый блок по очереди делает с ним своё действие, и последнее число выходит. Машина Том: входит 2; сначала блок, который прибавляет 3 (+3), и в окошке после него 5; потом блок, который удваивает, и в окошке после него 10; потом блок со знаком вопроса; выходит 13. Машина Том не помещается в один ряд: справа она поворачивает вниз и идёт дальше справа налево. Машина Боб: окошко, куда входит число, пустое; сначала блок, который делит пополам; потом блок, который пишет цифры в обратном порядке, и в окошке после него 21; потом блок, который складывает цифры, и в окошке после него 3; потом блок, который умножает число само на себя, и в окошке после него 9; потом блок, который делит на 3 (÷3); окошко, откуда выходит число, пустое. Машина Боб не помещается в один ряд: справа она поворачивает вниз и идёт дальше справа налево.",
  );
  assert.deepEqual(drawnWords(render(two, noto, { lang: "ru", texts }).svg), [
    "Том",
    "2",
    "вход",
    "+3",
    "5",
    "вдвое",
    "10",
    "?",
    "13",
    "выход",
    "Боб",
    "вход",
    "пополам",
    "наоборот",
    "21",
    "сумма цифр",
    "3",
    "квадрат",
    "9",
    "÷3",
    "выход",
  ]);
  const short = one(["-4"], ["?", 11]);
  assert.equal(
    render(short, noto, { lang: "ru" }).alt,
    "Числовая машина, её читают слева направо: число входит, каждый блок по очереди делает с ним своё действие, и последнее число выходит. Входит знак вопроса; сначала блок, который отнимает 4 (−4); выходит 11.",
  );
  assert.deepEqual(drawnWords(render(short, noto).svg), ["?", "in", "−4", "11", "out"]);
  // A chain that fits two rows in English but not in Russian at the size of its words is drawn
  // with smaller words in its boxes.
  const long = one(["reverse", "reverse", "halve", "halve", "-3"], [36, 63, 36, 18, 9, "?"]);
  assert.deepEqual(refuse(long), []);
  assert.doesNotMatch(paint(long).svg, /font-size="1[35]"/);
  assert.match(render(long, noto, { lang: "ru" }).svg, /font-size="1[35]"[^>]*>наоборот</);
});

test("every example of number machines has its words in Russian, in the picture and in its text", () => {
  for (const [i, scene] of examples("machine").entries()) {
    const ru = render(scene, noto, { lang: "ru" });
    assert.deepEqual(latin(ru.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(ru.svg).join(" ")), [], `example ${i + 1}`);
  }
});
