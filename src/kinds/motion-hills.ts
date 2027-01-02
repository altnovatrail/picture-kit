// A road of hills: a scene of motion with no movers, whose road goes up, down and level between two
// places and tells no length. It is drawn as a broken line over its ground.

import { narrowWide, type Tongue } from "../lang.ts";
import { isObject, objects } from "../objects.ts";
import { type Pen, textWidth } from "../pen.ts";
import { isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { ink, outline } from "../style.ts";
import { n, type P } from "../svg.ts";
import { wordOf } from "../things.ts";
import { article } from "../words.ts";

/** The pieces of a road of hills, each as the way from its first place to its second goes. */
export const hillWays = ["up", "down", "level"] as const;
export type Hill = (typeof hillWays)[number];
export type HillPlace = { label: string; thing?: string };
export type HillsScene = {
  kind: "motion";
  track?: "road";
  hills: Hill[];
  places: HillPlace[];
};

const leastHills = 3;
const mostHills = 6;
const labelMost = 7;

export function checkHills(scene: Obj, problems: Problems): void {
  only(scene, ["kind", "track", "hills", "places"], "scene", problems, "a road of hills");
  if (scene.track !== undefined && scene.track !== "road")
    problems.push("hills: only a road has hills");
  const hills = list(scene.hills, "hills", problems, leastHills, mostHills);
  hills.forEach((way, i) => {
    oneOf(way, hillWays, `hills[${i}]`, problems);
    if (i > 0 && way === hills[i - 1])
      problems.push(`hills[${i}]: goes ${String(way)} as the piece before it, so the two are one`);
  });
  const labels = new Set<string>();
  list(scene.places, "places", problems, 2, 2).forEach((p, i) => {
    const path = `places[${i}]`;
    if (!isObj(p)) {
      problems.push(`${path}: must be a place, as {"label": "Lake"}`);
      return;
    }
    if (p.at !== undefined)
      problems.push(`${path}.at: a road of hills tells no distance; leave at out`);
    only(p, ["at", "label", "thing"], path, problems, "a place");
    const label = text(p.label, `${path}.label`, problems, labelMost);
    if (labels.has(label)) problems.push(`${path}.label: "${label}" names another place too`);
    labels.add(label);
    if (p.thing !== undefined && (typeof p.thing !== "string" || !isObject(p.thing)))
      problems.push(`${path}.thing: must be an object of the list, as "place.house"`);
  });
}

/**
 * How long each piece is drawn beside the others: no two next to each other alike, so that the
 * picture does not say that a way up is as long as the way down after it.
 */
const lengths = [1, 0.8, 1.1, 0.9, 1.05, 0.85];
const pieceMost = 112;
/** How far a piece climbs for each pixel it goes on. */
const slope = 0.5;
const thingSize = 36;
const labelSize = 19;
const around = 12;

export function drawHills(s: HillsScene, pen: Pen): { width: number; height: number } {
  const names = s.places.map((p) => pen.tongue.own(p.label));
  const ends = names.map((name) => Math.max(textWidth(name, labelSize) / 2, thingSize / 2, 22));
  const parts = lengths.slice(0, s.hills.length);
  const all = parts.reduce((a, b) => a + b, 0);
  const room = (pen.tongue.narrow ? narrowWide : 600) - ends[0]! - ends[1]!;
  const unit = Math.min(pieceMost, room / all);
  const points: P[] = [{ x: around + ends[0]!, y: 0 }];
  s.hills.forEach((way, i) => {
    const from = points[i]!;
    const climb = way === "level" ? 0 : way === "up" ? -1 : 1;
    const wide = parts[i]! * unit;
    points.push({ x: from.x + wide, y: from.y + climb * wide * slope });
  });
  const things = s.places.some((p) => p.thing !== undefined);
  const top = around + (things ? thingSize + 10 : 10) - Math.min(...points.map((p) => p.y));
  for (const p of points) p.y += top;
  const [first, last] = [points[0]!, points.at(-1)!];
  const low = Math.max(...points.map((p) => p.y)) + 30;
  const [left, right] = [first.x - 20, last.x + 20];
  const line = `M${points.map((p) => `${n(p.x)} ${n(p.y)}`).join("L")}`;
  const road = `M${n(left)} ${n(first.y)}L${line.slice(1)}H${n(right)}`;
  pen.el("path", { d: `${road}V${n(low)}H${n(left)}Z`, fill: "#cfe9d2", class: "ground" });
  for (const [stroke, width] of [
    [ink, 11],
    ["#6b7383", 6],
  ] as const)
    pen.el("path", {
      d: road,
      fill: "none",
      stroke,
      "stroke-width": width,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      ...(width === 6 ? { class: "hills" } : {}),
    });
  s.places.forEach((p, i) => {
    const at = i === 0 ? first : last;
    pen.add('<g class="place">');
    pen.el("circle", {
      cx: at.x,
      cy: at.y,
      r: 7,
      fill: "#ffffff",
      stroke: ink,
      "stroke-width": outline,
    });
    pen.add("</g>");
    if (p.thing) pen.emoji(objects[p.thing]!.code, at.x, at.y - 10 - thingSize / 2, thingSize);
    pen.text(at.x, low + 16, names[i]!, { size: labelSize });
  });
  return { width: last.x + ends[1]! + around, height: low + 30 + around / 2 };
}

/** describeHills says where the road goes up and down, and that it tells no length. */
export function describeHills(s: HillsScene, tongue: Tongue): string {
  const ru = tongue.lang === "ru";
  const words = { up: "вверх", down: "вниз", level: "ровно" };
  const ways = s.hills.map((way) => (ru ? words[way] : way));
  const goes = `${ways.slice(0, -1).join(", ")}, ${ru ? "потом" : "then"} ${ways.at(-1)!}`;
  const [from, to] = s.places.map((p) => {
    const thing = p.thing && wordOf(p.thing, 1, tongue);
    return `${tongue.own(p.label)}${thing ? ` (${ru ? thing : article(thing)})` : ""}`;
  });
  return ru
    ? `Дорога с холмами от точки ${from} слева до точки ${to} справа. Слева направо она идёт ${goes}. Длины не показаны.`
    : `A road over hills from ${from} on the left to ${to} on the right. From left to right it goes ${goes}. No length is shown.`;
}
