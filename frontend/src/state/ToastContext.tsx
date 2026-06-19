import { useCallback, useRef, useState, type ReactNode } from 'react'
import { ToastContext } from './toastContextObject'

interface Toast {
  id: number
  message: string
  variant: 'error' | 'success'
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const nextId = useRef(0)

  const showToast = useCallback((message: string, variant: Toast['variant'] = 'error') => {
    const id = nextId.current++
    setToasts((prev) => [...prev, { id, message, variant }])
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 5000)
  }, [])

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        className="fixed bottom-6 right-6 z-[9999] flex flex-col gap-2"
        role="region"
        aria-label="Notifications"
        aria-live="polite"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role="alert"
            className={
              'glass-float animate-toast-in max-w-sm rounded-lg px-4 py-3 text-sm font-medium shadow-2xl ' +
              (t.variant === 'error' ? 'text-danger glow-danger' : 'text-success glow-success')
            }
          >
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
