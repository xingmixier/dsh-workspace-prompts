# 工作区提示词（Workspace prompts）

在 DSH 左侧边栏新增一个全局页面「工作区提示词」，用于查看和编辑每个已注册工作区的 `AGENTS.md` 与 `AGENTS.local.md`。

## 位置

侧栏图标（与 Plugins、Automation 同级）→ 主区域整页。页面打开后不会自动创建或修改任何文件。

## 功能

- **工作区列表**：直接读取 DSH 工作区注册表（名称 + 绝对路径），不扫描磁盘；目录已不存在的注册项会标红。
- **状态**：每个工作区的 `AGENTS.md` 显示是否存在、UTF-8 字节数与修改时间。
- **编辑**：`AGENTS.md` 与 `AGENTS.local.md` 两个标签，UTF-8 文本编辑；提供新建（文件不存在时）、重新载入、保存。
- **换行风格**：保存已有文件时沿用该文件原有的 CRLF / LF 风格；新文件按输入内容原样写入，不额外添加字节。
- **保存校验**：写入后立即通过文件服务回读并逐字节比较，页面显示“已保存并回读校验通过”或失败原因。
- **大小提示**：内容超过 65536 字节时显示警告，但不阻止保存。
- **冲突保护**：保存携带读取时的文件版本；文件在磁盘上被外部修改后保存会失败并提示重新载入，草稿保留。
- **错误提示**：工作区目录不存在、不可写、沙箱拒绝、磁盘满等情况显示结构化错误，不会崩溃或静默失败。

## 数据来源与权限

- 工作区：`ctx.workspaceRegistry`。
- 文件内容：`ctx.fs`（DSH 文件服务，写入按所选工作区应用 `workspace-write` 沙箱策略）；读取后回读校验使用同一服务。
- 修改时间：文件服务不提供 mtime，页面仅对该文件的元数据做一次本地 `stat`，不读取、不写入文件内容。
- 页面只允许编辑 `<所选工作区>/AGENTS.md` 与 `<所选工作区>/AGENTS.local.md` 两个文件名，路径由 Host 用注册表中的路径拼接，客户端只提交工作区 id 与枚举文件名。
- 页面 RPC 走插件私有 Connection 通道，仅接受 owner 本机会话。

## 本地覆盖层

`AGENTS.local.md` 是不进入版本库的本地覆盖层，优先级高于 `AGENTS.md`。建议在使用它的仓库中把该文件加入 `.gitignore`。

## 限制

- 页面不提供工作区的创建/删除/重命名；这些操作仍由 DSH 的工作区界面负责。
- 不支持二进制或非 UTF-8 文件；这两个文件按 UTF-8 处理。
- 工作区列表在打开页面和点击「刷新」时载入，不实时订阅注册表变化。
- 如果部署的沙箱模式为只读，页面会明确拒绝保存。

## English

Adds a **Workspace prompts** page to the DSH sidebar. It lists every workspace from the DSH workspace registry with its absolute path, shows whether `AGENTS.md` exists with its size and modification time, and edits `AGENTS.md` / `AGENTS.local.md` as UTF-8.

Saves keep the file's original CRLF/LF style, re-read the file and compare it byte for byte, warn above 64 KiB without blocking, and use the file version as a conflict guard. `AGENTS.local.md` is labeled as a local override that is not meant for version control and takes priority over `AGENTS.md`. Only those two file names inside the selected workspace are touched; content reads and writes go through `ctx.fs`, and the page never scans the disk for workspaces.

## 安装（从 Git / Release）

要求：DSH `>=0.2.2-rc.5 <0.3.0-0`，且运行在带 Web/Desktop 的 profile（插件依赖 `webServer` 与 `connection`；headless、ACP、SDK 等 profile 中不会激活）。

本仓库根目录就是插件包。新增工作区后可在 **Plugins → Add plugin** 粘贴安装地址，或在 agent 里用 `plugin_manager` 的 `install_bundle`。

**推荐：用完整 commit 固定**（插件管理器据此提供更新）：

```
git+https://github.com/xingmixier/dsh-workspace-prompts.git#<完整 40 位 commit>
```

也可以使用标签（可安装，但没有 Git 更新）：

```
git+https://github.com/xingmixier/dsh-workspace-prompts.git#v1.0.0
```

或使用 GitHub Release 里的打包 tarball（用户本机不需要安装 git）：

```
https://github.com/xingmixier/dsh-workspace-prompts/releases/download/v1.0.0/dsh-workspace-prompts-1.0.0.tgz
```

说明：

- 从 Git 安装时，DSH 会先检查 GitHub 可达性；私有仓库需要可用的 git 凭据。
- 本插件与本地目录安装的包使用同一个 row id，切换来源前先移除旧包（`plugin_manager` `remove_bundle`），再安装新来源。
- 安装后刷新页面；Host 代码变更需重启应用。

## 开发与测试

```bash
node --test test/prompts.test.mjs
```

测试覆盖换行风格保留、字节一致写入、版本冲突、沙箱拒绝、只读部署、目录缺失、越界路径与 64 KiB 警告等 17 项。在受限沙箱中运行 Node 测试若遇到 `spawn EPERM`，可改用 `node --test --test-isolation=none test/prompts.test.mjs`。

## License

MIT，见 [LICENSE](LICENSE)。
