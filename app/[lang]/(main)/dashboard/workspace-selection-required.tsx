"use client"

import * as React from "react"
import { BriefcaseBusinessIcon, ChevronRightIcon } from "lucide-react"
import { useRouter } from "next/navigation"

import { setCurrentWorkspace } from "@/app/api/workspaces/action"
import { useLocalization } from "@/app/lib/i18n/provider"
import { CURRENT_WORKSPACE_CHANGED_EVENT } from "@/app/lib/workspaces/events"
import type { WorkspaceResponse } from "@/app/lib/workspaces/definitions"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"

interface WorkspaceSelectionRequiredProps {
  workspaces: WorkspaceResponse[]
}

export function WorkspaceSelectionRequired({
  workspaces,
}: WorkspaceSelectionRequiredProps) {
  const router = useRouter()
  const { dictionary } = useLocalization()
  const [isPending, startTransition] = React.useTransition()
  const [pendingWorkspaceId, setPendingWorkspaceId] = React.useState<
    number | null
  >(null)
  const [error, setError] = React.useState<string | null>(null)

  function selectWorkspace(workspace: WorkspaceResponse) {
    setError(null)
    setPendingWorkspaceId(workspace.id)

    startTransition(async () => {
      try {
        const result = await setCurrentWorkspace(workspace.id)
        if (!result.success) {
          setPendingWorkspaceId(null)
          setError(result.error || dictionary.workspace.switchError)
          return
        }

        window.dispatchEvent(
          new CustomEvent(CURRENT_WORKSPACE_CHANGED_EVENT, {
            detail: { workspaceId: result.data.id },
          })
        )
        router.refresh()
      } catch {
        setPendingWorkspaceId(null)
        setError(dictionary.workspace.switchError)
      }
    })
  }

  return (
    <Card size="sm" className="mx-auto w-full max-w-md">
      <CardHeader>
        <CardTitle>
          <h2 className="text-xl font-semibold tracking-tight">
            {dictionary.workspaceOverview.selectionRequiredTitle}
          </h2>
        </CardTitle>
        <CardDescription>
          {dictionary.workspaceOverview.selectionRequiredDescription}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {workspaces.map((workspace) => (
          <Button
            key={workspace.id}
            type="button"
            variant="outline"
            className="min-h-11 w-full justify-between gap-3 px-3 text-left"
            disabled={isPending}
            aria-busy={isPending && pendingWorkspaceId === workspace.id}
            onClick={() => selectWorkspace(workspace)}
          >
            <span className="flex min-w-0 items-start gap-3">
              <BriefcaseBusinessIcon
                data-icon="inline-start"
                className="mt-0.5 shrink-0"
              />
              <span className="min-w-0 break-words whitespace-normal">
                {workspace.name}
              </span>
            </span>
            {isPending && pendingWorkspaceId === workspace.id ? (
              <Spinner data-icon="inline-end" aria-hidden="true" />
            ) : (
              <ChevronRightIcon
                data-icon="inline-end"
                className="shrink-0 text-muted-foreground"
              />
            )}
          </Button>
        ))}
        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
      </CardContent>
    </Card>
  )
}
