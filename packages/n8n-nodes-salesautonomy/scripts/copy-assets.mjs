import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

function copySvgs(sourceDir, targetDir) {
  if (!fs.existsSync(sourceDir)) return;

  for (const entry of fs.readdirSync(sourceDir, { withFileTypes: true })) {
    const srcPath = path.join(sourceDir, entry.name);
    const dstPath = path.join(targetDir, entry.name);

    if (entry.isDirectory()) {
      copySvgs(srcPath, dstPath);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.svg')) {
      fs.mkdirSync(targetDir, { recursive: true });
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

copySvgs(path.join(rootDir, 'nodes'), path.join(rootDir, 'dist', 'nodes'));
copySvgs(path.join(rootDir, 'credentials'), path.join(rootDir, 'dist', 'credentials'));
