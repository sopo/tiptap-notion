import { execFileSync } from "node:child_process"
import { copyFileSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

const scratch = mkdtempSync(join(tmpdir(), "editor-test-"))
const host = join(scratch, "host")
const bin = (name) => resolve("node_modules/.bin", name)
const run = (command, args, cwd = process.cwd()) =>
  execFileSync(command, args, { cwd, stdio: "inherit" })

try {
  const remoteItem = process.env.EDITOR_REGISTRY_ITEM
  if (!remoteItem) run(bin("shadcn"), ["build", "--output", join(scratch, "r")])
  run(
    bin("shadcn"),
    [
      "init",
      "--template",
      "vite",
      "--base",
      "ui-sdk",
      "--preset",
      "nova",
      "--no-monorepo",
      "--name",
      "host",
      "--yes",
    ],
    scratch,
  )
  run(
    bin("shadcn"),
    ["add", remoteItem || join(scratch, "r/editor.json"), "--yes"],
    host,
  )
  copyFileSync("tests/App.tsx", join(host, "src/App.tsx"))
  run("npm", ["run", "build"], host)
  process.env.EDITOR_HOST = host
  run(bin("playwright"), ["test", ...process.argv.slice(2)])
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
