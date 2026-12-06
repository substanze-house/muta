# Muta en Tauri

## Qué se ha hecho

- Shell Tauri 2 para la webapp Muta.
- Ventana nativa de 1440×920.
- Icono propio.
- Instalador NSIS.

## Desarrollo con conectores e IA

```bash
cd C:\SubstanzeHouse\muta-v1
pnpm desktop
```

`pnpm desktop` arranca el servicio local (`pnpm start`) y abre Tauri contra
`http://127.0.0.1:4400`. En este modo funcionan:

- OAuth / iCloud.
- Modelo local Qwen2.5-7B.
- Demo de nómina.
- Resto de la webapp.

## Build de escritorio

```bash
pnpm desktop:build
```

Genera:

- `src-tauri/target/release/muta.exe`
- `src-tauri/target/release/bundle/nsis/Muta_1.0.0_x64-setup.exe`

## Límite actual

El `.exe` empaquetado sirve la UI estática. **No incluye el servicio Node**
de conectores/IA. Por eso, en la app instalada:

- La demo de nómina funciona.
- Los conectores y el modelo local muestran “no disponible” hasta que se
  empaquete el servicio como **sidecar**.

No se simula: si el servicio no está, la app lo dice.

## Siguiente paso para un instalador completo

1. Empaquetar `server/index.mjs` como sidecar (Node SEA o binario Rust).
2. Arrancarlo desde Tauri al abrir la app.
3. Servir la UI desde el sidecar o añadir un proxy local.
4. Incluir el modelo en un instalador aparte, no en el `.exe`.

El modelo Qwen2.5-7B pesa ~5,4 GB: no debe ir dentro del instalador de 3 MB.
