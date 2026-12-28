import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, only, type Problems, text } from "../read.ts";
import { counted, noun } from "../ru.ts";
import { type ColorName, colors, ink, isColor, outline, textOn } from "../style.ts";
import { n, poly } from "../svg.ts";
import { checkThing, drawThing, lettersWidth, type Thing, wordOf } from "../things.ts";

/**
 * A map: places at the crossings of a grid, each a dot, a labelled circle or
 * a thing (an island, a house), joined by roads — or, on the sea, by sea
 * routes — that may carry a distance and an arrow. A route through the roads
 * may be highlighted. Every place and every road of the scene is drawn once,
 * whole, and no road passes over a place it does not join. `labels: false`
 * leaves out the names beside dots and things, for a task whose picture should
 * not name them; a circle keeps the name it holds, and the words name every
 * place as ever.
 */
export type Look = "dot" | "circle" | Thing;
export type Place = {
  id: string;
  at: [number, number];
  look?: Look;
  label?: string;
  color?: ColorName;
};
export type Road = { from: string; to: string; label?: string; arrow?: boolean };
export type MapScene = {
  kind: "map";
  places: Place[];
  roads: Road[];
  route?: string[];
  sea?: boolean;
  labels?: boolean;
};

const cols = 8;
const rows = 6;
const thingSize = 48;

function radius(place: Place): number {
  const look = place.look ?? "circle";
  return look === "dot" ? 8 : look === "circle" ? 21 : thingSize / 2;
}

/** cellOf is the distance between two neighbouring crossings of the grid. */
function cellOf(scene: MapScene): number {
  const xs = scene.places.map((p) => p.at[0]);
  const ys = scene.places.map((p) => p.at[1]);
  const across = Math.max(...xs) - Math.min(...xs);
  const down = Math.max(...ys) - Math.min(...ys);
  return Math.min(110, 440 / Math.max(1, across), 340 / Math.max(1, down));
}

function nameOf(place: Place): string {
  return place.label ?? place.id;
}

/**
 * shownOf is a place's name in a tongue: its label, words of the scene's own, in the language; its
 * id, a mark rather than words, as it stands.
 */
function shownOf(place: Place, tongue: Tongue): string {
  return place.label === undefined ? place.id : tongue.own(place.label);
}

/** labelOutside tells whether a place's name stands under it, not inside. */
function labelOutside(place: Place): boolean {
  return (place.look ?? "circle") !== "circle";
}

const tagSize = 16;
/** The size on a phone's sheet, of a map whose roads' labels are all short enough for any road. */
const phoneTag = 19;
const tagHigh = 24;

/**
 * tagWide is how wide the box of a label is: as wide as a guess of the label's width asks, and
 * wider for a name of wide letters, as "snowman", that would run over the box's frame.
 */
function tagWide(label: string, size = tagSize): number {
  const width = Math.max(label === "?" ? 26 : 0, textWidth(label, size) + 10);
  const letters = lettersWidth(label) * size;
  // On a phone's sheet every tag has the letters' own width beside its edges.
  if (size === phoneTag) return Math.max(width, letters + 10);
  return letters + 2 > width ? letters + 10 : width;
}

type Spot = { x: number; y: number; w: number };

/**
 * labelSpot is where a place's name stands, from its centre: of eight sides
 * around it, the one farthest from the roads that leave it, below first.
 */
