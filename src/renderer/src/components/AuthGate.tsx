import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { client } from '../lib/client'
import { errorMessage } from '../lib/format'
import { Button, Spinner, ErrorNotice } from './ui'
import type { DeviceCodePrompt } from '@shared/domain/auth'

/**
 * Blocks access to the app until GitHub Copilot is ready. Presents the device
 * flow (user code + verification URL) and only reveals the main UI once the
 * authentication status reaches `ready`. Offers an explicit escape hatch so a
 * transient Copilot outage never fully traps the user.
 */
export function AuthGate({ children }: { children: React.ReactNode }): JSX.Element {
  const queryClient = useQueryClient()
  const [prompt, setPrompt] = useState<DeviceCodePrompt | null>(null)
  const [bypassed, setBypassed] = useState(false)

  const authQuery = useQuery({ queryKey: ['auth'], queryFn: () => client.auth.status() })

  const signIn = useMutation({
    mutationFn: () => client.auth.signIn(),
    onSuccess: (status) => {
      setPrompt(null)
      queryClient.setQueryData(['auth'], status)
      void queryClient.invalidateQueries({ queryKey: ['models'] })
    }
  })

  useEffect(() => {
    const offStatus = client.events.onAuthStatusChanged((status) => {
      queryClient.setQueryData(['auth'], status)
    })
    const offPrompt = client.events.onDeviceCodePrompt((next) => setPrompt(next))
    return () => {
      offStatus()
      offPrompt()
    }
  }, [queryClient])

  const cancel = (): void => {
    void client.auth.cancelSignIn()
    setPrompt(null)
  }

  const auth = authQuery.data
  const ready = auth?.state === 'ready'

  if (ready || bypassed) return <>{children}</>

  const checking = authQuery.isLoading || auth?.state === 'checking'

  return (
    <div className="flex h-full items-center justify-center bg-bg p-6">
      <div className="w-full max-w-md space-y-6 rounded-2xl border border-border bg-surface p-8 shadow-lg">
        <div className="space-y-1 text-center">
          <h1 className="text-2xl font-bold tracking-tight">Narrato</h1>
          <p className="text-sm text-muted">Sign in with GitHub Copilot to continue.</p>
        </div>

        {checking ? (
          <div className="flex justify-center py-4">
            <Spinner label="Checking Copilot access…" />
          </div>
        ) : (
          <>
            {auth?.message && <p className="text-center text-sm text-muted">{auth.message}</p>}

            {prompt ? (
              <div className="space-y-4 rounded-xl border border-border bg-surface-2 p-5 text-center">
                <p className="text-sm text-muted">Enter this code at GitHub to authorize Narrato:</p>
                <div className="select-all font-mono text-2xl font-bold tracking-widest">
                  {prompt.userCode}
                </div>
                <div className="flex flex-col gap-2">
                  <Button variant="primary" onClick={() => void client.system.openExternal(prompt.verificationUri)}>
                    Open GitHub to authorize
                  </Button>
                  <Button variant="ghost" onClick={() => void client.system.copyText(prompt.userCode)}>
                    Copy code
                  </Button>
                  <button className="text-xs text-muted underline" onClick={cancel}>
                    Cancel
                  </button>
                </div>
                <p className="text-xs text-muted">Waiting for authorization…</p>
              </div>
            ) : (
              <div className="space-y-3">
                <Button
                  variant="primary"
                  className="w-full"
                  onClick={() => signIn.mutate()}
                  disabled={signIn.isPending}
                >
                  {signIn.isPending ? 'Starting sign-in…' : 'Sign in with GitHub Copilot'}
                </Button>
                <button
                  className="w-full text-center text-xs text-muted underline"
                  onClick={() => setBypassed(true)}
                >
                  Continue without signing in
                </button>
              </div>
            )}

            {signIn.isError && <ErrorNotice message={errorMessage(signIn.error)} />}
          </>
        )}
      </div>
    </div>
  )
}
