"use client"

import * as React from "react"

import { KEYS, type Value } from "platejs"
import { BlockPlaceholderPlugin, Plate, usePlateEditor } from "platejs/react"

import {
  isPersonalNoteSavedImageId,
  personalNoteUploadImagePath,
} from "@/app/lib/personal-notes/content"
import { EditorKit } from "@/components/editor/editor-kit"
import { PersonalNoteImageKit } from "@/components/editor/plugins/personal-note-image-kit"
import { getPersonalNotesImagePlugin } from "@/components/editor/plugins/media-kit"
import { PersonalNoteImageUploadErrorContext } from "@/components/personal-note-image-element"
import { insertPersonalNoteImagesFromPaste } from "@/components/editor/plugins/personal-note-image-kit"
import {
  EditorModeProvider,
  type EditorMode,
} from "@/components/editor/editor-mode"
import { Editor, EditorContainer } from "@/components/ui/editor"

interface PlateEditorProps {
  bodyPlaceholder?: string
  containerClassName?: string
  editorClassName?: string
  editorAriaDescribedBy?: string
  editorAriaInvalid?: boolean
  editorId?: string
  imageUpload?: (
    dataUrl: ArrayBuffer | string
  ) => ArrayBuffer | Promise<ArrayBuffer | string> | string
  mode?: EditorMode
  initialValue: Value
  imageUploadErrorIndex?: number | null
  onFailedImageRemoved?: () => void
  onRetryImageUpload?: () => void
  onValueChange?: (value: Value) => void
  personalNoteImages?: boolean
  pendingImagePastesRef?: React.MutableRefObject<Set<Promise<void>>>
  saveInProgressRef?: React.MutableRefObject<boolean>
  readOnly?: boolean
}

function nodeAtPath(content: unknown, path: number[]): unknown {
  let node = content
  for (const index of path) {
    if (!Array.isArray(node)) return null
    node = node[index]
  }
  return node
}

function imageSource(node: unknown): string | null {
  if (typeof node !== "object" || node === null || Array.isArray(node)) {
    return null
  }

  const record = node as Record<string, unknown>
  if (typeof record.url === "string") return record.url
  return typeof record.src === "string" ? record.src : null
}

function isFailedImageNode(
  node: unknown,
  failedImage: { node: unknown; source: string | null }
) {
  if (
    typeof node !== "object" ||
    node === null ||
    Array.isArray(node) ||
    (node as Record<string, unknown>).type !== "img" ||
    isPersonalNoteSavedImageId((node as Record<string, unknown>).imageId)
  ) {
    return false
  }

  return failedImage.source !== null
    ? imageSource(node) === failedImage.source
    : node === failedImage.node
}

