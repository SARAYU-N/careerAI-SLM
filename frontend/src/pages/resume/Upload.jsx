import { useState, useContext, useRef } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { FileText, Upload as UploadIcon, X, CheckCircle, Loader2, AlertCircle, ChevronDown, Sparkles, Building2, Briefcase } from "lucide-react";
import { resumeApi } from "../../services/api";
import { ResultContext } from "../../context/ResultContext";

const DEPARTMENT_ROLES = {
  "AI First Lab": [
    "AI/ML Engineer", "Data Scientist", "Research Engineer", "DevOps Engineer",
  ],
  "Digital Transformation": [
    "Frontend Developer", "Backend Developer", "Full Stack Developer",
    "Android Developer", "UI/UX Designer", "QA Engineer", "DevOps Engineer", "Project Manager",
  ],
  "Salesforce": [
    "Salesforce Developer", "Salesforce Admin", "Salesforce Consultant",
  ],
  "Data and AI": [
    "Data Engineer", "Data Scientist", "ML Engineer", "AI Engineer", "DevOps Engineer",
  ],
  "Planning": [
    "Anaplan Developer", "Varicent Consultant", "Planning Analyst",
  ],
};

const DEPARTMENTS = Object.keys(DEPARTMENT_ROLES);

const STEPS = [
  { num: 1, label: "Upload Resume" },
  { num: 2, label: "Select Role" },
  { num: 3, label: "Review Skills" },
  { num: 4, label: "Analyse" },
];

function StepIndicator({ currentStep }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 0, marginBottom: 28 }}>
      {STEPS.map((step, i) => {
        const isActive = currentStep === step.num;
        const isDone = currentStep > step.num;
        return (
          <div key={step.num} style={{ display: 'flex', alignItems: 'center', flex: i < STEPS.length - 1 ? 1 : 'none' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{
                width: 28, height: 28, borderRadius: '50%',
                background: isDone ? 'var(--green)' : isActive ? 'var(--accent)' : 'var(--bg-surface-3)',
                color: isDone || isActive ? '#fff' : 'var(--text-muted)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 12, fontWeight: 700, fontFamily: 'var(--font-display)',
                transition: 'all 0.3s ease',
                flexShrink: 0,
              }}>
                {isDone ? <CheckCircle size={14} /> : step.num}
              </div>
              <span style={{
                fontSize: 12, fontWeight: isActive ? 600 : 400,
                color: isActive ? 'var(--text-primary)' : isDone ? 'var(--green)' : 'var(--text-muted)',
                whiteSpace: 'nowrap',
                transition: 'color 0.2s',
              }}>
                {step.label}
              </span>
            </div>
            {i < STEPS.length - 1 && (
              <div style={{
                flex: 1, height: 2, marginLeft: 10, marginRight: 10,
                background: isDone ? 'var(--green)' : 'var(--bg-surface-3)',
                borderRadius: 99,
                transition: 'background 0.3s',
              }} />
            )}
          </div>
        );
      })}
    </div>
  );
}

