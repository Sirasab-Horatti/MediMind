/**
 * MediMind 9.1 - knowledge-grounded differential panel.
 *
 * Shows the clinical-intelligence layer alongside (never instead of) the
 * existing ML assessment:
 *   recognized symptoms -> ranked possible considerations -> supporting
 *   symptoms, missing information, risk factors, warning indicators,
 *   investigations to discuss, evidence sources and model limitations.
 *
 * Ranking scores are explicitly labelled as NOT clinical probabilities.
 */

import { useEffect, useState } from 'react'
import {
  IconAlertTriangle,
  IconBrain,
  IconCheck,
  IconStethoscope,
} from './Icons.jsx'
import { clinicalIntelligenceAPI, getErrorMessage } from '../services/api'

function SourceLine({ sources }) {
  if (!sources || sources.length === 0) return null
  return (
    <p className="small muted" style={{ margin: '6px 0 0' }}>
      Sources:{' '}
      {sources.map((source, index) => (
        <span key={source.source_key || index}>
          {index > 0 ? ' · ' : ''}
          {source.url ? (
            <a href={source.url} target="_blank" rel="noreferrer">{source.name}</a>
          ) : source.name}
          {source.authority_tier ? ` (tier ${source.authority_tier})` : ''}
        </span>
      ))}
    </p>
  )
}

