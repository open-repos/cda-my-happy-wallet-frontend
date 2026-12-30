import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { prepareProtectedPage } from "../visual/fixtures.mjs";

const keyboardViewport = async (page, width) => {
  await page.addInitScript((width) => {
    const viewport = Object.assign(new EventTarget(), {
      height: 844,
      offsetTop: 0,
      width,
      offsetLeft: 0,
      scale: 1,
    });
    Object.defineProperty(window, "visualViewport", {
      configurable: true,
      value: viewport,
    });
    window.setKeyboardViewport = (height, offsetTop = 0) => {
      Object.assign(viewport, { height, offsetTop });
      viewport.dispatchEvent(new Event("resize"));
      viewport.dispatchEvent(new Event("scroll"));
    };
  }, width);
};

const assertFits = async (dialog) => {
  expect(
    await dialog.locator(".form-dialog__surface").evaluate((surface) => {
      const bounds = surface.getBoundingClientRect();
      return {
        overflow: surface.scrollWidth > surface.clientWidth + 1,
        wideFields: [
          ...surface.querySelectorAll(
            "input:not([type=hidden]),select,[role=combobox]"
          ),
        ]
          .filter((field) => {
            const box = field.getBoundingClientRect();
            return (
              box.width && (box.left < bounds.left || box.right > bounds.right)
            );
          })
          .map((field) => field.name || field.id),
      };
    })
  ).toEqual({ overflow: false, wideFields: [] });
};

const assertDirection = async (radio, icon) => {
  await expect(
    radio.locator("..").locator(`svg[data-icon="${icon}"][aria-hidden="true"]`)
  ).toBeVisible();
};

const assertAboveKeyboard = async (field) => {
  await expect
    .poll(() =>
      field.evaluate((field) => {
        const box = field.getBoundingClientRect();
        const surface = field
          .closest(".form-dialog__surface")
          .getBoundingClientRect();
        const viewport = window.visualViewport;
        return {
          visible:
            box.top >= Math.max(surface.top, viewport.offsetTop) &&
            box.bottom <=
              Math.min(surface.bottom, viewport.offsetTop + viewport.height),
          top: box.top,
          bottom: box.bottom,
          surfaceTop: surface.top,
          surfaceBottom: surface.bottom,
        };
      })
    )
    .toMatchObject({ visible: true });
};

