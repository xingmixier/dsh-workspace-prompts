# 提示词（Prompts）

在 DSH 左侧边栏新增一个全局页面「提示词」，用于编辑**全局自定义提示词**（作用于整个 DSH）与每个已注册工作区的 `AGENTS.md`。

## 位置

侧栏图标（与 Plugins、Automation 同级）→ 主区域整页。页面打开后不会自动创建或修改任何文件。

## 功能

- **全局自定义提示词**：内容保存在 DSH 用户全局指令文件 `$DSH_HOME/AGENTS.md`（未设置 `$DSH_HOME` 时为 `~/.dsh/AGENTS.md`）。DSH 的内置指令加载器会把它注入每个会话，因此它作用于整个 DSH（所有工作区、所有会话预设）；修改在新会话或恢复的会话中生效。
- **工作区列表**：直接读取 DSH 工作区注册表（名称 + 绝对路径），不扫描磁盘；目录已不存在的注册项会标红。
- **工作区 `AGENTS.md`**：只编辑这一个文件；显示是否存在、UTF-8 字节数与修改时间，支持新建、重新载入、保存。
- **换行风格**：保存已有文件时沿用该文件原有的 CRLF / LF 风格；新文件按输入内容原样写入。
- **保存校验**：写入后立即通过文件服务回读并逐字节比较，页面显示“已保存并回读校验通过”或失败原因。
- **大小提示**：内容超过 65536 字节时显示警告，但不阻止保存。
- **冲突保护**：保存携带读取时的文件版本；文件在磁盘上被外部修改后保存会失败并提示重新载入，草稿保留。
- **错误提示**：目录不存在、不可写、沙箱拒绝、磁盘满等情况显示结构化错误，不会崩溃或静默失败。

## 与旧版本数据的兼容

- **`AGENTS.md` 路径、文件名、UTF-8 内容与换行风格不变**，旧版写下的工作区提示词继续有效。
- **全局自定义提示词使用 DSH 自带的用户全局指令文件 `$DSH_HOME/AGENTS.md`**，旧版 DSH 或手工创建的该文件可直接读取和编辑，无需迁移。
- **旧版编辑的 `AGENTS.local.md` 不做删除或改写**。本插件不再编辑该文件，只在工作区条目上标注「旧版」并在编辑区提示；DSH 自身的指令加载器仍会把它作为本地覆盖层加载。需要迁移内容时由用户自行合并。
- RPC 通道 `/workspace-prompts` 与 `list` / `read` / `save` 端点保持原语义（`file` 仅接受 `AGENTS.md`），新增 `global-read` / `global-save`。

## 数据来源与权限

- 工作区：`ctx.workspaceRegistry`。
- 文件内容：`ctx.fs`（DSH 文件服务，写入按所选工作区及 DSH 主目录应用 `workspace-write` 沙箱策略）；读取后回读校验使用同一服务。
- 修改时间：文件服务不提供 mtime，页面仅对该文件的元数据做一次本地 `stat`，不读取、不写入文件内容。
- 页面只允许编辑 `<所选工作区>/AGENTS.md` 与 `$DSH_HOME/AGENTS.md` 两个位置；路径由 Host 拼接，客户端只提交工作区 id 与内容。
- 页面 RPC 走插件私有 Connection 通道，仅接受本机 owner 会话。

## 限制

- 页面不提供工作区的创建/删除/重命名；这些操作仍由 DSH 的工作区界面负责。
- 不支持二进制或非 UTF-8 文件；`AGENTS.md` 按 UTF-8 处理。
- 工作区列表与全局提示词状态在打开页面和点击「刷新」时载入，不实时订阅文件或注册表变化。
- 如果部署的沙箱模式为只读，页面会明确拒绝保存。
- 全局提示词由 DSH 在会话首次请求/恢复时载入，已打开的会话不会即时热更新。

## English

Adds a **Prompts** page to the DSH sidebar. It edits the global custom prompt stored in DSH's user-global instruction file `$DSH_HOME/AGENTS.md` — loaded into every session, so it applies across all of DSH — and each registered workspace's `AGENTS.md` as UTF-8.

Saves keep the file's original CRLF/LF style, re-read the file and compare it byte for byte, warn above 64 KiB without blocking, and use the file version as a conflict guard. Legacy `AGENTS.local.md` files are left untouched (never edited or deleted); the page marks them as legacy while DSH's own instruction loader still reads them. Only `AGENTS.md` in the selected workspace and the global `AGENTS.md` under the DSH home are edited; content reads and writes go through `ctx.fs`, and the page never scans the disk for workspaces.

## 安装（从 Git / Release）

要求：DSH `^0.3.0-rc.2`，且运行在带 Web/Desktop 的 profile（插件依赖 `webServer` 与 `connection`；headless、ACP、SDK 等 profile 中不会激活）。

本仓库根目录就是插件包。可在 **Plugins → Add plugin** 粘贴安装地址，或在 agent 里用 `plugin_manager` 的 `install_bundle`。

**推荐：用完整 commit 固定**（插件管理器据此提供更新）：

```
git+https://github.com/xingmixier/dsh-workspace-prompts.git#<完整 40 位 commit>
```

也可以使用标签（可安装，但没有 Git 更新），或使用 GitHub Release 里的打包 tarball。

说明：

- 从 Git 安装时，DSH 会先检查 GitHub 可达性；私有仓库需要可用的 git 凭据。
- 本插件与本地目录安装的包使用同一个 row id，切换来源前先移除旧包（`plugin_manager` `remove_bundle`），再安装新来源。
- 安装后刷新页面；Host 代码变更需重启应用或让 profile 重新组合。

## 开发与测试

```bash
node --test test/prompts.test.mjs
```

测试覆盖单文件限制、`AGENTS.local.md` 只读检测、全局提示词读写、换行风格保留、字节一致写入、版本冲突与沙箱拒绝等。

## License

MIT，见 [LICENSE](LICENSE)。
