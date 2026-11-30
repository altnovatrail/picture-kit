# TASKS.md — tasks outside an epic of `picture-kit`

Open tasks outside the current epic, each as its body, in Russian.

- Never read whole: a session reads only its own task — `grep -n '^#### T' run/TASKS.md` lists them, `awk '/^#### T01\./{p=1;print;next} /^#### /{p=0} p' run/TASKS.md` gives one body.
- A new task outside an epic goes here as a body, its number the one free when it is written down (RUN.md, Citations). When done, the body leaves for the archive (RUN.md rule 9).

## Tasks outside an epic

#### T51. Варианты-картинки в масштабе сцены

- **Цель:** варианты `choices` читаются: число повторов в рамке программы видно, а детали рядом с полом нарисованы в его масштабе.
- **Сделать:** `src/kinds/choices.ts` — ячейка варианта по форме вариантов (длинные полоски команд — по одной в ряд или в два ряда), нижний предел масштаба, при котором число повторов рамки `commands` не мельче подписи; подсказка масштаба `unit` от сцены условия (клетка пола `pieces`), чтобы детали вариантов были в том же масштабе, что пол. Тесты вида и решателей, что читают `choices`.
- **Как проверить:** `just ci-lint`, `just ci-test` (≥ 90 % изменённых строк); картинки глазами — варианты `paths-bear-honey-up-then-frame`, `paths-turtle-strawberry-program`, `pieces-wall-zigzag-hole`, `pieces-garden-path-hole` из `modules`.
- **Разделы:** `docs/kinds.md`.

#### T52. Весы: ряды на чашах и наклон

- **Цель:** предметы на чаше не пересекают нити, двое весов одной сцены одного размера, а какая чаша ниже, видно с первого взгляда.
- **Сделать:** `src/kinds/balance.ts` — нити от концов коромысла шире чаши, высота подвеса по числу рядов, так что каждый ряд внутри нитей; двое весов сцены в одном масштабе; наклон коромысла и разница высот чаш больше нынешней (в `modules` трое из четырёх слепых решателей прочли наклон вправо наоборот в `balance-four-red-balls` и `balance-light-green-ball`). Тесты вида.
- **Как проверить:** `just ci-lint`, `just ci-test` (≥ 90 % изменённых строк); картинки глазами — `balance-pineapples-strawberries`, `balance-carrots-rabbit`, `balance-teapot-cups-spoons`, `balance-four-red-balls`, `balance-light-green-ball`.
- **Разделы:** `docs/kinds.md`.

#### T53. Белый шар, подписи карты, «pair of»

- **Цель:** мелкие правки картинок, на которые наткнулись задачи 1 класса.
- **Сделать:** белый шар — с серой тенью или тёмным нижним серпом, не пустое кольцо (`src/kinds/things.ts`); карта — подписи точек и предметов можно скрыть на картинке (`labels: false`), alt по-прежнему называет их (`src/kinds/map.ts`); слова предметов без «pair of», которое читается двояко: scissors, cherries, glasses, socks, gloves (`src/objects.ts`), с формами числа. Тесты.
- **Как проверить:** `just ci-lint`, `just ci-test` (≥ 90 % изменённых строк); картинки глазами — решение `alternation-bracelet-red-white`, карты `enumeration-tent-house-castle`; alt `paths-rabbit-rooms`, `enumeration-pet-photos`.
- **Разделы:** `docs/kinds.md`.
