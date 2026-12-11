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
 */
const VERSIO = '0.4.1';

const COLORS = { solar: '#FF9800', grid: '#A280DB', battery: '#F06292', home: '#FF9800', rest: '#7F8C8D' };
const ICONS = { solar: 'mdi:solar-power-variant', grid: 'mdi:transmission-tower', battery: 'mdi:home-battery', home: 'mdi:home', rest: 'mdi:help-circle-outline' };
const PERIODES = { P1: ['#D2553A', 'Punta'], P2: ['#E0A526', 'Pla'], P3: ['#3E8E6A', 'Vall'] };
const R = 42, RH = 46, PAS = 135, Y_DALT = 95, Y_MIG = 230, Y_BAIX = 365, X_XARXA = 75, X_SOL = 210, X_CASA = 345;
const DUR_MIN = 0.75, DUR_MAX = 6;

const nf = (v, d = 1) => v.toLocaleString('ca', { maximumFractionDigits: d, minimumFractionDigits: 0 });
const fmt = (w) => {
  const a = Math.abs(w);
  return a >= 1000 ? `${nf(a / 1000)} kW` : `${Math.round(a)} W`;
};
const fmtKwh = (k) => `${nf(k, k < 10 ? 1 : 0)} kWh`;
const fmtH = (h) => (h >= 1 ? `${nf(h)} h` : `${Math.round(h * 60)} min`);

