import type { RadioCategoryId, RadioStation } from '../data/musicHubs';

export interface ParsedM3uEntry {
  name: string;
  tvgId: string;
  logo?: string;
  groupTitle: string;
  url: string;
  userAgent?: string;
  geoBlocked: boolean;
  not247: boolean;
}

export interface RadioDirectoryRecord extends RadioStation {
  categories?: RadioCategoryId[];
  sourceType?: 'radio' | 'air' | 'github-tv-audio' | 'youtube-live';
  priorityBoost?: number;
}

const ACCENT_PALETTE: Array<[string, string]> = [
  ['#F97316', '#EA580C'],
  ['#0EA5E9', '#2563EB'],
  ['#EC4899', '#8B5CF6'],
  ['#10B981', '#06B6D4'],
  ['#F59E0B', '#DC2626'],
  ['#7C3AED', '#4F46E5'],
  ['#14B8A6', '#0284C7'],
  ['#E11D48', '#F97316'],
];

export function cleanChannelTitle(raw: string): string {
  return raw
    .replace(/\(\s*\d{3,4}p\s*\)/gi, '')
    .replace(/\[\s*geo-blocked\s*\]/gi, '')
    .replace(/\[\s*not\s*24\/7\s*\]/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 56);
}

const BLOCKED_MISLABELED_STREAM_PATTERNS: RegExp[] = [
  // Proven Telugu Batukamma TV / Jaanapadaalu mislabeled as Hindi "Mastiii" in iptv-org
  /mumbai-edge\.smartplaytv\.in\/MastiMusic/i,
  // Proven Lofi Hip Hop stream mislabeled as Apna Karachi FM
  /stream\.zeno\.fm\/0r0xa792kwzuv/i,
  // Proven Bengali FM Murarai 99.5 mislabeled as BIG 92.7 FM
  /stream\.zeno\.fm\/dbstwo3dvhhtv/i,
  // Dead HTTP 401 Zeno streams
  /stream\.zeno\.fm\/(143d7gty24zuv|t2ekq8zsgtzuv|4pd041xv1a0uv)/i,
  // Dead personal TVHeadend IP relays (e.g. broken B4U Music 163.61.226.31:9981)
  /:9981\/stream\/channelid/i,
  /163\.61\.226\.31/i,
  // Dead 403 / 404 streams
  /mumt03\.tangotv\.in\/Dsly5z3HANDYHARYANA/i,
  /cdn4\.mjunoon\.tv:8087\/streamtest\/131M/i,
  // Dead / broken Radio Pakistan Hyderabad & Quran recitation server
  /serverkw\.quran-uni\.com/i,
  /whmsonic\.radio\.gov\.pk:7000\/Dikhan/i,
  // MPEG-DASH manifests cannot play in HLS.js or HTMLAudioElement
  /\.mpd(\?|$)/i,
];

const BLOCKED_CHANNEL_NAME_PATTERNS: RegExp[] = [
  /al[\s-]*duri/i,
  /abdul\s*rashid/i,
  /reading\s+of\s+al/i,
  /translation\s+of\s+the\s+quran/i,
  /love[\s-]*islam[\s-]*radio/i,
  /radio\s*bakwas/i,
  /radio\s*pakistan\s*hyderabad/i,
  /before\s*you\s*music/i,
  /\bb4u\s*music\b/i,
];

/**
 * Returns true if a stream URL or channel name is known to be dead, mislabeled, off-topic recitation, or unsupported DASH.
 */
export function isBlockedMislabeledStream(url: string, name = ''): boolean {
  const cleanUrl = url.trim();
  if (!cleanUrl) return true;
  if (BLOCKED_MISLABELED_STREAM_PATTERNS.some((re) => re.test(cleanUrl))) {
    return true;
  }
  if (name && BLOCKED_CHANNEL_NAME_PATTERNS.some((re) => re.test(name))) {
    return true;
  }
  // Amagi amg13643c2 actually broadcasts News24 (BAG Network), NOT E24 Bollywood Music
  if (
    /amg13643-amg13643c2-amgplt0016/i.test(cleanUrl) &&
    /\b(e\s*24|b4u|music)\b/i.test(name)
  ) {
    return true;
  }
  return false;
}

