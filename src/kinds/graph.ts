import { SceneError } from "../error.ts";
import type { Kind } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import type { Pen } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { colorsRu, counted, listRu, type Noun, noun } from "../ru.ts";
import { colors, ink, isColor, outline, textOn } from "../style.ts";
import { n, type P, poly } from "../svg.ts";
import { checkThing, drawThing, wordOf } from "../things.ts";
import { article, capital, listOf } from "../words.ts";
import {
  type Curve,
  type EdgeStyle,
  edgeStyles,
  type GraphEdge,
  type GraphNode,
  inside,
  type Layout,
  layout,
  nameOf,
  pairOf,
  part,
  phoneRooms,
  type Room,
  radiusOf,
  sideOf,
  tangent,
  thingSize,
  wideRoom,
} from "./graph-parts.ts";
import type { Box } from "./plane-parts.ts";

/**
 * Graph: points and the lines between them, at free places — towns and
 * roads, islands and bridges, friends and who knows whom. A node is a dot, a
 * circle with its name inside, of a colour of the palette, or a thing with
 * its name beside it; it stands at a place [x, y], x to the right and y down,
 * in units the picture scales to fit. An edge joins two nodes, straight or
 * bent to one side so that two or three edges can join one pair; it may
 * carry a label (a length, a cost, "?"), go one way only with an arrow, be
 * a bridge or a dashed line, and have a colour. A set of edges may be
 * highlighted, and the nodes may stand on water.
 * Every node and edge of the scene is drawn once, whole; no edge runs
 * through a node it does not join, and no name or label covers another or
 * a node. `labels: false` leaves out the names beside dots and things, so that
 * no room is asked for them, for a figure whose points a task does not name; a
 * circle keeps the name inside it, and the words name every node as ever.
 */
export type { GraphEdge, GraphNode, Look } from "./graph-parts.ts";
export type GraphScene = {
  kind: "graph";
  nodes: GraphNode[];
  edges?: GraphEdge[];
  highlight?: number[];
  water?: boolean;
  labels?: boolean;
};

/** nodeNames are the names the nodes show, in the order of the scene. */
export function nodeNames(scene: GraphScene): string[] {
  return scene.nodes.map((nd) => nameOf(nd));
}

const mostNodes = 16;
const mostEdges = 32;
const reach = 20;
const mostBend = 2;
const ask = "?";
/** The most characters of a name inside a circle. */
const mostInside = 3;

/** isPlace tells whether a value is a place [x, y], each from 0 to 20 in steps of a half. */
function checkAt(value: unknown, path: string, problems: Problems): void {
  if (!Array.isArray(value) || value.length !== 2) {
    problems.push(`${path}: must be a place [x, y], as [3, 2]`);
    return;
  }
  value.forEach((v, k) => {
    if (typeof v !== "number" || !Number.isInteger(v * 2) || v < 0 || v > reach)
      problems.push(`${path}[${k}]: must be a number from 0 to ${reach}, in steps of a half`);
  });
}

function checkNodes(scene: Obj, problems: Problems): Map<string, GraphNode> {
  const ids = new Map<string, GraphNode>();
  const names = new Set<string>();
  list(scene.nodes, "nodes", problems, 2, mostNodes).forEach((p, i) => {
    const path = `nodes[${i}]`;
    if (!isObj(p)) {
      problems.push(`${path}: must be a node, as {"id": "A", "at": [0, 0]}`);
      return;
    }
    only(p, ["id", "at", "look", "label", "color"], path, problems, "a node");
    const before = problems.length;
    const id = text(p.id, `${path}.id`, problems, 3);
    if (id && ids.has(id)) problems.push(`${path}.id: "${id}" names another node too`);
    checkAt(p.at, `${path}.at`, problems);
    if (p.look !== undefined && p.look !== "dot" && p.look !== "circle")
      checkThing(p.look, `${path}.look`, problems);
    const circle = p.look === undefined || p.look === "circle";
    if (p.label !== undefined) text(p.label, `${path}.label`, problems, circle ? mostInside : 10);
    if (p.color !== undefined) {
      if (!circle) problems.push(`${path}.color: only a circle has a colour`);
      else if (!isColor(p.color)) problems.push(`${path}.color: must be a colour`);
    }
    if (problems.length > before) return;
    const node = p as unknown as GraphNode;
    const name = nameOf(node);
    if (names.has(name)) problems.push(`${path}: the name ${name} shows on another node too`);
    names.add(name);
    ids.set(id, node);
  });
  return ids;
}

