/**
 * MediMind - symptom assessment page.
 *
 * Visual three-stage workflow: 01 Describe -> 02 Analyze -> 03 Results.
 * While the multi-agent assessment runs on the backend, a full-screen
 * AI processing overlay shows the agent checklist animation.
 */

import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import ProcessingOverlay from '../components/ProcessingOverlay.jsx'
import SymptomForm from '../components/SymptomForm.jsx'
import { getErrorMessage, medicalReportsAPI, predictionAPI } from '../services/api'
import { IconCheck, IconFileText, IconPulse, IconBrain } from '../components/Icons.jsx'

const STAGES = [
  { num: '01', label: 'Describe', icon: IconPulse },
  { num: '02', label: 'Analyze', icon: IconBrain },
  { num: '03', label: 'Results', icon: IconCheck },
]

export default function SymptomChecker() {
  const navigate = useNavigate()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)
  // MediMind 6.0: document + symptom fusion needs EXPLICIT consent (§22).
  // Default is NO - nothing from medical reports is used unless the user
  // actively chooses YES.
  const [reportAvailable, setReportAvailable] = useState(false)
  const [useReport, setUseReport] = useState(false)

  useEffect(() => {
    let active = true
    medicalReportsAPI
      .list({ report_type: 'CARDIAC', limit: 1 })
      .then((data) => { if (active) setReportAvailable((data.cardiac_count || 0) > 0) })
      .catch(() => { /* consent prompt is optional - hide on failure */ })
    return () => { active = false }
  }, [])

  const handleSubmit = async (formData) => {
    setSubmitting(true)
    setError(null)
    try {
      const assessment = await predictionAPI.predict({ ...formData, use_medical_report: useReport })
      sessionStorage.setItem('medimind_last_assessment', JSON.stringify(assessment))
      navigate('/prediction', { state: { assessment } })
    } catch (err) {
      setError(getErrorMessage(err))
      setSubmitting(false)
    }
  }

  return (
    <>
      {/* Stage indicator: 01 Describe -> 02 Analyze -> 03 Results */}
      <div className="stage-track" aria-label="Assessment progress: stage 1 of 3">
        {STAGES.map(({ num, label, icon: Icon }, index) => (
          <div key={num} style={{ display: 'contents' }}>
            {index > 0 && <div className={`stage-link${index <= 0 ? '' : ''}`} />}
            <div className={`stage-node${index === 0 ? ' active' : index < 0 ? ' done' : ''}`}>
              <span className="stage-num">{index === 0 ? <Icon size={14} /> : num}</span>
              <span className="stage-label">{num} · {label}</span>
            </div>
          </div>
        ))}
      </div>

      <p className="page-intro">
        Describe your symptoms in natural language or select them below. The multi-agent workflow —
        NLP extraction, preprocessing, ML prediction and recommendations — runs when you submit.
      </p>

      <ProcessingOverlay active={submitting} />
      {error && <div className="alert alert-danger">{error}</div>}

      {reportAvailable && (
        <div className="card" style={{ marginBottom: 14 }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <span className="card-icon"><IconFileText size={18} /></span>
            <div style={{ flex: 1 }}>
              <strong className="small">Use my latest cardiac report in this assessment?</strong>
              <p className="small muted" style={{ margin: '4px 0 8px' }}>
                If you choose YES, values from your uploaded cardiac report will be shown alongside the
                results as document-sourced context (clearly labelled). The AI model input itself does not change.
              </p>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className={`btn btn-sm ${useReport ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setUseReport(true)}
                >
                  YES
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${!useReport ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setUseReport(false)}
                >
                  NO
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <SymptomForm onSubmit={handleSubmit} submitting={submitting} />
    </>
  )
}
