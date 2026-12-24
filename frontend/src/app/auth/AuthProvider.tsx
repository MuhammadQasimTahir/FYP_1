import type { ReactNode } from 'react'

import { AuthContext, type AuthState } from './context'

const ANONYMOUS: AuthState = { status: 'anonymous', user: null }

/** Stub. See context.ts for what goes here when login is built. */
export function AuthProvider({ children }: { children: ReactNode }) {
  return <AuthContext value={ANONYMOUS}>{children}</AuthContext>
}
