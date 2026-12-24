type Message = { role: 'system' | 'user'; content: string };

export function validMessages(value: unknown): value is Message[] {
  return Array.isArray(value) && value.length === 2 &&
    value.every((message, index) => message &&
      message.role === (index === 0 ? 'system' : 'user') &&
      typeof message.content === 'string' && message.content.length > 0 &&
      message.content.length <= 10000);
}

export async function completeJson(
  messages: Message[],
  apiKey: string,
  preferredModel?: string,
  fetcher: typeof fetch = fetch
) {
  const models = [...new Set([preferredModel?.trim(), 'openai/gpt-oss-120b', 'openai/gpt-oss-20b'].filter(Boolean))] as string[];
  for (const model of models) {
    try {
      const response = await fetcher('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(12000),
        body: JSON.stringify({
          model, messages, temperature: 0.3, max_completion_tokens: 4000,
          response_format: { type: 'json_object' },
          ...(model.startsWith('openai/gpt-oss-') ? { reasoning_effort: 'low' } : {})
        })
      });
      if (!response.ok) {
        const failure = await response.json().catch(() => null);
        const code = failure?.error?.code;
        if (response.status === 401) return { status: 503, error: 'Le service IA est mal configuré.' };
        if (response.status === 429 || response.status >= 500 ||
            response.status === 404 || response.status === 403 ||
            code === 'model_not_found' || code === 'model_decommissioned' ||
            code === 'model_permission_denied' || code === 'json_validate_failed') continue;
        return { status: 502, error: 'La génération IA a échoué. Réessaie dans un instant.' };
      }
      const data = await response.json();
      const content = data?.choices?.[0]?.message?.content;
      if (typeof content !== 'string') continue;
      const parsed = JSON.parse(content);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) continue;
      return { status: 200, data: { choices: [{ message: { content: JSON.stringify(parsed) } }] } };
    } catch {
      // A timeout, malformed response, or network failure can be recovered by another model.
      continue;
    }
  }
  return { status: 503, error: 'Le service IA est temporairement indisponible. Réessaie plus tard.' };
}
