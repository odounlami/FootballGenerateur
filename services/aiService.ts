import type { Combination, RealMatch } from "../types/betting";

export function validateCombinations(payload: unknown, matches: RealMatch[], budget: number, targetOdds: number): Combination[] {
  if (!payload || typeof payload !== 'object' || !('combinations' in payload) || !Array.isArray(payload.combinations)) return [];
  const valid: Combination[] = [];
  for (const combo of payload.combinations) {
    if (valid.length >= 3) break;
    if (!combo || !Array.isArray(combo.matches) || combo.matches.length < 3 || combo.matches.length > matches.length) continue;
    const seen = new Set<number>();
    const validated: Combination['matches'] = [];
    let total = 1;
    for (const item of combo.matches) {
      if (!item || typeof item.bet !== 'string' || !item.bet.trim()) break;
      const id = Number(item.matchId);
      if (!Number.isInteger(id) || id < 1 || id > matches.length || seen.has(id)) break;
      const odds = Math.round(Number(item.odds) * 100) / 100;
      if (!Number.isFinite(odds) || odds < 1.25 || odds > 3.5) break;
      const real = matches[id - 1];
      seen.add(id);
      total *= odds;
      validated.push({ match: `${real.homeTeam} vs ${real.awayTeam}`, bet: item.bet, odds: odds.toFixed(2), kickoff: real.time, league: real.league });
    }
    if (validated.length !== combo.matches.length || Math.abs(total - targetOdds) > 1.5) continue;
    valid.push({
      name: `Scénario ${valid.length + 1}`,
      matches: validated,
      totalOdds: total.toFixed(2),
      potentialWin: `${(total * budget).toFixed(2)} €`,
      analysis: 'Simulation de cotes hypothétiques. Aucun résultat garanti.'
    });
  }
  return valid;
}

export async function generateCombinationsWithAI(matches: RealMatch[], budget: number, targetOdds: number): Promise<Combination[]> {
  const fixtures = matches.map((m, index) => ({ id: index + 1, home: m.homeTeam, away: m.awayTeam, league: m.league }));
  const response = await fetch('/api/groq', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messages: [
        {
          role: 'system',
          content: 'Génère des scénarios fictifs, avec des cotes hypothétiques non issues de bookmakers. Réponds exclusivement en JSON. Utilise uniquement les identifiants de matchs fournis, sans doublon dans un scénario. Chaque scénario contient au minimum 3 matchs distincts. Chaque cote individuelle est un nombre entre 1.25 et 3.50. Le produit des cotes doit être le plus proche possible de la cible. Ne fournis ni estimation de probabilité ni promesse de réussite.'
        },
        {
          role: 'user',
          content: `Identifiants de matchs disponibles : ${JSON.stringify(fixtures)}\nCote cible : ${targetOdds}. Produit des cotes proche de ${targetOdds}. Pour une cible faible, utilise exactement 3 matchs. Génère jusqu'à trois scénarios distincts. Format JSON : {"combinations":[{"matches":[{"matchId":1,"bet":"Double chance","odds":1.45},{"matchId":2,"bet":"Plus de 1,5 buts","odds":1.45},{"matchId":3,"bet":"Double chance","odds":1.45}]}]}. Les identifiants de cet exemple servent uniquement à illustrer le format ; sélectionne des matchs dans la liste fournie et adapte les cotes à la cible.`
        }
      ]
    })
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || `Erreur API (${response.status})`);
  }
  const data = await response.json();
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== 'string') throw new Error('Réponse IA invalide');
  return validateCombinations(JSON.parse(content), matches, budget, targetOdds);
}
