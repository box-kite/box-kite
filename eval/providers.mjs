/**
 * The two model APIs, over `fetch` so the harness installs no SDK. Each `converse` runs one task to the end:
 * the model may call tools (the skill's references, or the MCP server's six) for up to `MAX_TURNS` rounds, and
 * the last text it writes is the answer. Sampling is each API's default, so pass@1 is what a user gets. The
 * run's token budget is checked before every request and charged after every response.
 */

export const MAX_TURNS = 8;
const MAX_OUTPUT_TOKENS = 8000;

/** @typedef {{ name: string, description: string, inputSchema: object }} Tool */
/** @typedef {{ check: () => void, charge: (tokens: number) => void }} Budget */
/** @typedef {{ system: string, prompt: string, tools: Tool[], callTool: (name: string, input: object) => Promise<string>, budget?: Budget }} Conversation */
/** @typedef {{ text: string, toolCalls: number, inputTokens: number, outputTokens: number }} Answer */

export const PROVIDERS = {
  anthropic: { key: 'ANTHROPIC_API_KEY', converse: converseAnthropic },
  openai: { key: 'OPENAI_API_KEY', converse: converseOpenAI },
};

/** A rate limit or an overloaded server is retried with backoff; anything else is the run's answer. */
async function post(url, headers, body) {
  for (let attempt = 0; ; attempt += 1) {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
    if (response.ok) return response.json();

    const retriable = response.status === 429 || response.status >= 500;
    if (!retriable || attempt >= 5) {
      // The body names the problem (a bad model id, a spent budget); it never carries the key.
      throw new Error(`${url} answered ${response.status}: ${(await response.text()).slice(0, 300)}`);
    }
    const after = Number(response.headers.get('retry-after'));
    await new Promise((settle) => setTimeout(settle, (Number.isFinite(after) && after > 0 ? after : 2 ** attempt * 2) * 1000));
  }
}

/** @param {string} model @param {Conversation} conversation @returns {Promise<Answer>} */
async function converseAnthropic(model, { system, prompt, tools, callTool, budget }) {
  const messages = [{ role: 'user', content: prompt }];
  const answer = { text: '', toolCalls: 0, inputTokens: 0, outputTokens: 0 };

  for (let turn = 0; turn < MAX_TURNS; turn += 1) {
    budget?.check();
    const response = await post(
      'https://api.anthropic.com/v1/messages',
      { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      {
        model,
        max_tokens: MAX_OUTPUT_TOKENS,
        system,
        messages,
        ...(tools.length
          ? { tools: tools.map((tool) => ({ name: tool.name, description: tool.description, input_schema: tool.inputSchema })) }
          : {}),
      },
    );
    answer.inputTokens += response.usage?.input_tokens ?? 0;
    answer.outputTokens += response.usage?.output_tokens ?? 0;
    budget?.charge((response.usage?.input_tokens ?? 0) + (response.usage?.output_tokens ?? 0));
    answer.text = response.content
      .filter((block) => block.type === 'text')
      .map((block) => block.text)
      .join('\n');

    const calls = response.content.filter((block) => block.type === 'tool_use');
    if (response.stop_reason !== 'tool_use' || !calls.length) return answer;

    messages.push({ role: 'assistant', content: response.content });
    const results = [];
    for (const call of calls) {
      answer.toolCalls += 1;
      results.push({ type: 'tool_result', tool_use_id: call.id, content: await callTool(call.name, call.input ?? {}) });
    }
    messages.push({ role: 'user', content: results });
  }

  return answer;
}

/** @param {string} model @param {Conversation} conversation @returns {Promise<Answer>} */
async function converseOpenAI(model, { system, prompt, tools, callTool, budget }) {
  const messages = [
    { role: 'system', content: system },
    { role: 'user', content: prompt },
  ];
  const answer = { text: '', toolCalls: 0, inputTokens: 0, outputTokens: 0 };

  for (let turn = 0; turn < MAX_TURNS; turn += 1) {
    budget?.check();
    const response = await post(
      'https://api.openai.com/v1/chat/completions',
      { authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      {
        model,
        max_completion_tokens: MAX_OUTPUT_TOKENS,
        messages,
        ...(tools.length
          ? {
              tools: tools.map((tool) => ({
                type: 'function',
                function: { name: tool.name, description: tool.description, parameters: tool.inputSchema },
              })),
            }
          : {}),
      },
    );
    answer.inputTokens += response.usage?.prompt_tokens ?? 0;
    answer.outputTokens += response.usage?.completion_tokens ?? 0;
    budget?.charge((response.usage?.prompt_tokens ?? 0) + (response.usage?.completion_tokens ?? 0));

    const message = response.choices?.[0]?.message ?? {};
    answer.text = message.content ?? '';
    const calls = message.tool_calls ?? [];
    if (!calls.length) return answer;

    messages.push(message);
    for (const call of calls) {
      answer.toolCalls += 1;
      let input = {};
      try {
        input = JSON.parse(call.function.arguments || '{}');
      } catch {
        // A malformed call is answered as one, the way a client would.
      }
      messages.push({ role: 'tool', tool_call_id: call.id, content: await callTool(call.function.name, input) });
    }
  }

  return answer;
}