/**
 * Finds the index of the lowest-bitrate HLS variant so audio-only TV streams start instantaneously
 * (e.g., 9XM & 9X Jalwa list 1080p 4Mbps at index 0 and 216p 502kbps at index 4).
 */
export function pickLowestBitrateHlsLevel(levels: Array<{ bitrate?: number }>): number {
  if (!levels || levels.length <= 1) return 0;
  let bestIdx = 0;
  let bestBitrate = Number.POSITIVE_INFINITY;
  for (let i = 0; i < levels.length; i++) {
    const br = levels[i]?.bitrate;
    if (typeof br === 'number' && Number.isFinite(br) && br > 0 && br < bestBitrate) {
      bestBitrate = br;
      bestIdx = i;
    }
  }
  return bestIdx;
}

/**
 * Finds the comma separating #EXTINF attributes from the channel display name,
 * ignoring commas inside double-quoted attributes like http-user-agent="... (KHTML, like Gecko) ...".
 */
function findExtinfNameComma(line: string): number {
  let inQuotes = false;
  let lastOutsideComma = -1;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      lastOutsideComma = i;
    }
  }
  return lastOutsideComma;
}

/**
 * Parses an M3U / M3U8 playlist (e.g. iptv-org/iptv GitHub playlists) into structured channel entries.
 * Handles #EXTVLCOPT lines between #EXTINF and the stream URL cleanly.
 */
export function parseM3uPlaylist(rawText: string): ParsedM3uEntry[] {
  const lines = rawText.split(/\r?\n/);
  const entries: ParsedM3uEntry[] = [];
  let pending: Omit<ParsedM3uEntry, 'url'> | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('#EXTINF:')) {
      const tvgIdMatch = line.match(/tvg-id="([^"]*)"/i);
      const logoMatch = line.match(/tvg-logo="([^"]*)"/i);
      const groupMatch = line.match(/group-title="([^"]*)"/i);
      const uaMatch = line.match(/http-user-agent="([^"]*)"/i);
      const commaIdx = findExtinfNameComma(line);
      const rawName = commaIdx >= 0 ? line.slice(commaIdx + 1).trim() : '';

      const geoBlocked = /\[geo-blocked\]/i.test(rawName);
      const not247 = /\[not\s*24\/7\]/i.test(rawName);
      const name = cleanChannelTitle(rawName);
      const logo = logoMatch?.[1]?.trim();
      const safeLogo =
        logo &&
        /^https:\/\//i.test(logo) &&
        !/liveradios\.in|wikia\.nocookie\.net/i.test(logo)
          ? logo
          : undefined;

      pending = {
        name,
        tvgId: tvgIdMatch?.[1]?.trim() || '',
        logo: safeLogo,
        groupTitle: groupMatch?.[1]?.trim() || '',
        userAgent: uaMatch?.[1]?.trim() || undefined,
        geoBlocked,
        not247,
      };
      continue;
    }

    if (line.startsWith('#EXTVLCOPT:')) {
      if (pending) {
        const uaOpt = line.match(/http-user-agent=(.+)$/i);
        if (uaOpt?.[1]) {
          pending.userAgent = uaOpt[1].trim();
        }
      }
      continue;
    }

    if (line.startsWith('#')) {
      continue;
    }

    if (pending && /^https?:\/\//i.test(line)) {
      if (pending.name) {
        entries.push({
          ...pending,
          url: line,
        });
      }
      pending = null;
    }
  }

  return entries;
}

export function isAllIndiaRadioChannel(name: string, tags = '', url = ''): boolean {
  const text = `${name} ${tags} ${url}`.toLowerCase();
  return (
    /\ball\s*india\s*radio\b/.test(text) ||
    /\bakashvani\b/.test(text) ||
    /\bvividh\s*bharati?\b/.test(text) ||
    /\bprasar\s*bharati\b/.test(text) ||
    /\bair\s+(fm|news|hindi|urdu|raagam|aradhana|gold|rainbow|delhi|mumbai|kolkata|chennai|bengaluru|bangalore|hyderabad|patna|lucknow|jaipur|bhopal|pune|gujarati|punjabi|tamil|telugu|malayalam|kannada|marathi|bengali|indraprastha|kodai|madurai|nagercoil|tuticorin|kolhapur)\b/.test(
      text
    ) ||
    /airhlspush\.pc\.cdn\.bitgravity\.com|air\.pc\.cdn\.bitgravity\.com|radio\.wavespb\.com/.test(text)
  );
}

