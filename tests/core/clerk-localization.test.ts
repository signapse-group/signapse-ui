import { describe, expect, it } from "vitest"

import { clerkLocalizations } from "@/app/lib/i18n/clerk-localization"

describe("Clerk localization", () => {
  it("localizes the sign-up password placeholder in Vietnamese", () => {
    expect(
      clerkLocalizations.vi.formFieldInputPlaceholder__signUpPassword
    ).toBe("Tạo mật khẩu")
    expect(
      clerkLocalizations.en.formFieldInputPlaceholder__signUpPassword
    ).toBe("Create a password")
  })
})
