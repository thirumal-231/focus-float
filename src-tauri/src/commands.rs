//! Tauri commands exposing the SQLite store to the frontend.

use crate::db::{self, Project, ProjectStats, Task};
use rusqlite::Connection;
use std::sync::Mutex;
use tauri::State;

pub struct Db(pub Mutex<Connection>);

type CmdResult<T> = Result<T, String>;

fn with<T>(db: &State<Db>, f: impl FnOnce(&Connection) -> rusqlite::Result<T>) -> CmdResult<T> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    f(&conn).map_err(|e| e.to_string())
}

fn clean_name(s: &str) -> CmdResult<String> {
    let s = s.trim();
    if s.is_empty() {
        Err("Name cannot be empty".into())
    } else {
        Ok(s.to_string())
    }
}

#[tauri::command]
pub fn list_projects(db: State<Db>) -> CmdResult<Vec<Project>> {
    with(&db, db::list_projects)
}

#[tauri::command]
pub fn create_project(db: State<Db>, name: String, color: String) -> CmdResult<i64> {
    let name = clean_name(&name)?;
    with(&db, |c| db::create_project(c, &name, &color))
}

#[tauri::command]
pub fn update_project(db: State<Db>, id: i64, name: String, color: String) -> CmdResult<()> {
    let name = clean_name(&name)?;
    with(&db, |c| db::update_project(c, id, &name, &color))
}

#[tauri::command]
pub fn delete_project(db: State<Db>, id: i64) -> CmdResult<()> {
    with(&db, |c| db::delete_project(c, id))
}

#[tauri::command]
pub fn list_tasks(db: State<Db>, project_id: i64) -> CmdResult<Vec<Task>> {
    with(&db, |c| db::list_tasks(c, project_id))
}

#[tauri::command]
pub fn create_task(db: State<Db>, project_id: i64, title: String, estimate: i64) -> CmdResult<i64> {
    let title = clean_name(&title)?;
    with(&db, |c| db::create_task(c, project_id, &title, estimate))
}

#[tauri::command]
pub fn update_task(db: State<Db>, id: i64, title: String, estimate: i64, done: bool) -> CmdResult<()> {
    let title = clean_name(&title)?;
    with(&db, |c| db::update_task(c, id, &title, estimate, done))
}

#[tauri::command]
pub fn delete_task(db: State<Db>, id: i64) -> CmdResult<()> {
    with(&db, |c| db::delete_task(c, id))
}

#[tauri::command]
pub fn record_pomodoro(db: State<Db>, task_id: i64, started_at: i64, duration_secs: i64) -> CmdResult<i64> {
    with(&db, |c| db::record_pomodoro(c, task_id, started_at, duration_secs))
}

#[tauri::command]
pub fn project_stats(db: State<Db>, project_id: i64, day_starts: Vec<i64>) -> CmdResult<ProjectStats> {
    with(&db, |c| db::project_stats(c, project_id, &day_starts))
}
