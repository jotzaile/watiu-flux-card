# Changelog

## 0.7.2 — 2026-12-29
- **Security:** titles, names, icons and entity ids from the configuration (or from the Energy dashboard) are now escaped before they reach the card's HTML, and colours are only accepted if they look like a colour. A name with `<` or `&` no longer breaks the layout, and HTML in a name can no longer run in the browser. Thanks to the Home Assistant Marketplace review.
- The "Documentation" link in the card picker now opens this repository.

## 0.7.0 — 2026-12-15
- **Hidden devices really disappear.** With `hide_inactive_devices`, devices that are off are taken out of the layout: no empty slot, no line, and the others move up to fill the gap.
- **`hide_below_watts`** option (also in the visual editor): a device counts as off below this power, for plugs that read 1–2 W on standby. A hidden device only comes back when it goes clearly above the threshold, so the card doesn't flicker.
- **The today view shows every device**, including the ones hidden in the live view.
- Fixed: in the today view, lines of devices hidden in the live view were drawn without their circle.
- Thanks to the first users for the suggestions!

## 0.6.0 — 2026-12-11
- **Visual editor.** Every option can be set from the dashboard editor, in Catalan, Spanish or English: general, grid, solar, battery, home, devices (add, reorder, remove), "Other" node and advanced options.
- **Fill from the Energy dashboard.** One button takes grid, solar, battery, prices and every device with a power sensor from the Home Assistant Energy settings.
- **Ready when added.** Adding the card from the card picker pre-fills it from the Energy dashboard.
- Solar without a total sensor: if only `parts` are set, the card adds them up.
- Devices without an entity are ignored instead of breaking the card.

## 0.5.1 — 2026-12-11
- Vertical layout: bigger circles, and text that scales with the card instead of having a fixed minimum size, so values no longer spill out of the circles on phones.
- Nodes with four lines (grid, battery) use a smaller icon so everything fits.
- Shorter Spanish battery texts ("llena 22 min").
- The title now uses the theme's text colour.

## 0.5.0 — 2026-12-11
- Translations: Catalan, Spanish and English. The card follows Home Assistant's language; `language` forces one.
- Number format options: `kw_threshold`, `kw_decimals`, `w_decimals`, `kwh_decimals`.
- `currency` option for the live cost.
- The "Rest" node is now called "Other" in English and "Resto" in Spanish (set `rest.name` to keep your own).
- `paused` property to stop and resume the dots (for a pause button outside Home Assistant).

## 0.4.0 — 2026-12-11
- Per-device `surplus_min`: a device only glows when the surplus can cover its power.
- `surplus_battery_soc` (default 80): above this charge, solar going into the battery also counts as surplus.

## 0.3.0 — 2026-12-10
- "Rest" node: home consumption not covered by any measured device.
- Grid node coloured by tariff period (peak / mid / off-peak) with live cost in €/h.
- Line width proportional to power.
- Home ring showing the share of solar, battery and grid; "% own" label.
- Battery fill level and time to empty / full.
- Surplus hint: devices marked `surplus: true` glow when you are exporting and they are off.
- Per-inverter solar breakdown (`solar.parts`).
- Tap the card to switch between live power and today's energy (from recorder statistics).

## 0.2.0
- Vertical layout (`layout: vertical`).

## 0.1.0
- First version: unlimited devices, one dot per line, speed proportional to power.
