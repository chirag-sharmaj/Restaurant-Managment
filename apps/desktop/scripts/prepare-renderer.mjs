import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webDist = path.resolve(__dirname, '../../web/dist');
const targetDir = path.resolve(__dirname, '../renderer');

if (!fs.existsSync(webDist)) {
  console.error('apps/web/dist not found. Run "npm run build:web" first.');
  process.exit(1);
}

fs.rmSync(targetDir, { recursive: true, force: true });
fs.cpSync(webDist, targetDir, { recursive: true });
console.log('Copied apps/web/dist -> apps/desktop/renderer');
