export interface PageGuideInfo {
  id: string
  title: string
  twiSummary: string
  englishSummary: string
  aiContext: string
}

export const ROOM_TYPES_TWI_GUIDE =
  'Yɛwɔ adan ahodoɔ du-baako (11) wɔ ForRent so: ' +
  '1) Single Room yɛ dan baako pɛ, na mpɛn pii no mo ne afoforɔ kyɛ agyanan ne gyaade. ' +
  '2) Chamber and Hall yɛ adan mmienu—mmerɛ biara no ɔdan a woda mu ne asa—na ebia mo ne afoforɔ bɛkyɛ agyanan anaa gyaade. ' +
  '3) Chamber and Hall Self-Contained yɛ dan ne asa a n’agyanan, nsuo, ne ne gyaade wɔ dan no mu ma wo nko ara. ' +
  '4) One-Bedroom Apartment yɛ efie dan baako a ɛwɔ asa, gyaade, agyanan, ne kwan a ɛkɔ dan no mu ma wo nko. ' +
  '5) Two-Bedroom ne Three-Bedroom Apartment wɔ adan mmienu anaa mmiɛnsa a ɛfata abusua anaa nnamfonom. ' +
  '6) Detached House yɛ efie mũ a ɛgyina ne ho so, na Semi-Detached yɛ efie a wɔakyɛ mu mmienu. ' +
  '7) Storey Building yɛ abansoro dan, Hostel yɛ sukuufoɔ dan, na Shared Accommodation yɛ dan a wo ne obi kyɛ. ' +
  'Kae sɛ wobɛhwɛ bosome sika (GH₵), advance abosome, ECG kanea krataa, ne nsuo ansa na woatua sika biara.'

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

  // Strong match for "Hello ForRent ..."
  const match = raw.match(WAKE_PATTERNS[0])
  if (match && match.index !== undefined) {
    const after = raw.slice(match.index + match[0].length).trim()
    return { detected: true, command: after }
  }

  // Secondary match only if user explicitly spoke "forrent" / "for rent" cleanly as wake phrase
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
        'Akwaaba ba ForRent AI! Ha na wobɛtumi abisa me biribiara wɔ Twi anaa Borɔfo mu—mɛkyerɛ wo Ghana mantam 16, adan ko a ɛfata wo (Single Room, Chamber and Hall, Self-Contained, anaa Apartment), ne boɔ wɔ GH₵ mu.',
      englishSummary:
        'Full-page ForRent AI assistant speaking Ghanaian Twi and English for regions, rooms, apartments, and rental tips.',
      aiContext:
        'User is on /ai-chat (full-page ForRent AI Chat). Help them warmly in Ghanaian Twi or English with picking a region, choosing between Single Room, Chamber & Hall, Self-Contained, or Apartments, and navigating ForRent.',
    }
  }

  if (pathname === '/explore-cities') {
    return {
      id: 'explore-cities',
      title: 'Explore by City',
      twiSummary:
        'Akwaaba ba ForRent Ghana! Ha na wobɛtumi ayi kurow a wopɛ sɛ wohwehwɛ dan wɔ mu—tese Accra, Kumasi, Takoradi, Tamale, anaa Cape Coast—anaa wobɛtumi amia View all 16 regions na woayi Ghana mantam du-nsia no biara.',
      englishSummary:
        'Pick a featured Ghanaian city or switch to all 16 regions right after signing in.',
      aiContext:
        'User is on /explore-cities (post sign-in city selection page). Guide them in Twi to tap a city card (Accra, Kumasi, Takoradi, Tamale, Cape Coast) or tap View all 16 regions to see every region in Ghana.',
    }
  }

  if (pathname === '/regions') {
    return {
      id: 'regions',
      title: '16 Regions Selection',
      twiSummary:
        'Akwaaba ba Ghana mantam du-nsia (16 Regions) nhyehyɛeɛ krataafa yi so. Yi mantam a wopɛ sɛ wohwehwɛ efie anaa dan wɔ mu—tese Greater Accra, Ashanti, Western, Central, Eastern, Volta, Northern, anaa foforɔ biara. Sɛ wuyi wo mantam a, ForRent bɛkyerɛ wo adan a ɛwɔ hɔ no ntɛm.',
      englishSummary:
        'Choose one of the 16 regions of Ghana so ForRent prioritizes rental rooms, apartments, and houses near you.',
      aiContext:
        'User is on /regions (16 Regions of Ghana selection page). Guide them in Twi to pick any of the 16 regions (Greater Accra, Ashanti, Western, Western North, Central, Eastern, Volta, Oti, Northern, Savannah, North East, Upper East, Upper West, Bono, Bono East, Ahafo) or search/filter by Coastal, Middle Belt, or Northern zone.',
    }
  }

  if (pathname === '/explore' || pathname === '/tenant/find') {
    return {
      id: 'explore',
      title: 'Explore & Room Selection',
      twiSummary:
        `Wɔ Explore krataafa yi so${regionParam ? ` wɔ ${regionParam}` : ''}, wobɛtumi ayi dan ko a wohwehwɛ, bosome sika (GH₵), ne mpa dodoɔ. ${ROOM_TYPES_TWI_GUIDE}`,
      englishSummary:
        'Filter rental listings by city, room or apartment type, bedrooms, budget in GH₵, amenities, and Ghana map view.',
      aiContext: `User is on /explore${regionParam ? ` viewing ${regionParam}` : ''}. Explain the search filters, List vs Map view, and especially teach the user in Twi how to choose between the 11 room and apartment types: ${ROOM_TYPES_TWI_GUIDE}`,
    }
  }

  if (pathname.startsWith('/properties/')) {
    return {
      id: 'property-details',
      title: 'Room & Apartment Details',
      twiSummary:
        'Wɔ saa dan anaa efie krataafa yi so no, wobɛtumi ahwɛ mfonini, adan ne agyanan dodoɔ, gyaade tebea, nsuo ne ECG kanea ho nsɛm, advance abosome, ne agency sika. Wobɛtumi nso afrɛ efie wura anaa woamena no krataa. Kae: nkɔtua MoMo sika biara kɔsi sɛ wobɛkɔ akɔhwɛ dan no wɔ w’ani so ansa!',
      englishSummary:
        'Review photos, room counts, rent and advance months, utilities, Ghana map location, Twi translation, and landlord contact.',
      aiContext:
        'User is viewing a specific property listing (/properties/:id). Describe how to verify room/apartment details (bedrooms, bathrooms, toilets, kitchen, furnished status, GH₵ rent, advance months, utilities), how to contact the landlord, and remind them in Twi never to send MoMo before inspecting in person.',
    }
  }

  if (pathname === '/home') {
    return {
      id: 'home',
      title: 'Home Dashboard',
      twiSummary:
        `Akwaaba ba ForRent Home! Ha na wobɛtumi akyerɛ wo mantam, kurow, dan ko (Single Room, Chamber and Hall, anaa Apartment), ne sika a wobɛtumi atua na woahwɛ adan foforɔ a wɔde ato hɔ${regionParam ? ` wɔ ${regionParam}` : ''}.`,
      englishSummary:
        'Browse featured properties, search by region, city, room or apartment type, budget, and quick workspace links.',
      aiContext: `User is on /home (main dashboard${regionParam ? `, selected region: ${regionParam}` : ''}). Describe in Twi how to use the main search bar (Region, City, Property/Room Type, Max GH₵ budget), voice search, and explore available homes.`,
    }
  }

  if (pathname.startsWith('/landlord/properties/new') || pathname.includes('/edit')) {
    return {
      id: 'landlord-add',
      title: 'List a Room or Apartment',
      twiSummary:
        `Efie wura akwaaba! Ha na wode wo dan bɛto ForRent so. Yi dan ko a ɛyɛ no pɛpɛɛpɛ—sɛ ɛyɛ Single Room, Chamber and Hall, Self-Contained, anaa Bedroom Apartment—na kyerɛ baabi a ɛwɔ wɔ Ghana, bosome sika (GH₵), advance abosome, nsuo ne kanea ho nsɛm, na fa mfonini pa ka ho.`,
      englishSummary:
        'Landlord listing form: choose the exact room or apartment type, Ghana region/city, GH₵ rent, advance months, utilities, and photos.',
      aiContext: `User is creating or editing a rental listing (${pathname}). Guide the landlord in Twi on accurately choosing the room or apartment type (${ROOM_TYPES_TWI_GUIDE}), setting GH₵ rent, advance months, and uploading clear photos.`,
    }
  }

  if (pathname.startsWith('/landlord/')) {
    return {
      id: 'landlord',
      title: 'Landlord Portal',
      twiSummary:
        'Wɔ Landlord krataafa yi so no, wobɛtumi ahwɛ adan a wode ato hɔ, woatumi de dan foforɔ aka ho, na woabua atɛnantefoɔ a wɔpɛ sɛ wɔgye dan no.',
      englishSummary:
        'Manage your published rental properties, tenant inquiries, and listing analytics.',
      aiContext: `User is in the Landlord section (${pathname}). Explain in Twi how to manage their listings, respond to inquiries, or add a new property.`,
    }
  }

  if (pathname === '/pay' || pathname === '/payment/callback') {
    return {
      id: 'pay',
      title: 'Access Pass Checkout',
      twiSummary:
        'Ha na wotua ForRent Access Pass sika denam Paystack so—wobɛtumi de MTN MoMo, Telecel Cash, AT Money, anaa Bank Card atua na ama woanya kwan akɔhwɛ adan nyinaa ne efie wura nɔma dadu-mmiɛnsa (30 days).',
      englishSummary:
        'Complete your 30-day ForRent Access Pass payment securely via Paystack (Mobile Money or Bank Card).',
      aiContext:
        'User is on /pay (Paystack Access Pass checkout). Explain in Twi how to pick Mobile Money or Bank Card, review the total in GH₵, and complete Paystack payment to unlock the 16-region directory and listings.',
    }
  }

  if (pathname === '/saved' || pathname === '/tenant/saved') {
    return {
      id: 'saved',
      title: 'Saved Homes',
      twiSummary:
        'Ha na adan ne apartment a woakora no nyinaa wɔ, sɛdeɛ wobɛtumi atoto ho na woafrɛ efie wura no.',
      englishSummary: 'View and compare rental rooms and apartments you bookmarked.',
      aiContext: `User is on ${pathname} viewing their bookmarked rental properties.`,
    }
  }

  if (pathname === '/payments') {
    return {
      id: 'payments',
      title: 'Payment History',
      twiSummary:
        'Wɔ ha no, wobɛtumi ahwɛ wo Paystack sika tua krataa ne bere a w’Access Pass no bɛwie adwuma.',
      englishSummary: 'Review your Paystack transaction receipts and pass status.',
      aiContext: 'User is on /payments viewing their Paystack payment receipts.',
    }
  }

  if (pathname === '/notifications') {
    return {
      id: 'notifications',
      title: 'Notifications',
      twiSummary:
        'Ha na nkra foforɔ a ɛfiri efie wura, atɛnantefoɔ, anaa Paystack hɔ ba.',
      englishSummary: 'Read updates about inquiries, listings, and payments.',
      aiContext: 'User is on /notifications reading account alerts and messages.',
    }
  }

  if (pathname === '/settings') {
    return {
      id: 'settings',
      title: 'Profile Settings',
      twiSummary:
        'Wobɛtumi asesa wo din, telefon nɔma, mfonini, ne wo mantam wɔ ha.',
      englishSummary: 'Update your profile information, phone number, photo, and preferences.',
      aiContext: 'User is on /settings managing their account profile.',
    }
  }

  if (pathname === '/login') {
    return {
      id: 'login',
      title: 'Sign In',
      twiSummary:
        'Wɔ Log in krataafa yi so no, kyerɛw w’email ne wo password na kɔ wo ForRent akawnt mu, anaa fa Google toaso. Sɛ woyɛ obi foforɔ a, bɛhyɛ wo mantam wɔ Ghana akyire yi.',
      englishSummary: 'Sign in with email and password or Continue with Google.',
      aiContext:
        'User is on /login. Explain in Twi how to sign in with email and password or Google, and mention that new users will pick their Ghana region right after signing in.',
    }
  }

  if (pathname === '/signup') {
    return {
      id: 'signup',
      title: 'Create Account',
      twiSummary:
        'Ha na wobue ForRent akawnt foforɔ. Di kan yi sɛ woyɛ Tenant a wohwehwɛ dan, anaa Landlord a wode dan reba aguadibea ha.',
      englishSummary: 'Create a Tenant or Landlord account on ForRent.',
      aiContext:
        'User is on /signup. Explain in Twi the difference between signing up as a Tenant (looking for a room/apartment) vs Landlord (listing a property).',
    }
  }

  if (pathname === '/') {
    return {
      id: 'welcome',
      title: 'Welcome to ForRent',
      twiSummary:
        'Akwaaba ba ForRent Ghana! Yɛboa wo ma wonya Single Room, Chamber and Hall, Self-Contained, anaa Apartment pa wɔ Ghana mantam du-nsia no nyinaa mu. Mia Login anaa Get Started na hyɛ aseɛ.',
      englishSummary: 'Welcome to ForRent Ghana. Sign in or create an account to find or list rental homes.',
      aiContext:
        'User is on / (Welcome landing page). Greet them warmly in Twi and explain what ForRent Ghana does.',
    }
  }

  return {
    id: 'general',
    title: 'ForRent Guide',
    twiSummary:
      'Akwaaba ba ForRent! Bisa me biribiara wɔ Twi anaa Borɔfo mu—mɛkyerɛ wo krataafa biara ase na maboa wo ama woapaw Single Room, Chamber and Hall, anaa Apartment pa.',
    englishSummary: 'Ask the ForRent Twi AI Guide about any page, region, or room and apartment type.',
    aiContext: `User is on ${pathname}. Explain this page warmly in Twi and help them navigate or choose rooms and apartments in Ghana.`,
  }
}
