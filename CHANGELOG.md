# 变更记录

## Unreleased

- **跨级重复短语合并显示**：全局与项目的短语在显示名称、发送内容、图标都完全相同时只显示一个选项（保留项目条目，任一方常显则合并后仍常显），不再并排出现两个相同按钮；隐藏或空文本的副本不参与合并，也不会压掉另一份可见短语；短语行与管理页行预览同步生效，存储数据不变。

## 0.17.0

- **内置图标按开发流程重做**：选择器改为 30 个按「流程 / 交付 / 版本 / 开发 / 协作 / 运行」分组的精选图标（继续、结束、完成、交接、回滚、发版、部署、发布、热修、分支、提交、推送、拉取、合并、修复、测试、重构、构建、文档、终端、代码、配置、搜索、待办、审查、讨论、服务、数据库、安全、告警），每个图标显示本地化名称与分组标题，名称支持两行显示。旧版 14 个图标（`bolt`、`rocket`、`sparkle`、`flag`、`braces`、`brackets`、`cloud`、`chip`、`file-code`、`folder`、`key`、`lock`、`link`、`git`）不再出现在选择器里，但已保存短语里的旧 id 仍照常显示；七语字典、测试与文档同步更新。
- **项目生效方式**：每个项目可单独选择「合并」（默认，项目短语在前、全局短语在后）或「项目优先」（只用项目短语，项目为空时回退全局）；设置按项目路径保存在 `dsh.quick-phrases.project-modes.v1`，未设置时默认合并，管理页短语面板与行预览同步显示当前生效方式。
- **逐条复制 / 转移**：每条短语卡片新增复制与转移按钮，可在全局与当前项目之间逐条复制或转移；复制生成新 id，转移保留 id（目标已有同 id 时换新 id），保留显示名称、发送内容、图标、隐藏与常显状态；无当前项目时目标为项目的按钮禁用，操作完成后列表下方短暂提示结果。
- **逐条常显**：每条短语可设为常显（`pinned`），常显短语不会被「最多显示」或窄屏舍弃隐藏，与「隐藏」互斥；整排折叠 / 彻底隐藏仍按短语行显示设置生效。
- **文档与测试**：README、DETAIL（七语）、CONFIGURATION、ARCHITECTURE、DISPLAY 同步；smoke 覆盖项目生效方式、复制 / 转移、常显、失败回滚与七语字典。

## 0.16.0

- **设置页重排，短语管理优先**：页面从上到下改为行预览 → 短语面板 → 「显示与交互」设置区；「恢复全部设置」移到设置区标题右侧，仍保持两步确认。
- **十一项设置改为分段按钮组**：原先收在下拉里的选项现在一眼可见、一次点选，分组为「显示与形态」5 项（显示位置、短语行显示、按钮密度、按钮内容、边框）、「交互与行为」4 项（点按短语时、输入框有内容时、管理入口、收起按钮），以及默认收起的「高级设置」2 项（最多显示、超出时）；仅这两项偏离默认值时显示「已自定义 N 项」并默认展开。
- **短语行与图标入口更直观**：每条短语常驻「显示名称」「发送内容」字段标注；图标入口改为带文字的「+ 图标」按钮，已选图标时显示图标 + 「图标」。
- **管理入口与提示条整理**：管理入口只保留「齿轮图标 / 隐藏入口」两个分段选项，历史 `text` 值兼容显示为齿轮；不生效提示条移到设置区标题下方。
- **窄屏与触控**：窄屏下设置项标签在上、选项整行平分，控件触控高度 36px；短语行控件同步放大，预览换行展示。
- **文档与测试**：七语文案、README 与专题文档、深 / 浅色管理页示意图同步到新的设置页结构；smoke / preview 覆盖分段选项、字段标注、页面顺序与窄屏响应式。
- 存储键、默认值与短语数据结构不变。

## 0.15.0

- **设置页结构重做**：十一项设置重新分层为「显示与形态」「交互与行为」两张基础卡，外加一张可展开的「高级设置」卡（边框、最多显示、超出时、收起按钮、管理入口）。高级项被自定义时标题显示「已自定义 N 项」并默认展开。设置项数量、存储键与默认值均不变。
- **实时行预览**：设置页顶部按当前设置渲染短语行——整排 / 按钮组 / 收成胶囊 / 彻底隐藏四态、项目在前全局在后的合并顺序、最多显示、按钮密度、按钮内容、边框、管理与收起入口都即时反映；预览只读，宽度不足时的舍弃 / 换行 / 滚动仍由真实短语行处理。超过六条时只画前六条并标注剩余数量。
- **依赖提示**：短语行收成胶囊或彻底隐藏时，页面说明哪些按钮细节不生效，并提供「改回整排」一键恢复，不再只是把下拉变灰。
- **短语面板整理**：「新增短语」成为标题栏唯一主按钮；「恢复默认短语」（仅全局档）与「清空短语」移入列表底部「维护」条，保留两步确认、空列表禁用清空；空列表改为带插图与新增按钮的空状态；删除按钮前增加分隔线，行内操作分组更清楚。
- **性能**：短语行抽成无 hook 的 `memo` 组件，回调经稳定 ref 传入；在一条短语里输入时，其它未改动的行不再重新渲染，长列表输入更跟手。
- **细节打磨**：行预览跟随「工具行右侧」的紧凑形态；字数按码点统计（一个 emoji 记 1）；空列表时只保留空状态里的新增入口；彻底隐藏时「边框」一并禁用；动效尊重 `prefers-reduced-motion`。
- **测试与文档**：smoke / preview 夹具支持 `React.memo` 与无 hook 函数组件；七语字典补齐新文案；README、DETAIL（七语）、CONFIGURATION、ARCHITECTURE、DISPLAY 与插件卡片描述同步到新的设置页结构。

## 0.14.4

