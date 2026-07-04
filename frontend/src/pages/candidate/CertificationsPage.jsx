import React, { useState, useEffect } from "react";
import axios from "axios";
import {
  Award, Upload, Clock, CheckCircle, AlertCircle,
  X, FileText, ExternalLink, Link2, Image, Trash2,
} from "lucide-react";
import { toast } from "sonner";

const MAX_CERTS = 5;

const fmtDate = ts => {
  try { return ts ? new Date(ts).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—"; }
  catch { return "—"; }
};

function CertCard({ cert, onDelete }) {
  const hasUrl = !!cert.certificate_url;
  const hasFile = !!cert.original_filename;
  const isImage = cert.mime_type?.startsWith("image/");

  return (
    <div style={{
      display: "flex", alignItems: "stretch", gap: 0,
      background: "var(--bg-surface-2)", borderRadius: 12,
      border: "1px solid var(--border)", overflow: "hidden",
      transition: "border-color 0.15s, box-shadow 0.15s",
    }}
      onMouseEnter={e => { e.currentTarget.style.borderColor = "var(--border-md)"; e.currentTarget.style.boxShadow = "var(--shadow-md)"; }}
      onMouseLeave={e => { e.currentTarget.style.borderColor = "var(--border)"; e.currentTarget.style.boxShadow = "none"; }}
    >
      {/* Left accent bar */}
      <div style={{ width: 4, background: "linear-gradient(180deg, var(--amber), var(--accent))", flexShrink: 0 }} />

      {/* Content */}
      <div style={{ flex: 1, padding: "14px 16px", minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
          <Award size={15} color="var(--amber)" style={{ flexShrink: 0 }} />
          <p style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>
            {cert.title}
          </p>
          {hasUrl && (
            <a href={cert.certificate_url} target="_blank" rel="noopener noreferrer"
              style={{
                display: "inline-flex", alignItems: "center", gap: 4,
                fontSize: 11, fontWeight: 600, color: "var(--accent)",
                background: "var(--accent-light)", padding: "3px 10px",
                borderRadius: 99, textDecoration: "none", flexShrink: 0,
                border: "1px solid rgba(37,99,235,0.1)",
              }}
              onClick={e => e.stopPropagation()}
            >
              <ExternalLink size={10} /> View
            </a>
          )}
        </div>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
          {cert.issued_by && (
            <span style={{ fontSize: 11, color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 3 }}>
              by {cert.issued_by}
            </span>
          )}
          {cert.issue_date && (
            <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{cert.issue_date}</span>
          )}
          {hasFile && (
            <span style={{
              fontSize: 10, fontWeight: 600, color: "var(--text-muted)",
              background: "var(--bg-surface)", padding: "2px 8px",
              borderRadius: 5, display: "flex", alignItems: "center", gap: 3,
              border: "1px solid var(--border)",
            }}>
              {isImage ? <Image size={9} /> : <FileText size={9} />}
              {cert.original_filename}
            </span>
          )}
          {hasUrl && !hasFile && (
            <span style={{
              fontSize: 10, fontWeight: 600, color: "var(--accent)",
              background: "var(--accent-light)", padding: "2px 8px",
              borderRadius: 5, display: "flex", alignItems: "center", gap: 3,
            }}>
              <Link2 size={9} /> Link
            </span>
          )}
        </div>
      </div>

      {/* Delete */}
      <button
        onClick={() => onDelete(cert._id)}
        title="Delete certificate"
        style={{
          display: "flex", alignItems: "center", justifyContent: "center",
          padding: "0 14px", background: "none", border: "none",
          cursor: "pointer", color: "var(--text-muted)",
          transition: "color 0.15s, background 0.15s",
          borderLeft: "1px solid var(--border)",
        }}
        onMouseEnter={e => { e.currentTarget.style.color = "var(--red)"; e.currentTarget.style.background = "var(--red-light)"; }}
        onMouseLeave={e => { e.currentTarget.style.color = "var(--text-muted)"; e.currentTarget.style.background = "none"; }}
      >
        <Trash2 size={14} />
      </button>
    </div>
  );
}


export default function CertificationsPage() {
  const [certRequests, setCertRequests] = useState([]);
  const [certs, setCerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(null);

  const initForm = { open: false, title: "", issued_by: "", issue_date: "", certificate_url: "", file: null, loading: false };
  const [certForm, setCertForm] = useState(initForm);
  const certInputRef = React.useRef(null);

  const load = async () => {
    setLoading(true);
    try {
      const [reqRes, certRes] = await Promise.allSettled([
        axios.get("/api/candidate/certification-requests"),
        axios.get("/api/candidate/certificates"),
      ]);
      if (reqRes.status === "fulfilled") setCertRequests(reqRes.value.data?.data ?? []);
      if (certRes.status === "fulfilled") setCerts(certRes.value.data?.data ?? []);
    } catch { /* ignore */ }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const pendingCount = certRequests.filter(r => r.status === "pending").length;
  const submittedCount = certRequests.filter(r => r.status === "submitted").length;
  const atLimit = certs.length >= MAX_CERTS;

  const handleRequestUpload = async (requestId, courseName, file) => {
    setUploading(requestId);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("title", courseName);
      const res = await axios.post(`/api/candidate/certification-requests/${requestId}/submit`, fd, { headers: { "Content-Type": "multipart/form-data" } });
      if (res.data?.success) {
        toast.success("Certificate submitted!");
        await load();
      }
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Upload failed");
    } finally {
      setUploading(null);
    }
  };

  const handleSelfUpload = async () => {
    const hasUrl = certForm.certificate_url.trim() !== "";
    const hasFile = !!certForm.file;
    if (!certForm.title.trim()) { toast.error("Title is required"); return; }
    if (!hasUrl && !hasFile) { toast.error("Provide a certificate URL or upload a file"); return; }

    setCertForm(f => ({ ...f, loading: true }));
    try {
      const fd = new FormData();
      if (certForm.file) fd.append("file", certForm.file);
      fd.append("title", certForm.title.trim());
      fd.append("issued_by", certForm.issued_by.trim());
      fd.append("issue_date", certForm.issue_date);
      fd.append("certificate_url", certForm.certificate_url.trim());
      const res = await axios.post("/api/candidate/certificates", fd, { headers: { "Content-Type": "multipart/form-data" } });
      if (res.data?.success) {
        toast.success("Certificate added!");
        setCertForm(initForm);
        await load();
      } else {
        toast.error(res.data?.message || "Failed");
        setCertForm(f => ({ ...f, loading: false }));
      }
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed to add certificate");
      setCertForm(f => ({ ...f, loading: false }));
    }
  };

  const handleDeleteCert = async (certId) => {
    try {
      await axios.delete(`/api/candidate/certificates/${certId}`);
      setCerts(prev => prev.filter(c => c._id !== certId));
      toast.success("Certificate removed");
    } catch { toast.error("Failed to delete"); }
  };

  if (loading) {
    return (
      <div style={{ maxWidth: 900, margin: "0 auto", padding: "32px 20px" }} className="pf-fade-up">
        <div className="pf-skeleton" style={{ height: 28, width: 200, marginBottom: 8 }} />
        <div className="pf-skeleton" style={{ height: 14, width: 380, marginBottom: 28 }} />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14, marginBottom: 28 }}>
          {[1, 2, 3].map(i => (
            <div key={i} style={{ background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: 14, padding: "18px 20px", display: "flex", alignItems: "center", gap: 14 }}>
              <div className="pf-skeleton" style={{ width: 42, height: 42, borderRadius: 10 }} />
              <div><div className="pf-skeleton" style={{ width: 50, height: 22, marginBottom: 6 }} /><div className="pf-skeleton" style={{ width: 90, height: 10 }} /></div>
            </div>
          ))}
        </div>
        <div style={{ background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: 14, padding: 24 }}>
          <div className="pf-skeleton" style={{ height: 16, width: 180, marginBottom: 16 }} />
          {[1, 2, 3].map(i => <div key={i} className="pf-skeleton" style={{ height: 52, borderRadius: 10, marginBottom: 10 }} />)}
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 900, margin: "0 auto", padding: "32px 20px", animation: "pf-fade-up 0.3s ease both" }}>

      {/* Header */}
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontFamily: "var(--font-display)", fontSize: 24, fontWeight: 800, color: "var(--text-primary)", marginBottom: 4 }}>Certifications</h1>
        <p style={{ fontSize: 14, color: "var(--text-muted)" }}>Add certificates via URL or file upload. Max {MAX_CERTS} certificates, 2MB per file.</p>
      </div>

      {/* Stats */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14, marginBottom: 28 }}>
        {[
          { label: "Pending Requests", value: pendingCount, color: "var(--amber)", bg: "var(--amber-light)", icon: Clock },
          { label: "Submitted", value: submittedCount, color: "var(--green)", bg: "var(--green-light)", icon: CheckCircle },
          { label: `My Certificates (${certs.length}/${MAX_CERTS})`, value: certs.length, color: "var(--purple)", bg: "var(--purple-light)", icon: Award },
        ].map(card => (
          <div key={card.label} style={{ background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: 14, padding: "16px 18px", display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ width: 38, height: 38, borderRadius: 10, background: card.bg, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              <card.icon size={17} style={{ color: card.color }} />
            </div>
            <div>
              <div style={{ fontFamily: "var(--font-display)", fontSize: 22, fontWeight: 800, color: card.color }}>{card.value}</div>
              <div style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 500 }}>{card.label}</div>
            </div>
          </div>
        ))}
      </div>

      {/* ── Section: Certification Requests ── */}
      {certRequests.length > 0 && (
        <div style={{ background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: 16, padding: 24, marginBottom: 24 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 18 }}>
            <div style={{ width: 36, height: 36, borderRadius: 9, background: "var(--purple-light)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <AlertCircle size={16} style={{ color: "var(--purple)" }} />
            </div>
            <div>
              <h2 style={{ fontFamily: "var(--font-display)", fontSize: 17, fontWeight: 700, color: "var(--text-primary)", marginBottom: 1 }}>Requested by Admin</h2>
              <p style={{ fontSize: 12, color: "var(--text-muted)" }}>Certificates your organisation has asked you to submit</p>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {certRequests.map(r => {
              const isOverdue = r.deadline && new Date(r.deadline) < new Date();
              const isSubmitted = r.status === "submitted";
              const isUpl = uploading === r.id;

              return (
                <div key={r.id} style={{
                  padding: "16px 20px", background: "var(--bg-surface-2)", borderRadius: 12,
                  border: "1px solid var(--border)", borderLeft: `4px solid ${isSubmitted ? "var(--green)" : isOverdue ? "var(--red)" : "var(--purple)"}`,
                }}>
                  <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 14 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6, flexWrap: "wrap" }}>
                        <span style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)" }}>{r.course_name}</span>
                        {r.platform && (
                          <span style={{ fontSize: 10, fontWeight: 700, color: "var(--purple)", background: "var(--purple-light)", borderRadius: 5, padding: "2px 9px" }}>{r.platform}</span>
                        )}
                        {isSubmitted && (
                          <span style={{ fontSize: 10, fontWeight: 700, color: "var(--green)", background: "var(--green-light)", borderRadius: 5, padding: "2px 9px", display: "flex", alignItems: "center", gap: 3 }}>
                            <CheckCircle size={10} /> Submitted
                          </span>
                        )}
                      </div>
                      {r.description && <p style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 6 }}>{r.description}</p>}
                      <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center" }}>
                        {r.deadline && (
                          <span style={{ fontSize: 12, color: isOverdue ? "var(--red)" : "var(--text-muted)", display: "flex", alignItems: "center", gap: 4 }}>
                            <Clock size={11} /> Deadline: {fmtDate(r.deadline)}
                            {isOverdue && !isSubmitted && (
                              <span style={{ fontSize: 9, fontWeight: 700, color: "var(--red)", background: "var(--red-light)", borderRadius: 4, padding: "1px 6px", marginLeft: 4 }}>OVERDUE</span>
                            )}
                          </span>
                        )}
                        {isSubmitted && r.submitted_at && (
                          <span style={{ fontSize: 12, color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 4 }}>
                            <CheckCircle size={11} /> Submitted {fmtDate(r.submitted_at)}
                          </span>
                        )}
                        {isSubmitted && r.submitted_filename && (
                          <span style={{ fontSize: 12, color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 4 }}>
                            <FileText size={11} /> {r.submitted_filename}
                          </span>
                        )}
                      </div>
                    </div>
                    <div style={{ flexShrink: 0 }}>
                      <input type="file" accept=".pdf,.docx,.jpg,.jpeg,.png" style={{ display: "none" }} id={`creq-${r.id}`}
                        onChange={e => { const file = e.target.files?.[0]; if (file) handleRequestUpload(r.id, r.course_name, file); e.target.value = ""; }} />
                      {!isSubmitted ? (
                        <button disabled={isUpl} onClick={() => document.getElementById(`creq-${r.id}`)?.click()} className="pf-btn-primary" style={{ fontSize: 13, padding: "9px 18px" }}>
                          <Upload size={13} /> {isUpl ? "Uploading…" : "Upload"}
                        </button>
                      ) : (
                        <button onClick={() => document.getElementById(`creq-${r.id}`)?.click()} className="pf-btn-secondary" style={{ fontSize: 12 }}>
                          Re-upload
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Section: My Certificates ── */}
      <div style={{ background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: 16, padding: 24 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 36, height: 36, borderRadius: 9, background: "var(--amber-light)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Award size={16} style={{ color: "var(--amber)" }} />
            </div>
            <div>
              <h2 style={{ fontFamily: "var(--font-display)", fontSize: 17, fontWeight: 700, color: "var(--text-primary)", marginBottom: 1 }}>My Certificates</h2>
              <p style={{ fontSize: 12, color: "var(--text-muted)" }}>
                {certs.length > 0 ? `${certs.length} of ${MAX_CERTS} slots used` : "Add certificates via URL link or file upload"}
              </p>
            </div>
          </div>
          {!atLimit && (
            <button
              onClick={() => setCertForm(f => ({ ...initForm, open: !f.open }))}
              className="pf-btn-primary"
              style={{ fontSize: 12, padding: "8px 16px" }}
            >
              <Upload size={12} /> {certForm.open ? "Cancel" : "Add Certificate"}
            </button>
          )}
        </div>

        {/* Upload form */}
        {certForm.open && (
          <div style={{ marginBottom: 18, padding: 20, background: "var(--bg-surface-2)", borderRadius: 12, border: "1px solid var(--border)" }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 14 }}>
              <div>
                <label className="pf-form-label">Certificate Title *</label>
                <input type="text" placeholder="e.g. AWS Cloud Practitioner" value={certForm.title} className="pf-input"
                  onChange={e => setCertForm(f => ({ ...f, title: e.target.value }))} />
              </div>
              <div>
                <label className="pf-form-label">Issued By</label>
                <input type="text" placeholder="e.g. Coursera, Udemy, AWS" value={certForm.issued_by} className="pf-input"
                  onChange={e => setCertForm(f => ({ ...f, issued_by: e.target.value }))} />
              </div>
            </div>

            {/* URL input — primary option */}
            <div style={{ marginBottom: 14 }}>
              <label className="pf-form-label">
                <Link2 size={11} style={{ marginRight: 4, verticalAlign: "middle" }} />
                Certificate URL (Coursera, LinkedIn, Credly, etc.)
              </label>
              <input type="url" placeholder="https://www.coursera.org/verify/..." value={certForm.certificate_url} className="pf-input"
                onChange={e => setCertForm(f => ({ ...f, certificate_url: e.target.value }))} />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 14 }}>
              <div>
                <label className="pf-form-label">Issue Date</label>
                <input type="date" value={certForm.issue_date} className="pf-input"
                  onChange={e => setCertForm(f => ({ ...f, issue_date: e.target.value }))} />
              </div>
              <div>
                <label className="pf-form-label">File (optional, max 2MB)</label>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <button type="button" onClick={() => certInputRef.current?.click()} className="pf-btn-secondary" style={{ fontSize: 12, padding: "7px 14px" }}>
                    <FileText size={12} /> Choose file
                  </button>
                  <span style={{ fontSize: 12, color: certForm.file ? "var(--text-primary)" : "var(--text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {certForm.file ? certForm.file.name : "No file"}
                  </span>
                  {certForm.file && (
                    <button type="button" onClick={() => setCertForm(f => ({ ...f, file: null }))} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", padding: 2 }}>
                      <X size={12} />
                    </button>
                  )}
                  <input ref={certInputRef} type="file" accept=".pdf,.docx,.jpg,.jpeg,.png" style={{ display: "none" }}
                    onChange={e => setCertForm(f => ({ ...f, file: e.target.files[0] || null }))} />
                </div>
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" onClick={() => setCertForm(initForm)} className="pf-btn-secondary" style={{ fontSize: 12 }}>Cancel</button>
              <button
                disabled={certForm.loading || !certForm.title.trim() || (!certForm.certificate_url.trim() && !certForm.file)}
                onClick={handleSelfUpload}
                className="pf-btn-primary"
                style={{ fontSize: 13, padding: "9px 22px", opacity: certForm.loading ? 0.7 : 1 }}
              >
                {certForm.loading ? "Adding…" : "Add Certificate"}
              </button>
            </div>
          </div>
        )}

        {/* Certificate list */}
        {certs.length === 0 ? (
          <div style={{ textAlign: "center", padding: "44px 16px" }}>
            <div style={{ width: 56, height: 56, borderRadius: 16, background: "var(--amber-light)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 14px" }}>
              <Award size={24} style={{ color: "var(--amber)" }} />
            </div>
            <p style={{ fontSize: 15, fontWeight: 600, color: "var(--text-primary)", marginBottom: 4 }}>No certificates yet</p>
            <p style={{ fontSize: 12, color: "var(--text-muted)", maxWidth: 300, margin: "0 auto" }}>
              Add your first certificate — paste a verification URL or upload a file (PDF, image).
            </p>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {certs.map(c => <CertCard key={c._id} cert={c} onDelete={handleDeleteCert} />)}
          </div>
        )}

        {/* Limit warning */}
        {atLimit && (
          <div style={{
            marginTop: 14, padding: "10px 14px", borderRadius: 8,
            background: "var(--amber-light)", border: "1px solid rgba(202,138,4,0.15)",
            display: "flex", alignItems: "center", gap: 8,
            fontSize: 12, color: "var(--amber)",
          }}>
            <AlertCircle size={14} />
            Maximum {MAX_CERTS} certificates reached. Delete an old one to add more.
          </div>
        )}
      </div>
    </div>
  );
}
