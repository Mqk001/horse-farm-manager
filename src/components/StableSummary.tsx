import { useId } from 'react';
import { Activity, ArrowUpRight, CalendarDays, CheckCircle2, Fence, Gauge, SlidersHorizontal, Users } from 'lucide-react';
import { WorkspaceLink } from './WorkspaceLink';

export type SummaryMetric = { label: string; value: number; kind: 'horse' | 'due' | 'done' | 'attention'; href?: string; note?: string };
export type SummaryActivity = { id: string; title: string; detail: string };
export type CareDay = { label: string; count: number };

const icons = { horse: Fence, due: Users, done: CheckCircle2, attention: Gauge };

function Sparkline({ counts, filled }: { counts: number[]; filled?: boolean }) {
  const fillId = useId();
  const highest = Math.max(1, ...counts);
  const points = counts.map((value, index) => ({ x: index * 140 / Math.max(1, counts.length - 1), y: 42 - value / highest * 32 }));
  if (points.length < 2) return null;

  const first = points[0];
  const last = points[points.length - 1];
  let line = `M${first.x},${first.y}`;
  for (let index = 1; index < points.length - 1; index++) {
    const point = points[index];
    const next = points[index + 1];
    line += ` Q${point.x},${point.y} ${(point.x + next.x) / 2},${(point.y + next.y) / 2}`;
  }
  line += ` L${last.x},${last.y}`;

  return <svg viewBox="0 0 140 45" preserveAspectRatio="none" aria-hidden="true" className={filled ? 'metric-spark filled-spark' : 'metric-spark dotted-spark'}>
    {filled && <>
      <defs><linearGradient id={fillId} x2="0%" y2="100%"><stop stopColor="#dbbd63" stopOpacity=".44" /><stop offset="100%" stopColor="#dbbd63" stopOpacity="0" /></linearGradient></defs>
      <path d={`${line} L140,45 L0,45 Z`} fill={`url(#${fillId})`} />
    </>}
    <path className="metric-spark-line" d={line} fill="none" vectorEffect="non-scaling-stroke" />
  </svg>;
}

function Lollipops({ counts }: { counts: number[] }) {
  const highest = Math.max(1, ...counts);
  return <svg viewBox="0 0 140 46" aria-hidden="true" className="metric-stems">
    <path d="M0 8H140" strokeDasharray="1.5 3" />
    {counts.map((value, index) => {
      const x = 9 + index * 20;
      const y = 36 - (value / highest) * 26;
      return <g key={index} data-today={index === 0}>
        <line x1={x} x2={x} y1={y} y2="44" /><circle cx={x} cy={y} r="2.3" />
      </g>;
    })}
  </svg>;
}

function ProgressGauge({ progress }: { progress: number }) {
  return <div className="metric-gauge">
    <svg viewBox="0 0 140 82" aria-hidden="true">
      {Array.from({ length: 33 }, (_, index) => <line key={index} x1="70" y1="9" x2="70" y2={index % 4 === 0 ? '16' : '13'}
        transform={`rotate(${index * 180 / 32 - 90} 70 72)`} />)}
      <path className="gauge-track" d="M15 72a55 55 0 0 1 110 0" />
      {progress > 0 && <path className="gauge-fill" d="M15 72a55 55 0 0 1 110 0" pathLength="100" strokeDasharray={`${progress} 100`} />}
    </svg>
    <span>{progress}%<small>Today</small></span>
  </div>;
}

