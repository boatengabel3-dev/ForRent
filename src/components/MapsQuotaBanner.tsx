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
            {mapsQuotaIssue}{' '}
            <a
              href="https://developers.google.com/maps/documentation/javascript/demo-key?utm_campaign=gmp_git_agentskills_v1"
              target="_blank"
              rel="noreferrer"
            >
              Learn more
            </a>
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
