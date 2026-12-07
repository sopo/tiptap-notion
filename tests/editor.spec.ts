import { expect, test } from "@playwright/test"

test("the installed Editor renders a writable Document", async ({ page }) => {
  await page.goto("/")
  const editor = page.getByRole("textbox", { name: "Document" })
  await editor.fill("First paragraph")
  await expect(editor.locator("p")).toHaveText("First paragraph")
})

test("keyboard focus is fully visible in a full-width host", async ({
  page,
}) => {
  await page.goto("/")
  const editor = page.getByRole("textbox", { name: "Document" })
  await expect(editor).toBeVisible()
  await page.keyboard.press("Tab")
  await expect(editor).toBeFocused()
  await expect(editor).toHaveCSS("outline-style", "solid")
  const ring = await editor.evaluate((element) => {
    const box = element.getBoundingClientRect()
    const host = element.closest("main")!.getBoundingClientRect()
    const style = getComputedStyle(element)
    const width = parseFloat(style.outlineWidth)
    const extent = width + parseFloat(style.outlineOffset)
    return {
      width,
      inside:
        box.left - extent >= host.left &&
        box.top - extent >= host.top &&
        box.right + extent <= host.right &&
        box.bottom + extent <= host.bottom,
    }
  })
  expect(ring.width).toBeGreaterThan(0)
  expect(ring.inside).toBe(true)
})

test("a writer can choose Heading at the caret on an empty line", async ({
  page,
}) => {
  await page.goto("/")
  const editor = page.getByRole("textbox", { name: "Document" })
  await editor.focus()
  await page.keyboard.type("Notes /")
  const menu = page.getByRole("listbox", { name: "Slash menu" })
  await expect(menu).toBeHidden()
  await page.keyboard.type(" draft")
  await page.keyboard.press("Enter")
  await page.keyboard.type("/")
  await expect(menu).toBeVisible()
  const caret = await page.evaluate(() =>
    getSelection()!.getRangeAt(0).getBoundingClientRect().toJSON(),
  )
  const popup = await menu.boundingBox()
  expect(Math.abs(popup!.x - caret.x)).toBeLessThan(25)
  expect(Math.abs(popup!.y - caret.bottom)).toBeLessThan(25)
  await page.keyboard.press("ArrowDown")
  await page.keyboard.press("ArrowUp")
  await page.keyboard.press("ArrowDown")
  await page.keyboard.press("Enter")
  await page.keyboard.type("Next steps")
  await expect(editor.getByRole("heading")).toHaveText("Next steps")
  await expect(editor.locator("p")).toHaveText("Notes / draft")
})

for (const preference of ["no-preference", "reduce"] as const) {
  test(`Escape preserves the slash and caret with ${preference} motion`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: preference })
    await page.goto("/")
    const editor = page.getByRole("textbox", { name: "Document" })
    await editor.focus()

    // Sample the opacity actually painted for a menu item, including its ancestors.
    const observeFade = () =>
      page.evaluate(
        () =>
          new Promise<boolean>((resolve) => {
            let faded = false
            const until = performance.now() + 350
            const frame = () => {
              let element =
                document.querySelector<HTMLElement>('[role="option"]')
              if (element?.checkVisibility()) {
                let opacity = 1
                while (element) {
                  opacity *= Number(getComputedStyle(element).opacity)
                  element = element.parentElement
                }
                if (opacity > 0 && opacity < 1) faded = true
              }
              if (performance.now() < until) requestAnimationFrame(frame)
              else resolve(faded)
            }
            requestAnimationFrame(frame)
          }),
      )

    const opening = observeFade()
    await page.keyboard.type("/")
    await expect(page.getByRole("listbox")).toBeVisible()
    expect(await opening).toBe(preference === "no-preference")
    const closing = observeFade()
    await page.keyboard.press("Escape")
    await page.keyboard.type("literal")
    await expect(editor.locator("p")).toHaveText("/literal")
    expect(await closing).toBe(preference === "no-preference")
    await expect(page.getByRole("listbox")).toBeHidden()
  })
}