export function detectChannelLanguage(
  name: string,
  groupTitle = '',
  languageHint = '',
  countryHint = ''
): string {
  const text = `${name} ${groupTitle} ${languageHint}`.toLowerCase();

  if (/bhojpuri|bihari|purvanchal|biskope|filamchi/.test(text)) return 'Bhojpuri';
  if (/haryanvi|haryana|ragni/.test(text)) return 'Haryanvi';
  if (/punjabi|tashan|ptc|mh1\b|chardikla|gurbani|shabad|bhangra|jalandhar|amritsar|patiala|balle\s*balle|7x\s*music|tabbar\s*hits|wah\s*punjabi/.test(text)) {
    return 'Punjabi';
  }
  if (/marathi|jhakaas|sahyadri|kolhapur|pune|nagpur|aurangabad|solapur|sangli|asmita|mumbai.*marathi|sangeet\s*marathi/.test(text)) {
    return 'Marathi';
  }
  if (/gujarati|ahmedabad|surat|rajkot|vadodara|bhuj|gujarat/.test(text)) return 'Gujarati';
  if (/bengali|bangla|kolkata|siliguri|murshidabad|aakaash\s*aath|sangeet\s*bangla|dhoom\s*music|orange\s*bangla|murarai/.test(text)) return 'Bengali';
  if (/tamil|chennai|coimbatore|madurai|kodai|tuticorin|nagercoil|tiruchirappalli|pondicherry|puducherry|7s\s*music|dhool|sun\s*music|isai\s*aruvi|isaiaruvi|kalignar|polimer|puthiya|peppers\s*tv|vaanavil|aaryaa|ultimate\s*tv|tunes\s*6|arputhar|dheeran|raj\s*musix\s*tamil/.test(text)) {
    return 'Tamil';
  }
  if (/telugu|hyderabad|vijayawada|visakhapatnam|tirupati|warangal|nizamabad|svbc|etv\s*(telugu|beats|music)|tv9\s*telugu|ntv|sakshi|abn\s*andhra|10\s*tv|6\s*tv|bhakthi\s*tv|divyavani|cvr\s*(om|news|health)|raj\s*musix\s*telugu|batukamma/.test(text)) {
    return 'Telugu';
  }
  if (/malayalam|kannur|kochi|calicut|kozhikode|thrissur|trivandrum|thiruvananthapuram|kerala|asianet|mazhavil|manorama|24\s*news|kairali|media\s*one|raj\s*musix\s*malayalam/.test(text)) {
    return 'Malayalam';
  }
  if (/kannada|bengaluru|bangalore|mysuru|mysore|mangalore|dharwad|suvarna|public\s*(tv|music)|udaya|raj\s*musix?\s*kannada/.test(text)) {
    return 'Kannada';
  }
  if (/odia|oriya|cuttack|bhubaneswar|sambalpur|argus|kanak|kalinga|otv|tarang\s*music/.test(text)) return 'Odia';
  if (/assamese|guwahati|dibrugarh|silchar|prag|dy365|news\s*live\s*assam|assam\s*talks/.test(text)) return 'Assamese';
  if (/rajasthani|jaipur|jodhpur|udaipur|marwadi/.test(text)) return 'Rajasthani';
  if (/urdu|pakistan|lahore|karachi|islamabad|rawalpindi|multan|hum\s*fm|ptv|ary|geo\s*news|samaa|dunya|joomusic|8xm/.test(text)) {
    return /hindi/.test(text) ? 'Hindi · Urdu' : 'Urdu · Pakistani';
  }
  if (/sanskrit/.test(text)) return 'Hindi · Sanskrit';

  // Prominent Hindi national channels & Hindi indicators
  if (
    /\bhindi\b|bollywood|vividh\s*bharati|aaj\s*tak|abp\s*news|ndtv\s*india|india\s*tv|zee\s*news|news18\s*india|republic\s*bharat|dd\s*news|good\s*news\s*today|news\s*24|cnbc\s*awaaz|zee\s*business|aastha|shraddha|sanskar|satsang|adhyatm|sadhna|ishwar|jinvani|aadinath|bhajan|bhakti|kirtan|9xm|9x\s*jalwa|zoom|yrf\s*music|bollyraga|boogle\s*bollywood|shemaroo|goldmines|music\s*india|mtv\s*(india|beats)|showbox|zing|ghazal|mehfil|mirchi|fm\s*gold|fm\s*rainbow|indraprastha|lucknow|bhopal|patna|delhi|bharat\s*24|bharat\s*express|bharat\s*samachar|bansal\s*news|hare\s*krsna/.test(
      text
    )
  ) {
    return 'Hindi';
  }

  if (
    /\benglish\b|bbc|cnn|wion|times\s*now|ndtv\s*24x7|mirror\s*now|india\s*today|cnbc\s*tv18|republic\s*tv|republic\s*world|somafm|global|international|vh1|mtv\s*live|stingray|qello/.test(
      text
    )
  ) {
    return 'English';
  }

  if (countryHint.toLowerCase() === 'pakistan') return 'Urdu · Pakistani';
  if (languageHint.trim()) {
    const first = languageHint.split(',')[0]?.trim();
    if (first) return first.charAt(0).toUpperCase() + first.slice(1);
  }
  return 'Indian';
}

