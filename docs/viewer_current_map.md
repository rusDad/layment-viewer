# Layment Viewer — текущая карта проекта

## Назначение

Краткий справочник по фактическому состоянию `layment-viewer`: структура, ответственность файлов, основные потоки и действующие контракты.

Viewer является вспомогательным presentation/diagnostics service. Он строит product preview и диагностирует NC, но не владеет заказами, pricing, каталогом, производственной генерацией или authoritative manufacturing validation.

---

## 1. Состав системы

```text
Node / Express
  server.js
    ├─ static public/
    └─ STL upload/storage/download

Browser shared runtime
  public/core/*

Product PreviewScene
  public/app.js
    -> PreviewSceneViewer.js
       -> PreviewSceneModel.mjs
       -> polygon-clipping
       -> Three.js layered extrusion

STL
  public/stl/app.js -> /svg3d-api/upload-stl
  public/app.js?stl=<id> -> StlViewer.js -> /svg3d-api/stl/<id>

NC tools
  public/nc/app.js
    -> NcPreview.js
       -> import/*
       -> document/*
       -> execution/*
       -> scene/UI/picking/selection
```

Canonical product preview consumes prepared `PreviewScene`; Viewer не строит product geometry из SVG.

NC-подсистема разделена на четыре уровня:

```text
raw source
  -> canonical document
  -> execution cache
  -> analysis/render projection
```

Редактирование выполняется только над canonical document. После команды execution cache пересчитывается начиная с первой затронутой строки.

---

## 2. Runtime entrypoints

| URL | Entry point | Роль |
|---|---|---|
| `/` или `/svg3d/` | `public/index.html` → `public/app.js` | нейтральная статическая страница «Откройте 3D-просмотр из редактора.»: без WebGL scene и без ссылок на tools |
| `/?payloadKey=<key>` | `public/app.js` → `PreviewSceneViewer.js` | канонический одноразовый `PreviewScene` из `localStorage` |
| `/?stl=<id>` | `public/app.js` → `StlViewer.js` | preview сохранённого STL |
| `/stl/` | `public/stl/index.html` → `public/stl/app.js` | загрузка STL и получение ссылки |
| `/nc/` | `public/nc/index.html` → `public/nc/app.js` | локальный NC viewer/editor |

При прямом запуске `node server.js` сервер слушает порт `3000`.

---

## 3. Основные потоки

### Product PreviewScene → 3D

```text
Designer frontend
  -> POST /api/preview/scene
  -> strict PreviewScene
  -> localStorage[payloadKey]
  -> opens Viewer ?payloadKey=<key>
  -> PreviewSceneViewer parses scene
  -> PreviewSceneModel builds multi-depth solid regions
  -> browser builds layered Three.js model
  -> removes localStorage key
```

`PreviewScene` уже содержит размещённые contour rings, rectangle corners, circles, independent pocket depths, layment dimensions/material and texts in `origin-bottom-left` millimetres. Viewer не делает Geometry V3 lookup, не знает `variantId`/Fabric anchors и не переинтерпретирует manufacturing rotation.

Для каждого depth interval Viewer вычитает union всех pockets, глубина которых достигает нижней границы interval. Boolean topology, а не draw order, определяет overlap, nesting, holes и islands.

Контракт handoff same-origin и one-shot: после чтения ключ удаляется, поэтому refresh URL сам по себе preview не восстанавливает.

### STL

```text
/stl/ upload
  -> POST /svg3d-api/upload-stl
  -> uploads/stl/<id>.stl
  -> URL ?stl=<id>

root viewer ?stl=<id>
  -> GET /svg3d-api/stl/<id>
  -> STLLoader
  -> split top/base triangles
  -> Three.js model
```

### NC

```text
browser File.text()
  -> RawNcDocument
  -> canonical normalization
  -> CanonicalNcDocument
  -> ExecutionCache
  -> ProgramAnalysis/toolpath
  -> NcScene
```

