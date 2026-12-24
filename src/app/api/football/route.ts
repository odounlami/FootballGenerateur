import { NextResponse } from 'next/server';

export async function GET(req: Request) {
  const date = new URL(req.url).searchParams.get('date');
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) {
    return NextResponse.json({ error: 'Date invalide.' }, { status: 400 });
  }
  if (!process.env.API_FOOTBALL_KEY) {
    return NextResponse.json({ error: 'Service football non configuré.' }, { status: 503 });
  }
  try {
    const res = await fetch(`https://v3.football.api-sports.io/fixtures?date=${date}`, {
      headers: {
        'x-rapidapi-key': process.env.API_FOOTBALL_KEY,
        'x-rapidapi-host': 'v3.football.api-sports.io',
      },
      signal: AbortSignal.timeout(10000),
    });
    const data = await res.json();
    if (!res.ok || !Array.isArray(data?.response) || Object.keys(data?.errors ?? {}).length > 0) {
      return NextResponse.json({ error: 'Les matchs réels sont temporairement indisponibles.' }, { status: 503 });
    }
    return NextResponse.json({ response: data.response });
  } catch {
    return NextResponse.json({ error: 'Les matchs réels sont temporairement indisponibles.' }, { status: 503 });
  }
}
