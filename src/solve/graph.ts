import { type GraphScene, nodeNames } from "../kinds/graph.ts";
import { list, type Problems } from "../read.ts";
import { type ColorName, colorNames, colors, isColor } from "../style.ts";
import { noScene, type Proof, type Solver, solved, unsolved, type Value } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions about points and lines: a graph's nodes and edges. A node is
 * named by its id, by the name it shows, or by its index among the nodes. An
 * edge with no arrow goes both ways, and one with an arrow only from its
 * `from` to its `to`; two or three edges may join one pair. A route is a
 * walk along edges from node to node, and two routes differ when they take
 * different edges, a different one of two bridges too. The length of an edge
 * is its label, a whole number, when the edges carry labels, and 1 when none
 * does.
 *
 * Of the lines as they are drawn, both ways, with no arrows and no lengths:
 *
 * - `degree`: how many edges meet the node `of`, a number.
 * - `count-edges`: how many edges there are, a number (arrows and lengths
 *   may stand on them).
 * - `odd-nodes`: how many nodes an odd number of edges meet, a number.
 * - `one-stroke`: whether every edge can be drawn in one stroke, each once,
 *   without lifting the pencil, a truth.
 * - `stroke-ends`: where such a stroke starts and ends: the two nodes an odd
 *   number of edges meet, a text of their names in the order of the scene
 *   joined by "and", as "A and D"; "anywhere" when every node meets an even
 *   number, and the stroke ends where it starts; no answer when no stroke
 *   draws every edge.
 * - `can-start`: whether such a stroke can start at the node `at`, a truth.
 * - `fewest-strokes`: the fewest strokes that draw every edge once, a
 *   number.
 * - `fewest-colours`: the fewest colours for the nodes so that no edge joins
 *   two of one colour, a number; every node is drawn white.
 * - `forced-colour`: the colour the white node `of` must take when the other
 *   white nodes are coloured too, no edge joining two of one colour, with the
 *   colours of `colours`, or those the nodes show; a text, the colour's word,
 *   as "red"; when it may take two colours or more, it cannot be told.
 * - `can-close`: how many edges can close and leave every node joined to
 *   every other, a number; the nodes must be joined to start with.
 * - `fewest-watchers`: how few watchers, each at a node and watching the
 *   edges that meet there, watch every edge, a number.
 *
 * Of routes, along arrows where edges have them, with lengths:
 *
 * - `shortest`: the length of the shortest route from `from` to `to`, a
 *   number; no answer when no route leads there.
 * - `count-shortest`: how many routes from `from` to `to` are that short, a
 *   number.
 * - `count-paths`: how many routes lead from `from` to `to` that never come
 *   to a node twice, a number.
 * - `reach-count`: how many other nodes a route from `from` reaches, a
 *   number.
 * - `all-reach`: whether a route leads from every node to every other, a
 *   truth.
 * - `least-network`: the least total length of edges to keep so that every
 *   node stays joined to every other, a number; no arrows.
 * - `marked-total`: the total length of the highlighted edges, or how many
 *   they are when no edge carries a length, a number.
 *
 * The fewest colours and the forced colour are found by trying colourings,
 * node by node, up to 1 000 000 tries; the routes that never come to a node
 * twice by trying them all, up to 1 000 000 steps; the watchers by trying
 * every set of nodes, at most 2^16. A search that stops short has no proof.
 */
export type GraphQuestion =
  | {
      ask:
        | "count-edges"
        | "odd-nodes"
        | "one-stroke"
        | "stroke-ends"
        | "fewest-strokes"
        | "fewest-colours"
        | "can-close"
        | "fewest-watchers"
        | "all-reach"
        | "least-network"
        | "marked-total";
    }
  | { ask: "degree"; of: NodeRef }
  | { ask: "can-start"; at: NodeRef }
  | { ask: "forced-colour"; of: NodeRef; colours?: ColorName[] }
  | { ask: "shortest" | "count-shortest" | "count-paths"; from: NodeRef; to: NodeRef }
  | { ask: "reach-count"; from: NodeRef };

/** A node's id, the name it shows, or its index among the nodes. */
type NodeRef = string | number;

