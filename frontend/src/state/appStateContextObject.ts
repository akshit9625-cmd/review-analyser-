import { createContext } from 'react'
import type { Business } from '../types/api'

export interface AppState {
  businesses: Business[]
  businessesStatus: 'idle' | 'loading' | 'error' | 'success'
  businessesError: string | null
  currentBusiness: string | null
}

export interface AppStateValue {
  state: AppState
  refreshBusinesses: () => Promise<void>
  selectBusiness: (name: string | null) => void
  currentBusinessCount: number | null
}

export const AppStateContext = createContext<AppStateValue | null>(null)
