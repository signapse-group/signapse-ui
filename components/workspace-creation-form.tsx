"use client"

import * as React from "react"
import { CheckIcon } from "lucide-react"

import type {
  WorkspaceCreationRequest,
  WorkspaceCreationResult,
  WorkspaceResponse,
} from "@/app/lib/workspaces/definitions"
import { useLocalization } from "@/app/lib/i18n/provider"
import type { AssetListResponse } from "@/app/lib/assets/definitions"
import { AssetSelectionGrid } from "@/components/asset-selection-grid"
import {
  AppFormShell,
  AppFormShellBody,
  AppFormShellFooter,
} from "@/components/app-form-shell"
import { useWatchlistLimit } from "@/components/use-watchlist-limit"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"

type WorkspaceCreationAction = (
  request: WorkspaceCreationRequest
) => Promise<WorkspaceCreationResult>

type WorkspaceCreationFormProps = {
  canReadAssets: boolean
  createWorkspace: WorkspaceCreationAction
  reconcileWorkspaceCreation: WorkspaceCreationAction
  onCreated: (workspace: WorkspaceResponse) => void
  insideDialog?: boolean
  onCancel?: () => void
  onDraftChange?: (dirty: boolean) => void
  onWorkspaceExists?: (message: string) => void
  onLockChange?: (locked: boolean) => void
  stepHeadingRef?: React.RefObject<HTMLHeadingElement | null>
}

type CreateState = "idle" | "creating" | "checking" | "uncertain"