- **修复非空草稿被覆盖**：点按短语时若宿主无法在光标处插入文本，旧逻辑会用短语内容整体替换输入框草稿；现在只有草稿为空时才回退写入，已有草稿保持不动（仅告警）。同时不再假定宿主 `insertText` 一定返回布尔 `true`。
- **存储可靠性**：损坏的全局 / 项目短语 JSON 不再被默认短语覆盖，而是保留原值、仅在内存里回退显示；写盘失败时管理页显示「保存失败」提示，而不是静默回滚输入；全局与项目短语按 id 去重；项目映射改用无原型对象，`__proto__` 项目键不再污染其它项目；带图标的空短语行不会再在重新聚焦 / 跨窗口刷新时消失。
- **两步确认不会永不过期**：清空、恢复默认短语、恢复全部设置与删除确认一样，4 秒后自动复位。
- **宽度测量**：ResizeObserver 与首帧有界补测链只在行形态 / 可见性变化时重建，不再每次渲染重复创建；同步测量仍保留在每次渲染后，拟合行为不变。
- **小修**：emoji 输入改为受控；标题截断按码点计数，不再切断 emoji；删除无样式的死类和未使用的字典键；Host 的 405 响应补 `Allow: GET`；bundle 默认配置补 `border`；CI 校验全部 locale 与市场索引 JSON。
- **文档**：README 与 ARCHITECTURE 同步 `index.js` 的真实职责（Config + 只读配置路由）、Host 侧运行时依赖与七语言字典。

## 0.14.3

- **修复 Windows 下无法通过插件自身路径加载 schemastery**：Windows 的 DSH Web 里没有可用的 profile 或 Electron 锚点时，`URL.pathname` 返回的是 `/C:/…/package.json`（带前导斜杠），`createRequire` 因此找不到已安装的 `@deepseek-ai/schemastery`，插件从 0.14.0 起在那种环境下无法激活。改用 `fileURLToPath` 取原生路径，并正确解码空格等字符；锚点优先级不变，无 UI 变更。感谢 @DenAbr 的贡献（#19）。

## 0.14.2

- **默认行改回宿主 dock 自适应宽度，修复手机 / 窄屏 / embedded 与 ContextMeter 场景**：移除 0.14.1 引入的 `.dqp-dock-fill` / `fill` 机制；默认 `conversation.composer.dock` 既不加 inset 也不加 fill，作为宿主 `.VbV8-q_dock` 行（短语行 + ContextMeter 等兄弟项的 fit-content flex 行）的普通 flex 子项，由宿主居中分配宽度；`input-dock` 仍用 `.dqp-dock-inset` 对齐卡片。宽度拟合改用小数内容盒宽度（`getBoundingClientRect().width` 减左右 padding，不可用或为 0 时回退 `clientWidth`），并在按钮组（`joined`）拟合时扣除 `.dqp-group .dqp-chip` 的 `-.5px` 相邻重叠，消除行自身宽度反馈给测量的问题；主会话有 / 无 ContextMeter、embedded 会话变体（百分比 card-max token）都能稳定显示并正确舍弃。
- **按钮组 + 超出时 = 换行 降级为横向滚动**：按钮组形态下整排不能拆行，「换行」按「横向滚动」生效（存储的设置值不变，设置页提示同步说明）；非按钮组「换行」照常另起多行。
- **项目上下文跟随已挂载会话**：`activeProject` 改为随已挂载会话 `Chips` 注册 / 卸载的可订阅 store，管理页订阅该 store；离开会话或没有任何挂载会话行时项目档禁用并提示，不再显示上次项目的陈旧上下文；从某个会话点齿轮打开管理页时管理该会话项目。项目档自动回退或项目切换时清理未完成的删除 / 清空确认、图标选择和拖拽状态。
- **存储健壮性**：全局与项目短语 hook 在挂载 / 重新聚焦时从 `localStorage` 重读并与缓存比较，避免无挂载期间外部窗口写入后被旧缓存覆盖；`storage` 事件支持 `key=null`（`localStorage.clear`）；写入改为先 `setItem` 成功再更新内存与通知，失败仅告警并保持原状态，不把未保存显示成已保存。
- **Windows 项目键规范化与旧键兼容**：盘符路径统一转为小写 + `/` 分隔 + 去尾斜杠（`C:\Repo` / `c:/repo` / `C:\Repo\` → `c:/repo`，`C:\` / `C:/` / `C:` → `c:/`），UNC 路径小写为 `//server/share`，POSIX 路径保持大小写敏感、只去尾斜杠；显示名仍用原始路径的 basename（保留原始大小写）。读取旧存储键时先规范化并合并，旧数据不丢，下次写入迁移为规范键。
- **宽度缓存作用域与失效**：项目短语额外使用 `project:<id>` 缓存键（`data-dqp-phrase-id` 仍为原 id），跨作用域缺 id 的 fallback 不冲突；标签、图标、密度、按钮内容、按钮组状态与当前短语集合变化时清空宽度缓存并重测，避免被舍弃的短语长期保留旧宽度。
- **测试与预览基础设施**：`test/smoke.mjs` 的假 DOM 改为递归展开数组子节点，修正原有宽度 fixture 的期望并真正断言测量缓存；提供卸载 / 清理，避免 `storage` 监听残留和假阳性；新增 `activeProject` 生命周期、存储刷新、事务写入失败、Windows 路径、按钮组 + 换行、缓存失效等回归。`test/preview.mjs` 不再引用 `.dqp-dock-fill`，包装改名并注明按宿主 InputBar 几何仿写（非真实宿主类名），ContextMeter 放到行之后、去掉 `overflow-x:hidden`，手机预览加入 `--shot`。
- **文档、版本与索引同步**：README、`docs/ARCHITECTURE.md`、`docs/CONFIGURATION.md`、`docs/DISPLAY.md`、七语 `docs/DETAIL*.md` 与 `docs/images/README.md` 同步到当前行为；`package.json` 版本 0.14.2；`index.json` 只更新中英文描述（体现全局 / 项目两级与十一项显示设置），未添加 0.14.2 版本条目，发布与市场索引条目由后续流程处理。真实浏览器 160 场景为开发机一次性人工验证，仓库内不提供可复跑脚本。

