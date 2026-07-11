import { Routes, Route } from 'react-router-dom'
import { Layout } from './components/Layout'
import { AuthGate } from './components/AuthGate'
import { DashboardPage } from './pages/DashboardPage'
import { FeedPage } from './pages/FeedPage'
import { StudioPage } from './pages/StudioPage'
import { PostsPage } from './pages/PostsPage'
import { FeedsPage } from './pages/FeedsPage'
import { SettingsPage } from './pages/SettingsPage'

export function App(): JSX.Element {
  return (
    <AuthGate>
      <Layout>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/studio" element={<StudioPage />} />
          <Route path="/posts" element={<PostsPage />} />
          <Route path="/feeds" element={<FeedsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/feed" element={<FeedPage />} />
        </Routes>
      </Layout>
    </AuthGate>
  )
}
