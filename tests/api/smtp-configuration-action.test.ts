import { beforeEach, describe, expect, it, vi } from "vitest"

const { testDictionary } = vi.hoisted(() => ({
  testDictionary: {
    smtpConfiguration: {
      responseInvalid: "SMTP response invalid",
      saveError: "Save failed",
      testError: "Test failed",
      enableError: "Enable failed",
      disableError: "Disable failed",
      deleteError: "Delete failed",
      validation: {
        hostRequired: "Host required",
        portRequired: "Port required",
        portInteger: "Port must be an integer",
        portRange: "Port must be from 1 to 65535",
        usernameRequired: "Username required",
        fromAddressRequired: "Sender email required",
        fromAddressInvalid: "Sender email invalid",
        passwordRequired: "Password required",
        passwordBlank: "Leave the saved password blank",
        versionRequired: "Version required",
        invalidRequest: "Request invalid",
      },
    },
  },
}))

vi.mock("@/app/api/auth/action", () => ({
  fetchAuthenticated: vi.fn(),
}))

vi.mock("@/app/lib/i18n/dictionaries", () => ({
  getDictionary: vi.fn(async () => testDictionary),
}))

vi.mock("@/app/lib/i18n/server", () => ({
  getRequestLocale: vi.fn(async () => "en"),
}))

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}))

import { fetchAuthenticated } from "@/app/api/auth/action"
import {
  deleteSmtpConfiguration,
  disableSmtpConfiguration,
  enableSmtpConfiguration,
  getSmtpConfiguration,
  saveSmtpConfiguration,
  testSmtpConfiguration,
} from "@/app/api/smtp-configuration/action"
import { SMTP_CONFIGURATION_VERSION_CONFLICT } from "@/app/lib/smtp-configuration/definitions"
import { revalidatePath } from "next/cache"

const configuration = {
  configured: true,
  enabled: false,
  passwordConfigured: true,
  configurationId: 12,
  version: 7,
  host: "smtp.example.net",
  port: 587,
  username: "notifications@example.net",
  securityMode: "STARTTLS" as const,
  fromAddress: "alerts@example.net",
  fromName: "Signapse",
}

const draft = {
  host: "smtp.example.net",
  port: 587,
  username: "notifications@example.net",
  securityMode: "STARTTLS" as const,
  fromAddress: "alerts@example.net",
  fromName: "Signapse",
}

