# RUN.md — work plan of picture-kit

What picture-kit does, does not do and has still to decide — [docs/architecture.md](docs/architecture.md); why — [docs/decisions.md](docs/decisions.md). The platform is in `spec/`, a submodule at tag v0.23.2: the component's card — the one in `spec/docs/architecture.md` whose heading names `picture-kit`; the order of repositories — `spec/docs/repositories.md`; learners' data and law — `spec/docs/privacy.md`; the platform's decisions — `spec/docs/decisions.md`. Small tasks, one at a time, each reviewed by the author; only the current epic is in detail. The first epic details the component by its card: no code, it decides what to build. Other tables, each a file opening with its rules: 2, epics for later — [run/EPICS.md](run/EPICS.md); 3, questions to the author — [run/QUESTIONS.md](run/QUESTIONS.md); 4, debt — [run/DEBT.md](run/DEBT.md). Open tasks outside an epic — [run/TASKS.md](run/TASKS.md).

Language: rules and tables in English, terse, for the session; the bodies of tasks in table 1 and in `run/TASKS.md` in Russian — the author writes and reviews them.

## Rules

A task starts with «Выполни задачу T01 из RUN.md» in a new session in the devcontainer. One task — one session: the hook `UserPromptSubmit` of [.claude/settings.json](.claude/settings.json) — `spec/tools/session/` — stops «Выполни задачу T…» or «планируй T…» of another task in the same session and names `/clear`; the same task passes.

1. Do only the named task; touch other tasks' files only where it requires.
2. Read first: [CLAUDE.md](CLAUDE.md) with the rules it imports (RULES.md of `spec/`), the task — in table 1, or only its own body of `run/TASKS.md` (its opening says how) —, what it names — its own and spec's —, [docs/decisions.md](docs/decisions.md).
   - Conflict with the documents or something missing — stop and ask; never guess.
   - A gap in the component itself — a point of what is still to decide in [docs/architecture.md](docs/architecture.md). A gap across repositories — a row of [run/QUESTIONS.md](run/QUESTIONS.md) whose question opens with the mark «В реестр spec»: spec's session finds it on `main`, and it gets its О-, П- or Т- number once the author decides it there.
   - From `run/DEBT.md` and `run/QUESTIONS.md` take only the rows the task and its sections name and those `grep -n` finds by the paths and parts it changes.
3. **Devcontainer only.** If `NOVATRAIL_DEVCONTAINER` is not `1`, stop before the first edit and ask to reopen in the container; "only documents" is no reason to go on. If `spec/` is empty, ask for `git submodule update --init`. Exception: a cloud session the author started for the task runs the checks it can reach, and its report names each one that did not run.
4. Outside this repository — editing `spec` or other repositories, their settings, anything that costs money — only after a warning (what, where, cost) and the author's confirmation. `spec/` is read only here; a task of its own moves it to a new tag.
   - Exception, no confirmation: the task's checks — browser: Playwright in the devcontainer, custom-token sign-in of a stand-in user on the dev project; AI: the `tutor` stub in `api` dev mode. A real AI call only where the task checks the model's words: dev key under the author's spend limit at the provider, within the task's ceiling, or with confirmation where it has none; «Сделано» names the provider, the calls and the cost.
   - Nothing on devices: engines are Chromium, WebKit and Firefox in CI; what only a device shows — pen, device voices, VoiceOver and TalkBack, the home screen — stays a row of [run/DEBT.md](run/DEBT.md) until the author decides otherwise.
5. A fact no run checks — a law, terms, a price, a page with no version — from the primary source, with quote and date read, as a record of [docs/sources.md](docs/sources.md), kept by its opening; documentation or code at a version or commit — a link beside the claim; NovaTrail's and MathTrail's files — git at a commit. What is not confirmed is not stated: it becomes an open question.
6. End with the checks of what the task changed. Documents: `just -f spec/justfile docs-check-repo` — relative links lead to existing files and headings; the rule of citations of `spec/RULES.md` holds; each О-, П-, Т- and each record of spec cited — `sources 2.3 spec`, `measurements 1.4 spec` — exists in `spec/` at its tag, and own records exist, but for records cited in the archives `docs/plan/`, which keep citing a removed one; R numbers in the headings of the log have no gaps or repeats and the log's opening names the next free one; numbers В in [run/QUESTIONS.md](run/QUESTIONS.md) and Д in [run/DEBT.md](run/DEBT.md) do not repeat and the next free one is above each. If the tag of `spec` is older than this check, check the same by hand.

   Then `/code-review high`, one round: fix the findings, do not rerun. A small change may skip the review even if «Как проверить» names it.
