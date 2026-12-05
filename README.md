# Quay

Quay is a dock for GNOME Shell 50 and 51. It shows favorite applications, then running ones that are not pinned.

The dock sits on one edge of the primary monitor. It hides in the overview, and it can tuck itself when a window covers it. Icons can grow under the pointer without sliding the row. A right click opens the application menu.

The interface follows the session language: Russian when the locale is `ru`, English otherwise.

## Install

Requires GNOME Shell 50 or 51, Node.js, `glib-compile-schemas`, `zip`, and Python 3.

```sh
npm install
make install
```

Enable **Quay** (`gnome-dock@daisigu`) in Extensions. Shell reads the extension's code once per session, so log out and back in after installing over a copy that was already loaded.

`make pack` writes `gnome-dock@daisigu.zip`. `make clean` removes the build output.

## Settings

Open the extension preferences. There are four pages:

- **Quay** — screen edge, intellihide, favorites, running applications, the applications button, and hiding Ubuntu Dock while Quay is enabled.
- **Appearance** — icon size and spacing, the running indicator (dot, dash, or hidden), and the panel's padding, corner radius, and opacity.
- **Hover** — magnification and the gray plate behind a hovered icon.
- **Clicks** — left click, Shift-click, middle click, and the scroll wheel.

Click actions are open or raise, cycle windows, open or minimize, new window, quit, or nothing. The scroll wheel can cycle windows or switch workspace.

Hiding Ubuntu Dock is restored when Quay is disabled.

## License

GPL-2.0-or-later.
