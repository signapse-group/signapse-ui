"use client"

import * as React from "react"
import {
  BriefcaseBusinessIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronsUpDownIcon,
  ListPlusIcon,
  PencilIcon,
  PlusIcon,
  TrashIcon,
  XIcon,
} from "lucide-react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import {
  createWorkspace,
  reconcileWorkspaceCreation,
  setCurrentWorkspace,
  updateWorkspace,
} from "@/app/api/workspaces/action"
import { useLocalization } from "@/app/lib/i18n/provider"
import { withLocalePath } from "@/app/lib/i18n/routing"
import {
  CURRENT_WORKSPACE_CHANGED_EVENT,
  WORKSPACE_CHANGE_REQUESTED_EVENT,
  type WorkspaceChangeRequest,
} from "@/app/lib/workspaces/events"
import type { WorkspaceContext } from "@/app/lib/workspaces/active"
import type { WorkspaceResponse } from "@/app/lib/workspaces/definitions"
import { Button } from "@/components/ui/button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { DropdownMenuContentInOverlay as DropdownMenuContent } from "@/components/ui/dropdown-menu-content-in-overlay"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { useIsMobile } from "@/hooks/use-mobile"
import { cn } from "@/lib/utils"

import { WorkspaceCreationForm } from "./workspace-creation-form"
import { WorkspaceWatchlistEditor } from "./workspace-watchlist-editor"

const WORKSPACE_SWITCHER_TRIGGER_ID = "workspace-switcher-trigger"

interface WorkspaceSwitcherProps {
  workspaceContext: WorkspaceContext
  canReadWorkspace: boolean
  canCreateWorkspace: boolean
  canRenameWorkspace: boolean
  canReadAsset: boolean
  canReadWatchlist: boolean
  canCreateWatchlist: boolean
  canDeleteWatchlist: boolean
  className?: string
}

