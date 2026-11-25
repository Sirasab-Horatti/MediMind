/**
 * MediMind - assessment results page.
 *
 * Renders the multi-agent assessment:
 *   - prominent result card with donut confidence (REAL backend value)
 *   - ranked alternative predictions with probability bars
 *   - extracted symptoms (and negated ones)
 *   - grouped recommendations
 *   - ANIMATED five-agent workflow visualization
 *   - report generation (unchanged backend contract)
 */

import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import AgentPipeline from '../components/AgentPipeline.jsx'
import ConfidenceDonut from '../components/ConfidenceDonut.jsx'
import DifferentialPanel from '../components/DifferentialPanel.jsx'
import HealthGuidancePanel from '../components/HealthGuidancePanel.jsx'
import Loading from '../components/Loading.jsx'
import { DiseaseKnowledgeCard } from '../components/ProvenanceCards.jsx'
import {
  getSymptomIcon,
  IconAlertCircle,
  IconAlertTriangle,
  IconArrowRight,
  IconBrain,
  IconCheck,
  IconDownload,
  IconFileText,
  IconPulse,
  IconStethoscope,
} from '../components/Icons.jsx'
import { feedbackAPI, getErrorMessage, reportAPI } from '../services/api'

function formatDateTime(value) {
  if (!value) return new Date().toLocaleString()
  return new Date(value).toLocaleString(undefined, {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })
}

