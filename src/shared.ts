export interface Settings {
  rounds: 1 | 2;
  red: boolean;
  minMs: number;
  maxMs: number;
}
export const defaults: Settings = {
  rounds: 2,
  red: true,
  minMs: 800,
  maxMs: 5000,
};
export const seats = ["下", "右", "上", "左"];
export const winds = "東南西北";
export type Action = {
  label: string;
  code: string;
  tiles?: string;
  waits?: string[];
};
export type Board = {
  round: string;
  sticks: number;
  repeats: number;
  left: number;
  dora: string[];
  turn: number;
  last: string;
  players: {
    id: number;
    wind: number;
    score: number;
    river: string[];
    melds: string[];
    riichi: boolean;
  }[];
  result?: {
    title: string;
    hand?: string;
    ura?: string[];
    description: string;
    delta: number[];
    hands?: string[];
  };
  final?: { id: number; rank: number; point: string; score: number }[];
};
export type Private = {
  hand: string;
  draw: boolean;
  shanten: number;
  waits: string[];
  furiten: boolean;
  actions: Action[];
  silent: boolean;
};
export type View = {
  code: string;
  settings: Settings;
  names: string[];
  online: boolean[];
  me: number;
  seq: number;
  paused: boolean;
  manual: boolean;
  now: number;
  end?: number;
  board?: Board;
  mine?: Private;
};
export function tiles(notation: string) {
  let suit = "",
    out: string[] = [];
  for (const c of notation) {
    if (/[mpsz]/.test(c)) suit = c;
    else if (/\d/.test(c) && suit) out.push(suit + c);
  }
  return out;
}