/**
 * Computes Hindi-first sorting priority (lower number = appears higher).
 * 0: Pure Hindi / Bollywood / National Hindi
 * 1: Hindi + Urdu / Sanskrit / Bhojpuri / Haryanvi
 * 2: Urdu / Pakistani (important for Ghazal)
 * 3: English
 * 4: Other Regional / International languages
 */
export function getHindiPreferenceRank(language: string, name = ''): number {
  const lang = language.toLowerCase();
  const text = `${language} ${name}`.toLowerCase();

  if (
    lang === 'hindi' ||
    lang.startsWith('hindi ') ||
    lang.startsWith('hindi·') ||
    lang.startsWith('hindi ·') ||
    /aaj\s*tak|ndtv\s*india|abp\s*news|india\s*tv|zee\s*news|republic\s*bharat|news18\s*india|dd\s*news|aastha|shraddha|sanskar|satsang|9xm|9x\s*jalwa|zoom|e\s*24|b4u\s*music|mastiii|vividh\s*bharati|air\s*fm\s*gold|air\s*fm\s*rainbow\s*delhi|air\s*news/.test(
      text
    )
  ) {
    return 0;
  }
  if (/hindi|sanskrit/.test(lang)) return 1;
  if (/bhojpuri|haryanvi|rajasthani/.test(lang)) return 2;
  if (/urdu|pakistani|punjabi/.test(lang)) return 3;
  if (/english/.test(lang)) return 4;
  return 5;
}

/**
 * Classifies a radio or GitHub IPTV audio-only channel into its primary category
 * AND all fitting secondary categories (e.g., an AIR Bhakti channel belongs to both
 * 'All India Radio' and 'Bhakti'; 9XM belongs to both 'Hindi Music' and 'Music TV').
 */
