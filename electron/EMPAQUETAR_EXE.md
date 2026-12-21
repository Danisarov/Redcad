# Empaquetar Alimar RedCAD como `.exe` (Windows) con Electron

Esta carpeta contiene toda la configuración lista para generar tanto el **instalador de Windows (`Setup .exe`)** como la **versión portable (`.exe` sin instalar)** usando el logo oficial de **Alimar S.A.** (`electron/icon.ico`).

## Requisitos en tu PC con Windows
- **Node.js 20 o superior** (https://nodejs.org)
- Conexión a internet solo durante la primera compilación para descargar Electron.

## Pasos rápidos (un clic)
1. Descarga el proyecto o clónalo desde GitHub en una carpeta de tu PC con Windows.
2. Haz doble clic en **`electron/build-exe.bat`**.
3. Al finalizar, encontrarás ambos ejecutables en la carpeta **`release/`**:
   - `Alimar-RedCAD-1.0.0-x64.exe` (instalador con acceso directo en escritorio y menú Inicio)
   - `Alimar-RedCAD-Portable-1.0.0.exe` (ejecutable directo sin instalar)

## Pasos manuales (terminal PowerShell / CMD)
```bash
# En la raíz del proyecto
npm install
npm run build

# Dentro de la carpeta electron
cd electron
npm install
npm run dist:win
```

## Probar en modo escritorio antes de empaquetar
```bash
cd electron
npm start
```

## Notas sobre acceso Google (@alimarthno.cl) y modo sin conexión
- El ejecutable incluye la aplicación compilada (`dist/`) y la sirve localmente en `http://localhost:4173` (con caché offline de Firestore y PWA).
- `localhost` ya suele estar autorizado en **Firebase Authentication → Authorized domains**. Si deseas abrir siempre la versión web publicada dentro de la ventana de escritorio, puedes definir la variable de entorno `ALIMAR_APP_URL=https://tu-url-publicada`.
