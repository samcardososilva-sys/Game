# Protocolo Cinza: Porto Velho (Three.js + React + Capacitor)

Projeto 3D completo em **Three.js + React + TypeScript**, configurado para empacotamento em **APK Android via Capacitor** no **GitHub Actions** (sem precisar instalar nada no computador).

## O que está incluído
- **100% 3D real em modo paisagem (`landscape`)** com aviso para girar o celular se aberto em retrato.
- **Personagens 3D articulados hierarquicamente** (`Bombeiro`, `Policial`, `Corredor`) com animações procedurais (`IDLE`, `WALK`, `RUN`, `ENTER_VEHICLE`, `EXIT_VEHICLE`, `ACTION`) e suporte automático a modelos `.glb` em `public/models/{bombeiro,policial,corredor}.glb`.
- **Cidade Porto Velho do Sul** gerada com texturas procedurais `CanvasTexture` (asfalto molhado com faixas, cruzamentos com faixa de pedestre, fachadas com janelas e AO, galpões, contêineres portuários, guindaste, viaduto e letreiros neon).
- **Veículos detalhados com física Simcade** (`Caminhão de Bombeiros`, `Viatura SUV`, `Coupé do Sindicato` + tráfego civil IA), giroflex com reflexo no asfalto molhado, colisão `THREE.Box3` e sistema de partículas com Object Pooling.
- **Alternância Dia / Noite**, qualidade gráfica (`BAIXO` / `MEDIO` / `ALTO`), câmera em 3ª pessoa estilo GTA com arraste lateral, FOV dinâmico e screen shake.
- **Rede LAN & Sensores**: WebRTC DataChannel + BroadcastChannel + Bots IA autônomos, PTT de microfone sob demanda, Bodycam PIP (`320x240 @ 15fps` desligada por padrão) e GPS opcional.

## Build local (opcional)
```bash
npm install
npm run build
npx cap add android
npx cap sync android
```

## Build automático do APK via GitHub Actions
O workflow `/.github/workflows/build-capacitor-apk.yml` gera automaticamente o arquivo **`ProtocoloCinza-ThreeJS.apk`** e publica na aba **Releases** do repositório.