export function classifyRadioCategories(
  name: string,
  groupTitle = '',
  language = '',
  tags = '',
  isAir = false,
  isGithubTv = false
): { primary: RadioCategoryId; categories: RadioCategoryId[] } {
  const text = `${name} ${groupTitle} ${language} ${tags}`.toLowerCase();
  const cats = new Set<RadioCategoryId>();

  if (isAir) {
    cats.add('All India Radio');
  }

  // 1. Bhakti / Religious / Devotional (ALL languages, Hindi sorted first later!)
  const isBhakti =
    /bhakti|bhajan|devotional|religious|spiritual|aastha|shraddha|sanskar|satsang|adhyatm|aadinath|aradhana|aradana|hanuman|krishna|shiv|durga|mata\s*rani|gurbani|kirtan|shabad|chardikla|svbc|sankara|peace\s*of\s*mind|awakening|subharti|ishwar|jinvani|sadhna|disha|god\s*tv|aaseervatham|bhagyam|sai\s*ram|radio\s*sai|mantra|chalisa|sundarkand|raagam\s*devotional/.test(
      text
    );

  // 2. Ghazal / Sufi / Qawwali / Mehfil (Indian, Pakistani, Hindustani, Urdu)
  const isGhazal =
    /ghazal|gazal|sufi|qawwali|mehfil|jagjit|mehdi\s*hassan|ghulam\s*ali|pankaj\s*udhas|begum\s*akhtar|shayar|shayari|classic\s*urdu/.test(
      text
    );

  // 3. News & Sports (TV News audio-only + AIR News + BBC/Sports)
  const isNews =
    /\bnews\b|samachar|aaj\s*tak|ndtv|abp\s*(news|ananda|majha|asmita|sanjha|ganga)|india\s*tv|zee\s*(news|business|hindustan|24|bihar|punjab|rajasthan|up|mp)|republic\s*(bharat|tv|world|bangla)|times\s*now|mirror\s*now|wion|cnbc|bbc\s*world|dd\s*news|good\s*news|et\s*now|india\s*today|cnn|sports|cricket|khabar|varta|air\s*news/.test(
      text
    );

  // 4. Remix / Club / DJ / Party
  const isRemix = /remix|club\s*mix|dj\s*|edm|mashup|party\s*beats|dance\s*hits|nonstop\s*dj/.test(text);

  // 5. Bhojpuri
  const isBhojpuri = /bhojpuri|bihari|purvanchal|biskope|filamchi/.test(text);

  // 6. Haryanvi
  const isHaryanvi = /haryanvi|haryana|ragni/.test(text);

  // 7. Music TV channels from GitHub (9XM, 9X Jalwa, Zoom, E24, B4U Music, Mastiii, MTV Beats, etc.)
  const isMusicTv =
    isGithubTv &&
    (/music|9xm|9x\s*jalwa|9x\s*tashan|9x\s*jhakaas|zoom|e\s*24|b4u\s*music|mastiii|mtv|showbox|zing|7x\s*music|7s\s*music|sangeet|mh1|ptc\s*music|ptc\s*chakde|isaiaruvi|sun\s*music|raj\s*musix|gemini\s*music|udaya\s*music|surya\s*music|vh1/.test(
      text
    ) ||
      groupTitle.toLowerCase().includes('music'));

  // 8. Music FM (FM Gold, FM Rainbow, Mirchi, BIG FM, Red FM, City, Fever, Radio One, etc.)
  const isFm =
    /\bfm\b|fm\s*gold|fm\s*rainbow|mirchi|red\s*fm|big\s*92|fever|radio\s*city|hungama|hotstar\s*love|diverse\s*desi/.test(
      text
    );

  // 9. Regional Indian languages
  const isRegionalLang =
    /punjabi|marathi|gujarati|bengali|bangla|tamil|telugu|kannada|malayalam|odia|oriya|assamese|rajasthani|tashan|jhakaas|sangeet\s*(marathi|bangla)|ptc/.test(
      text
    );

  // 10. English
  const isEnglish =
    (/english|somafm|indie\s*pop|groove\s*salad|vh1|mtv\s*live|global/.test(text) ||
      language.toLowerCase() === 'english') &&
    !/hindi|bollywood|bhojpuri|haryanvi/.test(text);

  let primary: RadioCategoryId = 'Hindi Music';

  if (isBhakti) {
    primary = 'Bhakti';
    cats.add('Bhakti');
  } else if (isGhazal) {
    primary = 'Ghazal';
    cats.add('Ghazal');
  } else if (isNews) {
    primary = 'News & Sports';
    cats.add('News & Sports');
  } else if (isBhojpuri) {
    primary = 'Bhojpuri';
    cats.add('Bhojpuri');
    if (isMusicTv) cats.add('Music TV');
  } else if (isHaryanvi) {
    primary = 'Haryanvi';
    cats.add('Haryanvi');
    if (isMusicTv) cats.add('Music TV');
  } else if (isRemix) {
    primary = 'Remix';
    cats.add('Remix');
  } else if (isMusicTv) {
    cats.add('Music TV');
    if (isRegionalLang) {
      primary = 'Regional';
      cats.add('Regional');
    } else if (isEnglish) {
      primary = 'English';
      cats.add('English');
    } else {
      primary = 'Hindi Music';
      cats.add('Hindi Music');
    }
  } else if (isRegionalLang && !/hindi|bollywood/.test(text)) {
    primary = 'Regional';
    cats.add('Regional');
    if (isFm) cats.add('Music FM');
  } else if (isEnglish) {
    primary = 'English';
    cats.add('English');
  } else if (isFm) {
    primary = 'Music FM';
    cats.add('Music FM');
    if (/hindi|bollywood|vividh|fm\s*gold|fm\s*rainbow\s*delhi|fm\s*rainbow\s*mumbai/.test(text)) {
      cats.add('Hindi Music');
    }
  } else {
    primary = 'Hindi Music';
    cats.add('Hindi Music');
  }

  // Pakistani music / Urdu FM / Coke Studio / Lahore / Karachi channels
  const isPakistani =
    /pakistan|pakistani|lahore|karachi|islamabad|rawalpindi|multan|peshawar|hum\s*fm|mast\s*fm|city\s*fm\s*89|samaa\s*fm|apna\s*karachi|fm\s*100\s*pakistan|radio\s*pakistan|coke\s*studio|ptv|ary\s*musik|8xm|jalwa\s*pakistan/.test(
      text
    ) || language.toLowerCase().includes('pakistani');

  if (isPakistani && !isNews && !isBhakti) {
    cats.add('Pakistani Music');
    if (isGhazal || /urdu|sufi|mehfil|qawwali|classic/.test(text)) {
      cats.add('Ghazal');
    }
  }

  // Ensure AIR Hindi / Vividh Bharati / Raagam also appear inside Hindi Music
  if (isAir && !isNews && !isBhakti && !isRegionalLang) {
    cats.add('Hindi Music');
  }
  if (isAir && /fm\s*gold|fm\s*rainbow/.test(text)) {
    cats.add('Music FM');
  }
  if (isAir && /rainbow|yuva|party|hits/.test(text)) {
    cats.add('Remix');
  }
  if (isAir && /news|samachar/.test(text)) {
    cats.add('News & Sports');
  }
  if (isAir && /aradhana|bhakti|raagam|devotional|bhajan/.test(text)) {
    cats.add('Bhakti');
  }
  if (isAir && /urdu|ghazal/.test(text)) {
    cats.add('Ghazal');
  }

  cats.add(primary);
  return { primary, categories: Array.from(cats) };
}

