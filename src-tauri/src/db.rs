//! SQLite storage for projects, tasks and completed pomodoros.
//!
//! Every function takes a plain `&Connection` so it can be unit-tested
//! against an in-memory database. Timestamps are milliseconds since the
//! Unix epoch (the same unit as JavaScript's `Date.now()`).

use rusqlite::{params, Connection, OptionalExtension, Result};
use serde::Serialize;
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

const SCHEMA_VERSION: i32 = 1;

pub fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

pub fn open(path: &Path) -> Result<Connection> {
    let conn = Connection::open(path)?;
    init(&conn)?;
    Ok(conn)
}

pub fn init(conn: &Connection) -> Result<()> {
    conn.pragma_update(None, "foreign_keys", "ON")?;
    let version: i32 = conn.pragma_query_value(None, "user_version", |r| r.get(0))?;
    if version < 1 {
        conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS projects (
                id          INTEGER PRIMARY KEY,
                name        TEXT    NOT NULL,
                color       TEXT    NOT NULL,
                created_at  INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS tasks (
                id           INTEGER PRIMARY KEY,
                project_id   INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                title        TEXT    NOT NULL,
                estimate     INTEGER NOT NULL DEFAULT 1,
                done         INTEGER NOT NULL DEFAULT 0,
                created_at   INTEGER NOT NULL,
                completed_at INTEGER
            );
            CREATE TABLE IF NOT EXISTS pomodoros (
                id            INTEGER PRIMARY KEY,
                task_id       INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
                project_id    INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                started_at    INTEGER NOT NULL,
                duration_secs INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id);
            CREATE INDEX IF NOT EXISTS idx_pomodoros_task ON pomodoros(task_id);
            CREATE INDEX IF NOT EXISTS idx_pomodoros_project ON pomodoros(project_id, started_at);",
        )?;
    }
    if version < SCHEMA_VERSION {
        conn.pragma_update(None, "user_version", SCHEMA_VERSION)?;
    }
    Ok(())
}

// ---------- Projects ----------

#[derive(Debug, Serialize, Clone, PartialEq)]
pub struct Project {
    pub id: i64,
    pub name: String,
    pub color: String,
    pub created_at: i64,
    pub task_count: i64,
    pub done_count: i64,
    pub pomodoro_count: i64,
}

pub fn list_projects(conn: &Connection) -> Result<Vec<Project>> {
    let mut stmt = conn.prepare(
        "SELECT p.id, p.name, p.color, p.created_at,
                (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id),
                (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.done = 1),
                (SELECT COUNT(*) FROM pomodoros m WHERE m.project_id = p.id)
         FROM projects p
         ORDER BY p.created_at, p.id",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(Project {
            id: r.get(0)?,
            name: r.get(1)?,
            color: r.get(2)?,
            created_at: r.get(3)?,
            task_count: r.get(4)?,
            done_count: r.get(5)?,
            pomodoro_count: r.get(6)?,
        })
    })?;
    rows.collect()
}

pub fn create_project(conn: &Connection, name: &str, color: &str) -> Result<i64> {
    conn.execute(
        "INSERT INTO projects (name, color, created_at) VALUES (?1, ?2, ?3)",
        params![name, color, now_ms()],
    )?;
    Ok(conn.last_insert_rowid())
}

pub fn update_project(conn: &Connection, id: i64, name: &str, color: &str) -> Result<()> {
    expect_one(conn.execute(
        "UPDATE projects SET name = ?1, color = ?2 WHERE id = ?3",
        params![name, color, id],
    )?)
}

pub fn delete_project(conn: &Connection, id: i64) -> Result<()> {
    expect_one(conn.execute("DELETE FROM projects WHERE id = ?1", params![id])?)
}

// ---------- Tasks ----------

#[derive(Debug, Serialize, Clone, PartialEq)]
pub struct Task {
    pub id: i64,
    pub project_id: i64,
    pub title: String,
    pub estimate: i64,
    pub done: bool,
    pub created_at: i64,
    pub completed_at: Option<i64>,
    pub completed_pomodoros: i64,
}

