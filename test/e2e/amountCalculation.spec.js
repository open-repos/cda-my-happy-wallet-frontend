import { expect, test } from "@playwright/test";
import { prepareEnvelopePage } from "./envelopesFixture.mjs";
import { prepareSimulationPage } from "./simulationFixture.mjs";

test.use({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  locale: "fr-FR",
  timezoneId: "Europe/Paris",
});

const openCreation = async (page, trigger, choice) => {
  await page.getByRole("button", { name: trigger, exact: true }).click();
  await page.getByRole("button", { name: choice }).click();
  const dialog = page.getByRole("dialog", { name: "Création au budget" });
  await expect(dialog).toBeVisible();
  return dialog;
};

const mockVisualViewport = (page) =>
  page.addInitScript(() => {
    const viewport = Object.assign(new EventTarget(), {
      width: 390,
      height: 844,
      offsetTop: 0,
      offsetLeft: 0,
      scale: 1,
    });
    Object.defineProperty(window, "visualViewport", {
      configurable: true,
      value: viewport,
    });
  });

const resizeVisualViewport = (page, height, offsetTop = 0) =>
  page.evaluate(
    ({ height, offsetTop }) => {
      Object.assign(window.visualViewport, { height, offsetTop });
      window.visualViewport.dispatchEvent(new Event("resize"));
      window.visualViewport.dispatchEvent(new Event("scroll"));
    },
    { height, offsetTop }
  );

const expectToolbarAt = (toolbar, edge) =>
  expect
    .poll(async () => {
      const box = await toolbar.boundingBox();
      return Math.round(box.y + box.height);
    })
    .toBe(edge);

