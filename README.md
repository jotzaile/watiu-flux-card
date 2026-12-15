# Watiu Flux Card

A power-flow card for Home Assistant with **as many devices as you want**, the **live cost** of what you buy from the grid, and the consumption **nobody is measuring yet**.

*[Català més avall](#català)*

<p align="center">
  <img src="images/real-casa.png" width="360" alt="The card on a real home dashboard on a December evening (earlier version)">
  <img src="images/vertical-migdia.png" width="360" alt="Vertical layout at midday, with solar surplus">
</p>

Each line carries one dot that moves faster the more power flows through it, and gets thicker too. Solar, grid and battery are split the same way as in an energy balance: solar feeds the home first, the surplus charges the battery or is exported, and battery and grid cover the rest.

## What makes it different

- **Unlimited devices.** Two rows in the horizontal layout, rows of three in the vertical one. The card grows to fit.
- **Rest.** A node with the home consumption that none of your meters explains. It tells you what to measure next.
- **Cost now.** The grid node takes the colour of the current tariff period (peak, mid, off-peak) and shows what you are paying per hour, or earning when you export.
- **Line width** proportional to power, so you see at a glance where the energy goes.
- **Home ring** with the share of solar, battery and grid, plus a "% own" label.
- **Battery** fill level and time until empty or full.
- **Surplus hint.** Devices marked `surplus: true` glow when they are off and the solar surplus is enough to run them (`surplus_min`): the water heater, the car, the pool pump.
- **Several inverters** shown separately inside the solar node.
- **Today view.** Tap the card to switch from live power to today's kWh for every node, read from Home Assistant's long-term statistics.
- **Visual editor.** Add the card from the card picker and it fills itself from your Energy dashboard: grid, solar, battery, prices and every device with a power sensor. Then tweak it with forms, no YAML needed.
- **Speaks your language.** Catalan, Spanish and English, following Home Assistant's language. Adding another one is a single block of text.
- **No dependencies.** One JavaScript file, no build step.

<p align="center">
  <img src="images/vertical-avui.png" width="300" alt="Today view, in kWh since midnight">
  <img src="images/vertical-vespre.png" width="300" alt="Evening, with the battery covering most of the home">
</p>

<p align="center"><img src="images/horitzontal.png" width="640" alt="Horizontal layout"></p>

## Installation

### Marketplace (Home Assistant 2026.11 and newer)

1. **Settings → Marketplace** → ⋮ → **Custom repositories** → add `https://github.com/jotzaile/watiu-flux-card`, category **Dashboard**.
2. Install **Watiu Flux Card** and reload the browser.
3. Edit a dashboard → **Add card** → **Watiu Flux Card**. It fills itself from your Energy dashboard.

### HACS (Home Assistant 2026.10 and older)

Same steps from **HACS → ⋮ → Custom repositories**.

### Manual

Copy `dist/watiu-flux-card.js` to `/config/www/`, then add it under **Settings → Dashboards → ⋮ → Resources** as `/local/watiu-flux-card.js` (JavaScript module).

## Configuration

Minimal:

```yaml
type: custom:watiu-flux-card
entities:
  grid: { entity: sensor.grid_power }
  solar: { entity: sensor.solar_power }
  home: { entity: sensor.home_power }
devices:
  - { entity: sensor.heat_pump_power, name: Heat pump, icon: mdi:heat-pump }
```

A complete example is in [`examples/vertical.yaml`](examples/vertical.yaml).

| Option | Default | Description |
|---|---|---|
| `title` | – | Card title. |
| `layout` | `horizontal` | `horizontal` or `vertical` (grid, solar and battery on top, devices below). |
| `max_watts` | `2000` | Power at which a dot reaches its maximum speed (0.75 s per line; 6 s near zero). |
| `width_watts` | `6000` | Power that gives the thickest line. |
| `surplus_watts` | `300` | Default surplus needed to highlight a `surplus` device. |
| `surplus_battery_soc` | `80` | From this battery charge (%), solar going into the battery also counts as surplus. |
| `hide_inactive_devices` | `false` | Hide devices that are off. Hidden devices leave no gap and no line; the rest move up. The today view always shows every device. |
| `hide_below_watts` | `1` | A device counts as off below this power. Useful for plugs that read 1–2 W on standby. |
| `rest` | `{ name: Other }` | Unmeasured-consumption node. `false` to hide it. Needs `entities.home`. |
| `language` | Home Assistant's | `ca`, `es` or `en`. Any other language falls back to English. |
| `kw_threshold` | `1000` | From this power (W) values are shown in kW. `0` = always kW. |
| `kw_decimals` | `1` | Decimals for kW. |
| `w_decimals` | `0` | Decimals for W. |
| `kwh_decimals` | auto | Decimals for kWh in the today view (default: 1 below 10 kWh, 0 above). |
| `currency` | `€` | Currency symbol for the live cost. |

**`entities.grid`**: `entity` (positive = import), `invert`, `price` (€/kWh), `price_export`, `period` (`{ entity, attribute }`, values `P1`/`P2`/`P3`), `energy_in`, `energy_out`.

**`entities.solar`**: `entity`, `parts` (list of `{ entity, name }`, one per inverter), `energy` (one entity or a list).

**`entities.battery`**: `entity` (positive = discharge), `invert`, `soc`, `capacity` (kWh), `energy_in`, `energy_out`.

**`entities.home`**: `entity`. If omitted, home consumption is computed from the balance.

**`devices[]`**: `entity` (W or kW), `energy` (kWh, for the today view), `name`, `icon`, `color`, `invert`, `surplus`, `surplus_min` (W the device needs; it only glows when the surplus covers it).

All nodes accept `name` and `icon`. Tapping a node opens its entity; tapping anywhere else switches between *now* and *today*.

## Notes

- The cost uses the price sensor as it is, usually without taxes.
- The "% own" figure in the today view is an approximation: daily totals cannot tell what happened at the same moment.
- The animation does not follow the system's *reduce motion* setting yet.

## Translations

Texts live in the `TEXTOS` object at the top of `dist/watiu-flux-card.js`. To add a language, copy the `en` block, change the key to the language code (`de`, `fr`, `it`…) and translate the strings. Pull requests welcome.

## Credits

Inspired by [Power Flow Card Plus](https://github.com/flixlix/power-flow-card-plus) by flixlix: the idea of dots that travel faster with more power is theirs. This card is written from scratch and shares no code with it.

Made by [Watiu](https://watiu.cat) — *La IA al servei de la teva butxaca.* MIT licence.

---

## Català

Una targeta de flux d'energia per a Home Assistant amb **tants aparells com vulguis**, el **cost en directe** del que compres a la xarxa i el consum que **encara no mesura ningú**.

- Aparells il·limitats, en disseny horitzontal o vertical.
- Node **Resta**: el que la casa gasta i cap mesurador explica.
- La xarxa pren el color de la franja (punta, pla, vall) i mostra els **€/h**.
- Línies més gruixudes com més potència, i una boleta per línia que va més ràpid.
- Anell a la casa amb la proporció de sol, bateria i xarxa.
- Bateria amb nivell i temps fins que es buida o s'omple.
- Els aparells marcats `surplus: true` s'il·luminen quan sobra sol i estan aturats.
- Cada inversor per separat.
- Toca la targeta per veure els kWh d'avui.
- En català, castellà i anglès, segons l'idioma de Home Assistant (opció `language` per forçar-ne un).
- Editor visual: en afegir-la, s'omple sola amb el tauler d'energia (xarxa, plaques, bateria, preus i aparells) i després es retoca amb formularis, sense YAML.

La instal·lació i les opcions són les de dalt. L'explicació de com està feta és a [watiu.cat](https://watiu.cat/diari/2026-12-targeta-flux-propia/).
