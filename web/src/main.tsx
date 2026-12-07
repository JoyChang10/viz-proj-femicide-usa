import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './shared/palette.css'
import './shared/styles.css'
import './shared/popovers.css'
import { DataTooltips } from './shared/components/FloatingTooltip'
import App from './App'

createRoot(document.getElementById('root')!).render(<StrictMode><App /><DataTooltips /></StrictMode>)
