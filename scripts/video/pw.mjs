// Resolve Playwright without adding it to package.json: a local install if present, else the global one
// (npm i -g playwright). The system Chrome is used (channel "chrome"), so no browser download is needed.
import { execSync } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export async function loadPlaywright() {
  try {
    return await import('playwright');
  } catch {
    const root = execSync('npm root -g').toString().trim();
    try {
      return await import(pathToFileURL(path.join(root, 'playwright', 'index.mjs')).href);
    } catch {
      throw new Error('Playwright not found. Install it outside the project: npm i -g playwright');
    }
  }
}
