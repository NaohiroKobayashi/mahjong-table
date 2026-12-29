import { tiles } from "./shared";
const ink = "#162e38",
  red = "#be3226",
  green = "#087960";
const grids = [
  [],
  [[24, 32]],
  [
    [24, 18],
    [24, 46],
  ],
  [
    [12, 14],
    [24, 32],
    [36, 50],
  ],
  [
    [13, 17],
    [35, 17],
    [13, 47],
    [35, 47],
  ],
  [
    [12, 13],
    [36, 13],
    [24, 32],
    [12, 51],
    [36, 51],
  ],
  [
    [13, 12],
    [35, 12],
    [13, 32],
    [35, 32],
    [13, 52],
    [35, 52],
  ],
  [
    [10, 10],
    [24, 17],
    [38, 24],
    [14, 38],
    [34, 38],
    [14, 53],
    [34, 53],
  ],
  [
    [14, 9],
    [34, 9],
    [14, 24],
    [34, 24],
    [14, 40],
    [34, 40],
    [14, 55],
    [34, 55],
  ],
  [10, 32, 54].flatMap((y) => [9, 24, 39].map((x) => [x, y])),
];
export function label(p: string) {
  return p[0] === "z"
    ? " 東南西北白發中"[Number(p[1])]
    : (p[1] === "0" ? "赤5" : p[1]) +
        ({ m: "萬", s: "索", p: "筒" }[p[0]] || "");
}
export function Tile({ p, cls = "" }: { p: string; cls?: string }) {
  const s = p[0],
    n = +p[1] || 5,
    aka = p[1] === "0";
  return (
    <span className={"tile " + cls} role="img" aria-label={label(p)}>
      <svg
        viewBox="0 0 48 64"
        aria-hidden="true"
        fill={ink}
        textAnchor="middle"
        fontFamily="Yu Mincho, Hiragino Mincho ProN, Noto Serif CJK JP, serif"
        fontWeight="900"
      >
        {s === "z" &&
          (n === 5 ? (
            <rect
              x="7"
              y="6"
              width="34"
              height="52"
              rx="3"
              fill="none"
              stroke="#305989"
              strokeWidth="3"
            />
          ) : (
            <text
              x="24"
              y="47"
              fontSize="43"
              fill={n === 7 ? red : n === 6 ? green : ink}
            >
              {label(p)}
            </text>
          ))}
        {s === "m" && (
          <>
            <text x="24" y="27" fontSize="28" fill={aka ? red : ink}>
              {" 一二三四五六七八九"[n]}
            </text>
            <text x="24" y="56" fontSize="30" fill={red}>
              萬
            </text>
          </>
        )}
        {s === "s" && n === 1 ? (
          <g>
            <path
              d="M23 37 Q11 33 10 16L4 19L10 11Q17 6 21 17L27 24Q42 28 42 47L30 39L40 56Q29 55 19 40"
              fill={green}
            />
            <path d="M16 26Q38 14 35 5Q48 31 20 36L10 51L6 49Z" fill={ink} />
            <path
              d="M21 28L35 19M24 31L36 24"
              stroke="#fff3cc"
              strokeWidth="2"
            />
            <circle cx="14" cy="14" r="2" fill="white" />
            <path
              d="M23 38L19 54H12M29 43L25 58H19M10 10L8 5L17 8"
              fill="none"
              stroke={red}
              strokeWidth="3"
            />
          </g>
        ) : (
          (s === "s" || s === "p") &&
          grids[n].map(([x, y], i) => {
            const color =
              aka ||
              (n === 5 && i === 2) ||
              (n === 7 && i < 3) ||
              (n === 9 && i >= 6)
                ? red
                : s === "s"
                  ? green
                  : [ink, green, red][(i + Math.floor(i / 2)) % 3];
            const r = n === 1 ? 19 : n === 2 ? 11 : n < 7 ? 8.8 : 6.6;
            return s === "s" ? (
              <g
                key={i}
                transform={
                  "translate(" +
                  x +
                  " " +
                  y +
                  ") scale(" +
                  (n > 6 ? 0.74 : 1) +
                  ")"
                }
                fill={color}
              >
                <rect x="-4" y="-8" width="8" height="16" rx="2" />
                <path
                  d="M-6 -7H6M-6 0H6M-6 7H6"
                  stroke={color}
                  strokeWidth="3"
                />
                <path d="M-1 -5V-1M-1 2V5" stroke="white" strokeWidth="1.5" />
              </g>
            ) : (
              <g key={i}>
                <circle cx={x} cy={y} r={r} fill={color} />
                <circle
                  cx={x}
                  cy={y}
                  r={r * 0.62}
                  stroke="ivory"
                  strokeWidth={r * 0.16}
                  fill="none"
                />
                <circle
                  cx={x}
                  cy={y}
                  r={r * 0.25}
                  fill={n === 1 ? red : "ivory"}
                />
              </g>
            );
          })
        )}
      </svg>
    </span>
  );
}
export function Row({ str }: { str: string }) {
  return (
    <span className="row">
      {tiles(str).map((p, i) => (
        <Tile key={i} p={p} />
      ))}
    </span>
  );
}
export function Meld({ str }: { str: string }) {
  const a = tiles(str),
    dir = str.match(/[-+=]/)?.[0];
  const index = dir === "-" ? 0 : dir === "=" ? 1 : 2;
  const called = str.match(/(\d)[-+=]/)?.[1];
  if (called) a.splice(index, 0, ...a.splice(a.indexOf(str[0] + called), 1));
  const added = str.length === 6 && !!dir && /\d$/.test(str);
  return (
    <span className="row meld">
      {a.slice(0, added ? 3 : 4).map((p, i) =>
        dir && i === index ? (
          <span className="side" key={i}>
            <Tile p={p} />
            {added && <Tile p={a[3]} cls="added" />}
          </span>
        ) : (
          <Tile
            key={i}
            p={p}
            cls={!dir && (i === 0 || i === 3) ? "back" : ""}
          />
        ),
      )}
    </span>
  );
}
export function Art() {
  return (
    <div className="art" aria-hidden="true">
      <svg viewBox="0 0 400 210" fill="none">
        <circle cx="200" cy="108" r="92" fill="#edac59" />
        <g stroke="#ffdd9a" opacity=".75">
          <circle cx="200" cy="108" r="100" />
          <circle cx="200" cy="108" r="104" />
          {[0, 1, 2, 3, 4].map((i) => (
            <path
              key={i}
              d={
                "M" +
                (i * 6 + 10) +
                " " +
                (160 - i * 6) +
                " Q80 " +
                (110 - i * 6) +
                " 155 " +
                (160 - i * 6) +
                " T330 " +
                (160 - i * 6) +
                " L380 " +
                (142 - i * 6)
              }
            />
          ))}
          <path d="M12 89H118Q135 89 135 78T117 68H61Q45 68 45 58T61 48H165M277 96H389M282 80H358Q370 80 370 70T358 60H312" />
        </g>
        {[
          [79, 103],
          [307, 32],
          [347, 115],
          [105, 27],
          [49, 57],
        ].map(([x, y], i) => (
          <path
            key={i}
            fill="#ffdf9c"
            transform={
              "translate(" + x + " " + y + ") scale(" + (i % 2 ? 0.56 : 1) + ")"
            }
            d="M0 -11 Q1 -1 9 0 Q1 1 0 11 Q-1 1 -9 0 Q-1 -1 0 -11"
          />
        ))}
      </svg>
      <Tile p="s1" />
      <Tile p="p5" />
      <Tile p="z7" />
    </div>
  );
}