function labelSpot(
  place: Place,
  roads: readonly Road[],
  byId: ReadonlyMap<string, Place>,
  grid: (p: Place) => { x: number; y: number },
  name: string,
  size: number,
): Spot | undefined {
  if (!labelOutside(place)) return undefined;
  const w = tagWide(name, size);
  const r = radius(place);
  const here = grid(place);
  const ways = roads
    .filter((road) => road.from === place.id || road.to === place.id)
    .map((road) => {
      const there = grid(byId.get(road.from === place.id ? road.to : road.from)!);
      return Math.atan2(there.y - here.y, there.x - here.x);
    });
  const d = r * 0.72;
  const sides: Spot[] = [
    { x: 0, y: r + 16, w },
    { x: 0, y: -(r + 16), w },
    { x: d + w / 2, y: d + 8, w },
    { x: -(d + w / 2), y: d + 8, w },
    { x: d + w / 2, y: -(d + 8), w },
    { x: -(d + w / 2), y: -(d + 8), w },
    { x: r + w / 2 + 6, y: 0, w },
    { x: -(r + w / 2 + 6), y: 0, w },
  ];
  let best = sides[0]!;
  let far = -1;
  for (const side of sides) {
    const angle = Math.atan2(side.y, side.x);
    const near = Math.min(
      Math.PI,
      ...ways.map((a) => {
        const diff = Math.abs(a - angle) % (2 * Math.PI);
        return Math.min(diff, 2 * Math.PI - diff);
      }),
    );
    if (near > far + 0.05) {
      far = near;
      best = side;
    }
  }
  return best;
}

