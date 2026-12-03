"use client"

import { createContext, useCallback, useContext, useRef, useState } from "react"

import { getSignalEngineTarget } from "@/app/api/signal-engine/action"
import type { SignalEngineTarget } from "@/app/lib/signal-engine/definitions"
import type { SignalDraftSnapshot } from "./signal-engine-edit"
import type { TargetState } from "./signal-engine-target"

type WorkspaceSendState = {
  pending: boolean
  target: SignalEngineTarget | null
  targetState: TargetState
  feedback: string | null
  success: string | null
}

const initialState: WorkspaceSendState = {
  pending: false,
  target: null,
  targetState: "loading",
  feedback: null,
  success: null,
}

type SendContext = {
  states: Record<number, WorkspaceSendState>
  drafts: Record<string, SignalDraftSnapshot>
  begin: (workspaceId: number) => boolean
  finish: (workspaceId: number) => void
  loadTarget: (workspaceId: number) => void
  setTarget: (workspaceId: number, target: SignalEngineTarget) => void
  setFeedback: (workspaceId: number, feedback: string | null) => void
  setSuccess: (workspaceId: number, success: string) => void
  setDraft: (key: string, draft: SignalDraftSnapshot | null) => void
}

const SignalEngineSendContext = createContext<SendContext | null>(null)

export function SignalEngineSendProvider({
  children,
}: React.PropsWithChildren) {
  const parent = useContext(SignalEngineSendContext)
  return parent ? children : <SendStateProvider>{children}</SendStateProvider>
}

function SendStateProvider({ children }: React.PropsWithChildren) {
  const sending = useRef(new Set<number>())
  const targetVersions = useRef<Record<number, number>>({})
  const [states, setStates] = useState<Record<number, WorkspaceSendState>>({})
  const [drafts, setDrafts] = useState<Record<string, SignalDraftSnapshot>>({})

  const update = useCallback(
    (workspaceId: number, changes: Partial<WorkspaceSendState>) => {
      setStates((previous) => ({
        ...previous,
        [workspaceId]: {
          ...initialState,
          ...previous[workspaceId],
          ...changes,
        },
      }))
    },
    []
  )
  const begin = useCallback(
    (workspaceId: number) => {
      if (sending.current.has(workspaceId)) return false
      sending.current.add(workspaceId)
      update(workspaceId, { pending: true, feedback: null, success: null })
      return true
    },
    [update]
  )
  const finish = useCallback(
    (workspaceId: number) => {
      sending.current.delete(workspaceId)
      update(workspaceId, { pending: false })
    },
    [update]
  )
  const loadTarget = useCallback(
    (workspaceId: number) => {
      const version = (targetVersions.current[workspaceId] ?? 0) + 1
      targetVersions.current[workspaceId] = version
      update(workspaceId, { targetState: "loading" })
      void getSignalEngineTarget(workspaceId).then(
        (target) => {
          if (targetVersions.current[workspaceId] === version)
            update(workspaceId, { target, targetState: "ready" })
        },
        () => {
          if (targetVersions.current[workspaceId] === version)
            update(workspaceId, { targetState: "error" })
        }
      )
    },
    [update]
  )
  const setTarget = useCallback(
    (workspaceId: number, target: SignalEngineTarget) => {
      targetVersions.current[workspaceId] =
        (targetVersions.current[workspaceId] ?? 0) + 1
      update(workspaceId, { target, targetState: "ready" })
    },
    [update]
  )
  const setFeedback = useCallback(
    (workspaceId: number, feedback: string | null) => {
      update(workspaceId, { feedback })
    },
    [update]
  )
  const setSuccess = useCallback(
    (workspaceId: number, success: string) => {
      update(workspaceId, { success })
    },
    [update]
  )
  const setDraft = useCallback(
    (key: string, draft: SignalDraftSnapshot | null) => {
      setDrafts((previous) => {
        const next = { ...previous }
        if (draft) next[key] = draft
        else delete next[key]
        return next
      })
    },
    []
  )

  return (
    <SignalEngineSendContext.Provider
      value={{
        states,
        drafts,
        begin,
        finish,
        loadTarget,
        setTarget,
        setFeedback,
        setSuccess,
        setDraft,
      }}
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

export function SignalEngineSendStatus({
  workspaceId,
}: {
  workspaceId?: number | null
}) {
  const { states } = useSignalEngineSend()
  const state = workspaceId ? states[workspaceId] : null
  const message = state?.feedback ?? state?.success
  return message ? (
    <p
      role={state?.feedback ? "alert" : "status"}
      className="border-b bg-card px-3 py-2 text-sm"
    >
      {message}
      {state?.feedback &&
      state.targetState === "ready" &&
      state.target?.destination
        ? ` · Telegram · ${state.target.destination.name}`
        : null}
    </p>
  ) : null
}

export function signalEngineSendState(
  states: Record<number, WorkspaceSendState>,
  workspaceId?: number | null
) {
  return workspaceId
    ? (states[workspaceId] ?? initialState)
    : { ...initialState, targetState: "ready" as const }
}
