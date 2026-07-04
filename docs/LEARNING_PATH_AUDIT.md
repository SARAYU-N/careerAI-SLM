# CareerAI-SLM — Learning Path Audit

**Date:** 2026-05-30

---

## Assignment Flow

### Admin Assigns Learning Path

**Route:** `POST /api/admin-learning/assign`  
**Service:** `LearningService.assign_courses()`

```
Admin provides: {title, description, mode, user_ids?, deadline?, skill_tags?}
    ↓
LearningService.resolve_target_users(mode, ...)
  → "all": all active candidates
  → "department": filter by department field
  → "skill_gap": candidates with matching missing skills from analysis_results
  → "specific": filter by user_ids[]
    ↓
LearningService.assign_courses(assigned_by, user_ids, title, ...)
  → Duplicate check: (title, user_id) compound index prevents double-assignment
  → db.course_assignments.insert_many([...])
  → NotificationOrchestrator.send() for each user
    {type: "task_assigned", action_url: "/progress", category: "learning"}
    ↓
Returns: {assigned: N, skipped: M, message}
```

**Status:** ✅ WORKING

---

### Notification Generated

**Notification document:**
```json
{
  "user_id": "...",
  "type": "task_assigned",
  "category": "learning",
  "priority": "medium",
  "title": "New Learning Assignment",
  "message": "...",
  "read": false,
  "action_url": "/progress",
  "dedup_key": "course_assign:{user_id}:{title_hash}"
}
```

**Status:** ✅ WORKING. Deduplication prevents spam if admin re-assigns same course.

---

### Candidate Sees Assignment

**Route:** `GET /api/candidate/learning/assignments`  
**Service:** `LearningService.get_learning_overview(user_id)`

Returns:
```json
{
  "assignments": [...course_assignments docs],
  "paths": [...path_assignments docs],
  "recommendations": [...AI recommendations],
  "stats": {total, completed, in_progress, pending, completion_rate}
}
```

**Status:** ✅ WORKING

---

### Progress Updates

**Route:** `PATCH /api/candidate/learning/assignments/{assignment_id}/progress`  
**Body:** `{progress: 0-100}`

- Validates ownership
- Updates `course_assignments.progress`
- If `progress >= 100`: sets `status = "completed"`, `completed_at = now`
- Fires `NotificationOrchestrator.send()` with type `"task_assigned"` (completion variant)

**Status:** ✅ WORKING

---

### Learning Path (Org Paths) Flow

**Admin creates path:** `POST /api/admin-learning/learning-paths`  
→ Stored in `learning_paths` collection (with `courses[]` array)

**Admin assigns path to user:** `POST /api/admin-learning/learning-paths/{id}/assign`  
→ Creates `path_assignments` document: `{user_id, path_id, status: "assigned", progress: 0}`  
→ Creates `task_assigned` notification with `action_url: "/progress"`

**Candidate views paths:** `GET /api/candidate/learning/paths`  
→ `LearningPathService.get_user_path_assignments(user_id)`  
→ Joins `path_assignments` + `learning_paths` catalog

**Candidate completes item:** `PATCH /api/candidate/learning/paths/{id}/complete-item`  
→ `LearningPathService.complete_path_item()`  
→ Updates `item_completion[item_key] = true` in `path_assignments`  
→ Recalculates `progress_percentage`  
→ If all items done: sets `status = "completed"`

**Status:** ✅ WORKING

---

## Frontend Rendering

**File:** `CandidateDashboard.jsx` (learning section)

- `(learning.assignments || []).slice(0, 6).map(...)` — safe with fallback ✅
- `(learning.paths || []).map(...)` — safe with fallback ✅
- `a.progress` rendered as progress bar ✅
- `a.deadline` formatted with `new Date(a.deadline).toLocaleDateString()` — safe if deadline exists ✅

---

## Notification Type Coverage

| Event | Type | Action URL |
|---|---|---|
| Course assigned | `task_assigned` | `/progress` |
| Path assigned | `task_assigned` | `/progress` |
| Learning overdue | `learning_overdue` | `/progress` |
| Inactive reminder | `readiness_warn` | `/progress` |
| Course completed | `task_assigned` | `/progress` |

**Status:** ✅ All navigation targets correct.

---

## Remaining Risks

| Risk | Severity | Notes |
|---|---|---|
| `skill_gap` mode uses last analysis only | Low | Users with no analysis are always included (safe default) |
| No email notification on assignment | Medium | Only in-app notification — user must check bell. Email integration not implemented. |
| Learning path item completion uses title as key | Low | If admin edits a path item title after assignment, completion data may mismatch |
