import { NextResponse } from 'next/server';
import { completeJson, validMessages } from '../../../../services/groq';

export const maxDuration = 45;

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!validMessages(body?.messages)) {
    return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 });
  }
  if (!process.env.GROQ_API_KEY) {
    return NextResponse.json({ error: 'Le service IA est mal configuré.' }, { status: 503 });
  }
  const result = await completeJson(body.messages, process.env.GROQ_API_KEY, process.env.GROQ_MODEL);
  return NextResponse.json(result.data ?? { error: result.error }, { status: result.status });
}
