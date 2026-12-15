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
import { PersonalNoteImageUploadErrorContext } from "@/components/personal-note-image-element"
import {
  EditorModeProvider,
  type EditorMode,
} from "@/components/editor/editor-mode"
import { Editor, EditorContainer } from "@/components/ui/editor"

interface PlateEditorProps {
  bodyPlaceholder?: string
  containerClassName?: string
  editorAriaDescribedBy?: string
  editorAriaInvalid?: boolean
  editorId?: string
  mode?: EditorMode
  initialValue: Value
  imageUploadErrorIndex?: number | null
  onRetryImageUpload?: () => void
  onValueChange?: (value: Value) => void
  personalNoteImages?: boolean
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

export function PlateEditor({
  bodyPlaceholder,
  containerClassName,
  editorAriaDescribedBy,
  editorAriaInvalid,
  editorId,
  mode = "default",
  initialValue,
  imageUploadErrorIndex = null,
  onRetryImageUpload,
  onValueChange,
  personalNoteImages = false,
  readOnly = false,
}: PlateEditorProps) {
  const plugins = React.useMemo(
    () =>
      personalNoteImages
        ? [
            ...EditorKit.filter((plugin) => plugin.key !== KEYS.img),
            ...PersonalNoteImageKit,
          ]
        : EditorKit,
    [personalNoteImages]
  )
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

    const node = nodeAtPath(editor.children, path)
    if (
      typeof node !== "object" ||
      node === null ||
      Array.isArray(node) ||
      (node as Record<string, unknown>).type !== "img" ||
      isPersonalNoteSavedImageId((node as Record<string, unknown>).imageId)
    ) {
      return null
    }

    return failedImage.source !== null
      ? imageSource(node) === failedImage.source
        ? path
        : null
      : node === failedImage.node
        ? path
        : null
  }, [editor, failedImage, imageUploadErrorIndex])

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
            onValueChange ? ({ value }) => onValueChange(value) : undefined
          }
          readOnly={readOnly}
        >
          <EditorContainer className={containerClassName}>
            <Editor
              id={editorId}
              aria-describedby={editorAriaDescribedBy}
              aria-invalid={editorAriaInvalid}
              placeholder={readOnly ? undefined : bodyPlaceholder}
              variant="demo"
            />
          </EditorContainer>
        </Plate>
      </PersonalNoteImageUploadErrorContext.Provider>
    </EditorModeProvider>
  )
}
