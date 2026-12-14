//! Cross-platform "Paid Slacking" (带薪摸鱼) runtime ledger, settings store, and state machine.
//!
//! Privacy guarantee: salary rates, work schedules, and daily totals are persisted strictly locally
//! under `app_data_dir()/moyu/` and are never logged or transmitted over any network.

use crate::config::{app_data_dir, normalize_pause_hotkey};
use chrono::{Local, NaiveDate, Timelike};
use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

const MAX_ANNUAL_SALARY_CENTS: u64 = 100_000_000_000;
const DEFAULT_MONTHLY_DAYS_HUNDREDTHS: u32 = 2175;
const DEFAULT_DAILY_STANDARD_SECONDS: u32 = 28_800;
const DEFAULT_WORK_START_MINUTE: u16 = 9 * 60;
const DEFAULT_WORK_END_MINUTE: u16 = 18 * 60;
const DEFAULT_LUNCH_START_MINUTE: u16 = 12 * 60;
const DEFAULT_LUNCH_END_MINUTE: u16 = 13 * 60;
const DEFAULT_AUTO_IDLE_MINUTES: u16 = 5;
const DEFAULT_MILESTONE_YUAN: u32 = 10;
const MAX_TICK_GAP_MS: u64 = 3_000;
const DISK_FLUSH_INTERVAL_SECS: u64 = 15;

pub fn default_toggle_hotkey() -> String {
    "Alt+Shift+M".to_string()
}

pub fn default_boss_hotkey() -> String {
    "Alt+Shift+B".to_string()
}

fn default_salary_basis() -> String {
    "pre_tax".to_string()
}

fn default_monthly_paid_days_hundredths() -> u32 {
    DEFAULT_MONTHLY_DAYS_HUNDREDTHS
}

fn default_daily_standard_seconds() -> u32 {
    DEFAULT_DAILY_STANDARD_SECONDS
}

fn default_work_start_minute() -> u16 {
    DEFAULT_WORK_START_MINUTE
}

fn default_work_end_minute() -> u16 {
    DEFAULT_WORK_END_MINUTE
}

fn default_true() -> bool {
    true
}

fn default_lunch_start_minute() -> u16 {
    DEFAULT_LUNCH_START_MINUTE
}

fn default_lunch_end_minute() -> u16 {
    DEFAULT_LUNCH_END_MINUTE
}

fn default_auto_idle_minutes() -> u16 {
    DEFAULT_AUTO_IDLE_MINUTES
}

fn default_milestone_yuan() -> u32 {
    DEFAULT_MILESTONE_YUAN
}

fn default_prop_style() -> String {
    "classic".to_string()
}

fn normalize_coffee_cup_style(raw: &str) -> String {
    match raw.trim().to_ascii_lowercase().as_str() {
        "iced" => "iced".to_string(),
        "matcha" => "matcha".to_string(),
        "catmug" => "catmug".to_string(),
        "thermos" => "thermos".to_string(),
        _ => "classic".to_string(),
    }
}

fn normalize_piggy_bank_style(raw: &str) -> String {
    match raw.trim().to_ascii_lowercase().as_str() {
        "sakura" => "sakura".to_string(),
        "maneki" => "maneki".to_string(),
        "gold" => "gold".to_string(),
        "cyber" => "cyber".to_string(),
        _ => "classic".to_string(),
    }
}

fn normalize_sleep_mask_style(raw: &str) -> String {
    match raw.trim().to_ascii_lowercase().as_str() {
        "sakura" => "sakura".to_string(),
        "cloud" => "cloud".to_string(),
        "frog" => "frog".to_string(),
        "cyber" => "cyber".to_string(),
        _ => "classic".to_string(),
    }
}

fn normalize_todo_stand_style(raw: &str) -> String {
    match raw.trim().to_ascii_lowercase().as_str() {
        "wood" => "wood".to_string(),
        "sakura" => "sakura".to_string(),
        "cat" => "cat".to_string(),
        "cyber" => "cyber".to_string(),
        _ => "classic".to_string(),
    }
}

fn default_piggy_screen_mode() -> String {
    "earnings".to_string()
}

fn normalize_piggy_screen_mode(raw: &str) -> String {
    match raw.trim().to_ascii_lowercase().as_str() {
        "offwork" => "offwork".to_string(),
        "payday" => "payday".to_string(),
        _ => "earnings".to_string(),
    }
}

fn default_payday_day() -> u8 {
    15
}

fn default_price_anchor_id() -> String {
    "americano".to_string()
}

fn normalize_price_anchor_id(raw: &str) -> String {
    match raw.trim().to_ascii_lowercase().as_str() {
        "milktea" => "milktea".to_string(),
        "kfc" => "kfc".to_string(),
        "blindbox" => "blindbox".to_string(),
        "custom" => "custom".to_string(),
        _ => "americano".to_string(),
    }
}

fn default_custom_anchor_name() -> String {
    "拿铁".to_string()
}

fn default_custom_anchor_price_yuan() -> u32 {
    35
}

fn default_wellness_interval_minutes() -> u16 {
    45
}

