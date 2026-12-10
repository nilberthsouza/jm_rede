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
    return bfs(FE.map((f, i) => [f.src, i]).filter(([n]) => vivo[n] >= 0), true, vivo);
  }

  // trechos
  const visivel = FE.map(() => true);
  const polys = [];
  R.links.forEach(l => {
    if (l.h) { polys.push(null); return; }
    const p = L.polyline(l.c.map(c => [c[1], c[0]]), { renderer: canvas, interactive: false, weight: 4, color: '#000' });
    p.addTo(map); polys.push(p);
  });

  // chaves
  const grpFino = L.layerGroup(), grpMedio = L.layerGroup(), grpFixo = L.layerGroup();
  const swMark = [];
  function descSw(s) {
    return `${R.tipos[s.tipo]} ${s.id}<br>${s.estado ? 'fechada' : 'aberta'} (normal: ${s.fechada0 ? 'fechada' : 'aberta'})`
      + `<br>alim. ${s.f} | fases ${s.fases}${s.elo && s.elo !== '0' ? ' | elo ' + s.elo : ''} | ${s.inom} A${s.tele ? ' | telecomandada' : ''}`
      + `<br>codigo BDGD TIP_UNID ${s.tip}<br><i>clique para ${s.estado ? 'abrir' : 'fechar'}</i>`;
  }
  R.switches.forEach((s, i) => {
    s.fechada0 = s.fechada;
    const ll = [s.p[1], s.p[0]];
    let m;
    if (s.tipo === 'religador' || s.tipo === 'disjuntor') {
      m = L.marker(ll, { icon: L.divIcon({ className: '', html: '<div class="ic-r f">[ R ]</div>', iconSize: [34, 16], iconAnchor: [17, 8] }), zIndexOffset: 500 });
      grpFixo.addLayer(m);
    } else {
      m = L.circleMarker(ll, { renderer: canvas, radius: s.tipo === 'fusivel' ? 3.5 : 5, weight: 2, color: '#222', fillColor: '#222', fillOpacity: 1 });
      (s.tipo === 'fusivel' ? grpFino : grpMedio).addLayer(m);
    }
    m.bindTooltip(() => descSw(s), { sticky: true });
    m.on('click', () => { s.estado = !s.estado; atualizar(); });
    swMark.push(m);
  });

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
  grpFixo.addTo(map); grpEq.addTo(map);

  let own = null;
  function pintar() {
    R.links.forEach((l, i) => {
      const p = polys[i]; if (!p) return;
      const o = own[l.u], fi = feIdx[l.f];
      if (!visivel[fi]) { p.setStyle({ opacity: 0 }); return; }
      if (o >= 0) p.setStyle({ color: FE[o].cor, weight: 4, opacity: 0.95 });
      else p.setStyle({ color: CINZA, weight: 1.5, opacity: 0.8 });
    });
    R.switches.forEach((s, i) => {
      const m = swMark[i];
      if (m.setStyle) {
        m.setStyle(s.estado ? { fillColor: '#222', color: '#222' } : { fillColor: '#fff', color: '#d00', radius: 6 });
        m.setRadius(s.estado ? (s.tipo === 'fusivel' ? 3.5 : 5) : 6);
      } else {
        const el = m.getElement && m.getElement();
        const d = el && el.firstChild; if (d) d.className = 'ic-r ' + (s.estado ? 'f' : 'a');
        m.setIcon(L.divIcon({ className: '', html: `<div class="ic-r ${s.estado ? 'f' : 'a'}">[ R ]</div>`, iconSize: [34, 16], iconAnchor: [17, 8] }));
      }
    });
    R.trafos.forEach((t, i) => {
      tfPonto[i].setStyle({ fillColor: own[t.n] >= 0 ? '#fff' : '#bbb', color: own[t.n] >= 0 ? FE[own[t.n]].cor : '#999' });
    });
  }

  function atualizar() {
    own = energizar(); pintar(); resumo(); atualizarIcones();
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
    set(grpMedio, z >= 14); set(grpFino, z >= 16);
    set(grpTfPonto, z >= 15 && z < 17); set(grpTfIcone, z >= 17);
    atualizarIcones();
  }
  map.on('zoomend moveend', zoomCamadas);

  // painel
  const la = document.getElementById('lista-alim');
  FE.forEach((f, i) => {
    const d = document.createElement('label'); d.className = 'alim';
    d.innerHTML = `<input type="checkbox" checked><span class="sw" style="background:${f.cor}"></span>${f.nome}<span class="n" id="n-${f.id}"></span>`;
    d.querySelector('input').onchange = e => { visivel[i] = e.target.checked; pintar(); };
    la.appendChild(d);
  });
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
        d.innerHTML = `${k} <small>${R.tipos[s.tipo]} ${s.id}</small>`;
        d.onclick = () => map.setView([s.p[1], s.p[0]], 18);
        el.appendChild(d);
      });
    });
    window._na = grupos; window.rede = { R, atualizar: () => atualizar() };
  })();
  document.getElementById('fonte').textContent = 'Fonte: BDGD CEMIG-D 2025-12-31 (ANEEL). Tipo de chave inferido dos atributos.';

  const todos = L.latLngBounds(NODE.map(n => [n[1], n[0]]));
  map.fitBounds(todos.pad(0.02));
  atualizar(); zoomCamadas();
})();
