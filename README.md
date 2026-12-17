# daas-frontend

Веб-клиент Documentation as a Service. Стек: React 19, TypeScript, Vite. Сборка отдаётся nginx.

## Слои

Зависимости идут в одну сторону:

```text
экран
  -> клиент API
  -> состояние холста
    -> сборка холста
      -> раскладка ELK
  -> панель сервиса
    -> разбор Markdown
      -> диаграммы Mermaid
    -> поток событий
```

Экран разбирает маршрут и вызывает клиент. Клиент не знает про вёрстку. Раскладка не ходит в сеть и не зависит от React. Сборка холста один раз превращает JSON графа в узлы и одну линию на пару. Панель сервиса читает паспорт, разделы и версии и рисует Markdown только для чтения. Поток событий живёт отдельно от раскладки: протухший `Last-Event-ID` заново запрашивает граф. Типы ответов лежат в `src/api/types.ts` и повторяют схемы OpenAPI вручную, без генератора. Тест читает пример из закреплённой спеки и проверяет его типом.

Стек: React 19, TypeScript (`strict: true`), Vite, `react-router` 7, `@xyflow/react` 12, `elkjs` 0.9, `mermaid` 13.

Сейчас в репозитории:

- `src/main.tsx`, `src/App.tsx`: точка входа и маршруты
- `src/screens/GraphScreen.tsx`: маршрут `/`, холст графа на `@xyflow/react`
- `src/components/TenantSelector.tsx`: селектор тенанта в шапке
- `src/screens/CreateTenant.tsx`: форма создания тенанта
- `src/screens/CreateService.tsx`: форма добавления сервиса
- `src/screens/`: поиск
- `src/screens/admin/`: задачи, карточка задачи, очередь ошибок, заглушки, правка сервиса и тенанта
- `src/components/NodePanel.tsx`: панель сервиса, табы и документация только для чтения
- `src/api/client.ts`: пути `` `/api/v1/...` `` и запросы к `VITE_API_BASE_URL`
- `src/api/types.ts`: типы ответов и проверки формы
- `src/graph/layout.ts`: ортогональная раскладка ELK, базы внутри сервиса
- `src/graph/edges.ts`: одна линия на пару, бейдж и `ui_state`
- `src/graph/nodes.ts`: классы узла, подписи, чужой тенант и устаревание
- `src/graph/canvas.ts`, `src/graph/state.ts`: сборка холста и перетаскивание без нового ELK
- `src/lib/tenant.ts`: ключ `daas.tenantId` в `localStorage` и проверка имени тенанта
- `src/lib/service.ts`: проверка полей сервиса перед POST
- `src/lib/markdown.tsx`, `src/lib/markdown-parse.ts`: заголовки, таблицы, callout, код и кросс-ссылки
- `src/lib/source-ref.ts`: ссылка на файл и строки в репозитории
- `src/lib/history.ts`: версии раздела по `commit_sha`
- `src/lib/events.ts`: поток `/api/v1/events` и `daas.lastEventId`
- `src/lib/mermaid.ts`: `mermaid.parse` до отрисовки, svg или русское сообщение об ошибке

Покрытие unit-тестов: 80% строк в `src/api`, `src/graph` и `src/lib`.

## Переменные

| Имя | По умолчанию | Назначение |
| --- | --- | --- |
| VITE_API_BASE_URL | `/api/v1` | Базовый URL API. Vite подставляет значение при сборке. |

Секретов нет. Авторизации нет. Пример без значений секретов: `.env.example`.

Идентификатор последнего события SSE хранится в `sessionStorage` по ключу `daas.lastEventId`. Это не секрет и не переменная сборки.

## Локальный запуск

Нужен Node.js 22.

```bash
npm ci
npm run dev
```

Проверки:

```bash
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run build
```