fn default_wellness_break_minutes() -> u16 {
    5
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MoyuSettings {
    #[serde(default)]
    pub annual_salary_cents: u64,
    #[serde(default = "default_salary_basis")]
    pub salary_basis: String,
    #[serde(default = "default_monthly_paid_days_hundredths")]
    pub monthly_paid_days_hundredths: u32,
    #[serde(default = "default_daily_standard_seconds")]
    pub daily_standard_seconds: u32,
    #[serde(default = "default_work_start_minute")]
    pub work_start_minute: u16,
    #[serde(default = "default_work_end_minute")]
    pub work_end_minute: u16,
    #[serde(default = "default_true")]
    pub lunch_enabled: bool,
    #[serde(default = "default_lunch_start_minute")]
    pub lunch_start_minute: u16,
    #[serde(default = "default_lunch_end_minute")]
    pub lunch_end_minute: u16,
    #[serde(default)]
    pub auto_idle_enabled: bool,
    #[serde(default = "default_auto_idle_minutes")]
    pub auto_idle_minutes: u16,
    #[serde(default = "default_toggle_hotkey")]
    pub toggle_hotkey: String,
    #[serde(default = "default_boss_hotkey")]
    pub boss_hotkey: String,
    #[serde(default = "default_milestone_yuan")]
    pub milestone_yuan: u32,
    #[serde(default = "default_true")]
    pub prop_sleep_mask: bool,
    #[serde(default = "default_true")]
    pub prop_coffee_cup: bool,
    #[serde(default = "default_true")]
    pub prop_todo_stand: bool,
    #[serde(default = "default_true")]
    pub prop_collar_tag_sync: bool,
    #[serde(default = "default_true")]
    pub tray_fish_icon_enabled: bool,
    #[serde(default = "default_true")]
    pub sfx_enabled: bool,
    #[serde(default = "default_true")]
    pub sfx_milestone_enabled: bool,
    #[serde(default = "default_true")]
    pub hud_visible: bool,
    #[serde(default = "default_prop_style")]
    pub coffee_cup_style: String,
    #[serde(default = "default_prop_style")]
    pub piggy_bank_style: String,
    #[serde(default = "default_prop_style")]
    pub sleep_mask_style: String,
    #[serde(default = "default_prop_style")]
    pub todo_stand_style: String,
    #[serde(default = "default_piggy_screen_mode")]
    pub piggy_screen_mode: String,
    #[serde(default = "default_payday_day")]
    pub payday_day: u8,
    #[serde(default = "default_true")]
    pub off_work_celebration_enabled: bool,
    #[serde(default = "default_price_anchor_id")]
    pub price_anchor_id: String,
    #[serde(default = "default_custom_anchor_name")]
    pub custom_anchor_name: String,
    #[serde(default = "default_custom_anchor_price_yuan")]
    pub custom_anchor_price_yuan: u32,
    #[serde(default = "default_true")]
    pub wellness_enabled: bool,
    #[serde(default = "default_wellness_interval_minutes")]
    pub wellness_interval_minutes: u16,
    #[serde(default = "default_wellness_break_minutes")]
    pub wellness_break_minutes: u16,
}

impl Default for MoyuSettings {
    fn default() -> Self {
        Self {
            annual_salary_cents: 0,
            salary_basis: default_salary_basis(),
            monthly_paid_days_hundredths: default_monthly_paid_days_hundredths(),
            daily_standard_seconds: default_daily_standard_seconds(),
            work_start_minute: default_work_start_minute(),
            work_end_minute: default_work_end_minute(),
            lunch_enabled: true,
            lunch_start_minute: default_lunch_start_minute(),
            lunch_end_minute: default_lunch_end_minute(),
            auto_idle_enabled: false,
            auto_idle_minutes: default_auto_idle_minutes(),
            toggle_hotkey: default_toggle_hotkey(),
            boss_hotkey: default_boss_hotkey(),
            milestone_yuan: default_milestone_yuan(),
            prop_sleep_mask: true,
            prop_coffee_cup: true,
            prop_todo_stand: true,
            prop_collar_tag_sync: true,
            tray_fish_icon_enabled: true,
            sfx_enabled: true,
            sfx_milestone_enabled: true,
            hud_visible: true,
            coffee_cup_style: default_prop_style(),
            piggy_bank_style: default_prop_style(),
            sleep_mask_style: default_prop_style(),
            todo_stand_style: default_prop_style(),
            piggy_screen_mode: default_piggy_screen_mode(),
            payday_day: default_payday_day(),
            off_work_celebration_enabled: true,
            price_anchor_id: default_price_anchor_id(),
            custom_anchor_name: default_custom_anchor_name(),
            custom_anchor_price_yuan: default_custom_anchor_price_yuan(),
            wellness_enabled: true,
            wellness_interval_minutes: default_wellness_interval_minutes(),
            wellness_break_minutes: default_wellness_break_minutes(),
        }
    }
}

impl MoyuSettings {
    pub fn normalized(mut self) -> Self {
        self.annual_salary_cents = self.annual_salary_cents.min(MAX_ANNUAL_SALARY_CENTS);
        self.salary_basis = if self.salary_basis.trim().eq_ignore_ascii_case("post_tax") {
            "post_tax".to_string()
        } else {
            "pre_tax".to_string()
        };
        self.monthly_paid_days_hundredths = self.monthly_paid_days_hundredths.clamp(100, 3100);
        self.daily_standard_seconds = self.daily_standard_seconds.clamp(1800, 86_400);
        self.work_start_minute = self.work_start_minute.min(1439);
        self.work_end_minute = self.work_end_minute.clamp(1, 1440);
        self.lunch_start_minute = self.lunch_start_minute.min(1439);
        self.lunch_end_minute = self.lunch_end_minute.clamp(1, 1440);
        self.auto_idle_minutes = self.auto_idle_minutes.clamp(1, 60);
        self.toggle_hotkey = normalize_pause_hotkey(&self.toggle_hotkey);
        self.boss_hotkey = normalize_pause_hotkey(&self.boss_hotkey);
        self.milestone_yuan = self.milestone_yuan.clamp(1, 1000);
        self.coffee_cup_style = normalize_coffee_cup_style(&self.coffee_cup_style);
        self.piggy_bank_style = normalize_piggy_bank_style(&self.piggy_bank_style);
        self.sleep_mask_style = normalize_sleep_mask_style(&self.sleep_mask_style);
        self.todo_stand_style = normalize_todo_stand_style(&self.todo_stand_style);
        self.piggy_screen_mode = normalize_piggy_screen_mode(&self.piggy_screen_mode);
        self.payday_day = self.payday_day.clamp(1, 31);
        self.price_anchor_id = normalize_price_anchor_id(&self.price_anchor_id);
        let trimmed_anchor: String = self.custom_anchor_name.trim().chars().take(16).collect();
        self.custom_anchor_name = if trimmed_anchor.is_empty() {
            default_custom_anchor_name()
        } else {
            trimmed_anchor
        };
        self.custom_anchor_price_yuan = self.custom_anchor_price_yuan.clamp(1, 100_000);
        self.wellness_interval_minutes = self.wellness_interval_minutes.clamp(15, 120);
        self.wellness_break_minutes = self.wellness_break_minutes.clamp(1, 15);
        self
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MoyuRateSnapshot {
    pub annual_salary_cents: u64,
    pub monthly_paid_days_hundredths: u32,
    pub daily_standard_seconds: u32,
}

impl From<&MoyuSettings> for MoyuRateSnapshot {
    fn from(s: &MoyuSettings) -> Self {
        Self {
            annual_salary_cents: s.annual_salary_cents,
            monthly_paid_days_hundredths: s.monthly_paid_days_hundredths.clamp(100, 3100),
            daily_standard_seconds: s.daily_standard_seconds.clamp(1800, 86_400),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MoyuDayRecord {
    pub date: String,
    pub rate: MoyuRateSnapshot,
    #[serde(default)]
    pub work_seconds: u32,
    #[serde(default)]
    pub fish_seconds: u32,
    #[serde(default)]
    pub day_complete_emitted: bool,
}

impl MoyuDayRecord {
    pub fn new(date: impl Into<String>, settings: &MoyuSettings) -> Self {
        Self {
            date: date.into(),
            rate: MoyuRateSnapshot::from(settings),
            work_seconds: 0,
            fish_seconds: 0,
            day_complete_emitted: false,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum MoyuMode {
    #[serde(rename = "working")]
    Working,
    #[serde(rename = "fishing_manual")]
    FishingManual,
    #[serde(rename = "fishing_auto")]
    FishingAutoIdle,
}

impl MoyuMode {
    pub fn is_fishing(self) -> bool {
        !matches!(self, Self::Working)
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MoyuSnapshot {
    pub settings: MoyuSettings,
    pub mode: MoyuMode,
    pub is_fishing: bool,
    pub boss_concealed: bool,
    pub date: String,
    pub in_paid_window: bool,
    pub work_seconds: u32,
    pub fish_seconds: u32,
    pub accrued_seconds: u32,
    pub daily_standard_seconds: u32,
    pub unlogged_seconds: u32,
    pub scheduled_paid_seconds_total: u32,
    pub schedule_mismatch_seconds: i64,
    pub daily_salary_cents: u64,
    pub earned_total_cents: u64,
    pub work_earned_cents: u64,
    pub fish_earned_cents: u64,
    pub per_second_micro_yuan: u64,
    pub fish_ratio_pct: f64,
    pub progress_work_pct: f64,
    pub progress_fish_pct: f64,
    pub rank_id: String,
    pub rank_title: String,
    pub toggle_hotkey_status: String,
    pub boss_hotkey_status: String,
    pub rate_pending_next_day: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MoyuDailyReport {
    pub date: String,
    pub daily_salary_cents: u64,
    pub earned_total_cents: u64,
    pub work_earned_cents: u64,
    pub fish_earned_cents: u64,
    pub work_seconds: u32,
    pub fish_seconds: u32,
    pub unlogged_seconds: u32,
    pub daily_standard_seconds: u32,
    pub fish_ratio_pct: f64,
    pub rank_id: String,
    pub rank_title: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct ComputedAmounts {
    daily_salary_cents: u64,
    earned_total_cents: u64,
    work_earned_cents: u64,
    fish_earned_cents: u64,
    per_second_micro_yuan: u64,
}

fn compute_amounts(day: &MoyuDayRecord) -> ComputedAmounts {
    let annual = u128::from(day.rate.annual_salary_cents);
    let denom_day = 12u128 * u128::from(day.rate.monthly_paid_days_hundredths.max(1));
    let std_secs = u128::from(day.rate.daily_standard_seconds.max(1));
    let denom_sec = denom_day * std_secs;

    let accrued = u128::from(
        day.work_seconds
            .saturating_add(day.fish_seconds)
            .min(day.rate.daily_standard_seconds),
    );
    let fish = u128::from(day.fish_seconds.min(day.rate.daily_standard_seconds));

    let daily_salary_cents = ((annual * 100 + denom_day / 2) / denom_day) as u64;
    let earned_total_cents = ((annual * 100 * accrued + denom_sec / 2) / denom_sec) as u64;
    let fish_earned_cents = ((annual * 100 * fish + denom_sec / 2) / denom_sec) as u64;
    let work_earned_cents = earned_total_cents.saturating_sub(fish_earned_cents);
    let per_second_micro_yuan = ((annual * 1_000_000 + denom_sec / 2) / denom_sec) as u64;

    ComputedAmounts {
        daily_salary_cents,
        earned_total_cents,
        work_earned_cents,
        fish_earned_cents,
        per_second_micro_yuan,
    }
}

pub fn classify_rank(work_seconds: u32, fish_seconds: u32) -> (&'static str, &'static str, f64) {
    let accrued = work_seconds.saturating_add(fish_seconds);
    if fish_seconds == 0 || accrued == 0 {
        return ("roll_king", "纯正卷王", 0.0);
    }
    let ratio_pct = (f64::from(fish_seconds) / f64::from(accrued)) * 100.0;
    if ratio_pct < 20.0 {
        ("punctual", "精准卡点人", ratio_pct)
    } else if ratio_pct < 50.0 {
        ("wellness", "带薪养生家", ratio_pct)
    } else {
        ("master", "深海摸鱼大师", ratio_pct)
    }
}

pub fn paid_segments(settings: &MoyuSettings) -> Vec<(u32, u32)> {
    let start = u32::from(settings.work_start_minute) * 60;
    let end = u32::from(settings.work_end_minute) * 60;
    if end <= start {
        return Vec::new();
    }
    if !settings.lunch_enabled || settings.lunch_end_minute <= settings.lunch_start_minute {
        return vec![(start, end)];
    }
    let lunch_start = u32::from(settings.lunch_start_minute) * 60;
    let lunch_end = u32::from(settings.lunch_end_minute) * 60;
    if lunch_end <= start || lunch_start >= end {
        return vec![(start, end)];
    }
    let mut out = Vec::with_capacity(2);
    if lunch_start > start {
        out.push((start, lunch_start.min(end)));
    }
    if lunch_end < end {
        out.push((lunch_end.max(start), end));
    }
    out
}

pub fn is_in_paid_window(sec_of_day: u32, settings: &MoyuSettings) -> bool {
    paid_segments(settings)
        .into_iter()
        .any(|(s, e)| sec_of_day >= s && sec_of_day < e)
}

pub fn scheduled_paid_seconds_total(settings: &MoyuSettings) -> u32 {
    paid_segments(settings)
        .into_iter()
        .fold(0u32, |acc, (s, e)| acc.saturating_add(e.saturating_sub(s)))
}

pub fn elapsed_paid_window_seconds(sec_of_day: u32, settings: &MoyuSettings) -> u32 {
    paid_segments(settings).into_iter().fold(0u32, |acc, (s, e)| {
        if sec_of_day <= s {
            acc
        } else {
            acc.saturating_add(sec_of_day.min(e).saturating_sub(s))
        }
    })
}

fn milestone_bucket_for_day(day: &MoyuDayRecord, settings: &MoyuSettings) -> u64 {
    let amounts = compute_amounts(day);
    let step_cents = u64::from(settings.milestone_yuan.max(1)).saturating_mul(100);
    amounts.fish_earned_cents / step_cents
}

#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct TickOutcome {
    pub changed: bool,
    pub milestone_yuan_reached: Option<u32>,
    pub day_completed: bool,
    pub old_day_flushed: Option<MoyuDayRecord>,
}

#[derive(Debug, Clone)]
pub struct MoyuEngine {
    pub settings: MoyuSettings,
    pub day: MoyuDayRecord,
    pub mode: MoyuMode,
    pub boss_concealed: bool,
    pub pending_ms: u64,
    pub rate_pending_next_day: bool,
    pub last_milestone_bucket: u64,
}

impl MoyuEngine {
    pub fn new(settings: MoyuSettings, day: MoyuDayRecord) -> Self {
        let settings = settings.normalized();
        let last_milestone_bucket = milestone_bucket_for_day(&day, &settings);
        Self {
            settings,
            day,
            mode: MoyuMode::Working,
            boss_concealed: false,
            pending_ms: 0,
            rate_pending_next_day: false,
            last_milestone_bucket,
        }
    }

    pub fn tick_runtime(
        &mut self,
        now_date: &str,
        sec_of_day: u32,
        dt_ms: u64,
        idle_secs: u64,
    ) -> TickOutcome {
        let mut outcome = TickOutcome::default();

        if self.day.date != now_date {
            outcome.old_day_flushed = Some(self.day.clone());
            self.day = MoyuDayRecord::new(now_date, &self.settings);
            self.mode = MoyuMode::Working;
            self.pending_ms = 0;
            self.rate_pending_next_day = false;
            self.last_milestone_bucket = 0;
            outcome.changed = true;
        }

        // Non-backfilling guard: OS sleep / suspend gaps (>3s) never credit time.
        if dt_ms > MAX_TICK_GAP_MS {
            self.pending_ms = 0;
            return outcome;
        }

        let in_paid = is_in_paid_window(sec_of_day, &self.settings);

        if self.settings.auto_idle_enabled
            && self.mode == MoyuMode::Working
            && !self.boss_concealed
            && in_paid
            && idle_secs >= u64::from(self.settings.auto_idle_minutes).saturating_mul(60)
        {
            self.mode = MoyuMode::FishingAutoIdle;
            outcome.changed = true;
        }

        let std_secs = self.day.rate.daily_standard_seconds;
        let accrued = self.day.work_seconds.saturating_add(self.day.fish_seconds);
        if in_paid && accrued < std_secs {
            self.pending_ms = self.pending_ms.saturating_add(dt_ms);
            while self.pending_ms >= 1000
                && self.day.work_seconds.saturating_add(self.day.fish_seconds) < std_secs
            {
                self.pending_ms -= 1000;
                if self.mode.is_fishing() {
                    self.day.fish_seconds = self.day.fish_seconds.saturating_add(1);
                } else {
                    self.day.work_seconds = self.day.work_seconds.saturating_add(1);
                }
                outcome.changed = true;
            }
        } else {
            self.pending_ms = 0;
        }

        let bucket = milestone_bucket_for_day(&self.day, &self.settings);
        if bucket > self.last_milestone_bucket {
            if self.mode.is_fishing() && !self.boss_concealed {
                let reached = bucket.saturating_mul(u64::from(self.settings.milestone_yuan.max(1)));
                outcome.milestone_yuan_reached = Some(reached.min(u64::from(u32::MAX)) as u32);
            }
            self.last_milestone_bucket = bucket;
        }

        if self.day.work_seconds.saturating_add(self.day.fish_seconds) >= std_secs
            && !self.day.day_complete_emitted
        {
            self.day.day_complete_emitted = true;
            outcome.day_completed = true;
            outcome.changed = true;
        }

        outcome
    }

    pub fn update_settings(&mut self, patch: MoyuSettings, apply_today: bool) {
        self.settings = patch.normalized();
        let accrued = self.day.work_seconds.saturating_add(self.day.fish_seconds);
        if accrued == 0 || self.day.rate.annual_salary_cents == 0 || apply_today {
            self.day.rate = MoyuRateSnapshot::from(&self.settings);
            self.rate_pending_next_day = false;
            self.last_milestone_bucket = milestone_bucket_for_day(&self.day, &self.settings);
        } else {
            self.rate_pending_next_day = true;
        }
    }

    pub fn toggle_mode(&mut self) {
        if self.mode.is_fishing() {
            self.mode = MoyuMode::Working;
        } else {
            self.mode = MoyuMode::FishingManual;
            self.boss_concealed = false;
        }
    }

    pub fn set_mode(&mut self, fishing: bool) {
        if fishing {
            self.mode = MoyuMode::FishingManual;
            self.boss_concealed = false;
        } else {
            self.mode = MoyuMode::Working;
        }
    }

    pub fn trigger_boss_key(&mut self) -> bool {
        if !self.boss_concealed || self.mode.is_fishing() {
            self.mode = MoyuMode::Working;
            self.boss_concealed = true;
        } else {
            self.boss_concealed = false;
        }
        self.boss_concealed
    }

    pub fn on_user_activity(&mut self) -> bool {
        if self.mode == MoyuMode::FishingAutoIdle {
            self.mode = MoyuMode::Working;
            return true;
        }
        false
    }

    pub fn reset_today(&mut self, now_date: &str) {
        self.day = MoyuDayRecord::new(now_date, &self.settings);
        self.mode = MoyuMode::Working;
        self.pending_ms = 0;
        self.rate_pending_next_day = false;
        self.last_milestone_bucket = 0;
    }

    pub fn snapshot(
        &self,
        sec_of_day: u32,
        toggle_hotkey_status: &str,
        boss_hotkey_status: &str,
    ) -> MoyuSnapshot {
        let amounts = compute_amounts(&self.day);
        let std_secs = self.day.rate.daily_standard_seconds.max(1);
        let accrued = self
            .day
            .work_seconds
            .saturating_add(self.day.fish_seconds)
            .min(std_secs);
        let scheduled_total = scheduled_paid_seconds_total(&self.settings);
        let elapsed_scheduled = elapsed_paid_window_seconds(sec_of_day, &self.settings).min(std_secs);
        let unlogged_seconds = elapsed_scheduled.saturating_sub(accrued);
        let schedule_mismatch_seconds = i64::from(scheduled_total) - i64::from(std_secs);
        let (rank_id, rank_title, fish_ratio_pct) =
            classify_rank(self.day.work_seconds, self.day.fish_seconds);

        let progress_work_pct = (f64::from(self.day.work_seconds.min(std_secs)) / f64::from(std_secs)) * 100.0;
        let progress_fish_pct = (f64::from(self.day.fish_seconds.min(std_secs)) / f64::from(std_secs)) * 100.0;

        MoyuSnapshot {
            settings: self.settings.clone(),
            mode: self.mode,
            is_fishing: self.mode.is_fishing(),
            boss_concealed: self.boss_concealed,
            date: self.day.date.clone(),
            in_paid_window: is_in_paid_window(sec_of_day, &self.settings),
            work_seconds: self.day.work_seconds,
            fish_seconds: self.day.fish_seconds,
            accrued_seconds: accrued,
            daily_standard_seconds: std_secs,
            unlogged_seconds,
            scheduled_paid_seconds_total: scheduled_total,
            schedule_mismatch_seconds,
            daily_salary_cents: amounts.daily_salary_cents,
            earned_total_cents: amounts.earned_total_cents,
            work_earned_cents: amounts.work_earned_cents,
            fish_earned_cents: amounts.fish_earned_cents,
            per_second_micro_yuan: amounts.per_second_micro_yuan,
            fish_ratio_pct,
            progress_work_pct,
            progress_fish_pct,
            rank_id: rank_id.to_string(),
            rank_title: rank_title.to_string(),
            toggle_hotkey_status: toggle_hotkey_status.to_string(),
            boss_hotkey_status: boss_hotkey_status.to_string(),
            rate_pending_next_day: self.rate_pending_next_day,
        }
    }

    pub fn build_report_for_record(record: &MoyuDayRecord, is_today: bool, sec_of_day: u32, settings: &MoyuSettings) -> MoyuDailyReport {
        let amounts = compute_amounts(record);
        let std_secs = record.rate.daily_standard_seconds.max(1);
        let accrued = record.work_seconds.saturating_add(record.fish_seconds).min(std_secs);
        let unlogged_seconds = if is_today {
            let work_end_sec = u32::from(settings.work_end_minute) * 60;
            if sec_of_day >= work_end_sec {
                std_secs.saturating_sub(accrued)
            } else {
                elapsed_paid_window_seconds(sec_of_day, settings)
                    .min(std_secs)
                    .saturating_sub(accrued)
            }
        } else {
            std_secs.saturating_sub(accrued)
        };
        let (rank_id, rank_title, fish_ratio_pct) =
            classify_rank(record.work_seconds, record.fish_seconds);
        MoyuDailyReport {
            date: record.date.clone(),
            daily_salary_cents: amounts.daily_salary_cents,
            earned_total_cents: amounts.earned_total_cents,
            work_earned_cents: amounts.work_earned_cents,
            fish_earned_cents: amounts.fish_earned_cents,
            work_seconds: record.work_seconds,
            fish_seconds: record.fish_seconds,
            unlogged_seconds,
            daily_standard_seconds: std_secs,
            fish_ratio_pct,
            rank_id: rank_id.to_string(),
            rank_title: rank_title.to_string(),
        }
    }
}

fn moyu_dir() -> PathBuf {
    app_data_dir().join("moyu")
}

fn settings_path() -> PathBuf {
    moyu_dir().join("settings.json")
}

fn days_dir() -> PathBuf {
    moyu_dir().join("days")
}

fn is_valid_date_str(date: &str) -> bool {
    date.len() == 10
        && date.bytes().enumerate().all(|(idx, b)| {
            if idx == 4 || idx == 7 {
                b == b'-'
            } else {
                b.is_ascii_digit()
            }
        })
        && NaiveDate::parse_from_str(date, "%Y-%m-%d").is_ok()
}

/// Validates PNG receipt export tags:
/// - Daily: `YYYY-MM-DD`
/// - Weekly: `week-YYYY-MM-DD`
/// - Monthly: `month-YYYY-MM`
fn is_valid_report_export_tag(tag: &str) -> bool {
    if is_valid_date_str(tag) {
        return true;
    }
    if let Some(week_start) = tag.strip_prefix("week-") {
        return is_valid_date_str(week_start);
    }
    if let Some(month_key) = tag.strip_prefix("month-") {
        return month_key.len() == 7 && is_valid_date_str(&format!("{month_key}-01"));
    }
    false
}

fn day_path(date: &str) -> Option<PathBuf> {
    if !is_valid_date_str(date) {
        return None;
    }
    Some(days_dir().join(format!("{date}.json")))
}

fn write_bytes_atomic(
    path: &Path,
    bytes: &[u8],
    tmp_tag: &str,
    restrict_perms: bool,
) -> std::io::Result<()> {
    static NEXT_WRITE: AtomicUsize = AtomicUsize::new(0);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let write_id = NEXT_WRITE.fetch_add(1, Ordering::Relaxed);
    let tmp_path = path.with_extension(format!("{tmp_tag}.{}.{write_id}.tmp", std::process::id()));

    fs::write(&tmp_path, bytes)?;

    #[cfg(unix)]
    if restrict_perms {
        use std::os::unix::fs::PermissionsExt;
        let perms = fs::Permissions::from_mode(0o600);
        if let Err(err) = fs::set_permissions(&tmp_path, perms) {
            let _ = fs::remove_file(&tmp_path);
            return Err(err);
        }
    }
    #[cfg(not(unix))]
    let _ = restrict_perms;

    #[cfg(windows)]
    let rename_res = {
        let mut res = fs::rename(&tmp_path, path);
        if res.is_err() && path.exists() {
            let _ = fs::remove_file(path);
            res = fs::rename(&tmp_path, path);
        }
        if res.is_err() {
            res = fs::copy(&tmp_path, path).and_then(|_| fs::remove_file(&tmp_path));
        }
        res
    };

    #[cfg(not(windows))]
    let rename_res = fs::rename(&tmp_path, path);

    if rename_res.is_err() {
        let _ = fs::remove_file(&tmp_path);
    }
    rename_res
}

fn write_json_atomic<T: Serialize>(path: &Path, value: &T) -> std::io::Result<()> {
    let json = serde_json::to_string_pretty(value).map_err(std::io::Error::other)?;
    write_bytes_atomic(path, json.as_bytes(), "json", true)
}

fn decode_base64(input: &str) -> Result<Vec<u8>, String> {
    let trimmed = input
        .trim()
        .strip_prefix("data:image/png;base64,")
        .unwrap_or_else(|| input.trim());

    let mut clean: Vec<u8> = Vec::with_capacity(trimmed.len());
    for b in trimmed.bytes() {
        if b.is_ascii_whitespace() {
            continue;
        }
        clean.push(b);
    }
    if clean.is_empty() || clean.len() % 4 != 0 {
        return Err("Invalid base64 payload length".to_string());
    }
    if clean.len() > 16 * 1024 * 1024 {
        return Err("Base64 PNG payload exceeds size limit".to_string());
    }

    let val = |b: u8| -> Result<u8, String> {
        match b {
            b'A'..=b'Z' => Ok(b - b'A'),
            b'a'..=b'z' => Ok(b - b'a' + 26),
            b'0'..=b'9' => Ok(b - b'0' + 52),
            b'+' => Ok(62),
            b'/' => Ok(63),
            _ => Err("Invalid base64 character".to_string()),
        }
    };

    let mut out = Vec::with_capacity((clean.len() / 4) * 3);
    let chunks = clean.chunks_exact(4);
    let total_chunks = chunks.len();
    for (idx, ch) in chunks.enumerate() {
        let is_last = idx + 1 == total_chunks;
        let pad = if ch[3] == b'=' {
            if ch[2] == b'=' {
                2
            } else {
                1
            }
        } else {
            0
        };
        if pad > 0 && !is_last {
            return Err("Unexpected base64 padding".to_string());
        }
        let a = val(ch[0])?;
        let b = val(ch[1])?;
        let c = if pad == 2 { 0 } else { val(ch[2])? };
        let d = if pad >= 1 { 0 } else { val(ch[3])? };

        out.push((a << 2) | (b >> 4));
        if pad < 2 {
            out.push((b << 4) | (c >> 2));
        }
        if pad == 0 {
            out.push((c << 6) | d);
        }
    }
    Ok(out)
}

fn resolve_export_dir() -> PathBuf {
    #[cfg(windows)]
    let home_env = std::env::var_os("USERPROFILE");
    #[cfg(not(windows))]
    let home_env = std::env::var_os("HOME");

    if let Some(home) = home_env {
        let dl = PathBuf::from(home).join("Downloads");
        if dl.is_dir() {
            return dl;
        }
    }
    moyu_dir().join("exports")
}

fn load_settings_disk() -> MoyuSettings {
    let path = settings_path();
    if let Ok(raw) = fs::read_to_string(path) {
        if let Ok(parsed) = serde_json::from_str::<MoyuSettings>(&raw) {
            return parsed.normalized();
        }
    }
    MoyuSettings::default()
}

fn load_day_disk(date: &str, settings: &MoyuSettings) -> MoyuDayRecord {
    if let Some(path) = day_path(date) {
        if let Ok(raw) = fs::read_to_string(path) {
            if let Ok(mut parsed) = serde_json::from_str::<MoyuDayRecord>(&raw) {
                parsed.date = date.to_string();
                parsed.rate.annual_salary_cents =
                    parsed.rate.annual_salary_cents.min(MAX_ANNUAL_SALARY_CENTS);
                parsed.rate.monthly_paid_days_hundredths =
                    parsed.rate.monthly_paid_days_hundredths.clamp(100, 3100);
                parsed.rate.daily_standard_seconds =
                    parsed.rate.daily_standard_seconds.clamp(1800, 86_400);
                let std_secs = parsed.rate.daily_standard_seconds;
                parsed.fish_seconds = parsed.fish_seconds.min(std_secs);
                parsed.work_seconds = parsed
                    .work_seconds
                    .min(std_secs.saturating_sub(parsed.fish_seconds));
                return parsed;
            }
        }
    }
    MoyuDayRecord::new(date, settings)
}

fn save_day_disk(day: &MoyuDayRecord) {
    if let Some(path) = day_path(&day.date) {
        let _ = write_json_atomic(&path, day);
    }
}

fn local_date_and_sec() -> (String, u32) {
    let now = Local::now();
    (now.format("%Y-%m-%d").to_string(), now.num_seconds_from_midnight())
}

static EPOCH: OnceLock<Instant> = OnceLock::new();
static LAST_ACTIVITY_MS: AtomicU64 = AtomicU64::new(0);
static LAST_MOUSE_PULSE_MS: AtomicU64 = AtomicU64::new(0);
static TICKER_STARTED: AtomicBool = AtomicBool::new(false);
static ENGINE: OnceLock<Mutex<MoyuEngine>> = OnceLock::new();

fn monotonic_ms() -> u64 {
    let base = EPOCH.get_or_init(Instant::now);
    (base.elapsed().as_millis() as u64).saturating_add(1)
}

fn engine() -> &'static Mutex<MoyuEngine> {
    ENGINE.get_or_init(|| {
        let (today, _) = local_date_and_sec();
        let settings = load_settings_disk();
        let day = load_day_disk(&today, &settings);
        let _ = LAST_ACTIVITY_MS.compare_exchange(
            0,
            monotonic_ms(),
            Ordering::Relaxed,
            Ordering::Relaxed,
        );
        Mutex::new(MoyuEngine::new(settings, day))
    })
}

fn sync_tray_from_snap(app: &AppHandle, snap: &MoyuSnapshot) {
    let show_fish =
        snap.settings.tray_fish_icon_enabled && snap.is_fishing && !snap.boss_concealed;
    crate::tray::sync_moyu_tray_icon(app, show_fish);
}

fn emit_state_snapshot(app: &AppHandle, snap: &MoyuSnapshot) {
    sync_tray_from_snap(app, snap);
    let _ = app.emit("kuro-moyu-state", snap);
}

fn current_snapshot_from_engine(guard: &MoyuEngine) -> MoyuSnapshot {
    let (_, sec_of_day) = local_date_and_sec();
    guard.snapshot(
        sec_of_day,
        crate::input_hook::moyu_toggle_hotkey_status(),
        crate::input_hook::moyu_boss_hotkey_status(),
    )
}

pub fn init_and_start(app: &AppHandle) {
    let snap = {
        let guard = engine().lock().unwrap();
        crate::input_hook::set_moyu_hotkeys(
            &guard.settings.toggle_hotkey,
            &guard.settings.boss_hotkey,
        );
        current_snapshot_from_engine(&guard)
    };
    sync_tray_from_snap(app, &snap);
    start_moyu_ticker(app);
}

fn start_moyu_ticker(app: &AppHandle) {
    if TICKER_STARTED.swap(true, Ordering::SeqCst) {
        return;
    }
    let handle = app.clone();
    std::thread::spawn(move || {
        let mut last_tick = Instant::now();
        let mut last_flush = Instant::now();
        let mut last_emit = Instant::now() - Duration::from_secs(2);
        let mut prev_mode = MoyuMode::Working;
        let mut prev_boss = false;
        let mut prev_in_paid = false;

        loop {
            std::thread::sleep(Duration::from_millis(500));
            let now_inst = Instant::now();
            let dt_ms = now_inst.duration_since(last_tick).as_millis() as u64;
            last_tick = now_inst;

            let (now_date, sec_of_day) = local_date_and_sec();
            let now_mono = monotonic_ms();
            let last_act = LAST_ACTIVITY_MS.load(Ordering::Relaxed);
            let idle_secs = if last_act == 0 {
                0
            } else {
                now_mono.saturating_sub(last_act) / 1000
            };

            let (outcome, snap, flush_day_snapshot) = {
                let mut guard = engine().lock().unwrap();
                let outcome = guard.tick_runtime(&now_date, sec_of_day, dt_ms, idle_secs);
                let snap = guard.snapshot(
                    sec_of_day,
                    crate::input_hook::moyu_toggle_hotkey_status(),
                    crate::input_hook::moyu_boss_hotkey_status(),
                );
                let need_periodic_flush =
                    last_flush.elapsed() >= Duration::from_secs(DISK_FLUSH_INTERVAL_SECS)
                        && snap.in_paid_window;
                let exited_paid_window = prev_in_paid && !snap.in_paid_window;
                let flush_day =
                    if outcome.day_completed || need_periodic_flush || exited_paid_window {
                        Some(guard.day.clone())
                    } else {
                        None
                    };
                (outcome, snap, flush_day)
            };

            if let Some(old_day) = outcome.old_day_flushed {
                save_day_disk(&old_day);
                last_flush = Instant::now();
            }
            if let Some(day_to_save) = flush_day_snapshot {
                save_day_disk(&day_to_save);
                last_flush = Instant::now();
            }

            let state_transition = snap.mode != prev_mode
                || snap.boss_concealed != prev_boss
                || snap.in_paid_window != prev_in_paid;
            prev_mode = snap.mode;
            prev_boss = snap.boss_concealed;
            prev_in_paid = snap.in_paid_window;

            if outcome.changed
                || state_transition
                || (snap.in_paid_window && last_emit.elapsed() >= Duration::from_secs(1))
            {
                emit_state_snapshot(&handle, &snap);
                last_emit = Instant::now();
            }

            if let Some(yuan) = outcome.milestone_yuan_reached {
                let _ = handle.emit(
                    "kuro-moyu-milestone",
                    serde_json::json!({
                        "yuan": yuan,
                        "fishEarnedCents": snap.fish_earned_cents,
                        "fishSeconds": snap.fish_seconds,
                    }),
                );
            }

            if outcome.day_completed {
                let report = {
                    let guard = engine().lock().unwrap();
                    MoyuEngine::build_report_for_record(
                        &guard.day,
                        true,
                        sec_of_day,
                        &guard.settings,
                    )
                };
                let _ = handle.emit("kuro-moyu-day-complete", report);
            }
        }
    });
}

pub fn flush_on_exit() {
    if let Some(lock) = ENGINE.get() {
        if let Ok(guard) = lock.lock() {
            save_day_disk(&guard.day);
        }
    }
}

pub fn record_user_activity(app: &AppHandle, is_mouse_move: bool) {
    let now_ms = monotonic_ms();
    if is_mouse_move {
        let prev = LAST_MOUSE_PULSE_MS.load(Ordering::Relaxed);
        if now_ms.saturating_sub(prev) < 250 {
            return;
        }
        LAST_MOUSE_PULSE_MS.store(now_ms, Ordering::Relaxed);
    }
    LAST_ACTIVITY_MS.store(now_ms, Ordering::Relaxed);

    let resumed_snap = {
        let mut guard = engine().lock().unwrap();
        if guard.on_user_activity() {
            save_day_disk(&guard.day);
            Some(current_snapshot_from_engine(&guard))
        } else {
            None
        }
    };
    if let Some(snap) = resumed_snap {
        emit_state_snapshot(app, &snap);
    }
}

pub fn toggle_mode(app: &AppHandle, _source: &str) -> MoyuSnapshot {
    LAST_ACTIVITY_MS.store(monotonic_ms(), Ordering::Relaxed);
    let snap = {
        let mut guard = engine().lock().unwrap();
        guard.toggle_mode();
        save_day_disk(&guard.day);
        current_snapshot_from_engine(&guard)
    };
    emit_state_snapshot(app, &snap);
    snap
}

pub fn set_mode(app: &AppHandle, fishing: bool, _source: &str) -> MoyuSnapshot {
    LAST_ACTIVITY_MS.store(monotonic_ms(), Ordering::Relaxed);
    let snap = {
        let mut guard = engine().lock().unwrap();
        guard.set_mode(fishing);
        save_day_disk(&guard.day);
        current_snapshot_from_engine(&guard)
    };
    emit_state_snapshot(app, &snap);
    snap
}

pub fn trigger_boss_key(app: &AppHandle) -> MoyuSnapshot {
    LAST_ACTIVITY_MS.store(monotonic_ms(), Ordering::Relaxed);
    let (concealed, snap) = {
        let mut guard = engine().lock().unwrap();
        let concealed = guard.trigger_boss_key();
        save_day_disk(&guard.day);
        (concealed, current_snapshot_from_engine(&guard))
    };
    emit_state_snapshot(app, &snap);
    let _ = app.emit("kuro-moyu-boss", serde_json::json!({ "concealed": concealed }));
    snap
}

pub fn set_boss_concealed(app: &AppHandle, concealed: bool) -> MoyuSnapshot {
    LAST_ACTIVITY_MS.store(monotonic_ms(), Ordering::Relaxed);
    let snap = {
        let mut guard = engine().lock().unwrap();
        if concealed {
            guard.mode = MoyuMode::Working;
        }
        guard.boss_concealed = concealed;
        save_day_disk(&guard.day);
        current_snapshot_from_engine(&guard)
    };
    emit_state_snapshot(app, &snap);
    let _ = app.emit("kuro-moyu-boss", serde_json::json!({ "concealed": concealed }));
    snap
}

#[tauri::command]
pub fn get_moyu_state() -> MoyuSnapshot {
    let guard = engine().lock().unwrap();
    current_snapshot_from_engine(&guard)
}

/// True while no salary has been configured. Nothing in the paid-slacking flow can run without
/// one, so the UI treats it as the "still blocked" state worth deep-linking to.
pub fn salary_is_unset() -> bool {
    engine()
        .lock()
        .map(|e| e.settings.annual_salary_cents == 0)
        .unwrap_or(false)
}

#[tauri::command]
pub fn update_moyu_settings(
    app: AppHandle,
    patch: MoyuSettings,
    apply_today: Option<bool>,
) -> Result<MoyuSnapshot, String> {
    let normalized = patch.normalized();
    write_json_atomic(&settings_path(), &normalized).map_err(|e| e.to_string())?;
    crate::input_hook::set_moyu_hotkeys(&normalized.toggle_hotkey, &normalized.boss_hotkey);

    let snap = {
        let mut guard = engine().lock().unwrap();
        guard.update_settings(normalized, apply_today.unwrap_or(false));
        save_day_disk(&guard.day);
        current_snapshot_from_engine(&guard)
    };
    emit_state_snapshot(&app, &snap);
    Ok(snap)
}

#[tauri::command]
pub fn toggle_moyu_mode(app: AppHandle, source: Option<String>) -> MoyuSnapshot {
    toggle_mode(&app, source.as_deref().unwrap_or("ui"))
}

#[tauri::command]
pub fn set_moyu_mode(app: AppHandle, fishing: bool, source: Option<String>) -> MoyuSnapshot {
    set_mode(&app, fishing, source.as_deref().unwrap_or("ui"))
}

#[tauri::command]
pub fn trigger_moyu_boss_key(app: AppHandle) -> MoyuSnapshot {
    trigger_boss_key(&app)
}

#[tauri::command]
pub fn set_moyu_boss_concealed(app: AppHandle, concealed: bool) -> MoyuSnapshot {
    set_boss_concealed(&app, concealed)
}

#[tauri::command]
pub fn get_moyu_daily_report(date: Option<String>) -> Result<MoyuDailyReport, String> {
    let (today, sec_of_day) = local_date_and_sec();
    let target = date.unwrap_or_else(|| today.clone());
    if !is_valid_date_str(&target) {
        return Err("Invalid date format (expected YYYY-MM-DD)".to_string());
    }

    let guard = engine().lock().unwrap();
    if target == guard.day.date {
        return Ok(MoyuEngine::build_report_for_record(
            &guard.day,
            true,
            sec_of_day,
            &guard.settings,
        ));
    }

    let path = day_path(&target).ok_or_else(|| "Invalid date".to_string())?;
    let raw = fs::read_to_string(path).map_err(|_| format!("No record for {target}"))?;
    let record: MoyuDayRecord = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
    Ok(MoyuEngine::build_report_for_record(
        &record,
        false,
        0,
        &guard.settings,
    ))
}

#[tauri::command]
pub fn list_moyu_history_dates() -> Vec<String> {
    let mut dates = BTreeSet::new();
    {
        let guard = engine().lock().unwrap();
        dates.insert(guard.day.date.clone());
    }
    if let Ok(entries) = fs::read_dir(days_dir()) {
        for entry in entries.flatten() {
            let p = entry.path();
            if p.extension().and_then(|e| e.to_str()) == Some("json") {
                if let Some(stem) = p.file_stem().and_then(|s| s.to_str()) {
                    if is_valid_date_str(stem) {
                        dates.insert(stem.to_string());
                    }
                }
            }
        }
    }
    dates.into_iter().rev().collect()
}

#[tauri::command]
pub fn reset_moyu_today(app: AppHandle) -> Result<MoyuSnapshot, String> {
    let (today, _) = local_date_and_sec();
    let snap = {
        let mut guard = engine().lock().unwrap();
        guard.reset_today(&today);
        save_day_disk(&guard.day);
        current_snapshot_from_engine(&guard)
    };
    emit_state_snapshot(&app, &snap);
    Ok(snap)
}

#[tauri::command]
pub fn get_moyu_history_reports(dates: Option<Vec<String>>) -> Vec<MoyuDailyReport> {
    let (_, sec_of_day) = local_date_and_sec();
    let requested = dates.unwrap_or_else(list_moyu_history_dates);
    let mut seen = BTreeSet::new();
    let mut out = Vec::new();
    let (live_day, live_settings) = {
        let guard = engine().lock().unwrap();
        (guard.day.clone(), guard.settings.clone())
    };
    for raw_date in requested.into_iter().take(62) {
        if !is_valid_date_str(&raw_date) || !seen.insert(raw_date.clone()) {
            continue;
        }
        if raw_date == live_day.date {
            out.push(MoyuEngine::build_report_for_record(
                &live_day,
                true,
                sec_of_day,
                &live_settings,
            ));
            continue;
        }
        if let Some(path) = day_path(&raw_date) {
            if let Ok(raw) = fs::read_to_string(path) {
                if let Ok(record) = serde_json::from_str::<MoyuDayRecord>(&raw) {
                    out.push(MoyuEngine::build_report_for_record(
                        &record,
                        false,
                        0,
                        &live_settings,
                    ));
                }
            }
        }
    }
    out
}

#[tauri::command]
pub fn open_moyu_report_from_menu(app: AppHandle, period: Option<String>) {
    let p = match period.as_deref() {
        Some("week") => "week",
        Some("month") => "month",
        _ => "day",
    };
    let _ = app.emit("kuro-moyu-open-report", serde_json::json!({ "period": p }));
}

#[tauri::command]
pub fn trigger_wellness_break_from_menu(app: AppHandle, action: Option<String>) {
    let act = match action.as_deref() {
        Some("prompt") => "prompt",
        Some("offwork_celebrate") => "offwork_celebrate",
        _ => "start_break",
    };
    let _ = app.emit("kuro-moyu-wellness-action", serde_json::json!({ "action": act }));
}

#[tauri::command]
pub fn save_moyu_report_png(date: String, png_base64: String) -> Result<String, String> {
    if !is_valid_report_export_tag(&date) {
        return Err(
            "Invalid export date tag (expected YYYY-MM-DD, week-YYYY-MM-DD, or month-YYYY-MM)"
                .to_string(),
        );
    }
    let bytes = decode_base64(&png_base64)?;
    if bytes.len() > 12 * 1024 * 1024 {
        return Err("PNG image exceeds 12 MiB limit".to_string());
    }
    const PNG_MAGIC: [u8; 8] = [0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A];
    if bytes.len() < PNG_MAGIC.len() || bytes[..8] != PNG_MAGIC {
        return Err("Payload is not a valid PNG image".to_string());
    }

    let dir = resolve_export_dir();
    let dest = dir.join(format!("MoyuBox-Moyu-{date}.png"));
    write_bytes_atomic(&dest, &bytes, "png", false).map_err(|e| e.to_string())?;
    Ok(dest.to_string_lossy().into_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_settings(annual_yuan: u64) -> MoyuSettings {
        MoyuSettings {
            annual_salary_cents: annual_yuan * 100,
            ..MoyuSettings::default()
        }
    }

    #[test]
    fn exact_fixed_point_salary_math_522k() {
        let s = test_settings(522_000);
        let mut day = MoyuDayRecord::new("2026-12-02", &s);
        // 522,000 / 12 / 21.75 = 2,000.00/day
        day.fish_seconds = 2 * 3600;
        day.work_seconds = 6 * 3600;

        let amt = compute_amounts(&day);
        assert_eq!(amt.daily_salary_cents, 200_000);
        assert_eq!(amt.fish_earned_cents, 50_000);
        assert_eq!(amt.work_earned_cents, 150_000);
        assert_eq!(amt.earned_total_cents, 200_000);
        assert_eq!(amt.work_earned_cents + amt.fish_earned_cents, amt.daily_salary_cents);
    }

    #[test]
    fn report_export_tag_accepts_day_week_month_and_rejects_traversal() {
        assert!(is_valid_report_export_tag("2026-12-13"));
        assert!(is_valid_report_export_tag("week-2026-12-07"));
        assert!(is_valid_report_export_tag("month-2026-12"));
        assert!(is_valid_report_export_tag("month-2024-02"));

        assert!(!is_valid_report_export_tag(""));
        assert!(!is_valid_report_export_tag("2026-02-30"));
        assert!(!is_valid_report_export_tag("week-2026-02-30"));
        assert!(!is_valid_report_export_tag("month-2026-13"));
        assert!(!is_valid_report_export_tag("month-2026-00"));
        assert!(!is_valid_report_export_tag("month-2026-12-01"));
        assert!(!is_valid_report_export_tag("../2026-12-13"));
        assert!(!is_valid_report_export_tag("week-../evil"));
    }

    #[test]
    fn odd_salary_rounding_preserves_sum_invariant_and_daily_cap() {
        let s = test_settings(360_000);
        let mut day = MoyuDayRecord::new("2026-12-02", &s);
        let base_daily = compute_amounts(&day).daily_salary_cents;
        assert_eq!(base_daily, 137_931); // 360000 / 12 / 21.75 = 1379.3103...

        for fish_s in [0u32, 1, 17, 1234, 9999, 14_400, 28_799, 28_800] {
            day.fish_seconds = fish_s;
            day.work_seconds = 28_800 - fish_s;
            let amt = compute_amounts(&day);
            assert_eq!(amt.earned_total_cents, base_daily);
            assert_eq!(amt.work_earned_cents + amt.fish_earned_cents, amt.earned_total_cents);
        }

        // Partial day invariant
        day.fish_seconds = 777;
        day.work_seconds = 1234;
        let partial = compute_amounts(&day);
        assert_eq!(
            partial.work_earned_cents + partial.fish_earned_cents,
            partial.earned_total_cents
        );
        assert!(partial.earned_total_cents < partial.daily_salary_cents);
    }

    #[test]
    fn lunch_exclusion_and_end_of_day_cap() {
        let s = test_settings(522_000);
        let mut eng = MoyuEngine::new(s.clone(), MoyuDayRecord::new("2026-12-02", &s));

        // 08:59 -> outside paid window
        eng.tick_runtime("2026-12-02", 8 * 3600 + 59 * 60, 1000, 0);
        assert_eq!(eng.day.work_seconds, 0);

        // 12:00 -> lunch break (excluded)
        eng.tick_runtime("2026-12-02", 12 * 3600, 1000, 0);
        assert_eq!(eng.day.work_seconds, 0);

        // 12:59:59 -> still lunch
        eng.tick_runtime("2026-12-02", 12 * 3600 + 59 * 60 + 59, 1000, 0);
        assert_eq!(eng.day.work_seconds, 0);

        // 13:00:00 -> afternoon work accrues
        eng.tick_runtime("2026-12-02", 13 * 3600, 1000, 0);
        assert_eq!(eng.day.work_seconds, 1);

        // Fill up to 28,799s then accrue one more second -> completes day and caps at 28,800
        eng.day.work_seconds = 28_799;
        let out = eng.tick_runtime("2026-12-02", 17 * 3600, 1000, 0);
        assert!(out.day_completed);
        assert_eq!(eng.day.work_seconds, 28_800);

        // Extra runtime after cap adds nothing
        let out2 = eng.tick_runtime("2026-12-02", 17 * 3600 + 10, 1000, 0);
        assert!(!out2.day_completed);
        assert_eq!(eng.day.work_seconds, 28_800);
    }

    #[test]
    fn non_backfill_on_sleep_and_restart_recovery() {
        let s = test_settings(522_000);
        let mut prev = MoyuDayRecord::new("2026-12-02", &s);
        prev.work_seconds = 3600;
        prev.fish_seconds = 600;

        // Restart recovery loads saved seconds and always starts in Working mode
        let mut eng = MoyuEngine::new(s, prev);
        assert_eq!(eng.mode, MoyuMode::Working);
        assert_eq!(eng.day.work_seconds, 3600);
        assert_eq!(eng.day.fish_seconds, 600);

        // 60s OS sleep gap is dropped without backfilling
        eng.tick_runtime("2026-12-02", 10 * 3600, 60_000, 0);
        assert_eq!(eng.day.work_seconds, 3600);
        assert_eq!(eng.day.fish_seconds, 600);

        // Normal 1s tick resumes counting
        eng.tick_runtime("2026-12-02", 10 * 3600 + 1, 1000, 0);
        assert_eq!(eng.day.work_seconds, 3601);
    }

    #[test]
    fn midnight_rollover_resets_counts_and_mode() {
        let s = test_settings(522_000);
        let mut day = MoyuDayRecord::new("2026-12-02", &s);
        day.fish_seconds = 1200;
        let mut eng = MoyuEngine::new(s, day);
        eng.set_mode(true);
        assert!(eng.mode.is_fishing());

        let out = eng.tick_runtime("2026-12-03", 10, 500, 0);
        assert!(out.changed);
        assert_eq!(out.old_day_flushed.unwrap().date, "2026-12-02");
        assert_eq!(eng.day.date, "2026-12-03");
        assert_eq!(eng.day.fish_seconds, 0);
        assert_eq!(eng.day.work_seconds, 0);
        assert_eq!(eng.mode, MoyuMode::Working);
    }

    #[test]
    fn auto_idle_resumes_on_activity_but_manual_stays_fishing() {
        let mut s = test_settings(522_000);
        s.auto_idle_enabled = true;
        s.auto_idle_minutes = 5;
        let mut eng = MoyuEngine::new(s.clone(), MoyuDayRecord::new("2026-12-02", &s));

        // 5 min idle inside paid window switches to FishingAutoIdle
        eng.tick_runtime("2026-12-02", 10 * 3600, 1000, 300);
        assert_eq!(eng.mode, MoyuMode::FishingAutoIdle);

        // User activity resumes Working from FishingAutoIdle
        assert!(eng.on_user_activity());
        assert_eq!(eng.mode, MoyuMode::Working);

        // Manual fishing ignores user activity
        eng.set_mode(true);
        assert_eq!(eng.mode, MoyuMode::FishingManual);
        assert!(!eng.on_user_activity());
        assert_eq!(eng.mode, MoyuMode::FishingManual);
    }

    #[test]
    fn boss_key_forces_working_and_toggles_concealment() {
        let s = test_settings(522_000);
        let mut eng = MoyuEngine::new(s.clone(), MoyuDayRecord::new("2026-12-02", &s));
        eng.set_mode(true);
        assert!(eng.mode.is_fishing());
        assert!(!eng.boss_concealed);

        // First press from fishing -> Working + concealed
        assert!(eng.trigger_boss_key());
        assert_eq!(eng.mode, MoyuMode::Working);
        assert!(eng.boss_concealed);

        // Second press -> unmasks while staying Working
        assert!(!eng.trigger_boss_key());
        assert_eq!(eng.mode, MoyuMode::Working);
        assert!(!eng.boss_concealed);

        // Press when Working + visible -> conceals
        assert!(eng.trigger_boss_key());
        assert!(eng.boss_concealed);
    }

    #[test]
    fn four_tier_rank_boundaries() {
        assert_eq!(classify_rank(100, 0).0, "roll_king");
        assert_eq!(classify_rank(999, 1).0, "punctual");
        assert_eq!(classify_rank(801, 199).0, "punctual");
        assert_eq!(classify_rank(800, 200).0, "wellness");
        assert_eq!(classify_rank(501, 499).0, "wellness");
        assert_eq!(classify_rank(500, 500).0, "master");
    }

    #[test]
    fn milestones_fire_once_per_threshold_and_never_when_concealed() {
        let mut s = test_settings(522_000);
        s.milestone_yuan = 10; // 2000/day -> 0.069444/s -> ~144s per 10 yuan
        let mut day = MoyuDayRecord::new("2026-12-02", &s);
        day.fish_seconds = 143;
        let mut eng = MoyuEngine::new(s, day);
        eng.set_mode(true);

        // Tick 144th second -> crosses ¥10.00 (1000 cents)
        let o1 = eng.tick_runtime("2026-12-02", 10 * 3600, 1000, 0);
        assert_eq!(o1.milestone_yuan_reached, Some(10));

        // Next second does not re-fire ¥10
        let o2 = eng.tick_runtime("2026-12-02", 10 * 3600 + 1, 1000, 0);
        assert_eq!(o2.milestone_yuan_reached, None);

        // When boss concealed, no milestone emitted even if bucket crossed
        eng.day.fish_seconds = 287;
        eng.boss_concealed = true;
        eng.mode = MoyuMode::FishingManual;
        let o3 = eng.tick_runtime("2026-12-02", 10 * 3600 + 2, 1000, 0);
        assert_eq!(o3.milestone_yuan_reached, None);
    }

    #[test]
    fn decode_base64_validates_and_roundtrips_png_header() {
        let raw_b64 = "data:image/png;base64,iVBORw0KGgo=";
        let decoded = decode_base64(raw_b64).expect("valid png header");
        assert_eq!(decoded, vec![0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A]);
        assert!(decode_base64("").is_err());
        assert!(decode_base64("not_valid!").is_err());
        assert!(decode_base64("iVB=AA==").is_err());
    }

    #[test]
    fn todo_stand_settings_default_and_normalize() {
        let mut s = MoyuSettings::default();
        assert!(s.prop_todo_stand);
        assert_eq!(s.todo_stand_style, "classic");
        s.todo_stand_style = " CYBER ".to_string();
        let n1 = s.clone().normalized();
        assert_eq!(n1.todo_stand_style, "cyber");
        s.todo_stand_style = "invalid".to_string();
        let n2 = s.normalized();
        assert_eq!(n2.todo_stand_style, "classic");
    }
}
