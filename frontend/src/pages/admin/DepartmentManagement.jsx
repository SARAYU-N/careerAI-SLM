import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import {
  Plus, X, Pencil, Trash2, Building2, Users, Loader2, RefreshCw, UserCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import AdminLayout from '../../components/admin/AdminLayout';

const fmtDate = ts => {
  try { return ts ? new Date(ts).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'; }
  catch { return '—'; }
};

/* ── Create Department Modal ── */
function CreateDepartmentModal({ onClose, onCreated }) {
  const [form, setForm]     = useState({ name: '', description: '', head_manager_id: '' });
  const [saving, setSaving] = useState(false);
  const [managers, setManagers] = useState([]);

  useEffect(() => {
    axios.get('/api/admin/users?role=manager&limit=100')
      .then(r => setManagers(r.data.users ?? []))
      .catch(() => {});
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) { toast.warning('Department name is required'); return; }
    setSaving(true);
    try {
      await axios.post('/api/departments', {
        name: form.name.trim(),
        description: form.description.trim(),
        head_manager_id: form.head_manager_id || null,
      });
      toast.success(`Department "${form.name.trim()}" created`);
      onCreated();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to create department');
    } finally { setSaving(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
      onClick={onClose}>
      <div style={{ background: 'var(--bg-surface)', borderRadius: 16, width: '100%', maxWidth: 460, boxShadow: '0 20px 60px rgba(0,0,0,0.2)' }}
        onClick={e => e.stopPropagation()}>
        <div style={{ padding: '22px 28px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 17, fontWeight: 700, color: 'var(--text-primary)' }}>Create Department</h3>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>Define a new department and optionally assign a head manager.</p>
          </div>
          <button onClick={onClose} style={{ background: 'var(--bg-subtle,#F1F5F9)', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 8, borderRadius: 8, display: 'flex' }}>
            <X size={16} />
          </button>
        </div>
        <form onSubmit={handleSubmit} style={{ padding: '20px 28px 28px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>Department Name *</label>
            <input className="pf-input" placeholder="e.g. Engineering" value={form.name}
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>Description</label>
            <textarea className="pf-input" placeholder="Brief description of this department" value={form.description}
              rows={3} style={{ resize: 'vertical', minHeight: 72 }}
              onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>Head Manager</label>
            <select className="pf-input" value={form.head_manager_id} onChange={e => setForm(f => ({ ...f, head_manager_id: e.target.value }))}>
              <option value="">— No Manager Assigned —</option>
              {managers.map(m => <option key={m._id} value={m._id}>{m.full_name} ({m.email})</option>)}
            </select>
            {managers.length === 0 && (
              <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                No managers found — create a manager account in User Management first.
              </p>
            )}
          </div>
          <div style={{ display: 'flex', gap: 10, marginTop: 6, justifyContent: 'flex-end' }}>
            <button type="button" className="pf-btn-secondary" onClick={onClose} style={{ borderRadius: 10 }}>Cancel</button>
            <button type="submit" disabled={saving}
              style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '10px 22px', borderRadius: 10, background: 'var(--text-primary,#0F172A)', color: '#fff', border: 'none', fontSize: 14, fontWeight: 600, cursor: 'pointer', opacity: saving ? 0.6 : 1, fontFamily: 'var(--font-body)' }}>
              {saving ? <Loader2 size={14} style={{ animation: 'spin 0.8s linear infinite' }} /> : <Plus size={14} />}
              {saving ? 'Creating…' : 'Create Department'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ── Edit Department Modal ── */
function EditDepartmentModal({ dept, onClose, onUpdated }) {
  const [form, setForm] = useState({
    name:            dept.name || '',
    description:     dept.description || '',
    head_manager_id: dept.head_manager_id || '',
    is_active:       dept.is_active !== false,
  });
  const [saving, setSaving]   = useState(false);
  const [managers, setManagers] = useState([]);

  useEffect(() => {
    axios.get('/api/admin/users?role=manager&limit=100')
      .then(r => setManagers(r.data.users ?? []))
      .catch(() => {});
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) { toast.warning('Department name is required'); return; }
    setSaving(true);
    try {
      await axios.patch(`/api/departments/${dept.id}`, {
        name:            form.name.trim(),
        description:     form.description.trim(),
        head_manager_id: form.head_manager_id || '',
        is_active:       form.is_active,
      });
      toast.success('Department updated');
      onUpdated();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to update department');
    } finally { setSaving(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
      onClick={onClose}>
      <div style={{ background: 'var(--bg-surface)', borderRadius: 16, width: '100%', maxWidth: 460, maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,0.2)' }}
        onClick={e => e.stopPropagation()}>
        <div style={{ padding: '22px 28px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 17, fontWeight: 700, color: 'var(--text-primary)' }}>Edit Department</h3>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{dept.name}</p>
          </div>
          <button onClick={onClose} style={{ background: 'var(--bg-subtle,#F1F5F9)', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 8, borderRadius: 8, display: 'flex' }}>
            <X size={16} />
          </button>
        </div>
        <form onSubmit={handleSubmit} style={{ padding: '20px 28px 28px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>Department Name *</label>
            <input className="pf-input" placeholder="e.g. Engineering" value={form.name}
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>Description</label>
            <textarea className="pf-input" placeholder="Brief description" value={form.description}
              rows={3} style={{ resize: 'vertical', minHeight: 72 }}
              onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>Head Manager</label>
            <select className="pf-input" value={form.head_manager_id} onChange={e => setForm(f => ({ ...f, head_manager_id: e.target.value }))}>
              <option value="">— No Manager Assigned —</option>
              {managers.map(m => <option key={m._id} value={m._id}>{m.full_name} ({m.email})</option>)}
            </select>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', background: 'var(--bg-subtle,#F8FAFC)', borderRadius: 9 }}>
            <input type="checkbox" id="dept_is_active" checked={form.is_active}
              onChange={e => setForm(f => ({ ...f, is_active: e.target.checked }))}
              style={{ width: 16, height: 16, cursor: 'pointer', accentColor: '#059669' }} />
            <label htmlFor="dept_is_active" style={{ fontSize: 13, color: 'var(--text-secondary)', cursor: 'pointer', userSelect: 'none' }}>
              Department is Active
            </label>
          </div>
          <div style={{ display: 'flex', gap: 10, marginTop: 6, justifyContent: 'flex-end' }}>
            <button type="button" className="pf-btn-secondary" onClick={onClose} style={{ borderRadius: 10 }}>Cancel</button>
            <button type="submit" disabled={saving}
              style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '10px 22px', borderRadius: 10, background: 'var(--text-primary,#0F172A)', color: '#fff', border: 'none', fontSize: 14, fontWeight: 600, cursor: 'pointer', opacity: saving ? 0.6 : 1, fontFamily: 'var(--font-body)' }}>
              {saving ? <Loader2 size={14} style={{ animation: 'spin 0.8s linear infinite' }} /> : <Pencil size={14} />}
              {saving ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ── Delete Confirmation Modal ── */
function DeleteDeptModal({ dept, onClose, onDeleted }) {
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await axios.delete(`/api/departments/${dept.id}`);
      toast.success(`Department "${dept.name}" deleted`);
      onDeleted();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to delete department');
    } finally { setDeleting(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
      onClick={onClose}>
      <div style={{ background: 'var(--bg-surface)', borderRadius: 16, width: '100%', maxWidth: 420, padding: 32, boxShadow: '0 20px 60px rgba(0,0,0,0.2)' }}
        onClick={e => e.stopPropagation()}>
        <div style={{ width: 48, height: 48, borderRadius: '50%', background: '#FEF2F2', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
          <Trash2 size={22} style={{ color: '#DC2626' }} />
        </div>
        <h3 style={{ textAlign: 'center', fontFamily: 'var(--font-display)', fontSize: 17, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>
          Delete Department?
        </h3>
        <p style={{ textAlign: 'center', fontSize: 13, color: 'var(--text-muted)', marginBottom: 6 }}>
          This will permanently delete <strong>{dept.name}</strong>.
        </p>
        {dept.member_count > 0 && (
          <p style={{ textAlign: 'center', fontSize: 12, color: '#DC2626', fontWeight: 600, marginBottom: 16 }}>
            {dept.member_count} member(s) must be reassigned to another department first.
          </p>
        )}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 16 }}>
          <button className="pf-btn-secondary" onClick={onClose} style={{ borderRadius: 10 }}>Cancel</button>
          <button onClick={handleDelete} disabled={deleting}
            style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '10px 22px', borderRadius: 10, background: '#DC2626', color: '#fff', border: 'none', fontSize: 14, fontWeight: 600, cursor: 'pointer', opacity: deleting ? 0.6 : 1, fontFamily: 'var(--font-body)' }}>
            {deleting ? <Loader2 size={14} style={{ animation: 'spin 0.8s linear infinite' }} /> : <Trash2 size={14} />}
            {deleting ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════
   Main component
══════════════════════════════════════════ */
export default function DepartmentManagement() {
  const [departments,  setDepartments]  = useState([]);
  const [loading,      setLoading]      = useState(true);
  const [showCreate,   setShowCreate]   = useState(false);
  const [editTarget,   setEditTarget]   = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadDepartments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axios.get('/api/departments');
      setDepartments(res.data.departments ?? []);
    } catch {
      toast.error('Failed to load departments');
      setDepartments([]);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { loadDepartments(); }, [loadDepartments]);

  const activeCount  = departments.filter(d => d.is_active).length;
  const totalMembers = departments.reduce((s, d) => s + (d.member_count || 0), 0);

  return (
    <AdminLayout>
      {showCreate   && <CreateDepartmentModal onClose={() => setShowCreate(false)}    onCreated={loadDepartments} />}
      {editTarget   && <EditDepartmentModal   dept={editTarget} onClose={() => setEditTarget(null)}   onUpdated={loadDepartments} />}
      {deleteTarget && <DeleteDeptModal       dept={deleteTarget} onClose={() => setDeleteTarget(null)} onDeleted={loadDepartments} />}

      <div style={{ maxWidth: 1100, animation: 'pf-fade-up 0.35s ease both' }}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 28, flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 4 }}>Departments</h1>
            <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
              Define departments, assign head managers, and map employees to teams.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="pf-btn-secondary" style={{ fontSize: 13 }} onClick={loadDepartments}>
              <RefreshCw size={13} /> Refresh
            </button>
            <button className="pf-btn-primary" style={{ fontSize: 13, background: 'var(--text-primary,#0F172A)' }} onClick={() => setShowCreate(true)}>
              <Plus size={13} /> Create Department
            </button>
          </div>
        </div>

        {/* Stats */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14, marginBottom: 24 }}>
          {[
            { label: 'Total Departments', value: departments.length, color: '#0EA5E9', bg: '#E0F2FE' },
            { label: 'Active',            value: activeCount,        color: '#059669', bg: '#ECFDF5' },
            { label: 'Total Members',     value: totalMembers,       color: '#7C3AED', bg: '#EDE9FE' },
          ].map(card => (
            <div key={card.label} style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: '18px 20px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 800, color: card.color, marginBottom: 4 }}>{card.value}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 500 }}>{card.label}</div>
            </div>
          ))}
        </div>

        {/* Table */}
        <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, boxShadow: '0 1px 4px rgba(0,0,0,0.05)', overflow: 'hidden' }}>
          {loading ? (
            <div style={{ padding: 48, textAlign: 'center' }}><div className="pf-spinner" style={{ margin: '0 auto' }} /></div>
          ) : departments.length === 0 ? (
            <div style={{ padding: 60, textAlign: 'center' }}>
              <Building2 size={40} style={{ color: 'var(--text-muted)', marginBottom: 12 }} />
              <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>No departments yet</p>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 20 }}>
                Create your first department to start organising employees by team.
              </p>
              <button className="pf-btn-primary" style={{ fontSize: 13, background: 'var(--text-primary,#0F172A)' }} onClick={() => setShowCreate(true)}>
                <Plus size={13} /> Create Department
              </button>
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--bg-subtle,#F8FAFC)', borderBottom: '1px solid var(--border)' }}>
                  {['Department', 'Description', 'Head Manager', 'Members', 'Status', 'Created', ''].map(h => (
                    <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {departments.map((dept, i) => (
                  <tr key={dept.id || i} style={{ borderBottom: '1px solid #F8FAFC', transition: 'background 0.12s' }}
                    onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-subtle,#F8FAFC)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>

                    {/* Name */}
                    <td style={{ padding: '12px 16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ width: 34, height: 34, borderRadius: 9, background: '#EDE9FE', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <Building2 size={16} style={{ color: '#7C3AED' }} />
                        </div>
                        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{dept.name}</span>
                      </div>
                    </td>

                    {/* Description */}
                    <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--text-muted)', maxWidth: 200 }}>
                      <span style={{ overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                        {dept.description || <em>No description</em>}
                      </span>
                    </td>

                    {/* Head Manager */}
                    <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--text-secondary)' }}>
                      {dept.head_manager_id
                        ? (
                          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                            <UserCheck size={13} style={{ color: '#059669', flexShrink: 0 }} />
                            {dept.head_manager_name || 'Assigned'}
                          </span>
                        )
                        : <span style={{ color: 'var(--text-muted)' }}>— Unassigned —</span>
                      }
                    </td>

                    {/* Members */}
                    <td style={{ padding: '12px 16px' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 13, fontWeight: 600, color: '#0284C7' }}>
                        <Users size={13} />{dept.member_count ?? 0}
                      </span>
                    </td>

                    {/* Status */}
                    <td style={{ padding: '12px 16px' }}>
                      <span style={{ fontSize: 11, fontWeight: 600, color: dept.is_active ? '#059669' : '#DC2626', background: dept.is_active ? '#ECFDF5' : '#FEF2F2', padding: '3px 9px', borderRadius: 999 }}>
                        {dept.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>

                    {/* Created */}
                    <td style={{ padding: '12px 16px', color: 'var(--text-muted)', fontSize: 12 }}>{fmtDate(dept.created_at)}</td>

                    {/* Actions */}
                    <td style={{ padding: '12px 16px' }}>
                      <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                        <button title="Edit department" onClick={() => setEditTarget(dept)}
                          style={{ padding: 6, borderRadius: 7, background: '#F0F9FF', color: '#0284C7', border: 'none', cursor: 'pointer', display: 'flex' }}>
                          <Pencil size={13} />
                        </button>
                        <button title="Delete department" onClick={() => setDeleteTarget(dept)}
                          style={{ padding: 6, borderRadius: 7, background: '#FEF2F2', color: '#DC2626', border: 'none', cursor: 'pointer', display: 'flex' }}>
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {!loading && departments.length > 0 && (
          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 10, textAlign: 'right' }}>
            {departments.length} department(s) · {totalMembers} total member(s)
          </p>
        )}
      </div>
    </AdminLayout>
  );
}
