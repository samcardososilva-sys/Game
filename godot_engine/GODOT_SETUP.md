# Guia de Produção Godot 4 — Protocolo Cinza (Turno Crítico)

## 1. Renderer & Fallback Automático
- `rendering/renderer/rendering_method = "mobile"` (Vulkan Mobile)
- `rendering/renderer/rendering_method.mobile = "mobile"`
- Fallback automático para `gl_compatibility` (GLES3) em GPUs sem Vulkan 1.1.
- `rendering/scaling_3d/scale = 1.0` (governador térmico reduz `0.85 -> 0.75` se FPS < 45 por 5s).

## 2. Compressão de Texturas (Obrigatório VRAM Baixa)
- **Albedo / UI:** Importar como `VRAM Compressed` -> `ASTC 4x4` ou `6x6`, fallback `ETC2`.
- **ORM (Occlusion=R, Roughness=G, Metallic=B):** `sRGB = Disabled` (Linear), `ASTC 6x6`.
- **Lightmaps & Céus:** `ASTC 8x8`.
- **Trim Sheets:** 2–3 atlases de `2048x2048` para prédios, viadutos e túneis; props urbanos em `1024x1024`.

## 3. Orçamento de Polígonos & LODs
- Veículos dos jogadores: `LOD0` 8k–12k tris | `LOD1` 4k | `LOD2` 1.5k (auto-mesh LOD habilitado).
- Tráfego civil: `1.5k–2.5k` tris, `sleeping = true` acima de `120m`.
- Personagens: `3k–5k` tris (máx. 28–32 ossos).
- Meta total: `< 120–150 draw calls/frame` via `MultiMeshInstance3D` e `OccluderInstance3D`.

## 4. Iluminação & Lightmap Baking
- Apenas **1 DirectionalLight3D** com sombras em cascata curtas (`2 cascades`, `max_distance = 40m`).
- `LightmapGI` com `bounces = 1`, `light_probes` estáticas para ruas principais.
- `ReflectionProbe` box-projected estática nas avenidas molhadas (sem SSR).

## 5. Exportação Android (`arm64-v8a`, `API 26+`)
- `gradle_build/use_gradle_build = true`
- `architectures/arm64-v8a = true` (desativar `armeabi-v7a` para reduzir APK).
- `screen/orientation = Sensor Landscape` (`16:9` / `20:9`).
- Permissões progressivas: `ACCESS_FINE_LOCATION` (Geo-Ops), `RECORD_AUDIO` (PTT), `CAMERA` (Bodycam sob demanda).
