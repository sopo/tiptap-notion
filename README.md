# Tiptap Editor for UI SDK

Add the Editor to a React host app initialized with shadcn's `ui-sdk` base.

```sh
npx shadcn@latest add sopo/tiptap-notion/editor
```

Import the installed source from your configured UI directory. Pass the saved Tiptap JSON as `initialDocument` when mounting the Editor. The optional `onDocumentChange` callback receives the complete Document after each edit.

```tsx
import type { JSONContent } from "@tiptap/core"
import { Editor } from "@/components/ui/editor"

export function DocumentForm({ saved, save }: {
  saved?: JSONContent
  save: (document: JSONContent) => void
}) {
  return <Editor initialDocument={saved} onDocumentChange={save} />
}
```

On an empty line, type `/`, use the arrow keys to highlight **Heading**, and press Enter. Escape keeps the slash so you can continue writing. The Host app sets the font, theme, and available width.

## Verify an installation

```sh
npm ci
npx playwright install chromium
npm test
```

The test builds the registry item, initializes a temporary Vite + React UI SDK host, installs the item with one `shadcn add`, builds the host, and exercises its production preview in Chromium. The fresh-host setup requires network access. To use an installed Chrome browser, run `PLAYWRIGHT_CHANNEL=chrome npm test`.

To try the item locally, run `npm run build`, then run `npx shadcn@latest add /absolute/path/to/public/r/editor.json` from your host app.
