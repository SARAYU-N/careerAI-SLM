import { useState, useEffect } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import ConfirmModal from '../../components/shared/ConfirmModal';
import {
  Plus, Trash2, ChevronDown, ChevronUp, Loader2, Briefcase,
  AlertCircle, Users, ChevronRight, X,
} from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import { useNavigate } from 'react-router-dom';

const SENIORITY_OPTIONS = ['junior', 'mid', 'senior', 'lead'];

const matchColor = pct => pct >= 75 ? '#059669' : pct >= 45 ? '#D97706' : '#DC2626';
const matchBg = pct => pct >= 75 ? '#ECFDF5' : pct >= 45 ? '#FFFBEB' : '#FEF2F2';

function SkillPill({ label, variant = 'required' }) {
  const colors = {
    required: { bg: 'var(--accent-light)', color: 'var(--accent)', border: 'var(--accent)' },
    nice: { bg: 'var(--green-light)', color: 'var(--green)', border: 'var(--green)' },
  };
  const c = colors[variant];
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 4,
      padding: '3px 10px', borderRadius: 100, fontSize: 12, fontWeight: 500,
      background: c.bg, color: c.color, border: `1px solid ${c.border}20`,
      marginRight: 6, marginBottom: 6,
    }}>
      {label}
    </span>
  );
}

function SkillInput({ skills, onChange, allSkills }) {
  const [input, setInput] = useState('');
  const [suggestions, setSuggestions] = useState([]);

  useEffect(() => {
    if (input.length < 2) { setSuggestions([]); return; }
    const lower = input.toLowerCase();
    const existing = new Set(skills.map(s => s.toLowerCase()));
    setSuggestions(
      allSkills
        .filter(s => s.toLowerCase().includes(lower) && !existing.has(s.toLowerCase()))
        .slice(0, 6)
    );
  }, [input, allSkills, skills]);

  const add = (raw) => {
    const parts = raw.split(',').map(s => s.trim()).filter(Boolean);
    if (!parts.length) return;
    const existing = new Set(skills.map(s => s.toLowerCase()));
    const newSkills = [];
    for (const p of parts) {
      if (!existing.has(p.toLowerCase())) {
        newSkills.push(p);
        existing.add(p.toLowerCase());
      }
    }
    if (newSkills.length) onChange([...skills, ...newSkills]);
    setInput('');
    setSuggestions([]);
  };

  const remove = (idx) => onChange(skills.filter((_, i) => i !== idx));

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: skills.length ? 10 : 0 }}>
        {skills.map((s, i) => (
          <span key={i} style={{
            display: 'inline-flex', alignItems: 'center', gap: 4,
            padding: '4px 10px', borderRadius: 100, fontSize: 12, fontWeight: 500,
            background: 'var(--accent-light)', color: 'var(--accent)',
            border: '1px solid rgba(37,99,235,0.15)',
          }}>
            {s}
            <button onClick={() => remove(i)} style={{
              background: 'none', border: 'none', cursor: 'pointer', color: 'var(--accent)',
              padding: 0, display: 'flex', opacity: 0.6,
            }}>
              <X size={12} />
            </button>
          </span>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 8, position: 'relative' }}>
        <div style={{ flex: 1, position: 'relative' }}>
          <input
            className="pf-input"
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(input); } }}
            placeholder="Type skills (comma-separated) and press Enter…"
          />
          {suggestions.length > 0 && (
            <div style={{
              position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 20,
              background: 'var(--bg-surface)', border: '1px solid var(--border)',
              borderRadius: 8, marginTop: 4, boxShadow: 'var(--shadow-lg)',
              maxHeight: 180, overflowY: 'auto',
            }}>
              {suggestions.map(s => (
                <div key={s} onClick={() => add(s)} style={{
                  padding: '8px 12px', fontSize: 13, cursor: 'pointer',
                  color: 'var(--text-primary)', transition: 'background 0.1s',
                }}
                  onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-surface-2)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                >
                  {s}
                </div>
              ))}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => add(input)}
          className="pf-btn-primary"
          style={{ padding: '8px 14px', fontSize: 12 }}
        >
          Add
        </button>
      </div>
    </div>
  );
}