function UploadZone({ label, icon: Icon, accept, file, onChange, hint }) {
  const inputRef = useRef(null);
  const [drag, setDrag] = useState(false);
  const handleDrop = (e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) onChange({ target: { files: [f] } }); };

  return (
    <div>
      <p style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", marginBottom: 10 }}>{label}</p>
      <div
        className={`pf-upload-zone ${drag ? "drag-over" : ""} ${file ? "has-file" : ""}`}
        style={{ minHeight: 160, gap: 12 }}
        onClick={() => !file && inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={handleDrop}
      >
        {file ? (
          <>
            <div style={{
              width: 52, height: 52, borderRadius: 14, background: 'var(--green-light)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <CheckCircle size={24} style={{ color: "var(--green)" }} />
            </div>
            <div style={{ textAlign: "center" }}>
              <p style={{ fontSize: 14, fontWeight: 600, color: "var(--green)" }}>{file.name}</p>
              <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>{(file.size / 1024).toFixed(1)} KB</p>
            </div>
            <button type="button" onClick={(e) => { e.stopPropagation(); onChange({ target: { files: [] } }); }}
              style={{ background: "none", border: "none", cursor: "pointer", color: "var(--red)", fontSize: 12, fontWeight: 600, display: "flex", alignItems: "center", gap: 4 }}>
              <X size={12} /> Remove
            </button>
          </>
        ) : (
          <>
            <div style={{ width: 52, height: 52, background: "var(--accent-light)", borderRadius: 14, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Icon size={22} style={{ color: "var(--accent)" }} />
            </div>
            <div style={{ textAlign: "center" }}>
              <p style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)" }}>Click to upload <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>or drag & drop</span></p>
              <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>{hint}</p>
            </div>
          </>
        )}
        <input ref={inputRef} type="file" accept={accept} style={{ display: "none" }} onChange={onChange} />
      </div>
    </div>
  );
}

function SkillTag({ label, color }) {
  const colors = {
    blue: { bg: 'var(--accent-light)', fg: 'var(--accent)' },
    green: { bg: 'var(--green-light)', fg: 'var(--green)' },
    amber: { bg: 'var(--amber-light)', fg: 'var(--amber)' },
  };
  const c = colors[color] || colors.blue;
  return (
    <span style={{
      display: "inline-block", fontSize: 12, fontWeight: 500,
      padding: "4px 12px", borderRadius: 99,
      background: c.bg, color: c.fg,
      margin: "3px 4px 3px 0",
      border: `1px solid ${c.fg}18`,
    }}>
      {label}
    </span>
  );
}

export default function Upload() {
  const [resume, setResume] = useState(null);
  const [department, setDepartment] = useState("");
  const [role, setRole] = useState("");
  const [customRole, setCustomRole] = useState("");
  const [skills, setSkills] = useState(null);
  const [skillSource, setSkillSource] = useState("");
  const [loadingSkills, setLoadingSkills] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const { setResult } = useContext(ResultContext);
  const navigate = useNavigate();

  const selectedRole = role === "__custom__" ? customRole.trim() : role;
  const roles = department ? [...(DEPARTMENT_ROLES[department] || []), "Other"] : [];

  const currentStep = !resume ? 1 : (!department || !selectedRole) ? 2 : !skills ? 3 : 4;

  const fetchSkills = async () => {
    if (!department || !selectedRole) return;
    setLoadingSkills(true);
    setSkills(null);
    setError("");
    try {
      const res = await axios.post("/api/resume/role-skills", { department, role: selectedRole }, { timeout: 120000 });
      setSkills(res.data);
      setSkillSource(res.data.source || "ai_generated");
    } catch (err) {
      setError(err?.response?.data?.detail || "Failed to generate skills. Try again.");
    } finally {
      setLoadingSkills(false);
    }
  };

  const buildSkillsText = () => {
    if (!skills) return "";
    const parts = [];
    const rs = skills.role_skills || [];
    const ie = skills.industry_essentials || [];
    const da = skills.domain_awareness || [];
    if (rs.length) parts.push(`Core Role Skills: ${rs.join(", ")}`);
    if (ie.length) parts.push(`Industry Essentials: ${ie.join(", ")}`);
    if (da.length) parts.push(`Domain Awareness: ${da.join(", ")}`);
    return `Role: ${selectedRole}\nDepartment: ${department}\n\n${parts.join("\n")}`;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!resume) { setError("Please upload your resume."); return; }
    if (!skills || !(skills.role_skills?.length || skills.industry_essentials?.length)) {
      setError("Please select a department and role, then generate expected skills first.");
      return;
    }
    try {
      setLoading(true);
      const skillsText = buildSkillsText();
      const data = await resumeApi.analyzeResume(resume, null, skillsText, selectedRole);
      setResult(data);
      localStorage.setItem("resume_result", JSON.stringify(data));
      navigate("/resume/dashboard");
    } catch (err) {
      setError(err.message || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const allSkills = skills ? [...(skills.role_skills || []), ...(skills.industry_essentials || []), ...(skills.domain_awareness || [])] : [];

  return (
    <div style={{ maxWidth: 780, margin: "0 auto" }}>

      <div className="pf-fade-up" style={{ marginBottom: 8 }}>
        <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 24, fontWeight: 700, marginBottom: 6 }}>
          Skill Gap Analysis
        </h2>
        <p style={{ fontSize: 14, color: "var(--text-secondary)", marginBottom: 24 }}>
          Upload your resume, select your department and role — AI will identify skill gaps and generate a personalised learning roadmap.
        </p>
      </div>

      {/* Step indicator */}
      <div className="pf-fade-up pf-fade-up-delay-1">
        <StepIndicator currentStep={currentStep} />
      </div>

      {error && (
        <div className="pf-fade-up" style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", background: "var(--red-light)", border: "1px solid rgba(220,38,38,0.15)", borderRadius: "var(--radius-md)", marginBottom: 20, color: "var(--red)", fontSize: 14 }}>
          <AlertCircle size={16} style={{ flexShrink: 0 }} /> {error}
        </div>
      )}

      <form onSubmit={handleSubmit}>

        {/* Step 1: Resume upload */}
        <div className="pf-fade-up pf-fade-up-delay-1" style={{
          background: 'var(--bg-surface)', border: `1px solid ${currentStep === 1 ? 'var(--accent)' : 'var(--border)'}`,
          borderRadius: 14, padding: 28, marginBottom: 16,
          boxShadow: currentStep === 1 ? '0 0 0 3px rgba(37,99,235,0.06)' : 'var(--shadow-xs)',
          transition: 'border-color 0.3s, box-shadow 0.3s',
        }}>
          <UploadZone label="Upload Resume" icon={FileText} accept=".pdf,.docx,.doc" file={resume} onChange={(e) => setResume(e.target.files[0] || null)} hint="PDF or DOCX, max 10MB" />
        </div>

        {/* Step 2: Department + Role selection */}
        <div className="pf-fade-up pf-fade-up-delay-2" style={{
          background: 'var(--bg-surface)',
          border: `1px solid ${currentStep === 2 ? 'var(--accent)' : 'var(--border)'}`,
          borderRadius: 14, padding: 28, marginBottom: 16,
          boxShadow: currentStep === 2 ? '0 0 0 3px rgba(37,99,235,0.06)' : 'var(--shadow-xs)',
          opacity: resume ? 1 : 0.5,
          transition: 'border-color 0.3s, box-shadow 0.3s, opacity 0.3s',
          pointerEvents: resume ? 'auto' : 'none',
        }}>
          <p style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)", marginBottom: 16, display: "flex", alignItems: "center", gap: 8 }}>
            <Briefcase size={16} style={{ color: "var(--accent)" }} />
            Select Department & Role
          </p>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
            <div>
              <label className="pf-form-label">
                <Building2 size={11} style={{ marginRight: 4, verticalAlign: "middle" }} />Department
              </label>
              <div style={{ position: "relative" }}>
                <select className="pf-input" value={department}
                  onChange={(e) => { setDepartment(e.target.value); setRole(""); setCustomRole(""); setSkills(null); }}
                  style={{ appearance: "none", paddingRight: 32, cursor: "pointer", fontSize: 13 }}>
                  <option value="">Select department...</option>
                  {DEPARTMENTS.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
                <ChevronDown size={14} style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", pointerEvents: "none", color: "var(--text-muted)" }} />
              </div>
            </div>

            <div>
              <label className="pf-form-label">
                <Briefcase size={11} style={{ marginRight: 4, verticalAlign: "middle" }} />Role
              </label>
              <div style={{ position: "relative" }}>
                <select className="pf-input" value={role} disabled={!department}
                  onChange={(e) => { setRole(e.target.value); setSkills(null); }}
                  style={{ appearance: "none", paddingRight: 32, cursor: department ? "pointer" : "not-allowed", fontSize: 13, opacity: department ? 1 : 0.5 }}>
                  <option value="">{department ? "Select role..." : "Select department first"}</option>
                  {roles.map(r => <option key={r} value={r === "Other" ? "__custom__" : r}>{r}</option>)}
                </select>
                <ChevronDown size={14} style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", pointerEvents: "none", color: "var(--text-muted)" }} />
              </div>
            </div>
          </div>

          {role === "__custom__" && (
            <div style={{ marginBottom: 16 }}>
              <label className="pf-form-label">Specify your role</label>
              <input className="pf-input" value={customRole} onChange={(e) => { setCustomRole(e.target.value); setSkills(null); }}
                placeholder="e.g. Cloud Architect, iOS Developer, Scrum Master…" style={{ fontSize: 13 }} />
            </div>
          )}

          {department && selectedRole && (
            <button type="button" onClick={fetchSkills} disabled={loadingSkills}
              className="pf-btn-primary"
              style={{ fontSize: 13, padding: '10px 20px', opacity: loadingSkills ? 0.7 : 1 }}>
              {loadingSkills ? (
                <><Loader2 size={14} style={{ animation: "spin 0.8s linear infinite" }} /> Generating expected skills…</>
              ) : (
                <><Sparkles size={14} /> Generate Expected Skills</>
              )}
            </button>
          )}
        </div>

        {/* Step 3: Generated skills display */}
        {skills && allSkills.length > 0 && (
          <div className="pf-fade-up" style={{
            background: 'var(--bg-surface)',
            border: `1px solid ${currentStep === 3 ? 'var(--accent)' : 'var(--border)'}`,
            borderRadius: 14, padding: 28, marginBottom: 16,
            boxShadow: currentStep === 3 ? '0 0 0 3px rgba(37,99,235,0.06)' : 'var(--shadow-xs)',
            transition: 'border-color 0.3s, box-shadow 0.3s',
          }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
              <p style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)", display: "flex", alignItems: "center", gap: 8 }}>
                <CheckCircle size={16} style={{ color: "var(--green)" }} />
                Expected Skills for {selectedRole}
              </p>
              <span style={{
                fontSize: 11, fontWeight: 600, padding: "3px 10px", borderRadius: 99,
                background: skillSource === "manual" ? "var(--green-light)" : skillSource === "cached" ? "var(--amber-light)" : "var(--accent-light)",
                color: skillSource === "manual" ? "var(--green)" : skillSource === "cached" ? "var(--amber)" : "var(--accent)",
              }}>
                {skillSource === "manual" ? "Admin defined" : skillSource === "cached" ? "Cached" : "AI generated"}
              </span>
            </div>

            {(skills.role_skills || []).length > 0 && (
              <div style={{ marginBottom: 14 }}>
                <p style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>Core Role Skills</p>
                <div>{skills.role_skills.map(s => <SkillTag key={s} label={s} color="blue" />)}</div>
              </div>
            )}

            {(skills.industry_essentials || []).length > 0 && (
              <div style={{ marginBottom: 14 }}>
                <p style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>Industry Essentials</p>
                <div>{skills.industry_essentials.map(s => <SkillTag key={s} label={s} color="green" />)}</div>
              </div>
            )}

            {(skills.domain_awareness || []).length > 0 && (
              <div>
                <p style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>Domain Awareness</p>
                <div>{skills.domain_awareness.map(s => <SkillTag key={s} label={s} color="amber" />)}</div>
              </div>
            )}

            <div style={{ marginTop: 16, padding: '10px 14px', background: 'var(--bg-surface-2)', borderRadius: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Sparkles size={14} color="var(--accent)" />
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                <strong>{allSkills.length}</strong> skills will be matched against your resume
              </span>
            </div>
          </div>
        )}

        {/* Step 4: Analyze button */}
        {loading ? (
          <div className="pf-fade-up" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{
              display: "flex", alignItems: "center", justifyContent: "center", gap: 12,
              padding: '20px', color: "var(--accent)", fontWeight: 600, fontSize: 14,
              background: 'var(--bg-surface)', border: '1px solid var(--border)',
              borderRadius: 14,
            }}>
              <Loader2 size={20} style={{ animation: "spin 0.8s linear infinite" }} />
              AI is analysing your resume…
            </div>
            <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 24 }}>
              <div className="pf-skeleton" style={{ height: 16, width: "60%", marginBottom: 12 }} />
              <div className="pf-skeleton" style={{ height: 12, width: "100%", marginBottom: 8 }} />
              <div className="pf-skeleton" style={{ height: 12, width: "80%" }} />
            </div>
          </div>
        ) : (
          <button type="submit" className="pf-btn-primary pf-fade-up pf-fade-up-delay-3"
            disabled={!resume || !skills}
            style={{
              width: "100%", justifyContent: "center", padding: 15, fontSize: 15,
              borderRadius: 10, fontWeight: 700,
              opacity: (!resume || !skills) ? 0.4 : 1,
              cursor: (!resume || !skills) ? "not-allowed" : "pointer",
              background: (!resume || !skills) ? 'var(--bg-surface-3)' : 'linear-gradient(135deg, var(--accent), var(--accent-dark))',
              boxShadow: (!resume || !skills) ? 'none' : '0 2px 8px rgba(37,99,235,0.25)',
              color: (!resume || !skills) ? 'var(--text-muted)' : '#fff',
              border: 'none',
            }}>
            <UploadIcon size={18} />
            Analyse with AI
          </button>
        )}
      </form>
    </div>
  );
}
