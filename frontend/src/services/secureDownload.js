/**
 * MediMind 6.0 - authenticated downloads for protected documents.
 *
 * Medical report documents must NOT be served through plain <a href>:
 * browsers do not attach the Authorization header, and the backend
 * (correctly) rejects such requests with 401. This helper fetches the
 * document with the JWT attached and:
 *   - opens it in a new tab (object URL) for inline viewing, or
 *   - triggers a real download to disk.
 * Object URLs are revoked after use so blobs never linger.
 */

import axios from 'axios'
import { getToken } from './api'

export async function fetchProtectedDocument(url) {
  const token = getToken()
  const response = await axios.get(url, {
    responseType: 'blob',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    timeout: 60000,
  })
  return response.data // Blob
}

export async function viewProtectedDocument(url) {
  const blob = await fetchProtectedDocument(url)
  const objectUrl = URL.createObjectURL(blob)
  const win = window.open(objectUrl, '_blank')
  // Give the tab a moment to load, then release the blob URL
  setTimeout(() => URL.revokeObjectURL(objectUrl), 60000)
  if (!win) {
    // Popup blocked - fall back to a download
    const link = document.createElement('a')
    link.href = objectUrl
    link.download = ''
    document.body.appendChild(link)
    link.click()
    link.remove()
  }
  return win
}

export async function downloadProtectedDocument(url, filename) {
  const blob = await fetchProtectedDocument(url)
  const objectUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = filename || 'report'
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(objectUrl), 10000)
}