## 0.14.1

- **修复手机 / 窄屏下「按钮组 + 紧凑」退化成普通按钮**：默认输入框下方行曾误用输入框上方的 `.dqp-dock-inset` 相对宽度公式（`width: calc(100% - …)`），而宿主 `composer.dock` 外层是 fit-content 居中容器；手机窄屏、较窄窗口或不渲染 ContextMeter 时行宽被自身内容压窄，宽度拟合把短语与尾控件一路舍弃到只剩一条，命中 `.dqp-group .dqp-chip:only-child` 的圆角规则，看起来就像一个普通按钮。默认行改用确定宽度的 `.dqp-dock-fill`：按 `--dsh-composer-card-max-width` 减两侧 `--dsh-composer-dock-inset` 计算，`box-sizing:border-box`、`max-width:100%`、`margin:0 auto` 并保留左右 padding，窄屏随宿主收缩；`PLACEMENTS` 中 `composer-dock` 设 `fill: true`，输入框上方行继续用 `.dqp-dock-inset`。
- **宽度测量改用内容盒并修正按钮组间距**：`measure()` 通过 `contentWidthOf(node)` 取内容盒宽度（`clientWidth` 减 `getComputedStyle` 的左右 padding，样式不可用或 padding 非法时回退 `clientWidth`），不再把 padding box 当可用宽度，修复 320px 窄屏下按钮组横向溢出约 6px；`fitRowToWidth` 在 `joined`（按钮组）下不再给组内尾控件重复计 gap，修正边界宽度下过早丢弃「收起」/「管理」，英文 / 分数等较长标签不再误退化。默认行与上方行的首帧 0 宽 / rAF 补测逻辑不变。
- **设置页分组卡与短语行按钮组类名分离**：ManagerPage 的分组卡由 `.dqp-group*` 改为 `.dqp-card` / `.dqp-card-head` / `.dqp-card-title` / `.dqp-card-body`（含 `settingGroup` DOM 与窄屏媒体查询），避免与短语行按钮组的 `.dqp-group` 同名类在设置页与短语行同时挂载时相互覆盖样式；短语行 `.dqp-group` 与外层 `.dqp-groups` 保持不变。
- **测试与预览覆盖**：`test/smoke.mjs` 新增默认行 `.dqp-dock-fill` / 上方行 `.dqp-dock-inset` 类与 CSS 规则断言、内容盒 padding 测量（含无样式与非法 padding 回退）回归、`joined` 无组内 gap 回归、管理页使用 `.dqp-card*` 且不含 `.dqp-group*` 断言；`test/preview.mjs` 的 stack / 手机预览改为真实宿主 `.VbV8` + `.hostDock` 包装，新增 320 / 360 / 390 宽度下按钮组 + 紧凑、默认两条 / 4 条长短语 / 4 条图标、有 / 无 ContextMeter 的预览与加载时布局探针。另经真实 Chromium + React 18 宿主包装跑过 320 / 360 / 390 / 900 × DPR 1/2 × 有 / 无 meter × 按钮组 + 紧凑 / 整排 + 标准 × 5 组标签共 160 个场景，全部通过；`node --check`、`test/smoke.mjs`（3 条 PASS）与 `test/preview.mjs` 均通过。已知残余：宿主 `embedded` 会话变体的百分比宽度风险仍在（非主会话路径），不影响本次主会话修复。

## 0.14.0

- **短语支持全局 / 项目两级**：短语分「全局」与「当前项目」两级归属。全局短语沿用 `dsh.quick-phrases.v1`，原格式与原有短语不变（原有短语自动视为全局，默认两条「继续」「发版」也是全局）；项目短语存新键 `dsh.quick-phrases.projects.v1`，值为 `{ "<项目路径>": Phrase[] }`，只保存非空项目数组。项目键取当前会话 cwd（取不到时回退 workspace path，去尾部斜杠），项目显示名取 workspace 标题，否则用目录名。全局设置项仍为 11 项，未新增显示设置；存储键由 14 个增至 15 个。
- **短语行合并顺序**：当前项目级短语在前、全局短语在后，两级都经过原有的 text 非空 / 单条 hidden 过滤，再套用最多显示、溢出方式、宽度拟合、自动收起与整排隐藏等既有逻辑；无项目时仍只显示全局短语。
- **管理页分级切换**：设置页「快捷短语」的短语区块新增「全局 / 项目」两级分段标签；管理、新增、删除、隐藏、图标、拖动 / ↑ / ↓ 排序都只作用于当前选中级别，清空只清当前档；全局档保留「恢复默认短语」，项目档不提供该按钮；未识别到当前项目时项目档禁用并提示，从无项目入口打开设置页时只有全局可用。项目档旁显示当前项目名。
- **独立存储订阅与降级**：全局与项目短语各自持有独立的 store 并订阅 `storage` 事件；未识别到项目时项目档降级为仅全局，不影响既有短语行行为。
- **依赖升级**：`@deepseek-ai/schemastery` 由 3.19 升级到 3.20（`~3.20.0`），未改动其他依赖与 `engines`。
- **文档、卡片与版本同步**：`package.json` 版本升至 0.14.0，描述与七语 `locale/*.json` 卡片描述补充全局 / 项目两级；README、`docs/CONFIGURATION.md`、`docs/ARCHITECTURE.md`、`docs/DISPLAY.md`、`docs/DETAIL*.md` 同步两级管理、合并顺序、存储键与项目识别说明，并补充对应测试覆盖点。`index.json` 未改动（发布索引由另行流程处理）。

## 0.13.4