for (const popover of ["native", "fallback"]) {
  test(`the ${popover} Slash menu keeps the section theme outside a clipped host`, async ({
    page,
  }) => {
    if (popover === "fallback") {
      await page.addInitScript(() => {
        Reflect.deleteProperty(HTMLElement.prototype, "showPopover")
      })
    }
    await page.goto("/")
    if (popover === "fallback") {
      // Chromium still has a UA rule that hides elements with a popover attribute.
      await page.addStyleTag({
        content: "[popover]:not([hidden]) { display: block; }",
      })
    }
    await page.addStyleTag({
      content: `
        main {
          margin: 4rem; height: 2rem; width: 20rem; overflow: hidden;
          transform: translateX(1px); font-family: Georgia, serif;
          --popover: #f0f5ff; --popover-foreground: #182432;
          --accent: #dae9ff; --accent-foreground: #12304f;
          --border: #879aad; --ring: #1b416a;
        }`,
    })
    const editor = page.getByRole("textbox", { name: "Document" })
    await editor.focus()
    await page.keyboard.type("/")
    await page.keyboard.press("ArrowDown")
    const menu = page.getByRole("listbox")
    const heading = menu.getByRole("option", { name: "Heading" })
    await expect(menu).toHaveCSS("font-family", "Georgia, serif")
    await expect(menu).toHaveCSS("background-color", "rgb(240, 245, 255)")
    await expect(menu).toHaveCSS("color", "rgb(24, 36, 50)")
    await expect(menu).toHaveCSS("border-top-color", "rgb(135, 154, 173)")
    await expect(heading).toHaveCSS("background-color", "rgb(218, 233, 255)")
    await expect(heading).toHaveCSS("color", "rgb(18, 48, 79)")
    await expect(heading).toHaveCSS("outline-color", "rgb(27, 65, 106)")
    await heading.click()
    await page.keyboard.type("Chosen outside the host")
    await expect(editor.getByRole("heading")).toHaveText(
      "Chosen outside the host",
    )
  })
}

test("the dark Slash menu keeps its rounded corners against the host background", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" })
  await page.goto("/")
  const editor = page.getByRole("textbox", { name: "Document" })
  await editor.focus()
  await page.keyboard.type("/")
  const menu = await page.getByRole("listbox").screenshot()
  const corners = await page.evaluate(async (png) => {
    const image = new Image()
    image.src = `data:image/png;base64,${png}`
    await image.decode()
    const canvas = new OffscreenCanvas(image.width, image.height)
    const context = canvas.getContext("2d")!
    context.drawImage(image, 0, 0)
    // Sample the bottom corners over the dark host, below the editor's focus ring.
    return [0, image.width - 1].map((x) =>
      Math.max(
        ...context.getImageData(x, image.height - 1, 1, 1).data.slice(0, 3),
      ),
    )
  }, menu.toString("base64"))
  expect(Math.max(...corners)).toBeLessThan(128)
})

