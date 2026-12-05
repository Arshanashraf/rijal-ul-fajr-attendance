jest.mock('expo-crypto', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const nodeCrypto = require('node:crypto');
  return {
    CryptoDigestAlgorithm: {
      SHA256: 'SHA-256',
      SHA512: 'SHA-512',
    },
    randomUUID: () => nodeCrypto.randomUUID(),
    getRandomBytes: (count: number) => new Uint8Array(nodeCrypto.randomBytes(count)),
    digestStringAsync: async (algorithm: string, data: string) => {
      const algo = algorithm === 'SHA-512' ? 'sha512' : 'sha256';
      return nodeCrypto.createHash(algo).update(data).digest('hex');
    },
  };
});
