# TRAE 工作台还原记录

来源：桌面 `www.trae.cn-assets (1)`，当前项目 `DevCopilot-TraeSolo`，端口 3001。

| 模块 | 原包依据 | 本项目承接 |
| --- | --- | --- |
| 整体布局 | layout-dvcq84、splitContent-cMZyKi | 灰色底、16px 白色圆角面板、8px 栏间拖动区 |
| 左侧导航 | header-SsAiPz、navItem-upSnPf、primarySectionScrollable-cJVrjD | 64px 页头、34px 导航项、灰色悬停；保留自己的 logo |
| 图标 | index.html 中原 SVG | TraeWorkbenchIcon.tsx 保留 SVG 全部层级，仅为实例添加独立 ID 前缀 |
| 任务列表 | projectsHeader-PiXN6Z、taskItem | 32px 单行列表；承接原任务搜索、切换、删除与执行保护 |
| 对话面板 | chatArea-ZeScpM、chatInner-ZaZHk5 | 对话内容最大宽 780px、白底、灰色用户气泡 |
| 输入组件 | chat-input-v2-editor-part-lower-content | 沿用 8px/12px/12px 工具栏间距与原图标；输入、模型、仓库及执行使用原逻辑 |
| 右侧输出 | splitContent-cMZyKi、fileWorkspaceTree-MTSBpm | 保留计划/文件/预览；文件树移到右侧 |
| 交互色 | status-primary-default/active/surface-l1/surface-l3 | #2f74ff、#1759dd、#2f74ff1f、#2f74ff5c |
| 消息详情 | user-message__bottom-bar、user-message__time、user-message__action-buttons | 发送时间、复制、分享、删除、回退；桌面悬停或键盘焦点时显示，触屏直接显示 |
| 助手回答 | agent-message__header、todo-progress-divider-container、assistant-action-bar | 助手名称行、真实任务耗时、执行过程展开与收起、回答复制及原包操作图标 |

适配边界：

- 新建任务、搜索与历史记录承接已有功能；插件市场、自动化、模板库、我的产物与任务视图标注或提示“暂未开放”。
- 输入框尚无功能的上下文、插件和语音按钮不可点击；不伪造功能。
- 计划完成数、进度宽度和步骤状态仍由动态计划数组生成；增加步骤时同步更新。新增了进度条的无障碍语义。
- 保留模型、密钥、MCP 和运行环境提示，不覆盖原任务执行逻辑。
- 新布局采用独立布局偏好键，旧布局记录保留，不会清除任务历史。
- 旧秒哒样式和 Lovmix 的工作台背景/光晕覆盖已移除，首页背景与动效保留。
- 复制已接入系统剪贴板，并反馈成功或失败；分享、删除消息、回退、重新生成和评价未实现，保留原图标并禁用，提示“暂未开放”。
- 新消息在发送时记录时间；完成、停止或失败时记录本轮实际耗时，作为消息 metadata 随现有历史记录持久保存。旧消息没有时间数据时显示“未记录”，不填入示例时间。
- 耗时行沿用原包 13px/20px、2px 间距、14px 箭头与底部分隔线。可折叠工具执行过程；待用户确认的审批卡始终可见。
- 长用户消息使用原包 132px 折叠上限与“展示更多/收起”样式。原始裁剪与 SVG 定义保持完整。

验证：回归测试覆盖首页连续输入、任务导航与执行保护、搜索、删除确认、动态计划扩展与标签切换。浏览器自动控制当前不可用，未完成浏览器截图校对。

2026-11-07 输入与卡片细节修复：

- 命令卡片标题与执行状态不收缩、不逐字换行；摘要获得剩余宽度并单行省略。完整命令沿用包内 commandText-x69kdU 的 pre-wrap / overflow-wrap:anywhere / word-break:break-word。
- 首页与工作台发送、停止按钮覆盖为 status-primary 蓝色的默认、悬停、按下和禁用态。
- 两处统一 Enter 发送、Shift+Enter 换行，并保留中文输入法合成保护。
- 两处移除三个插件图标，保留 Auto Mode、上下文和语音等其余控件。
