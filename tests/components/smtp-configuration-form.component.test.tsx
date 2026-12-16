// @vitest-environment jsdom

import { cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { routerRefresh } = vi.hoisted(() => ({
  routerRefresh: vi.fn(),
}))

vi.mock("@/app/api/smtp-configuration/action", () => ({
  deleteSmtpConfiguration: vi.fn(),
  disableSmtpConfiguration: vi.fn(),
  enableSmtpConfiguration: vi.fn(),
  getSmtpConfiguration: vi.fn(),
  saveSmtpConfiguration: vi.fn(),
  testSmtpConfiguration: vi.fn(),
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: routerRefresh }),
}))

vi.mock("sonner", () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}))

import {
  deleteSmtpConfiguration,
  disableSmtpConfiguration,
  enableSmtpConfiguration,
  getSmtpConfiguration,
  saveSmtpConfiguration,
  testSmtpConfiguration,
} from "@/app/api/smtp-configuration/action"
import { en as enDictionary } from "@/app/lib/i18n/dictionaries/en"
import { vi as viDictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import type { Dictionary } from "@/app/lib/i18n/dictionary-types"
import {
  SMTP_CONFIGURATION_VERSION_CONFLICT,
  type SmtpConfigurationResponse,
} from "@/app/lib/smtp-configuration/definitions"
import type { SmtpConfigurationAccess } from "@/app/lib/smtp-configuration/permissions"
import { SmtpConfigurationForm } from "@/app/[lang]/(main)/email-delivery/smtp-configuration-form"
import { toast } from "sonner"

const configuredOff: SmtpConfigurationResponse = {
  configured: true,
  enabled: false,
  passwordConfigured: true,
  configurationId: 12,
  version: 7,
  host: "smtp.example.net",
  port: 587,
  username: "notifications@example.net",
  securityMode: "STARTTLS",
  fromAddress: "alerts@example.net",
  fromName: "Signapse",
}

const unconfigured: SmtpConfigurationResponse = {
  configured: false,
  enabled: false,
  passwordConfigured: false,
  configurationId: null,
  version: null,
  host: null,
  port: null,
  username: null,
  securityMode: null,
  fromAddress: null,
  fromName: null,
}

const allAccess: SmtpConfigurationAccess = {
  create: true,
  update: true,
  delete: true,
  test: true,
  toggle: true,
}

const noAccess: SmtpConfigurationAccess = {
  create: false,
  update: false,
  delete: false,
  test: false,
  toggle: false,
}

function accessWith(
  overrides: Partial<SmtpConfigurationAccess>
): SmtpConfigurationAccess {
  return { ...noAccess, ...overrides }
}

const createOnlyAccess = accessWith({ create: true })

function renderForm(
  configuration = configuredOff,
  access: SmtpConfigurationAccess = allAccess,
  locale: "en" | "vi" = "vi",
  dictionary: Dictionary = viDictionary
) {
  return render(
    <LocalizationProvider locale={locale} dictionary={dictionary}>
      <SmtpConfigurationForm configuration={configuration} access={access} />
    </LocalizationProvider>
  )
}

function labelPattern(label: string) {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  return new RegExp(`^${escaped}`)
}

function deferred<T>() {
  let resolve: (value: T) => void = () => undefined
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise
  })
  return { promise, resolve }
}

const placeholderLocalizations = [
  {
    locale: "en" as const,
    dictionary: enDictionary,
    newPassword: "Enter SMTP password",
    savedPassword: "Leave blank to keep the saved password",
  },
  {
    locale: "vi" as const,
    dictionary: viDictionary,
    newPassword: "Nhập mật khẩu SMTP",
    savedPassword: "Để trống để giữ mật khẩu đã lưu",
  },
]

