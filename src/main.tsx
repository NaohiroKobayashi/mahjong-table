import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { QRCodeSVG } from "qrcode.react";
import {
  CircleHelp,
  Volume2,
  VolumeX,
  ArrowRight,
  Tablet,
  Smartphone,
  ChevronDown,
  X,
  Copy,
  Check,
  Users,
  LogOut,
  Settings2,
  Minus,
  Plus,
  RotateCw,
} from "lucide-react";
import { defaults, seats, type View } from "./shared";
import { connect, enable, home, recover, send, useRoom, wake } from "./client";
import { Art } from "./Tiles";
import { Game } from "./Game";
import "./style.css";
const query = new URLSearchParams(location.search);
const room = query.get("room") || "";
const token = location.hash.slice(1);
const saved = sessionStorage.room && JSON.parse(sessionStorage.room);
if (token && room) {
  history.replaceState(null, "", "/?room=" + room);
  connect({ code: room, key: token, seat: -1, name: "" });
} else if (saved && room === saved.code) connect(saved);
window.addEventListener("pointerdown", enable, { once: true });
const update = useRoom.setState;

function Timer({
  title,
  value,
  onChange,
  min,
  max,
  step,
}: {
  title: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="line">
      <span>{title}</span>
      <div className="counter">
        <button
          aria-label={title + "を短く"}
          disabled={value <= min}
          onClick={() => onChange(value - step)}
        >
          <Minus size={16} />
        </button>
        <b>{value / 1000} 秒</b>
        <button
          aria-label={title + "を長く"}
          disabled={value >= max}
          onClick={() => onChange(value + step)}
        >
          <Plus size={16} />
        </button>
      </div>
    </div>
  );
}
function Home() {
  const [join, tab] = useState(!!room),
    [code, setCode] = useState(room),
    [name, setName] = useState(""),
    [seat, setSeat] = useState(0);
  const [rules, set] = useState(defaults);
  const busy = useRoom((s) => s.busy);
  async function createTable() {
    update({ busy: true, error: "" });
    try {
      const resp = await fetch("/api/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(rules),
      });
      const data = (await resp.json()) as {
        code: string;
        host: string;
        error?: string;
      };
      if (!resp.ok) throw Error(data.error);
      connect({ code: data.code, key: data.host, seat: -1, name: "" });
    } catch (e) {
      update({
        busy: false,
        error: e instanceof Error ? e.message : "卓を作れませんでした",
      });
    }
  }
  return (
    <main className="home">
      <section className="hero">
        <Art />
        <h1>
          いつもの仲間と、
          <br />
          ひとつの卓を。
        </h1>
        <p>
          手牌はそれぞれのスマホに。
          <br />
          河はテーブルの真ん中に。
        </p>
      </section>
      <section className="paper">
        <div className="tabs">
          {["卓を作る", "卓に参加"].map((text, i) => (
            <button
              key={text}
              className={join === !!i ? "active" : ""}
              onClick={() => {
                tab(!!i);
                update({ error: "" });
              }}
            >
              {i ? <Smartphone /> : <Tablet />}
              {text}
            </button>
          ))}
        </div>
        {join ? (
          <div className="fields">
            <label>
              卓番号
              <input
                placeholder="8桁の番号"
                value={code}
                inputMode="numeric"
                maxLength={8}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              />
            </label>
            <label>
              名前
              <input
                value={name}
                maxLength={10}
                placeholder="ニックネーム"
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <div>
              中央画面から見た席
              <div className="options">
                {seats.map((s, i) => (
                  <button
                    key={s}
                    aria-pressed={i === seat}
                    onClick={() => setSeat(i)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
            <button
              className="primary"
              disabled={busy || !name.trim() || code.length !== 8}
              onClick={() =>
                connect({ code, seat, key: crypto.randomUUID(), name })
              }
            >
              着席する <ArrowRight />
            </button>
            {[-1, seat].map(
              (i) =>
                localStorage.getItem("room:" + code + ":" + i) && (
                  <button
                    className="flex justify-center gap-2"
                    key={i}
                    onClick={() => recover(code, i)}
                  >
                    <RotateCw size={18} />
                    {i < 0 ? "中央卓" : seats[i] + "の席"}に復帰する
                  </button>
                ),
            )}
          </div>
        ) : (
          <div className="fields">
            <div>
              対局形式
              <div className="options">
                <button
                  aria-pressed={rules.rounds === 1}
                  onClick={() => set({ ...rules, rounds: 1 })}
                >
                  東風戦
                </button>
                <button
                  aria-pressed={rules.rounds === 2}
                  onClick={() => set({ ...rules, rounds: 2 })}
                >
                  半荘戦
                </button>
              </div>
            </div>
            <div className="line">
              <span>
                赤ドラ <small>各種1枚・計3枚</small>
              </span>
              <button
                aria-label="赤ドラ"
                role="switch"
                className="toggle"
                aria-checked={rules.red}
                onClick={() => set({ ...rules, red: !rules.red })}
              >
                <i />
              </button>
            </div>
            <details>
              <summary>
                <Settings2 size={18} />
                鳴きの待ち時間
                <span className="ml-auto font-normal">
                  {rules.minMs / 1000} 秒 〜 {rules.maxMs / 1000} 秒
                </span>
                <ChevronDown size={16} />
              </summary>
              <Timer
                title="共通の待機"
                value={rules.minMs}
                min={0}
                max={Math.min(rules.maxMs, 3000)}
                step={100}
                onChange={(minMs) => set({ ...rules, minMs })}
              />
              <Timer
                title="回答期限"
                value={rules.maxMs}
                min={Math.max(Math.ceil(rules.minMs / 1000) * 1000, 1000)}
                max={30000}
                step={1000}
                onChange={(maxMs) => set({ ...rules, maxMs })}
              />
              <p className="text-sm font-normal">
                打牌からの秒数です。全員の回答が揃うと、共通の待機後に進みます。
              </p>
            </details>
            <button className="primary" disabled={busy} onClick={createTable}>
              中央卓を作る <ArrowRight />
            </button>
            <div className="note">
              <Users size={17} /> 4人のスマホ ＋ 中央の端末1台
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
export function CopyLink({ url, title }: { url: string; title: string }) {
  const [copied, set] = useState(false);
  return (
    <button
      className="copy"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(url);
          set(true);
          setTimeout(() => set(false), 2200);
        } catch {
          prompt(title, url);
        }
      }}
    >
      {copied ? <Check /> : <Copy />}
      {copied ? "コピーしました" : title}
    </button>
  );
}
function Lobby({ v }: { v: View }) {
  const url = location.origin + "/?room=" + v.code;
  return (
    <main className="lobby">
      {v.me === -1 && (
        <div className="invite">
          <h2>スマホで参加</h2>
          <QRCodeSVG
            value={url}
            size={186}
            marginSize={3}
            fgColor="#092f2a"
            className="rounded-xl"
          />
          <CopyLink title="参加リンクをコピー" url={url} />
        </div>
      )}
      <section className="paper">
        <div className="flex items-center justify-between">
          <div>
            <small>卓番号</small>
            <h2 data-testid="code">{v.code}</h2>
          </div>
          <span>
            {v.settings.rounds === 1 ? "東風戦" : "半荘戦"}・赤
            {v.settings.red ? "あり" : "なし"}
          </span>
        </div>
        <div className="places">
          {seats.map((s, i) => (
            <div className="line" key={s}>
              <b>{s}</b>
              <span className="grow truncate">
                {v.names[i] || "空席"} {v.me === i && "（あなた）"}
              </span>
              <small>
                {v.online[i] ? "着席中" : v.names[i] ? "切断中" : "待機中"}
              </small>
              {v.me < 0 && v.names[i] && (
                <button
                  aria-label={s + "の席を空ける"}
                  onClick={() =>
                    confirm("この席を空けますか？") &&
                    send({ type: "free", seat: i })
                  }
                >
                  <X size={18} />
                </button>
              )}
            </div>
          ))}
        </div>
        {v.me < 0 ? (
          <button
            className="primary"
            disabled={!v.online.every(Boolean)}
            onClick={() => send({ type: "start" })}
          >
            対局開始 <ArrowRight />
          </button>
        ) : (
          <div className="text-center">中央卓での開始を待っています</div>
        )}
      </section>
    </main>
  );
}
function App() {
  const { view: v, connected, error, muted } = useRoom();
  const [help, setHelp] = useState(false);
  useEffect(() => {
    if (v) return wake();
  }, [!!v]);
  return (
    <div className={"app " + (v?.board ? "playing" : "")}>
      {!v?.board && (
        <header>
          <div className="brand">
            <span className="mark">
              <i />
              <i />
              <i />
              <i />
            </span>
            囲み卓
          </div>
          <div className="flex gap-2">
            <button
              aria-label="効果音"
              onClick={() => {
                localStorage.mute = muted ? "0" : "1";
                update({ muted: !muted });
              }}
            >
              {muted ? <VolumeX /> : <Volume2 />}
            </button>
            <button onClick={() => setHelp(true)}>
              <CircleHelp />
              遊び方
            </button>
            {v && (
              <button aria-label="退出" onClick={home}>
                <LogOut />
              </button>
            )}
          </div>
        </header>
      )}
      {!v ? <Home /> : v.board ? <Game v={v} /> : <Lobby v={v} />}
      {!v && <footer>囲み卓　・　四人リーチ麻雀</footer>}
      {help && (
        <div className="shade" onClick={() => setHelp(false)}>
          <section className="paper guide">
            <h2>囲み卓の遊び方</h2>
            <p>① 中央に置く端末で「卓を作る」を選び、ルールを設定します。</p>
            <p>
              ②
              4人がスマホでQRコードを読み取り、中央画面から見た座席を選びます。
            </p>
            <p>
              ③
              中央卓で対局開始。手牌は自動で並びます。牌をタップして選び、もう一度タップするか上に払って打牌します。
            </p>
            <p>
              ④
              鳴きは期限内に選択。ロン、ポン・カン、チーの順に優先します。和了や流局の後は中央画面から進めます。
            </p>
            <button className="primary">閉じる</button>
          </section>
        </div>
      )}
      {error && (
        <button className="toast" onClick={() => update({ error: "" })}>
          {error}　×
        </button>
      )}
      {v && !connected && <div className="shade">再接続しています…</div>}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