export default function Prediction() {
  const location = useLocation()
  const [assessment, setAssessment] = useState(null)
  const [generating, setGenerating] = useState(false)
  const [reportLink, setReportLink] = useState(null)
  const [reportError, setReportError] = useState(null)

  useEffect(() => {
    // From navigation state, or restored from sessionStorage after reload
    const fromState = location.state?.assessment
    if (fromState) {
      setAssessment(fromState)
      return
    }
    try {
      const saved = sessionStorage.getItem('medimind_last_assessment')
      if (saved) setAssessment(JSON.parse(saved))
    } catch {
      /* ignore corrupt cache */
    }
  }, [location.state])

  const handleGenerateReport = async () => {
    if (!assessment?.prediction_id) {
      setReportError(
        'This assessment was not saved to your history, so a report cannot be generated. Please sign in and run the assessment again.',
      )
      return
    }
    setGenerating(true)
    setReportError(null)
    try {
      const report = await reportAPI.generate(assessment.prediction_id)
      setReportLink(report.id)
    } catch (err) {
      setReportError(getErrorMessage(err))
    } finally {
      setGenerating(false)
    }
  }

  // ------------------------------------------------------------------
  // Empty state
  // ------------------------------------------------------------------
  if (!assessment) {
    return (
      <div className="card empty-state">
        <div className="empty-icon"><IconBrain size={30} /></div>
        <h2>No assessment to display</h2>
        <p className="muted">Run a symptom check to see results here.</p>
        <Link to="/symptom-checker" className="btn btn-primary">Open Symptom Assessment</Link>
      </div>
    )
  }

  const {
    extracted_symptoms: symptoms = [],
    negated_symptoms: negated = [],
    predicted_condition: condition,
    confidence,
    alternatives = [],
    precautions = [],
    explanation,
    recommendations = [],
    emergency_warning: emergency,
    executed_agents: agents = [],
    duration,
    severity,
    created_at: createdAt,
    disclaimer,
    medical_report_context: reportContext,
    disease_knowledge_link: diseaseLink,
  } = assessment

  return (
    <>
      {emergency && (
        <div className="emergency-banner" role="alert">
          <IconAlertTriangle size={20} />
          <span>{emergency}</span>
        </div>
      )}

      {/* MediMind 6.0: document-sourced context (only present when the user
          explicitly consented with YES on the assessment form) */}
      {reportContext && (
        <div className="card" style={{ marginTop: 14 }}>
          <div className="card-head">
            <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <IconFileText size={18} /> {reportContext.label}
            </h2>
          </div>
          <p className="small muted" style={{ marginTop: 0 }}>
            Report date: {reportContext.report_date ? new Date(reportContext.report_date).toLocaleDateString() : 'unknown'} ·
            {' '}<Link to={`/medical-reports/${reportContext.report_id}`}>open the full report</Link>
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {(reportContext.parameters || []).map((row, index) => (
              <span key={index} className="chip" style={{ cursor: 'default' }}>
                {row.label}: <strong>{row.value}{row.unit ? ` ${row.unit}` : ''}</strong>
              </span>
            ))}
          </div>
          <p className="small muted" style={{ margin: '8px 0 0' }}>{reportContext.note}</p>
        </div>
      )}

      {/* RESULT HERO with donut confidence */}
      <div className="result-hero">
        <div style={{ display: 'flex', alignItems: 'center', gap: 30, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 260 }}>
            <div className="result-label">
              <IconSparkleInline />
              Preliminary Assessment
            </div>
            <div className="result-condition">{condition || 'Not determined'}</div>
            <p style={{ color: '#a9bcd9', fontSize: 14, maxWidth: 480 }}>
              Based on the symptoms provided, the model identified{' '}
              <strong style={{ color: '#fff' }}>{condition || 'no condition'}</strong> as the
              highest-probability condition.
            </p>
            <div className="result-meta">
              {formatDateTime(createdAt)}
              {assessment.model_name && <> · Model: <strong style={{ color: '#cddcf1' }}>{assessment.model_name}</strong></>}
            </div>
          </div>

          {confidence != null && (
            <ConfidenceDonut value={confidence} size={158} />
          )}
        </div>
      </div>

      {/* AGENT WORKFLOW (animated, sequential) */}
      <div className="card pipeline-card">
        <div className="card-head">
          <div>
            <h2>AI Agent Workflow</h2>
            <p className="card-sub mb-0">
              Five specialized agents processed this assessment, in execution order.
            </p>
          </div>
          <span className="badge badge-teal">Agentic AI Pipeline</span>
        </div>
        <AgentPipeline agents={agents} runKey={agents.join('|')} />
        {assessment.errors?.length > 0 && (
          <div className="alert alert-warning" style={{ marginTop: 14 }}>
            {assessment.errors.join(' ')}
          </div>
        )}
      </div>

      <div className="grid-2">
        {/* SYMPTOMS ANALYZED */}
        <div className="card">
          <div className="card-head">
            <div>
              <h2>Symptoms Analyzed</h2>
              <p className="card-sub mb-0">Extracted by the NLP engine from your description.</p>
            </div>
          </div>
          {symptoms.length > 0 ? (
            <div className="chip-container">
              {symptoms.map((symptom) => {
                const Icon = getSymptomIcon(symptom)
                return (
                  <span key={symptom} className="chip">
                    <Icon size={14} />
                    <span style={{ textTransform: 'capitalize' }}>{symptom}</span>
                  </span>
                )
              })}
            </div>
          ) : (
            <p className="muted">No structured symptoms recorded.</p>
          )}

          {negated.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <p className="small" style={{ fontWeight: 650, color: 'var(--success)', marginBottom: 6 }}>
                Ruled out during analysis
              </p>
              <div className="chip-container" style={{ marginTop: 4 }}>
                {negated.map((symptom) => (
                  <span key={symptom} className="chip chip-negated">
                    <IconCheck size={13} />
                    No {symptom} detected
                  </span>
                ))}
              </div>
            </div>
          )}

          {(duration || severity) && (
            <div className="detail-table" style={{ marginTop: 14 }}>
              {duration && (
                <div style={{ display: 'flex', gap: 12, padding: '8px 0', borderBottom: '1px dashed var(--border)' }}>
                  <span className="muted small" style={{ width: 110 }}>Duration</span>
                  <span style={{ fontWeight: 600, fontSize: 14 }}>{duration}</span>
                </div>
              )}
              {severity && (
                <div style={{ display: 'flex', gap: 12, padding: '8px 0' }}>
                  <span className="muted small" style={{ width: 110 }}>Severity</span>
                  <span style={{ fontWeight: 600, fontSize: 14, textTransform: 'capitalize' }}>{severity}</span>
                </div>
              )}
            </div>
          )}

          {assessment.suggested_symptoms?.length > 0 && (
            <p className="small muted" style={{ marginTop: 12, marginBottom: 0 }}>
              Often reported with these: {assessment.suggested_symptoms.join(', ')}.
            </p>
          )}
        </div>

        {/* ALTERNATIVE PREDICTIONS */}
        <div className="card">
          <div className="card-head">
            <div>
              <h2>Alternative Predictions</h2>
              <p className="card-sub mb-0">Other conditions the model considered, probability-ranked.</p>
            </div>
          </div>
          {alternatives.length === 0 ? (
            <p className="muted">No alternative probabilities available for this model.</p>
          ) : (
            alternatives.map((alt, index) => (
              <div key={alt.condition} className="alt-row">
                <span className="alt-rank">{index + 1}</span>
                <span className="alt-name">{alt.condition}</span>
                <span className="alt-bar">
                  <span style={{ display: 'block', width: `${Math.min(alt.probability * 100, 100)}%` }} />
                </span>
                <span className="alt-pct">{(alt.probability * 100).toFixed(1)}%</span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* EXPLAINABLE AI - why did the system produce this assessment? */}
      {explanation && (
        <div className="card">
          <div className="card-head">
            <div>
              <h2>Why did the system produce this assessment?</h2>
              <p className="card-sub mb-0">
                Feature-based explanation derived from the trained model's own coefficients.
              </p>
            </div>
            <span className="badge badge-teal">Explainable AI</span>
          </div>

          {explanation.summary && <p style={{ marginTop: 0 }}>{explanation.summary}</p>}

          {(explanation.supporting_evidence || []).length > 0 && (
            <div style={{ marginTop: 12 }}>
              <p className="section-eyebrow" style={{ marginBottom: 8 }}>Symptoms supporting the prediction</p>
              {explanation.supporting_evidence.map((item) => {
                const maxV = explanation.supporting_evidence[0]?.contribution || 1
                return (
                  <div key={item.feature} className="alt-row">
                    <span className="alt-name" style={{ textTransform: 'capitalize', minWidth: 130 }}>{item.feature.replace(/_/g, ' ')}</span>
                    <span className="alt-bar">
                      <span style={{ display: 'block', width: `${(item.contribution / maxV) * 100}%`, background: 'var(--teal-500, #14b8a6)' }} />
                    </span>
                    <span className="alt-pct">{item.contribution.toFixed(3)}</span>
                  </div>
                )
              })}
            </div>
          )}

          {(explanation.contradicting_evidence || []).length > 0 && (
            <div style={{ marginTop: 14 }}>
              <p className="section-eyebrow" style={{ marginBottom: 8 }}>Evidence counting against it</p>
              <div className="chip-container">
                {explanation.contradicting_evidence.map((item) => (
                  <span key={item.feature} className="chip chip-negated">{item.feature.replace(/_/g, ' ')}</span>
                ))}
              </div>
            </div>
          )}

          {(explanation.alternative_evidence || []).length > 0 && (
            <div style={{ marginTop: 14 }}>
              <p className="section-eyebrow" style={{ marginBottom: 8 }}>Why the alternatives also scored</p>
              {explanation.alternative_evidence.map((alt) => (
                <div key={alt.condition} className="small" style={{ padding: '6px 0', borderBottom: '1px dashed var(--border)' }}>
                  <strong>{alt.condition}</strong>
                  {alt.probability != null && <span className="muted"> ({(alt.probability * 100).toFixed(1)}%)</span>}
                  {alt.supporting_features?.length > 0 && (
                    <span className="muted"> — influenced by: {alt.supporting_features.map((f) => f.feature.replace(/_/g, ' ')).join(', ')}</span>
                  )}
                </div>
              ))}
            </div>
          )}

          <p className="small muted" style={{ marginTop: 14, marginBottom: 0 }}>{explanation.limitations}</p>
        </div>
      )}

      {/* RECOMMENDATIONS */}
      <div className="card">
        <div className="card-head">
          <div>
            <h2>AI-Generated General Guidance</h2>
            <p className="card-sub mb-0">
              Grouped by the Recommendation Agent — general guidance, not a prescription.
            </p>
          </div>
        </div>

        <div className="grid-2">
          <RecoGroup
            title="General Care"
            tone="#eff6ff"
            items={precautions.slice(0, Math.ceil(precautions.length / 2))}
          />
          <RecoGroup
            title="What to Monitor"
            tone="#f0fdfa"
            items={precautions.slice(Math.ceil(precautions.length / 2))}
          />
          <RecoGroup
            title="When to Consult a Doctor"
            tone="#f6fbff"
            items={recommendations}
          />
          <RecoGroup
            title="Urgent Warning Signs"
            tone="#fef3f2"
            urgent
            items={[
              'If symptoms suddenly worsen or new severe symptoms appear, seek medical care promptly.',
              'Difficulty breathing, chest pain, fainting, or confusion always require urgent attention.',
            ]}
          />
        </div>
      </div>

      {/* MediMind 9.2: healthcare suggestions first, clinically gated medicine info */}
      <HealthGuidancePanel symptoms={symptoms} severity={severity} duration={duration} />

      {/* MediMind 9.0 §24/§34: provenanced knowledge linkage + evidence provenance */}
      <DiseaseKnowledgeCard link={diseaseLink} />

      {/* MediMind 9.1: knowledge-grounded differential (additive, not a diagnosis) */}
      <DifferentialPanel symptoms={symptoms} />

      {/* REPORT ACTIONS */}
      {reportError && <div className="alert alert-danger">{reportError}</div>}
      {reportLink && (
        <div className="alert alert-success">
          Report saved. <Link to={`/reports/${reportLink}`}>View it in Reports</Link> or download the PDF from there.
        </div>
      )}

      <div className="card">
        <div className="flex-between">
          <div>
            <h2 className="mb-0" style={{ fontSize: 17 }}>Save as health report</h2>
            <p className="muted small mb-0">
              Stores this assessment as a structured report with a downloadable PDF version.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Link to="/symptom-checker" className="btn btn-secondary">New Assessment</Link>
            <button className="btn btn-primary" onClick={handleGenerateReport} disabled={generating}>
              <IconFileText size={16} />
              {generating ? 'Generating…' : reportLink ? 'View Report' : 'Generate Report'}
            </button>
          </div>
        </div>
        {reportLink && (
          <a
            className="btn btn-secondary btn-sm mt-16"
            href={reportAPI.pdfUrl(reportLink)}
            target="_blank"
            rel="noreferrer"
          >
            <IconDownload size={15} />
            Download PDF
          </a>
        )}
      </div>

      {/* FEEDBACK - was this assessment useful? */}
      {assessment.prediction_id && <FeedbackCard predictionId={assessment.prediction_id} />}

      <p className="small muted" style={{ textAlign: 'center', maxWidth: 720, margin: '0 auto 8px' }}>
        {disclaimer || 'MediMind provides an AI-based preliminary health assessment and is not a substitute for professional medical diagnosis, treatment, or emergency care.'}
      </p>
    </>
  )
}

/* "Was this assessment useful?" feedback card */
function FeedbackCard({ predictionId }) {
  const [rating, setRating] = useState(null)
  const [comment, setComment] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  async function send(optionalRating) {
    const chosen = optionalRating || rating
    if (!chosen) return
    setSaving(true)
    setError(null)
    try {
      await feedbackAPI.submit({
        prediction_id: predictionId,
        rating: chosen,
        comment: comment.trim() || null,
      })
      setRating(chosen)
      setSubmitted(true)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  if (submitted) {
    return (
      <div className="alert alert-success" style={{ marginBottom: 18 }}>
        Thank you for your feedback — it has been recorded for review by the MediMind team.
      </div>
    )
  }

  return (
    <div className="card" style={{ marginBottom: 18 }}>
      <div className="flex-between" style={{ flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 className="mb-0" style={{ fontSize: 16 }}>Was this assessment useful?</h2>
          <p className="muted small mb-0">Your feedback is reviewed by humans and never retrains the model automatically.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {[['HELPFUL', 'Helpful'], ['NOT_HELPFUL', 'Not helpful'], ['INCORRECT', 'Incorrect'], ['OTHER', 'Other']].map(([value, label]) => (
            <button
              key={value}
              type="button"
              className={`btn btn-sm ${rating === value ? 'btn-primary' : 'btn-secondary'}`}
              disabled={saving}
              onClick={() => setRating(value)}
            >
              {label}
            </button>
          ))}
          <button type="button" className="btn btn-primary btn-sm" disabled={!rating || saving} onClick={() => send()}>
            {saving ? 'Sending…' : 'Send'}
          </button>
        </div>
      </div>
      {rating && (
        <textarea
          className="input"
          rows={2}
          style={{ marginTop: 12 }}
          placeholder="Optional: tell us more (e.g. what felt wrong or missing)…"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          maxLength={2000}
        />
      )}
      {error && <div className="alert alert-danger" style={{ marginTop: 10 }}>{error}</div>}
    </div>
  )
}

/* Grouped recommendation block */
function RecoGroup({ title, items, tone, urgent = false }) {
  if (!items || items.length === 0) return null
  return (
    <div className={`reco-group${urgent ? ' urgent' : ''}`}>
      <div className="reco-group-head">
        <span
          className="reco-icon"
          style={{ background: tone, color: urgent ? 'var(--danger)' : 'var(--blue-600)' }}
        >
          {urgent ? <IconAlertCircle size={15} /> : <IconStethoscope size={15} />}
        </span>
        {title}
      </div>
      <ul>
        {items.map((item, index) => <li key={index}>{item}</li>)}
      </ul>
    </div>
  )
}

function IconSparkleInline() {
  return <IconPulse size={14} />
}
