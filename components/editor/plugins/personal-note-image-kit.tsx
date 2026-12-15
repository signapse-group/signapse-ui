"use client"

import { ImagePlugin } from "@platejs/media/react"

import { MediaPreviewDialog } from "@/components/ui/media-preview-dialog"
import { PersonalNoteImageElement } from "@/components/personal-note-image-element"

export const PersonalNoteImageKit = [
  ImagePlugin.configure({
    options: { disableUploadInsert: false },
    render: {
      afterEditable: MediaPreviewDialog,
      node: PersonalNoteImageElement,
    },
  }),
]
