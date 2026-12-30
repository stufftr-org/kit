/**
 * @stufftr/ai/claude - Claude as an AI fill provider; registers itself when imported
 *
 * Called from the browser with the user's own Anthropic key (`dangerouslyAllowBrowser`: the key
 * is theirs and stays in their browser). The SDK (`@anthropic-ai/sdk`, a peer dependency) loads
 * only when someone asks. On a safety decline the API retries on Anthropic's recommended fallback
 * model (`fallbacks: "default"`); a refusal of the whole chain throws.
 */

import { type AiProvider, type AiRequest, registerAiProvider } from './index';

/** Asks Claude for JSON valid against `request.schema` */
export async function askClaude(
  { apiKey, prompt, schema, image }: AiRequest,
  { model = 'claude-opus-5-5' }: { model?: string } = {}
): Promise<string> {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  const response = await client.beta.messages.create({
    model,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    // A short extraction: low effort is enough
    output_config: {
      effort: 'low',
      format: { type: 'json_schema', schema: schema as Record<string, unknown> },
    },
    messages: [
      {
        role: 'user',
        content: [
          ...(image
            ? [
                {
                  type: 'image' as const,
                  source: { type: 'base64' as const, media_type: image.type, data: image.data },
                },
              ]
            : []),
          { type: 'text', text: prompt },
        ],
      },
    ],
  });
  if (response.stop_reason === 'refusal') {
    const details = response.stop_details;
    const why = details?.type === 'refusal' ? details.explanation : undefined;
    throw new Error(why ?? 'Claude declined this request');
  }
  return response.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('');
}

export const claudeProvider: AiProvider = {
  id: 'claude',
  name: 'Claude',
  keyLabel: 'Your Anthropic API key',
  keyUrl: 'https://console.anthropic.com/settings/keys',
  keySteps: [
    'Open the Anthropic Console (the link above) and sign up or sign in. It is separate from a Claude.ai subscription.',
    'Under Billing, add credit: the API is paid per use.',
    'Under API keys, choose "Create key", name it (e.g. "stufftr") and copy it: it is shown only once.',
    'Paste it here.',
  ],
  ask: (request) => askClaude(request),
};

registerAiProvider(claudeProvider);
