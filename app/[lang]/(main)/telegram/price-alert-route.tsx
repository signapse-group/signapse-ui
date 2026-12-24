"use client"

import { useRef, useState } from "react"
import { Bell, Eye } from "lucide-react"
import { useLocalization } from "@/app/lib/i18n/provider"
import {
  isSelectableLanguage,
  type LanguageResponse,
} from "@/app/lib/languages/definitions"
import { AppSwitchBadge } from "@/components/app-switch-badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { AlertSelect } from "../market-charts/alerts/alert-select"
import { alertCopy } from "../market-charts/alerts/copy"
import {
  previewPriceRoute,
  savePriceRoute,
  type PriceChange,
  type PriceScope,
} from "./price-alert-action"
import { usePriceRoute } from "./use-price-route"

const labels = {
  en: {
    hint: "Only selected alerts are sent here. Turning off cancels pending retries.",
    lost: "Sending access was lost. Restore the bot’s access and turn this route back on. Missed messages will not be resent.",
    change: "Change destination?",
    impact: "Affected alerts · {count}. Pending retries to cancel · {pending}.",
    disable: "Turn off price alerts?",
    stop: "This cancels pending retries. Each alert keeps its Telegram preference.",
    preview: "These samples do not send any messages.",
    previewError: "Could not load the samples.",
    types: {
      PRICE_LEVEL: "Price Level",
      PRICE_ZONE: "Price Zone",
      PRICE_MOVEMENT: "Price Movement",
      CANDLE_CLOSE: "Candle Close",
      COMBINED: "Combined alert",
    },
  },
  vi: {
    hint: "Chỉ gửi các cảnh báo đã chọn đến đây. Tắt kênh sẽ hủy các lần gửi lại đang chờ.",
    lost: "Bot đã mất quyền gửi. Hãy khôi phục quyền và bật lại kênh. Các tin đã bỏ lỡ sẽ không được gửi bù.",
    change: "Đổi nơi nhận?",
    impact:
      "{count} cảnh báo bị ảnh hưởng. {pending} lần gửi lại đang chờ sẽ bị hủy.",
    disable: "Tắt kênh cảnh báo giá?",
    stop: "Các lần gửi lại đang chờ sẽ bị hủy. Lựa chọn Telegram trên từng cảnh báo vẫn được giữ.",
    preview: "Chỉ xem trước mẫu, không gửi tin nhắn.",
    previewError: "Không tải được mẫu tin nhắn.",
    types: {
      PRICE_LEVEL: "Mức giá",
      PRICE_ZONE: "Vùng giá",
      PRICE_MOVEMENT: "Biến động giá",
      CANDLE_CLOSE: "Đóng nến",
      COMBINED: "Cảnh báo kết hợp",
    },
  },
}

