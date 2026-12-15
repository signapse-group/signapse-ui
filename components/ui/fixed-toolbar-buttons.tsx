"use client"

import {
  ArrowUpToLineIcon,
  BaselineIcon,
  BoldIcon,
  Code2Icon,
  HighlighterIcon,
  ItalicIcon,
  PaintBucketIcon,
  StrikethroughIcon,
  UnderlineIcon,
} from "lucide-react"
import { KEYS } from "platejs"
import { useEditorReadOnly } from "platejs/react"

import { useEditorMode } from "@/components/editor/editor-mode"
import { AlignToolbarButton } from "./align-toolbar-button"
import { EmojiToolbarButton } from "./emoji-toolbar-button"
import { ExportToolbarButton } from "./export-toolbar-button"
import { FontColorToolbarButton } from "./font-color-toolbar-button"
import { FontSizeToolbarButton } from "./font-size-toolbar-button"
import { RedoToolbarButton, UndoToolbarButton } from "./history-toolbar-button"
import { ImportToolbarButton } from "./import-toolbar-button"
import {
  IndentToolbarButton,
  OutdentToolbarButton,
} from "./indent-toolbar-button"
import { InsertToolbarButton } from "./insert-toolbar-button"
import { LineHeightToolbarButton } from "./line-height-toolbar-button"
import {
  BulletedListToolbarButton,
  NumberedListToolbarButton,
} from "./list-toolbar-button"
import { MarkToolbarButton } from "./mark-toolbar-button"
import { MoreToolbarButton } from "./more-toolbar-button"
import { TableToolbarButton } from "./table-toolbar-button"
import { ToolbarGroup } from "./toolbar"
import { TurnIntoToolbarButton } from "./turn-into-toolbar-button"

export function FixedToolbarButtons() {
  const readOnly = useEditorReadOnly()
  const editorMode = useEditorMode()
  const compactNotesToolbar = editorMode === "personal-notes"

  if (readOnly) return null

  return (
    <div className="flex w-full flex-col">
      <div className="flex flex-wrap">
        <ToolbarGroup>
          <UndoToolbarButton />
          <RedoToolbarButton />
        </ToolbarGroup>

        <ToolbarGroup
          className={
            compactNotesToolbar ? "max-md:!hidden" : undefined
          }
        >
          <ExportToolbarButton>
            <ArrowUpToLineIcon />
          </ExportToolbarButton>

          {editorMode !== "blog" ? <ImportToolbarButton /> : null}
        </ToolbarGroup>

        <ToolbarGroup>
          <InsertToolbarButton />
          <TurnIntoToolbarButton />
        </ToolbarGroup>

        <ToolbarGroup>
          <FontSizeToolbarButton />
        </ToolbarGroup>

        <ToolbarGroup>
          <MarkToolbarButton nodeType={KEYS.bold} tooltip="Bold (⌘+B)">
            <BoldIcon />
          </MarkToolbarButton>

          <MarkToolbarButton nodeType={KEYS.italic} tooltip="Italic (⌘+I)">
            <ItalicIcon />
          </MarkToolbarButton>

          <MarkToolbarButton
            nodeType={KEYS.underline}
            tooltip="Underline (⌘+U)"
          >
            <UnderlineIcon />
          </MarkToolbarButton>

          <MarkToolbarButton
            nodeType={KEYS.strikethrough}
            tooltip="Strikethrough (⌘+⇧+M)"
          >
            <StrikethroughIcon />
          </MarkToolbarButton>

          {!compactNotesToolbar ? (
            <>
              <MarkToolbarButton nodeType={KEYS.code} tooltip="Code (⌘+E)">
                <Code2Icon />
              </MarkToolbarButton>

              <FontColorToolbarButton nodeType={KEYS.color} tooltip="Text color">
                <BaselineIcon />
              </FontColorToolbarButton>

              <FontColorToolbarButton
                nodeType={KEYS.backgroundColor}
                tooltip="Background color"
              >
                <PaintBucketIcon />
              </FontColorToolbarButton>
            </>
          ) : null}
        </ToolbarGroup>
      </div>

      <div className="flex flex-wrap">
        <ToolbarGroup>
          <AlignToolbarButton />

          <NumberedListToolbarButton />
          <BulletedListToolbarButton />
        </ToolbarGroup>

        <ToolbarGroup
          className={
            compactNotesToolbar ? "max-md:!hidden" : undefined
          }
        >
          <LineHeightToolbarButton />
        </ToolbarGroup>

        <ToolbarGroup>
          <TableToolbarButton />
        </ToolbarGroup>

        <ToolbarGroup
          className={
            compactNotesToolbar ? "max-md:!hidden" : undefined
          }
        >
          <EmojiToolbarButton />
        </ToolbarGroup>

        <ToolbarGroup>
          <OutdentToolbarButton />
          <IndentToolbarButton />
        </ToolbarGroup>

        <ToolbarGroup>
          <MoreToolbarButton />
        </ToolbarGroup>

        <ToolbarGroup>
          <MarkToolbarButton nodeType={KEYS.highlight} tooltip="Highlight">
            <HighlighterIcon />
          </MarkToolbarButton>
          {compactNotesToolbar ? (
            <>
              <MarkToolbarButton nodeType={KEYS.code} tooltip="Code (⌘+E)">
                <Code2Icon />
              </MarkToolbarButton>

              <FontColorToolbarButton nodeType={KEYS.color} tooltip="Text color">
                <BaselineIcon />
              </FontColorToolbarButton>

              <FontColorToolbarButton
                nodeType={KEYS.backgroundColor}
                tooltip="Background color"
              >
                <PaintBucketIcon />
              </FontColorToolbarButton>
            </>
          ) : null}
        </ToolbarGroup>
      </div>
    </div>
  )
}
