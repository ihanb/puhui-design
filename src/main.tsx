import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { bootstrapStorage } from './domain/storage'
import './styles.css'

// 先把 IndexedDB 里的方案预读到内存，再挂载界面，避免首屏闪一下空方案
bootstrapStorage().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
