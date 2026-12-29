import { test, expect } from "@playwright/test";
import { defaults, type View } from "../src/shared";
test("four mobile hands connect to one public board and survive a reload", async ({
  browser,
  page,
}) => {
  const issues: string[] = [];
  const watch = (p: typeof page) =>
    p.on("pageerror", (e) => issues.push(e.message));
  watch(page);
  await page.setViewportSize({ width: 1150, height: 780 });
  await page.goto("/");
  await expect(page).toHaveTitle("囲み卓");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("囲み卓");
  await expect(page.getByText("中央卓を作る")).toBeVisible();
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    return (
      Array.from(document.querySelectorAll("h1, button, svg text")).every(
        (element) =>
          getComputedStyle(element).fontFamily.startsWith(
            '"Noto Sans JP Variable"',
          ),
      ) &&
      Array.from(document.fonts).some(
        (font) =>
          font.family.includes("Noto Sans JP") && font.status === "loaded",
      )
    );
  });
  expect(fonts).toBe(true);
  await page.screenshot({ path: "test-results/home.png" });
  await page.getByText("鳴きの待ち時間").click();
  await page.getByLabel("共通の待機を短く").click();
  await page.getByLabel("回答期限を短く").click();
  await page.getByText("中央卓を作る").click();
  const code = await page.getByTestId("code").innerText();
  const phones = await Promise.all(
    ["下", "右", "上", "左"].map(async (s, i) => {
      const p = await browser.newPage({
        viewport: { width: 844, height: 390 },
      });
      watch(p);
      await p.goto("/?room=" + code);
      await p.getByPlaceholder("ニックネーム").fill("参加者" + (i + 1));
      await p.getByRole("button", { name: s, exact: true }).click();
      await p.getByText("着席する").click();
      await expect(p.getByText("中央卓での開始を待っています")).toBeVisible({
        timeout: 12000,
      });
      return p;
    }),
  );
  await page.getByText("対局開始").click();
  await expect(page.getByTestId("desk")).toBeVisible();
  await expect(page.getByTestId("hand")).toHaveCount(0);
  await Promise.all(
    phones.map((p) => expect(p.getByTestId("hand")).toBeVisible()),
  );
  const dealer = (
    await Promise.all(phones.map((p) => p.getByTestId("tile").count()))
  ).indexOf(14);
  const player = phones[dealer];
  const activeSeat = page.locator('.score[aria-current="step"]');
  await expect(activeSeat).toHaveText(/手番/);
  await expect(activeSeat).toContainText("参加者" + (dealer + 1));
  await expect(player.locator(".draw-label")).toHaveText("ツモ");
  const rackFits = async () =>
    player.getByTestId("tile").evaluateAll((els) => {
      const last = els.at(-1)!.getBoundingClientRect();
      const prev = els.at(-2)!.getBoundingClientRect();
      return (
        last.right <= innerWidth &&
        last.left - prev.right >= last.width * 0.7 &&
        last.top === prev.top
      );
    });
  expect(await rackFits()).toBe(true);
  await player.screenshot({ path: "test-results/player.png" });
  await player.setViewportSize({ width: 390, height: 844 });
  expect(await rackFits()).toBe(true);
  await player.screenshot({ path: "test-results/draw-portrait.png" });
  await player.setViewportSize({ width: 844, height: 390 });
  const tile = player.getByTestId("tile").last();
  await tile.click();
  await tile.click();
  await expect(
    page.getByTestId("river-" + dealer).getByRole("img"),
  ).toHaveCount(1);
  await page.screenshot({ path: "test-results/desk.png" });
  const next = phones[(dealer + 1) % 4];
  await expect(next.getByTestId("tile")).toHaveCount(14, { timeout: 9000 });
  await expect(activeSeat).toContainText("参加者" + (((dealer + 1) % 4) + 1));
  await expect(player.locator(".draw-label")).toHaveCount(0);
  const labels = await next
    .getByTestId("tile")
    .evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
  await next.reload();
  await expect(next.getByTestId("tile")).toHaveCount(14);
  expect(
    await next
      .getByTestId("tile")
      .evaluateAll((els) => els.map((e) => e.getAttribute("aria-label"))),
  ).toEqual(labels);
  await page.getByLabel("卓メニュー").click();
  await page.getByText("一時停止", { exact: true }).click();
  await expect(next.getByText("一時停止中")).toBeVisible();
  await page.getByText("再開する").click();
  await expect(next.getByText("一時停止中")).toHaveCount(0);
  for (let i = 1; i < 8; i++) {
    const current = phones[(dealer + i) % 4];
    const drawn = current.getByTestId("tile").last();
    await expect(current.getByTestId("tile")).toHaveCount(14, {
      timeout: 9000,
    });
    await drawn.click();
    await drawn.click();
    await expect(
      page.getByTestId("river-" + ((dealer + i) % 4)).getByRole("img"),
    ).toHaveCount(Math.floor(i / 4) + 1);
    await Promise.all(
      phones.map(async (p) => {
        const pass = p.getByRole("button", { name: "パス" });
        if (await pass.isVisible())
          await pass.click({ timeout: 800 }).catch(() => {});
      }),
    );
  }
  await expect(player.getByTestId("tile")).toHaveCount(14, { timeout: 9000 });
  await page.screenshot({ path: "test-results/rivers.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "test-results/compact.png" });
  const replacement = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  await replacement.goto("/");
  await replacement.screenshot({ path: "test-results/phone.png" });
  await replacement.goto("/?room=" + code);
  await replacement.getByPlaceholder("ニックネーム").fill("別の人");
  await replacement.getByText("着席する").click();
  await expect(replacement.getByText(/着席できません/)).toBeVisible();
  await expect(replacement.getByTestId("hand")).toHaveCount(0);
  await replacement.close();
  expect(issues).toEqual([]);
  await Promise.all(phones.map((p) => p.close()));
});

