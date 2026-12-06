"use client"

import { SignOutButton } from "@clerk/nextjs"
import { useRouter } from "next/navigation"

import {
  createInitialWorkspace,
  reconcileInitialWorkspaceCreation,
} from "@/app/api/workspaces/action"
import { useLocalization } from "@/app/lib/i18n/provider"
import { withLocalePath } from "@/app/lib/i18n/routing"
import { WorkspaceCreationForm } from "@/components/workspace-creation-form"
import { Logo } from "@/components/logo"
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

  return (
    <div className="flex h-svh min-h-svh w-full flex-col bg-background">
      <header className="flex h-16 shrink-0 items-center justify-between px-4 sm:px-8">
        <div className="flex items-center gap-2">
          <Logo width={36} height={36} />
          <span className="text-sm font-medium">
            {dictionary.common.appName}
          </span>
        </div>
        <SignOutButton redirectUrl={signInHref}>
          <Button type="button" variant="outline" className="min-h-11">
            {dictionary.auth.signOut}
          </Button>
        </SignOutButton>
      </header>

      <main className="flex min-h-0 flex-1 items-center justify-center px-3 py-4 sm:px-6 sm:py-6">
        <WorkspaceCreationForm
          canReadAssets={canReadAssets}
          createWorkspace={createInitialWorkspace}
          reconcileWorkspaceCreation={reconcileInitialWorkspaceCreation}
          onCreated={() => {
            router.replace(withLocalePath("/dashboard", locale))
          }}
          onWorkspaceExists={() => router.refresh()}
        />
      </main>
    </div>
  )
}
