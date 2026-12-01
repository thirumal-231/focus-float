import { formatDuration } from "./TaskList";

const DAY = new Intl.DateTimeFormat(undefined, { weekday: "short" });

export default function StatsView({ project, tasks, stats, dayStarts, focusMinutes }) {
  if (!stats) return null;

  const max = Math.max(1, ...stats.daily);
  const weekTotal = stats.daily.reduce((a, b) => a + b, 0);
  const progress =
    stats.tasks_total === 0 ? 0 : Math.round((stats.tasks_done / stats.tasks_total) * 100);
  const byTask = [...tasks].sort(
    (a, b) => b.completed_pomodoros - a.completed_pomodoros,
  );

  return (
    <div className="stats">
      <div className="stat-cards">
        <div className="stat-card">
          <span>Pomodoros completed</span>
          <strong>{stats.total_pomodoros}</strong>
        </div>
        <div className="stat-card">
          <span>Focus time</span>
          <strong>{formatDuration(stats.focus_secs)}</strong>
        </div>
        <div className="stat-card">
          <span>Tasks completed</span>
          <strong>
            {stats.tasks_done}/{stats.tasks_total}
          </strong>
          <div className="progress" aria-label={`${progress}% of tasks done`}>
            <div style={{ width: `${progress}%`, background: project.color }} />
          </div>
        </div>
        <div className="stat-card">
          <span>Estimated remaining</span>
          <strong>
            {stats.remaining_pomodoros} 🍅 ·{" "}
            {formatDuration(stats.remaining_pomodoros * focusMinutes * 60)}
          </strong>
        </div>
      </div>

      <section className="chart-card">
        <h3>
          Last 7 days <span className="muted">· {weekTotal} pomodoro{weekTotal === 1 ? "" : "s"}</span>
        </h3>
        <div className="bars">
          {stats.daily.map((n, i) => (
            <div className="bar-col" key={dayStarts[i]}>
              <span className="bar-value">{n || ""}</span>
              <div
                className="bar"
                style={{
                  height: `${(n / max) * 100}%`,
                  background: project.color,
                }}
                title={`${n} pomodoros`}
              />
              <span className="bar-label">
                {i === stats.daily.length - 1 ? "Today" : DAY.format(dayStarts[i])}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="chart-card">
        <h3>Tasks</h3>
        {byTask.length === 0 ? (
          <p className="empty">No tasks in this project yet.</p>
        ) : (
          <table className="task-table">
            <thead>
              <tr>
                <th>Task</th>
                <th>Pomodoros (done / est.)</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {byTask.map((t) => (
                <tr key={t.id} className={t.done ? "done" : ""}>
                  <td>{t.title}</td>
                  <td>
                    {t.completed_pomodoros} / {t.estimate}
                  </td>
                  <td>{t.done ? "Done" : "Open"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
