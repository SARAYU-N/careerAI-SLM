# CareerAI-SLM — Interview Report Audit

**Date:** 2026-05-30

---

## Data Flow

```
Interview session (MongoDB interview_sessions)
    {
      transcript: [
        {
          question: "...",
          answer: "...",
          evaluation: {
            correctness:     0-3,
            completeness:    0-3,
            technical_depth: 0-3,
            clarity:         0-3,
            total_score:     0-12,
            feedback:        "string",
            strengths:       ["..."],
            weaknesses:      ["..."],
            follow_up_needed: bool
          }
        }, ...
      ],
      final_report: {
        average_score:   0-100,
        total_score:     0-12*N,
        strengths:       ["..."],
        weaknesses:      ["..."],
        recommendations: ["..."],
        questions_asked: N
      }
    }
```

---

## Question Text

**Frontend:** `InterviewReport.jsx` line: `item.question`  
**Backend:** `interviewer_agent.py` stores `"question": current_question`  
**Status:** ✅ Correct field path.

---

## Candidate Answer

**Frontend:** `item.answer`  
**Backend:** `"answer": answer`  
**Status:** ✅ Correct field path.

---

## Score Display (per question)

**Frontend (fixed):**
```javascript
const qs = normScore(ev.total_score);  // ev = item.evaluation
// normScore = Math.min(100, Math.round(((raw ?? 0) / 12) * 100))
```
**Previous bug:** Was reading `item.score` (undefined → 0/100 for every question).  
**Status:** ✅ FIXED — now correctly reads `item.evaluation.total_score` normalized to 0-100.

---

## Evaluation Dimension Breakdown

**Frontend:** DimChip components render `ev.correctness`, `ev.completeness`, `ev.technical_depth`, `ev.clarity` each as `0/3`.  
**Status:** ✅ WORKING — added in previous sprint.

---

## Strengths and Weaknesses (per question)

**Frontend:** Renders `ev.strengths[]` and `ev.weaknesses[]` in expanded view.  
**Status:** ✅ WORKING.

---

## Feedback

**Frontend (fixed):**
```javascript
{ev.feedback && (
  <p>{ev.feedback}</p>
)}
```
**Previous bug:** Was reading `item.feedback` (undefined — field is inside `evaluation`).  
**Status:** ✅ FIXED.

---

## Radar Chart

**Frontend:** `RADAR_DATA(transcript, report)` reads:
- `t.evaluation.clarity` → Communication axis
- `t.evaluation.technical_depth` → Technical Depth axis
- `t.evaluation.correctness` → Relevance axis
- Falls back to `report.average_score ± offsets` for unmapped axes

**Status:** ✅ WORKING — evaluations correctly use `t.evaluation.*` with optional chaining.

---

## Overall Score Circle

**Frontend:** `<ScoreCircle score={avgScore} />` where `avgScore = report.average_score || 0`  
**Backend:** `average_score = round((raw_avg / 12.0) * 100, 1)` in `_build_final_report()`  
**Status:** ✅ WORKING.

---

## PDF Export

**Previous implementation:** `html2canvas` screenshot of DOM — clipped at one page, CSS variables failed.

**Current implementation (fixed):** Programmatic `jsPDF` with:
- `splitTextToSize()` for text wrapping
- `addPage()` called when `y > 282mm`
- Per-question: Question → Your Answer → Evaluation (4 dim scores) → Feedback & Guidance → Strengths → To Improve
- Session summary: Average Score, Total Points, Questions Asked
- Global Strengths, Weaknesses, Recommendations

**Status:** ✅ FIXED — multi-page, no clipping, complete content.

---

## Missing Fields in Report

None. All requested fields are present:

| Requested | Field Path | Status |
|---|---|---|
| Question text | `item.question` | ✅ |
| Candidate answer | `item.answer` | ✅ |
| Evaluation scores | `item.evaluation.{correctness,completeness,technical_depth,clarity}` | ✅ |
| Score (0-100) | `normScore(item.evaluation.total_score)` | ✅ |
| Feedback | `item.evaluation.feedback` | ✅ |
| Strengths | `item.evaluation.strengths[]` | ✅ |
| Weaknesses | `item.evaluation.weaknesses[]` | ✅ |

---

## Remaining Risks

| Risk | Severity | Notes |
|---|---|---|
| Session requires InterviewContext | Medium | If user navigates away from interview, `session` is null and report shows "No session data available". No deep-link to report by session_id. |
| PDF uses client-side jsPDF | Low | Fonts limited to Helvetica. Works offline but no custom branding. |
| `report.average_score` can be 0 on empty transcript | Low | Empty interview shows "Needs Work" badge — acceptable. |
