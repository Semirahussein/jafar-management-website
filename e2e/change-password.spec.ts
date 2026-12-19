import { test, expect, ADMIN, BASE_URL, uniq } from "./fixtures";
import { newAuthenticatedApiContext, apiPost, expectOk } from "./utils/api-client";
import { uiLogin, uiLogout, entityForm, field, statusNotice, alertBox } from "./utils/ui";

// Change Password: exercises the real UI form against the real backend, using a
// dedicated throwaway user created via the API - never the shared seed/ADMIN
// credentials, since changing those would break every other spec sharing this
// one Playwright run (see fixtures.ts).

const OLD_PASSWORD = "Password123456";
const NEW_PASSWORD = "NewPassword654321";

test.describe("Change Password", () => {
  test("successful change through the UI, old password rejected, new password works", async ({ page }) => {
    const admin = await newAuthenticatedApiContext(BASE_URL, ADMIN.username, ADMIN.password);
    const branch = await expectOk(
      apiPost(admin, "/api/branches", { name: uniq("Change Password Branch"), address: "1 Test Rd" }),
      "create throwaway branch"
    );
    const username = uniq("changepw");
    await expectOk(
      apiPost(admin, "/api/users", {
        username, password: OLD_PASSWORD, role: "QURAN_TEACHER", branchId: branch.id,
        fullName: "Change Password Fixture", email: `${username}@example.test`,
      }),
      "create throwaway user"
    );

    await uiLogin(page, username, OLD_PASSWORD);
    await page.locator(".portal-sidebar-foot").getByRole("button", { name: "Change password", exact: true }).click();

    const form = entityForm(page);
    await field(form, "Current password").fill(OLD_PASSWORD);
    await field(form, "New password").fill(NEW_PASSWORD);
    await field(form, "Confirm new password").fill(NEW_PASSWORD);
    await form.getByRole("button", { name: "Save password", exact: true }).click();

    await expect(statusNotice(page)).toContainText("Password changed.");
    // No forced logout on the website - the session must still be live.
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();

    await uiLogout(page);
    await page.goto("/management");
    await page.getByLabel("Username").fill(username);
    await page.getByLabel("Password").fill(OLD_PASSWORD);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(alertBox(page)).toContainText(/incorrect/i);

    await uiLogin(page, username, NEW_PASSWORD);
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  });

  test("wrong current password shows a form error without signing the user out", async ({ page }) => {
    const admin = await newAuthenticatedApiContext(BASE_URL, ADMIN.username, ADMIN.password);
    const branch = await expectOk(
      apiPost(admin, "/api/branches", { name: uniq("Change Password Branch"), address: "1 Test Rd" }),
      "create throwaway branch"
    );
    const username = uniq("changepw");
    await expectOk(
      apiPost(admin, "/api/users", {
        username, password: OLD_PASSWORD, role: "QURAN_TEACHER", branchId: branch.id,
        fullName: "Change Password Fixture", email: `${username}@example.test`,
      }),
      "create throwaway user"
    );

    await uiLogin(page, username, OLD_PASSWORD);
    await page.locator(".portal-sidebar-foot").getByRole("button", { name: "Change password", exact: true }).click();

    const form = entityForm(page);
    await field(form, "Current password").fill("totally-wrong-password");
    await field(form, "New password").fill(NEW_PASSWORD);
    await field(form, "Confirm new password").fill(NEW_PASSWORD);
    await form.getByRole("button", { name: "Save password", exact: true }).click();

    await expect(alertBox(page)).toContainText(/incorrect/i);
    // Critically: a wrong current password must NOT look like a session-expiry
    // 401 to the frontend - the user stays logged in, still on the dashboard,
    // not bounced back to the login form.
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
    await expect(page.getByLabel("Username")).toHaveCount(0);
  });
});
