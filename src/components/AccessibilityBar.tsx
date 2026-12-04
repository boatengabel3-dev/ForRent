import { Languages, Type as TypeIcon } from 'lucide-react'
import { useAccessibility, type TextScale } from '../context/AccessibilityContext'

export function AccessibilityBar({ compact }: { compact?: boolean }) {
  const { language, setLanguage, languages, textScale, setTextScale, reducedMotion, setReducedMotion } =
    useAccessibility()

  const nextScale = (): TextScale => (textScale === 'normal' ? 'large' : textScale === 'large' ? 'xl' : 'normal')

  return (
    <div className={`a11y-controls${compact ? ' compact' : ''}`} role="region" aria-label="Language and accessibility preferences">
      <label className="a11y-lang-wrap" title="Speak Your Language">
        <Languages size={15} aria-hidden="true" />
        <span className="sr-only">Preferred language</span>
        <select
          className="a11y-select"
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
          aria-label="Select preferred language (Speak Your Language)"
        >
          {languages.map((l) => (
            <option key={l.code} value={l.code}>
              {compact ? l.code.toUpperCase() : `${l.name}`}
            </option>
          ))}
        </select>
      </label>

      <button
        type="button"
        className="a11y-btn"
        onClick={() => setTextScale(nextScale())}
        title={`Text size: ${textScale}. Click to change.`}
        aria-label={`Text size ${textScale}. Activate to adjust text size`}
      >
        <TypeIcon size={14} aria-hidden="true" />
        <span>{textScale === 'normal' ? 'A' : textScale === 'large' ? 'A+' : 'A++'}</span>
      </button>

      {!compact && (
        <button
          type="button"
          className={`a11y-btn${reducedMotion ? ' active' : ''}`}
          onClick={() => setReducedMotion(!reducedMotion)}
          aria-pressed={reducedMotion}
        >
          {reducedMotion ? 'Motion: Reduced' : 'Reduce motion'}
        </button>
      )}
    </div>
  )
}
