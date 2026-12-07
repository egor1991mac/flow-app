# GraphQL API (Apollo Server, эндпоинт `/graphql`)

Схема собирается из `server/src/graph/**/*.gql`. Общие типы — `server/src/graph/schema.gql`.
Карты (`ports`, `endpoints`, `bases`, `repos` конфига, `details` журнала) отдаются скаляром
`JSON`; остальное — типизированные поля.

## Запросы

| Поле | Аргументы | Назначение |
|---|---|---|
| `health` | — | `{ok, home}` |
| `tasks` | — | список задач реестра |
| `task` | `id: String!` | задача |
| `taskStages` | `taskId: String!` | `StagesFile` (0–10, статусы, runs, апрувы) |
| `taskJournal` | `taskId: String!` | хвост `journal.jsonl` + `decisions.jsonl` (по 50) |
| `taskBranches` | `taskId: String!` | ветка и основа по репозиториям со ссылками GitLab |
| `config` | — | конфиг `.orca-flow/config.json` |
| `branchNames` | `parentId: String, part: String` | имена веток основных клонов (heads + origin); с `parentId` — только ветки этой Фичи и `stage`, `part` — подстрока для автокомплита |
| `branchPreview` | `id: String!, type: String!, summary: String, parentId: String` | `{branch, featureBranch, featureExists}` — имена ветки задачи и Фичи тем же `branchName`, что и при создании |
| `intake` | `input: String!` | превью задачи из YouTrack (ссылка или ID) |
| `globalStages` | — | глобальный этап 0 |
| `job` | `id: String!` | `{log, done, code}` фоновой job |
| `search` | `q: String!` | память задач: `{ok, indexed, results[]}`, топ-8 по косинусу |
| `access` | — | общий список доступов из `config.json`: `[{repos, role, login, password}]` |
| `ragflowSettings` | — | `{url, hasKey, datasetIds, defaultPrompt}` из `.orca-flow/ragflow.json`; сам ключ не отдаётся |
| `ragflowDatasets` | — | `{ok, error, datasets: [{id, name, documentCount, chunkCount}]}` — список датасетов RAGFlow через прокси |
| `ragflowRetrieve` | `question: String!` | `{ok, error, chunks: [{content, document, score}]}` — поиск по выбранным в настройках датасетам (`POST /api/v1/retrieval`) |

## Мутации

| Поле | Аргументы | Назначение |
|---|---|---|
| `createTask` | `input: CreateTaskInput!` | создать задачу-план (без копий, веток и пространства), при необходимости авто-Фича; материализация — `startTask`; возвращает `autoFeature` |
| `switchTask` | `input: SwitchTaskInput!` | «просто ветка»: план задачи (`mode:"simple"`, основа ветки); ветка в клоне, TASK.md/AGENTS.md, пространство Orca и терминалы `make dev` — на `startTask` |
| `setStage` | `input: StageInput!` | статус этапа running/passed/failed (`{id, n, status, report}`) |
| `approveStage` | `input: ApproveStageInput!` | апрув фразой «этап N ок» (только после passed) |
| `startTask` | `id: String!, start: Boolean` | без `start` — план; со `start` — фоновая job, возвращает `jobId` |
| `mergeTask` | `id: String!, yes: Boolean` | merge ветки задачи в Фичу |
| `finishTask` | `id: String!, yes: Boolean, dryRun: Boolean` | закрытие; `dryRun` — список гейтов |
| `saveAccess` | `taskId: String, entries: [AccessEntryInput!]!` | записать доступы в `config.json` и пересобрать AGENTS.md: одной задачи при `taskId`, иначе всех активных |
| `saveRagflowSettings` | `url: String!, apiKey: String, datasetIds: [String!]!, defaultPrompt: String` | проверить связку url+ключ пробой к RAGFlow и записать `ragflow.json`; `apiKey: null` — оставить прежний ключ, `defaultPrompt: null` — прежний промпт |

## Форматы ответов

- Мутации возвращают `InvokeResult {ok, output[], error?, err?}` — результат `runCli`.
- `startTask` со `start: true` возвращает `{ok, jobId}`; логи — опрос `job(id)`.
- `search`: `{ok, indexed, results: [{taskId, kind, snippet, score, ts}]}`,
  `kind ∈ task | journal | decision | stage`, отсортировано по `score` (косинус), топ-8.
- `taskBranches`: `[{repo, branch, url, base, baseUrl}]` — ссылки на
  `https://gitlab.realt.by/<группа>/<репо>/-/tree/<ref>`; если remote не похож на URL —
  поля `url`/`baseUrl` пустые, UI показывает текстом.
- `saveAccess`: строка без `role`/`login` — ошибка с номером строки; успех —
  `output: ["сохранено доступов: N; AGENTS.md пересобран у задач: M"]`.
- `ragflowDatasets`: успех только при `code === 0` от RAGFlow; иначе `{ok: false, error: "RAGFlow <code>: <message>", datasets: []}`.
  Без настроек — `error: "RAGFlow не настроен: укажи url и api key"`; повреждённый мастер-ключ —
  `error: "ключ повреждён, введи заново"`. Таймаут запроса — 15 с, редиректы запрещены.
- `saveRagflowSettings`: невалидный url (не http/https) или неуспешная проба
  `GET /api/v1/datasets?page=1&page_size=1` — `{ok: false, error}`, файл не пишется; успех —
  `output: ["настройки RAGFlow сохранены: <url>; датасетов: N"]`.
- `ragflowRetrieve`: без выбранных датасетов — `error: "выбери датасеты RAGFlow в настройках"`,
  пустой вопрос — `error: "пустой вопрос к RAGFlow"`; успех — чанки с текстом, именем документа
  и `similarity`, порядок как у RAGFlow.
- `createTask`/`editTask`/`switchTask`: непустое описание уходит в YouTrack
  (`youtrack issue update --description-file -`); сбой обновления — не ошибка операции,
  а предупреждение в `err[]`.
- `/api/convert` (не GraphQL): `quality` 1–100, `width`/`height` до 20000 (height — только
  с width), `fit ∈ inside|cover|contain|fill|outside`, `effort` 0–6,
  `mode ∈ lossy|lossless|near`, `alphaQuality` 0–100,
  `preset ∈ default|photo|picture|drawing|icon|text`, `chroma ∈ 4:2:0|4:4:4`,
  `kernel ∈ nearest|linear|cubic|mitchell|lanczos2|lanczos3|mks2013|mks2021`,
  `position ∈ centre|north|east|south|west|northeast|southeast|southwest|northwest|entropy|attention`,
  `format ∈ webp|avif`, `rotate ∈ 0|90|180|270`, `sharpen` 0–10, `blur` 0–20;
  флаги `progressive`, `metadata`, `smartSubsample`, `withoutEnlargement`, `autoOrient` — `1`.
  Невалидное значение падает в дефолт, неизвестные параметры игнорируются.
  Ответ — `image/webp` или `image/avif` по `format`.

## Клиент

`web/src/lib/apollo/client.tsx` — `ApolloClient` на `/graphql`; документы операций —
`web/src/lib/graphql/documents.ts`; компоненты ходят через `useQuery`/`useMutation`/`useLazyQuery`.