function segmentGap(
  p: { x: number; y: number },
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function same(a: Road, from: string, to: string): boolean {
  return (a.from === from && a.to === to) || (a.from === to && a.to === from);
}

/** The longest label of a road, and the longest that any road with a label has room for. */
const roadLabelMost = 8;
const roadLabelSure = 6;

/**
 * tagFits tells whether the tag of a long label leaves some of its road in sight, whose places
 * stand gap apart: the road shows out of the tag's sides or out of its top and bottom.
 */
function tagFits(
  label: string,
  a: { x: number; y: number },
  b: { x: number; y: number },
  gap: number,
): boolean {
  if (label.length <= roadLabelSure) return true;
  const far = Math.hypot(b.x - a.x, b.y - a.y);
  const across = Math.abs(b.x - a.x) / far;
  const down = Math.abs(b.y - a.y) / far;
  return gap > Math.min(tagWide(label) / across, tagHigh / down) + 12;
}

/** tag writes a label on a white ground; "?" stands in a dashed box. */
function tag(pen: Pen, x: number, y: number, label: string, size: number): void {
  const ask = label === "?";
  const w = tagWide(label, size);
  pen.el("rect", {
    x: x - w / 2,
    y: y - tagHigh / 2,
    width: w,
    height: tagHigh,
    rx: 7,
    fill: "#ffffff",
    stroke: ink,
    "stroke-width": ask ? 2 : 1.4,
    "stroke-dasharray": ask ? "4 3" : undefined,
  });
  pen.text(x, y, label, { size });
}

const placeRu = noun("n", "место", "места", "мест", "места");
const roadRu = noun("f", "дорога", "дороги", "дорог", "дороги");
const seaRouteRu = noun("m", "морской путь", "морских пути", "морских путей", "морские пути");

function describeRu(s: MapScene, tongue: Tongue): string {
  const byId = new Map(s.places.map((p) => [p.id, p]));
  const name = (id: string) => shownOf(byId.get(id)!, tongue);
  const places = s.places
    .map((p) => {
      const look = p.look ?? "circle";
      if (look === "dot" || look === "circle") return shownOf(p, tongue);
      return `${shownOf(p, tongue)} (${wordOf(look, 1, "ru")})`;
    })
    .join(", ");
  const roads = s.roads
    .map((r) => {
      const what = r.arrow
        ? `${name(r.from)} → ${name(r.to)}, только в одну сторону`
        : `${name(r.from)} – ${name(r.to)}`;
      return `${what}${r.label ? ` (${tongue.own(r.label)})` : ""}`;
    })
    .join("; ");
  const route = s.route ? ` Выделенный путь: ${s.route.map(name).join(" – ")}.` : "";
  return `${s.sea ? "Морская карта" : "Карта"}: ${counted(s.places.length, placeRu)} — ${places}. ${counted(s.roads.length, s.sea ? seaRouteRu : roadRu)}: ${roads}.${route}`;
}

export const map: Kind = {
  kind: "map",
  members: ["kind", "places", "roads", "route", "sea", "labels"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    if (scene.labels !== undefined && typeof scene.labels !== "boolean")
      problems.push("labels: must be true or false");
    const ids = new Map<string, Place>();
    const spots = new Set<string>();
    list(scene.places, "places", problems, 2, 12).forEach((p, i) => {
      const path = `places[${i}]`;
      if (!isObj(p)) {
        problems.push(`${path}: must be a place with an id and at`);
        return;
      }
      only(p, ["id", "at", "look", "label", "color"], path, problems);
      const id = text(p.id, `${path}.id`, problems, 3);
      if (id && ids.has(id)) problems.push(`${path}.id: "${id}" names another place too`);
      const at = list(p.at, `${path}.at`, problems, 2, 2);
      if (at.length === 2) {
        const before = problems.length;
        int(at[0], `${path}.at[0]`, problems, 0, cols);
        int(at[1], `${path}.at[1]`, problems, 0, rows);
        if (problems.length === before) {
          const key = `${at[0]},${at[1]}`;
          if (spots.has(key))
            problems.push(`${path}.at: another place stands at ${at[0]}, ${at[1]}`);
          spots.add(key);
        }
      }
      if (p.look !== undefined && p.look !== "dot" && p.look !== "circle")
        checkThing(p.look, `${path}.look`, problems);
      const inside = p.look === undefined || p.look === "circle";
      if (p.label !== undefined) text(p.label, `${path}.label`, problems, inside ? 3 : 10);
      else if (inside && typeof p.id === "string" && [...p.id].length > 3)
        problems.push(`${path}.id: a circle shows its id inside, at most 3 characters`);
      if (p.color !== undefined) {
        if (!inside) problems.push(`${path}.color: only a circle has a colour`);
        else if (!isColor(p.color))
          problems.push(`${path}.color: must be a colour: ${Object.keys(colors).join(", ")}`);
      }
      if (id) ids.set(id, p as unknown as Place);
    });
    if (scene.sea !== undefined && typeof scene.sea !== "boolean")
      problems.push("sea: must be true or false");
    const roads: Road[] = [];
    list(scene.roads, "roads", problems, 1, 20).forEach((r, i) => {
      const path = `roads[${i}]`;
      if (!isObj(r)) {
        problems.push(`${path}: must be a road with from and to`);
        return;
      }
      only(r, ["from", "to", "label", "arrow"], path, problems);
      let ok = true;
      for (const end of ["from", "to"] as const) {
        if (typeof r[end] !== "string" || !ids.has(r[end])) {
          problems.push(`${path}.${end}: must name a place: ${[...ids.keys()].join(", ")}`);
          ok = false;
        }
      }
      if (ok && r.from === r.to) {
        problems.push(`${path}.to: a road joins two different places`);
        ok = false;
      }
      if (ok && roads.some((o) => same(o, r.from as string, r.to as string))) {
        problems.push(`${path}: another road joins ${r.from} and ${r.to} already`);
        ok = false;
      }
      if (r.label !== undefined) text(r.label, `${path}.label`, problems, roadLabelMost);
      if (r.arrow !== undefined && typeof r.arrow !== "boolean")
        problems.push(`${path}.arrow: must be true or false`);
      if (ok) roads.push(r as unknown as Road);
    });
    if (problems.length > 0) return;
    const typed = scene as unknown as MapScene;
    const cell = cellOf(typed);
    const pos = (p: Place) => ({ x: p.at[0] * cell, y: p.at[1] * cell });
    typed.roads.forEach((r, i) => {
      const a = ids.get(r.from)!;
      const b = ids.get(r.to)!;
      for (const p of typed.places) {
        if (p === a || p === b) continue;
        if (segmentGap(pos(p), pos(a), pos(b)) < radius(p) + 6)
          problems.push(
            `roads[${i}]: passes over place ${p.id}; move ${p.id} or join through it with two roads`,
          );
      }
      const gap = Math.hypot(pos(a).x - pos(b).x, pos(a).y - pos(b).y) - radius(a) - radius(b);
      if (gap < (r.label ? 44 : 18))
        problems.push(
          `roads[${i}]: ${r.from} and ${r.to} stand too close for a road${r.label ? " with a label" : ""}`,
        );
      else if (r.label && !tagFits(r.label, pos(a), pos(b), gap))
        problems.push(
          `roads[${i}].label: is longer than the road between ${r.from} and ${r.to}; shorten it or move them apart`,
        );
    });
    if (scene.route !== undefined) {
      const route = list(scene.route, "route", problems, 2, 13);
      route.forEach((id, i) => {
        if (typeof id !== "string" || !ids.has(id)) problems.push(`route[${i}]: must name a place`);
      });
      if (problems.length > 0) return;
      for (let i = 0; i + 1 < route.length; i++) {
        const from = route[i] as string;
        const to = route[i + 1] as string;
        const road = typed.roads.find((r) => same(r, from, to));
        if (!road) problems.push(`route[${i + 1}]: no road joins ${from} and ${to}`);
        else if (road.arrow && road.from !== from)
          problems.push(
            `route[${i + 1}]: the road between ${from} and ${to} goes only from ${road.from}`,
          );
      }
    }
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as MapScene;
    const cell = cellOf(s);
    const short = s.roads.every((r) => pen.tongue.own(r.label ?? "").length <= roadLabelSure);
    const size = pen.tongue.phone && short ? phoneTag : tagSize;
    const byId = new Map(s.places.map((p) => [p.id, p]));
    const grid = (p: Place) => ({ x: p.at[0] * cell, y: p.at[1] * cell });
    const spots = new Map(
      s.places.map((p) => [
        p.id,
        s.labels === false
          ? undefined
          : labelSpot(p, s.roads, byId, grid, shownOf(p, pen.tongue), size),
      ]),
    );
    // The picture's box holds every place and every label outside one.
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    for (const p of s.places) {
      const { x, y } = grid(p);
      const r = radius(p);
      minX = Math.min(minX, x - r);
      maxX = Math.max(maxX, x + r);
      minY = Math.min(minY, y - r);
      maxY = Math.max(maxY, y + r);
      const spot = spots.get(p.id);
      if (spot) {
        minX = Math.min(minX, x + spot.x - spot.w / 2);
        maxX = Math.max(maxX, x + spot.x + spot.w / 2);
        minY = Math.min(minY, y + spot.y - 12);
        maxY = Math.max(maxY, y + spot.y + 12);
      }
    }
    const inset = margin + (s.sea ? 14 : 2);
    const x0 = inset - minX;
    const y0 = inset - minY;
    const width = maxX - minX + 2 * inset;
    const height = maxY - minY + 2 * inset;
    const pos = (p: Place) => ({ x: x0 + p.at[0] * cell, y: y0 + p.at[1] * cell });
    if (s.sea)
      pen.el("rect", {
        x: margin / 2,
        y: margin / 2,
        width: width - margin,
        height: height - margin,
        rx: 18,
        fill: "#cfe9fb",
        stroke: colors.blue.fill,
        "stroke-width": outline,
      });
    const ends = (from: string, to: string) => {
      const a = byId.get(from)!;
      const b = byId.get(to)!;
      const pa = pos(a);
      const pb = pos(b);
      const l = Math.hypot(pb.x - pa.x, pb.y - pa.y);
      const ux = (pb.x - pa.x) / l;
      const uy = (pb.y - pa.y) / l;
      const ra = radius(a) + 4;
      const rb = radius(b) + 4;
      return {
        a: { x: pa.x + ux * ra, y: pa.y + uy * ra },
        b: { x: pb.x - ux * rb, y: pb.y - uy * rb },
        ux,
        uy,
      };
    };
    const route = s.route ?? [];
    for (let i = 0; i + 1 < route.length; i++) {
      const e = ends(route[i]!, route[i + 1]!);
      pen.el("path", {
        d: `M${n(e.a.x)} ${n(e.a.y)}L${n(e.b.x)} ${n(e.b.y)}`,
        stroke: colors.orange.fill,
        "stroke-width": 12,
        "stroke-linecap": "round",
        class: "route",
      });
    }
    const way = s.sea ? colors.blue.dark : ink;
    for (const r of s.roads) {
      const e = ends(r.from, r.to);
      pen.add('<g class="road">');
      pen.el("path", {
        d: `M${n(e.a.x)} ${n(e.a.y)}L${n(e.b.x)} ${n(e.b.y)}`,
        stroke: way,
        "stroke-width": 3,
        "stroke-linecap": "round",
        "stroke-dasharray": s.sea ? "9 7" : undefined,
      });
      if (r.arrow) {
        const size = 13;
        const { x, y } = e.b;
        pen.el("path", {
          d: poly([
            { x, y },
            { x: x - e.ux * size - e.uy * size * 0.55, y: y - e.uy * size + e.ux * size * 0.55 },
            { x: x - e.ux * size + e.uy * size * 0.55, y: y - e.uy * size - e.ux * size * 0.55 },
          ]),
          fill: way,
          stroke: way,
          "stroke-width": 1.5,
          "stroke-linejoin": "round",
        });
      }
      pen.add("</g>");
    }
    for (const r of s.roads) {
      if (!r.label) continue;
      const e = ends(r.from, r.to);
      tag(pen, (e.a.x + e.b.x) / 2, (e.a.y + e.b.y) / 2, pen.tongue.own(r.label), size);
    }
    for (const p of s.places) {
      const { x, y } = pos(p);
      const look = p.look ?? "circle";
      pen.add('<g class="place">');
      if (look === "dot") {
        pen.el("circle", { cx: x, cy: y, r: 8, fill: ink });
      } else if (look === "circle") {
        const color = p.color ?? "white";
        pen.el("circle", {
          cx: x,
          cy: y,
          r: 21,
          fill: colors[color].fill,
          stroke: ink,
          "stroke-width": outline,
        });
        const name = shownOf(p, pen.tongue);
        pen.text(x, y, name, { size: name.length > 2 ? 15 : 19, fill: textOn(color) });
      } else {
        drawThing(pen, look, x, y, thingSize);
      }
      const spot = spots.get(p.id);
      if (spot) tag(pen, x + spot.x, y + spot.y, shownOf(p, pen.tongue), size);
      pen.add("</g>");
    }
    return { width, height };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as MapScene;
    if (tongue.lang === "ru") return describeRu(s, tongue);
    const byId = new Map(s.places.map((p) => [p.id, p]));
    const name = (id: string) => nameOf(byId.get(id)!);
    const places = s.places
      .map((p) => {
        const look = p.look ?? "circle";
        if (look === "dot" || look === "circle") return nameOf(p);
        return `${nameOf(p)} (${wordOf(look)})`;
      })
      .join(", ");
    const way = s.sea ? "sea route" : "road";
    const roads = s.roads
      .map((r) => {
        const what = r.arrow
          ? `from ${name(r.from)} to ${name(r.to)}, one way only`
          : `between ${name(r.from)} and ${name(r.to)}`;
        return `${what}${r.label ? ` (${r.label})` : ""}`;
      })
      .join("; ");
    const route = s.route ? ` The highlighted way goes ${s.route.map(name).join(" – ")}.` : "";
    return `A ${s.sea ? "sea " : ""}map with ${s.places.length} places: ${places}. ${s.roads.length} ${way}${s.roads.length === 1 ? "" : "s"}: ${roads}.${route}`;
  },
};