export function WorkspaceSwitcher({
  workspaceContext,
  canReadWorkspace,
  canCreateWorkspace,
  canRenameWorkspace,
  canReadAsset,
  canReadWatchlist,
  canCreateWatchlist,
  canDeleteWatchlist,
  className,
}: WorkspaceSwitcherProps) {
  const router = useRouter()
  const isMobile = useIsMobile()
  const { dictionary, formatMessage, locale } = useLocalization()
  const [isPending, startTransition] = React.useTransition()
  const [isMenuOpen, setIsMenuOpen] = React.useState(false)
  const [isCreateOpen, setIsCreateOpen] = React.useState(false)
  const [isCreateDirty, setIsCreateDirty] = React.useState(false)
  const [isCreateLocked, setIsCreateLocked] = React.useState(false)
  const workspaceTriggerRef = React.useRef<HTMLButtonElement>(null)
  const createStepHeadingRef = React.useRef<HTMLHeadingElement>(null)
  const [isDiscardConfirmationOpen, setIsDiscardConfirmationOpen] =
    React.useState(false)
  const [createFormKey, setCreateFormKey] = React.useState(0)
  const [isRenameOpen, setIsRenameOpen] = React.useState(false)
  const [renameTarget, setRenameTarget] =
    React.useState<WorkspaceResponse | null>(null)
  const [isWatchlistOpen, setIsWatchlistOpen] = React.useState(false)
  const [renameName, setRenameName] = React.useState("")
  const [switchError, setSwitchError] = React.useState<string | null>(null)
  const currentWorkspace = workspaceContext.currentWorkspace
  const workspaces = workspaceContext.workspaces
  const canSwitchCurrentWorkspace =
    canReadWorkspace &&
    (workspaceContext.status === "ready" ||
      workspaceContext.status === "selection-required")
  const canShowWorkspaceActions =
    workspaceContext.status !== "error" && workspaceContext.status !== "denied"
  const canOpenCreateWorkspace =
    canShowWorkspaceActions &&
    canCreateWorkspace &&
    canCreateWatchlist &&
    workspaceContext.status === "ready" &&
    !!currentWorkspace

  const canOpenWatchlist =
    canShowWorkspaceActions && !!currentWorkspace && canReadWatchlist

  function closeCreateDraft() {
    setIsCreateOpen(false)
    setIsCreateDirty(false)
    setIsCreateLocked(false)
    setIsDiscardConfirmationOpen(false)
    setCreateFormKey((key) => key + 1)
  }

  function handleCreateOpenChange(open: boolean) {
    if (open) {
      setIsMenuOpen(false)
      setIsCreateDirty(false)
      setIsCreateLocked(false)
      window.setTimeout(() => setIsCreateOpen(true), 0)
      return
    }

    if (isCreateLocked) return
    if (isCreateDirty) {
      setIsDiscardConfirmationOpen(true)
      return
    }

    closeCreateDraft()
  }

  function handleCreateSuccess(workspace: WorkspaceResponse) {
    toast.success(dictionary.workspace.created)
    closeCreateDraft()
    if (workspace.currentWorkspace) {
      window.dispatchEvent(
        new CustomEvent(CURRENT_WORKSPACE_CHANGED_EVENT, {
          detail: { workspaceId: workspace.id },
        })
      )
    }
    router.replace(withLocalePath("/", locale))
    router.refresh()
  }

  const handleCreateLockChange = React.useCallback((locked: boolean) => {
    setIsCreateLocked(locked)
  }, [])

  async function handleSwitchWorkspace(workspace: WorkspaceResponse) {
    if (!canSwitchCurrentWorkspace || workspace.id === currentWorkspace?.id) {
      return
    }

    setSwitchError(null)
    let switchStarted = false
    const proceed = () => {
      if (switchStarted) return
      switchStarted = true

      startTransition(async () => {
        const result = await setCurrentWorkspace(workspace.id)

        if (!result.success) {
          setSwitchError(result.error || dictionary.workspace.switchError)
          return
        }

        window.dispatchEvent(
          new CustomEvent(CURRENT_WORKSPACE_CHANGED_EVENT, {
            detail: { workspaceId: workspace.id },
          })
        )
        toast.success(
          formatMessage(dictionary.workspace.switched, {
            name: result.data.name,
          })
        )
        setIsMenuOpen(false)
        router.refresh()
      })
    }
    const request = new CustomEvent<WorkspaceChangeRequest>(
      WORKSPACE_CHANGE_REQUESTED_EVENT,
      { cancelable: true, detail: { workspaceId: workspace.id, proceed } }
    )

    window.dispatchEvent(request)

    if (!request.defaultPrevented) {
      proceed()
    }
  }

  function openRenameDialog(workspace: WorkspaceResponse) {
    setRenameTarget(workspace)
    setRenameName(workspace.name)
    setIsMenuOpen(false)
    setIsRenameOpen(true)
  }

  async function handleRenameWorkspace() {
    if (!canRenameWorkspace || !renameTarget) {
      return
    }

    const name = renameName.trim()

    if (!name) {
      toast.error(dictionary.workspace.nameRequired)
      return
    }

    startTransition(async () => {
      try {
        const result = await updateWorkspace(renameTarget.id, {
          name,
        })

        if (!result.success) {
          toast.error(result.error)
          return
        }

        toast.success(dictionary.workspace.updated)
        setIsRenameOpen(false)
        setRenameTarget(null)
        router.refresh()
      } catch {
        toast.error(dictionary.workspace.updateError)
      }
    })
  }

  const workspaceTriggerLabel =
    currentWorkspace?.name ??
    (workspaceContext.status === "error"
      ? dictionary.workspaceOverview.workspaceLoadError
      : dictionary.workspace.noneSelected)

  if (workspaceContext.status === "denied") return null

  return (
    <>
      <DropdownMenu
        open={isMenuOpen}
        onOpenChange={(open) => {
          setIsMenuOpen(open)
          if (!open) setSwitchError(null)
        }}
      >
        <DropdownMenuTrigger
          render={
            <Button
              ref={workspaceTriggerRef}
              type="button"
              variant="outline"
              className={cn(
                "max-w-full justify-between gap-2 px-3 md:min-w-56",
                className
              )}
            />
          }
          id={WORKSPACE_SWITCHER_TRIGGER_ID}
        >
          <span className="flex min-w-0 items-center gap-2">
            <span className="hidden size-6 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground md:flex">
              <BriefcaseBusinessIcon className="size-4" />
            </span>
            <span className="min-w-0 truncate text-sm font-medium md:max-w-52">
              {workspaceTriggerLabel}
            </span>
          </span>
          {isPending ? (
            <Spinner className="size-4" />
          ) : (
            <>
              <ChevronDownIcon className="size-4 text-muted-foreground md:hidden" />
              <ChevronsUpDownIcon className="hidden size-4 text-muted-foreground md:block" />
            </>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent
          className="w-72 max-w-[calc(100vw-1rem)]"
          align="start"
          sideOffset={isMobile ? 4 : 8}
          aria-labelledby={WORKSPACE_SWITCHER_TRIGGER_ID}
        >
          <DropdownMenuGroup>
            <DropdownMenuLabel>
              {dictionary.workspace.switcherLabel}
            </DropdownMenuLabel>
            {workspaceContext.status === "error" ? (
              <DropdownMenuItem disabled className="p-2 text-muted-foreground">
                {dictionary.workspaceOverview.workspaceLoadError}
              </DropdownMenuItem>
            ) : workspaces.length > 0 ? (
              workspaces.map((workspace) => {
                const isSelected = currentWorkspace?.id === workspace.id

                return (
                  <div
                    key={workspace.id}
                    role="group"
                    aria-label={workspace.name}
                    className="flex min-w-0 items-center gap-1"
                  >
                    <DropdownMenuItem
                      disabled={
                        isPending || !canSwitchCurrentWorkspace || isSelected
                      }
                      onClick={() => void handleSwitchWorkspace(workspace)}
                      closeOnClick={false}
                      className={cn(
                        "min-w-0 flex-1 gap-2 p-2",
                        isSelected && "bg-accent data-disabled:opacity-100"
                      )}
                    >
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-md border bg-muted/40">
                        <BriefcaseBusinessIcon className="size-4 text-muted-foreground" />
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col">
                        <span className="font-medium break-words whitespace-normal max-md:text-[13px] max-md:leading-5 md:truncate">
                          {workspace.name}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                          {isSelected
                            ? dictionary.workspace.active
                            : dictionary.workspace.switchable}
                        </span>
                      </div>
                      {isSelected ? (
                        <CheckIcon className="size-4 text-primary" />
                      ) : null}
                    </DropdownMenuItem>
                    {canShowWorkspaceActions && canRenameWorkspace ? (
                      <DropdownMenuItem
                        aria-label={formatMessage(
                          dictionary.workspace.renameNamed,
                          { name: workspace.name }
                        )}
                        disabled={isPending}
                        onClick={() => openRenameDialog(workspace)}
                        className="size-9 shrink-0 justify-center p-0"
                      >
                        <PencilIcon className="size-4" />
                      </DropdownMenuItem>
                    ) : null}
                  </div>
                )
              })
            ) : (
              <DropdownMenuItem disabled className="p-2 text-muted-foreground">
                {dictionary.workspace.empty}
              </DropdownMenuItem>
            )}
            {switchError ? (
              <DropdownMenuItem
                disabled
                aria-live="assertive"
                aria-atomic="true"
                className="break-words whitespace-normal text-destructive data-disabled:opacity-100"
              >
                {switchError}
              </DropdownMenuItem>
            ) : null}
            {workspaceContext.status === "error" ? (
              <DropdownMenuItem
                disabled={isPending}
                onClick={() => router.refresh()}
              >
                {dictionary.common.retry}
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuGroup>

          <DropdownMenuSeparator
            className={
              !canShowWorkspaceActions ||
              (!canOpenCreateWorkspace &&
                !(canRenameWorkspace && workspaces.length > 0) &&
                !canOpenWatchlist)
                ? "hidden"
                : ""
            }
          />

          <DropdownMenuGroup>
            <DropdownMenuItem
              className={canOpenCreateWorkspace ? "gap-2 p-2" : "hidden"}
              onClick={() => {
                handleCreateOpenChange(true)
              }}
            >
              <PlusIcon className="size-4" />
              {dictionary.workspace.createAction}
            </DropdownMenuItem>
            <DropdownMenuItem
              className={canOpenWatchlist ? "gap-2 p-2" : "hidden"}
              disabled={!canOpenWatchlist}
              onClick={() => {
                setIsMenuOpen(false)
                setIsWatchlistOpen(true)
              }}
            >
              <ListPlusIcon className="size-4" />
              {dictionary.workspace.manageWatchlist}
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={isCreateOpen} onOpenChange={handleCreateOpenChange}>
        <DialogContent
          showCloseButton={false}
          initialFocus={createStepHeadingRef}
          finalFocus={workspaceTriggerRef}
          className="max-w-[calc(100%-2rem)] gap-0 overflow-hidden p-0 sm:max-w-3xl"
        >
          <DialogHeader className="sr-only">
            <DialogTitle>{dictionary.workspace.createTitle}</DialogTitle>
            <DialogDescription>
              {dictionary.workspace.createDescription}
            </DialogDescription>
          </DialogHeader>
          <DialogClose
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={dictionary.common.close}
                disabled={isCreateLocked}
                className="absolute top-2 right-2 z-10"
              />
            }
          >
            <XIcon aria-hidden="true" />
          </DialogClose>
          <WorkspaceCreationForm
            key={createFormKey}
            insideDialog
            canReadAssets={canReadAsset}
            createWorkspace={createWorkspace}
            reconcileWorkspaceCreation={reconcileWorkspaceCreation}
            onCreated={handleCreateSuccess}
            onCancel={() => handleCreateOpenChange(false)}
            onDraftChange={setIsCreateDirty}
            onLockChange={handleCreateLockChange}
            stepHeadingRef={createStepHeadingRef}
          />
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={isDiscardConfirmationOpen}
        onOpenChange={setIsDiscardConfirmationOpen}
      >
        <AlertDialogContent
          size="sm"
          className="data-[size=sm]:max-w-[calc(100%-2rem)] sm:data-[size=sm]:max-w-sm"
        >
          <AlertDialogHeader>
            <AlertDialogMedia>
              <TrashIcon className="text-destructive" aria-hidden="true" />
            </AlertDialogMedia>
            <AlertDialogTitle>
              {dictionary.workspace.onboarding.discardTitle}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {dictionary.workspace.onboarding.discardDescription}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              {dictionary.workspace.onboarding.keepEditing}
            </AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={closeCreateDraft}>
              {dictionary.workspace.onboarding.discardChanges}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <WorkspaceFormDialog
        open={canShowWorkspaceActions && canRenameWorkspace && isRenameOpen}
        title={dictionary.workspace.renameTitle}
        description={formatMessage(dictionary.workspace.renameDescription, {
          name: renameTarget?.name ?? "",
        })}
        name={renameName}
        submitLabel={dictionary.workspace.saveChanges}
        isPending={isPending}
        finalFocus={workspaceTriggerRef}
        onNameChange={setRenameName}
        onOpenChange={setIsRenameOpen}
        onSubmit={handleRenameWorkspace}
      />

      <WorkspaceWatchlistEditor
        open={canShowWorkspaceActions && isWatchlistOpen}
        onOpenChange={setIsWatchlistOpen}
        workspace={currentWorkspace}
        canReadAsset={canReadAsset}
        canReadWatchlist={canReadWatchlist}
        canCreateWatchlist={canCreateWatchlist}
        canDeleteWatchlist={canDeleteWatchlist}
      />
    </>
  )
}

function WorkspaceFormDialog({
  open,
  title,
  description,
  name,
  submitLabel,
  isPending,
  finalFocus,
  onNameChange,
  onOpenChange,
  onSubmit,
}: {
  open: boolean
  title: string
  description: string
  name: string
  submitLabel: string
  isPending: boolean
  finalFocus: React.RefObject<HTMLButtonElement | null>
  onNameChange: (value: string) => void
  onOpenChange: (open: boolean) => void
  onSubmit: () => void
}) {
  const { dictionary } = useLocalization()
  const nameInputRef = React.useRef<HTMLInputElement>(null)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        initialFocus={nameInputRef}
        finalFocus={finalFocus}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <DialogClose
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={dictionary.common.close}
              disabled={isPending}
              className="absolute top-2 right-2"
            />
          }
        >
          <XIcon aria-hidden="true" />
        </DialogClose>

        <div className="flex flex-col gap-4">
          <label className="flex flex-col gap-2 text-sm font-medium">
            {dictionary.workspace.nameLabel}
            <Input
              ref={nameInputRef}
              value={name}
              onChange={(event) => onNameChange(event.target.value)}
              placeholder={dictionary.workspace.namePlaceholder}
            />
          </label>
        </div>

        <DialogFooter>
          <DialogClose
            render={
              <Button type="button" variant="ghost" disabled={isPending} />
            }
          >
            {dictionary.common.cancel}
          </DialogClose>
          <Button type="button" disabled={isPending} onClick={onSubmit}>
            {isPending ? <Spinner data-icon="inline-start" /> : null}
            {submitLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