pub fn list_tasks(conn: &Connection, project_id: i64) -> Result<Vec<Task>> {
    let mut stmt = conn.prepare(
        "SELECT t.id, t.project_id, t.title, t.estimate, t.done, t.created_at, t.completed_at,
                (SELECT COUNT(*) FROM pomodoros m WHERE m.task_id = t.id)
         FROM tasks t
         WHERE t.project_id = ?1
         ORDER BY t.created_at, t.id",
    )?;
    let rows = stmt.query_map(params![project_id], |r| {
        Ok(Task {
            id: r.get(0)?,
            project_id: r.get(1)?,
            title: r.get(2)?,
            estimate: r.get(3)?,
            done: r.get::<_, i64>(4)? != 0,
            created_at: r.get(5)?,
            completed_at: r.get(6)?,
            completed_pomodoros: r.get(7)?,
        })
    })?;
    rows.collect()
}

pub fn create_task(conn: &Connection, project_id: i64, title: &str, estimate: i64) -> Result<i64> {
    conn.execute(
        "INSERT INTO tasks (project_id, title, estimate, created_at) VALUES (?1, ?2, ?3, ?4)",
        params![project_id, title, estimate.max(1), now_ms()],
    )?;
    Ok(conn.last_insert_rowid())
}

pub fn update_task(conn: &Connection, id: i64, title: &str, estimate: i64, done: bool) -> Result<()> {
    // Keep the original completion time if the task was already done.
    let was_done: Option<(bool, Option<i64>)> = conn
        .query_row(
            "SELECT done, completed_at FROM tasks WHERE id = ?1",
            params![id],
            |r| Ok((r.get::<_, i64>(0)? != 0, r.get(1)?)),
        )
        .optional()?;
    let Some((was_done, prev_completed)) = was_done else {
        return Err(rusqlite::Error::QueryReturnedNoRows);
    };
    let completed_at = match (done, was_done) {
        (true, true) => prev_completed,
        (true, false) => Some(now_ms()),
        (false, _) => None,
    };
    conn.execute(
        "UPDATE tasks SET title = ?1, estimate = ?2, done = ?3, completed_at = ?4 WHERE id = ?5",
        params![title, estimate.max(1), done as i64, completed_at, id],
    )?;
    Ok(())
}

pub fn delete_task(conn: &Connection, id: i64) -> Result<()> {
    expect_one(conn.execute("DELETE FROM tasks WHERE id = ?1", params![id])?)
}

// ---------- Pomodoros ----------

pub fn record_pomodoro(conn: &Connection, task_id: i64, started_at: i64, duration_secs: i64) -> Result<i64> {
    conn.execute(
        "INSERT INTO pomodoros (task_id, project_id, started_at, duration_secs)
         SELECT id, project_id, ?2, ?3 FROM tasks WHERE id = ?1",
        params![task_id, started_at, duration_secs],
    )
    .and_then(expect_one)?;
    Ok(conn.last_insert_rowid())
}

// ---------- Stats ----------

#[derive(Debug, Serialize, Clone, PartialEq)]
pub struct ProjectStats {
    pub total_pomodoros: i64,
    pub focus_secs: i64,
    pub tasks_total: i64,
    pub tasks_done: i64,
    /// Pomodoros still expected for open tasks: Σ max(estimate − completed, 0).
    pub remaining_pomodoros: i64,
    /// Pomodoro counts per bucket; bucket i covers [day_starts[i], day_starts[i+1]),
    /// the last bucket runs to "now".
    pub daily: Vec<i64>,
}

pub fn project_stats(conn: &Connection, project_id: i64, day_starts: &[i64]) -> Result<ProjectStats> {
    let (total_pomodoros, focus_secs): (i64, i64) = conn.query_row(
        "SELECT COUNT(*), COALESCE(SUM(duration_secs), 0) FROM pomodoros WHERE project_id = ?1",
        params![project_id],
        |r| Ok((r.get(0)?, r.get(1)?)),
    )?;

    let tasks = list_tasks(conn, project_id)?;
    let tasks_total = tasks.len() as i64;
    let tasks_done = tasks.iter().filter(|t| t.done).count() as i64;
    let remaining_pomodoros = tasks
        .iter()
        .filter(|t| !t.done)
        .map(|t| (t.estimate - t.completed_pomodoros).max(0))
        .sum();

    let mut stmt = conn.prepare(
        "SELECT COUNT(*) FROM pomodoros WHERE project_id = ?1 AND started_at >= ?2 AND started_at < ?3",
    )?;
    let mut daily = Vec::with_capacity(day_starts.len());
    for (i, &start) in day_starts.iter().enumerate() {
        let end = day_starts.get(i + 1).copied().unwrap_or(i64::MAX);
        daily.push(stmt.query_row(params![project_id, start, end], |r| r.get(0))?);
    }

    Ok(ProjectStats {
        total_pomodoros,
        focus_secs,
        tasks_total,
        tasks_done,
        remaining_pomodoros,
        daily,
    })
}

