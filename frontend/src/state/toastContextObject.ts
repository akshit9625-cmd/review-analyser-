import { createContext } from 'react'

export interface ToastValue {
  showToast: (message: string, variant?: 'error' | 'success') => void
}

export const ToastContext = createContext<ToastValue | null>(null)
