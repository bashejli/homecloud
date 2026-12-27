import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

export const PORT = Number(process.env.PORT) || 3000;
export const DATA_DIR = process.env.HOMECLOUD_DATA || path.join(os.homedir(), 'HomeCloud');
export const FILES_DIR = path.join(DATA_DIR, 'files');
export const DB_PATH = path.join(DATA_DIR, 'homecloud.db');

fs.mkdirSync(FILES_DIR, { recursive: true });