test("operation amount keeps decimal input and sends only the resolved calculation", async ({
  page,
}) => {
  const state = await prepareEnvelopePage(page);
  await mockVisualViewport(page);
  await page.goto("/home");
  const dialog = await openCreation(
    page,
    "Ajouter une opération ou un événement",
    /^Dépense Opération réelle/
  );
  const title = dialog.getByLabel("Titre", { exact: true });
  await title.fill("Montant calculé");
  const amount = dialog.locator("input[name=amount]");
  await amount.fill("100");
  await expect(amount).toHaveAttribute("inputmode", "decimal");
  const toolbar = dialog.getByRole("group", { name: "Opérateurs de calcul" });
  await expect(toolbar).toHaveCSS("position", "static");

  // Mobile browser emulation has no system keyboard. Reduce VisualViewport
  // and draw a labelled, inert stand-in exclusively for the evidence captures.
  await resizeVisualViewport(page, 550);
  await page.evaluate(() => {
    const keyboard = document.createElement("div");
    keyboard.id = "test-decimal-keyboard";
    keyboard.setAttribute("aria-hidden", "true");
    keyboard.style.cssText =
      "position:fixed;inset:auto 0 0;height:294px;z-index:9999;background:#d1d5dc;padding:8px;display:grid;grid-template-columns:repeat(3,1fr);gap:6px;pointer-events:none;color:#20242c;font:24px system-ui";
    const caption = document.createElement("span");
    caption.style.cssText = "grid-column:1/-1;font:14px system-ui";
    caption.textContent = "Pavé décimal simulé";
    keyboard.append(caption);
    for (const key of [
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      ",",
      "0",
      "⌫",
    ]) {
      const tile = document.createElement("span");
      tile.style.cssText =
        "border-radius:8px;background:#fff;display:grid;place-items:center";
      tile.textContent = key;
      keyboard.append(tile);
    }
    document.body.append(keyboard);
  });
  await expect(toolbar).toHaveCSS("position", "fixed");
  await expectToolbarAt(toolbar, 550);
  await resizeVisualViewport(page, 550, 24);
  await expectToolbarAt(toolbar, 574);
  await resizeVisualViewport(page, 550);
  await expectToolbarAt(toolbar, 550);
  const surface = dialog.locator(".form-dialog__surface");
  const originalScroll = await surface.evaluate((element) => {
    const top = element.scrollTop;
    element.scrollTop += 48;
    return top;
  });
  await expectToolbarAt(toolbar, 550);
  await surface.evaluate(
    (element, top) => (element.scrollTop = top),
    originalScroll
  );
  await page.screenshot({ path: test.info().outputPath("saisie.png") });
  const divide = dialog.getByRole("button", { name: "Diviser", exact: true });
  const apply = toolbar.getByRole("button", { name: "Appliquer le résultat" });
  await expect(apply).toBeDisabled();
  await amount.evaluate((input) => {
    input.addEventListener("blur", () => (input.dataset.blurred = "true"), {
      once: true,
    });
  });
  await divide.tap({ timeout: 3000 });
  await expect(amount).toHaveValue("100÷");
  await expect(apply).toBeDisabled();
  await expect(amount).toBeFocused();
  await expect(amount).not.toHaveAttribute("data-blurred", "true");
  await expect(
    dialog.getByRole("status").filter({ hasText: "Complétez le calcul." })
  ).toBeVisible();
  await page.keyboard.type("0");
  await expect(
    dialog.getByText("La division par zéro est impossible.")
  ).toBeVisible();
  await expect(apply).toBeDisabled();
  expect(state.writes).toHaveLength(0);
  await page.keyboard.press("Backspace");
  await page.keyboard.type("3");
  const result = dialog
    .getByRole("status")
    .filter({ hasText: /33,33.*arrondi/ });
  await expect(result).toBeVisible();
  await expect
    .poll(async () => {
      const box = await result.boundingBox();
      return box.y + box.height <= (await toolbar.boundingBox()).y;
    })
    .toBe(true);
  await apply.tap();
  await expect(amount).toHaveValue("33,33");
  await expect(amount).toBeFocused();
  await expect(amount).not.toHaveAttribute("data-blurred", "true");
  await expect(apply).toBeDisabled();
  await expect(
    dialog.getByRole("status").filter({ hasText: /Arrondi au centime\./ })
  ).toBeVisible();
  expect(state.writes).toHaveLength(0);

  await amount.fill("2");
  await toolbar.getByRole("button", { name: "Additionner" }).tap();
  await page.keyboard.type("3");
  await toolbar.getByRole("button", { name: "Multiplier" }).tap();
  await page.keyboard.type("4");
  await expect(amount).toHaveValue("2+3×4");
  await expect(
    dialog.getByRole("status").filter({ hasText: /14,00/ })
  ).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("formule.png") });
  await apply.tap();
  await expect(amount).toHaveValue("14,00");
  await expect(
    dialog.getByRole("status").filter({ hasText: /Résultat 14,00/ })
  ).toHaveCount(1);
  await expect(amount).toBeFocused();
  await expect(amount).not.toHaveAttribute("data-blurred", "true");
  await expect(apply).toBeDisabled();
  expect(state.writes).toHaveLength(0);
  await page.screenshot({ path: test.info().outputPath("calcul.png") });

  await page.setViewportSize({ width: 320, height: 844 });
  await page.evaluate(() => (document.documentElement.style.fontSize = "130%"));
  await expectToolbarAt(toolbar, 550);
  for (const name of [
    "Additionner",
    "Soustraire",
    "Multiplier",
    "Diviser",
    "Appliquer le résultat",
  ]) {
    const box = await toolbar
      .getByRole("button", { name, exact: true })
      .boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(48);
    expect(box.height).toBeGreaterThanOrEqual(48);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
  }
  await page.evaluate(() => (document.documentElement.style.fontSize = ""));
  await page.setViewportSize({ width: 390, height: 844 });

  await title.focus();
  await expect(toolbar).toHaveCSS("position", "static");
  await amount.focus();
  await expectToolbarAt(toolbar, 550);
  await page
    .locator("#test-decimal-keyboard")
    .evaluate((deck) => deck.remove());
  await resizeVisualViewport(page, 844);
  await expect(toolbar).toHaveCSS("position", "static");
  await dialog.getByLabel("Titre", { exact: true }).fill("Montant calculé");
  await dialog
    .getByRole("combobox", { name: "Catégorie", exact: true })
    .click();
  await dialog
    .getByRole("option", { name: "Alimentation", exact: true })
    .click();
  await dialog
    .getByRole("button", { name: "Enregistrer", exact: true })
    .click();
  await expect(dialog).toBeHidden();
  expect(state.writes).toHaveLength(1);
  expect(state.writes[0].body).toMatchObject({ amount: "14.00" });
});

test("calendar creation applies precedence and rejects a zero result", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-10-18T10:00:00Z"));
  await prepareSimulationPage(page);
  const writes = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && /\/v1\/events$/.test(request.url()))
      writes.push(request.postDataJSON());
  });
  await mockVisualViewport(page);
  await page.goto("/calendrier");
  const form = await openCreation(
    page,
    "Ajouter au calendrier",
    /^Événement confirmé/
  );
  await form.getByLabel("Titre", { exact: true }).fill("Événement de test");
  const field = form.locator("input[name=amount]");
  await field.fill("12 − 12");
  await resizeVisualViewport(page, 550);
  const toolbar = form.getByRole("group", { name: "Opérateurs de calcul" });
  await expectToolbarAt(toolbar, 550);
  await form.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(
    form.getByText("Le résultat doit être strictement positif.")
  ).toBeVisible();
  expect(writes).toHaveLength(0);
  await field.fill("2+3");
  await field.press("=");
  await expect(field).toHaveValue("5,00");
  expect(writes).toHaveLength(0);
  await field.fill("20 + 1 200 ÷ 12 − 4,20");
  await expect(
    form.getByRole("status").filter({ hasText: /115,80/ })
  ).toBeVisible();
  await form.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(form).toBeHidden();
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({ amount: "115.80" });
});