const members = {
  degree: ["of"],
  "count-edges": [],
  "odd-nodes": [],
  "one-stroke": [],
  "stroke-ends": [],
  "can-start": ["at"],
  "fewest-strokes": [],
  "fewest-colours": [],
  "forced-colour": ["of", "colours"],
  "can-close": [],
  "fewest-watchers": [],
  shortest: ["from", "to"],
  "count-shortest": ["from", "to"],
  "count-paths": ["from", "to"],
  "reach-count": ["from"],
  "all-reach": [],
  "least-network": [],
  "marked-total": [],
} as const;
type Ask = keyof typeof members;

/**
 * What each ask reads of the edges: their lengths, their arrows — followed,
 * or refused as an ask that reads edges both ways —, the highlight, and
 * whether the nodes must show no colour.
 */
const reading: Record<
  Ask,
  {
    lengths?: true;
    arrows: "follow" | "refuse" | "any";
    marked?: true;
    plain?: true;
    stroke?: true;
  }
> = {
  degree: { arrows: "refuse" },
  "count-edges": { arrows: "any", lengths: true },
  "odd-nodes": { arrows: "refuse" },
  "one-stroke": { arrows: "refuse", stroke: true },
  "stroke-ends": { arrows: "refuse", stroke: true },
  "can-start": { arrows: "refuse", stroke: true },
  "fewest-strokes": { arrows: "refuse" },
  "fewest-colours": { arrows: "refuse", plain: true },
  "forced-colour": { arrows: "refuse" },
  "can-close": { arrows: "refuse" },
  "fewest-watchers": { arrows: "refuse" },
  shortest: { arrows: "follow", lengths: true },
  "count-shortest": { arrows: "follow", lengths: true },
  "count-paths": { arrows: "follow" },
  "reach-count": { arrows: "follow" },
  "all-reach": { arrows: "follow" },
  "least-network": { arrows: "refuse", lengths: true },
  "marked-total": { arrows: "any", lengths: true, marked: true },
};

/** The most tries of a colouring, and the most steps of the routes that never come back. */
const bound = 1_000_000;

// --- the check --------------------------------------------------------------------------------

function nodeRef(
  ref: unknown,
  scene: GraphScene,
  path: string,
  problems: Problems,
): number | undefined {
  const names = nodeNames(scene);
  if (typeof ref === "number" && Number.isInteger(ref)) {
    if (ref >= 0 && ref < scene.nodes.length) return ref;
    problems.push(`${path}: there is no nodes[${ref}]`);
    return undefined;
  }
  if (typeof ref === "string") {
    const byId = scene.nodes.findIndex((nd) => nd.id === ref);
    if (byId >= 0) return byId;
    const byName = names.indexOf(ref);
    if (byName >= 0) return byName;
    problems.push(`${path}: no node has the id or the name ${ref}`);
    return undefined;
  }
  problems.push(`${path}: must be a node's id, its name or its index`);
  return undefined;
}

function checkLengths(ask: Ask, scene: GraphScene, problems: Problems): void {
  const edges = scene.edges ?? [];
  const labelled = edges.filter((e) => e.label !== undefined).length;
  if (!reading[ask].lengths) {
    edges.forEach((e, i) => {
      if (e.label !== undefined)
        problems.push(`edges[${i}].label: ${ask} reads no lengths; leave the labels out`);
    });
    return;
  }
  if (labelled > 0 && labelled < edges.length)
    problems.push(`edges: ${ask} reads lengths; give every edge one, or none`);
  edges.forEach((e, i) => {
    if (e.label !== undefined && !/^\d{1,4}$/.test(e.label))
      problems.push(`edges[${i}].label: ${ask} reads it as a length, a whole number`);
  });
}

