const {app, BrowserWindow, shell, Menu} = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ALLOWED_AUTH_HOSTS = new Set([
  'accounts.google.com',
  'gen-lang-client-0321356592.firebaseapp.com',
  'firebaseapp.com',
]);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.pdf': 'application/pdf',
  '.webmanifest': 'application/manifest+json',
};

let mainWindow = null;
let staticServer = null;

function isAllowedAuthPopup(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (ALLOWED_AUTH_HOSTS.has(parsed.hostname)) return true;
    return parsed.hostname.endsWith('.firebaseapp.com') || parsed.hostname.endsWith('.google.com');
  } catch {
    return false;
  }
}

function resolveDistDir() {
  const insideAsar = path.join(__dirname, 'dist');
  if (fs.existsSync(insideAsar)) return insideAsar;
  return path.join(__dirname, '..', 'dist');
}

function startLocalStaticServer(distDir) {
  return new Promise((resolve, reject) => {
    const baseDir = path.resolve(distDir);
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const relative = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const candidate = path.resolve(baseDir, relative);

      // Strict path traversal confinement inside dist/
      if (!candidate.startsWith(baseDir + path.sep) && candidate !== baseDir) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      let target = candidate;
      if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
        // SPA fallback for client routes
        target = path.join(baseDir, 'index.html');
      }

      const ext = path.extname(target).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
      });
      fs.createReadStream(target).pipe(res);
    });

    const onError = (err) => {
      if (err.code === 'EADDRINUSE') {
        server.off('error', onError);
        server.on('error', reject);
        server.listen(0, '127.0.0.1', () => {
          const addr = server.address();
          resolve({server, url: `http://localhost:${addr.port}`});
        });
      } else {
        reject(err);
      }
    };

    server.on('error', onError);
    // Prefer fixed port 4173 so Firebase Auth recognizes localhost reliably
    server.listen(4173, '127.0.0.1', () => {
      server.off('error', onError);
      const addr = server.address();
      resolve({server, url: `http://localhost:${addr.port}`});
    });
  });
}

async function createWindow() {
  Menu.setApplicationMenu(null);

  const distDir = resolveDistDir();
  const iconPath = path.join(__dirname, 'icon.ico');

  let targetUrl = process.env.REDCAD_APP_URL || '';
  if (!targetUrl) {
    const started = await startLocalStaticServer(distDir);
    staticServer = started.server;
    targetUrl = started.url;
  }

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: 'RedCAD — Editor Técnico CAD y Planos',
    backgroundColor: '#000000',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Handle Google Sign-In popup safely inside Electron and external links in system browser
  mainWindow.webContents.setWindowOpenHandler(({url}) => {
    if (isAllowedAuthPopup(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520,
          height: 660,
          backgroundColor: '#0a0d12',
          parent: mainWindow,
          modal: true,
          autoHideMenuBar: true,
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
          },
        },
      };
    }
    if (url.startsWith('https://') || url.startsWith('http://')) {
      void shell.openExternal(url);
    }
    return {action: 'deny'};
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(targetUrl) && !isAllowedAuthPopup(url)) {
      event.preventDefault();
      if (url.startsWith('https://') || url.startsWith('http://')) {
        void shell.openExternal(url);
      }
    }
  });

  await mainWindow.loadURL(targetUrl);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(createWindow);
}

app.on('window-all-closed', () => {
  if (staticServer) {
    staticServer.close();
    staticServer = null;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
