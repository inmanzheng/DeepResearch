import { Routes, Route } from 'react-router-dom'
import { AppShell } from './components/layout/app-shell'
import FeedPage from './pages/feed'
import FeedDeepDivePage from './pages/feed-deep-dive'

function App() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<FeedPage />} />
        <Route path="/feed/deep-dive/:id" element={<FeedDeepDivePage />} />
      </Routes>
    </AppShell>
  )
}

export default App