describe("SMTP configuration authenticated actions", () => {
  beforeEach(() => {
    vi.mocked(fetchAuthenticated).mockReset()
    vi.mocked(revalidatePath).mockReset()
  })

  it("loads typed status and strips any returned credential fields", async () => {
    vi.mocked(fetchAuthenticated).mockResolvedValue({
      ...configuration,
      password: "must-not-reach-the-client",
      encryptedPassword: "encrypted-secret",
    })

    await expect(getSmtpConfiguration()).resolves.toEqual(configuration)
    expect(fetchAuthenticated).toHaveBeenCalledWith("/smtp-configuration")
  })

  it("loads an unconfigured status when the backend omits audit timestamps", async () => {
    const unconfigured = {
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
    vi.mocked(fetchAuthenticated).mockResolvedValue(unconfigured)

    await expect(getSmtpConfiguration()).resolves.toEqual(unconfigured)
  })

  it("rejects a status response that omits OpenAPI-required nullable properties", async () => {
    vi.mocked(fetchAuthenticated).mockResolvedValue({
      ...configuration,
      configurationId: undefined,
    })

    await expect(getSmtpConfiguration()).rejects.toThrow(
      "SMTP response invalid"
    )
  })

  it("rejects whitespace-only required request fields before sending", async () => {
    await expect(
      saveSmtpConfiguration({
        ...draft,
        host: "   ",
        username: " \t ",
        fromAddress: " \n ",
        password: "new-password",
      })
    ).resolves.toEqual({ success: false, error: "Host required" })

    expect(fetchAuthenticated).not.toHaveBeenCalled()
  })

  it("saves the update draft with its identity and omits an empty password", async () => {
    vi.mocked(fetchAuthenticated).mockResolvedValue(configuration)

    await expect(
      saveSmtpConfiguration({ ...draft, configurationId: 12, version: 7 })
    ).resolves.toEqual({ success: true, data: configuration })

    expect(fetchAuthenticated).toHaveBeenCalledWith("/smtp-configuration", {
      method: "PUT",
      body: JSON.stringify({ ...draft, configurationId: 12, version: 7 }),
    })
    expect(revalidatePath).toHaveBeenCalledWith("/email-delivery")
  })

  it("rejects an update with only half of the configuration identity", async () => {
    await expect(
      saveSmtpConfiguration({ ...draft, configurationId: 12 })
    ).resolves.toEqual({ success: false, error: "Version required" })

    expect(fetchAuthenticated).not.toHaveBeenCalled()
  })

  it("rejects an explicitly empty password instead of sending it to the API", async () => {
    await expect(
      saveSmtpConfiguration({
        ...draft,
        configurationId: 12,
        version: 7,
        password: "",
      })
    ).resolves.toEqual({
      success: false,
      error: "Leave the saved password blank",
    })

    expect(fetchAuthenticated).not.toHaveBeenCalled()
  })

  it("trims the fields the API trims before sending a Save request", async () => {
    vi.mocked(fetchAuthenticated).mockResolvedValue(configuration)

    await saveSmtpConfiguration({
      ...draft,
      configurationId: 12,
      version: 7,
      host: " smtp.example.net ",
      username: " notifications@example.net ",
      fromAddress: " alerts@example.net ",
      fromName: " Signapse ",
      password: " keep surrounding spaces ",
    })

    expect(fetchAuthenticated).toHaveBeenCalledWith("/smtp-configuration", {
      method: "PUT",
      body: JSON.stringify({
        host: draft.host,
        port: draft.port,
        username: draft.username,
        password: " keep surrounding spaces ",
        securityMode: draft.securityMode,
        fromAddress: draft.fromAddress,
        fromName: draft.fromName,
        configurationId: 12,
        version: 7,
      }),
    })
  })

  it("tests the current draft without saving or adding a recipient", async () => {
    vi.mocked(fetchAuthenticated).mockResolvedValue(undefined)

    await expect(
      testSmtpConfiguration({ ...draft, password: "new-password", version: 7 })
    ).resolves.toEqual({ success: true, data: undefined })

    expect(fetchAuthenticated).toHaveBeenCalledWith(
      "/smtp-configuration/test",
      expect.objectContaining({ method: "POST" })
    )
    const [, options] = vi.mocked(fetchAuthenticated).mock.calls[0] as [
      string,
      RequestInit,
    ]
    expect(JSON.parse(options.body as string)).toEqual({
      ...draft,
      password: "new-password",
      version: 7,
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it("returns test transport failures without treating them as success", async () => {
    vi.mocked(fetchAuthenticated).mockRejectedValue(
      new Error("TLS handshake failed")
    )

    await expect(
      testSmtpConfiguration({ ...draft, version: 7 })
    ).resolves.toEqual({ success: false, error: "TLS handshake failed" })

    expect(fetchAuthenticated).toHaveBeenCalledWith(
      "/smtp-configuration/test",
      expect.objectContaining({ method: "POST" })
    )
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it("sends the current identity and version for enable, disable, and delete", async () => {
    vi.mocked(fetchAuthenticated)
      .mockResolvedValueOnce({ ...configuration, enabled: true, version: 8 })
      .mockResolvedValueOnce({ ...configuration, version: 9 })
      .mockResolvedValueOnce(undefined)

    await expect(
      enableSmtpConfiguration({ configurationId: 12, version: 7 })
    ).resolves.toMatchObject({
      success: true,
      data: { enabled: true, version: 8 },
    })
    await expect(
      disableSmtpConfiguration({ configurationId: 12, version: 8 })
    ).resolves.toMatchObject({
      success: true,
      data: { enabled: false, version: 9 },
    })
    await expect(
      deleteSmtpConfiguration({ configurationId: 12, version: 9 })
    ).resolves.toEqual({
      success: true,
      data: undefined,
    })

    expect(fetchAuthenticated).toHaveBeenNthCalledWith(
      1,
      "/smtp-configuration/enable",
      {
        method: "POST",
        body: JSON.stringify({ configurationId: 12, version: 7 }),
      }
    )
    expect(fetchAuthenticated).toHaveBeenNthCalledWith(
      2,
      "/smtp-configuration/disable",
      {
        method: "POST",
        body: JSON.stringify({ configurationId: 12, version: 8 }),
      }
    )
    expect(fetchAuthenticated).toHaveBeenNthCalledWith(
      3,
      "/smtp-configuration",
      {
        method: "DELETE",
        body: JSON.stringify({ configurationId: 12, version: 9 }),
      }
    )
  })

  it.each([
    ["enable", enableSmtpConfiguration, "/smtp-configuration/enable"],
    ["disable", disableSmtpConfiguration, "/smtp-configuration/disable"],
  ])(
    "returns conflict and upstream failures without success for %s",
    async (_action, action, path) => {
      const request = { configurationId: 12, version: 7 }
      const conflict = Object.assign(
        new Error("The SMTP configuration changed; reload its version."),
        { status: 409, code: SMTP_CONFIGURATION_VERSION_CONFLICT }
      )
      vi.mocked(fetchAuthenticated).mockRejectedValueOnce(conflict)

      await expect(action(request)).resolves.toEqual({
        success: false,
        error: conflict.message,
        code: SMTP_CONFIGURATION_VERSION_CONFLICT,
      })
      expect(fetchAuthenticated).toHaveBeenNthCalledWith(1, path, {
        method: "POST",
        body: JSON.stringify(request),
      })

      const upstreamFailure = Object.assign(
        new Error("SMTP transport validation failed"),
        { status: 502 }
      )
      vi.mocked(fetchAuthenticated).mockRejectedValueOnce(upstreamFailure)

      await expect(action(request)).resolves.toEqual({
        success: false,
        error: upstreamFailure.message,
      })
      expect(fetchAuthenticated).toHaveBeenNthCalledWith(2, path, {
        method: "POST",
        body: JSON.stringify(request),
      })
      expect(revalidatePath).not.toHaveBeenCalled()
    }
  )

  it("rejects an invalid port before sending any request", async () => {
    await expect(
      saveSmtpConfiguration({
        ...draft,
        port: 65536,
        password: "new-password",
      })
    ).resolves.toEqual({
      success: false,
      error: "Port must be from 1 to 65535",
    })
    expect(fetchAuthenticated).not.toHaveBeenCalled()
  })

  it.each([1, 65535])("accepts port boundary %i", async (port) => {
    vi.mocked(fetchAuthenticated).mockResolvedValue(configuration)

    await expect(
      saveSmtpConfiguration({ ...draft, port, password: "new-password" })
    ).resolves.toMatchObject({ success: true })

    expect(fetchAuthenticated).toHaveBeenCalledWith(
      "/smtp-configuration",
      expect.objectContaining({
        body: expect.stringContaining(`"port":${port}`),
      })
    )
  })

  it("preserves the backend conflict code for draft recovery", async () => {
    vi.mocked(fetchAuthenticated).mockRejectedValue(
      Object.assign(new Error("Configuration changed elsewhere"), {
        code: SMTP_CONFIGURATION_VERSION_CONFLICT,
      })
    )

    await expect(
      saveSmtpConfiguration({ ...draft, configurationId: 12, version: 7 })
    ).resolves.toEqual({
      success: false,
      error: "Configuration changed elsewhere",
      code: SMTP_CONFIGURATION_VERSION_CONFLICT,
    })
  })

  it("preserves Delete conflicts without revalidating as a success", async () => {
    vi.mocked(fetchAuthenticated).mockRejectedValue(
      Object.assign(new Error("Configuration changed elsewhere"), {
        code: SMTP_CONFIGURATION_VERSION_CONFLICT,
      })
    )

    await expect(
      deleteSmtpConfiguration({ configurationId: 12, version: 7 })
    ).resolves.toEqual({
      success: false,
      error: "Configuration changed elsewhere",
      code: SMTP_CONFIGURATION_VERSION_CONFLICT,
    })
    expect(fetchAuthenticated).toHaveBeenCalledWith("/smtp-configuration", {
      method: "DELETE",
      body: JSON.stringify({ configurationId: 12, version: 7 }),
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})