- **确认兼容 DSH 0.3.0-rc.3**：本机已安装、npm 已发布的最新 DSH 为 0.3.0-rc.3，落在现有 `engines.dsh` 范围 `^0.2.2-rc.3 || ^0.3.0-rc.1` 内（semver 校验通过），范围无需改动。对照 v0.3.0-rc.2 → rc.3 升级指南（Chat 模式工具、computer-use 技能默认注册、CUA 默认开启、原生构建产物清理），没有条目触及本插件使用的 `conversation.composer.dock`、`conversation.input.dock`、`conversation.input.right`、`settings.section`、`settings.section.icon` 插槽，也没有触及 `window.__ModuleLoader__`、`webServer.register` 或 schemastery；客户端与 Host 代码无需改动。已用 rc.3 重跑 `node --check`（client.js / index.js）、`test/smoke.mjs` 与 JSON 校验，全部通过；用 rc.3 自带 Node 直接加载 `index.js`，`Config` / `CONFIG_PATH` / `apply` 均可导出。

## 0.13.3

- **修复新加快捷词 / 隐藏后界面不实时刷新**：`Chips` 组件把 `useChipBorder()` 误放在两处提前 `return null`（位置不匹配、整排隐藏）之后，违反 React Hooks 规则——隐藏或切换位置时 hook 数量从 20 变成 19，React 放弃本次更新，导致新短语或隐藏状态要等到下次重挂载才显示。已把该 hook 上移到其余 hook 一起无条件调用；`test/smoke.mjs` 增加 hook 数量恒定与「新增短语下一帧即显示」的回归断言。

## 0.13.2

- **确认兼容 DSH 0.3.0-rc.2**：已安装的 DSH 0.3.0-rc.2 落在现有 `engines.dsh` 范围 `^0.2.2-rc.3 || ^0.3.0-rc.1` 内，范围无需改动；插件的插槽、`webServer.register` 与配置字段未发现变化，客户端与 Host 代码保持不变。

## 0.13.1

- **兼容 DSH 0.3.0-rc.1**：`engines.dsh` 改为 `^0.2.2-rc.3 || ^0.3.0-rc.1`，保留原 0.2.2-rc.3–0.2.x 支持并新增 0.3.0-rc.1–0.3.x。用并集而非单一宽范围，是因为 semver 只在相同 `(major,minor,patch)` 元组内纳入预发布版本：`>=0.2.2-rc.3 <0.4.0-0` 会拒绝 0.3.0-rc.1。对照已安装 DSH 0.3.0-rc.1 的升级指南（v0.2.2-rc.3 至 v0.3.0-alpha.1），没有条目触及本插件使用的插槽（`conversation.composer.dock`、`conversation.input.dock`、`conversation.input.right`、`settings.section`）、`webServer.register`、`window.__ModuleLoader__` 或 schemastery；客户端与 Host 代码无需改动。
- README 与七语插件卡片的支持范围说明同步到新范围。功能、配置、存储键与插件行为不变。

## 0.13.0

- **图标库扩充到 28 个，以代码/开发类为主**：在原有 12 个之外新增 16 个——`braces`、`brackets`、`commit`、`branch`、`database`、`server`、`cloud`、`chip`、`package`、`file-code`、`folder`、`key`、`lock`、`shield`、`flask`、`link`。全部沿用同一套 24px 网格、发丝描边与 `currentColor`；图标面板按 26px 方格自动换行，不新增设置项或存储键。
- **修复多码点 emoji 图标被截断**：图标输入框改为取第一个字形（grapheme cluster），而不是只取第一个码点——❤️、🇨🇳、👍🏽、👨‍👩‍👧‍👦、1️⃣ 这类由变体选择符、肤色修饰、ZWJ 组合、旗帜对或 keycap 组成的 emoji 现在完整保留；运行时优先用 `Intl.Segmenter`，不可用时回退到内置的 emoji 扩展规则。单码点 emoji 与普通字符行为不变。
- **文档与测试同步**：`docs/ARCHITECTURE.md`、`docs/DISPLAY.md` 与七语 `docs/DETAIL*.md` 的说明改为「取第一个字形」；`test/smoke.mjs` 增加多码点 emoji 断言。
- 存储键、设置项与其余插件行为不变。

## 0.12.2

- **文档美化与拆分**：README 瘦身为门面，新增显示参考 `CONFIGURATION` / `DISPLAY` 两篇专题；`DETAIL` 中英版美化排版并挂接专题链接，`ARCHITECTURE` 去重。
- 仅文档改动，功能、配置、存储键与插件行为均不变。

## 0.12.1

- **多语文档同步**：`docs/DETAIL.en.md`、`DETAIL.es.md`、`DETAIL.fr.md`、`DETAIL.de.md`、`DETAIL.ru.md`、`DETAIL.pt.md` 同步到 0.12.0 的十一项设置与新增选项——两组设置表（11 行）、按钮密度 / 按钮内容 / 最多显示 / 超出时 / 收起按钮、统一短语面板、三类维护动作、六个新存储键与 Host Config 段落；默认短语统一为两条，窄屏 textarea 改为 44px。
- **中文文档两处修正**：工具行位置说明改为溢出处理由「超出时」决定；窄屏舍弃说明不再声称“不需要任何设置”，改为默认「舍弃末尾」无需额外设置、可改用「换行」或「横向滚动」。
- 功能、配置、存储键与插件行为均不变。

## 0.12.0

