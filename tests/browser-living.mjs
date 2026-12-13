import assert from "node:assert/strict";
import { expect } from "@playwright/test";
export async function checkLivingBrowser({
  owner,
  angel,
  invitation,
  origin,
  pageFor,
  noOverflow,
}) {
  const close = (page) =>
    page.getByRole("button", { name: "Close dialog", exact: true }).last().click();
  async function room(page) {
    await page.getByRole("button", { name: "Step into your room", exact: false }).click();
    await expect(page.locator(".room-stage canvas")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Explore my room", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
  }
  async function screenshot(page, name) {
    await noOverflow(page);
    await page.screenshot({ path: `test-results/screenshots/${name}.png` });
  }
  try {
    await owner.getByRole("button", { name: "Write a letter", exact: true }).click();
    await owner.getByLabel("Open when…", { exact: true }).fill("you need a cozy evening");
    await owner
      .getByRole("textbox", { name: /^Your letter/ })
      .fill("A warm cup, a quiet room, and a little note from me. You are loved.");
    await owner.getByRole("button", { name: "Seal with love", exact: true }).click();
    await expect(owner.getByRole("dialog")).toHaveCount(0);
    await angel.reload();
    await expect(
      angel.locator(".today-list").getByText("you need a cozy evening", { exact: true }),
    ).toBeVisible();
    await angel.locator("#today").scrollIntoViewIfNeeded();
    await screenshot(angel, "living-home-mobile");
    await room(angel);
    await expect(
      angel.getByRole("button", { name: /Your mailbox.*1 unread letter/ }),
    ).toBeVisible();
    await angel.getByRole("button", { name: "Morning", exact: true }).click();
    await angel.getByRole("button", { name: "Save my room", exact: true }).click();
    await expect(angel.getByText("All cozy & saved", { exact: true })).toBeVisible();
    const morning = await angel.locator(".room-stage canvas").screenshot();
    await screenshot(angel, "living-room-morning-mobile");
    await angel.getByRole("button", { name: "Night", exact: true }).click();
    await angel.getByRole("button", { name: "Save my room", exact: true }).click();
    await expect(angel.getByText("All cozy & saved", { exact: true })).toBeVisible();
    assert.notDeepEqual(await angel.locator(".room-stage canvas").screenshot(), morning);
    await angel
      .locator(".room-stage canvas")
      .screenshot({ path: "test-results/screenshots/living-night-3d.png" });
    await angel.getByRole("button", { name: /Your mailbox/ }).click();
    await expect(
      angel.getByRole("dialog", { name: "Open when you need a cozy evening", exact: true }),
    ).toBeVisible();
    await expect(
      angel.getByText("A warm cup, a quiet room, and a little note from me. You are loved.", {
        exact: true,
      }),
    ).toBeVisible();
    await angel.getByRole("button", { name: "Keep it close", exact: false }).click();
    await expect(
      angel.getByRole("dialog", { name: "Your pixel bedroom", exact: true }),
    ).toBeVisible();
    await expect(
      angel.getByRole("button", { name: /Your mailbox.*Words from your favorite person/ }),
    ).toBeVisible();
    await close(angel);
    const second = await pageFor({ width: 390, height: 844 }, true);
    await second.goto(invitation);
    await expect(second.getByText("Welcome to your little world.", { exact: false })).toBeVisible();
    await expect(
      second
        .locator(".envelope-card")
        .filter({ hasText: "you need a cozy evening" })
        .getByText("A favorite to read again", { exact: true }),
    ).toBeVisible();
    await room(second);
    await expect(second.getByRole("button", { name: "Night", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await second.getByRole("button", { name: "Sunset", exact: true }).click();
    await second.goBack();
    await expect(second.getByText("Keep your little changes?", { exact: true })).toBeVisible();
    await second.getByRole("button", { name: "Keep decorating", exact: true }).click();
    await second.getByRole("button", { name: /Your memory frame/ }).click();
    await expect(second.getByText("Keep your little changes?", { exact: true })).toBeVisible();
    await second.getByRole("button", { name: "Discard & continue", exact: true }).click();
    await expect(
      second.getByRole("dialog", { name: "Your photo memories", exact: true }),
    ).toBeVisible();
    await screenshot(second, "living-memory-gallery-mobile");
    await second
      .getByRole("button", {
        name: "Revisit memory: Our picnic, a memory worth keeping.",
        exact: true,
      })
      .click();
    await expect(
      second.getByRole("dialog", { name: "Your little moment", exact: true }),
    ).toBeVisible();
    await second.goBack();
    await expect(
      second.getByRole("dialog", { name: "Your little moment", exact: true }),
    ).toHaveCount(0);
    await expect(
      second.getByRole("dialog", { name: "Your photo memories", exact: true }),
    ).toBeVisible();
    await close(second);
    await expect(
      second.getByRole("dialog", { name: "Your pixel bedroom", exact: true }),
    ).toBeVisible();
    await close(second);
    await owner.getByRole("button", { name: "Owner inbox", exact: false }).first().click();
    await expect(owner.getByRole("dialog", { name: "Owner inbox", exact: true })).toBeVisible();
    await expect(
      owner.getByRole("heading", { name: "My favorite little day with you. 💗", exact: true }),
    ).toBeVisible();
    await screenshot(owner, "living-owner-inbox-desktop");
    await owner.getByRole("button", { name: "Mark read", exact: true }).first().click();
    await expect(owner.getByText("0 little things to look at", { exact: true })).toBeVisible();
    await close(owner);
    await room(owner);
    await screenshot(owner, "living-room-desktop");
    // Click the mailbox seen in the default isometric view, exercising raycasting
    // as well as the equivalent labeled buttons used by keyboard/touch users.
    const stage = owner.locator(".room-stage canvas"),
      bounds = await stage.boundingBox();
    await stage.click({ position: { x: bounds.width * 0.775, y: bounds.height * 0.42 } });
    await expect(
      owner.getByRole("dialog", { name: "Open when you need a cozy evening", exact: true }),
    ).toBeVisible();
    await owner.getByRole("button", { name: "Keep it close", exact: false }).click();
    await expect(
      owner.getByRole("dialog", { name: "Your pixel bedroom", exact: true }),
    ).toBeVisible();
    await close(owner);
    const visitor = await pageFor({ width: 320, height: 740 }, true);
    await visitor.goto(origin);
    assert.equal((await visitor.request.get(`${origin}/api/activity`)).status(), 401);
    await screenshot(visitor, "living-home-320px");
    await visitor
      .getByRole("navigation", { name: "Mobile navigation" })
      .getByRole("button", { name: "Memories", exact: true })
      .click();
    await expect(
      visitor.getByRole("dialog", { name: "Your photo memories", exact: true }),
    ).toBeVisible();
    await noOverflow(visitor);
    await visitor.goBack();
    await expect(visitor.getByRole("dialog")).toHaveCount(0);
    await expect(visitor).toHaveURL(origin + "/");
    console.log(
      "PASS: living room navigation, day/night renders, saved ambience, cross-device letter reads, owner inbox, gallery, mobile Back, dirty protection, privacy, and 320px navigation",
    );
  } catch (error) {
    await owner
      .screenshot({ path: "test-results/screenshots/living-failure-owner.png" })
      .catch(() => {});
    await angel
      .screenshot({ path: "test-results/screenshots/living-failure-angel.png" })
      .catch(() => {});
    throw error;
  }
}
