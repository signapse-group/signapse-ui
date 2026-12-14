import type { Dictionary } from "@/app/lib/i18n/dictionary-types"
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
      <div
        className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between"
        aria-hidden="true"
      >
        <div className="flex w-full flex-1 flex-col gap-2 sm:flex-row sm:items-center">
          <Skeleton className="h-8 w-full sm:w-[160px]" />
          <Skeleton className="h-8 w-full sm:w-80 lg:w-96" />
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center sm:justify-end">
          <Skeleton className="h-8 w-full sm:w-[120px]" />
        </div>
      </div>

      <AppListTable aria-hidden="true">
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

      <AppPaginationSkeleton className="mt-4" />
    </div>
  )
}
