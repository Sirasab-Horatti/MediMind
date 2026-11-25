/**
 * MediMind frontend - API service layer.
 *
 * All backend communication goes through this module. The base URL is
 * configurable via VITE_API_URL (for production builds); in development
 * the Vite dev server proxies /api to the FastAPI backend.
 */

import axios from 'axios'

const baseURL = import.meta.env.VITE_API_URL || '/api'

const api = axios.create({
  baseURL,
  timeout: 60000,
  headers: { 'Content-Type': 'application/json' },
})

// ------------------------------------------------------------------
// Auth token handling
// ------------------------------------------------------------------

const TOKEN_KEY = 'medimind_token'
const USER_KEY = 'medimind_user'

export function getToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function storeSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token)
  localStorage.setItem(USER_KEY, JSON.stringify(user))
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
}

// Attach the JWT to every request when present
api.interceptors.request.use((config) => {
  const token = getToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// Centralised error extraction -> human-readable messages
export function getErrorMessage(error) {
  if (error.code === 'ECONNABORTED') {
    return 'The request timed out. Please check your connection and try again.'
  }
  if (error.response) {
    const detail = error.response.data?.detail
    if (typeof detail === 'string') return detail
    if (Array.isArray(detail) && detail.length > 0) {
      return detail[0].msg || 'Invalid input. Please check the form.'
    }
    return `Request failed (${error.response.status}). Please try again.`
  }
  if (error.request) {
    return 'Cannot reach the MediMind server. Please make sure the backend is running.'
  }
  return error.message || 'An unexpected error occurred.'
}

// ------------------------------------------------------------------
// Auth endpoints
// ------------------------------------------------------------------

export const authAPI = {
  register: (data) => api.post('/auth/register', data).then((r) => r.data),
  login: (data) => api.post('/auth/login', data).then((r) => r.data),
  logout: () => api.post('/auth/logout').then((r) => r.data),
  me: () => api.get('/auth/me').then((r) => r.data),
}

// ------------------------------------------------------------------
// Symptom / prediction endpoints
// ------------------------------------------------------------------

export const symptomAPI = {
  analyze: (text) => api.post('/symptoms/analyze', { text }).then((r) => r.data),
  vocabulary: () => api.get('/symptoms/vocabulary').then((r) => r.data.symptoms),
}

export const predictionAPI = {
  predict: (payload) => api.post('/prediction/predict', payload).then((r) => r.data),
  history: (limit = 10) =>
    api.get('/prediction/history', { params: { limit } }).then((r) => r.data),
}

// ------------------------------------------------------------------
// Chat endpoint
// ------------------------------------------------------------------

export const chatAPI = {
  sendMessage: (payload) => api.post('/chat/message', payload).then((r) => r.data),
}

// ------------------------------------------------------------------
// Report endpoints
// ------------------------------------------------------------------

export const reportAPI = {
  list: () => api.get('/reports').then((r) => r.data),
  get: (id) => api.get(`/reports/${id}`).then((r) => r.data),
  generate: (predictionId) =>
    api.post('/reports/generate', { prediction_id: predictionId }).then((r) => r.data),
  pdfUrl: (id) => `${baseURL}/reports/${id}/pdf`,
}

// ------------------------------------------------------------------
// Profile endpoints
// ------------------------------------------------------------------

export const profileAPI = {
  get: () => api.get('/profile').then((r) => r.data),
  update: (data) => api.put('/profile', data).then((r) => r.data),
  summary: () => api.get('/profile/summary').then((r) => r.data),
  summarySections: () => api.get('/profile/summary/sections').then((r) => r.data),
}

// ------------------------------------------------------------------
// System endpoints
// ------------------------------------------------------------------

export const systemAPI = {
  health: () => api.get('/health').then((r) => r.data),
  modelInfo: () => api.get('/model/info').then((r) => r.data),
}

// ------------------------------------------------------------------
// Voice endpoints (MediMind 5.0)
// ------------------------------------------------------------------

export const voiceAPI = {
  languages: () => api.get('/voice/languages').then((r) => r.data),
  capabilities: () => api.get('/voice/capabilities').then((r) => r.data),
  getSettings: () => api.get('/voice/settings').then((r) => r.data),
  updateSettings: (data) => api.put('/voice/settings', data).then((r) => r.data),
  normalize: (text, language = 'auto') =>
    api.post('/voice/normalize', { text, language }).then((r) => r.data),
  search: (query, language = 'auto', limit = 8) =>
    api.post('/voice/search', { query, language, limit }).then((r) => r.data),
  createMessage: (data) => api.post('/voice/messages', data).then((r) => r.data),
  listMessages: (limit = 50) =>
    api.get('/voice/messages', { params: { limit } }).then((r) => r.data),
  deleteMessage: (id) => api.delete(`/voice/messages/${id}`).then((r) => r.data),
  audioUrl: (id) => `${baseURL}/voice/messages/${id}/audio`,
  adminVoiceAnalytics: (days = 30) =>
    api.get('/voice/admin/voice-analytics', { params: { days } }).then((r) => r.data),
}

// ------------------------------------------------------------------
// Medical reports (MediMind 6.0 - specialized report intelligence)
// ------------------------------------------------------------------

export const medicalReportsAPI = {
  specialties: () => api.get('/medical-reports/specialties').then((r) => r.data),
  list: (params = {}) => api.get('/medical-reports', { params }).then((r) => r.data),
  get: (id) => api.get(`/medical-reports/${id}`).then((r) => r.data),
  upload: (file, { reportTypeHint, reportDate } = {}, onUploadProgress) => {
    const form = new FormData()
    form.append('file', file)
    if (reportTypeHint) form.append('report_type_hint', reportTypeHint)
    if (reportDate) form.append('report_date', reportDate)
    return api.post('/medical-reports', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
      onUploadProgress,
    }).then((r) => r.data)
  },
  remove: (id) => api.delete(`/medical-reports/${id}`).then((r) => r.data),
  downloadUrl: (id) => `${baseURL}/medical-reports/${id}/download`,
  compare: (id) => api.get(`/medical-reports/${id}/compare`).then((r) => r.data),
  evidence: () => api.get('/medical-reports/evidence').then((r) => r.data),
  adminAnalytics: () => api.get('/medical-reports/admin/analytics').then((r) => r.data),
  askQuestion: (question, { reportId, language } = {}) =>
    api.post('/chat/report-question', { question, report_id: reportId, language: language || 'en' })
      .then((r) => r.data),
  doctorList: (params = {}) => api.get('/doctor/medical-reports', { params }).then((r) => r.data),
  setReview: (id, review_status, review_notes) =>
    api.put(`/doctor/medical-reports/${id}/review`, { review_status, review_notes }).then((r) => r.data),
}

// ------------------------------------------------------------------
// AI Gateway (MediMind 6.5 - availability / fallback / reliability)
// ------------------------------------------------------------------

export const aiAPI = {
  health: () => api.get('/ai/health', { timeout: 10000 }).then((r) => r.data),
  chat: (payload) =>
    api
      .post('/ai/chat', payload, { timeout: 30000 })
      .then((r) => r.data),
  // MediMind 7.0: unified evidence-grounded Q&A (typed AND voice)
  ask: (question, { reportId, language } = {}) =>
    api
      .post(
        '/knowledge/ask',
        { question, report_id: reportId, language: language || 'en' },
        { timeout: 30000 },
      )
      .then((r) => r.data),
  topics: (specialty) =>
    api.get('/knowledge/topics', { params: specialty ? { specialty } : {} }).then((r) => r.data),
  topic: (topicId) => api.get(`/knowledge/topics/${topicId}`).then((r) => r.data),
  adminSources: () => api.get('/admin/knowledge/sources').then((r) => r.data),
  addSource: (payload) => api.post('/admin/knowledge/sources', payload).then((r) => r.data),
  setSourceStatus: (sourceKey, status) =>
    api.put(`/admin/knowledge/sources/${sourceKey}/status?new_status=${status}`).then((r) => r.data),
  knowledgeStats: () => api.get('/admin/knowledge/stats').then((r) => r.data),
}

// ------------------------------------------------------------------
// Admin endpoints (RBAC: server rejects non-admins regardless of UI)
// ------------------------------------------------------------------

export const adminAPI = {
  overview: () => api.get('/admin/overview').then((r) => r.data),
  aiHealth: () => api.get('/admin/ai/health').then((r) => r.data),
  users: (params = {}) => api.get('/admin/users', { params }).then((r) => r.data),
  createUser: (data) => api.post('/admin/users', data).then((r) => r.data),
  changeRole: (userId, role) =>
    api.put(`/admin/users/${userId}/role`, { role }).then((r) => r.data),
  deleteUser: (userId) => api.delete(`/admin/users/${userId}`).then((r) => r.data),
  doctors: () => api.get('/admin/doctors').then((r) => r.data),
  assignments: () => api.get('/admin/assignments').then((r) => r.data),
  createAssignment: (data) => api.post('/admin/assignments', data).then((r) => r.data),
  deleteAssignment: (id) => api.delete(`/admin/assignments/${id}`).then((r) => r.data),
  auditLogs: (params = {}) => api.get('/admin/audit-logs', { params }).then((r) => r.data),
}

// ------------------------------------------------------------------
// Doctor workspace endpoints (assignment-scoped; enforced server-side)
// ------------------------------------------------------------------

export const doctorAPI = {
  overview: () => api.get('/doctor/overview').then((r) => r.data),
  patients: (params = {}) => api.get('/doctor/patients', { params }).then((r) => r.data),
  patientDetail: (patientId) => api.get(`/doctor/patients/${patientId}`).then((r) => r.data),
  addNote: (patientId, data) =>
    api.post(`/doctor/patients/${patientId}/notes`, data).then((r) => r.data),
  setReviewStatus: (predictionId, review_status) =>
    api.put(`/doctor/predictions/${predictionId}/review`, { review_status }).then((r) => r.data),
  reportDetail: (reportId) => api.get(`/doctor/reports/${reportId}`).then((r) => r.data),
  reportPdfUrl: (reportId) => `${baseURL}/doctor/reports/${reportId}/pdf`,
}

// ------------------------------------------------------------------
// Feedback (assessments; reviewed by admins, never auto-retrains)
// ------------------------------------------------------------------

export const feedbackAPI = {
  submit: (data) => api.post('/feedback', data).then((r) => r.data),
  adminList: (params = {}) => api.get('/admin/feedback', { params }).then((r) => r.data),
}

// ------------------------------------------------------------------
// System analytics (real per-day series, admin-only)
// ------------------------------------------------------------------

export const analyticsAPI = {
  overview: (days = 30) => api.get('/admin/analytics', { params: { days } }).then((r) => r.data),
}

// ------------------------------------------------------------------
// Model Lab (real stored metrics; version registry is metadata-only)
// ------------------------------------------------------------------

export const modelAPI = {
  catalog: () => api.get('/models/catalog').then((r) => r.data),
  datasetInfo: () => api.get('/models/dataset-info').then((r) => r.data),
  versions: () => api.get('/models/versions').then((r) => r.data),
  registerVersion: (data) => api.post('/models/versions', data).then((r) => r.data),
}

// ------------------------------------------------------------------
// Health timeline (chronological real events)
// ------------------------------------------------------------------

export const timelineAPI = {
  mine: (limit = 150) => api.get('/timeline', { params: { limit } }).then((r) => r.data),
  forPatient: (patientId) => api.get(`/timeline/${patientId}`).then((r) => r.data),
}

// ------------------------------------------------------------------
// Monitoring (patient-entered) + Alerts
// ------------------------------------------------------------------

export const monitoringAPI = {
  create: (data) => api.post('/monitoring', data).then((r) => r.data),
  mine: (params = {}) => api.get('/monitoring', { params }).then((r) => r.data),
  summary: () => api.get('/monitoring/summary').then((r) => r.data),
}

export const alertsAPI = {
  mine: (params = {}) => api.get('/alerts', { params }).then((r) => r.data),
  markRead: (id) => api.post(`/alerts/${id}/read`).then((r) => r.data),
  acknowledge: (id) => api.post(`/alerts/${id}/acknowledge`).then((r) => r.data),
  resolve: (id) => api.post(`/alerts/${id}/resolve`).then((r) => r.data),
  doctorAlerts: (params = {}) => api.get('/doctor/alerts', { params }).then((r) => r.data),
}

export const adminAlertsAPI = {
  stats: () => api.get('/admin/alert-stats').then((r) => r.data),
}

// ------------------------------------------------------------------
// Clinical intelligence 9.1 (knowledge-grounded differential + reports)
// ------------------------------------------------------------------

export const clinicalIntelligenceAPI = {
  assess: (data) => api.post('/clinical/differential/assess', data).then((r) => r.data),
  diseaseKnowledge: (id) => api.get(`/clinical/diseases/${id}/knowledge`).then((r) => r.data),
  redFlagRules: () => api.get('/clinical/red-flags/rules').then((r) => r.data),
  reportTypes: () => api.get('/clinical/report-integration/types').then((r) => r.data),
  analyzeReport: (data) => api.post('/clinical/report-integration/analyze', data).then((r) => r.data),
}

// ------------------------------------------------------------------
// Safe medicine & healthcare guidance 9.2
// (suggestions first; medicine information only after clinical approval)
// ------------------------------------------------------------------

export const healthGuidanceAPI = {
  assess: (data) => api.post('/clinical/health-guidance/assess', data).then((r) => r.data),
  conditions: () => api.get('/clinical/health-guidance/conditions').then((r) => r.data),
  medicines: (condition) =>
    api.get('/clinical/health-guidance/medicines', {
      params: condition ? { condition } : {},
    }).then((r) => r.data),
}

// Doctor/admin clinical review of medicine entries (RBAC enforced server-side)
export const medicineReviewAPI = {
  list: (status) =>
    api.get('/admin/medicines', { params: status ? { status } : {} }).then((r) => r.data),
  submit: (id) => api.post(`/admin/medicines/${id}/submit-review`).then((r) => r.data),
  review: (id, decision, comments) =>
    api.post(`/admin/medicines/${id}/review`, { decision, comments }).then((r) => r.data),
  history: (id) => api.get(`/admin/medicines/${id}/history`).then((r) => r.data),
}

export default api
