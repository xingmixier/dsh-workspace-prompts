# Changelog

## 2.0.0 — 2026-12-15

适配 DSH 0.3.0-rc.2 并新增全局自定义提示词。

- **兼容性**：`engines.dsh` 由 `>=0.2.2-rc.5 <0.3.0-0` 改为 `^0.3.0-rc.2`，修复在 DSH 0.3.0-rc.2 上因 `incompatible-version` 被跳过的问题；按当前 `workspaceRegistry`、`fs`、`sandboxPolicy`、Connection 与 Slots 契约实现。
- **新增全局自定义提示词**：页面左侧新增「全局」入口，编辑 `$DSH_HOME/AGENTS.md`（DSH 内置 `dsh-agent-instructions` 的用户全局指令链，作用于整个 DSH 的所有会话）；新增 `global-read` / `global-save` RPC 端点。
- **只保留 `AGENTS.md`**：工作区不再显示、编辑或接受 `AGENTS.local.md`；保留原 `list` / `read` / `save` 端点语义。
- **兼容旧数据**：旧 `AGENTS.md` 内容与换行风格继续可编辑；旧 `AGENTS.local.md` 不删除、不改写，列表标记「旧版」并提示 DSH 仍会加载；全局提示词复用 DSH 原生 `$DSH_HOME/AGENTS.md`。
- **界面**：页面更名为「提示词 / Prompts」；保留 CRLF/LF 风格、回读逐字节校验、64 KiB 警告与版本 CAS 冲突保护。
- 测试 10 项（`node --test test/prompts.test.mjs`）。

## 1.0.0 — 2026-11-29

首个公开版本。

- 侧栏「工作区提示词」整页：按 DSH 工作区注册表列出名称与绝对路径，显示 `AGENTS.md` 是否存在、UTF-8 字节数与修改时间。
- 编辑 `AGENTS.md` 与 `AGENTS.local.md`：新建、编辑、保存、重新载入；`AGENTS.local.md` 标明为不入库的本地覆盖层且优先级更高。
- 保存时沿用原文件的 CRLF/LF 风格；新文件按输入字节原样写入。
- 保存后通过文件服务回读并逐字节校验；超过 64 KiB 仅警告，不阻止保存。
- 版本 CAS 冲突保护、只读/沙箱拒绝/目录缺失/非 UTF-8 等结构化错误提示。
- 中英文界面与 locale 元数据，浅色/深色主题 token，图标与 README 详情页。
- 在 DSH 0.2.2-rc.5（Desktop/Web）上验证：新建字节一致、指令注入、只读报错不崩溃、仅改动目标文件。
