import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium, expect } from "@playwright/test";
import sharp from "sharp";
import { checkWorldBrowser } from "./browser-world.mjs";
import { checkTreasureBrowser } from "./browser-treasures.mjs";
import { checkLivingBrowser } from "./browser-living.mjs";

// Only called by smoke-test.mjs against its disposable local database.
export async function checkKeepsakeBrowser({ origin, password, seedJourney }) {
  const browser = await chromium.launch({
    headless: true,
    ...(process.platform === "win32" ? { channel: "msedge" } : {}),
  });
  const errors = [];
  const contexts = [];
  async function pageFor(viewport, mobile = false) {
    const context = await browser.newContext({
      viewport,
      isMobile: mobile,
      hasTouch: mobile,
      reducedMotion: "reduce",
    });
    contexts.push(context);
    await context.addInitScript(() => {
      // Skip automatic celebrations for seeded fixtures; test the reward reveal explicitly.
      localStorage.setItem("love-arcade-seen-milestone", "100000");
      localStorage.setItem(
        "love-arcade-preferences",
        JSON.stringify({ sound: false, motion: false }),
      );
    });
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    return page;
  }
  async function noOverflow(page) {
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
      "Page must fit the viewport",
    );
    const dialog = page.getByRole("dialog");
    if (await dialog.count())
      assert.equal(
        await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth + 1),
        true,
        "Dialog content must fit its width",
      );
  }
  try {
    await mkdir("test-results/screenshots", { recursive: true });
    const owner = await pageFor({ width: 1365, height: 900 });
    await owner.goto(origin);
    await owner.getByRole("button", { name: "Owner access", exact: true }).click();
    await owner.getByLabel("Your password").fill(password);
    await owner.getByRole("button", { name: "Unlock owner mode" }).click();
    await expect(owner.getByRole("button", { name: "Personalize", exact: true })).toBeVisible();

    await owner.getByRole("button", { name: "Write a letter" }).click();
    await owner.getByLabel("Open when…", { exact: true }).fill("you need a smile");
    await owner
      .getByRole("textbox", { name: /^Your letter/ })
      .fill(
        "My angel,\nI love the way you make the ordinary feel special.\nAlways cheering you on. 💗",
      );
    await owner.getByRole("button", { name: "Kuromi", exact: true }).click();
    await owner.getByRole("button", { name: "Seal with love" }).click();
    const letter = owner.getByRole("button", {
      name: "Open letter: you need a smile",
      exact: true,
    });
    await expect(letter).toBeVisible();
    await letter.click();
    await expect(
      owner.getByText("I love the way you make the ordinary feel special.", { exact: false }),
    ).toBeVisible();
    await noOverflow(owner);
    await owner.screenshot({ path: "test-results/screenshots/letter-desktop.png" });
    await owner.getByRole("button", { name: "Edit letter", exact: true }).click();
    await owner
      .getByRole("textbox", { name: /^Your letter/ })
      .fill("My angel,\nA little reminder: you are so loved. 💗");
    await owner.getByRole("button", { name: "Save letter", exact: true }).click();
    await expect(owner.getByRole("dialog")).toHaveCount(0);

    await owner.getByRole("button", { name: "Add a sticker", exact: true }).click();
    await owner
      .getByLabel("A little note", { exact: false })
      .fill("Our picnic, a memory worth keeping.");
    const photo = await sharp({
      create: { width: 1200, height: 900, channels: 3, background: "#f2b5d4" },
    })
      .composite([
        {
          input: Buffer.from(
            '<svg width="1200" height="900"><rect x="80" y="80" width="1040" height="740" rx="70" fill="#fff4de"/><text x="600" y="440" text-anchor="middle" font-size="66" fill="#b95480">A little test memory</text><text x="600" y="550" text-anchor="middle" font-size="100" fill="#b95480">♡</text></svg>',
          ),
        },
      ])
      .jpeg()
      .toBuffer();
    await owner
      .getByLabel("A photo to remember", { exact: false })
      .setInputFiles({ name: "picnic.jpg", mimeType: "image/jpeg", buffer: photo });
    await expect(owner.getByRole("img", { name: "Selected memory photo" })).toBeVisible();
    await expect(owner.getByRole("button", { name: "Add +1 sticker", exact: false })).toBeEnabled();
    await owner.getByRole("button", { name: "Add +1 sticker", exact: false }).click();
    await expect(owner.getByRole("dialog")).toHaveCount(0);
    await owner.getByRole("button", { name: "Photo memories", exact: true }).click();
    const momentName = "Plus sticker: Our picnic, a memory worth keeping.";
    await expect(owner.getByRole("button", { name: momentName, exact: true })).toBeVisible();

    await owner.getByRole("button", { name: "Personalize", exact: true }).click();
    await owner.getByRole("button", { name: "Create a fresh invitation" }).click();
    await owner.getByRole("button", { name: "Confirm", exact: true }).click();
    const invitation = await owner.getByLabel("Her private link").inputValue();
    assert.ok(invitation.startsWith(origin + "/#angel="));
    await owner.getByRole("button", { name: "Close dialog", exact: true }).click();

    const angel = await pageFor({ width: 390, height: 844 }, true);
    await angel.goto(invitation);
    await expect(angel.getByText("Welcome to your little world.", { exact: false })).toBeVisible();
    await expect(angel).toHaveURL(origin + "/");
    await expect(angel.getByRole("button", { name: "Add a sticker", exact: true })).toHaveCount(0);
    await angel.getByRole("button", { name: "Open letter: you need a smile", exact: true }).click();
    await expect(
      angel.getByText("A little reminder: you are so loved.", { exact: false }),
    ).toBeVisible();
    await noOverflow(angel);
    await angel.screenshot({ path: "test-results/screenshots/letter-mobile.png" });
    await angel.getByRole("button", { name: "Keep it close" }).click();
    await angel.getByRole("button", { name: momentName, exact: true }).click();
    await expect(
      angel.getByRole("img", { name: "Our picnic, a memory worth keeping.", exact: true }),
    ).toBeVisible();
    await angel.getByRole("button", { name: "Love this", exact: true }).click();
    await expect(angel.getByRole("button", { name: "Love this", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await angel
      .getByLabel("Leave a little reply", { exact: false })
      .fill("My favorite little day with you. 💗");
    await angel.getByRole("button", { name: "Send a little love" }).click();
    await expect(
      angel.getByText("My favorite little day with you. 💗", { exact: true }),
    ).toBeVisible();
    await noOverflow(angel);
    await angel.screenshot({ path: "test-results/screenshots/memory-mobile.png", fullPage: true });
    await angel.getByRole("button", { name: "Back to my sticker book" }).click();
    await angel.reload();
    await angel.getByRole("button", { name: momentName, exact: true }).click();
    await expect(angel.getByRole("button", { name: "Love this", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(
      angel.getByText("My favorite little day with you. 💗", { exact: true }),
    ).toBeVisible();
    await angel.getByRole("button", { name: "Back to my sticker book" }).click();
    await angel.screenshot({ path: "test-results/screenshots/board-mobile.png", fullPage: true });

    await owner.getByRole("button", { name: momentName, exact: true }).click();
    await expect(
      owner.getByText("My favorite little day with you. 💗", { exact: true }),
    ).toBeVisible();
    await owner
      .getByLabel("A little reply from you", { exact: false })
      .fill("More little adventures soon.");
    await owner.getByRole("button", { name: "Send a little love" }).click();
    await expect(owner.getByText("More little adventures soon.", { exact: true })).toBeVisible();
    await owner.getByRole("button", { name: "Back to my sticker book" }).click();
    await checkLivingBrowser({ owner, angel, invitation, origin, pageFor, noOverflow });
    await checkWorldBrowser({ owner, angel, invitation, origin, pageFor, noOverflow });
    await checkTreasureBrowser({ owner, angel, origin, pageFor, noOverflow, seedJourney });
    await owner.getByRole("button", { name: "Personalize", exact: true }).click();
    await owner.getByRole("button", { name: "Revoke personal access" }).click();
    await owner.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(
      owner.getByText("Previous invitations and personal access have been revoked.", {
        exact: true,
      }),
    ).toBeVisible();
    await owner.getByRole("button", { name: "Close dialog", exact: true }).click();
    await noOverflow(owner);
    await owner.screenshot({ path: "test-results/screenshots/board-desktop.png", fullPage: true });
    await angel.reload();
    await angel.getByRole("button", { name: "Photo memories", exact: true }).click();
    const olderMoments = angel.waitForResponse((response) =>
      response.url().endsWith("/api/board?limit=120"),
    );
    await angel.getByRole("button", { name: "More little moments", exact: true }).click();
    const olderBoard = await (await olderMoments).json();
    assert.ok(
      olderBoard.stickers.some((sticker) => sticker.note === "Our picnic, a memory worth keeping."),
    );
    await angel.getByRole("button", { name: momentName, exact: true }).click();
    await expect(
      angel.getByText("Open your personal invitation link", { exact: false }),
    ).toBeVisible();
    await expect(angel.getByLabel("Leave a little reply", { exact: false })).toHaveCount(0);

    const visitor = await pageFor({ width: 320, height: 740 }, true);
    await visitor.goto(origin);
    await noOverflow(visitor);
    await visitor
      .getByRole("button", { name: "Open letter: you need a smile", exact: true })
      .click();
    await noOverflow(visitor);
    await visitor.screenshot({ path: "test-results/screenshots/letter-small-mobile.png" });
    assert.deepEqual(errors, [], "No browser runtime errors are expected");
    console.log(
      "PASS: desktop + 390px/320px mobile, real owner login, letter create/read/edit, photo upload, invitation exchange, reactions, replies, persistence, revocation, and no horizontal overflow",
    );
  } finally {
    for (const context of contexts) await context.close();
    await browser.close();
  }
}
