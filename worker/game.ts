import M from "@kobalab/majiang-core";
import {
  winds,
  type Settings,
  type Board,
  type Action,
  type Private,
} from "../src/shared";
type Reply = {
  dapai?: string;
  gang?: string;
  fulou?: string;
  hule?: boolean;
  daopai?: boolean;
};
type Option = Action & { reply: Reply };
const ids = [0, 1, 2, 3];
export function settings(input: Settings): Settings {
  const { rounds, red, minMs, maxMs } = input;
  if (
    ![1, 2].includes(rounds) ||
    typeof red !== "boolean" ||
    !Number.isInteger(minMs) ||
    minMs < 0 ||
    minMs > 3000 ||
    !Number.isInteger(maxMs) ||
    maxMs < 1000 ||
    maxMs > 30000 ||
    maxMs < minMs
  )
    throw Error("待ち時間またはルールが不正です");
  return { rounds, red, minMs, maxMs };
}

// Pin majiang-core. Convert its callback loop into resumable input boundaries.
// Only this adapter uses the library's internal representation.
class Match extends M.Game {
  constructor(rule: object) {
    super([], undefined, rule, "囲み卓");
    this._sync = true;
  }
  call_players(status: string) {
    this._status = status;
    this._reply = ids.map(() => ({}));
  }
  notify_players() {}
  add_paipu(event: object) {
    super.add_paipu(event);
    this.event = event;
  }
  qipai(wall?: unknown) {
    super.qipai(wall);
    this._paipu.log = [this._paipu.log.at(-1)];
  }
}
export class Round {
  g: Match;
  seq = 0;
  silent = ids.map(() => false);
  answered: number[] = [];
  earliest = 0;
  deadline = 0;
  constructor(public rules: Settings) {
    const count = rules.red ? 1 : 0;
    this.g = new Match(
      M.rule({
        場数: rules.rounds,
        赤牌: { m: count, s: count, p: count },
        連荘方式: 2,
        最大同時和了数: 2,
      }),
    );
  }
  start(names: string[], dealer?: number) {
    this.g._model.player = names.slice();
    this.g.kaiju(dealer);
    this.g.qipai();
    this.g.zimo();
    this.enter(Date.now());
  }
  save() {
    return JSON.stringify(this);
  }
  static load(json: string) {
    const data = JSON.parse(json);
    const round = Object.assign(new Round(data.rules), {
      ...data,
      g: Object.assign(new Match(data.g._rule), data.g),
    }) as Round;
    const m = round.g._model;
    const hydrate = (type: any, v: unknown) =>
      Object.assign(Object.create(type.prototype), v);
    m.shan = hydrate(M.Shan, m.shan);
    m.shoupai = m.shoupai.map((h: object) => hydrate(M.Shoupai, h));
    m.he = m.he.map((h: object) => hydrate(M.He, h));
    return round;
  }
  get reacting() {
    return ["dapai", "gang"].includes(this.g._status);
  }
  get settling() {
    return ["hule", "pingju"].includes(this.g._status);
  }
  get finished() {
    return this.g._status === "jieju";
  }
  get turn() {
    const m = this.g._model;
    return m.player_id[m.lunban];
  }
  choices(id: number): Option[] {
    const g = this.g,
      m = g._model,
      l = m.player_id.indexOf(id);
    const list: Option[] = [];
    const add = (label: string, code: string, reply: Reply, tiles?: string) =>
      list.push({ label, code, reply, tiles });
    if (l < 0 || this.answered.includes(id) || this.settling || this.finished)
      return [];
    if (this.reacting) {
      if (id === this.turn) return [];
      if (g.allow_hule(l)) add("ロン", "ron", { hule: true });
      if (!this.silent[id] && g._status === "dapai") {
        for (const [label, items] of [
          ["カン", g.get_gang_mianzi(l)],
          ["ポン", g.get_peng_mianzi(l)],
          ["チー", g.get_chi_mianzi(l)],
        ])
          for (const meld of items || [])
            add(label, "meld:" + meld, { fulou: meld }, meld);
      }
      if (list.length) add("パス", "pass", {});
    } else if (this.turn === id) {
      if (g._status !== "fulou") {
        if (g.allow_hule()) add("ツモ", "win", { hule: true });
        if (g.allow_pingju()) add("九種九牌", "abort", { daopai: true });
        for (const meld of g.get_gang_mianzi() || [])
          add(
            /[+=-]/.test(meld) ? "加槓" : "暗槓",
            "kan:" + meld,
            { gang: meld },
            meld,
          );
        for (const p of g.allow_lizhi() || [])
          add("リーチ", "riichi:" + p, { dapai: p + "*" });
      }
      for (const p of g.get_dapai()) add("打牌", "cut:" + p, { dapai: p });
    }
    return list;
  }
  enter(now: number) {
    const g = this.g;
    if (g._status === "qipai") g.zimo();
    if (g._status === "fulou" && g._gang) g.reply_fulou();
    if (g._status === "gang" && /^[mpsz]\d{4}$/.test(g._gang)) g.reply_gang();
    this.seq++;
    this.answered = [];
    this.earliest = this.reacting ? now + this.rules.minMs : 0;
    this.deadline = this.reacting ? now + this.rules.maxMs : 0;
  }
  due() {
    if (!this.reacting) return 0;
    return ids.some((i) => this.choices(i).length)
      ? this.deadline
      : this.earliest;
  }
  tick(now: number) {
    const due = this.due();
    if (!due || now < due) return false;
    if (this.g._status === "gang") this.g.reply_gang();
    else this.g.reply_dapai();
    this.enter(now);
    return true;
  }
  act(id: number, seq: number, code: string, now: number) {
    if (this.seq !== seq) throw Error("更新済みの操作です");
    if (id === -1 && code === "next" && this.settling) {
      if (this.g._status === "hule") this.g.reply_hule();
      else this.g.reply_pingju();
      this.enter(now);
      return;
    }
    if (this.reacting && now >= this.deadline)
      throw Error("回答期限を過ぎました");
    const choice = this.choices(id).find((a) => a.code === code);
    if (!choice) throw Error("その操作はできません");
    this.g._reply[id] = choice.reply;
    if (this.reacting) {
      this.answered.push(id);
      this.tick(now);
      return;
    }
    if (this.g._status === "fulou") this.g.reply_fulou();
    else this.g.reply_zimo();
    this.enter(now);
  }
  board(): Board {
    const g = this.g,
      m = g._model;
    const physical = (vals: number[]) =>
      ids.map((id) => vals[m.player_id.indexOf(id)]);
    const b: Board = {
      round: winds[m.zhuangfeng] + (m.jushu + 1) + "局",
      repeats: m.changbang,
      sticks: m.lizhibang,
      left: m.shan.paishu,
      dora: m.shan.baopai,
      turn: this.turn,
      last: this.reacting
        ? g._status === "gang"
          ? g._gang[0] + g._gang.slice(-1)
          : g._dapai.slice(0, 2)
        : "",
      players: ids.map((id) => {
        const wind = m.player_id.indexOf(id);
        const hand = m.shoupai[wind];
        return {
          id,
          wind,
          score: m.defen[id],
          melds: hand._fulou,
          riichi: !!hand.lizhi,
          river: m.he[wind]._pai.filter((p: string) => !/[+=-]/.test(p)),
        };
      }),
    };
    if (this.settling) {
      const { hule: h, pingju: p } = g.event;
      b.result = h
        ? {
            title:
              m.player[m.player_id[h.l]] +
              " の" +
              (h.baojia == null ? "ツモ" : "ロン"),
            hand: h.shoupai,
            ura: h.fubaopai,
            description:
              h.hupai.map((y: any) => y.name).join("・") +
              "　" +
              (h.fu ? h.fu + "符" : "") +
              (h.fanshu ? h.fanshu + "翻" : "") +
              " " +
              h.defen +
              "点",
            delta: physical(h.fenpei),
          }
        : {
            title: p.name === "荒牌平局" ? "流局" : p.name || "流局",
            description: "局の精算",
            delta: physical(p.fenpei),
            hands: ids.map((id) => p.shoupai[m.player_id.indexOf(id)]),
          };
    }
    if (this.finished)
      b.final = ids
        .map((id) => ({
          id,
          rank: g._paipu.rank[id],
          point: g._paipu.point[id],
          score: m.defen[id],
        }))
        .sort((a, b) => a.rank - b.rank);
    return b;
  }
  privateView(id: number): Private {
    const g = this.g,
      m = g._model,
      l = m.player_id.indexOf(id),
      h = m.shoupai[l];
    const shanten = M.Util.xiangting(h);
    const waits = (hand: any) =>
      M.Util.xiangting(hand) === 0 && !hand._zimo ? M.Util.tingpai(hand) : [];
    const actions = this.choices(id).map(({ reply, ...a }) =>
      reply.dapai ? { ...a, waits: waits(h.clone().dapai(reply.dapai)) } : a,
    );
    return {
      hand: h.toString().split(",")[0],
      draw: h._zimo?.length === 2,
      shanten,
      waits: waits(h),
      furiten: !g._neng_rong[l],
      actions,
      silent: this.silent[id],
    };
  }
}