`npm run lint` запускает ESLint (`typescript-eslint` recommended и `eslint-config-prettier`) и Prettier (одинарные кавычки, ширина 100). `npm run typecheck` это `tsc --noEmit` со `strict: true`. `npm test` сначала запускает Vitest с порогом покрытия, затем отдельно `src/graph/graph-500.timing.test.ts`: один воркер, без coverage, раскладка 500 узлов и 700 рёбер строго быстрее 3000 мс. Для сверки примеров OpenAPI каталог `spec/` должен существовать (команда клонирования ниже). `npm run test:e2e` собирает приложение и открывает маршрут `/` в Playwright.

## Сверка контрактов

Файл `spec.lock` закрепляет спеку: репозиторий `https://github.com/t1menar/daas-infra.git`, тег `spec-v1.0` (коммит `95d3278ab1b2dfa1509241699e6b233b986696ac`).

Клон спеки в git этого репозитория не входит. Для локальной проверки его кладут в каталог `spec/`:

```bash
git clone --depth 1 --branch spec-v1.0 https://github.com/t1menar/daas-infra.git spec
bash scripts/check-contracts.sh
```

Скрипт читает строки вида `` `/api/v1/...` `` из `src/api/client.ts` и сверяет их с путями `spec/docs/contracts/openapi/daas-core.yaml`. Путь, которого нет в OpenAPI, завершает проверку с ошибкой. Скрипт вызывает `python3` и `diff`.

## Образ

Dockerfile multi-stage. Стадия сборки: `node:22-alpine`, `npm ci` и `npm run build`. Стадия runtime: `nginx:1.27-alpine`. Процесс слушает порт 8080 от пользователя `daas` (uid 10001). В `nginx.conf`: `pid /tmp/nginx.pid`, временные каталоги `client_body`, `proxy`, `fastcgi`, `uwsgi` и `scgi` в `/tmp`. Эти каталоги и `/var/cache/nginx` создаются и отдаются пользователю `daas` до `USER`. Проверка живости: `http://127.0.0.1:8080/healthz`. Лог доступа: формат `json_daas` с полями `ts`, `status`, `method`, `uri`, `request_time`.

Сборка под `linux/amd64` и `linux/arm64`, без публикации в реестр:

```bash
docker buildx build --platform linux/amd64,linux/arm64 --output type=cacheonly .
```

## CI

Workflow `.github/workflows/ci.yml`:

- `lint`: ESLint, Prettier, `tsc --noEmit`
- `unit`: checkout спеки, Vitest с порогом покрытия, Playwright (`npm run test:e2e`)
- `build`: сборка Vite
- `contracts`: checkout `daas-infra` на тег или sha из `spec.lock` в каталог `spec/`, затем `scripts/check-contracts.sh`. Если в `spec.lock` нет ни `tag=`, ни `sha=`, job падает. После появления тега в файле допустим только `tag=`
- `image`: QEMU, buildx и `docker buildx build --platform linux/amd64,linux/arm64 --output type=cacheonly .`

## Маршруты

| Путь | Экран |
| --- | --- |
| `/` | граф |
| `/tenants/new` | создание тенанта |
| `/services/new` | добавление сервиса |
| `/search` | поиск |
| `/admin/jobs` | список задач |
| `/admin/jobs/:id` | карточка задачи |
| `/admin/dlq` | очередь ошибок |
| `/admin/stubs` | заглушки |
| `/admin/services/:id` | правка сервиса |
| `/admin/tenants/:id` | правка тенанта |

## Что уже работает

Маршрут `/` открывает холст графа. `GET /api/v1/graph` раскладывается ELK один раз на каждый новый JSON: алгоритм `layered`, направление `RIGHT`, маршрутизация `ORTHOGONAL`, стратегия `LAYER_SWEEP`. Перетаскивание, зум и клик ELK не перезапускают. Узел `kind=database` с `parent_id` лежит внутри узла сервиса. Наружное ребро крепится к сервису, не к базе. На пару узлов одна линия. Бейдж собирается из ненулевых счётчиков `http`, `grpc`, `broker`, `db` в виде `HTTP 7 · gRPC 3` (разделитель - средняя точка). `bidirectional` рисует стрелку на оба конца. `ui_state=confirmed` - сплошная линия без подписи, `assumed` - пунктир и текст «требует проверки». Фронтенд не пересчитывает `ui_state` из уровней уверенности. Чужой узел (`foreign=true`) получает класс `foreign-tenant` и бейдж с именем тенанта. `stale=true` даёт opacity 0.45 и текст «документация может быть неактуальна». Заглушка рисуется пунктиром: без `ambiguous` подпись «не инициализирован», с `ambiguous` подпись «неоднозначно» и список кандидатов (имя сервиса и имя тенанта). Кандидат сам целью ребра не становится.

