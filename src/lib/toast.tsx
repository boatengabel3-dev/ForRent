import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'

type T = { id: number; msg: string; tone: 'ok' | 'bad' | '' }
const Ctx = createContext<(msg: string, tone?: T['tone']) => void>(() => {})
export const useToast = () => useContext(Ctx)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<T[]>([])
  const push = useCallback((msg: string, tone: T['tone'] = '') => {
    const id = Date.now() + Math.random()
    setItems((s) => [...s, { id, msg, tone }])
    setTimeout(() => setItems((s) => s.filter((t) => t.id !== id)), 4500)
  }, [])
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">{items.map((t) => <div key={t.id} className={`toast ${t.tone}`}>{t.msg}</div>)}</div>
    </Ctx.Provider>
  )
}
