# 首页入口

## 首页输入修复

根因：每次输入触发重新渲染时，新的 dangerouslySetInnerHTML 对象使 React 重写整个输入区，原编辑节点、焦点和选区被移除。现将注入对象固定到模块作用域，保留同一编辑 DOM；普通输入仅同步状态，外部示例填入才按需更新内容。增加 composition 生命周期及 keyCode 229 保护，避免中文候选确认误触发发送。原 TRAE 视觉及背景不改。

新增 DOM 回归覆盖连续输入/光标、无关父渲染、中文输入法、Shift+Enter 与 Enter、示例填入与点击发送、纯文本粘贴。6 项回归检查通过；全套 113 项通过、4 项环境测试跳过。浏览器视觉与真实输入法端到端检查仍待完成。

后续三栏布局参考桌面 `www.trae.cn-assets (1)`，尚未开工。用户要求保留原计划标签计数、计划完成统计、进度条及步骤状态，并预留后续更多进度展示能力；先对齐布局再修改。

## 当前启用：React Bits Color Bends

色带宽度调整：沿用原组件 bandWidth 参数，从默认 6 降至 3。该参数控制 shader 衰减范围，减小后色带更宽、更柔和；保持 scale=1.6、rotation=87、speed=0.2 和外层 26% 透明度不变。

用户纠正选择为推荐列表第三项 Color Bends，原 Paper Warp 方案停止且其新增依赖已移除。使用 React Bits 官方 `src/ts-default/Backgrounds/ColorBends` 组件，文件与许可证保存在 `components/vendor/ColorBends/`。未重写 shader，仅去掉上游无必要的 any 类型断言，并标注其一次创建 renderer / 后续 effect 同步 props 的生命周期约定。

外层 CSS opacity 固定 0.26，位于原 DeepSeek 棋盘格上方、正文与 TRAE 输入框下方；pointer-events:none，不阻碍输入。沿用此前预览 URL 的蓝色 #3b82f6、rotation=87、scale=1.6，speed=0.2，透明背景。减少动态效果偏好或页面隐藏时 speed=0。此前 Lovmix 背景与四色光晕均退出显示，原素材保留以便恢复。源码来源：https://github.com/DavidHDev/react-bits/tree/main/src/ts-default/Backgrounds/ColorBends 。浏览器控制被关闭，尚未实际截图核验动效。

基准项目：`/Users/huwenjie/Documents/ChatGPT/DevCopilot-TraeSolo`，本地地址 `http://127.0.0.1:3001/`。不要与 Baidu开发 目录里的 plan2-components-preview 或 miaoda-workbench-demo 混用。

首页使用已有 `/devcopilot-logo-full.png`。参考桌面的 DeepSeek 与 TRAE 素材：白底、细网格、居中标题“探索未至之境”、输入提示“问点什么，一起探索”、白色大圆角输入区及浅灰仓库底座。不添加蓝色氛围渐变。

素材复用要求：优先直接调用用户素材包中的结构、样式、图标和实现；缺失时先汇报对齐，等待用户指令，不自行绘制或替代。

棋盘背景已移除 CSS 连续线条，`components/DeepSeekGrid.jsx` 直接保留 DeepSeek 原包 `page-e682bfdfe6b9d794.js` 的模块 49107 以及 `6872-09ee2a9bce847688.js` 的模块 38161 函数体，只适配模块导入导出。原参数：90px 间距、线宽 0.5px、端点各缩短 10px、圆点半径 1.8px、颜色 60/100/160、线透明度 0.1、点透明度 0.04；父层 mask 同样来自原页面。未引入原页面蓝色氛围层。已通过模拟 Canvas 验证实际绘制指令、类型检查与 ESLint；尚未截图视觉复核。对话框原素材迁移待棋盘确认后继续。

实现文件：`components/HomeLanding.tsx`、`components/HomeLanding.module.css`。`app/page.tsx` 只增加首页状态与入口回调；三栏组件、全局样式、模型接口、任务历史实现未改动。

## TRAE 素材迁移更新

## Lovmix 首页色彩与投影更新

按用户新要求叠加桌面 `lovmix.ai` 的首页色彩，替代此前纯白背景的限制。`HomeLanding.module.css` 的 background-image / repeat / position / size 逐值复用 `assets/index-BjIDWAED.css` 中 `.creative-page[data-v-43a04613]` 的声明。

`public/lovmix/composer-glow.svg` 从 `assets/creativeChoose-ByS6KiZp.js` 的 `box-shadow-svg` 静态 VNode 提取成原 SVG，保留完整 g/defs/filter/gradient 结构、四个原色标、48% 填充与 stdDeviation=40。定位沿用 `creativeChoose-Cxk5vmKO.css` 的 top:40px、left:-70px、width:100%、z-index:-1；外层使用独立层叠上下文防止投影落到页面后面。

层级：Lovmix 顶部色彩 → DeepSeek 原 Canvas 网格 → 对话框局部透明彩色投影 → 白色输入区。未修改 DeepSeek 网格参数或 TRAE 控件交互规范，未迁移 Lovmix 的图像生成业务组件。已核验 CSS 与原包逐值一致，原 SVG 参数保留，页面与素材均 HTTP 200，类型检查和 ESLint 通过。浏览器视觉复核仍待完成。

## TRAE 快捷按钮与输入框

四个快捷图标改为完整保留 SVG markup（含 g、defs、clipPath），不再平铺收集 path。项目理解图标的矩形是裁剪路径，保留在 defs 内，不参与显示。快捷按钮沿用原 chip-UtLbiS 默认与 hover 声明，图标 16px、文字 14px、行高 20px、圆角 12px、边框 .7px，hover 仅背景转浅灰 #f5f5f5。

对话框由 `TraeHomeComposer.tsx` 接管。`trae-home-markup.ts` 保存原包 HTML，`trae-home-vendor.css` 复用相关原 CSS 声明、亮色 token 和状态规则，统一限定到 `[data-trae-home]`。三个插件图标复制到 `public/trae-home/`；向上发送箭头来自包内 7392.75f92df1.js 模块 45586。

用户已确认保留包内图标、没有对应功能的控件不可点击。保留加号、插件、Auto Mode、语音输入/通话及 GitHub 入口，并设置原生 disabled；只接通输入、纯文本粘贴、Enter 进入三栏、Shift+Enter 换行、中文输入法保护、示例填入和发送按钮。输入框文案仍按已确认要求使用“问点什么，一起探索”。不伪造包内缺失的“手动审批 / 本地 / 选择项目”。三栏原输入框和实际模型设置不变。

已删除旧版自行绘制的首页输入框 CSS。素材静态核验通过：4 个 SVG 与原包完整一致、裁剪结构保留、悬停规则只有灰背景、7 个初始禁用控件和唯一发送桥接、所有插件素材为本地路径、vendor 样式全部有首页作用域。构建、类型检查、ESLint 和 107 个现有测试通过，4 个环境相关测试跳过。尚未完成浏览器截图与真实点击核验。

输入非空内容后点击发送或按 Enter，新建一个任务并把内容带到既有三栏输入框；Shift+Enter 换行，中文输入法确认不触发跳转。首页不调用模型。右上角“进入工作台”打开当前已恢复的任务，不清除历史。视觉识别交接继续直接打开三栏。

验证：生产构建、ESLint、107 个现有测试通过，4 个环境相关测试跳过；首页 HTTP 200，服务端 HTML 包含新版原始 Logo 路径、标题与提示文字。浏览器控制在 Work 设置中被关闭，未完成截图视觉检查和真实点击验证。