Edit flow:

```text
UI command
  -> CanonicalNcEditor
  -> candidate document, revision + 1
  -> incremental execution recalculation
  -> edit impact + history
  -> selection reconciliation
  -> redraw
```

NC-файл не отправляется на Node server.

---

## 4. Внешние контракты

### 4.1 Viewer query

```text
payloadKey: string   localStorage key для PreviewScene
stl: string          server-side STL id
```

Route priority: `stl` → `STL_PREVIEW`; затем `payloadKey` → `SCENE_PREVIEW` (product `PreviewScene`); иначе `EMPTY` (нейтральная страница без WebGL). Параметр `debug` не читается и ни на что не влияет. Root page всегда работает в `ViewerMode.PREVIEW`.

### 4.2 Product payload в localStorage — `PreviewScene`

Canonical product payload определён в `docs/preview_scene.md`.

```text
schemaVersion: 1
units: "mm"
coordinateSystem: "origin-bottom-left"

layment:
  width
  height
  thicknessMm
  baseMaterialColor

pockets:
  contours[] { ring, depthMm }
  rects[]    { corners, depthMm }
  circles[]  { center, radius, depthMm }

texts[]:
  text, x, y, angle, fontSizeMm
```

`PreviewSceneModel.mjs` строго отклоняет unknown/missing fields, неверные schemaVersion/units/frame, non-finite или non-positive dimensions/depths/radii, malformed rings/corners и pocket depth больше толщины ложемента.

Product renderer не читает SVG из этого payload и не использует server geometry endpoint.

### 4.3 STL API

```text
POST /svg3d-api/upload-stl
multipart field: file
extension: .stl
limit: 20 MB
```

```text
success: { ok:true, id:string, url:"?stl=<id>" }
GET /svg3d-api/stl/<id> -> model/stl
error: { ok:false, errors:string[] }
```

### 4.4 Canonical NC profile

```text
units: mm
plane: XY
positioning: absolute
arc center: absolute XY internally
motions: G0/G1/G2/G3
numeric precision: 6
line ending: LF
terminal newline: yes
```

Motion serialization:

```text
Gx X... Y... Z... [I... J...] F...
```

Canonical output не является formatting-preserving round-trip исходного файла.

### 4.5 Основные NC models

```text
RawNcDocument
  original text/hash/line ending/raw lines/source mapping

CanonicalNcDocument
  revision/dirty/profile/canonical lines/diagnostics/raw provenance

Canonical line
  motion: motion/start/end/feed/arc/sourceOrigin
  comment|opaque: preserved text/sourceOrigin

ExecutionCache
  entries/segments/diagnostics/finalState
  line <-> segment indexes

ProgramAnalysis
  lines/segments/bbox/stats/warnings/feed range/render sampling
```

---

## 5. Карта файлов

## Root

### `.gitignore`

Исключает только `node_modules/`. Runtime `uploads/` не исключён.

### `.gitkeep`

Пустой placeholder без runtime-роли.

### `package.json`

Node package metadata, entrypoint `server.js`, команды `dev/start/test`, server-side зависимости. Standard `npm test` включает PreviewScene, routing, Shared UI и NC regression suites.

### `server.js`

Node/Express composition root и server-side STL pipeline.

Ответственность:

- static mounts `/` и `/svg3d`, а также `/svg3d/vendor/polygon-clipping` для browser `polygon-clipping`, `/svg3d/vendor/three/build` и `/svg3d/vendor/three/examples/jsm` для локального пакета Three.js r185;
- STL endpoints;
- STL filesystem storage;
- exports `app` для tests.

`PreviewScene` product geometry обрабатывается только в browser runtime.

Вход: multipart STL, `uploads/stl/`.

Выход: static files, STL id/files.

---

## `public/` — root viewer

### `public/index.html`

DOM root PreviewScene/STL preview page. Содержит скрытую нейтральную страницу `#empty-page`, preview header/status и `#canvas-root`. Ссылок на STL/NC tools нет.