export function StableSummary({ title, metrics, activity, work, week, latestTask }: {
  title: string; metrics: readonly SummaryMetric[]; activity: readonly SummaryActivity[];
  work: { open: number; complete: number }; week: readonly CareDay[]; latestTask?: string;
}) {
  const total = work.open + work.complete;
  const progress = total ? Math.round(work.complete / total * 100) : 0;
  const counts = week.slice(0, 7).map(day => day.count);
  const cumulative = counts.map((_, index) => counts.slice(0, index + 1).reduce((sum, value) => sum + value, 0));

  return <aside aria-label={title} className="stable-summary">
    <section className="stable-kpis">
      <div className="stable-panel-head"><h2>{title}</h2><a href="#stable-activity" className="stable-panel-jump" aria-label="Jump to recent activity"><ArrowUpRight size={15} /></a></div>
      <div className="stable-metric-grid">
        {metrics.map((metric, index) => {
          const Icon = icons[metric.kind];
          return <div className="stable-metric" key={metric.label} data-metric={metric.kind} data-slot={index}>
            <div className="stable-metric-label"><span>{metric.label}</span><Icon size={14} aria-hidden="true" /></div>
            {index === 3 ? <span className="sr-only">{metric.value}</span> : metric.href
              ? <WorkspaceLink href={metric.href} aria-label={`${metric.label}: ${metric.value}`}>{metric.value}</WorkspaceLink>
              : <strong>{metric.value}</strong>}
            {index !== 3 && metric.note && <span className="metric-note">{metric.note}</span>}
            {index === 0 && <Sparkline counts={cumulative} filled />}
            {index === 1 && <Lollipops counts={counts} />}
            {index === 2 && <Sparkline counts={counts} />}
            {index === 3 && <ProgressGauge progress={progress} />}
          </div>;
        })}
      </div>
    </section>
    <section className="stable-shift" aria-label="Work tracker">
      <div className="stable-panel-head"><div><small>Daily work</small><h3>{latestTask ?? 'Care and assignments'}</h3></div><span className="stable-order-icon" aria-hidden="true"><CalendarDays size={16} /></span></div>
      <p>{work.complete}/{total} completed<span>{progress}%</span></p>
      <div className="stable-shift-track" aria-hidden="true">{Array.from({ length: 4 }, (_, index) => {
        const fill = Math.max(0, Math.min(100, progress * 4 - index * 100));
        return <span key={index} style={{ background: `linear-gradient(90deg, var(--gold) ${fill}%, #26331e ${fill}%)` }} />;
      })}</div>
    </section>
    <section className="stable-activity" id="stable-activity">
      <div className="stable-panel-head"><h3>Recent activity</h3><Activity size={15} aria-hidden="true" /></div>
      {activity.length > 0 ? <ul>{activity.slice(0, 3).map((item, index) => <li key={item.id}>
        <span aria-hidden="true" className="stable-activity-icon" data-tone={index}>{item.title.split(' ').slice(0, 2).map(word => word[0]).join('').toUpperCase()}</span>
        <div><strong>{item.title}</strong><small>{item.detail}</small></div>
      </li>)}</ul> : <p>Recorded work will appear here.</p>}
    </section>
  </aside>;
}

export function StableCharts({ work, week }: { work: { open: number; complete: number }; week: readonly CareDay[] }) {
  const total = work.open + work.complete;
  const resolved = total ? Math.round(work.complete / total * 100) : 0;
  const highest = Math.max(1, ...week.map(item => item.count));
  const peak = week.findIndex(day => day.count === highest);
  const step = Math.ceil(highest / 5);
  const ceiling = step * 5;
  const dueToday = week[0]?.count ?? 0;
  const shares = [total ? 100 - resolved : 0, resolved, total ? dueToday / total * 100 : 0];
  return <div className="stable-chart-grid">
    <section className="stable-chart stable-distribution" aria-label="Work progress">
      <h3>Work progress</h3><p>Task counts</p>
      <div className="stable-progress">
        <div className="stable-progress-ring" aria-hidden="true">
          <svg viewBox="0 0 110 110">
            {shares.map((share,index) => <g key={index} data-ring={index}>
              <circle className="progress-ring-track" cx="55" cy="55" r={45 - index * 9} pathLength="100" />
              {share > 0 && <circle className="progress-ring-fill" cx="55" cy="55" r={45 - index * 9} pathLength="100" strokeDasharray={`${share * .77} 100`} />}
            </g>)}
          </svg>
          <span>{total}<small>Tasks</small></span>
        </div>
        <dl><div><dt>Open</dt><dd>{work.open}</dd></div><div><dt>Complete</dt><dd>{work.complete}</dd></div><div><dt>Due today</dt><dd>{dueToday}</dd></div></dl>
      </div>
    </section>
    <section className="stable-chart stable-forecast" aria-label="Scheduled care by day">
      <div className="stable-panel-head"><div><h3>Care forecast</h3><p>Scheduled work by day</p></div><span className="stable-forecast-period"><CalendarDays size={12} /> Next {week.length} days <SlidersHorizontal size={12} /></span></div>
      <div className="stable-bars-layout">
        <div aria-hidden="true" className="stable-bar-scale">{[5, 4, 3, 2, 1, 0].map(mark => <span key={mark}>{mark * step}</span>)}</div>
        <ol className="stable-chart-bars" style={{ gridTemplateColumns: `repeat(${week.length}, minmax(0, 1fr))` }}>
          {week.map((item, index) => <li key={index} data-highlight={index === peak}>
            <button type="button" className="stable-chart-bar" aria-label={`${item.label}: ${item.count} scheduled`}>
              <span className="stable-chart-track" aria-hidden="true"><i style={{ height: `${Math.max(4, item.count / ceiling * 100)}%` }} /></span>
              <span className="stable-chart-hover" aria-hidden="true">{item.count}</span>
            </button>
            <span>{item.label}</span>
          </li>)}
        </ol>
      </div>
    </section>
  </div>;
}
