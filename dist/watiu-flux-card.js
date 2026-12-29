/*
 * Watiu Flux Card — targeta de flux d'energia per a Home Assistant.
 * Inspirada en Power Flow Card Plus (flixlix); codi propi.
 * https://watiu.cat
 *
 * type: custom:watiu-flux-card
 * title: Flux ara
 * layout: vertical            # horizontal (per defecte) o vertical
 * max_watts: 2000             # a partir d'aquí la boleta va a la velocitat màxima
 * width_watts: 6000           # potència que dona el gruix màxim de línia
 * surplus_watts: 300          # excedent per defecte per ressaltar els aparells «surplus»
 * surplus_battery_soc: 80     # a partir d'aquesta càrrega, el que va a la bateria també compta com a excedent
 * entities:
 *   grid:
 *     entity: sensor.x        # + = compra (invert: true si és al revés)
 *     price: sensor.preu      # €/kWh de compra -> cost en €/h
 *     price_export: sensor.y  # €/kWh de venda
 *     period: { entity: sensor.preu, attribute: period }   # P1 punta, P2 pla, P3 vall
 *     energy_in: sensor.kwh_comprats      # per a la vista «avui»
 *     energy_out: sensor.kwh_venuts
 *   solar:
 *     entity: sensor.x
 *     parts: [{ entity: sensor.inv1, name: FV1 }, { entity: sensor.inv2, name: FV2 }]
 *     energy: [sensor.kwh_inv1, sensor.kwh_inv2]
 *   battery:
 *     entity: sensor.x        # + = descàrrega
 *     soc: sensor.y
 *     capacity: 5             # kWh, per a l'autonomia
 *     energy_in: sensor.kwh_carregats
 *     energy_out: sensor.kwh_descarregats
 *   home: { entity: sensor.x }
 * rest: { name: Resta }       # node amb el consum no mesurat (false per amagar-lo)
 * devices:
 *   - { entity: sensor.x, energy: sensor.kwh, name: Termo, icon: mdi:water-boiler, color: '#E67E22', surplus: true, surplus_min: 1500 }
 *
 * Idioma i format (opcionals):
 * language: ca               # ca, es o en; per defecte, el de Home Assistant
 * kw_threshold: 1000         # a partir d'aquí es mostra en kW (0 = sempre kW)
 * kw_decimals: 1             # decimals en kW
 * w_decimals: 0              # decimals en W
 * kwh_decimals: 1            # decimals en kWh (per defecte, 1 per sota de 10 kWh i 0 per sobre)
 * currency: €                # símbol de la moneda del cost
 */
const VERSIO = '0.7.2';

// Tot el que ve de la configuració (o del panell d'Energia) s'escapa abans
// d'entrar a l'HTML, i els colors només s'accepten si tenen forma de color.
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const COLOR_OK = /^(#[0-9a-f]{3,8}|[a-z]{3,30}|(rgb|hsl)a?\([0-9.,%\s/deg]+\)|var\(--[a-z0-9-]+\))$/i;
const colorSegur = (c, perDefecte) => (typeof c === 'string' && COLOR_OK.test(c.trim()) ? c.trim() : perDefecte);

const COLORS = { solar: '#FF9800', grid: '#A280DB', battery: '#F06292', home: '#FF9800', rest: '#7F8C8D' };
const ICONS = { solar: 'mdi:solar-power-variant', grid: 'mdi:transmission-tower', battery: 'mdi:home-battery', home: 'mdi:home', rest: 'mdi:help-circle-outline' };
const PERIODES = { P1: '#D2553A', P2: '#E0A526', P3: '#3E8E6A' };
const R = 42, RH = 46, PAS = 135, Y_DALT = 95, Y_MIG = 230, Y_BAIX = 365, X_XARXA = 75, X_SOL = 210, X_CASA = 345;
const DUR_MIN = 0.75, DUR_MAX = 6;

// Textos. Per afegir un idioma, copia el bloc «en» amb el codi de l'idioma (de, fr, it…).
const TEXTOS = {
  ca: {
    solar: 'Sol', grid: 'Xarxa', battery: 'Bateria', rest: 'Resta',
    P1: 'Punta', P2: 'Pla', P3: 'Vall',
    now: 'Ara', today: 'Avui', surplus: 'Sobren {v}', see_today: 'veure avui', see_now: 'veure ara',
    toggle: 'Canvia entre la potència d’ara i l’energia d’avui',
    loading: 'Carregant…', no_data: 'Sense dades d’avui',
    empty_in: 'buida {t}', full_in: 'plena {t}', own: '{p} % propi', sold: 'venut {v}',
    mix: 'Sol {a} % · Bateria {b} % · Xarxa {c} %',
    need: 'Cal definir com a mínim entities.grid o entities.solar',
    desc: 'Flux d’energia amb tants aparells com vulguis.',
  },
  es: {
    solar: 'Sol', grid: 'Red', battery: 'Batería', rest: 'Resto',
    P1: 'Punta', P2: 'Llano', P3: 'Valle',
    now: 'Ahora', today: 'Hoy', surplus: 'Sobran {v}', see_today: 'ver hoy', see_now: 'ver ahora',
    toggle: 'Cambia entre la potencia actual y la energía de hoy',
    loading: 'Cargando…', no_data: 'Sin datos de hoy',
    empty_in: 'vacía {t}', full_in: 'llena {t}', own: '{p} % propio', sold: 'vendido {v}',
    mix: 'Sol {a} % · Batería {b} % · Red {c} %',
    need: 'Hay que definir al menos entities.grid o entities.solar',
    desc: 'Flujo de energía con tantos aparatos como quieras.',
  },
  en: {
    solar: 'Solar', grid: 'Grid', battery: 'Battery', rest: 'Other',
    P1: 'Peak', P2: 'Standard', P3: 'Off-peak',
    now: 'Now', today: 'Today', surplus: '{v} spare', see_today: 'see today', see_now: 'see now',
    toggle: 'Switch between power now and energy today',
    loading: 'Loading…', no_data: 'No data for today',
    empty_in: 'empty in {t}', full_in: 'full in {t}', own: '{p} % own', sold: 'sold {v}',
    mix: 'Solar {a} % · Battery {b} % · Grid {c} %',
    need: 'Define at least entities.grid or entities.solar',
    desc: 'Energy flow with as many devices as you want.',
  },
};
const idioma = (...candidats) => {
  for (const c of candidats) {
    const l = (c || '').toLowerCase().split(/[-_]/)[0];
    if (TEXTOS[l]) return l;
  }
  return 'en';
};
const omple = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => (v[k] != null ? v[k] : ''));

class WatiuFluxCard extends HTMLElement {
  setConfig(config) {
    if (!config || !config.entities || (!config.entities.solar && !config.entities.grid)) {
      const l = idioma(config && config.language, this._hass && this._hass.locale && this._hass.locale.language, navigator.language);
      throw new Error(TEXTOS[l].need);
    }
    const devices = (config.devices || []).filter((d) => d && d.entity); // l'editor pot tenir aparells a mig omplir
    const restCfg = config.rest === false ? null : { icon: ICONS.rest, color: COLORS.rest, ...(config.rest || {}) };
    if (restCfg && config.entities.home && config.entities.home.entity) devices.push({ ...restCfg, _rest: true });
    this._config = {
      max_watts: 2000, width_watts: 6000, surplus_watts: 300, surplus_battery_soc: 80, hide_inactive_devices: false, hide_below_watts: 1,
      kw_threshold: 1000, kw_decimals: 1, w_decimals: 0, currency: '€', ...config, devices,
    };
    this._mode = 'ara';
    this._kwh = null;
    this._built = false;
    this._lang = null;
    this._vis = null;
    if (this._hass) this._render();
  }

  set hass(hass) {
    this._hass = hass;
    // Idioma: el de la configuració, si no el de Home Assistant; si canvia, es torna a dibuixar
    const l = idioma(this._config && this._config.language, hass.locale && hass.locale.language, hass.language);
    if (l !== this._lang) { this._lang = l; this._built = false; }
    this._render();
  }

