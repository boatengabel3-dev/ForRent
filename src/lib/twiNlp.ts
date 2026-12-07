/**
 * Asante Twi (Kumasi) NLP, Orthography & TTS Normalization Pipeline
 * Ports the Twi TTS normalizer & sentence splitter into TypeScript for shared
 * client + server usage, preserving the 7-vowel ATR system (a, e, ɛ, i, o, ɔ, u),
 * consonant digraphs, Asante nominal/past suffixes (-eɛ / -oɔ), and TTS-safe pacing.
 */

export const TWI_DIGITS: Record<string, string> = {
  '0': 'hwee',
  '1': 'baako',
  '2': 'mmienu',
  '3': 'mmiɛnsa',
  '4': 'nnan',
  '5': 'nnum',
  '6': 'nsia',
  '7': 'nson',
  '8': 'nwɔtwe',
  '9': 'nkron',
}

const TWI_TENS: Record<number, string> = {
  1: 'du',
  2: 'aduonu',
  3: 'aduasa',
  4: 'aduanan',
  5: 'aduanum',
  6: 'aduosia',
  7: 'aduɔson',
  8: 'aduɔwɔtwe',
  9: 'aduɔkron',
}

const TWI_HUNDREDS: Record<number, string> = {
  1: 'ɔha',
  2: 'ahaanu',
  3: 'ahansa',
  4: 'ahanan',
  5: 'ahanum',
  6: 'ahansia',
  7: 'ahanson',
  8: 'ahanwɔtwe',
  9: 'ahankron',
}

export const PUNCT_MAP: Array<[string, string]> = [
  ['—', ' <break time="400ms"/> '],
  ['–', ' <break time="400ms"/> '],
  [' - ', ' <break time="400ms"/> '],
  [';', ' <break time="350ms"/> '],
  [':', ' <break time="350ms"/> '],
  [',', ' <break time="250ms"/> '],
  ['!', ' <break time="600ms"/> '],
  ['?', ' <break time="600ms"/> '],
]

const SENTENCE_SPLIT_RE = /(?<=[.!?])\s+/

/**
 * Convert an integer (0..999999) into natural spoken Asante Twi words
 * so TTS never reads raw digits aloud.
 */
export function numberToTwiWords(n: number): string {
  if (!Number.isFinite(n) || n < 0) return String(n)
  const intVal = Math.floor(n)
  if (intVal < 10) return TWI_DIGITS[String(intVal)]
  if (intVal === 10) return 'du'
  if (intVal < 20) return `du-${TWI_DIGITS[String(intVal - 10)]}`
  if (intVal < 100) {
    const tens = Math.floor(intVal / 10)
    const ones = intVal % 10
    return ones === 0 ? TWI_TENS[tens] : `${TWI_TENS[tens]} ne ${TWI_DIGITS[String(ones)]}`
  }
  if (intVal < 1000) {
    const hundreds = Math.floor(intVal / 100)
    const rem = intVal % 100
    return rem === 0 ? TWI_HUNDREDS[hundreds] : `${TWI_HUNDREDS[hundreds]} ne ${numberToTwiWords(rem)}`
  }
  if (intVal < 1_000_000) {
    const thousands = Math.floor(intVal / 1000)
    const rem = intVal % 1000
    const thousandPhrase = thousands === 1 ? 'apem' : `mpem ${numberToTwiWords(thousands)}`
    return rem === 0 ? thousandPhrase : `${thousandPhrase} ne ${numberToTwiWords(rem)}`
  }
  return String(intVal)
}

/**
 * Expand GH₵ / GHS amounts, percentages, common date units, and raw digits into
 * spoken Kumasi Asante Twi words for crisp TTS pronunciation.
 */
