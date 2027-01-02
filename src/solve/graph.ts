import { type GraphScene, nodeNames } from "../kinds/graph.ts";
import { layout } from "../kinds/graph-parts.ts";
import { isObj, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { type ColorName, colorNames, colors, isColor } from "../style.ts";
import { alike, byCodeUnits, choicesOf, pick } from "./choice-scenes.ts";
import { lineFacts } from "./gaps.ts";
import { type AgainGivens, type AgainQuestion, checkAgain, solveAgain } from "./graph-again.ts";
import { type CallsGivens, type CallsQuestion, checkNews, solveNews } from "./graph-calls.ts";
import {
  joined,
  type Net,
  type NodeRef,
  neighbours,
  netOf,
  nodeOf,
  nodeRef,
  parts,
  readsOf,
} from "./graph-net.ts";
import { checkRepaint, type RepaintQuestion, solveRepaint } from "./graph-repaint.ts";
import { joinedBy, type RuleGivens, ruledNumbers } from "./graph-rule.ts";
import { checkSides, type SidesGivens, type SidesQuestion, solveSides } from "./graph-sides.ts";
import { checkTold, type DegreeGivens, isToldAsk, solveTold } from "./graph-told.ts";
import {
  checkTrips,
  checkWalk,
  solveTrips,
  solveWalk,
  type TripsQuestion,
  type WalkQuestion,
  type WalkScene,
} from "./graph-walks.ts";
import { fewestGroups } from "./masks.ts";
import {
  noScene,
  nothing,
  type Offered,
  type Proof,
  type Solver,
  solved,
  unsolved,
  type Value,
} from "./proof.ts";
import { askOf, flagOf, noGivens, sceneless } from "./question.ts";
import { ringFacts } from "./ring.ts";

/**
 * The questions about points and lines: a graph's nodes and edges, or, with no
 * scene, what the givens tell of them; a question of a scene takes no givens. A node is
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
 *   may stand on them). With no scene, half the sum of the lines at every
 *   point, by the givens: `lines-at`, 2 to 100 numbers from 0 to 99, one for
 *   each point, or `points`, 2 to 100, and `each`, 1 to 99, the lines at every
 *   one of them; and `twice` true where several lines may join two points, as
 *   matches played again do. No answer when the sum is odd or no such lines
 *   can be drawn, no point joined to itself and, without `twice`, no two
 *   points joined by two lines.
 * - `can-be-degrees`: which of the options is a company that can be, no two
 *   points joined twice and no point joined to itself, or with `not` true
 *   which one cannot; that option, a number or a text. It reads no scene, and
 *   refuses one. Its givens are one of three. `each`, 1 to 20: every point has
 *   so many lines, and the options are numbers of points, 1 to 1000.
 *   `lines-at`, 2 to 12 numbers from 0 to 99, the lines at every point but one:
 *   the options are the number at the last, 0 to 10 000. `points`, 3 to 12:
 *   the options are texts, each the lines at so many points, in any order, a
 *   comma and a space between, as "4, 3, 3, 2, 2". A number too large for the
 *   points is no refusal: that option cannot be. Refused: fewer than two
 *   different options, an option of another kind, one that is no whole number,
 *   and a list of another length. Not proved when no option fits, or two do.
 * - `odd-nodes`: how many nodes an odd number of edges meet, a number.
 * - `one-stroke`: whether every edge can be drawn in one stroke, each once,
 *   without lifting the pencil, a truth.
 * - `stroke-ends`: where such a stroke starts and ends: the two nodes an odd
 *   number of edges meet, a text of their names in the order of the scene
 *   joined by "and", as "A and D"; "anywhere" when every node meets an even
 *   number, and the stroke ends where it starts; no answer when no stroke
 *   draws every edge. A scene with `labels` false is refused: its picture
 *   shows no names to answer by.
 * - `which-one-stroke`: which of the task's picture options, three to six
 *   graph scenes, can be drawn in one stroke, or cannot, a letter. The scene
 *   is the statement's example, and the right option is the one that differs
 *   from it: with `can` false the scene can be drawn in one stroke and exactly
 *   one option cannot; with `can` true the scene cannot and exactly one option
 *   can. A scene that is itself as `can` asks is refused, and so are, in the
 *   scene and in every option, a node no edge meets and a figure in two
 *   pieces; and two options alike: nodes in the same places, however they look
 *   or are named, joined by the same edges with the same bends. No option that
 *   is right, or two, is not proved.
 * - `can-start`: whether such a stroke can start at the node `at`, a truth.
 * - `fewest-strokes`: the fewest strokes that draw every edge once, a
 *   number.
 * - `fewest-colours`: the fewest colours for the nodes so that no edge joins
 *   two of one colour, a number; every node is drawn white. With no scene, the
 *   fewest groups for 2 to 30 numbers so that no two that a rule joins are in
 *   one group; the givens are those of visit-all with no scene: 2 to 12 with
 *   {"divides": true} make 3.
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
 * - `shortest-cover`: the length of the shortest walk that goes along every
 *   edge at least once, a number: all the edges, and the least that joins in
 *   twos the nodes an odd number of edges meet. It ends where it began, or
 *   with `ends` "any" ("same" when left out) it may start and end anywhere;
 *   `from`, beside ends "any" alone, is the node it starts at. Refused:
 *   arrows, a highlight, a net in two pieces, more than 10 nodes an odd
 *   number of edges meet, lengths on some edges only.
 * - `marked-total`: the total length of the highlighted edges, or how many
 *   they are when no edge carries a length, a number.
 *
 * Of walks along the lines both ways that come to no point twice, with no arrows, no lengths
 * and no highlight:
 *
 * - `visit-all`: walks over the points, or over numbers of which a rule joins two. `want` says
 *   what is asked. "can": whether one walk comes to every point, a truth. "most": the most points
 *   one walk comes to, a number. Both take `from` and `to`, the points it starts and ends at, or
 *   `closed` true, its last point joined to its first, three points or more. "ends": the two ends
 *   of every walk over all the points, a text, their names in the order of the scene, or the
 *   smaller number first, joined by "and", as "4 and 6"; or with `from` its other end, a text,
 *   "6". "at": the number at the "?" of a row or a ring, a number. It reads one of three. A graph
 *   of 4 to 16 points, with no givens, for every want but at. Cards, for every want but at: a line
 *   of style row, 4 to 12 cards of different whole numbers from 1 to 10 000, no "?", with the given
 *   `rule` alone. Numbers of the givens: `from` and `to`, every whole number from the one to the
 *   other, or `numbers`, 4 to 18 different ones from 1 to 10 000, and `rule`: with no scene, or,
 *   for at, with the places they lie on, as many as the numbers — a line of style row, or a ring,
 *   a scene of round, whose last place lies beside its first —, one or more with a number card,
 *   one "?", the others empty. `rule` is one of {"sum": "square"}, {"sum": "prime"}, {"sum":
 *   [10, 20]}, two numbers whose sum is so, {"differ": [3, 5]}, two whose difference is one of
 *   these, and {"divides": true}, two of which one goes into the other; a list holds 1 to 12. With
 *   numbers from and to of the question are numbers of them. Refused: a rule that joins no two;
 *   labels, gaps, lengths, a total, jumps or an unseen middle of the row; anything but places,
 *   their things and their numbers in a ring; names of nodes left out where ends are asked. Not
 *   proved: ends and at where walks differ, and most where no walk leads from from to to, or none
 *   closes. 2 to 8 with differ 3 or 5 have the ends "4 and 6".
 * - `trips`: how many trips go along `roads` edges, 2 or 3, one after another and come to no point
 *   twice, a number; a trip and the same trip back count once. Refused: two edges between one pair.
 *
 * Of a move, each arrow the way one goes from a place:
 *
 * - `home-again`: everybody, one at each place, makes the same move again and again. The scene: 3
 *   to 16 points, every edge an arrow, one at the most out of each point and one into it, and out of
 *   a point as many as into it, so that one with none stays; no lengths, no highlight. With no scene,
 *   the given `goes`: for the places 1 to n in turn, 3 to 30 of them, the place each goes to, every
 *   place once, [2, 3, 1]. `want` says what is asked: "all", after how many moves all are home at
 *   once for the first time, a number; "home", how many are at home after `steps` moves, 1 to
 *   10 000, a number; "after", where the one who starts at `of` is after `steps` moves, the name of
 *   the point, a text, or with goes a number; and "longest", of a scene alone, where 1 to 7 arrows
 *   are missing: the most that all can be when they are drawn in, one out of each point and one
 *   into it, a point led to itself too, a number. Rings of 3 and of 5: all 15, home after 100
 *   moves 5. Refused: a move in which nobody goes anywhere.
 *
 * Of news, colours and two kinds:
 *
 * - `fewest-calls`: each point has its own news, and a call along an edge, or a call with an arrow,
 *   a letter, brings all that the one knows to the other, a call both ways and a letter one way: the
 *   fewest calls until every point knows all, a number. The scene: 3 to 7 points, at most 10 edges,
 *   no lengths, no highlight. With no scene, the givens `people`, 3 to 6, any two of whom can call
 *   each other, and `letters` true where they write instead. With `at-once` true, the fewest rounds,
 *   in each of which calls of different people are made at the same time. With `know` true, and the
 *   given `calls`, 1 to 30 pairs in order, who calls and who is called, each a point, or a number of
 *   1 to people: how many know all at the end, a number; not beside at-once. Refused: edges along
 *   which the news cannot come to all, and a call along no edge. 4 people: 4; 6 people: 8.
 * - `repaint`: circles of two colours. A move paints one circle in the other colour, one of whose
 *   neighbours more than half have that other colour, or with `to` "fewer" ("more" when left out)
 *   more than half have its own. `want` "returns": whether moves can lead back to the colours
 *   shown, a truth; "most": the most moves there can be one after another, a number. No givens. The
 *   scene: 3 to 12 circles of two colours, both shown, a circle with no colour white. Refused:
 *   arrows, lengths, a highlight, two edges between one pair, dots and things, colours from which
 *   there is no move.
 * - `two-sides`: two kinds, as children and books: each of the first is joined to `each`[0]
 *   different ones of the second, and each of the second to `each`[1] of the first. It reads no
 *   scene, and refuses one. Givens: `each`, two numbers from 1 to 100, and one or two of `first`
 *   and `second`, how many there are of each kind, 1 to 1000, `all`, [least, most] of both
 *   together, 2 to 10 000, and `more`, how many more the second are than the first, 1 to 1000.
 *   `want`: "first", "second", "all" or "lines", a number; refused where the givens tell it, as all
 *   does with its least and its most the same. Not proved where no numbers fit, or several. each
 *   [5, 3] and all [21, 29]: second 15, lines 45.
 *
 * The walks are found over every set of points, at most 2^18, each with the points a walk over it
 * may end at; the states of calls in the order of the fewest calls they may need. The fewest colours and the forced colour are found by trying colourings,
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
  | { ask: "which-one-stroke"; can: boolean }
  | { ask: "degree"; of: NodeRef }
  | { ask: "can-start"; at: NodeRef }
  | { ask: "forced-colour"; of: NodeRef; colours?: ColorName[] }
  | { ask: "shortest" | "count-shortest" | "count-paths"; from: NodeRef; to: NodeRef }
  | { ask: "reach-count"; from: NodeRef }
  | { ask: "can-be-degrees"; not?: boolean }
  | { ask: "shortest-cover"; ends?: "same" | "any"; from?: NodeRef }
  | WalkQuestion
  | TripsQuestion
  | AgainQuestion
  | CallsQuestion
  | RepaintQuestion
  | SidesQuestion;

/** What the statement tells: each question with givens takes those of one of these, as GraphQuestion says. */
export type GraphGivens = DegreeGivens | RuleGivens | AgainGivens | CallsGivens | SidesGivens;

const members = {
  degree: ["of"],
  "count-edges": [],
  "odd-nodes": [],
  "one-stroke": [],
  "stroke-ends": [],
  "which-one-stroke": ["can"],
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
  "can-be-degrees": ["not"],
  "shortest-cover": ["ends", "from"],
  "visit-all": ["want", "from", "to", "closed"],
  trips: ["roads"],
  "home-again": ["want", "steps", "of"],
  "fewest-calls": ["at-once", "know"],
  repaint: ["want", "to"],
  "two-sides": ["want"],
} as const;
type Ask = keyof typeof members;

/**
 * What each ask reads of the edges: their lengths, their arrows — followed,
 * or refused as an ask that reads edges both ways —, the highlight, and
 * whether the nodes must show no colour.
 */
const reading: Record<
  Exclude<Ask, "can-be-degrees" | "two-sides">,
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
  "which-one-stroke": { arrows: "refuse", stroke: true },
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
  "shortest-cover": { arrows: "refuse", lengths: true },
  "visit-all": { arrows: "refuse" },
  trips: { arrows: "refuse" },
  "home-again": { arrows: "follow" },
  "fewest-calls": { arrows: "follow" },
  repaint: { arrows: "refuse" },
};
type SceneAsk = keyof typeof reading;

