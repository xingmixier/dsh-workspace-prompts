# 发布与维护

- 仓库：https://github.com/xingmixier/dsh-workspace-prompts
- 包名：`dsh-workspace-prompts`
- 版本：`1.0.0`
- 许可证：MIT
- DSH 兼容范围：`>=0.2.2-rc.5 <0.3.0-0`
- 仓库根目录就是插件包根目录，Git 安装地址不需要 `&path:`
- 无构建步骤：`client.js` 已是可以直接加载的 lazy-CJS 工厂

## 发布新版本

1. 修改 `package.json` 的 `version`，在 `CHANGELOG.md` 记录变更。
2. 本地验证：

   ```bash
   node --test test/prompts.test.mjs
   pnpm pack
   tar -tf dsh-workspace-prompts-<version>.tgz
   ```

3. 提交并打标签：

   ```bash
   git add -A
   git commit -m "release: v<version>"
   git tag -a v<version> -m "v<version>"
   git push origin main --tags
   ```

4. 推送 `v*` 标签后，`.github/workflows/release.yml` 会运行测试、打包，并把 `.tgz` 作为 Release 资产上传。工作流是幂等的：Release 已存在时会跳过创建。
5. 如需手动发布：

   ```bash
   pnpm pack
   gh release create v<version> dsh-workspace-prompts-<version>.tgz --generate-notes
   ```

## 用户安装方式

| 来源 | 安装地址 | 说明 |
|---|---|---|
| Git commit | `git+https://github.com/xingmixier/dsh-workspace-prompts.git#<40 位 commit>` | 推荐；插件管理器可基于 Git 提供更新 |
| Git tag | `git+https://github.com/xingmixier/dsh-workspace-prompts.git#v1.0.0` | 可安装，但没有 Git 更新 |
| Release tarball | `https://github.com/xingmixier/dsh-workspace-prompts/releases/download/v1.0.0/dsh-workspace-prompts-1.0.0.tgz` | 用户本机不需要 git |

在 **Plugins → Add plugin** 粘贴地址，或让 agent 调用 `plugin_manager` 的 `install_bundle`。

## 从本地链接切换

本地链接版 `@local/dsh-workspace-prompts` 与 Git 版使用同一个 row id，不能同时启用：

1. `plugin_manager` → `remove_bundle`，target `@local/dsh-workspace-prompts`
2. `plugin_manager` → `install_bundle`，target 填 Git 地址
3. 刷新页面；Host 代码变更需要重启应用

## 发布前检查

- `node --check server.js lib/prompts.js client.js test/prompts.test.mjs`
- `node --test test/prompts.test.mjs`（17 项）
- `pnpm pack` 后确认包内只有运行时文件：`package.json`、`server.js`、`client.js`、`cordis.patch.yml`、`lib/prompts.js`、`locale/en.json`、`locale/zh.json`、`icon.svg`、`README.md`、`LICENSE`
- `client.js` 顶部的 `id`、`cordis.patch.yml` 的 `name`、`package.json` 的 `name` 三者一致
- 不要提交本地路径、密钥或测试产物

## 兼容性与限制

- 需要 DSH `>=0.2.2-rc.5 <0.3.0-0`，并且 profile 组合里有 `webServer` 与 `connection`（Web/Desktop）；其他 profile 中插件保持 inactive。
- 插件 Host 代码在用户进程内执行，没有额外沙箱；本插件只通过 `ctx.fs` 读写所选工作区的 `AGENTS.md` / `AGENTS.local.md`，不发网络请求。
- Git 安装的更新要求 spec 固定到完整 commit；带标签或分支的 spec 只能安装，不能通过插件管理器更新。