- **设置页设计层重构**：管理页改为「显示与形态」「容量与交互」两张分组卡，下方是一个统一短语面板（共用面板边框与发丝分隔线）；抽出 `settingField` / `settingGroup`，压缩标签、下拉与说明的纵向间距，窄屏（≤560px）继续保留触控目标放大与完整说明，textarea 最小高度改为 44px。所有既有功能与交互不变。
- **新增五项显示设置**：按钮密度（标准 / 紧凑 / 宽松），统一调整高度、内边距与最大宽度，工具行自动降一档；按钮内容（仅文字 / 图标优先 / 图标+文字），图标优先在无图标时回退名称；最多显示（全部 / 3 / 5 / 8 / 12），超出部分保留在列表但不渲染；超出时（舍弃末尾 / 换行 / 横向滚动），默认仍按真实宽度从末尾舍弃；收起按钮（显示 / 隐藏），关闭后自动收起仍生效。设置项由 6 项增至 11 项，新增存储键 `density.v1`、`content.v1`、`maxcount.v1`、`overflow.v1`、`collapseentry.v1`。
- **冲突与分层规则**：`短语行显示` 为「收成胶囊」或「彻底隐藏」时，密度、内容、最多显示、超出时、收起按钮五项禁用并降透明度；「彻底隐藏」再禁用自动收起与管理入口。`隐藏 > 胶囊 > 自动收起` 的优先级不变；`换行` / `横向滚动` 跳过宽度拟合，`舍弃末尾` 保留「收起 → 管理 → 末尾短语」的舍弃顺序。
- **维护动作拆分**：原来的单一「恢复默认」拆为三个两步确认动作——恢复默认短语（内置两条）、清空短语（全部移除，空列表置灰）、恢复全部设置（恢复 11 项设置，不动短语）。
- **Host Config 作为初始值**：Host 半通过 `GET /plugins/dsh-quick-phrases/config` 暴露插件管理器中的配置；客户端每次激活读取一次，只对从未写过本地键的设置生效（内存 seed、不落盘）。优先级为「本地设置 > Host Config > 内置默认」，插件管理器里后续修改在未被本地覆盖时仍生效；「恢复全部设置」删除本地键后重新交回 Host Config / 内置默认。
- **文档与测试同步**：README、`docs/DETAIL.md`、`docs/ARCHITECTURE.md`、七语 `locale/*.json` 卡片描述与 `package.json` 描述同步到 11 项设置；`test/smoke.mjs` 覆盖密度持久化与容器类、三种内容、条数截断、换行/滚动、收起开关、恢复/清空短语与 Host seed，`test/preview.mjs` 同步新的字段类名。

## 0.11.0

- **短语行第四种形态「按钮组」**：`短语行显示` 下拉由三态扩到四态——显示整排 / 按钮组 / 收成胶囊 / 彻底隐藏。按钮组把短语连成一个连续分段控件（无间隙、每条仍可点），「收起」按钮与齿轮管理入口也在同一段里，按宽度拟合决定是否出现（窄了先舍弃收起、再舍弃管理），管理入口仍受 `manage.v1` 的 `hidden` 支配；选择按钮组会同时清掉彻底隐藏与折叠状态。新增存储键 `dsh.quick-phrases.rowstyle.v1`（`row` / `group`，默认 `row`），旧键 `hidden.v1` / `collapsed.v1` 语义不变；四态统一由 `rowModeOf(hidden, collapsed, style)` 派生，优先级为 `hidden > collapsed > rowstyle=group > full`。
- **短语图标按条设置**：管理页每张短语卡片新增图标控件（12 个内置图标 + 可粘贴 emoji +「不显示图标」）。图标存在该条短语的 `icon` 字段（字符串，默认空），不新增存储键、没有全局默认值；按钮组与胶囊形态下用图标替代文字标签，整排形态仍显示文字，文字保留在 title / aria-label 供无障碍使用。
- **管理入口三值口径修正**：`管理入口` 仍是文字按钮 / 齿轮图标 / 隐藏入口三项、默认文字按钮，但 `text` 与 `icon` 目前外观相同（都渲染同一个齿轮），真正的差别只有「显示齿轮」与「隐藏入口」；`text` 仅作为历史遗留的存储默认值与标记类保留，键保留以兼容既有 localStorage。
- **边框选项**：新增第 6 个全局行为选项「边框」（存储键 `dsh.quick-phrases.border.v1`，值 `line`/`none`，默认 `line`）。`none` 时短语按钮、管理齿轮、收起按钮、收起胶囊及设置页按钮预览去掉描边并回退到背景色区分；按钮组形态下各分段改用 1px 内嵌细线分隔；键盘焦点环不受影响。该选项与「短语行显示」正交：整排、按钮组、胶囊各自独立支持有边框/无边框；「彻底隐藏」不渲染按钮，因此无可见效果。
- **文档同步**：`package.json` 版本号与描述、七语 `locale/*.json` 卡片描述、`README.md`、七语 `docs/DETAIL*.md`、`docs/ARCHITECTURE.md` 与本文同步到 0.11.0 的四态行形态、按条短语图标与三值管理入口。设置页全局行为选项现为 6 项（显示位置 / 点按行为 / 短语行显示 / 边框 / 管理入口 / 输入框有内容时），其中「边框」控制有边框/无边框（默认有边框，兼容既有用户观感）；短语图标不在其中。

## 0.10.4

- **升级 GitHub Actions**：将 `checkout` 与 `setup-node` 统一升级到 v7（`.github/workflows/ci.yml`、`.github/workflows/release.yml`），CI 与发布流程保持兼容。
- **补齐市场索引**：将 0.10.3 的市场索引更新纳入本版发布记录（`index.json`），市场元数据与实际发布版本对齐。
- 功能、配置与存储键均不变，插件行为与 0.10.3 一致。

## 0.10.3

- **修复 Host 端 schemastery 加载**：改用完整锚点顺序（profile / app.asar / 可执行文件 / 已知安装根 / 自身）定位 schemastery；`resolve` 后若命中 CJS 入口则换为其 ESM 文件，按顺序 `await import` 并配合顶层 `await`，避免 symlink 工作区 bundle 经 realpath 解析裸 import 导致的 `ERR_MODULE_NOT_FOUND`，以及 Node 24 下双格式包并发加载的 `ERR_REQUIRE_ESM_RACE_CONDITION`。五项 Host Config 声明与客户端行为完全不变。

## 0.10.2

