# How to add a kind of scene

picture-kit draws the picture of a task from a scene: a JSON object of one kind from a closed list. A program draws it, so the picture shows exactly what the scene says. A generator — a model or an author — writes scenes; it never draws.

## The contract

A kind is a file `src/kinds/<kind>.ts` that exports one `Kind` (`src/kind.ts`):

- `kind` — the name, lowercase, as a scene writes it in `kind`.
- `members` — every member a scene of the kind may have, `kind` among them. `only(...)` refuses any other.
- `check(scene, problems)` — pushes one problem per wrong member, each starting with the member's path (`scales[1].tilt: …`). Words a generator can act on: what is wrong and what is allowed. Check every limit that drawing relies on (counts, sizes, lengths of labels), so that `draw` never fails on a checked scene. When a scene carries `facts` (hidden data the picture does not show, such as weights), check that the drawn parts agree with them.
- `draw(scene, pen)` — draws at the picture's natural size, origin top left, keeping `margin` (12 px) on every side, and returns `{ width, height }`. Widths up to about 640 px; text no smaller than 14 px at that size.
- `describe(scene, tongue)` — the picture in plain words, complete enough to solve the task without the picture: every count, every colour, every label. This is the `alt` and the text a model solves from with no picture. It says what the picture shows, never what a task asks. The tongue, English when none is given, names the language.
- `languages` — the languages the kind speaks, English alone when it names none. A kind that speaks Russian says its words in Russian when `tongue.lang` is `ru`, and draws every word of its own — a caption, a weekday, a rule — in the language of `pen.tongue`, measured as drawn, so that nothing overlaps in either language; its English stays as it was, byte for byte. A text the scene writes of its own that a learner reads as words — a label, a title, a name — goes through `tongue.own` when said and `pen.tongue.own` when drawn; a point's name, a code or a value of an enumeration does not. Its tests say a representative scene in Russian word for word, and draw every example scene in Russian with no word left in Latin letters, in its text or in its picture.

A kind enters the list in `src/kinds/index.ts`, the closed list by which `check` refuses any other kind; a kind that is not there draws nothing.

## Shared parts

A kind uses them as they are; a change to one changes every kind, and comes with its own tests.

- `src/style.ts` — the palette (`colors`, each with `fill`, `dark`, `word`), `ink`, `outline` (2.5), `font`, `textOn`. Flat fills, `ink` outlines of `outline` width, round joins. No gradients, no shadows other than a darker face of the same colour.
- `src/things.ts` — a `Thing`: an object id of `src/objects.ts` (a Noto Emoji), a `ball`, a `shape`, a `card`, a `weight`, `ask` ("?"), `empty`. `checkThing`, `drawThing(pen, thing, cx, cy, size)`, `wordOf`, `count`, `shapePath`.
- `src/pen.ts` — `pen.el(tag, attrs)`, `pen.text(x, y, words, { size, weight, fill, anchor })`, `pen.emoji(code, cx, cy, size)`, `pen.sub()` and `pen.place(sub, x, y, scale)` for a part drawn apart and then placed.
- `src/svg.ts` — `n`, `poly`, `el`; `src/read.ts` — `only`, `list`, `int`, `text`, `oneOf`, `isObj`.
- `src/lang.ts` — the languages and the `Tongue`; `src/ru.ts` — Russian counts (`counted`, `formOf`, `plural`), agreement (`agree`, `coloured`), lists (`listRu`), places (`ordinalRu`), colours and shapes; `src/ru-objects.ts` — the objects' Russian nouns; `src/names.ts` — the table of names. `wordOf(thing, count, lang)` and `count(thing, how, lang)` name a thing in either language, `nounOf` gives its Russian noun.
- `src/words.ts` — `article` puts "a" or "an" before words by their sound ("an orange ball", "a unicorn", "an 8 by 3 rectangle"), and `capital` starts a sentence. `describe` writes no bare "a" before a word it does not know in advance — a colour, an object, a number, a label —, but `article(...)`.

The library runs wherever JavaScript does: nothing under `src/` imports a module of Node or uses the DOM, which the type check of `tsconfig.build.json` holds, since it sees neither.

## Objects

An object of `src/objects.ts` is an id, the code of its picture and its word, singular and plural, and its Russian noun in `src/ru-objects.ts` under the same id. Its emoji's SVG is in `src/noto.ts`, which `just noto` writes from Noto Emoji at the commit `scripts/noto.ts` pins: a new object is added to the list, then `just noto` writes the module and `NOTICE` again. Neither is edited by hand, and `ci-lint` fails unless both are what Noto Emoji gives.

