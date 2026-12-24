/* Pure activity-ledger calculations shared by the UI and regression tests. */
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.GCOStudyActivityCore = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";
  const pad = value => String(value).padStart(2, "0");
  function localISO(date = new Date()) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }
  function parseISO(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return null;
    const [y, m, d] = value.split("-").map(Number);
    const result = new Date(y, m - 1, d);
    return result.getFullYear() === y && result.getMonth() === m - 1 && result.getDate() === d ? result : null;
  }
  function shiftISO(iso, amount) {
    const date = parseISO(iso); if (!date) return "";
    date.setDate(date.getDate() + amount); return localISO(date);
  }
  function weekStart(date = new Date()) {
    const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    return start;
  }
  function elapsedSeconds(startedAt, now = Date.now()) {
    const start = typeof startedAt === "number" ? startedAt : Date.parse(String(startedAt || ""));
    if (!Number.isFinite(start) || start <= 0) return 0;
    return Math.max(0, Math.floor((Number(now) - start) / 1000));
  }
  function syncTargetDuration(entry, durationMinutes) {
    if (!entry || !["active", "paused"].includes(entry.state)) return false;
    const minutes = Number(durationMinutes);
    if (!Number.isFinite(minutes) || minutes <= 0) return false;
    const targetSeconds = Math.max(60, Math.min(14400, Math.round(minutes * 60)));
    if (Number(entry.targetSeconds) === targetSeconds) return false;
    entry.targetSeconds = targetSeconds;
    entry.updatedAt = new Date().toISOString();
    return true;
  }
  function applyFocusCheckpoint(entry, now = Date.now()) {
    if (!entry || entry.state !== "active" || !entry.lastStartedAt) return 0;
    const start = typeof entry.lastStartedAt === "number" ? entry.lastStartedAt : Date.parse(String(entry.lastStartedAt));
    const elapsed = Number.isFinite(start) && start > 0 ? Math.max(0, Math.floor((Number(now) - start) / 1000)) : 0;
    const remaining = Math.max(0, Number(entry.targetSeconds || 0) - Number(entry.focusSeconds || 0));
    const added = Math.min(elapsed, remaining);
    if (added > 0) {
      entry.dailySeconds = entry.dailySeconds && typeof entry.dailySeconds === "object" && !Array.isArray(entry.dailySeconds) ? entry.dailySeconds : {};
      // Split a checkpoint at local midnight. A timer left active across the
      // day boundary must not assign the previous day's focus to the new day.
      let cursor = start;
      let secondsLeft = added;
      while (secondsLeft > 0) {
        const current = new Date(cursor);
        const nextMidnight = new Date(current.getFullYear(), current.getMonth(), current.getDate() + 1).getTime();
        const untilMidnight = Math.max(1, Math.ceil((nextMidnight - cursor) / 1000));
        const chunk = Math.min(secondsLeft, untilMidnight);
        const date = localISO(current);
        entry.dailySeconds[date] = (Number(entry.dailySeconds[date]) || 0) + chunk;
        cursor += chunk * 1000;
        secondsLeft -= chunk;
      }
      entry.focusSeconds = (Number(entry.focusSeconds) || 0) + added;
    }
    entry.lastStartedAt = new Date(now).toISOString();
    entry.updatedAt = new Date(now).toISOString();
    return added;
  }
  function sumDaily(entries) {
    const totals = {};
    (Array.isArray(entries) ? entries : []).forEach(entry => Object.entries(entry?.dailySeconds || {}).forEach(([date, seconds]) => {
      if (parseISO(date)) totals[date] = (totals[date] || 0) + Math.max(0, Number(seconds) || 0);
    }));
    return totals;
  }
  function currentStreak(daily, today = localISO(), threshold = 600) {
    let cursor = Number(daily?.[today] || 0) >= threshold ? today : shiftISO(today, -1);
    if (!cursor || Number(daily?.[cursor] || 0) < threshold) return 0;
    let count = 0;
    while (Number(daily?.[cursor] || 0) >= threshold) { count += 1; cursor = shiftISO(cursor, -1); }
    return count;
  }
  function weekSeconds(daily, now = new Date()) {
    const monday = weekStart(now); let total = 0;
    for (let i = 0; i < 7; i += 1) { const date = new Date(monday); date.setDate(monday.getDate() + i); total += Math.max(0, Number(daily?.[localISO(date)] || 0)); }
    return total;
  }
  function formatDuration(seconds) {
    const minutes = Math.floor(Math.max(0, Number(seconds) || 0) / 60);
    const hours = Math.floor(minutes / 60), remainder = minutes % 60;
    return hours ? `${hours}h ${remainder}m` : `${remainder} min`;
  }
  function aggregate(entries, now = new Date()) {
    const rows = Array.isArray(entries) ? entries : [];
    const daily = sumDaily(rows);
    const bySubject = new Map(), topics = new Set();
    rows.forEach(entry => {
      const subject = String(entry.subject || "Uncategorised"), topic = String(entry.topic || "Study session");
      const row = bySubject.get(subject) || { subject, seconds: 0, achieved: 0, topics: new Set() };
      const focusSeconds = Math.max(0, Number(entry.focusSeconds) || 0);
      row.seconds += focusSeconds;
      if (entry.state === "completed") row.achieved += 1;
      // A topic is counted as meaningfully worked on only after at least
      // one tracked minute, so an accidental timer tap does not inflate coverage.
      if (focusSeconds >= 60) {
        row.topics.add(topic);
        topics.add(`${subject.toLowerCase()}\u0000${topic.toLowerCase()}`);
      }
      bySubject.set(subject, row);
    });
    return {
      daily,
      weekSeconds: weekSeconds(daily, now),
      streak: currentStreak(daily, localISO(now)),
      achieved: rows.filter(entry => entry?.state === "completed").length,
      topicsWorked: topics.size,
      subjects: [...bySubject.values()].sort((a, b) => b.seconds - a.seconds)
    };
  }
  return Object.freeze({ localISO, parseISO, shiftISO, weekStart, elapsedSeconds, syncTargetDuration, applyFocusCheckpoint, sumDaily, currentStreak, weekSeconds, formatDuration, aggregate });
});
