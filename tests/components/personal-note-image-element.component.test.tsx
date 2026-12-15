// @vitest-environment jsdom

import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import type { TImageElement } from "platejs"
import type { PlateElementProps } from "platejs/react"

const { findPath, removeNodes } = vi.hoisted(() => ({
  findPath: vi.fn<(element: unknown) => number[]>(() => [2]),
  removeNodes: vi.fn(),
}))

vi.mock("@platejs/dnd", () => ({
  useDraggable: () => ({ isDragging: false, handleRef: null }),
}))
vi.mock("@platejs/media/react", async () => {
  const React = await import("react")
  const MockImage = React.forwardRef<
    HTMLImageElement,
    React.ComponentProps<"img">
  >((props, ref) => {
    // eslint-disable-next-line @next/next/no-img-element
    return <img alt={props.alt ?? ""} {...props} ref={ref} />
  })
  MockImage.displayName = "MockImage"

  return {
    Image: MockImage,
    ImagePlugin: {},
    useMediaState: () => ({
      align: "center",
      focused: false,
      readOnly: false,
      selected: false,
    }),
  }
})
vi.mock("@platejs/resizable", () => ({
  ResizableProvider: ({ children }: { children: React.ReactNode }) => children,
  useResizableValue: () => 320,
}))
vi.mock("platejs/react", async () => {
  const React = await import("react")
  return {
    PlateElement: ({ children }: { children: React.ReactNode }) => (
      <div>{children}</div>
    ),
    useEditorRef: () => ({
      api: { findPath },
      tf: { removeNodes },
    }),
    withHOC: (_wrapper: unknown, component: unknown) => component,
  }
})
vi.mock("@/components/ui/caption", () => ({
  Caption: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  CaptionTextarea: (props: React.ComponentProps<"textarea">) => (
    <textarea {...props} />
  ),
}))
vi.mock("@/components/ui/media-toolbar", () => ({
  MediaToolbar: ({ children }: { children: React.ReactNode }) => (
    <>{children}</>
  ),
}))
vi.mock("@/components/ui/resize-handle", () => ({
  mediaResizeHandleVariants: () => "",
  Resizable: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  ResizeHandle: () => null,
}))

