(async function () {
  const R = await (await fetch('dados/rede.json')).json();
  const NODE = R.nodes, FE = R.feeders;
  const feIdx = {}; FE.forEach((f, i) => feIdx[f.id] = i);
  const CINZA = '#9e9e9e';

  const map = L.map('mapa', { preferCanvas: true, zoomSnap: 0.5 }).setView([-19.81, -43.17], 13);
  const osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(map);
  const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    { maxZoom: 19, attribution: 'Esri World Imagery' });
  L.control.layers({ 'Mapa': osm, 'Satelite': sat }, null, { position: 'topright' }).addTo(map);
  const canvas = L.canvas({ padding: 0.3 });

  // grafo: arestas de linha sempre fechadas, chaves conforme estado
  const adj = NODE.map(() => []);
  R.links.forEach((l, i) => { adj[l.u].push([l.v, -1]); adj[l.v].push([l.u, -1]); });
  R.switches.forEach((s, i) => { adj[s.u].push([s.v, i]); adj[s.v].push([s.u, i]); s.estado = s.fechada; });

  const ehBarra = new Uint8Array(NODE.length); R.bus.forEach(n => ehBarra[n] = 1);
  function bfs(fontes, bloqueiaBarra, vivo) {
    const own = new Int16Array(NODE.length).fill(-1);
    const q = [];
    fontes.forEach(([n, id]) => { if (own[n] < 0) { own[n] = id; q.push(n); } });
    for (let h = 0; h < q.length; h++) {
      const n = q[h];
      for (const [m, si] of adj[n]) {
        if (own[m] >= 0) continue;
        if (si >= 0 && !R.switches[si].estado) continue;
        if (bloqueiaBarra && ehBarra[m]) continue;
        if (vivo && vivo[m] < 0) continue;
        own[m] = own[n]; q.push(m);
      }
    }
    return own;
  }
  // 1) o que recebe tensao da barra da SE; 2) de qual alimentador (origem) cada no depende
  function energizar() {
    const vivo = bfs(R.seeds.map(n => [n, 0]), false, null);
    const fontes = FE.map((f, i) => [f.src, i]).filter(([n]) => vivo[n] >= 0);
    (R.ext || []).forEach(e => fontes.push([e.n, feIdx[e.f]]));  // interligacao externa assumida no estado normal
    return bfs(fontes, true, vivo);
  }

  // trechos
  const visivel = FE.map(() => true);
  const polys = [];
  R.links.forEach(l => {
    if (l.h) { polys.push(null); return; }
    const p = L.polyline(l.c.map(c => [c[1], c[0]]), { renderer: canvas, interactive: false, weight: 4, color: '#000' });
    p.addTo(map); polys.push(p);
  });

  // chaves: um simbolo por TIP_UNID (Manual da BDGD), desenhado em SVG
  R.switches.forEach(s => { s.fechada0 = s.fechada; });
  function simbolo(s, estado) {
    const f = estado, ink = f ? '#fff' : '#d00', bg = f ? '#222' : '#fff', bd = f ? '#222' : '#d00', sw = f ? 1 : 2;
    const t = s.tip;
    const svg = (w, h, corpo) => `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">${corpo}</svg>`;
    const txt = (x, y, c, sz) => `<text x="${x}" y="${y}" text-anchor="middle" font-family="monospace" font-weight="bold" font-size="${sz || 9}" fill="${ink}">${c}</text>`;
    if (t === '32') return { w: 34, h: 16, html: `<div class="ic-r ${f ? 'f' : 'a'}">[ R ]</div>` };
    if (t === '29' || t === '30' || t === '53') return { w: 34, h: 16, html: `<div class="ic-r ${f ? 'f' : 'a'}">[ D ]</div>` };
    if (['22', '23', '24', '25', '26', '46'].includes(t))
      return { w: 16, h: 10, html: svg(16, 10, `<rect x="1" y="1" width="14" height="8" rx="1" fill="${bg}" stroke="${bd}" stroke-width="${sw}"/><line x1="3" y1="5" x2="13" y2="5" stroke="${f ? '#fff' : '#d00'}" stroke-width="1"/>`) };
    if (t === '27') return { w: 20, h: 12, html: svg(20, 12, `<rect x="1" y="1" width="18" height="10" rx="1" fill="${bg}" stroke="${bd}" stroke-width="${sw}"/>${txt(10, 9, 'FR', 8)}`) };
    if (t === '19' || t === '31') {
      const lamina = f ? '<line x1="3" y1="9" x2="17" y2="9"' : '<line x1="3" y1="9" x2="15" y2="2"';
      return { w: 20, h: 12, html: svg(20, 12, `${lamina} stroke="${f ? '#222' : '#d00'}" stroke-width="2.4"/><circle cx="3" cy="9" r="2.3" fill="#fff" stroke="${f ? '#222' : '#d00'}" stroke-width="1.5"/><circle cx="17" cy="9" r="2.3" fill="#fff" stroke="${f ? '#222' : '#d00'}" stroke-width="1.5"/>`) };
    }
    if (t === '16') return { w: 16, h: 16, html: svg(16, 16, `<circle cx="8" cy="8" r="7" fill="${bg}" stroke="${bd}" stroke-width="${sw}"/>${txt(8, 11.5, 'G')}`) };
    if (t === '33' || t === '34')
      return { w: 18, h: 18, html: svg(18, 18, `<polygon points="9,1 17,9 9,17 1,9" fill="${bg}" stroke="${bd}" stroke-width="${sw}"/>${txt(9, 12, t === '33' ? '3' : '1')}`) };
    if (t === '36' || t === '35')
      return { w: 18, h: 17, html: svg(18, 17, `<polygon points="9,1 17,16 1,16" fill="${bg}" stroke="${bd}" stroke-width="${sw}"/>${txt(9, 13.5, 'S', 8)}`) };
    return { w: 12, h: 12, html: svg(12, 12, `<circle cx="6" cy="6" r="5" fill="${bg}" stroke="${bd}" stroke-width="${sw}"/>`) };
  }
  // zoom minimo para exibir cada tipo (evita poluir o mapa com milhares de simbolos)
  function zMin(s) {
    if (s.tip === '32' || s.tip === '29' || s.tip === '30' || s.tip === '53') return 14;
    if (s.tip === '33' || s.tip === '34') return 15;
    if (s.tipo === 'fusivel') return 16;
    return 14;
  }
  function descSw(s) {
    return `${s.nome} ${s.id}<br>${s.estado ? 'fechada' : 'aberta'} (normal: ${s.fechada0 ? 'fechada' : 'aberta'})`
      + `<br>alim. ${s.f} | fases ${s.fases}${s.elo && s.elo !== '0' ? ' | elo ' + s.elo : ''} | ${s.inom} A${s.tele ? ' | telecomandada' : ''}`
      + `<br>BDGD TIP_UNID ${s.tip}<br><i>${toque ? 'toque de novo' : 'clique'} para ${s.estado ? 'abrir' : 'fechar'}</i>`;
  }
  // em telas de toque: 1o toque mostra os dados da chave, 2o toque manobra
  const toque = window.matchMedia('(pointer: coarse)').matches;
  let sel = null;
  map.on('click', () => { if (sel) { sel = null; renderSw(); } });
  const grpSw = L.layerGroup().addTo(map);
  function renderSw() {
    grpSw.clearLayers();
    const z = map.getZoom(), b = map.getBounds().pad(0.1);
    R.switches.forEach(s => {
      if (z < zMin(s)) return;
      const ll = L.latLng(s.p[1], s.p[0]);
      if (!b.contains(ll)) return;
      const y = simbolo(s, s.estado);
      const m = L.marker(ll, { icon: L.divIcon({ className: '', html: y.html, iconSize: [y.w, y.h], iconAnchor: [y.w / 2, y.h / 2] }), zIndexOffset: s.tip === '32' || s.tip === '29' ? 500 : 0 });
      m.bindTooltip(() => descSw(s), { sticky: true });
      m.on('click', () => {
        if (toque && sel !== s) { sel = s; renderSw(); return; }
        sel = null; s.estado = !s.estado; atualizar();
      });
      grpSw.addLayer(m);
      if (sel === s) m.openTooltip();
    });
  }

  // transformadores, reguladores, capacitores
  const grpTfPonto = L.layerGroup(), grpTfIcone = L.layerGroup();
  const tfPonto = R.trafos.map(t => {
    const m = L.circleMarker([t.p[1], t.p[0]], { renderer: canvas, radius: 3, weight: 1, color: '#222', fillColor: '#fff', fillOpacity: 1 });
    m.bindTooltip(`Transformador(es): ${t.q}<br>${t.kva} kVA | alim. ${t.f}`, { sticky: true });
    grpTfPonto.addLayer(m); return m;
  });
  const grpEq = L.layerGroup();
  R.regs.forEach(r => L.marker([r.p[1], r.p[0]], { icon: L.divIcon({ className: '', html: '<div class="ic-eq">RT</div>', iconSize: [22, 14], iconAnchor: [11, 7] }) })
    .bindTooltip(`Regulador de tensao ${r.id} (${r.fases})<br>alim. ${r.f}`).addTo(grpEq));
  R.caps.forEach(r => L.marker([r.p[1], r.p[0]], { icon: L.divIcon({ className: '', html: '<div class="ic-eq">CB</div>', iconSize: [22, 14], iconAnchor: [11, 7] }) })
    .bindTooltip(`Banco de capacitores ${r.id}<br>${r.kvar} kvar | alim. ${r.f}`).addTo(grpEq));
  grpEq.addTo(map);

  let own = null;
  function pintar() {
    R.links.forEach((l, i) => {
      const p = polys[i]; if (!p) return;
      const o = own[l.u], fi = feIdx[l.f];
      if (!visivel[fi]) { p.setStyle({ opacity: 0 }); return; }
      if (o >= 0) p.setStyle({ color: FE[o].cor, weight: 4, opacity: 0.95 });
      else p.setStyle({ color: CINZA, weight: 1.5, opacity: 0.8 });
    });
    R.trafos.forEach((t, i) => {
      tfPonto[i].setStyle({ fillColor: own[t.n] >= 0 ? '#fff' : '#bbb', color: own[t.n] >= 0 ? FE[own[t.n]].cor : '#999' });
    });
  }

  function atualizar() {
    own = energizar(); pintar(); resumo(); renderSw(); atualizarIcones();
  }

  function resumo() {
    const ab = R.switches.filter(s => !s.estado).length, ab0 = R.switches.filter(s => !s.fechada0).length;
    const semEn = R.links.filter((l, i) => polys[i] && own[l.u] < 0).length;
    document.getElementById('resumo').innerHTML =
      `Chaves: ${R.switches.length} (abertas: ${ab}, abertas no estado normal: ${ab0})<br>Trechos sem alimentacao: ${semEn}`;
    FE.forEach((f, i) => {
      const n = R.links.filter((l, k) => polys[k] && own[l.u] === i).length;
      const el = document.getElementById('n-' + f.id); if (el) el.textContent = n + ' trechos';
    });
  }

  // icones (TF) so em zoom alto e dentro da janela
  function atualizarIcones() {
    grpTfIcone.clearLayers();
    if (map.getZoom() < 17) return;
    const b = map.getBounds().pad(0.1);
    R.trafos.forEach(t => {
      const ll = L.latLng(t.p[1], t.p[0]);
      if (!b.contains(ll)) return;
      const off = own[t.n] < 0;
      L.marker(ll, { icon: L.divIcon({ className: '', html: `<div class="ic-tf${off ? ' off' : ''}">(TF)</div>`, iconSize: [28, 14], iconAnchor: [14, 7] }), interactive: true })
        .bindTooltip(`Transformador(es): ${t.q}<br>${t.kva} kVA | alim. ${t.f}`).addTo(grpTfIcone);
    });
  }
  function zoomCamadas() {
    const z = map.getZoom();
    const set = (g, on) => { if (on && !map.hasLayer(g)) map.addLayer(g); if (!on && map.hasLayer(g)) map.removeLayer(g); };
    set(grpTfPonto, z >= 15 && z < 17); set(grpTfIcone, z >= 17);
    map.getContainer().classList.toggle('z-baixo', z < 14);
    renderSw(); atualizarIcones();
  }
  map.on('zoomend moveend', zoomCamadas);

  // painel
  const la = document.getElementById('lista-alim');
  const caixas = [], caixasGrupo = [];
  const sincGrupos = () => caixasGrupo.forEach(g => {
    const n = g.idx.filter(i => visivel[i]).length;
    g.cb.checked = n === g.idx.length; g.cb.indeterminate = n > 0 && n < g.idx.length;
  });
  const setVis = (i, v) => { visivel[i] = v; caixas[i].checked = v; };
  // alimentadores agrupados por subestacao
  const grupos = new Map();
  FE.forEach((f, i) => { const k = f.subNome || f.sub; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(i); });
  [...grupos.entries()].sort((a, b) => a[0].localeCompare(b[0], 'pt')).forEach(([nome, idx]) => {
    const g = document.createElement('div'); g.className = 'grupo';
    const cab = document.createElement('label'); cab.className = 'cab';
    cab.innerHTML = `<input type="checkbox" checked><span>SE ${nome}</span><span class="n">${idx.length} alim.</span>`;
    const cb = cab.querySelector('input');
    cb.onchange = () => { idx.forEach(i => setVis(i, cb.checked)); sincGrupos(); pintar(); };
    g.appendChild(cab);
    caixasGrupo.push({ cb, idx });
    idx.forEach(i => {
      const f = FE[i];
      const d = document.createElement('label'); d.className = 'alim';
      d.innerHTML = `<input type="checkbox" checked><span class="sw" style="background:${f.cor}"></span>${f.nome}<span class="n" id="n-${f.id}"></span>`;
      caixas[i] = d.querySelector('input');
      caixas[i].onchange = e => { visivel[i] = e.target.checked; sincGrupos(); pintar(); };
      g.appendChild(d);
    });
    la.appendChild(g);
  });
  document.getElementById('b-todos').onclick = () => { FE.forEach((f, i) => setVis(i, true)); sincGrupos(); pintar(); };
  document.getElementById('b-nenhum').onclick = () => { FE.forEach((f, i) => setVis(i, false)); sincGrupos(); pintar(); };
  document.getElementById('b-normal').onclick = () => { R.switches.forEach(s => s.estado = s.fechada0); atualizar(); };
  document.getElementById('b-fechar').onclick = () => { R.switches.forEach(s => s.estado = true); atualizar(); };

  // chaves NA que ligam alimentadores diferentes (estado normal)
  (function () {
    const o = energizar(); const grupos = {};
    R.switches.forEach(s => {
      if (s.fechada0) return;
      const a = o[s.u], b = o[s.v];
      if (a >= 0 && b >= 0 && a !== b) {
        const k = [FE[a].id, FE[b].id].sort().join(' - ');
        (grupos[k] = grupos[k] || []).push(s);
      }
    });
    const el = document.getElementById('lista-na');
    const ks = Object.keys(grupos).sort();
    if (!ks.length) el.textContent = 'Nenhuma interligacao encontrada.';
    ks.forEach(k => {
      grupos[k].forEach(s => {
        const d = document.createElement('div'); d.className = 'na';
        d.innerHTML = `${k} <small>${s.nome} ${s.id}</small>`;
        d.onclick = () => map.setView([s.p[1], s.p[0]], 18);
        el.appendChild(d);
      });
    });
    window._na = grupos; window.rede = { R, atualizar: () => atualizar() };
  })();
  document.getElementById('fonte').textContent = 'Fonte: BDGD CEMIG-D 2025-12-31 (ANEEL). Tipos conforme o Manual de Instrucoes da BDGD.';

  // legenda de simbolos de chave (gerada com os mesmos desenhos do mapa)
  (function () {
    const tipos = {};
    R.switches.forEach(s => { (tipos[s.tip] = tipos[s.tip] || { s, n: 0 }).n++; });
    const el = document.getElementById('leg-chaves');
    Object.keys(tipos).sort((a, b) => a - b).forEach(t => {
      const { s, n } = tipos[t];
      const d = document.createElement('div'); d.className = 'leg-sw';
      d.innerHTML = `<span class="leg-ic">${simbolo(s, true).html}</span><span class="leg-ic">${simbolo(s, false).html}</span><span>${s.nome} <small>(${n})</small></span>`;
      el.appendChild(d);
    });
  })();

  // locais: subestacoes (BDGD) e pontos de interesse (OpenStreetMap)
  map.createPane('lugares'); map.getPane('lugares').style.zIndex = 350;
  const ESTILO = {
    subestacao: { color: '#b8860b', fillColor: '#ffd54a' }, usina: { color: '#2e7d32', fillColor: '#81c784' }, instituicao: { color: '#1565c0', fillColor: '#64b5f6' },
    comercio: { color: '#6a1b9a', fillColor: '#ce93d8' }, industria: { color: '#455a64', fillColor: '#b0bec5' }
  };
  const lug = await (await fetch('dados/lugares.json')).json();
  const grpLug = L.geoJSON(lug, {
    pane: 'lugares', interactive: false,
    style: f => Object.assign({ weight: 2, dashArray: '5 3', fillOpacity: 0.3, pane: 'lugares', interactive: false }, ESTILO[f.properties.cat]),
    onEachFeature: (f, l) => l.bindTooltip(f.properties.nome, { permanent: true, direction: 'center', className: 'rotulo' })
  }).addTo(map);
  const ll = document.getElementById('lista-lugares');
  lug.features.forEach((f, i) => {
    const d = document.createElement('div'); d.className = 'na';
    d.innerHTML = `<span class="sw" style="display:inline-block;width:10px;height:10px;border:2px solid ${ESTILO[f.properties.cat].color};background:${ESTILO[f.properties.cat].fillColor};vertical-align:middle"></span> ${f.properties.nome}`;
    d.onclick = () => map.fitBounds(L.geoJSON(f).getBounds().pad(0.4));
    ll.appendChild(d);
  });
  document.getElementById('c-lugares').onchange = e => { if (e.target.checked) map.addLayer(grpLug); else map.removeLayer(grpLug); };

  // painel recolhivel em telas estreitas
  const alterna = aberto => { document.body.classList.toggle('painel-aberto', aberto); setTimeout(() => map.invalidateSize(), 250); };
  const celular = () => window.innerWidth <= 760;
  const ocultar = oculto => { document.body.classList.toggle('painel-oculto', oculto); setTimeout(() => map.invalidateSize(), 50); };
  document.getElementById('menu').onclick = () => {
    if (celular()) alterna(true); else ocultar(document.body.classList.contains('painel-oculto') ? false : true);
  };
  document.getElementById('fechar-painel').onclick = () => { if (celular()) alterna(false); else ocultar(true); };
  // em tela estreita, escolher um local ou chave da lista fecha o painel para mostrar o mapa
  document.getElementById('painel').addEventListener('click', e => {
    if (window.innerWidth <= 760 && e.target.closest('.na')) alterna(false);
  });

  const todos = L.latLngBounds(NODE.map(n => [n[1], n[0]]));
  // vista pela URL: #lat,lng,zoom ; ?painel=0 inicia com o painel oculto
  const hv = (location.hash || '').replace('#', '').split(',').map(Number);
  if (hv.length === 3 && hv.every(isFinite)) map.setView([hv[0], hv[1]], hv[2]); else map.fitBounds(todos.pad(0.02));
  if (new URLSearchParams(location.search).get('painel') === '0') document.body.classList.add('painel-oculto');
  // ?abrir=id1,id2 inicia com essas chaves abertas (para compartilhar uma manobra)
  const abrir = (new URLSearchParams(location.search).get('abrir') || '').split(',').filter(Boolean);
  R.switches.forEach(sw => { if (abrir.includes(sw.id)) sw.estado = false; });
  atualizar(); zoomCamadas();
})();
