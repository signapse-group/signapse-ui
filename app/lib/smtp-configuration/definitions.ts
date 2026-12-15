import { z } from "zod"

export const smtpSecurityModeSchema = z.enum(["STARTTLS", "TLS"])
export const SMTP_CONFIGURATION_VERSION_CONFLICT =
  "SMTP_CONFIGURATION_VERSION_CONFLICT"

export type SmtpSecurityMode = z.infer<typeof smtpSecurityModeSchema>

export interface SmtpConfigurationResponse {
  configured: boolean
  enabled: boolean
  passwordConfigured: boolean
  configurationId: number | null
  version: number | null
  host: string | null
  port: number | null
  username: string | null
  securityMode: SmtpSecurityMode | null
  fromAddress: string | null
  fromName: string | null
  createdDate?: string
  lastModifiedDate?: string
}

export interface SmtpConfigurationRequest {
  host: string
  port: number
  username: string
  password?: string
  securityMode: SmtpSecurityMode
  fromAddress: string
  fromName?: string
  version?: number
}

export interface SmtpConfigurationUpdateRequest extends SmtpConfigurationRequest {
  configurationId?: number
}

export interface SmtpConfigurationVersionRequest {
  configurationId: number
  version: number
}

export type SmtpConfigurationActionResult<T = void> =
  { success: true; data: T } | { success: false; error: string; code?: string }

export interface SmtpConfigurationValidationMessages {
  hostRequired: string
  portRequired: string
  portInteger: string
  portRange: string
  usernameRequired: string
  fromAddressRequired: string
  fromAddressInvalid: string
  passwordRequired: string
  passwordBlank: string
  versionRequired: string
  invalidRequest: string
}

function getSmtpConfigurationRequestFields(
  messages: SmtpConfigurationValidationMessages
) {
  return {
    host: z.string().trim().min(1, { error: messages.hostRequired }),
    port: z
      .number({ error: messages.portRequired })
      .int({ error: messages.portInteger })
      .min(1, { error: messages.portRange })
      .max(65535, { error: messages.portRange }),
    username: z.string().trim().min(1, { error: messages.usernameRequired }),
    password: z.string().min(1, { error: messages.passwordBlank }).optional(),
    securityMode: smtpSecurityModeSchema,
    fromAddress: z
      .string()
      .trim()
      .min(1, { error: messages.fromAddressRequired })
      .pipe(z.email({ error: messages.fromAddressInvalid })),
    fromName: z.string().trim().optional(),
  }
}

export function getSmtpConfigurationRequestSchema(
  messages: SmtpConfigurationValidationMessages,
  options: { requirePassword?: boolean } = {}
) {
  const schema = z
    .object({
      ...getSmtpConfigurationRequestFields(messages),
      version: z.number().int().optional(),
    })
    .strict()

  if (!options.requirePassword) return schema

  return schema.superRefine((request, context) => {
    if (request.password === undefined) {
      context.addIssue({
        code: "custom",
        path: ["password"],
        message: messages.passwordRequired,
      })
    }
  })
}

export function getSmtpConfigurationUpdateRequestSchema(
  messages: SmtpConfigurationValidationMessages,
  options: { requirePassword?: boolean } = {}
) {
  const schema = z
    .object({
      ...getSmtpConfigurationRequestFields(messages),
      configurationId: z.number().int().optional(),
      version: z.number().int().optional(),
    })
    .strict()

  return schema.superRefine((request, context) => {
    if (
      (request.configurationId === undefined) !==
      (request.version === undefined)
    ) {
      context.addIssue({
        code: "custom",
        path: [
          request.configurationId === undefined ? "configurationId" : "version",
        ],
        message: messages.versionRequired,
      })
    }

    if (options.requirePassword && request.password === undefined) {
      context.addIssue({
        code: "custom",
        path: ["password"],
        message: messages.passwordRequired,
      })
    }
  })
}

export function getSmtpConfigurationVersionRequestSchema(
  messages: SmtpConfigurationValidationMessages
) {
  return z.object({
    configurationId: z.number({ error: messages.versionRequired }).int(),
    version: z.number({ error: messages.versionRequired }).int(),
  })
}

export const smtpConfigurationResponseSchema = z.object({
  configured: z.boolean(),
  enabled: z.boolean(),
  passwordConfigured: z.boolean(),
  configurationId: z.number().int().nullable(),
  version: z.number().int().nullable(),
  host: z.string().nullable(),
  port: z.number().int().nullable(),
  username: z.string().nullable(),
  securityMode: smtpSecurityModeSchema.nullable(),
  fromAddress: z.string().nullable(),
  fromName: z.string().nullable(),
  createdDate: z.iso.datetime({ offset: true }).optional(),
  lastModifiedDate: z.iso.datetime({ offset: true }).optional(),
})
