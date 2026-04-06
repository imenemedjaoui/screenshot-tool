#!/usr/bin/env node

/**
 * screenshot.mjs — Capture automatique de pages web en PNG via Playwright.
 *
 * Usage :
 *   node screenshot.mjs [options]
 *
 * Fonctionne avec n'importe quel projet web (HTML/CSS, React, Next.js, Vue, etc.)
 * du moment qu'il tourne sur un serveur local ou est accessible via URL.
 */

import { chromium } from 'playwright';
import { existsSync, mkdirSync, readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

// ─── Default config ───

const DEFAULT_CONFIG = {
  baseUrl: 'http://localhost:3000',
  outDir: './screenshots',
  viewport: { width: 1440, height: 900 },
  scale: 2,
  fullPage: true,
  waitMs: 2000,
  themes: ['light'],
  themeToggle: null,
  beforeAll: null,
  pages: [
    { name: 'home', path: '/' },
  ],
  mobile: null,
};

// ─── Parse CLI args ───

function parseArgs() {
  const args = process.argv.slice(2);
  const parsed = {};

  for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
      case '--url': case '-u':
        parsed.baseUrl = args[++i]; break;
      case '--out': case '-o':
        parsed.outDir = args[++i]; break;
      case '--width': case '-w':
        parsed.viewportWidth = parseInt(args[++i]); break;
      case '--height':
        parsed.viewportHeight = parseInt(args[++i]); break;
      case '--scale':
        parsed.scale = parseInt(args[++i]); break;
      case '--wait':
        parsed.waitMs = parseInt(args[++i]); break;
      case '--no-full-page':
        parsed.fullPage = false; break;
      case '--dark':
        parsed.includeDark = true; break;
      case '--config': case '-c':
        parsed.configPath = args[++i]; break;
      case '--help': case '-h':
        printHelp(); process.exit(0);
      default:
        // Treat as page paths: /about /contact ...
        if (args[i].startsWith('/')) {
          parsed.extraPages = parsed.extraPages || [];
          parsed.extraPages.push(args[i]);
        }
    }
  }
  return parsed;
}

function printHelp() {
  console.log(`
  screenshot.mjs — Capture automatique de pages web en PNG

  Usage :
    node screenshot.mjs [options] [/path1 /path2 ...]

  Options :
    -u, --url <url>        URL de base (defaut: http://localhost:3000)
    -o, --out <dir>        Dossier de sortie (defaut: ./screenshots)
    -w, --width <px>       Largeur du viewport (defaut: 1440)
        --height <px>      Hauteur du viewport (defaut: 900)
        --scale <n>        Device scale factor / retina (defaut: 2)
        --wait <ms>        Delai d'attente par page en ms (defaut: 2000)
        --no-full-page     Ne pas capturer la page entiere (viewport only)
        --dark             Capturer aussi en theme sombre (colorScheme: dark)
    -c, --config <file>    Fichier de configuration JSON
    -h, --help             Afficher cette aide

  Exemples :
    node screenshot.mjs
    node screenshot.mjs -u http://localhost:5173 /about /contact
    node screenshot.mjs --config screenshots.config.json
    node screenshot.mjs -u http://localhost:8080 --dark --wait 3000
  `);
}

// ─── Load config ───

