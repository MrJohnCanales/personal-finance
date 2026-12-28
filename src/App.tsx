import { useState } from 'react'
import { BrowserRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ThemeProvider } from '@/app/theme-provider'
import { LocaleProvider } from '@/app/locale-provider'
import { AuthProvider } from '@/features/auth/auth-provider'
import { AppRoutes } from '@/app/routes'
import { InstallProvider } from '@/app/install-provider'

export default function App() {
  const [queryClient] = useState(() => new QueryClient())
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <LocaleProvider>
          <BrowserRouter>
            <AuthProvider>
              <InstallProvider>
                <AppRoutes />
              </InstallProvider>
            </AuthProvider>
          </BrowserRouter>
        </LocaleProvider>
      </ThemeProvider>
    </QueryClientProvider>
  )
}
