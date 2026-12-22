import assert from "node:assert/strict";
import { test } from "node:test";
import { objects } from "../src/objects.ts";
import { OWN } from "../src/own.ts";
import { Pen } from "../src/pen.ts";
import { render } from "../src/render.ts";
import { colors } from "../src/style.ts";
import { drawThing, type Thing } from "../src/things.ts";
import { uses } from "./uses.ts";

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
  const things = ["thing.button", "thing.post", "toy.blocks", "toy.jigsaw"];
  const scene = { kind: "line", style: "row", things };
  const none = (code: string) => assert.fail(`asked the source of emoji for ${code}`);
  const { svg, alt } = render(scene, none);
  for (const thing of things) assert.equal(uses(svg, objects[thing]!.code), 1, thing);
  assert.match(alt, /a button, a post, .*, a puzzle\./);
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
