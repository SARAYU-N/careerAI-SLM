import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { Search, X, ChevronRight, Users, Award, Filter } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import { useNavigate } from 'react-router-dom';

const scoreColor = s => s >= 75 ? '#059669' : s >= 50 ? '#D97706' : '#DC2626';
const scoreBg    = s => s >= 75 ? '#ECFDF5' : s >= 50 ? '#FFFBEB' : '#FEF2F2';

/* ── Skill tag chip (removable) ── */
function SkillTag({ skill, onRemove }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, background: '#E0F2FE', color: '#0369A1', fontSize: 12, fontWeight: 600, padding: '5px 10px', borderRadius: 99, border: '1px solid rgba(3,105,161,0.2)' }}>
      {skill}
      <button onClick={() => onRemove(skill)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#0369A1', display: 'flex', padding: 0, opacity: 0.6 }}>
        <X size={11} />
      </button>
    </span>
  );
}

export default function AdminSkillSearch() {
  const navigate = useNavigate();
  const inputRef = useRef(null);

  const [inputVal,    setInputVal]    = useState('');
  const [skills,      setSkills]      = useState([]);      // active filter chips
  const [results,     setResults]     = useState(null);    // null = not searched yet
  const [loading,     setLoading]     = useState(false);
  const [suggestions, setSuggestions] = useState([]);      // autocomplete
  const [allSkills,   setAllSkills]   = useState([]);
  const [showSuggest, setShowSuggest] = useState(false);
  const [mode,        setMode]        = useState('all'); // 'all' | 'any'
  const [page,        setPage]        = useState(1);
  const [totalPages,  setTotalPages]  = useState(1);
  const [totalUsers,  setTotalUsers]  = useState(0);

  // Load all skills for autocomplete on mount
  useEffect(() => {
    axios.get('/api/admin/skills/all').then(res => {
      setAllSkills(res.data.skills ?? []);
    }).catch(err => {
      console.error('Failed to load skill autocomplete list:', err?.response?.data?.detail ?? err.message);
    });
  }, []);

  // Autocomplete suggestions
  useEffect(() => {
    const q = inputVal.trim().toLowerCase();
    if (!q) { setSuggestions([]); return; }
    const filtered = allSkills
      .filter(s => s.skill.toLowerCase().includes(q) && !skills.includes(s.skill))
      .slice(0, 8);
    setSuggestions(filtered);
    setShowSuggest(filtered.length > 0);
  }, [inputVal, allSkills, skills]);

  const addSkill = skill => {
    const trimmed = skill.trim();
    if (!trimmed || skills.includes(trimmed)) return;
    const updated = [...skills, trimmed];
    setSkills(updated);
    setInputVal('');
    setShowSuggest(false);
    doSearch(updated, 1, mode);
  };

  const removeSkill = skill => {
    const updated = skills.filter(s => s !== skill);
    setSkills(updated);
    if (updated.length > 0) doSearch(updated, 1, mode);
    else { setResults(null); setPage(1); }
  };

  const switchMode = newMode => {
    setMode(newMode);
    if (skills.length > 0) doSearch(skills, 1, newMode);
  };

  const handleKeyDown = e => {
    if ((e.key === 'Enter' || e.key === ',') && inputVal.trim()) {
      e.preventDefault();
      addSkill(inputVal.trim().replace(/,$/, ''));
    }
    if (e.key === 'Backspace' && !inputVal && skills.length > 0) {
      removeSkill(skills[skills.length - 1]);
    }
  };

  const doSearch = async (skillList, pg = 1, searchMode = mode) => {
    if (!skillList.length) return;
    setLoading(true);
    try {
      const res = await axios.get('/api/admin/skills/search', {
        params: { skills: skillList.join(','), page: pg, limit: 15, mode: searchMode },
      });
      setResults(res.data.users ?? []);
      setTotalPages(res.data.pages ?? 1);
      setTotalUsers(res.data.total ?? 0);
      setPage(pg);
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = () => {
    if (inputVal.trim()) addSkill(inputVal.trim());
    else if (skills.length) doSearch(skills, 1);
  };

  return (
    <AdminLayout>
      <div style={{ maxWidth: 1100, animation: 'pf-fade-up 0.3s ease both' }}>

        {/* ── Header ── */}
        <div style={{ marginBottom: 28 }}>
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 4 }}>Skill Search</h1>
          <p style={{ fontSize: 14, color: 'var(--text-muted)' }}>Search employees by one or more skills. Results use data stored in the database.</p>
        </div>

        {/* ── Search box ── */}
        <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 24, marginBottom: 24, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <Filter size={14} style={{ color: 'var(--text-muted)' }} />
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)' }}>Filter by Skills</span>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>— type a skill and press Enter or select from suggestions</span>
          </div>

          {/* Tag input */}
          <div
            style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', padding: '10px 14px', border: '1.5px solid var(--border)', borderRadius: 10, background: 'var(--bg-subtle,#F8FAFC)', minHeight: 46, cursor: 'text', position: 'relative' }}
            onClick={() => inputRef.current?.focus()}
          >
            {skills.map(s => <SkillTag key={s} skill={s} onRemove={removeSkill} />)}
            <input
              ref={inputRef}
              value={inputVal}
              onChange={e => setInputVal(e.target.value)}
              onKeyDown={handleKeyDown}
              onFocus={() => inputVal && setShowSuggest(suggestions.length > 0)}
              onBlur={() => setTimeout(() => setShowSuggest(false), 150)}
              placeholder={skills.length === 0 ? 'Type skill name (e.g. Python, React, Docker)…' : 'Add more skills…'}
              style={{ border: 'none', background: 'none', outline: 'none', fontSize: 14, color: 'var(--text-primary)', flex: 1, minWidth: 160, fontFamily: 'var(--font-body)' }}
            />
            {/* Autocomplete dropdown */}
            {showSuggest && (
              <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 10, boxShadow: '0 4px 20px rgba(0,0,0,0.1)', zIndex: 50, marginTop: 4 }}>
                {suggestions.map(s => (
                  <button key={s.skill} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', padding: '9px 14px', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', fontFamily: 'var(--font-body)' }}
                    onMouseDown={() => addSkill(s.skill)}
                    onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-subtle,#F1F5F9)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'none'}>
                    <span style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>{s.skill}</span>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{s.count} employees</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: 10, marginTop: 14, justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {/* ALL / ANY toggle */}
              <div style={{ display: 'flex', background: 'var(--bg-subtle,#F1F5F9)', borderRadius: 8, padding: 3, border: '1px solid var(--border)', gap: 2 }}>
                {['all', 'any'].map(m => (
                  <button key={m} onClick={() => switchMode(m)}
                    style={{ padding: '4px 14px', borderRadius: 6, border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 700, fontFamily: 'var(--font-body)', transition: 'all 0.15s',
                      background: mode === m ? 'var(--text-primary,#0F172A)' : 'transparent',
                      color: mode === m ? '#fff' : 'var(--text-muted)',
                    }}>
                    {m.toUpperCase()}
                  </button>
                ))}
              </div>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {skills.length > 0
                  ? mode === 'all'
                    ? `Must have ALL: ${skills.join(', ')}`
                    : `Must have ANY of: ${skills.join(', ')}`
                  : 'Add at least one skill to search'}
              </span>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              {skills.length > 0 && (
                <button className="pf-btn-secondary" style={{ fontSize: 13 }} onClick={() => { setSkills([]); setResults(null); }}>
                  <X size={13} /> Clear
                </button>
              )}
              <button className="pf-btn-primary" style={{ fontSize: 13, background: 'var(--text-primary,#0F172A)' }} onClick={handleSearch} disabled={skills.length === 0 && !inputVal.trim()}>
                <Search size={13} /> Search
              </button>
            </div>
          </div>
        </div>

        {/* ── Results ── */}
        {loading && (
          <div style={{ textAlign: 'center', padding: 40 }}>
            <div className="pf-spinner" style={{ margin: '0 auto' }} />
          </div>
        )}

        {!loading && results !== null && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Users size={15} style={{ color: '#0EA5E9' }} />
                <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>
                  {totalUsers} employee{totalUsers !== 1 ? 's' : ''} found
                </span>
              </div>
            </div>

            {results.length === 0 ? (
              <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 60, textAlign: 'center' }}>
                <Search size={36} style={{ color: 'var(--text-muted)', marginBottom: 12 }} />
                <p style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>No employees found</p>
                <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>Try different or fewer skill filters</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {results.map(u => {
                  const initials = (u.full_name || 'U').split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
                  return (
                    <div key={u._id} style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: '18px 22px', boxShadow: '0 1px 4px rgba(0,0,0,0.04)', display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
                      {/* Avatar */}
                      <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'linear-gradient(135deg, #0EA5E9, #6366F1)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 14, flexShrink: 0 }}>{initials}</div>

                      {/* Name/email */}
                      <div style={{ flex: 1, minWidth: 160 }}>
                        <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 2 }}>{u.full_name}</p>
                        <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>{u.email}</p>
                      </div>

                      {/* Matched skills */}
                      <div style={{ flex: 2, display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
                        {u.matched_skills?.map(s => (
                          <span key={s} style={{ fontSize: 11, fontWeight: 600, background: '#ECFDF5', color: '#059669', padding: '3px 8px', borderRadius: 99, border: '1px solid rgba(5,150,105,0.2)' }}>{s}</span>
                        ))}
                        {(u.skills ?? []).filter(s => !u.matched_skills?.includes(s)).slice(0, 4).map(s => (
                          <span key={s} style={{ fontSize: 11, color: 'var(--text-muted)', background: 'var(--bg-subtle,#F1F5F9)', padding: '3px 8px', borderRadius: 99 }}>{s}</span>
                        ))}
                        {mode === 'any' && skills.length > 1 && (
                          <span style={{ fontSize: 11, fontWeight: 700, background: '#EEF2FF', color: '#4F46E5', padding: '3px 9px', borderRadius: 99, border: '1px solid rgba(79,70,229,0.2)', marginLeft: 2 }}>
                            {u.match_count}/{skills.length}
                          </span>
                        )}
                      </div>

                      {/* Resume score */}
                      {u.resume_score != null && (
                        <div style={{ textAlign: 'center', minWidth: 70 }}>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 2 }}>Resume</div>
                          <span style={{ fontWeight: 700, fontSize: 13, color: scoreColor(u.resume_score), background: scoreBg(u.resume_score), padding: '3px 9px', borderRadius: 99 }}>{u.resume_score}%</span>
                        </div>
                      )}

                      {/* View button */}
                      <button
                        style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#0EA5E9', fontSize: 12, fontWeight: 600, background: 'none', border: '1px solid #BAE6FD', borderRadius: 8, padding: '6px 12px', cursor: 'pointer' }}
                        onMouseEnter={e => e.currentTarget.style.background = '#E0F2FE'}
                        onMouseLeave={e => e.currentTarget.style.background = 'none'}
                        onClick={() => navigate(`/admin/users/${u._id}`)}
                      >
                        <Award size={12} /> Profile <ChevronRight size={12} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Pagination */}
            {totalPages > 1 && (
              <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 20 }}>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map(pg => (
                  <button key={pg} style={{ width: 34, height: 34, borderRadius: 8, border: pg === page ? 'none' : '1px solid var(--border)', background: pg === page ? 'var(--text-primary,#0F172A)' : 'var(--bg-surface)', color: pg === page ? '#fff' : 'var(--text-secondary)', fontWeight: 600, fontSize: 13, cursor: 'pointer' }}
                    onClick={() => doSearch(skills, pg)}>
                    {pg}
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {/* Empty state before searching */}
        {!loading && results === null && (
          <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 60, textAlign: 'center', boxShadow: '0 1px 4px rgba(0,0,0,0.04)' }}>
            <div style={{ width: 64, height: 64, borderRadius: '50%', background: '#E0F2FE', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
              <Search size={26} style={{ color: '#0EA5E9' }} />
            </div>
            <p style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>Search by skill</p>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', maxWidth: 340, margin: '0 auto' }}>
              Type skill names above and press Enter to add them as filters. Supports multiple skills simultaneously.
            </p>
          </div>
        )}

      </div>
    </AdminLayout>
  );
}
