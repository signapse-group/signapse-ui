import { isPersonalNoteContentMeaningful } from "@/app/lib/personal-notes/content"
import type { PersonalNoteResponse } from "@/app/lib/personal-notes/definitions"
import type { Value } from "platejs"

export type PersonalNoteSaveStatus =
  | "idle"
  | "dirty"
  | "saving"
  | "saved"
  | "error"

export type PersonalNoteSaveResult =
  | { success: true; data: PersonalNoteResponse }
  | {
      success: false
      error?: string
      imageIndex?: number
      unsupportedVersion?: boolean
      clientValidation?: boolean
    }

interface PersonalNoteSaveFailure {
  imageIndex?: number
  unsupportedVersion?: boolean
  clientValidation?: boolean
}

interface PersonalNoteAutosaveOptions {
  noteId: number | null
  onSaved: (note: PersonalNoteResponse, latestContent: Value) => void
  onStatusChange: (
    status: PersonalNoteSaveStatus,
    error?: string,
    failure?: PersonalNoteSaveFailure
  ) => void
  persist: (
    noteId: number | null,
    content: Value
  ) => Promise<PersonalNoteSaveResult>
  shouldSave?: (noteId: number | null, content: Value) => boolean
}

export function createPersonalNoteAutosave({
  noteId: initialNoteId,
  onSaved,
  onStatusChange,
  persist,
  shouldSave = (_noteId, content) => isPersonalNoteContentMeaningful(content),
}: PersonalNoteAutosaveOptions) {
  let noteId = initialNoteId
  let revision = 0
  let savedRevision = 0
  let latestContent: Value | null = null
  let drainPromise: Promise<boolean> | null = null

  async function drain() {
    while (latestContent && savedRevision < revision) {
      if (!shouldSave(noteId, latestContent)) {
        savedRevision = revision
        onStatusChange("idle")
        return true
      }

      const targetRevision = revision
      const targetContent = latestContent
      onStatusChange("saving")

      let result: PersonalNoteSaveResult
      try {
        result = await persist(noteId, targetContent)
      } catch {
        onStatusChange("error")
        return false
      }

      if (!result.success) {
        onStatusChange("error", result.error, {
          imageIndex: result.imageIndex,
          unsupportedVersion: result.unsupportedVersion,
          clientValidation: result.clientValidation,
        })
        return false
      }

      noteId = result.data.id
      savedRevision = targetRevision
      onSaved(result.data, latestContent ?? targetContent)
    }

    onStatusChange("saved")
    return true
  }

  return {
    change(content: Value) {
      latestContent = content
      revision += 1
      if (!shouldSave(noteId, content)) {
        savedRevision = revision
        onStatusChange("idle")
        return
      }

      if (!drainPromise) {
        onStatusChange("dirty")
      }
    },
    flush() {
      if (savedRevision === revision) {
        return Promise.resolve(true)
      }

      if (!drainPromise) {
        drainPromise = drain().finally(() => {
          drainPromise = null
        })
      }

      return drainPromise
    },
    hasDirtyChanges() {
      return savedRevision < revision
    },
  }
}