Подключает Three.js `0.185.0` через jsDelivr import map, browser `polygon-clipping` и `app.js`.

### `public/app.js`

Composition root root-page.

- разбирает query;
- без `payloadKey` и `stl` показывает `#empty-page` и не создаёт WebGL scene;
- иначе выбирает `StlViewer` (приоритет) или `PreviewSceneViewer`;
- всегда использует `ViewerMode.PREVIEW`;
- создаёт scene/ViewerBase;
- предоставляет status callbacks;
- владеет общей очисткой `state.modelGroup`.

### `public/routing.js`

Чистая query/route policy: `ViewerMode` (`DEBUG` используется NC Tools), `ViewerRoute` (`EMPTY`, `SCENE_PREVIEW`, `STL_PREVIEW`), parsing `payloadKey/stl`, STL preview URL builder.

Fetch и DOM не выполняет.

### `public/style.css`

Общие стили root, PreviewScene preview, STL page и NC tools. Бизнес-логики нет; зависит от HTML ids/classes и runtime mode classes.

---

## `public/core/`

### `public/core/SceneFactory.js`

Создаёт scene, camera, WebGL renderer, OrbitControls, lights, shadow plane и axes.

Preview profile: светлый фон, ACES tone mapping, shadows. Debug profile: тёмный фон, axes, без shadows.

### `public/core/ViewerBase.js`

Общий viewer lifecycle:

- resize;
- animation loop;
- controls update;
- camera fitting;
- shadow sizing;
- disposal.

Экспортирует `disposeMaterial()` с очисткой textures.

---

## `public/svg3d/`

### `public/svg3d/PreviewSceneModel.mjs`

Strict `PreviewScene` parser и pure boolean-layer builder.

- проверяет exact DTO boundary, dimensions/depths/frame;
- tessellates circles только для boolean operations;
- нормализует contour/rect/circle footprints;
- собирает unique pocket depths;
- на каждом Z interval вычитает union всех active cuts из layment footprint;
- сохраняет polygon holes/islands из `polygon-clipping` topology.

Не зависит от Three.js, DOM, Geometry V3 или catalog identity.

### `public/svg3d/PreviewSceneViewer.js`

Canonical product PreviewScene renderer.

- читает one-shot scene JSON из `localStorage`;
- вызывает strict parser/layer builder;
- extrudes resulting multipolygons по depth intervals;
- разделяет top skin/base materials;
- рендерит texts в manufacturing bottom-left frame;
- добавляет model group в shared Three.js scene;
- удаляет payload после consumption.

### `public/svg3d/PreviewTextTransform.js`

Pure manufacturing-frame text transform. Сохраняет supplied left-baseline anchor при rotation.

---

## `public/stl/`

### `public/stl/index.html`

Standalone upload page: file input, status и generated preview link. WebGL scene не создаёт.

### `public/stl/app.js`

Тонкий DOM shell upload page: привязывает upload button, отображает ошибки/ID и собирает root URL `?stl=<id>`.

### `public/stl/StlViewer.js`

Содержит upload и rendering flows.

Upload mode вызывает `/upload-stl`. Preview mode загружает STL по id, парсит через `STLLoader`, разделяет triangles на top/base materials и добавляет модель в scene.

Вход: file или STL id.

Выход: upload URL либо Three.js model.

---

## `public/nc/` — composition и presentation

### `public/nc/index.html`

DOM contract NC Tools: file/dimensions, color/opacity, edit/history actions, source panel, query panel, hover inspector и WebGL root.

### `public/nc/app.js`

Composition root NC page. Собирает DOM references, создаёт shared scene и запускает `NcPreview`.

NC semantics здесь не живут.

### `public/nc/NcPreview.js`

Главный application/session coordinator.

Владеет active document, cache, analysis, initial state, filename, dimensions, selection, edit impact и history.