function checkScene(ask: Ask, scene: GraphScene, problems: Problems): void {
  const r = reading[ask];
  const edges = scene.edges ?? [];
  if (edges.length === 0 && ask !== "reach-count" && ask !== "all-reach")
    problems.push(`edges: ${ask} reads edges, and the scene has none`);
  if (r.arrows === "refuse")
    edges.forEach((e, i) => {
      if (e.arrow) problems.push(`edges[${i}].arrow: ${ask} reads edges both ways; leave it out`);
    });
  checkLengths(ask, scene, problems);
  if (!r.marked && scene.highlight)
    problems.push(`highlight: ${ask} reads no highlight; leave it out`);
  if (r.marked && !scene.highlight)
    problems.push(`highlight: ${ask} reads the highlighted edges, and none are`);
  if (r.plain)
    scene.nodes.forEach((nd, i) => {
      if (nd.color !== undefined && nd.color !== "white")
        problems.push(`nodes[${i}].color: ${ask} colours the nodes itself; draw them white`);
    });
  if (r.stroke)
    scene.nodes.forEach((nd, i) => {
      if (!edges.some((e) => e.from === nd.id || e.to === nd.id))
        problems.push(`nodes[${i}]: no edge meets it; a figure drawn in one stroke has none apart`);
    });
}

function checkColours(
  q: Record<string, unknown>,
  scene: GraphScene,
  of: number | undefined,
  problems: Problems,
): void {
  const shown = new Map(scene.nodes.map((nd) => [nd.id, nd.color ?? "white"]));
  (scene.edges ?? []).forEach((e, i) => {
    const c = shown.get(e.from)!;
    if (c !== "white" && c === shown.get(e.to))
      problems.push(
        `edges[${i}]: joins two ${colors[c].word} nodes; the colours shown keep the rule`,
      );
  });
  if (of !== undefined) {
    const color = scene.nodes[of]!.color;
    if (color !== undefined && color !== "white")
      problems.push(`question.of: the node is coloured already; ask about a white one`);
  }
  if (q.colours !== undefined) {
    const given = list(q.colours, "question.colours", problems, 2, 6);
    given.forEach((c, i) => {
      if (!isColor(c) || c === "white")
        problems.push(`question.colours[${i}]: must be a colour of the palette other than white`);
    });
    if (new Set(given).size < given.length) problems.push("question.colours: names a colour twice");
    scene.nodes.forEach((nd, i) => {
      if (nd.color !== undefined && nd.color !== "white" && !given.includes(nd.color))
        problems.push(`nodes[${i}].color: is none of the colours the question names`);
    });
    return;
  }
  if (shownColours(scene).length < 2)
    problems.push(
      "question.colours: the nodes show fewer than two colours; name the colours to use",
    );
}

function check(question: unknown, givens: unknown, scene: GraphScene | undefined): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (!scene) {
    sceneless(ask, "a scene of a graph", problems);
    return problems;
  }
  checkScene(ask, scene, problems);
  if (problems.length > 0) return problems;
  if (ask === "degree" || ask === "forced-colour") {
    const of = nodeRef(q.of, scene, "question.of", problems);
    if (ask === "forced-colour") checkColours(q, scene, of, problems);
  }
  if (ask === "can-start") nodeRef(q.at, scene, "question.at", problems);
  if (ask === "shortest" || ask === "count-shortest" || ask === "count-paths") {
    const from = nodeRef(q.from, scene, "question.from", problems);
    const to = nodeRef(q.to, scene, "question.to", problems);
    if (from !== undefined && from === to)
      problems.push("question.to: a route leads from one node to another");
  }
  if (ask === "reach-count") nodeRef(q.from, scene, "question.from", problems);
  return problems;
}

// --- the graph as numbers ---------------------------------------------------------------------

/** A graph read off a scene: its nodes by index, and each edge's ends, length and arrow. */
type Net = {
  size: number;
  edges: { a: number; b: number; length: number; oneWay: boolean }[];
};

function netOf(scene: GraphScene): Net {
  const at = new Map(scene.nodes.map((nd, i) => [nd.id, i]));
  return {
    size: scene.nodes.length,
    edges: (scene.edges ?? []).map((e) => ({
      a: at.get(e.from)!,
      b: at.get(e.to)!,
      length: e.label === undefined ? 1 : Number(e.label),
      oneWay: e.arrow === true,
    })),
  };
}

function degrees(net: Net): number[] {
  const d = Array.from({ length: net.size }, () => 0);
  for (const e of net.edges) {
    d[e.a]!++;
    d[e.b]!++;
  }
  return d;
}