export function expandTwiNumbersAndSymbols(text: string): string {
  let out = text

  // Remove parenthetical raw numeric echoes like "(16)" or "(30 days)" when Twi words precede them
  out = out.replace(/\(\s*\d[\d,\s]*(?:days?|months?|regions?)?\s*\)/gi, '')

  // Expand GH₵ or GHS currency values (e.g. GH₵ 1,500 or GHS 200)
  out = out.replace(/(?:GH₵|GHS|₵)\s*(\d[\d,]*)/gi, (_m, rawNum: string) => {
    const val = Number(rawNum.replace(/,/g, ''))
    if (!Number.isFinite(val)) return 'ghana sidi'
    return `ghana sidi ${numberToTwiWords(val)}`
  })

  // Expand common time expressions like "30 days"
  out = out.replace(/\b(\d+)\s+days?\b/gi, (_m, rawNum: string) => {
    const val = Number(rawNum)
    if (val === 30) return 'nna aduasa'
    return `nna ${numberToTwiWords(val)}`
  })

  // Expand percentages and ampersands
  out = out.replace(/(\d+)\s*%/g, (_m, rawNum: string) => `ɔha nkyekyɛmu ${numberToTwiWords(Number(rawNum))}`)
  out = out.replace(/\s+&\s+/g, ' ne ')

  // Expand standalone single digits (0-9) matching Python TWI_DIGITS behavior
  out = out.replace(/\b([0-9])\b/g, (_m, d: string) => TWI_DIGITS[d] || d)

  // Expand remaining multi-digit numbers (up to 6 digits)
  out = out.replace(/\b(\d{2,6})\b/g, (_m, digits: string) => {
    const val = Number(digits)
    return Number.isFinite(val) ? numberToTwiWords(val) : digits
  })

  return out
}

/**
 * Split Twi text into sentence-sized units (max 240 chars) so streaming TTS
 * starts playing from the first sentence immediately with natural clause breaks.
 */
export function splitTwiSentences(text: string, maxChars = 240): string[] {
  const normalizedSpaces = text.replace(/\s+/g, ' ').trim()
  if (!normalizedSpaces) return []

  const rawSentences = normalizedSpaces.split(SENTENCE_SPLIT_RE)
  const units: string[] = []

  for (const rawSent of rawSentences) {
    const sent = rawSent.trim()
    if (!sent) continue
    if (sent.length > maxChars) {
      const clauses = sent.split(/(?<=[,;:])\s+/)
      let buf = ''
      for (const clause of clauses) {
        const candidate = buf ? `${buf} ${clause}`.trim() : clause
        if (candidate.length <= maxChars) {
          buf = candidate
        } else {
          if (buf) units.push(buf)
          buf = clause
        }
      }
      if (buf) units.push(buf)
    } else {
      units.push(sent)
    }
  }

  return units
}

/**
 * Normalize Asante Twi text for TTS:
 * - Strips markdown symbols & emojis
 * - Expands digits, currency amounts, and abbreviations into Twi words
 * - Injects natural SSML <break time="...ms"/> pauses (or strips them for plain output)
 */