test("retry temporary connection failures but stop on an invalid table", async ({
  page,
}) => {
  let attempts = 0;
  await page.routeWebSocket("**/api/room/12345678", (socket) => {
    socket.onMessage(() => {
      attempts++;
      void socket.close({ code: attempts === 3 ? 4004 : 4010 });
    });
  });
  await page.goto("/?room=12345678");
  await page.getByPlaceholder("ニックネーム").fill("テスト");
  await page.getByText("着席する").click();
  await expect(page.getByText(/卓が見つかりません/)).toBeVisible();
  expect(attempts).toBe(3);
});

test("only a player with a pending call gets a timed alert", async ({
  page,
}) => {
  const view: View = {
    code: "12345678",
    settings: { ...defaults, maxMs: 15000 },
    names: ["自分", "南", "西", "佐藤"],
    online: [true, true, true, true],
    me: 0,
    seq: 2,
    paused: false,
    manual: false,
    now: 1000,
    end: 16000,
    board: {
      round: "東1局",
      sticks: 0,
      repeats: 0,
      left: 63,
      dora: ["m2"],
      turn: 3,
      last: "p5",
      players: [0, 1, 2, 3].map((id) => ({
        id,
        wind: id,
        score: 25000,
        river: [],
        melds: [],
        riichi: false,
      })),
    },
    mine: {
      hand: "m234567p3455s789",
      draw: false,
      shanten: 0,
      waits: ["p2", "p5"],
      furiten: false,
      silent: false,
      actions: [
        { label: "ポン", code: "meld:p555-", tiles: "p555-" },
        { label: "チー", code: "meld:p345-", tiles: "p345-" },
        { label: "パス", code: "pass" },
      ],
    },
  };
  let publish: () => void;
  await page.routeWebSocket("**/api/room/12345678", (socket) => {
    publish = () => socket.send(JSON.stringify(view));
    socket.onMessage((data) => {
      if (JSON.parse(String(data)).code === "pass") view.mine!.actions = [];
      publish();
    });
  });
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("/?room=12345678");
  await page.getByPlaceholder("ニックネーム").fill("自分");
  await page.getByText("着席する").click();
  const prompt = page.locator(".call-prompt");
  await expect(prompt).toContainText("鳴けます");
  await expect(page.getByRole("timer")).toBeVisible();
  await expect(page.locator(".draw-label")).toHaveCount(0);
  await page.screenshot({ path: "test-results/call.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "test-results/call-portrait.png" });
  await page.setViewportSize({ width: 844, height: 390 });
  view.paused = true;
  publish!();
  await expect(prompt).toHaveCount(0);
  view.paused = false;
  view.now = 15100;
  view.mine!.actions.unshift({ label: "ロン", code: "ron" });
  publish!();
  await expect(prompt).toHaveAttribute("data-urgent", "true");
  await expect(prompt).toContainText("ロンできます");
  await page.screenshot({ path: "test-results/call-urgent.png" });
  await page.getByRole("button", { name: "パス" }).click();
  await expect(prompt).toHaveCount(0);
  await expect(page.locator(".choosing")).toHaveCount(0);
  view.me = -1;
  delete view.mine;
  publish!();
  await expect(page.getByTestId("desk")).toBeVisible();
  await expect(page.locator(".turn-pointer, .call-prompt")).toHaveCount(0);
});