/**
 * Converts parsed GitHub IPTV M3U entries into audio-only radio stations, keeping only
 * audio-relevant categories (Music, News, Bhakti/Religious, Bhojpuri, Haryanvi, Regional music/news).
 */
export function convertGithubM3uToAudioStations(
  entries: ParsedM3uEntry[],
  countryHint = 'India'
): RadioDirectoryRecord[] {
  const stations: RadioDirectoryRecord[] = [];

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (entry.geoBlocked) continue;
    if (isBlockedMislabeledStream(entry.url, entry.name)) continue;
    // Skip clearly non-audio-friendly entertainment/kids/shopping/movies unless Bhojpuri, Haryanvi, Music, News, Religious, Ghazal
    const gLower = entry.groupTitle.toLowerCase();
    const nLower = entry.name.toLowerCase();
    const isWantedGroup =
      /music|news|religious|devotional|spiritual|culture|documentary|classic|sports/.test(gLower) ||
      /9xm|9x\s*jalwa|9x\s*tashan|9x\s*jhakaas|zoom|yrf\s*music|bollyraga|music\s*india|b4u\s*bhojpuri|bhojpuri|haryanvi|mtv|showbox|zing|aastha|shraddha|sanskar|satsang|adhyatm|bhakti|bhajan|aaj\s*tak|ndtv|abp\s*news|india\s*tv|zee\s*news|republic|news18|dd\s*news|times\s*now|wion|ghazal|sufi|sangeet|ptc\s*music|mh1/.test(
        nLower
      );

    if (!isWantedGroup) continue;

    const language = detectChannelLanguage(entry.name, entry.groupTitle, '', countryHint);
    const isAir = isAllIndiaRadioChannel(entry.name, entry.groupTitle, entry.url);
    const { primary, categories } = classifyRadioCategories(
      entry.name,
      entry.groupTitle,
      language,
      entry.groupTitle,
      isAir,
      true
    );

    // Keep Pakistani Music, Ghazal, News, and Music TV channels from Pakistani playlists
    if (
      countryHint.toLowerCase() === 'pakistan' &&
      !categories.includes('Pakistani Music') &&
      !categories.includes('Ghazal') &&
      !categories.includes('News & Sports') &&
      !categories.includes('Music TV') &&
      !categories.includes('Hindi Music')
    ) {
      continue;
    }

    const [accentFrom, accentTo] = ACCENT_PALETTE[i % ACCENT_PALETTE.length];
    const freq = (88.1 + ((i * 0.7 + entry.name.length * 0.4) % 19.7)).toFixed(1);
    const slug = entry.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 36);

    stations.push({
      id: `gh-${countryHint.toLowerCase().slice(0, 2)}-${slug}-${i}`,
      name: entry.name,
      frequency: isAir ? `${freq} AIR` : 'TV AUDIO',
      category: primary,
      categories,
      language,
      tagline: isAir
        ? 'All India Radio · Live Audio Stream'
        : `Audio-Only Live · ${entry.groupTitle || primary}`,
      streamUrl: entry.url,
      favicon: entry.logo,
      bitrate: 128,
      country: countryHint,
      accentFrom,
      accentTo,
      sourceType: isAir ? 'air' : 'github-tv-audio',
    });
  }

  return stations;
}