type PreviewResult = Awaited<ReturnType<typeof previewPriceRoute>>
type Props = {
  scope: PriceScope
  languages: LanguageResponse[]
  languageCatalogError: boolean
}
export function PriceAlertRoute({
  scope,
  languages,
  languageCatalogError,
}: Props) {
  const {
    dictionary: { telegram: t },
    locale,
    formatMessage,
  } = useLocalization()
  const a = alertCopy(locale),
    d = labels[locale],
    title = a("title")
  const { result, replace, reload } = usePriceRoute(scope)
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState<PriceChange>()
  const [confirm, setConfirm] = useState<PriceChange>()
  const [preview, setPreview] = useState<PreviewResult>()
  const previewRequest = useRef(0)
  const toggle = useRef<HTMLButtonElement>(null)
  const dest = useRef<HTMLDivElement>(null)
  const returnFocus = useRef<HTMLElement | null>(null)
  if (!result) return <Skeleton className="h-36 w-full" />
  if (result.kind !== "ready")
    return (
      <section className="p-4" role="alert">
        <h3>{title}</h3>
        {result.kind === "denied" ? t.readDenied : t.routing.settingsLoadError}
        <Button variant="link" onClick={() => void reload()}>
          {t.routing.retry}
        </Button>
      </section>
    )
  const { setting, targets } = result
  const saved = setting.destination
  const available = targets.some((x) => x.id === saved?.id)
  const disabled = pending || (!setting.enabled && !available)
  const choices = languages
    .filter(isSelectableLanguage)
    .map((x) => ({ value: x.isoCode, label: x.name || x.isoCode }))
  const impact =
    confirm &&
    "confirmPriceAlertChange" in confirm &&
    confirm.confirmPriceAlertChange
  async function update(request: PriceChange) {
    if (pending || result?.kind !== "ready") return
    setFailed(undefined)
    setPending(true)
    const response = await savePriceRoute(scope, request).catch(
      () => ({ kind: "error" }) as const
    )
    setPending(false)
    if (response.kind === "impact" && "destinationId" in request) {
      returnFocus.current = dest.current?.querySelector("button") ?? null
      setConfirm({ ...request, confirmPriceAlertChange: response.impact })
      return
    }
    setConfirm(undefined)
    if (response.kind === "saved")
      replace({ ...result, setting: response.setting })
    else if (response.kind === "denied") {
      setPreview(undefined)
      replace(response)
    } else setFailed(request)
  }
  async function showPreview() {
    const current = ++previewRequest.current
    setPreview(undefined)
    const response = await previewPriceRoute(scope, setting.language).catch(
      () => ({ kind: "error" }) as const
    )
    if (current !== previewRequest.current) return
    if (response.kind === "denied") replace(response)
    else setPreview(response)
  }
  return (
    <section
      id="price-alerts"
      data-feature-key="PRICE_ALERT"
      aria-labelledby="price-route-title"
      aria-busy={pending}
      className="@container flex min-w-0 flex-col gap-2 border-b p-4 last:border-b-0"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3
          id="price-route-title"
          className="mr-auto flex items-center gap-2 font-medium @max-lg:w-full"
        >
          <Bell className="size-4 shrink-0 text-muted-foreground" />
          {title}
        </h3>
        <Dialog
          onOpenChange={(open) => {
            if (open) void showPreview()
            else previewRequest.current++
          }}
        >
          <DialogTrigger
            render={
              <Button variant="outline" disabled={pending}>
                <Eye data-icon="inline-start" />
                {t.signalEnginePreview.button}
              </Button>
            }
          />
          <DialogContent
            className="max-h-[85dvh] overflow-y-auto sm:max-w-lg"
            closeLabel={a("close")}
          >
            <DialogHeader>
              <DialogTitle>
                {title} · {t.signalEnginePreview.title}
              </DialogTitle>
              <DialogDescription>{d.preview}</DialogDescription>
            </DialogHeader>
            {!preview ? (
              <Spinner aria-label={t.signalEnginePreview.button} />
            ) : preview.kind === "ready" ? (
              preview.samples.map((sample) => (
                <div
                  key={sample.type}
                  className="flex flex-col gap-1 rounded-lg border p-3 text-sm wrap-anywhere"
                >
                  <strong>{d.types[sample.type]}</strong>
                  <p className="whitespace-pre-wrap">{sample.text}</p>
                </div>
              ))
            ) : (
              <p role="alert">
                {d.previewError}
                <Button variant="link" onClick={showPreview}>
                  {t.routing.retry}
                </Button>
              </p>
            )}
          </DialogContent>
        </Dialog>
        <AppSwitchBadge
          active={setting.enabled}
          disabled={disabled}
          label={setting.enabled ? t.common.enabled : t.common.paused}
        >
          <Switch
            ref={toggle}
            checked={setting.enabled}
            disabled={disabled}
            aria-label={formatMessage(t.routing.switchAria, { route: title })}
            onCheckedChange={(enabled) => {
              if (enabled) return void update({ enabled })
              returnFocus.current = toggle.current
              setConfirm({ enabled: false })
            }}
          />
        </AppSwitchBadge>
      </div>
      <div className="grid gap-3 @lg:grid-cols-[minmax(0,1fr)_12rem]">
        <div ref={dest} className="flex min-w-0 flex-col gap-1">
          <span className="text-xs text-muted-foreground">
            {t.routing.destinationColumn}
          </span>
          <AlertSelect
            className="text-sm"
            label={title + " · " + t.routing.destinationColumn}
            value={String(saved?.id ?? "none")}
            disabled={pending}
            options={[
              { value: "none", label: t.routing.noDestination },
              ...(saved && !available
                ? [
                    {
                      value: String(saved.id),
                      label:
                        saved.displayLabel +
                        " · " +
                        t.routing.unavailableDestination,
                      disabled: true,
                    },
                  ]
                : []),
              ...targets.map((target) => ({
                value: String(target.id),
                label:
                  target.displayLabel + " · " + t.chatTypes[target.chatType],
              })),
            ]}
            onChange={(value) =>
              void update(
                value === "none"
                  ? { destinationId: null, enabled: false }
                  : { destinationId: Number(value) }
              )
            }
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-xs text-muted-foreground">
            {t.routing.languageColumn}
          </span>
          <AlertSelect
            className="text-sm"
            label={title + " · " + t.routing.languageColumn}
            value={setting.language ?? "default"}
            disabled={pending || languageCatalogError}
            options={[
              { value: "default", label: t.routing.defaultLanguage },
              ...(setting.language &&
              !choices.some((x) => x.value === setting.language)
                ? [
                    {
                      value: setting.language,
                      label: setting.language,
                      disabled: true,
                    },
                  ]
                : []),
              ...choices,
            ]}
            onChange={(value) =>
              void update({
                outputLanguageIsoCode: value === "default" ? null : value,
              })
            }
          />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{d.hint}</p>
      {languageCatalogError && (
        <p role="alert">{t.routing.languageCatalogError}</p>
      )}
      {setting.accessLost && (
        <p role="alert" className="text-sm text-(color:--badge-warning-fg)">
          {d.lost}
        </p>
      )}
      {pending && (
        <p role="status" className="flex items-center gap-2">
          <Spinner />
          {t.routing.saving}
        </p>
      )}
      {failed && (
        <p role="alert">
          {t.routing.updateError}
          <Button variant="link" onClick={() => void update(failed)}>
            {t.routing.retry}
          </Button>
        </p>
      )}
      <Dialog
        open={!!confirm}
        onOpenChange={(open) => {
          if (!open && !pending) setConfirm(undefined)
        }}
      >
        <DialogContent finalFocus={returnFocus} showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>{impact ? d.change : d.disable}</DialogTitle>
            <DialogDescription className="wrap-anywhere">
              {impact && confirm && "destinationId" in confirm
                ? (targets.find((x) => x.id === impact.currentDestinationId)
                    ?.displayLabel ??
                    saved?.displayLabel ??
                    t.routing.unavailableDestination) +
                  " → " +
                  (targets.find((x) => x.id === confirm.destinationId)
                    ?.displayLabel ?? t.routing.noDestination) +
                  ". " +
                  formatMessage(d.impact, {
                    count: impact.affectedAlerts,
                    pending: impact.pendingRetries,
                  })
                : d.stop}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => setConfirm(undefined)}
            >
              {t.common.cancel}
            </Button>
            <Button
              disabled={pending}
              onClick={() => confirm && void update(confirm)}
            >
              {pending && <Spinner />}
              {impact ? t.common.update : t.common.disable}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}
