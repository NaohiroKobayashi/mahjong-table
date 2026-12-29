import { expect, it } from "vitest";
import M from "@kobalab/majiang-core";
import { Round, settings } from "../worker/game";
import { defaults } from "../src/shared";
const names = ["A", "B", "C", "D"];
function setup() {
  const r = new Round(defaults);
  r.start(names, 0);
  return r;
}
function hand(r: Round, i: number, str: string) {
  r.g._model.shoupai[i] = M.Shoupai.fromString(str);
}
function cut(r: Round, p: string) {
  const c = r.choices(r.turn).find((a) => a.code.startsWith("cut:" + p))!;
  r.act(r.turn, r.seq, c.code, 100);
}
it("red 5 in each suit, no wall or hands in the shared view", () => {
  const r = setup(),
    m = r.g._model;
  const all = m.shan._pai.concat(
    ...[0, 1, 2, 3].map((i) => r.privateView(i).hand.match(/0/g) || []),
  );
  expect(all.filter((p: string) => p.endsWith("0"))).toHaveLength(3);
  expect(JSON.stringify(r.board())).not.toMatch(/_pai|shoupai|hand/);
  expect(() => settings({ ...defaults, maxMs: 0 })).toThrow();
});
it("waits for higher priority pon and rejects a duplicate even during recovery", () => {
  const r = setup();
  hand(r, 0, "m123456p123s123z11");
  hand(r, 1, "m460p123456s123z1");
  hand(r, 2, "m55p123456s123z11");
  hand(r, 3, "p123456s123456z1");
  cut(r, "m5");
  const chi = r.choices(1).find((a) => a.label === "チー")!;
  r.act(1, r.seq, chi.code, 120);
  expect(() => r.act(1, r.seq, chi.code, 150)).toThrow();
  const restored = Round.load(r.save());
  expect(restored.due()).toBe(5100);
  restored.act(
    2,
    r.seq,
    restored.choices(2).find((a) => a.label === "ポン")!.code,
    300,
  );
  expect(restored.tick(899)).toBe(false);
  expect(restored.tick(900)).toBe(true);
  expect(restored.turn).toBe(2);
  expect(restored.board().players[0].river).toEqual([]);
  expect(restored.board().players[2].melds).toHaveLength(1);
});
it("allows separate red and normal chi and expires unanswered claims", () => {
  const r = setup();
  hand(r, 0, "m123456p123s123z11");
  hand(r, 1, "m405p123456s123z1");
  cut(r, "m3");
  expect(
    r
      .choices(1)
      .filter((a) => a.label === "チー")
      .map((a) => a.tiles),
  ).toEqual(expect.arrayContaining(["m3-40", "m3-45"]));
  expect(r.tick(5099)).toBe(false);
  expect(r.tick(5100)).toBe(true);
  expect(r.turn).toBe(1);
});
it("draws from dead wall and reveals kan dora", () => {
  const r = setup();
  hand(r, 0, "m1111p234s123z1234");
  r.act(0, r.seq, "kan:m1111", 100);
  expect(r.board().dora).toHaveLength(2);
  expect(r.g._status).toBe("gangzimo");
});
it("resolves an open kan into a supplementary draw", () => {
  const r = setup();
  hand(r, 0, "m123456p123s123z11");
  hand(r, 2, "m555p123456s123z1");
  cut(r, "m5");
  const kan = r.choices(2).find((a) => a.label === "カン")!;
  r.act(2, r.seq, kan.code, 110);
  r.tick(5100);
  expect(r.turn).toBe(2);
  expect(r.g._status).toBe("gangzimo");
  expect(r.board().players[2].melds[0]).toContain("5555");
});
it("checks chankan on an added kan even with calls disabled", () => {
  const r = setup();
  hand(r, 0, "m123p123s123z1m5,m555-");
  hand(r, 1, "m46p123456s123z11");
  r.silent[1] = true;
  const kan = r.choices(0).find((a) => a.label === "加槓")!;
  r.act(0, r.seq, kan.code, 10);
  expect(r.choices(1).map((a) => a.label)).toEqual(["ロン", "パス"]);
  r.act(1, r.seq, "ron", 20);
  r.tick(5010);
  expect(r.board().result?.description).toContain("槍槓");
});
it("prioritizes ron over pon and resolves double ron", () => {
  const r = setup();
  hand(r, 0, "m123456p123s123z11");
  hand(r, 1, "m46p123456s123z11");
  hand(r, 2, "m55p123456s123z11");
  hand(r, 3, "m46p123456s123z11");
  r.g._model.shoupai[1]._lizhi = true;
  r.g._model.shoupai[3]._lizhi = true;
  r.g._lizhi = [0, 1, 0, 1];
  cut(r, "m5");
  r.act(2, r.seq, r.choices(2).find((a) => a.label === "ポン")!.code, 200);
  r.act(3, r.seq, "ron", 220);
  r.act(1, r.seq, "ron", 230);
  r.tick(900);
  expect(r.board().result?.title).toContain("B のロン");
  r.act(-1, r.seq, "next", 1000);
  expect(r.board().result?.title).toContain("D のロン");
});
it("keeps the dealer on tenpai at an exhaustive draw", () => {
  const r = setup();
  hand(r, 0, "m46p123456s123z11");
  r.g.pingju();
  r.act(-1, r.seq, "next", 10);
  expect(r.board()).toMatchObject({ round: "東1局", turn: 0, repeats: 1 });
});
it("dealer wins with red dora and continues the same hand", () => {
  const r = setup();
  r.g._diyizimo = false;
  hand(r, 0, "m123406p123s123z11");
  r.act(0, r.seq, "win", 100);
  expect(r.board().result?.description).toContain("赤ドラ");
  r.act(-1, r.seq, "next", 200);
  expect(r.board()).toMatchObject({ round: "東1局", turn: 0, repeats: 1 });
});
it("reaches settlement through repeated saved games with rotated seats", () => {
  let r = new Round({ ...defaults, rounds: 1 });
  r.start(names, 2);
  for (let i = 0; i < 1800 && !r.finished; i++) {
    r = Round.load(r.save());
    if (r.reacting) r.tick(r.deadline);
    else if (r.settling) {
      expect(r.board().result).toBeTruthy();
      r.act(-1, r.seq, "next", 1);
    } else r.act(r.turn, r.seq, r.choices(r.turn).at(-1)!.code, 1);
  }
  expect(r.board().final).toHaveLength(4);
  expect(r.board().final!.reduce((v, p) => v + Number(p.point), 0)).toBeCloseTo(
    0,
  );
}, 20000);
