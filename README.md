<div align="center">

🌐 **Language / Dil:** [🇹🇷 Türkçe](docs/README.tr.md) | [🇬🇧 English](README.md) | [🇩🇪 Deutsch](docs/README.de.md) | [🇪🇸 Español](docs/README.es.md) | [🇫🇷 Français](docs/README.fr.md) | [🇸🇦 العربية](docs/README.ar.md) | [🇨🇳 中文](docs/README.zh.md) | [🇯🇵 日本語](docs/README.ja.md)

# 📽️ Projector Living Wall Studio

**Turn any smart projector into a 100-inch living wall installation and multiplayer party stage — controlled instantly from phones via QR code, with zero app installs and zero cloud.**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js >= 18](https://img.shields.io/badge/Node.js-%3E%3D18-339933.svg)](package.json)

[**🌐 Live Showcase**](https://huseyinyalciinn.github.io/projector-living-wall-studio/) · [**🚀 Quick Start**](#-quick-start) · [**🎮 5 Interactive Modes**](#-5-interactive-modes) · [**🔒 Security Model**](SECURITY.md) · [**🤝 Contributing**](CONTRIBUTING.md)

</div>

<table>
  <tr>
    <td width="79%" align="center">
      <img src="screenshots/wall-1920x1080.png" alt="1920x1080 Projector Living Wall (#000000 Optical Black Framing)" />
      <br /><sub><b>100&quot; Projector Wall (1920×1080)</b> — True <code>#000000</code> framing, live weather portal &amp; corner QR</sub>
    </td>
    <td width="21%" align="center">
      <img src="screenshots/phone-390x844.png" alt="390x844 QR Phone Remote &amp; Pictionary Controller" />
      <br /><sub><b>QR Phone Remote (390×844)</b> — Zero app install</sub>
    </td>
  </tr>
</table>

![Projector Living Wall Studio Architecture](screenshots/architecture.svg)

## 🎮 5 Interactive Modes

1. **🌌 Real-Time Living Wall Portal (Hybrid Live HD Video / Skyline + Nano Banana AI)** — Pulls real-time city weather (Open-Meteo) **plus** real HD city videos and landmark skylines from the internet automatically (`$0` Wikimedia Commons HD `.webm` timelapses & 1920p skylines out-of-the-box, optional `$0` Pexels 1080p `.mp4` video loops via `PEXELS_API_KEY`, and optional BYOK **🍌 Nano Banana `gemini-nano-banana-2.1`** photorealistic AI scene generation with SHA-256 disk caching & daily FinOps limit via `GEMINI_API_KEY`), composited with 60 FPS rain droplets, lightning storms, snowfall, and 3D Ken Burns motion inside a `#000000` true-black arched portal.
2. **🪟 Fake Window Collection** — Instant atmospheric views: *Cyberpunk Tokyo Rain*, *Swiss Alps Night Train*, *International Space Station (ISS)*, *Mediterranean Sunset*, and *Aurora Cabin*.
3. **🎵 60 FPS Music Visualizer** — Four real-time shader scenes (*Warp Neon Tunnel*, *Supernova Mandala*, *Synthwave Equalizer*, *Particle Storm*), three built-in synth rhythm engines, and live microphone FFT sync.
4. **🎨 QR Collaborative Wall Drawing & Bilingual Pictionary (TR / EN)** — Anyone in the room scans the wall QR code to draw simultaneously with neon brushes on the 100-inch wall or play multiplayer **Draw & Guess (120+ English & Turkish words)** with automatic `Screen Wake Lock` and `sessionToken` score/color recovery.
5. **🔫 Phone Light Gun Arena** — Aim your phone at the wall (Gyroscope or 120 Hz Laser Touchpad) to shoot neon ducks and drones in a multiplayer arcade arena.
- **❄️ Winter Window & 60 FPS Snowfall Layer (Global Overlay)** — 3-layer `arctic-dark` parallax snowfall with subtle frosted window corners over *any* active scene or city, auto-enabled in winter (Dec–Feb via `WINTER_SNOW_DEFAULT=auto`) and 1-tap toggleable from the phone remote or wall dock.

## 🚀 Quick Start

Requires **Node.js 18+** on your PC/laptop and any smart projector (or TV/browser) on the same Wi-Fi network.

```bash
git clone https://github.com/huseyinyalciinn/projector-living-wall-studio.git
cd projector-living-wall-studio
npm install
npm start
```

- **On Windows:** You can also double-click `Projeksiyonu_Baslat.bat`.
- **On your projector / TV browser:** Open `http://<YOUR_PC_LAN_IP>:3080/`
- **On phones:** Scan the QR code displayed on the wall (or open `http://<YOUR_PC_LAN_IP>:3080/phone`).

> **Windows Firewall note:** On first launch, allow Node.js on **Private Networks** so phones on your Wi-Fi can connect.

### Optional Wireless ADB Auto-Launch

Create a local (git-ignored) `projector.local.cmd` next to `Projeksiyonu_Baslat.bat`:

```bat
set PROJECTOR_IP=192.168.1.50
```

Place Android `platform-tools` (`adb.exe`) in `tools/` if you want the batch script to open the wall URL on your Android projector automatically.

## 🧪 Verification & Smoke Test

Run the self-contained 21-scenario HTTP, WebSocket, FinOps, i18n, winter atmosphere, and security test suite (spawns and stops its own ephemeral server automatically):

```bash
npm test
```

Verifies live WebSocket handshake, room state broadcast, collaborative drawing, aim, and light-gun shooting (`OK`).

## 🌤️ Weather Data Attribution & Commercial Gate

- Live weather in Portal mode uses [Open-Meteo](https://open-meteo.com/) under **CC BY 4.0** (*Weather data by Open-Meteo.com*, non-commercial use only).
- Set `WEATHER_PROVIDER=open-meteo` (default) or `WEATHER_PROVIDER=off` to disable external weather requests completely. **Commercial distributions must set `WEATHER_PROVIDER=off`** (or replace with a commercially licensed provider).

---

👨‍💻 **Developed by Hüseyin Yalçın** · License: [MIT](LICENSE)
🌐 [yalcinailesi.org.tr](https://yalcinailesi.org.tr) · 𝕏 [@Huseyinyallcin](https://x.com/Huseyinyallcin) · 💻 [GitHub](https://github.com/huseyinyalciinn) · ✉️ [huseyinyalciinn@gmail.com](mailto:huseyinyalciinn@gmail.com)
