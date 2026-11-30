import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import type { Pen } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { type ColorName, colorNames, colors, ground, ink, isColor } from "../style.ts";
import { n, type P } from "../svg.ts";
import { checkThing, drawThing, type Thing, wordOf } from "../things.ts";
import { article, capital, listOf } from "../words.ts";
import { smallText } from "./commands-parts.ts";

/**
 * Lanes: vertical lanes side by side, a thing at the top of each and,
 * if the scene says, at the bottom, "?" where the question asks. In a
 * ladder (the ghost leg, amida) rungs join two lanes side by side, each at a
 * level counted from the top: whoever goes down a lane crosses every rung it
 * meets. In a sorting network bars join any two lanes, a dot at each end,
 * and the two things on them compare there. Lanes are counted from 1 at the
 * left, levels from 1 at the top. A ladder may trace one way down in a
 * colour, the example a task gives.
 */
export const laneStyles = ["ladder", "network"] as const;
export type LaneStyle = (typeof laneStyles)[number];
export type Rung = { between: [number, number]; at: number };
export type LanesScene = {
  kind: "lanes";
  style?: LaneStyle;
  tops: Thing[];
  bottoms?: Thing[];
  rungs: Rung[];
  trace?: { from: number; color?: ColorName };
};

const mostLanes = 8;
const mostLevels = 12;
const mostRungs = 40;
const thing = 44;
const step = 30;

function spacing(lanes: number): number {
  return lanes <= 6 ? 76 : 68;
}

/** traceOf is the way down a ladder from the top of a lane: the corners it turns at, and the lane it ends in. */
export function traceOf(s: LanesScene, from: number): { corners: [number, number][]; end: number } {
  let lane = from;
  const corners: [number, number][] = [[lane, 0]];
  const levels = [...new Set(s.rungs.map((r) => r.at))].sort((a, b) => a - b);
  for (const at of levels) {
    const rung = s.rungs.find(
      (r) => r.at === at && (r.between[0] === lane || r.between[1] === lane),
    );
    if (!rung) continue;
    const other = rung.between[0] === lane ? rung.between[1] : rung.between[0];
    corners.push([lane, at], [other, at]);
    lane = other;
  }
  return { corners, end: lane };
}

function geometry(s: LanesScene) {
  const lanes = s.tops.length;
  const gap = spacing(lanes);
  const levels = Math.max(...s.rungs.map((r) => r.at));
  const top = margin + thing + 8;
  const bottom = top + (levels + 1) * step;
  const x = (lane: number) => margin + thing / 2 + 4 + (lane - 1) * gap;
  const y = (at: number) => top + at * step;
  const height = bottom + 8 + (s.bottoms ? thing : 0) + margin;
  const width = x(lanes) + thing / 2 + 4 + margin;
  return { lanes, top, bottom, x, y, width, height };
}

function checkEnds(value: unknown, path: string, problems: Problems, least: number, most: number) {
  return list(value, path, problems, least, most).map((t, i) => {
    const mark = problems.length;
    checkThing(t, `${path}[${i}]`, problems);
    const small =
      problems.length > mark ? undefined : smallText(t as Thing, thing, `${path}[${i}]`);
    if (small) problems.push(`${small}; write it on a card instead`);
    return t;
  });
}

function say(things: readonly Thing[]): string {
  return things.map((t) => wordOf(t)).join(", ");
}

