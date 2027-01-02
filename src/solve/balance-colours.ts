// The questions of one false thing among things of a few colours, where each colour says in which
// way a thing of it could be false: what a weighing leaves, how many weighings are sure to find it,
// and how many of a colour go on each pan.

import type { BalanceScene, Scale } from "../kinds/balance.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { type ColorName, colorNames, isColor } from "../style.ts";
import { type Thing, wordOf } from "../things.ts";
import { can, type Left, settled } from "./balance-either.ts";
import { type Proof, several, solved, unsolved } from "./proof.ts";

/**
 * The questions of one false thing among things of one to three colours, which the solver of balances
 * answers. Just one thing of all is false, in the way givens.colours says of its colour, and all the
 * others weigh the same; a balance with no weights finds it, with as many things on each pan. A
 * tilted weighing leaves under suspicion the things of the lower pan that could be the heavier one
 * and those of the higher pan that could be the lighter one; a level one, those on no pan. To find
 * the thing is enough, though whether it is lighter or heavier may stay unknown.
 *
 * Two questions of OddQuestion take `colours` too, in the place of `odd` and `things`:
 *
 * - `suspects`: how many things can still be the false one after the one weighing drawn, a number
 *   from 1. Of 6 yellow lighter and 3 blue heavier, 2 yellow and 1 blue on each pan, a tilt leaves 3
 *   and a level balance 3.
 * - `fewest-weighings`, its `find` "thing" or left out: the fewest weighings that are sure to find
 *   it, a number from 1, every plan tried; with a scene of one weighing, how many more. 4 lighter, 4
 *   heavier and 4 either take 3. No answer where no number of weighings is sure. Refused: one thing
 *   alone under suspicion, which leaves nothing to find.
 *
 * And two are asked of the colours alone, with no scene and no member beside ask:
 *
 * - `first-mix`: how many things of the last colour, the one that givens.pan does not name, go on
 *   each pan beside those of givens.pan, so that givens.weighings, this one among them, are sure to
 *   find the false thing; a number, 0 too where another colour is on the pans. Every number that can
 *   lie on both pans is tried. Not proved where several numbers do it, and no answer where none
 *   does. 13 red lighter and 14 blue heavier, 6 red on each pan, 3 weighings: 3.
 * - `can-find`: whether any number of weighings is sure to find it, a truth. 1 lighter and 1 heavier:
 *   no; with 1 more that is never false: yes. Refused: one thing alone under suspicion.
 *
 * The things on the pans are balls, or shapes of one sort, with no labels, each of a colour the
 * givens name and no more of a colour than there are. Refused too: two weighings or more, pans with
 * different numbers of things, a weight, an empty place or a "?". A weighing that no false thing
 * explains proves nothing, and has no candidates.
 */
export type ColoursQuestion = { ask: "first-mix" } | { ask: "can-find" };

/** MixedColour is how many things are of a colour, and in which way one of them could be false. */
export type MixedColour = {
  color: ColorName;
  /** "never": all of this colour are true, and serve to weigh against; "either": nobody knows which. */
  odd: "lighter" | "heavier" | "either" | "never";
  /** 1 to 27. */
  count: number;
};

/** The givens of things of a few colours; pan and weighings are of first-mix alone. */
export type ColoursGivens = {
  /** One to three colours, for first-mix two or three, each once, 40 things in all at most. */
  colours: MixedColour[];
  /** first-mix: how many things of every colour but one lie on each pan, 0 to half of them. */
  pan?: { color: ColorName; count: number }[];
  /** first-mix: how many weighings there are in all, 1 to 4. */
  weighings?: number;
};

export const coloursAsks = { "first-mix": [], "can-find": [] } as const;
export type ColoursAsk = ColoursQuestion["ask"] | "suspects" | "fewest-weighings";

/** isColours tells the questions of the colours alone from the others of balances. */
export const isColours = (ask: string): ask is ColoursQuestion["ask"] =>
  Object.hasOwn(coloursAsks, ask);

/** ofColours tells whether givens name colours, in the place of odd and things. */
export const ofColours = (givens: unknown): givens is ColoursGivens =>
  isObj(givens) && givens.colours !== undefined;

const ways = ["lighter", "heavier", "either", "never"] as const;
const mostColours = 3;
const mostOfColour = 27;
const mostInAll = 40;
const mostWeighings = 4;

// --- the check ----------------------------------------------------------------------------------