function loadConfig(cliArgs) {
  let fileConfig = {};

  // Try config file
  const configPath = cliArgs.configPath || 'screenshots.config.json';
  const absPath = resolve(process.cwd(), configPath);
  if (existsSync(absPath)) {
    try {
      fileConfig = JSON.parse(readFileSync(absPath, 'utf-8'));
      console.log(`Config chargee depuis ${configPath}\n`);
    } catch (e) {
      console.error(`Erreur de parsing ${configPath}:`, e.message);
      process.exit(1);
    }
  } else if (cliArgs.configPath) {
    console.error(`Fichier introuvable: ${cliArgs.configPath}`);
    process.exit(1);
  }

  // Merge: defaults < file config < CLI args
  const config = { ...DEFAULT_CONFIG, ...fileConfig };

  if (cliArgs.baseUrl) config.baseUrl = cliArgs.baseUrl;
  if (cliArgs.outDir) config.outDir = cliArgs.outDir;
  if (cliArgs.viewportWidth) config.viewport.width = cliArgs.viewportWidth;
  if (cliArgs.viewportHeight) config.viewport.height = cliArgs.viewportHeight;
  if (cliArgs.scale) config.scale = cliArgs.scale;
  if (cliArgs.waitMs) config.waitMs = cliArgs.waitMs;
  if (cliArgs.fullPage === false) config.fullPage = false;

  if (cliArgs.includeDark && !config.themes.includes('dark')) {
    config.themes.push('dark');
  }

  // Add CLI page paths
  if (cliArgs.extraPages) {
    for (const p of cliArgs.extraPages) {
      const name = p === '/' ? 'home' : p.replace(/^\//, '').replace(/\//g, '-');
      if (!config.pages.find(pg => pg.path === p)) {
        config.pages.push({ name, path: p });
      }
    }
  }

  return config;
}

// ─── Screenshot engine ───

async function run(config) {
  const outDir = resolve(process.cwd(), config.outDir);
  if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });

  const browser = await chromium.launch();
  let total = 0;

  for (const theme of config.themes) {
    const suffix = config.themes.length > 1 ? `-${theme}` : '';

    const context = await browser.newContext({
      viewport: config.viewport,
      deviceScaleFactor: config.scale,
      colorScheme: theme,
    });

    const page = await context.newPage();

    // Execute beforeAll action (e.g. click a demo button, login, etc.)
    if (config.beforeAll) {
      await page.goto(config.baseUrl + (config.beforeAll.path || '/'));
      await page.waitForTimeout(config.waitMs);

      if (config.beforeAll.click) {
        const btn = page.locator(config.beforeAll.click);
        if (await btn.isVisible({ timeout: 3000 }).catch(() => false)) {
          await btn.click();
          await page.waitForTimeout(config.beforeAll.waitAfter || config.waitMs);
          console.log(`  -> beforeAll: clicked "${config.beforeAll.click}"`);
        }
      }

      if (config.beforeAll.eval) {
        await page.evaluate(config.beforeAll.eval);
        await page.waitForTimeout(1000);
      }
    }

    // Toggle theme if needed (for apps with their own theme system)
    if (theme === 'dark' && config.themeToggle) {
      await page.goto(config.baseUrl + '/');
      await page.waitForTimeout(1000);

      if (config.themeToggle.localStorage) {
        const { key, value } = config.themeToggle.localStorage;
        await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, value]);
      }

      if (config.themeToggle.click) {
        const btn = page.locator(config.themeToggle.click);
        if (await btn.isVisible({ timeout: 2000 }).catch(() => false)) {
          await btn.click();
          await page.waitForTimeout(500);
        }
      }
    }

    // Capture each page
    for (const pg of config.pages) {
      const url = config.baseUrl + pg.path;
      await page.goto(url);
      await page.waitForTimeout(pg.wait || config.waitMs);

      // Execute per-page actions
      if (pg.click) {
        const el = page.locator(pg.click);
        if (await el.isVisible({ timeout: 2000 }).catch(() => false)) {
          await el.click();
          await page.waitForTimeout(pg.waitAfter || 1000);
        }
      }

      if (pg.eval) {
        await page.evaluate(pg.eval);
        await page.waitForTimeout(500);
      }

      if (pg.scrollTo) {
        await page.evaluate((sel) => document.querySelector(sel)?.scrollIntoView(), pg.scrollTo);
        await page.waitForTimeout(500);
      }

      const fullPage = pg.fullPage !== undefined ? pg.fullPage : config.fullPage;
      const filePath = `${outDir}/${pg.name}${suffix}.png`;
      await page.screenshot({ path: filePath, fullPage });
      total++;

      console.log(`  ${theme === 'dark' ? '\u{1F31C}' : '\u{2600}\uFE0F'}  ${pg.name}${suffix}.png`);
    }

    // Mobile capture
    if (config.mobile) {
      const mobileCtx = await browser.newContext({
        viewport: config.mobile.viewport || { width: 390, height: 844 },
        deviceScaleFactor: config.scale,
        colorScheme: theme,
        isMobile: true,
        storageState: await context.storageState(),
      });
      const mobilePage = await mobileCtx.newPage();

      for (const pg of (config.mobile.pages || [{ name: 'mobile', path: '/' }])) {
        await mobilePage.goto(config.baseUrl + pg.path);
        await mobilePage.waitForTimeout(pg.wait || config.waitMs);

        const filePath = `${outDir}/${pg.name}${suffix}.png`;
        const fullPage = pg.fullPage !== undefined ? pg.fullPage : false;
        await mobilePage.screenshot({ path: filePath, fullPage });
        total++;

        console.log(`  ${theme === 'dark' ? '\u{1F31C}' : '\u{1F4F1}'}  ${pg.name}${suffix}.png`);
      }

      await mobileCtx.close();
    }

    await context.close();
  }

  await browser.close();
  console.log(`\nTermine ! ${total} captures dans ${config.outDir}/`);
}

// ─── Main ───

const cliArgs = parseArgs();
const config = loadConfig(cliArgs);

console.log(`screenshot.mjs`);
console.log(`  URL:      ${config.baseUrl}`);
console.log(`  Sortie:   ${config.outDir}`);
console.log(`  Viewport: ${config.viewport.width}x${config.viewport.height} @${config.scale}x`);
console.log(`  Pages:    ${config.pages.map(p => p.path).join(', ')}`);
console.log(`  Themes:   ${config.themes.join(', ')}`);
console.log('');

run(config).catch(err => {
  console.error('Erreur:', err.message);
  process.exit(1);
});
