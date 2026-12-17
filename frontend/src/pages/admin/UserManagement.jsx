import { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import {
  UserCheck, UserX, Plus, X, Loader2, Users, CheckCircle,
  ChevronRight, KeyRound, Trash2, RefreshCw, Eye, EyeOff, Pencil, Building2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import AdminLayout from '../../components/admin/AdminLayout';
import SearchInput from '../../components/shared/SearchInput';
import { getInitials } from '../../utils/avatar';

const scoreColor = s => s >= 75 ? '#059669' : s >= 50 ? '#D97706' : '#DC2626';
const scoreBg    = s => s >= 75 ? '#ECFDF5' : s >= 50 ? '#FFFBEB' : '#FEF2F2';
const fmtDate    = ts => { try { return ts ? new Date(ts).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'; } catch { return '—'; } };

/* ── Create-user modal ── */
function CreateUserModal({ onClose, onCreated }) {
  const [form, setForm]     = useState({ full_name: '', email: '', password: '', role: 'candidate', department_id: '', manager_id: '' });
  const [saving, setSaving] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [departments, setDepartments] = useState([]);

  useEffect(() => {
    axios.get('/api/departments?is_active=true').then(r => setDepartments(r.data.departments ?? [])).catch(() => {});
  }, []);

  const handleRoleChange = (e) => {
    const newRole = e.target.value;
    // Clear department when switching away from manager
    setForm(f => ({ ...f, role: newRole, department_id: newRole !== 'manager' ? '' : f.department_id }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.full_name.trim() || !form.email.trim() || !form.password.trim()) {
      toast.warning('Please fill in all required fields'); return;
    }
    if (form.password.length < 8) {
      toast.warning('Password must be at least 8 characters'); return;
    }
    setSaving(true);
    try {
      const payload = {
        full_name: form.full_name,
        email: form.email,
        password: form.password,
        role: form.role,
        ...(form.department_id ? { department_id: form.department_id } : {}),
        ...(form.batch?.trim() ? { batch: form.batch.trim() } : {}),
      };
      await axios.post('/api/admin/users', payload);
      toast.success(`Account created for ${form.email}. They must change password via email OTP on first login.`);
      onCreated();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to create user');
    } finally { setSaving(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
      onClick={onClose}>
      <div style={{ background: 'var(--bg-surface)', borderRadius: 16, width: '100%', maxWidth: 440, boxShadow: '0 20px 60px rgba(0,0,0,0.2)', overflow: 'hidden' }}
        onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div style={{ padding: '22px 28px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 17, fontWeight: 700, color: 'var(--text-primary)' }}>Create New Account</h3>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>Account will be immediately active.</p>
          </div>
          <button onClick={onClose} style={{ background: 'var(--bg-subtle,#F1F5F9)', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 8, borderRadius: 8, display: 'flex' }}>
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: '20px 28px 28px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Full name */}
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>Full Name *</label>
            <input className="pf-input" placeholder="e.g. Priya Sharma" value={form.full_name}
              onChange={e => setForm(f => ({ ...f, full_name: e.target.value }))} />
          </div>

          {/* Email */}
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>Email *</label>
            <input className="pf-input" type="email" placeholder="name@example.com" value={form.email}
              onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
          </div>

          {/* Password */}
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>Temp password * (min 8 chars)</label>
            <div style={{ position: 'relative' }}>
              <input className="pf-input" type={showPwd ? 'text' : 'password'} placeholder="••••••••" value={form.password}
                style={{ paddingRight: 40 }}
                onChange={e => setForm(f => ({ ...f, password: e.target.value }))} />
              <button type="button" onClick={() => setShowPwd(p => !p)}
                style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex' }}>
                {showPwd ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
            <p style={{ marginTop: 6, fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.4 }}>
              User must verify a CompanyXYZ email OTP and set a new password on first login.
            </p>
          </div>

          {/* Role */}
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>Role</label>
            <select className="pf-input" value={form.role} onChange={handleRoleChange}>
              <option value="candidate">Technical Trainee</option>
              <option value="employee">Employee</option>
              <option value="manager">Manager</option>
              <option value="admin">Admin</option>
              <option value="recruiter">Recruiter</option>
              <option value="mentor">Mentor</option>
            </select>
          </div>

          {/* Department */}
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
              Department
            </label>
            <select className="pf-input" value={form.department_id} onChange={e => setForm(f => ({ ...f, department_id: e.target.value }))}>
              <option value="">— No Department —</option>
              {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>

          {/* Batch — for trainees */}
          {form.role === 'candidate' && (
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
                Batch
              </label>
              <select className="pf-input" value={form.batch || ''} onChange={e => setForm(f => ({ ...f, batch: e.target.value }))}>
                <option value="">— No Batch —</option>
                {Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - 1 + i).map(y => (
                  <option key={y} value={`ELT${y}`}>ELT{y}</option>
                ))}
              </select>
            </div>
          )}

          <div style={{ display: 'flex', gap: 10, marginTop: 6, justifyContent: 'flex-end' }}>
            <button type="button" className="pf-btn-secondary" onClick={onClose} style={{ borderRadius: 10 }}>Cancel</button>
            <button type="submit" disabled={saving}
              style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '10px 22px', borderRadius: 10, background: 'var(--text-primary,#0F172A)', color: '#fff', border: 'none', fontSize: 14, fontWeight: 600, cursor: 'pointer', opacity: saving ? 0.6 : 1, fontFamily: 'var(--font-body)' }}>
              {saving ? <Loader2 size={14} style={{ animation: 'spin 0.8s linear infinite' }} /> : <Plus size={14} />}
              {saving ? 'Creating…' : 'Create Account'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ── Edit-user modal ── */
function EditUserModal({ user, onClose, onUpdated }) {
  const [form, setForm] = useState({
    full_name: user.full_name || '',
    email: user.email || '',
    role: user.role || 'candidate',
    department_id: user.department_id || '',
    manager_id: user.manager_id || '',
    batch: user.batch || '',
  });
  const [saving, setSaving] = useState(false);
  const [departments, setDepartments] = useState([]);
  const [managers, setManagers] = useState([]);

  useEffect(() => {
    axios.get('/api/departments?is_active=true').then(r => setDepartments(r.data.departments ?? [])).catch(() => {});
    axios.get('/api/admin/users?role=manager&limit=100').then(r => setManagers(r.data.users ?? [])).catch(() => {});
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.full_name.trim()) { toast.warning('Full name is required'); return; }
    if (!form.email.trim())     { toast.warning('Email is required');     return; }
    setSaving(true);
    try {
      const payload = {
        full_name: form.full_name.trim(),
        email: form.email.trim().toLowerCase(),
        role: form.role,
        department_id: form.department_id || null,
        manager_id: form.manager_id || null,
      };
      if (form.batch !== undefined) payload.batch = form.batch.trim() || null;
      await axios.patch(`/api/admin/users/${user._id}`, payload);
      toast.success('User updated successfully');
      onUpdated();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to update user');
    } finally { setSaving(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
      onClick={onClose}>
      <div style={{ background: 'var(--bg-surface)', borderRadius: 16, width: '100%', maxWidth: 480, maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,0.2)' }}
        onClick={e => e.stopPropagation()}>
        <div style={{ padding: '22px 28px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 17, fontWeight: 700, color: 'var(--text-primary)' }}>Edit Account</h3>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{user.email}</p>
          </div>
          <button onClick={onClose} style={{ background: 'var(--bg-subtle,#F1F5F9)', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 8, borderRadius: 8, display: 'flex' }}>
            <X size={16} />
          </button>
        </div>
        <form onSubmit={handleSubmit} style={{ padding: '20px 28px 28px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>Full Name *</label>
            <input className="pf-input" placeholder="Full name" value={form.full_name}
              onChange={e => setForm(f => ({ ...f, full_name: e.target.value }))} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>Email *</label>
            <input className="pf-input" type="email" placeholder="email@example.com" value={form.email}
              onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>Role</label>
            <select className="pf-input" value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value }))}>
              <option value="candidate">Technical Trainee</option>
              <option value="employee">Employee</option>
              <option value="admin">Admin</option>
              <option value="manager">Manager</option>
              <option value="recruiter">Recruiter</option>
              <option value="mentor">Mentor</option>
            </select>
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>Department</label>
            <select className="pf-input" value={form.department_id} onChange={e => setForm(f => ({ ...f, department_id: e.target.value }))}>
              <option value="">— No Department —</option>
              {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>Manager</label>
            <select className="pf-input" value={form.manager_id} onChange={e => setForm(f => ({ ...f, manager_id: e.target.value }))}>
              <option value="">— No Manager —</option>
              {managers.map(m => <option key={m._id} value={m._id}>{m.full_name} ({m.email})</option>)}
            </select>
          </div>
          {(form.role === 'candidate') && (
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>Batch</label>
              <select className="pf-input" value={form.batch} onChange={e => setForm(f => ({ ...f, batch: e.target.value }))}>
                <option value="">— No Batch —</option>
                {Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - 1 + i).map(y => (
                  <option key={y} value={`ELT${y}`}>ELT{y}</option>
                ))}
              </select>
            </div>
          )}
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

/* ── Reset-password modal ── */
function ResetPasswordModal({ user, onClose }) {
  const [password, setPassword] = useState('');
  const [showPwd,  setShowPwd]  = useState(false);
  const [saving,   setSaving]   = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (password.length < 8) { toast.warning('Password must be at least 8 characters'); return; }
    setSaving(true);
    try {
      await axios.post(`/api/admin/users/${user._id}/reset-password`, { new_password: password });
      toast.success(`Password reset for ${user.email}`);
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to reset password');
    } finally { setSaving(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
      onClick={onClose}>
      <div style={{ background: 'var(--bg-surface)', borderRadius: 16, width: '100%', maxWidth: 400, boxShadow: '0 20px 60px rgba(0,0,0,0.2)', overflow: 'hidden' }}
        onClick={e => e.stopPropagation()}>
        <div style={{ padding: '22px 28px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 17, fontWeight: 700, color: 'var(--text-primary)' }}>Reset Password</h3>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{user.email}</p>
          </div>
          <button onClick={onClose} style={{ background: 'var(--bg-subtle,#F1F5F9)', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 8, borderRadius: 8, display: 'flex' }}>
            <X size={16} />
          </button>
        </div>
        <form onSubmit={handleSubmit} style={{ padding: '20px 28px 28px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>New Password (min 8 chars)</label>
            <div style={{ position: 'relative' }}>
              <input className="pf-input" type={showPwd ? 'text' : 'password'} placeholder="New password" value={password}
                style={{ paddingRight: 40 }}
                onChange={e => setPassword(e.target.value)} />
              <button type="button" onClick={() => setShowPwd(p => !p)}
                style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex' }}>
                {showPwd ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button type="button" className="pf-btn-secondary" onClick={onClose} style={{ borderRadius: 10 }}>Cancel</button>
            <button type="submit" disabled={saving}
              style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '10px 22px', borderRadius: 10, background: '#D97706', color: '#fff', border: 'none', fontSize: 14, fontWeight: 600, cursor: 'pointer', opacity: saving ? 0.6 : 1, fontFamily: 'var(--font-body)' }}>
              {saving ? <Loader2 size={14} style={{ animation: 'spin 0.8s linear infinite' }} /> : <KeyRound size={14} />}
              {saving ? 'Resetting…' : 'Reset Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ── Delete confirmation modal ── */
function DeleteConfirmModal({ user, onClose, onDeleted }) {
  const [deleting, setDeleting] = useState(false);
  const handleDelete = async () => {
    setDeleting(true);
    try {
      await axios.delete(`/api/admin/users/${user._id}`);
      toast.success(`${user.full_name} deleted`);
      onDeleted();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to delete user');
    } finally { setDeleting(false); }
  };
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
      onClick={onClose}>
      <div style={{ background: 'var(--bg-surface)', borderRadius: 16, width: '100%', maxWidth: 400, padding: 32, boxShadow: '0 20px 60px rgba(0,0,0,0.2)' }}
        onClick={e => e.stopPropagation()}>
        <div style={{ width: 48, height: 48, borderRadius: '50%', background: '#FEF2F2', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
          <Trash2 size={22} style={{ color: '#DC2626' }} />
        </div>
        <h3 style={{ textAlign: 'center', fontFamily: 'var(--font-display)', fontSize: 17, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>Delete Account?</h3>
        <p style={{ textAlign: 'center', fontSize: 13, color: 'var(--text-muted)', marginBottom: 24 }}>
          This will permanently delete <strong>{user.full_name}</strong>'s account and cannot be undone.
        </p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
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

/* ── Bulk Edit Modal ── */
function BulkEditModal({ count, departments, onClose, onApply }) {
  const [batch, setBatch]   = useState('');
  const [dept, setDept]     = useState('');
  const [role, setRole]     = useState('');
  const [saving, setSaving] = useState(false);

  const hasChange = batch || dept || role;

  const handleApply = async () => {
    const payload = {};
    if (batch) payload.batch = batch;
    if (dept)  payload.department_id = dept;
    if (role)  payload.role = role;
    if (!Object.keys(payload).length) return;
    setSaving(true);
    await onApply(payload);
    setSaving(false);
  };

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}
      onClick={onClose}>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(15,23,42,0.4)', backdropFilter: 'blur(3px)' }} />
      <div style={{ position: 'relative', background: 'var(--bg-surface)', borderRadius: 16, width: '100%', maxWidth: 420, boxShadow: '0 20px 60px rgba(0,0,0,0.18)', overflow: 'hidden', animation: 'confirmSlideUp 0.2s ease-out' }}
        onClick={e => e.stopPropagation()}>

        <div style={{ padding: '24px 28px 0' }}>
          <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 17, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>
            Bulk Edit
          </h3>
          <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
            Apply changes to <strong style={{ color: '#0EA5E9' }}>{count}</strong> selected user{count !== 1 ? 's' : ''}. Only filled fields will be updated.
          </p>
        </div>

        <div style={{ padding: '20px 28px 28px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Batch */}
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>Batch</label>
            <select className="pf-input" value={batch} onChange={e => setBatch(e.target.value)}>
              <option value="">— Don't change —</option>
              {Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - 1 + i).map(y => (
                <option key={y} value={`ELT${y}`}>ELT{y}</option>
              ))}
            </select>
          </div>

          {/* Department */}
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>Department</label>
            <select className="pf-input" value={dept} onChange={e => setDept(e.target.value)}>
              <option value="">— Don't change —</option>
              {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>

          {/* Role */}
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>Role</label>
            <select className="pf-input" value={role} onChange={e => setRole(e.target.value)}>
              <option value="">— Don't change —</option>
              <option value="candidate">Technical Trainee</option>
              <option value="employee">Employee</option>
              <option value="manager">Manager</option>
            </select>
          </div>

          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 4 }}>
            <button className="pf-btn-secondary" onClick={onClose} style={{ borderRadius: 10 }}>Cancel</button>
            <button onClick={handleApply} disabled={!hasChange || saving}
              style={{
                padding: '10px 24px', borderRadius: 10, border: 'none',
                background: (!hasChange || saving) ? '#E2E8F0' : '#0F172A',
                color: (!hasChange || saving) ? '#94A3B8' : '#fff',
                fontSize: 14, fontWeight: 600, cursor: (!hasChange || saving) ? 'not-allowed' : 'pointer',
                fontFamily: 'var(--font-body)',
              }}>
              {saving ? 'Applying…' : `Apply to ${count} user${count !== 1 ? 's' : ''}`}
            </button>
          </div>
        </div>
      </div>
      <style>{`@keyframes confirmSlideUp { from { opacity:0; transform:translateY(12px) scale(0.97); } to { opacity:1; transform:translateY(0) scale(1); } }`}</style>
    </div>
  );
}


/* ══════════════════════════════════════════════════════════════════
   Main component
═══════════════════════════════════════════════════════════════════ */
export default function UserManagement() {
  const navigate = useNavigate();
  const [users,           setUsers]           = useState([]);
  const [total,           setTotal]           = useState(0);
  const [loading,         setLoading]         = useState(true);
  const [search,          setSearch]          = useState('');
  const [roleFilter,      setRoleFilter]      = useState('candidate');
  const [deptFilter,      setDeptFilter]      = useState('');
  const [batchFilter,     setBatchFilter]     = useState('');
  const [departments,     setDepartments]     = useState([]);
  const [batches,         setBatches]         = useState([]);
  const [page,            setPage]            = useState(1);
  const [totalPages,      setTotalPages]      = useState(1);

  const [showCreate,   setShowCreate]   = useState(false);
  const [editTarget,   setEditTarget]   = useState(null);
  const [resetTarget,  setResetTarget]  = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Bulk selection
  const [selectMode,    setSelectMode]    = useState(false);
  const [selected,      setSelected]      = useState(new Set());
  const [showBulkModal, setShowBulkModal] = useState(false);

  const toggleSelect = (id) => setSelected(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const toggleSelectAll = () => {
    if (selected.size === users.length) setSelected(new Set());
    else setSelected(new Set(users.map(u => u._id)));
  };
  const selectByField = (field, value) => {
    if (!value) return;
    // Use the existing filter system — this triggers loadUsers automatically
    if (field === 'department') setDeptFilter(value);
    if (field === 'batch') setBatchFilter(value);
    // Mark that we should select all after next load
    selectAllAfterLoadRef.current = true;
  };
  const selectAllAfterLoadRef = useRef(false);
  const exitSelectMode = () => { setSelectMode(false); setSelected(new Set()); };

  const handleBulkUpdate = async (payload) => {
    try {
      const res = await axios.patch('/api/admin/users/bulk-update', { user_ids: [...selected], ...payload });
      toast.success(res.data.message);
      setSelected(new Set());
      setShowBulkModal(false);
      setSelectMode(false);
      loadUsers(page);
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Bulk update failed');
    }
  };

  useEffect(() => {
    axios.get('/api/departments?is_active=true').then(r => setDepartments(r.data.departments ?? [])).catch(() => {});
    // Load distinct batches for filter
    axios.get('/api/admin/users?role=candidate&limit=200').then(r => {
      const allBatches = [...new Set((r.data.users ?? []).map(u => u.batch).filter(Boolean))].sort();
      setBatches(allBatches);
    }).catch(() => {});
  }, []);

  const loadUsers = useCallback(async (pg = 1) => {
    setLoading(true);
    try {
      const res = await axios.get('/api/admin/users', {
        params: {
          page: pg, limit: 20,
          role: roleFilter || undefined,
          search: search.trim() || undefined,
          department_id: deptFilter || undefined,
          batch: batchFilter || undefined,
        },
      });
      const loaded = res.data.users ?? [];
      setUsers(loaded);
      setTotal(res.data.total ?? 0);
      setTotalPages(res.data.pages ?? 1);
      setPage(pg);
      if (selectAllAfterLoadRef.current) {
        selectAllAfterLoadRef.current = false;
        setSelected(new Set(loaded.map(u => u._id).filter(Boolean)));
      }
    } catch {
      toast.error('Failed to load users');
      setUsers([]);
    } finally { setLoading(false); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roleFilter, search, deptFilter, batchFilter]);

  useEffect(() => { loadUsers(1); }, [roleFilter, deptFilter, batchFilter, loadUsers]);

  /* Debounced search */
  useEffect(() => {
    const t = setTimeout(() => loadUsers(1), 350);
    return () => clearTimeout(t);
  }, [search, loadUsers]);

  const handleToggleStatus = async (user) => {
    try {
      await axios.patch(`/api/admin/users/${user._id}/status`, { is_active: !user.is_active });
      toast.success(`${user.full_name} ${!user.is_active ? 'activated' : 'deactivated'}`);
      loadUsers();
    } catch { toast.error('Failed to update status'); }
  };


  return (
    <AdminLayout>
      {showCreate  && <CreateUserModal   onClose={() => setShowCreate(false)}    onCreated={() => loadUsers(1)} />}
      {editTarget  && <EditUserModal     user={editTarget}  onClose={() => setEditTarget(null)}   onUpdated={() => loadUsers(page)} />}
      {resetTarget && <ResetPasswordModal user={resetTarget} onClose={() => setResetTarget(null)} />}
      {deleteTarget && <DeleteConfirmModal user={deleteTarget} onClose={() => setDeleteTarget(null)} onDeleted={() => loadUsers(1)} />}
      {showBulkModal && <BulkEditModal count={selected.size} departments={departments} onClose={() => setShowBulkModal(false)} onApply={handleBulkUpdate} />}

      <div style={{ maxWidth: 1200, animation: 'pf-fade-up 0.35s ease both' }}>

        {/* ── Header ── */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 28, flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 4 }}>User Management</h1>
            <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>Create accounts, manage access, reset passwords, and monitor employees.</p>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="pf-btn-secondary" style={{ fontSize: 13 }} onClick={() => loadUsers(page)}>
              <RefreshCw size={13} /> Refresh
            </button>
            {!selectMode ? (
              <button className="pf-btn-secondary" style={{ fontSize: 13 }} onClick={() => setSelectMode(true)}>
                <CheckCircle size={13} /> Select
              </button>
            ) : (
              <button className="pf-btn-secondary" style={{ fontSize: 13, color: 'var(--red)', borderColor: 'var(--red)' }} onClick={exitSelectMode}>
                <X size={13} /> Cancel
              </button>
            )}
            <button className="pf-btn-primary" style={{ fontSize: 13, background: 'var(--text-primary,#0F172A)' }} onClick={() => setShowCreate(true)}>
              <Plus size={13} /> Create Account
            </button>
          </div>
        </div>

        {/* ── Summary cards ── */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 14, marginBottom: 24, maxWidth: 260 }}>
          <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: '18px 20px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 800, color: '#0EA5E9', marginBottom: 4 }}>{total}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 500 }}>Total Users</div>
          </div>
        </div>

        {/* ── Filters ── */}
        <div style={{ display: 'flex', gap: 12, marginBottom: 18, flexWrap: 'wrap', alignItems: 'center' }}>
          <SearchInput value={search} onChange={setSearch} placeholder="Search by name or email…" style={{ flex: 1, minWidth: 220 }} />
          {['candidate', 'employee', 'manager', 'admin', ''].map((r, i) => {
            const label = r === '' ? 'All' : r === 'candidate' ? 'Trainee' : r.charAt(0).toUpperCase() + r.slice(1);
            return (
              <button key={i} onClick={() => setRoleFilter(r)}
                style={{ padding: '7px 16px', borderRadius: 9, border: '1px solid', fontSize: 12, fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s', background: roleFilter === r ? 'var(--text-primary,#0F172A)' : 'var(--bg-surface)', color: roleFilter === r ? '#fff' : 'var(--text-secondary)', borderColor: roleFilter === r ? 'var(--text-primary,#0F172A)' : 'var(--border)' }}>
                {label}
              </button>
            );
          })}
          {departments.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Building2 size={13} style={{ color: 'var(--text-muted)' }} />
              <select value={deptFilter} onChange={e => setDeptFilter(e.target.value)}
                className="pf-input" style={{ fontSize: 12, height: 40, minWidth: 160 }}>
                <option value="">All Departments</option>
                {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
          )}
          {batches.length > 0 && (
            <select value={batchFilter} onChange={e => setBatchFilter(e.target.value)}
              className="pf-input" style={{ fontSize: 12, height: 40, minWidth: 120 }}>
              <option value="">All Batches</option>
              {batches.map(b => <option key={b} value={b}>{b}</option>)}
            </select>
          )}
        </div>

        {/* ── Select mode: quick-select bar ── */}
        {selectMode && (
          <div style={{
            padding: '14px 18px', marginBottom: 12,
            background: 'var(--bg-surface)', border: '1px solid var(--border)',
            borderRadius: 12,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button onClick={toggleSelectAll} className="pf-btn-secondary" style={{ fontSize: 12, padding: '6px 16px', borderRadius: 8 }}>
                  {selected.size === users.length && users.length > 0 ? 'Deselect All' : 'Select All'}
                </button>
                {departments.length > 0 && (
                  <select value={deptFilter} onChange={e => selectByField('department', e.target.value)}
                    className="pf-input" style={{ fontSize: 12, height: 36, width: 180 }}>
                    <option value="">Select by Department</option>
                    {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                )}
                {batches.length > 0 && (
                  <select value={batchFilter} onChange={e => selectByField('batch', e.target.value)}
                    className="pf-input" style={{ fontSize: 12, height: 36, width: 150 }}>
                    <option value="">Select by Batch</option>
                    {batches.map(b => <option key={b} value={b}>{b}</option>)}
                  </select>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: selected.size > 0 ? '#0EA5E9' : 'var(--text-muted)' }}>
                  {selected.size} selected
                </span>
                {selected.size > 0 && (
                  <button onClick={() => setShowBulkModal(true)}
                    style={{ padding: '7px 20px', borderRadius: 8, border: 'none', background: '#0F172A', color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>
                    Bulk Edit
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── Table ── */}
        <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, boxShadow: '0 1px 4px rgba(0,0,0,0.05)', overflow: 'hidden' }}>
          {loading ? (
            <div style={{ padding: 48, textAlign: 'center' }}><div className="pf-spinner" style={{ margin: '0 auto' }} /></div>
          ) : users.length === 0 ? (
            <div style={{ padding: 60, textAlign: 'center' }}>
              <Users size={36} style={{ color: 'var(--text-muted)', marginBottom: 12 }} />
              <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>No users found</p>
              <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>Try adjusting your search or filters.</p>
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--bg-subtle,#F8FAFC)', borderBottom: '1px solid var(--border)' }}>
                  {selectMode && (
                    <th style={{ padding: '12px 10px 12px 16px', width: 36 }}>
                      <input type="checkbox" checked={users.length > 0 && selected.size === users.length} onChange={toggleSelectAll}
                        style={{ accentColor: '#0EA5E9', width: 15, height: 15, cursor: 'pointer' }} />
                    </th>
                  )}
                  {['User', 'Role', 'Batch', 'Department', 'Manager', ...(roleFilter !== 'manager' && roleFilter !== 'admin' ? ['Resume Score'] : []), 'Last Login', ''].map(h => (
                    <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {users.map((u, i) => {
                  const initials = getInitials(u.full_name);
                  const latestScore = u.resume_scores?.length ? u.resume_scores[u.resume_scores.length - 1]?.score : null;
                  return (
                    <tr key={u._id || i} style={{ borderBottom: '1px solid #F8FAFC', transition: 'background 0.12s' }}
                      onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-subtle,#F8FAFC)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>

                      {selectMode && (
                        <td style={{ padding: '12px 10px 12px 16px', width: 36 }}>
                          <input type="checkbox" checked={selected.has(u._id)} onChange={() => toggleSelect(u._id)}
                            style={{ accentColor: '#0EA5E9', width: 15, height: 15, cursor: 'pointer' }} />
                        </td>
                      )}

                      {/* User */}
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div style={{ width: 34, height: 34, borderRadius: '50%', background: '#E0F2FE', color: '#0EA5E9', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, flexShrink: 0 }}>{initials}</div>
                          <div>
                            <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{u.full_name || '—'}</p>
                            <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>{u.email}</p>
                          </div>
                        </div>
                      </td>

                      {/* Role */}
                      <td style={{ padding: '12px 16px' }}>
                        <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', background: u.role === 'admin' ? '#EDE9FE' : u.role === 'manager' ? '#FEF9C3' : u.role === 'employee' ? '#ECFDF5' : '#F0F9FF', color: u.role === 'admin' ? '#7C3AED' : u.role === 'manager' ? '#854D0E' : u.role === 'employee' ? '#059669' : '#0284C7', padding: '3px 9px', borderRadius: 999 }}>
                          {u.role === 'candidate' ? 'Trainee' : u.role}
                        </span>
                      </td>

                      {/* Batch */}
                      <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--text-secondary)' }}>
                        {u.batch ? (
                          <span style={{ fontSize: 11, fontWeight: 600, padding: '3px 9px', borderRadius: 99, background: '#F0F9FF', color: '#0284C7' }}>{u.batch}</span>
                        ) : <span style={{ color: 'var(--text-muted)' }}>—</span>}
                      </td>

                      {/* Department */}
                      <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--text-secondary)' }}>
                        {u.department_name || <span style={{ color: 'var(--text-muted)' }}>—</span>}
                      </td>

                      {/* Manager */}
                      <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--text-secondary)' }}>
                        {u.manager_name || <span style={{ color: 'var(--text-muted)' }}>—</span>}
                      </td>

                      {/* Resume score — only shown for candidates */}
                      {roleFilter !== 'manager' && roleFilter !== 'admin' && (
                        <td style={{ padding: '12px 16px' }}>
                          {latestScore != null
                            ? <span style={{ fontWeight: 700, fontSize: 13, color: scoreColor(latestScore), background: scoreBg(latestScore), padding: '3px 9px', borderRadius: 99 }}>{Math.round(latestScore)}%</span>
                            : <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>—</span>}
                        </td>
                      )}

                      {/* Last login */}
                      <td style={{ padding: '12px 16px', color: 'var(--text-muted)', fontSize: 12 }}>{fmtDate(u.last_login)}</td>

                      {/* Actions */}
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                          {/* View profile */}
                          <button title="View profile" onClick={() => navigate(`/admin/users/${u._id}`)}
                            style={{ display: 'flex', alignItems: 'center', gap: 3, padding: '5px 10px', borderRadius: 7, background: '#E0F2FE', color: '#0284C7', border: 'none', cursor: 'pointer', fontSize: 11, fontWeight: 600 }}>
                            <ChevronRight size={12} />Profile
                          </button>
                          {/* Edit user */}
                          <button title="Edit user" onClick={() => setEditTarget(u)}
                            style={{ padding: 6, borderRadius: 7, background: '#F0F9FF', color: '#0284C7', border: 'none', cursor: 'pointer', display: 'flex' }}>
                            <Pencil size={13} />
                          </button>
                          {/* Toggle active */}
                          <button title={u.is_active ? 'Deactivate' : 'Activate'} onClick={() => handleToggleStatus(u)}
                            style={{ padding: 6, borderRadius: 7, background: u.is_active ? '#FEF2F2' : '#ECFDF5', color: u.is_active ? '#DC2626' : '#059669', border: 'none', cursor: 'pointer', display: 'flex' }}>
                            {u.is_active ? <UserX size={13} /> : <UserCheck size={13} />}
                          </button>
                          {/* Reset password */}
                          <button title="Reset password" onClick={() => setResetTarget(u)}
                            style={{ padding: 6, borderRadius: 7, background: '#FFFBEB', color: '#D97706', border: 'none', cursor: 'pointer', display: 'flex' }}>
                            <KeyRound size={13} />
                          </button>
                          {/* Delete */}
                          <button title="Delete account" onClick={() => setDeleteTarget(u)}
                            style={{ padding: 6, borderRadius: 7, background: '#FEF2F2', color: '#DC2626', border: 'none', cursor: 'pointer', display: 'flex' }}>
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* ── Pagination ── */}
        {totalPages > 1 && (
          <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 20 }}>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map(pg => (
              <button key={pg} onClick={() => loadUsers(pg)}
                style={{ width: 34, height: 34, borderRadius: 8, border: pg === page ? 'none' : '1px solid var(--border)', background: pg === page ? 'var(--text-primary,#0F172A)' : 'var(--bg-surface)', color: pg === page ? '#fff' : 'var(--text-secondary)', fontWeight: 600, fontSize: 13, cursor: 'pointer' }}>
                {pg}
              </button>
            ))}
          </div>
        )}

        {!loading && users.length > 0 && (
          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 10, textAlign: 'right' }}>
            Showing {users.length} of {total} user(s)
          </p>
        )}
      </div>

    </AdminLayout>
  );
}
