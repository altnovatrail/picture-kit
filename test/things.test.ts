import assert from "node:assert/strict";
import { test } from "node:test";
import { objects } from "../src/objects.ts";
import { OWN } from "../src/own.ts";
import { Pen } from "../src/pen.ts";
import { check, render } from "../src/render.ts";
import { prove } from "../src/solve/index.ts";
import { colors } from "../src/style.ts";
import { drawThing, lettersWidth, sameThing, type Thing, thingKey } from "../src/things.ts";
import { pictures, uses } from "./uses.ts";

test("a white ball has a darker lower face, so that it never reads as an empty ring", () => {
  const ball = (color: string) => {
    const pen = new Pen();
    drawThing(pen, { ball: color } as Thing, 50, 50, 60);
    return pen.markup();
  };
  const white = ball("white");
  assert.match(white, new RegExp(`<path d="M[^"]+" fill="${colors.white.dark}" class="shade"/>`));
  // The outline is drawn over the face, and the ball is as wide as any other.
  assert.ok(white.indexOf('class="shade"') < white.lastIndexOf('stroke="#1d2433"'));
  assert.equal(ball("red").includes('class="shade"'), false);
  assert.equal((white.match(/r="26.4"/g) ?? []).length, 2);
});

test("a thing the package draws itself stands in a picture as an emoji does, from its own file", () => {
  const things = [
    "thing.button",
    "thing.post",
    "thing.cup-up",
    "thing.cup-down",
    "toy.blocks",
    "toy.jigsaw",
  ];
  const scene = { kind: "line", style: "row", things };
  const none = (code: string) => assert.fail(`asked the source of emoji for ${code}`);
  const { svg, alt } = render(scene, none);
  for (const thing of things) assert.equal(uses(svg, objects[thing]!.code), 1, thing);
  assert.match(alt, /a button, a post, an upright cup, an upside-down cup, .*, a puzzle\./);
  assert.match(
    render(scene, none, { lang: "ru" }).alt,
    /столб, чашка дном вниз, чашка дном вверх, /,
  );
  for (const file of Object.values(OWN)) {
    assert.match(file, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 128 128">/);
    assert.doesNotMatch(file, /NaN|undefined/);
  }
});

test("an emoji's inside carries no prefix its file's root alone declares", async () => {
  const { noto, symbolOf } = await import("../src/emoji.ts");
  const { NOTO } = await import("../src/noto.ts");
  const inside = (text: string) => text.slice(text.indexOf(">", text.indexOf("<svg")) + 1);
  const prefixed = /<\/?[a-zA-Z]+:[a-zA-Z]+|\s(?!xlink:|xml:)[a-zA-Z]+:[a-zA-Z]+="/;
  // The pile of books came with Illustrator's own elements, in a namespace of its root alone.
  assert.match(inside(NOTO["1f4da"]!), prefixed);
  for (const code of Object.keys(NOTO)) {
    const text = noto(code);
    assert.doesNotMatch(inside(text), prefixed, code);
    assert.equal(symbolOf(code, text), symbolOf(code, NOTO[code]!), code);
  }
  assert.throws(() => noto("zzz"), /emoji zzz: not an emoji of the list of objects/);
});

test("a thing is the same whatever order its members are written in", () => {
  const same: [unknown, unknown][] = [
    ["fruit.apple", "fruit.apple"],
    [
      { ball: "red", label: "L" },
      { label: "L", ball: "red" },
    ],
    [
      { shape: "star", color: "blue", label: "A" },
      { label: "A", color: "blue", shape: "star" },
    ],
    [
      { card: "7", color: "green" },
      { color: "green", card: "7" },
    ],
    [{ ball: "red" }, { ball: "red", label: undefined }],
  ];
  for (const [a, b] of same) {
    assert.ok(sameThing(a as Thing, b as Thing), thingKey(a));
    assert.equal(thingKey(a), thingKey(b));
  }
  const other: [unknown, unknown][] = [
    ["fruit.apple", "fruit.pear"],
    ["7", { card: "7" }],
    [{ card: "7" }, "7"],
    [
      { ball: "red", label: "L" },
      { ball: "red", label: "R" },
    ],
    [{ ball: "red" }, { ball: "red", label: "L" }],
    [
      { shape: "star", color: "blue" },
      { shape: "star", color: "red" },
    ],
  ];
  for (const [a, b] of other) {
    assert.ok(!sameThing(a as Thing, b as Thing), thingKey(a));
    assert.notEqual(thingKey(a), thingKey(b));
  }
  // A list keeps its order: only the members of an object have none.
  assert.equal(thingKey([{ b: 1, a: 2 }, "x"]), '[{"a":2,"b":1},"x"]');
  assert.notEqual(thingKey(["a", "b"]), thingKey(["b", "a"]));
});

test("a scene and its solver count two spellings of one thing as one", () => {
  const star = { shape: "star", color: "blue" };
  const again = { color: "blue", shape: "star" };
  const balance = (thing: unknown) => ({
    kind: "balance",
    scales: [
      { left: [star, star], right: ["fruit.apple"], tilt: "level" },
      { left: ["fruit.apple", thing], right: [{ weight: "6 kg" }], tilt: "level" },
    ],
  });
  const question = { ask: "weight-of", of: ["fruit.apple"] };
  const answer = (thing: unknown) => {
    const proof = prove("balance", balance(thing), question);
    return proof.proved && proof.answer;
  };
  assert.deepEqual(answer(star), { number: 4000 });
  assert.deepEqual(answer(again), { number: 4000 });
  // A second list that names a thing of the first again is refused, however it is written.
  const cells = Array(3).fill(Array(6).fill(""));
  const tables = (last: unknown) => ({
    kind: "puzzlegrid",
    rule: "match",
    cells,
    names: ["Ana", "Ben", "Kim"],
    items: ["animal.cat", "animal.dog", star],
    second: ["animal.duck", "animal.fish", last],
  });
  assert.deepEqual(check(tables({ shape: "star", color: "red" })), []);
  assert.deepEqual(check(tables(again)), ["second[2]: is items[2] again"]);
  // So does an option that draws the figure of the question, and a tank after its ball fell in.
  const figure = { kind: "cut", cells: ["##", "##"] };
  const corners = [
    [0, 0],
    [1, 1],
  ];
  const choices = [
    ["AB", "AB"],
    ["AA", "AB"],
  ].map((parts) => ({
    ...figure,
    marks: corners.map((at) => ({ thing: again, at })),
    parts,
  }));
  const right = prove(
    "cut",
    { ...figure, marks: corners.map((at) => ({ at, thing: star })) },
    { ask: "right-cut" },
    undefined,
    pictures(choices),
  );
  assert.deepEqual(right.proved && right.answer, { letter: "A" });
  const tank = { label: "A", size: [10, 10, 20], water: 10 };
  const tanks = (thing: unknown) => ({
    kind: "tanks",
    tanks: [
      { ...tank, drop: [{ stone: 100, thing: { ball: "red", label: "C" } }] },
      { ...tank, label: "B", after: true, water: 11, things: [{ stone: 100, thing }] },
    ],
  });
  const other = check(tanks({ ball: "blue", label: "C" }));
  assert.match(other.join(), /after the drop the tank holds what it held and what fell in/);
  assert.doesNotMatch(check(tanks({ label: "C", ball: "red" })).join(), /after the drop/);
});

test("a weight of three digits has a body wider than its label, and shorter ones keep theirs", () => {
  const weight = (label: string) => {
    const pen = new Pen();
    drawThing(pen, { weight: label }, 100, 50, 42);
    const svg = pen.markup();
    const [, l, r] = /d="M([\d.]+) [\d.]+L([\d.]+) /.exec(svg)!.map(Number);
    return { top: r! - l!, size: Number(/font-size="([\d.]+)"/.exec(svg)![1]) };
  };
  for (const label of ["600 g", "2.5 kg", "1000 g"]) {
    const { top, size } = weight(label);
    assert.ok(lettersWidth(label) * size + 3 < top, `${label}: ${size}px on ${top}`);
  }
  assert.ok(weight("5 kg").top < weight("600 g").top);
});

test("a name with wide letters keeps clear of its card's frame", () => {
  const size = (words: string, card = 100) => {
    const pen = new Pen();
    drawThing(pen, { card: words }, 50, 50, card);
    return Number(/font-size="([\d.]+)"/.exec(pen.markup())![1]);
  };
  assert.deepEqual(
    ["10", "Al", "Ali", "Ben", "100"].map((w) => size(w)),
    [46, 46, 32, 32, 32],
  );
  for (const words of ["Ama", "Tom", "Mo", "Maw", "Шум"]) {
    assert.ok(size(words) < (words.length > 2 ? 32 : 46), words);
    assert.ok(size(words) * lettersWidth(words) <= 62.1, words);
  }
  assert.equal(size("Ama", 45), 14);
});
