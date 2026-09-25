import assert from "node:assert/strict";
import { expect } from "@playwright/test";

export async function checkTreasureBrowser({
  owner,
  angel,
  origin,
  pageFor,
  noOverflow,
  seedJourney,
}) {
  const close = async (page) =>
    page.getByRole("button", { name: "Close dialog", exact: true }).click();
  async function save(page) {
    await page.getByRole("button", { name: "Save my room", exact: true }).click();
    await expect(page.getByText("All cozy & saved", { exact: true })).toBeVisible();
  }
  async function inventory(page) {
    await page.getByRole("button", { name: "Open my treasure collection", exact: true }).click();
    await expect(
      page.getByRole("tab", { name: "Treasure collection", exact: true }),
    ).toHaveAttribute("aria-selected", "true");
  }
  async function snapshot(page, name) {
    await noOverflow(page);
    await page.getByRole("dialog").evaluate((el) => {
      el.scrollTop = 0;
    });
    await page.screenshot({ path: `test-results/screenshots/${name}.png` });
  }
  try {
    await inventory(angel);
    await expect(
      angel.getByRole("button", { name: /Locked Ribbon daydream, tier 2/ }),
    ).toBeDisabled();
    await angel
      .getByRole("button", { name: "Equip Strawberry nightlight, tier 1", exact: true })
      .click();
    await save(angel);
    await snapshot(angel, "treasure-mobile");
    await close(angel);

    await angel.getByRole("button", { name: "Do-overs", exact: true }).click();
    await angel
      .getByRole("button", { name: /^Minus sticker:/ })
      .first()
      .click();
    await expect(
      angel.getByRole("heading", { name: "A little repair quest", exact: true }),
    ).toBeVisible();
    await angel
      .getByLabel("A thought to share", { exact: false })
      .fill("I want us to understand each other better.");
    await close(angel);
    await expect(
      angel.getByText("Your reflection has unsaved thoughts", { exact: true }),
    ).toBeVisible();
    await angel.getByRole("button", { name: "Keep writing", exact: true }).click();
    await angel
      .getByLabel("One small next step", { exact: false })
      .fill("Let’s talk over tea tonight.");
    await angel.getByRole("button", { name: "Share my reflection", exact: true }).click();
    await expect(
      angel.getByText("Your thought is safely shared, just between the two of you. ♡", {
        exact: true,
      }),
    ).toBeVisible();
    await snapshot(angel, "repair-reflection-mobile");
    await close(angel);
    const before = await (await owner.request.get(`${origin}/api/board`)).json();
    await owner.getByRole("button", { name: "Do-overs", exact: true }).click();
    await owner
      .getByRole("button", { name: /^Minus sticker:/ })
      .first()
      .click();
    await expect(owner.getByText("Let’s talk over tea tonight.", { exact: true })).toBeVisible();
    await owner
      .getByLabel("Acknowledge her little step", { exact: false })
      .fill("Thank you for making space for us. We’re a team.");
    await owner.getByRole("button", { name: "Acknowledge & mend", exact: true }).click();
    await expect(
      owner.getByRole("heading", { name: "Mended, together.", exact: true }),
    ).toBeVisible();
    await snapshot(owner, "repair-mended-desktop");
    await owner.getByRole("button", { name: "See my mended-heart keepsakes", exact: true }).click();
    await owner.getByRole("button", { name: "Display mended heart", exact: true }).click();
    await owner.getByRole("button", { name: "Wear mended-heart charm", exact: true }).click();
    await save(owner);
    await close(owner);
    const after = await (await owner.request.get(`${origin}/api/board`)).json();
    assert.equal(after.score, before.score);
    assert.equal(after.positiveCount, before.positiveCount);
    assert.equal(after.negativeCount, before.negativeCount);
    assert.equal(JSON.stringify(after).includes("Let’s talk over tea tonight."), false);
    const visitor = await pageFor({ width: 320, height: 740 }, true);
    await visitor.goto(origin);
    await visitor.getByRole("button", { name: "Do-overs", exact: true }).click();
    await visitor
      .getByRole("button", { name: /^Minus sticker:/ })
      .first()
      .click();
    await expect(visitor.getByText("This space is private.", { exact: false })).toBeVisible();
    await expect(visitor.getByText("Let’s talk over tea tonight.", { exact: true })).toHaveCount(0);
    await noOverflow(visitor);
    await close(visitor);

    await seedJourney(40);
    await owner.reload();
    await angel.reload();
    await inventory(owner);
    for (let page = 0; page < 6; page++)
      await owner.getByRole("button", { name: "Previous treasure tiers", exact: true }).click();
    // Exercise every original 3D collectible, not just the starter reward.
    for (let tier = 1; tier <= 20; tier++) {
      if (tier > 1 && (tier - 1) % 6 === 0)
        await owner.getByRole("button", { name: "Next treasure tiers", exact: true }).click();
      const item = owner.getByRole("button", {
        name: new RegExp(`^(Equip|Unequip) .+, tier ${tier}$`),
      });
      if ((await item.getAttribute("aria-pressed")) !== "true") await item.click();
      await expect(owner.locator(".room-stage canvas")).toBeVisible();
    }
    await save(owner);
    await snapshot(owner, "treasures-mythic-desktop");
    await owner
      .locator(".room-stage canvas")
      .screenshot({ path: "test-results/screenshots/treasures-3d.png" });
    await close(owner);
    await owner.getByRole("button", { name: "Previous milestones", exact: true }).click();
    await owner.getByRole("button", { name: /120 positive stickers, unlocked/ }).click();
    await expect(owner.getByText("A LITTLE TREASURE, JUST EARNED", { exact: true })).toBeVisible();
    await expect(owner.getByRole("dialog").getByText("Celestial", { exact: true })).toBeVisible();
    await snapshot(owner, "treasure-reveal-desktop");
    await owner.getByRole("button", { name: "See my treasure", exact: true }).click();
    await owner.getByRole("button", { name: /^Equip .+, tier 40$/ }).click();
    await owner.getByRole("button", { name: /^Equip .+, tier 39$/ }).click();
    await save(owner);
    await close(owner);
    await inventory(angel);
    await expect(angel.getByRole("button", { name: /^Unequip .+, tier 40$/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(angel.getByRole("button", { name: /^Locked .+, tier 41$/ })).toBeDisabled();
    await snapshot(angel, "treasures-celestial-mobile");
    await angel.setViewportSize({ width: 320, height: 740 });
    await noOverflow(angel);
    await snapshot(angel, "treasures-320px");
    await close(angel);
    await angel.setViewportSize({ width: 390, height: 844 });
    console.log(
      "PASS: all 20 collectible models, higher-rarity editions, milestone reward reveal, saved equipment, private repair submission/acknowledgement, keepsakes, unchanged scores, and 320px inventory",
    );
  } catch (error) {
    await owner
      .screenshot({ path: "test-results/screenshots/treasure-failure-owner.png" })
      .catch(() => {});
    await angel
      .screenshot({ path: "test-results/screenshots/treasure-failure-angel.png" })
      .catch(() => {});
    throw error;
  }
}
