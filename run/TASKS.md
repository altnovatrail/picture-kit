# TASKS.md — tasks outside an epic of `picture-kit`

Open tasks outside the current epic, each as its body, in Russian.

- Never read whole: a session reads only its own task — `grep -n '^#### T' run/TASKS.md` lists them, `awk '/^#### T01\./{p=1;print;next} /^#### /{p=0} p' run/TASKS.md` gives one body.
- A new task outside an epic goes here as a body, its number the one free when it is written down (RUN.md, Citations). When done, the body leaves for the archive (RUN.md rule 9).

## Tasks outside an epic

#### T12. Навыки курса у сцен галереи

- **Цель:** у каждой сцены 1 класса галереи — один или несколько навыков модуля `olympiad-tasks-1` курса «Олимпиадные задачи», и галерея фильтрует по навыку.
- **Сделать:** `examples/skills.json` — 21 навык 1 класса (id и название, список — из решения spec о модуле 1 класса и `sources/olympiad-tasks-1/topics/` `modules`); поле `skills` в `examples/grades/<kind>.json` рядом с `grade` и `why`; ряд фильтра навыков в `gallery.html` и значок навыка на карточке; тест: у каждой сцены 1 класса — хотя бы один навык из списка, неизвестный навык — ошибка.
- **Как проверить:** `just ci-test`; `just gallery` — фильтр навыков.
- **Разделы:** R03; 3.5.

#### T13. Пробелы видов 1 класса и сцены 1 класса

- **Цель:** виды, на которых рисует 1 класс, без известных пробелов, и в галерее не меньше четырёх сцен 1 класса на каждый вид тем 1 класса.
- **Сделать:** «a orange» в словах `figure` (артикль по слову); зеркальные часы в `clock`; подписи `grid` справа и снизу; группы рядами в `groups`; ориентация точек 2, 3 и 6 в `die`; цвет граней в `cubes`; новые сцены 1 класса с `grade`, `why` и `skills` для видов coins, pyramid, magic, target, gears, clock, calendar, cubes, die, figure, fold, overlay, layers, matchsticks, domino и других, где их меньше четырёх.
- **Как проверить:** `just ci-test` (покрытие изменённых строк ≥ 90%); `just gallery`.
- **Разделы:** 3.2; docs/kinds.md.

#### T14. API решателей тем и первая пачка: groups, coins, countfig

- **Цель:** одно API решателей тем, которым `modules` доказывает ключ любой задачи, и решатели счёта, монет и счёта фигур.
- **Сделать:** `Proof` (`proved`, ответ и прочитанные факты, или кандидаты и почему не решает), `Solver` (имя, виды, вопросы, проверка вопроса и givens, решение), `solvers`, `prove()`, `matches(option, answer)`; `solveBalance` остаётся и входит в `solvers`; решатели `groups`, `coins`, `countfig` с тестами на сценах галереи; правило «неучтённый факт сцены» — решатель называет каждый прочитанный член сцены.
- **Как проверить:** `just ci-test`; пробный потребитель `scripts/consumer` видит новый экспорт.
- **Разделы:** R03; 3.4.

#### T15. Решатели тем: pattern, gaps, gears и parity

- **Цель:** решатели pattern, gaps, gears, parity по API T14, у тем 1 класса, которые на них опираются.
- **Сделать:** решатели с тестами на сценах галереи; перебор с пределом называет предел в комментарии API.
- **Как проверить:** `just ci-test`.
- **Разделы:** R03; 3.4.

#### T16. Решатели тем: shapes, pyramid, magic, target, domino, die

- **Цель:** решатели shapes, pyramid, magic, target, domino, die по API T14, у тем 1 класса, которые на них опираются.
- **Сделать:** решатели с тестами на сценах галереи; перебор с пределом называет предел в комментарии API.
- **Как проверить:** `just ci-test`.
- **Разделы:** R03; 3.4.

#### T17. Решатели тем: grid, commands, pieces, tangram

- **Цель:** решатели grid, commands, pieces, tangram по API T14, у тем 1 класса, которые на них опираются.
- **Сделать:** решатели с тестами на сценах галереи; перебор с пределом называет предел в комментарии API.
- **Как проверить:** `just ci-test`.
- **Разделы:** R03; 3.4.

#### T18. Решатели тем: cubes, figure, fold, overlay, matchsticks

- **Цель:** решатели cubes, figure, fold, overlay, matchsticks по API T14, у тем 1 класса, которые на них опираются.
- **Сделать:** решатели с тестами на сценах галереи; перебор с пределом называет предел в комментарии API.
- **Как проверить:** `just ci-test`.
- **Разделы:** R03; 3.4.

#### T19. Решатели тем: без сцены — order, enumerate, pigeonhole; и calendar, clock

- **Цель:** решатели order, enumerate, pigeonhole, calendar, clock по API T14, у тем 1 класса, которые на них опираются.
- **Сделать:** решатели с тестами на сценах галереи; перебор с пределом называет предел в комментарии API; order, enumerate и pigeonhole читают только givens — сцены у их задач может не быть.
- **Как проверить:** `just ci-test`.
- **Разделы:** R03; 3.4.

#### T20. Выпуск 0.2.0

- **Цель:** `@altnovatrail/picture-kit` 0.2.0 — решатели тем, навыки в галерее, пробелы 1 класса — на GitHub и в npm, его берёт `modules`.
- **Сделать:** по пути T10: PR в `main`, мерж, выпуск по OIDC; `release-verify` файла релиза; следующие выпуски — по мере пачек решателей, если `modules` нужен решатель раньше.
- **Как проверить:** `just -f spec/justfile release-verify` файла релиза; архив в npm байт в байт файл релиза.
- **Разделы:** R01.