/** The asks that files of their own check, once checkScene has read the edges. */
const apart = {
  "visit-all": checkWalk,
  trips: checkTrips,
  "home-again": checkAgain,
  "fewest-calls": checkNews,
  repaint: checkRepaint,
  "two-sides": checkSides,
} as const;

/** The asks that may read a scene with no edges. */
const edgeless: readonly Ask[] = ["reach-count", "all-reach", "home-again"];
/** The fewest and the most numbers that fewest-colours reads with no scene. */
const numbersTold = { least: 2, most: 30 };

/** The most tries of a colouring, and the most steps of the routes that never come back. */
const bound = 1_000_000;
/** The most nodes an odd number of edges meet that shortest-cover joins in twos. */
const oddMost = 10;

// --- the check --------------------------------------------------------------------------------

function checkLengths(ask: SceneAsk, scene: GraphScene, problems: Problems): void {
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

function checkScene(ask: SceneAsk, scene: GraphScene, problems: Problems): void {
  const r = reading[ask];
  const edges = scene.edges ?? [];
  if (edges.length === 0 && !edgeless.includes(ask))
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

/** oneStroke tells whether one stroke draws every edge of a figure in one piece. */
const oneStroke = (net: Net): boolean => degrees(net).filter((k) => k % 2 === 1).length <= 2;

const strokeWord = (can: boolean) => (can ? "can" : "cannot");

/** figureOf names the figure a graph draws: its nodes' places, however they look, and its edges. */
function figureOf(scene: GraphScene): string {
  const { at, curves } = layout(scene.nodes, scene.edges ?? [], false);
  const spots = scene.nodes.map((nd) => at.get(nd.id)!);
  const left = Math.min(...spots.map((p) => p.x));
  const top = Math.min(...spots.map((p) => p.y));
  // A picture is shifted by what its nodes and curves reach, so that a place on a half of a pixel
  // comes out a hair over it in one figure and a hair under in the other: the nudge rounds both up.
  const pixel = (v: number) => Math.round(v + 1e-6);
  const place = (p: { x: number; y: number }) => `${pixel(p.x - left)},${pixel(p.y - top)}`;
  const drawn = curves.map(({ a, b, c }) =>
    [...[place(a), place(b)].sort(byCodeUnits), place(c)].join(" "),
  );
  return [spots.map(place), drawn].map((l) => l.sort(byCodeUnits).join(";")).join("|");
}

/** checkFigures checks the statement's figure and the picture options of which-one-stroke. */
function checkFigures(
  can: unknown,
  scene: GraphScene,
  offered: Offered | undefined,
  problems: Problems,
): void {
  const ask = "which-one-stroke";
  if (can === undefined)
    problems.push("question.can: must be true, which can be drawn in one stroke, or false");
  else flagOf(can, "question.can", problems);
  const whole = (figure: GraphScene, path: string) => {
    if (!joined(netOf(figure)))
      problems.push(`${path}edges: ${ask} reads figures in one piece, and this one is in more`);
  };
  if (problems.length === 0) whole(scene, "");
  if (problems.length === 0 && oneStroke(netOf(scene)) === can)
    problems.push(
      `question.can: the scene ${strokeWord(can as boolean)} be drawn in one stroke itself; the option asked for differs from it`,
    );
  const before = problems.length;
  const choices = choicesOf<GraphScene>(
    offered,
    ask,
    "graph",
    (o, path) => {
      const own: Problems = [];
      checkScene(ask, o, own);
      problems.push(...own.map((p) => `${path}.${p}`));
      if (own.length === 0) whole(o, `${path}.`);
    },
    problems,
  );
  if (choices.length === 2) problems.push(`choices: ${ask} reads three picture options or more`);
  if (problems.length === before) alike(choices, figureOf, problems);
}

/** checkCover checks where the walk along every edge starts and ends, and that it can be made. */
function checkCover(q: Record<string, unknown>, scene: GraphScene, problems: Problems): void {
  if (q.ends !== undefined) oneOf(q.ends, ["same", "any"], "question.ends", problems);
  if (q.from !== undefined) {
    if (q.ends !== "any")
      problems.push(
        'question.from: a walk that ends where it began is as long from every node; give from with ends "any"',
      );
    else nodeRef(q.from, scene, "question.from", problems);
  }
  const net = netOf(scene);
  if (!joined(net))
    problems.push("edges: shortest-cover reads a net in one piece, and this one is in more");
  const odd = oddNodes(net).length;
  if (odd > oddMost)
    problems.push(
      `edges: an odd number of edges meets ${odd} nodes; shortest-cover joins at most ${oddMost} in twos`,
    );
}

function check(
  question: unknown,
  givens: unknown,
  scene: WalkScene | undefined,
  offered: Offered = nothing,
): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (ask === "visit-all" && scene?.kind !== "graph") {
    checkWalk(q, givens, scene, problems);
    return problems;
  }
  if (scene && scene.kind !== "graph") {
    problems.push(`scene.kind: ${ask} reads a scene of a graph, not of ${scene.kind}`);
    return problems;
  }
  if (ask in apart) {
    if (scene && ask !== "two-sides") checkScene(ask as SceneAsk, scene, problems);
    if (problems.length === 0) apart[ask as keyof typeof apart](q, givens, scene, problems);
    return problems;
  }
  if (ask === "fewest-colours" && !scene) {
    if (!isObj(givens))
      problems.push(
        'givens: fewest-colours with no scene needs numbers and the rule that joins them, as {"from": 2, "to": 12, "rule": {"divides": true}}',
      );
    else {
      only(
        givens,
        ["from", "to", "numbers", "rule"],
        "givens",
        problems,
        "the givens of fewest-colours",
      );
      ruledNumbers(givens, undefined, numbersTold.least, numbersTold.most, problems);
    }
    return problems;
  }
  if (ask === "can-be-degrees" || (ask === "count-edges" && !scene)) {
    if (scene) problems.push(`scene: ${ask} reads no scene; the statement tells it all`);
    checkTold(ask, q, givens, offered, problems);
    return problems;
  }
  noGivens(givens, problems, "a task with a scene");
  if (!scene) {
    sceneless(ask, "a scene of a graph", problems);
    return problems;
  }
  checkScene(ask as SceneAsk, scene, problems);
  if (ask === "stroke-ends" && scene.labels === false)
    problems.push("labels: stroke-ends answers with the names of nodes; draw them");
  if (ask === "which-one-stroke") checkFigures(q.can, scene, offered, problems);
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
  if (ask === "shortest-cover") checkCover(q, scene, problems);
  return problems;
}

// --- the graph as numbers ---------------------------------------------------------------------

function degrees(net: Net): number[] {
  const d = Array.from({ length: net.size }, () => 0);
  for (const e of net.edges) {
    d[e.a]!++;
    d[e.b]!++;
  }
  return d;
}

/** oddNodes are the nodes an odd number of edges meet. */
const oddNodes = (net: Net): number[] => degrees(net).flatMap((k, i) => (k % 2 === 1 ? [i] : []));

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

/**
 * joinedInTwos is the least length of routes that join the nodes of a list in twos: the first
 * node left takes each other one for its partner in turn, and a set of nodes left is worked out
 * once.
 */
function joinedInTwos(nodes: readonly number[], far: readonly (readonly number[])[]): number {
  const known = new Map<number, number>([[0, 0]]);
  const least = (left: number): number => {
    const seen = known.get(left);
    if (seen !== undefined) return seen;
    const first = nodes.findIndex((_, i) => (left >> i) & 1);
    let best = Number.POSITIVE_INFINITY;
    for (let j = first + 1; j < nodes.length; j++)
      if ((left >> j) & 1) {
        const rest = left & ~(1 << first) & ~(1 << j);
        best = Math.min(best, far[nodes[first]!]![nodes[j]!]! + least(rest));
      }
    known.set(left, best);
    return best;
  };
  return least(2 ** nodes.length - 1);
}

/**
 * shortestCover is the length of the shortest walk along every edge. The edges walked again leave
 * an even number at every node but the two ends, so they join in twos the nodes that are odd, each
 * end counted once more; an open walk ends best at an odd node, or where it starts.
 */
function shortestCover(net: Net, ends: "same" | "any", from: number | undefined): number {
  const far = Array.from({ length: net.size }, (_, i) => shortestFrom(net, i).far);
  const odd = oddNodes(net);
  const other = (list: readonly number[], node: number) =>
    list.includes(node) ? list.filter((i) => i !== node) : [...list, node];
  const starts = from === undefined ? odd : [from];
  const open = starts.flatMap((s) => [s, ...odd].map((t) => other(other(odd, s), t)));
  const left = ends === "any" && open.length > 0 ? open : [odd];
  const all = net.edges.reduce((sum, e) => sum + e.length, 0);
  return all + Math.min(...left.map((nodes) => joinedInTwos(nodes, far)));
}

// --- the answers ------------------------------------------------------------------------------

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

/** solveColoursTold finds the fewest groups for numbers a rule joins. */
function solveColoursTold(givens: RuleGivens): Proof {
  const { least, most } = numbersTold;
  const numbers = ruledNumbers(givens as Obj, undefined, least, most, []);
  const groups = fewestGroups(joinedBy(numbers, givens.rule!), bound);
  if (groups === undefined) return unsolved(`the search stops at ${bound} tries`, []);
  return solved({ number: groups }, []);
}

function solve(
  scene: WalkScene | undefined,
  question: GraphQuestion,
  givens: GraphGivens = {},
  offered: Offered = nothing,
): Proof {
  if (question.ask === "visit-all") return solveWalk(question, givens as RuleGivens, scene);
  if (question.ask === "two-sides") return solveSides(question, givens as SidesGivens);
  const drawn = scene?.kind === "graph" ? scene : undefined;
  if (question.ask === "home-again") return solveAgain(question, givens as AgainGivens, drawn);
  if (question.ask === "fewest-calls") return solveNews(question, givens as CallsGivens, drawn);
  if (!drawn) {
    if (question.ask === "fewest-colours") return solveColoursTold(givens as RuleGivens);
    return isToldAsk(question.ask)
      ? solveTold(
          question.ask,
          "not" in question && question.not === true,
          givens as DegreeGivens,
          offered,
        )
      : noScene;
  }
  return solveDrawn(drawn, question, offered);
}

/** solveDrawn answers a question about the graph drawn. */
function solveDrawn(scene: GraphScene, question: GraphQuestion, offered: Offered): Proof {
  const net = netOf(scene);
  const reads = readsOf(scene);
  switch (question.ask) {
    case "trips":
      return solveTrips(question, scene);
    case "repaint":
      return solveRepaint(question, scene);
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
    case "which-one-stroke":
      return pick(
        offered.choices as readonly GraphScene[],
        String(question.can),
        (o) => String(oneStroke(netOf(o))),
        reads,
        `a figure that ${strokeWord(question.can)} be drawn in one stroke`,
      );
    case "fewest-colours":
    case "forced-colour":
      return solveColour(scene, net, question, reads);
    case "can-close":
    case "least-network": {
      if (!joined(net)) return unsolved("the edges do not join every node to every other", reads);
      if (question.ask === "least-network") return solved({ number: leastNetwork(net) }, reads);
      return solved({ number: net.edges.length - (net.size - 1) }, reads);
    }
    case "fewest-watchers":
      return solved({ number: fewestWatchers(net) }, reads);
    case "shortest-cover": {
      const from = question.from === undefined ? undefined : nodeOf(scene, question.from);
      return solved({ number: shortestCover(net, question.ends ?? "same", from) }, reads);
    }
    case "marked-total":
      return solved(
        { number: scene.highlight!.reduce((s, k) => s + net.edges[k]!.length, 0) },
        reads,
      );
    default:
      return solveRoute(scene, net, question, reads);
  }
}

/** The facts of a graph are every node, every edge and the highlight; of a row or a ring its places. */
function facts(scene: WalkScene): string[] {
  if (scene.kind === "graph") return readsOf(scene);
  return scene.kind === "line" ? lineFacts(scene) : ringFacts(scene);
}

/** graphSolver answers the questions of GraphQuestion about points and lines, drawn or told. */
export const graphSolver: Solver<WalkScene, GraphQuestion, GraphGivens> = {
  name: "graph",
  kinds: ["graph", "line", "round"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