/** checkList reads the colours: each once, its way and its count. */
function checkList(value: unknown, least: number, problems: Problems): void {
  const seen: unknown[] = [];
  const before = problems.length;
  let all = 0;
  list(value, "givens.colours", problems, least, mostColours).forEach((c, i) => {
    const path = `givens.colours[${i}]`;
    if (!isObj(c)) {
      problems.push(`${path}: must be a colour, as {"color": "red", "odd": "lighter", "count": 5}`);
      return;
    }
    only(c, ["color", "odd", "count"], path, problems, "a colour");
    if (!isColor(c.color))
      problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
    else if (seen.includes(c.color)) problems.push(`${path}.color: ${c.color} is named twice`);
    seen.push(c.color);
    oneOf(c.odd, ways, `${path}.odd`, problems);
    all += int(c.count, `${path}.count`, problems, 1, mostOfColour);
  });
  if (problems.length > before) return;
  if (all > mostInAll)
    problems.push(`givens.colours: ${all} things in all; at most ${mostInAll} are read`);
  if ((value as MixedColour[]).every((c) => c.odd === "never"))
    problems.push("givens.colours: every colour is never false, and one thing is");
}

/** checkPan reads how many things of every colour but one lie on each pan. */
function checkPan(value: unknown, colours: readonly MixedColour[], problems: Problems): void {
  const pan = list(value, "givens.pan", problems, colours.length - 1, colours.length - 1);
  pan.forEach((p, i) => {
    const path = `givens.pan[${i}]`;
    if (!isObj(p)) {
      problems.push(`${path}: must be how many of a colour lie, as {"color": "red", "count": 6}`);
      return;
    }
    only(p, ["color", "count"], path, problems, "the things of a colour on each pan");
    const colour = colours.find((c) => c.color === p.color);
    if (!colour) problems.push(`${path}.color: givens.colours has no ${String(p.color)}`);
    else if (pan.findIndex((o) => isObj(o) && o.color === p.color) < i)
      problems.push(`${path}.color: ${p.color} is named twice`);
    else int(p.count, `${path}.count`, problems, 0, Math.floor(colour.count / 2));
  });
}

/** colourOf is the colour of a ball or of a shape with no label, and the sort it is of. */
function colourOf(thing: Thing): { color: ColorName; sort: string } | undefined {
  if (typeof thing === "string" || ("label" in thing && thing.label !== undefined))
    return undefined;
  if ("ball" in thing) return { color: thing.ball, sort: "ball" };
  return "shape" in thing ? { color: thing.color, sort: thing.shape } : undefined;
}

/** onPan is how many things of a colour lie on a pan. */
const onPan = (pan: readonly Thing[], color: ColorName): number =>
  pan.filter((t) => colourOf(t)?.color === color).length;

/** checkWeighing refuses a scene that is not one weighing of things of the colours named. */
function checkWeighing(
  scene: BalanceScene,
  ask: ColoursAsk,
  colours: readonly MixedColour[],
  problems: Problems,
): void {
  const before = problems.length;
  if (scene.scales.length > 1) problems.push(`scales: ${ask} of colours reads one weighing`);
  const [s] = scene.scales;
  if (s!.left.length !== s!.right.length)
    problems.push(
      `scales[0]: ${s!.left.length} things against ${s!.right.length}; a weighing tells of one false thing only with as many on both pans`,
    );
  const sort = colourOf(s!.left[0]!)?.sort;
  for (const side of ["left", "right"] as const)
    s![side].forEach((t, j) => {
      const path = `scales[0].${side}[${j}]`;
      const read = colourOf(t);
      if (!read || read.sort !== sort)
        problems.push(
          `${path}: ${ask} of colours reads balls, or shapes of one sort, with no label`,
        );
      else if (!colours.some((c) => c.color === read.color))
        problems.push(`${path}: givens.colours has no ${read.color}, as ${wordOf(t)} is`);
    });
  if (problems.length > before) return;
  colours.forEach((c, i) => {
    const stand = onPan(s!.left, c.color) + onPan(s!.right, c.color);
    if (stand > c.count)
      problems.push(
        `givens.colours[${i}].count: ${c.count} is fewer than the ${stand} ${c.color} things on the pans`,
      );
  });
}

/** checkColours lists what is wrong with a question of things of a few colours. */
export function checkColours(
  ask: ColoursAsk,
  question: Obj,
  givens: unknown,
  scene: BalanceScene | undefined,
  problems: Problems,
): void {
  if (scene && isColours(ask))
    problems.push(`scene: ${ask} is asked of the colours alone; it takes no scene`);
  if (!isObj(givens)) {
    problems.push(
      'givens: must be an object, as {"colours": [{"color": "red", "odd": "lighter", "count": 5}]}',
    );
    return;
  }
  const mix = ask === "first-mix";
  const takes = mix ? ["colours", "pan", "weighings"] : ["colours"];
  only(givens, takes, "givens", problems, `the givens of ${ask} with colours`);
  if (question.find !== undefined && question.find !== "thing")
    problems.push('question.find: must be "thing" with givens.colours, or left out');
  checkList(givens.colours, mix ? 2 : 1, problems);
  if (mix) int(givens.weighings, "givens.weighings", problems, 1, mostWeighings);
  if (problems.length > 0) return;
  const colours = givens.colours as MixedColour[];
  if (mix) checkPan(givens.pan, colours, problems);
  else if (scene) checkWeighing(scene, ask, colours, problems);
  if (problems.length > 0 || ask === "suspects") return;
  const left = leftOf(colours, scene?.scales[0]);
  if (suspectsOf(left) === 1)
    problems.push(
      scene
        ? "question.ask: the weighing drawn leaves one thing; no more are needed"
        : "givens.colours: one thing alone could be false, so there is nothing to find",
    );
}