/** parts are the pieces the edges join the nodes into, each node's piece by number. */
function parts(net: Net): number[] {
  const piece = Array.from({ length: net.size }, (_, i) => i);
  const find = (i: number): number => {
    if (piece[i] !== i) piece[i] = find(piece[i]!);
    return piece[i]!;
  };
  for (const e of net.edges) piece[find(e.a)] = find(e.b);
  return piece.map((_, i) => find(i));
}

/** ways lists, from each node, the edges a route may take: to which node, how long, by which edge. */
function ways(net: Net): { to: number; length: number; edge: number }[][] {
  const out: { to: number; length: number; edge: number }[][] = Array.from(
    { length: net.size },
    () => [],
  );
  net.edges.forEach((e, k) => {
    out[e.a]!.push({ to: e.b, length: e.length, edge: k });
    if (!e.oneWay) out[e.b]!.push({ to: e.a, length: e.length, edge: k });
  });
  return out;
}

/** shortestFrom is the length of the shortest route from a node to each, and how many routes are that short. */
function shortestFrom(net: Net, from: number): { far: number[]; count: number[] } {
  const far = Array.from({ length: net.size }, () => Number.POSITIVE_INFINITY);
  const count = Array.from({ length: net.size }, () => 0);
  const done = Array.from({ length: net.size }, () => false);
  const next = ways(net);
  far[from] = 0;
  count[from] = 1;
  for (;;) {
    let u = -1;
    for (let i = 0; i < net.size; i++)
      if (!done[i] && Number.isFinite(far[i]) && (u < 0 || far[i]! < far[u]!)) u = i;
    if (u < 0) break;
    done[u] = true;
    for (const w of next[u]!) {
      const d = far[u]! + w.length;
      if (d < far[w.to]!) {
        far[w.to] = d;
        count[w.to] = count[u]!;
      } else if (d === far[w.to]) count[w.to]! += count[u]!;
    }
  }
  return { far, count };
}

function reached(net: Net, from: number): boolean[] {
  const seen = Array.from({ length: net.size }, () => false);
  const next = ways(net);
  seen[from] = true;
  const todo = [from];
  for (let i = 0; i < todo.length; i++)
    for (const w of next[todo[i]!]!)
      if (!seen[w.to]) {
        seen[w.to] = true;
        todo.push(w.to);
      }
  return seen;
}

/** countPaths counts the routes from a node to another that never come to a node twice. */
function countPaths(net: Net, from: number, to: number): number | undefined {
  const next = ways(net);
  const seen = Array.from({ length: net.size }, () => false);
  let steps = 0;
  const go = (here: number): number | undefined => {
    if (++steps > bound) return undefined;
    if (here === to) return 1;
    seen[here] = true;
    let total = 0;
    for (const w of next[here]!) {
      if (seen[w.to]) continue;
      const k = go(w.to);
      if (k === undefined) return undefined;
      total += k;
    }
    seen[here] = false;
    return total;
  };
  return go(from);
}

/** neighbours lists, for each node, the nodes an edge joins it to. */
function neighbours(net: Net): Set<number>[] {
  const out = Array.from({ length: net.size }, () => new Set<number>());
  for (const e of net.edges) {
    out[e.a]!.add(e.b);
    out[e.b]!.add(e.a);
  }
  return out;
}

/**
 * colourings tries every colouring of the nodes with k colours that keeps
 * the fixed ones, no edge joining two of one colour, and calls found with
 * each; found returns false to stop. It gives false when the tries run out.
 */
function colourings(
  net: Net,
  k: number,
  fixed: readonly (number | undefined)[],
  found: (colour: readonly number[]) => boolean,
): boolean {
  const near = neighbours(net);
  const colour = fixed.map((c) => (c === undefined ? -1 : c));
  const free = colour.flatMap((c, i) => (c < 0 ? [i] : []));
  let tries = 0;
  let stopped = false;
  const go = (at: number): boolean => {
    if (at === free.length) return found(colour);
    const node = free[at]!;
    for (let c = 0; c < k; c++) {
      if (++tries > bound) {
        stopped = true;
        return false;
      }
      if ([...near[node]!].some((m) => colour[m] === c)) continue;
      colour[node] = c;
      if (!go(at + 1)) return false;
    }
    colour[node] = -1;
    return true;
  };
  go(0);
  return !stopped;
}

