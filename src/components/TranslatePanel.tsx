import { useState } from 'react'
import { Languages, Loader2, ShieldAlert } from 'lucide-react'
import { useAccessibility } from '../context/AccessibilityContext'
import { apiJson } from '../lib/aiClient'

interface TranslatePanelProps {
  originalText: string
  contextLabel?: string
  title?: string
  preservedSummary?: string
}

export function TranslatePanel({
  originalText,
  contextLabel = 'rental information',
  title = 'Speak Your Language — Side-by-Side Translation',
  preservedSummary,
}: TranslatePanelProps) {
  const { language, setLanguage, languages } = useAccessibility()
  const [target, setTarget] = useState(language === 'en' ? 'tw' : language)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [result, setResult] = useState<{
    translatedText: string
    accuracyNote: string
    preservedNumbersAndTerms: string[]
    targetName: string
  } | null>(null)

  const runTranslate = async (langCode = target) => {
    if (!originalText.trim()) return
    setBusy(true)
    setErr('')
    try {
      const res = await apiJson('/api/ai/translate', {
        body: {
          text: originalText,
          targetLanguage: langCode,
          context: contextLabel,
        },
      })
      setResult({
        translatedText: res.translatedText,
        accuracyNote: res.accuracyNote || '',
        preservedNumbersAndTerms: res.preservedNumbersAndTerms || [],
        targetName: res.targetLanguage?.name || langCode,
      })
    } catch (e: any) {
      setErr(e?.message || 'Could not translate this text right now.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="translate-panel">
      <div className="row between" style={{ gap: '.6rem' }}>
        <strong style={{ display: 'flex', alignItems: 'center', gap: '.45rem', fontSize: '.94rem' }}>
          <Languages size={16} color="var(--gold-2)" />
          {title}
        </strong>
        <div className="row" style={{ gap: '.45rem' }}>
          <select
            className="input"
            style={{ minHeight: 36, width: 'auto', padding: '.25rem .7rem', fontSize: '.86rem' }}
            value={target}
            aria-label="Choose translation language"
            onChange={(e) => {
              setTarget(e.target.value)
              setLanguage(e.target.value)
            }}
          >
            {languages.map((l) => (
              <option key={l.code} value={l.code}>
                {l.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={busy || !originalText.trim()}
            onClick={() => void runTranslate(target)}
          >
            {busy ? <Loader2 size={14} className="spin-inline" /> : <Languages size={14} />}
            {busy ? 'Translating…' : 'Translate'}
          </button>
        </div>
      </div>

      {err && <div className="alert bad" style={{ marginTop: '.6rem' }}>{err}</div>}

      {result && (
        <div className="translate-compare">
          <div className="translate-col">
            <span className="translate-col-tag">Original text</span>
            <p style={{ whiteSpace: 'pre-line', margin: 0 }}>{originalText}</p>
            {preservedSummary && (
              <p className="small muted" style={{ marginTop: '.45rem', marginBottom: 0 }}>
                Key figures: {preservedSummary}
              </p>
            )}
          </div>
          <div className="translate-col translated">
            <span className="translate-col-tag">{result.targetName} (AI Translation)</span>
            <p style={{ whiteSpace: 'pre-line', margin: 0 }}>{result.translatedText}</p>
            {result.accuracyNote && (
              <p className="small muted" style={{ marginTop: '.45rem', marginBottom: 0 }}>
                {result.accuracyNote}
              </p>
            )}
          </div>
          <div className="translate-disclaimer" role="note">
            <ShieldAlert size={14} />
            <span>
              AI-generated translation — not a certified legal translation. Always confirm rental price (GHS), deposit, utility meters, and contract terms against the original text.
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
