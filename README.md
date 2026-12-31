<p align="center">
  <img src="assets/icon-180.png" alt="dsh-quick-phrases" width="64" height="64">
</p>

<h1 align="center">dsh-quick-phrases</h1>

<p align="center">
  给 <a href="https://github.com/deepseek-ai/DeepSeek-Harness">DeepSeek Harness</a> 输入框加一排快捷短语：按钮显示短名称，点按发送完整内容。
</p>

<p align="center"><em>Composer decoration for DeepSeek Harness — one-click phrase chips with separately edited captions and sent text</em></p>

<p align="center">
  <a href="https://github.com/pengtang1024/dsh-quick-phrases/actions/workflows/ci.yml"><img src="https://github.com/pengtang1024/dsh-quick-phrases/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/pengtang1024/dsh-quick-phrases/releases"><img src="https://img.shields.io/github/v/release/pengtang1024/dsh-quick-phrases" alt="Release"></a>
  <a href="https://www.npmjs.com/package/dsh-quick-phrases"><img src="https://img.shields.io/npm/v/dsh-quick-phrases?logo=npm" alt="npm"></a>
  <a href="#安装"><img src="https://img.shields.io/badge/DSH-0.2.2%20%E2%80%93%200.4.x-4C6FFF" alt="DSH 兼容版本"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/pengtang1024/dsh-quick-phrases" alt="License: MIT"></a>
</p>

<p align="center">
  <img src="docs/images/row-dark.png" alt="短语行" width="900">
</p>

> 文中图片均为**界面示意图**：由 `test/preview.mjs` 把真实组件套上宿主主题 token 渲染生成，可能未包含最新设置项；实际界面以运行中的为准。

**使用说明语言**：[简体中文](docs/DETAIL.md) · [English](docs/DETAIL.en.md) · [Español](docs/DETAIL.es.md) · [Français](docs/DETAIL.fr.md) · [Deutsch](docs/DETAIL.de.md) · [Русский](docs/DETAIL.ru.md) · [Português](docs/DETAIL.pt.md)

## 目录

