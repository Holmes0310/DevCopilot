# Docker 执行模式

用本机或服务器的 Docker 代替 E2B。默认运行模式为 Docker，只需配置大模型密钥。

## 实施与验收

1. 使用统一执行接口封装 Docker，保留 E2B 作为显式可选模式。
2. 每个会话使用独立、无宿主目录挂载的非特权容器，限制内存、CPU 和进程数。
3. 在容器内完成命令、文件读写、后台服务和端口预览；停止会话时删除其容器。
4. 页面显示真实的运行环境状态，缺配置时返回中文错误。
5. 验证会话隔离、命令退出码、文件读写、预览及清理，不依赖模型账户。

## 启动

安装并启动 Docker，然后在项目目录运行：

```bash
npm run sandbox:build
npm run dev
```

本地在页面“密钥”里填写 DeepSeek key 即可。部署时将 `DEEPSEEK_API_KEY` 写入服务端环境变量，
面试官无需填写。默认镜像为 `devcopilot-sandbox:local`，可通过 `DOCKER_SANDBOX_IMAGE` 修改。
`SANDBOX_BACKEND=e2b` 可显式启用原版模式，只有该模式需要 `E2B_API_KEY`。

基础镜像默认使用 AWS ECR Public 中的 Docker Official Images Node 镜像。
也可在构建时通过 `--build-arg SANDBOX_BASE_IMAGE=node:22-bookworm-slim` 使用 Docker Hub。
这只改变当前项目的镜像构建，不会修改 Docker 全局镜像源配置。

无需模型密钥的真实容器验收：先启动应用，再运行
`RUN_DOCKER_TESTS=1 npm test -- lib/docker-runtime.integration.test.ts`。
测试会验证文件隔离、命令退出码、后台服务和页面预览，最后清理其创建的容器。

## 运行与部署边界

这是面试演示用的单机部署：Next.js Node 服务与 Docker 在同一机器运行，使用持续运行的进程，
不适合只能运行短请求且没有 Docker 的无服务器托管。生成的应用应监听 `0.0.0.0`，
端口使用 3000、5173、8000 或 8080。预览通过应用服务转发，无需向公网开放容器端口。
预览 iframe 使用不带同源权限的沙箱，页面资源路径经过转发适配，不提供开发热更新 WebSocket。
生成的项目若依赖浏览器同源存储或复杂的绝对路径，需要进一步适配；普通 HTML/JS 游戏可直接预览。

Docker 模式不提供原版 E2B noVNC 桌面。视觉识别可上传截图，不自动抓取网址截图。
浏览器自动测试是可选能力：执行 `npm run sandbox:build-browser` 构建带 Playwright 的镜像，
然后新建会话。普通网页生成、命令执行和网页预览不需要安装浏览器自动化依赖。
容器闲置约十分钟后自动退出；点击“停止”或“新建会话”会清理该会话的容器与临时文件。
