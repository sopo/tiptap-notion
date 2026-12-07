import { execFileSync, spawn } from "node:child_process"
import { copyFileSync, mkdtempSync, rmSync } from "node:fs"
import { once } from "node:events"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

const scratch = mkdtempSync(join(tmpdir(), "editor-test-"))
const host = join(scratch, "host")
const bin = (name) => resolve("node_modules/.bin", name)
const run = (command, args, cwd = process.cwd()) =>
  execFileSync(command, args, { cwd, stdio: "inherit" })

try {
  run(bin("shadcn"), ["build", "--output", join(scratch, "r")])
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
  run(bin("shadcn"), ["add", join(scratch, "r/editor.json"), "--yes"], host)
  copyFileSync("tests/App.tsx", join(host, "src/App.tsx"))
  run("npm", ["run", "build"], host)
  if (process.argv[2] === "--preview") {
    const vite = join(host, "node_modules/.bin/vite")
    const server = spawn(
      vite,
      ["preview", "--host", "127.0.0.1", "--port", "4174"],
      {
        cwd: host,
        stdio: "inherit",
      },
    )
    const stop = () => server.kill("SIGTERM")
    // The terminal and npm can both signal the installer during shutdown.
    for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"])
      process.on(signal, stop)
    const [code] = await once(server, "exit")
    process.exitCode = code ?? 0
  } else {
    process.env.EDITOR_HOST = host
    run(bin("playwright"), ["test", ...process.argv.slice(2)])
  }
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
