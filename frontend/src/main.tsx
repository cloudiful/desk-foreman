import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import '@cloudiful/ui/styles.css'
import '@cloudiful/ui/table.css'
import '@cloudiful/ui/filter.css'
import '@cloudiful/ui/controls.css'
import '@cloudiful/ui/menu.css'
import './style.css'

const container = document.getElementById('root')
if (!container) {
  throw new Error('Root container is missing')
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