for (const theme of ["light", "dark"] as const) {
  test(`the Document and Slash menu follow the ${theme} host theme`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" })
    await page.goto("/")
    await page.addStyleTag({
      content:
        "main { width: 31rem; font-family: Georgia, serif; padding: 1rem; }",
    })
    const editor = page.getByRole("textbox", { name: "Document" })
    await editor.focus()
    await page.keyboard.type("Overview")
    await page.keyboard.press("Enter")
    await page.keyboard.type("/")
    await page.keyboard.press("ArrowDown")
    const option = page.getByRole("option", { name: "Heading" })
    await expect(option).toBeVisible()
    const token = (name: string) =>
      page.locator("main").evaluate((main, name) => {
        const probe = document.createElement("span")
        probe.style.color = `var(--${name})`
        main.append(probe)
        const color = getComputedStyle(probe).color
        probe.remove()
        return color
      }, name)
    await expect(editor).toHaveCSS("color", await token("foreground"))
    await expect(editor).toHaveCSS("outline-color", await token("ring"))
    await expect(editor).toHaveCSS("outline-style", "solid")
    await expect(option).toHaveCSS("background-color", await token("accent"))
    await expect(option).toHaveCSS("color", await token("accent-foreground"))
    await expect(page.getByRole("listbox")).toHaveCSS(
      "background-color",
      await token("popover"),
    )
    await expect(page.getByRole("listbox")).toHaveCSS(
      "color",
      await token("popover-foreground"),
    )
    await page.keyboard.press("Enter")
    await page.keyboard.type("Summary")
    await page.keyboard.press("Enter")
    await page.keyboard.type(
      "The trail follows the river past the footbridge and through a grove of trees before climbing toward the ridge.",
    )
    await page.keyboard.press("Enter")
    await page.keyboard.type("Bring a map for the return trip.")
    const heading = editor.getByRole("heading")
    await expect(heading).toHaveCSS("font-family", "Georgia, serif")
    const rhythm = await heading.evaluate((h) => {
      const before = h.previousElementSibling!.getBoundingClientRect()
      const body = h.nextElementSibling!
      const after = body.getBoundingClientRect()
      const following = body.nextElementSibling!.getBoundingClientRect()
      const box = h.getBoundingClientRect()
      const paragraph = getComputedStyle(body)
      const heading = getComputedStyle(h)
      const lineHeight = parseFloat(paragraph.lineHeight)
      return {
        paragraphSize: parseFloat(paragraph.fontSize),
        headingSize: parseFloat(heading.fontSize),
        paragraphWeight: Number(paragraph.fontWeight),
        headingWeight: Number(heading.fontWeight),
        wrapped: after.height > lineHeight,
        paragraphGap: following.top - after.bottom,
        lineGap: lineHeight - parseFloat(paragraph.fontSize),
        headingBefore: box.top - before.bottom,
        headingAfter: after.top - box.bottom,
      }
    })
    expect(rhythm.headingSize).toBeGreaterThan(rhythm.paragraphSize)
    expect(rhythm.headingWeight).toBeGreaterThan(rhythm.paragraphWeight)
    expect(rhythm.wrapped).toBe(true)
    expect(rhythm.paragraphGap).toBeGreaterThan(rhythm.lineGap)
    expect(rhythm.headingAfter).toBeGreaterThan(0)
    expect(rhythm.headingBefore).toBeGreaterThan(rhythm.headingAfter)
    expect((await editor.boundingBox())!.width).toBeLessThanOrEqual(31 * 16)
  })
}

test("the host can save an edited Document as Tiptap JSON and restore it on reload", async ({
  page,
}) => {
  await page.goto("/")
  const editor = page.getByRole("textbox", { name: "Document" })
  await editor.focus()
  await page.keyboard.type("Draft")
  await page.keyboard.press("Enter")
  await page.keyboard.type("/")
  await page.keyboard.press("ArrowDown")
  await page.keyboard.press("Enter")
  await page.keyboard.type("Decision")
  await expect(editor.getByRole("heading")).toHaveText("Decision")
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem("document")!)),
  ).toEqual({
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "Draft" }] },
      {
        type: "heading",
        attrs: { level: 1 },
        content: [{ type: "text", text: "Decision" }],
      },
    ],
  })
  await page.reload()
  await expect(editor.locator("p")).toHaveText("Draft")
  await expect(editor.getByRole("heading", { level: 1 })).toHaveText("Decision")
})

test("the menu stays readable when the writer enables reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.goto("/")
  const editor = page.getByRole("textbox", { name: "Document" })
  await editor.focus()
  await page.keyboard.type("/")
  const menu = page.getByRole("listbox")
  await expect(menu).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(menu).toBeHidden()
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.keyboard.press("Backspace")
  await page.keyboard.type("/")
  await expect(menu).toBeVisible()
  const fullyVisible = await menu.evaluate((element) => {
    let ancestor: HTMLElement | null = element
    while (ancestor) {
      if (getComputedStyle(ancestor).opacity !== "1") return false
      ancestor = ancestor.parentElement
    }
    return true
  })
  expect(fullyVisible).toBe(true)
})
