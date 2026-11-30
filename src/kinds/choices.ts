import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import type { Pen } from "../pen.ts";
import { isObj, list, type Obj, only, type Problems } from "../read.ts";
import { check, describe, drawScene } from "../render.ts";
import { checkThing, drawThing, type Thing, wordOf } from "../things.ts";

/**
 * Choices: the options of a question drawn in a row, (A) to (F), each a thing
 * or a whole scene of another kind, scaled to one cell. The format may keep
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
    options.forEach((option, i) => {
      const cx = x + cellW / 2;
      pen.text(cx, margin + 12, `(${letters[i]})`, { size: 18 });
      if (isScene(option)) {
        const sub = pen.sub();
        const drawn = drawScene(option, sub);
        const scale = Math.min(1, cellW / drawn.width, cellH / drawn.height);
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
