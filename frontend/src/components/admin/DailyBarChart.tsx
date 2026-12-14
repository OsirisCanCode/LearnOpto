import { useId, useState } from "react";
import type { DailyPoint } from "@/lib/adminApi";

const dayLabel = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });

/**
 * One series per chart (sign-ups and searches have different scales, so they get separate charts
 * rather than a dual axis). Bars use the brand colour; values are in the hover/focus tooltip and
 * in the table view, so nothing depends on hovering.
 */
export const DailyBarChart = ({
  title,
  unit,
  unitOne,
  data,
}: {
  title: string;
  /** Plural unit ("searches"); `unitOne` is used for a count of exactly 1. */
  unit: string;
  unitOne: string;
  data: DailyPoint[];
}) => {
  const unitFor = (count: number) => (count === 1 ? unitOne : unit);
  const [active, setActive] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);
  const headingId = useId();

  const width = 600;
  const height = 160;
  const padTop = 12;
  const padBottom = 22;
  const plotHeight = height - padTop - padBottom;
  const max = Math.max(1, ...data.map((point) => point.count));
  const slot = width / Math.max(1, data.length);
  const barWidth = Math.max(2, slot - 2); // 2px surface gap between bars
  const total = data.reduce((sum, point) => sum + point.count, 0);
  const activePoint = active === null ? null : data[active];

  return (
    <section aria-labelledby={headingId} className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h3 id={headingId} className="font-poppins text-sm font-semibold text-foreground">
            {title}
          </h3>
          <p className="text-[11px] text-muted-foreground">
            <span className="font-semibold text-foreground">{total.toLocaleString()}</span> {unitFor(total)} in the last {data.length} days
          </p>
        </div>
        <button
          onClick={() => setShowTable((value) => !value)}
          className="rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          {showTable ? "Show chart" : "Show table"}
        </button>
      </div>

      {showTable ? (
        <div className="max-h-56 overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-card text-muted-foreground">
              <tr>
                <th className="py-1.5 font-medium">Day</th>
                <th className="py-1.5 text-right font-medium">{unit}</th>
              </tr>
            </thead>
            <tbody>
              {[...data].reverse().map((point) => (
                <tr key={point.day} className="border-t border-border/60">
                  <td className="py-1.5 text-foreground">{dayLabel(point.day)}</td>
                  <td className="py-1.5 text-right tabular-nums text-foreground">{point.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-40 w-full"
            role="img"
            aria-label={`${title}: ${total} ${unitFor(total)} over ${data.length} days, peak ${max} on a single day.`}
            onPointerLeave={() => setActive(null)}
          >
            {/* recessive baseline + mid gridline */}
            <line x1={0} x2={width} y1={padTop + plotHeight} y2={padTop + plotHeight} className="stroke-border" strokeWidth={1} />
            <line
              x1={0}
              x2={width}
              y1={padTop + plotHeight / 2}
              y2={padTop + plotHeight / 2}
              className="stroke-border/60"
              strokeDasharray="3 4"
              strokeWidth={1}
            />
            {data.map((point, index) => {
              const barHeight = point.count === 0 ? 0 : Math.max(3, (point.count / max) * plotHeight);
              const x = index * slot + (slot - barWidth) / 2;
              const y = padTop + plotHeight - barHeight;
              const radius = Math.min(4, barWidth / 2, barHeight);
              return (
                <g key={point.day}>
                  {barHeight > 0 && (
                    // Rounded top, square base anchored to the baseline.
                    <path
                      d={`M${x},${y + barHeight} V${y + radius} Q${x},${y} ${x + radius},${y} H${x + barWidth - radius} Q${x + barWidth},${y} ${x + barWidth},${y + radius} V${y + barHeight} Z`}
                      className={active === index ? "fill-primary/70" : "fill-primary"}
                    />
                  )}
                  {/* hit target: the whole column, bigger than the bar */}
                  <rect
                    x={index * slot}
                    y={0}
                    width={slot}
                    height={height}
                    fill="transparent"
                    onPointerEnter={() => setActive(index)}
                  />
                </g>
              );
            })}
            <text x={0} y={height - 4} className="fill-muted-foreground text-[11px]">
              {data[0] ? dayLabel(data[0].day) : ""}
            </text>
            <text x={width} y={height - 4} textAnchor="end" className="fill-muted-foreground text-[11px]">
              Today
            </text>
            <text x={width} y={padTop - 2} textAnchor="end" className="fill-muted-foreground text-[10px]">
              max {max}
            </text>
          </svg>
          {activePoint && active !== null && (
            <div
              className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-lg border border-border bg-popover px-2.5 py-1.5 text-xs shadow-md"
              style={{ left: `${((active + 0.5) / data.length) * 100}%` }}
            >
              <span className="block font-semibold tabular-nums text-foreground">
                {activePoint.count} {unitFor(activePoint.count)}
              </span>
              <span className="block text-[11px] text-muted-foreground">{dayLabel(activePoint.day)}</span>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
