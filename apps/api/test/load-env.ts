import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const loadTestEnv = () => {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('TEST_DATABASE_URL is not set (see apps/api/.env.example)');
  process.env.DATABASE_URL = url;
  process.env.NODE_ENV = 'test';
  process.env.STORAGE_DRIVER = 'local';
  process.env.STORAGE_LOCAL_DIR = path.join(os.tmpdir(), 'labelflow-test-storage');
};