describe("SmtpConfigurationForm", () => {
  const t = viDictionary.smtpConfiguration

  beforeEach(() => {
    if (!window.PointerEvent) {
      Object.defineProperty(window, "PointerEvent", { value: MouseEvent })
    }
    routerRefresh.mockReset()
    vi.mocked(saveSmtpConfiguration).mockReset().mockResolvedValue({
      success: true,
      data: configuredOff,
    })
    vi.mocked(getSmtpConfiguration).mockReset()
    vi.mocked(testSmtpConfiguration).mockReset().mockResolvedValue({
      success: true,
      data: undefined,
    })
    vi.mocked(enableSmtpConfiguration)
      .mockReset()
      .mockResolvedValue({
        success: true,
        data: { ...configuredOff, enabled: true, version: 8 },
      })
    vi.mocked(disableSmtpConfiguration)
      .mockReset()
      .mockResolvedValue({
        success: true,
        data: { ...configuredOff, version: 9 },
      })
    vi.mocked(deleteSmtpConfiguration).mockReset().mockResolvedValue({
      success: true,
      data: undefined,
    })
    vi.mocked(toast.error).mockReset()
    vi.mocked(toast.success).mockReset()
  })

  afterEach(() => cleanup())

  it.each(placeholderLocalizations)(
    "shows $locale placeholders as empty values for a new configuration",
    ({ locale, dictionary, newPassword }) => {
      const localizedText = dictionary.smtpConfiguration
      renderForm(unconfigured, allAccess, locale, dictionary)

      const fields: Array<[string, string]> = [
        [localizedText.host, "smtp.example.net"],
        [localizedText.port, "587"],
        [localizedText.username, "notifications@example.net"],
        [localizedText.fromAddress, "alerts@example.net"],
        [localizedText.fromName, "Signapse"],
      ]

      for (const [label, placeholder] of fields) {
        const input = screen.getByLabelText(labelPattern(label))
        expect(input).toHaveProperty("value", "")
        expect(input).toHaveAttribute("placeholder", placeholder)
      }

      const port = screen.getByLabelText(labelPattern(localizedText.port))
      expect(port).toHaveAttribute("type", "text")
      expect(port).toHaveAttribute("inputmode", "numeric")

      const password = screen.getByLabelText(
        labelPattern(localizedText.password)
      )
      expect(password).toHaveValue("")
      expect(password).toHaveAttribute("required")
      expect(password).toHaveAttribute("placeholder", newPassword)
    }
  )

  it.each(placeholderLocalizations)(
    "keeps populated $locale settings while showing the saved-password instruction",
    ({ locale, dictionary, savedPassword }) => {
      const localizedText = dictionary.smtpConfiguration
      renderForm(configuredOff, allAccess, locale, dictionary)

      const fields: Array<[string, string | number, string]> = [
        [localizedText.host, "smtp.example.net", "smtp.example.net"],
        [localizedText.port, "587", "587"],
        [
          localizedText.username,
          "notifications@example.net",
          "notifications@example.net",
        ],
        [localizedText.fromAddress, "alerts@example.net", "alerts@example.net"],
        [localizedText.fromName, "Signapse", "Signapse"],
      ]

      for (const [label, value, placeholder] of fields) {
        const input = screen.getByLabelText(labelPattern(label))
        expect(input).toHaveValue(value)
        expect(input).toHaveAttribute("placeholder", placeholder)
      }

      const password = screen.getByLabelText(
        labelPattern(localizedText.password)
      )
      expect(password).toHaveValue("")
      expect(password).toHaveAttribute("placeholder", savedPassword)
    }
  )

  it.each(placeholderLocalizations)(
    "explains the signed-in email destination in $locale",
    ({ locale, dictionary }) => {
      renderForm(configuredOff, accessWith({ test: true }), locale, dictionary)

      const helper = screen.getByText(dictionary.smtpConfiguration.testHelper)
      expect(helper).toBeInTheDocument()
      expect(helper).toHaveTextContent(
        locale === "en" ? "email address" : "địa chỉ email"
      )
    }
  )

  it("renders saved settings without ever placing a saved password in the form", () => {
    renderForm(configuredOff)

    expect(screen.getByLabelText(labelPattern(t.host))).toHaveValue(
      "smtp.example.net"
    )
    expect(screen.getByLabelText(labelPattern(t.port))).toHaveValue("587")
    expect(screen.getByLabelText(labelPattern(t.username))).toHaveValue(
      "notifications@example.net"
    )
    expect(screen.getByLabelText(labelPattern(t.password))).toHaveValue("")
    expect(screen.getByLabelText(labelPattern(t.password))).toHaveAttribute(
      "placeholder",
      t.passwordPlaceholder
    )
    expect(screen.getByText(t.passwordConfigured)).toBeInTheDocument()
    expect(screen.getByText("7")).toBeInTheDocument()
    expect(screen.queryByText(/encrypted|secret/i)).not.toBeInTheDocument()
  })

  it("does not use update permission to expose first-time Save", () => {
    renderForm(unconfigured, accessWith({ update: true }))

    expect(screen.getByLabelText(labelPattern(t.host))).toBeDisabled()
    expect(
      screen.queryByLabelText(labelPattern(t.password))
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: t.save })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: t.test })
    ).not.toBeInTheDocument()
    expect(screen.getByText(t.readOnly)).toBeInTheDocument()
  })

  it("does not allow delivery to be enabled before SMTP is configured", async () => {
    const user = userEvent.setup()
    renderForm(unconfigured, accessWith({ toggle: true }))
    const deliverySwitch = screen.getByRole("switch", {
      name: t.deliveryToggleLabel,
    })

    expect(deliverySwitch).toHaveAttribute("aria-disabled", "true")
    expect(screen.getByText(t.deliveryOff)).toBeInTheDocument()
    expect(screen.getByText(t.unconfiguredEnableHelper)).toBeInTheDocument()
    await user.click(deliverySwitch)
    expect(enableSmtpConfiguration).not.toHaveBeenCalled()
  })

  it("does not use create permission to expose Save for an existing configuration", () => {
    renderForm(configuredOff, createOnlyAccess)

    expect(screen.getByLabelText(labelPattern(t.host))).toBeDisabled()
    expect(
      screen.queryByLabelText(labelPattern(t.password))
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: t.save })
    ).not.toBeInTheDocument()
  })

  it("validates a new configuration and saves without a preliminary test", async () => {
    const user = userEvent.setup()
    vi.mocked(saveSmtpConfiguration).mockResolvedValue({
      success: true,
      data: { ...configuredOff, host: "smtp.new.example.net", version: 1 },
    })
    renderForm(unconfigured, createOnlyAccess)
    expect(
      screen.queryByRole("button", { name: t.test })
    ).not.toBeInTheDocument()
    expect(screen.getByLabelText(labelPattern(t.password))).toHaveAttribute(
      "placeholder",
      t.passwordRequiredPlaceholder
    )

    await user.type(
      screen.getByLabelText(labelPattern(t.host)),
      "smtp.new.example.net"
    )
    await user.type(screen.getByLabelText(labelPattern(t.port)), "587")
    await user.type(
      screen.getByLabelText(labelPattern(t.username)),
      "admin@example.net"
    )
    await user.type(
      screen.getByLabelText(labelPattern(t.password)),
      "new-password"
    )
    await user.type(
      screen.getByLabelText(labelPattern(t.fromAddress)),
      "alerts@example.net"
    )
    await user.keyboard("{Enter}")

    await vi.waitFor(() => {
      expect(saveSmtpConfiguration).toHaveBeenCalledWith({
        host: "smtp.new.example.net",
        port: 587,
        username: "admin@example.net",
        securityMode: "STARTTLS",
        fromAddress: "alerts@example.net",
        fromName: "",
        password: "new-password",
      })
    })
    expect(testSmtpConfiguration).not.toHaveBeenCalled()
    expect(toast.success).toHaveBeenCalledWith(t.saveSuccess)
    expect(
      screen.queryByLabelText(labelPattern(t.password))
    ).not.toBeInTheDocument()
    expect(screen.getByLabelText(labelPattern(t.host))).toHaveValue(
      "smtp.new.example.net"
    )
    expect(screen.getByText(t.deliveryOff)).toBeInTheDocument()
  })

  it("trims business-rule fields and accepts the upper port boundary", async () => {
    const user = userEvent.setup()
    renderForm(unconfigured, createOnlyAccess)

    await user.type(
      screen.getByLabelText(labelPattern(t.host)),
      " smtp.new.example.net "
    )
    await user.type(screen.getByLabelText(labelPattern(t.port)), "65535")
    await user.type(
      screen.getByLabelText(labelPattern(t.username)),
      " admin@example.net "
    )
    await user.type(
      screen.getByLabelText(labelPattern(t.password)),
      " new-password "
    )
    await user.type(
      screen.getByLabelText(labelPattern(t.fromAddress)),
      " alerts@example.net "
    )
    await user.type(
      screen.getByLabelText(labelPattern(t.fromName)),
      " Signapse "
    )
    await user.click(screen.getByRole("button", { name: t.save }))

    await vi.waitFor(() => {
      expect(saveSmtpConfiguration).toHaveBeenCalledWith({
        host: "smtp.new.example.net",
        port: 65535,
        username: "admin@example.net",
        securityMode: "STARTTLS",
        fromAddress: "alerts@example.net",
        fromName: "Signapse",
        password: " new-password ",
      })
    })
  })

  it("keeps the first-use draft and refreshes current state when a competing create wins", async () => {
    const user = userEvent.setup()
    vi.mocked(saveSmtpConfiguration).mockResolvedValue({
      success: false,
      error: "Configuration was created elsewhere",
      code: SMTP_CONFIGURATION_VERSION_CONFLICT,
    })
    const { rerender } = renderForm(unconfigured, createOnlyAccess)

    await user.type(
      screen.getByLabelText(labelPattern(t.host)),
      "smtp.race.example.net"
    )
    await user.type(screen.getByLabelText(labelPattern(t.port)), "587")
    await user.type(
      screen.getByLabelText(labelPattern(t.username)),
      "admin@example.net"
    )
    await user.type(
      screen.getByLabelText(labelPattern(t.password)),
      "first-use-secret"
    )
    await user.type(
      screen.getByLabelText(labelPattern(t.fromAddress)),
      "alerts@example.net"
    )
    await user.click(screen.getByRole("button", { name: t.save }))

    await vi.waitFor(() => {
      expect(routerRefresh).toHaveBeenCalledTimes(1)
      expect(toast.error).toHaveBeenCalledWith(
        "Configuration was created elsewhere",
        {
          description: `${SMTP_CONFIGURATION_VERSION_CONFLICT}. ${t.conflictRecovery}`,
        }
      )
    })
    expect(toast.success).not.toHaveBeenCalled()
    expect(screen.getByLabelText(labelPattern(t.host))).toHaveValue(
      "smtp.race.example.net"
    )
    expect(screen.getByLabelText(labelPattern(t.password))).toHaveValue(
      "first-use-secret"
    )
    expect(screen.getByText(t.notConfigured)).toBeInTheDocument()

    rerender(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <SmtpConfigurationForm
          configuration={configuredOff}
          access={createOnlyAccess}
        />
      </LocalizationProvider>
    )
    expect(screen.queryByText(t.notConfigured)).not.toBeInTheDocument()
    expect(screen.getByLabelText(labelPattern(t.host))).toHaveValue(
      "smtp.race.example.net"
    )
  })

  it("validates the required password, email, and port before Test", async () => {
    const user = userEvent.setup()
    renderForm(unconfigured)

    await user.type(
      screen.getByLabelText(labelPattern(t.host)),
      "smtp.example.net"
    )
    await user.type(screen.getByLabelText(labelPattern(t.port)), "65536")
    await user.type(screen.getByLabelText(labelPattern(t.username)), "admin")
    await user.type(
      screen.getByLabelText(labelPattern(t.fromAddress)),
      "bad-address"
    )
    await user.click(screen.getByRole("button", { name: t.test }))

    expect(await screen.findByText(t.validation.portRange)).toBeInTheDocument()
    expect(
      screen.getByText(t.validation.fromAddressInvalid)
    ).toBeInTheDocument()
    expect(screen.getByText(t.validation.passwordRequired)).toBeInTheDocument()
    expect(testSmtpConfiguration).not.toHaveBeenCalled()

    await user.clear(screen.getByLabelText(labelPattern(t.port)))
    await user.type(screen.getByLabelText(labelPattern(t.port)), "587.5")
    await user.click(screen.getByRole("button", { name: t.test }))

    expect(
      await screen.findByText(t.validation.portInteger)
    ).toBeInTheDocument()
    expect(testSmtpConfiguration).not.toHaveBeenCalled()

    await user.click(screen.getByRole("button", { name: t.save }))
    expect(saveSmtpConfiguration).not.toHaveBeenCalled()
    expect(testSmtpConfiguration).not.toHaveBeenCalled()
  })

  it("moves focus to the first invalid field after keyboard submission", async () => {
    const user = userEvent.setup()
    renderForm(unconfigured, createOnlyAccess)
    const host = screen.getByLabelText(labelPattern(t.host))
    await user.click(screen.getByLabelText(labelPattern(t.port)))
    await user.keyboard("{Enter}")

    await vi.waitFor(() => expect(host).toHaveFocus())
    expect(saveSmtpConfiguration).not.toHaveBeenCalled()
  })

  it.each([
    { configuration: configuredOff, status: t.deliveryOff },
    {
      configuration: { ...configuredOff, enabled: true },
      status: t.deliveryOn,
    },
  ])(
    "tests an update draft without saving and locks actions while $status",
    async ({ configuration, status }) => {
      const user = userEvent.setup()
      const testResult =
        deferred<Awaited<ReturnType<typeof testSmtpConfiguration>>>()
      vi.mocked(testSmtpConfiguration).mockReturnValue(testResult.promise)
      renderForm(configuration)
      await user.clear(screen.getByLabelText(labelPattern(t.host)))
      await user.type(
        screen.getByLabelText(labelPattern(t.host)),
        "smtp.draft.example.net"
      )
      await user.type(
        screen.getByLabelText(labelPattern(t.password)),
        "replacement-password"
      )
      await user.click(screen.getByRole("button", { name: t.test }))

      expect(testSmtpConfiguration).toHaveBeenCalledWith({
        host: "smtp.draft.example.net",
        port: 587,
        username: "notifications@example.net",
        securityMode: "STARTTLS",
        fromAddress: "alerts@example.net",
        fromName: "Signapse",
        password: "replacement-password",
        version: 7,
      })
      expect(screen.getByRole("button", { name: t.save })).toBeDisabled()
      const pendingButton = screen.getByRole("button", {
        name: t.testPending,
      })
      expect(pendingButton).toBeDisabled()
      expect(screen.getByRole("status")).toHaveTextContent(t.testPending)
      expect(screen.getByText(status)).toBeInTheDocument()
      expect(
        screen.getByRole("switch", { name: t.deliveryToggleLabel })
      ).toHaveAttribute("aria-checked", String(configuration.enabled))

      await user.click(pendingButton)
      expect(testSmtpConfiguration).toHaveBeenCalledTimes(1)

      testResult.resolve({ success: true, data: undefined })
      await vi.waitFor(() =>
        expect(toast.success).toHaveBeenCalledWith(t.testSuccess)
      )
      expect(saveSmtpConfiguration).not.toHaveBeenCalled()
      expect(screen.getByLabelText(labelPattern(t.host))).toHaveValue(
        "smtp.draft.example.net"
      )
    }
  )

  it("allows keyboard Test with its own permission and does not infer Save", async () => {
    const user = userEvent.setup()
    renderForm(configuredOff, accessWith({ test: true }))

    expect(screen.getByLabelText(labelPattern(t.host))).toBeEnabled()
    expect(screen.getByLabelText(labelPattern(t.password))).toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: t.save })
    ).not.toBeInTheDocument()
    const testButton = screen.getByRole("button", { name: t.test })
    testButton.focus()
    expect(testButton).toHaveFocus()
    await user.keyboard("{Enter}")

    await vi.waitFor(() => expect(testSmtpConfiguration).toHaveBeenCalled())
    expect(saveSmtpConfiguration).not.toHaveBeenCalled()
  })

  it("tests an unsaved first-use draft with TLS and only Test permission", async () => {
    const user = userEvent.setup()
    renderForm(unconfigured, accessWith({ test: true }))

    await user.type(
      screen.getByLabelText(labelPattern(t.host)),
      "smtp.first-use.example.net"
    )
    await user.type(screen.getByLabelText(labelPattern(t.port)), "465")
    await user.type(
      screen.getByLabelText(labelPattern(t.username)),
      "admin@example.net"
    )
    await user.type(
      screen.getByLabelText(labelPattern(t.password)),
      "first-use-password"
    )
    await user.type(
      screen.getByLabelText(labelPattern(t.fromAddress)),
      "alerts@example.net"
    )
    await user.click(
      screen.getByRole("combobox", { name: labelPattern(t.securityMode) })
    )
    await user.click(await screen.findByRole("option", { name: "TLS" }))
    await user.click(screen.getByRole("button", { name: t.test }))

    await vi.waitFor(() => {
      expect(testSmtpConfiguration).toHaveBeenCalledWith({
        host: "smtp.first-use.example.net",
        port: 465,
        username: "admin@example.net",
        password: "first-use-password",
        securityMode: "TLS",
        fromAddress: "alerts@example.net",
        fromName: "",
      })
    })
    expect(
      screen.queryByRole("button", { name: t.save })
    ).not.toBeInTheDocument()
    expect(screen.getByText(t.deliveryOff)).toBeInTheDocument()
    expect(saveSmtpConfiguration).not.toHaveBeenCalled()
  })

  it.each(["host", "username"] as const)(
    "reuses the saved password for Test when %s is unchanged after trimming",
    async (field) => {
      const user = userEvent.setup()
      renderForm(configuredOff, accessWith({ test: true }))
      const savedValue =
        field === "host" ? "smtp.example.net" : "notifications@example.net"
      const input = screen.getByLabelText(labelPattern(t[field]))
      await user.clear(input)
      await user.type(input, ` ${savedValue} `)
      await user.click(screen.getByRole("button", { name: t.test }))

      await vi.waitFor(() => {
        expect(testSmtpConfiguration).toHaveBeenCalledWith({
          host: "smtp.example.net",
          port: 587,
          username: "notifications@example.net",
          securityMode: "STARTTLS",
          fromAddress: "alerts@example.net",
          fromName: "Signapse",
          version: 7,
        })
      })
      expect(saveSmtpConfiguration).not.toHaveBeenCalled()
    }
  )

  it.each(["host", "username"] as const)(
    "requires a new password for Test when the saved %s changes",
    async (field) => {
      const user = userEvent.setup()
      renderForm(configuredOff, accessWith({ test: true }))
      const replacement =
        field === "host"
          ? "smtp.replacement.example.net"
          : "new-user@example.net"
      await user.clear(screen.getByLabelText(labelPattern(t[field])))
      await user.type(
        screen.getByLabelText(labelPattern(t[field])),
        replacement
      )
      await user.click(screen.getByRole("button", { name: t.test }))

      const password = screen.getByLabelText(labelPattern(t.password))
      expect(password).toBeRequired()
      expect(
        await screen.findByText(t.validation.passwordRequired)
      ).toBeInTheDocument()
      expect(testSmtpConfiguration).not.toHaveBeenCalled()

      await user.type(password, "replacement-password")
      await user.click(screen.getByRole("button", { name: t.test }))
      await vi.waitFor(() => {
        expect(testSmtpConfiguration).toHaveBeenCalledWith({
          host: field === "host" ? replacement : "smtp.example.net",
          port: 587,
          username:
            field === "username" ? replacement : "notifications@example.net",
          password: "replacement-password",
          securityMode: "STARTTLS",
          fromAddress: "alerts@example.net",
          fromName: "Signapse",
          version: 7,
        })
      })
    }
  )

  it.each([
    "SMTP connection refused",
    "TLS handshake failed",
    "SMTP authentication failed",
    "SMTP server rejected the message",
    "The signed-in account has no usable email address",
  ])("keeps the Test draft and On state after %s", async (error) => {
    const user = userEvent.setup()
    vi.mocked(testSmtpConfiguration).mockResolvedValue({
      success: false,
      error,
    })
    const configuredOn = { ...configuredOff, enabled: true }
    renderForm(configuredOn, accessWith({ test: true }))
    const fromName = screen.getByLabelText(labelPattern(t.fromName))
    await user.clear(fromName)
    await user.type(fromName, "Draft sender")
    await user.click(screen.getByRole("button", { name: t.test }))

    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith(error))
    expect(toast.success).not.toHaveBeenCalled()
    expect(fromName).toHaveValue("Draft sender")
    expect(
      screen.getByRole("switch", { name: t.deliveryToggleLabel })
    ).toHaveAttribute("aria-checked", "true")
    expect(saveSmtpConfiguration).not.toHaveBeenCalled()
  })

  it.each(["host", "username"] as const)(
    "requires a new password when the saved %s changes",
    async (field) => {
      const user = userEvent.setup()
      renderForm(configuredOff)
      const input = screen.getByLabelText(labelPattern(t[field]))
      const replacement =
        field === "host"
          ? "smtp.replacement.example.net"
          : "new-user@example.net"

      await user.clear(input)
      await user.type(input, replacement)
      await user.click(screen.getByRole("button", { name: t.save }))

      const password = screen.getByLabelText(labelPattern(t.password))
      expect(password).toBeRequired()
      expect(screen.getByText(t.passwordRequiredHelper)).toBeInTheDocument()
      expect(saveSmtpConfiguration).not.toHaveBeenCalled()

      await user.type(password, "replacement-password")
      await user.click(screen.getByRole("button", { name: t.save }))

      await vi.waitFor(() =>
        expect(saveSmtpConfiguration).toHaveBeenCalledWith({
          host: field === "host" ? replacement : "smtp.example.net",
          port: 587,
          username:
            field === "username" ? replacement : "notifications@example.net",
          password: "replacement-password",
          securityMode: "STARTTLS",
          fromAddress: "alerts@example.net",
          fromName: "Signapse",
          configurationId: 12,
          version: 7,
        })
      )
    }
  )

  it("omits the password when saving an unchanged password for an existing configuration", async () => {
    const user = userEvent.setup()
    renderForm(configuredOff)
    await user.clear(screen.getByLabelText(labelPattern(t.host)))
    await user.type(
      screen.getByLabelText(labelPattern(t.host)),
      " smtp.example.net "
    )
    await user.clear(screen.getByLabelText(labelPattern(t.username)))
    await user.type(
      screen.getByLabelText(labelPattern(t.username)),
      " notifications@example.net "
    )

    await user.click(screen.getByRole("button", { name: t.save }))

    await vi.waitFor(() => {
      expect(saveSmtpConfiguration).toHaveBeenCalledWith({
        host: "smtp.example.net",
        port: 587,
        username: "notifications@example.net",
        securityMode: "STARTTLS",
        fromAddress: "alerts@example.net",
        fromName: "Signapse",
        configurationId: 12,
        version: 7,
      })
    })
  })

  it("keeps the entered draft after a failed Save", async () => {
    const user = userEvent.setup()
    vi.mocked(saveSmtpConfiguration).mockResolvedValue({
      success: false,
      error: "SMTP connection rejected",
    })
    renderForm(configuredOff)
    await user.clear(screen.getByLabelText(labelPattern(t.host)))
    await user.type(
      screen.getByLabelText(labelPattern(t.host)),
      "smtp.failed.example.net"
    )
    await user.type(
      screen.getByLabelText(labelPattern(t.password)),
      "replacement-password"
    )
    await user.click(screen.getByRole("button", { name: t.save }))

    await vi.waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("SMTP connection rejected")
    })
    expect(screen.getByLabelText(labelPattern(t.host))).toHaveValue(
      "smtp.failed.example.net"
    )
    expect(testSmtpConfiguration).not.toHaveBeenCalled()
  })

  it.each(["TLS handshake failed", "SMTP authentication failed"])(
    "keeps On and the draft after a saved-configuration %s error",
    async (error) => {
      const user = userEvent.setup()
      vi.mocked(saveSmtpConfiguration).mockResolvedValue({
        success: false,
        error,
      })
      const configuredOn = { ...configuredOff, enabled: true }
      renderForm(configuredOn)
      const fromName = screen.getByLabelText(labelPattern(t.fromName))
      await user.clear(fromName)
      await user.type(fromName, "Draft sender")
      await user.click(screen.getByRole("button", { name: t.save }))

      await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith(error))
      expect(fromName).toHaveValue("Draft sender")
      expect(
        screen.getByRole("switch", { name: t.deliveryToggleLabel })
      ).toHaveAttribute("aria-checked", "true")
      expect(toast.success).not.toHaveBeenCalled()
    }
  )

  it("shows the replacement configuration beside the retained draft on conflict", async () => {
    const user = userEvent.setup()
    const currentConfiguration = {
      ...configuredOff,
      configurationId: 42,
      host: "smtp.current.example.net",
      username: "current-user@example.net",
    }
    vi.mocked(getSmtpConfiguration).mockResolvedValue(currentConfiguration)
    vi.mocked(saveSmtpConfiguration)
      .mockReset()
      .mockResolvedValueOnce({
        success: false,
        error: "Configuration version is stale",
        code: SMTP_CONFIGURATION_VERSION_CONFLICT,
      })
      .mockResolvedValueOnce({
        success: true,
        data: { ...currentConfiguration, host: "smtp.draft.example.net" },
      })
    renderForm(configuredOff)
    await user.clear(screen.getByLabelText(labelPattern(t.host)))
    await user.type(
      screen.getByLabelText(labelPattern(t.host)),
      "smtp.draft.example.net"
    )
    await user.type(
      screen.getByLabelText(labelPattern(t.password)),
      "draft-secret"
    )
    await user.click(screen.getByRole("button", { name: t.save }))

    await vi.waitFor(() => {
      expect(routerRefresh).toHaveBeenCalledTimes(1)
      expect(getSmtpConfiguration).toHaveBeenCalledTimes(1)
      expect(toast.error).toHaveBeenCalledWith(
        "Configuration version is stale",
        {
          description: `${SMTP_CONFIGURATION_VERSION_CONFLICT}. ${t.conflictRecovery}`,
        }
      )
    })
    expect(screen.getByLabelText(labelPattern(t.host))).toHaveValue(
      "smtp.draft.example.net"
    )
    expect(screen.getByLabelText(labelPattern(t.password))).toHaveValue(
      "draft-secret"
    )
    expect(screen.getByText(currentConfiguration.host)).toBeInTheDocument()
    expect(toast.success).not.toHaveBeenCalled()

    await user.click(screen.getByRole("button", { name: t.save }))
    await vi.waitFor(() => {
      expect(saveSmtpConfiguration).toHaveBeenLastCalledWith({
        host: "smtp.draft.example.net",
        port: 587,
        username: "notifications@example.net",
        password: "draft-secret",
        securityMode: "STARTTLS",
        fromAddress: "alerts@example.net",
        fromName: "Signapse",
        configurationId: 42,
        version: 7,
      })
    })
  })

  it("lets the user retry loading current settings when conflict recovery fails", async () => {
    const user = userEvent.setup()
    vi.mocked(saveSmtpConfiguration).mockResolvedValue({
      success: false,
      error: "Configuration version is stale",
      code: SMTP_CONFIGURATION_VERSION_CONFLICT,
    })
    vi.mocked(getSmtpConfiguration)
      .mockRejectedValueOnce(new Error("Read failed"))
      .mockResolvedValueOnce({
        ...configuredOff,
        configurationId: 42,
        host: "smtp.current.example.net",
      })
    renderForm(configuredOff)

    await user.click(screen.getByRole("button", { name: t.save }))

    await vi.waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(t.conflictReloadError)
    })
    expect(screen.getByLabelText(labelPattern(t.host))).toHaveValue(
      "smtp.example.net"
    )
    expect(saveSmtpConfiguration).toHaveBeenCalledTimes(1)
    expect(toast.success).not.toHaveBeenCalled()

    await user.click(screen.getByRole("button", { name: t.conflictReload }))
    await vi.waitFor(() => {
      expect(screen.getByText("smtp.current.example.net")).toBeInTheDocument()
    })
    expect(screen.getByLabelText(labelPattern(t.host))).toHaveValue(
      "smtp.example.net"
    )
    expect(getSmtpConfiguration).toHaveBeenCalledTimes(2)
  })

  it.each([
    { locale: "vi" as const, dictionary: viDictionary },
    { locale: "en" as const, dictionary: enDictionary },
  ])(
    "changes delivery only after the versioned response succeeds ($locale)",
    async ({ locale, dictionary }) => {
      const user = userEvent.setup()
      const localized = dictionary.smtpConfiguration
      const enableResult =
        deferred<Awaited<ReturnType<typeof enableSmtpConfiguration>>>()
      const disableResult =
        deferred<Awaited<ReturnType<typeof disableSmtpConfiguration>>>()
      vi.mocked(enableSmtpConfiguration).mockReturnValue(enableResult.promise)
      vi.mocked(disableSmtpConfiguration).mockReturnValue(disableResult.promise)
      renderForm(configuredOff, allAccess, locale, dictionary)
      const deliverySwitch = screen.getByRole("switch", {
        name: localized.deliveryToggleLabel,
      })

      deliverySwitch.focus()
      expect(deliverySwitch).toHaveFocus()
      await user.keyboard(" ")
      expect(enableSmtpConfiguration).toHaveBeenCalledWith({
        configurationId: 12,
        version: 7,
      })
      expect(deliverySwitch).toHaveAttribute("aria-checked", "false")
      expect(deliverySwitch).toHaveAttribute("aria-disabled", "true")
      const enableStatus = screen.getByText(localized.enablePending)
      expect(enableStatus.closest('[role="status"]')).toHaveAttribute(
        "aria-live",
        "polite"
      )
      expect(enableStatus.closest('[role="status"]')).toHaveAttribute(
        "aria-atomic",
        "true"
      )
      expect(screen.getByText(localized.deliveryOff)).toBeInTheDocument()
      await user.click(deliverySwitch)
      expect(enableSmtpConfiguration).toHaveBeenCalledTimes(1)

      enableResult.resolve({
        success: true,
        data: { ...configuredOff, enabled: true, version: 8 },
      })
      await vi.waitFor(() =>
        expect(deliverySwitch).toHaveAttribute("aria-checked", "true")
      )
      expect(
        screen.queryByText(localized.enablePending)
      ).not.toBeInTheDocument()
      expect(screen.getByText(localized.deliveryOn)).toBeInTheDocument()

      await user.keyboard(" ")
      expect(disableSmtpConfiguration).toHaveBeenCalledWith({
        configurationId: 12,
        version: 8,
      })
      expect(deliverySwitch).toHaveAttribute("aria-checked", "true")
      expect(screen.getByText(localized.disablePending)).toBeInTheDocument()
      expect(screen.getByText(localized.deliveryOn)).toBeInTheDocument()

      disableResult.resolve({
        success: true,
        data: { ...configuredOff, version: 9 },
      })
      await vi.waitFor(() =>
        expect(deliverySwitch).toHaveAttribute("aria-checked", "false")
      )
      expect(
        screen.queryByText(localized.disablePending)
      ).not.toBeInTheDocument()
      expect(screen.getByText(localized.deliveryOff)).toBeInTheDocument()
    }
  )

  it("keeps the confirmed state and draft after a failed delivery toggle", async () => {
    const user = userEvent.setup()
    vi.mocked(enableSmtpConfiguration).mockResolvedValue({
      success: false,
      error: "Connection validation failed",
    })
    renderForm(configuredOff, accessWith({ update: true, toggle: true }))
    const fromName = screen.getByLabelText(labelPattern(t.fromName))
    await user.clear(fromName)
    await user.type(fromName, "Draft sender")
    await user.click(
      screen.getByRole("switch", { name: t.deliveryToggleLabel })
    )

    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Connection validation failed")
    )
    expect(fromName).toHaveValue("Draft sender")
    expect(
      screen.getByRole("switch", { name: t.deliveryToggleLabel })
    ).toHaveAttribute("aria-checked", "false")
    expect(screen.getByText(t.deliveryOff)).toBeInTheDocument()
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("reloads a replacement with the same version after a toggle conflict", async () => {
    const user = userEvent.setup()
    const replacementConfiguration = {
      ...configuredOff,
      enabled: true,
      configurationId: 42,
      host: "smtp.current.example.net",
    }
    vi.mocked(enableSmtpConfiguration).mockResolvedValue({
      success: false,
      error: "Configuration version is stale",
      code: SMTP_CONFIGURATION_VERSION_CONFLICT,
    })
    vi.mocked(getSmtpConfiguration).mockResolvedValue(replacementConfiguration)
    renderForm(configuredOff, accessWith({ update: true, toggle: true }))
    const fromName = screen.getByLabelText(labelPattern(t.fromName))
    await user.clear(fromName)
    await user.type(fromName, "Draft sender")
    await user.click(
      screen.getByRole("switch", { name: t.deliveryToggleLabel })
    )

    await vi.waitFor(() => {
      expect(getSmtpConfiguration).toHaveBeenCalledTimes(1)
      expect(routerRefresh).toHaveBeenCalledTimes(1)
    })
    expect(enableSmtpConfiguration).toHaveBeenCalledWith({
      configurationId: 12,
      version: 7,
    })
    expect(screen.getByText(t.conflictTitle)).toBeInTheDocument()
    expect(screen.getByText(replacementConfiguration.host)).toBeInTheDocument()
    expect(fromName).toHaveValue("Draft sender")
    expect(toast.error).toHaveBeenCalledWith("Configuration version is stale", {
      description: `${SMTP_CONFIGURATION_VERSION_CONFLICT}. ${t.conflictRecovery}`,
    })
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("allows the delivery switch only with toggle permission", async () => {
    const user = userEvent.setup()
    renderForm(configuredOff, accessWith({ toggle: true }))
    const deliverySwitch = screen.getByRole("switch", {
      name: t.deliveryToggleLabel,
    })

    expect(deliverySwitch).toBeEnabled()
    expect(
      screen.queryByRole("button", { name: t.save })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: t.test })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: t.delete })
    ).not.toBeInTheDocument()

    await user.click(deliverySwitch)
    expect(enableSmtpConfiguration).toHaveBeenCalledWith({
      configurationId: 12,
      version: 7,
    })
  })

  it("uses the shared destructive confirmation and versions Delete", async () => {
    const user = userEvent.setup()
    renderForm(configuredOff, accessWith({ delete: true }))

    expect(
      screen.queryByRole("button", { name: t.save })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: t.test })
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole("switch", { name: t.deliveryToggleLabel })
    ).toHaveAttribute("aria-disabled", "true")

    await user.click(screen.getByRole("button", { name: t.delete }))
    const dialog = await screen.findByRole("alertdialog")
    expect(dialog).toHaveTextContent(t.deleteDescription)
    await user.click(within(dialog).getByRole("button", { name: t.delete }))

    await vi.waitFor(() => {
      expect(deleteSmtpConfiguration).toHaveBeenCalledWith({
        configurationId: 12,
        version: 7,
      })
      expect(toast.success).toHaveBeenCalledWith(t.deleteSuccess)
    })
    expect(screen.getByLabelText(labelPattern(t.host))).toHaveValue("")
  })

  it.each(["Cancel button", "Escape"] as const)(
    "keeps the configuration and draft when Delete is canceled with %s",
    async (cancelMethod) => {
      const user = userEvent.setup()
      renderForm(configuredOff, accessWith({ update: true, delete: true }))
      const host = screen.getByLabelText(labelPattern(t.host))
      await user.clear(host)
      await user.type(host, "smtp.draft.example.net")

      const trigger = screen.getByRole("button", { name: t.delete })
      await user.click(trigger)
      const dialog = await screen.findByRole("alertdialog")
      if (cancelMethod === "Escape") {
        await user.keyboard("{Escape}")
      } else {
        await user.click(
          within(dialog).getByRole("button", {
            name: viDictionary.common.cancel,
          })
        )
      }

      await vi.waitFor(() =>
        expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
      )
      expect(host).toHaveValue("smtp.draft.example.net")
      expect(
        screen.getByRole("switch", { name: t.deliveryToggleLabel })
      ).toHaveAttribute("aria-checked", "false")
      expect(deleteSmtpConfiguration).not.toHaveBeenCalled()
      expect(toast.success).not.toHaveBeenCalled()
      if (cancelMethod === "Escape") {
        expect(document.activeElement).toBe(trigger)
      }
    }
  )

  it.each([
    { locale: "en" as const, dictionary: enDictionary },
    { locale: "vi" as const, dictionary: viDictionary },
  ])(
    "disables Delete and explains how to turn delivery off in $locale",
    ({ locale, dictionary }) => {
      const copy = dictionary.smtpConfiguration
      renderForm(
        { ...configuredOff, enabled: true },
        accessWith({ delete: true }),
        locale,
        dictionary
      )

      expect(screen.getByRole("button", { name: copy.delete })).toBeDisabled()
      expect(screen.getByText(copy.deleteEnabledHelper)).toBeInTheDocument()
      expect(deleteSmtpConfiguration).not.toHaveBeenCalled()
    }
  )

  it("does not expose Delete without delete permission", () => {
    renderForm(configuredOff, accessWith({ update: true }))

    expect(screen.getByRole("button", { name: t.save })).toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: t.delete })
    ).not.toBeInTheDocument()
    expect(deleteSmtpConfiguration).not.toHaveBeenCalled()
  })

  it("keeps configuration and draft after a failed Delete", async () => {
    const user = userEvent.setup()
    vi.mocked(deleteSmtpConfiguration).mockResolvedValue({
      success: false,
      error: "Delete was rejected",
    })
    renderForm(configuredOff, accessWith({ update: true, delete: true }))
    const host = screen.getByLabelText(labelPattern(t.host))
    await user.clear(host)
    await user.type(host, "smtp.draft.example.net")

    await user.click(screen.getByRole("button", { name: t.delete }))
    const dialog = await screen.findByRole("alertdialog")
    await user.click(within(dialog).getByRole("button", { name: t.delete }))

    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Delete was rejected")
    )
    expect(screen.getByRole("alertdialog")).toBeInTheDocument()
    expect(toast.success).not.toHaveBeenCalled()
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: viDictionary.common.cancel,
      })
    )
    await vi.waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
    )
    expect(host).toHaveValue("smtp.draft.example.net")
    expect(
      screen.getByRole("switch", { name: t.deliveryToggleLabel })
    ).toHaveAttribute("aria-checked", "false")
  })

  it("closes a stale Delete confirmation and requires renewed confirmation after reload", async () => {
    const user = userEvent.setup()
    const replacement = {
      ...configuredOff,
      configurationId: 42,
      version: configuredOff.version,
      host: "smtp.recreated.example.net",
    }
    vi.mocked(getSmtpConfiguration).mockResolvedValue(replacement)
    vi.mocked(deleteSmtpConfiguration)
      .mockResolvedValueOnce({
        success: false,
        error: "Configuration changed elsewhere",
        code: SMTP_CONFIGURATION_VERSION_CONFLICT,
      })
      .mockResolvedValueOnce({ success: true, data: undefined })
    renderForm(configuredOff, accessWith({ update: true, delete: true }))
    const host = screen.getByLabelText(labelPattern(t.host))
    await user.clear(host)
    await user.type(host, "smtp.draft.example.net")

    await user.click(screen.getByRole("button", { name: t.delete }))
    const dialog = await screen.findByRole("alertdialog")
    await user.click(within(dialog).getByRole("button", { name: t.delete }))

    await vi.waitFor(() => {
      expect(screen.getByText(replacement.host)).toBeInTheDocument()
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
      expect(document.activeElement).toBe(
        screen.getByRole("heading", { name: t.conflictTitle })
      )
    })
    expect(host).toHaveValue("smtp.draft.example.net")
    expect(deleteSmtpConfiguration).toHaveBeenCalledTimes(1)
    expect(deleteSmtpConfiguration).toHaveBeenLastCalledWith({
      configurationId: configuredOff.configurationId,
      version: configuredOff.version,
    })
    expect(toast.success).not.toHaveBeenCalled()

    await user.click(screen.getByRole("button", { name: t.delete }))
    const renewedDialog = await screen.findByRole("alertdialog")
    await user.click(
      within(renewedDialog).getByRole("button", { name: t.delete })
    )

    await vi.waitFor(() =>
      expect(deleteSmtpConfiguration).toHaveBeenCalledTimes(2)
    )
    expect(deleteSmtpConfiguration).toHaveBeenLastCalledWith({
      configurationId: replacement.configurationId,
      version: replacement.version,
    })
  })

  it("renders data read-only without exposing management controls or a password input", () => {
    renderForm(configuredOff, noAccess)

    expect(screen.getByLabelText(labelPattern(t.host))).toBeDisabled()
    expect(
      screen.queryByLabelText(labelPattern(t.password))
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: t.save })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: t.test })
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole("switch", { name: t.deliveryToggleLabel })
    ).toHaveAttribute("aria-disabled", "true")
    expect(screen.getByText(t.readOnly)).toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: t.delete })
    ).not.toBeInTheDocument()
    expect(saveSmtpConfiguration).not.toHaveBeenCalled()
    expect(enableSmtpConfiguration).not.toHaveBeenCalled()
  })
})
