import type { Kind } from "../kind.ts";
import { balance } from "./balance.ts";
import { branches } from "./branches.ts";
import { calendar } from "./calendar.ts";
import { chart } from "./chart.ts";
import { choices } from "./choices.ts";
import { clock } from "./clock.ts";
import { coins } from "./coins.ts";
import { column } from "./column.ts";
import { commands } from "./commands.ts";
import { containers } from "./containers.ts";
import { countfig } from "./countfig.ts";
import { cubes } from "./cubes.ts";
import { die } from "./die.ts";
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
import { grid } from "./grid.ts";
import { groups } from "./groups.ts";
import { growth } from "./growth.ts";
import { lanes } from "./lanes.ts";
import { layers } from "./layers.ts";
import { line } from "./line.ts";
import { magic } from "./magic.ts";
import { map } from "./map.ts";
import { matchsticks } from "./matchsticks.ts";
import { necklace } from "./necklace.ts";
import { net } from "./net.ts";
import { overlay } from "./overlay.ts";
import { pieces } from "./pieces.ts";
import { piles } from "./piles.ts";
import { pipes } from "./pipes.ts";
import { pixels } from "./pixels.ts";
import { plane } from "./plane.ts";
import { pyramid } from "./pyramid.ts";
import { ropes } from "./ropes.ts";
import { round } from "./round.ts";
import { shapes } from "./shapes.ts";
import { signs } from "./signs.ts";
import { solids } from "./solids.ts";
import { streets } from "./streets.ts";
import { tangram } from "./tangram.ts";
import { target } from "./target.ts";
import { tiles } from "./tiles.ts";
import { tubes } from "./tubes.ts";
import { venn } from "./venn.ts";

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
  frame,
  growth,
  pixels,
  flowchart,
];
