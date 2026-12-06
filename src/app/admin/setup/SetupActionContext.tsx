'use client'

import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from 'react'

export type SetupMobileAction = {
  label: string
  disabled: boolean
  onClick: () => void
}

type SetupActionContextValue = {
  enabled: boolean
  mobileAction: SetupMobileAction | null
  setMobileAction: (action: SetupMobileAction | null) => void
}

const SetupActionContext = createContext<SetupActionContextValue | null>(null)

export function SetupActionProvider({
  enabled,
  children,
}: {
  enabled: boolean
  children: ReactNode
}) {
  const [mobileAction, setMobileActionState] =
    useState<SetupMobileAction | null>(null)
  const setMobileAction = useCallback((action: SetupMobileAction | null) => {
    setMobileActionState(action)
  }, [])

  return (
    <SetupActionContext.Provider
      value={{ enabled, mobileAction, setMobileAction }}
    >
      {children}
    </SetupActionContext.Provider>
  )
}

export function useSetupMobileAction() {
  const value = useContext(SetupActionContext)
  if (!value) {
    throw new Error('SetupActionProvider is missing from the admin layout.')
  }
  return value
}
