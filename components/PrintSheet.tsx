import { config } from "../lib/gift";
import Trail from "./Trail";
import { SMART_FIELDS, STATUSES, weeksFor, sanitizePlan, withoutSamples } from "../lib/plan.mjs";
import { formatLong } from "../lib/dates.mjs";

type Plan = ReturnType<typeof sanitizePlan>;

function Box({ on }: { on: boolean }) { return <span className={`pbox${on ? " pbox--on" : ""}`} aria-hidden="true" />; }

// The printable plan. Hidden on screen, the only thing shown when printing. A blank plan prints as a worksheet to fill in by hand.
export default function PrintSheet({ plan: full }: { plan: Plan }) {
  const plan = withoutSamples(full); // untouched sample text stays off the printed worksheet
  const weeks = weeksFor(plan);
  const hasDates = Boolean(plan.start && plan.end);
  const rows = [
    ...SMART_FIELDS.map((f) => ({ key: f.id, name: `${f.letter} ${f.name}`, value: (plan as unknown as Record<string, string>)[f.id] })),
    { key: "time", name: "T Time-bound", value: hasDates ? `${formatLong(plan.start)} to ${formatLong(plan.end)}` : "" },
  ];
  return (
    <section className="print-sheet">
      <div className="p-head"><h1 className="p-title">Fresh Start Plan</h1><div className="p-art" aria-hidden="true"><Trail /></div></div>
      <p className="p-resolution"><span className="p-label">My resolution</span><span className="p-value">{plan.resolution}</span></p>
      <table className="p-table p-smart">
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}><th scope="row">{r.name}</th><td>{r.value}</td></tr>
          ))}
        </tbody>
      </table>
      <h2 className="p-h2">Three milestones</h2>
      <table className="p-table p-miles">
        <thead><tr><th scope="col" className="p-done">Done</th><th scope="col">Milestone</th><th scope="col" className="p-date">Due</th></tr></thead>
        <tbody>
          {plan.milestones.map((m, i) => (
            <tr key={i}><td className="p-done"><Box on={m.done} /></td><td>{m.title}</td><td className="p-date">{m.due ? formatLong(m.due) : ""}</td></tr>
          ))}
        </tbody>
      </table>
      <h2 className="p-h2">Weekly check-in</h2>
      {weeks.length === 0 ? (
        <table className="p-table p-weeks">
          <thead><tr><th scope="col">Week of</th>{STATUSES.map((s) => <th key={s.id} scope="col" className="p-st">{s.label}</th>)}<th scope="col">Notes</th></tr></thead>
          <tbody>{Array.from({ length: 12 }, (_, i) => <tr key={i}><td /><td className="p-st"><Box on={false} /></td><td className="p-st"><Box on={false} /></td><td className="p-st"><Box on={false} /></td><td /></tr>)}</tbody>
        </table>
      ) : (
        <table className="p-table p-weeks">
          <thead><tr><th scope="col">Week</th>{STATUSES.map((s) => <th key={s.id} scope="col" className="p-st">{s.label}</th>)}<th scope="col">Notes</th></tr></thead>
          <tbody>
            {weeks.map((w) => {
              const c = plan.checkins[w.start];
              return (
                <tr key={w.start}>
                  <td className="p-wk"><strong>{w.n}</strong>&ensp;{w.range}</td>
                  {STATUSES.map((s) => <td key={s.id} className="p-st"><Box on={c?.status === s.id} /></td>)}
                  <td>{c?.note}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <p className="p-foot">Made with Fresh Start Planner, Gift 13 of {config.seriesName}. {config.disclaimer} A template to adapt, not advice.</p>
    </section>
  );
}
