import { useId, useState } from "react";
import type { YearStats } from "../data/types";
import { plural, weekDate } from "./format";

export function WeeklyChart({ stats }: { stats: YearStats }) {
  const id = useId();
  const last = stats.currentWeek;
  const [from, setFrom] = useState(0);
  const [to, setTo] = useState(last);
  const weeks = stats.weeks.slice(0, last + 1);
  const selected = weeks.slice(from, to + 1);
  const max = Math.max(1, ...weeks);
  const unit = stats.weekBasis === "deploys" ? "deploy" : "build";
  const options = weeks.map((_, i) => (
    <option key={i} value={i}>
      {weekDate(i)}
    </option>
  ));
  return (
    <div className="weekly-chart">
      <div className="chart-heading">
        <h3>Weekly {unit}s</h3>
        <span>
          {plural(
            selected.reduce((a, b) => a + b, 0),
            unit,
          )}{" "}
          in range
        </span>
      </div>
      <div className="weekly-bars" aria-hidden="true">
        {weeks.map((n, i) => (
          <i
            key={i}
            data-peak={n > 0 && n === max}
            data-muted={i < from || i > to}
            style={{ height: (n > 0 ? Math.max(1, (100 * n) / max) : 0) + "%" }}
          />
        ))}
      </div>
      <div className="chart-axis" aria-hidden="true">
        <span>{weekDate(0)}</span>
        <span>{weekDate(last)}</span>
      </div>
      <div className="week-controls">
        <label>
          From week of{" "}
          <select
            value={from}
            onChange={(e) => {
              const n = Number(e.target.value);
              setFrom(n);
              setTo(Math.max(n, to));
            }}
          >
            {options}
          </select>
        </label>
        <label>
          Through week of{" "}
          <select
            value={to}
            onChange={(e) => {
              const n = Number(e.target.value);
              setTo(n);
              setFrom(Math.min(n, from));
            }}
          >
            {options}
          </select>
        </label>
      </div>
      <details>
        <summary>View weekly counts</summary>
        <table aria-labelledby={id}>
          <caption id={id}>{unit === "build" ? "Builds" : "Deploys"} in the selected weeks</caption>
          <thead>
            <tr>
              <th>Week starting</th>
              <th>Count</th>
            </tr>
          </thead>
          <tbody>
            {selected.map((n, i) => (
              <tr key={i}>
                <th scope="row">{weekDate(i + from)}</th>
                <td>{n}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