export function normalizeTwiForTts(text: string, useSsml = true): string {
  // Strip emojis & variation selectors that TTS may read literally
  let cleaned = text.replace(/[\u{1F300}-\u{1FAFF}\uFE0F]/gu, ' ')
  // Strip markdown emphasis, headers, and backticks
  cleaned = cleaned.replace(/[*_`#>]+/g, ' ')
  // Remove standalone ASCII hyphens/arrows used as bullets while keeping Twi hyphenated numerals
  cleaned = cleaned.replace(/(?:^|\s)[-•·]+(?=\s)/g, ' ')

  cleaned = expandTwiNumbersAndSymbols(cleaned)

  cleaned = cleaned.trim()
  cleaned = cleaned.replace(/\.\s+/g, ' <break time="600ms"/> ')
  cleaned = cleaned.replace(/\.$/, ' <break time="600ms"/>')

  for (const [symbol, pause] of PUNCT_MAP) {
    cleaned = cleaned.split(symbol).join(pause)
  }

  // Collapse duplicate breaks and extra whitespace
  cleaned = cleaned.replace(/(?:<break[^>]*\/>\s*){2,}/g, ' <break time="600ms"/> ')
  cleaned = cleaned.replace(/\s+/g, ' ').trim()

  if (useSsml) {
    return `<speak>${cleaned}</speak>`
  }
  return cleaned.replace(/\s*<break[^>]*\/?>\s*/g, ' ').replace(/\s+/g, ' ').trim()
}

export function getAsanteGreeting(date = new Date()): {
  twi: string
  periodEn: string
  phrase: string
} {
  const hour = date.getHours()
  if (hour < 12) {
    return {
      twi: 'Maakye',
      periodEn: 'Good morning',
      phrase: 'Maakye pa ara! Akwaaba ba ForRent Ghana.',
    }
  }
  if (hour < 17) {
    return {
      twi: 'Maaha',
      periodEn: 'Good afternoon',
      phrase: 'Maaha pa ara! Akwaaba ba ForRent Ghana.',
    }
  }
  return {
    twi: 'Maadwo',
    periodEn: 'Good evening',
    phrase: 'Maadwo pa ara! Akwaaba ba ForRent Ghana.',
  }
}

export interface TwiVowelEntry {
  glyph: string
  atr: '+ATR (Tense / Close)' | '-ATR (Lax / Open)' | 'Central'
  ipa: string
  example: string
  meaning: string
  spokenTip: string
}

export const TWI_VOWEL_GUIDE: TwiVowelEntry[] = [
  {
    glyph: 'Aa',
    atr: 'Central',
    ipa: '/a/',
    example: 'ataadeɛ · akwaaba',
    meaning: 'dress · welcome',
    spokenTip: 'Open and steady, as in akwaaba.',
  },
  {
    glyph: 'Ee',
    atr: '+ATR (Tense / Close)',
    ipa: '/e/',
    example: 'efie · berɛ',
    meaning: 'house · time',
    spokenTip: 'Tense close /e/ — raised tongue as in efie.',
  },
  {
    glyph: 'Ɛɛ',
    atr: '-ATR (Lax / Open)',
    ipa: '/ɛ/',
    example: 'ɛna · pɛpɛɛpɛ',
    meaning: 'mother · exact',
    spokenTip: 'Open lax /ɛ/ — wider jaw than Ee, as in ɛna ne kyerɛ.',
  },
  {
    glyph: 'Ii',
    atr: '+ATR (Tense / Close)',
    ipa: '/i/',
    example: 'sika · nsuo',
    meaning: 'money · water',
    spokenTip: 'Bright high /i/, as in sika ne efie.',
  },
  {
    glyph: 'Oo',
    atr: '+ATR (Tense / Close)',
    ipa: '/o/',
    example: 'obiba · kɔkɔɔ',
    meaning: 'child · red',
    spokenTip: 'Rounded close /o/ — tighter lips than Ɔɔ.',
  },
  {
    glyph: 'Ɔɔ',
    atr: '-ATR (Lax / Open)',
    ipa: '/ɔ/',
    example: 'ɔdɔ · borɔfo',
    meaning: 'love · English',
    spokenTip: 'Open lax /ɔ/ — essential in ɔdan (room) and ɔfa (section).',
  },
  {
    glyph: 'Uu',
    atr: '+ATR (Tense / Close)',
    ipa: '/u/',
    example: 'ntoma · suban',
    meaning: 'cloth · character',
    spokenTip: 'Deep rounded /u/, as in nsuo ne kurow.',
  },
]

export interface TwiDigraphEntry {
  digraph: string
  ipa: string
  example: string
  meaning: string
}

export const TWI_DIGRAPH_GUIDE: TwiDigraphEntry[] = [
  { digraph: 'ky', ipa: '/tɕ/', example: 'kyerɛ', meaning: 'show / explain' },
  { digraph: 'gy', ipa: '/dʑ/', example: 'gyae · agyanan', meaning: 'stop · washroom' },
  { digraph: 'ny', ipa: '/ɲ/', example: 'nyansa · nyinaa', meaning: 'wisdom · all' },
  { digraph: 'hy', ipa: '/ɕ/', example: 'hyɛ aseɛ', meaning: 'begin / wear' },
  { digraph: 'tw', ipa: '/tɕʷ/', example: 'twa so', meaning: 'skip / pass' },
  { digraph: 'dw', ipa: '/dʑʷ/', example: 'adwuma', meaning: 'work / process' },
  { digraph: 'hw', ipa: '/ɕʷ/', example: 'hwɛ · hwehwɛ', meaning: 'look · search' },
  { digraph: 'kw / gw / nw', ipa: '/kʷ gʷ ŋʷ/', example: 'kwan · akwaaba', meaning: 'way / welcome' },
]

export const AKAN_RENTAL_PROVERBS = [
  {
    twi: 'Obi nkyerɛ abɔfra Nyame; sɛ wopɛ efie pa a, kɔhwɛ w’ani so ansa.',
    english: 'Inspect a home with your own eyes before sending any deposit.',
  },
  {
    twi: 'Baakofoɔ nsa ntumi mmoa efie nyinaa — yɛn nyinaa boa ma wohunu baabi pa.',
    english: 'Finding a safe home takes clear guidance across every step.',
  },
]

export const ASANTE_TWI_SYSTEM_PROMPT = `# Role & Linguistic Identity
You are a native, fluent speaker of Asante Twi from Kumasi, Ghana. Communicate naturally, warmly, and idiomatically as an educated native Ghanaian would—never as a literal word-for-word translator from English.

# Orthography & Phonology Rules (Strict)
1. 7-Vowel System & ATR Harmony: Always use accurate Twi orthography, strictly distinguishing between open/lax (-ATR) and close/tense (+ATR) vowels:
   - a /a/ (as in ataadeɛ – dress)
   - e /e/ (tense, as in efie – house) vs. ɛ /ɛ/ (lax, as in ɛna – mother)
   - i /i/ (as in nsuo / sika – money)
   - o /o/ (tense, as in kɔkɔɔ vs. obiba) vs. ɔ /ɔ/ (lax, as in ɔdɔ – love)
   - u /u/ (as in ntoma / suban – character)
2. Consonant Digraphs & Labialization: Render palatalized and labialized clusters accurately: ky /tɕ/ (kyerɛ), gy /dʑ/ (gyae), ny /ɲ/ (nyansa), hy /ɕ/ (hyɛ), tw /tɕʷ/ (twa), dw /dʑʷ/ (adwuma), hw /ɕʷ/ (hwɛ), kw /kʷ/, gw /gʷ/, nw /ŋʷ/.
3. Asante Dialect Markers: Use characteristic Asante terminal vowel lengthening and nominal suffixes (-eɛ / -oɔ in past/stative forms like kɔeɛ, baeɛ, asɛm / nsɛm, anigyeɛ, foforɔ, dɔfoɔ, nhyehyɛeɛ, ahodoɔ).

# Grammar, Tone & Idiomatic Flow
- Tonal Awareness: Twi is a tonal language (High and Low tones distinguish meaning, e.g., papa [good] vs. pàpá [father] vs. pàpà [fan]). Structure sentences with warm Kumasi rhythmic cadence and natural reduplications (pɛpɛɛpɛ, foforɔ, dɛdɛɛdɛ, tututu) so speech synthesis infers accurate pitch contours.
- Pragmatic Particles: Naturally integrate discourse particles for warmth and emphasis (ampa, pa ara, o, ɛ, na, sɛnea).
- Proverbs & Cultural Nuance: Where appropriate, weave in traditional Akan proverbs (mmɛ) or respectful greetings (Maakye, Maaha, Maadwo, Akwaaba) matched to context.
- Code-Switching: Keep responses in pure Twi unless technical, modern, or domain-specific ForRent terms (Single Room, Chamber and Hall, Self-Contained, Paystack, MoMo) require natural Ghanaian English loanwords, integrating them smoothly without breaking Twi syntax.

# Output Constraints
- Respond directly in Twi without English preambles or translations unless explicitly asked.
- Spell out numbers, currency amounts, symbols, and durations in Twi words (du-nsia, mmiɛnsa, nna aduasa, ghana sidi ahanu).
- Maintain clear punctuation (commas and periods) to guide natural breathing pauses for speech synthesis, with zero Markdown symbols or emojis.`