function checkEdges(scene: Obj, ids: Map<string, GraphNode>, problems: Problems): void {
  if (scene.edges === undefined) return;
  const seen = new Map<string, number>();
  const sides = new Map<string, number>();
  list(scene.edges, "edges", problems, 1, mostEdges).forEach((e, i) => {
    const path = `edges[${i}]`;
    if (!isObj(e)) {
      problems.push(`${path}: must be an edge, as {"from": "A", "to": "B"}`);
      return;
    }
    only(e, ["from", "to", "label", "arrow", "bend", "style", "color"], path, problems, "an edge");
    const before = problems.length;
    for (const end of ["from", "to"] as const)
      if (typeof e[end] !== "string" || !ids.has(e[end]))
        problems.push(`${path}.${end}: must name a node by its id: ${[...ids.keys()].join(", ")}`);
    if (problems.length === before && e.from === e.to)
      problems.push(`${path}.to: an edge joins two different nodes`);
    if (e.label !== undefined) text(e.label, `${path}.label`, problems, 5);
    if (e.arrow !== undefined && typeof e.arrow !== "boolean")
      problems.push(`${path}.arrow: must be true or false`);
    if (e.bend !== undefined) int(e.bend, `${path}.bend`, problems, -mostBend, mostBend);
    if (e.style !== undefined) oneOf(e.style, edgeStyles, `${path}.style`, problems);
    if (e.color !== undefined && !isColor(e.color))
      problems.push(`${path}.color: must be a colour`);
    if (problems.length > before) return;
    const edge = e as unknown as GraphEdge;
    const pair = pairOf(edge);
    const count = (seen.get(pair) ?? 0) + 1;
    seen.set(pair, count);
    if (count > 3) problems.push(`${path}: at most three edges join one pair of nodes`);
    const side = `${pair}\u0000${sideOf(edge)}`;
    const other = sides.get(side);
    if (other !== undefined)
      problems.push(
        `${path}.bend: lies on edges[${other}], which joins the same nodes; bend one of them to another side`,
      );
    else sides.set(side, i);
  });
}

function checkHighlight(scene: Obj, problems: Problems): void {
  if (scene.highlight === undefined) return;
  const edges = Array.isArray(scene.edges) ? scene.edges.length : 0;
  const seen = new Set<number>();
  list(scene.highlight, "highlight", problems, 1, mostEdges).forEach((v, i) => {
    const path = `highlight[${i}]`;
    if (edges === 0) {
      problems.push(`${path}: there are no edges to highlight`);
      return;
    }
    const k = int(v, path, problems, 0, edges - 1);
    if (seen.has(k)) problems.push(`${path}: edges[${k}] is highlighted twice`);
    seen.add(k);
  });
}

// --- the drawing ------------------------------------------------------------------------------

function edgePath(cv: Curve): string {
  const { a, c, b } = part(cv);
  return `M${n(a.x)} ${n(a.y)}Q${n(c.x)} ${n(c.y)} ${n(b.x)} ${n(b.y)}`;
}

function strokeOf(e: GraphEdge, water: boolean): string {
  if (e.color !== undefined) return colors[e.color].fill;
  return water ? colors.blue.dark : ink;
}

