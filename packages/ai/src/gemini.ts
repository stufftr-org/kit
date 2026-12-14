/**
 * @stufftr/ai/gemini - Google Gemini as an AI fill provider; registers itself when imported
 *
 * Called from the browser with the user's own key from Google AI Studio. The SDK
 * (`@google/genai`, a peer dependency) loads only when someone asks. The answer follows the
 * schema through `responseJsonSchema`, with high thinking. A busy model (503, 429) is retried
 * twice by the SDK, then the next of `GEMINI_MODELS` is asked. A blocked prompt or answer throws
 * with Gemini's reason.
 */

import { type AiProvider, type AiRequest, registerAiProvider } from './index';

/** Gemini models, tried in turn while one is overloaded: the newest, then a lighter one */
export const GEMINI_MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'];

/** HTTP statuses of a busy or briefly failing Gemini, worth another try or model */
const BUSY = [429, 500, 503, 504];

const statusOf = (error: unknown): number | undefined =>
  typeof (error as { status?: unknown })?.status === 'number'
    ? (error as { status: number }).status
    : undefined;

/** Gemini's error as a sentence: its JSON body's message, or what a busy status means */
export const geminiError = (error: unknown): Error => {
  const status = statusOf(error);
  if (status === 503 || status === 500 || status === 504) {
    return new Error('Gemini is overloaded right now. Try again in a minute, or use another AI.');
  }
  if (status === 429) {
    return new Error(
      "Your key's Gemini limit is reached for now (the free tier allows a few requests a minute and a day). Try again later."
    );
  }
  const text = (error as Error | undefined)?.message ?? String(error);
  try {
    const message = JSON.parse(text.slice(text.indexOf('{')))?.error?.message;
    return new Error(typeof message === 'string' ? message : text);
  } catch {
    return new Error(text);
  }
};

/** The answer's text; throws with Gemini's reason when it blocked the prompt or gave none */
export const geminiAnswer = (response: {
  text?: string;
  promptFeedback?: { blockReason?: string };
  candidates?: Array<{ finishReason?: string }>;
}): string => {
  const blocked = response.promptFeedback?.blockReason;
  if (blocked) throw new Error(`Gemini blocked this request (${blocked})`);
  const finish = response.candidates?.[0]?.finishReason;
  if (!response.text) throw new Error(`Gemini gave no answer${finish ? ` (${finish})` : ''}`);
  return response.text;
};

/** Asks Gemini for JSON valid against `request.schema` */
export async function askGemini(
  { apiKey, prompt, schema, image, onStatus }: AiRequest,
  { models = GEMINI_MODELS }: { models?: string[] } = {}
): Promise<string> {
  const { GoogleGenAI, ThinkingLevel } = await import('@google/genai');
  const client = new GoogleGenAI({
    apiKey,
    httpOptions: {
      retryOptions: { attempts: 3, initialDelay: 2, maxDelay: 8, httpStatusCodes: BUSY },
    },
  });
  const contents = [
    {
      role: 'user',
      parts: [
        ...(image ? [{ inlineData: { mimeType: image.type, data: image.data } }] : []),
        { text: prompt },
      ],
    },
  ];
  const config = {
    responseMimeType: 'application/json',
    responseJsonSchema: schema,
    // The default thinking reads posts much worse (#262)
    thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
  };
  let failure: unknown;
  for (const [i, model] of models.entries()) {
    if (i > 0) onStatus?.(`Gemini is busy, asking ${model}…`);
    try {
      return geminiAnswer(await client.models.generateContent({ model, contents, config }));
    } catch (error) {
      failure = error;
      if (!BUSY.includes(statusOf(error) ?? 0)) break;
    }
  }
  throw geminiError(failure);
}

export const geminiProvider: AiProvider = {
  id: 'gemini',
  name: 'Gemini',
  keyLabel: 'Your Gemini API key',
  keyUrl: 'https://aistudio.google.com/apikey',
  keySteps: [
    'Open Google AI Studio (the link above) and sign in with a Google account.',
    'Choose "Create API key" (AI Studio may create a Google Cloud project for it) and copy the key.',
    'Paste it here. The free tier needs no payment details.',
  ],
  note: "Google AI Studio's free tier works here; on it Google may use what you send to improve its products.",
  ask: (request) => askGemini(request),
};

registerAiProvider(geminiProvider);
