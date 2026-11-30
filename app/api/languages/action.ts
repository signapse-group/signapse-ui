"use server"

import { fetchAuthenticated } from "@/app/api/auth/action"
import { LanguageCatalogResponseSchema } from "@/app/lib/languages/definitions"

export async function getLanguages() {
  const response = await fetchAuthenticated<unknown>("/languages")

  return LanguageCatalogResponseSchema.parse(response)
}

export async function getSystemDefaultLanguage() {
  // A blank header asks the catalog for the system default, not the UI locale.
  const response = await fetchAuthenticated<unknown>("/languages", {
    headers: { "Accept-Language": "" },
  })

  return LanguageCatalogResponseSchema.parse(response).currentLanguage
}
