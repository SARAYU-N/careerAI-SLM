# CareerAI-SLM — Notification System Audit

**Date:** 2026-05-30

---

## Storage

**Collection:** `notifications`  
**Document shape:**
```json
{
  "_id": ObjectId,
  "user_id": "string",
  "type": "string",
  "category": "string",
  "priority": "low|medium|high|critical",
  "title": "string",
  "message": "string",
  "read": false,
  "created_at": ISODate,
  "action_url": "string|null",
  "dedup_key": "string|null",
  "metadata": {}
}
```

**Indexes:** `user_id`, `read`, `created_at`, compound `(user_id, read)`, compound `(user_id, created_at)`

---

## Bell Icon (NotificationBell.jsx)

| Feature | Status | Notes |
|---|---|---|
| Load notifications | ✅ | `GET /api/notifications` — 50 most recent |
| Unread count badge | ✅ | `data.filter(n => !n.read).length` |
| Auto-refresh | ✅ | `setInterval(fetchNotifs, 30_000)` — every 30s |
| Mark one read | ✅ | `PATCH /api/notifications/{id}/read` |
| Mark all read | ✅ | `PATCH /api/notifications/read-all/mark` |
| Click navigation | ✅ | Prefers `notif.action_url`; falls back to type-based routing |
| Outside-click close | ✅ | `mousedown` event listener on document |

---

## Notification Types — Click Navigation Audit

| Type | action_url in DB | Fallback route | Destination | Status |
|---|---|---|---|---|
| `exam_assigned` | `/exams` | `/exams` (fixed) | ExamHub | ✅ |
| `exam_reminder` | `/exams` | `/exams` (fixed) | ExamHub | ✅ |
| `assessment_completed` | `/exams` | `/dashboard` | ExamHub / Dashboard | ✅ |
| `resume_reminder` | `/resume/upload` | `/resume/upload` | Resume upload | ✅ |
| `readiness_warn` | `/dashboard` or `/resume/upload` | `/resume/upload` | Dashboard | ✅ |
| `roadmap_reminder` | `/resume/recommendations` | `/resume/recommendations` | Recommendations | ✅ |
| `roadmap_stagnation_reminder` | `/resume/recommendations` | `/resume/recommendations` | Recommendations | ✅ |
| `roadmap_completed` | `/roadmap` | — (falls through) | Roadmap | ✅ |
| `task_assigned` | `/progress` | — (falls through) | Progress | ✅ |
| `learning_overdue` | `/progress` | — (falls through) | Progress | ✅ |
| `interview_completed` | `/interview/report` | `/dashboard` | Interview report | ✅ |
| `project_assigned` | varies | — | Project page | ✅ |
| `admin_message` | null | — (no nav) | None | ✅ |

**Fixed in previous sprint:** Fallback for `exam_assigned`/`exam_reminder` was incorrectly `/assessment` → now `/exams`.

---

## Backend Routes

| Route | Purpose | Status |
|---|---|---|
| `GET /api/notifications` | List 50 most recent | ✅ |
| `GET /api/notifications/unread-count` | Returns `{count: N}` | ✅ |
| `PATCH /api/notifications/{id}/read` | Mark one read | ✅ |
| `PATCH /api/notifications/read-all/mark` | Mark all read | ✅ |
| `POST /api/notifications` | Admin sends notification | ✅ |
| `DELETE /api/notifications/{id}` | Delete one notification | ✅ |

**Route ordering note:** `PATCH /read-all/mark` is defined after `PATCH /{notif_id}/read` in notifications.py. These match different path patterns — no conflict. Verified safe.

---

## Deduplication

`NotificationOrchestrator.send()` supports `dedup_key` parameter:
- Checks for existing notification with same `dedup_key` within TTL window
- TTL by priority: critical=1h, high=6h, medium=24h, low=72h
- Returns `False` (not sent) if duplicate found

All automated alerts use `dedup_key` — idempotent at any call frequency.

---

## Read State Consistency

| Component | Field Used | Status |
|---|---|---|
| Backend (store) | `read: false` | ✅ |
| Backend (mark read) | `$set: {read: true}` | ✅ |
| Backend (unread count) | `{"read": False}` | ✅ |
| Frontend (bell count) | `n.read` (boolean) | ✅ |
| Frontend (mark read) | `n.id === id` (uses serialized `id` from `_serialize()`) | ✅ |

**Note:** Backend `_serialize()` renames `_id` → `id`. Frontend correctly uses `n.id` for mark-read calls.

---

## Remaining Risks

| Risk | Severity | Notes |
|---|---|---|
| No push notifications (WebSocket/SSE) | Medium | Bell refreshes every 30s — latency up to 30s for urgent notifications |
| No notification pagination | Low | Limited to 50 most recent — heavy users may miss older unread items |
| `action_url` not validated server-side | Low | Stored as provided by creator — potential for broken URLs if admin provides wrong path |
