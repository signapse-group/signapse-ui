// @vitest-environment jsdom
import { expect, it, vi } from "vitest"
import { createPlateEditor } from "platejs/react"
import { getTemplate, saveDraft } from "@/app/api/telegram/templates"
import { ComposerTokenPlugin } from "@/app/[lang]/(main)/telegram/templates/editor/composer"
import {
  toValue,
  fromValue,
  record,
} from "@/app/[lang]/(main)/telegram/templates/editor/composer-value"
// Unmodified signapse@14a5bbb5 src/main/resources/telegram/template-starters.json.
import catalog from "../fixtures/telegram-template-starters.json"

const transport = vi.hoisted(() => vi.fn())
vi.mock("@/app/api/auth/action", () => ({
  fetchAuthenticatedWithStatus: transport,
}))
vi.mock("@/app/lib/permissions-server", () => ({
  getCurrentMe: async () => ({
    id: 7,
    permissions: ["telegram-template:read", "telegram-template:update"],
  }),
}))

it.each(catalog)(
  "reads, edits and saves $key $content.language while retaining legacy AI and publication settings",
  async ({ content }) => {
    const detail = {
      content,
      id: 12,
      status: "DRAFT",
      revision: 5,
      lastModifiedDate: "2026-12-31T05:00:00Z",
      schedules: [],
    }
    transport.mockResolvedValueOnce({ status: 200, data: detail })
    const loaded = await getTemplate(7, 12)
    if ("errorCode" in loaded) throw new Error(loaded.errorCode)
    const current = loaded.data.content
    const blocks = current.configuration?.blocks
    if (!Array.isArray(blocks)) throw new Error("Missing blocks")
    const editor = createPlateEditor({
      plugins: [ComposerTokenPlugin],
      value: toValue(blocks),
    })
    const ids = new Map<string, string>()
    expect(fromValue(editor.children, ids)).toStrictEqual(
      content.configuration.blocks
    )
    const first = editor.children[0].children.findIndex(
      ({ source }) => record(source) && source.type === "TEXT"
    )
    const prefix = "  📌 Giá / Price\n"
    editor.tf.select({ path: [0, first], offset: 0 })
    editor.tf.insertText(prefix)
    const expected = structuredClone(content)
    const title = expected.configuration.blocks.find((b) => b.type === "TEXT")
    if (!title?.text) throw new Error("Missing fixed text")
    title.text = prefix + title.text
    const next = {
      ...current,
      configuration: {
        ...current.configuration,
        blocks: fromValue(editor.children, ids),
      },
    }
    transport.mockResolvedValueOnce({
      status: 200,
      data: { ...detail, content: expected, revision: 6 },
    })
    expect(await saveDraft(7, 12, loaded.data.revision, next)).toMatchObject({
      data: { revision: 6 },
    })
    const [path, request] = transport.mock.calls.at(-1)!
    expect(path).toBe("/telegram/analysis-templates/12/draft?revision=5")
    expect(request.method).toBe("PUT")
    // Compare every field including legacy id/sources pairs, conditions and fallbacks.
    expect(JSON.parse(request.body)).toStrictEqual(expected)
  }
)