Оркестрирует import, build, edit, delete, query selection, undo/redo/reset, incremental recalc и NC download.

### `public/nc/NcUi.js`

DOM presenter/controller:

- status/settings/legend;
- source and hover inspectors;
- structured numeric editor;
- virtualized source list;
- selection query builder;
- history/dirty/impact UI;
- keyboard commands.

Вызывает callbacks из `NcPreview`; canonical document напрямую не мутирует.

### `public/nc/NcScene.js`

Three.js projection NC:

- translucent layment box;
- colored toolpath batch;
- hover/selection highlights;
- previous-geometry impact overlay;
- focus and cleanup.

Visual mapping:

```text
NC (x, y, z) -> Three.js (width - x, z, y)
```

X-flip является presentation policy, а не изменением NC document.

### `public/nc/NcRenderIndex.js`

Преобразует logical segments в flat `positions/colors` buffers и `renderSegmentRefs` для обратного mapping render part → segment/source line.

### `public/nc/NcColorStrategies.js`

Стратегии раскраски `motion/tool/depth/feed`, palettes, ranges и legend read model.

### `public/nc/NcPickingMath.js`

Чистая screen-space математика picking: point-to-segment distance, NDC conversion, clip checks, closest hit, click-vs-drag state.

Thresholds: pick `6 px`, drag `5 px`.

### `public/nc/NcPickingController.js`

Canvas interaction adapter:

- pointer listeners;
- screen projection render segments;
- RAF-coalesced hover;
- click selection;
- suppress click after camera drag;
- re-pick on controls change.

Выход: logical segment ids.

### `public/nc/NcSelectionController.js`

Selection state по canonical `lineId`.

Поддерживает single, Ctrl/Cmd toggle, Shift range, select all и reconciliation после edits.

State:

```text
orderedLineIds, anchorLineId, focusLineId, origin
```

### `public/nc/NcSelectionQuery.mjs`

Чистый query engine массового выбора lines.

Scopes: document/current selection.

Predicates: line kind, motion, Z, feed, diagnostic, canonical range, source range. Комбинация: `all/any`.

### `public/nc/nc-parser.mjs`

Низкоуровневый G-code parser/helpers:

- comments/words;
- modal G17/G20/G21/G90/G91/G90.1/G91.1;
- F/T/S;
- positions and inch→mm;
- G0/G1;
- G2/G3 через I/J или R;
- arc sampling;
- legacy direct `parseNcToToolpath()`.

Limits exposed to UI: file `5 MB`, legacy render points `200000`.

---

## `public/nc/document/`

### `RawNcDocument.mjs`

Immutable исходный snapshot: original text, line ending, numbered raw lines, deterministic FNV-1a hash и source document id.

Не является editable model.

### `CanonicalNcDocument.mjs`

Owner canonical profile, document factory, stable `lineId`, source mapping и deterministic serializer.

Не выполняет execution или commands.

### `CanonicalNcEditor.mjs`

Command layer:

- line edit read model;
- edit `x/y/z/feed`;
- arc-center X/Y;
- `expectedRevision` guard;
- delete lines;
- dirty calculation;
- incremental execution update;
- download filename policy.

Comment/opaque lines read-only для structured numeric editing.

### `NcEditHistory.mjs`

Transaction undo/redo stack, default limit `100`. Хранит before/after workspace snapshots и управляет past/future.

### `NcEditImpact.mjs`

Сравнивает execution before/after и формирует summary: recalculation range, changed segments, bbox/Z/feed/diagnostics delta и previous segments для overlay.

---

## `public/nc/import/`

### `canonical-normalizer.mjs`

Primary import boundary:

```text
text -> RawNcDocument -> parsed modal program
     -> explicit canonical lines
     -> CanonicalNcDocument
     -> execution cache + analysis
```

Materializes G0–G3 в absolute mm form, canonicalizes arcs, сохраняет comments/allowlisted opaque commands и блокирует неподдерживаемые motion-affecting команды.

