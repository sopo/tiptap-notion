import { expect, test } from "@playwright/test"

test("the installed Editor renders a writable Document", async ({ page }) => {
  await page.goto("/")
  const editor = page.getByRole("textbox", { name: "Document" })
  await editor.fill("First paragraph")
  await expect(editor.locator("p")).toHaveText("First paragraph")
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
    const heading = editor.getByRole("heading")
    const paragraph = editor.locator("p")
    await expect(heading).toHaveCSS("font-family", "Georgia, serif")
    const rhythm = await paragraph.evaluate((p) => {
      const paragraph = getComputedStyle(p)
      const heading = getComputedStyle(p.nextElementSibling!)
      return {
        paragraphSize: parseFloat(paragraph.fontSize),
        headingSize: parseFloat(heading.fontSize),
        paragraphWeight: Number(paragraph.fontWeight),
        headingWeight: Number(heading.fontWeight),
        paragraphGap: parseFloat(paragraph.marginBottom),
        lineGap:
          parseFloat(paragraph.lineHeight) - parseFloat(paragraph.fontSize),
        headingBefore: parseFloat(heading.marginTop),
        headingAfter: parseFloat(heading.marginBottom),
      }
    })
    expect(rhythm.headingSize).toBeGreaterThan(rhythm.paragraphSize)
    expect(rhythm.headingWeight).toBeGreaterThan(rhythm.paragraphWeight)
    expect(rhythm.paragraphGap).toBeGreaterThan(rhythm.lineGap)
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
