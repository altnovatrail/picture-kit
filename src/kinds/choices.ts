import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import type { Pen } from "../pen.ts";
import { isObj, list, type Obj, only, type Problems } from "../read.ts";
import { check, describe, drawScene } from "../render.ts";
import { checkThing, drawThing, type Thing, wordOf } from "../things.ts";

/**
 * Choices: the options of a question drawn in a row, (A) to (F), each a thing
 * or a whole scene of another kind in a cell. Every scene is drawn at one
 * scale, the one that lets the largest fit its cell, so that a short strip of
 * commands looks short beside a long one and size reads as size. The format may keep
 * each option as its own picture; this kind draws them together, as a booklet
 * does.
 */
export type ChoicesScene = { kind: "choices"; options: (Thing | Obj)[] };

const cellW = 150;
const cellH = 120;
const letters = "ABCDEF";

function isScene(option: unknown): option is Obj {
  return isObj(option) && "kind" in option;
}

export const choices: Kind = {
  kind: "choices",
  members: ["kind", "options"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    list(scene.options, "options", problems, 2, 6).forEach((option, i) => {
      if (isScene(option)) {
        if (option.kind === "choices") problems.push(`options[${i}]: a choice cannot hold choices`);
        else for (const p of check(option)) problems.push(`options[${i}].${p}`);
      } else checkThing(option, `options[${i}]`, problems);
    });
  },
  draw(scene: Obj, pen: Pen) {
    const options = (scene as unknown as ChoicesScene).options;
    let x = margin;
    const top = margin + 30;
    const scenes = options.map((option) => {
      if (!isScene(option)) return undefined;
      const sub = pen.sub();
      return { sub, drawn: drawScene(option, sub) };
    });
    const scale = Math.min(
      1,
      ...scenes.map((d) => (d ? Math.min(cellW / d.drawn.width, cellH / d.drawn.height) : 1)),
    );
    options.forEach((option, i) => {
      const cx = x + cellW / 2;
      pen.text(cx, margin + 12, `(${letters[i]})`, { size: 18 });
      const made = scenes[i];
      if (made) {
        const { sub, drawn } = made;
        pen.place(
          sub,
          cx - (drawn.width * scale) / 2,
          top + (cellH - drawn.height * scale) / 2,
          scale,
        );
      } else drawThing(pen, option as Thing, cx, top + cellH / 2, 76);
      x += cellW + 10;
    });
    return { width: x - 10 + margin, height: top + cellH + margin };
  },
  describe(scene: Obj) {
    const options = (scene as unknown as ChoicesScene).options;
    return options
      .map(
        (option, i) =>
          `(${letters[i]}) ${isScene(option) ? describe(option) : wordOf(option as Thing)}`,
      )
      .join(" ");
  },
};
