import assert from "node:assert/strict";

const games = ["bloom-drop", "petal-grid", "brickwild", "deepwell", "rollbound", "merge-isle"];

/** Restore difficult-to-reach choices from a real game save made in this isolated context. */
async function restore(page, game, scribe = false) {
  await page.evaluate(({ game, scribe }) => {
    const key = Object.keys(localStorage).find((k) => k.startsWith("tm-games:v1:save:" + game + ":"));
    if (!key) throw new Error("Missing test run for " + game);
    const s = JSON.parse(localStorage.getItem(key));
    if (game === "bloom-drop") {
      s.board = Array.from({ length: 5 }, (_, i) => Array.from({ length: 7 }, (_, j) => 2 + (i + j) % 2));
      s.cur = 1;
      s.next = 2;
      s.tools = { shovel: 1, undo: 1, swap: 1, shift: 1 };
      s.hist = [JSON.parse(localStorage.getItem(key))];
    }
    if (game === "petal-grid") {
      s.grid.fill(1);
      s.hist = [JSON.parse(localStorage.getItem(key))];
    }
    if (game === "brickwild") s.pick = true;
    if (game === "deepwell") Object.assign(s.run, { phase: "perk", offers: ["vigor", "might", "tough"] });
    if (scribe) Object.assign(s.run, { phase: "shrine", shrine: "scribe", gold: 70 });
    else if (game === "rollbound") Object.assign(s.run, {
      phase: "reward", won: "elite",
      offers: [{ kind: "face", id: "gold", price: 0 }, { kind: "tome", id: "pair", price: 0 }, { kind: "hp", id: "hp", price: 0 }],
    });
    localStorage.setItem(key, JSON.stringify(s));
  }, { game, scribe });
  await page.reload();
  await page.locator(".gx-lb-play").tap();
}

export async function gameDialogs(browser, origin, audit) {
  for (const [i, game] of games.entries()) {
    const [width, height] = [[320, 568], [428, 738], [800, 380]][i % 3];
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    const modal = page.locator("dialog:modal");
    const button = (name) => modal.getByRole("button", { name }).first();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(8000);
    async function check(kind) {
      assert.equal(await modal.count(), 1, game + " should have a single modal for " + kind);
      assert.equal(await modal.getAttribute("data-modal"), kind, game);
      const r = await modal.boundingBox();
      assert.ok(r && r.x > 0 && r.y > 0 && r.x + r.width < width && r.y + r.height < height, game + " needs room around " + kind);
      await page.locator(".gx-sound").evaluate((b) => b.focus());
      assert.ok(await modal.evaluate((d) => d.contains(document.activeElement)), game + " focus escaped " + kind);
      assert.ok(await modal.evaluate(() => {
        const target = document.activeElement;
        const r = target.getBoundingClientRect();
        return target.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }), game + " focused an obscured control in " + kind);
      assert.ok(await modal.evaluate((d) => [d, ...d.querySelectorAll(".gx-modal-scroll")].every((x) => x.scrollWidth <= x.clientWidth + 1)), game + " overflow in " + kind);
    }
    try {
      await page.goto(origin + "/games/" + game + "/");
      await page.locator(".gx-lb-play").tap();
      if (game === "deepwell") await page.locator(".gx-acts button:enabled").first().tap();
      await page.locator(".gx-pause").tap();
      await check("pause");
      assert.ok(await button(/^Resume/).evaluate((b) => b === document.activeElement));
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      assert.ok(await button(/^Resume/).evaluate((b) => b === document.activeElement));
      await button(/^Sound$/).tap();
      assert.equal(await page.locator(".gx-sound").getAttribute("aria-pressed"), "false");
      await audit(page, game + " pause");
      if (game !== "merge-isle") {
        const restart = button(/^(New game|Restart stage)/);
        await restart.tap();
        await check("restart");
        await page.keyboard.press("Escape");
        await check("pause");
        assert.ok(await restart.evaluate((b) => b === document.activeElement));
      }
      const sub = { deepwell: "Inventory", rollbound: "Inventory", "merge-isle": "Building book" }[game];
      if (sub) {
        await button(new RegExp("^" + sub)).tap();
        await check(game === "merge-isle" ? "book" : "inventory");
        await page.keyboard.press("Escape");
        await check("pause");
        assert.ok(await button(new RegExp("^" + sub)).evaluate((b) => b === document.activeElement));
      }
      await page.keyboard.press("p");
      assert.equal(await modal.count(), 0);
      assert.ok(await page.locator(".gx-stage").evaluate((s) => document.activeElement === s));
      await page.keyboard.press("Escape");
      await check("pause");
      await button(/^Menu/).tap();
      await page.locator(".gx-lb-play").waitFor();
      assert.equal(await modal.count(), 0, game + " left the lobby inert");
      await restore(page, game);
      if (game === "merge-isle") {
        if (await modal.count()) await button(/^Back/).tap();
        await page.keyboard.press("l");
        await check("daily");
        await button(/^Boat/).tap();
        await check("boat");
        await audit(page, game + " boat");
        await page.keyboard.press("Escape");
        await check("daily");
        await page.keyboard.press("Escape");
        await page.keyboard.press("o");
        await check("orders");
        await page.keyboard.press("Escape");
        await page.keyboard.press("u");
        await check("shop");
        await audit(page, game + " shop");
        await button(/^Pause$/).tap();
        await check("pause");
        await button(/^Menu/).tap();
        await page.locator('.gx-lb-chip[data-mode="daily"]').tap();
        await page.locator(".gx-lb-play").tap();
        await page.locator(".mi-shop").tap();
        await check("shop");
        assert.ok(await modal.getByRole("timer").isVisible());
        await button(/^Pause$/).tap();
        await check("pause");
        const left = await page.evaluate(() => {
          const save = JSON.parse(localStorage.getItem("tm-games:v1:save:merge-isle:daily"));
          return Math.ceil(300 - save.g.isle.time);
        });
        const time = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
        assert.equal(await modal.locator(".gx-kicker").textContent(), `Island Rush · ${time} left`);
        await button(/^Resume/).tap();
      } else {
        const kind = { brickwild: "upgrade", deepwell: "perk", rollbound: "reward" }[game] ?? "rescue";
        await check(kind);
        const choices = await modal.locator("button").allTextContents();
        await page.keyboard.press("Escape");
        await modal.evaluate((d) => d.requestClose?.());
        await page.touchscreen.tap(2, 2);
        await check(kind);
        assert.deepEqual(await modal.locator("button").allTextContents(), choices, "stray input changed " + game + " offers");
        await audit(page, game + " " + kind);
        if (game === "rollbound") {
          await button(/^Gold face/).tap();
          await check("face");
          await page.keyboard.press("Escape");
          await check("reward");
          await button(/^Vitality/).tap();
          await page.locator(".gx-pause").tap();
          await button(/^Menu/).tap();
          await restore(page, game, true);
          await button(/^Pay the scribe/).tap();
          await check("hand");
          await modal.locator(".gx-act").first().tap();
          assert.match(await page.locator(".gx-toast.on").innerText(), /\+2 levels/);
        } else if (game === "deepwell") await button(/^Vigor/).tap();
        else if (game === "brickwild") await modal.locator(".gx-act").first().tap();
        else await button(/^Undo/).tap();
      }
      assert.equal(await modal.count(), 0, game + " did not return to play");
      assert.deepEqual(errors, [], game);
      console.log("ok   " + game + " choices and pause", width, height);
    } finally {
      await ctx.close();
    }
  }
}
