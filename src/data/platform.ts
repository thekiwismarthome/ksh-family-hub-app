import * as Crypto from 'expo-crypto';
import type { Platform } from '@/core/people';

/** What the people rules need from the phone. */
export const phonePlatform: Platform = {
  sha256Hex: text => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text),
  randomHex: bytes => Array.from(Crypto.getRandomBytes(bytes), b => b.toString(16).padStart(2, '0')).join(''),
  uuid: () => Crypto.randomUUID(),
  now: () => new Date(),
};