// --- the answer ---------------------------------------------------------------------------------

const suspectsOf = ({ open, heavy, light }: Left): number => open + heavy + light;

/** What a thing that was not weighed yet may be, by its colour's way. */
const kinds = { lighter: "light", heavier: "heavy", either: "open", never: "cleared" } as const;

/** leftBy is what a weighing leaves of things of a few colours, by how many of each lie on the pans. */
function leftBy(
  colours: readonly MixedColour[],
  tilt: Scale["tilt"],
  left: (c: MixedColour) => number,
  right: (c: MixedColour) => number,
): Left {
  const out: Left = { open: 0, heavy: 0, light: 0, cleared: 0 };
  const [lower, higher] = tilt === "left" ? [left, right] : [right, left];
  for (const c of colours) {
    if (tilt === "level") {
      const on = left(c) + right(c);
      out[kinds[c.odd]] += c.count - on;
      out.cleared += on;
      continue;
    }
    const heavy = c.odd === "heavier" || c.odd === "either" ? lower(c) : 0;
    const light = c.odd === "lighter" || c.odd === "either" ? higher(c) : 0;
    out.heavy += heavy;
    out.light += light;
    out.cleared += c.count - heavy - light;
  }
  return out;
}

/** leftOf is what may be false once the weighing drawn, if there is one, is made. */
function leftOf(colours: readonly MixedColour[], scale: Scale | undefined): Left {
  if (!scale)
    return leftBy(
      colours,
      "level",
      () => 0,
      () => 0,
    );
  return leftBy(
    colours,
    scale.tilt,
    (c) => onPan(scale.left, c.color),
    (c) => onPan(scale.right, c.color),
  );
}

/**
 * neverSure tells whether no number of weighings is sure: two things in all, which can only be
 * weighed against each other, and not both of them the heavier one or both the lighter one. A
 * third thing, true or not, settles it: one of the two is weighed against it.
 */
export function neverSure(left: Left): boolean {
  const all = suspectsOf(left) + left.cleared;
  return all === 2 && !settled(left, "thing") && left.heavy !== 2 && left.light !== 2;
}

/** mixesOf lists how many of the last colour may go on each pan so that the weighings are sure. */
function mixesOf({ colours, pan, weighings }: ColoursGivens): number[] {
  const last = colours.find((c) => pan!.every((p) => p.color !== c.color))!;
  const others = pan!.reduce((sum, p) => sum + p.count, 0);
  const out: number[] = [];
  for (let k = others === 0 ? 1 : 0; 2 * k <= last.count; k++) {
    const each = (c: MixedColour) => pan!.find((p) => p.color === c.color)?.count ?? k;
    // The pans hold the same, so a tilt to the right leaves what a tilt to the left does.
    const after = (["level", "left"] as const).map((tilt) => leftBy(colours, tilt, each, each));
    if (after.every((left) => can(left, weighings! - 1, "thing"))) out.push(k);
  }
  return out;
}

/** solveColours answers a question of things of a few colours. */
export function solveColours(
  ask: ColoursAsk,
  givens: ColoursGivens,
  scene: BalanceScene | undefined,
): Proof {
  const reads = scene ? ["scales[0]"] : [];
  if (ask === "first-mix") {
    const fit = mixesOf(givens);
    if (fit.length === 1) return solved({ number: fit[0]! }, reads);
    if (fit.length === 0)
      return unsolved("no number of the last colour makes the weighings sure", reads);
    return several(fit, "several numbers of the last colour make the weighings sure", reads);
  }
  const left = leftOf(givens.colours, scene?.scales[0]);
  if (ask === "can-find") return solved({ truth: !neverSure(left) }, reads);
  const number = suspectsOf(left);
  if (number === 0) return unsolved("no single false thing explains the weighing", reads);
  if (ask === "suspects") return solved({ number }, reads);
  if (neverSure(left)) return unsolved("no number of weighings is sure to find it", reads);
  let weighings = 1;
  while (!can(left, weighings, "thing")) weighings++;
  return solved({ number: weighings }, reads);
}
