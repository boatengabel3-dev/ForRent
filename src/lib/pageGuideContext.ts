export interface PageGuideInfo {
  id: string
  title: string
  twiSummary: string
  englishSummary: string
  aiContext: string
}

export const ROOM_TYPES_TWI_GUIDE =
  'Yɛwɔ adan ahodoɔ du-baako wɔ ForRent so a wobɛtumi apaw mu biara. ' +
  'Nea ɛdi kan no, Single Room yɛ dan baako pɛ, na mpɛn pii no mo ne afoforɔ kyɛ gyaade ne agyanan. ' +
  'Nea ɛto so mmienu no, Chamber and Hall yɛ adan mmienu, ɔdan a wɔda mu ne asa, na ebia mo ne afoforɔ bɛkyɛ agyanan anaa gyaade. ' +
  'Nea ɛto so mmiɛnsa no, Chamber and Hall Self-Contained yɛ dan ne asa a n’agyanan, nsuo, ne ne gyaade wɔ dan no mu ma wo nko ara. ' +
  'Afei nso, One-Bedroom, Two-Bedroom, ne Three-Bedroom Apartment wɔ asa, gyaade, ne agyanan a ɛfata ankorankorɛ anaa abusua. ' +
  'Yɛsan wɔ Detached House a ɛgyina ne ho so, Semi-Detached a wɔakyɛ mu mmienu, Storey Building a ɛyɛ abansoro dan, Hostel ma sukuufoɔ, ne Shared Accommodation. ' +
  'Ampa, kae sɛ wobɛhwɛ bosome sika wɔ ghana sidi mu, advance abosome, ECG kanea krataa, ne nsuo tebea ansa na woatua sika biara.'

const WAKE_PATTERNS = [
  /\b(?:hello|halo|hullo|hey|hi)\s*(?:for\s*rent|forrent|four\s*rent|4\s*rent|friend\s*rent|foreign|for\s*rest)\b[,!?:;\s-]*/i,
  /\bfor\s*rent\b[,!?:;\s-]*/i,
]

export function extractHelloForRentCommand(transcript: string): {
  detected: boolean
  command: string
} {
  const raw = transcript.trim()
  if (!raw) return { detected: false, command: '' }

  const match = raw.match(WAKE_PATTERNS[0])
  if (match && match.index !== undefined) {
    const after = raw.slice(match.index + match[0].length).trim()
    return { detected: true, command: after }
  }

  if (/^\s*(?:hello|hey|halo)?\s*(?:forrent|for rent|four rent)\b/i.test(raw)) {
    const after = raw.replace(/^\s*(?:hello|hey|halo)?\s*(?:forrent|for rent|four rent)\b[,!?:;\s-]*/i, '').trim()
    return { detected: true, command: after }
  }

  return { detected: false, command: '' }
}

