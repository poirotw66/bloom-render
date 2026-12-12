import { expect, it } from 'vitest';
import { seal, unseal, parseSnapshot } from './snapshot';
it('authenticates backups before processing the contents', async () => {
  const secret = 'correct-test-password';
  const plain = new Blob(['photo-data']);
  const encrypted = await seal(plain, secret);
  expect(await (await unseal(encrypted, secret)).text()).toEqual(await plain.text());
  await expect(unseal(encrypted, 'wrong-password')).rejects.toThrow();
  await expect(unseal(encrypted.slice(0, -1), secret)).rejects.toThrow();
  await expect(parseSnapshot(plain)).rejects.toThrow();
  await expect(seal(plain, 'short')).rejects.toThrow();
});
