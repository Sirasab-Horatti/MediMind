/**
 * MediMind - authentication context.
 *
 * Holds the logged-in user and token, exposes login/register/logout
 * helpers, and keeps localStorage in sync so sessions survive reloads.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import {
  authAPI,
  clearSession,
  getErrorMessage,
  getStoredUser,
  getToken,
  storeSession,
} from '../services/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(getStoredUser())
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  // Refresh the session profile once on mount so role changes made after
  // login (or fields missing from an older stored session) are picked up.
  useEffect(() => {
    let active = true
    if (getToken()) {
      authAPI
        .me()
        .then((fresh) => {
          if (!active) return
          setUser((previous) => {
            const merged = { ...(previous || {}), ...fresh }
            if (getToken()) storeSession(getToken(), merged)
            return merged
          })
        })
        .catch(() => {
          /* token may be expired; guarded routes will redirect to login */
        })
    }
    return () => {
      active = false
    }
  }, [])

  const login = useCallback(async (email, password) => {
    setLoading(true)
    setError(null)
    try {
      const data = await authAPI.login({ email, password })
      storeSession(data.access_token, data.user)
      setUser(data.user)
      return data.user
    } catch (err) {
      const message = getErrorMessage(err)
      setError(message)
      throw new Error(message)
    } finally {
      setLoading(false)
    }
  }, [])

  const register = useCallback(async (name, email, password, extra) => {
    setLoading(true)
    setError(null)
    try {
      const data = await authAPI.register({ name, email, password, ...(extra || {}) })
      storeSession(data.access_token, data.user)
      setUser(data.user)
      return data.user
    } catch (err) {
      const message = getErrorMessage(err)
      setError(message)
      throw new Error(message)
    } finally {
      setLoading(false)
    }
  }, [])

  const logout = useCallback(async () => {
    // Best-effort server call; the local session is cleared regardless
    if (getToken()) {
      try {
        await authAPI.logout()
      } catch {
        /* token may already be expired - ignore */
      }
    }
    clearSession()
    setUser(null)
  }, [])

  // Allows pages that update the profile to refresh the shared user state
  const updateUser = useCallback((updatedUser) => {
    setUser((previous) => ({ ...(previous || {}), ...updatedUser }))
  }, [])

  const value = useMemo(
    () => ({
      user,
      role: user?.role || 'PATIENT',
      isAdmin: user?.role === 'ADMIN',
      isDoctor: user?.role === 'DOCTOR',
      isPatient: (user?.role || 'PATIENT') === 'PATIENT',
      token: getToken(),
      loading,
      error,
      login,
      register,
      logout,
      setError,
      setUser: updateUser,
    }),
    [user, loading, error, login, register, logout, updateUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside an AuthProvider')
  return context
}
