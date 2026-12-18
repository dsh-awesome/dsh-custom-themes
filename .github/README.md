# 自定义主题

修改 DSH 的配色、间距、背景和 Logo，也可以加入自己的 CSS 和 JS。

## 安装

在 DSH 的“插件 → 添加插件”中输入 `@dsh-awesome/dsh-custom-themes`。

## 使用

在“设置 → 自定义主题”中修改，点击“保存”后生效。设置保存在 DSH 的配置目录中，桌面端和所有浏览器共用。浅色和深色跟随“设置 → 通用”中的外观。

- **预设**：选择“默认”或“暖纸”可切换变量，背景、Logo 和首页设置保持不变。点击“添加主题”可将当前外观保存为自定义主题，点击名称右侧的删除按钮可移除主题，当前界面保持不变。
- **编辑变量**：点击主题名称左侧的铅笔，分别设置浅色和深色配色、间距等变量，留空会沿用灰字显示的 DSH 默认值。保存后只更新这套主题，正在使用的主题会立即生效。内置主题可在编辑窗口中点击“还原预设”再保存。
- **背景**：上传或填写图片网址，调整填充方式、模糊和界面不透明度。
- **Logo**：替换侧栏左上角的图片和名称。名称默认显示成与 DSH 相同的铭牌，也可以显示为文字或隐藏。
- **首页**：替换新会话页的图标和标题，可以隐藏标题后面的代码背景。

上传的图片最大 20 MB，支持 PNG、JPEG、GIF、WebP 和 SVG。

## 用 AI 创建主题

在“预设”中点击“用 AI 创建”，补充想要的风格并发送，主题创建后会自动应用。继续让 AI 修改当前主题或上传图片，已打开的页面也会同步更新。

`custom_themes` 支持查询变量、增删改查主题，以及上传背景、Logo 和首页图标。上传可用 Base64 数据网址或 SVG 文本。自定义 CSS 和 JS 单独管理。

外部 MCP 客户端使用 Streamable HTTP，路径为 `/api/dsh-custom-themes/mcp`。需要 DSH 登录凭据和请求头 `X-DSH-Custom-Themes: 1`。只授权可信客户端。

## 自定义 CSS

在变量之后生效。DSH 组件的类名带有随版本变化的后缀，用 `:dsh(<包>/<模块>.<类名>)` 选中它们：

```css
:dsh(ui-primitives/Button.primary) {
  border-radius: 999px;
}
```

`<包>` 是去掉 `@deepseek-ai/dsh-client-` 的包名，`<模块>` 是样式文件相对 `src/client/` 的路径（去掉 `.module.css`）。找不到的组件不会生效。写成 `:dsh-last(…)` 时，只选中没有被其他组件追加样式的元素，例如普通按钮。

## 自定义 JS

页面加载后运行，可以完全访问 DSH，开启前会再确认一次，只运行你自己写的或信任的代码。用 `dsh.onDispose(fn)` 注册清理函数，修改脚本、关闭开关或停用插件时调用：

```js
const timer = setInterval(() => {}, 1000);
dsh.onDispose(() => clearInterval(timer));
```

## 改坏了怎么办

在网页地址后加上 `?dsh-safe-theme` 打开 DSH，这一页不应用自定义主题，可以进入设置改回来。桌面端可以删除配置目录中的 `dsh-custom-themes.json`，然后重启 DSH。

## 开发

```sh
npm ci
npm run check
npm pack --pack-destination artifacts
```

支持的 DSH 版本变化后，运行 `node scripts/host-defaults.mjs` 重新生成变量的 DSH 默认值。
