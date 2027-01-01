import { expect, test } from "@playwright/test";
import { defaults, type View } from "../src/shared";

test("landscape rivers stay legible through riichi, melds and a fourth row", async ({
  page,
}) => {
  // Stress the layout independently of how many tiles are left in the wall.
  const discards =
    "z1 s9 m7 p5 s2 z5 p9 s3 z7 p4 s6 m1 m3 p2 p8 m5 s7 z3 p1 z6 m2 s4 s8 m9".split(
      " ",
    );
  const players = ["凛", "あおい", "ユウ", "みどり"].map((name, id) => ({
    name,
    id,
    wind: id,
    score: [28000, 20500, 32000, 17500][id],
    river: discards
      .map((_, i) => discards[(i + 5 * id) % discards.length])
      .slice(0, 18),
    melds: [] as string[],
    riichi: id % 2 === 0,
  }));
  players[0].river[5] += "*";
  players[2].river[12] += "*";
  players[1].melds = ["m4-06", "z555="];
  players[3].melds = ["p123-", "s678-", "z777+"];
  const view: View = {
    code: "87654321",
    settings: defaults,
    names: players.map((p) => p.name),
    online: players.map(() => true),
    me: -1,
    seq: 81,
    paused: false,
    manual: false,
    now: 1000,
    board: {
      round: "南3局",
      sticks: 2,
      repeats: 1,
      left: 4,
      dora: ["p6", "z2"],
      turn: 1,
      last: "",
      players,
    },
  };
  let send: () => void;
  await page.routeWebSocket("**/api/room/87654321", (ws) => {
    send = () => ws.send(JSON.stringify(view));
    ws.onMessage(() => send());
  });
  await page.goto("/?room=87654321#desk-test");
  await expect(page.getByTestId("desk")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const count of [18, 19, 24]) {
    if (count === 19) players[0].river.push(discards[18]);
    if (count === 24) {
      for (const p of players) p.river.push(...discards.slice(p.river.length));
      players[1].melds = ["m111-1", "z555=", "p4-06", "s123-"];
      players[3].melds = ["p123-", "s678-", "z777+", "s4444"];
      view.board!.dora = ["z2", "p6", "m3", "p5", "s7"];
    }
    send!();
    await expect(page.getByTestId("river-0").getByRole("img")).toHaveCount(
      count,
    );
    for (const [width, height] of [
      [1024, 768],
      [1180, 820],
      [1366, 1024],
      [1280, 720],
      [1024, 610],
      [900, 800],
      [801, 800],
      [640, 480],
      [800, 480],
    ]) {
      await page.setViewportSize({ width, height });
      const layout = await page.evaluate(() => {
        const items = Array.from(
          document.querySelectorAll(".edge .tile,.score,.hub,.menu"),
        ).map((el) => ({
          rect: el.getBoundingClientRect(),
          name:
            el.closest(".river")?.getAttribute("data-testid") || el.className,
        }));
        const conflicts: string[] = [];
        items.forEach(({ name, rect: a }, i) => {
          if (
            a.left < 0 ||
            a.right > innerWidth ||
            a.top < 0 ||
            a.bottom > innerHeight
          )
            conflicts.push("clipped " + name);
          for (const { name: other, rect: b } of items.slice(i + 1)) {
            if (
              Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
              Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
            )
              conflicts.push(name + " / " + other);
          }
        });
        const rivers = Array.from(document.querySelectorAll(".river")).map(
          (river) => {
            const faces = Array.from(river.children) as HTMLElement[];
            return {
              size: faces[0].offsetWidth,
              rows: faces
                .map((f) => f.offsetLeft === faces[0].offsetLeft)
                .filter(Boolean).length,
            };
          },
        );
        return { conflicts, rivers };
      });
      if (width === 1024 && height === 768)
        await page.screenshot({
          path: "test-results/landscape-" + count + ".png",
        });
      expect
        .soft(layout.conflicts, width + "x" + height + " / " + count)
        .toEqual([]);
      for (const [seat, river] of layout.rivers.entries()) {
        const rows = Math.ceil(players[seat].river.length / 6);
        expect.soft(river.rows).toBe(rows);
        expect
          .soft(river.size)
          .toBeGreaterThanOrEqual(
            Math.floor((Math.min(0.049 * width, 0.0638 * height) * 3) / rows),
          );
      }
    }
  }
});
