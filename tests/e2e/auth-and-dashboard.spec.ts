import { expect, test } from "@playwright/test";
import { STUDENT_STATE } from "./sessions";

test.describe("sign-in and dashboard", () => {
  test("protected pages send visitors to sign in", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard/);
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  });

  test("demo student signs in, sees real figures and signs out", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByText("DEMO MODE")).toBeVisible();
    await page.getByRole("button", { name: /Sign in as demo student/ }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole("heading", { name: /Ama/ })).toBeVisible();
    await expect(page.getByText("Study streak")).toBeVisible();
    await expect(page.getByText("5 days")).toBeVisible();

    await page.getByRole("button", { name: /Account menu/ }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login\?signedOut=1/);
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);
  });

  test("wrong password shows an error", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email address").fill("student.demo@example.com");
    await page.getByLabel("Password").fill("not-the-password1");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    // Next.js also renders an empty route announcer with role="alert".
    await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toContainText("do not match");
  });

  test("register, verify by the demo link and reach the dashboard", async ({ page }) => {
    const email = `e2e.${Date.now()}@example.com`;
    await page.goto("/register");
    await page.getByLabel("Full name").fill("Adjoa Test");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill("Nursing2026");
    await page.getByLabel("Confirm password").fill("Nursing2026");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("Check your email")).toBeVisible();
    await page.getByRole("link", { name: "Verify my email address" }).click();
    await expect(page).toHaveURL(/\/dashboard\?verified=1/);
    await expect(page.getByText("Your email address is verified")).toBeVisible();
    await expect(page.getByText("You are not enrolled in any subjects yet")).toBeVisible();
  });

  test.describe("signed in as the demo student", () => {
    test.use({ storageState: STUDENT_STATE });

    test("study tasks can be added, completed and deleted", async ({ page }, testInfo) => {
      // The demo database is shared by the desktop and phone runs, so each run uses its own task.
      const title = `Revise the cardiac cycle (e2e ${testInfo.project.name} ${Date.now()})`;
      await page.goto("/dashboard");
      await page.getByRole("button", { name: "Add a study task" }).click();
      await page.getByLabel("Task", { exact: true }).fill(title);
      await page.getByRole("button", { name: "Add task" }).click();
      await expect(page.getByRole("main").getByText(title)).toBeVisible();
      // On the phone run, Playwright's tap on this small icon kept landing on the row
      // next to it, so the button is pressed from the keyboard, as a screen reader would.
      const remove = page.getByRole("button", { name: `Delete "${title}"` });
      await remove.focus();
      await page.keyboard.press("Enter");
      await page.getByRole("button", { name: "Delete task" }).click();
      await expect(page.getByRole("main").getByText(title)).toHaveCount(0);
    });

    test("profile can be updated", async ({ page }, testInfo) => {
      await page.goto("/profile");
      // A value the form has not seen before, so Save is enabled on every run.
      await page.getByLabel("Institution").fill(`E2E College of Nursing ${testInfo.project.name} ${Date.now()}`);
      await page.getByRole("button", { name: "Save profile" }).click();
      await expect(page.getByText("Profile saved.")).toBeVisible();
    });
  });

  test("forgot password shows the demo reset link and the reset works", async ({ page }) => {
    await page.goto("/forgot-password");
    await page.getByLabel("Email address").fill("educator.demo@example.com");
    await page.getByRole("button", { name: "Send reset link" }).click();
    await page.getByRole("link", { name: "Choose a new password" }).click();
    await page.getByLabel("New password", { exact: true }).fill("Educator2027");
    await page.getByLabel("Confirm new password").fill("Educator2027");
    await page.getByRole("button", { name: "Save new password" }).click();
    await expect(page).toHaveURL(/\/dashboard\?passwordUpdated=1/);
  });
});
