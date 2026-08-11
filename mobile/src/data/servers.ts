/**
 * Mirrors ../../shared/servers.json so the app has zero build-time coupling.
 * A server becomes connectable once the user attaches a WireGuard config
 * (imported as a .conf file or entered manually on the Server screen).
 */
export interface Server {
  id: string;
  country: string;
  code: string;
  city: string;
  flag: string;
  protocol: string;
  latencyMs: number;
  load: number;
  streaming: string[];
  note: string;
}

export const SERVERS: Server[] = [
  { id: 'us-newyork', country: 'United States', code: 'US', city: 'New York', flag: '🇺🇸', protocol: 'WireGuard', latencyMs: 18, load: 34, streaming: ['Netflix US', 'Hulu', 'HBO Max', 'Disney+'], note: 'Best for the full US streaming catalog' },
  { id: 'us-losangeles', country: 'United States', code: 'US', city: 'Los Angeles', flag: '🇺🇸', protocol: 'WireGuard', latencyMs: 42, load: 51, streaming: ['Netflix US', 'Prime Video'], note: 'West-coast route, good for live sports' },
  { id: 'gb-london', country: 'United Kingdom', code: 'GB', city: 'London', flag: '🇬🇧', protocol: 'WireGuard', latencyMs: 65, load: 27, streaming: ['Netflix UK', 'BBC iPlayer', 'ITVX'], note: 'Unlocks BBC iPlayer and UK-only titles' },
  { id: 'jp-tokyo', country: 'Japan', code: 'JP', city: 'Tokyo', flag: '🇯🇵', protocol: 'WireGuard', latencyMs: 120, load: 43, streaming: ['Netflix JP', 'AbemaTV'], note: 'Anime simulcasts land here first' },
  { id: 'au-sydney', country: 'Australia', code: 'AU', city: 'Sydney', flag: '🇦🇺', protocol: 'WireGuard', latencyMs: 190, load: 38, streaming: ['Netflix AU', 'Stan', 'Kayo'], note: 'Sports + local originals' },
  { id: 'de-frankfurt', country: 'Germany', code: 'DE', city: 'Frankfurt', flag: '🇩🇪', protocol: 'WireGuard', latencyMs: 22, load: 61, streaming: ['Netflix DE', 'ZDF', 'ARD'], note: 'Lowest latency into Europe' },
  { id: 'ca-toronto', country: 'Canada', code: 'CA', city: 'Toronto', flag: '🇨🇦', protocol: 'WireGuard', latencyMs: 33, load: 44, streaming: ['Netflix CA', 'CBC Gem'], note: 'Canadiana + US-adjacent catalog' },
  { id: 'br-saopaulo', country: 'Brazil', code: 'BR', city: 'São Paulo', flag: '🇧🇷', protocol: 'WireGuard', latencyMs: 140, load: 29, streaming: ['Netflix BR', 'Globoplay'], note: 'LatAm catalog + telenovelas' },
  { id: 'kr-seoul', country: 'South Korea', code: 'KR', city: 'Seoul', flag: '🇰🇷', protocol: 'WireGuard', latencyMs: 135, load: 22, streaming: ['Netflix KR', 'TVING'], note: 'K-dramas without the wait' },
  { id: 'in-mumbai', country: 'India', code: 'IN', city: 'Mumbai', flag: '🇮🇳', protocol: 'WireGuard', latencyMs: 95, load: 18, streaming: ['Netflix IN', 'Hotstar'], note: 'Cheapest plan tiers + Bollywood library' },
];
