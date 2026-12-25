// 把 tools/card.html 印成 docs/card.pdf。用法: node tools/card.mjs [輸出檔]
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { fileURLToPath, pathToFileURL } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), out = path.resolve(process.argv[2] || path.join(here, '../docs/card.pdf'));
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync), prof = fs.mkdtempSync(path.join(os.tmpdir(), 'bodensee-card-'));
execFileSync(exe, ['--headless=new', `--user-data-dir=${prof}`, '--no-first-run', '--no-pdf-header-footer', `--print-to-pdf=${out}`, pathToFileURL(path.join(here, 'card.html')).href], { stdio: 'ignore', timeout: 60000 });
console.log(out, Math.round(fs.statSync(out).size / 1024), 'KB');
