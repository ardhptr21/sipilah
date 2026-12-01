"use client";

import { useState } from "react";
import { formatKg } from "@/lib/weight";

export type TrendDatum = {
  week: string;
  label: string;
  masuk: number;
  residu: number;
};

// Two series in kg on one axis (same unit): validated intake vs residue to TPA,
// per week. Palette validated on white (blue/orange, CVD ΔE 26.6); orange is
// under 3:1 so the legend, the readout and the table view carry every value.
const SERIES = [
  { key: "masuk", label: "Masuk", color: "#257de0" },
  { key: "residu", label: "Residu ke TPA", color: "#f47230" },
] as const;

const W = 640;
const H = 220;
const PAD = { top: 12, right: 8, bottom: 28, left: 52 };
const BAR = 14;
const GAP = 2;

/** Rounded top corners only: the data end, anchored to the baseline. */
function barPath(x: number, y: number, w: number, h: number, r = 4) {
  if (h <= 0) return "";
  const rr = Math.min(r, h, w / 2);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

function niceMax(v: number) {
  if (v <= 0) return 100; // 1 kg
  const kg = v / 100;
  const pow = 10 ** Math.floor(Math.log10(kg));
  const step = [1, 2, 2.5, 5, 10].find((s) => s * pow * 4 >= kg) ?? 10;
  return step * pow * 4 * 100;
}

export function TrendChart({ data }: { data: TrendDatum[] }) {
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(...data.flatMap((d) => [d.masuk, d.residu])));
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const slot = plotW / data.length;
  const y = (v: number) => PAD.top + plotH - (v / max) * plotH;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const shown = active ?? data.length - 1;
  const current = data[shown];

  return (
    <figure className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ul className="flex flex-wrap gap-4 text-sm" aria-label="Keterangan">
          {SERIES.map((s) => (
            <li key={s.key} className="flex items-center gap-2">
              <span
                aria-hidden
                className="size-3 rounded-sm"
                style={{ background: s.color }}
              />
              {s.label}
            </li>
          ))}
        </ul>
        {/* Readout: the hovered (or latest) week, every series. */}
        <p aria-live="polite" className="font-mono text-sm">
          <span className="font-bold">{current?.label}</span>
          {current &&
            SERIES.map((s) => (
              <span key={s.key} className="ml-3">
                <strong>{formatKg(current[s.key])}</strong>{" "}
                <span className="text-muted-foreground">
                  kg {s.label.toLowerCase()}
                </span>
              </span>
            ))}
        </p>
      </div>
      {/* biome-ignore lint/a11y/useSemanticElements: an <svg> can't be a <fieldset> */}
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        // A group, not role="img": the weekly columns inside are focusable.
        role="group"
        aria-label="Tren mingguan masuk dan residu ke TPA (kg). Rincian ada di tabel."
        onPointerLeave={() => setActive(null)}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(t)}
              y2={y(t)}
              stroke="currentColor"
              strokeOpacity={t === 0 ? 0.6 : 0.12}
              strokeWidth={t === 0 ? 1.5 : 1}
            />
            <text
              x={PAD.left - 6}
              y={y(t)}
              textAnchor="end"
              dominantBaseline="middle"
              className="fill-muted-foreground font-mono text-[10px]"
            >
              {formatKg(t).replace(",00", "")}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx = PAD.left + slot * i + slot / 2;
          const x0 = cx - BAR - GAP / 2;
          const isActive = i === active;
          return (
            // biome-ignore lint/a11y/useSemanticElements: an SVG group can't be a <button>
            <g
              key={d.week}
              role="button"
              tabIndex={0}
              aria-label={`${d.label}: masuk ${formatKg(d.masuk)} kg, residu ${formatKg(d.residu)} kg`}
              onPointerEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              className="outline-none"
            >
              {/* Hit target: the whole column, bigger than the bars. */}
              <rect
                x={PAD.left + slot * i}
                y={PAD.top}
                width={slot}
                height={plotH}
                fill="currentColor"
                fillOpacity={isActive ? 0.06 : 0}
              />
              <path
                d={barPath(x0, y(d.masuk), BAR, y(0) - y(d.masuk))}
                fill={SERIES[0].color}
              />
              <path
                d={barPath(
                  x0 + BAR + GAP,
                  y(d.residu),
                  BAR,
                  y(0) - y(d.residu),
                )}
                fill={SERIES[1].color}
              />
              <text
                x={cx}
                y={H - 8}
                textAnchor="middle"
                className={`font-mono text-[10px] ${isActive ? "fill-foreground font-bold" : "fill-muted-foreground"}`}
              >
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
      <details className="text-sm">
        <summary className="cursor-pointer font-bold">
          Lihat sebagai tabel
        </summary>
        <table className="mt-2 w-full border-collapse">
          <thead>
            <tr className="border-b-2 border-ink text-left">
              <th className="py-1">Minggu mulai</th>
              <th className="py-1 text-right">Masuk (kg)</th>
              <th className="py-1 text-right">Residu ke TPA (kg)</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.week} className="border-b border-ink/10">
                <td className="py-1">{d.label}</td>
                <td className="py-1 text-right font-mono">
                  {formatKg(d.masuk)}
                </td>
                <td className="py-1 text-right font-mono">
                  {formatKg(d.residu)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
