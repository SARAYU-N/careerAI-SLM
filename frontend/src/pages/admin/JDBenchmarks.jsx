import { useState, useEffect } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import ConfirmModal from '../../components/shared/ConfirmModal';
import { Plus, Trash2, ChevronDown, ChevronUp, Loader2, FileText, Briefcase, AlertCircle, Users, ChevronRight } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import { useNavigate } from 'react-router-dom';

function SkillPill({ label, variant = 'required' }) {
  const colors = {
    required: { bg: 'var(--accent-light)', color: 'var(--accent)', border: 'var(--accent)' },
    nice:     { bg: 'var(--green-light)',  color: 'var(--green)',   border: 'var(--green)' },
  };
  const c = colors[variant];
  return (
    <span style={{ display: 'inline-block', padding: '2px 10px', borderRadius: 100, fontSize: 12, fontWeight: 500, background: c.bg, color: c.color, border: `1px solid ${c.border}20`, marginRight: 6, marginBottom: 6 }}>
      {label}
    </span>
  );
}

const matchColor = pct => pct >= 75 ? '#059669' : pct >= 45 ? '#D97706' : '#DC2626';
const matchBg    = pct => pct >= 75 ? '#ECFDF5' : pct >= 45 ? '#FFFBEB' : '#FEF2F2';

