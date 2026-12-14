import { useEffect, useState } from "react";
import type { SkyEngine } from "../sky/engine";
import { foxFeet, foxHeight, toScreen } from "../sky/world";

export function Fox({ engine }: { engine: SkyEngine }) {
  const [box, setBox] = useState({ left: 0, top: 0, size: 0 });
  useEffect(
    () =>
      engine.onResize((v) => {
        const f = foxFeet(v);
        const s = foxHeight(v);
        const a = toScreen(v, f.x, f.y);
        const size = (s / 2) * v.h;
        setBox({ left: a.left - size * 0.42, top: a.top - size, size });
      }),
    [engine],
  );
  return (
    <svg
      className="fox"
      aria-hidden="true"
      viewBox="0 0 120 100"
      style={{ left: box.left, top: box.top, width: box.size * 1.2, height: box.size }}
    >
      <g className="fox-tail">
        <path d="M70 92 C86 98 104 92 112 76 C118 62 116 46 108 34 C104 30 100 30 99 34 C104 46 104 60 96 70 C90 78 80 82 70 82 Z" fill="#D9652A" />
        <path d="M108 34 C104 30 100 30 99 34 C101 39 102 44 102 49 C108 48 112 44 113 42 C112 39 110 36 108 34 Z" fill="#F4EEE3" />
        <path d="M70 92 C86 98 104 92 112 76 C106 84 92 88 74 86 Z" fill="#A9461C" />
      </g>
      <path d="M40 20 C52 26 62 38 70 54 C76 66 80 80 80 98 L30 98 C30 84 28 66 26 52 C24 42 26 32 32 26 Z" fill="#E2702F" />
      <path d="M70 54 C76 66 80 80 80 98 L62 98 C66 84 66 70 62 60 Z" fill="#B9521F" />
      <path d="M26 52 C28 66 30 84 30 98 L37 98 C37 84 36 66 33 50 Z" fill="#3A1A12" />
      <path d="M33 26 C26 34 25 44 28 54 C31 48 34 40 36 32 Z" fill="#F4EEE3" />
      <path d="M8 23 L24 13 L40 18 L38 30 L22 31 Z" fill="#E87A35" />
      <path d="M8 23 L22 31 L38 30 L30 35 L18 32 Z" fill="#F4EEE3" />
      <path d="M24 13 L26 0 L33 15 Z" fill="#E2702F" />
      <path d="M26 0 L33 15 L28 13 Z" fill="#3A1A12" />
      <path d="M33 15 L40 3 L41 19 Z" fill="#C85B25" />
      <path d="M40 3 L41 19 L38 14 Z" fill="#3A1A12" />
      <circle cx="7.5" cy="23" r="1.6" fill="#1a0d08" />
      <path d="M23 19 L27 18" stroke="#1a0d08" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}
