import type { Tongue } from "../lang.ts";
import { colorsRu, counted, described, listRu, type Noun, noun } from "../ru.ts";
import { capital } from "../words.ts";
import type { ChessScene, Mark } from "./chess.ts";
import { columnLetters, type PieceName, pieceNames, type Side, slides } from "./chess-parts.ts";
import { ownShort } from "./spoken.ts";

/** The Russian words of a chessboard: the pieces by their Russian names, a cell a клетка. */

const piecesRu: Readonly<Record<PieceName, Noun>> = {
  king: noun("m", "король", "короля", "королей", "короли"),
  queen: noun("m", "ферзь", "ферзя", "ферзей", "ферзи"),
  rook: noun("f", "ладья", "ладьи", "ладей", "ладьи"),
  bishop: noun("m", "слон", "слона", "слонов", "слоны"),
  knight: noun("m", "конь", "коня", "коней", "кони"),
};
const rowRu = noun("m", "ряд", "ряда", "рядов", "ряды");
const cellRu = noun("f", "клетка", "клетки", "клеток", "клетки");

const movesRu: Readonly<Record<PieceName, string>> = {
  king: "Король ходит на одну клетку в любую сторону: по ряду, по столбцу или по диагонали.",
  queen: "Ферзь ходит на любое число клеток по ряду, по столбцу или по диагонали.",
  rook: "Ладья ходит на любое число клеток по ряду или по столбцу.",
  bishop: "Слон ходит на любое число клеток по диагонали.",
  knight:
    "Конь прыгает на две клетки по ряду или по столбцу и ещё на одну в сторону, через любые клетки между ними.",
};

/** The words over the two boards of a scene with a goal. */
export const titlesRu = { Start: "Начало", Goal: "Цель" } as const;

/** labelOf is the label of a mark in the tongue's language, no longer than a mark's may be. */
export const labelOf = (tongue: Tongue, m: Mark): string =>
  ownShort(tongue, m.label, 2, `marks: ${m.at}`);

/** Group is the pieces of one kind and colour, their cells in the order the words name them. */
export type Group = { side: Side; piece: PieceName; at: readonly string[] };

/**
 * Told is what the scene leaves to the board to say: the groups of its pieces and of its goal's, the
 * cells cut out and blocked in order, the cells attacked, empty and held, when the scene shows
 * them, by which colour if by one, and whether the goal stands beside the board or under it.
 */
export type Told = {
  pieces: readonly Group[];
  goal: readonly Group[];
  off: readonly string[];
  blocked: readonly string[];
  hits?: { by: Side | undefined; empty: readonly string[]; held: readonly string[] };
  beside: boolean;
};

/** standRu says where pieces stand: "стоят белый король на a1 и 2 чёрные ладьи на b1 и c1". */
function standRu(groups: readonly Group[]): string {
  const said = groups.map(({ side, piece, at }) => {
    const count = at.length === 1 ? undefined : at.length;
    return `${described(colorsRu[side], piecesRu[piece], count)} на ${listRu(at)}`;
  });
  const one = groups.length === 1 && groups[0]!.at.length === 1;
  return `${one ? "стоит" : "стоят"} ${said.join(", ")}`;
}

function shadingRu(s: ChessScene): string {
  const shading = s.shading ?? "chess";
  if (shading === "chess")
    return "раскрашена как шахматная: клетка a1 в левом нижнем углу серая, а дальше в каждом ряду и столбце серые и белые клетки чередуются";
  if (shading === "stripes") {
    const grey = Array.from({ length: Math.ceil(s.rows / 2) }, (_, k) => String(2 * k + 1));
    return grey.length === 1
      ? "раскрашена полосами: ряд 1 серый, остальные белые"
      : `раскрашена полосами: ряды ${listRu(grey)} серые, остальные белые`;
  }
  return "все клетки белые";
}

/** rulesRu words the moves of the pieces shown, and what a piece attacks. */
function rulesRu(groups: readonly Group[]): string[] {
  const kinds = pieceNames.filter((p) => groups.some((g) => g.piece === p));
  if (kinds.length === 0) return [];
  const out = kinds.map((p) => movesRu[p]);
  const sliders = kinds.filter((p) => slides(p)).map((p) => piecesRu[p].one);
  if (sliders.length > 0)
    out.push(
      `${capital(listRu(sliders))} не ${sliders.length === 1 ? "проходит" : "проходят"} через фигуру, закрытую клетку и вырез в доске.`,
    );
  out.push(
    "Фигура бьёт каждую клетку, на которую могла бы пойти, если бы та была пуста; от цвета фигур это не зависит.",
  );
  return out;
}

function hitsRu({ by, empty, held }: NonNullable<Told["hits"]>): string[] {
  const who = by ? `${colorsRu[by].pl} фигуры` : "фигуры";
  const under = by ? `под боем ${colorsRu[by].gpl} фигур` : "под боем";
  return [
    empty.length === 0
      ? `Из пустых клеток ${under} нет ни одной.`
      : `Красной точкой отмечена каждая пустая клетка, которую бьют ${who}: ${listRu(empty)}.`,
    held.length === 0
      ? `Из фигур ${under} нет ни одной.`
      : `Красной рамкой обведена каждая фигура, которую бьют ${who}: на ${listRu(held)}.`,
  ];
}

/** sayRu words a scene in Russian, its marks through the tongue. */
export function sayRu(s: ChessScene, tongue: Tongue, told: Told): string {
  const last = columnLetters[s.cols - 1];
  const { off, blocked } = told;
  const out = [
    `Доска: ${counted(s.rows, rowRu)} по ${counted(s.cols, cellRu)}, ${shadingRu(s)}. Столбцы обозначены буквами от a до ${last} слева направо, ряды — числами от 1 до ${s.rows} снизу вверх; клетку называют по столбцу и ряду, например b3.`,
  ];
  if (off.length > 0)
    out.push(
      off.length === 1
        ? `Клетка ${off[0]} вырезана из доски.`
        : `Клетки ${listRu(off)} вырезаны из доски.`,
    );
  if (blocked.length > 0)
    out.push(
      `${blocked.length === 1 ? `Клетка ${blocked[0]} закрыта и заштрихована` : `Клетки ${listRu(blocked)} закрыты и заштрихованы`}: на закрытой клетке фигура не стоит, и перепрыгнуть её может только конь.`,
    );
  out.push(told.pieces.length === 0 ? "Фигур на доске нет." : `На доске ${standRu(told.pieces)}.`);
  out.push(...rulesRu([...told.pieces, ...told.goal]));
  if (told.hits) out.push(...hitsRu(told.hits));
  if (s.marks)
    out.push(
      `${capital(listRu(s.marks.map((m) => `клетка ${m.at} отмечена ${m.label === "?" ? "знаком вопроса" : `«${labelOf(tongue, m)}»`}`)))}.`,
    );
  if (s.path) {
    const end = s.path.at(-1)!;
    const mover = s.pieces!.find((p) => p.at === end)!;
    const word = piecesRu[mover.piece];
    const she = word.g === "f";
    out.push(
      `Синяя линия показывает путь ${word.few}, ход за ходом: ${s.path.join(", ")}; там ${she ? "она" : "он"} и стоит. ${she ? "Начала она" : "Начал он"} на ${s.path[0]}, где нарисовано кольцо.`,
    );
  }
  if (told.goal.length > 0)
    out.push(
      `Цель нарисована ${told.beside ? "справа" : "ниже"}: та же доска, на ней ${standRu(told.goal)}.`,
    );
  return out.join(" ");
}