function ProjectCard({ project, onDelete, navigate }) {
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showMatches, setShowMatches] = useState(false);
  const [matches, setMatches] = useState(null);
  const [loadingMatch, setLoadingMatch] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const handleDelete = async () => {
    setShowDeleteConfirm(false);
    setDeleting(true);
    try {
      await axios.delete(`/api/admin/project-readiness/${project.id}`);
      toast.success('Project deleted');
      onDelete(project.id);
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to delete');
    } finally {
      setDeleting(false);
    }
  };

  const handleFindMatches = async (e) => {
    e.stopPropagation();
    if (matches) { setShowMatches(s => !s); return; }
    setLoadingMatch(true);
    try {
      const res = await axios.get(`/api/admin/project-readiness/${project.id}/talent-match`);
      setMatches(res.data);
      setShowMatches(true);
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to load matches');
    } finally {
      setLoadingMatch(false);
    }
  };

  const reqSkills = project.required_skills || [];
  const niceSkills = project.nice_to_have_skills || [];
  const deptLabel = project.department_name || '';

  return (
    <div style={{
      background: 'var(--bg-surface)', border: '1px solid var(--border)',
      borderRadius: 'var(--radius-lg)', marginBottom: 12, overflow: 'hidden',
    }}>
      <div
        style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '16px 20px', cursor: 'pointer' }}
        onClick={() => setOpen(o => !o)}
      >
        <div style={{
          width: 40, height: 40, borderRadius: 'var(--radius-md)',
          background: 'var(--accent-light)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
        }}>
          <Briefcase size={18} style={{ color: 'var(--accent)' }} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 2 }}>
            {project.title}
          </p>
          <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {reqSkills.length} required skills
            {niceSkills.length > 0 && ` · ${niceSkills.length} nice-to-have`}
            {project.seniority_level && ` · ${project.seniority_level}`}
            {deptLabel && ` · ${deptLabel}`}
          </p>
        </div>
        <span style={{
          fontSize: 11, fontWeight: 600, textTransform: 'uppercase',
          padding: '3px 10px', borderRadius: 99, letterSpacing: '0.04em',
          background: project.status === 'open' ? 'var(--green-light)' : 'var(--bg-surface-3)',
          color: project.status === 'open' ? 'var(--green)' : 'var(--text-muted)',
        }}>
          {project.status || 'open'}
        </span>
        <button
          onClick={handleFindMatches}
          disabled={loadingMatch}
          style={{
            display: 'flex', alignItems: 'center', gap: 5,
            padding: '6px 12px',
            background: showMatches ? '#E0F2FE' : 'var(--bg-surface-2)',
            border: '1px solid var(--border)', borderRadius: 'var(--radius-md)',
            cursor: 'pointer', color: '#0EA5E9', fontSize: 12, fontWeight: 600,
          }}
        >
          {loadingMatch
            ? <Loader2 size={12} style={{ animation: 'spin 0.8s linear infinite' }} />
            : <Users size={12} />
          }
          {loadingMatch ? 'Loading…' : showMatches ? 'Hide Matches' : 'Find Talent'}
        </button>
        <button
          onClick={(e) => { e.stopPropagation(); setShowDeleteConfirm(true); }}
          disabled={deleting}
          style={{
            padding: '6px 10px', background: 'var(--red-light)',
            border: '1px solid rgba(192,57,43,0.2)', borderRadius: 'var(--radius-md)',
            cursor: 'pointer', color: 'var(--red)', display: 'flex', alignItems: 'center',
          }}
        >
          {deleting
            ? <Loader2 size={13} style={{ animation: 'spin 0.8s linear infinite' }} />
            : <Trash2 size={13} />
          }
        </button>
        {open
          ? <ChevronUp size={16} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
          : <ChevronDown size={16} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
        }
      </div>

      {open && (
        <div style={{ padding: '0 20px 20px', borderTop: '1px solid var(--border)' }}>
          {project.description && (
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5, marginTop: 14, marginBottom: 14 }}>
              {project.description}
            </p>
          )}
          {reqSkills.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <p style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--text-muted)', marginBottom: 8 }}>
                Required Skills
              </p>
              <div>{reqSkills.map((s, i) => <SkillPill key={i} label={typeof s === 'string' ? s : s.name} variant="required" />)}</div>
            </div>
          )}
          {niceSkills.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <p style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--text-muted)', marginBottom: 8 }}>
                Nice-to-Have Skills
              </p>
              <div>{niceSkills.map(s => <SkillPill key={s} label={s} variant="nice" />)}</div>
            </div>
          )}
          <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 14 }}>
            Created {project.created_at ? new Date(project.created_at).toLocaleDateString() : '—'}
          </p>
        </div>
      )}

      {showMatches && matches && (
        <div style={{ borderTop: '1px solid var(--border)', padding: '16px 20px' }}>
          <div style={{ display: 'flex', gap: 14, marginBottom: 16, flexWrap: 'wrap' }}>
            {[
              { label: 'Total Employees', value: matches.total_employees, color: '#0EA5E9' },
              { label: 'Ready (75%+)', value: matches.strong_matches, color: '#059669' },
              { label: 'Developing (45%+)', value: matches.partial_matches, color: '#D97706' },
              { label: 'Not Ready', value: matches.weak_matches, color: '#DC2626' },
            ].map(s => (
              <div key={s.label} style={{
                background: 'var(--bg-surface-2)', border: '1px solid var(--border)',
                borderRadius: 10, padding: '10px 14px', minWidth: 120,
              }}>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800, color: s.color }}>{s.value}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{s.label}</div>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 420, overflowY: 'auto' }}>
            {(matches.matches || []).map(m => {
              const initials = (m.full_name || 'U').split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
              return (
                <div key={m.user_id} style={{
                  display: 'flex', alignItems: 'center', gap: 12,
                  padding: '10px 14px', background: 'var(--bg-surface-2)',
                  border: '1px solid var(--border)', borderRadius: 10,
                }}>
                  <div style={{
                    width: 34, height: 34, borderRadius: '50%',
                    background: 'linear-gradient(135deg,#0EA5E9,#6366F1)', color: '#fff',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 11, fontWeight: 700, flexShrink: 0,
                  }}>{initials}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 1 }}>{m.full_name}</p>
                    <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {m.email}
                      {m.exam_avg != null && ` · Exam avg: ${m.exam_avg}%`}
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: 3, flexShrink: 0 }}>
                    {(m.skill_breakdown || []).slice(0, 8).map((sb, i) => (
                      <div key={i} title={`${sb.skill}: ${sb.has_skill ? 'Has' : 'Missing'}`} style={{
                        width: 8, height: 8, borderRadius: '50%',
                        background: sb.has_skill ? '#059669' : '#DC2626',
                      }} />
                    ))}
                  </div>
                  <div style={{ textAlign: 'center', minWidth: 60 }}>
                    <span style={{
                      fontWeight: 700, fontSize: 13,
                      color: matchColor(m.match_pct), background: matchBg(m.match_pct),
                      padding: '3px 9px', borderRadius: 99,
                    }}>{m.match_pct}%</span>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>{m.readiness_label}</div>
                  </div>
                  <button
                    onClick={() => navigate(`/admin/users/${m.user_id}`)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 3,
                      color: '#0EA5E9', fontSize: 11, fontWeight: 600,
                      background: 'none', border: '1px solid #BAE6FD',
                      borderRadius: 7, padding: '5px 10px', cursor: 'pointer',
                    }}
                    onMouseEnter={e => e.currentTarget.style.background = '#E0F2FE'}
                    onMouseLeave={e => e.currentTarget.style.background = 'none'}
                  >
                    Profile <ChevronRight size={11} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <ConfirmModal
        open={showDeleteConfirm}
        title="Delete Project?"
        message={`"${project.title}" will be permanently removed.`}
        variant="danger"
        confirmLabel="Delete"
        onClose={() => setShowDeleteConfirm(false)}
        onConfirm={handleDelete}
      />
    </div>
  );
}


