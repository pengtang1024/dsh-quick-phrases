# 实现说明

这份文档面向要继续维护 `client.js` 的开发者：说明插件如何挂进 DSH、状态放在哪里，以及哪些约束不能碰。这里只讲**实现机制**；设置项取值见[配置参考](CONFIGURATION.md)，显示形态见[显示参考](DISPLAY.md)。

## 目录

- [插件形态](#插件形态)
- [客户端入口](#客户端入口)
- [插槽](#插槽)
- [数据层](#数据层)
  - [存储与订阅](#存储与订阅)
  - [两级短语存储](#两级短语存储)
  - [项目识别与 active project](#项目识别与-active-project)
  - [短语合并与显示](#短语合并与显示)
  - [枚举开关工厂](#枚举开关工厂)
  - [短语行形态派生](#短语行形态派生)
  - [Host Config 桥接](#host-config-桥接)
  - [短语图标](#短语图标)
  - [宽度降级](#宽度降级按实际宽度逐级舍弃)
- [管理页](#管理页)
  - [行预览](#行预览)
  - [设置分层与短语面板](#设置分层与短语面板)
  - [短语行的 memo 化](#短语行的-memo-化)
- [样式](#样式)
- [测试](#测试)
- [兼容性注意](#兼容性注意)
- [相关](#相关)

## 插件形态

DSH 插件以 **bundle** 形式交付：一个 npm 包加一行 Cordis patch。本仓库的 Host 侧只做配置校验与一个只读配置路由，所有界面能力都在客户端。

| 文件 | 作用 |
| --- | --- |
| `index.js` | Host 侧入口：`Config` schema + `/plugins/dsh-quick-phrases/config` 只读配置路由 |
| `cordis.patch.yml` | 把 `dsh-quick-phrases` 插入 bundle 列表 |
| `client.js` | 客户端插件：`window.__ModuleLoader__.load({ id, factory })` |
| `locale/{zh,en,es,fr,de,ru,pt}.json` | 插件管理器详情页的标题 / 描述 / 详情文档路径 |
| `icon.svg` | 插件列表图标 |
| `index.json` | 插件市场索引（format 1），让 Discover 能搜到并安装本插件 |

`package.json` 声明 `dsh.client.platform = "web"`、`immediately: true`、`inject: ["@deepseek-ai/dsh-client-ui-conversation"]`；`dsh.bundle.patch` 指向 patch 文件。`engines.dsh` 声明兼容的 DSH 版本，市场索引与 `plugin_manager` 用它判断可装性。

> **提示**：没有构建步骤，改完 `client.js` 让渲染进程重载即可。

## 客户端入口

`factory(require)` 返回一个 Cordis 风格的插件对象：

```js
return {
  inject: ['slots', 'locale'],
  apply(ctx) {
    ctx.effect(() => ctx.locale.register(NS, DICTS))   // 七语言字典，返回清理函数
    ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({...}, Component))
    ...
  },
}
```

- `require('react')` 取的是 DSH 浏览器端的 React，不需要打包。
- 所有注册都放进 `apply`，用 `ctx.slots.inject` 等待插槽出现；插槽消失时框架会自动调用注册返回的清理函数。

> **注意**：组件不能往 `document.body` 追加东西，也不能读别的插件的 DOM。

## 插槽

| 插槽 | 用途 | 注册参数 |
| --- | --- | --- |
| `conversation.composer.dock` | 输入卡片下方，跟随宿主 dock 行（默认位置） | `id: quick-phrases-dock`、`order: 5` |
| `conversation.input.dock` | 输入卡片上方一整行 | `id: quick-phrases-top`、`order: -10`（排在排队条、待办面板之上） |
| `conversation.input.right` | 工具行右侧紧凑控件 | `id: quick-phrases-tool`、`order: -5` |
| `settings.section` | 设置页里的「快捷短语」 | `id: quick-phrases`、`order: 26`、`label: () => t('section.title')` |
| `settings.section.icon` | 设置侧栏字形 | 与 section 同 `id`，可选 |

三个短语行**都会注册**，但组件先跑完所有 hook、再判断「当前选中的是不是我」，不是就 `return null`。这样切位置只是一次重渲染，hook 顺序也保持稳定。

`conversation.*` 作用域的组件会拿到框架给的标准 props：`inputActions`（`setDraft` / `insertText` / `submit` …）、`useInput`、`sessionId` 等。`settings.section` 的组件拿到 `ownerProps.close`。`locale: NS` 会给组件合成一个 `t` prop；如果 locale 座位缺失（比如别的宿主版本），`resolveT()` 会退回内置字典，避免整条插槽崩掉。

## 数据层

各设置项的取值与默认值见 [配置参考](CONFIGURATION.md)，形态与窄屏行为见 [显示参考](DISPLAY.md)；本节只讲实现机制。

十六个 store 都是模块级状态 + `localStorage`，不经过 Host（Host Config 只作为内存初始值，见下文）。各设置项对应的**存储键、取值与默认值**详见 [CONFIGURATION.md 的存储键一节](CONFIGURATION.md#存储键)。

### 存储与订阅

`usePhrases()` / `usePlacement()` / `useClickMode()` / `useCollapsed()` / `useAutoHide()` / `useHidden()` / `useManageEntry()` / `useRowStyle()` / `useChipBorder()` / `useChipDensity()` / `useChipContent()` / `useMaxCount()` / `useOverflowMode()` / `useCollapseEntry()` 是 `useState` + `subscribe` 的小包装，同时监听 `storage` 事件，多窗口之间也能同步。全局短语仍由 `usePhrases()` 读取；项目短语由 `useProjectPhrases(projectKey)` 读取，项目生效方式由 `useProjectMode(projectKey)` 读取，三者各自维护 store、`useState` + `subscribe` 包装并监听 `storage` 事件。首次使用时按当前界面语言写入两条默认短语。

全局与项目短语 hook 在挂载和页面重新聚焦（`focus` / `visibilitychange`）时从 `localStorage` 重读并与缓存比较，发现差异就更新 store 并通知订阅；`storage` 事件除各自的具体键外也处理 `key === null`（`localStorage.clear`）。短语写入采用事务顺序：先 `localStorage.setItem`，成功后才更新内存并通知订阅；写入失败（配额不足、存储被禁用等）只告警并保持原状态，不把未落盘的值显示出来。

短语条目里除了 `id` / `label` / `text` 还有一个 `hidden` 布尔值（`normalize()` 缺成 `false`）、一个 `pinned` 布尔值（`normalize()` 缺成 `false`，表示「常显」）和一个 `icon` 字符串（`normalize()` 缺成 `''`，见下文「短语图标」）。`hidden` 与 `pinned` 互斥：`normalize()` 在 `hidden === true` 时把 `pinned` 归 `false`，`updatedPhraseList()` 在显式写入其中一个为 `true` 时清掉另一个。全局与项目短语共用同一套条目结构、`normalize()` 与过滤规则。短语行渲染前会滤掉 `hidden === true` 的条目，管理页则照常渲染并用 `dqp-row-muted` 变暗、加「已隐藏」徽标；常显条目在管理页加「常显」徽标。

可见性判断也在 `DockChips` 里，顺序固定：先把 hook 全部跑完（数量不随状态变化），再依次判断位置、彻底隐藏、折叠、最多显示条数、溢出策略与宽度降级；`shed` 走 `fitRowToWidth`，`wrap` / `scroll`（按钮组形态下 `wrap` 按 `scroll`）保留全部允许项交给容器 CSS。

### 两级短语存储

短语按归属分两套存储，共用同一种 `Phrase` 条目结构：

- 全局短语沿用 `dsh.quick-phrases.v1`，格式不变，原有短语升级后自动视为全局；默认两条「继续」「发版」也是全局。
- 项目短语存 `dsh.quick-phrases.projects.v1`（`PROJECTS_KEY`），值为 `{ "<项目路径>": Phrase[] }`；写入时只保留非空项目数组，某个项目被清空后从对象里移除该键。读取时先把旧存储键规范化并合并到规范键，旧数据不丢，下次写入迁移为规范键。

全局与项目是两个独立的 store，各自订阅 `storage` 事件；`usePhrases()` 与 `useProjectPhrases()` 的 `storage` 监听同时覆盖 `STORAGE_KEY`、`PROJECTS_KEY`、`PROJECT_MODES_KEY` 与 `key === null`。任一窗口改动全局或某个项目的短语、项目生效方式、或调用 `localStorage.clear`，其他窗口读到的对应级别会同步更新。

项目生效方式存在 `dsh.quick-phrases.project-modes.v1`（`PROJECT_MODES_KEY`），值为 `{ "<项目路径>": "project" }`。默认 `merge` 不落盘；只有选「项目优先」才写入 `project`，选回「合并」时删除该项目的覆盖项，空对象时整个键被移除。读取时项目键同样经 `normalizeProjectPath()` 规范化，未知值一律按默认 `merge` 处理；JSON 损坏时保留原值、拒绝覆盖（与项目短语相同）。`setProjectMode(key, mode)` 先写 `localStorage` 成功再更新内存并 `emit()`；`projectModeOf(key)` 返回 `'merge'` 或 `'project'`。

### 项目识别与 active project

项目键按优先级取当前会话的 `workingDirectory` 投影、会话原始 cwd（`useSessions` 列表行的 `projectionValues.workingDirectory` 优先于 `cwd`），取不到时回退 workspace path，并做规范化：盘符路径统一转为小写、反斜杠统一为 `/`、去尾斜杠（`C:\Repo` / `c:/repo` / `C:\Repo\` → `c:/repo`，`C:\` / `C:/` / `C:` → `c:/`）；UNC 路径小写为 `//server/share`；POSIX 路径保持大小写敏感、只去尾斜杠。项目显示名取 workspace 标题，没有标题时用原始路径的 basename（保留原始大小写）。会话组件通过宿主提供的 `useProjection` / `useSessions` / `useWorkspaces` 读取当前会话与项目信息，再由 `resolveProject(workingDirectory, sessionCwd, workspacePath, workspaceTitle)` 归一成 `{ key, name }`；同一会话切换工作目录时短语行与管理页项目档同步跟随，不再停留在创建时的 cwd。

项目上下文是一个可订阅 store（`projectRegistrations`）：每个已挂载的会话 `Chips` 用稳定 token 调 `registerProject(token, project)` 注册、卸载时 `unregisterProject(token)` 注销；`deriveActiveProject()` 取最后注册的会话项目，管理页通过 `useActiveProject()` 订阅。点击行尾齿轮时 `touchProject(token, project)` 把该会话的注册项移到末尾，因此管理页管理的是触发它的会话项目。项目档旁用 `.dqp-scope-label` 显示当前项目名；没有任何注册项时 active project 为 `null`，项目档禁用并显示提示，不再残留上一次会话的项目上下文。项目档回退到全局或 `projectKey` 变化时，管理页用 `resetTransientState()` 清空未完成的删除 / 清空确认、图标选择、焦点和拖拽状态。

### 短语合并与显示

短语行按当前项目的生效方式取数：`resolveScope(projectPhrases, globalPhrases, projectMode)` 先决定用哪一级——`merge`（默认）两级都用（项目在前、全局在后），`project` 只用项目短语、原项目列表为空时回退全局（是否回退按过滤前的原始项目列表判断）——再把 text 非空且 `hidden !== true` 的短语组装成条目（项目条目 `cacheId` 为 `project:<id>`、`project: true`，全局条目沿用 `id`）。在 `merge` 下，全局短语若与某条项目短语「完全相同」（`label` / `text` / `icon` 三者一致，与 id 无关），就不再单独显示，而是合并到该项目条目上，显示时只有一个选项；两边任一方 `pinned` 时为 true，常显状态合并到保留下来的项目条目上。同一级内保持自己的列表顺序，同级重复不合并。之后进入最多显示、溢出策略（舍弃末尾 / 换行 / 横向滚动；按钮组形态下「换行」按「横向滚动」处理，存储值不变）、宽度拟合、自动收起与整排隐藏判断。没有识别到当前项目时只有全局短语。取数与合并只发生在渲染读取阶段，不合并写入存储，也不新增显示设置项。

最多显示由 `limitByPinned(items, limit, isPinned)` 应用：先统计常显条目数，常显条目全部保留并占用名额，其余条目按列表顺序补足 `limit - 常显数`；常显条目本身超过上限时全部保留。宽度拟合把每条是否常显作为 `pinned` 数组传给 `fitRowToWidth()`，常显条目与第一条可用短语受保护，舍弃时先丢未常显的末尾条目；只剩受保护条目仍超宽时停止舍弃（整排可能换行 / 溢出，而不是隐藏常显短语）。`wrap` / `scroll` 模式保留全部允许项，常显条目同样包含在内。整排折叠（`folded`）与彻底隐藏（`hidden`）仍优先于常显，常显只影响「最多显示」与宽度舍弃。

管理页中新增、删除、隐藏、常显、图标、拖动 / ↑ / ↓ 排序与清空只作用于当前选中的级别；「恢复默认短语」只在全局档提供，项目档不提供该按钮；管理页设置标签里的单项「重置」与「恢复全部设置」只重置十一项全局设置，不动任何级别的短语，也不重置项目生效方式。

逐条复制 / 转移由 `copyPhraseToOtherScope(scope, index, projectKey)` 与 `movePhraseToOtherScope(scope, index, projectKey)` 完成：复制总是生成新 id 并追加到目标级；转移保留 id（目标级已有同 id 时换新 id），先写目标级、再写源级，源级写入失败时回滚目标级。两者都保留 `label` / `text` / `icon` / `hidden` / `pinned`，目标级是当前项目或全局；没有当前项目时 `projectKey` 为空，复制 / 转移到项目直接返回 `false`。

### 枚举开关工厂

整排收起 / 自动收起 / 整排彻底隐藏 / 管理入口 / 短语行形态 / 边框 / 密度 / 内容 / 最多显示 / 超出方式 / 收起按钮这十一个都用同一个工厂 `makeEnumStore(key, values, fallback, label)` 造出来：读取时白名单外的值一律回落 fallback，写入前也做同样校验，所以旧版本留下的脏值或手改的 `localStorage` 不会让界面进入未定义状态。该工厂另有 `seed()`（只改内存、不写 localStorage，用于 Host Config 初始值）与 `reset()`（回到 Host 默认并删除本地键，用于单项「重置」与「恢复全部设置」）。新增一个类似开关时优先复用它，不要再手写第三份 read/ensure/set/use（显示位置 / 点按行为两处仍是手写实现）。设置页的生效默认值由 `effectiveDefaults()` 计算（`hostDefaults` 存在时逐项取其中的合法值，否则回落到内置默认；`manage` 除 `hidden` 外都按 `icon`，`rowMode` 非法值回落 `full`）；单项 `resetOneSetting()` 与全局 `resetAllSettings()` 共用这套默认值删除本地键并写回内存。`applyHostDefaults()` 在设置 `hostDefaults` 后通知 `hostDefaultsWatchers`，管理页通过 `subscribeHostDefaults()` 订阅后重算改动标记。

### 短语行形态派生

设置页的「短语行显示」分段选项是四种形态拼出来的：`rowModeOf(hidden, collapsed, style)` 按 `hidden → 'hidden'`、`collapsed → 'pill'`、`style === 'group' → 'group'`、否则 `'full'` 推导当前值。`setRowMode(mode)` 组合写三个键：选 `group` 写 `rowstyle='group'` 并清掉 `hidden` / `collapsed`（否则折叠或隐藏会盖住它），选 `full` 清 `hidden` / `collapsed` 并把 `rowstyle` 写回 `row`，选 `pill` 写 `collapsed='1'`、`hidden='0'`、`rowstyle='row'`，选 `hidden` 只写 `hidden='1'`、保留现有 `rowstyle` 与 `collapsed`；恢复显示时由 `rowModeOf` 的 `hidden` 优先决定形态。`hidden` / `collapsed` 仍是老版本、「收起」chip 与自动收起共用的真相来源，`rowstyle.v1` 只补上「按钮组」这一格，所以旧数据、多窗口和手改的 `localStorage` 都不会互相打架。

折叠与隐藏的渲染判定顺序固定如下：

```js
if (current !== spec.value) return null   // 只有选中位置的那一行渲染
if (hidden) return null                   // 彻底隐藏：什么都不渲染，连胶囊都不留
hasDraft = draft.trim() !== '' || attachments > 0
folded   = collapsed || (autoHide === 'fold' && hasDraft && !peeked)
plan     = fitRowToWidth(available, {...}) // 只在未折叠时按可用宽度决定渲染哪些控件
```

`hidden` 优先于折叠：即使之前用「收起」写过 `collapsed='1'`，隐藏后也不会冒出胶囊。`rowstyle === 'group'` 时整排渲染成一个连续的分段控件（`joined`，chip 间距 0），短语、「收起」按钮与齿轮管理入口都在同一段里，各自仍可点；「收起」与管理入口按宽度拟合决定是否出现（窄了先舍弃收起、再舍弃管理），管理入口还受 `manage.v1`（界面只提供 `icon` / `hidden`；`text` 为历史兼容）控制。它优先于「显示整排」，但压不过折叠与彻底隐藏。

管理入口按 `manage.v1` 渲染，存储值仍接受 `text` / `icon` / `hidden`：界面只提供「齿轮图标」与「隐藏入口」两个分段选项，默认不写键（缺省读取为 `text`）；`text` 与 `icon` 都渲染同一个齿轮 `svg`（`aria-label` 仍取 `dock.manage`），界面统一显示为选中「齿轮图标」，`text` 仅保留历史兼容和 `dqp-chip-manage-icon` 标记类；新选择只写 `icon` / `hidden`，`hidden` 连按钮都不渲染。两种入口都不影响短语 chips、「收起」chip 和管理页本身；`hidden` 模式下宽度拟合的 `plan.manage` 恒为 `false`，不再为已隐藏的入口预留宽度。

`peeked` 是组件内部的临时状态：点胶囊时置 `true` 并同时展开（`setCollapsed(false)`），这样"临时看一眼"不会写进 `localStorage`，草稿清空后 `useEffect` 会把它清掉。手动收起（`setCollapsed(true)`）是持久状态，跨会话保留。

点按逻辑在 `DockChips` 里：

1. 取当前会话的 `useInput` 快照，看草稿是否为空、有没有附件；
2. 草稿非空或带附件 → `inputActions.insertText(text, inputActions.captureInsertion())`，插到光标处；
3. 否则按点按行为：`setDraft(text)` + `submit()`，或只 `setDraft(text)`。

折叠不影响第 1 步：胶囊展开后草稿还在，点按照样走 2。

### Host Config 桥接

`index.js` 的 `Config` 仍是插件管理器元数据，但 Host 半现在通过 `ctx.inject(['webServer'], …)` 注册精确路由 `/plugins/dsh-quick-phrases/config`，返回当前 row config 的 JSON（`cache-control: no-store`）。客户端插件激活时 `fetch` 一次，`applyHostDefaults()` 只对**从未写过本地键**的设置调用 `store.seed()`（内存生效、不落盘），因此：

- 首次使用、或用户从未动过的项 → Host 值生效；
- 在设置页手动选过的项 → 本地值优先；
- 插件管理器改了配置 → 重启后对仍未本地覆盖的项生效；
- 「重置」单项 / 「恢复全部设置」→ 删除对应本地键并回到 Host Config（存在时）或内置默认。

没有 `webServer` 服务或请求失败时静默跳过，内置默认值与本地设置照常工作。

### 短语图标

每条短语的 `icon` 是字符串，缺省 `''`（无图标）——没有独立的存储键，也没有全局默认值，只能在管理页的短语卡片上按条设置：

- 选择器里是 30 个按开发流程分组的精选图标：`PHRASE_ICON_GROUPS` 定义六组（`flow` 流程 / `ship` 交付 / `version` 版本 / `develop` 开发 / `collaborate` 协作 / `operate` 运行），`PHRASE_ICONS` 的每个条目带 `id`、`group`、`labelKey` 与 `d`（如 `play`、`stop`、`handoff`、`tag`、`deploy`、`send`、`branch`、`commit`、`push`、`pull`、`merge`、`flame`、`eye` 等）。`labelKey` 指向七语字典，选择器同时把它用作可见名称、`title` 与 `aria-label`（名称允许两行显示，`title` 保留全称）；分组标题来自同一张分组表，每个分组容器带 `role="group"` 与 `aria-label`，按钮另带 `data-icon` 供测试定位、本身只带 `aria-pressed`；
- 历史图标留在 `PHRASE_ICON_LEGACY`（`bolt`、`rocket`、`sparkle`、`flag`、`braces`、`brackets`、`cloud`、`chip`、`file-code`、`folder`、`key`、`lock`、`link`、`git`）：不再出现在选择器里，但 `phraseIconPath()` 先查精选表再查旧表，已保存的短语照常渲染；未知名字仍返回 `null`；
- 其余值按 emoji 处理：`firstGrapheme(value)` 取第一个字形（grapheme cluster），变体选择符、肤色、ZWJ 组合、旗帜与 keycap 等多码点 emoji 整体保留；不读 SVG 字符串、也不拉取图片 URL；
- 查表失败（未知名字）返回 `null`，渲染端据此回落成无图标，不会渲染半个图标；
- 只有 `group` / `pill` 形态用图标代替按钮文字，此时 `label` 转到 `title` 与 `aria-label`；`full` 形态仍以文字为主，图标只作前缀；
- 写入路径贯穿 `normalize()` / `seededPhrases()` / `insertPhrase()` / `updatePhrase()`：`updatePhrase()` 是逐字段重建条目，所以改名称或发送内容时必须显式带上 `icon`，否则会被清空。

### 宽度降级（按实际宽度逐级舍弃）

短语行不再靠固定 px 断点，而是测「实际可用宽度」后动态舍弃控件。完整舍弃顺序与用户侧表现见 [显示参考 · 窄屏自动舍弃](DISPLAY.md#窄屏自动舍弃)，这里只讲实现。

- `measure()` 用 `contentWidthOf(node)` 取小数内容盒宽度：优先用 `getBoundingClientRect().width`（保留小数，避免 `clientWidth` 取整；不可用或为 0 时回退 `clientWidth`），再减去 `getComputedStyle` 的左右 padding；样式不可用或 padding 值非法时直接返回测量到的宽度。同时缓存每个胶囊的实测宽度（`metricsRef`），每次渲染同步测一遍。`ResizeObserver` 存在时再观察整行节点，容器无 React 更新地变化时补一次测量。没有 DOM 或拿不到宽度就渲染整排（安全降级）。
- **首帧兜底**：首帧常报宽度为 0（真机 WebView 尤其常见），单靠 `ResizeObserver` 不保证补测。首次挂载时若宽度仍为 0，用 `requestAnimationFrame`（缺失时降级 `setTimeout(0)`）排有界延迟补测——只在宽度仍不可用时重试，最多 3 次；即使 `ResizeObserver` 不存在也会完成二次测量。只有测量值（available / 尾部宽度 / 短语宽度）真变化才更新 `metricsRef` 并 `bumpWidth` 触发重渲染，避免假变化抖动；组件卸载时置 `disposed` 并清掉待执行的 rAF / timeout 与 observer，防止跨会话残留。
- **按作用域与 `phrase.id` 缓存**：短语 chip 带 `data-dqp-phrase-id`（仍是原始 id）；全局短语的宽度缓存键为 `phrase.id`，项目短语另加 `project:<id>` 前缀，并额外写 `data-dqp-cache-id`，测量时优先读它、缺失再回退 `data-dqp-phrase-id`；跨作用域缺失 id 的 fallback 也不冲突。被舍弃的短语保留其缓存宽度，否则丢一个后下一帧估算成 0px 会让行来回抖动；cache signature 覆盖密度、按钮内容、紧凑位置、按钮组状态、项目键、项目生效方式与每条可用短语的 id / 标签 / 图标 / 发送内容，任一变化就清空 `metricsRef.current.phrases` 并重测，避免被舍弃的短语长期沿用旧宽度。测量遍历子节点时按类名分流：`.dqp-chip-collapse` / `.dqp-chip-manage` 的宽度单独记到 `collapseWidth` / `manageWidth`，`.dqp-pill` 与非 `.dqp-chip` 子节点直接跳过，没有有效缓存 id 的不写入短语缓存——避免按下标缓存时被折叠 pill 与空洞污染，导致同一宽度下舍弃结果漂移。
- 无 DOM 的纯函数 `fitRowToWidth(available, options)` 计算存活方案 `{ phraseCount, collapse, manage }`；传入 `pinned` 数组时额外返回 `keep`（每条是否保留），`phraseCount` 为保留条数。先算当前总占用（各胶囊宽 + 间距）；`joined: true`（按钮组）时短语与尾控件同在一个 `.dqp-group` 内、相邻无 gap，且 `.dqp-group .dqp-chip` 通过 `margin-left:-.5px` 相邻重叠，拟合时不再累加 gap 并扣除每对相邻段 `0.5px` 的重叠；只有非 joined 行才按 `数量 - 1` 计 gap。拟合带 `0.25px` 容差（`FIT_TOLERANCE`），只吸收子像素求和误差；超宽时仍按固定优先级舍弃——**收起按钮（`.dqp-chip-collapse`）→ 管理按钮（`.dqp-chip-manage`）→ 未常显的短语从末尾往前逐个**；**第一条可用短语与所有常显短语永不丢弃**，只剩受保护条目仍超宽时停止舍弃（整排可能换行 / 溢出，而不是隐藏常显短语）。一条短语都没有时收起与管理仍可达。管理入口设为 `hidden` 时 `manage` 从一开始就是 `false`。
- 宽度来源：生产渲染只读真实 DOM 测量（`metricsRef.current.available` / 按作用域缓存键记录的短语缓存）；测试探针仅在显式启用后才参与（见下文「测试」）。短语宽度依次取探针（启用时，按可用位置下标，属测试契约）→ DOM 缓存（按作用域缓存键）→ 按标题字数估算（工具行封顶 130px，普通行 200px）。窗口变宽后同一套规则会把控件自动加回来。
- 窄屏自动舍弃是纯渲染层行为，不写任何 `localStorage` 键、不新增设置项；四态 full/group/pill/hidden、自动收起 / peek、单条隐藏、管理入口的「齿轮图标 / 隐藏入口」两态（历史 `text` 视为 `icon`）等既有行为不变。「收起」在窄屏不可见时，仍可通过草稿自动收起或设置页「短语行显示 = 收成胶囊」折叠整排，管理入口不可见时仍可从设置页进入。

## 管理页

`settings.section` 注册的 `ManagerPage` 同时负责短语管理与设置，页内用两个顶级标签分开：**短语**（默认）与**显示与交互**。它内嵌两段样式：`DOCK_CSS` 在前、`MANAGER_CSS` 在后，因为行预览直接复用短语行的 chip 词汇（`.dqp-chip` / `.dqp-group` / `.dqp-pill` / 密度与溢出类）。

### 行预览

预览卡（`.dqp-preview-card`）只在「显示与交互」标签下与标签栏一起位于 `.dqp-sticky` 吸顶区，标题显示「位置 · 形态」，有当前项目时追加生效方式。预览按与短语行相同的取数逻辑（`resolveScope`：生效方式、text 非空 / 单条 `hidden` 过滤、跨级重复合并与常显合并），再按「最多显示」截断（`limitByPinned`，常显短语始终保留），最多渲染前 6 条并用 `+N` 标出其余数量，按四态渲染：整排与按钮组显示 chip 和尾部控件，「收成胶囊」只画胶囊，「彻底隐藏」画一条带眼睛图标的说明。预览卡内有一个装饰性示意输入框（`.dqp-mock` / `.dqp-mock-card` / `.dqp-mock-tools`），按 `placement` 把预览行放在输入卡片上方、下方或工具行内；预览行是只读渲染（chip 均为 `span`），不跑 `fitRowToWidth` 的宽度测量与逐级舍弃；宽度不够时只按 CSS 换行、滚动或裁切。卡头有 `模拟输入中` 按钮（`.dqp-preview-sim`，`role=switch` + `aria-checked`），本地 `previewTyping` 状态只影响预览：开启且 `autoHideNow === 'fold'`、整排未隐藏时，预览行按 `pill` 形态渲染，不写任何存储。预览卡与模拟开关都带 `manager.previewNote` 悬停提示；整排隐藏时显示带眼睛图标的说明，整排 / 按钮组没有可显示短语时显示空状态。选到「收成胶囊」或「彻底隐藏」时，预览卡只展示对应形态。

### 设置分层与短语面板

页面编排固定为：页头（`.dqp-head`，标题 + 缩短后的 `section.description`）→ `.dqp-sticky`（`.dqp-tabs` 标签栏；选中「显示与交互」时追加 `.dqp-preview-card`）→ 短语面板（`#dqp-panel-phrases`，`role=tabpanel`，`aria-labelledby="dqp-tab-phrases"`）→ 设置面板（`#dqp-panel-settings`，`role=tabpanel`，`aria-labelledby="dqp-tab-settings"`）→ 页脚（仅自动保存提示 `.dqp-foot`）与 star 行（`.dqp-star`）。标签栏是 `role=tablist`，两个标签是 `role=tab`、带 `aria-selected` / `aria-controls`，支持左右 / 上下方向键、Home、End 切换并把焦点移到新标签；切换标签会清掉展开的说明（`helpOpen=null`）和未完成的恢复确认（`pendingAction=null`）。默认标签是 `phrases`；旧页脚里的拖拽排序 / 常显提示不再渲染（`manager.tip` / `manager.pinHint` 只留在字典中）。

设置面板内依次是：`chipsInactive` 时的提示条（`.dqp-notice`，含「改回整排」并调用 `setRowMode('full')`）→ 仅在 `changedCount > 0` 时渲染的 `.dqp-settings-bar`（`已改 N 项` + 两步确认的「恢复全部设置」，状态 `pendingAction === 'settings'`，超时自动复位）→ `.dqp-settings-card`，内含三个 `.dqp-block`：「显示与形态」5 项（显示位置、短语行显示、按钮密度、按钮内容、显示边框）、「交互与行为」2 项（点按短语时、有内容时自动收起）与「更多设置」4 项（显示管理入口、显示收起按钮、最多显示、超出时）。

`settingRow` 统一渲染每个 `.dqp-field`：`.dqp-field-head` 里是 `.dqp-field-label-group`（标签、改动圆点 `.dqp-changed-dot`、可选徽标与仅当有说明时出现的 `.dqp-info` 按钮）、`.dqp-field-control` 和仅在该项 `changed` 时出现的 `.dqp-reset` 按钮。`.dqp-info` 带 `aria-label`（「查看说明: 行标签」）/ `title`（「查看说明」）、`aria-expanded` 与 `aria-controls`（`${id}-help`），点击切换单一 `helpOpen`，所以同一时间只开一条；说明节点 `.dqp-help` 始终挂载，未展开时加 `hidden`，`hintAlways` 的字段（仅项目生效方式，不属于十一项）不渲染 ⓘ 按钮、说明常显且 `.dqp-help-static` 去掉卡片外框。`.dqp-reset` 的 `aria-label` 为「重置: 行标签」。`segmentedControl` 渲染 `.dqp-choices`（`role=group`、`aria-labelledby=${id}-label`）与带 `aria-pressed` / `data-value` 的 `.dqp-choice` 按钮；`switchControl` 渲染 `button[role=switch].dqp-switch`（`aria-checked`、`aria-labelledby=${id}-label`、内部 `.dqp-switch-thumb`）。显示边框、有内容时自动收起、显示管理入口、显示收起按钮四项用开关，其余七项用分段按钮；开关的可见标签为「显示边框」「有内容时自动收起」「显示管理入口」「显示收起按钮」，旧键 `manager.border` / `autoHide` / `manageEntry` / `collapseEntry` 仍在字典中但不再作为行标签渲染。切换开关时：边框写 `line` / `none`，自动收起写 `fold` / `keep`，管理入口写 `icon` / `hidden`，收起按钮写 `show` / `hide`；管理入口的 `checked` 取 `manageNow !== 'hidden'`，所以历史 `text` 在界面上映射为开，`setManageEntry` 只写 `icon` / `hidden`，默认不写键。显示位置 / 点按短语时 / 短语行显示 / 按钮密度 / 按钮内容 / 最多显示 / 超出时继续用分段按钮，DOM id 仍为 `dqp-placement` 等并落在选项组上。点击任意设置控件或单项「重置」都会清掉未完成的「恢复全部设置」确认态；单项重置后若本轮已移除重置按钮，会把焦点移回该项控件。

「更多设置」的卡头 `.dqp-more-toggle` 是带 `aria-expanded` 与 `aria-controls="dqp-more-body"` 的按钮，右侧 `.dqp-more-summary` 始终显示四项当前值摘要（入口 / 收起 / 最多 / 超出）；本地 `moreOpen` 默认 `false`，没有任何自动展开逻辑，卡体 `.dqp-more-body` 始终挂载、收起时用 `hidden` 属性隐藏。旧字典键 `manager.advanced` / `advancedCount` / `advancedCustom` 仍保留但不再渲染，页面上没有「高级设置」卡、「已自定义 N 项」计数或自动展开。

改动标记与重置：`effectiveDefaults()` 为十一项计算生效默认值（有 Host Config 时取其中的合法值，否则内置默认），管理页逐项比较当前值生成 `changed` 表、`changedCount` 与 `.dqp-field-changed`。每行「重置」调用 `resetOneSetting(setting)`：显示位置 / 点按行为经 `resetPlacement()` / `resetClickMode()` 写回生效默认值；短语行显示经 `resetRowModeSetting()` 把 `hidden` / `collapsed` / `rowstyle` 三个键一起按生效默认 `rowMode` 重置；其余项调对应 store 的 `reset(effectiveDefault)`。「恢复全部设置」仍经两步确认后调用 `resetAllSettings()`，只重置十一项设置，不触碰短语或项目生效方式。管理页用 `subscribeHostDefaults()` 订阅 `hostDefaultsWatchers` 并以 `hostVersion` state 触发重渲染，Host Config 晚到或更新后改动基准会重算。所有设置仍为十一项，存储键、默认值与 Host Config 机制不变。

短语面板的数据结构、功能与存储行为均不变，只是搬进「短语」标签；标题栏只保留「新增短语」一个主按钮；「恢复默认短语」（仅全局档）与「清空短语」（空列表禁用）收在列表底部的维护条里，两步确认不变；空列表显示带「新增短语」按钮的空状态。

短语面板在作用域分段标签下方、列表上方渲染 `.dqp-mode-card`（仅当前项目可用时）：内含 `#dqp-project-mode` 分段选项（`merge` / `project`），提示文案在项目短语为空且选 `project` 时追加回退说明；切换只写 `PROJECT_MODES_KEY`，不触碰短语。每条短语卡片的操作区依次为眼睛、常显（`.dqp-pin`）、上移、下移、复制（`.dqp-copy`）、转移（`.dqp-transfer`）与删除；复制 / 转移的目标级由当前作用域决定，没有当前项目时目标为项目的按钮禁用。操作成功后列表下方短暂显示 `.dqp-status`（`role=status`），失败时显示保存失败提示；转移成功会清空未完成的删除 / 图标 / 焦点 / 拖拽状态。

### 短语行的 memo 化

`PhraseRow` 是 `React.memo` 组件，并刻意保持无 hook：页面与测试沙箱都能把它当普通函数渲染。行内回调经 `rowCtxRef.current` 这一个稳定 ref 传入（ref 身份不变、内容每次渲染刷新），文案经 `tRef` 读取；store 更新时未改动条目保持原对象身份，所以在一行里输入只会重渲染该行，其它未改动的行跳过 reconcile。`localeTag` 作为 memo 依赖，语言切换时所有行仍会更新。

## 样式

每个组件自带一段 `<style>`，随组件卸载消失，不污染全局。所有颜色、圆角、焦点环都走宿主 token：

| 类别 | 使用的 token |
| --- | --- |
| 文字 | `--dsw-alias-label-primary` / `-secondary` / `-tertiary` / `-caption` |
| 背景与边框 | `--dsw-alias-bg-base` / `bg-layer-*`、`--dsw-alias-border-l*`、`settings-card-fill`、`interactive-bg-hover` |
| 主按钮 | `--dsw-alias-button-primary-fill` + `--dsw-alias-label-primary-foreground`（与宿主 `Button` 的 primary 变体一致，深浅主题都对得上） |
| 焦点 | `--dsw-focus-ring-width` / `--dsw-focus-ring-color` |

> **注意**：不要写死颜色，也不要用 `prefers-color-scheme` 判断主题——DSH 用 `data-ds-dark-theme` 切换，硬编码会两边都对不上。

短语行的宽度拟合相关样式：`DOCK_CSS` 里 `.dqp-dock` 用 `display:flex; flex-wrap:wrap; gap:6px; min-width:0`，`.dqp-chip` 是 `flex:0 0 auto` 并带 `max-width`（普通行 200px / 工具行 130px）——胶囊不收缩、超出就换行，实测宽度才稳定可缓存；密度类 `.dqp-density-*` 会覆盖 gap、高度、内边距与 max-width，`DENSITY_SPECS` 里的数值与 CSS 保持一致，拟合计算才和实际占用对得上；按钮组形态给同一个 `.dqp-dock` 加 `joined`，把 `gap` 改成 `0`，并用 `.dqp-group .dqp-chip` 的 `margin-left:-.5px` 让相邻段重叠，拟合时按 0 间距并扣除这 `0.5px` 重叠后按「收起 → 管理 → 末尾短语」的顺序舍弃（收起按钮可通过设置彻底关掉）；「边框」选 `none` 时给容器加 `dqp-flat` 类，CSS 由它统一去掉各按钮描边、改用背景色，按钮组则改用 1px 内嵌细线分隔，键盘焦点环不受影响。工具行 `.dqp-dock-tool` 另有 `flex-wrap:nowrap; overflow-x:auto`；溢出方式选 `wrap` / `scroll` 时给容器加 `dqp-overflow-*` 类，直接跳过 `fitRowToWidth`，保留全部允许显示的短语交给 CSS 布局；按钮组形态下 `wrap` 按 `scroll` 处理，整排不拆行。窄屏在默认 `shed` 下仍先按上述顺序舍弃控件。

默认「输入框下方」（`composer-dock`）不加 `inset` 宽度类，也不设置固定宽度，作为宿主 `.VbV8-q_dock` 行（短语行 + ContextMeter 等兄弟项的 fit-content flex 行）的普通 flex 子项，由宿主居中分配宽度；宽度完全由 `measure()` 实测，主会话有 / 无 ContextMeter、embedded 会话变体（百分比 `--dsh-composer-card-max-width`）都由宿主布局决定可用宽度并稳定舍弃。「输入框上方」（`input-dock`）位于伸展的 composer stack 中，继续用 `.dqp-dock-inset` 的相对 calc（`100%` 减两侧 side-clearance 与 dock inset）对齐卡片；工具行不加这两类。

设置 / 管理页（`MANAGER_CSS`）使用 `.dqp-sticky` / `.dqp-tabs` / `.dqp-tab`、`.dqp-preview-card`、`.dqp-settings-card` / `.dqp-block` / `.dqp-block-title` / `.dqp-field` / `.dqp-info` / `.dqp-reset` / `.dqp-switch` / `.dqp-more-toggle` / `.dqp-more-body` 等独立类名，与短语行按钮组的 `.dqp-group` 分开命名，避免设置页与短语行同时挂载时样式相互覆盖（旧 `.dqp-card*` / `.dqp-groups` 已不再渲染）。另有一套小屏排版优化，`@media (max-width:560px)` 段：字段标签在上、`.dqp-choices` 整行平分（`display:flex; flex:1 1 100%; width:100%`）且每个 `.dqp-choice` 高 36px；`.dqp-field-control` 独占一行（`order:3; flex:1 1 100%`），行内 `.dqp-switch` 放大到 44×26px、`.dqp-info` 32×32px、`.dqp-reset` 最小高度 32px，`.dqp-more-toggle` 最小高度 44px 且摘要换行；标签 `.dqp-tab` 允许换行（`white-space:normal`）以容纳长语言，`.dqp-page` 页边距收紧为上下 8px / 14px、左右 0；textarea 最小高度 44px、textarea 内字段标注与预览改为 `white-space:normal` 可换行不再省略号截断、所有按钮与图标触控目标 ≥36px、区块标题与按钮平分一行、所有长文本加 `overflow-wrap:anywhere` 防溢出；短语行卡片上的字段标注（`.dqp-field-caption`：显示名称 / 发送内容）与图标位按钮（`.dqp-slot`，36px、带「图标」文字）照常保留，不隐藏任何元素。高度 ≤560px 时 `.dqp-sticky` 改为 `position:static`，避免吸顶区占用过多屏高。

> **提示**：这套规则纯 CSS、只改排版，不删任何 DOM 元素、不改任何状态或功能。它与上面的短语行宽度降级是两套独立逻辑：`fitRowToWidth` 按实际宽度逐级舍弃控件（渲染层行为），而管理页小屏优化从不舍弃元素——二者不可混为一谈。

「输入框上方」的位置（`.dqp-dock-inset`）需要复制宿主 dock 的几何，否则会贴在会话栏左缘；默认下方行不再套用该公式，由宿主 dock 行分配宽度：

```css
width: calc(100% - 2 * var(--dsh-composer-side-clearance) - 2 * var(--dsh-composer-dock-inset));
max-width: calc(var(--dsh-composer-card-max-width) - 2 * var(--dsh-composer-dock-inset));
margin: 0 auto;
```

## 测试

`test/smoke.mjs` 把真实的 `client.js` 放进 `vm` 沙箱，用最小假 React（按组件名分配 hook 单元）和假 ModuleLoader 跑起来，直接调组件自己的 `onClick` / `onChange`，断言落在 `localStorage` 和渲染树上的结果。改行为时先改这里——它是唯一能在没有宿主的情况下验证「显示与发送分离」「位置切换」「拖动排序」「收起与隐藏」是否还成立的护栏。

设置项统一由 `settingRow` 渲染：多状态项是 `.dqp-choices` / `.dqp-choice` 分段按钮组（`role=group`、`aria-pressed`、`data-value`、`aria-labelledby`），边框 / 自动收起 / 管理入口 / 收起按钮是 `role=switch` 开关（`aria-checked`）。`test/smoke.mjs` 的 `selectById(tree, id)` 适配器按 id 定位 `.dqp-choices`，通过 `[aria-pressed="true"]` 与 `data-value` 读取当前值、disabled 和选项顺序，再用目标按钮的 `onClick` 触发点选；开关按 id 找到 `[role=switch]`、读 `aria-checked` 并调用 `onClick` 切换；`test/preview.mjs` 复用同一适配器与页面演示状态。针对设置页的断言覆盖：两个顶级标签默认选「短语」，切换后对应 `role=tabpanel` 可见且吸顶区只在「显示与交互」渲染 `.dqp-preview-card`；十一项控件都存在，标签、ⓘ 的 `aria-expanded` / `aria-controls` 与说明节点关联完整，同一时间只展开一条说明；偏离生效默认值的项带 `.dqp-field-changed` / `.dqp-changed-dot` 与「重置」，无改动时不渲染 `.dqp-settings-bar`、有改动时显示「已改 N 项」与两步确认；「更多设置」默认收起，卡头摘要包含四项当前值，卡体只含 `dqp-manage` / `dqp-collapseentry` / `dqp-maxcount` / `dqp-overflow`；窄屏 CSS 保留 `.dqp-choices` 整行、`.dqp-choice` 36px 触控高度与开关放大规则；短语行卡片保留「显示名称」「发送内容」字段标注，图标位按钮显示「+ 图标」（已选图标时显示图标 + 「图标」）。

- **状态与形态断言**：点「收起」写入 `collapsed.v1='1'` 且只剩 `.dqp-pill`；点胶囊回到 `'0'` 并恢复四个 chip；草稿出现时默认折成胶囊、展开后点第二条仍插到光标处；`autohide` 切到 `keep` 后草稿不再折叠；切到「显示与交互」标签后，`#dqp-rowmode` 选项组默认按下 `full`、点选 `pill` 写 `collapsed='1'` 且 dock 只剩一个 `.dqp-pill`、点选 `hidden` 写 `hidden='1'` 且整排组件返回 `null`（连胶囊都没有）、hidden 时改选 `pill` 会清掉 `hidden` 并折回胶囊、再选 `full` 把两个键都写成 `'0'` 并恢复四个 chip；管理页在 hidden 时显示「整排已隐藏」徽标与恢复提示。
- **管理入口与单条隐藏**：`#dqp-manage` 是 `role=switch` 开关（可见标签「显示管理入口」，开=`icon`、关=`hidden`；历史 `text` 映射为开）；默认不写 `manage.v1`，`text` 与 `icon` 都渲染同一个齿轮 `svg` 且无文字、`aria-label` 都是「管理」；切换为关持久化 `hidden` 且行尾没有管理 chip（短语 chips 照常渲染），切换为开写回 `icon` 并恢复管理 chip。隐藏一条后短语行少一个 chip，管理页的短语卡片仍保留并带 `dqp-row-muted`；字典还有一条 zh/en 键集合完全对称的断言。
- **按钮组与图标（0.11.0 追加）**：在「显示与交互」标签下，`#dqp-rowmode` 的选项组经 `selectById` 依次提供 `full` / `group` / `pill` / `hidden` 四项；选 `group` 写 `rowstyle.v1='group'`、把 `collapsed` 归 `'0'` 且不写 `hidden`，dock 里渲染出唯一一个 `.dqp-group` 容器、容器内短语按钮带 `data-dqp-phrase-id` 且可点击写入草稿，同时「收起」与管理齿轮也在同一分段容器内并按宽度拟合出现；从 group 切到 `full` / `pill` 会把 `rowstyle` 写回 `'row'`；短语 `icon` 是内置名时渲染 `svg`、是 emoji 时作为按钮文本渲染、内联编辑标签时保留原 `icon` 字段；管理页图标选择器点开后恰好有 30 个 `dqp-icon-choice`，分 6 个 `.dqp-icon-group`，选项名称走本地化字典，旧 selector id（如 `bolt`、`rocket`）不在面板里但仍可渲染。
- **全局 / 项目两级（0.14.0 追加）**：覆盖全局键格式不变且原有短语视为全局、默认两条属于全局；项目键只保留非空项目数组、项目键的 cwd 回退与去尾部斜杠、显示名的 workspace 标题回退；短语行按项目在前、全局在后合并并继续应用 text 非空 / 单条 hidden 过滤与既有显示规则；管理页切换只作用于当前档、「恢复默认短语」仅全局档提供、项目档清空不影响全局；未识别到项目时项目档禁用并提示、只有全局可用；全局与项目分别订阅 `storage` 事件。
- **项目生效方式、逐条复制 / 转移与常显（0.17.0 追加）**：smoke 覆盖默认合并（项目在前、全局在后）、项目优先（项目为空回退全局）、按项目隔离与 `project-modes.v1` 只存非默认值、未知值回落合并、`storage` 事件刷新与无项目时隐藏选项；逐条复制 / 转移覆盖双向、新 id、目标追加、保留字段、无项目禁用、存储失败不落盘与转移回滚；常显覆盖 `pinned` 持久化、与 `hidden` 互斥、最多显示优先保留、宽度舍弃保护、预览同步与 `fitRowToWidth` 的 `pinned` / `keep` 返回；七语字典补齐新键。
- **跨级重复短语显示合并**：smoke 覆盖全局与项目短语 `label` / `text` / `icon` 完全一致时只显示项目条目、任一字段不同则两条都保留、隐藏或空文本先过滤再合并（隐藏的项目副本不压掉可见的全局副本，反之亦然）、`pinned` 状态合并到保留下来的条目（最多显示截断时仍保留）、项目优先模式下仅隐藏 / 空文本项目不回退全局，以及管理页实时预览同样去重与继承常显。
- **手机端按钮组、宽度与状态（0.14.1/0.14.2 修复追加）**：smoke 的假 DOM 递归展开数组子节点，修正原有宽度 fixture 的期望并真正断言测量缓存；提供卸载 / 清理避免 `storage` 监听残留与假阳性。断言默认下方行不套 `.dqp-dock-inset`（也不再使用固定宽度类）、上方行保留 `.dqp-dock-inset`；`contentWidthOf` 用小数内容盒宽度（含 padding 扣除与回退）；`fitRowToWidth` 的 `joined` 拟合无 gap 并扣除 `-.5px` 重叠；管理页 CSS 与渲染树使用 `.dqp-settings-card` / `.dqp-block` / `.dqp-field` 等管理页类且不含 `.dqp-group*`（含窄屏 `@media` 段）；`activeProject` 随会话注册 / 卸载、管理页无项目时禁用并在项目变化时清理临时状态；存储挂载重读 / 重新聚焦刷新 / `key=null` / 事务写入失败；Windows 路径规范化与旧键合并；按钮组 + 换行按滚动；`project:<id>` 缓存作用域与标签 / 图标 / 密度 / 内容 / 按钮组 / 短语集合变化时清空缓存。

与宽度降级相关的断言走测试探针 `window.__DQP_WIDTH_FIT__`（`fit` 纯函数 + `setAvailableWidth` / `setChipWidths` / `setTrailingWidths` 注入宽度 + `reset` 复位；沙箱没有 DOM / ResizeObserver，由探针代替真实测量）：纯函数 `fit` 依次覆盖**四级**——够宽全部保留 → 稍窄先丢 `collapse` → 更窄丢 `manage` → 再窄短语从末尾往前逐个减少 → 极窄只剩 1 个短语且两个尾部控件都没了；另测 `manage:false` 入参恒不渲染管理、无短语时收起与管理仍可达。DOM 渲染段用探针固定每个胶囊宽度，按几个宽度档位（渲染名前缀 `wf-`）断言存活 chip 的数量与顺序，末尾 `reset()` 恢复真实测量。

探针状态收在 `factory` 闭包内、默认 `enabled = false`：生产渲染不看它，避免别的会话在全局 `window` 上留下的旧值污染本次渲染。三个 setter（`setAvailableWidth` / `setChipWidths` / `setTrailingWidths`）调用时自动置 `enabled = true`，测试无需额外调用；另有 `enable()` / `disable()` 显式开关，`reset()` 会同时置 `false` 并清空全部注入值。探针的短语宽度数组仍按可用位置下标（测试契约），与生产缓存按 `phrase.id` 索引互不干扰。

`test/preview.mjs` 把组件渲染成静态 HTML，拼上宿主主题 CSS，可用无头 Chromium 截图，用来肉眼核对深浅两套主题；它同样通过 `selectById` 适配器操作分段选项与开关，默认管理入口显示为开（映射历史 `text`），并渲染「整排完全隐藏」的管理页状态、整排 / 胶囊 / 隐藏三态短语行与齿轮 / 隐藏两种管理入口的状态页（`/tmp/dqp-modes-*.html`），断言隐藏时短语行序列化出来是空字符串；另有一组「窄屏宽度降级」预览（宽 / 中 / 窄 / 极窄四档），便于肉眼核对舍弃顺序，并通过演示状态渲染当前两标签设置页与手机宽度页面。stack / 手机预览不再引用固定宽度类，包装类已改名并注明是按宿主 InputBar 几何仿写的（不是真实宿主类名）；ContextMeter 放在短语行之后、去掉了 `overflow-x:hidden`，手机预览加入 `--shot`。手机预览覆盖 320 / 360 / 390 宽度下按钮组 + 紧凑、默认两条 / 4 条长短语 / 4 条图标、有 / 无 ContextMeter 的预览与加载时布局探针（输出 `clientWidth` / `scrollWidth` / `.dqp-group` 子节点数 / `:only-child`）。真实 Chromium + React 18 宿主包装的 160 场景为开发机一次性人工验证，不在仓库内提供可复跑脚本。`docs/images/` 下的图就是它产出的**界面示意图**（图内带「界面示意图」标题），不是真机截屏。

两个测试夹具的假 React 都补上了 `React.memo` 的恒等实现（`memo(component) => component`），`walk` / `serialize` 在遍历与序列化时会把无 hook 的函数组件直接展开成它渲染的元素，因此 memo 化的 `PhraseRow` 仍能被断言到。管理页现在同时内嵌 dock 与 manager 两段样式，测试按 `data-dqp-style="manager"` 选取后者；设置页断言还会检查 `.dqp-choices` / `.dqp-choice`、`.dqp-switch`、`.dqp-info`、`.dqp-more-toggle`、`.dqp-field-caption`、`.dqp-slot` 与 `@media (max-width:560px)` 规则，确认分段选项、开关、按需说明、更多设置、字段标注和图标位在窄屏下保留。

## 兼容性注意

- 插件只依赖 `slots` / `locale` 两个宿主服务，以及会话组件自带的标准 props；宿主升级时优先检查这两个契约。
- 存储结构一旦变更要升版本键（`…v1` → `…v2`）并写迁移，别原地改字段含义。
- 短语条目新增可选字段 `pinned`（常显），旧数据缺省为 `false`，不改变 `dsh.quick-phrases.v1` / `projects.v1` 的既有字段含义；项目生效方式使用新键 `dsh.quick-phrases.project-modes.v1`，只保存非默认的 `project`，不影响既有键。
- 组件文案必须走字典（`DICTS` 的七种语言），各语言键要一一对称；测试会读到 `t` 座位缺失的情况。

## 相关

- 用户功能说明：[DETAIL.md](DETAIL.md)
- 设置项取值与默认值、存储键：[CONFIGURATION.md](CONFIGURATION.md)
- 显示形态、收起与隐藏、窄屏行为：[DISPLAY.md](DISPLAY.md)