- 本版内容与 0.10.1 相同：文档排版美化（README 目录与拆段、七语详情统一排版、工程与架构文档目录与引用块），不涉及功能改动、配置或存储键变更，插件行为不变。
- 因 npm 发布改由 GitHub Actions CI 的 Trusted Publishing（OIDC）独占执行，重发此补丁版本，让 CI 走完整的发布流程并成功一次；本地不进行 publish。

## 0.10.1

- **文档排版美化（不涉及功能改动）**：README 新增目录、拆段并给代码块标注语言；七语 `docs/DETAIL*.md` 统一排版与结构，存储键示例改用代码块；`CONTRIBUTING.md`、`SECURITY*.md`、`CODE_OF_CONDUCT.md`、`docs/ARCHITECTURE.md`、`docs/images/README.md` 补目录并用引用块突出提示。仅调整排版与可读性，保留全部功能、配置、存储键与版本事实，插件行为不变。

## 0.10.0

- **短语行窄屏按实际可用宽度逐级舍弃**：不再依赖固定 px 断点，用 `ResizeObserver` 测容器宽度并缓存每个胶囊实测宽度，配合纯函数 `fitRowToWidth` 计算存活方案。舍弃顺序固定为「收起 → 管理 → 短语从末尾往前」，极窄时只保留第一条可用短语、不丢光；无短语时收起与管理仍可达。窗口变宽自动恢复，不新增设置项，三态 full/pill/hidden、自动收起、单条隐藏与管理入口三态等既有行为不变。
- 测试探针 `window.__DQP_WIDTH_FIT__` 支持在无 DOM 的沙箱里注入宽度，`test/smoke.mjs` 覆盖四级舍弃顺序，`test/preview.mjs` 新增窄屏宽度降级预览；README、`docs/ARCHITECTURE.md`、七语 `docs/DETAIL*.md` 同步说明。未新增用户可见文案 key，未 bump 版本号。
- **设置 / 管理页小屏设计优化**：`MANAGER_CSS` 的 `@media (max-width:560px)` 段只做排版优化——选项标签与下拉同行（长标签自然换行）、每项说明完整保留、触控目标放大（按钮 / 图标 ≥36px、textarea 最小 52px）、区块头标题与按钮平分一行、页边距收紧、预览改为可换行不再省略号截断、所有长文本 `overflow-wrap:anywhere` 防溢出。**不删任何元素、不改任何功能**，与短语行的「按宽度舍弃」是两套独立逻辑。README、`docs/ARCHITECTURE.md`、七语 `docs/DETAIL*.md` 同步说明；未 bump 版本号。
- **修复真机 WebView 下同一宽度、不同会话降级不一致**：同一设备同一宽度，有的会话正常显示整排、有的却提前舍弃控件。三处根因一并处理：① **首帧测量无兜底**——首帧 `clientWidth` 常为 0，无 `ResizeObserver` 的 WebView 里之后不再测量，行一直按「无宽度」处理；改为用 `requestAnimationFrame`（缺失时降级 `setTimeout(0)`）做有界延迟补测（最多 3 次、仅在宽度仍为 0 时重试），保证二次测量，且只有测量值真变化才触发重渲染，卸载时清理回调。② **宽度缓存按 DOM 下标索引、被折叠胶囊污染**——收起后的 `.dqp-pill` 与行尾控件被当成短语写进缓存，舍弃短语后下标错位导致降级结果漂移；改为短语 chip 带 `data-dqp-phrase-id`、缓存按 `phrase.id` 索引，测量时显式排除 `.dqp-pill` 与「收起 / 管理」按钮。③ **测试探针全局无条件读取**——`window.__DQP_WIDTH_FIT__` 的遗留值会改变生产渲染；探针收进工厂闭包并加 `enabled` 开关（setter 自动启用、`reset` 同时关闭并清空），生产渲染默认不读探针。仅渲染层改动，不 bump 版本号、不新增设置项或文案 key。

## 0.9.2

- **补齐支持版本与分类的用户可见声明**：README 安装前置与七语插件卡片元数据明确标注支持的 DSH SemVer 范围 `^0.2.2-rc.3`（0.2.2-rc.3 起、0.3.0 之前）与分类「界面增强 / UI Enhancements」；经核对市场索引的权威字段（`versions[].engines.dsh`、`metadata.categories.ui`、`metadata.category: ui`）已完整合法，未作改动。

## 0.9.1

- **修复设置页说明文字被裁剪**：五项选项的说明文字不再被单行省略号截断，改为自然换行完整显示；宽屏与 390 小屏下均完整可见、无横向溢出。

## 0.9.0

- **默认短语精简**：默认短语收敛为「继续」「发版」两条，短语行更清爽。
- **发版按钮改为四步工作流**：发送内容改为本地化的「提交，推送，发布新版本，更新到本地」，中 / 英 / 西 / 法 / 德 / 俄 / 葡七语各有对应文案。
- **本地化自动跟随 DSH 当前语言**：优先使用宿主 locale seat 的 `t`，取不到时以 `navigator.language` 兜底并扩展到七语，无需手动选语言。
- 测试同步：`test/smoke.mjs` 覆盖七语文案与语言跟随，`test/preview.mjs` 同步发版按钮文案。

## 0.8.0

