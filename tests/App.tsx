import { useState } from "react"
import type { JSONContent } from "@tiptap/core"
import { Editor } from "@/components/ui/editor"

export default function App() {
  const [initialDocument] = useState<JSONContent | undefined>(() => {
    const saved = localStorage.getItem("document")
    return saved ? JSON.parse(saved) : undefined
  })

  return (
    <main>
      <Editor
        initialDocument={initialDocument}
        onDocumentChange={(document) =>
          localStorage.setItem("document", JSON.stringify(document))
        }
      />
    </main>
  )
}