export const lanes: Kind = {
  kind: "lanes",
  members: ["kind", "style", "tops", "bottoms", "rungs", "trace"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const style =
      scene.style === undefined ? "ladder" : oneOf(scene.style, laneStyles, "style", problems);
    const tops = checkEnds(scene.tops, "tops", problems, 2, mostLanes);
    const count = tops.length;
    if (scene.bottoms !== undefined) {
      const bottoms = checkEnds(scene.bottoms, "bottoms", problems, 2, mostLanes);
      if (count >= 2 && bottoms.length !== count)
        problems.push(`bottoms: must hold one thing for each lane, ${count}, as tops does`);
    }
    const before = problems.length;
    const rungs = list(scene.rungs, "rungs", problems, 1, mostRungs);
    if (problems.length > before || count < 2 || count > mostLanes) return;
    const placed: { a: number; b: number; at: number; i: number }[] = [];
    const word = style === "ladder" ? "rung" : "bar";
    rungs.forEach((r, i) => {
      const path = `rungs[${i}]`;
      if (!isObj(r)) {
        problems.push(`${path}: must be an object with between and at`);
        return;
      }
      only(r, ["between", "at"], path, problems);
      const mark = problems.length;
      const at = int(r.at, `${path}.at`, problems, 1, mostLevels);
      if (!Array.isArray(r.between) || r.between.length !== 2) {
        problems.push(
          `${path}.between: must be two lanes, [left, right], counted from 1 at the left`,
        );
        return;
      }
      const a = int(r.between[0], `${path}.between[0]`, problems, 1, count);
      const b = int(r.between[1], `${path}.between[1]`, problems, 1, count);
      if (problems.length > mark) return;
      if (a >= b) {
        problems.push(
          `${path}.between: the left lane comes first, and the two differ: [${Math.min(a, b)}, ${Math.max(a, b)}]`,
        );
        return;
      }
      if (style === "ladder" && b !== a + 1) {
        problems.push(
          `${path}.between: a rung joins two lanes side by side, such as [${a}, ${a + 1}]`,
        );
        return;
      }
      const clash = placed.find((o) => o.at === at && Math.max(o.a, a) <= Math.min(o.b, b));
      if (clash)
        problems.push(
          `${path}: meets rungs[${clash.i}] at level ${at}; two ${word}s at one level share no lane, so move one to another level`,
        );
      placed.push({ a, b, at, i });
    });
    if (scene.trace !== undefined) {
      if (style !== "ladder") problems.push("trace: only a ladder traces a way down");
      else if (!isObj(scene.trace)) problems.push("trace: must be an object with from");
      else {
        only(scene.trace, ["from", "color"], "trace", problems);
        int(scene.trace.from, "trace.from", problems, 1, count);
        if (scene.trace.color !== undefined && !isColor(scene.trace.color))
          problems.push(`trace.color: must be a colour: ${colorNames.join(", ")}`);
      }
    }
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as LanesScene;
    const g = geometry(s);
    const ladder = (s.style ?? "ladder") === "ladder";
    if (s.trace) {
      const { corners } = traceOf(s, s.trace.from);
      const points: P[] = corners.map(([lane, at]) => ({
        x: g.x(lane),
        y: at === 0 ? g.top : g.y(at),
      }));
      const last = corners[corners.length - 1]!;
      points.push({ x: g.x(last[0]), y: g.bottom });
      pen.el("path", {
        d: points.map((p, i) => `${i === 0 ? "M" : "L"}${n(p.x)} ${n(p.y)}`).join(""),
        fill: "none",
        stroke: colors[s.trace.color ?? "orange"].fill,
        "stroke-width": 13,
        "stroke-linejoin": "round",
        "stroke-linecap": "round",
        class: "trace",
      });
    }
    for (let lane = 1; lane <= g.lanes; lane++)
      pen.el("path", {
        d: `M${n(g.x(lane))} ${n(g.top)}V${n(g.bottom)}`,
        stroke: ink,
        "stroke-width": ladder ? 4 : 3,
        "stroke-linecap": "round",
        class: "lane",
      });
    for (const r of s.rungs) {
      const y = g.y(r.at);
      const [a, b] = r.between;
      // A bar passes over the lanes between its ends: a white edge parts it from them.
      if (!ladder && b > a + 1)
        pen.el("path", {
          d: `M${n(g.x(a) + 12)} ${n(y)}H${n(g.x(b) - 12)}`,
          stroke: ground,
          "stroke-width": 10,
        });
      pen.el("path", {
        d: `M${n(g.x(a))} ${n(y)}H${n(g.x(b))}`,
        stroke: ink,
        "stroke-width": ladder ? 4 : 3.5,
        "stroke-linecap": "round",
        class: "rung",
      });
      if (!ladder)
        for (const lane of [a, b]) pen.el("circle", { cx: g.x(lane), cy: y, r: 6.5, fill: ink });
    }
    s.tops.forEach((t, i) => {
      pen.add('<g class="top">');
      drawThing(pen, t, g.x(i + 1), margin + thing / 2, thing);
      pen.add("</g>");
    });
    s.bottoms?.forEach((t, i) => {
      pen.add('<g class="bottom">');
      drawThing(pen, t, g.x(i + 1), g.bottom + 8 + thing / 2, thing);
      pen.add("</g>");
    });
    return { width: g.width, height: g.height };
  },
  describe(scene: Obj) {
    const s = scene as unknown as LanesScene;
    const ladder = (s.style ?? "ladder") === "ladder";
    const k = s.tops.length;
    const out = [
      ladder
        ? `A ladder of ${k} lanes going down, numbered 1 to ${k} from the left.`
        : `A sorting network of ${k} lanes going down, numbered 1 to ${k} from the left.`,
      `At the top, from the left: ${say(s.tops)}.`,
    ];
    if (s.bottoms) out.push(`At the bottom, from the left: ${say(s.bottoms)}.`);
    const levels = [...new Set(s.rungs.map((r) => r.at))].sort((a, b) => a - b);
    const rows = levels.map((at) => {
      const here = s.rungs
        .filter((r) => r.at === at)
        .sort((p, q) => p.between[0] - q.between[0])
        .map((r) => `lanes ${r.between[0]} and ${r.between[1]}`);
      return here.length === 1 ? here[0]! : `${listOf(here)}, at the same height`;
    });
    out.push(
      `${ladder ? "Rungs" : "Bars with a dot at each end"} join, from the top down: ${rows.join("; then ")}.`,
    );
    if (s.trace) {
      const { end } = traceOf(s, s.trace.from);
      const from = s.tops[s.trace.from - 1]!;
      const to = s.bottoms?.[end - 1];
      out.push(
        `${capital(article(colors[s.trace.color ?? "orange"].word))} line traces the way down from the ${wordOf(from)} at the top of lane ${s.trace.from} to the bottom of lane ${end}${to ? `, at the ${wordOf(to)}` : ""}.`,
      );
    }
    return out.join(" ");
  },
};
