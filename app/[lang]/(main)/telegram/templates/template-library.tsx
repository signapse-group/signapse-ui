"use client"

import { useRef, useState } from "react"
import {
  ArrowRight,
  CalendarClock,
  Ellipsis,
  Eye,
  FileText,
  Pencil,
  Plus,
  Search,
} from "lucide-react"
import { SUPPORTED_APP_LOCALES, type AppLocale } from "@/app/lib/i18n/config"
import type { Dictionary } from "@/app/lib/i18n/dictionary-types"
import { formatDateTime, formatNumber } from "@/app/lib/i18n/format"
import {
  AppListToolbar,
  AppListToolbarLeading,
} from "@/components/app-list-toolbar"
import {
  AppListTable,
  AppListTableHead,
  AppListTableHeaderRow,
  AppListTableEmptyState,
} from "@/components/app-list-table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Skeleton } from "@/components/ui/skeleton"
import { useTemplateView, type TemplateStatus } from "./use-template-view"

type Labels = Dictionary["telegramTemplates"]
type Action = () => void

// Display data and allowed user actions only. Never infer permissions from schedule access.
export type PersonalTemplate = {
  key: string
  name: string | null
  language: { key: string; label: string } | null
  status: TemplateStatus
  schedules: number
  updatedAt: Date
  edit?: Action
  preview?: Action
  duplicate?: (source: "draft" | "applied") => void
  showSchedules?: Action
  requestDelete?: Action
}
export type StarterTemplate = {
  key: string
  name: string
  examples: Partial<Record<AppLocale, { title: string; body: string }>>
  copy?: (language: AppLocale) => void
}
type LibraryAccess = {
  search?: string
  retryStarters?: Action
  accountKey: string
  rows: readonly PersonalTemplate[]
  starters: readonly StarterTemplate[]
  createBlank?: Action
  openSchedules?: Action
}
type Props = {
  dictionary: Pick<Dictionary, "telegramTemplates">
} & (
  | { locale: AppLocale; access: LibraryAccess | { retry: Action } | null }
  | { access: "loading"; locale?: never }
)

