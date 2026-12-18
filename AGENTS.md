<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## 用户确认的素材还原要求

- 首页与设计修改先查用户提供的桌面 `www.deepseek.com-assets`、`www.trae.cn-assets`、`lovmix.ai`，优先直接复用原结构、原 SVG、样式与 token。
- 修改同时核对默认、悬停、焦点和禁用状态，尺寸、间距、颜色、圆角等应沿用包内规范，不只改静态外观。
- SVG 应保留 g、defs、clipPath 等层级；不得把裁剪路径提取为可见图形。
- 对应素材缺失或与截图不一致时，先报告并等用户决定，不自行绘制或替代。
- 对话框保留包内图标；尚无对应功能的按钮设为不可点击。仅输入、发送与进入原三栏工作台的衔接启用。
- 本项目为 `/Users/huwenjie/Documents/ChatGPT/DevCopilot-TraeSolo`，本地入口 3001；不要混用 Baidu开发 中的副本。
- 三栏工作台布局与左栏图标复用桌面 `www.trae.cn-assets (1)`；未实现的左栏入口标注并提示“暂未开放”。
- 保留现有计划计数、进度条与步骤状态，允许后续增加步骤；不要替换为静态展示。
- 点击、选中与焦点的紫色状态统一使用蓝色，采用包内 status-primary-* 色值。原始品牌图片与插件图标保持原素材。
- 首页与三栏页的发送/停止按钮统一使用蓝色，覆盖默认、悬停、按下和禁用态。
- 两处输入统一 Enter 发送、Shift+Enter 换行；中文输入法选字时 Enter 不发送。
- 用户已要求移除两处对话框的三个插件图标，不再显示；其余原包控件保留。
