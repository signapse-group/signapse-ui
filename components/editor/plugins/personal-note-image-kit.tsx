"use client"

import { insertImage } from "@platejs/media"
import { ImagePlugin } from "@platejs/media/react"
import type { SlateEditor } from "platejs"

import { MediaPreviewDialog } from "@/components/ui/media-preview-dialog"
import { PersonalNoteImageElement } from "@/components/personal-note-image-element"

function readImageAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.addEventListener(
      "load",
      () => {
        if (typeof reader.result === "string") {
          resolve(reader.result)
        } else {
          reject(new Error("Could not read image data."))
        }
      },
      { once: true }
    )
    reader.addEventListener(
      "error",
      () => reject(reader.error ?? new Error("Could not read image data.")),
      { once: true }
    )
    reader.readAsDataURL(file)
  })
}

export async function insertPersonalNoteImagesFromPaste(
  editor: SlateEditor,
  files: File[]
) {
  for (const file of files) {
    if (!file.type.startsWith("image/")) continue
    insertImage(editor, await readImageAsDataUrl(file))
  }
}

export const PersonalNoteImageKit = [
  ImagePlugin.configure({
    options: { disableUploadInsert: true },
    render: {
      afterEditable: MediaPreviewDialog,
      node: PersonalNoteImageElement,
    },
  }),
]
