"use server"

import { getLanguages } from "@/app/api/languages/action"
import { getTemplateVariables } from "@/app/api/telegram/templates"
import { isSelectableLanguage } from "@/app/lib/languages/definitions"

// Reload only editor resources. Refreshing the entire route after a failed
// identity lookup can unmount an editor with unsaved work.
export async function loadEditorCatalog(accountId: number) {
  const variables = await getTemplateVariables(accountId)
  if ("errorCode" in variables)
    return { variables: null, languages: null, errorCode: variables.errorCode }
  const languages = await getLanguages()
    .then((catalog) =>
      catalog.languages.filter(isSelectableLanguage).map((language) => ({
        key: language.isoCode,
        label: language.name || language.isoCode,
      }))
    )
    .catch(() => null)
  return { variables: variables.data, languages }
}
