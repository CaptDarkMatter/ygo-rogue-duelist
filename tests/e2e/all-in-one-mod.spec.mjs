// Release check with the community's biggest mod, tKwNw's "Rogue Duelist All-in-One" (user, 2026-12-27: "Add a test that
// checks compatibility with the all in one mod before every release"). 0.2.69 broke every modded start outside English,
// which no test noticed. tools/mod_compat_check.py downloads the mod's latest release and runs this file with its ZIP in
// YGO_MOD_ZIP; without it the test is skipped, so `npm run test:e2e` stays quick.
//
// Boots the game, installs the mod from its ZIP, restarts modded, starts a new run, restarts modded in French (the
// mod texts are only built outside English), then removes the mod and checks the game boots vanilla again.
import { test, expect } from "@playwright/test";

const MOD_ZIP = process.env.YGO_MOD_ZIP;
// Reading, checking and storing a 300 MB mod, and starting Pyodide with it, several times over.
const WHOLE_TEST = 25 * 60_000;
const BIG_STEP = 8 * 60_000;
const LANGUAGE_KEY = "ygo-language"; // core/i18n.js KEY

test.skip(!MOD_ZIP, "set YGO_MOD_ZIP (tools/mod_compat_check.py does)");

// Errors from the page itself. A mod's own console warnings are not counted; uncaught errors and error lines are.
function watchErrors(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });
  return errors;
}

// Clicks `name` if it shows up within `wait` ms; the first-run and modded-start prompts only come sometimes.
async function clickIfShown(page, name, wait = 4000) {
  const target = page.getByRole("button", { name, exact: true });
  try {
    await target.first().waitFor({ state: "visible", timeout: wait });
    await target.first().click();
    return true;
  } catch {
    return false;
  }
}

// Prompts that can come up while the game starts, in any order and only sometimes: preloading and cloud save in a fresh
// browser (startup-choice.js), in English and French, and the All-in-One's own first-start "Device settings" window
// (since mod 3.0.39), saved with its defaults. "Start with mods?" (mod-loader.js) is answered by its first button,
// "Start modded", whatever its wording in the language being tested (French puts a space before the "?").
const STARTUP_PROMPTS =
  /^(Start sooner|Not now|Commencer plus tôt|Pas maintenant|Save device settings)$/;
const PROMPT_POLL = 1000;

// From any (re)load to the main menu, answering the startup prompts as they come.
async function reachMainMenu(page, menuButton) {
  const menu = page.getByRole("button", { name: menuButton, exact: true });
  const prompt = page.getByRole("button", { name: STARTUP_PROMPTS }).or(
    page
      .getByRole("dialog")
      .filter({ has: page.getByRole("heading", { name: /mods\s?\?$/ }) })
      .getByRole("button")
      .first(),
  );
  const end = Date.now() + BIG_STEP;
  while (!(await menu.isVisible())) {
    if (Date.now() > end) throw Error(`"${menuButton}" never showed`);
    if (await failedStart(page).count())
      throw Error(
        `the game did not start: ${await failedStart(page).first().innerText()}`,
      );
    if (await prompt.first().isVisible()) await prompt.first().click();
    else await page.waitForTimeout(PROMPT_POLL);
  }
  // The patch notes window opens over the menu after an update.
  await clickIfShown(page, /^(Close|Fermer)$/, 3000);
}

const failedStart = (page) =>
  page.getByText(/Failed at:|is not defined|Can't find variable/);

test("the All-in-One mod installs, starts a run, works in French and uninstalls", async ({
  page,
}) => {
  test.setTimeout(WHOLE_TEST);
  const errors = watchErrors(page);
  // The web build's one-time offer to download the game for offline play (tools/pwa/pwa.js) would cover the menu.
  await page.addInitScript(() =>
    localStorage.setItem("ygo-offline-offer-seen", "1"),
  );

  await test.step("boot vanilla", async () => {
    await page.goto("/");
    await reachMainMenu(page, "New Run");
  });

  await test.step("install the mod from its ZIP", async () => {
    await page.getByRole("button", { name: "Mods" }).click();
    await page.locator("#mod-file").setInputFiles(MOD_ZIP);
    const install = page.getByRole("button", {
      name: /^(Trust and install|Install)$/,
    });
    await install.waitFor({ timeout: BIG_STEP });
    await install.click();
    await clickIfShown(page, "A separate save", BIG_STEP);
    await expect(
      page.getByRole("button", { name: "Restart game", exact: true }),
    ).toBeVisible({ timeout: BIG_STEP });
  });

  await test.step("restart with the mod on", async () => {
    await page
      .getByRole("button", { name: "Restart game", exact: true })
      .click();
    await reachMainMenu(page, "New Run");
    await expect(failedStart(page)).toHaveCount(0);
    await expect(page.locator(".mods-count")).toBeVisible();
  });

  await test.step("start a new run with the mod", async () => {
    await page.getByRole("button", { name: "New Run" }).click();
    await clickIfShown(page, "Skip tutorial");
    await expect(
      page.getByRole("heading", { name: "Choose a duelist" }),
    ).toBeVisible({ timeout: BIG_STEP });
    await page.getByRole("button", { name: "START RUN" }).click();
    await clickIfShown(page, "Start a normal run");
    await page.getByRole("button", { name: /^Slot 1 Empty/ }).click();
    await expect(
      page.getByRole("heading", { name: "Build your deck" }),
    ).toBeVisible({ timeout: BIG_STEP });
  });

  await test.step("restart modded in French", async () => {
    await page.evaluate((key) => localStorage.setItem(key, "fr"), LANGUAGE_KEY);
    await page.reload();
    await reachMainMenu(page, "Nouvelle partie");
    await expect(failedStart(page)).toHaveCount(0);
  });

  await test.step("remove the mod", async () => {
    await page.evaluate((key) => localStorage.setItem(key, "en"), LANGUAGE_KEY);
    await page.reload();
    await reachMainMenu(page, "New Run");
    await page.getByRole("button", { name: "Mods" }).click();
    await page
      .getByRole("button", { name: "Remove", exact: true })
      .first()
      .click();
    // The confirmation window has its own Remove button.
    await page
      .getByRole("button", { name: "Remove", exact: true })
      .last()
      .click();
    // A loaded mod is removed by a restart, before it loads.
    await reachMainMenu(page, "New Run");
    await expect(page.locator(".mods-count")).toHaveCount(0);
  });

  expect(errors, "errors on the page").toEqual([]);
});
