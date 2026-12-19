# 自定义主题

修改 DSH 的配色、间距、背景和 Logo，也可以加入自己的 CSS 和 JS。

## 安装

在 DSH 的“插件 → 添加插件”中输入 `@dsh-awesome/dsh-custom-themes`。

## 使用

打开“设置 → 自定义主题”，修改后点击“保存”即可在桌面端和浏览器同步生效；浅色与深色模式跟随“设置 → 通用”的外观设置。

- **预设与变量**：可切换“默认”或“暖纸”预设，将当前配置保存为自定义主题，或分别编辑浅色与深色的配色、间距等变量（留空沿用 DSH 默认值）。
- **背景、Logo 与首页**：支持上传图片（最大 20 MB，PNG / JPEG / GIF / WebP / SVG）或填写图片网址，调整背景填充、模糊和界面不透明度，以及自定义侧栏 Logo、名称与新会话首页标题。

### 用 AI 创建主题

点击“用 AI 创建”并在对话中描述风格，或直接让 AI 使用 `custom_themes` 修改主题与上传图片。

外部 MCP 客户端可通过 Streamable HTTP 接入 `/api/dsh-custom-themes/mcp`（需 DSH 登录凭据及请求头 `X-DSH-Custom-Themes: 1`，仅授权可信客户端）。

### 自定义 CSS 与 JS

自定义 CSS 在主题变量之后生效。由于 DSH 组件类名带版本哈希，用 `:dsh(<包>/<模块>.<类名>)` 选择组件（`<包>` 去掉 `@deepseek-ai/dsh-client-`，`<模块>` 相对 `src/client/` 去掉 `.module.css`）；`:dsh-last(…)` 仅匹配未被追加样式的原始元素：

```css
:dsh(ui-primitives/Button.primary) {
  border-radius: 999px;
}
```

自定义 JS 在页面加载后运行，拥有 DSH 完整访问权限，请仅运行可信代码。通过 `dsh.onDispose(fn)` 注册清理函数，修改脚本、关闭开关或停用插件时会自动调用：

```js
const timer = setInterval(() => {}, 1000);
dsh.onDispose(() => clearInterval(timer));
```

### 改坏了怎么办

- **浏览器**：在网址后加上 `?dsh-safe-theme` 打开，该页面不加载任何自定义主题，可在设置中还原。
- **桌面端**：删除 DSH 配置目录中的 `dsh-custom-themes.json` 后重启 DSH。

## 开发

```sh
npm ci
npm run check
npm pack --pack-destination artifacts
```
