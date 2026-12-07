import { enUS, viVN } from "@clerk/localizations"

import type { AppLocale } from "./config"

export const clerkLocalizations = {
  en: enUS,
  vi: {
    ...viVN,
    formFieldInputPlaceholder__signUpPassword: "Tạo mật khẩu",
  },
} satisfies Record<AppLocale, typeof viVN>