for (const width of [320, 390, 768, 1440]) {
  test(`fixed charge/income share the popup and survive keyboard transitions at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await keyboardViewport(page, width);
    await prepareProtectedPage(page);
    const writes = [];
    let reject = true;
    await page.route(/\/v1\/operations-fixes\/charges(?:\?.*)?$/, (route) => {
      if (route.request().method() === "POST") {
        writes.push(route.request().postDataJSON());
        return route.fulfill({
          status: reject ? 500 : 201,
          json: {
            success: !reject,
            data: { ...writes.at(-1), idOperationFixe: 9 },
          },
        });
      }
      return route.fulfill({
        json: {
          success: true,
          data: [],
          meta: { hasNext: false, nextCursor: null, limit: 100 },
        },
      });
    });
    await page.goto("/home/operations-fixes");
    const add = page.getByRole("button", { name: "Ajouter", exact: true });
    await add.click();
    const dialog = page.getByRole("dialog", {
      name: "Ajouter un élément fixe",
    });
    await expect(dialog).toBeVisible();
    const charge = dialog.getByRole("radio", { name: "Charge", exact: true });
    const income = dialog.getByRole("radio", { name: "Entrée", exact: true });
    await assertDirection(charge, "arrow-up");
    await assertDirection(income, "arrow-down");
    await charge.focus();
    await charge.press("ArrowRight");
    await expect(income).toBeChecked();
    await income.press("ArrowLeft");
    await expect(charge).toBeChecked();
    await expect(page.locator("#root")).toHaveAttribute("inert", "");
    await expect(page.locator(".quick-add-dock")).toBeHidden();
    await page.evaluate(() => window.setKeyboardViewport(380, 24));
    const title = dialog.getByLabel("Titre de la charge");
    await title.fill("Loyer partagé");
    await assertAboveKeyboard(title);
    await dialog.getByLabel("Montant total par échéance").fill("1000");
    await assertAboveKeyboard(dialog.getByLabel("Montant total par échéance"));
    await dialog.getByLabel("Ma part de la charge (%)").fill("50");
    await assertAboveKeyboard(dialog.getByLabel("Ma part de la charge (%)"));
    await income.check();
    await dialog.getByLabel("Titre de l’entrée").fill("Pension");
    await assertAboveKeyboard(dialog.getByLabel("Titre de l’entrée"));
    await dialog.getByLabel("Montant reçu par mois").fill("250,50");
    await charge.check();
    await expect(title).toHaveValue("Loyer partagé");
    await assertAboveKeyboard(title);
    await assertFits(dialog);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    const save = dialog.getByRole("button", { name: "Enregistrer la charge" });
    await save.click();
    await expect(dialog).toContainText(
      "La charge n’a pas pu être enregistrée."
    );
    await expect(title).toHaveValue("Loyer partagé");
    reject = false;
    await save.click();
    await expect(dialog).toBeHidden();
    await page.evaluate(() => window.setKeyboardViewport(844));
    await expect(add).toBeFocused();
    await expect(page.locator("#root")).not.toHaveAttribute("inert");
    expect(writes).toHaveLength(2);
    await add.click();
    await assertAboveKeyboard(dialog.getByLabel("Titre de la charge"));
    await dialog.getByRole("button", { name: "Annuler", exact: true }).click();
    await expect(add).toBeFocused();
  });

  test(`operation date aligns with other fields without horizontal scroll at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await keyboardViewport(page, width);
    await prepareProtectedPage(page);
    await page.goto("/calendrier");
    if (width < 768) {
      await page
        .getByRole("button", { name: "Ajouter une opération ou un événement" })
        .click();
    } else {
      // The same provider is also opened from calendar actions on desktop.
      await page.goto("/operations");
      await page
        .getByRole("button", { name: "Ajouter une opération", exact: true })
        .click();
    }
    await page
      .getByRole("button", { name: /^Dépense Opération réelle/ })
      .click();
    const form = page.locator(".one-off-form");
    await expect(form).toBeVisible();
    await assertDirection(
      form.getByRole("radio", { name: "Dépense" }),
      "arrow-up"
    );
    await assertDirection(
      form.getByRole("radio", { name: "Entrée" }),
      "arrow-down"
    );
    const date = form.locator('input[type="date"]');
    await date.fill("2026-10-28");
    await expect(date).toHaveCSS("appearance", "none");
    for (const fontSize of ["100%", "200%"]) {
      await page.evaluate(
        (value) => (document.documentElement.style.fontSize = value),
        fontSize
      );
      const sizing = await form.evaluate((form) => {
        return {
          width: form.clientWidth,
          scroll: form.scrollWidth,
          wide: [...form.querySelectorAll("*")]
            .filter(
              (node) =>
                node.scrollWidth > node.clientWidth + 1 ||
                node.getBoundingClientRect().right >
                  form.getBoundingClientRect().right + 1
            )
            .map((node) => ({
              tag: node.tagName,
              type: node.type,
              name: node.name,
              class: node.className,
              width: node.clientWidth,
              scroll: node.scrollWidth,
              left: node.getBoundingClientRect().left,
              right: node.getBoundingClientRect().right,
            })),
        };
      });
      expect(sizing.scroll <= sizing.width + 1, JSON.stringify(sizing)).toBe(
        true
      );
      const dateBox = await date.boundingBox();
      const currencyBox = await form
        .locator('select[name="currency"]')
        .boundingBox();
      expect(Math.abs(dateBox.width - currencyBox.width)).toBeLessThanOrEqual(
        1
      );
      if (width < 768) {
        await page.evaluate(() => window.setKeyboardViewport(380, 24));
        await date.focus();
        await assertAboveKeyboard(date);
        await assertFits(
          page.getByRole("dialog", { name: "Création au budget" })
        );
      }
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      )
    ).toBe(true);
    await page.screenshot({ path: test.info().outputPath("aligned-date.png") });
  });
}

