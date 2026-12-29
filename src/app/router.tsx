import { createBrowserRouter } from 'react-router'
import { AppRoutes } from './routes'
import { UnsavedChangesProvider } from './unsaved-changes-provider'

export function createAppRouter() {
  return createBrowserRouter([
    {
      path: '*',
      element: (
        <UnsavedChangesProvider>
          <AppRoutes />
        </UnsavedChangesProvider>
      ),
    },
  ])
}
