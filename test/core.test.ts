import assert from "node:assert/strict";
import { test } from "node:test";
import { noto, symbolOf } from "../src/emoji.ts";
import { NOTO } from "../src/noto.ts";
import { objects } from "../src/objects.ts";
import { isOwn, OWN } from "../src/own.ts";
import { check, render } from "../src/render.ts";
import { uses } from "./uses.ts";

const emoji = noto;

test("a symbol prefixes every id and every reference to one", () => {
  const file =
    '<svg viewBox="0 0 128 128"><defs><linearGradient id="g1"/></defs><path fill="url(#g1)"/><use xlink:href="#g1"/></svg>';
  const symbol = symbolOf("1f350", file);
  assert.match(symbol, /id="e1f350-g1"/);
  assert.match(symbol, /url\(#e1f350-g1\)/);
  assert.match(symbol, /xlink:href="#e1f350-g1"/);
  assert.doesNotMatch(symbol, /"#g1"|\(#g1\)/);
});

test("comments are dropped from a symbol, and no part of one is left behind", () => {
  const wrap = (body: string) => symbolOf("1f350", `<svg viewBox="0 0 128 128">${body}</svg>`);
  assert.equal(wrap('<!-- a --><path d="M0 0"/><!-- b -->'), wrap('<path d="M0 0"/>'));
  assert.equal(wrap('<!--<!-- x -->--><path d="M0 0"/>'), wrap('--><path d="M0 0"/>'));
  assert.equal(wrap('<path d="M0 0"/><!-- never closed <g/>'), wrap('<path d="M0 0"/>'));
  for (const body of ["<!-<!---->-->", "<!--->", "<<!---->!--x-->"])
    assert.doesNotMatch(wrap(body), /<!--/, body);
});

test("Illustrator's private elements and attributes are dropped from a symbol", () => {
  const file =
    '<svg xmlns:i="ns" viewBox="0 0 128 128"><g i:extraneous="self"><path d="M0 0"/></g><i:aipgf id="a" i:pgfEncoding="zstd">QUJD</i:aipgf><i:pgf/></svg>';
  const symbol = symbolOf("1f428", file);
  assert.doesNotMatch(symbol, /i:/);
  assert.match(symbol, /<g><path d="M0 0"\/><\/g>/);
});

test("every emoji of the list becomes a symbol with no undeclared prefix", () => {
  for (const [id, entry] of Object.entries(objects)) {
    const symbol = symbolOf(entry.code, OWN[entry.code] ?? emoji(entry.code));
    const prefixes = [...symbol.matchAll(/[\s<]([a-zA-Z]+):[a-zA-Z]+/g)].map((m) => m[1]);
    assert.deepEqual(
      prefixes.filter((p) => p !== "xlink" && p !== "xml"),
      [],
      id,
    );
  }
});

test("an unknown kind is refused with the list of kinds", () => {
  const problems = check({ kind: "teapot" });
  assert.equal(problems.length, 1);
  assert.match(problems[0]!, /^scene\.kind: must be one of balance/);
});

test("a picture holds each emoji once as a symbol, and the same scene gives the same bytes", () => {
  const scene = {
    kind: "groups",
    groups: [{ holder: "tree", items: [{ thing: "fruit.pear", count: 8 }] }],
  };
  const a = render(scene, emoji);
  const b = render(structuredClone(scene), emoji);
  assert.equal(a.svg, b.svg);
  assert.equal(a.svg.split('<symbol id="e1f350"').length - 1, 1);
  assert.equal(uses(a.svg, "1f350"), 8);
  assert.equal(a.alt, "A tree: 8 pears.");
});

test("a member the kind does not know is refused", () => {
  assert.deepEqual(
    check({
      kind: "groups",
      groups: [{ items: [{ thing: "fruit.pear", count: 1 }] }],
      colour: "red",
    }),
    ["scene.colour: not a member of this kind"],
  );
});

test("the package holds the emoji of every object of the list, and of nothing else", () => {
  const all = [...new Set(Object.values(objects).map((entry) => entry.code))].sort();
  const codes = all.filter((code) => !isOwn(code));
  assert.deepEqual(Object.keys(NOTO).sort(), codes);
  assert.deepEqual(Object.keys(OWN).sort(), all.filter(isOwn));
  for (const code of codes) assert.match(emoji(code), /<svg[\s>]/, code);
});

test("an emoji outside the list of objects is not drawn from the package", () => {
  assert.throws(() => noto("1f600"), /emoji 1f600: not an emoji of the list of objects/);
});

test("the entry point gives the drawing, the check, the words, the lists and the solvers", async () => {
  const entry = await import("../src/index.ts");
  assert.deepEqual(Object.keys(entry).sort(), [
    "SceneError",
    "balanceSolver",
    "calendarSolver",
    "check",
    "checkTask",
    "clockSolver",
    "coinsSolver",
    "colorNames",
    "commandsSolver",
    "countfigSolver",
    "creatures",
    "cubesSolver",
    "decimalsSolver",
    "describe",
    "dieSolver",
    "dominoSolver",
    "enumerateSolver",
    "figureSolver",
    "foldSolver",
    "gapsSolver",
    "gearsSolver",
    "gridSolver",
    "groupsSolver",
    "isLang",
    "kinds",
    "languages",
    "layersSolver",
    "magicSolver",
    "matches",
    "matchsticksSolver",
    "names",
    "noto",
    "objects",
    "orderSolver",
    "overlaySolver",
    "paritySolver",
    "patternSolver",
    "piecesSolver",
    "pigeonholeSolver",
    "prove",
    "provesKey",
    "pyramidSolver",
    "render",
    "sameThing",
    "sameValue",
    "shapeNames",
    "shapesSolver",
    "sheets",
    "solveBalance",
    "solvers",
    "targetSolver",
    "trains",
    "unitOf",
    "unread",
    "wordOf",
  ]);
  const scene = {
    kind: "balance",
    scales: [{ left: ["fruit.pear"], right: ["fruit.apple"], tilt: "left" }],
  };
  assert.deepEqual(entry.check(scene), []);
  assert.equal(entry.render(scene, entry.noto).svg, render(scene, emoji).svg);
  assert.throws(() => entry.render({ kind: "teapot" }, entry.noto), entry.SceneError);
});
