# CareerAI-SLM — Resume System Audit

**Date:** 2026-05-30

---

## Upload Flow

### Candidate Upload (`POST /api/candidate/resume/upload`)

**Route:** `backend/app/routes/candidate.py:331`

```
User selects PDF/DOCX
    → Multipart upload to POST /api/candidate/resume/upload
    → StorageService.validate_resume_file() — checks extension, MIME, 10MB limit
    → StorageService.save_resume_file()
        → mkdir uploads/resumes/{user_id}/ (parents=True, exist_ok=True)
        → Counts existing has_file docs for version number
        → Writes file as v{N}_{safe_filename}
    → StorageService.build_resume_metadata()
    → db.resumes.insert_one(metadata)
    → Returns: {resume_id, original_filename, version, file_size, uploaded_at}
```

**Status:** ✅ WORKING

**File path format:** `uploads/resumes/{user_id}/v{N}_{safe_filename}`  
**Security:** `_safe_filename()` strips path components and non-word chars before writing.

---

### Resume Analysis Upload (`POST /api/resume/analyze`)

**Route:** `backend/app/routes/resume.py`

This is a separate flow — the candidate submits resume text + JD text for skill matching. The analysis creates records in:
- `resumes` collection (if not already there)
- `job_descriptions` collection
- `analysis_results` collection

**Status:** ✅ WORKING

---

## Storage Service Verification

**File:** `backend/app/services/storage_service.py`

| Method | Purpose | Status |
|---|---|---|
| `validate_resume_file()` | Check ext (.pdf/.docx), MIME, 10MB | ✅ |
| `save_resume_file()` | Write bytes to disk, return path info | ✅ |
| `build_resume_metadata()` | Build MongoDB document | ✅ |
| `get_resume_file_path()` | Return disk path if file exists | ✅ |
| `list_resume_versions()` | List user's resumes without text fields | ✅ |

---

## Candidate History

**Route:** `GET /api/candidate/resume/history`  
**Code:** `candidate.py:383` → `StorageService.list_resume_versions(user_id)`

Returns resumes without `extracted_text` and `extracted_data` (projection `{"extracted_text": 0, "extracted_data": 0}`) — correct, keeps payload small.

**Status:** ✅ WORKING

---

## Admin Visibility

**Route:** `GET /api/admin/users/{user_id}/profile`  
**Code:** `admin.py:113` → `AdminService.get_user_full_profile(user_id)`

Returns complete user profile including resume data. Admin can see which candidates have uploaded resumes.

**Status:** ✅ WORKING

---

## Admin Download

**Route:** `GET /api/admin/users/{user_id}/resume/{resume_id}/download`  
**Code:** `admin.py:568`

```python
doc = await db.resumes.find_one(
    {"_id": ObjectId(resume_id), "user_id": user_id},  # ownership verified
    {"file_path": 1, "original_filename": 1, "mime_type": 1}
)
if not doc or not os.path.exists(file_path):
    raise HTTPException(status_code=404, ...)
return FileResponse(path=file_path, filename=original_filename, media_type=mime_type)
```

Ownership is verified (both `_id` AND `user_id` in query). File existence is checked before serving.

**Status:** ✅ WORKING

---

## Candidate Self-Download

**Route:** `GET /api/candidate/resume/{resume_id}/download`  
**Code:** `candidate.py:393`

Uses `StorageService.get_resume_file_path(resume_id, user_id)` which verifies ownership then checks `os.path.exists()`.

**Status:** ✅ WORKING

---

## Potential Risks

| Risk | Severity | Notes |
|---|---|---|
| Files stored on local disk | Medium | `uploads/resumes/` directory is server-local. If the server is rebooted or deployed fresh, all files are lost. Should use object storage (S3/GCS) in production. |
| No file deduplication | Low | Same file can be uploaded multiple times as different versions. Acceptable for MVP. |
| MIME type check uses content-type header | Low | Content-type from browser is not guaranteed to be accurate. File extension check provides primary protection. |