export function getPageGuideInfo(
  pathname: string,
  search = '',
  selectedRegion = ''
): PageGuideInfo {
  const sp = new URLSearchParams(search)
  const regionParam = sp.get('region') || selectedRegion

  if (pathname === '/ai-chat') {
    return {
      id: 'ai-chat',
      title: 'ForRent AI Chat',
      twiSummary:
        'Akwaaba pa ara ba ForRent AI! Ha na wobɛtumi abisa me asɛm biara wɔ Asante Twi anaa Borɔfo mu. Mɛkyerɛ wo Ghana mantam du-nsia no nyinaa, adan ko a ɛfata wo te sɛ Single Room, Chamber and Hall, Self-Contained, anaa Apartment, ne bosome boɔ wɔ ghana sidi mu.',
      englishSummary:
        'Full-page ForRent AI assistant speaking Ghanaian Twi and English for regions, rooms, apartments, and rental tips.',
      aiContext:
        'User is on /ai-chat (full-page ForRent AI Chat). Help them warmly in fluent Kumasi Asante Twi or English with picking a region, choosing between Single Room, Chamber & Hall, Self-Contained, or Apartments, and navigating ForRent.',
    }
  }

  if (pathname === '/explore-cities') {
    return {
      id: 'explore-cities',
      title: 'Explore by City',
      twiSummary:
        'Akwaaba pa ara ba ForRent Ghana! Ha na wobɛtumi apaw kurow a wopɛ sɛ wohwehwɛ dan wɔ mu, te sɛ Accra, Kumasi, Takoradi, Tamale, anaa Cape Coast. Wobɛtumi nso amia View all regions na woayi Ghana mantam du-nsia no mu biara.',
      englishSummary:
        'Pick a featured Ghanaian city or switch to all 16 regions right after signing in.',
      aiContext:
        'User is on /explore-cities (post sign-in city selection page). Guide them in Asante Twi to tap a city card (Accra, Kumasi, Takoradi, Tamale, Cape Coast) or tap View all regions to see every region in Ghana.',
    }
  }

  if (pathname === '/regions') {
    return {
      id: 'regions',
      title: '16 Regions Selection',
      twiSummary:
        'Akwaaba ba Ghana mantam du-nsia nhyehyɛeɛ krataafa yi so. Paw mantam a wopɛ sɛ wohwehwɛ efie anaa dan wɔ mu, te sɛ Greater Accra, Ashanti, Western, Central, Eastern, Volta, anaa Northern. Sɛ wuyi wo mantam pɛ a, ForRent bɛkyerɛ wo adan a ɛwɔ hɔ no ntɛm pa ara.',
      englishSummary:
        'Choose one of the 16 regions of Ghana so ForRent prioritizes rental rooms, apartments, and houses near you.',
      aiContext:
        'User is on /regions (16 Regions of Ghana selection page). Guide them in Asante Twi to pick any of the 16 regions or filter by Coastal, Middle Belt, or Northern zone.',
    }
  }

  if (pathname === '/explore' || pathname === '/tenant/find') {
    return {
      id: 'explore',
      title: 'Explore & Room Selection',
      twiSummary:
        `Wɔ Explore krataafa yi so${regionParam ? ` wɔ ${regionParam}` : ''}, wobɛtumi ayi dan ko a wohwehwɛ, bosome sika wɔ ghana sidi mu, ne mpa dodoɔ. ${ROOM_TYPES_TWI_GUIDE}`,
      englishSummary:
        'Filter rental listings by city, room or apartment type, bedrooms, budget in GH₵, amenities, and Ghana map view.',
      aiContext: `User is on /explore${regionParam ? ` viewing ${regionParam}` : ''}. Explain the search filters, List vs Map view, and teach the user in Asante Twi how to choose between the eleven room and apartment types: ${ROOM_TYPES_TWI_GUIDE}`,
    }
  }

  if (pathname.startsWith('/properties/')) {
    return {
      id: 'property-details',
      title: 'Room & Apartment Details',
      twiSummary:
        'Wɔ saa dan anaa efie krataafa yi so no, wobɛtumi ahwɛ mfonini, adan ne agyanan dodoɔ, gyaade tebea, nsuo ne ECG kanea krataa ho nsɛm, advance abosome, ne agency sika. Wobɛtumi nso afrɛ efie wura anaa woamena no krataa. Kae pa ara o, nkɔtua MoMo sika biara kɔsi sɛ wobɛkɔ akɔhwɛ dan no wɔ w’ani so ansa!',
      englishSummary:
        'Review photos, room counts, rent and advance months, utilities, Ghana map location, Twi translation, and landlord contact.',
      aiContext:
        'User is viewing a specific property listing (/properties/:id). Describe how to verify room/apartment details, how to contact the landlord, and remind them in Asante Twi never to send MoMo before inspecting in person.',
    }
  }

  if (pathname === '/home') {
    return {
      id: 'home',
      title: 'Home Dashboard',
      twiSummary:
        `Akwaaba ba ForRent Home! Ha na wobɛtumi akyerɛ wo mantam, kurow, dan ko te sɛ Single Room, Chamber and Hall, anaa Apartment, ne sika a wobɛtumi atua na woahwɛ adan foforɔ a wɔde ato hɔ${regionParam ? ` wɔ ${regionParam}` : ''}.`,
      englishSummary:
        'Browse featured properties, search by region, city, room or apartment type, budget, and quick workspace links.',
      aiContext: `User is on /home (main dashboard${regionParam ? `, selected region: ${regionParam}` : ''}). Describe in Asante Twi how to use the main search bar, voice search, and explore available homes.`,
    }
  }

  if (pathname.startsWith('/landlord/properties/new') || pathname.includes('/edit')) {
    return {
      id: 'landlord-add',
      title: 'List a Room or Apartment',
      twiSummary:
        'Efie wura akwaaba! Ha na wode wo dan bɛto ForRent so. Paw dan ko a ɛyɛ no pɛpɛɛpɛ, sɛ ɛyɛ Single Room, Chamber and Hall, Self-Contained, anaa Bedroom Apartment. Kyerɛ baabi a ɛwɔ wɔ Ghana, bosome sika wɔ ghana sidi mu, advance abosome, nsuo ne kanea ho nsɛm, na fa mfonini pa ka ho.',
      englishSummary:
        'Landlord listing form: choose the exact room or apartment type, Ghana region/city, GH₵ rent, advance months, utilities, and photos.',
      aiContext: `User is creating or editing a rental listing (${pathname}). Guide the landlord in Asante Twi on accurately choosing the room or apartment type, setting GH₵ rent, advance months, and uploading clear photos.`,
    }
  }

  if (pathname.startsWith('/landlord/')) {
    return {
      id: 'landlord',
      title: 'Landlord Portal',
      twiSummary:
        'Wɔ Landlord krataafa yi so no, wobɛtumi ahwɛ adan a wode ato hɔ nyinaa, woatumi de dan foforɔ aka ho, na woabua atɛnantefoɔ a wɔpɛ sɛ wɔgye dan no.',
      englishSummary:
        'Manage your published rental properties, tenant inquiries, and listing analytics.',
      aiContext: `User is in the Landlord section (${pathname}). Explain in Asante Twi how to manage their listings, respond to inquiries, or add a new property.`,
    }
  }

  if (pathname === '/pay' || pathname === '/payment/callback') {
    return {
      id: 'pay',
      title: 'Access Pass Checkout',
      twiSummary:
        'Ha na wotua ForRent Access Pass sika denam Paystack so. Wobɛtumi de MTN MoMo, Telecel Cash, AT Money, anaa Bank Card atua na ama woanya kwan akɔhwɛ adan nyinaa ne efie wura nɔma nna aduasa.',
      englishSummary:
        'Complete your 30-day ForRent Access Pass payment securely via Paystack (Mobile Money or Bank Card).',
      aiContext:
        'User is on /pay (Paystack Access Pass checkout). Explain in Asante Twi how to pick Mobile Money or Bank Card, review the total in GH₵, and complete Paystack payment to unlock listings.',
    }
  }

  if (pathname === '/saved' || pathname === '/tenant/saved') {
    return {
      id: 'saved',
      title: 'Saved Homes',
      twiSummary:
        'Ha na adan ne apartment a woakora no nyinaa wɔ, sɛnea wobɛtumi atoto boɔ ho yiye na woafrɛ efie wura no.',
      englishSummary: 'View and compare rental rooms and apartments you bookmarked.',
      aiContext: `User is on ${pathname} viewing their bookmarked rental properties.`,
    }
  }

  if (pathname === '/payments') {
    return {
      id: 'payments',
      title: 'Payment History',
      twiSummary:
        'Wɔ ha no, wobɛtumi ahwɛ wo Paystack sika tua nkrataa ne bere a w’Access Pass no bɛwie adwuma.',
      englishSummary: 'Review your Paystack transaction receipts and pass status.',
      aiContext: 'User is on /payments viewing their Paystack payment receipts.',
    }
  }

  if (pathname === '/notifications') {
    return {
      id: 'notifications',
      title: 'Notifications',
      twiSummary:
        'Ha na nkra foforɔ a ɛfiri efie wura, atɛnantefoɔ, anaa Paystack hɔ ba nyinaa pue.',
      englishSummary: 'Read updates about inquiries, listings, and payments.',
      aiContext: 'User is on /notifications reading account alerts and messages.',
    }
  }

  if (pathname === '/settings') {
    return {
      id: 'settings',
      title: 'Profile Settings',
      twiSummary:
        'Wobɛtumi asesa wo din, telefon nɔma, mfonini, ne wo mantam wɔ Ghana wɔ ha.',
      englishSummary: 'Update your profile information, phone number, photo, and preferences.',
      aiContext: 'User is on /settings managing their account profile.',
    }
  }

  if (pathname === '/login') {
    return {
      id: 'login',
      title: 'Sign In',
      twiSummary:
        'Wɔ Log in krataafa yi so no, kyerɛw w’email ne wo password na kɔ wo ForRent akawnt mu, anaa fa Google toaso. Sɛ woyɛ obi foforɔ a, wobɛpaw wo mantam wɔ Ghana akyire yi.',
      englishSummary: 'Sign in with email and password or Continue with Google.',
      aiContext:
        'User is on /login. Explain in Asante Twi how to sign in with email and password or Google, and mention that new users will pick their Ghana region right after signing in.',
    }
  }

  if (pathname === '/signup') {
    return {
      id: 'signup',
      title: 'Create Account',
      twiSummary:
        'Ha na wobue ForRent akawnt foforɔ. Di kan paw sɛ woyɛ Tenant a wohwehwɛ dan, anaa Landlord a wode dan reba aguadibea ha.',
      englishSummary: 'Create a Tenant or Landlord account on ForRent.',
      aiContext:
        'User is on /signup. Explain in Asante Twi the difference between signing up as a Tenant vs Landlord.',
    }
  }

  if (pathname === '/') {
    return {
      id: 'welcome',
      title: 'Welcome to ForRent',
      twiSummary:
        'Akwaaba pa ara ba ForRent Ghana! Yɛboa wo ma wonya Single Room, Chamber and Hall, Self-Contained, anaa Apartment pa wɔ Ghana mantam du-nsia no nyinaa mu. Mia Login anaa Get Started na hyɛ aseɛ.',
      englishSummary: 'Welcome to ForRent Ghana. Sign in or create an account to find or list rental homes.',
      aiContext:
        'User is on / (Welcome landing page). Greet them warmly in Asante Twi and explain what ForRent Ghana does.',
    }
  }

  return {
    id: 'general',
    title: 'ForRent Guide',
    twiSummary:
      'Akwaaba ba ForRent! Bisa me asɛm biara wɔ Asante Twi anaa Borɔfo mu. Mɛkyerɛ wo krataafa biara ase na maboa wo ama woapaw Single Room, Chamber and Hall, anaa Apartment pa.',
    englishSummary: 'Ask the ForRent Twi AI Guide about any page, region, or room and apartment type.',
    aiContext: `User is on ${pathname}. Explain this page warmly in Asante Twi and help them navigate or choose rooms and apartments in Ghana.`,
  }
}
