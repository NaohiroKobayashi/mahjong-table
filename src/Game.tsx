import { useState, useEffect, useRef, type CSSProperties } from "react";
import { Menu, X, Volume2, VolumeX, Timer } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { send, useRoom, play, home } from "./client";
import { winds, tiles, type View } from "./shared";
import { Tile, Meld, Row, label } from "./Tiles";

function Desk({ v }: { v: View }) {
  const b = v.board!;
  const activeSeat = b.last || v.paused ? -1 : b.turn;
  return (
    <div className="desk" data-testid="desk">
      {b.players.map((p) => (
        <div
          key={p.id}
          className={"edge " + (p.id === activeSeat ? "on" : "")}
          style={{ transform: "rotate(" + -90 * p.id + "deg)" }}
        >
          <div
            className="river"
            data-testid={"river-" + p.id}
            style={
              {
                "--rows": Math.max(3, Math.ceil(p.river.length / 6)),
              } as CSSProperties
            }
          >
            {p.river.map((tile, i) => {
              const isLast =
                p.id === b.turn && b.last && i === p.river.length - 1;
              const t = <Tile p={tile} cls={isLast ? "fresh" : ""} />;
              return (
                <span key={i} className={tile.includes("*") ? "side" : ""}>
                  {t}
                </span>
              );
            })}
          </div>
          <div
            className="score"
            aria-current={p.id === activeSeat ? "step" : undefined}
          >
            <b>{winds[p.wind]}</b>
            <span>{v.names[p.id]}</span>
            <strong>{p.score.toLocaleString()}</strong>
            {p.id === activeSeat && <small>手番</small>}
            {p.riichi && <em>リーチ</em>}
          </div>
          <div className="calls">
            {p.melds.map((m, i) => (
              <Meld key={i} str={m} />
            ))}
          </div>
        </div>
      ))}
      <div className="hub">
        {activeSeat >= 0 && (
          <div
            className="turn-pointer"
            aria-hidden
            data-seat={activeSeat}
            style={{ transform: "rotate(" + -90 * activeSeat + "deg)" }}
          />
        )}
        <strong>{b.round}</strong>
        <span>残り {b.left} 枚</span>
        <div className="flex">
          {b.dora.map((p, i) => (
            <Tile key={i} p={p} />
          ))}
        </div>
        <small>
          {b.repeats} 本場　供託 {b.sticks}
        </small>
      </div>
    </div>
  );
}
function CallPrompt({ v }: { v: View }) {
  const board = v.board!;
  const canRon = v.mine!.actions.some((a) => a.code === "ron");
  const duration = v.settings.maxMs;
  const initial = Math.min(duration, Math.max(0, v.end! - v.now));
  const [remaining, set] = useState(initial);
  useEffect(() => {
    const end = performance.now() + initial;
    set(initial);
    const id = setInterval(() => {
      const left = Math.max(0, end - performance.now());
      set(left);
      if (!left) clearInterval(id);
    }, 50);
    return () => clearInterval(id);
  }, [initial]);
  return (
    <div className="call-prompt" data-urgent={remaining <= 1000}>
      <Tile p={board.last} />
      <div className="call-info" role="status">
        <strong>{canRon ? "ロンできます" : "鳴けます"}</strong>
        <span>
          {winds[board.players[board.turn].wind]}家　{v.names[board.turn]}
          {"　"}
          {label(board.last)}
        </span>
      </div>
      <div className="call-time" role="timer">
        <Timer aria-hidden size={20} />
        <b>{(Math.ceil(remaining / 100) / 10).toFixed(1)}</b>秒
      </div>
      <div className="call-track" aria-hidden>
        <div style={{ transform: "scaleX(" + remaining / duration + ")" }} />
      </div>
    </div>
  );
}
function Hand({ v }: { v: View }) {
  const b = v.board!,
    m = v.mine!,
    self = b.players[v.me];
  const hand = tiles(m.hand);
  const [pick, select] = useState(-1),
    [riichi, set] = useState(false);
  const start = useRef(0);
  const cut = (i: number) =>
    (riichi ? "riichi:" : "cut:") +
    hand[i] +
    (i === hand.length - 1 && m.draw ? "_" : "");
  const can = (i: number) => m.actions.find((a) => a.code === cut(i));
  const waits = can(pick)?.waits || m.waits;
  const options = m.actions.filter(
    (a) => !a.code.startsWith("cut:") && !a.code.startsWith("riichi:"),
  );
  const myTurn = m.actions.some((a) => a.code.startsWith("cut:"));
  // Only the recipient's private action list can trigger a call prompt.
  const choosing =
    !v.paused && !!v.end && options.some((a) => a.code === "pass");
  const auto = myTurn && self.riichi && !options.length;
  useEffect(() => {
    if (!auto || v.paused) return;
    const id = setTimeout(() => play(m.actions[0].code), 550);
    return () => clearTimeout(id);
  }, [auto, v.paused]);
  const message = auto
    ? "ツモ切り"
    : riichi
      ? "リーチする牌を選択"
      : myTurn
        ? "あなたの番"
        : b.last
          ? "打牌確認中"
          : v.names[b.turn] + " の番";
  return (
    <div className={choosing ? "hand choosing" : "hand"} data-testid="hand">
      <div className="handtop">
        <span>
          <strong>{winds[self.wind]}</strong> {v.names[v.me]}
          <span className="ml-3 whitespace-nowrap">
            {self.score.toLocaleString()} 点
          </span>
        </span>
        <span>
          {b.round} ・ {b.repeats} 本場
        </span>
        <button
          aria-pressed={m.silent}
          onClick={() => send({ type: "silent", value: !m.silent })}
        >
          鳴きなし {m.silent ? "ON" : "OFF"}
        </button>
      </div>
      <div className="hstatus">
        {choosing ? (
          <CallPrompt v={v} />
        ) : (
          <div>
            <b className={myTurn || options.length ? "highlight" : ""}>
              {message}
            </b>
            <div className="flex items-center justify-center gap-2">
              {!!b.last && (
                <>
                  <span>{v.names[b.turn]}</span>
                  <Tile p={b.last} />
                </>
              )}
            </div>
          </div>
        )}
        <div className="assist">
          {m.shanten < 0
            ? "和了形"
            : m.shanten === 0
              ? "テンパイ"
              : m.shanten + "シャンテン"}{" "}
          {m.furiten && "・フリテン"}
          {!!waits.length && (
            <div className="flex gap-1 items-center">
              待ち
              <Row str={waits.join("")} />
            </div>
          )}
        </div>
      </div>
      <div className="actions">
        {self.melds.map((m, i) => (
          <Meld key={i} str={m} />
        ))}
        {m.actions.some((a) => a.label === "リーチ") && (
          <button
            onClick={() => {
              set(!riichi);
              select(-1);
            }}
          >
            {riichi ? "取消" : "リーチ"}
          </button>
        )}
        {options.map((a) => (
          <button
            key={a.code}
            className={
              a.code === "pass" ? "pass" : a.code === "ron" ? "ron" : ""
            }
            disabled={v.paused}
            onClick={() => play(a.code)}
          >
            {a.label}
            {a.tiles && <Row str={a.tiles} />}
          </button>
        ))}
      </div>
      <div className="rack">
        {hand.map((p, i) => (
          <button
            key={i}
            disabled={!can(i)}
            data-testid="tile"
            aria-label={
              label(p) + (i === hand.length - 1 && m.draw ? " ツモ牌" : "")
            }
            aria-pressed={pick === i}
            className={i === hand.length - 1 && m.draw ? "draw" : ""}
            onPointerDown={(e) => {
              start.current = e.clientY;
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerUp={(e) => {
              if (start.current - e.clientY > 30 && can(i)) play(cut(i));
            }}
            onClick={() => (pick === i ? play(cut(i)) : select(i))}
          >
            {i === hand.length - 1 && m.draw && (
              <span className="draw-label" aria-hidden>
                ツモ
              </span>
            )}
            <Tile p={p} />
          </button>
        ))}
      </div>
      <div className="hint">
        {myTurn && "牌を2回タップ、または上にスワイプして打牌"}
      </div>
    </div>
  );
}
function Results({ v }: { v: View }) {
  const b = v.board!,
    r = b.result,
    f = b.final;
  return (
    <section className="paper results">
      <h2>{f ? "対局結果" : r?.title}</h2>
      {r && (
        <>
          <p>{r.description}</p>
          {r.hand && <Row str={r.hand} />}
          {r.ura?.length && (
            <div>
              裏ドラ <Row str={r.ura.join("")} />
            </div>
          )}
        </>
      )}
      {(f || b.players).map(({ id }, i) => (
        <div className="line" key={id}>
          <span>
            {f ? i + 1 + "位" : winds[b.players[id].wind]}　{v.names[id]}
          </span>
          {r?.hands?.[id] && <Row str={r.hands[id]} />}
          <b>
            {f
              ? f[i].score.toLocaleString() + " 点　" + f[i].point + " pt"
              : (r!.delta[id] > 0 ? "+" : "") + r!.delta[id]}
          </b>
        </div>
      ))}
      {v.me < 0 ? (
        <button
          className="primary"
          onClick={() => (f ? send({ type: "reset" }) : play("next"))}
        >
          {f ? "同じメンバーでもう一度" : "次へ"}
        </button>
      ) : (
        <p>中央卓での操作を待っています</p>
      )}
    </section>
  );
}
export function Game({ v }: { v: View }) {
  const [menu, set] = useState(false),
    [transfer, show] = useState(false);
  const b = v.board!,
    host = v.me === -1,
    muted = useRoom((s) => s.muted);
  const absent = v.names.filter((_, i) => !v.online[i]);
  return (
    <>
      {b.result || b.final ? (
        <Results v={v} />
      ) : host ? (
        <Desk v={v} />
      ) : (
        <Hand v={v} key={v.seq} />
      )}
      {v.paused && (
        <div className="shade">
          <section className="paper text-center">
            <h2>一時停止中</h2>
            <p>
              {absent.length
                ? absent.join("、") + " の再接続待ち"
                : v.manual
                  ? "ホストが一時停止しました"
                  : "中央端末の再接続待ち"}
            </p>
            {v.manual && host && (
              <button
                className="primary"
                onClick={() => send({ type: "pause" })}
              >
                再開する
              </button>
            )}
          </section>
        </div>
      )}
      <button
        aria-label="卓メニュー"
        className="menu"
        onClick={() => {
          show(false);
          set(!menu);
        }}
      >
        {menu ? <X /> : <Menu />}
      </button>
      {menu && (
        <div className="shade panel" onClick={() => set(false)}>
          <section
            className="paper grid gap-4 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h2>卓番号 {v.code}</h2>
            <button
              className="flex justify-center gap-2"
              onClick={() => {
                localStorage.mute = muted ? "0" : "1";
                useRoom.setState({ muted: !muted });
              }}
            >
              {muted ? <VolumeX /> : <Volume2 />} 効果音 {muted ? "OFF" : "ON"}
            </button>
            {host && (
              <>
                {!b.final && (
                  <button
                    onClick={() => {
                      send({ type: "pause" });
                      set(false);
                    }}
                  >
                    {v.manual ? "再開" : "一時停止"}
                  </button>
                )}
                <button onClick={() => show(!transfer)}>
                  中央画面を別端末に移す
                </button>
                {transfer && (
                  <>
                    <QRCodeSVG
                      className="mx-auto"
                      value={
                        location.origin +
                        "/?room=" +
                        v.code +
                        "#" +
                        JSON.parse(sessionStorage.room).key
                      }
                    />
                    <small>
                      管理者用です。移行先でのみ読み取ってください。
                    </small>
                  </>
                )}
                <button
                  onClick={() => {
                    if (confirm("現在の対局を終了して待合室に戻りますか？")) {
                      send({ type: "reset" });
                      set(false);
                    }
                  }}
                >
                  対局を終了
                </button>
              </>
            )}
            <button
              onClick={() =>
                confirm(
                  "ホームに戻りますか？ 対局中は卓番号から復帰できます。",
                ) && home()
              }
            >
              ホームへ戻る
            </button>
          </section>
        </div>
      )}
    </>
  );
}
