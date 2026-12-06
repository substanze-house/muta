# Muta en Tauri

## Estado

La app de escritorio incluye su propio **sidecar**:

- `muta-server.exe` (Node runtime + servidor bundleado).
- `runtime/server.cjs`.
- `runtime/dist` (UI).
- El sidecar arranca al abrir Muta y se detiene al cerrar.
- No hace falta tener Node instalado.

## Desarrollo

```bash
pnpm desktop
```

Arranca el servidor de desarrollo y abre Tauri en `http://127.0.0.1:4400`.
En este modo el sidecar no se lanza; se usa el servidor local.

## Build

```bash
pnpm desktop:build
```

Genera:

- `src-tauri/target/release/muta.exe`
- `src-tauri/target/release/bundle/nsis/Muta_1.0.0_x64-setup.exe` (~29,5 MB)

El build:

1. Compila la webapp.
2. Bundlea `server/index.mjs` con esbuild.
3. Copia `node.exe` como externalBin.
4. Copia `server.cjs` y `dist` como recursos.
5. Compila Tauri y NSIS.

## Qué funciona en la app instalada

- Muta completa.
- Demo de nómina.
- Servicio de conectores (OAuth / iCloud).
- Endpoint de redacción local.

## Requisitos

- **WebView2** (incluido en Windows 10/11 modernos).
- **Ollama** con `qwen2.5:7b-instruct-q5_K_M` para la redacción local.
  El modelo pesa ~5,4 GB y **no** va dentro del instalador.
- Para OAuth: `.env` con Client ID/Secret en la carpeta de la app o variables
  de entorno del proceso. Sin credenciales, los botones quedan desactivados.

## Verificado

- `muta.exe` empaquetado abre.
- El sidecar arranca en `127.0.0.1:4400`.
- `/api/health` responde `{"ok":true}`.
- Sin servidor de desarrollo previo.