  // Textos i números en l'idioma triat
  _t(k, v) { const s = (TEXTOS[this._lang || 'en'] || TEXTOS.en)[k] || TEXTOS.en[k] || k; return v ? omple(s, v) : s; }
  _nf(v, d = 1) { return v.toLocaleString(this._lang || 'en', { maximumFractionDigits: d, minimumFractionDigits: 0 }); }
  _fmt(w) {
    const a = Math.abs(w), c = this._config;
    return a >= c.kw_threshold && a >= 1 ? `${this._nf(a / 1000, c.kw_decimals)} kW` : `${this._nf(a, c.w_decimals)} W`;
  }
  _fmtKwh(k) { const d = this._config.kwh_decimals; return `${this._nf(k, d != null ? d : k < 10 ? 1 : 0)} kWh`; }
  _fmtH(h) { return h >= 1 ? `${this._nf(h)} h` : `${Math.round(h * 60)} min`; }
  _diners(v) { const c = this._config.currency; return `${this._nf(v, 2)} ${c}/h`; }

  // Atura o reprèn el moviment de les boletes (per exemple, per a un botó de pausa)
  set paused(v) { this._pausa = !!v; }
  get paused() { return !!this._pausa; }

  static getConfigElement() { return document.createElement('watiu-flux-card-editor'); }

  // Configuració inicial quan s'afegeix la targeta des del selector de targetes
  static async getStubConfig(hass) {
    try {
      const des = await configDesDEnergia(hass);
      if (des) return { layout: 'vertical', ...des };
    } catch (e) { /* sense tauler d'energia: continuem */ }
    const pot = Object.keys(hass.states).find((id) => id.startsWith('sensor.') && hass.states[id].attributes.device_class === 'power');
    return { layout: 'vertical', entities: { grid: { entity: pot || 'sensor.grid_power' } } };
  }

  getCardSize() { return 8; }
  getGridOptions() { return { columns: 12, min_columns: 6, rows: 'auto' }; }

  connectedCallback() {
    this._viu = true;
    this._ultim = null;
    if (this._built) this._bucle();
  }

  disconnectedCallback() {
    this._viu = false;
    cancelAnimationFrame(this._raf);
  }

  _num(id) {
    const s = id && this._hass && this._hass.states[id];
    if (!s) return null;
    const v = parseFloat(s.state);
    return Number.isFinite(v) ? v : null;
  }

  // Potència en W (accepta W i kW)
  _w(id, invert) {
    const v = this._num(id);
    if (v == null) return 0;
    const u = (this._hass.states[id].attributes.unit_of_measurement || '').toLowerCase();
    const w = u === 'kw' ? v * 1000 : v;
    return invert ? -w : w;
  }

  // Potència solar: el sensor total o, si no n'hi ha, la suma dels camps (parts)
  _solar(sol) {
    if (sol.entity) return this._w(sol.entity, sol.invert);
    return (sol.parts || []).reduce((t, p) => t + Math.max(0, this._w(p.entity, p.invert)), 0);
  }

  // Posicions dels nodes i camins (origen -> destí) segons el disseny
  _geometria() {
    // Només es col·loquen els aparells visibles: els amagats no deixen forat ni línia
    const tots = this._config.devices;
    const vis = this._vis || tots.map((_, i) => i);
    const devs = vis.map((i) => ({ ...tots[i], idx: i }));
    const n = devs.length;
    const camins = {};
    const corba = (sx, sy, ex, ey) => `M${sx.toFixed(1)} ${sy.toFixed(1)} C${(sx + (ex - sx) * 0.5).toFixed(1)} ${sy.toFixed(1)} ${ex} ${(sy + (ey - sy) * 0.5).toFixed(1)} ${ex} ${ey}`;

    if (this._config.layout === 'vertical') {
      // Cercles més grans que en horitzontal: en un mòbil la targeta fa uns 350 px d'amplada
      const R = 58, RH = 62;
      const X = [95, 260, 425], YT = 96, YC = 258, Y0 = 422, PASV = 166;
      const files = Math.max(1, Math.ceil(n / 3));
      const alt = Y0 + (files - 1) * PASV + R + 40;
      const nodes = {
        grid: { x: X[0], y: YT, dalt: true }, solar: { x: X[1], y: YT, dalt: true },
        battery: { x: X[2], y: YT, dalt: true }, home: { x: X[1], y: YC },
      };
      Object.assign(camins, {
        sol_casa: `M${X[1]} ${YT + R} L${X[1]} ${YC - RH}`,
        sol_xarxa: `M${X[1] - R} ${YT} L${X[0] + R} ${YT}`,
        sol_bat: `M${X[1] + R} ${YT} L${X[2] - R} ${YT}`,
        xarxa_casa: `M${X[0]} ${YT + R} C${X[0]} ${YC - 40} ${X[1] - 110} ${YC} ${X[1] - RH} ${YC}`,
        bat_casa: `M${X[2]} ${YT + R} C${X[2]} ${YC - 40} ${X[1] + 110} ${YC} ${X[1] + RH} ${YC}`,
        xarxa_bat: `M${X[0] + 18} ${YT + R - 4} C${X[0] + 80} ${YT + 105} ${X[2] - 80} ${YT + 105} ${X[2] - 18} ${YT + R - 4}`,
      });
      const dev = devs.map((d, i) => {
        const fila = Math.floor(i / 3), x = X[i % 3], y = Y0 + fila * PASV;
        const top = y - R, sy = YC + RH;
        if (fila === 0) {
          camins[`dev${d.idx}`] = x === X[1] ? `M${x} ${sy} L${x} ${top}` : corba(X[1], sy, x, top);
        } else {
          // passa pel buit entre columnes per no travessar la fila de dalt
          const gx = x > X[1] ? (X[1] + X[2]) / 2 : (X[0] + X[1]) / 2;
          const yb = Y0 + (fila - 1) * PASV + R + 18;
          camins[`dev${d.idx}`] = `M${X[1]} ${sy} C${X[1]} ${sy + 30} ${gx} ${sy + 20} ${gx} ${sy + 60} L${gx} ${yb} C${gx} ${yb + 25} ${x} ${top - 25} ${x} ${top}`;
        }
        return { ...d, x, y, dalt: false };
      });
      return { amp: 520, alt, nodes, dev, camins, r: R, rh: RH };
    }

    const cols = Math.max(1, Math.ceil(n / 2));
    const amp = X_CASA + (cols - 1) * PAS + R + 40;
    const nodes = {
      solar: { x: X_SOL, y: Y_DALT, dalt: true }, grid: { x: X_XARXA, y: Y_MIG },
      battery: { x: X_SOL, y: Y_BAIX }, home: { x: X_CASA, y: Y_MIG },
    };
    Object.assign(camins, {
      sol_casa: `M222 136 C232 205 270 230 ${X_CASA - RH + 1} 230`,
      sol_bat: `M${X_SOL} 137 L${X_SOL} ${Y_BAIX - R}`,
      sol_xarxa: `M198 136 C188 205 150 230 ${X_XARXA + R} 230`,
      xarxa_casa: `M${X_XARXA + R} 230 L${X_CASA - RH} 230`,
      bat_casa: `M222 324 C232 255 270 236 ${X_CASA - RH + 1} 236`,
      xarxa_bat: `M${X_XARXA + R} 236 C150 236 188 255 198 324`,
    });
    const dev = devs.map((d, i) => {
      const dalt = i < cols;
      const x = X_CASA + (dalt ? i : i - cols) * PAS, y = dalt ? Y_DALT : Y_BAIX;
      const ey = dalt ? y + R : y - R;
      const ang = Math.atan2(ey - Y_MIG, x - X_CASA);
      const sx = X_CASA + RH * Math.cos(ang), sy = Y_MIG + RH * Math.sin(ang);
      camins[`dev${d.idx}`] = x === X_CASA ? `M${X_CASA} ${sy.toFixed(1)} L${X_CASA} ${ey}` : corba(sx, sy, x, ey);
      return { ...d, x, y, dalt };
    });
    return { amp, alt: 460, nodes, dev, camins, r: R, rh: RH };
  }

