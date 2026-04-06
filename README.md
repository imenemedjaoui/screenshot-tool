# screenshot-tool

Outil de capture d'écran automatique pour projets web.  
Fonctionne avec **n'importe quel projet** (HTML/CSS, React, Next.js, Vue, Svelte, etc.) du moment qu'il tourne sur un serveur local ou est accessible via URL.

Utilise [Playwright](https://playwright.dev/) en headless pour ouvrir un vrai navigateur Chromium, naviguer sur les pages et les capturer en PNG haute résolution.

## Installation

```bash
cd screenshot-tool
npm install
npm run install-browser
```

La commande `install-browser` télécharge Chromium (~110 Mo, une seule fois).

## Utilisation rapide

### 1. Lancer ton projet

```bash
# Dans le dossier de ton projet :
npm run dev        # ou python -m http.server, ou live-server, etc.
```

### 2. Capturer

```bash
# Depuis le dossier screenshot-tool :
node screenshot.mjs -u http://localhost:3000
```

Les captures sont sauvegardées dans `./screenshots/` par défaut.

## Options CLI

```
node screenshot.mjs [options] [/path1 /path2 ...]
```

| Option | Description | Défaut |
|---|---|---|
| `-u`, `--url <url>` | URL de base du site | `http://localhost:3000` |
| `-o`, `--out <dir>` | Dossier de sortie | `./screenshots` |
| `-w`, `--width <px>` | Largeur du viewport | `1440` |
| `--height <px>` | Hauteur du viewport | `900` |
| `--scale <n>` | Factor de résolution (1 = 72dpi, 2 = retina) | `2` |
| `--wait <ms>` | Délai d'attente par page (ms) | `2000` |
| `--no-full-page` | Capturer uniquement le viewport visible | `false` |
| `--dark` | Capturer aussi en thème sombre | `false` |
| `-c`, `--config <file>` | Fichier de configuration JSON | `screenshots.config.json` |
| `-h`, `--help` | Afficher l'aide | |

Les arguments qui commencent par `/` sont interprétés comme des pages à capturer.

## Exemples

### Capturer la page d'accueil

```bash
node screenshot.mjs -u http://localhost:5173
```

### Capturer plusieurs pages

```bash
node screenshot.mjs -u http://localhost:3000 / /about /pricing /contact
```

Génère : `home.png`, `about.png`, `pricing.png`, `contact.png`

### Avec thème sombre

```bash
node screenshot.mjs -u http://localhost:3000 --dark / /dashboard
```

Génère : `home-light.png`, `home-dark.png`, `dashboard-light.png`, `dashboard-dark.png`

### Viewport mobile

```bash
node screenshot.mjs -u http://localhost:3000 -w 390 --height 844 --no-full-page
```

### Avec un fichier HTML statique (sans framework)

```bash
# Lancer un serveur simple :
npx serve ./mon-site -p 5000

# Capturer :
node screenshot.mjs -u http://localhost:5000 / /page2.html
```

## Configuration avancée (JSON)

Pour plus de contrôle, crée un fichier `screenshots.config.json` (voir `screenshots.config.example.json`) :

```json
{
  "baseUrl": "http://localhost:3000",
  "outDir": "./screenshots",
  "viewport": { "width": 1440, "height": 900 },
  "scale": 2,
  "fullPage": true,
  "waitMs": 2000,
  "themes": ["light", "dark"],
  "pages": [
    { "name": "home", "path": "/" },
    { "name": "dashboard", "path": "/dashboard", "wait": 3000 }
  ]
}
```

Puis :

```bash
node screenshot.mjs
# ou
node screenshot.mjs --config mon-fichier.json
```

### Référence complète du fichier de config

| Champ | Type | Description |
|---|---|---|
| `baseUrl` | `string` | URL de base |
| `outDir` | `string` | Dossier de sortie |
| `viewport` | `{ width, height }` | Taille du viewport |
| `scale` | `number` | Device scale factor (2 = retina) |
| `fullPage` | `boolean` | Capturer toute la page scrollable |
| `waitMs` | `number` | Délai d'attente global par page (ms) |
| `themes` | `string[]` | `["light"]`, `["dark"]`, ou `["light", "dark"]` |
| `themeToggle` | `object` | Comment activer le thème sombre (voir ci-dessous) |
| `beforeAll` | `object` | Action à exécuter avant les captures (voir ci-dessous) |
| `pages` | `array` | Liste des pages à capturer |
| `mobile` | `object` | Configuration mobile (voir ci-dessous) |

### Pages

Chaque page accepte :

```json
{
  "name": "nom-du-fichier",
  "path": "/route",
  "wait": 3000,
  "fullPage": false,
  "click": "button.open-modal",
  "waitAfter": 1000,
  "scrollTo": "#section-prix",
  "eval": "document.querySelector('.banner').remove()"
}
```

| Champ | Description |
|---|---|
| `name` | Nom du fichier PNG (sans extension) |
| `path` | Route relative à `baseUrl` |
| `wait` | Override du `waitMs` pour cette page |
| `fullPage` | Override du `fullPage` global |
| `click` | Sélecteur CSS d'un élément à cliquer avant la capture |
| `waitAfter` | Délai après le clic (ms) |
| `scrollTo` | Sélecteur CSS d'un élément vers lequel scroller |
| `eval` | Code JavaScript à exécuter dans la page avant la capture |

### beforeAll

Action exécutée une seule fois au début (utile pour charger des données démo, accepter des cookies, se connecter, etc.) :

```json
{
  "beforeAll": {
    "path": "/",
    "click": "button:has-text('Charger la démo')",
    "waitAfter": 3000,
    "eval": "localStorage.setItem('cookie-consent', 'true')"
  }
}
```

### themeToggle

Comment basculer en thème sombre. Deux méthodes possibles (combinables) :

```json
{
  "themeToggle": {
    "localStorage": { "key": "theme", "value": "dark" },
    "click": "button[aria-label='Toggle theme']"
  }
}
```

### mobile

Capture des pages en viewport mobile :

```json
{
  "mobile": {
    "viewport": { "width": 390, "height": 844 },
    "pages": [
      { "name": "mobile-home", "path": "/", "fullPage": false },
      { "name": "mobile-about", "path": "/about" }
    ]
  }
}
```

## Priorité des options

Les options sont appliquées dans cet ordre (le dernier gagne) :

1. Valeurs par défaut
2. Fichier `screenshots.config.json`
3. Arguments CLI

Exemple : si le fichier JSON dit `"waitMs": 5000` mais que tu passes `--wait 1000`, c'est 1000ms qui sera utilisé.

## Prérequis

- Node.js >= 18
- Le navigateur Chromium Playwright (`npm run install-browser`)
- Un serveur web qui tourne sur l'URL cible

## Auteure

**Imène MEDJAOUI**

## Licence

MIT
