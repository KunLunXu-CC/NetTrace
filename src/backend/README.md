# `src/backend`

Electron 本地后台代码集中在这里，主进程与 preload 作为独立入口构建。

- `main.ts`：Electron 生命周期、应用窗口和服务启动/退出。
- `preload.ts`：通过 `contextBridge` 暴露受限的 `window.netTrace` 类型化 API bridge。
- `services/`：按领域划分 API 模块；导出的 API 描述由注册器递归发现并注册至统一 IPC handler。
- `services/register-services.ts`：校验 IPC payload、分发请求并关闭已注册服务。
- `capture/capture-manager.ts`：启动外部开发命令、管理本机 IPC socket 与捕获记录。
- `capture/runtime.ts`：提供 capture API 与 CLI 控制服务共用的捕获管理器实例。
- `capture/control-server.ts`：为 `nettrace run` CLI 提供本机 Unix socket 控制和事件通道。
- `capture/node-hook.cjs`：由 NODE_OPTIONS 临时注入目标 Node 进程的 HTTP/fetch hook，并为 Electron 设置 CDP 启动参数。
- `capture/cdp-capture.ts`：连接本机 Chromium DevTools Protocol，收集 renderer HTTP(S) 和 WebSocket 帧。

`nettrace run -- <command> [args...]` 从 CLI 当前工作目录启动通用项目命令。采集 hook 会随 `NODE_OPTIONS` 传递给 Node 子进程；只有 Electron 应用会额外启用 Chromium CDP。不要在 UI 或后台能力中固定具体项目路径或项目名称。

主进程与 renderer 共享的 IPC 方法、payload 与结果类型定义在 `../shared/backend-api.ts`。新增 API 时，在共享契约添加方法，在相应领域的 `api.ts` 导出 `defineBackendApi(...)` 描述，并为 payload 添加运行时校验；注册器会递归发现这些模块。资源型服务还可导出 `defineBackendServiceLifecycle(...)` 描述以便应用退出时清理。不要把原始 IPC 或 Node.js API 直接暴露给 renderer。