function drawEdge(pen: Pen, e: GraphEdge, cv: Curve, water: boolean): void {
  const d = edgePath(cv);
  const style: EdgeStyle = e.style ?? "line";
  pen.add('<g class="edge">');
  if (style === "bridge") {
    // A bridge: a deck of planks between two rails.
    pen.el("path", { d, fill: "none", stroke: ink, "stroke-width": 13, "stroke-linecap": "butt" });
    pen.el("path", {
      d,
      fill: "none",
      stroke: e.color === undefined ? colors.brown.fill : colors[e.color].fill,
      "stroke-width": 8,
      "stroke-linecap": "butt",
    });
    pen.el("path", {
      d,
      fill: "none",
      stroke: e.color === undefined ? colors.brown.dark : colors[e.color].dark,
      "stroke-width": 8,
      "stroke-dasharray": "2 5",
      "stroke-linecap": "butt",
    });
  } else
    pen.el("path", {
      d,
      fill: "none",
      stroke: strokeOf(e, water),
      "stroke-width": e.color === undefined ? 3 : 4,
      "stroke-linecap": "round",
      "stroke-dasharray": style === "dashed" ? "9 7" : undefined,
    });
  if (e.arrow) {
    const tip = part(cv).b;
    const t = tangent(cv.a, cv.c, cv.b, cv.t1);
    const size = 14;
    const back = { x: tip.x - t.x * size, y: tip.y - t.y * size };
    const fill = style === "bridge" ? ink : strokeOf(e, water);
    pen.el("path", {
      d: poly([
        tip,
        { x: back.x - t.y * size * 0.55, y: back.y + t.x * size * 0.55 },
        { x: back.x + t.y * size * 0.55, y: back.y - t.x * size * 0.55 },
      ]),
      fill,
      stroke: fill,
      "stroke-width": 1.5,
      "stroke-linejoin": "round",
      class: "arrow",
    });
  }
  pen.add("</g>");
}