import { en } from "@/app/lib/i18n/dictionaries/en"
import { vi as viDictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { personalNoteUploadImagePath } from "@/app/lib/personal-notes/content"
import {
  PersonalNoteImageElement,
  PersonalNoteImageUploadErrorContext,
} from "@/components/personal-note-image-element"

beforeEach(() => {
  findPath.mockReset().mockReturnValue([2])
  removeNodes.mockReset()
})
afterEach(cleanup)

it("shows recovery controls beside the failed image and retries or removes that node", () => {
  const props = {
    element: {
      type: "img",
      url: "/api/personal-notes/images/42",
      children: [{ text: "" }],
    },
    attributes: { alt: "Gold chart" },
    children: null,
  } as unknown as PlateElementProps<TImageElement>

  render(
    <LocalizationProvider locale="en" dictionary={en}>
      <PersonalNoteImageElement {...props} />
    </LocalizationProvider>
  )

  fireEvent.error(screen.getByRole("img", { name: "Gold chart" }))
  expect(screen.getByRole("alert")).toHaveTextContent(
    en.personalNotes.imageLoadError
  )

  fireEvent.click(
    screen.getByRole("button", { name: en.personalNotes.retryImage })
  )
  expect(screen.queryByRole("alert")).toBeNull()

  fireEvent.error(screen.getByRole("img", { name: "Gold chart" }))
  fireEvent.click(
    screen.getByRole("button", { name: en.personalNotes.removeImage })
  )
  expect(removeNodes).toHaveBeenCalledWith({ at: [2] })
})

it("marks the indexed new image around saved images and retries or removes that node", () => {
  const retrySave = vi.fn()
  const firstImage = {
    element: {
      type: "img",
      url: "data:image/png;base64,first",
      children: [{ text: "" }],
    },
    attributes: { alt: "First image" },
    children: null,
  } as unknown as PlateElementProps<TImageElement>
  const failedImage = {
    element: {
      type: "img",
      url: "data:image/png;base64,failed",
      children: [{ text: "" }],
    },
    attributes: { alt: "Failed image" },
    children: null,
  } as unknown as PlateElementProps<TImageElement>
  const content = [
    { type: "img", imageId: 42, children: [{ text: "" }] },
    firstImage.element,
    { type: "img", imageId: 43, children: [{ text: "" }] },
    failedImage.element,
  ]
  const failedPath = personalNoteUploadImagePath(content, 1)
  findPath.mockImplementation((element) =>
    element === failedImage.element ? [3] : [1]
  )

  render(
    <LocalizationProvider locale="en" dictionary={en}>
      <PersonalNoteImageUploadErrorContext.Provider
        value={{
          getPath: () => personalNoteUploadImagePath(content, 1),
          onRetry: retrySave,
        }}
      >
        <PersonalNoteImageElement {...firstImage} />
        <PersonalNoteImageElement {...failedImage} />
      </PersonalNoteImageUploadErrorContext.Provider>
    </LocalizationProvider>
  )

  expect(failedPath).toEqual([3])
  expect(screen.getAllByRole("alert")).toHaveLength(1)
  expect(screen.getByRole("alert")).toHaveTextContent(
    en.personalNotes.imageUploadError
  )
  fireEvent.click(
    screen.getByRole("button", { name: en.personalNotes.retrySave })
  )
  expect(retrySave).toHaveBeenCalledOnce()
  fireEvent.click(
    screen.getByRole("button", { name: en.personalNotes.removeImage })
  )
  expect(removeNodes).toHaveBeenCalledWith({ at: [3] })
})

it("marks the remaining upload at its new index after an earlier upload is removed", () => {
  const retrySave = vi.fn()
  const removedImage = {
    type: "img",
    url: "data:image/png;base64,removed",
    children: [{ text: "" }],
  }
  const failedImage = {
    type: "img",
    url: "data:image/png;base64,failed",
    children: [{ text: "" }],
  }
  const contentAfterRemoval = [
    { type: "img", imageId: 42, children: [{ text: "" }] },
    { type: "img", imageId: 43, children: [{ text: "" }] },
    failedImage,
  ]
  expect(
    personalNoteUploadImagePath([removedImage, ...contentAfterRemoval], 1)
  ).toEqual([3])
  const failedPath = personalNoteUploadImagePath(contentAfterRemoval, 0)
  expect(failedPath).toEqual([2])
  findPath.mockImplementation((element) =>
    element === failedImage ? failedPath! : [0]
  )

  const props = {
    element: failedImage,
    attributes: { alt: "Second image" },
    children: null,
  } as unknown as PlateElementProps<TImageElement>

  render(
    <LocalizationProvider locale="en" dictionary={en}>
      <PersonalNoteImageUploadErrorContext.Provider
        value={{
          getPath: () => personalNoteUploadImagePath(contentAfterRemoval, 0),
          onRetry: retrySave,
        }}
      >
        <PersonalNoteImageElement {...props} />
      </PersonalNoteImageUploadErrorContext.Provider>
    </LocalizationProvider>
  )

  expect(screen.getByRole("alert")).toHaveTextContent(
    en.personalNotes.imageUploadError
  )
  fireEvent.click(
    screen.getByRole("button", { name: en.personalNotes.retrySave })
  )
  expect(retrySave).toHaveBeenCalledOnce()
  fireEvent.click(
    screen.getByRole("button", { name: en.personalNotes.removeImage })
  )
  expect(removeNodes).toHaveBeenCalledWith({ at: [2] })
})

it.each([
  ["en", en, en.personalNotes.imageCaptionPlaceholder],
  ["vi", viDictionary, viDictionary.personalNotes.imageCaptionPlaceholder],
] as const)(
  "localizes the image caption placeholder for %s",
  (locale, dictionary, placeholder) => {
    const props = {
      element: {
        type: "img",
        url: "data:image/png;base64,fixture",
        children: [{ text: "" }],
      },
      attributes: { alt: "Image" },
      children: null,
    } as unknown as PlateElementProps<TImageElement>

    render(
      <LocalizationProvider locale={locale} dictionary={dictionary}>
        <PersonalNoteImageElement {...props} />
      </LocalizationProvider>
    )

    expect(screen.getByPlaceholderText(placeholder)).toBeInTheDocument()
  }
)
