# 自定义主题项目规则

遵循 [AGENTS.md](./AGENTS.md)。修改 DSH 的配色、间距、背景、Logo 并运行自定义 CSS/JS，适用于 DSH 桌面端和浏览器。

## 基本信息

- 包名：`@dsh-awesome/dsh-custom-themes`。
- 入口：`settings.section` 与 `settings.section.icon`（“设置 → 自定义主题”，`order` 均为 27）；三个品牌 single slot（`sidebar.brand.mark`、`sidebar.brand.name`、`conversation.hero.brand.mark`）。
- 存储：配置存于 `<profile>/dsh-custom-themes.json`，上传图片按内容哈希存于 `<profile>/dsh-custom-themes/`，启动时清理未引用图片。
- 额外脚本：`scripts/host-defaults.mjs` 用于生成 `src/host-defaults.ts`（支持的 DSH 版本变更后重新运行）。

## 接口与协议

- HTTP 路由：
  - `/api/dsh-custom-themes/settings`：`GET` 读取、`POST` 保存、`?watch=1` 跨窗口通知。配置文件异常时拒绝写入并在 `GET` 重读，收到变更后重读并保留未保存草稿，保存以最后一次写入为准。
  - `/api/dsh-custom-themes/image`：`POST` 上传（最大 20 MB，按文件头识别类型），`GET`/`HEAD` 按 `?id=` 读取，响应带 `nosniff` 与 `sandbox` CSP。
  - `POST` 须带 `X-DSH-Custom-Themes: 1`。
- 智能体与 MCP：工具 `custom_themes` 管理主题、变量与图片（不含自定义 CSS/JS），删除主题经 `tools/pre-execute` 询问确认（`danger-full-access` 下直接放行）；外部 MCP 路径 `/api/dsh-custom-themes/mcp` 须带 DSH 登录凭据与 `X-DSH-Custom-Themes: 1`。

## 实现约束

- 品牌 slot 优先级用 `-5`（压过 DSH 默认 `0`，让给共享会话页 `-10`），仅在设置替换品牌时注册（`runtime.toggle`），安全模式不注册；设置 Logo 图片时一并接管名称，名称留空则只显示 Logo。
- 编译与首帧：`server/settings.ts` 的 `compile` 按“变量 → 背景 → 首页 → 自定义 CSS”输出 CSS，经 `webserver/index-inject`（以 `shared.ts` 的 `styleMarker` 开头）注入首帧；客户端插入 `<style data-custom-themes>` 后删除首帧副本。设了页面底色时 `variableCss` 同时写 `background-color` 以配合宿主首帧样式。自定义 JS 仅在客户端运行，不进 index。
- 优先级：变量写在 `body:not(#dsh-custom-themes)` 及其明暗变体，`:dsh()` 展开为 `:is(.<类名>, #dsh-custom-themes)`，利用不存在的 id 抬高优先级压过宿主规则，改动选择器时须保留。
- 宿主 DOM 依赖（升级 DSH 必查）：
  - `:dsh(<包>/<模块>.<类名>)` 依赖宿主样式表的 `data-plugin` 与 `data-path` 属性（`client/lib/runtime.ts` 的 `moduleClass`，后加载样式由 `MutationObserver` 补全）；`:dsh-last()` 仅匹配位于 class 列表末尾的元素以避开被覆写样式的按钮。
  - `catalog.ts`、`backdropCss`、`heroCss` 引用的宿主模块与类名；首页标题用 `::after` 替换、代码背景依赖 `PixelWhale.canvas`；HARNESS 铭牌在 `layout.css` 按高 14px、圆角 2px 重画。
- 背景图画在固定定位的 `body::before`（`z-index: -1`），主面板与侧栏按“界面不透明度”绘制半透明底色，插件页不可自画 `--dsw-alias-bg-base`。
- `src/catalog.ts` 为设置页全部变量白名单，自定义变量用 `--custom-themes-` 前缀；`src/presets.ts` 的颜色为数据，不受“颜色只用变量”限制（服务端打包它仅供测试校验）。
- 自定义 JS 用 `new Function('dsh', text)` 执行，`dsh` 仅暴露 `onDispose`，开启前须弹窗确认；URL 带 `?dsh-safe-theme` 时跳过全部自定义设置，不可破坏该安全出口。