function BenchmarkCard({ benchmark, onDelete, navigate }) {
  const [open,         setOpen]         = useState(false);
  const [deleting,     setDeleting]     = useState(false);
  const [showMatches,  setShowMatches]  = useState(false);
  const [matches,      setMatches]      = useState(null);
  const [loadingMatch, setLoadingMatch] = useState(false);

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const handleDelete = async () => {
    setShowDeleteConfirm(false);
    setDeleting(true);
    try {
      await axios.delete(`/api/admin/jd-benchmarks/${benchmark.id}`);
      toast.success('Benchmark deleted');
      onDelete(benchmark.id);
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
      const res = await axios.get(`/api/admin/jd-benchmarks/${benchmark.id}/employee-matches`);
      setMatches(res.data);
      setShowMatches(true);
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to load matches');
    } finally {
      setLoadingMatch(false);
    }
  };

  return (
    <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', marginBottom: 12, overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '16px 20px', cursor: 'pointer' }} onClick={() => setOpen(o => !o)}>
        <div style={{ width: 40, height: 40, borderRadius: 'var(--radius-md)', background: 'var(--accent-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Briefcase size={18} style={{ color: 'var(--accent)' }} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 2 }}>{benchmark.role}</p>
          <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {benchmark.required_skills?.length || 0} required · {benchmark.nice_to_have_skills?.length || 0} nice-to-have
            {benchmark.experience_years > 0 && ` · ${benchmark.experience_years}+ yrs`}
          </p>
        </div>
        <button
          onClick={handleFindMatches}
          disabled={loadingMatch}
          style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '6px 12px', background: showMatches ? '#E0F2FE' : 'var(--bg-subtle,#F8FAFC)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', cursor: 'pointer', color: '#0EA5E9', fontSize: 12, fontWeight: 600 }}
        >
          {loadingMatch ? <Loader2 size={12} style={{ animation: 'spin 0.8s linear infinite' }} /> : <Users size={12} />}
          {loadingMatch ? 'Loading…' : showMatches ? 'Hide Matches' : 'Find Matches'}
        </button>
        <button
          onClick={(e) => { e.stopPropagation(); setShowDeleteConfirm(true); }}
          disabled={deleting}
          style={{ padding: '6px 10px', background: 'var(--red-light)', border: '1px solid rgba(192,57,43,0.2)', borderRadius: 'var(--radius-md)', cursor: 'pointer', color: 'var(--red)', display: 'flex', alignItems: 'center', gap: 4, fontSize: 12 }}
        >
          {deleting ? <Loader2 size={13} style={{ animation: 'spin 0.8s linear infinite' }} /> : <Trash2 size={13} />}
        </button>
        {open ? <ChevronUp size={16} style={{ color: 'var(--text-muted)', flexShrink: 0 }} /> : <ChevronDown size={16} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />}
      </div>

      {/* Skills panel */}
      {open && (
        <div style={{ padding: '0 20px 20px', borderTop: '1px solid var(--border)' }}>
          {benchmark.required_skills?.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <p style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--text-muted)', marginBottom: 8 }}>Required Skills</p>
              <div>{benchmark.required_skills.map(s => <SkillPill key={s} label={s} variant="required" />)}</div>
            </div>
          )}
          {benchmark.nice_to_have_skills?.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <p style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--text-muted)', marginBottom: 8 }}>Nice-to-Have Skills</p>
              <div>{benchmark.nice_to_have_skills.map(s => <SkillPill key={s} label={s} variant="nice" />)}</div>
            </div>
          )}
          <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 14 }}>
            Added {benchmark.created_at ? new Date(benchmark.created_at).toLocaleDateString() : '—'}
          </p>
        </div>
      )}

      {/* Employee matches panel */}
      {showMatches && matches && (
        <div style={{ borderTop: '1px solid var(--border)', padding: '16px 20px' }}>
          {/* Summary row */}
          <div style={{ display: 'flex', gap: 14, marginBottom: 16, flexWrap: 'wrap' }}>
            {[
              { label: 'Total Employees', value: matches.total_employees, color: '#0EA5E9' },
              { label: 'Strong Match (75%+)', value: matches.strong_matches, color: '#059669' },
              { label: 'Partial Match (45%+)', value: matches.partial_matches, color: '#D97706' },
              { label: 'Significant Gaps', value: matches.weak_matches, color: '#DC2626' },
            ].map(s => (
              <div key={s.label} style={{ background: 'var(--bg-subtle,#F8FAFC)', border: '1px solid var(--border)', borderRadius: 10, padding: '10px 14px', minWidth: 120 }}>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800, color: s.color }}>{s.value}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{s.label}</div>
              </div>
            ))}
          </div>

          {/* Ranked employee list */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 360, overflowY: 'auto' }}>
            {(matches.matches || []).map(m => {
              const initials = (m.full_name || 'U').split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
              return (
                <div key={m.user_id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', background: 'var(--bg-subtle,#F8FAFC)', border: '1px solid var(--border)', borderRadius: 10 }}>
                  <div style={{ width: 34, height: 34, borderRadius: '50%', background: 'linear-gradient(135deg,#0EA5E9,#6366F1)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, flexShrink: 0 }}>{initials}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 1 }}>{m.full_name}</p>
                    <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>{m.email}</p>
                  </div>
                  <div style={{ textAlign: 'center', minWidth: 60 }}>
                    <span style={{ fontWeight: 700, fontSize: 13, color: matchColor(m.match_pct), background: matchBg(m.match_pct), padding: '3px 9px', borderRadius: 99 }}>{m.match_pct}%</span>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>{m.readiness_label}</div>
                  </div>
                  <button
                    onClick={() => navigate(`/admin/users/${m.user_id}`)}
                    style={{ display: 'flex', alignItems: 'center', gap: 3, color: '#0EA5E9', fontSize: 11, fontWeight: 600, background: 'none', border: '1px solid #BAE6FD', borderRadius: 7, padding: '5px 10px', cursor: 'pointer' }}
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
        title="Delete Benchmark?"
        message={`The benchmark for "${benchmark.role}" will be permanently removed.`}
        variant="danger"
        confirmLabel="Delete"
        onClose={() => setShowDeleteConfirm(false)}
        onConfirm={handleDelete}
      />
    </div>
  );
}

export default function JDBenchmarks() {
  const navigate = useNavigate();
  const [benchmarks, setBenchmarks] = useState([]);
  const [loading, setLoading]       = useState(true);
  const [error, setError]           = useState(null);
  const [showForm, setShowForm]     = useState(false);
  const [role, setRole]             = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await axios.get('/api/admin/jd-benchmarks');
      setBenchmarks(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setError(err?.response?.data?.detail || 'Failed to load benchmarks');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!role.trim())        { toast.error('Role is required');                  return; }
    if (!description.trim()) { toast.error('Role requirements text is required'); return; }
    setSubmitting(true);
    try {
      const res = await axios.post('/api/admin/jd-benchmarks', { role: role.trim(), description: description.trim() });
      setBenchmarks(prev => [res.data, ...prev]);
      setRole('');
      setDescription('');
      setShowForm(false);
      toast.success(`Benchmark for "${res.data.role}" created — ${res.data.required_skills?.length || 0} skills extracted`);
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to create benchmark');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = (id) => setBenchmarks(prev => prev.filter(b => b.id !== id));

  return (
    <AdminLayout>
      <div style={{ maxWidth: 860, margin: '0 auto' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 28, flexWrap: 'wrap', gap: 16 }}>
          <div>
            <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Role Benchmarks</h1>
            <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>Define role or project skill requirements to benchmark employees and identify gaps.</p>
          </div>
          <button
            onClick={() => setShowForm(s => !s)}
            style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 18px', background: 'var(--accent)', border: 'none', borderRadius: 'var(--radius-md)', color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
          >
            <Plus size={15} /> {showForm ? 'Cancel' : 'New Benchmark'}
          </button>
        </div>

        {/* Create Form */}
        {showForm && (
          <form onSubmit={handleCreate} style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 24, marginBottom: 24 }}>
            <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 16 }}>New Role Benchmark</p>
            <div style={{ marginBottom: 14 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>Target Role</label>
              <input
                className="pf-input"
                value={role}
                onChange={e => setRole(e.target.value)}
                placeholder="e.g. Senior Backend Engineer"
              />
            </div>
            <div style={{ marginBottom: 18 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>Role Requirements / Expected Skills</label>
              <textarea
                className="pf-textarea"
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Describe what this role needs — list the skills, technologies, experience level, and domain knowledge expected. AI will extract and structure them automatically."
                rows={8}
              />
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="submit"
                disabled={submitting}
                style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 20px', background: 'var(--accent)', border: 'none', borderRadius: 'var(--radius-md)', color: '#fff', fontSize: 13, fontWeight: 600, cursor: submitting ? 'not-allowed' : 'pointer', opacity: submitting ? 0.7 : 1 }}
              >
                {submitting ? <><Loader2 size={14} style={{ animation: 'spin 0.8s linear infinite' }} /> Extracting Skills…</> : <><FileText size={14} /> Create Benchmark</>}
              </button>
              <button type="button" onClick={() => setShowForm(false)} className="pf-btn-secondary" style={{ fontSize: 13 }}>Cancel</button>
            </div>
          </form>
        )}

        {/* Error */}
        {error && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', background: 'var(--red-light)', border: '1px solid rgba(192,57,43,0.2)', borderRadius: 'var(--radius-md)', marginBottom: 20, color: 'var(--red)', fontSize: 14 }}>
            <AlertCircle size={16} /> {error}
          </div>
        )}

        {/* List */}
        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '60px 0' }}>
            <Loader2 size={28} style={{ animation: 'spin 0.8s linear infinite', color: 'var(--accent)' }} />
          </div>
        ) : benchmarks.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--text-muted)' }}>
            <Briefcase size={40} style={{ marginBottom: 12, opacity: 0.4 }} />
            <p style={{ fontSize: 15, fontWeight: 500 }}>No benchmarks yet</p>
            <p style={{ fontSize: 13, marginTop: 4 }}>Create your first role benchmark to start comparing employee skills.</p>
          </div>
        ) : (
          benchmarks.map(b => <BenchmarkCard key={b.id} benchmark={b} onDelete={handleDelete} navigate={navigate} />)
        )}
      </div>
    </AdminLayout>
  );
}