7. Do not commit: the author commits after review. A run of spec's orchestrator, «Сделай эпик E…», is the author's word otherwise: its executor works by the contract `spec/tools/orchestrator/executor.md` — commits, pushes and opens the pull request, never merges.
8. End with a short report in Russian: what was done, files, how to check, what the review found or why there was none, what is open and what goes «в реестр spec».
9. When done: table 1 `[ ]` → `[x]`; append to the body «Сделано (дата)» — one line, what was done and its pull request, which says how it was checked; where the author commits after review, the report says it. What stays open is rows, not text: a question for the author, of [run/QUESTIONS.md](run/QUESTIONS.md); what is put off, of [run/DEBT.md](run/DEBT.md).
   - Then move the body verbatim, relative links fixed, to the epic archive `docs/plan/<epic>.md`, with a gist sentence — an unheaded list item at the start of the receiving section: «T01 — сделана <дата>: <итог одной фразой>». Neither stays here, and a search by heading finds one body, in the archive.
   - A task outside an epic leaves `run/TASKS.md` for the current epic's archive, section «Задачи вне эпика, сделанные за его время»; with no current epic, to the last done epic's archive, section «Задачи вне эпика, сделанные после него».
10. Language, by `spec/RULES.md`: this plan and `run/` in English, the bodies of tasks, the epic archives `docs/plan/` and the reports in Russian; `docs/` in English; README, CLAUDE.md, AGENTS.md, code, comments, schema descriptions, prompts and normative texts for authors in English; commit messages and a pull request's title and description in English and terse, for the session, never a copy of the report.
11. A task larger than one review (≈ 30–60 minutes of reading): propose a split before starting.
12. Before a new task, close the findings on the previous one, once SonarCloud, CodeQL and Scorecard run here; an allowed departure from rule 1. SonarCloud sees merged code: its verdict on the previous task is in [New Code](https://sonarcloud.io/summary/new_code?id=altnovatrail_picture-kit); CodeQL and Scorecard — the Security tab, `gh api 'repos/altnovatrail/picture-kit/code-scanning/alerts?state=open'`. Fix in code first; "false positive" is the last resort, with the reason in words; what a change cannot close stays open — shared reasons in spec's log, own ones in this log. Never skip silently. Report these fixes in a separate paragraph: the author commits them apart from the task.

**Statuses:** `[ ]` not started; `[x]` done, the executor marks it; `[-]` not done — the author's decision, reason in the task; `[?]` deferred — the author's decision, reason and when to return in the task. A task that fails the author's review returns to `[ ]` with what to fix.

**Who:** «Claude» — the executor does it, the author reviews; «Claude, проверяю я» — texts the author reads line by line; «я + Claude» — the author does some steps: decisions, sign-ins, GitHub settings, confirmations by rule 4.

**Plan:** «да» — plan mode first: decisions missing from the documents, or larger than one review (rule 11); «—» — run at once.

**Task body** (Russian): «Цель», «Сделать», «Как проверить», «Разделы»; as needed «Не делать», «Решить при планировании», «Мой шаг», «Стоимость», «Риски»; from planning «Почему», «Решено автором (дата)», «Выяснилось при планировании»; when done «Сделано (дата)» (rule 9).

**Citations** — by `spec/RULES.md`: a task's number and a dated line stand only here, in `run/` and in `docs/plan/`; outside them a text cites no decision and no section, and only a fact no run checks, or a measurement, cites its record — `sources 1.1` or `measurements 1.1`, spec's `sources 2.3 spec`. spec's open questions — «Т-22», «П-7», «О-2» — stand anywhere: the repository keeps no registers. A task — «T03», from another repository «T03 picture-kit»; one not here is in `run/TASKS.md` or an archive: `grep -n '^#### T03\.' RUN.md run/TASKS.md docs/plan/*.md`. Task numbers are global and never reused: take the one free when writing it down.

## Epics

- **Table 1** is the current epic: its tasks in detail, run one at a time.
- **Next epic.** Once table 1 is all checked, the author picks the next epic from [run/EPICS.md](run/EPICS.md) and splits it with Claude in plan mode into tasks of one review each, into table 1 and this file.
- **A done epic** goes to `docs/plan/<epic>.md`: bodies and gist sentences are there already (rule 9); move its description and table of tasks verbatim; questions and debt stay in `run/`; until the next epic, table 1 reads «Current epic — none» and names it as the last done epic; measure the epic's sessions — `just -f spec/justfile tokens-report --since <first day of the epic> --row` — as a row of the table of measurements of `docs/measurements.md`, which the first measurement starts, by the model of `spec/docs/measurements.md`; a new analysis once the measurement passes spec's threshold for one. Never read an archive whole: take the task cited.

## Table 1. Current epic — E1. Детализация

**Результат:**
- каждый пункт «Решить при детализации» из карточки в `spec/docs/architecture.md` решён: в [docs/decisions.md](docs/decisions.md) — запись с тем, почему и что отвергнуто, а решённое — в устройство [docs/architecture.md](docs/architecture.md);
- вопросы, которые выходят за этот репозиторий, переданы «в реестр spec» ([run/QUESTIONS.md](run/QUESTIONS.md));
- следующий эпик — первый код или ещё что-то — предложен в [run/EPICS.md](run/EPICS.md).

Кода в эпике нет.

| Статус | ID | Задача | Кто | План | Зависит от |
|---|---|---|---|---|---|
| [ ] | T01 | Как картинка доходит до ученика (Т-43) | Claude, проверяю я | да | — |
| [ ] | T02 | Где живёт договор сцены | Claude, проверяю я | да | — |
| [ ] | T03 | Язык слов | Claude, проверяю я | да | T02 |
| [ ] | T04 | Текст в картинке | Claude, проверяю я | да | T01 |
| [ ] | T05 | Тёмная тема | Claude, проверяю я | да | T01 |
| [ ] | T06 | Решатели тем | Claude, проверяю я | да | T02 |
| [ ] | T07 | Как вид или предмет входит в список | Claude, проверяю я | да | T02 |
| [ ] | T08 | Итог детализации | Claude, проверяю я | нет | T01–T07 |

**Почему такой порядок.** T01 и T02 ни от чего не зависят и задают остальное. От T01 — каким путём картинка попадает к ученику — зависят шрифт (T04) и тема (T05): файл, нарисованный при сборке, и картинка, нарисованная на устройстве, могут разное. От T02 — где описана сцена — зависят слова (T03), место решателей (T06) и то, как в список входит новый вид (T07). T08 сводит всё.

## Epic E1. Детализация

**Почему эпик такой.** Репозиторий заведён раньше своего кода: детализация начинается с документов. Пункты «Решить при детализации» из карточки — то, с чего начинается работа здесь.

**Не входит:** код, CI и релизы — их порядок задаст следующий эпик.

#### T01. Как картинка доходит до ученика (Т-43)

- **Цель:** решено, в каком виде картинка задачи модуля попадает к ученику: PNG, нарисованный при сборке модуля, SVG как медиа формата или сцена в задаче, которую рисует устройство.
- **Сделать:**
  - варианты — с тем, что говорит формат модуля о медиа, и с тем, что каждый вариант требует от CI `modules`, от `module-kit` и от `app`;
  - рекомендация; решение автора — запись в docs/decisions.md; вопрос общий для нескольких репозиториев, поэтому ответ уходит строкой «В реестр spec» к Т-43;
  - пункт 2.1 в docs/architecture.md — решённым в устройство.
- **Решить при планировании:** какой вариант для первых картинок и какой — когда задачи пишет генератор.
- **Как проверить:** в docs/architecture.md путь картинки описан, в run/QUESTIONS.md — строка к Т-43.
- **Разделы:** карточка picture-kit в spec; Т-43; 2.1.

#### T02. Где живёт договор сцены

- **Цель:** решено, где описаны виды сцен, их поля и пределы, список предметов и слова цветов.
- **Сделать:**
  - варианты: JSON Schema в spec рядом с форматом модуля или собственные типы и проверки пакета; что из проверок схема сказать не может;
  - рекомендация; решение автора — запись в docs/decisions.md; если договор уходит в spec — строка «В реестр spec»;
  - пункт 2.2 — решённым в устройство.
- **Решить при планировании:** где договор и кто его версионирует.
- **Как проверить:** в docs/architecture.md названо место договора и его версия.
- **Разделы:** карточка picture-kit в spec; 2.2.

#### T03. Язык слов

- **Цель:** решено, на каком языке текстовая альтернатива и надписи картинки и где переводятся слова предметов, цветов и видов.
- **Сделать:**
  - варианты: язык объяснений модуля, общие правила слов интерфейса, слова в пакете или в сцене;
  - рекомендация; решение автора — запись в docs/decisions.md;
  - пункт 2.3 — решённым в устройство.
- **Решить при планировании:** какие языки нужны первыми.
- **Как проверить:** в docs/architecture.md сказано, откуда берутся слова на каждом языке.
- **Разделы:** карточка picture-kit в spec; 2.3.

#### T04. Текст в картинке

- **Цель:** решено, каким шрифтом рисуются числа и надписи картинки, одинаково на любом устройстве.
- **Сделать:**
  - варианты по ответу T01: шрифт внутри SVG, буквы контурами, шрифт страницы; лицензия шрифта — ссылкой на его версию;
  - рекомендация; решение автора — запись в docs/decisions.md;
  - пункт 2.4 — решённым в устройство.
- **Решить при планировании:** какой шрифт.
- **Как проверить:** в docs/architecture.md назван шрифт и как он попадает в картинку.
- **Разделы:** 2.1, 2.4.

#### T05. Тёмная тема

- **Цель:** решено, как картинка выглядит в тёмной теме `app`.
- **Сделать:**
  - варианты по ответу T01: своя белая подложка или цвета темы; цвета несут слова, поэтому тема меняет тон, но не имя цвета;
  - рекомендация; решение автора — запись в docs/decisions.md;
  - пункт 2.5 — решённым в устройство.
- **Решить при планировании:** подложка или цвета темы.
- **Как проверить:** в docs/architecture.md описан вид картинки в обеих темах.
- **Разделы:** 2.1, 2.5.

#### T06. Решатели тем

- **Цель:** решено, где живёт решатель темы — например, весов — рядом с видом в пакете или рядом с темой в модуле.
- **Сделать:**
  - варианты: в пакете, в модуле как данные или код, в генераторе задач; модуль — данные, не код;
  - рекомендация; решение автора — запись в docs/decisions.md;
  - пункт 2.6 — решённым в устройство.
- **Решить при планировании:** место решателей.
- **Как проверить:** в docs/architecture.md сказано, кто доказывает ключ задачи по сцене.
- **Разделы:** 2.2, 2.6.

#### T07. Как вид или предмет входит в список

- **Цель:** решено, что нужно новому виду сцены или предмету, чтобы войти в список, и какая это версия пакета.
- **Сделать:**
  - варианты: что входит вместе с видом — примеры, тесты, слова; какой номер версии;
  - рекомендация; решение автора — запись в docs/decisions.md;
  - пункт 2.7 — решённым в устройство.
- **Решить при планировании:** правила входа в список.
- **Как проверить:** в docs/architecture.md описан путь нового вида и предмета.
- **Разделы:** 2.2, 2.7.

#### T08. Итог детализации

- **Цель:** детализация закрыта.
- **Сделать:** docs/architecture.md читается целиком, вопросы «В реестр spec» переданы, следующий эпик — первый код и первый выпуск — предложен в run/EPICS.md.
- **Как проверить:** раздел 2 docs/architecture.md пуст, решённое — в разделе 3.
- **Разделы:** весь docs/architecture.md.
