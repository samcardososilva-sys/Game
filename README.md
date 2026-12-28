# Protocolo Cinza — Turno Crítico

Aplicativo Android nativo (Kotlin + Jetpack Compose + Room SQLite) com lobby tático, simulação 2.5D em tempo real de Porto Velho do Sul, descoberta Wi-Fi LAN UDP (`7777`), GPS com *anti-spoofing*, rádio PTT (`AudioRecord`) e CameraX `BODYCAM` sob demanda.

## Como baixar o APK pelo GitHub Actions

1. Sincronize/envie este repositório para o GitHub.
2. Abra a aba **Actions** no repositório.
3. Clique no workflow **Build Android Debug APK** (ou execute manualmente em **Run workflow**).
4. Ao finalizar, baixe o arquivo em **Artifacts → `protocolo-cinza-debug-apk`**.

## Estrutura

- `app/` — Projeto Android nativo compilável (APK debug/release).
- `godot_engine/` — Scripts GDScript (`LanHostAuthority.gd`, `VehicleSyncCodec.gd`, `WorldPoolManager.gd`, `TrafficPanicFSM.gd`), shaders mobile (`wet_asphalt_night.gdshader`, `emissive_siren_bar.gdshader`), esquema SQLite (`dossier_schema.sql`) e guia `GODOT_SETUP.md`.
