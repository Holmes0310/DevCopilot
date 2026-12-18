# DevCopilot

AI 研发交付 Agent，支持多源需求输入、需求澄清、任务规划、人工确认、代码生成、测试验证与产物预览。

## 功能

- 首页与三栏工作台，支持真实执行与前端演示模式。
- 自然语言、文件和图片输入；可展开执行记录、阶段进度与人工审批。
- 文件产物、代码修改和网页预览。
- DeepSeek、通义千问、百度千帆模型接入，以及 MCP 工具扩展。

## 技术架构

Next.js 16 / React 19 / TypeScript / Vercel AI SDK / Docker 或 E2B 沙箱。
当前 Agent 使用 AI SDK 工具调用循环；LangGraph 为后续升级方案，尚未接入。

## 本地启动

使用 Node.js 20.9 或更高版本，并启动 Docker Desktop。

```bash
npm ci
cp .env.example .env.local
npm run sandbox:build
npm run dev
```

默认访问 http://localhost:3000 。在本地环境文件或界面配置自己的模型密钥，勿将密钥提交到仓库。

详细配置见 [Docker 运行说明](docs/docker-runtime.md)。

## 来源与许可

本项目基于 [Quality-Max/autonomous-coding-agent](https://github.com/Quality-Max/autonomous-coding-agent) 改造，保留其 MIT 许可证及原作者版权声明，见 [LICENSE](LICENSE)。

仓库中的第三方组件和素材保留各自许可；根目录 MIT 许可不自动授予第三方品牌、商标及素材的使用权。
