# dsh-quick-phrases

[![CI](https://github.com/pengtang1024/dsh-quick-phrases/actions/workflows/ci.yml/badge.svg)](https://github.com/pengtang1024/dsh-quick-phrases/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/pengtang1024/dsh-quick-phrases)](https://github.com/pengtang1024/dsh-quick-phrases/releases)
[![npm](https://img.shields.io/npm/v/dsh-quick-phrases?logo=npm)](https://www.npmjs.com/package/dsh-quick-phrases)
[![License: MIT](https://img.shields.io/github/license/pengtang1024/dsh-quick-phrases)](LICENSE)

> Composer decoration for DeepSeek Harness — a row of one-click phrase chips whose captions and sent text are edited separately.

给 [DeepSeek Harness](https://github.com/deepseek-ai/DeepSeek-Harness)（DSH）的输入框加一排快捷短语按钮：`继续`、`提交`、`推送`、`发版` 这类天天要打的字，点一下就送进输入框或直接发出。按钮上显示的**名称**和真正发出的**内容**分开编辑，所以按钮可以很短，话可以很长。

![短语行](docs/images/row-dark.png)

> 文档里的截图都是**界面示意图**：由 `test/preview.mjs` 把真实组件套上宿主主题 token 渲染出来，可能未包含最新设置项，不是真机截屏；实际界面以运行中的为准。

语言：[简体中文](docs/DETAIL.md) · [English](docs/DETAIL.en.md) · [Español](docs/DETAIL.es.md) · [Français](docs/DETAIL.fr.md) · [Deutsch](docs/DETAIL.de.md) · [Русский](docs/DETAIL.ru.md) · [Português](docs/DETAIL.pt.md)

**目录**

- [特性速览](#特性速览)
- [安装](#安装)
- [快速上手](#快速上手)
- [文档导航](#文档导航)
- [数据与隐私](#数据与隐私)
- [开发](#开发)
- [许可证](#许可证)

## 特性速览

- **一排短语按钮**：显示名称与发送内容分离，默认两条：继续 / 发版。可增删改、拖动手柄排序、单条隐藏（眼睛开关）。
- **全局 / 项目两级**：短语分「全局」与「当前项目」两档，项目档旁显示当前项目名；短语行默认按「项目在前、全局在后」合并显示，全局与项目都有的完全相同短语只显示一次（保留项目条目），未识别到项目时只显示全局。每个项目可单独选「合并」（默认）或「项目优先」（只用项目短语，项目为空时回退全局）。
- **逐条复制 / 转移**：每条短语卡片可一键复制或转移到另一级（全局 ↔ 当前项目）；复制保留源短语并追加新副本，转移从当前级移除并追加到另一级，目标级已有相同 id 时自动换新 id。
- **逐条常显**：每条短语可设为常显（图钉）；常显短语不会被「最多显示」或窄屏舍弃隐藏，与「隐藏」互斥。
- **点按行为可选**：默认「直接发送」——输入框为空时一次点按就发出；或「填入输入框」只写草稿。两种模式在已有文字或附件时都改为插到光标处，不覆盖正在写的内容。
- **显示位置可选**：输入框下方（默认，随宿主 dock 排布）、输入框上方、工具行右侧，切换即时生效。
- **四种形态**：显示整排 / 按钮组 / 收成胶囊 / 彻底隐藏；可手动收起、有草稿时自动收起。
- **自适应窄屏**：按真实可用宽度依次舍弃「收起 → 管理 → 末尾短语」，极窄只保留第一条；也可改为换行或横向滚动（按钮组形态下「换行」按横向滚动处理）。
- **按钮可定制**：每条短语可配 30 个按开发流程分组的精选内置图标（继续 / 结束 / 交接 / 发版 / 部署 / 发布 / 分支 / 合并等，每图标带本地化名称）或 emoji；按钮密度、仅文字 / 图标优先 / 图标+文字、最多显示条数均可调。
- **两标签设置页 · 紧凑设置**：管理页顶部是吸顶的「短语 / 显示与交互」两个标签（默认「短语」）；「显示与交互」标签的吸顶区带实时**行预览**（示意输入框 + **模拟输入中** 开关，自动收起开启时预览行会折成胶囊），下面十一项设置排成紧凑单行：显示与形态 5 项、交互与行为 2 项、默认收起且标题始终显示当前值摘要的「更多设置」4 项。每项说明点 ⓘ 按需展开；多状态项用分段按钮，显示边框 / 有内容时自动收起 / 显示管理入口 / 显示收起按钮用开关。偏离生效默认值的项显示圆点与单独「重置」，有改动时顶部才出现「已改 N 项」与两步确认的「恢复全部设置」。选中即生效，无需重启，支持 Host Config 作为初始值；十一项设置、取值、默认值与存储键不变。
- **客户端零依赖**：纯前端一个 `client.js`，不访问外部网络、不读写文件、不引入 npm 包，数据只存在本机 `localStorage`（Host 侧只用 DSH 自带的 schemastery 校验配置）。

细节见 [显示参考](docs/DISPLAY.md) 与 [配置参考](docs/CONFIGURATION.md)。

## 安装

前置：DSH 桌面端或 Web 端，支持版本 `^0.2.2-rc.3 || ^0.3.0-rc.1 || ^0.4.0-rc.1`（0.2.2-rc.3–0.2.x、0.3.0-rc.1–0.3.x 及 0.4.0-rc.1–0.4.x）——与包内 `engines.dsh` 及市场索引 `versions[].engines.dsh` 一致。分类为**界面增强（UI Enhancements）**。客户端没有构建步骤；Host 侧只依赖 DSH 自带的 `@deepseek-ai/schemastery`（已在 `dependencies` 声明）。

**方式 A（npm，推荐）**

```bash
dsh plugin --profile <你的 profile> add dsh-quick-phrases
```

装完重启 DSH（或在会话页按 `Ctrl+R`）。升级时把 `add` 换成 `update dsh-quick-phrases`。包已发布到 [npm](https://www.npmjs.com/package/dsh-quick-phrases)。

**方式 B（插件市场）**

在 DSH 里打开 **Plugins → Discover → Index sources**，添加索引地址：

```text
https://raw.githubusercontent.com/pengtang1024/dsh-quick-phrases/main/index.json
```

之后在 Discover 里搜索「快捷短语」即可看到本插件与版本，点安装走的就是 `plugin_manager`。

**方式 C（本地目录）**

Plugins → Add plugin → 选择本仓库目录；或让 DSH 里的 agent 执行 `plugin_manager install_bundle target=/path/to/dsh-quick-phrases`。本地目录安装是 `link:` 方式，改完 `client.js` 只需重载页面、不必重装。

> 三种方式装的是同一个 bundle，不要同时装两份：用 npm 或市场装过之后，先把本地 `link:` 那份卸掉再换。

## 快速上手

打开 **设置 → 快捷短语**：页面顶部是吸顶的「**短语** / **显示与交互**」两个标签。**短语**（默认）里是**短语面板**（「全局 / 项目」分段标签、当前项目生效方式、短语列表与维护条）；**显示与交互**标签的吸顶区是示意输入框上的实时**行预览**（带「模拟输入中」开关），下面是紧凑的十一项设置——「显示与形态」5 项、「交互与行为」2 项、默认收起且标题行始终显示入口 / 收起 / 最多 / 超出摘要的「更多设置」4 项。每项说明点 ⓘ 展开，偏离默认值的项带圆点与单独「重置」，有改动时顶部出现「已改 N 项」与两步确认的「恢复全部设置」（只重置设置、不动短语）；选中即生效，无需重启。短语面板里拖动排序、卡片上改名改内容、挑图标、眼睛切换显隐、图钉切换常显、复制 / 转移都只作用于当前选中档，底部的维护条放「恢复默认短语 / 清空短语」。

短语行最右侧的齿轮（无障碍名称「管理」，设置里是「显示管理入口」开关：开为齿轮图标、关为隐藏入口；历史存储值 `text` 与 `icon` 都显示齿轮图标）会跳到同一页；关掉后仍从 **设置 → 快捷短语** 进入。文本跟随 DSH 界面语言（中文 / English），英文界面同样可用。

![管理页（示意图 · 深色）](docs/images/manager-dark.png)

![输入框有草稿时自动收起（示意图）](docs/images/folded-dark.png)

## 文档导航

文档按「门面 → 使用 → 专题 → 实现」分层，按需取用：

| 文档 | 讲什么 | 适合谁 |
| --- | --- | --- |
| [使用说明](docs/DETAIL.md) · [English](docs/DETAIL.en.md)（及 [德](docs/DETAIL.de.md) / [西](docs/DETAIL.es.md) / [法](docs/DETAIL.fr.md) / [俄](docs/DETAIL.ru.md) / [葡](docs/DETAIL.pt.md)） | 完整使用说明，插件详情页展示，七语言自包含 | 所有用户 |
| [显示参考](docs/DISPLAY.md) | 显示位置、四种形态、收起与窄屏自动舍弃 | 想调整界面观感 |
| [配置参考](docs/CONFIGURATION.md) | 两标签设置页、十一项设置的取值 / 默认值 / 作用、16 个存储键、Host Config | 想逐项调设置 |
| [实现说明](docs/ARCHITECTURE.md) | 插槽、数据层、样式、测试与兼容性注意 | 要继续改 `client.js` |
| [变更记录](CHANGELOG.md) | 版本演进 | 升级前速览 |
| [贡献指南](CONTRIBUTING.md) · [安全策略](SECURITY.md) · [行为准则](CODE_OF_CONDUCT.md) | 开发、安全与社区规范 | 贡献者 |

## 数据与隐私

短语与设置全部存在本机浏览器 `localStorage`（按 DSH Web 端站点隔离），换机器或清空站点数据会丢失。16 个存储键及其取值见 [配置参考 · 存储键](docs/CONFIGURATION.md#存储键)：全局短语沿用 `dsh.quick-phrases.v1`，项目短语按当前项目路径另存 `dsh.quick-phrases.projects.v1`（只保留非空项目数组），项目生效方式另存 `dsh.quick-phrases.project-modes.v1`（只保存非默认的「项目优先」）。

客户端没有网络请求、没有 `eval`、不读写文件；Host 侧只注册一个只读配置路由（`/plugins/dsh-quick-phrases/config`），客户端启动时读一次作为初始值。短语是纯文本，不解析变量、不执行命令。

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
client.js             客户端插件全部逻辑（ModuleLoader 工厂 + 三个插槽组件）
index.js              Host 侧：Config schema + 只读配置路由（apply）
cordis.patch.yml      bundle 插入行
locale/*.json         插件管理器里的标题/描述/详情（七种语言）
docs/DETAIL*.md       使用说明（插件详情页展示，七语言）
docs/DISPLAY.md       显示参考：位置、形态、窄屏降级
docs/CONFIGURATION.md 配置参考：十一项设置与存储键
docs/ARCHITECTURE.md  实现说明：插槽、数据层、样式与测试
docs/images/          界面示意图（由 preview.mjs 生成）
test/smoke.mjs        行为测试
test/preview.mjs      预览与截图
```

截图与隐私的审图规范见 [docs/images/README.md](docs/images/README.md)。

## 许可证

[MIT](LICENSE) © 2026 pengtang1024

如果这个插件帮你省下了敲字的功夫，欢迎去 [GitHub 仓库](https://github.com/pengtang1024/dsh-quick-phrases) 点个 star ⭐——你的支持就是我继续更新的动力。
