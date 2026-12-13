# Security Policy

## Local Network Security Model

**Projector Living Wall Studio** is designed to run on a trusted home or office LAN (Wi-Fi):

- **Zero cloud backend & zero telemetry:** All WebSocket messages (drawings, light-gun aim, mode changes) stay strictly on your local network.
- **No external accounts or API keys required:** Weather data is fetched from public Open-Meteo endpoints only when Portal mode is active.
- **Keep `projector.local.cmd` private:** Your local projector IP (`PROJECTOR_IP`) lives in `projector.local.cmd`, which is excluded by `.gitignore`.
- **Do not expose port `3080` to the public internet:** The studio has no authentication layer because it is intended for instant QR-code party access on a private LAN.

## Reporting a Vulnerability

If you discover a security vulnerability, please report it privately rather than opening a public issue:

- **Email:** [huseyinyalciinn@gmail.com](mailto:huseyinyalciinn@gmail.com)
- **X (Twitter):** [@Huseyinyallcin](https://x.com/Huseyinyallcin)

Please include steps to reproduce and the affected file/line. You will receive an acknowledgement within 72 hours.
