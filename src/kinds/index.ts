import type { Kind } from "../kind.ts";
import { angles } from "./angles.ts";
import { automaton } from "./automaton.ts";
import { axes } from "./axes.ts";
import { balance } from "./balance.ts";
import { bars } from "./bars.ts";
import { bins } from "./bins.ts";
import { bits } from "./bits.ts";
import { blocks } from "./blocks.ts";
import { branches } from "./branches.ts";
import { calendar } from "./calendar.ts";
import { chart } from "./chart.ts";
import { chess } from "./chess.ts";
import { choices } from "./choices.ts";
import { chords } from "./chords.ts";
import { circuit } from "./circuit.ts";
import { clock } from "./clock.ts";
import { codes } from "./codes.ts";
import { coins } from "./coins.ts";
import { column } from "./column.ts";
import { commands } from "./commands.ts";
import { containers } from "./containers.ts";
import { counters } from "./counters.ts";
import { countfig } from "./countfig.ts";
import { cubes } from "./cubes.ts";
import { cut } from "./cut.ts";
import { cuts } from "./cuts.ts";
import { die } from "./die.ts";
import { discs } from "./discs.ts";
import { display } from "./display.ts";
import { domino } from "./domino.ts";
import { dotgrid } from "./dotgrid.ts";
import { features } from "./features.ts";
import { figure } from "./figure.ts";
import { flowchart } from "./flowchart.ts";
import { fold } from "./fold.ts";
import { fraction } from "./fraction.ts";
import { frame } from "./frame.ts";
import { gauges } from "./gauges.ts";
import { gears } from "./gears.ts";
import { graph } from "./graph.ts";
import { grid } from "./grid.ts";
import { groups } from "./groups.ts";
import { growth } from "./growth.ts";
import { lanes } from "./lanes.ts";
import { layers } from "./layers.ts";
import { lever } from "./lever.ts";
import { line } from "./line.ts";
import { lines } from "./lines.ts";
import { machine } from "./machine.ts";
import { magic } from "./magic.ts";
import { map } from "./map.ts";
import { matchsticks } from "./matchsticks.ts";
import { motion } from "./motion.ts";
import { necklace } from "./necklace.ts";
import { net } from "./net.ts";
import { numberline } from "./numberline.ts";
import { overlay } from "./overlay.ts";
import { pairs } from "./pairs.ts";
import { pie } from "./pie.ts";
import { pieces } from "./pieces.ts";
import { piles } from "./piles.ts";
import { pipes } from "./pipes.ts";
import { pixels } from "./pixels.ts";
import { plane } from "./plane.ts";
import { puzzlegrid } from "./puzzlegrid.ts";
import { pyramid } from "./pyramid.ts";
import { rects } from "./rects.ts";
import { river } from "./river.ts";
import { rooms } from "./rooms.ts";
import { ropes } from "./ropes.ts";
import { round } from "./round.ts";
import { sections } from "./sections.ts";
import { shade } from "./shade.ts";
import { shapes } from "./shapes.ts";
import { signs } from "./signs.ts";
import { solids } from "./solids.ts";
import { spinner } from "./spinner.ts";
import { states } from "./states.ts";
import { streets } from "./streets.ts";
import { strips } from "./strips.ts";
import { tangram } from "./tangram.ts";
import { tanks } from "./tanks.ts";
import { target } from "./target.ts";
import { tiles } from "./tiles.ts";
import { timeline } from "./timeline.ts";
import { tournament } from "./tournament.ts";
import { tracks } from "./tracks.ts";
import { trihex } from "./trihex.ts";
import { tubes } from "./tubes.ts";
import { venn } from "./venn.ts";
import { views } from "./views.ts";

/** kinds is the closed list of the kinds of scenes, in the order they came. */
export const kinds: readonly Kind[] = [
  balance,
  groups,
  grid,
  pieces,
  cubes,
  die,
  net,
  tiles,
  shapes,
  figure,
  line,
  map,
  clock,
  chart,
  venn,
  calendar,
  target,
  commands,
  branches,
  lanes,
  necklace,
  magic,
  pyramid,
  column,
  domino,
  countfig,
  dotgrid,
  plane,
  fraction,
  fold,
  overlay,
  layers,
  tangram,
  coins,
  gauges,
  containers,
  solids,
  gears,
  pipes,
  ropes,
  matchsticks,
  choices,
  round,
  signs,
  piles,
  tubes,
  features,
  streets,
  display,
  puzzlegrid,
  trihex,
  codes,
  bits,
  river,
  tanks,
  strips,
  pie,
  bins,
  numberline,
  discs,
  spinner,
  lever,
  counters,
  chess,
  cut,
  angles,
  tournament,
  automaton,
  circuit,
  pairs,
  rooms,
  sections,
  views,
  chords,
  machine,
  bars,
  shade,
  frame,
  growth,
  pixels,
  flowchart,
  cuts,
  blocks,
  graph,
  motion,
  timeline,
  tracks,
  rects,
  lines,
  states,
  axes,
];