  _build() {
    const ent = this._config.entities;
    const { amp, alt, nodes: pos, dev, camins, r: R, rh: RH } = this._geometria();
    this._geo = { amp, alt, dev };
    const pc = (x) => `${(x / amp) * 100}%`;
    const pcy = (y) => `${(y / alt) * 100}%`;
    const perIdx = {};
    dev.forEach((d) => { perIdx[d.idx] = d; });
    const colorCami = (k) => k.startsWith('dev') ? colorSegur(perIdx[+k.slice(3)].color, '#5DADE2')
      : k.startsWith('sol') ? COLORS.solar : k.startsWith('bat') ? COLORS.battery : COLORS.grid;

    const nodes = [];
    const node = (clau, x, y, r, colorCru, iconaCru, etiquetaCru, entitatCru, etiquetaDalt) => {
      const color = colorSegur(colorCru, '#5DADE2');
      const icona = esc(iconaCru);
      const etiqueta = esc(etiquetaCru);
      const entitat = esc(entitatCru);
      nodes.push(`
      <div class="node" data-k="${clau}" data-e="${entitat || ''}" style="left:${pc(x - r)};top:${pcy(y - r)};width:${pc(2 * r)};height:${pcy(2 * r)};--c:${color};border-color:${color}">
        <ha-icon icon="${icona}" style="color:${color}"></ha-icon>
        <span class="extra" data-x="${clau}"></span>
        <span class="valor" data-v="${clau}"></span>
        <span class="sub" data-s="${clau}"></span>
      </div>
      ${etiqueta ? `<div class="etiq" data-l="${clau}" style="left:${pc(x - 64)};width:${pc(128)};top:${pcy(etiquetaDalt ? y - r - 30 : y + r + 8)}">${etiqueta}</div>` : ''}`);
    };

    if (ent.solar) node('solar', pos.solar.x, pos.solar.y, R, COLORS.solar, ent.solar.icon || ICONS.solar, ent.solar.name || this._t('solar'), ent.solar.entity, !!pos.solar.dalt);
    if (ent.grid) node('grid', pos.grid.x, pos.grid.y, R, COLORS.grid, ent.grid.icon || ICONS.grid, ent.grid.name || this._t('grid'), ent.grid.entity, !!pos.grid.dalt);
    if (ent.battery) node('battery', pos.battery.x, pos.battery.y, R, COLORS.battery, ent.battery.icon || ICONS.battery, ent.battery.name || this._t('battery'), ent.battery.entity, !!pos.battery.dalt);
    node('home', pos.home.x, pos.home.y, RH, COLORS.home, (ent.home && ent.home.icon) || ICONS.home, '', ent.home && ent.home.entity, false);
    dev.forEach((d) => node(`dev${d.idx}`, d.x, d.y, R, d.color || '#5DADE2', d.icon || 'mdi:flash', d.name || (d._rest ? this._t('rest') : ''), d._rest ? '' : d.entity, d.dalt));

    const linies = Object.entries(camins).map(([k, d]) =>
      `<path id="p-${k}" d="${d}" fill="none" stroke="${colorCami(k)}" stroke-width="1.5" stroke-linecap="round"/>`).join('');
    const punts = Object.keys(camins).map((k) =>
      `<circle id="b-${k}" r="4" fill="${colorCami(k)}" style="display:none"/>`).join('');
    const cq = (px) => `${(px / amp) * 100}cqw`;

    if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
    this.shadowRoot.innerHTML = `
      <style>
        ha-card { display: block; padding: 12px 16px 16px; }
        .cap { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; margin: 0 0 8px; }
        .titol { font-size: 1.1em; font-weight: 500; color: var(--primary-text-color); }
        .mode { font-size: .85em; color: var(--secondary-text-color); cursor: pointer; border: 1px solid var(--divider-color, #444); border-radius: 999px; padding: 2px 10px; white-space: nowrap; }
        .tela { position: relative; width: 100%; aspect-ratio: ${amp} / ${alt}; container-type: inline-size; cursor: pointer; }
        .tela > svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
        path { transition: opacity .4s, stroke-width .6s; }
        .node { position: absolute; box-sizing: border-box; border: 3px solid; border-radius: 50%;
          display: flex; flex-direction: column; align-items: center; justify-content: center;
          background: var(--card-background-color, #1c1c1c); line-height: 1.08; transition: box-shadow .4s, opacity .4s; }
        .node[data-e]:not([data-e=""]) { cursor: pointer; }
        .node ha-icon { --mdc-icon-size: max(12px, ${cq(R * 0.46)}); }
        .node.ple ha-icon { --mdc-icon-size: max(10px, ${cq(R * 0.32)}); }
        .valor { font-size: max(8px, ${cq(R * 0.33)}); font-weight: 600; color: var(--primary-text-color); white-space: nowrap; }
        .extra, .sub { font-size: max(6px, ${cq(R * 0.22)}); color: var(--secondary-text-color); white-space: nowrap; }
        .extra:empty, .sub:empty { display: none; }
        .etiq { position: absolute; text-align: center; font-size: max(10px, ${cq(13)}); color: var(--secondary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .node.inactiu, .node.inactiu + .etiq { opacity: .45; }
        .node.convida { opacity: 1; animation: convida 2.4s ease-in-out infinite; }
        .node.convida + .etiq { opacity: 1; color: var(--primary-text-color); }
        @keyframes convida { 0%, 100% { box-shadow: 0 0 0 0 transparent; } 50% { box-shadow: 0 0 ${cq(16)} ${cq(3)} var(--c); } }
      </style>
      <ha-card>
        <div class="cap">
          <span class="titol">${esc(this._config.title)}</span>
          <span class="mode" title="${esc(this._t('toggle'))}"></span>
        </div>
        <div class="tela">
          <svg viewBox="0 0 ${amp} ${alt}" preserveAspectRatio="xMidYMid meet">${linies}${punts}</svg>
          ${nodes.join('')}
        </div>
      </ha-card>`;

    this.shadowRoot.querySelectorAll('.node').forEach((el) => {
      const e = el.getAttribute('data-e');
      el.addEventListener('click', (ev) => {
        if (!e) return;
        ev.stopPropagation();
        this.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId: e }, bubbles: true, composed: true }));
      });
    });
    const canvia = () => {
      this._mode = this._mode === 'ara' ? 'avui' : 'ara';
      this._render();
    };
    this.shadowRoot.querySelector('.tela').addEventListener('click', canvia);
    this.shadowRoot.querySelector('.mode').addEventListener('click', (ev) => { ev.stopPropagation(); canvia(); });

    this._camins = {};
    for (const k of Object.keys(camins)) {
      const p = this.shadowRoot.getElementById(`p-${k}`);
      this._camins[k] = { path: p, punt: this.shadowRoot.getElementById(`b-${k}`), len: p.getTotalLength(), t: Math.random(), w: 0, rev: false };
    }
    this._built = true;
    this._ultim = null;
    this._bucle();
  }

  // Energia d'avui (des de mitjanit) a partir de les estadístiques del recorder
  async _carregaKwh() {
    const ent = this._config.entities;
    const arr = (x) => (Array.isArray(x) ? x : x ? [x] : []);
    const ids = {
      solar: arr(ent.solar && ent.solar.energy), grid_in: arr(ent.grid && ent.grid.energy_in), grid_out: arr(ent.grid && ent.grid.energy_out),
      bat_in: arr(ent.battery && ent.battery.energy_in), bat_out: arr(ent.battery && ent.battery.energy_out),
    };
    this._config.devices.forEach((d, i) => { if (d.energy) ids[`dev${i}`] = [d.energy]; });
    const tots = [...new Set(Object.values(ids).flat())];
    if (!tots.length || !this._hass) { this._kwh = { error: true, quan: Date.now() }; return; }
    const inici = new Date(); inici.setHours(0, 0, 0, 0);
    try {
      const r = await this._hass.callWS({ type: 'recorder/statistics_during_period', start_time: inici.toISOString(), statistic_ids: tots, period: 'hour', types: ['change'] });
      const suma = (id) => (r[id] || []).reduce((a, p) => a + (p.change || 0), 0);
      const kwh = {};
      for (const [k, llista] of Object.entries(ids)) kwh[k] = llista.reduce((a, id) => a + suma(id), 0);
      this._kwh = { ...kwh, quan: Date.now() };
    } catch (e) {
      this._kwh = { error: true, quan: Date.now() };
    }
  }

  _render() {
    if (!this._config || !this._hass) return;
    // Consum de tots els aparells (també els amagats: compten per calcular «Resta»)
    const totsDev = this._config.devices;
    const dwTots = totsDev.map((d) => (d._rest ? 0 : Math.max(0, this._w(d.entity, d.invert))));
    const vis = this._visibles(dwTots);
    if (!this._vis || vis.join() !== this._vis.join()) { this._vis = vis; this._built = false; }
    if (!this._built) this._build();
    if (this._mode === 'avui') { this._renderAvui(); return; }
    const ent = this._config.entities;
    const s = Math.max(0, ent.solar ? this._solar(ent.solar) : 0);
    const g = ent.grid ? this._w(ent.grid.entity, ent.grid.invert) : 0;
    const b = ent.battery ? this._w(ent.battery.entity, ent.battery.invert) : 0;

    const exp = Math.max(0, -g), imp = Math.max(0, g), chg = Math.max(0, -b), dis = Math.max(0, b);
    const s2g = Math.min(s, exp);
    const s2b = Math.min(s - s2g, chg);
    const s2h = Math.max(0, s - s2g - s2b);
    const b2g = Math.min(dis, Math.max(0, exp - s2g));
    const b2h = dis - b2g;
    const g2b = Math.max(0, chg - s2b);
    const g2h = Math.max(0, imp - g2b);
    const casa = ent.home && ent.home.entity ? Math.max(0, this._w(ent.home.entity)) : s2h + b2h + g2h;

    // Consum de cada aparell; «Resta» és el que la casa gasta i no està mesurat
    const dw = dwTots;
    const ri = totsDev.findIndex((d) => d._rest);
    if (ri >= 0) dw[ri] = Math.max(0, casa - dw.reduce((a, v) => a + v, 0));

    const flux = { sol_casa: [s2h, false], sol_bat: [s2b, false], sol_xarxa: [s2g, false],
      xarxa_casa: [g2h, false], bat_casa: [b2h, false], xarxa_bat: [g2b > 0 ? g2b : b2g, g2b <= 0] };
    this._geo.dev.forEach((d) => { flux[`dev${d.idx}`] = [dw[d.idx], false]; });
    this._pinta(flux, true);

    // Xarxa: franja de la tarifa i cost en directe
    const gr = ent.grid || {};
    let colorXarxa = COLORS.grid, franja = '';
    if (gr.period) {
      const ps = this._hass.states[gr.period.entity || gr.period];
      const p = ps && (gr.period.attribute ? ps.attributes[gr.period.attribute] : ps.state);
      if (PERIODES[p]) { colorXarxa = PERIODES[p]; franja = this._t(p); }
    }
    let cost = '';
    if (imp >= 1 && gr.price && this._num(gr.price) != null) cost = this._diners((imp / 1000) * this._num(gr.price));
    else if (exp >= 1 && gr.price_export && this._num(gr.price_export) != null) cost = `+${this._diners((exp / 1000) * this._num(gr.price_export))}`;
    this._posa('grid', `${exp > imp ? '← ' : imp > 0 ? '→ ' : ''}${this._fmt(exp > imp ? exp : imp)}`, franja, cost, exp < 1 && imp < 1);
    const nx = this._node('grid');
    if (nx) { nx.style.borderColor = colorXarxa; nx.style.setProperty('--c', colorXarxa); nx.querySelector('ha-icon').style.color = colorXarxa; }

    // Sol, amb el detall de cada inversor
    const parts = ((ent.solar && ent.solar.parts) || []).map((p) => this._nf(Math.max(0, this._w(p.entity, p.invert)) / 1000));
    this._posa('solar', this._fmt(s), '', s >= 1 && parts.length > 1 ? parts.join(' + ') : '', s < 1);

    // Bateria: nivell i autonomia
    if (ent.battery) {
      const soc = this._num(ent.battery.soc);
      let sub = '';
      if (soc != null && ent.battery.capacity) {
        const kwh = (ent.battery.capacity * soc) / 100;
        if (dis >= 50) sub = this._t('empty_in', { t: this._fmtH(kwh / (dis / 1000)) });
        else if (chg >= 50) sub = this._t('full_in', { t: this._fmtH((ent.battery.capacity - kwh) / (chg / 1000)) });
      }
      this._posa('battery', `${chg > dis ? '↓ ' : dis > 0 ? '↑ ' : ''}${this._fmt(Math.max(chg, dis))}`, soc != null ? `${Math.round(soc)} %` : '', sub, chg < 1 && dis < 1);
      const nb = this._node('battery');
      if (nb && soc != null) {
        const nivell = Math.max(0, Math.min(100, soc));
        nb.style.background = `linear-gradient(to top, ${COLORS.battery}40 ${nivell}%, var(--card-background-color, #1c1c1c) ${nivell}%)`;
      }
    }

    // Casa: anell amb la proporció de sol, bateria i xarxa
    const nh = this._node('home');
    const tot = s2h + b2h + g2h;
    let propi = '';
    if (nh && tot > 0) {
      const a = (s2h / tot) * 100, bb = a + (b2h / tot) * 100;
      const fons = 'var(--card-background-color, #1c1c1c)';
      nh.style.border = '4px solid transparent';
      nh.style.background = `linear-gradient(${fons}, ${fons}) padding-box, conic-gradient(${COLORS.solar} 0 ${a}%, ${COLORS.battery} ${a}% ${bb}%, ${colorXarxa} ${bb}% 100%) border-box`;
      nh.title = this._t('mix', { a: Math.round(a), b: Math.round(bb - a), c: Math.round(100 - bb) });
      if (bb >= 1) propi = this._t('own', { p: Math.round(bb) });
    }
    this._posa('home', this._fmt(casa), '', propi, false);

    // Aparells; els marcats «surplus» es ressalten quan sobra prou sol per engegar-los.
    // Disponible = el sol que es ven + el que carrega la bateria, si ja és prou plena.
    const sobra = exp >= this._config.surplus_watts;
    const socAra = ent.battery ? this._num(ent.battery.soc) : null;
    const bateriaPlena = socAra != null && socAra >= this._config.surplus_battery_soc;
    const disponible = s2g + (bateriaPlena ? s2b : 0);
    const llindar = Math.max(1, this._config.hide_below_watts || 0);
    this._geo.dev.forEach((d) => {
      const w = dw[d.idx];
      this._posa(`dev${d.idx}`, this._fmt(w), '', '', w < llindar);
      const el = this._node(`dev${d.idx}`);
      if (!el) return;
      const cal = d.surplus_min != null ? d.surplus_min : this._config.surplus_watts;
      el.classList.toggle('convida', !!d.surplus && w < 1 && disponible >= cal);
    });
    this._capcalera(sobra ? this._t('surplus', { v: this._fmt(exp) }) : this._t('now'));
  }

  _renderAvui() {
    const k = this._kwh;
    if ((!k || Date.now() - k.quan > 300000) && !this._carregant) {
      this._carregant = true;
      this._carregaKwh().finally(() => { this._carregant = false; this._render(); });
    }
    const flux = {};
    for (const key of Object.keys(this._camins)) flux[key] = [0, false];
    this._pinta(flux, false);
    this._geo.dev.forEach((d) => { const el = this._node(`dev${d.idx}`); if (el) el.classList.remove('convida'); });
    if (!k || k.error) {
      this._capcalera(this._t(k && k.error ? 'no_data' : 'loading'));
      return;
    }
    const v = (x) => (x == null ? 0 : Math.max(0, x));
    const sol = v(k.solar), comp = v(k.grid_in), venut = v(k.grid_out), carr = v(k.bat_in), desc = v(k.bat_out);
    const casa = Math.max(0, sol + comp + desc - venut - carr);
    this._posa('solar', this._fmtKwh(sol), '', '', sol < 0.05);
    this._posa('grid', this._fmtKwh(comp), '', venut >= 0.05 ? this._t('sold', { v: this._nf(venut) }) : '', comp < 0.05 && venut < 0.05);
    this._posa('battery', `↓ ${this._fmtKwh(carr)}`, '', `↑ ${this._fmtKwh(desc)}`, carr < 0.05 && desc < 0.05);
    this._posa('home', this._fmtKwh(casa), '', casa > 0 ? this._t('own', { p: Math.round((Math.min(casa, Math.max(0, sol - venut - carr) + desc) / casa) * 100) }) : '', false);
    let mesurat = 0;
    this._config.devices.forEach((d, i) => { if (!d._rest) mesurat += v(k[`dev${i}`]); });
    this._geo.dev.forEach((d) => {
      const e = d._rest ? Math.max(0, casa - mesurat) : v(k[`dev${d.idx}`]);
      this._posa(`dev${d.idx}`, d.energy || d._rest ? this._fmtKwh(e) : '–', '', '', e < 0.05);
      const c = this._camins[`dev${d.idx}`];
      if (c) { c.path.style.opacity = e >= 0.05 ? 1 : 0.15; c.path.setAttribute('stroke-width', this._gruix(e * 400)); }
    });
    this._capcalera(this._t('today'));
  }

  // Quins aparells es dibuixen. A la vista d'avui, tots. A la d'ara, si hide_inactive_devices està activat,
  // s'amaguen els que gasten menys de hide_below_watts. Per no fer pampallugues quan el consum balla
  // al voltant del llindar, un aparell amagat només torna a sortir si el supera amb un marge.
  _visibles(dw) {
    const tots = this._config.devices.map((_, i) => i);
    if (this._mode === 'avui' || !this._config.hide_inactive_devices) return tots;
    const ll = Math.max(1, this._config.hide_below_watts || 0);
    const marge = Math.max(2, ll * 0.2);
    const abans = new Set(this._vis || tots);
    return tots.filter((i) => {
      const d = this._config.devices[i];
      if (d._rest) return true;
      return abans.has(i) ? dw[i] >= ll : dw[i] >= ll + marge;
    });
  }

  _node(k) { return this.shadowRoot.querySelector(`.node[data-k="${k}"]`); }

  _posa(k, valor, extra, sub, inactiu) {
    const el = this._node(k);
    if (!el) return;
    el.querySelector('.valor').textContent = valor;
    el.querySelector('.extra').textContent = extra || '';
    el.querySelector('.sub').textContent = sub || '';
    el.classList.toggle('inactiu', !!inactiu);
    el.classList.toggle('ple', !!(extra && sub)); // quatre línies: icona més petita perquè hi càpiga tot
  }

  // Gruix de línia: d'1,5 a 7 segons l'arrel de la potència (fins a width_watts)
  _gruix(w) { return (1.5 + 5.5 * Math.sqrt(Math.min(w, this._config.width_watts) / this._config.width_watts)).toFixed(2); }

  _pinta(flux, boletes) {
    for (const [k, [w, rev]] of Object.entries(flux)) {
      const c = this._camins[k];
      if (!c) continue;
      c.w = boletes ? w : 0; c.rev = rev;
      const actiu = w >= 1;
      c.path.style.opacity = actiu ? 1 : 0.15;
      c.path.setAttribute('stroke-width', actiu ? this._gruix(w) : 1.5);
      c.punt.style.display = actiu && boletes ? '' : 'none';
      c.punt.setAttribute('r', Math.max(3.5, parseFloat(this._gruix(w)) * 0.9).toFixed(1));
    }
  }

  _capcalera(text) {
    const m = this.shadowRoot.querySelector('.mode');
    if (m) m.textContent = `${text} · ${this._t(this._mode === 'ara' ? 'see_today' : 'see_now')}`;
  }

  // Una boleta per línia; un recorregut dura de 6 s (gairebé res) a 0,75 s (max_watts o més)
  _bucle() {
    cancelAnimationFrame(this._raf);
    const pas = (ara) => {
      if (!this._viu) return;
      const dt = this._ultim == null ? 0 : Math.min(0.1, (ara - this._ultim) / 1000);
      this._ultim = ara;
      const max = this._config.max_watts;
      for (const c of Object.values(this._camins || {})) {
        if (c.w < 1 || this._pausa) continue;
        const dur = DUR_MAX - ((Math.min(c.w, max) - 0.01) / (max - 0.01)) * (DUR_MAX - DUR_MIN);
        c.t = (c.t + dt / dur) % 1;
        const p = c.path.getPointAtLength(c.len * (c.rev ? 1 - c.t : c.t));
        c.punt.setAttribute('cx', p.x.toFixed(1));
        c.punt.setAttribute('cy', p.y.toFixed(1));
      }
      this._raf = requestAnimationFrame(pas);
    };
    this._raf = requestAnimationFrame(pas);
  }
}

