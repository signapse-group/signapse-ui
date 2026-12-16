import { afterEach, beforeEach, expect, it, vi } from "vitest"
import type { SlateEditor } from "platejs"

const { configureImagePlugin, insertImage } = vi.hoisted(() => ({
  configureImagePlugin: vi.fn((config: unknown) => config),
  insertImage: vi.fn(),
}))

vi.mock("@platejs/media", () => ({ insertImage }))
vi.mock("@platejs/media/react", () => ({
  ImagePlugin: { configure: configureImagePlugin },
}))
vi.mock("@/components/ui/media-preview-dialog", () => ({
  MediaPreviewDialog: () => null,
}))
vi.mock("@/components/personal-note-image-element", () => ({
  PersonalNoteImageElement: () => null,
}))

import {
  insertPersonalNoteImagesFromPaste,
  PersonalNoteImageKit,
} from "@/components/editor/plugins/personal-note-image-kit"

const readers: DeferredFileReader[] = []

class DeferredFileReader {
  result: string | ArrayBuffer | null = null
  error: DOMException | null = null
  private loadListener?: EventListener
  private errorListener?: EventListener

  addEventListener(type: string, listener: EventListenerOrEventListenerObject) {
    const callback =
      typeof listener === "function" ? listener : listener.handleEvent.bind(listener)
    if (type === "load") this.loadListener = callback
    if (type === "error") this.errorListener = callback
  }

  readAsDataURL() {
    readers.push(this)
  }

  finish(result: string) {
    this.result = result
    this.loadListener?.(new Event("load"))
  }

  fail(error: DOMException) {
    this.error = error
    this.errorListener?.(new Event("error"))
  }
}

beforeEach(() => {
  readers.length = 0
  insertImage.mockReset()
})

afterEach(() => vi.unstubAllGlobals())

it("waits for each clipboard image read before inserting it in paste order", async () => {
  vi.stubGlobal("FileReader", DeferredFileReader)
  const editor = {} as SlateEditor
  const first = new File(["first"], "first.png", { type: "image/png" })
  const second = new File(["second"], "second.jpg", { type: "image/jpeg" })
  const paste = insertPersonalNoteImagesFromPaste(editor, [first, second])

  expect(readers).toHaveLength(1)
  expect(insertImage).not.toHaveBeenCalled()

  readers[0].finish("data:image/png;base64,first")
  await vi.waitFor(() => expect(readers).toHaveLength(2))
  expect(insertImage).toHaveBeenCalledExactlyOnceWith(
    editor,
    "data:image/png;base64,first"
  )

  readers[1].finish("data:image/jpeg;base64,second")
  await paste
  expect(insertImage).toHaveBeenNthCalledWith(
    2,
    editor,
    "data:image/jpeg;base64,second"
  )
})

it("disables the editor plugin's untracked asynchronous paste handler", () => {
  expect(PersonalNoteImageKit[0]).toMatchObject({
    options: { disableUploadInsert: true },
  })
  expect(PersonalNoteImageKit).toHaveLength(1)
})