export function WorkspaceCreationForm({
  canReadAssets,
  createWorkspace,
  reconcileWorkspaceCreation,
  onCreated,
  insideDialog = false,
  onCancel,
  onDraftChange,
  onWorkspaceExists,
  onLockChange,
  stepHeadingRef: providedStepHeadingRef,
}: WorkspaceCreationFormProps) {
  const { dictionary, formatMessage, formatNumber } = useLocalization()
  const t = dictionary.workspace.onboarding
  const [step, setStep] = React.useState<1 | 2>(1)
  const [hasVisitedAssets, setHasVisitedAssets] = React.useState(false)
  const [name, setName] = React.useState("")
  const [nameError, setNameError] = React.useState<string | null>(null)
  const [selectedAssets, setSelectedAssets] = React.useState<
    AssetListResponse[]
  >([])
  const [createError, setCreateError] = React.useState<string | null>(null)
  const [createState, setCreateState] = React.useState<CreateState>("idle")
  const nameInputRef = React.useRef<HTMLInputElement>(null)
  const internalStepHeadingRef = React.useRef<HTMLHeadingElement>(null)
  const stepHeadingRef = providedStepHeadingRef ?? internalStepHeadingRef
  const pendingRequestRef = React.useRef<WorkspaceCreationRequest | null>(null)
  const nameId = React.useId()
  const nameErrorId = `${nameId}-error`
  const watchlistLimit = useWatchlistLimit(true)
  const isBusy = createState === "creating" || createState === "checking"
  const isUncertain = createState === "uncertain"
  const isLocked = isBusy || isUncertain
  const canCreate =
    watchlistLimit.limit !== null &&
    selectedAssets.length > 0 &&
    selectedAssets.length <= watchlistLimit.limit &&
    !isLocked

  React.useEffect(() => {
    stepHeadingRef.current?.focus()
  }, [step, stepHeadingRef])

  React.useEffect(() => {
    onLockChange?.(isLocked)
  }, [isLocked, onLockChange])

  function goToAssetsStep() {
    if (!name.trim()) {
      setNameError(dictionary.workspace.nameRequired)
      nameInputRef.current?.focus()
      return
    }

    setNameError(null)
    setCreateError(null)
    setHasVisitedAssets(true)
    setStep(2)
  }

  function goToNameStep() {
    setCreateError(null)
    setStep(1)
  }

  function handleNameChange(value: string) {
    setName(value)
    onDraftChange?.(value.length > 0 || selectedAssets.length > 0)
    if (nameError && value.trim()) setNameError(null)
  }

  function handleAssetsChange(assets: AssetListResponse[]) {
    setSelectedAssets(assets)
    onDraftChange?.(name.length > 0 || assets.length > 0)
    setCreateError(null)
  }

  function applyCreateResult(result: WorkspaceCreationResult) {
    if (result.status === "created") {
      pendingRequestRef.current = null
      onDraftChange?.(false)
      onCreated(result.workspace)
      return
    }
    if (result.status === "workspace-exists") {
      if (onWorkspaceExists) {
        onWorkspaceExists(result.error)
        return
      }

      // The request may have committed; retry reconciliation with the same ID.
      setCreateState("uncertain")
      setCreateError(result.error)
      return
    }
    if (result.status === "uncertain") {
      setCreateState("uncertain")
      setCreateError(null)
      return
    }

    pendingRequestRef.current = null
    setCreateState("idle")
    setCreateError(result.error)
  }

  async function reconcile(request: WorkspaceCreationRequest) {
    setCreateState("checking")
    setCreateError(null)
    try {
      applyCreateResult(await reconcileWorkspaceCreation(request))
    } catch {
      setCreateState("uncertain")
      setCreateError(null)
    }
  }

  async function handleCreate() {
    if (!canCreate) return

    const request: WorkspaceCreationRequest = {
      name: name.trim(),
      assetIds: selectedAssets.map((asset) => asset.id),
      requestId: crypto.randomUUID(),
    }
    pendingRequestRef.current = request
    setCreateState("creating")
    setCreateError(null)

    try {
      const result = await createWorkspace(request)
      if (result.status === "uncertain") {
        await reconcile(request)
      } else {
        applyCreateResult(result)
      }
    } catch {
      await reconcile(request)
    }
  }

  async function handleReconcile() {
    const request = pendingRequestRef.current
    if (!request || isBusy) return
    await reconcile(request)
  }

  const progressLabel = formatMessage(t.stepProgress, {
    step: formatNumber(step),
  })
  const shellClassName = insideDialog
    ? step === 1
      ? "flex max-h-[calc(100svh-2rem)] flex-col overflow-hidden [&>header]:!p-0"
      : "flex max-h-[calc(100svh-2rem)] min-h-[min(42rem,calc(100svh-3rem))] flex-col overflow-hidden [&>header]:!p-0"
    : step === 1
      ? "flex max-h-[calc(100svh-5rem)] flex-col [&>header]:!p-0"
      : "flex max-h-[calc(100svh-5rem)] min-h-[min(32rem,calc(100svh-6rem))] flex-col [&>header]:!p-0"

  return (
    <AppFormShell
      title={<span className="sr-only">{t.pageTitle}</span>}
      width="lg"
      surface={insideDialog ? "plain" : "card"}
      aria-label={t.pageTitle}
      className={shellClassName}
    >
      <div className={cn("px-6", step === 2 ? "pt-3" : "pt-5")}>
        <div
          className={cn(
            "relative grid grid-cols-2",
            step === 2 ? "mb-2" : "mb-4"
          )}
          aria-label={progressLabel}
          role="group"
        >
          <Progress
            aria-hidden="true"
            value={step === 2 ? 100 : 0}
            className="pointer-events-none absolute inset-x-[calc(25%_+_1rem)] top-4 -translate-y-1/2 motion-reduce:[&_[data-slot=progress-indicator]]:transition-none"
          />
          <div className="flex flex-col items-center gap-2 px-2 text-center">
            <Button
              type="button"
              size="icon"
              aria-label={t.nameStepLabel}
              aria-current={step === 1 ? "step" : undefined}
              className="relative z-10 rounded-full font-semibold enabled:cursor-pointer disabled:opacity-100"
              disabled={step === 1 || isLocked}
              onClick={goToNameStep}
            >
              {step === 1 ? (
                "1"
              ) : (
                <CheckIcon aria-hidden="true" className="size-4" />
              )}
            </Button>
            <span
              aria-hidden="true"
              className="text-xs leading-4 text-muted-foreground"
            >
              {t.nameStepLabel}
            </span>
          </div>
          <div className="flex flex-col items-center gap-2 px-2 text-center">
            <Button
              type="button"
              size="icon"
              variant={step === 2 ? "default" : "ghost"}
              aria-label={t.assetsStepLabel}
              aria-current={step === 2 ? "step" : undefined}
              className={cn(
                "relative z-10 rounded-full font-semibold enabled:cursor-pointer disabled:opacity-100",
                step === 1 && "border-0 bg-muted dark:hover:bg-muted"
              )}
              disabled={step === 2}
              onClick={goToAssetsStep}
            >
              2
            </Button>
            <span
              aria-hidden="true"
              className="text-xs leading-4 text-muted-foreground"
            >
              {t.assetsStepLabel}
            </span>
          </div>
        </div>
        <h2
          ref={stepHeadingRef}
          tabIndex={-1}
          className="text-2xl font-semibold tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4"
        >
          {step === 1 ? t.nameStepTitle : t.assetsStepTitle}
        </h2>
        <p
          className={cn(
            "text-sm text-muted-foreground",
            step === 2 ? "mt-1 leading-5" : "mt-2 leading-6"
          )}
        >
          {step === 1 ? t.nameStepDescription : t.assetsStepDescription}
        </p>
        <p className="sr-only" aria-live="polite">
          {progressLabel}
        </p>
      </div>

      {step === 1 ? (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            goToAssetsStep()
          }}
          className="flex min-h-0 flex-1 flex-col"
        >
          <AppFormShellBody className="flex flex-1 flex-col gap-3 py-4">
            <label htmlFor={nameId} className="text-sm font-medium">
              {dictionary.workspace.nameLabel}
            </label>
            <Input
              ref={nameInputRef}
              id={nameId}
              name="workspaceName"
              autoComplete="organization"
              value={name}
              placeholder={dictionary.workspace.namePlaceholder}
              aria-required="true"
              aria-invalid={Boolean(nameError)}
              aria-describedby={nameError ? nameErrorId : undefined}
              onChange={(event) => handleNameChange(event.target.value)}
            />
            {nameError ? (
              <p
                id={nameErrorId}
                role="alert"
                className="text-sm text-destructive"
              >
                {nameError}
              </p>
            ) : null}
          </AppFormShellBody>
          <AppFormShellFooter
            className={cn(
              onCancel
                ? "flex-row items-center justify-between py-3"
                : "items-end py-3"
            )}
          >
            {onCancel ? (
              <Button
                type="button"
                variant="outline"
                disabled={isLocked}
                onClick={onCancel}
              >
                {dictionary.common.cancel}
              </Button>
            ) : null}
            <Button
              type="submit"
              className={cn(
                "max-sm:min-h-11 pointer-coarse:min-h-11",
                onCancel && "ml-auto"
              )}
            >
              {t.continue}
            </Button>
          </AppFormShellFooter>
        </form>
      ) : null}
      {hasVisitedAssets && (
        <>
          <AppFormShellBody
            hidden={step !== 2}
            className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto py-3"
          >
            {watchlistLimit.limit === null ? (
              <div
                role={watchlistLimit.error ? "alert" : "status"}
                className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm"
              >
                <span className="text-muted-foreground">
                  {watchlistLimit.error ?? dictionary.watchlist.loadingLimit}
                </span>
                {watchlistLimit.error ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => watchlistLimit.retry()}
                  >
                    {dictionary.common.retry}
                  </Button>
                ) : (
                  <Spinner aria-hidden="true" />
                )}
              </div>
            ) : null}

            {watchlistLimit.limit !== null ? (
              <AssetSelectionGrid
                selectedAssets={selectedAssets}
                onSelectedAssetsChange={handleAssetsChange}
                initialAssetIds={[]}
                initialCount={0}
                limit={watchlistLimit.limit}
                canReadCatalog={canReadAssets}
                canAdd
                canRemove={false}
                disabled={isLocked}
                compact
                scrollAreaClassName="max-h-none min-h-32"
              />
            ) : null}

            {createState === "checking" ? (
              <div
                role="status"
                className="flex items-center gap-2 p-2 text-sm text-muted-foreground"
              >
                <Spinner aria-hidden="true" />
                <p>{t.checkingOutcome}</p>
              </div>
            ) : null}

            {isUncertain ? (
              <div
                role="alert"
                className="flex flex-col gap-3 rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm"
              >
                <p>{t.checkingOutcome}</p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="self-start"
                  onClick={handleReconcile}
                >
                  {t.retryOutcomeCheck}
                </Button>
              </div>
            ) : null}

            {createError ? (
              <p
                role="alert"
                className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
              >
                {createError}
              </p>
            ) : null}
          </AppFormShellBody>
          <AppFormShellFooter
            hidden={step !== 2}
            className="shrink-0 flex-row flex-wrap items-center justify-between gap-2 px-4 py-2 sm:justify-between sm:px-6"
          >
            <Button
              type="button"
              variant="outline"
              className="h-auto min-h-11 max-w-full whitespace-normal sm:pointer-fine:min-h-8"
              disabled={isLocked}
              onClick={goToNameStep}
            >
              {t.back}
            </Button>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              {onCancel ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="h-auto min-h-11 whitespace-normal sm:pointer-fine:min-h-8"
                  disabled={isLocked}
                  onClick={onCancel}
                >
                  {dictionary.common.cancel}
                </Button>
              ) : null}
              <Button
                type="button"
                className="h-auto min-h-11 max-w-full whitespace-normal sm:pointer-fine:min-h-8"
                disabled={!canCreate}
                onClick={handleCreate}
              >
                {createState === "creating" || createState === "checking" ? (
                  <>
                    <Spinner aria-hidden="true" data-icon="inline-start" />
                    {createState === "creating" ? t.creating : t.checking}
                  </>
                ) : createError ? (
                  dictionary.common.retry
                ) : (
                  t.createAction
                )}
              </Button>
            </div>
          </AppFormShellFooter>
        </>
      )}
    </AppFormShell>
  )
}
