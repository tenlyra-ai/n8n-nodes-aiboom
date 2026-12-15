import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const srcIcon = resolve(root, 'nodes/Aiboom/aiboom.svg');
const destIcon = resolve(root, 'dist/nodes/Aiboom/aiboom.svg');

mkdirSync(dirname(destIcon), { recursive: true });
copyFileSync(srcIcon, destIcon);