- **修复小屏设置页无法滚动**：去掉 `.dqp-page` 的嵌套滚动与不确定高度，改由宿主 `.options` 统一承担滚动，小屏上设置内容可以正常滚到底。
- **精工仪表风视觉重塑管理页**：快捷短语管理页整体换成精工仪表风——刻度化标签、紧凑卡片与细线分隔，视觉更统一；同步新增宽屏 / 小屏 / 滚动状态预览图。
- **求 star 提示与七语本地化**：设置页底部新增求 star 引导（提示文案 + GitHub 链接），中 / 英 / 西 / 法 / 德 / 俄 / 葡七种语言各 69 个 key，切换语言时文案同步；新增求 star 状态预览图。
- **按苹果设计理念压缩纵向占用**：收紧间距与行高、精简卡片留白，设置页整体更紧凑——宽屏纵向占用减少 26.4%、小屏减少 31.2%，减少来回滚动；同步新增紧凑版预览图。
- **求 star 指路文案**：诚实说明 GitHub 没有指向仓库 Star 按钮的官方深链 / 锚点，链接仍指向仓库主页，提示用户到主页右上角自行点 Star，不做无效的「直达按钮」承诺；同步更新预览图。
- **短语行图标化**：行尾「收起」与「管理」改为纯图标胶囊（收起箭头 / 齿轮），不再显示文字标签，文案只保留在 title / aria-label 供无障碍使用；收起后整排仅留一个展开图标胶囊，点按临时展开。同步新增展开 / 收起状态的界面预览图。

## 0.7.1

- **README 多语言与 star 提示**：README 顶部新增 7 种语言切换行（中 / 英 / 西 / 法 / 德 / 俄 / 葡），并补上给项目点 star 的引导提示。
- **locale 新增五种语言**：插件卡片元数据新增西班牙语、法语、德语、俄语、葡萄牙语五种语言，剔除日语，与 README 的语言覆盖保持一致。
- **docs 五种语言详情页**：新增西班牙、法、德、俄、葡五种语言的详情页，与既有中英详情页并列，方便非中英用户阅读。
- **补齐 Git Flow 与签名 tag 规范文档**：新增 Git Flow 分支模型说明与 SSH 签名 tag 规范文档，统一分支命名、发布流程与 tag 签名要求。

## 0.7.0

- **新增 Host Config 声明式元数据**：`index.js` 引入 `@deepseek-ai/schemastery`（`~3.19.0`），导出 `Config`，声明显示位置、点按行为、短语行显示、管理入口、输入框有内容时五项配置，取值的白名单与默认值与客户端现有下拉一一对应；`cordis.patch.yml` 同步补上五项默认配置。**诚实说明：这里的 `Config` 只是给插件管理器看的元数据，客户端包没有读取 Host 配置行的桥接，改这些值不会驱动客户端行为；实际行为仍需在「设置 → 快捷短语」里调整，由 localStorage 持久化。** 新增依赖已写入 `package.json` 的 `dependencies`。
- **修正 CSS 字符串拼接 bug**：`client.js` 的 `MANAGER_CSS` 中 `.dqp-foot` 一行末尾漏了 `+`，导致其后的样式定义被拼成一个无效 CSS 选择器、整段样式失效；补回 `+` 后字段与管理卡片样式恢复。
- **补齐配置项文档**：README、`docs/DETAIL.md` / `docs/DETAIL.en.md`、中英 `locale` 插件卡片描述新增五项配置的可选值、默认值与作用说明（选中即生效、无需重启）；`test/smoke.mjs`、`test/preview.mjs` 与既有行为保持不变，复跑全绿。

## 0.6.0

- **短语行三态下拉**：设置里原来的「显示短语行」开关换成 `短语行显示` 下拉，直接选 **显示整排** / **收成胶囊** / **彻底隐藏**。值由既有键推导（`hidden` 优先，其次 `collapsed`），切换时组合写 `dsh.quick-phrases.hidden.v1` 与 `dsh.quick-phrases.collapsed.v1`，**不新增第四套状态键**；选「彻底隐藏」时仍保留「整排已隐藏」徽标与恢复提示。
- **管理入口可配置**：新增 `管理入口` 下拉（新键 `dsh.quick-phrases.manage.v1`，值 `text` / `icon` / `hidden`，默认 `text`）：文字「管理」chip、齿轮 `svg` 图标（无障碍名称仍是「管理」，点击行为不变），或从行尾完全隐藏。隐藏后管理页仍从 **设置 → 快捷短语** 进入，下拉 hint 写明了这一点。
- 新存储键复用 `makeEnumStore`，读写白名单校验与旧键一致；「短语行显示」不占新键。
- 中英字典对称：新增 rowmode / manage 三组选项名与 hint，替换旧的 `manager.visible*` 键；`test/smoke.mjs` 增加 zh/en 键集合完全对称的断言。
- `test/smoke.mjs` 覆盖三态短语行（默认 full、pill 写 `collapsed='1'` 且只剩胶囊、hidden 写 `hidden='1'` 且整排为 `null`、full 把两键写回 `'0'` 并恢复六个 chip）与三态管理入口（text / icon 含 svg 且无文字 / hidden 无管理 chip 但短语 chips 仍在，分别持久化到 `manage.v1`）；原有收起、自动收起、单条隐藏用例保持通过。
- `test/preview.mjs` 跟着新的下拉渲染，新增 `/tmp/dqp-modes-*.html` 三态短语行 + 三态管理入口状态页；README、`docs/DETAIL*.md`、`docs/ARCHITECTURE.md` 同步。

## 0.5.0

- **整排可彻底隐藏**：设置里的「显示短语行」开关关掉后，短语行从界面**完全消失**——不再留小胶囊，也不占位，界面上什么都不显示。只有回到 **设置 → 快捷短语** 重新打开开关才恢复，开关旁标注「整排已隐藏」并说明恢复路径（中英对称）。
- **收起与彻底隐藏分开**：行尾「收起 ▾」和「输入框有内容时」的自动收起仍然把整排折成一个小胶囊，点胶囊展开；`hidden` 优先，彻底隐藏时连胶囊都不渲染。
- 存储新增 `dsh.quick-phrases.hidden.v1`（`1` / `0`，缺省 `0`）；重新打开开关时同时清掉 `collapsed`，直接回到整排。
- 渲染顺序固定为「先判是否本位置 → 再判 hidden → 再算折叠」，hook 数量不随状态变化。
- `test/smoke.mjs` 补彻底隐藏的往返断言；`test/preview.mjs` 增加「整排完全隐藏」的渲染；README、`docs/DETAIL*.md`、`docs/ARCHITECTURE.md` 同步。

