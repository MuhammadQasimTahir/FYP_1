import { createContext, use } from 'react'

/**
 * Placeholder for login and the six roles (NFR-09). There is no auth on the backend
 * yet, so everyone is anonymous. When login lands, fill in AuthProvider and register
 * a request interceptor (see lib/api/client.ts) that adds the token to each request.
 */
export interface AuthState {
  status: 'anonymous'
  user: null
}

export const AuthContext = createContext<AuthState>({ status: 'anonymous', user: null })

export function useAuth(): AuthState {
  return use(AuthContext)
}