fn expect_one(changed: usize) -> Result<()> {
    if changed == 0 {
        Err(rusqlite::Error::QueryReturnedNoRows)
    } else {
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mem() -> Connection {
        let c = Connection::open_in_memory().unwrap();
        init(&c).unwrap();
        c
    }

    #[test]
    fn project_crud() {
        let c = mem();
        let id = create_project(&c, "Work", "#e76f51").unwrap();
        update_project(&c, id, "Job", "#2a9d8f").unwrap();
        let ps = list_projects(&c).unwrap();
        assert_eq!(ps.len(), 1);
        assert_eq!(ps[0].name, "Job");
        assert_eq!(ps[0].color, "#2a9d8f");
        delete_project(&c, id).unwrap();
        assert!(list_projects(&c).unwrap().is_empty());
        assert!(delete_project(&c, id).is_err());
    }

    #[test]
    fn task_crud_and_completion() {
        let c = mem();
        let p = create_project(&c, "P", "#fff").unwrap();
        let t = create_task(&c, p, "Write", 0).unwrap();
        let tasks = list_tasks(&c, p).unwrap();
        assert_eq!(tasks[0].estimate, 1, "estimate is clamped to at least 1");

        update_task(&c, t, "Write docs", 3, true).unwrap();
        let task = &list_tasks(&c, p).unwrap()[0];
        assert_eq!(task.title, "Write docs");
        assert_eq!(task.estimate, 3);
        assert!(task.done);
        let done_at = task.completed_at.expect("completed_at set");

        update_task(&c, t, "Write docs", 4, true).unwrap();
        assert_eq!(list_tasks(&c, p).unwrap()[0].completed_at, Some(done_at));

        update_task(&c, t, "Write docs", 4, false).unwrap();
        assert_eq!(list_tasks(&c, p).unwrap()[0].completed_at, None);

        delete_task(&c, t).unwrap();
        assert!(list_tasks(&c, p).unwrap().is_empty());
        assert!(update_task(&c, t, "x", 1, false).is_err());
    }

    #[test]
    fn deleting_project_cascades() {
        let c = mem();
        let p = create_project(&c, "P", "#fff").unwrap();
        let t = create_task(&c, p, "T", 2).unwrap();
        record_pomodoro(&c, t, 1_000, 1500).unwrap();
        delete_project(&c, p).unwrap();
        let n: i64 = c.query_row("SELECT COUNT(*) FROM tasks", [], |r| r.get(0)).unwrap();
        let m: i64 = c.query_row("SELECT COUNT(*) FROM pomodoros", [], |r| r.get(0)).unwrap();
        assert_eq!((n, m), (0, 0));
    }

    #[test]
    fn record_pomodoro_requires_task() {
        let c = mem();
        assert!(record_pomodoro(&c, 42, 0, 1500).is_err());
    }

    #[test]
    fn stats_math() {
        let c = mem();
        let p = create_project(&c, "P", "#fff").unwrap();
        let other = create_project(&c, "Other", "#000").unwrap();
        let a = create_task(&c, p, "A", 4).unwrap(); // 1 done of 4 -> 3 left
        let b = create_task(&c, p, "B", 1).unwrap(); // 2 done of 1 -> 0 left
        let d = create_task(&c, p, "D", 5).unwrap(); // done task -> ignored
        let o = create_task(&c, other, "O", 1).unwrap();
        update_task(&c, d, "D", 5, true).unwrap();

        record_pomodoro(&c, a, 100, 1500).unwrap();
        record_pomodoro(&c, b, 250, 1500).unwrap();
        record_pomodoro(&c, b, 350, 1200).unwrap();
        record_pomodoro(&c, o, 150, 1500).unwrap();

        let s = project_stats(&c, p, &[0, 200, 300]).unwrap();
        assert_eq!(s.total_pomodoros, 3);
        assert_eq!(s.focus_secs, 4200);
        assert_eq!(s.tasks_total, 3);
        assert_eq!(s.tasks_done, 1);
        assert_eq!(s.remaining_pomodoros, 3);
        assert_eq!(s.daily, vec![1, 1, 1]);

        let lp = list_projects(&c).unwrap();
        assert_eq!(lp[0].pomodoro_count, 3);
        assert_eq!(lp[0].task_count, 3);
        assert_eq!(lp[0].done_count, 1);
    }
}