Where no emoji reads as the thing — a child sees something else, or there is none —, the package draws it: an SVG file of 128 by 128 in `src/own.ts`, in the palette and with `ink` outlines, under a code that opens with `own-`, which the object's entry names. Look at it at 46 px, the size of a thing in a row.

A new kind, thing, member, value or export gives the next minor version, a redraw a patch: while the major is 0, set the next line in `RELEASE_LINE` of `.github/workflows/release.yml` in the change that brings it.

## Exact by construction

- Every counted thing is drawn by a loop over the scene's count, each in a place of its own, whole and unhidden; nothing overlaps a counted thing.
- Colours come only from the palette, so that a statement can name them.
- The answer is never written on the picture; the place a question asks about is `ask` ("?").
- The same scene always gives the same bytes: no randomness, no time, no environment.
- No text overlaps other text: a clock's numbers stand each as near its hour marks as its box lets it, so that 11, 12 and 1 keep apart at every size, and in a mirror. Its hour hand is short, wide and red, its minute hand long, thin and ink, and both lie under the numbers, each number in a white rim: half past five never looks like half past six, and no hand hides the number it points at.
- A picture is read one way, by a child too. What a holder holds lies whole inside it, below a box's or a basket's rim, and a holder grows rather than letting a thing out; holders of a kind in one scene are drawn the same size, so that none looks like more; loose things stand clear of every holder. A dart lies whole inside the ring or part it scored, a cloud inside its half of a domino, a clasp is drawn in lines of metal, not as a bead, and wheels set apart stand plainly apart. The balances of a scene are drawn the same size, their pivots at one height and their feet at one depth, tipped or level; a pan hangs by two straight strings from the hook at the beam's end to the ends of its rim, the hook about a thing's height above the top row of things, the rim only a little wider than its rows, and its things stand within the rim, in front of the strings, as a child would draw them; and a tipped beam leans far enough that the lower pan shows at a glance, while no pan comes within 8 px of the stand's pole. A white ball has its darker face below, never an empty ring. A turn is drawn as the part of a circle it sweeps, never in degrees, and the scenes of one picture of choices share one scale, so that size reads as size.
- A picture keeps within 640 px: groups put their holders on more lines when one would be wider — drawn a little smaller first, down to 0.8 —, and their words name them left to right, line by line from the top.

## What some members mean

A task's statement leans on these meanings; the words say what a model needs of them.

