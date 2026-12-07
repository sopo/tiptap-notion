"use client"

import { useAnimate } from "motion/react-mini"
import { useMemo } from "react"
import type {
  ChainedCommands,
  Editor as TiptapEditor,
  EditorEvents,
  JSONContent,
} from "@tiptap/core"
import Heading from "@tiptap/extension-heading"
import Document from "@tiptap/extension-document"
import Paragraph from "@tiptap/extension-paragraph"
import Text from "@tiptap/extension-text"
import { EditorContent, useEditor } from "@tiptap/react"

import {
  createTriggerMenuController,
  type TextEditorAdapter,
  type TriggerDefinition,
  TriggerMenu,
  TriggerMenuContent,
  TriggerMenuItem,
  TriggerMenuList,
  TriggerMenuStatus,
} from "@ui-sdk/react/trigger-menu"

const commands = new Map<string, (chain: ChainedCommands) => ChainedCommands>([
  ["Paragraph", (chain) => chain.setParagraph()],
  ["Heading", (chain) => chain.setHeading({ level: 1 })],
])
const commandLabels = [...commands.keys()]
const triggers: TriggerDefinition[] = [
  { char: "/", boundary: "line", maxLength: 0, items: commandLabels },
]

function slashMenuAdapter(editor: TiptapEditor): TextEditorAdapter {
  return {
    get element() {
      return editor.view.dom
    },
    composing: () => editor.view.composing,
    selection() {
      const { from, to } = editor.state.selection
      return editor.isFocused ? { start: from, end: to } : null
    },
    textBefore(length) {
      const { $from, empty } = editor.state.selection
      if (!empty || $from.parentOffset !== $from.parent.content.size)
        return null
      // A virtual newline represents the block boundary in the menu's text coordinates.
      const text = ("\n" + $from.parent.textContent).slice(-length)
      return { text, offset: $from.pos - text.length }
    },
    rectAt(offset) {
      const { left, top, bottom } = editor.view.coordsAtPos(offset)
      return { x: left, y: top, width: 0, height: bottom - top }
    },
    replace(range, content) {
      if (typeof content === "string") {
        editor.commands.insertContentAt(
          { from: range.start, to: range.end },
          content,
        )
      }
    },
    subscribe(listener) {
      const transaction = ({
        transaction: tr,
      }: EditorEvents["transaction"]) => {
        const start = tr.before.content.findDiffStart(tr.doc.content)
        const end =
          start !== null && tr.before.content.findDiffEnd(tr.doc.content)
        if (start !== null && end) {
          listener({
            type: "input",
            range: { start, end: end.a },
            inserted: tr.doc.textBetween(start, Math.max(start, end.b), "\n"),
            user: editor.isFocused,
          })
        } else if (tr.selectionSet) {
          listener({ type: "selection" })
        }
      }
      const start = () => listener({ type: "compositionstart" })
      const end = () => listener({ type: "compositionend" })
      const element = editor.view.dom
      editor.on("transaction", transaction)
      element.addEventListener("compositionstart", start)
      element.addEventListener("compositionend", end)
      return () => {
        editor.off("transaction", transaction)
        element.removeEventListener("compositionstart", start)
        element.removeEventListener("compositionend", end)
      }
    },
  }
}

export interface EditorProps {
  initialDocument?: JSONContent
  onDocumentChange?: (document: JSONContent) => void
}

export function Editor({ initialDocument, onDocumentChange }: EditorProps) {
  const menu = useMemo(createTriggerMenuController, [])
  const editor = useEditor({
    extensions: [Document, Paragraph, Text, Heading.configure({ levels: [1] })],
    immediatelyRender: false,
    content: initialDocument,
    onUpdate: ({ editor }) => onDocumentChange?.(editor.getJSON()),
    editorProps: {
      handleKeyDown: (_view, event) =>
        event.key === "Escape" && menu.close({ reason: "escape-key", event }),
      attributes: {
        class: [
          "min-h-12 rounded-sm p-2 text-foreground leading-relaxed",
          "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
          "[&_p]:mb-3 [&_h1]:mt-6 [&_h1]:mb-2 [&_h1]:text-3xl [&_h1]:font-semibold [&_h1]:leading-tight",
          "[&>:first-child]:mt-0 [&>:last-child]:mb-0",
        ].join(" "),
        role: "textbox",
        "aria-label": "Document",
        "aria-multiline": "true",
      },
    },
  })

  const [popup, animate] = useAnimate<HTMLDivElement>()
  const adapter = useMemo(
    () => (editor ? slashMenuAdapter(editor) : undefined),
    [editor],
  )

  return (
    <TriggerMenu
      controller={menu}
      editor={adapter}
      triggers={triggers}
      onOpenChange={(open) => {
        const element = popup.current
        if (!element) return
        // UI SDK portals to the body on browsers without native popovers.
        if (open && editor && typeof element.showPopover !== "function") {
          const theme = getComputedStyle(editor.view.dom)
          element.style.fontFamily = theme.fontFamily
          for (const token of [
            "--popover",
            "--popover-foreground",
            "--accent",
            "--accent-foreground",
            "--border",
            "--ring",
            "--radius",
          ]) {
            element.style.setProperty(token, theme.getPropertyValue(token))
          }
        }
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          element.style.opacity = open ? "1" : "0"
          return
        }
        const opacity = open
          ? [0, 1]
          : [Number(getComputedStyle(element).opacity), 0]
        void animate(element, { opacity }, { duration: 0.14, ease: "easeOut" })
      }}
      onSelect={(label, details) => {
        const apply = commands.get(label)
        if (!editor || !apply) return
        details.preventDefault()
        const { start, end } = details.match
        apply(editor.chain().deleteRange({ from: start, to: end })).run()
      }}
    >
      <EditorContent editor={editor} />
      <TriggerMenuStatus className="sr-only" />
      <TriggerMenuContent
        keepMounted
        ref={popup}
        align="start"
        sideOffset={4}
        className="overflow-visible bg-transparent"
      >
        <TriggerMenuList
          aria-label="Slash menu"
          className="min-w-40 rounded-md border border-border bg-popover p-1 text-sm text-popover-foreground shadow-md"
        >
          {commandLabels.map((label) => (
            <TriggerMenuItem
              key={label}
              value={label}
              className="cursor-default rounded-sm px-2 py-1.5 data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[highlighted]:outline-1 data-[highlighted]:-outline-offset-1 data-[highlighted]:outline-ring"
            >
              {label}
            </TriggerMenuItem>
          ))}
        </TriggerMenuList>
      </TriggerMenuContent>
    </TriggerMenu>
  )
}
