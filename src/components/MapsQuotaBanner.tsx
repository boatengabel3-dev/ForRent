import { AlertTriangle, X } from 'lucide-react'
import { useAccessibility } from '../context/AccessibilityContext'

export function MapsQuotaBanner() {
  const { mapsQuotaIssue, setMapsQuotaIssue } = useAccessibility()
  if (!mapsQuotaIssue) return null

  return (
    <div className="maps-quota-banner" role="status" aria-live="polite">
      <div className="maps-quota-inner">
        <span className="maps-quota-msg">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noreferrer"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </span>
        <button
          type="button"
          className="icon-btn"
          style={{ width: 30, height: 30 }}
          onClick={() => setMapsQuotaIssue(null)}
          aria-label="Dismiss map notice"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  )
}
