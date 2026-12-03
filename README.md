# dsh-quick-phrases

[![CI](https://github.com/pengtang1024/dsh-quick-phrases/actions/workflows/ci.yml/badge.svg)](https://github.com/pengtang1024/dsh-quick-phrases/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/pengtang1024/dsh-quick-phrases)](https://github.com/pengtang1024/dsh-quick-phrases/releases)
[![npm](https://img.shields.io/npm/v/dsh-quick-phrases?logo=npm)](https://www.npmjs.com/package/dsh-quick-phrases)
[![License: MIT](https://img.shields.io/github/license/pengtang1024/dsh-quick-phrases)](LICENSE)

语言：[简体中文](docs/DETAIL.md) · [English](docs/DETAIL.en.md) · [Español](docs/DETAIL.es.md) · [Français](docs/DETAIL.fr.md) · [Deutsch](docs/DETAIL.de.md) · [Русский](docs/DETAIL.ru.md) · [Português](docs/DETAIL.pt.md)

给 DeepSeek Harness（DSH）的输入框加一排快捷短语按钮：`继续`、`提交`、`推送`、`发版` 这类天天要打的字，点一下就送进输入框或直接发出。

按钮上显示的**名称**和真正发出的**内容**分开编辑，所以按钮可以很短，话可以很长。

> Composer decoration for DeepSeek Harness: a row of quick-phrase chips whose captions and sent text are edited separately, optional icons per phrase, plus a management page in Settings.

![短语行](docs/images/row-dark.png)

> 文档里的截图都是**界面示意图**：由 `test/preview.mjs` 把真实组件套上宿主主题 token 渲染出来，不是真机截屏。实际观感以运行中的界面为准。

**目录**

- [功能](#功能)
- [安装](#安装)
- [使用](#使用)
  - [放在哪里](#放在哪里)
  - [管理页](#管理页)
  - [短语图标](#短语图标)
  - [收起与隐藏](#收起与隐藏)
  - [窄屏自动舍弃](#窄屏自动舍弃)
- [数据与隐私](#数据与隐私)
- [开发](#开发)
- [文档](#文档)
- [许可证](#许可证)
- [支持本项目](#支持本项目)

## 功能

- **一排短语按钮**：显示名称与发送内容分离，默认两条：继续 / 发版。
- **点按行为可选**：默认「直接发送」——输入框为空时一次点按就发出；输入框里已有文字或附件时，任何模式都改为插到光标处，不会覆盖正在写的内容。
- **显示位置可选**：输入框下方（默认）、输入框上方、工具行右侧，切换即时生效。
- **整排四态可选**：设置里的「短语行显示」一档搞定——**显示整排**常驻；**按钮组**把短语连成一个紧凑的分段控件（无间隙、各自可点），窄一点的位置也能多放几条；**收成胶囊**只留一个小胶囊，点开可临时展开；**彻底隐藏**则把整排从界面完全移除（连胶囊都不留），只能回到 **设置 → 快捷短语** 恢复。
- **按钮密度与内容可选**：密度分标准 / 紧凑 / 宽松，统一改变按钮高度、内边距与最大宽度；按钮内容分仅文字 / 图标优先 / 图标+文字，配了图标时可只显示图标、只显示文字或两者并排。
- **容量与溢出可控**：可以限制一排最多显示几条（全部 / 3 / 5 / 8 / 12），空间不够时可选舍弃末尾、换行或横向滚动；行尾「收起」按钮也能单独关掉。
- **每条短语可配图标**：管理页每张卡片都能挑一个内置图标，或直接填一个 emoji；「图标优先」在配了图标时用图标代替文字（文字保留在悬浮提示），没有图标则回退到名称。
- **管理入口可换**：行尾是齿轮图标的「管理」按钮（无障碍名称始终是「管理」），也可以在设置里直接隐藏；隐藏后管理页仍从 **设置 → 快捷短语** 进入。
- **单条短语可隐藏**：管理页每张卡片有一个眼睛开关，隐藏后这条按钮从短语行消失，卡片仍留在管理页并标注「已隐藏」。
- **窄屏自动舍弃（默认）**：短语行按**实际可用宽度**自动降级——先丢行尾「收起」，再丢「管理」，再从末尾往前逐个丢短语；极窄时只保留第一条可用短语，不会丢光。也可以在设置里换成换行或横向滚动。
- **管理页**：拖动手柄排序、直接在卡片上改名、实时按钮预览与字数、两步确认删除、恢复默认短语 / 清空短语 / 恢复全部设置三个维护动作。
- **Host Config 可作初始值**：插件管理器里的配置会通过 `/plugins/dsh-quick-phrases/config` 下发，只填充用户从未改过的设置；设置页里手动改过的值始终优先。
- **零依赖**：纯前端一个 `client.js`，不访问外部网络（只从 Host 读取一次本地配置）、不读写文件、不引入 npm 包，数据只存在本机 `localStorage`。

## 安装

- 前置：DSH 桌面端或 Web 端，支持版本 `^0.2.2-rc.3`（0.2.2-rc.3 起，不含 0.3.0 及以上）——与包内 `engines.dsh` 及市场索引 `versions[].engines.dsh` 一致。
- 插件分类为**界面增强（UI Enhancements）**，与市场索引 `metadata.categories.ui` / `metadata.category: ui` 一致。
- 插件没有运行时依赖，也没有构建步骤。

**方式 A（npm，推荐）**

```bash
dsh plugin --profile <你的 profile> add dsh-quick-phrases
```

装完重启 DSH（或在会话页按 `Ctrl+R`）。包已发布到 npm：[dsh-quick-phrases](https://www.npmjs.com/package/dsh-quick-phrases)，升级时把 `add` 换成 `update dsh-quick-phrases` 即可。

**方式 B（插件市场）**

在 DSH 里打开 **Plugins → Discover → Index sources**，添加本仓库的索引地址：

```text
https://raw.githubusercontent.com/pengtang1024/dsh-quick-phrases/main/index.json
```

之后在 Discover 里搜索「快捷短语」即可看到本插件与版本，点安装走的就是 `plugin_manager`。

**方式 C（本地目录）**

Plugins → Add plugin → 选择本仓库目录；或让 DSH 里的 agent 执行 `plugin_manager install_bundle target=/path/to/dsh-quick-phrases`。本地目录安装是 `link:` 方式，改完 `client.js` 只需重载页面、不必重装。

> 三种方式装的是同一个 bundle，不要同时装两份：用 npm 或市场装过之后，先把本地 `link:` 那份卸掉再换。

## 使用

### 放在哪里

| 位置 | 插槽 | 说明 |
| --- | --- | --- |
| 输入框下方（默认） | `conversation.composer.dock` | 常驻在输入卡片下方的一整行，最宽松；同样与卡片内边对齐。 |
| 输入框上方 | `conversation.input.dock` | 卡片上方一整行；宽度与居中按宿主 dock 几何计算，和卡片文字内边对齐。 |
| 工具行右侧 | `conversation.input.right` | 挤进输入框底部工具行；空间有限，超出部分横向滚动。 |

![输入框上方（示意图）](docs/images/above-composer-dark.png)

### 管理页

设置 → **快捷短语**：上面十一项决定位置、点按行为、短语行形态、密度、按钮内容、容量与溢出、边框、收起入口、管理入口样式、以及输入框有内容时怎么收起，选中即生效、无需重启；下面是一个短语面板，每条短语一行，图标在行内按条设置（不属于全局选项）。

> **小屏设计优化**：设置 / 管理页在窄屏（≤560px）有一套纯排版优化——选项标签与下拉同行、说明文字完整保留、触控目标放大（按钮 36px、textarea 44px）、区块头按钮平分一行、页边距收紧、长文本任意处换行；**不删任何元素、不改功能**。这与短语行的「按宽度舍弃」（见下文「窄屏自动舍弃」）是两套完全不同的逻辑：那里按实际宽度逐个舍弃控件，这里一个元素都不删。

| 配置项 | 可选值 | 默认值 |
| --- | --- | --- |
| 显示位置 | 输入框下方 / 输入框上方 / 工具行右侧 | 输入框下方 |
| 点按短语时 | 直接发送 / 填入输入框 | 直接发送 |
| 短语行显示 | 显示整排 / 按钮组 / 收成胶囊 / 彻底隐藏 | 显示整排 |
| 边框 | 有边框 / 无边框 | 有边框 |
| 管理入口 | 文字按钮 / 齿轮图标 / 隐藏入口 | 文字按钮 |
| 输入框有内容时 | 自动收起 / 保持显示 | 自动收起 |

各配置项的完整作用与触发位置见[使用说明](docs/DETAIL.md)。

![管理页（示意图 · 深色）](docs/images/manager-dark.png)

- 拖动左侧 `⠿` 手柄排序，或用 `↑` / `↓` 一格一格挪；列表顺序就是按钮的从左到右顺序。
- 卡片顶部那行是**显示名称**，直接点进去改；下面大框是**发送内容**。
- 名称旁边是**图标**：点开挑一个内置图标，或在输入框里粘一个 emoji；留空就是无图标。
- 卡片底部实时显示按钮预览和字数，名称太长一眼就能看出来。
- 每张卡片右上角的**眼睛**开关这条短语的显隐：关掉后按钮从短语行消失，卡片留在管理页并标上「已隐藏」，再点一次恢复。
- 页面上方的**短语行显示**下拉：**显示整排** / **按钮组** / **收成胶囊** / **彻底隐藏**。选「彻底隐藏」时界面里什么都不渲染（连胶囊都没有），下拉旁标出「整排已隐藏」；改回前三项即可恢复，不必重启。选「显示整排」或「按钮组」会顺带清掉之前「收起」留下的折叠状态；选「按钮组」还会一并清掉「彻底隐藏」，让整排真正回来。
- **管理入口**下拉：三选一——**文字按钮** / **齿轮图标** / **隐藏入口**，默认「文字按钮」。前两项目前外观相同（渲染的都是同一个齿轮图标，无障碍名称始终是「管理」，点击行为也一样），真正的区别只有「显示齿轮」与「隐藏入口」；隐藏后行尾不再出现管理按钮，但短语行照常可用，管理页仍可从 **设置 → 快捷短语** 进入。
- `✕` 第一次只进入「确认」态（4 秒后自动撤回），再点一次才真正删除。
- **新增短语**会追加空卡片并聚焦名称；维护动作分三个：**恢复默认短语**（恢复内置两条）、**清空短语**（全部移除）、**恢复全部设置**（把十一项设置恢复为 Host Config / 内置默认，不动短语）。后两者与删除一样需要点两次确认。

英文界面同样可用（跟随 DSH 界面语言）。

### 短语图标

每条短语都能带一个图标，在管理页的卡片上按条挑：

- **内置图标集**：螺栓、对勾、火箭、虫子、书、代码、终端、Git、搜索、闪光、扳手、旗子，共 12 个；
- **emoji**：也可以直接把一个 emoji 填进图标输入框，取第一个字符，与内置图标等价；
- 留空就是**无图标**，按钮回到只显示文字。

图标不是装饰：**按钮组**和**收成胶囊**形态下，按钮位置只放图标，短语文字转到悬浮提示和读屏名称里，所以一屏能塞下更多条；**显示整排**形态仍以文字为主，图标只是前缀。

图标只能在「内置图标集 + emoji」这两类里选——不读取 SVG 字符串，也不接受图片 URL，插件不会因为图标去拉取任何外部资源。

### 收起与隐藏

短语行占地方，但不该挡着打字。可以临时收起，也可以在设置里选它常驻的形态：

- 点行尾的 **收起**（`收起 ▾`）—— 立刻收成一个小胶囊，再点胶囊临时展开；
- 设置里把「输入框有内容时」保持默认的 **自动收起**：输入框里一有文字或附件，整排自动缩成胶囊；也可以改成「保持显示」。

收起后只留一个小胶囊 `▸ 快捷短语`，点一下就能展开；带草稿时展开点按钮仍然插到光标处，不会覆盖你写的内容。

![输入框有草稿时自动收起（示意图）](docs/images/folded-dark.png)

设置里的 **短语行显示** 把整排的形态收成一个四态下拉：

- **显示整排**：常驻一整排，行尾「收起」还能临时折叠；
- **按钮组**：短语连成一个紧凑的分段控件，彼此之间没有间隙，每条仍然独立可点；比整排省地方、又比胶囊多露出一截信息。「收起」按钮与齿轮管理入口也在同一段里，按宽度拟合决定是否出现（窄了先舍弃收起、再舍弃管理），管理入口还受「管理入口」那一项的 `hidden` 支配；
- **收成胶囊**：整排只留一个小胶囊，胶囊就在输入框旁，点一下展开；
- **彻底隐藏**：整排从界面完全消失，连胶囊都不留，界面上什么都不显示。恢复只能回到 **设置 → 快捷短语** 把下拉改成别的形态。

形态的派生顺序是**彻底隐藏 → 收成胶囊 → 按钮组 → 显示整排**：只要「彻底隐藏」或「收起」还开着，它们就压过按钮组。

行尾「收起 ▾」等价于选「收成胶囊」；下拉选「显示整排」时会顺带清掉折叠状态，直接回到整排。「短语行显示」下拉多出来的这一态写的是独立的状态键 `dsh.quick-phrases.rowstyle.v1`（`row` / `group`，默认 `row`）：选「按钮组」写 `group` 并顺手清掉 `hidden` 与 `collapsed`；选其余三态则把它写回 `row`，`hidden` / `collapsed` 仍按下面表里的两个键照旧生效。

### 窄屏自动舍弃

宽度不够时，短语行会按可用宽度**自动依次舍弃**控件，不用改任何设置，也不是固定像素断点（用 `ResizeObserver` 量容器实际宽度 + 缓存每个胶囊的实测宽度来计算，长短名称都能正确降级）：

1. 先丢行尾的 **收起**（最不重要）；
2. 再丢 **管理**入口；
3. 再从末尾往前逐个丢**短语胶囊**，顺序与上面的列表顺序一致，靠前的短语优先留下。

极窄时**只保留第一条可用短语**，绝不把短语丢光；若一条短语都没有，收起与管理两个入口仍然可达。

「收起」在窄屏被自动舍弃后不用慌：输入框出现草稿时仍会按「自动收起」把整排折成胶囊；也可以在设置里把「短语行显示」选成「收成胶囊」折叠整排，或选「按钮组」直接换成更省地方的形态。窗口变宽后控件按同样的规则自动回来。管理入口若在窄屏被舍弃，仍可从 **设置 → 快捷短语** 进入管理页。四态 full/group/pill/hidden、自动收起、单条隐藏等既有行为都不变。

单条短语则在管理页用眼睛开关隐藏；短语行的从左到右顺序与卡片顺序保持一致。

## 数据与隐私

短语列表、位置、点按行为、收起状态、自动收起选项、整排彻底隐藏状态、行形态与管理入口样式分别存在 `localStorage` 的八个键里：

| 键 | 内容 |
| --- | --- |
| `dsh.quick-phrases.v1` | 短语列表（`id` / `label` / `text` / `hidden` / `icon`） |
| `dsh.quick-phrases.placement.v1` | 显示位置 |
| `dsh.quick-phrases.click.v1` | 点按行为 |
| `dsh.quick-phrases.collapsed.v1` | 整排是否收起（`1` / `0`） |
| `dsh.quick-phrases.autohide.v1` | 输入框有内容时收起还是保持显示 |
| `dsh.quick-phrases.hidden.v1` | 整排是否彻底隐藏（`1` / `0`，`1` 时什么都不渲染） |
| `dsh.quick-phrases.rowstyle.v1` | 短语行形态（`row` / `group`，缺省 `row`） |
| `dsh.quick-phrases.manage.v1` | 管理入口样式（`text` / `icon` / `hidden`，缺省 `text`；`text` 与 `icon` 渲染的都是齿轮图标，前者只是历史遗留的标记类） |

「短语行显示」下拉的四个值这样落地：**彻底隐藏**写 `hidden='1'`；**收成胶囊**写 `hidden='0'`、`collapsed='1'`；**按钮组**写 `rowstyle='group'` 并清掉 `hidden` 与 `collapsed`；**显示整排**把三个都写回默认（`hidden='0'`、`collapsed='0'`、`rowstyle='row'`）。

按 DSH Web 端的站点存储隔离；换机器或清空站点数据会丢。插件没有网络请求、没有 `eval`、不读写文件，也不向 Host 注册任何服务。

## 开发

```bash
node --check client.js            # 语法
node test/smoke.mjs               # 行为测试：假 React + 真 client.js，无依赖
node test/preview.mjs             # 把真实组件渲染成 /tmp/*.html（深色/浅色）
node test/preview.mjs --shot      # 再用无头 Chromium 截图
```

`preview.mjs` 默认从 Playwright 缓存里找 Chromium，可用 `DQP_CHROME=/path/to/chrome` 覆盖；主题 token 从宿主 `app.asar` 读取，可用 `DQP_ASAR` 覆盖（找不到时仍会输出未着色 HTML）。

目录结构：

```text
client.js          客户端插件全部逻辑（ModuleLoader 工厂 + 三个插槽组件）
index.js           Host 侧空壳（export function apply() {}）
cordis.patch.yml   bundle 插入行
locale/*.json      插件管理器里的标题/描述/详情（zh / en / es / fr / de / ru / pt 七种语言）
docs/DETAIL*.md    中英文使用说明（插件详情页展示）
docs/ARCHITECTURE.md 实现说明：插槽、数据层、样式与测试
test/smoke.mjs     行为测试
test/preview.mjs   预览与截图
```

## 文档

- [使用说明（中文）](docs/DETAIL.md) · [Usage (English)](docs/DETAIL.en.md)
- [实现说明](docs/ARCHITECTURE.md)
- [变更记录](CHANGELOG.md)
- [贡献指南](CONTRIBUTING.md) · [安全策略](SECURITY.md) · [行为准则](CODE_OF_CONDUCT.md)

## 许可证

[MIT](LICENSE) © 2026 pengtang1024

## 支持本项目

如果这个插件帮你省下了敲字的功夫，欢迎去 [GitHub 仓库](https://github.com/pengtang1024/dsh-quick-phrases) 点个 star ⭐——你的支持就是我继续更新的动力。