Return:

```text
success: rawDocument, canonicalDocument, canonicalText, executionCache, toolpath
failure: rawDocument, diagnostics
```

---

## `public/nc/execution/`

### `NcCanonicalExecution.mjs`

Owner execution semantics/cache:

- state `{position, feed}`;
- line execution and validation;
- stable segments;
- arc checks;
- full execution;
- incremental recalculation and convergence;
- line↔segment indexes;
- semantic equality.

### `NcProgramAnalysis.mjs`

Строит UI/render read model из cache: lines, segments, bbox, stats, warnings, final state, feed range и sampled arc points.

---

## 6. Предпочтительные extension points

| Задача | Файл/слой |
|---|---|
| server route / upload | `server.js` |
| PreviewScene DTO / boolean layers | `PreviewSceneModel.mjs` |
| PreviewScene product rendering/text | `PreviewSceneViewer.js` / `PreviewTextTransform.js` |
| camera/light/runtime | `public/core/*` |
| query routing | `routing.js` + `public/app.js` composition |
| STL rendering | `StlViewer.js` |
| NC import rule | `canonical-normalizer.mjs` + parser helpers |
| canonical shape/serialization | `CanonicalNcDocument.mjs` |
| edit command | `CanonicalNcEditor.mjs` |
| execution/cache | `NcCanonicalExecution.mjs` |
| analysis/statistics | `NcProgramAnalysis.mjs` |
| session orchestration | `NcPreview.js` |
| NC rendering | `NcScene.js` / `NcRenderIndex.js` |
| NC DOM | `NcUi.js` / `nc/index.html` |
| picking | `NcPickingController.js` / `NcPickingMath.js` |
| selection | `NcSelectionController.js` / `NcSelectionQuery.mjs` |

Product PreviewScene geometry changes belong to the explicit scene parser/layer/renderer boundary.

Document mutations не следует добавлять в `NcUi.js` или `NcScene.js`; они должны проходить через canonical editor и `NcPreview` orchestration.

---

## 7. Текущие риски

### Main-thread NC import

Первичная normalization/execution происходит в browser main thread. Incremental cache ускоряет edits, но не initial import. Для крупных программ естественный следующий boundary — Web Worker.

### One-shot preview payload

`payloadKey` зависит от общей origin/localStorage и удаляется после чтения. Это не воспроизводимый artifact URL. Текущий contract допускает этот handoff до появления измеренной проблемы размера/жизненного цикла payload.

### STL storage lifecycle

Cleanup/TTL/quota/index для `uploads/stl/` отсутствуют.

### Upload limits

STL ограничен 20 MB.

### CDN dependency

Three.js runtime загружается с jsDelivr; offline/self-contained запуск не гарантирован.

### Repository housekeeping

`uploads/` отсутствует в `.gitignore`.

### Coordinate transforms

PreviewScene product input уже находится в declared `origin-bottom-left` frame и не должен получать дополнительных transforms. NC X-flip и Three.js axis transformations относятся только к соответствующей presentation path; их нельзя автоматически переносить в backend/CAM semantics.

---

## 8. Ownership summary

```text
server.js
  HTTP/static, STL storage

routing/app/core
  viewer mode, renderer selection, lifecycle, common Three.js environment

PreviewSceneModel / PreviewSceneViewer
  canonical product-preview presentation geometry

StlViewer
  STL presentation

NC document/import/execution
  NC semantics inside viewer

NcPreview
  NC editor session orchestration

NcUi / NcScene / picking
  presentation and interaction
```

Viewer может сформировать normalized/edited NC candidate, но такой файл должен пройти отдельную production-authoritative проверку до использования на станке.

---

## 9. Update policy

Обновлять карту при изменении entrypoints, endpoints, payload shape, PreviewScene contract, canonical NC profile, coordinate mapping, module ownership или состава runtime-файлов. Документ должен описывать текущее состояние, а не историю PR.
