// The two players of a game: their names in the givens, and how the end of it is worded, the same
// in every solver of games.

import { list, type Problems, text } from "../read.ts";
import type { Value } from "./proof.ts";

/** checkPlayers reads givens.players, two different names. */
export function checkPlayers(players: unknown, problems: Problems): void {
  const names = list(players, "givens.players", problems, 2, 2);
  names.forEach((name, i) => {
    text(name, `givens.players[${i}]`, problems);
  });
  if (names.length === 2 && names[0] === names[1])
    problems.push("givens.players[1]: is the same name as givens.players[0]");
}

/** outcomeOf words who wins, and whether any play ends the game so. */
export const outcomeOf = (winner: string, settled: boolean): Value => ({
  text: `${winner}, ${settled ? "however they play" : "but careless moves can change that"}`,
});
