// @vitest-environment jsdom

import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import type { TImageElement } from "platejs"
import type { PlateElementProps } from "platejs/react"

const { removeNodes } = vi.hoisted(() => ({ removeNodes: vi.fn() }))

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
      api: { findPath: () => [2] },
      tf: { removeNodes },
    }),
    withHOC: (_wrapper: unknown, component: unknown) => component,
  }
})
vi.mock("@/components/ui/caption", () => ({
  Caption: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  CaptionTextarea: () => null,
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
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import {
  PersonalNoteImageElement,
  PersonalNoteImageUploadErrorContext,
} from "@/components/personal-note-image-element"

beforeEach(() => removeNodes.mockReset())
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

it("identifies an upload failure by the current image path and retries the save", () => {
  const retrySave = vi.fn()
  const props = {
    element: {
      type: "img",
      url: "data:image/png;base64,fixture",
      children: [{ text: "" }],
    },
    attributes: { alt: "Failed image" },
    children: null,
  } as unknown as PlateElementProps<TImageElement>

  render(
    <LocalizationProvider locale="en" dictionary={en}>
      <PersonalNoteImageUploadErrorContext.Provider
        value={{ path: [2], onRetry: retrySave }}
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