## 0.4.0

- **整排可收起**：行尾新增「收起 ▾」，点一下整排缩成一个小胶囊「▸ 快捷短语」，点胶囊临时展开；管理页新增「显示短语行」开关，关掉后同样只剩胶囊。
- **输入框有内容时自动收起**：默认「自动收起」——草稿或附件一出现就缩成胶囊，草稿清空后自动展开；也可选「保持显示」。收起状态下展开点按钮，仍然插到光标处，不覆盖草稿。
- **单条短语可隐藏**：管理页每张卡片新增眼睛开关，隐藏后该按钮从短语行消失，卡片留在管理页、标上「已隐藏」并变暗，再点一次恢复。
- 存储新增 `dsh.quick-phrases.collapsed.v1` 与 `dsh.quick-phrases.autohide.v1`，短语条目新增 `hidden` 字段（旧数据缺省为 `false`，无需迁移）。
- 管理页、短语行与文档截图同步更新：示意图新增「输入框有草稿时自动收起」与四个设置项。

## 0.3.5

- 文档截图改成自说明的**界面示意图**：图内带「界面示意图」标题，README 与发布说明都注明不是真机截屏。
- 修正示意图里的布局：输入框下方一排现在画在卡片**下面**（之前错画在上面），并去掉调试用的虚线框。
- **修正「输入框下方」的对齐**：该位置的短语行现在也按宿主 dock 几何（`--dsh-composer-side-clearance` / `--dsh-composer-dock-inset`）计算宽度并居中，和「输入框上方」一样与卡片内边对齐，不再贴整列左缘。

## 0.3.4

- 文档与发布说明同步：README 的 npm / 市场 / 本地目录三种安装方式、CONTRIBUTING 的完整发布流程、`docs/ARCHITECTURE.md` 的 `index.json` 说明。
- 市场索引补上 `0.3.4` 版本，`0.3.3` 作为首次 npm 发布保留在版本列表里。

## 0.3.3

按 DSH 插件发布方式分发：

- **发布到 npm**：包名 `dsh-quick-phrases`（原 `@local/dsh-quick-phrases`），`publishConfig` 固定 npmjs 与 public，可直接 `dsh plugin --profile <name> add dsh-quick-phrases` 安装。
- **新增市场索引** `index.json`（format 1）：声明名称、中英简介、分类、关键词与 npm 版本，已通过 `@deepseek-ai/dsh-plugin-market-index` 的 `parseMarketIndex` 校验；加到 Discover 的 Index sources 即可搜索安装。
- **`engines.dsh`** 声明 `^0.2.2-rc.3`，市场与 `plugin_manager` 据此判断兼容性。
- README 增加 npm / 市场 / 本地目录三种安装方式；CONTRIBUTING 补完整发布流程（发布、索引、校验、tag 与复核）。

## 0.3.2

文档与开源配套（不改插件行为）：

- 新增 `LICENSE`（MIT）、`CONTRIBUTING.md`、`SECURITY.md`、`CODE_OF_CONDUCT.md`。
- 新增 GitHub 配套：Issue 表单、PR 模板、`.github/workflows/ci.yml`（`node --check` + smoke）。
- 新增 `.editorconfig`、`docs/ARCHITECTURE.md`（插槽 / 数据层 / 样式 / 测试说明）与 `docs/images/` 截图。
- 重写 `README.md`：功能、安装、位置与点按行为、数据与隐私、开发命令、目录结构。
- `test/smoke.mjs` 改为相对路径读取 `client.js`；`test/preview.mjs` 自动发现 Playwright Chromium，并可用 `DQP_CHROME` / `DQP_ASAR` 覆盖。
- `package.json` 补齐 `license` / `author` / `repository` / `homepage` / `bugs` / `keywords` / `engines`。

## 0.3.1

- **管理页重做**：两项行为设置收成紧凑下拉框（显示位置 / 点按短语时），不再各占一张卡片。
- **短语编辑器**：一条短语一张卡片——左侧手柄可直接拖动排序，显示名称就地编辑，下方发送内容自动撑高，底部实时显示按钮预览与字数。
- **删除防误触**：✕ 第一次只进入「确认」态，4 秒后自动撤回，再点一次才删除。
- **新增短语**：追加空卡片并自动聚焦到名称；「恢复默认」移到左侧，避免误触。
- 文档同步（`docs/DETAIL.md` / `docs/DETAIL.en.md`）。

## 0.3.0

- **点按即发送（默认）**：输入框为空且没有附件时，点一下短语按钮就直接把这条短语发出去；输入框里已有内容或附件时改为插到光标处，不会覆盖正在写的内容。
- **点按行为可选**：设置页新增「点按短语时」——「直接发送」/「填入输入框」，默认直接发送，选择存在 `dsh.quick-phrases.click.v1`。
- **显示位置可选**：短语行可以在「输入框下方（默认）」「输入框上方」「工具行右侧」之间切换，切换即时生效。
- **修正「输入框上方」对齐**：按宿主 dock 卡的几何（`--dsh-composer-card-max-width` / `--dsh-composer-side-clearance` / `--dsh-composer-dock-inset`）计算宽度并居中，胶囊左边缘与输入卡片文字内边对齐；同时排到排队条、待办面板之上，不再把它们和卡片拆开。
- **修正主按钮配色**：前景改用 `--dsw-alias-label-primary-foreground`（与宿主 primary 按钮一致），悬停不再抢回次级底色，删掉绕过 token 的 `prefers-color-scheme` 硬编码。

## 0.2.0

- 管理页：新增 / 编辑 / ↑↓ 调序 / 删除 / 恢复默认，即时保存。
- 「显示名称」与「发送内容」分开编辑。

## 0.1.0

- 首个版本：输入框下方一排短语按钮，点击写入当前会话草稿。
