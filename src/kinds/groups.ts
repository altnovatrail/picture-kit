import { SceneError } from "../error.ts";
import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, nameOf, narrowWide, type Tongue } from "../lang.ts";
import { Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { adjective, agree, described, listRu, type Noun, noun, ordinalRu, plural } from "../ru.ts";
import { colors, faint, ink, outline, soft } from "../style.ts";
import { type P, poly } from "../svg.ts";
import { checkThing, count, drawThing, roomyWidth, type Thing, wordOf } from "../things.ts";
import { article, capital, listOf } from "../words.ts";
import { mix } from "./cubes.ts";

/**
 * Groups: things in groups, each group in a holder the picture draws itself —
 * a tree, a bush, a plate, a basket, a box, a pond, a jar — or in none. The
 * holder has places, and the picture puts each thing in a place of its own,
 * so a group shows exactly as many things as the scene says. A group with no
 * holder or in a box may stand in rows: an array of equal rows, as "3 rows of 4".
 * A fence hides what stands behind it and shows a "?" on it: its items are
 * none, so that neither the picture nor its words tell what or how many it
 * hides, and the statement says it.
 *
 * A group with no holder may hold a thing in packs: a count of 10 to 99 drawn as full packs of ten,
 * each a box of ten in two rows of five, and the loose ones beside them, so that a group holds up
 * to 99 things while it draws at most 24 loose.
 *
 * A group holds 1 to 4 items and a scene 1 to 6 groups, but for empty holders, for things to be put
 * into: a box, a jar, a basket, a tree or a plate whose items are []. The empty holders of a scene
 * are of one sort, with no rows, each with a label of at most 8 characters or none with one, and no
 * fence stands beside them. Two to 12 of them, with at most one group of things before the first or
 * after the last of them, stand up to four on a line, on a narrow sheet too — fewer where their
 * labels, in the language of the picture, need the room —, and that group on a line of its own over
 * or under them, as it comes before or after them; the words count them, "5 empty boxes". One empty
 * holder beside groups of things, or several among two groups or more, stand in their places in the
 * scene like any other group, at most 6 in all, and each is said in its turn, "an empty box".
 */
export const holders = [
  "none",
  "tree",
  "bush",
  "plate",
  "basket",
  "box",
  "pond",
  "jar",
  "fence",
] as const;
export type Holder = (typeof holders)[number];
export type Group = {
  holder?: Holder;
  items: { thing: Thing; count: number; packs?: boolean }[];
  label?: string;
  rows?: number;
};
export type GroupsScene = { kind: "groups"; groups: Group[] };

/** The holders that may stand empty, the fewest and the most of them in a scene, and on a line. */
export const emptyHolders = ["box", "jar", "basket", "tree", "plate"] as const;
type EmptyHolder = (typeof emptyHolders)[number];
const fewestEmpty = 2;
export const mostEmpty = 12;
const emptyOnLine = 4;
/** The longest label of an empty holder: four in a line stand close on a narrow sheet. */
const emptyLabel = 8;
/** The size of a label, and the least room between the labels of two empty holders in a line. */
const labelSize = 18;
/** The labels on a phone's sheet are larger, where they have the room: the groups on a line make a picture wide. */
const sizeFor = (tongue: Tongue) => (tongue.phone ? 24 : labelSize);
const labelGap = 6;
/** How many things an empty holder is drawn to have room for where none beside it holds more. */
const emptyRoom = 2;

/** isEmpty tells whether a group of a checked scene is a holder with nothing in it, which a fence is not. */
export const isEmpty = (g: Group): boolean => g.holder !== "fence" && g.items.length === 0;

/**
 * isMixed tells a scene whose empty holders stand among the other groups, each in its turn, from one
 * whose empty holders stand apart, in lines of their own over or under one group of things.
 */
function isMixed(empty: readonly number[], others: readonly number[]): boolean {
  if (others.length === 0) return false;
  if (empty.length < 2 || others.length > 1) return true;
  return others[0]! > empty[0]! && others[0]! < empty.at(-1)!;
}

/** standsApart tells whether the empty holders of a checked scene stand in lines of their own. */
function standsApart(list_: readonly Group[]): boolean {
  const at = list_.flatMap((g, i) => (isEmpty(g) ? [i] : []));
  const others = list_.flatMap((g, i) => (isEmpty(g) ? [] : [i]));
  return at.length > 0 && !isMixed(at, others);
}

const most = 24;
/** The most groups of a scene whose empty holders do not stand apart. */
const mostGroups = 6;
/** The most things a group holds when some of them are in packs of ten. */
const mostPacked = 99;
const packOf = 10;
/** The holders whose things may stand in rows, and the most things a row holds. */
const rowHolders: readonly Holder[] = ["none", "box"];
const mostInRow = 8;

/** rowsIn lays k places out in rows that fit a shape, given its width at each height. */
function rowsIn(k: number, height: number, widthAt: (y: number) => number, size: number): P[] {
  for (let s = size; s >= 14; s -= 2) {
    const rows = Math.floor(height / s);
    const capacity: { y: number; fits: number }[] = [];
    for (let r = 0; r < rows; r++) {
      const y = (r + 0.5) * s + (height - rows * s) / 2;
      // A row is as wide as the shape at the narrower of its top and its bottom, so that every
      // thing in it lies whole inside.
      const narrowest = Math.min(widthAt(y - s / 2), widthAt(y + s / 2));
      capacity.push({ y, fits: Math.floor(narrowest / s) });
    }
    const total = capacity.reduce((sum, c) => sum + c.fits, 0);
    if (total < k) continue;
    // Use the fewest rows, taken from the middle out, that hold k.
    const order = capacity
      .map((_, i) => i)
      .sort((a, b) => Math.abs(a - (rows - 1) / 2) - Math.abs(b - (rows - 1) / 2));
    const used = new Set<number>();
    let room = 0;
    for (const i of order) {
      if (room >= k) break;
      used.add(i);
      room += capacity[i]!.fits;
    }
    const chosen = [...used].sort((a, b) => a - b);
    const per = chosen.map((i) => capacity[i]!.fits);
    // Spread k over the chosen rows as evenly as their room allows.
    const counts = per.map(() => 0);
    for (let left = k, i = 0; left > 0; i = (i + 1) % counts.length) {
      if (counts[i]! < per[i]!) {
        counts[i]!++;
        left--;
      }
    }
    const out: P[] = [];
    chosen.forEach((rowIndex, j) => {
      const y = capacity[rowIndex]!.y;
      const c = counts[j]!;
      for (let i = 0; i < c; i++) out.push({ x: (i - (c - 1) / 2) * s, y });
    });
    return out.map((p) => ({ ...p, s }) as P & { s: number });
  }
  throw new Error(`no room for ${k} things`);
}

/** packed tells whether a group holds a thing in packs of ten. */
const packed = (g: Group): boolean => g.items.some((item) => item.packs);

/** loose lists the things of a group drawn one by one: all of an item not in packs, and those left over from its packs. */
function loose(group: Group): Thing[] {
  return group.items.flatMap((item) =>
    Array.from({ length: item.packs ? item.count % packOf : item.count }, () => item.thing),
  );
}

/** The side of a thing in a pack, the room round the things of a pack, and the room between packs. */
const packCell = 20;
const packPad = 5;
const packGap = 8;
const packW = 5 * packCell + 2 * packPad;
const packH = 2 * packCell + 2 * packPad;

/**
 * drawPacked draws a group with no holder that holds a thing in packs: its packs, three to a line,
 * each a box of ten things in two rows of five, and its loose things in rows beside them.
 */
function drawPacked(pen: Pen, group: Group, seen: Seen): Box {
  const packs = group.items.flatMap((item) =>
    item.packs ? Array.from({ length: Math.floor(item.count / packOf) }, () => item.thing) : [],
  );
  const across = Math.min(3, packs.length);
  const packsW = across * (packW + packGap) - packGap;
  const packsH = Math.ceil(packs.length / across) * (packH + packGap) - packGap;
  packs.forEach((t, p) => {
    const x = 4 + (p % across) * (packW + packGap);
    const y = 4 + Math.floor(p / across) * (packH + packGap);
    pen.add('<g class="pack">');
    pen.el("rect", {
      x,
      y,
      width: packW,
      height: packH,
      rx: 6,
      fill: mix(colors.brown.fill, "#ffffff", 0.6),
      stroke: ink,
      "stroke-width": outline,
    });
    for (let i = 0; i < packOf; i++) {
      const cx = x + packPad + ((i % 5) + 0.5) * packCell;
      const cy = y + packPad + (Math.floor(i / 5) + 0.5) * packCell;
      drawThing(pen, t, cx, cy, packCell - 2);
      seen.things.push(square(cx, cy, packCell - 2));
    }
    pen.add("</g>");
  });
  const rest = loose(group);
  const s = 44;
  const cols = Math.min(5, Math.max(1, Math.ceil(Math.sqrt(rest.length * 1.6))));
  const left = 4 + packsW + 24;
  rest.forEach((t, i) => {
    const cx = left + ((i % cols) + 0.5) * s;
    const cy = 4 + (Math.floor(i / cols) + 0.5) * s;
    drawThing(pen, t, cx, cy, s - 4);
    seen.things.push(square(cx, cy, s - 4));
  });
  const restH = Math.ceil(rest.length / cols) * s;
  return {
    width: rest.length > 0 ? left + cols * s + 4 : packsW + 8,
    height: Math.max(packsH, restH) + 8,
  };
}

function expand(group: Group): Thing[] {
  return group.items.flatMap((item) => Array.from({ length: item.count }, () => item.thing));
}

type Box = { width: number; height: number };

/** A rectangle by its sides. */
export type Rect = { x0: number; y0: number; x1: number; y1: number };
/** Part of what a holder holds things in: an ellipse, or a circle, by its centre and radii; or a rectangle. */
export type Shape = { cx: number; cy: number; rx: number; ry: number } | Rect;
/**
 * What a group's drawing put where: the shapes whose union is the inside of its holder, none
 * for a group with no holder; the box of each thing; and the box of the whole group.
 */
export type Seen = { holds: Shape[]; things: Rect[]; box: Rect };

const square = (cx: number, cy: number, size: number): Rect => ({
  x0: cx - size / 2,
  y0: cy - size / 2,
  x1: cx + size / 2,
  y1: cy + size / 2,
});

/** The side of a cell of a box whose things stand in rows, and the width of the box's walls. */
const cell = 42;
const wall = 12;

/**
 * drawTray draws a box whose things stand in rows as a box seen from above, a cell for each
 * thing inside its walls, as sweets lie in a box of sweets: the rows from the top, each from the
 * left.
 */
function drawTray(pen: Pen, things: readonly Thing[], rows: number, seen: Seen): Box {
  const cols = things.length / rows;
  const x = 4;
  const y = 4;
  const w = cols * cell + 2 * wall;
  const h = rows * cell + 2 * wall;
  const color = colors.brown;
  pen.el("rect", {
    x,
    y,
    width: w,
    height: h,
    rx: 8,
    fill: color.fill,
    stroke: ink,
    "stroke-width": outline,
  });
  pen.el("rect", {
    x: x + wall,
    y: y + wall,
    width: cols * cell,
    height: rows * cell,
    fill: soft,
    stroke: color.dark,
    "stroke-width": 2,
  });
  let lines = "";
  for (let c = 1; c < cols; c++) lines += `M${x + wall + c * cell} ${y + wall}v${rows * cell}`;
  for (let r = 1; r < rows; r++) lines += `M${x + wall} ${y + wall + r * cell}h${cols * cell}`;
  if (lines) pen.el("path", { d: lines, stroke: faint, "stroke-width": 1.5, fill: "none" });
  seen.holds.push({
    x0: x + wall,
    y0: y + wall,
    x1: x + wall + cols * cell,
    y1: y + wall + rows * cell,
  });
  things.forEach((t, i) => {
    const cx = x + wall + ((i % cols) + 0.5) * cell;
    const cy = y + wall + (Math.floor(i / cols) + 0.5) * cell;
    drawThing(pen, t, cx, cy, cell - 8);
    seen.things.push(square(cx, cy, cell - 8));
  });
  return { width: w + 8, height: h + 8 };
}

/** The pickets of a fence, their width and height, and the size of the "?" on it. */
const pickets = 6;
const picketW = 30;
const picketH = 112;
const askSize = 64;

/**
 * drawFence draws a fence of pickets on two rails with a "?" on it, always the same size: it
 * hides what stands behind it, so nothing of its size tells how many.
 */
function drawFence(pen: Pen): Box {
  const color = colors.brown;
  const x0 = 4;
  const top = 4;
  const w = pickets * picketW;
  for (const y of [top + 34, top + picketH - 34])
    pen.el("rect", {
      x: x0 - 2,
      y,
      width: w + 4,
      height: 14,
      fill: color.dark,
      stroke: ink,
      "stroke-width": outline,
    });
  for (let i = 0; i < pickets; i++) {
    const x = x0 + i * picketW + 2;
    pen.el("path", {
      d: poly([
        { x, y: top + 14 },
        { x: x + (picketW - 4) / 2, y: top },
        { x: x + picketW - 4, y: top + 14 },
        { x: x + picketW - 4, y: top + picketH },
        { x, y: top + picketH },
      ]),
      fill: color.fill,
      stroke: ink,
      "stroke-width": outline,
      "stroke-linejoin": "round",
    });
  }
  drawThing(pen, { ask: true }, x0 + w / 2, top + picketH / 2 + 4, askSize);
  return { width: w + 8, height: picketH + 8 };
}

/**
 * drawGroup draws one holder with its things, its top left at 0, 0, and records in seen where
 * it put them. Every thing a holder holds is drawn whole inside it — in a box or a basket below
 * its rim —, and a holder made for more things grows rather than letting one out; a group with
 * no holder keeps apart, its things off every holder beside it.
 */
export function drawGroup(pen: Pen, group: Group, fit: number, seen: Seen = blank()): Box {
  if (group.holder === "fence") return drawFence(pen);
  if (packed(group)) return drawPacked(pen, group, seen);
  const things = expand(group);
  const k = things.length;
  const room = Math.max(k, fit);
  const holder = group.holder ?? "none";
  const thing = (t: Thing, cx: number, cy: number, size: number) => {
    drawThing(pen, t, cx, cy, size);
    seen.things.push(square(cx, cy, size));
  };
  const put = (places: P[], dx: number, dy: number) => {
    const s = (places[0] as P & { s?: number })?.s ?? 30;
    places.forEach((p, i) => {
      thing(things[i]!, dx + p.x, dy + p.y, s - 3);
    });
  };
  switch (holder) {
    case "tree":
    case "bush": {
      const R = Math.max(62, Math.sqrt(room) * 24);
      const cx = R + 14;
      const cy = R + 6;
      const leaf = colors.green;
      const lobes = [
        { x: cx - R * 0.55, y: cy + R * 0.25, r: R * 0.62 },
        { x: cx + R * 0.55, y: cy + R * 0.25, r: R * 0.62 },
        { x: cx, y: cy - R * 0.35, r: R * 0.7 },
      ];
      if (holder === "tree") {
        pen.el("path", {
          d: poly([
            { x: cx - 13, y: cy + R * 0.6 },
            { x: cx + 13, y: cy + R * 0.6 },
            { x: cx + 17, y: cy + R + 46 },
            { x: cx - 17, y: cy + R + 46 },
          ]),
          fill: colors.brown.fill,
          stroke: ink,
          "stroke-width": outline,
          "stroke-linejoin": "round",
        });
      }
      for (const l of lobes)
        pen.el("circle", {
          cx: l.x,
          cy: l.y,
          r: l.r,
          fill: leaf.fill,
          stroke: ink,
          "stroke-width": outline,
        });
      pen.el("circle", { cx, cy, r: R * 0.98, fill: leaf.fill });
      for (const l of lobes)
        pen.el("circle", { cx: l.x, cy: l.y, r: l.r - outline / 2, fill: leaf.fill });
      seen.holds.push(
        { cx, cy, rx: R * 0.98, ry: R * 0.98 },
        ...lobes.map((l) => ({ cx: l.x, cy: l.y, rx: l.r - outline, ry: l.r - outline })),
      );
      const places = rowsIn(
        k,
        R * 1.7,
        (y) => 2 * Math.sqrt(Math.max(0, (R * 0.92) ** 2 - (y - R * 0.85) ** 2)),
        40,
      );
      put(places, cx, cy - R * 0.85);
      const height = holder === "tree" ? cy + R + 48 : cy + R * 0.95;
      return { width: 2 * R + 28, height };
    }
    case "plate":
    case "pond": {
      const w = Math.max(150, Math.ceil(Math.sqrt(room * 2.2)) * 38 + 40);
      const h = w * 0.55;
      const cx = w / 2 + 6;
      const cy = h / 2 + 6;
      if (holder === "plate") {
        pen.el("ellipse", {
          cx,
          cy,
          rx: w / 2,
          ry: h / 2,
          fill: "#ffffff",
          stroke: ink,
          "stroke-width": outline,
        });
        pen.el("ellipse", {
          cx,
          cy,
          rx: w / 2 - 12,
          ry: h / 2 - 9,
          fill: "none",
          stroke: colors.blue.fill,
          "stroke-width": 3,
        });
      } else {
        pen.el("ellipse", {
          cx,
          cy,
          rx: w / 2,
          ry: h / 2,
          fill: "#9fd3f4",
          stroke: ink,
          "stroke-width": outline,
        });
        pen.el("path", {
          d: `M${cx - w * 0.3} ${cy - h * 0.1}q14 -8 28 0q14 8 28 0`,
          fill: "none",
          stroke: "#ffffff",
          "stroke-width": 2.5,
        });
      }
      seen.holds.push({ cx, cy, rx: w / 2 - outline, ry: h / 2 - outline });
      const places = rowsIn(
        k,
        h * 0.8,
        (y) => 2 * (w / 2 - 16) * Math.sqrt(Math.max(0, 1 - ((y - h * 0.4) / (h * 0.45)) ** 2)),
        38,
      );
      put(places, cx, cy - h * 0.4);
      return { width: w + 12, height: h + 12 };
    }
    case "basket":
    case "box":
    case "jar": {
      if (group.rows) return drawTray(pen, things, group.rows, seen);
      const s = 36;
      const cols = Math.min(5, Math.max(2, Math.ceil(Math.sqrt(room * 1.4))));
      const fitRows = Math.ceil(room / cols);
      const w = cols * s + (holder === "jar" ? 30 : 34);
      const cx = w / 2 + 17;
      const place = (i: number, base: number): P => {
        const row = Math.floor(i / cols);
        const inRow = Math.min(cols, k - row * cols);
        return { x: cx + ((i % cols) - (inRow - 1) / 2) * s, y: base - s / 2 - row * (s - 2) };
      };
      if (holder === "jar") {
        const top = 20;
        const bottom = top + fitRows * (s - 2) + 22;
        pen.el("rect", {
          x: cx - w / 2,
          y: top,
          width: w,
          height: bottom - top,
          rx: 18,
          fill: "#e7f4fd",
          stroke: ink,
          "stroke-width": outline,
        });
        seen.holds.push({
          x0: cx - w / 2 + outline,
          y0: top + outline,
          x1: cx + w / 2 - outline,
          y1: bottom - outline,
        });
        things.forEach((t, i) => {
          const p = place(i, bottom - 8);
          thing(t, p.x, p.y, s - 4);
        });
        pen.el("rect", {
          x: cx - w / 2 + 8,
          y: top - 12,
          width: w - 16,
          height: 16,
          rx: 5,
          fill: colors.red.fill,
          stroke: ink,
          "stroke-width": outline,
        });
        return { width: w + 34, height: bottom + 4 };
      }
      // The things lie inside, below the rim: the body is drawn round as many rows as the fullest
      // holder of the scene needs, and the inside shows lighter, as an opening, the things in it.
      const basket = holder === "basket";
      const rim = basket ? 58 : 24;
      const bottom = rim + 18 + fitRows * (s - 2);
      const taper = basket ? 8 : 0;
      const color = basket ? colors.orange : colors.brown;
      if (basket) {
        const arc = `M${cx - w * 0.4} ${rim}C${cx - w * 0.4} ${rim - 70} ${cx + w * 0.4} ${rim - 70} ${cx + w * 0.4} ${rim}`;
        pen.el("path", { d: arc, fill: "none", stroke: ink, "stroke-width": 7 });
        pen.el("path", { d: arc, fill: "none", stroke: color.fill, "stroke-width": 3.5 });
      } else {
        pen.el("path", {
          d: poly([
            { x: cx - w / 2, y: rim },
            { x: cx - w / 2 - 14, y: rim - 18 },
            { x: cx + w / 2 + 14, y: rim - 18 },
            { x: cx + w / 2, y: rim },
          ]),
          fill: color.dark,
          stroke: ink,
          "stroke-width": outline,
          "stroke-linejoin": "round",
        });
      }
      pen.el("path", {
        d: poly([
          { x: cx - w / 2, y: rim },
          { x: cx + w / 2, y: rim },
          { x: cx + w / 2 - taper, y: bottom },
          { x: cx - w / 2 + taper, y: bottom },
        ]),
        fill: color.fill,
        stroke: ink,
        "stroke-width": outline,
        "stroke-linejoin": "round",
      });
      if (basket) {
        for (let y = rim + 6; y < bottom - 3; y += 10)
          pen.el("path", {
            d: `M${cx - w / 2 + 4} ${y}H${cx + w / 2 - 4}`,
            stroke: color.dark,
            "stroke-width": 2,
          });
      }
      const inside = { x0: cx - w / 2 + 9, y0: rim + 4, x1: cx + w / 2 - 9, y1: bottom - 6 };
      pen.el("rect", {
        x: inside.x0,
        y: inside.y0,
        width: inside.x1 - inside.x0,
        height: inside.y1 - inside.y0,
        rx: 6,
        fill: mix(color.fill, "#ffffff", 0.6),
        stroke: color.dark,
        "stroke-width": 2,
      });
      seen.holds.push(inside);
      things.forEach((t, i) => {
        const p = place(i, bottom - 10);
        thing(t, p.x, p.y, s - 4);
      });
      return { width: w + 34, height: bottom + 4 };
    }
    case "none": {
      const s = 44;
      const cols = group.rows
        ? k / group.rows
        : Math.min(6, Math.max(1, Math.ceil(Math.sqrt(k * 1.6))));
      const rows = Math.ceil(k / cols);
      // Beside a holder, loose things stand off it, so that none reads as held.
      const pad = fit > 0 ? apart : 4;
      things.forEach((t, i) => {
        const row = Math.floor(i / cols);
        const inRow = Math.min(cols, k - row * cols);
        thing(
          t,
          (cols * s) / 2 + pad + ((i % cols) - (inRow - 1) / 2) * s,
          row * s + s / 2 + 4,
          s - 4,
        );
      });
      return { width: cols * s + 2 * pad, height: rows * s + 8 };
    }
  }
}

/** The room between two holders, and the widest a line of holders goes. */
const between = 18;
const widest = 640 - 2 * margin;
const leastScale = 0.8;

/** The room loose things keep on each side when a holder stands in the picture. */
const apart = 20;

const held = (g: Group) => (g.holder ?? "none") !== "none";
const hides = (g: Group) => g.holder === "fence";

/**
 * fitOf is how many things each holder makes room for: as many as the fullest holder of the
 * scene has, so that no holder looks bigger for holding more. A group with no holder is told
 * by a fit above 0 that a holder stands beside it.
 */
function fitOf(list_: readonly Group[], g: Group): number {
  const holding = list_
    .filter((o) => held(o) && !hides(o) && !o.rows)
    .map((o) => Math.max(isEmpty(o) ? emptyRoom : 0, expand(o).length));
  if (!held(g)) return list_.some((o) => held(o)) ? 1 : 0;
  return Math.max(expand(g).length, ...holding);
}

function blank(): Seen {
  return { holds: [], things: [], box: { x0: 0, y0: 0, x1: 0, y1: 0 } };
}

/**
 * linesOf splits the holders, by their widths, into the fewest lines that keep within the
 * picture's width, as even as can be — the upper lines hold one more than the lower when the
 * count does not divide —, the holders drawn smaller, down to a least scale, rather than on one
 * more line.
 */
function linesOf(widths: readonly number[]): { lines: number[][]; scale: number } {
  const k = widths.length;
  for (let count = 1; ; count++) {
    const lines: number[][] = [];
    for (let l = 0, at = 0; l < count; l++) {
      const take = Math.floor(k / count) + (l < k % count ? 1 : 0);
      lines.push(Array.from({ length: take }, (_, j) => at + j));
      at += take;
    }
    const scale = Math.min(
      1,
      ...lines.map(
        (line) =>
          (widest - between * (line.length - 1)) / line.reduce((sum, i) => sum + widths[i]!, 0),
      ),
    );
    if (scale >= leastScale || count === k) return { lines, scale: Math.min(1, scale) };
  }
}

/**
 * Lines are the groups of each line, by index, the scale each group is drawn at, and the width it
 * takes on its line, in whose middle it stands.
 */
type Lines = { lines: number[][]; scales: number[]; cells: number[] };

/** evenLines gives every group of a scene whose empty holders do not stand apart one scale, on the lines of linesOf. */
function evenLines(widths: readonly number[]): Lines {
  const { lines, scale } = linesOf(widths);
  return { lines, scales: widths.map(() => scale), cells: widths.map((w) => w * scale) };
}

/**
 * emptyLines puts empty holders up to four on a line, as many as leave their labels room, and the
 * group of things on a line of its own. It refuses a label too long for a line of its own.
 */
function emptyLines(list_: readonly Group[], widths: readonly number[], tongue: Tongue): Lines {
  const room = tongue.narrow ? narrowWide : widest;
  const things = list_.findIndex((g) => !isEmpty(g));
  const at = list_.flatMap((g, i) => (isEmpty(g) ? [i] : []));
  const labels = at.map((i) => {
    const { label } = list_[i]!;
    return label === undefined ? 0 : textWidth(tongue.own(label), sizeFor(tongue));
  });
  const long = labels.findIndex((w) => w > room);
  if (long >= 0)
    throw new SceneError([`groups[${at[long]}].label: is too long for its line in ${tongue.lang}`]);
  // What a label takes of its line: its neighbours stand off by between already.
  const least = Math.max(...labels) + labelGap - between;
  const fits = (n: number) => n * least + between * (n - 1) <= room;
  let count = Math.ceil(at.length / emptyOnLine);
  while (count < at.length && !fits(Math.ceil(at.length / count))) count++;
  const lines: number[][] = [];
  for (let l = 0, from = 0; l < count; l++) {
    const take = Math.floor(at.length / count) + (l < at.length % count ? 1 : 0);
    lines.push(at.slice(from, from + take));
    from += take;
  }
  const longest = lines[0]!.length;
  const width = longest * widths[at[0]!]!;
  let scale = Math.min(1, (room - between * (longest - 1)) / width);
  const cellsAt = (scales: number[]) =>
    widths.map((w, i) => (i === things ? w * scales[i]! : Math.max(w * scales[i]!, least)));
  if (things < 0) {
    const scales = widths.map(() => scale);
    return { lines, scales, cells: cellsAt(scales) };
  }
  let own = Math.min(1, room / widths[things]!);
  if (held(list_[things]!)) {
    scale = Math.min(scale, own);
    own = scale;
  }
  lines.splice(things === 0 ? 0 : lines.length, 0, [things]);
  const scales = widths.map((_, i) => (i === things ? own : scale));
  return { lines, scales, cells: cellsAt(scales) };
}

type Placed = Box & {
  sub: Pen;
  seen: Seen;
  label?: string | undefined;
  x: number;
  y: number;
  labelY: number;
  scale: number;
};

/**
 * layOut draws each group with a pen of its own and places it in the picture. Empty holders stand in
 * lines of their own, and the group of things beside them on its own line, at its own scale unless
 * it is a holder too, whose size then says nothing beside theirs.
 */
function layOut(
  list_: readonly Group[],
  pen: Pen,
): { groups: Placed[]; width: number; height: number } {
  const drawn = list_.map((g) => {
    const sub = pen.sub();
    const seen = blank();
    return {
      sub,
      seen,
      label: g.label,
      x: 0,
      y: 0,
      labelY: 0,
      scale: 1,
      ...drawGroup(sub, g, fitOf(list_, g), seen),
    };
  });
  const widths = drawn.map((d) => d.width);
  const { lines, scales, cells } = standsApart(list_)
    ? emptyLines(list_, widths, pen.tongue)
    : evenLines(widths);
  drawn.forEach((d, i) => {
    d.scale = scales[i]!;
  });
  const labelled = drawn.some((d) => d.label);
  const lineW = lines.map(
    (line) => line.reduce((sum, i) => sum + cells[i]!, 0) + between * (line.length - 1),
  );
  const width = Math.max(...lineW);
  let y = margin;
  lines.forEach((line, l) => {
    const height = Math.max(...line.map((i) => drawn[i]!.height * scales[i]!));
    let x = margin + (width - lineW[l]!) / 2;
    for (const i of line) {
      const d = drawn[i]!;
      d.x = x + (cells[i]! - d.width * d.scale) / 2;
      d.y = y + height - d.height * d.scale;
      d.labelY = y + height + 18;
      x += cells[i]! + between;
    }
    y += height + (labelled ? 34 : 0) + between;
  });
  return { groups: drawn, width: width + 2 * margin, height: y - between + margin };
}

/**
 * sizeIn is the size of the labels in a laid out picture: on a phone's sheet the largest at which
 * each keeps clear of the next one on its line and of the picture's edges.
 */
function sizeIn(laid: ReturnType<typeof layOut>, tongue: Tongue): number {
  if (!tongue.phone) return labelSize;
  const at = laid.groups.flatMap((d) =>
    d.label === undefined
      ? []
      : [
          {
            x: d.x + (d.width * d.scale) / 2,
            y: d.labelY,
            half: roomyWidth(tongue.own(d.label)) / 2,
          },
        ],
  );
  const fits = at.flatMap((l, i) => {
    const edge = (Math.min(l.x, laid.width - l.x) - labelGap) / l.half;
    const next = at[i + 1];
    return next === undefined || next.y !== l.y
      ? [edge]
      : [edge, (next.x - l.x - labelGap) / (l.half + next.half)];
  });
  return Math.max(labelSize, Math.min(sizeFor(tongue), ...fits));
}

/**
 * groupsLayout gives, for each group of a checked scene, where the picture puts its holder's
 * inside, its things and itself, in the picture's own pixels.
 */
export function groupsLayout(scene: GroupsScene): Seen[] {
  const { groups: placed } = layOut(scene.groups, new Pen());
  const at = (d: Placed) => {
    const { scale } = d;
    const r = (q: Rect): Rect => ({
      x0: d.x + q.x0 * scale,
      y0: d.y + q.y0 * scale,
      x1: d.x + q.x1 * scale,
      y1: d.y + q.y1 * scale,
    });
    return {
      holds: d.seen.holds.map(
        (h): Shape =>
          "cx" in h
            ? { cx: d.x + h.cx * scale, cy: d.y + h.cy * scale, rx: h.rx * scale, ry: h.ry * scale }
            : r(h),
      ),
      things: d.seen.things.map((t) => r(t)),
      box: r({ x0: 0, y0: 0, x1: d.width, y1: d.height }),
    };
  };
  return placed.map((d) => at(d));
}

/** The holders in Russian: the word, and where a thing is in it — "в корзинке", "на тарелке". */
const holdersRu: Record<Holder, { word: string; in: string }> = {
  none: { word: "группа", in: "" },
  tree: { word: "дерево", in: "на дереве" },
  bush: { word: "куст", in: "на кусте" },
  plate: { word: "тарелка", in: "на тарелке" },
  basket: { word: "корзинка", in: "в корзинке" },
  box: { word: "коробка", in: "в коробке" },
  pond: { word: "пруд", in: "в пруду" },
  jar: { word: "банка", in: "в банке" },
  fence: { word: "забор", in: "" },
};

const capitalRu = (words: string): string => `${words[0]!.toUpperCase()}${words.slice(1)}`;

/** packsRu says a thing in packs: «4 упаковки по 10 карандашей и 7 карандашей отдельно». */
function packsRu(thing: Thing, k: number): string {
  const p = Math.floor(k / packOf);
  const packs = `${p} ${plural(p, "упаковка", "упаковки", "упаковок")} по ${count(thing, packOf, "ru")}`;
  return k % packOf === 0 ? packs : `${packs} и ${count(thing, k % packOf, "ru")} отдельно`;
}

/** packsEn says a thing in packs: "4 packs of ten crayons and 7 loose crayons". */
function packsEn(thing: Thing, k: number): string {
  const p = Math.floor(k / packOf);
  const packs = `${p} ${p === 1 ? "pack" : "packs"} of ten ${wordOf(thing, packOf)}`;
  return k % packOf === 0 ? packs : `${packs} and ${k % packOf} loose ${wordOf(thing, k % packOf)}`;
}

/** The words of empty holders: in English, one of them; in Russian, with their forms after a number. */
const emptyWords: Record<EmptyHolder, { pl: string; ru: Noun }> = {
  box: { pl: "boxes", ru: noun("f", "коробка", "коробки", "коробок", "коробки") },
  jar: { pl: "jars", ru: noun("f", "банка", "банки", "банок", "банки") },
  basket: { pl: "baskets", ru: noun("f", "корзинка", "корзинки", "корзинок", "корзинки") },
  tree: { pl: "trees", ru: noun("n", "дерево", "дерева", "деревьев", "деревья") },
  plate: { pl: "plates", ru: noun("f", "тарелка", "тарелки", "тарелок", "тарелки") },
};

/**
 * sayEmpty says a scene of empty holders: how many they are, with their labels, and the group of
 * things over or under them in the words say gives it.
 */
function sayEmpty(list_: readonly Group[], tongue: Tongue, say: (g: Group) => string): string {
  const empty = list_.filter(isEmpty);
  const words = emptyWords[empty[0]!.holder as EmptyHolder];
  const labels = empty.flatMap((g) => (g.label === undefined ? [] : [tongue.own(g.label)]));
  const ru = tongue.lang === "ru";
  const many = ru
    ? described(adjective("пустой"), words.ru, empty.length)
    : `${empty.length} empty ${words.pl}`;
  const named = labels.length === 0 ? many : `${many}, ${ru ? listRu(labels) : listOf(labels)}`;
  const things = list_.findIndex((g) => !isEmpty(g));
  if (things < 0) return `${named}.`;
  const other = say(list_[things]!);
  if (things > 0) return `${named}; ${ru ? "ниже" : "under them,"} ${other}.`;
  return ru ? `${capitalRu(other)}; ниже ${named}.` : `${capital(other)}; under it, ${named}.`;
}

/**
 * describeRu says the groups in Russian. A group labelled with a name or a word keeps the label in
 * the nominative before what it holds — «Том: 3 яблока в корзинке», «Сад: 5 яблок на дереве» —;
 * a group labelled with a letter or a number is named by its holder — «Корзинка A: 3 яблока». In a
 * list of groups a dash takes the colon's place: «корзинка A — 3 яблока; корзинка B — 2 груши».
 */
function describeRu(list_: readonly Group[], tongue: Tongue): string {
  const one = (g: Group, alone: boolean) => {
    const sep = alone ? ":" : " —";
    const holder = holdersRu[g.holder ?? "none"];
    const label = g.label === undefined ? undefined : tongue.own(g.label);
    const named =
      g.label !== undefined && (nameOf(g.label) !== undefined || /\p{L}{2}/u.test(label!));
    const head = named ? label! : label === undefined ? holder.word : `${holder.word} ${label}`;
    if (hides(g))
      return `${head}${named ? `${sep} забор` : ""} со знаком вопроса, ${alone ? "он" : "который"} прячет то, что стоит за ним`;
    if (isEmpty(g)) {
      const bare = `${agree(adjective("пустой"), emptyWords[g.holder as EmptyHolder].ru)} ${holder.word}`;
      if (named) return `${head}${sep} ${bare}`;
      return label === undefined ? bare : `${bare} ${label}`;
    }
    const things = listRu(
      g.items.map((item) =>
        item.packs ? packsRu(item.thing, item.count) : count(item.thing, item.count, "ru"),
      ),
    );
    const k = g.items.reduce((sum, item) => sum + item.count, 0);
    const order = g.items.length > 1;
    const rows = g.rows
      ? g.rows === 1
        ? ` в один ряд по ${k}${order ? ", в таком порядке слева направо" : ""}`
        : ` в ${g.rows} ${plural(g.rows, "ряд", "ряда", "рядов")} по ${k / g.rows}${order ? ", в таком порядке по рядам сверху вниз, каждый ряд слева направо" : ""}`
      : "";
    return `${head}${sep} ${things}${named && holder.in ? ` ${holder.in}` : ""}${rows}`;
  };
  if (standsApart(list_)) return sayEmpty(list_, tongue, (g) => one(g, false));
  if (list_.length === 1) return `${capitalRu(one(list_[0]!, true))}.`;
  const { lines } = linesOf(list_.map((g) => drawGroup(new Pen(), g, fitOf(list_, g)).width));
  const say = (line: number[]) => line.map((i) => one(list_[i]!, false)).join("; ");
  const k = list_.length;
  const groupsRu = `${k} ${plural(k, "группа", "группы", "групп")}`;
  if (lines.length === 1) return `${groupsRu} слева направо: ${say(lines[0]!)}.`;
  return [
    `${groupsRu} в ${lines.length} ${plural(lines.length, "строку", "строки", "строк")}, одна под другой.`,
    ...lines.map(
      (line, l) =>
        `${capitalRu(ordinalRu(l + 1, "f"))} строка сверху, слева направо: ${say(line)}.`,
    ),
  ].join(" ");
}

/** emptyIn tells whether a group of a scene as it came is a holder that stands empty. */
const emptyIn = (g: unknown): boolean =>
  isObj(g) &&
  Array.isArray(g.items) &&
  g.items.length === 0 &&
  (emptyHolders as readonly unknown[]).includes(g.holder);

/** checkEmpty reads the groups of a scene with an empty holder together: how many, of what, in what order. */
function checkEmpty(list_: readonly unknown[], problems: Problems): void {
  const at = list_.flatMap((g, i) => (emptyIn(g) ? [i] : []));
  const others = list_.flatMap((g, i) => (emptyIn(g) ? [] : [i]));
  const mixed = isMixed(at, others);
  if (mixed) {
    if (list_.length > mostGroups)
      problems.push(
        `groups: must hold at most ${mostGroups}, empty holders too, where they stand among groups of things`,
      );
  } else if (at.length < fewestEmpty || at.length > mostEmpty)
    problems.push(
      `groups: a scene holds ${fewestEmpty} to ${mostEmpty} empty holders, or fewer beside groups of things, and it has ${at.length}`,
    );
  const empty = at.map((i) => list_[i] as Obj);
  at.forEach((i, k) => {
    if (empty[k]!.holder !== empty[0]!.holder)
      problems.push(
        `groups[${i}].holder: empty holders are of one sort, and groups[${at[0]}] is ${article(String(empty[0]!.holder))}`,
      );
    if (empty[k]!.rows !== undefined)
      problems.push(`groups[${i}].rows: an empty holder has no rows`);
  });
  const bare = empty.findIndex((g) => g.label === undefined);
  if (bare >= 0 && empty.some((g) => g.label !== undefined))
    problems.push(`groups[${at[bare]}].label: give each empty holder a label, or none`);
  for (const i of others)
    if (isObj(list_[i]) && list_[i].holder === "fence")
      problems.push(`groups[${i}].holder: no fence stands beside empty holders`);
}

export const groups: Kind = {
  kind: "groups",
  members: ["kind", "groups"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const all = Array.isArray(scene.groups) ? scene.groups : [];
    const some = all.some(emptyIn);
    if (some) checkEmpty(all, problems);
    list(scene.groups, "groups", problems, 1, some ? undefined : mostGroups).forEach((g, i) => {
      const path = `groups[${i}]`;
      if (!isObj(g)) {
        problems.push(`${path}: must be a group`);
        return;
      }
      only(g, ["holder", "items", "label", "rows"], path, problems);
      if (g.holder !== undefined) oneOf(g.holder, holders, `${path}.holder`, problems);
      let total = 0;
      if (g.holder === "fence") {
        if (!Array.isArray(g.items) || g.items.length > 0)
          problems.push(
            `${path}.items: a fence hides what stands behind it and shows none of it; write "items": []`,
          );
        if (g.rows !== undefined) problems.push(`${path}.rows: a fence shows no rows`);
      } else if (!emptyIn(g))
        list(g.items, `${path}.items`, problems, 1, 4).forEach((item, j) => {
          if (!isObj(item)) {
            problems.push(`${path}.items[${j}]: must be a thing and a count`);
            return;
          }
          only(item, ["thing", "count", "packs"], `${path}.items[${j}]`, problems);
          checkThing(item.thing, `${path}.items[${j}].thing`, problems);
          if (item.packs !== undefined && item.packs !== true)
            problems.push(`${path}.items[${j}].packs: must be true, or left out`);
          total += item.packs
            ? int(item.count, `${path}.items[${j}].count`, problems, packOf, mostPacked)
            : int(item.count, `${path}.items[${j}].count`, problems, 1, most);
        });
      const inPacks =
        isObj(g) && Array.isArray(g.items) && g.items.some((x) => isObj(x) && x.packs);
      if (inPacks) {
        if ((g.holder ?? "none") !== "none")
          problems.push(`${path}.holder: things in packs stand with no holder`);
        if (g.rows !== undefined) problems.push(`${path}.rows: things in packs stand in no rows`);
        if (total > mostPacked)
          problems.push(`${path}.items: at most ${mostPacked} things in a group with packs`);
        else if (loose(g as unknown as Group).length > most)
          problems.push(`${path}.items: at most ${most} loose things in a group`);
      } else if (total > most) problems.push(`${path}.items: at most ${most} things in a group`);
      if (g.label !== undefined)
        text(g.label, `${path}.label`, problems, emptyIn(g) ? emptyLabel : 10);
      if (g.rows !== undefined && g.holder !== "fence" && !emptyIn(g)) {
        const before = problems.length;
        const rows = int(g.rows, `${path}.rows`, problems, 1, 6);
        const holder = g.holder ?? "none";
        if (holders.includes(holder as Holder) && !rowHolders.includes(holder as Holder))
          problems.push(
            `${path}.rows: things stand in rows with no holder or in a box, not in ${article(String(holder))}`,
          );
        if (problems.length === before && total > 0) {
          if (total % rows !== 0)
            problems.push(`${path}.rows: ${total} things do not make ${rows} equal rows`);
          else if (total / rows > mostInRow)
            problems.push(`${path}.rows: at most ${mostInRow} things in a row; use more rows`);
        }
      }
    });
  },
  draw(scene: Obj, pen: Pen) {
    const laid = layOut((scene as unknown as GroupsScene).groups, pen);
    const size = sizeIn(laid, pen.tongue);
    for (const d of laid.groups) {
      pen.place(d.sub, d.x, d.y, d.scale);
      if (d.label)
        pen.text(d.x + (d.width * d.scale) / 2, d.labelY, pen.tongue.own(d.label), { size });
    }
    return { width: laid.width, height: laid.height };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const list_ = (scene as unknown as GroupsScene).groups;
    if (tongue.lang === "ru") return describeRu(list_, tongue);
    const one = (g: Group, alone: boolean) => {
      if (hides(g)) {
        const fence = g.label ? `fence ${g.label}` : "a fence";
        return alone
          ? `${capital(fence)} with a question mark on it; it hides what stands behind it.`
          : `${fence} with a question mark on it, which hides what stands behind it`;
      }
      if (isEmpty(g)) return g.label ? `empty ${g.holder} ${g.label}` : `an empty ${g.holder}`;
      const things = listOf(
        g.items.map((item) =>
          item.packs ? packsEn(item.thing, item.count) : count(item.thing, item.count),
        ),
      );
      const k = g.items.reduce((sum, item) => sum + item.count, 0);
      const what = g.rows
        ? `${things}, in ${g.rows === 1 ? "a row" : `${g.rows} rows`} of ${k / g.rows}${g.items.length > 1 ? ", in that order row by row from the top, each row from the left" : ""}`
        : things;
      const holder = g.holder && g.holder !== "none" ? g.holder : "group";
      if (alone)
        return `${g.label ? `${capital(holder)} ${g.label}` : capital(article(holder))}: ${what}.`;
      return `${g.label ? `${holder} ${g.label}` : article(holder)} with ${what}`;
    };
    if (standsApart(list_)) return sayEmpty(list_, tongue, (g) => one(g, false));
    if (list_.length === 1) return one(list_[0]!, true);
    const { lines } = linesOf(list_.map((g) => drawGroup(new Pen(), g, fitOf(list_, g)).width));
    const say = (line: number[]) => line.map((i) => one(list_[i]!, false)).join("; ");
    if (lines.length === 1) return `${list_.length} groups, from left to right: ${say(lines[0]!)}.`;
    return [
      `${list_.length} groups in ${lines.length} lines, one under another.`,
      ...lines.map((line, l) => `Line ${l + 1} from the top, from left to right: ${say(line)}.`),
    ].join(" ");
  },
};
