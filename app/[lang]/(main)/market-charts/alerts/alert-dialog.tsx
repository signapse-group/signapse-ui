import { useRef, useState } from "react"
import { Trash2Icon } from "lucide-react"
import {
  AlertDialog as DeleteDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Spinner } from "@/components/ui/spinner"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { useOverlayPortalContainer } from "@/components/ui/overlay-portal-container"
import type { AppLocale } from "@/app/lib/i18n/config"
import { formatDateTime } from "@/app/lib/i18n/format"
import { useBrowserTimeZone } from "@/app/lib/i18n/browser-time-zone"
import { MovementDetails, WaitingReason } from "./manager/movement"
import { managerCopy } from "./manager/copy"
import { alertCopy } from "./copy"
import { conditionSummary, leaves } from "./conditions"
import type { AlertRow, Usage } from "./manager/model"
import { Expiration, expiryAt, localInput, type Expiry } from "./expiry"

export type DialogRequest = {
  kind:
    | "delete"
    | "renew"
    | "full"
    | "quota"
    | "removed"
    | "watchFull"
    | "existing"
    | "pick"
  row: AlertRow
}
export function AlertDialog({
  request,
  priceAvailable = true,
  usage,
  rows,
  lang,
  now,
  onClose,
  onConfirm,
  onRenew,
  pending,
  error,
}: {
  priceAvailable?: boolean
  request: DialogRequest
  usage: Usage
  rows: AlertRow[]
  lang: AppLocale
  now: number
  onClose: () => void
  onConfirm: (value?: string) => void
  onRenew?: (expiry: Expiry) => void
  pending?: boolean
  error?: string
}) {
  const { row, kind } = request,
    t = alertCopy(lang)
  const [selected, setSelected] = useState("")
  const [expiry, setExpiry] = useState<Expiry>(() => ({
    preset: "custom",
    local: localInput(new Date(now + 86400000)),
  }))
  const date = expiryAt(expiry, now)
  const zone = useBrowserTimeZone()
  const quota = kind === "quota",
    swap = quota && usage.active === usage.limit
  const title = quota ? "full" : kind === "removed" ? "watch" : kind
  const popup = useRef<HTMLDivElement>(null)
  const portal = useOverlayPortalContainer()
  if (kind === "delete") {
    return (
      <DeleteDialog
        open
        onOpenChange={(open) => {
          if (!open && !pending) onClose()
        }}
      >
        <AlertDialogContent
          size="sm"
          portalContainer={portal}
          ref={popup}
          initialFocus={popup}
          className="max-h-[90dvh] overflow-y-auto"
          onKeyDown={(e) => {
            if (e.key !== "Enter") return
            if (e.repeat || e.nativeEvent.isComposing) {
              e.preventDefault()
              return
            }
            if (e.target === e.currentTarget && !pending) {
              e.preventDefault()
              onConfirm()
            }
          }}
        >
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-destructive/10 text-destructive">
              <Trash2Icon />
            </AlertDialogMedia>
            <AlertDialogTitle>{t("deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription className="min-w-0 wrap-anywhere">
              <strong className="mb-2 block text-foreground">
                <span>{row.name}</span> · <span>{row.asset}</span>
              </strong>
              <span className="mb-2 block">
                {conditionSummary(row.rule, lang)}
              </span>
              {leaves(row.rule).length > 1 && (
                <span className="mb-2 block">{t("deleteEntire")}</span>
              )}
              {t("deleteHelp")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel variant="outline" disabled={pending}>
              {t("cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={pending}
              onClick={(e) => {
                e.preventDefault()
                onConfirm()
              }}
            >
              {pending && <Spinner aria-label={t("deleting")} />}
              {t("deleteAction")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </DeleteDialog>
    )
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose()
      }}
    >
      <DialogContent
        closeLabel={t("close")}
        portalContainer={portal}
        className="flex max-h-[90dvh] flex-col gap-3 overflow-y-auto sm:max-w-[472px]"
      >
        <DialogTitle className="pr-6">{t(title)}</DialogTitle>
        <DialogDescription>
          {quota || kind === "full"
            ? usage.workspace +
              " · " +
              usage.active +
              " / " +
              usage.limit +
              " " +
              t("active")
            : row.name}
        </DialogDescription>
        <div className="min-w-0 rounded-lg border bg-muted/40 p-3 text-xs wrap-anywhere">
          {quota && (
            <span className="float-right text-(color:--badge-info-fg)">
              {t("newAlert")}
            </span>
          )}
          <strong>{quota || kind === "renew" ? row.name : row.asset}</strong>
          {kind !== "renew" && <p>{conditionSummary(row.rule, lang)}</p>}
          {kind === "existing" && (
            <>
              <p>{managerCopy[lang][row.status]}</p>
              <p>
                {t(row.frequency)}
                {row.frequency === "every" &&
                  " · " +
                    t("cooldown") +
                    " · " +
                    (row.cooldown === "off" ? t("off") : row.cooldown)}
              </p>
              {row.movement ? (
                <MovementDetails row={row} lang={lang} />
              ) : (
                <WaitingReason row={row} lang={lang} />
              )}
            </>
          )}
          {kind === "renew" && (
            <p className="mt-2 text-(color:--badge-warning-fg)">
              {row.asset} · {t("expired")}{" "}
              {formatDateTime(row.expiresAt, lang, {
                year: "numeric",
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
                timeZone: zone,
                timeZoneName: "shortOffset",
              })}
            </p>
          )}
        </div>
        {kind === "renew" && (
          <>
            <Expiration
              lang={lang}
              value={expiry}
              now={now}
              onChange={setExpiry}
              renew
            />
            <p>{t("renewHelp")}</p>
          </>
        )}
        {kind === "removed" && <p>{t("removed")}</p>}
        {(quota || kind === "full") && <p>{t(swap ? "quotaHelp" : "free")}</p>}
        {swap && (
          <fieldset className="divide-y rounded-lg border">
            <legend className="sr-only">{t("choose")}</legend>
            {rows
              .filter((r) => r.status === "active")
              .map((r) => (
                <label
                  key={r.id}
                  className="flex cursor-pointer items-center gap-2 px-3 py-3"
                >
                  <input
                    type="radio"
                    name="pause"
                    checked={selected === r.id}
                    onChange={() => setSelected(r.id)}
                  />
                  <span className="wrap-anywhere">
                    {r.name}
                    <span className="block text-xs text-muted-foreground">
                      {r.asset} · {conditionSummary(r.rule, lang)}
                    </span>
                  </span>
                </label>
              ))}
          </fieldset>
        )}
        {swap && !selected && (
          <span className="text-xs text-muted-foreground">{t("choose")}</span>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div
          inert={pending}
          className="sticky -bottom-4 -mx-4 -mb-4 flex flex-wrap justify-end gap-2 border-t bg-popover p-4"
        >
          <Button variant="ghost" className="mr-auto" onClick={onClose}>
            {t(kind === "existing" ? "back" : "cancel")}
          </Button>
          {quota && (
            <Button variant="outline" onClick={() => onConfirm()}>
              {t("savePaused")}
            </Button>
          )}
          {swap && (
            <Button
              disabled={
                !rows.some((r) => r.status === "active" && r.id === selected)
              }
              onClick={() => onConfirm(selected)}
            >
              {t("swap")}
            </Button>
          )}
          {kind === "renew" && (
            <Button
              disabled={!date || pending}
              onClick={() =>
                date && (onRenew ? onRenew(expiry) : onConfirm(date))
              }
            >
              {t("renewPaused")}
            </Button>
          )}
          {kind === "removed" && (
            <Button onClick={() => onConfirm()}>{t("watch")}</Button>
          )}
          {kind === "watchFull" && (
            <Button onClick={() => onConfirm()}>{t("manage")}</Button>
          )}
          {kind === "pick" && (
            <Button disabled={!priceAvailable} onClick={() => onConfirm()}>
              {t("usePrice")}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
