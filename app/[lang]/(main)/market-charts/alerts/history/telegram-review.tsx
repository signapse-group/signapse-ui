"use client"

import { useState } from "react"
import { Activity, Bell, CalendarClock, Eye, Newspaper } from "lucide-react"
import type { AppLocale } from "@/app/lib/i18n/config"
import { useLocalization } from "@/app/lib/i18n/provider"
import { AppListTable } from "@/components/app-list-table"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog"
import { SectionHeader } from "../../../telegram/telegram-configuration-shared"
import { TelegramSignalEnginePreview } from "../../../telegram/telegram-signal-engine-preview"
import { AlertSelect } from "../alert-select"
import { historyCopy } from "./model"

const examples = {
  en: [
    ["Price Level", "BTC/USDT crossed above 97,000.00 · 98,100.00"],
    ["Price Zone", "BTC/USDT entered 95,000.00 – 95,600.00 · 95,300.00"],
    ["Price Movement", "BTC/USDT moved up 2.10% in 5m · 97,137.94"],
    ["Candle Close", "BTC/USDT closed above 97,000.00 on 5m · 97,100.00"],
    [
      "Combined alert",
      "BTC/USDT 5m candle closed AND price > 97,000.00 · 97,100.00",
    ],
  ],
  vi: [
    ["Mức giá", "BTC/USDT cắt lên 97.000,00 · 98.100,00"],
    ["Vùng giá", "BTC/USDT vào vùng 95.000,00 – 95.600,00 · 95.300,00"],
    ["Biến động giá", "BTC/USDT tăng 2,10% trong 5 phút · 97.137,94"],
    ["Đóng nến", "BTC/USDT đóng nến 5 phút trên 97.000,00 · 97.100,00"],
    [
      "Cảnh báo kết hợp",
      "BTC/USDT đóng nến 5 phút VÀ giá > 97.000,00 · 97.100,00",
    ],
  ],
}
const copy = {
  en: {
    hint: "Only selected alerts are sent here. Turning off cancels pending retries.",
    change: "Change destination?",
    impact:
      "3 alerts will use the new destination. 2 pending retries will be cancelled.",
    disable: "Turn off price alerts?",
    stop: "2 pending retries will be cancelled. Your alert preferences will be kept.",
    verified: "Verified",
    vi: "Vietnamese",
    en: "English",
  },
  vi: {
    hint: "Chỉ gửi các cảnh báo đã chọn đến đây. Tắt kênh sẽ hủy các lần thử lại đang chờ.",
    change: "Đổi nơi nhận?",
    impact:
      "3 cảnh báo sẽ dùng nơi nhận mới. 2 lần thử lại đang chờ sẽ bị hủy.",
    disable: "Tắt kênh cảnh báo giá?",
    stop: "2 lần thử lại đang chờ sẽ bị hủy. Lựa chọn trong cảnh báo được giữ nguyên.",
    verified: "Đã xác minh",
    vi: "Tiếng Việt",
    en: "Tiếng Anh",
  },
}
const destinations = [
  "FX Live Desk",
  "Personal chat",
  "Market Desk",
  "Calendar Watch",
]

