"use client"

import { createContext, useContext, useRef, useState } from "react"

type SendState = {
  pending: boolean
  success: string | null
  begin: () => boolean
  finish: () => void
  setSuccess: (message: string) => void
}

const SignalEngineSendContext = createContext<SendState | null>(null)

export function SignalEngineSendProvider({
  children,
}: React.PropsWithChildren) {
  const sending = useRef(false)
  const [pending, setPending] = useState(false)
  const [success, setSuccess] = useState<string | null>(null)

  function begin() {
    if (sending.current) return false
    sending.current = true
    setPending(true)
    setSuccess(null)
    return true
  }

  function finish() {
    sending.current = false
    setPending(false)
  }

  return (
    <SignalEngineSendContext.Provider
      value={{ pending, success, begin, finish, setSuccess }}
    >
      {children}
    </SignalEngineSendContext.Provider>
  )
}

export function useSignalEngineSend() {
  const context = useContext(SignalEngineSendContext)
  if (!context) throw new Error("SignalEngineSendProvider is required")
  return context
}

export function SignalEngineSendStatus() {
  const { success } = useSignalEngineSend()
  return success ? (
    <p role="status" className="border-b bg-card px-3 py-2 text-sm">
      {success}
    </p>
  ) : null
}