// ---------------------------------------------------------------------------
// Importar del tauler d'energia de Home Assistant
// ---------------------------------------------------------------------------

// Llegeix les preferències d'energia i en fa una configuració de la targeta.
// Accepta el format actual (stat_rate, power_config) i l'antic (flow_from / flow_to).
async function configDesDEnergia(hass) {
  const prefs = await hass.callWS({ type: 'energy/get_prefs' });
  const fonts = prefs.energy_sources || [];
  const pot = (f) => {
    if (f.stat_rate) return { entity: f.stat_rate };
    const pc = f.power_config || {};
    if (pc.stat_rate) return { entity: pc.stat_rate };
    if (pc.stat_rate_inverted) return { entity: pc.stat_rate_inverted, invert: true };
    return null;
  };
  const entities = {};

  const xarxa = fonts.find((f) => f.type === 'grid');
  if (xarxa) {
    const g = { ...(pot(xarxa) || {}) };
    const de = xarxa.stat_energy_from || (xarxa.flow_from || []).map((x) => x.stat_energy_from);
    const cap = xarxa.stat_energy_to || (xarxa.flow_to || []).map((x) => x.stat_energy_to);
    if (de && de.length) g.energy_in = de;
    if (cap && cap.length) g.energy_out = cap;
    const preu = xarxa.entity_energy_price || ((xarxa.flow_from || [])[0] || {}).entity_energy_price;
    const preuV = xarxa.entity_energy_price_export || ((xarxa.flow_to || [])[0] || {}).entity_energy_price;
    if (preu) g.price = preu;
    if (preuV) g.price_export = preuV;
    if (g.entity) entities.grid = g;
  }

  const sols = fonts.filter((f) => f.type === 'solar');
  if (sols.length) {
    const sol = {};
    const amb = sols.map(pot).filter(Boolean);
    if (amb.length === 1) Object.assign(sol, amb[0]);
    else if (amb.length > 1) sol.parts = amb;
    const en = sols.map((f) => f.stat_energy_from).filter(Boolean);
    if (en.length) sol.energy = en.length === 1 ? en[0] : en;
    if (sol.entity || sol.parts) entities.solar = sol;
  }

  const bat = fonts.find((f) => f.type === 'battery');
  if (bat && pot(bat)) {
    const b = { ...pot(bat) };
    if (bat.stat_soc) b.soc = bat.stat_soc;
    if (bat.capacity) b.capacity = bat.capacity;
    if (bat.stat_energy_to) b.energy_in = bat.stat_energy_to;
    if (bat.stat_energy_from) b.energy_out = bat.stat_energy_from;
    entities.battery = b;
  }

  if (!entities.grid && !entities.solar) return null;
  const devices = (prefs.device_consumption || [])
    .filter((d) => d.stat_rate)
    .map((d) => {
      const o = { entity: d.stat_rate };
      if (d.stat_consumption) o.energy = d.stat_consumption;
      if (d.name) o.name = d.name;
      return o;
    });
  return { entities, devices };
}

