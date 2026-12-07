## Agent skills

### Issue tracker

Track issues and specs in GitHub Issues. See `docs/agents/issue-tracker.md`.

### Triage labels

When triaging an issue, use the five labels defined in `docs/agents/triage-labels.md`.

### Domain docs

The editor library has one glossary and one set of architecture decisions.
Before exploring or changing the editor, read `docs/agents/domain.md`.

### Visual review

After changing the Editor UI, run the behavioral checks with `npm test` and inspect the affected state with the project’s `playwright-cli` skill.

1. Run `npm ci` on a fresh checkout, then `npm run preview:editor`. Leave it running and use the local URL Vite prints. Restart the preview after editing the registry source to install the updated item.
2. Open that URL with `playwright-cli -s=editor-review open <url> --browser=chromium` and set the desktop viewport with `playwright-cli -s=editor-review resize 1280 800`. Use `npx --no-install playwright cli` in place of `playwright-cli` if using the repo’s local CLI. Install Chromium with `npx playwright install chromium` if needed.
3. Reproduce the changed state with the keyboard. For Slash menu changes, type `/` on an empty line and move the active item with an arrow key. For spacing changes, include a heading, a paragraph long enough to wrap, and a following paragraph.
4. Capture the same state in both themes. Set the Host app theme with `playwright-cli -s=editor-review eval "document.documentElement.classList.toggle('dark', false)"` for light and `true` for dark. Save each image with `playwright-cli -s=editor-review screenshot --filename=.playwright-cli/<state>-<theme>.png`.
5. Open both images, link them in the report, and describe what is visible, including any defects. The reviewer approves the appearance. Close the session with `playwright-cli -s=editor-review close` and stop the preview with Ctrl+C.
