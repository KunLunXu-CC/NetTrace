import { createHashRouter } from 'react-router-dom'
import { AppShellLayout, OverviewRoute, ProjectRoute } from './layout/AppShell'
import { NotFoundPage } from './pages/NotFoundPage'

export const router = createHashRouter([
  {
    element: <AppShellLayout />,
    children: [
      { index: true, element: <OverviewRoute /> },
      { path: 'project', element: <ProjectRoute /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