- [特性速览](#特性速览)
- [安装](#安装)
- [快速上手](#快速上手)
- [文档导航](#文档导航)
- [数据与隐私](#数据与隐私)
- [开发](#开发)
- [许可证](#许可证)

## 特性速览

### 短语与作用域

- **名称与内容分离**：默认两条「继续」「发版」；按钮上显示短名称，点按发出的是单独编辑的完整内容。
- **全局 / 项目两级**：项目档显示当前项目名；默认「项目在前、全局在后」合并显示，跨级完全相同的短语只保留项目条目，未识别到项目时只显示全局。每个项目可单独选「合并」（默认）或「项目优先」（项目为空时回退全局）。
- **逐条维护**：可增删改、拖动手柄排序、单条隐藏（眼睛开关）、设为常显（图钉，不被「最多显示」或窄屏舍弃）；每条还可一键复制或转移到另一级。
- **图标可选**：30 个按开发流程分组的精选内置图标（继续 / 发版 / 提交 / 合并 / 修复 …，均带本地化名称）或任意 emoji。
- **点按行为**：默认「直接发送」（输入框为空且无附件时一次点按即发出），也可选「填入输入框」只写草稿；已有文字或附件时都改为插到光标处，不覆盖正在写的内容。

### 显示与交互

- **三种位置**：输入框下方（默认）、输入框上方、工具行右侧，切换即时生效。
- **四种形态**：显示整排 / 按钮组 / 收成胶囊 / 彻底隐藏；支持手动收起、草稿出现时自动收起。
- **自适应窄屏**：按真实可用宽度依次舍弃「收起 → 管理 → 末尾短语」，极窄仍保留第一条与所有常显短语；也可改为换行或横向滚动。
- **两标签设置页**：吸顶「短语 / 显示与交互」，设置区带实时行预览（含「模拟输入中」）；十一项设置按 5 + 2 + 4 紧凑排布，「更多设置」默认收起并显示当前值摘要，说明点 ⓘ 按需展开，选中即生效。
- **改动可控**：偏离生效默认值的项显示圆点与单独「重置」，有改动时顶部才出现「已改 N 项」与两步确认的「恢复全部设置」；支持 Host Config 作为初始值。

### 轻量与隐私

- **客户端零依赖**：纯前端一个 `client.js`，无构建步骤；不引入 npm 包，Host 侧仅用 DSH 自带的 `@deepseek-ai/schemastery` 校验配置。
- **本机存储**：短语与设置只存在浏览器 `localStorage`，不访问外部网络、不读写文件；详见[数据与隐私](#数据与隐私)。

细节见 [显示参考](docs/DISPLAY.md) 与 [配置参考](docs/CONFIGURATION.md)。

## 安装

> **兼容性**：DSH 桌面端或 Web 端，支持 `^0.2.2-rc.3 || ^0.3.0-rc.1 || ^0.4.0-rc.1`（与 `package.json` 的 `engines.dsh` 及市场索引一致），分类为**界面增强（UI Enhancements）**。
>
> **多版本策略**：始终至少兼容最近 3 个大版本 DSH（0.x 按次版本算大版本），当前覆盖 0.2 / 0.3 / 0.4；更早版本请按 `0.2.2+ → 0.3.x → 0.4.x` 逐代升级后再安装，不要跨代硬装；旧版不会静默降级支持。

**方式 A · npm（推荐）**

```bash
dsh plugin --profile <你的 profile> add dsh-quick-phrases
```

装完重启 DSH（或在会话页按 `Ctrl+R`）。升级把 `add` 换成 `update dsh-quick-phrases`；包已发布到 [npm](https://www.npmjs.com/package/dsh-quick-phrases)。

**方式 B · 插件市场**

在 DSH 里打开 **Plugins → Discover → Index sources**，添加索引地址：

```text
https://raw.githubusercontent.com/pengtang1024/dsh-quick-phrases/main/index.json
```

之后在 Discover 里搜索「快捷短语」即可看到本插件与版本，点安装走的就是 `plugin_manager`。

**方式 C · 本地目录**

Plugins → Add plugin → 选择本仓库目录；或让 DSH 里的 agent 执行 `plugin_manager install_bundle target=/path/to/dsh-quick-phrases`。本地目录安装是 `link:` 方式，改完 `client.js` 只需重载页面、不必重装。

> 三种方式装的是同一个 bundle，不要同时装两份：用 npm 或市场装过之后，先把本地 `link:` 那份卸掉再换。

## 快速上手

1. 安装后打开 **设置 → 快捷短语**，页面顶部是吸顶的「**短语** / **显示与交互**」两个标签。
2. 在 **短语**（默认）里按「全局 / 项目」切换：拖动排序、卡片上改名与改发送内容、挑图标、眼睛切换显隐、图钉切换常显、逐条复制 / 转移；底部维护条可「恢复默认短语 / 清空短语」。这些操作只作用于当前选中档。
3. 在 **显示与交互** 里先看吸顶的实时**行预览**（带「模拟输入中」开关），再按「显示与形态」5 项、「交互与行为」2 项、「更多设置」4 项调整；选中即生效，无需重启。

> **管理入口**：短语行最右侧的齿轮（无障碍名称「管理」，对应「显示管理入口」开关；历史 `text` / `icon` 值均显示齿轮）直达本页，隐藏后仍可从 **设置 → 快捷短语** 进入。界面文本跟随 DSH 界面语言，内置简中 / English / Español / Français / Deutsch / Русский / Português 七种字典。

<p align="center">
  <img src="docs/images/manager-dark.png" alt="设置页 · 显示与交互（示意图 · 深色）" width="720">
</p>

<p align="center">
  <img src="docs/images/folded-dark.png" alt="输入框有草稿时自动收起（示意图）" width="760">
</p>

## 文档导航

文档按「门面 → 使用 → 专题 → 实现」分层，按需取用：

| 文档 | 讲什么 | 适合谁 |
| --- | --- | --- |
| [使用说明](docs/DETAIL.md) · [English](docs/DETAIL.en.md)（其余五语见上方） | 完整使用说明，插件详情页展示，七语言自包含 | 所有用户 |
| [显示参考](docs/DISPLAY.md) | 显示位置、四种形态、收起与窄屏自动舍弃 | 想调整界面观感 |
| [配置参考](docs/CONFIGURATION.md) | 两标签设置页、十一项设置的取值 / 默认值 / 作用、16 个存储键、Host Config | 想逐项调设置 |
| [实现说明](docs/ARCHITECTURE.md) | 插槽、数据层、样式、测试与兼容性注意 | 要继续改 `client.js` |
| [变更记录](CHANGELOG.md) | 版本演进 | 升级前速览 |
| [贡献指南](CONTRIBUTING.md) · [安全策略](SECURITY.md) · [行为准则](CODE_OF_CONDUCT.md) | 开发、安全与社区规范 | 贡献者 |

## 数据与隐私

- **本机存储**：短语与设置全部存在浏览器 `localStorage`（按 DSH Web 端站点隔离），换机器或清空站点数据会丢失；16 个存储键及取值见 [配置参考 · 存储键](docs/CONFIGURATION.md#存储键)。
  - `dsh.quick-phrases.v1`：全局短语列表（原格式不变）
  - `dsh.quick-phrases.projects.v1`：项目短语列表，按规范化后的项目路径分组
  - `dsh.quick-phrases.project-modes.v1`：项目生效方式，仅保存非默认的「项目优先」
- 客户端没有网络请求、没有 `eval`、不读写文件；Host 侧只注册一个只读配置路由（`/plugins/dsh-quick-phrases/config`），客户端启动时读一次作为初始值。短语是纯文本，不解析变量、不执行命令。

## 开发

```bash
node --check client.js            # 语法
node test/smoke.mjs               # 行为测试：假 React + 真 client.js，无依赖
node test/preview.mjs             # 把真实组件渲染成 /tmp/*.html（深色/浅色）
node test/preview.mjs --shot      # 再用无头 Chromium 截图
```

`preview.mjs` 默认从 Playwright 缓存里找 Chromium，可用 `DQP_CHROME=/path/to/chrome` 覆盖；主题 token 从宿主 `app.asar` 读取，可用 `DQP_ASAR` 覆盖（找不到时仍会输出未着色 HTML）。

实现细节见 [实现说明](docs/ARCHITECTURE.md)，截图与隐私的审图规范见 [docs/images/README.md](docs/images/README.md)。

## 许可证

[MIT](LICENSE) © 2026 pengtang1024

如果这个插件帮你省下了敲字的功夫，欢迎去 [GitHub 仓库](https://github.com/pengtang1024/dsh-quick-phrases) 点个 star ⭐——你的支持就是我继续更新的动力。
