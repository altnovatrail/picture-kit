# DEBT.md — technical debt of `picture-kit`

Table 4 of [RUN.md](../RUN.md): what was put off on purpose, its risk, when to return.

- Never read whole: take the rows the task and its sections name — `grep -n '^| Д1 ' run/DEBT.md` — and those `grep -n` finds by the paths and parts it changes (RUN.md rule 2).
- A row is what a task leaves open (RUN.md rule 9) and holds only what is open: drop a closed part, delete the row once closed.

## Table 4. Technical debt

Numbers are not reused: next — Д4.

| ID | Debt | From | Risk while open | When to return |
|---|---|---|---|---|
| Д1 | Follow-ups of grade 1's tasks no task of grade 1 needs yet: one size for every object, so a pineapple is drawn smaller than a strawberry; the die seen only corner-on, pips small on its side faces, and the check takes either mirror image; at most 6 dice; a thing beside a balance on no pan; `line` with at most 4 marks; gears `turn-of` with 3 answers; `nature.wood` an upright stump, `nature.leaf` two leaves; "juice box", "ear of corn", "paperclip", "backpack", "toward"; cubes with a wholly hidden cube that holds nothing up, and no gap in a row; `how-many-orders` refuses `rules: []`; overlay takes no turned shape in a square and no shape over a fill; gaps still lists `count` among the facts it reads on an unseen line; options of `cubes` have no "front" arrow, so a task names the front in its statement; the caption of a walk in `states` is long for grade 1; `shade` lets a region take the letter of a point, so a region named O that does not use the centre would still be described as "O is its centre" | T50–T53 (triage), E39 | small: a writer of tasks avoids them, or a picture misleads a little | the tasks of grade 2, or a task of grade 1 that needs one |
| Д2 | Russian words left out on purpose: the kinds no official module draws speak English alone and refuse Russian; a label or a card of a thing takes the caller's texts only in kinds that pass their tongue to `wordOf` (balance; the others call it with `"ru"`, so a word that is no name is refused in Russian); `groups` does not widen a holder for a longer Russian label; `textWidth` guesses Cyrillic letters coarsely | T784 spec (E53) | small: a refusal at the module's build, never a silent English word; two long Russian labels side by side may touch | a module that draws such a kind in Russian, or a refusal at the build |
| Д3 | The table of names keeps every Russian nominative apart, not every form: Jon's genitive «Джона» is Jonah's nominative, Pete's «Пита» is Pita's, and Tomás has no entry, since its Russian, «Томас», is Tomas's; `modules`' gate of translations finds a name by the stem its two forms share, so it cannot tell such names apart in a Russian text | T791 spec (E53) | small: two such names in one task could be read as one child; no task of grade 1 names both | a module that names two such children in one task, or a name the gate takes for another |
