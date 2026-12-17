import assert from "node:assert/strict";

/** Check real runs on the built site. A menu that covers the entire field or lets a
 * background control take focus must fail, even if its colours still pass axe. */
export async function lanternDialogs(browser, origin, audit) {
  for (const [width, height] of [[428, 738], [320, 568], [800, 380]]) {
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    const button = (name) => page.getByRole("button", { name }).first();
    const field = page.locator(".gx-stage");
    const modal = page.locator("dialog:modal");
    const title = async (name) => page.getByRole("heading", { name, exact: true }).waitFor();
    async function check(name) {
      await title(name);
      assert.equal(await modal.count(), 1, name + " should interrupt play with one modal");
      assert.equal(await page.getByRole("dialog", { name, exact: true }).count(), 1);
      const rect = await modal.boundingBox();
      assert.ok(rect && rect.x > 0 && rect.x + rect.width < width && rect.y > 0 && rect.y + rect.height < height, name + " needs space around it");
      await page.locator(".gx-sound").evaluate((b) => b.focus());
      assert.ok(await modal.evaluate((d) => d.contains(document.activeElement)), name + " must keep focus in the dialog");
      assert.ok(await modal.evaluate((d) => d.scrollWidth <= d.clientWidth + 1), name + " has horizontal overflow");
    }

    try {
      await page.goto(origin + "/games/lantern-night/");
      await button(/^Endless/).tap();
      await button(/^Play as /).tap();
      await check("Level Up!");
      if (width === 320) await audit(page, "level up");
      const offers = () => modal.locator("button:has(img)").allTextContents();
      const original = await offers();
      assert.equal(original.length, 3);
      await page.keyboard.press("Escape");
      await page.touchscreen.tap(2, 2);
      assert.deepEqual(await offers(), original, "a stray tap or Escape must not spend a pick");
      await button(/^Banish/).tap();
      await check("Banish a Choice");
      await page.keyboard.press("Escape");
      await check("Level Up!");
      assert.deepEqual(await offers(), original, "cancelling banish must keep the original choices");

      await page.reload();
      await button(/^Continue/).tap();
      await check("Level Up!");
      assert.deepEqual(await offers(), original, "continuing the run must restore the pending choices");
      for (let i = 0; i < 3; i++) await button(/^Skip/).tap();
      assert.equal(await modal.count(), 0);
      assert.ok(await field.evaluate((el) => el === document.activeElement));
      await button(/^Pause$/).tap();
      await check("Paused");
      const focused = () => modal.evaluate((d) => d.contains(document.activeElement) && document.activeElement.querySelector("span")?.textContent);
      assert.equal(await focused(), "Resume");
      await page.keyboard.press("Shift+Tab");
      assert.equal(await focused(), "Quit", "backwards navigation must wrap within the dialog");
      await page.keyboard.press("Tab");
      assert.equal(await focused(), "Resume", "forwards navigation must wrap within the dialog");
      const sound = modal.getByRole("button", { name: "Sound" });
      await sound.tap();
      assert.equal(await sound.getAttribute("aria-pressed"), "false");
      assert.equal(await page.locator(".gx-sound").getAttribute("aria-pressed"), "false");
      const vibration = modal.getByRole("button", { name: "Vibration" });
      const canVibrate = await page.evaluate(() => typeof navigator.vibrate === "function");
      assert.equal(await vibration.isVisible(), canVibrate);
      if (canVibrate) await vibration.tap();
      if (width === 428) await audit(page, "pause");
      await button(/^Inventory/).tap();
      await check("Inventory");
      assert.ok(await modal.getByRole("button", { name: /Lantern Flare.*level 1/ }).isVisible(), "read the item name and level together");
      if (width === 320) await audit(page, "inventory");
      await page.keyboard.press("Escape");
      await check("Paused");
      assert.equal(await sound.getAttribute("aria-pressed"), "false");
      if (canVibrate) assert.equal(await vibration.getAttribute("aria-pressed"), "false");
      await page.keyboard.press("Escape");
      assert.equal(await modal.count(), 0);
      await page.keyboard.press("p");
      await check("Paused");
      await button(/^Menu/).tap();
      await button(/^Continue/).waitFor();
      assert.equal(await modal.count(), 0, "returning to the title must release the modal");
      if (width === 800) {
        // A Star Chart chest can contain six prizes and offer five fusions.
        // Use the save and restore flow without waiting five minutes for a boss.
        await page.evaluate(() => {
          for (const k of Object.keys(localStorage)) {
            if (!k.startsWith("tm-games:v1:save") || !k.endsWith(":lantern-night")) continue;
            const run = JSON.parse(localStorage.getItem(k));
            if (!run?.w) continue;
            run.reveals = [{
              t: "chest", big: true, text: "",
              prizes: [
                { k: "awake", id: "flare" }, { k: "weapon", id: "comet", level: 2 },
                { k: "charm", id: "heart", level: 2 }, { k: "charm", id: "iron", level: 2 },
                { k: "charm", id: "echo", level: 2 }, { k: "weapon", id: "fireflies", level: 3 },
              ],
            }];
            run.w.awake = ["flare", "fireflies", "comet", "storm", "pool"];
            run.w.weapons = Object.fromEntries(run.w.awake.map((id) => [id, 8]));
            run.w.starOffer = ["swarmstar", "moths", "conductor", "charged", "starpool"];
            run.w.relicOffer = ["eye", "fang", "sickle"];
            localStorage.setItem(k, JSON.stringify(run));
            return;
          }
          throw new Error("Missing test run");
        });
        await page.reload();
        await button(/^Continue/).tap();
        await check("Evolution!");
        const inView = (name) => button(name).evaluate((b) => {
          const r = b.getBoundingClientRect();
          return b.contains(document.elementFromPoint(r.left + r.width / 2, r.bottom - 5));
        });
        assert.ok(await inView(/^Collect/), "Collect must be visible even for a six-prize chest");
        await button(/^Collect/).tap();
        await check("Fuse a Constellation?");
        assert.ok(await inView(/^Not now/), "all five fusion offers must leave room to decline");
        await button(/^Fuse Lantern Moths/).tap();
        await check("Boss Relic");
        await button(/^Wolf Fang/).tap();
        assert.equal(await modal.count(), 0);
      }
      console.log("ok   Lantern Night choices and pause", width, height);
    } finally {
      await ctx.close();
    }
  }
}
