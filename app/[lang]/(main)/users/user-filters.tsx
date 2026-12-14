"use client"

import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useTransition } from "react"

import { useLocalization } from "@/app/lib/i18n/provider"
import type { UserRoleOption } from "@/app/lib/users/definitions"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

export function UserFilters({
  roles,
  rolesAvailable,
}: {
  roles: UserRoleOption[]
  rolesAvailable: boolean
}) {
  const {
    dictionary: { users },
  } = useLocalization()
  const pathname = usePathname()
  const router = useRouter()
  const params = useSearchParams()
  const [pending, startTransition] = useTransition()

  function update(key: string, value: string | null) {
    const next = new URLSearchParams(params)
    if (value && value !== "all") next.set(key, value)
    else next.delete(key)
    next.set("page", "1")
    startTransition(() => router.push(pathname + "?" + next.toString()))
  }

  const filters = [
    {
      key: "roleId",
      label: users.roleColumn,
      options: [
        { value: "all", label: users.allRoles },
        ...roles.map((role) => ({ value: String(role.id), label: role.name })),
      ],
    },
    {
      key: "active",
      label: users.statusColumn,
      options: [
        { value: "all", label: users.allStatuses },
        { value: "true", label: users.active },
        { value: "false", label: users.inactive },
      ],
    },
  ]

  return (
    <div className="grid w-full grid-cols-2 items-center gap-2 sm:flex sm:w-auto sm:flex-wrap">
      {!rolesAvailable && (
        <span
          role="alert"
          className="col-span-2 text-sm text-destructive sm:col-span-1"
        >
          {users.roleFilterError}
        </span>
      )}
      {filters.map(({ key, label, options }) => (
        <Select
          key={key}
          items={options}
          value={params.get(key) || "all"}
          disabled={
            pending || (key === "roleId" && !rolesAvailable && !params.get(key))
          }
          onValueChange={(value) => update(key, value)}
        >
          <SelectTrigger aria-label={label} className="w-full sm:w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {options.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      ))}
    </div>
  )
}