class WatiuFluxCard extends HTMLElement {
  setConfig(config) {
    if (!config || !config.entities || (!config.entities.solar && !config.entities.grid)) {
      throw new Error('Cal definir com a mínim entities.grid o entities.solar');
    }
    const devices = [...(config.devices || [])];
    const restCfg = config.rest === false ? null : { name: 'Resta', icon: ICONS.rest, color: COLORS.rest, ...(config.rest || {}) };
    if (restCfg && config.entities.home && config.entities.home.entity) devices.push({ ...restCfg, _rest: true });
    this._config = { max_watts: 2000, width_watts: 6000, surplus_watts: 300, surplus_battery_soc: 80, hide_inactive_devices: false, ...config, devices };
    this._mode = 'ara';
    this._kwh = null;
    this._built = false;
    if (this._hass) this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  // Atura o reprèn el moviment de les boletes (per exemple, per a un botó de pausa)
  set paused(v) { this._pausa = !!v; }
  get paused() { return !!this._pausa; }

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

  // Posicions dels nodes i camins (origen -> destí) segons el disseny
  _geometria() {
    const devs = this._config.devices;
    const n = devs.length;
    const camins = {};
    const corba = (sx, sy, ex, ey) => `M${sx.toFixed(1)} ${sy.toFixed(1)} C${(sx + (ex - sx) * 0.5).toFixed(1)} ${sy.toFixed(1)} ${ex} ${(sy + (ey - sy) * 0.5).toFixed(1)} ${ex} ${ey}`;

    if (this._config.layout === 'vertical') {
      const X = [95, 260, 425], YT = 75, YC = 225, Y0 = 375, PASV = 150;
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
        xarxa_bat: `M${X[0] + 15} ${YT + R - 3} C${X[0] + 80} ${YT + 95} ${X[2] - 80} ${YT + 95} ${X[2] - 15} ${YT + R - 3}`,
      });
      const dev = devs.map((d, i) => {
        const fila = Math.floor(i / 3), x = X[i % 3], y = Y0 + fila * PASV;
        const top = y - R, sy = YC + RH;
        if (fila === 0) {
          camins[`dev${i}`] = x === X[1] ? `M${x} ${sy} L${x} ${top}` : corba(X[1], sy, x, top);
        } else {
          // passa pel buit entre columnes per no travessar la fila de dalt
          const gx = x > X[1] ? (X[1] + X[2]) / 2 : (X[0] + X[1]) / 2;
          const yb = Y0 + (fila - 1) * PASV + R + 20;
          camins[`dev${i}`] = `M${X[1]} ${sy} C${X[1]} ${sy + 30} ${gx} ${sy + 20} ${gx} ${sy + 60} L${gx} ${yb} C${gx} ${yb + 25} ${x} ${top - 25} ${x} ${top}`;
        }
        return { ...d, x, y, dalt: false };
      });
      return { amp: 520, alt, nodes, dev, camins };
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
      camins[`dev${i}`] = x === X_CASA ? `M${X_CASA} ${sy.toFixed(1)} L${X_CASA} ${ey}` : corba(sx, sy, x, ey);
      return { ...d, x, y, dalt };
    });
    return { amp, alt: 460, nodes, dev, camins };
  }

  _build() {
    const ent = this._config.entities;
    const { amp, alt, nodes: pos, dev, camins } = this._geometria();
    this._geo = { amp, alt, dev };
    const pc = (x) => `${(x / amp) * 100}%`;
    const pcy = (y) => `${(y / alt) * 100}%`;
    const colorCami = (k) => k.startsWith('dev') ? (dev[+k.slice(3)].color || '#5DADE2')
      : k.startsWith('sol') ? COLORS.solar : k.startsWith('bat') ? COLORS.battery : COLORS.grid;

    const nodes = [];
    const node = (clau, x, y, r, color, icona, etiqueta, entitat, etiquetaDalt) => nodes.push(`
      <div class="node" data-k="${clau}" data-e="${entitat || ''}" style="left:${pc(x - r)};top:${pcy(y - r)};width:${pc(2 * r)};height:${pcy(2 * r)};--c:${color};border-color:${color}">
        <ha-icon icon="${icona}" style="color:${color}"></ha-icon>
        <span class="extra" data-x="${clau}"></span>
        <span class="valor" data-v="${clau}"></span>
        <span class="sub" data-s="${clau}"></span>
      </div>
      ${etiqueta ? `<div class="etiq" data-l="${clau}" style="left:${pc(x - 64)};width:${pc(128)};top:${pcy(etiquetaDalt ? y - r - 30 : y + r + 8)}">${etiqueta}</div>` : ''}`);

    if (ent.solar) node('solar', pos.solar.x, pos.solar.y, R, COLORS.solar, ent.solar.icon || ICONS.solar, ent.solar.name || 'Sol', ent.solar.entity, !!pos.solar.dalt);
    if (ent.grid) node('grid', pos.grid.x, pos.grid.y, R, COLORS.grid, ent.grid.icon || ICONS.grid, ent.grid.name || 'Xarxa', ent.grid.entity, !!pos.grid.dalt);
    if (ent.battery) node('battery', pos.battery.x, pos.battery.y, R, COLORS.battery, ent.battery.icon || ICONS.battery, ent.battery.name || 'Bateria', ent.battery.entity, !!pos.battery.dalt);
    node('home', pos.home.x, pos.home.y, RH, COLORS.home, (ent.home && ent.home.icon) || ICONS.home, '', ent.home && ent.home.entity, false);
    dev.forEach((d, i) => node(`dev${i}`, d.x, d.y, R, d.color || '#5DADE2', d.icon || 'mdi:flash', d.name || '', d._rest ? '' : d.entity, d.dalt));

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
        .titol { font-size: 1.1em; font-weight: 500; }
        .mode { font-size: .85em; color: var(--secondary-text-color); cursor: pointer; border: 1px solid var(--divider-color, #444); border-radius: 999px; padding: 2px 10px; white-space: nowrap; }
        .tela { position: relative; width: 100%; aspect-ratio: ${amp} / ${alt}; container-type: inline-size; cursor: pointer; }
        .tela > svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
        path { transition: opacity .4s, stroke-width .6s; }
        .node { position: absolute; box-sizing: border-box; border: 3px solid; border-radius: 50%;
          display: flex; flex-direction: column; align-items: center; justify-content: center;
          background: var(--card-background-color, #1c1c1c); line-height: 1.1; transition: box-shadow .4s, opacity .4s; }
        .node[data-e]:not([data-e=""]) { cursor: pointer; }
        .node ha-icon { --mdc-icon-size: max(14px, ${cq(20)}); }
        .valor { font-size: max(10px, ${cq(14)}); font-weight: 600; color: var(--primary-text-color); white-space: nowrap; }
        .extra, .sub { font-size: max(8px, ${cq(10)}); color: var(--secondary-text-color); white-space: nowrap; }
        .extra:empty, .sub:empty { display: none; }
        .etiq { position: absolute; text-align: center; font-size: max(10px, ${cq(13)}); color: var(--secondary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .node.inactiu, .node.inactiu + .etiq { opacity: .45; }
        .node.amagat, .node.amagat + .etiq { display: none; }
        .node.convida { opacity: 1; animation: convida 2.4s ease-in-out infinite; }
        .node.convida + .etiq { opacity: 1; color: var(--primary-text-color); }
        @keyframes convida { 0%, 100% { box-shadow: 0 0 0 0 transparent; } 50% { box-shadow: 0 0 ${cq(16)} ${cq(3)} var(--c); } }
      </style>
      <ha-card>
        <div class="cap">
          <span class="titol">${this._config.title || ''}</span>
          <span class="mode" title="Canvia entre la potència d’ara i l’energia d’avui"></span>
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
    if (!this._built) this._build();
    if (this._mode === 'avui') { this._renderAvui(); return; }
    const ent = this._config.entities;
    const s = Math.max(0, ent.solar ? this._w(ent.solar.entity, ent.solar.invert) : 0);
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
    const dw = this._geo.dev.map((d) => (d._rest ? 0 : Math.max(0, this._w(d.entity, d.invert))));
    const ri = this._geo.dev.findIndex((d) => d._rest);
    if (ri >= 0) dw[ri] = Math.max(0, casa - dw.reduce((a, v) => a + v, 0));

    const flux = { sol_casa: [s2h, false], sol_bat: [s2b, false], sol_xarxa: [s2g, false],
      xarxa_casa: [g2h, false], bat_casa: [b2h, false], xarxa_bat: [g2b > 0 ? g2b : b2g, g2b <= 0] };
    dw.forEach((w, i) => { flux[`dev${i}`] = [w, false]; });
    this._pinta(flux, true);

    // Xarxa: franja de la tarifa i cost en directe
    const gr = ent.grid || {};
    let colorXarxa = COLORS.grid, franja = '';
    if (gr.period) {
      const ps = this._hass.states[gr.period.entity || gr.period];
      const p = ps && (gr.period.attribute ? ps.attributes[gr.period.attribute] : ps.state);
      if (PERIODES[p]) [colorXarxa, franja] = PERIODES[p];
    }
    let cost = '';
    if (imp >= 1 && gr.price && this._num(gr.price) != null) cost = `${nf((imp / 1000) * this._num(gr.price), 2)} €/h`;
    else if (exp >= 1 && gr.price_export && this._num(gr.price_export) != null) cost = `+${nf((exp / 1000) * this._num(gr.price_export), 2)} €/h`;
    this._posa('grid', `${exp > imp ? '← ' : imp > 0 ? '→ ' : ''}${fmt(exp > imp ? exp : imp)}`, franja, cost, exp < 1 && imp < 1);
    const nx = this._node('grid');
    if (nx) { nx.style.borderColor = colorXarxa; nx.style.setProperty('--c', colorXarxa); nx.querySelector('ha-icon').style.color = colorXarxa; }

    // Sol, amb el detall de cada inversor
    const parts = ((ent.solar && ent.solar.parts) || []).map((p) => nf(Math.max(0, this._w(p.entity, p.invert)) / 1000));
    this._posa('solar', fmt(s), '', s >= 1 && parts.length > 1 ? parts.join(' + ') : '', s < 1);

    // Bateria: nivell i autonomia
    if (ent.battery) {
      const soc = this._num(ent.battery.soc);
      let sub = '';
      if (soc != null && ent.battery.capacity) {
        const kwh = (ent.battery.capacity * soc) / 100;
        if (dis >= 50) sub = `buida ${fmtH(kwh / (dis / 1000))}`;
        else if (chg >= 50) sub = `plena ${fmtH((ent.battery.capacity - kwh) / (chg / 1000))}`;
      }
      this._posa('battery', `${chg > dis ? '↓ ' : dis > 0 ? '↑ ' : ''}${fmt(Math.max(chg, dis))}`, soc != null ? `${Math.round(soc)} %` : '', sub, chg < 1 && dis < 1);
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
      nh.title = `Sol ${Math.round(a)} % · Bateria ${Math.round(bb - a)} % · Xarxa ${Math.round(100 - bb)} %`;
      if (bb >= 1) propi = `${Math.round(bb)} % propi`;
    }
    this._posa('home', fmt(casa), '', propi, false);

    // Aparells; els marcats «surplus» es ressalten quan sobra prou sol per engegar-los.
    // Disponible = el sol que es ven + el que carrega la bateria, si ja és prou plena.
    const sobra = exp >= this._config.surplus_watts;
    const socAra = ent.battery ? this._num(ent.battery.soc) : null;
    const bateriaPlena = socAra != null && socAra >= this._config.surplus_battery_soc;
    const disponible = s2g + (bateriaPlena ? s2b : 0);
    this._geo.dev.forEach((d, i) => {
      const w = dw[i];
      this._posa(`dev${i}`, fmt(w), '', '', w < 1);
      const el = this._node(`dev${i}`);
      if (!el) return;
      el.classList.toggle('amagat', this._config.hide_inactive_devices && w < 1 && !d._rest);
      const cal = d.surplus_min != null ? d.surplus_min : this._config.surplus_watts;
      el.classList.toggle('convida', !!d.surplus && w < 1 && disponible >= cal);
    });
    this._capcalera(sobra ? `Sobren ${fmt(exp)}` : 'Ara');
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
    this._geo.dev.forEach((d, i) => { const el = this._node(`dev${i}`); if (el) el.classList.remove('convida'); });
    if (!k || k.error) {
      this._capcalera(k && k.error ? 'Sense dades d’avui' : 'Carregant…');
      return;
    }
    const v = (x) => (x == null ? 0 : Math.max(0, x));
    const sol = v(k.solar), comp = v(k.grid_in), venut = v(k.grid_out), carr = v(k.bat_in), desc = v(k.bat_out);
    const casa = Math.max(0, sol + comp + desc - venut - carr);
    this._posa('solar', fmtKwh(sol), '', '', sol < 0.05);
    this._posa('grid', fmtKwh(comp), '', venut >= 0.05 ? `venut ${nf(venut)}` : '', comp < 0.05 && venut < 0.05);
    this._posa('battery', `↓ ${fmtKwh(carr)}`, '', `↑ ${fmtKwh(desc)}`, carr < 0.05 && desc < 0.05);
    this._posa('home', fmtKwh(casa), '', casa > 0 ? `${Math.round((Math.min(casa, Math.max(0, sol - venut - carr) + desc) / casa) * 100)} % propi` : '', false);
    let mesurat = 0;
    this._geo.dev.forEach((d, i) => { if (!d._rest) mesurat += v(k[`dev${i}`]); });
    this._geo.dev.forEach((d, i) => {
      const e = d._rest ? Math.max(0, casa - mesurat) : v(k[`dev${i}`]);
      this._posa(`dev${i}`, d.energy || d._rest ? fmtKwh(e) : '–', '', '', e < 0.05);
      const c = this._camins[`dev${i}`];
      if (c) { c.path.style.opacity = e >= 0.05 ? 1 : 0.15; c.path.setAttribute('stroke-width', this._gruix(e * 400)); }
    });
    this._capcalera('Avui');
  }

  _node(k) { return this.shadowRoot.querySelector(`.node[data-k="${k}"]`); }

  _posa(k, valor, extra, sub, inactiu) {
    const el = this._node(k);
    if (!el) return;
    el.querySelector('.valor').textContent = valor;
    el.querySelector('.extra').textContent = extra || '';
    el.querySelector('.sub').textContent = sub || '';
    el.classList.toggle('inactiu', !!inactiu);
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
    if (m) m.textContent = `${text} · ${this._mode === 'ara' ? 'veure avui' : 'veure ara'}`;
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

if (!customElements.get('watiu-flux-card')) {
  customElements.define('watiu-flux-card', WatiuFluxCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'watiu-flux-card', name: 'Watiu Flux Card', description: 'Flux d’energia amb tants aparells com vulguis.', documentationURL: 'https://watiu.cat' });
  console.info(`%c WATIU-FLUX-CARD %c ${VERSIO} `, 'background:#1F2A24;color:#E0A526', 'background:#E0A526;color:#1F2A24');
}