function fewestColours(net: Net): number | undefined {
  for (let k = 1; k <= net.size; k++) {
    let any = false;
    const done = colourings(
      net,
      k,
      Array.from({ length: net.size }, () => undefined),
      () => {
        any = true;
        return false;
      },
    );
    if (any) return k;
    if (!done) return undefined;
  }
  return net.size;
}

/** shownColours are the colours the nodes show, white aside, in the order of the palette. */
function shownColours(scene: GraphScene): ColorName[] {
  return colorNames.filter(
    (c) => c !== "white" && scene.nodes.some((nd) => (nd.color ?? "white") === c),
  );
}

function fewestWatchers(net: Net): number {
  let best = net.size;
  for (let set = 0; set < 1 << net.size; set++) {
    let size = 0;
    for (let k = set; k > 0; k >>= 1) size += k & 1;
    if (size >= best) continue;
    if (net.edges.every((e) => ((set >> e.a) & 1) === 1 || ((set >> e.b) & 1) === 1)) best = size;
  }
  return best;
}

/** leastNetwork is the least total length of edges that keep the nodes joined, edge by shortest edge. */
function leastNetwork(net: Net): number {
  const piece = Array.from({ length: net.size }, (_, i) => i);
  const find = (i: number): number => {
    if (piece[i] !== i) piece[i] = find(piece[i]!);
    return piece[i]!;
  };
  let total = 0;
  const order = net.edges
    .map((e, k) => ({ e, k }))
    .sort((p, q) => p.e.length - q.e.length || p.k - q.k);
  for (const { e } of order) {
    const [a, b] = [find(e.a), find(e.b)];
    if (a === b) continue;
    piece[a] = b;
    total += e.length;
  }
  return total;
}

// --- the answers ------------------------------------------------------------------------------

function nodeOf(scene: GraphScene, ref: NodeRef): number {
  if (typeof ref === "number") return ref;
  const byId = scene.nodes.findIndex((nd) => nd.id === ref);
  return byId >= 0 ? byId : nodeNames(scene).indexOf(ref);
}

function solveStroke(scene: GraphScene, net: Net, question: GraphQuestion, reads: string[]): Proof {
  const d = degrees(net);
  const odd = d.flatMap((k, i) => (k % 2 === 1 ? [i] : []));
  const piece = parts(net);
  const used = d.flatMap((k, i) => (k > 0 ? [piece[i]!] : []));
  const pieces = new Set(used).size;
  if (question.ask === "fewest-strokes") {
    let strokes = 0;
    for (const p of new Set(used)) {
      const oddHere = odd.filter((i) => piece[i] === p).length;
      strokes += Math.max(1, oddHere / 2);
    }
    return solved({ number: strokes }, reads);
  }
  const possible = pieces === 1 && odd.length <= 2;
  if (question.ask === "one-stroke") return solved({ truth: possible }, reads);
  if (question.ask === "can-start") {
    const at = nodeOf(scene, question.at);
    return solved({ truth: possible && (odd.length === 0 || odd.includes(at)) }, reads);
  }
  if (!possible) return unsolved("no stroke draws every edge once", reads);
  if (odd.length === 0) return solved({ text: "anywhere" }, reads);
  const names = nodeNames(scene);
  return solved({ text: `${names[odd[0]!]} and ${names[odd[1]!]}` }, reads);
}