- `commands`: an arrow moves the walker one cell the way it points; `step` moves it one cell the way it faces, `jump` two cells, over the cell ahead and whatever stands on it, and `turn-left` and `turn-right` turn it a quarter in place. The jump's tile shows a hop from a cell over the next, a bar on it, to the cell after. `board.walls` stand on the edge two cells share: no move passes a wall, a jump neither, and a drawn path goes round them.
- `line`: `unseen`, for a fence, a row or a strip, puts dots in one gap: the line goes on there, its middle not shown, so that a task asks how many posts or gaps there are and the picture does not count them. `count` or `things` are the points drawn; the words say how many show at each end and never a count of the whole line. A `log` takes `of: "card"`: a flat strip of card with the lines its cuts follow. A flag in a row stands with its pole on its place, so that a gap is measured from pole to pole. The unseen gap is drawn wider and carries no measure, and the others are equal. In a row, a thing labelled "?" — a house with "?" over it — is a place a task fills, as a question mark is.
- `fold`: `holes` holds up to six in a sheet folded or drawn in steps, and up to eight in an open one, `show` "unfolded" with no `folds`, an option that two holes through two folds, or one through three, make.
- `gears`: a ring of wheels that locks, with an odd number of meshes and crossed belts round it, is drawn: a gear set apart from the others — the first, or one with a gap — is turned so that every tooth fits, and teeth that no turn can fit, as round some even rings, are refused. The words name each wheel and each mesh, never whether a train turns: a task's solver decides. Such a train shows one arrow at most, the way it is pushed.
- `calendar`: `askWeekdays`, on a month page, shows "?" in place of the names above those columns, as a torn-off sheet's `ask` does in place of its weekday; the words then name every column by its place, never by its weekday.
- `groups`: a box whose things stand in `rows` is a box seen from above, a cell for each thing inside its walls, the rows from the top. A group whose `holder` is `fence` is a fence with a "?" on it, always one size, its `items` `[]`: it hides what stands behind it, so neither the picture nor its words say what or how many — the statement says it.
- `grid`: `walls` on a sheet whose cells are empty are its cuts: a piece is the cells the walls do not part, and a wall runs on until it parts the sheet, never along its edge.
- `puzzlegrid`: a grid of rule `match` is the table of who has what, square: `names`, the children, stand left of its rows and `items`, things or short words, above its columns, so that each child has exactly one item; the clues are the statement's words. A statement's table is empty, as the solver requires; a solution's picture may hold ticks, `{"tick": true}`, and crosses, `{"cross": true}`, at most one tick in a line and room left for the tick of every line without one. `second`, for three or four children, is a second list, none of it in `items`: the picture is two tables side by side, the names once on the left, a row of `cells` holds the places under `items` and then those under `second`, and ticks keep their rule in each table apart. A list of words too wide for the narrower columns stands in two lines, every other word lower, rather than written small.
- `map`: `labels: false` leaves out the names beside dots and things, for a task whose picture should not name them; a circle keeps the name inside it, and the words name every place as ever.
- `choices`: the options stand in one row of small cells while that keeps each legible; strips of commands that one row would shrink stand in fewer columns, down to one strip a line, the count of a repeat never smaller than the options' letters. `unit`, for options that are all pieces, is the side of a square of the task's own picture, as the package's `unitOf` gives it for that picture's scene — square tiles or a board of pieces —: the pieces stand in one row, with squares of that side, the size of the hole they fill, or of the largest smaller side at which the row keeps within 640 px, so that on a phone the options stand near the picture they answer. Where a row's squares would be under 28 px, too small to count, the pieces stand in more rows, at the side given or the one the widest piece fits.
- `die`: `standard` is the die of a shop: opposite faces add up to 7, and 1, 2 and 3 run anticlockwise round their corner. The check refuses the mirror image, which a child who holds a die beside the picture would find wrong; a die without `standard` may be numbered any way.
- `net`: the squares show the side that is outside once folded. `maybe`, on a net, is a shape of six squares that hold together edge to edge and may not fold into a cube: the words call it a shape of 6 squares, never saying whether it is a net, so that the options of "which folds into the cube?" give nothing away. No words say which faces are opposite; `standard` alone says that opposite faces add up to 7.
- `clock`: the words say where the hands point, never the time they show, since a task may ask it; digits under a clock are said as written.
- `motion`: `rate` `"each"` writes what a mover goes, and a current, as "4 m each minute", never as a speed, over arrows as long as the words, all of one length: an arrow shows the way, not how far. A road `open` `"left"`, `"right"` or `"both"` runs on past its places there, fading out: a mover goes on past that end, and one place is enough.
- `states`: the caption beneath a diagram says what a walk writes — the letters or the colours of its states, its arrows' labels, the pictures of a strip. A walk through pictures with no strip writes nothing, and its caption says only that each step follows one arrow.
- `views`: the empty squares of a view are drawn before the filled ones, so that a filled square's outline is whole.

## A topic's solver

A kind may have a topic's solver, `src/solve/<kind>.ts`, which proves a task's key from the scene (`docs/architecture.md` describes the API). Its `facts(scene)` names, by path, every member of a scene that shows a fact — a count, a value, a point —, and every proof names in `reads` each member it read; the gate refuses a task whose scene shows a fact no read covers. A new member of a kind that shows a fact enters its solver's `facts`, and the solver reads it or refuses the question, so that no picture shows what its task does not need. A kind's own reading of a scene is exported from the kind's file and called by the solver, never written twice: countfig's counting of its `facts`, the trains of `gears`, the overlaps of `layers`, `rolled` and `fold` of `net`, `unfold` of `fold`, `together` of `overlay`, the picture of `cubes`, triangle by triangle, and the digits' matches of `matchsticks`. These exports are the package's own: `src/index.ts` does not export them.

## Tests and examples

- `test/<kind>.test.ts` (`node --test`): a good scene passes `check` and renders; each limit refuses with its path; counts in the SVG equal the scene's (count `<use href="#e<code>"` for emoji, by `uses` of `test/uses.ts`); `describe` says the counts. A test imports what tests share from `test/uses.ts`, never from another test file, which would run that file's tests again.
- `examples/scenes/<kind>.json` — a list of example scenes, each a different situation from an olympiad task (different objects, colours, sizes, edge cases), all passing `check`; `examples/grades/<kind>.json` — for each scene, in the same order, the grade whose tasks it suits and why, `{ "grade": 2, "why": "…" }`, and, for a grade whose module `examples/skills.json` names, the skills of that module whose tasks it suits, `"skills": ["coins"]`: at least one, and at least four scenes for each skill.
- Look at them: `just gallery` draws every example scene into `gallery/` and serves it at `http://127.0.0.1:5180/`, with a filter by kind, by grade and by a skill of the grade chosen.
- `just ci-lint` and `just ci-test` stay green.
