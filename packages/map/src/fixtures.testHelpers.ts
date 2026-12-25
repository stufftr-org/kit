import type { SignedEvent } from '@stufftr/signer';

export const jsonAnswer = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), { status });

export const review = (id: string, tags: string[][], content = 'Great beer'): SignedEvent => ({
  id,
  pubkey: 'f'.repeat(64),
  kind: 1,
  created_at: 1,
  content,
  sig: '',
  tags: tags as SignedEvent['tags'],
});

export const flush = (ms = 0): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
