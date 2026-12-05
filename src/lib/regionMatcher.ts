import { REGIONS } from './constants'

export interface RegionMatchResult {
  region: string
  matchedTerm: string
}

const REGION_SYNONYMS: { region: string; terms: string[] }[] = [
  {
    region: 'Greater Accra',
    terms: [
      'greater accra',
      'accra',
      'tema',
      'east legon',
      'legon',
      'madina',
      'adenta',
      'cantonments',
      'osu',
      'labone',
      'spintex',
      'airport residential',
      'kotoka',
      'dzorwulu',
      'dansoman',
      'kaneshie',
      'circle',
      'lapaz',
      'achimota',
      'haatso',
      'dome',
      'kwabenya',
      'lashibi',
      'sakumono',
      'weija',
      'amasaman',
      'dodowa',
      'prampram',
      'nungua',
      'teshie',
      'la',
      'ug',
      'university of ghana',
    ],
  },
  {
    region: 'Ashanti',
    terms: [
      'ashanti',
      'asante',
      'kumasi',
      'knust',
      'ahodwo',
      'adum',
      'nhyiaeso',
      'bantama',
      'suame',
      'tafo',
      'asokwa',
      'ayigya',
      'bomso',
      'ejisu',
      'obuasi',
      'konongo',
      'mampong',
      'bekwai',
      'offinso',
      'juaben',
      'kejetia',
    ],
  },
  {
    region: 'Western',
    terms: [
      'western',
      'takoradi',
      'sekondi',
      'sekondi-takoradi',
      'anaji',
      'beach road',
      'effia',
      'kwesimintsim',
      'tarkwa',
      'axim',
      'shama',
      'prestea',
      'bogoso',
      'elubo',
    ],
  },
  {
    region: 'Western North',
    terms: [
      'western north',
      'sefwi wiawso',
      'sefwi',
      'wiawso',
      'bibiani',
      'juaboso',
      'enchi',
      'akontombra',
      'asawinso',
    ],
  },
  {
    region: 'Central',
    terms: [
      'central',
      'cape coast',
      'kasoa',
      'winneba',
      'ucc',
      'elmina',
      'mankessim',
      'swedru',
      'agona swedru',
      'bakaano',
      'saltpond',
      'anomabo',
      'assin foso',
      'dunkwa',
    ],
  },
  {
    region: 'Eastern',
    terms: [
      'eastern',
      'koforidua',
      'aburi',
      'nkawkaw',
      'akosombo',
      'nsawam',
      'suhum',
      'akim oda',
      'oda',
      'somanya',
      'akropong',
      'mpraeso',
      'kyebi',
      'kibi',
      'asamanakese',
      'asamankese',
    ],
  },
  {
    region: 'Volta',
    terms: [
      'volta',
      'ho',
      'hohoe',
      'kpando',
      'keta',
      'sogakope',
      'aflao',
      'denu',
      'anloga',
      'akatsi',
      'peki',
      'uhas',
    ],
  },
  {
    region: 'Oti',
    terms: [
      'oti',
      'dambai',
      'jasikan',
      'nkwanta',
      'kadjebi',
      'krachi',
      'kete krachi',
      'worawora',
    ],
  },
  {
    region: 'Northern',
    terms: [
      'northern',
      'tamale',
      'yendi',
      'savelugu',
      'tolon',
      'kumbungu',
      'gushegu',
      'karaga',
      'bimbilla',
      'zabzugu',
      'uds tamale',
    ],
  },
  {
    region: 'Savannah',
    terms: [
      'savannah',
      'damongo',
      'bole',
      'salaga',
      'buipe',
      'sawla',
      'daboya',
      'larabanga',
    ],
  },
  {
    region: 'North East',
    terms: [
      'north east',
      'northeast',
      'nalerigu',
      'walewale',
      'gambaga',
      'chereponi',
      'bunkpurugu',
    ],
  },
  {
    region: 'Upper East',
    terms: [
      'upper east',
      'bolgatanga',
      'bolga',
      'navrongo',
      'bawku',
      'zebilla',
      'sandema',
      'paga',
      'tongo',
      'bongo',
    ],
  },
  {
    region: 'Upper West',
    terms: [
      'upper west',
      'wa',
      'lawra',
      'tumu',
      'jirapa',
      'nandom',
      'hamile',
      'wechiau',
    ],
  },
  {
    region: 'Bono',
    terms: [
      'bono',
      'brong',
      'sunyani',
      'berekum',
      'dormaa',
      'dormaa ahenkro',
      'wenchi',
      'uenr',
    ],
  },
  {
    region: 'Bono East',
    terms: [
      'bono east',
      'techiman',
      'kintampo',
      'nkoranza',
      'atebubu',
      'yeji',
      'prang',
    ],
  },
  {
    region: 'Ahafo',
    terms: [
      'ahafo',
      'goaso',
      'bechem',
      'kenyasi',
      'duayaw nkwanta',
      'mim',
      'hwidiem',
    ],
  },
]

const SORTED_MATCHES = REGION_SYNONYMS.flatMap((entry) =>
  entry.terms.map((term) => ({ region: entry.region, term }))
).sort((a, b) => b.term.length - a.term.length)

/**
 * Resolves spoken or typed Ghanaian region, city, town, suburb, or campus names
 * into one of the canonical 16 regions of Ghana.
 */
export function resolveGhanaRegion(rawInput: string): RegionMatchResult | null {
  const cleaned = rawInput
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  if (!cleaned) return null

  for (const canonical of REGIONS) {
    if (cleaned === canonical.toLowerCase()) {
      return { region: canonical, matchedTerm: canonical }
    }
  }

  for (const candidate of SORTED_MATCHES) {
    const escaped = candidate.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const re = new RegExp(`(?:^|\\b)${escaped}(?:$|\\b)`, 'i')
    if (re.test(cleaned)) {
      return { region: candidate.region, matchedTerm: candidate.term }
    }
  }

  return null
}
