import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readJsonFile, writeJsonFile } from '../../lib/utils/fileUtils';

describe('writeJsonFile', () => {
  it('cria o arquivo na primeira gravação, inclusive a pasta', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lascmmg-file-'));
    const file = path.join(dir, 'novo', 'config.json');
    try {
      await writeJsonFile(file, { threshold: 7 });
      expect(await readJsonFile(file, null)).toEqual({ threshold: 7 });
      await writeJsonFile(file, { threshold: 8 });
      expect(await readJsonFile(file, null)).toEqual({ threshold: 8 });
      expect(fs.existsSync(`${file}.lock`)).toBe(false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