/**
 * Checks whether a Bhakti station is Hindi/Sanskrit Hindu devotional (excluding non-Hindi languages).
 */
export function isHindiBhaktiStation(st: RadioDirectoryRecord): boolean {
  const rank = getHindiPreferenceRank(st.language, st.name);
  if (rank > 1) return false;
  const hay = `${st.name} ${st.language} ${st.tagline}`.toLowerCase();
  if (/tamil|telugu|malayalam|kannada|punjabi|gurbani|shabad|christian|jesus|gospel|quran|islamic|bible|church/.test(hay)) {
    return false;
  }
  return true;
}

/**
 * Filters, deduplicates, and sorts stations with strict Hindi-first preference,
 * enforcing Hindi-only Bhakti and preserving curated priority boosts at the top.
 */
export function filterAndSortRadioStations(
  allStations: RadioDirectoryRecord[],
  category: RadioCategoryId,
  searchQuery = '',
  maxResults = 72
): RadioStation[] {
  const needle = searchQuery.trim().toLowerCase();

  const matched = allStations.filter((st) => {
    if (!st.youtubeVideoId && isBlockedMislabeledStream(st.streamUrl, st.name)) {
      return false;
    }
    if (needle) {
      const hay = `${st.name} ${st.category} ${(st.categories || []).join(' ')} ${st.language} ${st.tagline} ${st.country || ''}`.toLowerCase();
      return hay.includes(needle);
    }
    if (category === 'All') return true;
    const inCat =
      st.category.toLowerCase() === category.toLowerCase() ||
      Boolean(st.categories?.some((c) => c.toLowerCase() === category.toLowerCase()));
    if (!inCat) return false;
    if (category === 'Bhakti') {
      return isHindiBhaktiStation(st);
    }
    return true;
  });

  // Sort strictly: Hindi preference first, then curated priority boost, then source reliability
  const sorted = [...matched].sort((a, b) => {
    const langA = getHindiPreferenceRank(a.language, a.name);
    const langB = getHindiPreferenceRank(b.language, b.name);
    if (langA !== langB) return langA - langB;

    const boostA = a.priorityBoost ?? 0;
    const boostB = b.priorityBoost ?? 0;
    if (boostA !== boostB) return boostB - boostA;

    // Prefer HTTPS streams over plain HTTP
    const httpsA = a.streamUrl.startsWith('https://') ? 1 : 0;
    const httpsB = b.streamUrl.startsWith('https://') ? 1 : 0;
    if (httpsA !== httpsB) return httpsB - httpsA;

    return a.name.localeCompare(b.name);
  });

  const seenUrl = new Set<string>();
  const seenName = new Set<string>();
  const out: RadioStation[] = [];

  for (const st of sorted) {
    const normUrl = st.youtubeVideoId
      ? `yt:${st.youtubeVideoId.toLowerCase()}`
      : st.streamUrl.split('?')[0].toLowerCase().replace(/\/+$/, '');
    const normName = st.name
      .toLowerCase()
      .replace(/\b(hd|sd|live|tv|india|fm|audio)\b/g, '')
      .replace(/[^a-z0-9]/g, '');

    if (seenUrl.has(normUrl) || (normName.length >= 4 && seenName.has(normName))) continue;
    seenUrl.add(normUrl);
    if (normName.length >= 4) seenName.add(normName);

    out.push({
      id: st.id,
      name: st.name,
      frequency: st.frequency,
      category: st.category,
      language: st.language,
      tagline: st.tagline,
      streamUrl: st.streamUrl,
      backupStreamUrl: st.backupStreamUrl,
      youtubeVideoId: st.youtubeVideoId,
      viewsLabel: st.viewsLabel,
      favicon: st.favicon,
      bitrate: st.bitrate,
      country: st.country,
      accentFrom: st.accentFrom,
      accentTo: st.accentTo,
      sourceType: st.sourceType,
    });

    if (out.length >= maxResults) break;
  }

  return out;
}

