"use client"

import { hasPermission } from "@/app/lib/permissions"
import {
  getTelegramManageAccess,
  getTelegramSectionAccess,
  TELEGRAM_BOT_CONNECTION_CREATE_PERMISSION,
} from "@/app/lib/telegram/permissions"
import { usePermissions } from "@/components/permission-provider"

import { TelegramConfigurationSkeleton } from "./telegram-configuration"

export default function Loading() {
  const permissions = usePermissions()
  return (
    <TelegramConfigurationSkeleton
      sectionAccess={getTelegramSectionAccess(permissions)}
      canCreateBotConnections={hasPermission(
        permissions,
        TELEGRAM_BOT_CONNECTION_CREATE_PERMISSION
      )}
      canManageDestinations={getTelegramManageAccess(permissions).destinations}
    />
  )
}
