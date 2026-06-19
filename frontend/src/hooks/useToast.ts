import { useContext } from 'react'
import { ToastContext, type ToastValue } from '../state/toastContextObject'

export function useToast(): ToastValue {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used within ToastProvider')
  return ctx
}
