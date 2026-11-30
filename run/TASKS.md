# TASKS.md — tasks outside an epic of `picture-kit`

Open tasks outside the current epic, each as its body, in Russian.

- Never read whole: a session reads only its own task — `grep -n '^#### T' run/TASKS.md` lists them, `awk '/^#### T01\./{p=1;print;next} /^#### /{p=0} p' run/TASKS.md` gives one body.
- A new task outside an epic goes here as a body, its number the one free when it is written down (RUN.md, Citations). When done, the body leaves for the archive (RUN.md rule 9).

## Tasks outside an epic

#### T23. API решателей: варианты и задачи без сцены; без копий видов

- **Цель:** решатель получает сами варианты задачи и решает задачу без сцены, если умеет; ни один решатель не повторяет внутренностей вида.
- **Сделать:** `checkTask` и `prove` передают решателю варианты задачи и сцены вариантов-картинок — копии в `among`, `givens.options`, `givens.choices`, `question.choices` уходят; задачу без сцены принимает или отвергает `check` самого решателя; виды отдают то, что решатели сейчас копируют: зацепления шестерёнок, перекрытия слоёв, `unfold` и `together`, треугольники кубиков, цифры спичек; лабиринт 3 галереи `grid` — проходимый.
- **Как проверить:** `just ci`; примеры тем `modules` доказываются через `checkTask` все, без обходов.
- **Разделы:** R03.

#### T20. Выпуск 0.2.0

- **Цель:** `@altnovatrail/picture-kit` 0.2.0 — решатели тем, навыки в галерее, пробелы 1 класса — на GitHub и в npm, его берёт `modules`.
- **Сделать:** по пути T10: PR в `main`, мерж, выпуск по OIDC; `release-verify` файла релиза; следующие выпуски — по мере пачек решателей, если `modules` нужен решатель раньше.
- **Как проверить:** `just -f spec/justfile release-verify` файла релиза; архив в npm байт в байт файл релиза.
- **Разделы:** R01.