export function PlateEditor({
  bodyPlaceholder,
  containerClassName,
  editorAriaDescribedBy,
  editorAriaInvalid,
  editorId,
  editorClassName,
  imageUpload,
  mode = "default",
  initialValue,
  imageUploadErrorIndex = null,
  onFailedImageRemoved,
  onRetryImageUpload,
  onValueChange,
  personalNoteImages = false,
  pendingImagePastesRef,
  saveInProgressRef,
  readOnly = false,
}: PlateEditorProps) {
  const imagePlugin = React.useMemo(
    () => (imageUpload ? getPersonalNotesImagePlugin(imageUpload) : null),
    [imageUpload]
  )
  const plugins = React.useMemo(() => {
    if (personalNoteImages) {
      return [
        ...EditorKit.filter((plugin) => plugin.key !== KEYS.img),
        ...PersonalNoteImageKit,
      ]
    }

    return imagePlugin
      ? EditorKit.map((plugin) =>
          plugin.key === KEYS.img ? imagePlugin : plugin
        )
      : EditorKit
  }, [imagePlugin, personalNoteImages])
  const editor = usePlateEditor(
    {
      id: editorId,
      plugins: [
        ...plugins,
        BlockPlaceholderPlugin.configure({
          options: {
            className:
              "before:absolute before:cursor-text before:text-muted-foreground/80 before:content-[attr(placeholder)]",
            ...(bodyPlaceholder && {
              placeholders: {
                [KEYS.p]: bodyPlaceholder,
              },
            }),
          },
        }),
      ],
      value: initialValue,
    },
    [bodyPlaceholder, editorId, plugins]
  )
  const failedImage = React.useMemo(() => {
    if (imageUploadErrorIndex === null) return null

    const path = personalNoteUploadImagePath(
      editor.children,
      imageUploadErrorIndex
    )
    if (!path) return null

    const node = nodeAtPath(editor.children, path)
    return { path, node, source: imageSource(node) }
  }, [editor, imageUploadErrorIndex])
  const failedImagePathRef = React.useRef<ReturnType<
    typeof editor.api.pathRef
  > | null>(null)

  React.useLayoutEffect(() => {
    if (!failedImage) {
      failedImagePathRef.current = null
      return
    }

    const pathRef = editor.api.pathRef(failedImage.path)
    failedImagePathRef.current = pathRef

    return () => {
      pathRef.unref()
      if (failedImagePathRef.current === pathRef) {
        failedImagePathRef.current = null
      }
    }
  }, [editor, failedImage])

  const getImageUploadErrorPath = React.useCallback(() => {
    if (!failedImage || imageUploadErrorIndex === null) return null

    const pathRef = failedImagePathRef.current
    const path = pathRef ? pathRef.current : failedImage.path
    if (!path) return null

    return isFailedImageNode(nodeAtPath(editor.children, path), failedImage)
      ? path
      : null
  }, [editor, failedImage, imageUploadErrorIndex])

  const handlePasteCapture = React.useCallback(
    (event: React.ClipboardEvent<HTMLDivElement>) => {
      if (!personalNoteImages) return

      const transfer = event.clipboardData
      const files = Array.from(transfer.files).filter((file) =>
        file.type.startsWith("image/")
      )
      if (!files.length || transfer.getData("text/plain")) return

      event.preventDefault()
      event.stopPropagation()
      if (readOnly || saveInProgressRef?.current) return

      const paste = insertPersonalNoteImagesFromPaste(editor, files)
      const pending = pendingImagePastesRef?.current
      if (!pending) {
        void paste.catch(() => {})
        return
      }

      pending.add(paste)
      void paste.then(
        () => pending.delete(paste),
        () => pending.delete(paste)
      )
    },
    [
      editor,
      pendingImagePastesRef,
      personalNoteImages,
      readOnly,
      saveInProgressRef,
    ]
  )

  return (
    <EditorModeProvider mode={mode}>
      <PersonalNoteImageUploadErrorContext.Provider
        value={{
          getPath: getImageUploadErrorPath,
          onRetry: onRetryImageUpload,
        }}
      >
        <Plate
          editor={editor}
          onValueChange={
            onValueChange
              ? ({ value }) => {
                  if (failedImage && imageUploadErrorIndex !== null) {
                    const path = failedImagePathRef.current?.current
                    if (
                      !path ||
                      !isFailedImageNode(nodeAtPath(value, path), failedImage)
                    ) {
                      onFailedImageRemoved?.()
                    }
                  }
                  onValueChange(value)
                }
              : undefined
          }
          readOnly={readOnly}
        >
          <EditorContainer className={containerClassName}>
            <Editor
              id={editorId}
              className={editorClassName}
              aria-describedby={editorAriaDescribedBy}
              aria-invalid={editorAriaInvalid}
              onPasteCapture={personalNoteImages ? handlePasteCapture : undefined}
              placeholder={readOnly ? undefined : bodyPlaceholder}
              variant="demo"
            />
          </EditorContainer>
        </Plate>
      </PersonalNoteImageUploadErrorContext.Provider>
    </EditorModeProvider>
  )
}