/**
 * Formats a clean, refined human-readable live source badge for any radio station.
 * Eliminates raw technical jargon like "TV AUDIO", "YTTV Live", or "YT AUDIO".
 */
export function formatCleanRadioSourceLabel(station: Pick<RadioStation, 'sourceType' | 'frequency'>): string {
  if (station.sourceType === 'air') return 'Akashvani';
  if (station.sourceType === 'youtube-live') return 'Live 24×7';
  if (station.sourceType === 'github-tv-audio') return 'Live Audio';
  const freq = (station.frequency || '').trim();
  if (!freq || /tv\s*audio|yt\s*live|yt\s*radio|yt\s*audio/i.test(freq)) {
    return 'Live FM';
  }
  return freq;
}

/**
 * Sorts a station list so ALL favorited channels appear strictly at the top in the user's custom order,
 * while non-favorited channels remain below in their original order.
 */
export function sortStationsWithFavorites<T extends { id: string }>(
  stations: T[],
  favoriteOrderIds: string[]
): T[] {
  if (favoriteOrderIds.length === 0 || stations.length <= 1) return stations;
  const orderMap = new Map<string, number>();
  favoriteOrderIds.forEach((id, idx) => {
    if (!orderMap.has(id)) orderMap.set(id, idx);
  });

  const favorites: T[] = [];
  const rest: T[] = [];
  for (const st of stations) {
    if (orderMap.has(st.id)) {
      favorites.push(st);
    } else {
      rest.push(st);
    }
  }

  favorites.sort((a, b) => (orderMap.get(a.id) ?? 9999) - (orderMap.get(b.id) ?? 9999));
  return [...favorites, ...rest];
}

/**
 * Pushes a station straight to #1 (index 0) of the user's favorite list.
 * Automatically adds it as a favorite if not already present.
 */
export function promoteFavoriteToTop(favoriteOrderIds: string[], stationId: string, maxFavorites = 40): string[] {
  const without = favoriteOrderIds.filter((id) => id !== stationId);
  return [stationId, ...without].slice(0, maxFavorites);
}

/**
 * Moves a favorited station one step up or down in the user's custom favorite order.
 */
export function moveFavoriteStation(
  favoriteOrderIds: string[],
  stationId: string,
  direction: 'up' | 'down'
): string[] {
  const idx = favoriteOrderIds.indexOf(stationId);
  if (idx === -1) return favoriteOrderIds;
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= favoriteOrderIds.length) return favoriteOrderIds;
  const next = [...favoriteOrderIds];
  [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
  return next;
}

/**
 * Reorders favorite stations via drag-and-drop from one station ID onto another.
 */
export function reorderFavoriteStations(
  favoriteOrderIds: string[],
  fromId: string,
  toId: string
): string[] {
  if (fromId === toId) return favoriteOrderIds;
  const fromIdx = favoriteOrderIds.indexOf(fromId);
  const toIdx = favoriteOrderIds.indexOf(toId);
  if (fromIdx === -1 || toIdx === -1) return favoriteOrderIds;
  const next = [...favoriteOrderIds];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}