export default function ProjectReadiness() {
  const navigate = useNavigate();
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showForm, setShowForm] = useState(false);

  // Form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [requiredSkills, setRequiredSkills] = useState([]);
  const [niceToHave, setNiceToHave] = useState('');
  const [seniority, setSeniority] = useState('mid');
  const [departmentId, setDepartmentId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Lookups
  const [allSkills, setAllSkills] = useState([]);
  const [departments, setDepartments] = useState([]);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await axios.get('/api/admin/project-readiness');
      setProjects(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setError(err?.response?.data?.detail || 'Failed to load projects');
    } finally {
      setLoading(false);
    }
  };

  const loadLookups = async () => {
    try {
      const skillsRes = await axios.get('/api/admin/skills/all');
      setAllSkills((skillsRes.data || []).map(s => s._id || s.name || s));
    } catch (e) {
      console.warn('Failed to load skills:', e);
    }
    try {
      const deptRes = await axios.get('/api/departments');
      const depts = deptRes.data?.departments || deptRes.data || [];
      setDepartments(Array.isArray(depts) ? depts : []);
    } catch (e) {
      console.warn('Failed to load departments:', e);
    }
  };

  useEffect(() => { load(); loadLookups(); }, []);

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setRequiredSkills([]);
    setNiceToHave('');
    setSeniority('mid');
    setDepartmentId('');
  };

  const fillExample = () => {
    setTitle('Customer Portal v2');
    setDescription('Full-stack rebuild of the customer self-service portal with React frontend and Node.js microservices backend. Includes payment integration and real-time notifications.');
    setRequiredSkills(['React', 'Node.js', 'TypeScript', 'REST APIs', 'PostgreSQL']);
    setNiceToHave('Docker, Kubernetes, Redis');
    setSeniority('senior');
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!title.trim()) { toast.error('Project title is required'); return; }
    if (requiredSkills.length === 0) { toast.error('Add at least one required skill'); return; }
    setSubmitting(true);
    try {
      const res = await axios.post('/api/admin/project-readiness', {
        title: title.trim(),
        description: description.trim(),
        required_skills: requiredSkills,
        nice_to_have_skills: niceToHave.split(',').map(s => s.trim()).filter(Boolean),
        seniority_level: seniority,
        department_id: departmentId,
      });
      setProjects(prev => [res.data, ...prev]);
      resetForm();
      setShowForm(false);
      toast.success(`Project "${res.data.title}" created with ${res.data.required_skills?.length || 0} required skills`);
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to create project');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = (id) => setProjects(prev => prev.filter(p => p.id !== id));

  return (
    <AdminLayout>
      <div style={{ maxWidth: 900, margin: '0 auto' }}>
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          marginBottom: 28, flexWrap: 'wrap', gap: 16,
        }}>
          <div>
            <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700, marginBottom: 4 }}>
              Project Readiness
            </h1>
            <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
              Define project skill requirements and find the best-fit talent in your organisation.
            </p>
          </div>
          <button
            onClick={() => { setShowForm(s => !s); if (showForm) resetForm(); }}
            className="pf-btn-primary"
            style={{ padding: '10px 18px', fontSize: 13 }}
          >
            <Plus size={15} /> {showForm ? 'Cancel' : 'New Project'}
          </button>
        </div>

        {/* Create form */}
        {showForm && (
          <form onSubmit={handleCreate} style={{
            background: 'var(--bg-surface)', border: '1px solid var(--border)',
            borderRadius: 'var(--radius-lg)', padding: 24, marginBottom: 24,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
              <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>
                New Project Requirements
              </p>
              <button
                type="button"
                onClick={fillExample}
                className="pf-btn-ghost"
                style={{ fontSize: 11, padding: '4px 10px', color: 'var(--accent)' }}
              >
                Fill Example
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 14, marginBottom: 14 }}>
              <div>
                <label className="pf-form-label">Project Title *</label>
                <input
                  className="pf-input"
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  placeholder="e.g. Customer Portal v2"
                />
              </div>
              <div>
                <label className="pf-form-label">Department</label>
                <select
                  className="pf-input"
                  value={departmentId}
                  onChange={e => setDepartmentId(e.target.value)}
                >
                  <option value="">All Departments</option>
                  {departments.map(d => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="pf-form-label">Seniority Level</label>
                <select className="pf-input" value={seniority} onChange={e => setSeniority(e.target.value)}>
                  {SENIORITY_OPTIONS.map(s => (
                    <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ marginBottom: 14 }}>
              <label className="pf-form-label">Description</label>
              <textarea
                className="pf-textarea"
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Describe the project scope, goals, and context…"
                rows={3}
              />
            </div>

            <div style={{ marginBottom: 14 }}>
              <label className="pf-form-label">Required Skills *</label>
              <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 8 }}>
                Type skills (comma-separated) and press Enter or click Add.
              </p>
              <SkillInput skills={requiredSkills} onChange={setRequiredSkills} allSkills={allSkills} />
            </div>

            <div style={{ marginBottom: 18 }}>
              <label className="pf-form-label">Nice-to-Have Skills</label>
              <input
                className="pf-input"
                value={niceToHave}
                onChange={e => setNiceToHave(e.target.value)}
                placeholder="Comma-separated, e.g. Docker, Kubernetes, Terraform"
              />
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="submit"
                disabled={submitting}
                className="pf-btn-primary"
                style={{ padding: '10px 20px', fontSize: 13, opacity: submitting ? 0.7 : 1 }}
              >
                {submitting
                  ? <><Loader2 size={14} style={{ animation: 'spin 0.8s linear infinite' }} /> Creating…</>
                  : <><Briefcase size={14} /> Create Project</>
                }
              </button>
              <button
                type="button"
                onClick={() => { setShowForm(false); resetForm(); }}
                className="pf-btn-secondary"
                style={{ fontSize: 13 }}
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Error */}
        {error && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: 10,
            padding: '12px 16px', background: 'var(--red-light)',
            border: '1px solid rgba(192,57,43,0.2)', borderRadius: 'var(--radius-md)',
            marginBottom: 20, color: 'var(--red)', fontSize: 14,
          }}>
            <AlertCircle size={16} /> {error}
          </div>
        )}

        {/* Project list */}
        {loading ? (
          <div className="pf-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {[1, 2, 3].map(i => (
              <div key={i} style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 16 }}>
                <div className="pf-skeleton" style={{ width: 40, height: 40, borderRadius: 'var(--radius-md)' }} />
                <div style={{ flex: 1 }}>
                  <div className="pf-skeleton" style={{ height: 16, width: `${45 + i * 10}%`, marginBottom: 8 }} />
                  <div className="pf-skeleton" style={{ height: 11, width: `${30 + i * 8}%` }} />
                </div>
                <div className="pf-skeleton" style={{ width: 60, height: 24, borderRadius: 99 }} />
                <div className="pf-skeleton" style={{ width: 90, height: 30, borderRadius: 'var(--radius-md)' }} />
              </div>
            ))}
          </div>
        ) : projects.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--text-muted)' }}>
            <Briefcase size={40} style={{ marginBottom: 12, opacity: 0.4 }} />
            <p style={{ fontSize: 15, fontWeight: 500 }}>No projects yet</p>
            <p style={{ fontSize: 13, marginTop: 4 }}>
              Create your first project to define skill requirements and discover matching talent.
            </p>
          </div>
        ) : (
          projects.map(p => (
            <ProjectCard key={p.id} project={p} onDelete={handleDelete} navigate={navigate} />
          ))
        )}
      </div>
    </AdminLayout>
  );
}
