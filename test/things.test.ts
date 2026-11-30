import assert from "node:assert/strict";
import { test } from "node:test";
import { Pen } from "../src/pen.ts";
import { colors } from "../src/style.ts";
import { drawThing, type Thing } from "../src/things.ts";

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
