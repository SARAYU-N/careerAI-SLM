import { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import {
  Award, Plus, Clock, Users, CheckCircle, AlertCircle,
  Search, ChevronLeft, Eye, Trash2, X, Building2, Upload,
} from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import { toast } from 'sonner';

const fmtDate = ts => {
  try { return ts ? new Date(ts).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'; }
  catch { return '—'; }
};

const PLATFORMS = ['Udemy', 'Coursera', 'LinkedIn Learning', 'Pluralsight', 'Other'];

export default function AdminCertifications() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [directory, setDirectory] = useState(null);
  const [dirLoading, setDirLoading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ course_name: '', platform: 'Udemy', description: '', deadline: '', target_departments: [] });
  const [creating, setCreating] = useState(false);
  const [departments, setDepartments] = useState([]);
  const [search, setSearch] = useState('');
  const [previewCert, setPreviewCert] = useState(null);

  const loadRequests = () => {
    setLoading(true);
    axios.get('/api/admin-certifications')
      .then(r => setRequests(r.data?.data ?? []))
      .catch(() => toast.error('Failed to load certification requests'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadRequests();
    axios.get('/api/departments')
      .then(r => {
        const d = r.data?.data ?? r.data?.departments ?? r.data ?? [];
        setDepartments(Array.isArray(d) ? d : []);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!selectedRequest) { setDirectory(null); return; }
    setDirLoading(true);
    axios.get(`/api/admin-certifications/${selectedRequest}`)
      .then(r => setDirectory(r.data?.data ?? null))
      .catch(() => { toast.error('Failed to load directory'); setSelectedRequest(null); })
      .finally(() => setDirLoading(false));
  }, [selectedRequest]);

  const handleCreate = async () => {
    if (!form.course_name.trim()) { toast.error('Course name is required'); return; }
    setCreating(true);
    try {
      const payload = {
        course_name: form.course_name.trim(),
        platform: form.platform,
        description: form.description.trim(),
        deadline: form.deadline ? new Date(form.deadline).toISOString() : null,
        target_departments: form.target_departments,
      };
      const res = await axios.post('/api/admin-certifications', payload);
      if (res.data?.success) {
        toast.success(`Request created — ${res.data.data.notified} user(s) notified`);
        setShowCreate(false);
        setForm({ course_name: '', platform: 'Udemy', description: '', deadline: '', target_departments: [] });
        loadRequests();
      }
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to create request');
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Delete certification request "${name}"?`)) return;
    try {
      await axios.delete(`/api/admin-certifications/${id}`);
      toast.success('Request deleted');
      setRequests(prev => prev.filter(r => r.id !== id));
    } catch { toast.error('Failed to delete'); }
  };

  const toggleDept = (deptId) => {
    setForm(f => ({
      ...f,
      target_departments: f.target_departments.includes(deptId)
        ? f.target_departments.filter(d => d !== deptId)
        : [...f.target_departments, deptId],
    }));
  };

  const filteredDirectory = useMemo(() => {
    if (!directory?.directory) return [];
    if (!search.trim()) return directory.directory;
    const q = search.toLowerCase();
    return directory.directory.filter(u =>
      u.full_name?.toLowerCase().includes(q) || u.email?.toLowerCase().includes(q) || u.department_name?.toLowerCase().includes(q)
    );
  }, [directory, search]);

  /* ── Preview Modal ── */
  const PreviewModal = () => {
    if (!previewCert) return null;
    return (
      <div style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={() => setPreviewCert(null)}>
        <div style={{ position: 'absolute', inset: 0, background: 'rgba(15,23,42,0.5)', backdropFilter: 'blur(3px)' }} />
        <div style={{ position: 'relative', background: 'var(--bg-surface)', borderRadius: 18, width: '90%', maxWidth: 800, height: '80vh', boxShadow: '0 24px 64px rgba(0,0,0,0.2)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }} onClick={e => e.stopPropagation()}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', borderBottom: '1px solid var(--border)' }}>
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>Certificate Preview</h3>
            <button onClick={() => setPreviewCert(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 4 }}><X size={18} /></button>
          </div>
          <iframe
            src={`/api/admin/certificates/${previewCert}/preview`}
            style={{ flex: 1, border: 'none', width: '100%' }}
            title="Certificate Preview"
          />
        </div>
      </div>
    );
  };

  /* ── Directory View ── */
  if (selectedRequest && directory) {
    const isOverdue = directory.deadline && new Date(directory.deadline) < new Date();
    return (
      <AdminLayout>
        <div style={{ maxWidth: 1200, animation: 'pf-fade-up 0.3s ease both' }}>
          <PreviewModal />

          {/* Back + header */}
          <button onClick={() => setSelectedRequest(null)} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: 'var(--accent)', background: 'none', border: 'none', cursor: 'pointer', marginBottom: 16, padding: 0 }}>
            <ChevronLeft size={16} /> Back to all requests
          </button>

          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
            <div>
              <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 4 }}>{directory.course_name}</h1>
              <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                {directory.platform && <span style={{ fontSize: 11, fontWeight: 700, color: '#7C3AED', background: '#EDE9FE', borderRadius: 6, padding: '3px 10px' }}>{directory.platform}</span>}
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Deadline: <strong style={{ color: isOverdue ? '#DC2626' : 'var(--text-primary)' }}>{fmtDate(directory.deadline)}</strong></span>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Depts: {directory.department_names?.join(', ')}</span>
              </div>
              {directory.description && <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 8, maxWidth: 600 }}>{directory.description}</p>}
            </div>
          </div>

          {/* Stats */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14, marginBottom: 24 }}>
            {[
              { label: 'Total Users', value: directory.total_users, color: '#0EA5E9', bg: '#E0F2FE', icon: Users },
              { label: 'Submitted', value: directory.submitted_count, color: '#059669', bg: '#ECFDF5', icon: CheckCircle },
              { label: 'Pending', value: directory.pending_count, color: '#D97706', bg: '#FFFBEB', icon: Clock },
            ].map(card => (
              <div key={card.label} style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: '18px 20px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)', display: 'flex', alignItems: 'center', gap: 14 }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: card.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <card.icon size={18} style={{ color: card.color }} />
                </div>
                <div>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 800, color: card.color }}>{card.value}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 500 }}>{card.label}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Search */}
          <div style={{ marginBottom: 16 }}>
            <div style={{ position: 'relative', maxWidth: 320 }}>
              <Search size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                value={search} onChange={e => setSearch(e.target.value)}
                placeholder="Search by name, email, or department…"
                style={{ width: '100%', fontSize: 13, padding: '9px 12px 9px 34px', borderRadius: 9, border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-primary)', outline: 'none', boxSizing: 'border-box', fontFamily: 'var(--font-body)' }}
              />
            </div>
          </div>

          {/* User Directory Table */}
          <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: 'var(--bg-surface-2)', borderBottom: '1px solid var(--border)' }}>
                  {['User', 'Department', 'Status', 'Submitted', 'File', 'Actions'].map(h => (
                    <th key={h} style={{ textAlign: 'left', padding: '12px 16px', fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredDirectory.length === 0 && (
                  <tr><td colSpan={6} style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>No users found</td></tr>
                )}
                {filteredDirectory.map(u => (
                  <tr key={u.user_id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '12px 16px' }}>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{u.full_name || '—'}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{u.email}</div>
                    </td>
                    <td style={{ padding: '12px 16px', color: 'var(--text-secondary)' }}>{u.department_name}</td>
                    <td style={{ padding: '12px 16px' }}>
                      <span style={{
                        fontSize: 11, fontWeight: 700, borderRadius: 6, padding: '3px 10px',
                        color: u.status === 'submitted' ? '#059669' : '#D97706',
                        background: u.status === 'submitted' ? '#ECFDF5' : '#FFFBEB',
                      }}>
                        {u.status === 'submitted' ? 'Submitted' : 'Pending'}
                      </span>
                    </td>
                    <td style={{ padding: '12px 16px', color: 'var(--text-secondary)', fontSize: 12 }}>{fmtDate(u.submitted_at)}</td>
                    <td style={{ padding: '12px 16px', color: 'var(--text-muted)', fontSize: 11 }}>{u.original_filename || '—'}</td>
                    <td style={{ padding: '12px 16px' }}>
                      {u.cert_id ? (
                        <button onClick={() => setPreviewCert(u.cert_id)} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 600, color: '#0EA5E9', background: '#E0F2FE', border: 'none', borderRadius: 7, padding: '5px 12px', cursor: 'pointer' }}>
                          <Eye size={13} /> Preview
                        </button>
                      ) : (
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </AdminLayout>
    );
  }

  /* ── Loading state for directory ── */
  if (selectedRequest && dirLoading) {
    return (
      <AdminLayout>
        <div style={{ maxWidth: 1200, padding: 60, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
          <div className="pf-spinner" style={{ width: 32, height: 32, marginBottom: 12 }} />
          <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>Loading directory…</p>
        </div>
      </AdminLayout>
    );
  }

  /* ── List View (default) ── */
  return (
    <AdminLayout>
      <div style={{ maxWidth: 1200, animation: 'pf-fade-up 0.3s ease both' }}>
        <PreviewModal />

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 14 }}>
          <div>
            <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 4 }}>Certification Requests</h1>
            <p style={{ fontSize: 14, color: 'var(--text-muted)' }}>Request employees to submit course completion certificates. Click a request to view submissions.</p>
          </div>
          <button onClick={() => setShowCreate(c => !c)} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, color: '#fff', background: 'var(--accent)', border: 'none', borderRadius: 10, padding: '10px 20px', cursor: 'pointer' }}>
            <Plus size={15} /> New Request
          </button>
        </div>

        {/* Create Form */}
        {showCreate && (
          <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 16, padding: 24, marginBottom: 24, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 16 }}>Create Certification Request</h2>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              {/* Course Name */}
              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', marginBottom: 4 }}>Course Name *</label>
                <input value={form.course_name} onChange={e => setForm(f => ({ ...f, course_name: e.target.value }))} placeholder="e.g. Python for Data Science"
                  style={{ width: '100%', fontSize: 13, padding: '9px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-primary)', boxSizing: 'border-box', outline: 'none', fontFamily: 'var(--font-body)' }} />
              </div>

              {/* Platform */}
              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', marginBottom: 4 }}>Platform</label>
                <select value={form.platform} onChange={e => setForm(f => ({ ...f, platform: e.target.value }))}
                  style={{ width: '100%', fontSize: 13, padding: '9px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-primary)', boxSizing: 'border-box', outline: 'none', fontFamily: 'var(--font-body)' }}>
                  {PLATFORMS.map(p => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>

              {/* Deadline */}
              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', marginBottom: 4 }}>Deadline</label>
                <input type="date" value={form.deadline} onChange={e => setForm(f => ({ ...f, deadline: e.target.value }))}
                  style={{ width: '100%', fontSize: 13, padding: '9px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-primary)', boxSizing: 'border-box', outline: 'none', fontFamily: 'var(--font-body)' }} />
              </div>

              {/* Description */}
              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', marginBottom: 4 }}>Description</label>
                <input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="Optional instructions…"
                  style={{ width: '100%', fontSize: 13, padding: '9px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-primary)', boxSizing: 'border-box', outline: 'none', fontFamily: 'var(--font-body)' }} />
              </div>
            </div>

            {/* Target Departments */}
            <div style={{ marginTop: 16 }}>
              <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', marginBottom: 8 }}>Target Departments</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button onClick={() => setForm(f => ({ ...f, target_departments: [] }))}
                  style={{ fontSize: 12, fontWeight: 600, padding: '6px 14px', borderRadius: 7, cursor: 'pointer', border: '1px solid var(--border)',
                    background: form.target_departments.length === 0 ? 'var(--accent)' : 'var(--bg-surface)',
                    color: form.target_departments.length === 0 ? '#fff' : 'var(--text-secondary)',
                  }}>
                  All Departments
                </button>
                {departments.map(d => {
                  const did = d._id || d.id;
                  const selected = form.target_departments.includes(did);
                  return (
                    <button key={did} onClick={() => toggleDept(did)}
                      style={{ fontSize: 12, fontWeight: 600, padding: '6px 14px', borderRadius: 7, cursor: 'pointer', border: '1px solid var(--border)',
                        background: selected ? '#7C3AED' : 'var(--bg-surface)',
                        color: selected ? '#fff' : 'var(--text-secondary)',
                      }}>
                      {d.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Submit */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
              <button onClick={() => setShowCreate(false)} style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 8, padding: '9px 18px', cursor: 'pointer' }}>Cancel</button>
              <button onClick={handleCreate} disabled={creating || !form.course_name.trim()}
                style={{ fontSize: 13, fontWeight: 700, color: '#fff', background: creating || !form.course_name.trim() ? 'var(--border-md)' : 'var(--accent)', border: 'none', borderRadius: 8, padding: '9px 22px', cursor: creating || !form.course_name.trim() ? 'not-allowed' : 'pointer' }}>
                {creating ? 'Creating…' : 'Create Request'}
              </button>
            </div>
          </div>
        )}

        {/* Loading */}
        {loading ? (
          <div style={{ padding: 60, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
            <div className="pf-spinner" style={{ width: 32, height: 32, marginBottom: 12 }} />
            <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>Loading requests…</p>
          </div>
        ) : requests.length === 0 ? (
          <div style={{ padding: 60, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
            <div style={{ width: 56, height: 56, borderRadius: 14, background: '#EDE9FE', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 14 }}>
              <Award size={28} style={{ color: '#7C3AED' }} />
            </div>
            <p style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>No certification requests yet</p>
            <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>Create one to request employees to submit their course certificates.</p>
          </div>
        ) : (
          /* Request Cards Grid */
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 16 }}>
            {requests.map(r => {
              const isOverdue = r.deadline && new Date(r.deadline) < new Date();
              const progress = r.total_users > 0 ? Math.round((r.submitted_count / r.total_users) * 100) : 0;
              return (
                <div key={r.id} onClick={() => setSelectedRequest(r.id)}
                  style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 20, cursor: 'pointer', transition: 'box-shadow 0.15s', boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}
                  onMouseEnter={e => e.currentTarget.style.boxShadow = '0 4px 16px rgba(0,0,0,0.1)'}
                  onMouseLeave={e => e.currentTarget.style.boxShadow = '0 1px 4px rgba(0,0,0,0.05)'}
                >
                  {/* Top row */}
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{ width: 36, height: 36, borderRadius: 9, background: '#EDE9FE', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <Award size={17} style={{ color: '#7C3AED' }} />
                      </div>
                      <div>
                        <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 2 }}>{r.course_name}</h3>
                        {r.platform && <span style={{ fontSize: 10, fontWeight: 700, color: '#7C3AED', background: '#EDE9FE', borderRadius: 5, padding: '2px 8px' }}>{r.platform}</span>}
                      </div>
                    </div>
                    <button onClick={e => { e.stopPropagation(); handleDelete(r.id, r.course_name); }}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 4 }} title="Delete">
                      <Trash2 size={14} />
                    </button>
                  </div>

                  {/* Department & deadline */}
                  <div style={{ display: 'flex', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Building2 size={11} /> {r.department_names?.join(', ')}
                    </span>
                    <span style={{ fontSize: 11, display: 'flex', alignItems: 'center', gap: 4, color: isOverdue ? '#DC2626' : 'var(--text-muted)' }}>
                      <Clock size={11} /> {fmtDate(r.deadline)}
                      {isOverdue && <span style={{ fontSize: 9, fontWeight: 700, color: '#DC2626', background: '#FEF2F2', borderRadius: 4, padding: '1px 5px', marginLeft: 4 }}>OVERDUE</span>}
                    </span>
                  </div>

                  {/* Progress bar */}
                  <div style={{ marginBottom: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                      <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)' }}>{r.submitted_count}/{r.total_users} submitted</span>
                      <span style={{ fontSize: 11, fontWeight: 700, color: progress === 100 ? '#059669' : 'var(--text-muted)' }}>{progress}%</span>
                    </div>
                    <div style={{ height: 6, borderRadius: 3, background: 'var(--bg-surface-2)', overflow: 'hidden' }}>
                      <div style={{ height: '100%', borderRadius: 3, background: progress === 100 ? '#059669' : '#7C3AED', width: `${progress}%`, transition: 'width 0.3s ease' }} />
                    </div>
                  </div>

                  {/* Stats row */}
                  <div style={{ display: 'flex', gap: 16 }}>
                    <span style={{ fontSize: 11, color: '#059669', display: 'flex', alignItems: 'center', gap: 4 }}><CheckCircle size={11} /> {r.submitted_count} submitted</span>
                    <span style={{ fontSize: 11, color: '#D97706', display: 'flex', alignItems: 'center', gap: 4 }}><Clock size={11} /> {r.pending_count} pending</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