export function TemplateLibrary({ dictionary, locale, access }: Props) {
  const t = dictionary.telegramTemplates
  if (!access) return <p role="alert">{t.denied}</p>
  if (access === "loading")
    return (
      <div role="status" className="grid gap-4">
        <span className="sr-only">{t.loading}</span>
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  if ("retry" in access)
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3">
        {t.error}
        <Button variant="outline" onClick={access.retry}>
          {t.retry}
        </Button>
      </div>
    )
  return (
    <Library key={access.accountKey} t={t} locale={locale} access={access} />
  )
}

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
  labelFor,
}: {
  label: string
  value: T
  options: readonly T[]
  onChange: (value: T) => void
  className?: string
  labelFor: (value: T) => string
}) {
  return (
    <Select
      value={value}
      onValueChange={(next) => {
        if (next) onChange(next)
      }}
      items={options.map((option) => ({
        value: option,
        label: labelFor(option),
      }))}
    >
      <SelectTrigger aria-label={label} className={className}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option} value={option}>
            {labelFor(option)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function StarterCard({
  starter,
  t,
  locale,
}: {
  starter: StarterTemplate
  t: Labels
  locale: AppLocale
}) {
  const [selected, setSelected] = useState(locale)
  const languages = SUPPORTED_APP_LOCALES.filter(
    (language) => starter.examples[language]
  )
  const language = languages.includes(selected) ? selected : languages[0]
  const example = starter.examples[language]
  if (!example) return null
  return (
    <article className="flex min-w-0 flex-col gap-3 rounded-xl border p-4 wrap-anywhere">
      <h2 className="text-base font-semibold">{starter.name}</h2>
      <div
        lang={language}
        className="flex-1 rounded-2xl rounded-bl-sm border bg-muted p-4 whitespace-pre-line"
      >
        <strong className="block font-semibold">{example.title}</strong>
        {example.body}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Choice
          label={t.language + " · " + starter.name}
          value={language}
          options={languages}
          labelFor={(l) => t[l]}
          onChange={setSelected}
          className="min-w-28"
        />
        {starter.copy && (
          <Button
            variant="outline"
            aria-label={t.use + " · " + starter.name}
            onClick={() => starter.copy?.(language)}
          >
            <ArrowRight />
            {t.use}
          </Button>
        )}
      </div>
    </article>
  )
}

function Actions({
  row,
  t,
  name,
}: {
  row: PersonalTemplate
  t: Labels
  name: string
}) {
  const { edit, preview, duplicate, showSchedules, requestDelete, status } = row
  return (
    <div className="flex gap-2">
      {edit && (
        <Button
          variant="outline"
          size="icon"
          aria-label={t.edit + " · " + name}
          title={t.edit}
          onClick={edit}
        >
          <Pencil />
        </Button>
      )}
      {preview && (
        <Button
          variant="outline"
          size="icon"
          aria-label={t.preview + " · " + name}
          title={t.preview}
          onClick={preview}
        >
          <Eye />
        </Button>
      )}
      {(duplicate || showSchedules || requestDelete) && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="outline"
                size="icon"
                aria-label={t.actions + " · " + name}
                title={t.actions}
              />
            }
          >
            <Ellipsis />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-auto">
            {duplicate && (
              <DropdownMenuItem
                onClick={() =>
                  duplicate(status === "draft" ? "draft" : "applied")
                }
              >
                {status === "changed" ? t.copyApplied : t.duplicate}
              </DropdownMenuItem>
            )}
            {duplicate && status === "changed" && (
              <DropdownMenuItem onClick={() => duplicate("draft")}>
                {t.copyDraft}
              </DropdownMenuItem>
            )}
            {showSchedules && (
              <DropdownMenuItem onClick={showSchedules}>
                {t.related}
              </DropdownMenuItem>
            )}
            {requestDelete && (
              <DropdownMenuItem variant="destructive" onClick={requestDelete}>
                {t.remove}
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  )
}

function Library({
  access,
  t,
  locale,
}: {
  access: LibraryAccess
  t: Labels
  locale: AppLocale
}) {
  const { view, input, searchFor, change, clear } = useTemplateView(
    access.search
  )
  const { tab, q: query, status, language } = view
  const starterTab = useRef<HTMLButtonElement>(null)
  const { rows, starters, createBlank, openSchedules } = access
  const languages = new Map([["all", t.allLanguages]])
  for (const row of rows) {
    if (row.language)
      languages.set("lang:" + row.language.key, row.language.label)
    else languages.set("unset", t.unset)
  }
  if (!languages.has(language))
    languages.set(language, language === "unset" ? t.unset : language.slice(5))
  const term = query.trim().toLocaleLowerCase(locale)
  const matching = rows.filter(
    (row) =>
      (status === "all" || row.status === status) &&
      (language === "all" ||
        language === (row.language ? "lang:" + row.language.key : "unset")) &&
      (row.name?.trim() || t.untitled).toLocaleLowerCase(locale).includes(term)
  )
  function explore() {
    change({ tab: "starters" })
    starterTab.current?.focus()
  }
  return (
    <div className="@container min-w-0">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">{t.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t.subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {openSchedules && (
            <Button variant="outline" onClick={openSchedules}>
              <CalendarClock />
              {t.back}
            </Button>
          )}
          {createBlank && (
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button />}>
                <Plus />
                {t.newTemplate}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-auto">
                <DropdownMenuItem onClick={createBlank}>
                  {t.blank}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={explore}>
                  {t.starters}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </header>
      <Tabs
        value={tab}
        onValueChange={(v) =>
          change({ tab: v === "starters" ? "starters" : "mine" })
        }
        className="gap-4"
      >
        <div className="border-b">
          <TabsList variant="line" aria-label={t.title} className="max-w-full">
            <TabsTrigger value="mine">{t.mine}</TabsTrigger>
            <TabsTrigger ref={starterTab} value="starters">
              {t.starters}
            </TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="mine">
          <AppListToolbar>
            <AppListToolbarLeading className="flex-wrap">
              <InputGroup className="sm:max-w-90">
                <InputGroupInput
                  type="search"
                  aria-label={t.search}
                  placeholder={t.search}
                  value={input}
                  onChange={(event) => searchFor(event.target.value)}
                />
                <InputGroupAddon>
                  <Search />
                </InputGroupAddon>
              </InputGroup>
              <Choice
                label={t.status}
                value={status}
                options={["all", "draft", "applied", "changed"] as const}
                labelFor={(s) => (s === "all" ? t.allStatuses : t[s])}
                onChange={(status) => change({ status })}
                className="w-full sm:w-auto sm:min-w-45"
              />
              <Choice
                label={t.language}
                value={language}
                options={[...languages.keys()]}
                labelFor={(key) => languages.get(key) ?? t.allLanguages}
                onChange={(language) => change({ language })}
                className="w-full sm:w-auto sm:min-w-32"
              />
            </AppListToolbarLeading>
          </AppListToolbar>
          <AppListTable>
            <Table aria-label={t.mine} className="@max-[52rem]:block">
              <TableHeader className="@max-[52rem]:sr-only">
                <AppListTableHeaderRow>
                  {[
                    t.name,
                    t.language,
                    t.status,
                    t.schedules,
                    t.updated,
                    t.actions,
                  ].map((label) => (
                    <AppListTableHead
                      key={label}
                      className="px-4 text-xs font-medium text-muted-foreground"
                    >
                      {label}
                    </AppListTableHead>
                  ))}
                </AppListTableHeaderRow>
              </TableHeader>
              <TableBody className="@max-[52rem]:block">
                {matching.map((row) => {
                  const name = row.name?.trim() || t.untitled
                  const count =
                    formatNumber(row.schedules, locale) +
                    " " +
                    (row.schedules === 1 ? t.schedule : t.plural)
                  return (
                    <TableRow
                      key={row.key}
                      className="@max-[52rem]:flex @max-[52rem]:flex-wrap @max-[52rem]:items-center @max-[52rem]:gap-3 @max-[52rem]:p-4 [&>td]:p-0 @min-[52rem]:[&>td]:px-4 @min-[52rem]:[&>td]:py-3"
                    >
                      <TableCell className="whitespace-normal @max-[52rem]:w-full">
                        <div className="flex items-center gap-1 font-medium wrap-anywhere">
                          <FileText className="size-4 shrink-0" />
                          {name}
                        </div>
                      </TableCell>
                      <TableCell className="min-w-0 wrap-anywhere whitespace-normal">
                        {row.language?.label ?? t.unset}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            row.status === "applied"
                              ? "success"
                              : row.status === "changed"
                                ? "warning"
                                : "secondary"
                          }
                        >
                          {t[row.status]}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {row.showSchedules ? (
                          <Button
                            variant="link"
                            size="sm"
                            onClick={row.showSchedules}
                          >
                            {count}
                          </Button>
                        ) : (
                          count
                        )}
                      </TableCell>
                      <TableCell className="text-xs whitespace-normal text-muted-foreground">
                        <span className="@min-[52rem]:sr-only">
                          {t.updated}{" "}
                        </span>
                        <time
                          dateTime={row.updatedAt.toISOString()}
                          title={formatDateTime(row.updatedAt, locale)}
                        >
                          {formatDateTime(row.updatedAt, locale, {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </time>
                      </TableCell>
                      <TableCell className="@max-[52rem]:w-full @min-[52rem]:w-px">
                        <Actions row={row} name={name} t={t} />
                      </TableCell>
                    </TableRow>
                  )
                })}
                {!matching.length && (
                  <AppListTableEmptyState
                    colSpan={6}
                    cellClassName="whitespace-normal"
                  >
                    <p role="status">{rows.length ? t.noResults : t.empty}</p>
                    {rows.length ? (
                      <Button variant="outline" onClick={clear}>
                        {t.clear}
                      </Button>
                    ) : (
                      <div className="flex flex-wrap justify-center gap-2">
                        <Button variant="outline" onClick={explore}>
                          {t.starters}
                        </Button>
                        {createBlank && (
                          <Button onClick={createBlank}>{t.blank}</Button>
                        )}
                      </div>
                    )}
                  </AppListTableEmptyState>
                )}
              </TableBody>
            </Table>
          </AppListTable>
        </TabsContent>
        <TabsContent value="starters">
          <div className="grid gap-4 @min-[40rem]:grid-cols-2 @min-[70rem]:grid-cols-3">
            {starters.map((starter) => (
              <StarterCard
                key={starter.key}
                starter={starter}
                t={t}
                locale={locale}
              />
            ))}
            {access.retryStarters ? (
              <div role="alert" className="flex items-center gap-2">
                <span>{t.startersError}</span>
                <Button variant="outline" onClick={access.retryStarters}>
                  {t.retry}
                </Button>
              </div>
            ) : (
              !starters.length && <p role="status">{t.noStarters}</p>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
