# 自定义主题

修改 DSH 的配色、间距、背景和 Logo，也可以加入自己的 CSS 和 JS。

## 安装

在 DSH 的“插件 → 添加插件”中输入 `@dsh-awesome/dsh-custom-themes`。

## 使用

打开“设置 → 自定义主题”，保存后在桌面端和浏览器同步生效；浅色与深色跟随“设置 → 通用”。

- **预设与变量**：切换预设、保存自定义主题，或分别编辑浅色与深色配色、间距等变量（留空沿用 DSH 默认值）。
- **背景、Logo 与首页**：上传图片（最大 20 MB，PNG / JPEG / GIF / WebP / SVG）或填图片网址，调整背景填充、模糊和界面不透明度，以及自定义侧栏 Logo、名称与首页标题。

### 用 AI 创建主题

点击“用 AI 创建”并在对话中描述风格，或直接让 AI 使用 `custom_themes` 修改主题与上传图片。

外部 MCP 客户端可通过 Streamable HTTP 接入 `/api/dsh-custom-themes/mcp`（需 DSH 登录凭据及请求头 `X-DSH-Custom-Themes: 1`，仅授权可信客户端）。

### 自定义 CSS 与 JS

自定义 CSS 在主题变量之后生效，用 `:dsh(<包>/<模块>.<类名>)` 选择 DSH 组件（`:dsh-last(…)` 仅匹配未被追加样式的原始元素）：

```css
:dsh(ui-primitives/Button.primary) {
  border-radius: 999px;
}
```

自定义 JS 在页面加载后运行，拥有 DSH 完整权限，请仅运行可信代码。通过 `dsh.onDispose(fn)` 注册清理函数，修改脚本、关闭开关或停用插件时自动调用：

```js
const timer = setInterval(() => {}, 1000);
dsh.onDispose(() => clearInterval(timer));
```

### 改坏了怎么办

- **浏览器**：在网址后加上 `?dsh-safe-theme` 打开，临时停用自定义主题并在设置中还原。
- **桌面端**：删除配置目录中的 `dsh-custom-themes.json` 后重启 DSH。

## 开发

```sh
npm ci
npm run check
npm pack --pack-destination artifacts
```
