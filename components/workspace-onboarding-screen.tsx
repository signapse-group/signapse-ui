"use client"

import * as React from "react"
import { SignOutButton } from "@clerk/nextjs"
import { useRouter } from "next/navigation"

import {
  createInitialWorkspace,
  reconcileInitialWorkspaceCreation,
} from "@/app/api/workspaces/action"
import type {
  InitialWorkspaceCreateRequest,
  InitialWorkspaceCreateResult,
} from "@/app/lib/workspaces/definitions"
import { useLocalization } from "@/app/lib/i18n/provider"
import { withLocalePath } from "@/app/lib/i18n/routing"
import type { AssetListResponse } from "@/app/lib/assets/definitions"
import { AssetSelectionGrid } from "@/components/asset-selection-grid"
import {
  AppFormShell,
  AppFormShellBody,
  AppFormShellFooter,
} from "@/components/app-form-shell"
import { Logo } from "@/components/logo"
import { useWatchlistLimit } from "@/components/use-watchlist-limit"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"

type WorkspaceOnboardingScreenProps = {
  signInHref: string
  canReadAssets: boolean
}

type CreateState = "idle" | "creating" | "checking" | "uncertain"

export function WorkspaceOnboardingScreen({
  signInHref,
  canReadAssets,
}: WorkspaceOnboardingScreenProps) {
  const router = useRouter()
  const { locale, dictionary, formatMessage, formatNumber } = useLocalization()
  const t = dictionary.workspace.onboarding
  const [step, setStep] = React.useState<1 | 2>(1)
  const [name, setName] = React.useState("")
  const [nameError, setNameError] = React.useState<string | null>(null)
  const [selectedAssets, setSelectedAssets] = React.useState<
    AssetListResponse[]
  >([])
  const [createError, setCreateError] = React.useState<string | null>(null)
  const [createState, setCreateState] = React.useState<CreateState>("idle")
  const nameInputRef = React.useRef<HTMLInputElement>(null)
  const stepHeadingRef = React.useRef<HTMLHeadingElement>(null)
  const pendingRequestRef = React.useRef<InitialWorkspaceCreateRequest | null>(
    null
  )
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
  }, [step])

  function continueToAssets(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!name.trim()) {
      setNameError(dictionary.workspace.nameRequired)
      nameInputRef.current?.focus()
      return
    }

    setNameError(null)
    setCreateError(null)
    setStep(2)
  }

  function handleNameChange(value: string) {
    setName(value)
    if (nameError && value.trim()) setNameError(null)
  }

  function handleAssetsChange(assets: AssetListResponse[]) {
    setSelectedAssets(assets)
    setCreateError(null)
  }

  function openOverview() {
    pendingRequestRef.current = null
    router.replace(withLocalePath("/dashboard", locale))
  }

  function applyCreateResult(result: InitialWorkspaceCreateResult) {
    if (result.status === "created") {
      openOverview()
      return
    }
    if (result.status === "workspace-exists") {
      router.refresh()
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

  async function reconcile(request: InitialWorkspaceCreateRequest) {
    setCreateState("checking")
    setCreateError(null)
    try {
      applyCreateResult(await reconcileInitialWorkspaceCreation(request))
    } catch {
      setCreateState("uncertain")
      setCreateError(null)
    }
  }

  async function handleCreate() {
    if (!canCreate) return

    const request: InitialWorkspaceCreateRequest = {
      name: name.trim(),
      assetIds: selectedAssets.map((asset) => asset.id),
      requestId: crypto.randomUUID(),
    }
    pendingRequestRef.current = request
    setCreateState("creating")
    setCreateError(null)

    try {
      const result = await createInitialWorkspace(request)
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

  return (
    <div className="flex min-h-svh w-full flex-col bg-background">
      <header className="flex h-16 shrink-0 items-center justify-between px-4 sm:px-8">
        <Logo width={36} height={36} />
        <SignOutButton redirectUrl={signInHref}>
          <Button type="button" variant="outline" className="min-h-11">
            {dictionary.auth.signOut}
          </Button>
        </SignOutButton>
      </header>

      <main className="flex min-h-0 flex-1 items-center justify-center px-3 pb-4 sm:px-6 sm:pb-6">
        <AppFormShell
          title={<span className="sr-only">{t.pageTitle}</span>}
          width="lg"
          aria-label={t.pageTitle}
          className="flex max-h-[calc(100svh-5rem)] min-h-[min(32rem,calc(100svh-6rem))] flex-col"
        >
          <div className="px-6 pt-5">
            <div
              className="mb-4 flex items-center gap-3"
              aria-label={progressLabel}
              role="group"
            >
              <span
                aria-current={step === 1 ? "step" : undefined}
                className="flex size-8 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground"
              >
                1
              </span>
              <span
                aria-hidden="true"
                className={
                  step === 2
                    ? "h-px flex-1 bg-primary"
                    : "h-px flex-1 bg-border"
                }
              />
              <span
                aria-current={step === 2 ? "step" : undefined}
                className={
                  step === 2
                    ? "flex size-8 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground"
                    : "flex size-8 items-center justify-center rounded-full border bg-background text-sm font-semibold text-muted-foreground"
                }
              >
                2
              </span>
            </div>
            <h2
              ref={stepHeadingRef}
              tabIndex={-1}
              className="text-2xl font-semibold tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4"
            >
              {step === 1 ? t.nameStepTitle : t.assetsStepTitle}
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {step === 1 ? t.nameStepDescription : t.assetsStepDescription}
            </p>
            <p className="sr-only" aria-live="polite">
              {progressLabel}
            </p>
          </div>

          {step === 1 ? (
            <form
              onSubmit={continueToAssets}
              className="flex min-h-0 flex-1 flex-col"
            >
              <AppFormShellBody className="flex flex-1 flex-col gap-3">
                <label
                  htmlFor="workspace-onboarding-name"
                  className="text-sm font-medium"
                >
                  {dictionary.workspace.nameLabel}
                </label>
                <Input
                  ref={nameInputRef}
                  id="workspace-onboarding-name"
                  name="workspaceName"
                  autoComplete="organization"
                  value={name}
                  placeholder={dictionary.workspace.namePlaceholder}
                  aria-required="true"
                  aria-invalid={Boolean(nameError)}
                  aria-describedby={
                    nameError ? "workspace-onboarding-name-error" : undefined
                  }
                  onChange={(event) => handleNameChange(event.target.value)}
                />
                {nameError ? (
                  <p
                    id="workspace-onboarding-name-error"
                    role="alert"
                    className="text-sm text-destructive"
                  >
                    {nameError}
                  </p>
                ) : null}
              </AppFormShellBody>
              <AppFormShellFooter>
                <Button type="submit" className="min-h-11 w-full sm:w-auto">
                  {t.continue}
                </Button>
              </AppFormShellFooter>
            </form>
          ) : (
            <>
              <AppFormShellBody className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
                {watchlistLimit.limit === null ? (
                  <div
                    role={watchlistLimit.error ? "alert" : "status"}
                    className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm"
                  >
                    <span className="text-muted-foreground">
                      {watchlistLimit.error ??
                        dictionary.watchlist.loadingLimit}
                    </span>
                    {watchlistLimit.error ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          watchlistLimit.retry()
                        }}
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
                    scrollAreaClassName="max-h-[min(34svh,20rem)] min-h-32 md:max-h-[min(42svh,25rem)]"
                  />
                ) : null}

                {createState === "uncertain" ? (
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
              <AppFormShellFooter className="justify-between">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 w-full sm:w-auto"
                  disabled={isLocked}
                  onClick={() => {
                    setCreateError(null)
                    setStep(1)
                  }}
                >
                  {t.back}
                </Button>
                <Button
                  type="button"
                  className="min-h-11 w-full sm:w-auto"
                  disabled={!canCreate}
                  onClick={handleCreate}
                >
                  {createState === "creating" ? (
                    <>
                      <Spinner data-icon="inline-start" />
                      {t.creating}
                    </>
                  ) : createError ? (
                    dictionary.common.retry
                  ) : (
                    t.createAction
                  )}
                </Button>
              </AppFormShellFooter>
            </>
          )}
        </AppFormShell>
      </main>
    </div>
  )
}
