"use client"

import * as React from "react"

import { KEYS, type Value } from "platejs"
import { BlockPlaceholderPlugin, Plate, usePlateEditor } from "platejs/react"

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
  const imageUploadErrorPath = React.useMemo(() => {
    if (imageUploadErrorIndex === null) return null

    let currentIndex = 0
    const findPath = (
      nodes: unknown,
      parentPath: number[] = []
    ): number[] | null => {
      if (!Array.isArray(nodes)) return null

      for (const [index, node] of nodes.entries()) {
        if (typeof node !== "object" || node === null || Array.isArray(node)) {
          continue
        }

        const record = node as Record<string, unknown>
        const path = [...parentPath, index]
        if (record.type === "img") {
          const imageId = record.imageId
          const savedImage =
            (typeof imageId === "number" &&
              Number.isSafeInteger(imageId) &&
              imageId > 0) ||
            (typeof imageId === "string" &&
              /^\d+$/.test(imageId) &&
              Number.isSafeInteger(Number(imageId)) &&
              Number(imageId) > 0)

          if (!savedImage) {
            if (currentIndex === imageUploadErrorIndex) return path
            currentIndex += 1
          }
        }

        const childPath = findPath(record.children, path)
        if (childPath) return childPath
      }

      return null
    }

    return findPath(editor.children)
  }, [editor.children, imageUploadErrorIndex])

  return (
    <EditorModeProvider mode={mode}>
      <PersonalNoteImageUploadErrorContext.Provider
        value={{ path: imageUploadErrorPath, onRetry: onRetryImageUpload }}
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
