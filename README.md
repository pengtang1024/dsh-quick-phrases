<p align="center">
  <img src="assets/icon-180.png" alt="dsh-quick-phrases" width="56" height="56">
</p>

<h1 align="center">dsh-quick-phrases</h1>

<p align="center">给 DeepSeek Harness 输入框加一排快捷短语：短名称，长内容，点按即填或即发。</p>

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

> 图片为 `test/preview.mjs` 生成的界面示意图，实际界面以运行中为准。

语言：[简中](docs/DETAIL.md) · [English](docs/DETAIL.en.md) · [Español](docs/DETAIL.es.md) · [Français](docs/DETAIL.fr.md) · [Deutsch](docs/DETAIL.de.md) · [Русский](docs/DETAIL.ru.md) · [Português](docs/DETAIL.pt.md)

## 特性

- **名称 / 内容分离**：默认「继续」「发版」；按钮短，发送内容长。
- **全局 / 项目两级**：默认项目在前合并显示（完全相同项去重），每项可切「项目优先」；支持拖动手柄排序、逐条复制 / 转移、隐藏、常显。
- **点按行为**：空输入框一次点按直接发送，或只填入草稿；已有文字或附件时插到光标处，不覆盖草稿。
- **显示与交互**：3 种位置、4 种形态（整排 / 按钮组 / 胶囊 / 隐藏）、11 项设置（5 + 2 + 4），实时行预览，选中即生效；窄屏按真实宽度依次舍弃，常显短语受保护。
- **逐条图标**：30 个按开发流程分组的内置图标或 emoji；按钮密度、内容与最多显示条数可调。
- **零依赖 · 本机存储**：客户端单文件 `client.js`，无网络请求、不读写文件，Host 侧仅用 DSH 自带 schemastery 与一个只读配置路由。

详见 [显示参考](docs/DISPLAY.md) · [配置参考](docs/CONFIGURATION.md)。

## 安装

支持 DSH `^0.2.2-rc.3 || ^0.3.0-rc.1 || ^0.4.0-rc.1`（始终覆盖最近 3 个大版本；更早版本按 `0.2.2+ → 0.3.x → 0.4.x` 逐代升级，不静默降级）。分类：**界面增强**。

- **npm（推荐）**：`dsh plugin --profile <profile> add dsh-quick-phrases` → 重启 DSH 或按 `Ctrl+R`；升级把 `add` 换成 `update dsh-quick-phrases`。
- **插件市场**：**Plugins → Discover → Index sources** 添加 `https://raw.githubusercontent.com/pengtang1024/dsh-quick-phrases/main/index.json`，搜索「快捷短语」安装。
- **本地目录**：**Plugins → Add plugin** 选本仓库，或 `plugin_manager install_bundle target=/path/to/dsh-quick-phrases`（`link:`，改完重载页面即可）。

> 三种方式装的是同一个 bundle，不要同时装两份。

## 使用

打开 **设置 → 快捷短语**：「短语」标签管理两级短语，「显示与交互」标签看实时行预览并调 11 项设置。短语行齿轮直达同一页，也可在设置中隐藏入口。

<p align="center">
  <img src="docs/images/manager-dark.png" alt="设置页（示意图 · 深色）" width="720">
</p>

## 文档

| 文档 | 内容 |
| --- | --- |
| [使用说明](docs/DETAIL.md) · [English](docs/DETAIL.en.md) | 完整说明，插件详情页展示，七语言自包含 |
| [显示参考](docs/DISPLAY.md) · [配置参考](docs/CONFIGURATION.md) | 位置 / 形态 / 窄屏降级 · 11 项设置 / 16 个存储键 / Host Config |
| [实现说明](docs/ARCHITECTURE.md) · [变更记录](CHANGELOG.md) | 插槽、数据层与测试 · 版本演进 |
| [贡献指南](CONTRIBUTING.md) · [安全策略](SECURITY.md) · [行为准则](CODE_OF_CONDUCT.md) | 社区规范 |

## 数据与隐私

短语与设置仅存本机 `localStorage`（16 个键，见 [存储键](docs/CONFIGURATION.md#存储键)）；客户端无网络请求、无 `eval`、不读写文件，短语是纯文本、不解析变量也不执行命令。Host 侧只注册一个只读配置路由（`/plugins/dsh-quick-phrases/config`）作为初始值。

## 开发

```bash
node --check client.js
node test/smoke.mjs
node test/preview.mjs [--shot]   # 示意图；DQP_CHROME / DQP_ASAR 可覆盖
```

截图隐私规范见 [docs/images/README.md](docs/images/README.md)。

## 许可证

[MIT](LICENSE) © 2026 pengtang1024 · [GitHub 仓库](https://github.com/pengtang1024/dsh-quick-phrases) ⭐
