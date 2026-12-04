"use client"

import { SignOutButton } from "@clerk/nextjs"
import { AlertCircle, Clock3, WifiOff } from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useTransition, type ReactNode } from "react"

import type { DashboardEntryState } from "@/app/lib/permissions-server"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyHeader,
  EmptyMedia,
} from "@/components/ui/empty"

export type DashboardEntryCopy = {
  pending: { title: string; description: string }
  connectionError: { title: string; description: string }
  accessError: { title: string; description: string }
  inactive: { title: string; description: string }
  checking: string
  retry: string
  signOut: string
}

function focusDashboardHeading() {
  const pageHeading =
    document.querySelector<HTMLElement>("main h1") ??
    document.querySelector<HTMLElement>("h1")
  pageHeading?.focus()
}

type DashboardEntryBoundaryProps = {
  state: DashboardEntryState | "ready"
  signInHref: string
  copy: DashboardEntryCopy
  children?: ReactNode
}

export function DashboardEntryBoundary({
  state,
  signInHref,
  copy,
  children,
}: DashboardEntryBoundaryProps) {
  const router = useRouter()
  const [isRefreshing, startTransition] = useTransition()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const previousState = useRef(state)
  const hasMounted = useRef(false)
  const refreshStarted = useRef(false)

  useEffect(() => {
    if (!hasMounted.current) {
      hasMounted.current = true
      if (state === "ready") focusDashboardHeading()
      else headingRef.current?.focus()
    } else if (previousState.current !== state) {
      previousState.current = state
      if (state === "ready") {
        focusDashboardHeading()
      } else {
        headingRef.current?.focus()
      }
    }

    if (!isRefreshing) refreshStarted.current = false
  }, [isRefreshing, state])

  if (state === "ready") return children

  const isRetryable = state === "pending" || state === "connection-error"
  const copyForState =
    state === "pending"
      ? copy.pending
      : state === "connection-error"
        ? copy.connectionError
        : state === "inactive"
          ? copy.inactive
          : copy.accessError
  const Icon =
    state === "pending"
      ? Clock3
      : state === "connection-error"
        ? WifiOff
        : AlertCircle

  function retry() {
    if (refreshStarted.current) return
    refreshStarted.current = true
    startTransition(() => router.refresh())
  }

  return (
    <main
      className="flex min-h-svh w-full items-center justify-center p-4 sm:p-6"
      aria-labelledby="dashboard-entry-title"
    >
      <Empty className="max-w-3xl">
        <EmptyHeader>
          <EmptyMedia
            variant="icon"
            className={
              state === "pending"
                ? "bg-muted text-muted-foreground"
                : "bg-destructive/10 text-destructive"
            }
          >
            <Icon aria-hidden="true" />
          </EmptyMedia>
          <h1
            id="dashboard-entry-title"
            ref={headingRef}
            tabIndex={-1}
            className="text-lg font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
          >
            {copyForState.title}
          </h1>
          <p
            role={state === "pending" ? "status" : "alert"}
            aria-live={state === "pending" ? "polite" : "assertive"}
            aria-atomic="true"
          >
            {isRefreshing && isRetryable
              ? copy.checking
              : copyForState.description}
          </p>
        </EmptyHeader>
        <EmptyContent className="sm:flex-row sm:justify-center">
          {isRetryable ? (
            <Button
              type="button"
              variant="outline"
              aria-disabled={isRefreshing}
              className="min-h-11 w-full sm:w-auto"
              onClick={retry}
            >
              {copy.retry}
            </Button>
          ) : null}
          <SignOutButton redirectUrl={signInHref}>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 w-full sm:w-auto"
            >
              {copy.signOut}
            </Button>
          </SignOutButton>
        </EmptyContent>
      </Empty>
    </main>
  )
}
