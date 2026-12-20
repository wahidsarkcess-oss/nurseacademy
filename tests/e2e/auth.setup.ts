import { expect, test as setup } from "@playwright/test";
import { ADMIN_STATE, STUDENT_STATE } from "./sessions";

/**
 * Signs in once as each demo account and saves the session, so the other
 * browser tests reuse it. Signing in before every test tripped the app's
 * sign-in limit (10 tries per account in 10 minutes) partway through a run.
 */
for (const [who, path] of [
  ["student", STUDENT_STATE],
  ["administrator", ADMIN_STATE],
] as const) {
  setup(`sign in as the demo ${who}`, async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: new RegExp(`Sign in as demo ${who}`) }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await page.context().storageState({ path });
  });
}