Пустой ответ показывает текст «Граф пуст» и не оставляет необработанное исключение. Ошибка API показывает `error.message`.

Шапка грузит `GET /api/v1/tenants`. В селекторе видны имена. Выбранный id пишется в `localStorage` по ключу `daas.tenantId` и восстанавливается при следующем открытии. Если сохранённого id нет в списке, выбирается первый тенант. Смена тенанта повторяет `GET /api/v1/graph?tenant_id=`. Клиент не скрывает узлы других тенантов: их помечает API (`foreign=true`).

Форма `/tenants/new` принимает имя и необязательный deploy-токен (`input type=password`). Имя короче 1 символа после обрезки пробелов или длиннее 120 символов не уходит на сервер, текст ошибки стоит под полем имени. Успешная отправка делает `POST /api/v1/tenants`. Пустой токен в тело не входит, непустой уходит полем `deploy_token`. После успеха токен стирается из состояния и из DOM, список в шапке запрашивается снова, новый тенант становится выбранным. Ответ `409` с кодом `CONFLICT` и ответ `400` с кодом `VALIDATION_ERROR` показывают `error.message` под полем имени. Прочая ошибка API показывается отдельно.

Форма `/services/new` берёт активный тенант из селектора шапки. Поля: имя, URL репозитория, путь в монорепозитории, целевая ветка, команда, описание, алиасы через запятую, повторяемые ссылки (заголовок, URL, вид), группы логов (система, селектор, описание) и переменные окружения (имя и описание, без значения). Пустая ветка уходит в POST строкой `target_branch`. Там же есть `links` и `log_groups`. Ответ `202` открывает `/?service={id}`. Если в ошибке API есть `details.field`, текст `error.message` стоит под этим полем. Прочая ошибка показывается отдельно.

Клиент читает организацию, список тенантов, одного тенанта и граф, создаёт тенант и добавляет сервис. Пример организации, тенанта, создания сервиса, ответа 202 и ошибки из OpenAPI проходит проверку типа.

Клик по узлу сервиса открывает панель справа от холста. На узком экране она переносится под холст. Табы: Обзор, Документация, API, Интеграции, Данные, Ссылки, История. Документация читает `GET /api/v1/services/{id}/sections` и `GET /api/v1/services/{id}/sections/{slug}`. В табе список разделов документации, оглавление заголовков и Markdown: якорь заголовка, таблица, callout `[!NOTE]` и `[!WARNING]`, блок кода. Блок `mermaid` сначала проходит `mermaid.parse`. Валидная диаграмма рисуется как svg. Если синтаксис битый, на месте блока видны исходный текст и сообщение «Синтаксис диаграммы не разобран», а абзац рядом остаётся. Ошибка одной диаграммы не закрывает остальные диаграммы раздела, панель и другие табы. Ссылки на исходники собираются из `source_refs`, `repo_url` паспорта и `commit_sha`. Кросс-ссылка `#slug` открывает раздел того же сервиса. История читает `GET /api/v1/services/{id}/sections/{slug}/versions` и группирует версии по `commit_sha`, новая группа сверху. Поля редактирования Markdown на графе нет.

На графе открыт поток `GET /api/v1/events?tenant_id=`. Если в `sessionStorage` есть `daas.lastEventId`, первый запрос шлёт заголовок `Last-Event-ID`. Ответ `409` с кодом `EVENT_ID_EXPIRED` стирает ключ, заново запрашивает граф и открывает `EventSource` без этого id.

Поиск в этот срез не входит. Клик по ребру не открывает список интеграций. Остальные маршруты открываются и показывают свой заголовок.