// ---------------------------------------------------------------------------
// Editor visual
// ---------------------------------------------------------------------------

const ETIQUETES = {
  ca: {
    general: 'General', grid: 'Xarxa', solar: 'Plaques solars', battery: 'Bateria', home: 'Casa', devices: 'Aparells', rest: 'Resta (consum no mesurat)', advanced: 'Avançat',
    importa: 'Omple des del tauler d’energia', importa_ajuda: 'Agafa la xarxa, les plaques, la bateria i els aparells del tauler d’energia de Home Assistant. Substitueix les fonts i els aparells que hi hagi.',
    importat: 'Fet: {n} aparells importats.', sense_energia: 'El tauler d’energia no té cap font de xarxa o plaques amb potència.', error: 'No s’ha pogut llegir el tauler d’energia.',
    afegeix: 'Afegeix un aparell', amunt: 'Puja', avall: 'Baixa', treu: 'Treu', aparell: 'Aparell',
    title: 'Títol', layout: 'Disposició', vertical: 'Vertical (mòbil)', horizontal: 'Horitzontal (pantalla ampla)', language: 'Idioma', auto: 'El de Home Assistant',
    hide_inactive_devices: 'Amaga els aparells apagats',
    hide_below_watts: 'Considera apagat per sota de (W)',
    entity: 'Sensor de potència (W o kW)', invert: 'Inverteix el signe', energy: 'Sensor d’energia (kWh) per a la vista «avui»',
    grid_entity: 'Potència de la xarxa (positiu = compres)', price: 'Preu de compra (€/kWh)', price_export: 'Preu de venda (€/kWh)',
    period_entity: 'Sensor del tram de tarifa (P1/P2/P3)', period_attribute: 'Atribut del tram (si no és l’estat)', energy_in: 'Energia comprada (kWh)', energy_out: 'Energia venuda (kWh)',
    solar_entity: 'Potència total de les plaques', parts: 'Camps de plaques (opcional)', solar_energy: 'Energia produïda (kWh)',
    battery_entity: 'Potència de la bateria (positiu = descarrega)', soc: 'Percentatge de càrrega', capacity: 'Capacitat (kWh)', bat_in: 'Energia carregada (kWh)', bat_out: 'Energia descarregada (kWh)',
    home_entity: 'Consum total de la casa (opcional; cal per a «Resta»)',
    rest_show: 'Mostra «Resta»', name: 'Nom', icon: 'Icona', color: 'Color (#RRGGBB)', surplus: 'S’il·lumina quan sobra sol', surplus_min: 'Excedent mínim per il·luminar-se (W)',
    max_watts: 'Potència amb boletes a la velocitat màxima (W)', width_watts: 'Potència amb la línia més gruixuda (W)', surplus_watts: 'Excedent mínim per defecte per il·luminar (W)', surplus_battery_soc: 'Compta la càrrega de la bateria com a excedent a partir de (%)',
    kw_threshold: 'Mostra kW a partir de (W)', kw_decimals: 'Decimals en kW', w_decimals: 'Decimals en W', kwh_decimals: 'Decimals en kWh', currency: 'Moneda',
  },
  es: {
    general: 'General', grid: 'Red', solar: 'Placas solares', battery: 'Batería', home: 'Casa', devices: 'Aparatos', rest: 'Resto (consumo no medido)', advanced: 'Avanzado',
    importa: 'Rellenar desde el panel de energía', importa_ajuda: 'Toma la red, las placas, la batería y los aparatos del panel de energía de Home Assistant. Sustituye las fuentes y aparatos que haya.',
    importat: 'Hecho: {n} aparatos importados.', sense_energia: 'El panel de energía no tiene ninguna fuente de red o placas con potencia.', error: 'No se ha podido leer el panel de energía.',
    afegeix: 'Añadir un aparato', amunt: 'Subir', avall: 'Bajar', treu: 'Quitar', aparell: 'Aparato',
    title: 'Título', layout: 'Disposición', vertical: 'Vertical (móvil)', horizontal: 'Horizontal (pantalla ancha)', language: 'Idioma', auto: 'El de Home Assistant',
    hide_inactive_devices: 'Ocultar los aparatos apagados',
    hide_below_watts: 'Considerar apagado por debajo de (W)',
    entity: 'Sensor de potencia (W o kW)', invert: 'Invertir el signo', energy: 'Sensor de energía (kWh) para la vista «hoy»',
    grid_entity: 'Potencia de la red (positivo = compras)', price: 'Precio de compra (€/kWh)', price_export: 'Precio de venta (€/kWh)',
    period_entity: 'Sensor del tramo de tarifa (P1/P2/P3)', period_attribute: 'Atributo del tramo (si no es el estado)', energy_in: 'Energía comprada (kWh)', energy_out: 'Energía vendida (kWh)',
    solar_entity: 'Potencia total de las placas', parts: 'Campos de placas (opcional)', solar_energy: 'Energía producida (kWh)',
    battery_entity: 'Potencia de la batería (positivo = descarga)', soc: 'Porcentaje de carga', capacity: 'Capacidad (kWh)', bat_in: 'Energía cargada (kWh)', bat_out: 'Energía descargada (kWh)',
    home_entity: 'Consumo total de la casa (opcional; necesario para «Resto»)',
    rest_show: 'Mostrar «Resto»', name: 'Nombre', icon: 'Icono', color: 'Color (#RRGGBB)', surplus: 'Se ilumina cuando sobra sol', surplus_min: 'Excedente mínimo para iluminarse (W)',
    max_watts: 'Potencia con bolitas a velocidad máxima (W)', width_watts: 'Potencia con la línea más gruesa (W)', surplus_watts: 'Excedente mínimo por defecto para iluminar (W)', surplus_battery_soc: 'Contar la carga de la batería como excedente a partir de (%)',
    kw_threshold: 'Mostrar kW a partir de (W)', kw_decimals: 'Decimales en kW', w_decimals: 'Decimales en W', kwh_decimals: 'Decimales en kWh', currency: 'Moneda',
  },
  en: {
    general: 'General', grid: 'Grid', solar: 'Solar panels', battery: 'Battery', home: 'Home', devices: 'Devices', rest: 'Other (unmeasured consumption)', advanced: 'Advanced',
    importa: 'Fill from the Energy dashboard', importa_ajuda: 'Takes grid, solar, battery and devices from the Home Assistant Energy dashboard. Replaces the current sources and devices.',
    importat: 'Done: {n} devices imported.', sense_energia: 'The Energy dashboard has no grid or solar source with a power sensor.', error: 'Could not read the Energy dashboard.',
    afegeix: 'Add a device', amunt: 'Up', avall: 'Down', treu: 'Remove', aparell: 'Device',
    title: 'Title', layout: 'Layout', vertical: 'Vertical (phone)', horizontal: 'Horizontal (wide screen)', language: 'Language', auto: 'Home Assistant’s',
    hide_inactive_devices: 'Hide devices that are off',
    hide_below_watts: 'Treat as off below (W)',
    entity: 'Power sensor (W or kW)', invert: 'Invert sign', energy: 'Energy sensor (kWh) for the today view',
    grid_entity: 'Grid power (positive = importing)', price: 'Import price (per kWh)', price_export: 'Export price (per kWh)',
    period_entity: 'Tariff period sensor (P1/P2/P3)', period_attribute: 'Period attribute (if not the state)', energy_in: 'Energy imported (kWh)', energy_out: 'Energy exported (kWh)',
    solar_entity: 'Total solar power', parts: 'Solar strings (optional)', solar_energy: 'Energy produced (kWh)',
    battery_entity: 'Battery power (positive = discharging)', soc: 'State of charge', capacity: 'Capacity (kWh)', bat_in: 'Energy charged (kWh)', bat_out: 'Energy discharged (kWh)',
    home_entity: 'Total home consumption (optional; needed for “Other”)',
    rest_show: 'Show “Other”', name: 'Name', icon: 'Icon', color: 'Colour (#RRGGBB)', surplus: 'Glows when there is spare solar', surplus_min: 'Minimum spare power to glow (W)',
    max_watts: 'Power at full dot speed (W)', width_watts: 'Power at thickest line (W)', surplus_watts: 'Default minimum spare power to glow (W)', surplus_battery_soc: 'Count battery charging as spare from (%)',
    kw_threshold: 'Show kW from (W)', kw_decimals: 'kW decimals', w_decimals: 'W decimals', kwh_decimals: 'kWh decimals', currency: 'Currency',
  },
};