export default function DifferentialPanel({ symptoms = [], text = null, patientId = null }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [showLimitations, setShowLimitations] = useState(false)

  const hasInput = (symptoms && symptoms.length > 0) || (text && text.trim())

  useEffect(() => {
    if (!hasInput) return
    let active = true
    setLoading(true)
    setError(null)
    clinicalIntelligenceAPI
      .assess({
        text: text || null,
        canonical_symptoms: symptoms && symptoms.length ? symptoms : null,
        patient_id: patientId,
      })
      .then((result) => { if (active) setData(result) })
      .catch((err) => { if (active) setError(getErrorMessage(err)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [hasInput, text, patientId, JSON.stringify(symptoms)])

  if (!hasInput) return null

  return (
    <div className="card" style={{ marginBottom: 18 }}>
      <div className="card-head">
        <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <IconBrain size={18} /> Knowledge-grounded differential
        </h2>
        <span className="badge badge-teal">9.1 · possible considerations</span>
      </div>

      <p className="small muted" style={{ marginTop: 0 }}>
        Deterministic red-flag rules and cited disease knowledge applied to the recognized
        symptoms. This enriches the assessment above — it does not change or replace the
        model&apos;s prediction, and it is not a diagnosis.
      </p>

      {loading && <p className="small muted">Reviewing cited knowledge…</p>}
      {error && <div className="alert alert-danger">{error}</div>}

      {data && (
        <>
          {data.urgent_warning && (
            <div className="alert alert-danger" style={{ display: 'flex', gap: 8 }}>
              <IconAlertTriangle size={18} />
              <span>
                A warning pattern was detected. Do not wait — seek urgent or emergency
                professional care now.
              </span>
            </div>
          )}

          <div style={{ marginTop: 12 }}>
            <strong className="small">Recognized symptoms</strong>
            <div className="chip-container">
              {data.recognized_symptoms.canonical.length === 0 && (
                <span className="small muted">No canonical symptom was recognized.</span>
              )}
              {data.recognized_symptoms.canonical.map((symptom) => (
                <span key={symptom} className="chip" style={{ cursor: 'default' }}>
                  {symptom}
                </span>
              ))}
              {data.recognized_symptoms.negated.map((symptom) => (
                <span key={`neg-${symptom}`} className="chip chip-negated" style={{ cursor: 'default' }}>
                  <IconCheck size={13} /> {symptom} (denied)
                </span>
              ))}
            </div>
            {(data.recognized_symptoms.variants_found || []).length > 0 && (
              <p className="small muted" style={{ margin: 0 }}>
                Matched phrasing:{' '}
                {data.recognized_symptoms.variants_found
                  .map((v) => `“${v.matched_text}” → ${v.canonical}`)
                  .join('; ')}
              </p>
            )}
          </div>

          <div style={{ marginTop: 18 }}>
            <strong className="small">Ranked considerations</strong>
            {(data.possible_conditions || []).length === 0 && (
              <p className="small muted">
                No condition in the curated knowledge base matched these terms. That is
                not reassurance — please discuss ongoing symptoms with a professional.
              </p>
            )}
            {(data.possible_conditions || []).map((condition) => (
              <div
                key={condition.disease_id}
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: 12,
                  padding: 12,
                  marginTop: 10,
                }}
              >
                <div className="flex-between" style={{ flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <strong>{condition.canonical_name}</strong>
                    {condition.category && (
                      <span className="badge badge-muted" style={{ marginLeft: 8 }}>
                        {condition.category}
                      </span>
                    )}
                  </div>
                  <span className="small muted">
                    relevance {Math.round((condition.knowledge_relevance || 0) * 100)}%
                    {condition.model_confidence != null && (
                      <> · model {Math.round(condition.model_confidence * 100)}%</>
                    )}
                  </span>
                </div>

                {condition.supporting_symptoms.length > 0 ? (
                  <div className="chip-container" style={{ margin: '8px 0 0' }}>
                    {condition.supporting_symptoms.map((symptom) => (
                      <span key={symptom} className="chip" style={{ cursor: 'default' }}>
                        {symptom}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="small muted" style={{ margin: '6px 0 0' }}>
                    No curated symptom link matched; this appears only from the model.
                  </p>
                )}

                <p className="small" style={{ margin: '8px 0 0' }}>{condition.why_it_appeared}</p>

                {condition.missing_information.length > 0 && (
                  <p className="small muted" style={{ margin: '6px 0 0' }}>
                    Not reported but commonly documented:{' '}
                    {condition.missing_information.join(', ')}
                  </p>
                )}

                {condition.matched_risk_factors.length > 0 && (
                  <p className="small muted" style={{ margin: '6px 0 0' }}>
                    Risk factors from your context:{' '}
                    {condition.matched_risk_factors.map((r) => r.factor).join(', ')}
                  </p>
                )}

                {condition.investigations_to_discuss.length > 0 && (
                  <p className="small muted" style={{ margin: '6px 0 0' }}>
                    Investigations a professional may discuss:{' '}
                    {condition.investigations_to_discuss.map((t) => t.test_name).join(', ')}
                  </p>
                )}

                <SourceLine sources={condition.evidence_sources} />
              </div>
            ))}
            <p className="small muted" style={{ marginTop: 8 }}>
              Ranking combines curated symptom relevance, supplied context and (when
              available) model output. It is <strong>not</strong> a clinical probability.
            </p>
          </div>

          {(data.red_flags || []).length > 0 && (
            <div style={{ marginTop: 18 }}>
              <strong className="small">Warning indicators</strong>
              {data.red_flags.map((flag, index) => (
                <div
                  key={`${flag.rule_code || flag.symptom || 'flag'}-${index}`}
                  className="alert alert-danger"
                  style={{ marginTop: 8 }}
                >
                  <IconAlertTriangle size={16} />{' '}
                  <strong>{flag.condition_context || flag.finding}</strong>
                  {' — '}
                  {flag.message || flag.action}
                </div>
              ))}
            </div>
          )}

          {(data.missing_information || []).length > 0 && (
            <div style={{ marginTop: 18 }}>
              <strong className="small">Missing information</strong>
              <ul className="small muted" style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                {data.missing_information.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {(data.questions_to_ask || []).length > 0 && (
            <div style={{ marginTop: 14 }}>
              <strong className="small">Useful follow-up questions</strong>
              <ul className="small muted" style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                {data.questions_to_ask.slice(0, 5).map((q, index) => (
                  <li key={index}>
                    {q.question} <span className="muted">— {q.why}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div style={{ marginTop: 18 }}>
            <div className="flex-between" style={{ flexWrap: 'wrap', gap: 8 }}>
              <span className="small muted">
                Engine {data.engine_version} · model:{' '}
                {data.model.available ? data.model.model_name : 'unavailable (knowledge only)'}
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowLimitations((value) => !value)}
              >
                <IconStethoscope size={14} /> {showLimitations ? 'Hide' : 'Show'} limitations
              </button>
            </div>
            {showLimitations && (
              <ul className="small muted" style={{ margin: '8px 0 0', paddingLeft: 18 }}>
                {(data.limitations || []).map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            )}
          </div>

          <p className="small muted" style={{ marginTop: 12, marginBottom: 0 }}>
            {data.disclaimer}
          </p>
        </>
      )}
    </div>
  )
}
