import type { RealMatch } from "../types/betting";

const TOP_LEAGUE_IDS = new Set([39, 140, 61, 78, 135, 2, 3, 848, 45, 143, 66, 81, 137]);

type Fixture = {
  fixture: { date: string; status: { short: string } };
  teams: { home: { name: string }; away: { name: string } };
  league: { id: number; name: string };
};

export function upcomingMatches(fixtures: Fixture[], now: number): RealMatch[] {
  return fixtures.filter(f => f.fixture?.status?.short === 'NS' &&
      Date.parse(f.fixture.date) > now &&
      f.teams?.home?.name && f.teams?.away?.name && f.league?.name)
    .sort((a, b) => Number(TOP_LEAGUE_IDS.has(b.league.id)) - Number(TOP_LEAGUE_IDS.has(a.league.id)) ||
      Date.parse(a.fixture.date) - Date.parse(b.fixture.date))
    .slice(0, 20)
    .map(f => ({
      homeTeam: f.teams.home.name,
      awayTeam: f.teams.away.name,
      time: new Date(f.fixture.date).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }),
      league: f.league.name
    }));
}

export async function fetchRealMatches(): Promise<RealMatch[]> {
  const now = Date.now();
  const matches: RealMatch[] = [];
  for (const offset of [0, 1]) {
    const date = new Date(now + offset * 86400000).toISOString().slice(0, 10);
    const response = await fetch(`/api/football?date=${date}`, { signal: AbortSignal.timeout(12000) });
    const data = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(data?.response) || Object.keys(data?.errors ?? {}).length > 0) {
      throw new Error('Les matchs réels sont temporairement indisponibles.');
    }
    matches.push(...upcomingMatches(data.response, now));
    if (matches.length >= 3) return matches.slice(0, 20);
  }
  throw new Error('Pas assez de matchs à venir aujourd’hui ou demain.');
}
