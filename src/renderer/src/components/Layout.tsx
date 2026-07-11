import { useEffect } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  FileText,
  LayoutDashboard,
  PencilRuler,
  Rss,
  Settings,
  ShieldAlert,
  ShieldCheck
} from 'lucide-react'
import { client } from '../lib/client'
import { Badge, cx } from './ui'
import type { AuthState } from '@shared/domain/auth'
import type { LucideIcon } from 'lucide-react'

const NAV: Array<{ to: string; label: string; end: boolean; icon: LucideIcon }> = [
  { to: '/', label: 'Dashboard', end: true, icon: LayoutDashboard },
  { to: '/studio', label: 'Studio', end: false, icon: PencilRuler },
  { to: '/posts', label: 'Posts', end: false, icon: FileText },
  { to: '/feeds', label: 'Feeds', end: false, icon: Rss },
  { to: '/settings', label: 'Settings', end: false, icon: Settings }
]

const AUTH_TONE: Record<AuthState, { tone: 'success' | 'warning' | 'danger' | 'neutral'; label: string }> = {
  checking: { tone: 'neutral', label: 'Checking…' },
  ready: { tone: 'success', label: 'Copilot ready' },
  gh_cli_missing: { tone: 'warning', label: 'gh CLI missing' },
  gh_not_authenticated: { tone: 'warning', label: 'Not signed in' },
  signin_required: { tone: 'warning', label: 'Sign-in required' },
  entitlement_missing: { tone: 'danger', label: 'No Copilot entitlement' },
  org_policy_denied: { tone: 'danger', label: 'Blocked by org policy' },
  no_model: { tone: 'warning', label: 'No model available' },
  error: { tone: 'danger', label: 'Auth error' }
}

export function Layout({ children }: { children: React.ReactNode }): JSX.Element {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const authQuery = useQuery({ queryKey: ['auth'], queryFn: client.auth.status })

  // Live-update auth badge and refresh feed data when the main process signals.
  useEffect(() => {
    const offAuth = client.events.onAuthStatusChanged((status) => {
      // Apply the pushed status directly instead of invalidating, which would
      // refetch and re-trigger the event — a needless round-trip loop.
      queryClient.setQueryData(['auth'], status)
    })
    const offFeeds = client.events.onFeedsChanged(() => {
      void queryClient.invalidateQueries({ queryKey: ['feeds'] })
      void queryClient.invalidateQueries({ queryKey: ['articles'] })
    })
    return () => {
      offAuth()
      offFeeds()
    }
  }, [queryClient])

  const auth = authQuery.data
  const authView = auth ? AUTH_TONE[auth.state] : AUTH_TONE.checking
  const AuthIcon = auth?.state === 'ready' ? ShieldCheck : ShieldAlert

  return (
    <div className="flex h-full">
      <aside className="flex w-56 flex-shrink-0 flex-col border-r border-border bg-surface">
        <div className="px-5 py-5">
          <div className="flex items-center gap-2">
            <svg
              className="h-7 w-7 flex-none"
              viewBox="0 0 512 512"
              role="img"
              aria-label="Narrato"
            >
              <rect width="512" height="512" rx="92" fill="#0A66C2" />
              <g fill="#FFFFFF">
                <rect x="106" y="132" width="58" height="248" rx="14" />
                <rect x="272" y="132" width="58" height="248" rx="14" />
                <path d="M106 132h58L330 380h-58z" />
              </g>
              <path
                d="M356 158l78 98-78 98"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="54"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <div>
              <h1 className="text-lg font-bold tracking-tight">Narrato</h1>
              <p className="text-xs text-muted">LinkedIn Post Generator</p>
            </div>
          </div>
        </div>
        <nav className="flex flex-1 flex-col gap-1 px-3">
          {NAV.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cx(
                    'flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition',
                    isActive ? 'bg-accent text-accent-fg' : 'text-fg hover:bg-surface-2'
                  )
                }
              >
                <Icon className="h-4 w-4" aria-hidden />
                {item.label}
              </NavLink>
            )
          })}
        </nav>
        <button
          className="m-3 flex items-center justify-between rounded-lg border border-border px-3 py-2 text-left text-xs hover:bg-surface-2"
          onClick={() => navigate('/settings')}
          title={auth?.message ?? undefined}
        >
          <span className="flex items-center gap-2 text-muted">
            <AuthIcon className="h-4 w-4" aria-hidden />
            Copilot
          </span>
          <Badge tone={authView.tone}>{authView.label}</Badge>
        </button>
      </aside>
      <main className="flex-1 overflow-y-auto">{children}</main>
    </div>
  )
}

export function PageHeader({
  title,
  subtitle,
  actions
}: {
  title: string
  subtitle?: string
  actions?: React.ReactNode
}): JSX.Element {
  return (
    <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-bg/80 px-6 py-4 backdrop-blur">
      <div>
        <h2 className="text-xl font-semibold">{title}</h2>
        {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  )
}
