/**
 * MediMind - profile page.
 *
 * Professional patient profile with a completion indicator and three
 * sections: Personal Information, Health Profile, Account Security.
 * Persistence contract unchanged: profileAPI.get / update / summary.
 */

import { useEffect, useState } from 'react'
import Loading from '../components/Loading.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import {
  IconCalendar,
  IconCheck,
  IconLock,
  IconPulse,
  IconShield,
  IconStethoscope,
  IconUser,
} from '../components/Icons.jsx'
import { getErrorMessage, profileAPI } from '../services/api'

function completionPercent(user) {
  let score = 0
  if (user?.name) score += 34
  if (user?.email) score += 33
  if (user?.age != null && user?.age !== '') score += 20
  if (user?.gender) score += 13
  return Math.min(100, score)
}

export default function Profile() {
  const { user, setUser } = useAuth()
  const [summary, setSummary] = useState(null)
  const [name, setName] = useState(user?.name || '')
  const [age, setAge] = useState(user?.age ?? '')
  const [gender, setGender] = useState(user?.gender || '')
  const [saving, setSaving] = useState(false)
  const [success, setSuccess] = useState(null)
  const [error, setError] = useState(null)

  // Always load fresh profile data from the API (the context user may be
  // stale after edits from another session or before any edits were made).
  useEffect(() => {
    let active = true
    profileAPI.get()
      .then((profile) => {
        if (!active) return
        setName(profile.name)
        setAge(profile.age ?? '')
        setGender(profile.gender || '')
        setUser(profile)
      })
      .catch(() => null)
    profileAPI.summary().then((s) => { if (active) setSummary(s) }).catch(() => setSummary(null))
    return () => { active = false }
  }, [setUser])

  const handleSave = async (event) => {
    event.preventDefault()
    setSaving(true)
    setSuccess(null)
    setError(null)
    try {
      const updated = await profileAPI.update({
        name: name.trim() || undefined,
        age: age === '' ? undefined : Number(age),
        gender: gender || undefined,
      })
      setUser(updated)
      // Keep the stored session copy in sync
      const stored = JSON.parse(localStorage.getItem('medimind_user') || '{}')
      localStorage.setItem('medimind_user', JSON.stringify({ ...stored, ...updated }))
      setSuccess('Profile updated successfully.')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  if (!user) return <Loading message="Loading profile…" />

  const completion = completionPercent(user)
  const r = (74 - 7) / 2
  const circ = 2 * Math.PI * r

  return (
    <>
      {/* Completion indicator */}
      <div className="card profile-complete-card">
        <div className="profile-complete-ring" role="img" aria-label={`Profile ${completion}% complete`}>
          <svg viewBox="0 0 74 74">
            <defs>
              <linearGradient id="pcGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#2dd4bf" />
                <stop offset="100%" stopColor="#2f74e5" />
              </linearGradient>
            </defs>
            <circle className="pc-track" cx="37" cy="37" r={r} strokeWidth="7" />
            <circle
              className="pc-value"
              cx="37"
              cy="37"
              r={r}
              strokeWidth="7"
              strokeDasharray={circ}
              strokeDashoffset={circ * (1 - completion / 100)}
            />
          </svg>
          <span className="pc-center">{completion}%</span>
        </div>
        <div className="profile-complete-meta" style={{ flex: 1 }}>
          <h2>Profile Completion</h2>
          <p>
            {completion < 100
              ? 'Add your age and gender in the Health Profile section below to help personalize your assessments.'
              : 'Your profile is complete — assessments can use all available context.'}
          </p>
        </div>
        <span className="avatar" style={{ width: 48, height: 48, fontSize: 16 }}>
          {(user.name || 'U').split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()}
        </span>
      </div>

      <div className="grid-2">
        {/* PERSONAL INFORMATION */}
        <div className="card" style={{ marginBottom: 0 }}>
          <div className="section-card-head">
            <span className="section-icon"><IconUser size={18} /></span>
            <div>
              <h3>Personal Information</h3>
              <p className="section-sub">From your MediMind account</p>
            </div>
          </div>
          <table className="detail-table">
            <tbody>
              <tr><td>Full name</td><td>{user.name}</td></tr>
              <tr><td>Email</td><td>{user.email}</td></tr>
              <tr>
                <td>Member since</td>
                <td>
                  {user.created_at
                    ? new Date(user.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })
                    : '-'}
                </td>
              </tr>
              {summary && (
                <>
                  <tr><td>Assessments run</td><td>{summary.total_assessments}</td></tr>
                  <tr><td>Reports saved</td><td>{summary.total_reports}</td></tr>
                </>
              )}
            </tbody>
          </table>
        </div>

        {/* HEALTH PROFILE (editable) */}
        <div className="card" style={{ marginBottom: 0 }}>
          <div className="section-card-head">
            <span className="section-icon"><IconStethoscope size={18} /></span>
            <div>
              <h3>Health Profile</h3>
              <p className="section-sub">Optional context used by the AI workflow</p>
            </div>
          </div>

          <form onSubmit={handleSave} noValidate>
            <label htmlFor="profile-name">Full name</label>
            <input id="profile-name" value={name} onChange={(e) => setName(e.target.value)} />

            <div className="form-row">
              <div>
                <label htmlFor="profile-age">Age</label>
                <input
                  id="profile-age" type="number" min="1" max="120"
                  value={age} onChange={(e) => setAge(e.target.value)}
                  placeholder="Not provided"
                />
              </div>
              <div>
                <label htmlFor="profile-gender">Gender</label>
                <select id="profile-gender" value={gender || ''} onChange={(e) => setGender(e.target.value)}>
                  <option value="">Prefer not to say</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            {success && <div className="alert alert-success">{success}</div>}
            {error && <div className="alert alert-danger">{error}</div>}

            <div className="flex-between mt-16">
              <button className="btn btn-primary" type="submit" disabled={saving}>
                <IconCheck size={16} />
                {saving ? 'Saving…' : 'Save Changes'}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => { setName(user.name); setAge(user.age ?? ''); setGender(user.gender || '') }}
              >
                Reset
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* ACCOUNT SECURITY */}
      <div className="card mt-24">
        <div className="section-card-head">
          <span className="section-icon"><IconLock size={18} /></span>
          <div>
            <h3>Account Security</h3>
            <p className="section-sub">How your account and data are protected</p>
          </div>
        </div>
        <div className="grid-3">
          <div className="status-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 5 }}>
            <span className="status-name"><IconShield size={15} /> Authentication</span>
            <span className="small muted">JWT session tokens with expiry</span>
          </div>
          <div className="status-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 5 }}>
            <span className="status-name"><IconLock size={15} /> Password</span>
            <span className="small muted">Stored as a bcrypt hash — never plaintext</span>
          </div>
          <div className="status-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 5 }}>
            <span className="status-name"><IconCalendar size={15} /> Data ownership</span>
            <span className="small muted">Symptoms, predictions & reports visible only to you</span>
          </div>
        </div>
      </div>

      <div className="disclaimer">
        <span className="disclaimer-icon"><IconPulse size={16} /></span>
        <span>
          MediMind collects only what is needed for the assessment workflow. Your symptom records,
          predictions and reports are visible only to your account. MediMind provides an AI-based
          preliminary health assessment — it is not a substitute for professional medical
          diagnosis, treatment, or emergency care.
        </span>
      </div>
    </>
  )
}
