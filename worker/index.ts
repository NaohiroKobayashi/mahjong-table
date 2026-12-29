import { DurableObject } from "cloudflare:workers";
import { Round, settings } from "./game";
import type { Settings, View } from "../src/shared";
interface Env {
  TABLES: DurableObjectNamespace<Table>;
}
interface Lobby {
  code: string;
  host: string;
  keys: string[];
  names: string[];
  rules: Settings;
  expires: number;
  pausedAt: number;
  manual: boolean;
  saved?: string;
}
const day = 86400000;
const seats = [0, 1, 2, 3];
const uuid = /^[a-f0-9-]{36}$/;
const failure = (error: string, status = 400) =>
  Response.json({ error }, { status });

export default {
  async fetch(req: Request, env: Env) {
    const url = new URL(req.url);
    if (req.headers.get("Origin") !== url.origin)
      return failure("同じサイトから開いてください", 403);
    if (url.pathname === "/api/create" && req.method === "POST") {
      if (Number(req.headers.get("Content-Length")) > 2048)
        return failure("入力が長すぎます");
      let rules: Settings;
      try {
        rules = settings(await req.json());
      } catch {
        return failure("待ち時間の設定を確認してください");
      }
      const code = String(
        10000000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 90000000),
      );
      return env.TABLES.getByName(code).fetch("https://table/init", {
        method: "POST",
        body: JSON.stringify({ code, rules }),
      });
    }
    const code = url.pathname.match(/^\/api\/room\/(\d{8})$/)?.[1];
    if (!code || req.headers.get("Upgrade") !== "websocket")
      return failure("卓番号を確認してください");
    return env.TABLES.getByName(code).fetch(req);
  },
} satisfies ExportedHandler<Env>;

export class Table extends DurableObject<Env> {
  lobby?: Lobby;
  game?: Round;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.lobby = await ctx.storage.get<Lobby>("room");
      if (this.lobby?.saved) this.game = Round.load(this.lobby.saved);
    });
  }
  async fetch(req: Request) {
    if (req.method === "POST" && new URL(req.url).pathname === "/init") {
      const { code, rules } = await req.json<{
        code: string;
        rules: Settings;
      }>();
      if (this.lobby) return failure("もう一度お試しください", 409);
      const host = crypto.randomUUID();
      this.lobby = {
        host,
        code,
        rules,
        names: seats.map(() => ""),
        keys: seats.map(() => ""),
        expires: Date.now() + day,
        pausedAt: 0,
        manual: false,
      };
      await this.sync();
      return Response.json(
        { code, host },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    if (!this.lobby || Date.now() > this.lobby.expires) {
      server.close(4004, "not found");
    } else server.serializeAttachment(null);
    return new Response(null, { status: 101, webSocket: client });
  }
  clients() {
    const map = new Map<number, WebSocket>();
    for (const ws of this.ctx.getWebSockets()) {
      const id = ws.deserializeAttachment();
      if (ws.readyState === 1 && Number.isInteger(id)) map.set(id, ws);
    }
    return map;
  }
  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    const l = this.lobby;
    if (!l || typeof raw !== "string" || raw.length > 2048) {
      ws.close(4004, "invalid");
      return;
    }
    const now = Date.now();
    let id = ws.deserializeAttachment() as number | null;
    try {
      const msg = JSON.parse(raw);
      const g = this.game;
      const clients = this.clients();
      if (msg.type === "join" && id === null) {
        const { key, seat, name } = msg;
        if (typeof key !== "string" || !uuid.test(key)) throw Error();
        if (key === l.host) id = -1;
        else if (l.keys.includes(key)) id = l.keys.indexOf(key);
        else {
          if (
            g ||
            !seats.includes(seat) ||
            l.keys[seat] ||
            typeof name !== "string" ||
            !name.trim()
          )
            throw Error();
          id = seat as number;
          l.keys[id] = key;
          l.names[id] = name.trim().slice(0, 10);
        }
        const prior = clients.get(id);
        if (prior) {
          prior.serializeAttachment(null);
          prior.close(4001, "replaced");
        }
        ws.serializeAttachment(id);
      } else if (id === null || clients.get(id) !== ws) throw Error();
      else if (
        msg.type === "start" &&
        id === -1 &&
        !g &&
        seats.every((i) => clients.has(i))
      ) {
        this.game = new Round(l.rules);
        this.game.start(l.names);
      } else if (
        msg.type === "free" &&
        id === -1 &&
        !g &&
        seats.includes(msg.seat)
      ) {
        const old = clients.get(msg.seat);
        if (old) {
          old.serializeAttachment(null);
          old.close(4002, "left");
        }
        l.keys[msg.seat] = "";
        l.names[msg.seat] = "";
      } else if (msg.type === "pause" && id === -1 && g && !g.finished) {
        l.manual = !l.manual;
      } else if (msg.type === "reset" && id === -1 && g) {
        this.game = undefined;
        l.manual = false;
        l.pausedAt = 0;
      } else if (msg.type === "silent" && g && id >= 0) {
        g.silent[id] = !!msg.value;
      } else if (msg.type === "play" && g && !l.pausedAt) {
        if (!g.tick(now)) g.act(id, msg.seq, msg.code, now);
      } else throw Error();
    } catch {
      ws.send(
        JSON.stringify({
          error:
            id === null
              ? "着席できません。空いている席と卓番号を確認してください。"
              : "操作が古いか、現在選択できません。",
        }),
      );
      return;
    }
    l.expires = now + day;
    await this.sync();
  }
  async webSocketClose(ws: WebSocket) {
    if (ws.deserializeAttachment() !== null) {
      ws.serializeAttachment(null);
      await this.sync();
    }
  }
  async webSocketError(ws: WebSocket) {
    await this.webSocketClose(ws);
  }
  async alarm() {
    if (!this.lobby) return;
    if (Date.now() >= this.lobby.expires) {
      this.lobby = undefined;
      this.game = undefined;
      for (const client of this.ctx.getWebSockets())
        client.close(4004, "expired");
      await this.ctx.storage.deleteAll();
      return;
    }
    await this.sync();
  }
  async sync() {
    const l = this.lobby,
      g = this.game;
    if (!l) return;
    const clients = this.clients(),
      online = seats.map((i) => clients.has(i));
    const now = Date.now();
    const paused =
      !!g &&
      !g.finished &&
      (l.manual || online.includes(false) || !clients.has(-1));
    if (paused && !l.pausedAt) l.pausedAt = now;
    if (!paused && l.pausedAt && g) {
      if (g.reacting) {
        g.deadline += now - l.pausedAt;
        g.earliest += now - l.pausedAt;
      }
      l.pausedAt = 0;
    }
    if (!paused) g?.tick(now);
    l.saved = g?.save();
    const due = (!paused && g?.due()) || l.expires;
    // Enqueue both writes before yielding. Durable Object output gates protect all sends.
    const writes = [
      this.ctx.storage.put("room", l),
      this.ctx.storage.setAlarm(Math.min(due, l.expires)),
    ];
    const board = g?.board();
    for (const [me, ws] of clients) {
      const view: View = {
        code: l.code,
        settings: l.rules,
        names: l.names,
        online,
        me,
        seq: g?.seq ?? 0,
        paused,
        manual: l.manual,
        now,
        end: g?.deadline,
        board,
        mine: me < 0 ? undefined : g?.privateView(me),
      };
      ws.send(JSON.stringify(view));
    }
    await Promise.all(writes);
  }
}