function RouteRow({ index, lang }: { index: number; lang: AppLocale }) {
  const {
    dictionary: { telegram: t },
  } = useLocalization()
  const d = copy[lang]
  const price = index === 1
  const [enabled, setEnabled] = useState(index !== 3)
  const [destination, setDestination] = useState(
    index === 3 ? "none" : destinations[index]
  )
  const [language, setLanguage] = useState(
    ["vi", "default", "en", "default"][index]
  )
  const [pending, setPending] = useState<string>()
  const output = language === "vi" || language === "en" ? language : lang
  const title = [
    t.routeDefinitions.SIGNAL_ENGINE.label,
    historyCopy[lang].priceAlerts,
    t.routeDefinitions.MARKET_NEWS_ALERT.label,
    t.routeDefinitions.ECONOMIC_CALENDAR_ALERT.label,
  ][index]
  const Icon = [Activity, Bell, Newspaper, CalendarClock][index]
  return (
    <section className="space-y-2 border-b p-4 last:border-b-0">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="mr-auto flex items-center gap-2 font-semibold">
          <Icon className="size-4 text-muted-foreground" />
          {title}
        </h3>
        {index === 0 && (
          <TelegramSignalEnginePreview
            languageIsoCode={output}
            languageLabel={d[output]}
            destinationLabel={destination}
          />
        )}
        {price && (
          <Dialog>
            <DialogTrigger
              render={
                <Button variant="outline">
                  <Eye data-icon="inline-start" />
                  {t.signalEnginePreview.button}
                </Button>
              }
            />
            <DialogContent className="max-h-[85dvh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>
                  {title} · {t.signalEnginePreview.title}
                </DialogTitle>
                <DialogDescription>
                  {destination} · {d[output]}
                </DialogDescription>
              </DialogHeader>
              {examples[output].map(([type, message]) => (
                <div
                  key={type}
                  className="space-y-1 rounded-lg border p-3 text-sm"
                >
                  <strong>{type}</strong>
                  <p>{message}</p>
                  <p className="text-xs text-muted-foreground">
                    Binance Spot · 16:05 UTC
                  </p>
                </div>
              ))}
            </DialogContent>
          </Dialog>
        )}
        <label className="flex h-8 min-w-32 items-center justify-between gap-2 rounded-lg border px-2 text-xs">
          {enabled ? t.common.enabled : t.common.paused}
          <Switch
            checked={enabled}
            disabled={!price}
            aria-label={title}
            onCheckedChange={(v) => (v ? setEnabled(true) : setPending("off"))}
          />
        </label>
      </div>
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_12rem]">
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">
            {t.routing.destinationColumn}
          </p>
          <AlertSelect
            disabled={!price}
            className="text-sm"
            label={title + " · " + t.routing.destinationColumn}
            value={destination}
            options={[
              ...destinations.map((value) => ({ value, label: value })),
              ...(!price
                ? [{ value: "none", label: t.routing.noDestination }]
                : []),
            ]}
            onChange={(value) => {
              if (value !== destination) setPending(value)
            }}
          />
        </div>
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">
            {t.routing.languageColumn}
          </p>
          <AlertSelect
            disabled={!price}
            className="text-sm"
            label={title + " · " + t.routing.languageColumn}
            value={language}
            options={[
              { value: "default", label: t.schedule.defaultLanguage },
              { value: "vi", label: d.vi },
              { value: "en", label: d.en },
            ]}
            onChange={setLanguage}
          />
        </div>
      </div>
      {price && <p className="text-xs text-muted-foreground">{d.hint}</p>}
      <Dialog
        open={!!pending}
        onOpenChange={(open) => {
          if (!open) setPending(undefined)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {pending === "off" ? d.disable : d.change}
            </DialogTitle>
            <DialogDescription>
              {pending === "off"
                ? d.stop
                : destination + " → " + pending + ". " + d.impact}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPending(undefined)}>
              {t.common.cancel}
            </Button>
            <Button
              onClick={() => {
                if (pending === "off") setEnabled(false)
                else if (pending) setDestination(pending)
                setPending(undefined)
              }}
            >
              {pending === "off" ? t.common.disable : t.common.update}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}

export function TelegramReview({ lang }: { lang: AppLocale }) {
  const {
    dictionary: { telegram: t },
  } = useLocalization()
  const bots = [
    ["Market Briefing", "@market_briefing_bot"],
    ["Research Backup", "@research_backup_bot"],
  ]
  const types = [
    t.chatTypes.GROUP,
    t.chatTypes.PRIVATE,
    t.chatTypes.CHANNEL,
    t.chatTypes.GROUP,
  ]
  return (
    <div className="text-sm">
      <div className="grid gap-6 min-[1440px]:grid-cols-[minmax(0,1.5fr)_minmax(22rem,1fr)] lg:grid-cols-[minmax(0,1.24fr)_minmax(20rem,1fr)]">
        <div className="min-w-0 space-y-8">
          <section>
            <SectionHeader
              id="routing"
              title={t.routing.sectionTitle}
              description={"US Market Watch · " + t.common.currentWorkspace}
            />
            <AppListTable>
              {[0, 1, 2, 3].map((index) => (
                <RouteRow key={index} index={index} lang={lang} />
              ))}
            </AppListTable>
          </section>
          <section>
            <SectionHeader
              id="schedule"
              title={t.schedule.sectionTitle}
              description={t.schedule.panelDescription}
            />
            <AppListTable>
              <div className="grid grid-cols-2 gap-2 bg-muted/40 px-4 py-2 text-xs text-muted-foreground">
                <span>{t.schedule.scheduleColumn}</span>
                <span>{t.schedule.deliveryColumn}</span>
              </div>
              {["Morning briefing", "Gold close review"].map((name, i) => (
                <div className="grid grid-cols-2 gap-2 border-t p-4" key={name}>
                  <strong>{name}</strong>
                  <span>{i ? "17:00" : "08:00"} · Asia/Bangkok</span>
                  <span className="text-xs text-muted-foreground">
                    {i ? "XAU/USD" : "SPY"} · US Market Watch
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {i ? t.schedule.noDestination : "Market Desk"}
                  </span>
                </div>
              ))}
            </AppListTable>
          </section>
        </div>
        <div className="min-w-0 space-y-8">
          <section>
            <SectionHeader
              id="bots"
              title={t.bot.sectionTitle}
              description={t.bot.sectionDescription}
            />
            <AppListTable>
              {bots.map(([name, user], i) => (
                <div
                  key={name}
                  className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 last:border-b-0"
                >
                  <div>
                    <strong>{name}</strong>
                    <p className="text-xs text-muted-foreground">{user}</p>
                    {i === 1 && (
                      <p className="text-xs text-destructive">
                        {t.bot.webhookRegistrationFailed}
                      </p>
                    )}
                  </div>
                  <Badge variant={i ? "warning" : "success"}>
                    {i ? t.statuses.INVALID : t.statuses.ACTIVE}
                  </Badge>
                </div>
              ))}
            </AppListTable>
          </section>
          <section>
            <SectionHeader
              id="destinations"
              title={t.destination.sectionTitle}
              description={t.destination.sectionDescription}
            />
            <AppListTable>
              {destinations.map((name, i) => (
                <div
                  key={name}
                  className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 last:border-b-0"
                >
                  <div>
                    <strong>{name}</strong>
                    <p className="text-xs text-muted-foreground">
                      {types[i]} · Market Briefing
                    </p>
                  </div>
                  <Badge variant="success">{copy[lang].verified}</Badge>
                </div>
              ))}
            </AppListTable>
          </section>
        </div>
      </div>
    </div>
  )
}
