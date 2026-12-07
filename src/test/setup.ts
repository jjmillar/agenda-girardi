import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(() => {
  if (typeof window === 'undefined') return // tests de base de datos y Meta corren en node
  cleanup()
  localStorage.clear()
  sessionStorage.clear()
})

// jsdom no implementa scrollIntoView (los pop-ups llevan el foco al primer error).
if (typeof window !== 'undefined' && !Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {}