const SENSOR = { entity: { domain: 'sensor' } };
const SENSORS = { entity: { domain: 'sensor', multiple: true } };
const NUM = (min, max, step = 1) => ({ number: { min, max, step, mode: 'box' } });
const BOOL = { boolean: {} };
const TEXT = { text: {} };
const net = (o) => {
  // Treu les claus buides perquè el YAML quedi net
  const r = {};
  for (const [k, v] of Object.entries(o || {})) {
    if (v === undefined || v === null || v === '' || v === false || (Array.isArray(v) && !v.length)) continue;
    r[k] = v;
  }
  return r;
};

class WatiuFluxCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = JSON.parse(JSON.stringify(config || {}));
    this._pinta();
  }

  set hass(hass) {
    this._hass = hass;
    for (const f of this.querySelectorAll('ha-form')) f.hass = hass;
    if (!this._fet) this._pinta();
  }

  connectedCallback() { this._carrega(); }

  // ha-form i els selectors no sempre estan carregats: es carreguen obrint l'editor d'una targeta del sistema
  async _carrega() {
    if (!customElements.get('ha-form') && window.loadCardHelpers) {
      try {
        const h = await window.loadCardHelpers();
        const c = await h.createCardElement({ type: 'entities', entities: [] });
        if (c && c.constructor.getConfigElement) await c.constructor.getConfigElement();
      } catch (e) { /* continuem igualment */ }
    }
    await customElements.whenDefined('ha-form');
    this._llest = true;
    this._pinta();
  }

  _l(k, v) {
    const lang = idioma(this._config && this._config.language, this._hass && this._hass.locale && this._hass.locale.language, this._hass && this._hass.language);
    const s = (ETIQUETES[lang] || ETIQUETES.en)[k] || ETIQUETES.en[k] || k;
    return v ? omple(s, v) : s;
  }

  _envia() {
    this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: this._config }, bubbles: true, composed: true }));
  }

  // Dades planes per a cada formulari, i com tornar-les a la configuració
  _seccions() {
    const c = this._config, e = c.entities || {};
    const g = e.grid || {}, s = e.solar || {}, b = e.battery || {}, h = e.home || {};
    const per = g.period || {};
    const llista = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
    const una = (v) => (Array.isArray(v) ? v[0] : v);
    return [
      {
        clau: 'general', obert: true,
        dades: { title: c.title, layout: c.layout || 'horizontal', language: c.language || 'auto', hide_inactive_devices: !!c.hide_inactive_devices, hide_below_watts: c.hide_below_watts },
        esquema: [
          { name: 'title', selector: TEXT },
          { name: 'layout', selector: { select: { mode: 'dropdown', options: [{ value: 'vertical', label: this._l('vertical') }, { value: 'horizontal', label: this._l('horizontal') }] } } },
          { name: 'language', selector: { select: { mode: 'dropdown', options: [{ value: 'auto', label: this._l('auto') }, { value: 'ca', label: 'Català' }, { value: 'es', label: 'Español' }, { value: 'en', label: 'English' }] } } },
          { name: 'hide_inactive_devices', selector: BOOL },
          { name: 'hide_below_watts', selector: NUM(1, 500, 1) },
        ],
        desa: (d) => {
          Object.assign(c, net({ title: d.title, layout: d.layout, hide_inactive_devices: d.hide_inactive_devices }));
          if (!d.title) delete c.title;
          if (!d.hide_inactive_devices) delete c.hide_inactive_devices;
          if (d.hide_below_watts && d.hide_below_watts !== 1) c.hide_below_watts = d.hide_below_watts; else delete c.hide_below_watts;
          if (d.language && d.language !== 'auto') c.language = d.language; else delete c.language;
        },
      },
      {
        clau: 'grid',
        dades: { grid_entity: g.entity, invert: !!g.invert, price: g.price, price_export: g.price_export, period_entity: per.entity || (typeof g.period === 'string' ? g.period : undefined), period_attribute: per.attribute, energy_in: una(g.energy_in), energy_out: una(g.energy_out) },
        esquema: [
          { name: 'grid_entity', selector: SENSOR }, { name: 'invert', selector: BOOL },
          { name: 'price', selector: SENSOR }, { name: 'price_export', selector: SENSOR },
          { name: 'period_entity', selector: SENSOR }, { name: 'period_attribute', selector: TEXT },
          { name: 'energy_in', selector: SENSOR }, { name: 'energy_out', selector: SENSOR },
        ],
        desa: (d) => {
          const o = { ...g, entity: d.grid_entity, invert: d.invert, price: d.price, price_export: d.price_export, energy_in: d.energy_in, energy_out: d.energy_out };
          o.period = d.period_entity ? net({ entity: d.period_entity, attribute: d.period_attribute }) : undefined;
          // Si la configuració tenia llistes d'energia, es conserven mentre no es toqui el primer valor
          if (Array.isArray(g.energy_in) && g.energy_in[0] === d.energy_in) o.energy_in = g.energy_in;
          if (Array.isArray(g.energy_out) && g.energy_out[0] === d.energy_out) o.energy_out = g.energy_out;
          this._posaEnt('grid', net(o));
        },
      },
      {
        clau: 'solar',
        dades: { solar_entity: s.entity, invert: !!s.invert, parts: (s.parts || []).map((p) => p.entity), solar_energy: llista(s.energy) },
        esquema: [
          { name: 'solar_entity', selector: SENSOR }, { name: 'invert', selector: BOOL },
          { name: 'parts', selector: SENSORS }, { name: 'solar_energy', selector: SENSORS },
        ],
        desa: (d) => {
          const parts = (d.parts || []).map((id) => {
            const ant = (s.parts || []).find((p) => p.entity === id);
            return ant || { entity: id };
          });
          const en = d.solar_energy || [];
          this._posaEnt('solar', net({ ...s, entity: d.solar_entity, invert: d.invert, parts, energy: en.length === 1 ? en[0] : en }));
        },
      },
      {
        clau: 'battery',
        dades: { battery_entity: b.entity, invert: !!b.invert, soc: b.soc, capacity: b.capacity, bat_in: una(b.energy_in), bat_out: una(b.energy_out) },
        esquema: [
          { name: 'battery_entity', selector: SENSOR }, { name: 'invert', selector: BOOL },
          { name: 'soc', selector: SENSOR }, { name: 'capacity', selector: NUM(0, 200, 0.1) },
          { name: 'bat_in', selector: SENSOR }, { name: 'bat_out', selector: SENSOR },
        ],
        desa: (d) => this._posaEnt('battery', net({ ...b, entity: d.battery_entity, invert: d.invert, soc: d.soc, capacity: d.capacity, energy_in: d.bat_in, energy_out: d.bat_out })),
      },
      {
        clau: 'home',
        dades: { home_entity: h.entity },
        esquema: [{ name: 'home_entity', selector: SENSOR }],
        desa: (d) => this._posaEnt('home', net({ ...h, entity: d.home_entity })),
      },
      {
        clau: 'rest',
        dades: { rest_show: c.rest !== false, name: (c.rest && c.rest.name) || '', icon: c.rest && c.rest.icon, color: c.rest && c.rest.color },
        esquema: [{ name: 'rest_show', selector: BOOL }, { name: 'name', selector: TEXT }, { name: 'icon', selector: { icon: {} } }, { name: 'color', selector: TEXT }],
        desa: (d) => {
          if (!d.rest_show) c.rest = false;
          else {
            const r = net({ name: d.name, icon: d.icon, color: d.color });
            if (Object.keys(r).length) c.rest = r; else delete c.rest;
          }
        },
      },
      {
        clau: 'advanced',
        dades: {
          max_watts: c.max_watts, width_watts: c.width_watts, surplus_watts: c.surplus_watts, surplus_battery_soc: c.surplus_battery_soc,
          kw_threshold: c.kw_threshold, kw_decimals: c.kw_decimals, w_decimals: c.w_decimals, kwh_decimals: c.kwh_decimals, currency: c.currency,
        },
        esquema: [
          { name: 'max_watts', selector: NUM(100, 20000, 100) }, { name: 'width_watts', selector: NUM(100, 30000, 100) },
          { name: 'surplus_watts', selector: NUM(0, 10000, 50) }, { name: 'surplus_battery_soc', selector: NUM(0, 100, 5) },
          { name: 'kw_threshold', selector: NUM(0, 100000, 100) }, { name: 'kw_decimals', selector: NUM(0, 3) },
          { name: 'w_decimals', selector: NUM(0, 2) }, { name: 'kwh_decimals', selector: NUM(0, 3) }, { name: 'currency', selector: TEXT },
        ],
        desa: (d) => {
          for (const k of ['max_watts', 'width_watts', 'surplus_watts', 'surplus_battery_soc', 'kw_threshold', 'kw_decimals', 'w_decimals', 'kwh_decimals', 'currency']) {
            if (d[k] === undefined || d[k] === null || d[k] === '') delete c[k]; else c[k] = d[k];
          }
        },
      },
    ];
  }

  _posaEnt(k, v) {
    const e = { ...(this._config.entities || {}) };
    if (Object.keys(v).length) e[k] = v; else delete e[k];
    this._config.entities = e;
  }

  _form(dades, esquema, enCanvi) {
    const f = document.createElement('ha-form');
    f.hass = this._hass;
    f.data = dades;
    f.schema = esquema;
    f.computeLabel = (x) => this._l(x.name);
    f.addEventListener('value-changed', (ev) => { ev.stopPropagation(); enCanvi(ev.detail.value); this._envia(); });
    return f;
  }

  _panell(titol, obert) {
    const p = document.createElement('ha-expansion-panel');
    p.setAttribute('outlined', '');
    p.header = titol;
    if (obert) p.expanded = true;
    return p;
  }

  _pinta() {
    if (!this._llest || !this._hass || !this._config) return;
    // Si ja està dibuixat, només s'actualitzen les dades (així no es perd el focus mentre s'escriu)
    if (this._fet && this._forms) {
      const sec = this._seccions();
      sec.forEach((s, i) => { this._forms[i].data = s.dades; this._forms[i]._desa = s.desa; });
      if ((this._config.devices || []).length === this._nDev) {
        (this._config.devices || []).forEach((d, i) => { if (this._devForms[i]) this._devForms[i].data = this._dadesDev(d); });
        return;
      }
    }
    this._fet = true;
    this.innerHTML = `
      <style>
        .w-ed { display: flex; flex-direction: column; gap: 12px; }
        .w-ed ha-expansion-panel { --expansion-panel-content-padding: 0 12px 12px; }
        .w-imp { border: 1px solid var(--divider-color); border-radius: 12px; padding: 12px; }
        .w-imp p { margin: 6px 0 0; font-size: 0.9em; color: var(--secondary-text-color); }
        .w-imp .w-msg { color: var(--primary-color); }
        .w-btn { font: inherit; font-size: 0.9em; padding: 6px 12px; border-radius: 8px; border: 1px solid var(--divider-color); background: var(--secondary-background-color, transparent); color: var(--primary-text-color); cursor: pointer; }
        .w-btn.prim { background: var(--primary-color); border-color: var(--primary-color); color: var(--text-primary-color, #fff); }
        .w-btn:disabled { opacity: .4; cursor: default; }
        .w-dev { display: flex; flex-direction: column; gap: 8px; }
        .w-fila { display: flex; gap: 6px; justify-content: flex-end; margin-top: 4px; }
      </style>
      <div class="w-ed">
        <div class="w-imp">
          <button class="w-btn prim" type="button">${this._l('importa')}</button>
          <p>${this._l('importa_ajuda')}</p>
          <p class="w-msg"></p>
        </div>
      </div>`;
    const arrel = this.querySelector('.w-ed');
    const msg = this.querySelector('.w-msg');
    this.querySelector('.w-imp button').addEventListener('click', async () => {
      msg.textContent = '…';
      try {
        const des = await configDesDEnergia(this._hass);
        if (!des) { msg.textContent = this._l('sense_energia'); return; }
        this._config = { ...this._config, entities: { ...des.entities, ...(this._config.entities && this._config.entities.home ? { home: this._config.entities.home } : {}) }, devices: des.devices };
        this._fet = false;
        this._envia();
        this._pinta();
        this.querySelector('.w-msg').textContent = this._l('importat', { n: des.devices.length });
      } catch (e) {
        msg.textContent = this._l('error');
      }
    });

    this._forms = [];
    const secs = this._seccions();
    secs.forEach((s, i) => {
      const p = this._panell(this._l(s.clau), s.obert);
      const f = this._form(s.dades, s.esquema, (v) => { f._desa(v); });
      f._desa = s.desa;
      p.appendChild(f);
      this._forms.push(f);
      arrel.appendChild(p);
      // Els aparells van just després de la casa
      if (s.clau === 'home') arrel.appendChild(this._panellAparells());
    });
  }

  _dadesDev(d) {
    return { entity: d.entity, name: d.name, icon: d.icon, color: d.color, energy: d.energy, invert: !!d.invert, surplus: !!d.surplus, surplus_min: d.surplus_min };
  }

  _panellAparells() {
    const devs = this._config.devices || [];
    this._nDev = devs.length;
    this._devForms = [];
    const p = this._panell(`${this._l('devices')} (${devs.length})`, !!this._obertDev);
    const caixa = document.createElement('div');
    caixa.className = 'w-dev';
    const esquema = [
      { name: 'entity', selector: SENSOR }, { name: 'name', selector: TEXT },
      { name: 'icon', selector: { icon: {} } }, { name: 'color', selector: TEXT },
      { name: 'energy', selector: SENSOR }, { name: 'invert', selector: BOOL },
      { name: 'surplus', selector: BOOL }, { name: 'surplus_min', selector: NUM(0, 20000, 50) },
    ];
    const mou = (i, j) => {
      const l = [...(this._config.devices || [])];
      const [x] = l.splice(i, 1);
      if (j !== null) l.splice(j, 0, x);
      this._config.devices = l;
      this._obertDev = true; this._fet = false; this._envia(); this._pinta();
    };
    devs.forEach((d, i) => {
      const nom = d.name || (this._hass.states[d.entity] && this._hass.states[d.entity].attributes.friendly_name) || d.entity || `${this._l('aparell')} ${i + 1}`;
      const sub = this._panell(nom, false);
      const f = this._form(this._dadesDev(d), esquema, (v) => {
        const l = [...(this._config.devices || [])];
        const o = net({ ...l[i], ...v });
        if (!v.surplus) delete o.surplus_min;
        l[i] = o;
        this._config.devices = l;
      });
      this._devForms.push(f);
      sub.appendChild(f);
      const fila = document.createElement('div');
      fila.className = 'w-fila';
      const btn = (text, fn, off) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'w-btn'; b.textContent = text; b.disabled = !!off; b.addEventListener('click', fn); fila.appendChild(b); };
      btn(`↑ ${this._l('amunt')}`, () => mou(i, i - 1), i === 0);
      btn(`↓ ${this._l('avall')}`, () => mou(i, i + 1), i === devs.length - 1);
      btn(`✕ ${this._l('treu')}`, () => mou(i, null));
      sub.appendChild(fila);
      caixa.appendChild(sub);
    });
    const afegeix = document.createElement('button');
    afegeix.type = 'button';
    afegeix.className = 'w-btn';
    afegeix.textContent = `+ ${this._l('afegeix')}`;
    afegeix.addEventListener('click', () => {
      this._config.devices = [...(this._config.devices || []), {}];
      this._obertDev = true; this._fet = false; this._pinta();
    });
    caixa.appendChild(afegeix);
    p.appendChild(caixa);
    return p;
  }
}

if (!customElements.get('watiu-flux-card')) {
  customElements.define('watiu-flux-card', WatiuFluxCard);
  if (!customElements.get('watiu-flux-card-editor')) customElements.define('watiu-flux-card-editor', WatiuFluxCardEditor);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'watiu-flux-card', name: 'Watiu Flux Card', description: TEXTOS[idioma(navigator.language)].desc, documentationURL: 'https://github.com/jotzaile/watiu-flux-card' });
  console.info(`%c WATIU-FLUX-CARD %c ${VERSIO} `, 'background:#1F2A24;color:#E0A526', 'background:#E0A526;color:#1F2A24');
}
