# `src/renderer`

Renderer 页面使用 React Router 的 Hash 路由。`router.tsx` 声明路径，`layout/AppShell.tsx` 提供导航、捕获会话状态和 outlet context，各页面组件放在 `pages/`，页面私有 UI 放在 `components/`。

新增页面时，在 `router.tsx` 注册路由，并通过 `NavLink` 接入需要的导航项。捕获会话状态由 shell 持有，避免各路由重复订阅主进程事件。
