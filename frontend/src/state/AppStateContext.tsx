import { useCallback, useEffect, useReducer, type ReactNode } from 'react'
import { api } from '../api/client'
import type { Business } from '../types/api'
import { AppStateContext, type AppState } from './appStateContextObject'

type Action =
  | { type: 'fetch/start' }
  | { type: 'fetch/success'; businesses: Business[] }
  | { type: 'fetch/error'; error: string }
  | { type: 'business/select'; name: string | null }

const initialState: AppState = {
  businesses: [],
  businessesStatus: 'idle',
  businessesError: null,
  currentBusiness: null,
}

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'fetch/start':
      return { ...state, businessesStatus: 'loading', businessesError: null }
    case 'fetch/success':
      return { ...state, businessesStatus: 'success', businesses: action.businesses }
    case 'fetch/error':
      return { ...state, businessesStatus: 'error', businessesError: action.error }
    case 'business/select':
      return { ...state, currentBusiness: action.name }
    default:
      return state
  }
}

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState)

  const refreshBusinesses = useCallback(async () => {
    dispatch({ type: 'fetch/start' })
    try {
      const { businesses } = await api.listBusinesses()
      dispatch({ type: 'fetch/success', businesses })
    } catch (err) {
      dispatch({
        type: 'fetch/error',
        error: err instanceof Error ? err.message : 'Failed to load businesses.',
      })
    }
  }, [])

  useEffect(() => {
    refreshBusinesses()
  }, [refreshBusinesses])

  const selectBusiness = useCallback((name: string | null) => {
    dispatch({ type: 'business/select', name })
  }, [])

  const currentBusinessCount =
    state.businesses.find((b) => b.name === state.currentBusiness)?.count ?? null

  return (
    <AppStateContext.Provider
      value={{ state, refreshBusinesses, selectBusiness, currentBusinessCount }}
    >
      {children}
    </AppStateContext.Provider>
  )
}
