import { DEFAULT_LIGHTNING_MESSAGES, type LightningMessages } from './lightningMessages';

/** User-facing text of <str-zap> and the <str-lightning> in it; apps override any with `messages` */
export interface ZapMessages extends LightningMessages {
  zap: string;
  loadingZaps: string;
  noZaps: string;
  /** Above the list: how many zaps, and their sum */
  zapsTotal: (count: number, sats: number) => string;
}

export const DEFAULT_ZAP_MESSAGES: ZapMessages = {
  ...DEFAULT_LIGHTNING_MESSAGES,
  zap: '⚡ Zap',
  loadingZaps: 'Loading zaps…',
  noZaps: 'No zaps yet',
  zapsTotal: (count, sats) =>
    `${sats.toLocaleString()} sats in ${count.toLocaleString()} ${count === 1 ? 'zap' : 'zaps'}`,
};
