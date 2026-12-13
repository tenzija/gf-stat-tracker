import assert from "node:assert/strict";
import { expect } from "@playwright/test";
import sharp from "sharp";

// Runs only inside the production smoke harness, using its disposable replica set.
export async function checkWorldBrowser({ owner, angel, invitation, origin, pageFor, noOverflow }) {
  async function openRoom(page) {
    await page.getByRole("button", { name: /Enter your bedroom/ }).click();
    await expect(page.getByRole("dialog", { name: "Your pixel bedroom" })).toBeVisible();
    await page.getByRole("button", { name: "Decorate my room", exact: true }).click();
    await expect(page.getByRole("tab", { name: "Bedroom", exact: true })).toBeVisible();
  }
  async function close(page) {
    await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  }
  async function openJar(page) {
    await page.getByRole("button", { name: /Make a little wish/ }).click();
    await expect(page.getByRole("dialog", { name: "Your wish jar" })).toBeVisible();
  }
  async function screenshot(page, name) {
    await noOverflow(page);
    await page.getByRole("dialog").evaluate((el) => {
      el.scrollTop = 0;
    });
    await page.screenshot({ path: `test-results/screenshots/${name}.png` });
  }
  try {
    await owner.setViewportSize({ width: 820, height: 900 });
    await noOverflow(owner);
    const headerFits = await owner
      .locator(".site-header")
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
    assert.equal(headerFits, true, "Navigation must fit tablet widths");
    await owner.setViewportSize({ width: 1365, height: 900 });
    await openRoom(owner);
    await expect(owner.locator(".room-stage canvas")).toBeVisible({ timeout: 20_000 });
    await expect(owner.getByText("Building your tiny world…", { exact: true })).toHaveCount(0);
    const scene = await owner.locator(".room-stage canvas").screenshot();
    const stats = await sharp(scene).stats();
    assert.ok(
      stats.channels.slice(0, 3).some((channel) => channel.stdev > 12),
      "3D canvas must render a room, not a blank color",
    );
    // Pointer orbit changes the rendered view, even with reduced motion enabled.
    const bounds = await owner.locator(".room-stage canvas").boundingBox();
    await owner.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    await owner.mouse.down();
    await owner.mouse.move(bounds.x + bounds.width / 2 + 60, bounds.y + bounds.height / 2, {
      steps: 8,
    });
    await owner.mouse.up();
    assert.notDeepEqual(await owner.locator(".room-stage canvas").screenshot(), scene);
    await owner.getByRole("button", { name: "Reset room camera", exact: true }).click();
    await owner.getByRole("tab", { name: "Bedroom", exact: true }).focus();
    await owner.keyboard.press("ArrowRight");
    await expect(owner.getByRole("tab", { name: "Gaming setup", exact: true })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await owner.getByRole("tab", { name: "Gaming setup", exact: true }).click();
    await expect(owner.getByRole("button", { name: /Live on air/ })).toBeDisabled();
    await owner.getByRole("button", { name: /Double the dream/ }).click();
    await owner.getByRole("tab", { name: "Your avatar", exact: true }).click();
    await owner.getByRole("button", { name: "Skin tone 3", exact: true }).click();
    await owner.getByRole("button", { name: "Hair color 6", exact: true }).click();
    await owner.getByRole("button", { name: "Space buns", exact: true }).click();
    await owner.getByRole("tab", { name: "Companion", exact: true }).click();
    await owner.getByLabel("Your companion’s name").fill("Cloudy");
    await owner.getByRole("button", { name: "Cinnamoroll", exact: true }).click();
    await owner.getByRole("button", { name: "Player two", exact: true }).click();
    await owner.getByRole("tab", { name: "Bedroom", exact: true }).click();
    await owner.getByRole("button", { name: "Lavender dream", exact: true }).click();
    await owner.getByRole("button", { name: "Save my room", exact: true }).click();
    await expect(owner.getByText("All cozy & saved", { exact: true })).toBeVisible();
    await screenshot(owner, "bedroom-desktop");
    await owner
      .locator(".room-stage canvas")
      .screenshot({ path: "test-results/screenshots/room-3d.png" });
    await close(owner);

    await openRoom(angel);
    await expect(angel.getByText("Cloudy says…", { exact: true })).toBeVisible();
    await angel.getByRole("button", { name: "Collect today’s hello", exact: true }).click();
    await expect(
      angel.getByRole("button", { name: "Today’s hello collected", exact: true }),
    ).toBeDisabled();
    await angel.getByText("Arrange your room", { exact: true }).click();
    await angel.getByLabel("Move an item").selectOption("avatar");
    await angel.getByRole("button", { name: "Move right", exact: true }).click();
    await angel.getByRole("button", { name: "Rotate selected item", exact: true }).click();
    await angel.getByRole("button", { name: "Save my room", exact: true }).click();
    await expect(angel.getByText("All cozy & saved", { exact: true })).toBeVisible();
    await screenshot(angel, "bedroom-mobile");
    await close(angel);
    await openRoom(angel);
    await expect(
      angel.getByRole("button", { name: "Today’s hello collected", exact: true }),
    ).toBeDisabled();
    await angel.getByRole("button", { name: "Strawberry milk", exact: true }).click();
    await close(angel);
    await expect(angel.getByText("Keep your little changes?", { exact: true })).toBeVisible();
    await angel.getByRole("button", { name: "Discard & close", exact: true }).click();

    await openJar(angel);
    await angel
      .getByLabel("What are you wishing for?", { exact: true })
      .fill("A cozy evening with matching mugs");
    await angel.getByRole("button", { name: "Make a wish", exact: true }).click();
    await expect(angel.locator(".wish-text")).toHaveText("A cozy evening with matching mugs");
    await screenshot(angel, "wish-jar-mobile");
    await close(angel);
    await openJar(owner);
    await expect(owner.locator(".wish-text")).toHaveText("A cozy evening with matching mugs");
    await owner.getByRole("button", { name: "Pick a wish", exact: true }).click();
    await owner
      .getByLabel("A little note for her", { exact: true })
      .fill("Saturday, just us. I’ll bring the hot chocolate.");
    await owner.getByRole("button", { name: "Make a plan", exact: true }).click();
    await expect(
      owner.getByText("A little plan is taking shape. ♡", { exact: true }),
    ).toBeVisible();
    await screenshot(owner, "wish-jar-desktop");
    await openJar(angel);
    await angel.getByRole("button", { name: "A little plan", exact: true }).click();
    await expect(
      angel.getByText("Saturday, just us. I’ll bring the hot chocolate.", { exact: true }),
    ).toBeVisible();
    await expect(angel.getByRole("button", { name: "It came true", exact: true })).toHaveCount(0);
    await expect(angel.getByRole("button", { name: "Edit", exact: true })).toHaveCount(0);
    await close(angel);
    await owner.getByRole("button", { name: "Open wish", exact: true }).click();
    await owner.getByRole("button", { name: "It came true", exact: true }).click();
    await expect(owner.locator(".wish-fulfilled-label")).toBeVisible();
    await close(owner);
    await openJar(angel);
    await angel
      .getByLabel("What are you wishing for?", { exact: true })
      .fill("An unfinished little thought");
    await close(angel);
    await expect(
      angel.getByText("A little thought is still unsaved", { exact: true }),
    ).toBeVisible();
    await angel.getByRole("button", { name: "Keep writing", exact: true }).click();
    await expect(angel.getByLabel("What are you wishing for?", { exact: true })).toHaveValue(
      "An unfinished little thought",
    );
    await close(angel);
    await angel.getByRole("button", { name: "Discard & close", exact: true }).click();

    const small = await pageFor({ width: 320, height: 740 }, true);
    await small.goto(invitation);
    await expect(small.getByText("Welcome to your little world.", { exact: false })).toBeVisible();
    await openRoom(small);
    await expect(small.locator(".room-stage canvas")).toBeVisible();
    await screenshot(small, "bedroom-320px");
    await small.locator(".room-stage canvas").evaluate((canvas) => {
      canvas.getContext("webgl2").getExtension("WEBGL_lose_context").loseContext();
    });
    await expect(small.getByText("A little room, in simple mode", { exact: true })).toBeVisible();
    await small.getByRole("button", { name: "Retry 3D view", exact: true }).click();
    await expect(small.locator(".room-stage canvas")).toBeVisible();
    await expect(small.getByText("Building your tiny world…", { exact: true })).toHaveCount(0);
    await small.getByRole("tab", { name: "Companion", exact: true }).click();
    await noOverflow(small);
    await close(small);
    await openJar(small);
    await noOverflow(small);
    await close(small);

    const fallback = await pageFor({ width: 390, height: 844 }, true);
    await fallback.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (name, ...args) {
        if (name === "webgl2" || name === "webgl" || name === "experimental-webgl") return null;
        return original.call(this, name, ...args);
      };
    });
    await fallback.goto(invitation);
    await expect(
      fallback.getByText("Welcome to your little world.", { exact: false }),
    ).toBeVisible();
    await openRoom(fallback);
    await expect(
      fallback.getByText("A little room, in simple mode", { exact: true }),
    ).toBeVisible();
    await fallback.getByRole("button", { name: "Strawberry milk", exact: true }).click();
    await fallback.getByRole("button", { name: "Save my room", exact: true }).click();
    await expect(fallback.getByText("All cozy & saved", { exact: true })).toBeVisible();
    await screenshot(fallback, "bedroom-webgl-fallback");
    await close(fallback);

    const publicPage = await pageFor({ width: 390, height: 844 }, true);
    await publicPage.goto(origin);
    await openJar(publicPage);
    await expect(
      publicPage.getByText("A little secret garden of wishes", { exact: true }),
    ).toBeVisible();
    await expect(
      publicPage.getByText("A cozy evening with matching mugs", { exact: true }),
    ).toHaveCount(0);
    await close(publicPage);
    await openRoom(publicPage);
    await expect(
      publicPage.getByRole("button", { name: "Lavender dream", exact: true }),
    ).toBeDisabled();
    await expect(publicPage.getByRole("button", { name: "Save my room", exact: true })).toHaveCount(
      0,
    );
    await close(publicPage);
    console.log(
      "PASS: real WebGL room, saved avatar/companion/setup, daily gift persistence, furniture movement, discard protection, private wish lifecycle, 390/320px mobile, and editable WebGL fallback",
    );
  } catch (error) {
    await owner
      .screenshot({ path: "test-results/screenshots/world-failure-owner.png" })
      .catch(() => {});
    await angel
      .screenshot({ path: "test-results/screenshots/world-failure-angel.png" })
      .catch(() => {});
    throw error;
  }
}