function solveColour(scene: GraphScene, net: Net, question: GraphQuestion, reads: string[]): Proof {
  if (question.ask === "fewest-colours") {
    const k = fewestColours(net);
    if (k === undefined) return unsolved(`the search stops at ${bound} tries`, reads);
    return solved({ number: k }, reads);
  }
  const q = question as { of: NodeRef; colours?: ColorName[] };
  const palette = q.colours ?? shownColours(scene);
  const fixed = scene.nodes.map((nd) =>
    nd.color === undefined || nd.color === "white" ? undefined : palette.indexOf(nd.color),
  );
  const of = nodeOf(scene, q.of);
  const can = new Set<number>();
  const done = colourings(net, palette.length, fixed, (colour) => {
    can.add(colour[of]!);
    return can.size < palette.length;
  });
  if (!done && can.size < palette.length)
    return unsolved(`the search stops at ${bound} tries`, reads);
  const options: Value[] = [...can]
    .sort((a, b) => a - b)
    .map((c) => ({ text: colors[palette[c]!].word }));
  if (options.length === 1) return solved(options[0]!, reads);
  if (options.length === 0)
    return unsolved("no colouring keeps every edge between two colours", reads);
  return unsolved("the node may take more than one colour", reads, options);
}

function solveRoute(scene: GraphScene, net: Net, question: GraphQuestion, reads: string[]): Proof {
  const names = nodeNames(scene);
  if (question.ask === "reach-count") {
    const from = nodeOf(scene, question.from);
    return solved({ number: reached(net, from).filter((r) => r).length - 1 }, reads);
  }
  if (question.ask === "all-reach")
    return solved({ truth: scene.nodes.every((_, i) => reached(net, i).every((r) => r)) }, reads);
  const q = question as { from: NodeRef; to: NodeRef };
  const [from, to] = [nodeOf(scene, q.from), nodeOf(scene, q.to)];
  const none = `no route leads from ${names[from]} to ${names[to]}`;
  if (question.ask === "count-paths") {
    const k = countPaths(net, from, to);
    if (k === undefined) return unsolved(`the search stops at ${bound} steps`, reads);
    return solved({ number: k }, reads);
  }
  const { far, count } = shortestFrom(net, from);
  if (!Number.isFinite(far[to])) return unsolved(none, reads);
  if (question.ask === "shortest") return solved({ number: far[to]! }, reads);
  return solved({ number: count[to]! }, reads);
}

function solve(scene: GraphScene | undefined, question: GraphQuestion): Proof {
  if (!scene) return noScene;
  const net = netOf(scene);
  const reads = [
    ...scene.nodes.map((_, i) => `nodes[${i}]`),
    ...(scene.edges ?? []).map((_, i) => `edges[${i}]`),
    ...(scene.highlight ? ["highlight"] : []),
  ];
  switch (question.ask) {
    case "degree":
      return solved({ number: degrees(net)[nodeOf(scene, question.of)]! }, reads);
    case "count-edges":
      return solved({ number: net.edges.length }, reads);
    case "odd-nodes":
      return solved({ number: degrees(net).filter((k) => k % 2 === 1).length }, reads);
    case "one-stroke":
    case "stroke-ends":
    case "can-start":
    case "fewest-strokes":
      return solveStroke(scene, net, question, reads);
    case "fewest-colours":
    case "forced-colour":
      return solveColour(scene, net, question, reads);
    case "can-close":
    case "least-network": {
      if (new Set(parts(net)).size > 1)
        return unsolved("the edges do not join every node to every other", reads);
      if (question.ask === "least-network") return solved({ number: leastNetwork(net) }, reads);
      return solved({ number: net.edges.length - (net.size - 1) }, reads);
    }
    case "fewest-watchers":
      return solved({ number: fewestWatchers(net) }, reads);
    case "marked-total":
      return solved(
        { number: scene.highlight!.reduce((s, k) => s + net.edges[k]!.length, 0) },
        reads,
      );
    default:
      return solveRoute(scene, net, question, reads);
  }
}

/** The facts of a graph are every node, every edge and the highlight. */
function facts(scene: GraphScene): string[] {
  return [
    ...scene.nodes.map((_, i) => `nodes[${i}]`),
    ...(scene.edges ?? []).map((_, i) => `edges[${i}]`),
    ...(scene.highlight ? ["highlight"] : []),
  ];
}

/** graphSolver answers the questions of GraphQuestion about points and lines. */
export const graphSolver: Solver<GraphScene, GraphQuestion, Record<string, never>> = {
  name: "graph",
  kinds: ["graph"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
