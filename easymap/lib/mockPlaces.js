// Fake Google Places results for local development without an API key.
// Places are scattered inside the search radius and shaped like Nearby Search
// results, so the UI renders them exactly like real data.

const NAMES = {
  restaurant: ['Little Goat Diner', 'Lula Café', 'Avec', 'Smoque BBQ', 'Kasama', 'Big Star', 'Girl & the Goat', "Lou Malnati's", 'Pequod\'s Pizza', 'Monteverde', 'Au Cheval', 'Publican', 'Mi Tocaya', 'Parachute', 'Boka'],
  bar: ['The Violet Hour', 'Scofflaw', 'Billy Sunday', 'Kumiko', 'Lost Lake', 'Old Town Ale House', 'Sportsman\'s Club', 'Delilah\'s'],
  night_club: ['Smartbar', 'Spybar', 'Sound-Bar', 'Primary'],
  supermarket: ['Mariano\'s', 'Jewel-Osco', 'Whole Foods Market', 'Trader Joe\'s', 'Aldi', 'Tony\'s Fresh Market', 'Pete\'s Fresh Market'],
  transit_station: ['Clark/Lake', 'Damen', 'Division', 'Fullerton', 'Belmont', 'Roosevelt', 'Grand', 'Chicago Ave'],
  park: ['Wicker Park', 'Humboldt Park', 'Grant Park', 'Millennium Park', 'Lincoln Park', 'Palmisano Park', 'The 606 Trailhead', 'Ping Tom Park'],
  lodging: ['The Hoxton', 'Freehand Chicago', 'Ace Hotel', 'The Robey', 'Hotel Lincoln', 'Chicago Athletic Association', 'Virgin Hotels'],
  book_store: ['Myopic Books', 'Quimby\'s', 'Unabridged Bookstore', 'Seminary Co-op', 'Volumes Bookcafe', 'Women & Children First'],
  library: ['Harold Washington Library', 'Bucktown-Wicker Park Branch', 'Lincoln Belmont Branch', 'Chinatown Branch'],
  church: ['Holy Name Cathedral', 'Fourth Presbyterian Church', 'St. Stanislaus Kostka', 'Old St. Patrick\'s', 'St. Hedwig'],
};

const STREETS = ['N Milwaukee Ave', 'W Division St', 'N Damen Ave', 'W North Ave', 'N Clark St', 'W Randolph St', 'N Halsted St', 'W Chicago Ave', 'S State St', 'N Western Ave'];
const PRICE_TYPES = ['restaurant', 'food', 'cafe', 'bar', 'bakery'];

// small deterministic PRNG so the same spot always gives the same results
function rng(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function mockPlaces({ lat, lng, radius, types, minprice, maxprice, limit }) {
  const rand = rng(Math.round(lat * 1e4) * 31 + Math.round(lng * 1e4));
  const r = Math.max(Number(radius) || 1000, 100);
  const out = [];

  for (const type of types) {
    for (const name of NAMES[type] || []) {
      // uniform point in a circle of radius r metres
      const d = r * Math.sqrt(rand());
      const a = rand() * 2 * Math.PI;
      const pLat = lat + (d * Math.cos(a)) / 111320;
      const pLng = lng + (d * Math.sin(a)) / (111320 * Math.cos((lat * Math.PI) / 180));

      const hasPrice = PRICE_TYPES.includes(type);
      const price = hasPrice ? 1 + Math.floor(rand() * 4) : undefined;
      if (hasPrice && (price < minprice || price > maxprice)) continue;

      out.push({
        place_id: `mock-${type}-${name}`.replace(/\W+/g, '-'),
        name,
        vicinity: `${100 + Math.floor(rand() * 2800)} ${STREETS[Math.floor(rand() * STREETS.length)]}, Chicago`,
        geometry: { location: { lat: pLat, lng: pLng } },
        rating: Math.round((3.6 + rand() * 1.3) * 10) / 10,
        user_ratings_total: Math.floor(40 + rand() * rand() * 6000),
        price_level: price,
        types: [type, 'point_of_interest', 'establishment'],
      });
    }
  }

  return out
    .sort((a, b) => b.user_ratings_total - a.user_ratings_total)
    .slice(0, Number(limit));
}
