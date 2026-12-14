import type { ReactNode } from "react"

import { DEFAULT_APP_LOCALE } from "@/app/lib/i18n/config"
import { getDictionary, hasLocale } from "@/app/lib/i18n/dictionaries"
import { Logo } from "@/components/logo"

import styles from "./market.module.css"

// Decorative candles, independent of market data.
const closes = [
  321, 309, 314, 287, 301, 290, 269, 242, 257, 231, 264, 279, 265, 289, 274,
  260, 238, 219, 198, 216, 189, 151, 126, 148, 131, 163, 176, 159, 185, 211,
  200, 228, 202, 184, 196, 168, 145, 158, 143, 116, 83, 104, 119, 91, 76, 43,
  61, 33,
]

function MarketIllustration() {
  const curve =
    "M-5 331 C67 318 101 248 144 260 S199 297 244 253 S309 132 350 146 S426 232 477 210 S518 162 558 156 S589 97 624 100 S675 57 705 33"
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 720 440"
      className="w-full"
      fill="none"
    >
      <defs>
        <linearGradient id="market-fill" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".16" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path fill="url(#market-fill)" d={curve + " V440 H-5Z"} />
      <path
        d="M0 33H720 M705 0V440"
        stroke="currentColor"
        strokeDasharray="4 6"
        opacity=".5"
      />
      {closes.map((close, i) => {
        const open = closes[i - 1] ?? 337
        const top = Math.min(open, close)
        const bottom = Math.max(open, close)
        const x = i * 15
        return (
          <g
            key={x}
            color={close < open ? "currentColor" : "var(--brand-paper)"}
            opacity={close < open ? 0.84 : 0.46}
          >
            <path
              d={`M${x} ${top - 6 - ((i * 7) % 17)}V${bottom + 5 + ((i * 13) % 19)}`}
              stroke="currentColor"
            />
            <rect
              x={x - 4}
              y={top}
              width="8"
              height={bottom - top}
              fill="currentColor"
              rx="1"
            />
            <path
              d={`M${x} 440v-${12 + (bottom - top) * 1.6 + ((i * 19) % 28)}`}
              stroke="currentColor"
              strokeWidth="8"
              opacity=".26"
            />
          </g>
        )
      })}
      <path
        d="M-5 350 C132 309 153 312 219 289 S322 187 391 202 S469 252 539 198 S649 133 725 84"
        stroke="var(--brand-paper)"
        strokeOpacity=".4"
        strokeWidth="1.5"
      />
      <path d={curve} stroke="currentColor" strokeWidth="2.5" />
      {[
        [144, 260],
        [350, 146],
        [477, 210],
        [705, 33],
      ].map(([cx, cy]) => (
        <g key={cx}>
          <circle cx={cx} cy={cy} r="15" fill="currentColor" opacity=".15" />
          <circle
            cx={cx}
            cy={cy}
            r="6"
            fill="var(--brand-ink)"
            stroke="currentColor"
            strokeWidth="3"
          />
        </g>
      ))}
    </svg>
  )
}

export default async function AuthLayout({
  children,
  params,
}: {
  children: ReactNode
  params: Promise<{ lang: string }>
}) {
  const { lang } = await params
  const { common } = await getDictionary(
    hasLocale(lang) ? lang : DEFAULT_APP_LOCALE
  )
  return (
    <main className="relative grid min-h-svh w-full grid-rows-[auto_1fr] lg:grid-cols-2 lg:grid-rows-1">
      <aside className={styles.market}>
        <div className="absolute top-4 left-5 z-10 flex items-center gap-2 text-xl font-semibold tracking-tight lg:top-[16%] lg:left-[10%] lg:gap-3 lg:text-4xl xl:text-5xl">
          <Logo
            width={60}
            height={60}
            colorScheme="dark"
            className="max-lg:size-8"
          />
          {common.appName}
        </div>
        <div className={styles.chart}>
          <MarketIllustration />
        </div>
      </aside>
      {children}
    </main>
  )
}