for (const [path, triggerName, choice, submit] of [
  [
    "/home",
    "Ajouter une opération ou un événement",
    /^Dépense Opération réelle/,
    false,
  ],
  ["/calendrier", "Ajouter au calendrier", /^Événement confirmé/, true],
]) {
  test(`iPhone-width creation recovers from keyboard resizing on ${path}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await keyboardViewport(page, 390);
    await page.clock.setFixedTime(new Date("2026-10-18T10:00:00Z"));
    await prepareProtectedPage(page);
    let writes = 0;
    await page.route(/\/v1\/events(?:\?.*)?$/, async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      writes++;
      return route.fulfill({
        status: 201,
        json: { data: { id: 501, ...route.request().postDataJSON() } },
      });
    });
    await page.goto(path);
    const layout = page.locator(".protected-layout");
    const trigger = page.getByRole("button", {
      name: triggerName,
      exact: true,
    });
    const initialHeight = await layout.evaluate((el) => el.clientHeight);
    await trigger.click();
    const scrollBefore = await layout.evaluate((el) => el.scrollTop);
    await page.getByRole("button", { name: choice }).click();
    const dialog = page.getByRole("dialog", { name: "Création au budget" });
    if (submit) {
      const impact = dialog.getByRole("group", {
        name: "Impact sur le budget",
      });
      await assertDirection(
        impact.getByRole("radio", { name: "Dépense" }),
        "arrow-up"
      );
      await assertDirection(
        impact.getByRole("radio", { name: "Entrée" }),
        "arrow-down"
      );
    }
    const title = dialog.getByLabel("Titre", { exact: true });
    await title.fill("Exemple synthétique");
    await page.evaluate(() => window.setKeyboardViewport(380, 24));
    await assertAboveKeyboard(title);
    await page.screenshot({ path: test.info().outputPath("saisie.png") });
    expect
      .soft(await layout.evaluate((el) => el.clientHeight))
      .toBe(initialHeight);
    await page.evaluate(() => window.setKeyboardViewport(844));
    await expect(dialog).toHaveCSS("height", "844px");
    await expect(title).toHaveValue("Exemple synthétique");

    await dialog.locator("input[name=amount]").fill("12,50");
    await page.evaluate(() => window.setKeyboardViewport(380, 24));
    await dialog
      .getByRole("button", {
        name: submit ? "Enregistrer" : "Annuler",
        exact: true,
      })
      .click();
    await expect(dialog).toBeHidden();
    await page.screenshot({
      path: test.info().outputPath("dialogue-ferme.png"),
    });
    await expect
      .soft(page.locator(".quick-add-fab"))
      .toBeHidden({ timeout: 1000 });
    await page.evaluate(() => window.setKeyboardViewport(844));
    await expect(trigger).toBeFocused();
    // A successful write can briefly reserve a separate notification strip.
    await expect
      .poll(() => layout.evaluate((el) => el.clientHeight), { timeout: 10_000 })
      .toBe(initialHeight);
    expect(await layout.evaluate((el) => el.scrollTop)).toBe(scrollBefore);
    await expect
      .poll(() =>
        layout.evaluate((el) => {
          el.scrollTop = el.scrollHeight;
          return el.scrollTop;
        })
      )
      .toBeGreaterThan(0);
    expect(writes).toBe(submit ? 1 : 0);
  });
}

test("iPhone-width conversion stays above the keyboard without scrolling the calendar", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await keyboardViewport(page, 390);
  await page.clock.setFixedTime(new Date("2026-10-27T10:00:00Z"));
  await prepareProtectedPage(page);
  const writes = [];
  await page.route(
    /\/v1\/event-occurrences\/8\/2026-10-20\/realize$/,
    (route) => {
      writes.push(route.request().postDataJSON());
      if (writes.length === 1) return route.fulfill({ status: 422 });
      return route.fulfill({ status: 204 });
    }
  );
  await page.goto("/calendrier");
  const layout = page.locator(".protected-layout");
  const trigger = page.getByRole("button", { name: /^Convertir Assurance / });
  await trigger.scrollIntoViewIfNeeded();
  const calendarScroll = () => layout.evaluate((el) => el.scrollTop);
  const scrollBefore = await calendarScroll();
  // A tap on an iPhone does not necessarily give the button focus.
  await trigger.evaluate((button) => button.click());
  const dialog = page.getByRole("dialog", { name: "Convertir en opération" });
  const title = dialog.getByLabel("Titre", { exact: true });
  await expect(
    dialog.getByRole("button", { name: "Fermer le formulaire" })
  ).toBeFocused();
  await expect(title).toHaveValue("Assurance");

  await title.fill("Assurance constatée");
  await page.evaluate(() => window.setKeyboardViewport(380, 24));
  await assertAboveKeyboard(title);
  expect(await calendarScroll()).toBe(scrollBefore);
  await page.screenshot({
    clip: { x: 0, y: 24, width: 390, height: 380 },
    path: test.info().outputPath("conversion-clavier.png"),
  });

  await dialog.getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.evaluate(() => window.setKeyboardViewport(844));
  await expect(trigger).toBeFocused();
  expect(await calendarScroll()).toBe(scrollBefore);
  expect(writes).toEqual([]);

  await trigger.click();
  const amount = dialog.getByLabel(/^Montant/);
  await amount.fill("120 ÷ 3");
  await page.evaluate(() => window.setKeyboardViewport(380, 24));
  await assertAboveKeyboard(amount);
  const save = dialog.getByRole("button", { name: "Enregistrer l’opération" });
  await save.click();
  await expect(
    dialog.getByRole("alert").filter({ hasText: "L’enregistrement a échoué" })
  ).toHaveCount(1);
  await expect(amount).toHaveValue("120 ÷ 3");
  expect(writes).toEqual([expect.objectContaining({ amount: "40.00" })]);

  await save.click();
  await expect(dialog).toBeHidden();
  await page.evaluate(() => window.setKeyboardViewport(844));
  // The fixture returns the same occurrence after the successful refresh.
  await expect(trigger).toBeFocused();
  expect(await calendarScroll()).toBe(scrollBefore);
  expect(writes).toEqual([
    expect.objectContaining({ amount: "40.00" }),
    expect.objectContaining({ amount: "40.00" }),
  ]);
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Événement converti en opération." })
  ).toHaveCount(1);
});

test("the entire calendar remains reachable when the keyboard pans the document", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await keyboardViewport(page, 390);
  await page.clock.setFixedTime(new Date("2026-10-27T10:00:00Z"));
  await prepareProtectedPage(page);
  await page.addInitScript(() =>
    localStorage.setItem("mhw.calendar.mode", "forecast")
  );
  await page.goto("/calendrier");
  await expect(page.locator(".budget-calendar__theoretical")).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^Convertir Assurance / })
  ).toBeVisible();
  const layout = page.locator(".protected-layout");
  const days = page.locator(".budget-day");
  await expect(days).toHaveCount(42);
  const trigger = page.locator(".quick-add-fab");
  const dialog = page.getByRole("dialog", { name: "Création au budget" });
  // The Web visual workflow publishes this subdirectory as synthetic evidence.
  const capture = (stage) =>
    page.screenshot({
      path: join(
        test.info().project.outputDir,
        "web-visual",
        test.info().project.name,
        `calendar-${stage}.png`
      ),
    });
  const geometry = () =>
    layout.evaluate((el) => ({
      scroll: el.scrollTop,
      top: el.getBoundingClientRect().top,
      height: el.clientHeight,
      documentScroll: window.scrollY,
      overflow: getComputedStyle(el).overflowY,
      html: document.documentElement.style.overflow,
      body: document.body.style.overflow,
    }));
  for (const [scrolled, hideFirst] of [
    [false, false],
    [true, false],
    [true, true],
  ]) {
    if (scrolled)
      await days.first().evaluate((day) => {
        const container = day.closest(".protected-layout");
        container.scrollTop +=
          day.getBoundingClientRect().bottom - innerHeight + 8;
      });
    const before = await geometry();
    const record = scrolled && !hideFirst;
    if (record) await capture("before");
    await trigger.click();
    await page
      .getByRole("button", { name: /^Dépense Opération réelle/ })
      .click();
    const amount = dialog.locator("input[name=amount]");
    await amount.fill("12,50");
    await page.evaluate(() => window.setKeyboardViewport(380, 24));
    await assertAboveKeyboard(amount);
    // Model a browser revealing the focused field. Even overflow:hidden
    // permits programmatic scrolling when the document has excess height.
    await page.evaluate(() =>
      window.scrollBy(0, innerHeight - visualViewport.height)
    );
    if (record) await capture("simulated-keyboard");
    if (hideFirst) {
      await amount.blur();
      await page.evaluate(() => window.setKeyboardViewport(844));
      await expect(dialog).toHaveCSS("height", "844px");
    }
    await dialog.getByRole("button", { name: "Annuler", exact: true }).click();
    await expect(dialog).toBeHidden();
    if (!hideFirst) await page.evaluate(() => window.setKeyboardViewport(844));
    await expect(trigger).toBeFocused();
    await expect(page.locator("[inert]")).toHaveCount(0);
    if (record) await capture("closed");
    expect(await geometry()).toEqual({
      ...before,
      overflow: "auto",
      height: 844,
      top: 0,
      documentScroll: 0,
    });
    expect(
      await page.evaluate(() => document.scrollingElement.scrollHeight)
    ).toBeLessThanOrEqual(845);
  }
  // Bring the last row into the lower half of the scrollport. A DOM
  // visibility check alone also passes for clipped, offscreen buttons.
  const day = days.last();
  const before = await geometry();
  await day.evaluate((el) => {
    const scroller = el.closest(".protected-layout");
    scroller.scrollTop += el.getBoundingClientRect().top - innerHeight * 0.7;
  });
  expect((await geometry()).scroll).toBeGreaterThan(before.scroll);
  await expect(day).toBeInViewport({ ratio: 1 });
  await capture("last-week");
  expect(
    await day.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return el.contains(
        document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
      );
    })
  ).toBe(true);
});
