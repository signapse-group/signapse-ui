"use client"

import { createContext, useContext, useState } from "react"
import { ImageOffIcon, RefreshCwIcon, Trash2Icon } from "lucide-react"

import type { TImageElement } from "platejs"
import type { PlateElementProps } from "platejs/react"

import { useDraggable } from "@platejs/dnd"
import { Image, ImagePlugin, useMediaState } from "@platejs/media/react"
import { ResizableProvider, useResizableValue } from "@platejs/resizable"
import { PlateElement, useEditorRef, withHOC } from "platejs/react"

import { useLocalization } from "@/app/lib/i18n/provider"
import { Button } from "@/components/ui/button"
import { Caption, CaptionTextarea } from "@/components/ui/caption"
import { MediaToolbar } from "@/components/ui/media-toolbar"
import {
  mediaResizeHandleVariants,
  Resizable,
  ResizeHandle,
} from "@/components/ui/resize-handle"
import { cn } from "@/lib/utils"

export const PersonalNoteImageUploadErrorContext = createContext<{
  getPath: () => number[] | null
  onRetry?: () => void
}>({ getPath: () => null })

export const PersonalNoteImageElement = withHOC(
  ResizableProvider,
  function PersonalNoteImageElement(props: PlateElementProps<TImageElement>) {
    const { dictionary } = useLocalization()
    const { align = "center", focused, readOnly, selected } = useMediaState()
    const width = useResizableValue("width")
    const editor = useEditorRef()
    const uploadError = useContext(PersonalNoteImageUploadErrorContext)
    const [loadFailed, setLoadFailed] = useState(false)
    const [retryCount, setRetryCount] = useState(0)
    const { isDragging, handleRef } = useDraggable({
      element: props.element,
    })

    function removeImage() {
      const path = editor.api.findPath(props.element)
      if (path) editor.tf.removeNodes({ at: path })
    }

    const imagePath = editor.api.findPath(props.element)
    const uploadErrorPath = uploadError.getPath()
    const uploadFailed =
      uploadErrorPath !== null &&
      imagePath !== undefined &&
      uploadErrorPath.length === imagePath.length &&
      uploadErrorPath.every((part, index) => part === imagePath[index])

    return (
      <MediaToolbar plugin={ImagePlugin}>
        <PlateElement {...props} className="py-2.5">
          <figure className="group relative m-0">
            <Resizable align={align} options={{ align, readOnly }}>
              <ResizeHandle
                className={mediaResizeHandleVariants({ direction: "left" })}
                options={{ direction: "left" }}
              />
              <div>
                <Image
                  key={retryCount}
                  ref={handleRef}
                  className={cn(
                    "block w-full max-w-full cursor-pointer object-cover px-0",
                    "rounded-sm",
                    focused && selected && "ring-2 ring-ring ring-offset-2",
                    isDragging && "opacity-50"
                  )}
                  alt={props.attributes.alt as string | undefined}
                  onError={() => setLoadFailed(true)}
                  onLoad={() => setLoadFailed(false)}
                />
              </div>
              <ResizeHandle
                className={mediaResizeHandleVariants({ direction: "right" })}
                options={{ direction: "right" }}
              />
            </Resizable>

            {loadFailed || uploadFailed ? (
              <div
                className="mt-2 flex max-w-full flex-col items-stretch gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-2 text-sm sm:flex-row sm:items-center"
                role="alert"
              >
                <span className="flex w-full min-w-0 items-start gap-2 text-destructive sm:flex-1">
                  <ImageOffIcon
                    className="size-4 shrink-0"
                    aria-hidden="true"
                  />
                  {uploadFailed
                    ? dictionary.personalNotes.imageUploadError
                    : dictionary.personalNotes.imageLoadError}
                </span>
                {!readOnly ? (
                  <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                    {uploadFailed ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={uploadError.onRetry}
                      >
                        <RefreshCwIcon data-icon="inline-start" />
                        {dictionary.personalNotes.retrySave}
                      </Button>
                    ) : null}
                    {loadFailed ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setLoadFailed(false)
                          setRetryCount((count) => count + 1)
                        }}
                      >
                        <RefreshCwIcon data-icon="inline-start" />
                        {dictionary.personalNotes.retryImage}
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={removeImage}
                    >
                      <Trash2Icon data-icon="inline-start" />
                      {dictionary.personalNotes.removeImage}
                    </Button>
                  </div>
                ) : null}
              </div>
            ) : null}

            <Caption style={{ width }} align={align}>
              <CaptionTextarea
                readOnly={readOnly}
                onFocus={(event) => event.preventDefault()}
                placeholder={dictionary.personalNotes.imageCaptionPlaceholder}
              />
            </Caption>
          </figure>

          {props.children}
        </PlateElement>
      </MediaToolbar>
    )
  }
)
