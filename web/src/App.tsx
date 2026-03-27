import { Routes, Route } from 'react-router-dom'
import { AppShell } from './components/layout/app-shell'
import ResearchList from './pages/research-list'
import ResearchNew from './pages/research-new'
import ResearchDetail from './pages/research-detail'
import DeepDiveDetail from './pages/deep-dive-detail'
import ProductDesignDetail from './pages/product-design-detail'
import PrototypeDetail from './pages/prototype-detail'

function App() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<ResearchList />} />
        <Route path="/new" element={<ResearchNew />} />
        <Route path="/research/:id" element={<ResearchDetail />} />
        <Route path="/research/:id/deep-dive/:diveId" element={<DeepDiveDetail />} />
        <Route path="/research/:id/product-design/:designId" element={<ProductDesignDetail />} />
        <Route path="/research/:id/prototype/:protoId" element={<PrototypeDetail />} />
      </Routes>
    </AppShell>
  )
}

export default App
