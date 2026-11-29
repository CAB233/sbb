# sing-box dashboard

A Vue 3 + `miuix-vue` Miuix-styled web dashboard for `sing-box`.

## Usage

Configure `services.dashboard.download_url` using an archive from [Releases](https://github.com/CAB233/sbb/releases):

- [sing-box-dashboard-bundled-fonts.zip](https://github.com/CAB233/sbb/releases/latest/download/sing-box-dashboard-bundled-fonts.zip) — Bundled **MiSans**, **IBM Plex Mono**, and **Noto Color Emoji** webfonts.
- [sing-box-dashboard-system-fonts.zip](https://github.com/CAB233/sbb/releases/latest/download/sing-box-dashboard-system-fonts.zip) — System fonts only (zero bundled font files).

```json
{
  "type": "api",
  "dashboard": {
    "enabled": true,
    "download_url": "https://github.com/CAB233/sbb/releases/latest/download/sing-box-dashboard-system-fonts.zip",
  }
}
```

## Development

```bash
nub install
nub run generate
nub run dev
```

- `nub run build` — Production build (bundled fonts)
- `nub run build:system-fonts` — Production build (system fonts only, `VITE_SYSTEM_FONTS=1`)
- `nub run test` — Run tests
- `nub run typecheck` / `nub run lint` / `nub run lint:css` — Typecheck and lint

## License

GPL-3.0-or-later — see [LICENSE](./LICENSE).
