import { expect, test, type Browser } from "@playwright/test";
import { ADMIN_STATE, STUDENT_STATE } from "./sessions";

/**
 * Browser tests for free for everyone (phase B), the offline calculators and
 * saved reference tables (phase C) and the protocol lessons (phase D). Each
 * runs on the desktop and phone projects in playwright.config.ts.
 */

/** Turns the switch on or off as the demo administrator, in a separate browser context. */
async function setFreeForEveryone(browser: Browser, on: boolean) {
  const context = await browser.newContext({ storageState: ADMIN_STATE });
  const page = await context.newPage();
  try {
    await page.goto("/admin/plans");
    const turnOn = page.getByRole("button", { name: "Make everything free" });
    const turnOff = page.getByRole("button", { name: "Turn off free for everyone" });
    await expect(turnOn.or(turnOff)).toBeVisible();
    if (on && (await turnOn.isVisible())) {
      await turnOn.click();
      await page.getByRole("dialog").getByRole("button", { name: "Make everything free" }).click();
      await expect(page.getByRole("main").getByText("On: everything is free")).toBeVisible();
    } else if (!on && (await turnOff.isVisible())) {
      await turnOff.click();
      await page.getByRole("dialog").getByRole("button", { name: "Turn it off" }).click();
      await expect(page.getByRole("main").getByText("Off: plans apply")).toBeVisible();
    }
  } finally {
    await context.close();
  }
}

test.describe("offline calculators", () => {
  test("open without signing in and work out a drug infusion rate", async ({ page }) => {
    await page.goto("/tools/calculators");
    await expect(page).toHaveURL(/\/tools\/calculators$/);
    await expect(page.getByRole("heading", { name: "Nursing calculators" })).toBeVisible();
    await expect(page.getByText("Every medication calculation must be independently checked")).toBeVisible();

    await page.getByRole("button", { name: "Drug infusion rate (dose to mL/h)" }).click();
    await page.getByLabel("Prescribed dose").fill("5");
    await page.getByLabel("Weight").fill("70");
    await page.getByLabel("Amount of drug in the bag or syringe").fill("400");
    await page.getByLabel("Total volume of the bag or syringe").fill("250");
    await page.getByRole("button", { name: "Calculate" }).click();
    await expect(page.getByRole("region", { name: "Result" })).toContainText("13.13 mL/h");
    await expect(page.getByRole("region", { name: "Result" })).toContainText("high-alert");
  });

  test("convert a baby's weight from kilograms to grams", async ({ page }) => {
    await page.goto("/tools/calculators");
    await page.getByRole("button", { name: "Unit conversion" }).click();
    await page.getByLabel("Amount", { exact: true }).fill("3.2");
    await page.getByLabel("From", { exact: true }).selectOption("kg");
    await page.getByLabel("To", { exact: true }).selectOption("g");
    await page.getByRole("button", { name: "Calculate" }).click();
    await expect(page.getByRole("region", { name: "Result" })).toContainText("3,200 g");
  });
});

test.describe("reference tables offline", () => {
  test.use({ storageState: STUDENT_STATE });

  test("a free table offers saving for offline use", async ({ page }) => {
    await page.goto("/references/adult-vital-signs");
    await expect(page.getByRole("heading", { name: "Adult vital signs at rest" })).toBeVisible();
    const save = page.getByRole("button", { name: "Save table for offline" });
    await expect(save).toBeVisible();
    await save.click();
    await expect(page.getByRole("main").getByText("Available offline")).toBeVisible();
    await page.goto("/offline");
    await expect(page.getByRole("main").getByText("Reference tables (1)")).toBeVisible();
    await expect(page.getByRole("link", { name: /Nursing calculators/ })).toBeVisible();
  });
});

test.describe("protocol lessons", () => {
  test.use({ storageState: STUDENT_STATE });

  test("the anaphylaxis lesson gives the adrenaline dose and cites its sources", async ({ page }) => {
    await page.goto("/learn/emergency-nursing/anaphylaxis-emergency-treatment");
    await expect(page.getByRole("heading", { level: 1, name: /Anaphylaxis/ })).toBeVisible();
    await expect(page.getByRole("main").getByText("Adult and child over 12 years: 500 micrograms IM (0.5 mL).", { exact: false })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Before you rely on this" })).toBeVisible();
    await expect(page.getByRole("main").getByText("Resuscitation Council UK").first()).toBeVisible();
  });
});

test.describe("free for everyone", () => {
  // The demo database is shared by every test, so this switch is turned off again at the end.
  test.describe.configure({ mode: "serial" });
  test.use({ storageState: STUDENT_STATE });

  test("an administrator makes everything free, and students see it", async ({ page, browser }) => {
    await setFreeForEveryone(browser, true);
    try {
        await page.goto("/plans");
      await expect(page.getByRole("main").getByText("Everything in NurseAcademy is free right now.")).toBeVisible();
      await expect(page.getByRole("button", { name: /Get Student Pro|Try Student Pro/ })).toHaveCount(0);
      await page.getByRole("button", { name: /Account menu/ }).click();
      await expect(page.getByText("Everything free")).toBeVisible();
      await expect(page.getByRole("menuitem", { name: "Plans" })).toHaveCount(0);
    } finally {
      await setFreeForEveryone(browser, false);
    }
  });
});