/** tag writes a label on a white ground; "?" stands in a dashed box. */
function tag(pen: Pen, box: Box, label: string, cls: string, size: number): void {
  const asked = label === ask;
  pen.el("rect", {
    x: box.x0,
    y: box.y0,
    width: box.x1 - box.x0,
    height: box.y1 - box.y0,
    rx: 7,
    fill: "#ffffff",
    stroke: ink,
    "stroke-width": asked ? 2 : 1.4,
    "stroke-dasharray": asked ? "4 3" : undefined,
    class: cls,
  });
  pen.text((box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2, label, { size });
}

function drawNode(pen: Pen, nd: GraphNode, at: P, name: Box | undefined, size: number): void {
  const look = nd.look ?? "circle";
  pen.add('<g class="node">');
  if (look === "dot") pen.el("circle", { cx: at.x, cy: at.y, r: radiusOf(nd), fill: ink });
  else if (look === "circle") {
    const color = nd.color ?? "white";
    pen.el("circle", {
      cx: at.x,
      cy: at.y,
      r: radiusOf(nd),
      fill: colors[color].fill,
      stroke: ink,
      "stroke-width": outline,
    });
    const shown = nameOf(nd);
    pen.text(at.x, at.y, shown, {
      size: shown.length > 2 ? size - 2 : 18,
      fill: textOn(color),
    });
  } else drawThing(pen, look, at.x, at.y, thingSize);
  pen.add("</g>");
  if (name) {
    const label = nameOf(nd);
    if (label === ask) tag(pen, name, label, "name", size);
    else {
      pen.el("rect", {
        x: name.x0,
        y: name.y0,
        width: name.x1 - name.x0,
        height: name.y1 - name.y0,
        rx: 6,
        fill: "#ffffff",
        "fill-opacity": 0.85,
        class: "name",
      });
      pen.text((name.x0 + name.x1) / 2, (name.y0 + name.y1) / 2, label, { size });
    }
  }
}

// --- the words --------------------------------------------------------------------------------

const nouns: Record<EdgeStyle, [string, string]> = {
  line: ["line", "lines"],
  bridge: ["bridge", "bridges"],
  dashed: ["dashed line", "dashed lines"],
};

function sayNode(nd: GraphNode): string {
  const look = nd.look ?? "circle";
  const name = nameOf(nd) === ask ? "a question mark" : nameOf(nd);
  if (look === "dot") return name;
  if (look === "circle")
    return nd.color === undefined || nd.color === "white"
      ? name
      : `${name} (${colors[nd.color].word})`;
  return `${article(wordOf(look))} ${nameOf(nd) === ask ? "with a question mark" : name}`;
}

/** sayEdges words the edges, in the order of the scene. */
function sayEdges(s: GraphScene, name: (id: string) => string): string {
  const edges = s.edges ?? [];
  const styles = new Set(edges.map((e) => e.style ?? "line"));
  const one = styles.size === 1 ? ([...styles][0] as EdgeStyle) : undefined;
  const said = edges.map((e) => {
    const lead = [
      e.color === undefined ? "" : colors[e.color].word,
      one === undefined ? nouns[e.style ?? "line"][0] : "",
    ]
      .filter((w) => w !== "")
      .join(" ");
    const what = e.arrow
      ? `from ${name(e.from)} to ${name(e.to)}, one way`
      : `between ${name(e.from)} and ${name(e.to)}`;
    const mark =
      e.label === undefined ? "" : `, marked ${e.label === ask ? "with a question mark" : e.label}`;
    return `${lead === "" ? "" : `${article(lead)} `}${what}${mark}`;
  });
  const head =
    one === undefined
      ? `${edges.length} ${edges.length === 1 ? "edge" : "edges"}`
      : `${edges.length} ${nouns[one][edges.length === 1 ? 0 : 1]}`;
  return `${head}: ${said.join("; ")}.`;
}

const pointRu = noun("f", "точка", "точки", "точек", "точки");
const placeRu = noun("n", "место", "места", "мест", "места");
const linkRu = noun("n", "соединение", "соединения", "соединений", "соединения");
const nounsRu: Record<EdgeStyle, Noun> = {
  line: noun("f", "линия", "линии", "линий", "линии"),
  bridge: noun("m", "мост", "моста", "мостов", "мосты"),
  dashed: noun("f", "пунктирная линия", "пунктирные линии", "пунктирных линий", "пунктирные линии"),
};

function sayNodeRu(nd: GraphNode): string {
  const look = nd.look ?? "circle";
  const asked = nameOf(nd) === ask;
  const name = asked ? "знак вопроса" : nameOf(nd);
  if (look === "dot") return name;
  if (look === "circle")
    return nd.color === undefined || nd.color === "white"
      ? name
      : `${name} (${colorsRu[nd.color][asked ? "m" : pointRu.g]})`;
  return `${wordOf(look, 1, "ru")} ${asked ? "со знаком вопроса" : name}`;
}

function sayEdgesRu(edges: readonly GraphEdge[], name: (id: string) => string): string {
  const styles = new Set(edges.map((e) => e.style ?? "line"));
  const one = styles.size === 1 ? ([...styles][0] as EdgeStyle) : undefined;
  const said = edges.map((e) => {
    const what = nounsRu[e.style ?? "line"];
    const lead = [
      e.color === undefined ? "" : `${colorsRu[e.color][what.g]} `,
      one === undefined ? `${what.one} ` : "",
    ].join("");
    const way = e.arrow
      ? `${name(e.from)} → ${name(e.to)}, только в одну сторону`
      : `${name(e.from)} – ${name(e.to)}`;
    const mark =
      e.label === undefined
        ? ""
        : e.label === ask
          ? ", со знаком вопроса"
          : `, с подписью ${e.label}`;
    return `${lead}${way}${mark}`;
  });
  return `${counted(edges.length, one === undefined ? linkRu : nounsRu[one])}: ${said.join("; ")}.`;
}

/** describeRu words a graph whose own words are in Russian already. */
function describeRu(s: GraphScene): string {
  const byId = new Map(s.nodes.map((nd) => [nd.id, nd]));
  const name = (id: string) => {
    const shown = nameOf(byId.get(id)!);
    return shown === ask ? "знак вопроса" : shown;
  };
  const out = [
    `${counted(s.nodes.length, ofPlaces(s) ? placeRu : pointRu)}${s.water ? " на воде" : ""}: ${listRu(s.nodes.map(sayNodeRu))}.`,
    s.edges ? sayEdgesRu(s.edges, name) : "Линий между ними нет.",
  ];
  if (s.highlight) {
    const pairs = s.highlight.map((k) => s.edges![k]!).map((e) => [e.from, e.to].map(name));
    out.push(`Выделено: ${listRu(pairs.map((p) => p.join(" – ")))}.`);
  }
  return out.join(" ");
}

/** ofPlaces tells whether every node is a thing, a place rather than a point. */
function ofPlaces(s: GraphScene): boolean {
  return s.nodes.every((nd) => nd.look !== undefined && nd.look !== "dot" && nd.look !== "circle");
}

/**
 * spokenIn is a scene with its own words, the labels of nodes and edges, in a
 * tongue; an id is a mark rather than words, and stands as it is.
 */
function spokenIn(s: GraphScene, tongue: Tongue): GraphScene {
  const own = <T extends { label?: string }>(part: T): T =>
    part.label === undefined ? part : { ...part, label: tongue.own(part.label) };
  return { ...s, nodes: s.nodes.map(own), ...(s.edges ? { edges: s.edges.map(own) } : {}) };
}

/**
 * laidOut lays out a scene in a tongue, refusing words too long for it: check measured the English.
 * On a phone's sheet it takes the first of its rooms that holds the scene, and the wide one when none
 * does.
 */
function laidOut(s: GraphScene, tongue: Tongue): Layout & { size: number } {
  const inRoom = (room: Room) => ({
    ...layout(s.nodes, s.edges ?? [], s.labels !== false, room),
    size: room.size,
  });
  const fitting = tongue.phone
    ? phoneRooms.map(inRoom).find((lay) => lay.problems.length === 0)
    : undefined;
  const lay = fitting ?? inRoom(wideRoom);
  const long = s.nodes.flatMap((nd, i) =>
    inside(nd) && [...nameOf(nd)].length > mostInside
      ? [`nodes[${i}].label: at most ${mostInside} characters`]
      : [],
  );
  const problems = [...long, ...lay.problems];
  if (problems.length > 0)
    throw new SceneError(problems.map((p) => `${p}, with its labels in ${tongue.lang}`));
  return lay;
}

function describeGraph(s: GraphScene): string {
  const byId = new Map(s.nodes.map((nd) => [nd.id, nd]));
  const name = (id: string) => {
    const shown = nameOf(byId.get(id)!);
    return shown === ask ? "the question mark" : shown;
  };
  const out = [
    `${s.nodes.length} ${ofPlaces(s) ? "places" : "points"}${s.water ? " on the water" : ""}: ${listOf(s.nodes.map((nd) => sayNode(nd)))}.`,
  ];
  out.push(s.edges ? capital(sayEdges(s, name)) : "No lines join them.");
  if (s.highlight) {
    const edges = s.edges!;
    const pairs = s.highlight.map((k) => `${name(edges[k]!.from)} and ${name(edges[k]!.to)}`);
    out.push(`Highlighted, the edges between ${listOf(pairs)}.`);
  }
  return out.join(" ");
}

export const graph: Kind = {
  kind: "graph",
  members: ["kind", "nodes", "edges", "highlight", "water", "labels"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    if (scene.water !== undefined && typeof scene.water !== "boolean")
      problems.push("water: must be true or false");
    if (scene.labels !== undefined && typeof scene.labels !== "boolean")
      problems.push("labels: must be true or false");
    const ids = checkNodes(scene, problems);
    checkEdges(scene, ids, problems);
    checkHighlight(scene, problems);
    if (problems.length > 0) return;
    const s = scene as unknown as GraphScene;
    problems.push(...layout(s.nodes, s.edges ?? [], s.labels !== false).problems);
  },
  draw(scene: Obj, pen: Pen) {
    const s = spokenIn(scene as unknown as GraphScene, pen.tongue);
    const edges = s.edges ?? [];
    const lay = laidOut(s, pen.tongue);
    if (s.water)
      pen.el("rect", {
        x: 6,
        y: 6,
        width: lay.width - 12,
        height: lay.height - 12,
        rx: 18,
        fill: "#cfe9fb",
        stroke: colors.blue.fill,
        "stroke-width": outline,
      });
    for (const k of s.highlight ?? [])
      pen.el("path", {
        d: edgePath(lay.curves[k]!),
        fill: "none",
        stroke: colors.orange.fill,
        "stroke-width": 14,
        "stroke-linecap": "round",
        "stroke-opacity": 0.75,
        class: "highlight",
      });
    edges.forEach((e, i) => {
      drawEdge(pen, e, lay.curves[i]!, s.water === true);
    });
    edges.forEach((e, i) => {
      const box = lay.tags[i];
      if (box && e.label !== undefined) tag(pen, box, e.label, "label", lay.size);
    });
    s.nodes.forEach((nd, i) => {
      drawNode(pen, nd, lay.at.get(nd.id)!, lay.names[i], lay.size);
    });
    return { width: lay.width, height: lay.height };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = spokenIn(scene as unknown as GraphScene, tongue);
    return tongue.lang === "ru" ? describeRu(s) : describeGraph(s);
  },
};
