import type { Dictionary } from "@/app/lib/i18n/dictionary-types"
import {
  AppListToolbar,
  AppListToolbarLeading,
  AppListToolbarTrailing,
} from "@/components/app-list-toolbar"
import {
  AppListTable,
  AppListTableHead,
  AppListTableHeaderRow,
} from "@/components/app-list-table"
import { AppPaginationSkeleton } from "@/components/app-pagination-controls"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

export function ListSkeleton({ dictionary }: { dictionary: Dictionary }) {
  return (
    <div
      className="flex flex-col"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <span className="sr-only">{dictionary.users.loadingLabel}</span>
      <div className="md:hidden" aria-hidden="true">
        <div className="flex flex-col gap-4">
          <Skeleton className="h-10 w-full" />
          <div className="grid grid-cols-2 gap-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        </div>

        <ul className="mt-4 flex flex-col gap-3">
          {[...Array(3)].map((_, index) => (
            <li
              key={index}
              className="rounded-xl border border-border bg-card p-4"
            >
              <div className="flex min-w-0 items-center gap-3">
                <Skeleton className="size-9 shrink-0 rounded-lg" />
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-52 max-w-full" />
                </div>
              </div>

              <dl className="mt-4">
                <div className="min-w-0">
                  <dt className="text-xs font-medium text-muted-foreground">
                    {dictionary.users.roleColumn}
                  </dt>
                  <dd className="mt-1 flex flex-wrap items-center gap-2">
                    <Skeleton className="h-6 w-24 rounded-full" />
                    <Skeleton className="h-6 w-20 rounded-full" />
                  </dd>
                </div>
                <div className="mt-4 min-w-0">
                  <dt className="text-xs font-medium text-muted-foreground">
                    {dictionary.users.phoneColumn}
                  </dt>
                  <dd className="mt-1">
                    <Skeleton className="h-4 w-32" />
                  </dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      </div>

      <div className="hidden md:block" aria-hidden="true">
        <AppListToolbar>
          <AppListToolbarLeading>
            <Skeleton className="h-10 w-full sm:w-80 lg:w-96" />
          </AppListToolbarLeading>
          <AppListToolbarTrailing>
            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
              <Skeleton className="h-10 w-full sm:w-44" />
              <Skeleton className="h-10 w-full sm:w-44" />
            </div>
          </AppListToolbarTrailing>
        </AppListToolbar>

        <AppListTable>
          <Table>
            <TableHeader>
              <AppListTableHeaderRow>
                <AppListTableHead className="w-[38%]">
                  {dictionary.users.userColumn}
                </AppListTableHead>
                <AppListTableHead className="w-40">
                  {dictionary.users.phoneColumn}
                </AppListTableHead>
                <AppListTableHead className="w-44">
                  {dictionary.users.roleColumn}
                </AppListTableHead>
                <AppListTableHead className="w-48">
                  {dictionary.users.statusColumn}
                </AppListTableHead>
                <AppListTableHead className="w-28 text-center">
                  {dictionary.users.actionsColumn}
                </AppListTableHead>
              </AppListTableHeaderRow>
            </TableHeader>
            <TableBody>
              {[...Array(5)].map((_, index) => (
                <TableRow key={index} className="hover:bg-transparent">
                  <TableCell className="align-top whitespace-normal">
                    <div className="flex min-w-0 items-center gap-3">
                      <Skeleton className="size-9 rounded-full" />
                      <div className="flex min-w-0 flex-1 flex-col gap-2">
                        <Skeleton className="h-4 w-2/3" />
                        <Skeleton className="h-3 w-52" />
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="w-40">
                    <Skeleton className="h-4 w-28" />
                  </TableCell>
                  <TableCell className="w-44">
                    <Skeleton className="h-4 w-32" />
                  </TableCell>
                  <TableCell className="w-48">
                    <Skeleton className="h-4 w-36" />
                  </TableCell>
                  <TableCell className="w-28 text-center">
                    <div className="flex justify-center">
                      <Skeleton className="h-8 w-8 rounded-full" />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </AppListTable>
      </div>

      <AppPaginationSkeleton className="mt-4" />
    </div>
  )
}
