# Contributing to Projector Living Wall Studio

Contributions, new wall scenes, shader presets, Pictionary word packs in more languages, and bug reports are warmly welcome!

## Quick Development Setup

```bash
git clone https://github.com/huseyinyalciinn/projector-living-wall-studio.git
cd projector-living-wall-studio
npm install
npm start
```

Open:
- Wall view: `http://localhost:3080/`
- Phone controller: `http://localhost:3080/phone`

## Running the WebSocket Smoke Test

In a second terminal while the server is running:

```bash
npm test
```

## Guidelines

- Keep external dependencies minimal (`ws` and `qrcode` only unless strictly justified).
- Never commit `projector.local.cmd`, `.env`, or proprietary binaries (`tools/*.exe`, `tools/*.dll`).
- Test changes on both desktop/projector (`wall.html`) and mobile viewport (`phone.html`).
- Keep pull requests focused and describe what changed and how you verified it.

---

👨‍💻 **Developed by Hüseyin Yalçın** · 𝕏 [@Huseyinyallcin](https://x.com/Huseyinyallcin) · 💻 [GitHub](https://github.com/huseyinyalciinn)
