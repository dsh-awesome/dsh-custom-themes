# 自定义主题

修改 DSH 的配色、间距、背景和 Logo，也可以加入自己的 CSS 和 JS。

## 安装

在 DSH 的“插件 → 添加插件”中输入 `@dsh-awesome/dsh-custom-themes`。

## 使用

在“设置 → 自定义主题”中修改，点击“保存”后生效。设置保存在 DSH 的配置目录中，桌面端和所有浏览器共用。浅色和深色跟随“设置 → 通用”中的外观。

- **预设**：一次填好下方的变量。“默认”清空所有变量，“暖纸”是暖白底色、陶土色强调色和衬线字体的回复。
- **背景**：上传或填写图片网址，调整填充方式、模糊和界面不透明度。
- **Logo**：替换侧栏左上角的图片和名称。名称默认显示成与 DSH 相同的铭牌，也可以显示为文字或隐藏。
- **首页**：替换新会话页的图标和标题，可以隐藏标题后面的代码背景。
- **变量**：输入框里的灰字是 DSH 默认值，留空即沿用，点行尾的按钮还原。颜色分浅色和深色两套。

上传的图片最大 20 MB，支持 PNG、JPEG、GIF、WebP 和 SVG。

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
