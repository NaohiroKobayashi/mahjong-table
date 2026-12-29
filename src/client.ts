import { create } from "zustand";
import type { View } from "./shared";
type Connection = {
  view?: View;
  error: string;
  connected: boolean;
  busy: boolean;
  muted: boolean;
};
export const useRoom = create<Connection>(() => ({
  error: "",
  connected: false,
  busy: false,
  muted: localStorage.mute === "1",
}));
const update = useRoom.setState;
let current: WebSocket | undefined;
let audio: AudioContext | undefined;
export function enable() {
  try {
    audio ??= new AudioContext();
    void audio.resume();
  } catch {}
}
function clickTile() {
  if (!audio || useRoom.getState().muted) return;
  const gain = audio.createGain(),
    tone = audio.createOscillator(),
    t = audio.currentTime;
  tone.type = "triangle";
  tone.frequency.setValueAtTime(1550, t);
  tone.frequency.exponentialRampToValueAtTime(420, t + 0.035);
  gain.gain.setValueAtTime(0.32, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
  tone.connect(gain).connect(audio.destination);
  tone.start(t);
  tone.stop(t + 0.065);
}
export function send(payload: object) {
  if (current?.readyState === 1) current.send(JSON.stringify(payload));
}
export function play(code: string) {
  const seq = useRoom.getState().view?.seq;
  send({ type: "play", code, seq });
}
export type Session = { code: string; key: string; seat: number; name: string };
export function connect(join: Session, attempt = 0) {
  current?.close();
  update({ busy: true, error: "" });
  const ws = new WebSocket(
    (location.protocol === "https:" ? "wss://" : "ws://") +
      location.host +
      "/api/room/" +
      join.code,
  );
  current = ws;
  let active = false;
  ws.onopen = () => ws.send(JSON.stringify({ ...join, type: "join" }));
  ws.onmessage = ({ data }) => {
    if (current !== ws) return;
    const v = JSON.parse(data);
    if (v.error) {
      update({ error: v.error, busy: false });
      if (!active) {
        current = undefined;
        ws.close();
      }
      return;
    }
    active = true;
    const prev = useRoom.getState().view;
    if (prev && v.board?.last && v.seq !== prev.seq) clickTile();
    sessionStorage.room = JSON.stringify(join);
    localStorage.setItem(
      "room:" + join.code + ":" + join.seat,
      JSON.stringify(join),
    );
    history.replaceState(null, "", "/?room=" + join.code);
    update({ view: v, connected: true, busy: false, error: "" });
  };
  ws.onclose = (e) => {
    if (current !== ws) return;
    update({ connected: false, busy: false });
    if ([4001, 4002, 4004].includes(e.code)) {
      sessionStorage.removeItem("room");
      update({
        view: undefined,
        error:
          e.code === 4001
            ? "別の画面に引き継がれました"
            : e.code === 4002
              ? "席が解除されました"
              : "卓が見つかりません",
      });
      return;
    }
    // Reuse the same seat key if the first acknowledgement was lost.
    const resuming = active || !!useRoom.getState().view;
    if (!resuming && attempt >= 2) {
      update({ error: "接続に失敗しました。通信を確認してください。" });
      return;
    }
    update({ busy: true });
    setTimeout(
      () => {
        if (current === ws) connect(join, resuming ? 0 : attempt + 1);
      },
      resuming ? 1400 : 400 * 2 ** attempt + Math.random() * 200,
    );
  };
}
export function home() {
  const ws = current;
  current = undefined;
  ws?.close();
  sessionStorage.removeItem("room");
  location.replace("/");
}
export function recover(code: string, seat: number) {
  const stored = localStorage.getItem("room:" + code + ":" + seat);
  if (stored) connect(JSON.parse(stored));
  else update({ error: "この端末には復帰情報がありません" });
}
export function wake() {
  let lock: WakeLockSentinel | undefined;
  const acquire = async () => {
    try {
      if (lock && !lock.released) return;
      if (document.visibilityState === "visible")
        lock = await navigator.wakeLock.request("screen");
    } catch {}
  };
  void acquire();
  document.addEventListener("visibilitychange", acquire);
  return () => {
    document.removeEventListener("visibilitychange", acquire);
    void lock?.release();
  };
}
