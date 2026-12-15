"use client"

import { SignOutButton } from "@clerk/nextjs"
import { useRouter } from "next/navigation"
import { useState } from "react"

import {
  createInitialWorkspace,
  reconcileInitialWorkspaceCreation,
} from "@/app/api/workspaces/action"
import { useLocalization } from "@/app/lib/i18n/provider"
import { withLocalePath } from "@/app/lib/i18n/routing"
import { AppBrand } from "@/components/app-brand"
import { LanguageSelector } from "@/components/language-selector"
import { ModeToggle } from "@/components/mode-toggle"
import { WorkspaceCreationForm } from "@/components/workspace-creation-form"
import { Button } from "@/components/ui/button"

type WorkspaceOnboardingScreenProps = {
  signInHref: string
  canReadAssets: boolean
}

export function WorkspaceOnboardingScreen({
  signInHref,
  canReadAssets,
}: WorkspaceOnboardingScreenProps) {
  const router = useRouter()
  const { locale, dictionary } = useLocalization()
  const [creationLocked, setCreationLocked] = useState(false)

  return (
    <div className="flex h-svh min-h-svh w-full flex-col bg-background">
      <header className="flex h-16 shrink-0 items-center justify-between gap-3 px-4 sm:px-8">
        <div className="flex min-w-0 items-center gap-2">
          <AppBrand />
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <LanguageSelector disabled={creationLocked} />
          <ModeToggle />
          <SignOutButton redirectUrl={signInHref}>
            <Button
              type="button"
              variant="outline"
              className="max-sm:min-h-11 pointer-coarse:min-h-11"
            >
              {dictionary.auth.signOut}
            </Button>
          </SignOutButton>
        </div>
      </header>

      <main className="flex min-h-0 flex-1 items-center justify-center px-3 py-4 sm:px-6 sm:py-6">
        <WorkspaceCreationForm
          canReadAssets={canReadAssets}
          createWorkspace={createInitialWorkspace}
          reconcileWorkspaceCreation={reconcileInitialWorkspaceCreation}
          onLockChange={setCreationLocked}
          onCreated={() => {
            router.replace(withLocalePath("/", locale))
          }}
          onWorkspaceExists={() => router.refresh()}
        />
      </main>
    </div>
  )
}
