import { useState, type ComponentProps } from 'react'
import { RouterProvider } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ThemeProvider } from '@/app/theme-provider'
import { LocaleProvider } from '@/app/locale-provider'
import { AuthProvider } from '@/features/auth/auth-provider'
import { InstallProvider } from '@/app/install-provider'
import { PrivacyProvider } from '@/app/privacy-provider'
import { UndoProvider } from '@/app/undo-provider'

export default function App({
  router,
}: {
  router: ComponentProps<typeof RouterProvider>['router']
}) {
  const [queryClient] = useState(() => new QueryClient())
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <LocaleProvider>
          <AuthProvider>
            <PrivacyProvider>
              <UndoProvider>
                <InstallProvider>
                  <RouterProvider router={router} />
                </InstallProvider>
              </UndoProvider>
            </PrivacyProvider>
          </AuthProvider>
        </LocaleProvider>
      </ThemeProvider>
    </QueryClientProvider>
  )
}
