// Leaflet map: satellite (Esri World Imagery) + street (OSM) layers.
// Positions are schedule-based estimates labelled SCHEDULED, or voluntary
// USER REPORTED GPS from this device. Never fake LIVE.
window.RailMap = {
  map: null,
  layers() {
    return {
      satellite: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        { attribution: 'Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics', maxZoom: 18 }),
      street: L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
        { attribution: '© OpenStreetMap contributors', maxZoom: 18 })
    };
  },
  chipIcon(text, cls) {
    return L.divIcon({ className: 'train-chip-wrap', html: `<span class="train-chip ${cls || ''}">${text}</span>`,
      iconSize: null, iconAnchor: [0, 14] });
  },
  // Offline/CDN fallback: schematic SVG map from real station coordinates.
  fallback(el, stations, trains, statusOf, nameOf, stationName) {
    const W=720,H=520,pad=42;
    const lats=stations.map(s=>s.lat), lngs=stations.map(s=>s.lng);
    const minLa=Math.min(...lats),maxLa=Math.max(...lats),minLo=Math.min(...lngs),maxLo=Math.max(...lngs);
    const X=lo=>pad+(lo-minLo)/((maxLo-minLo)||1)*(W-pad*2);
    const Y=la=>H-pad-(la-minLa)/((maxLa-minLa)||1)*(H-pad*2);
    const byName={}; stations.forEach(s=>byName[s.nameEn]=s);
    let lines='', dots='', labels='';
    (trains||[]).forEach(tr=>{ const st=statusOf?statusOf(tr):null; if(!st||!st.running) return;
      const a=byName[tr.from_],b=byName[tr.to]; if(!a||!b) return;
      lines+=`<line x1="${X(a.lng)}" y1="${Y(a.lat)}" x2="${X(b.lng)}" y2="${Y(b.lat)}" stroke="#e8c476" stroke-width="2" stroke-dasharray="6 6" opacity=".75"/>`;
      const la=a.lat+(b.lat-a.lat)*st.progress, lo=a.lng+(b.lng-a.lng)*st.progress;
      dots+=`<a href="#/train/${tr.no}"><circle cx="${X(lo)}" cy="${Y(la)}" r="8" fill="#5eead4" stroke="#07131f" stroke-width="2"><title>${tr.no} ${nameOf?nameOf(tr):''} · SCHEDULED ${Math.round(st.progress*100)}%</title></circle></a>`;
    });
    stations.forEach(s=>{ dots+=`<a href="#/station/${encodeURIComponent(s.nameEn)}"><circle cx="${X(s.lng)}" cy="${Y(s.lat)}" r="5.5" fill="#f2f6fa" stroke="#0d9488" stroke-width="2.5"><title>${stationName?stationName(s.nameEn):s.nameEn} · ${s.code}</title></circle></a>`;
      labels+=`<text x="${X(s.lng)+8}" y="${Y(s.lat)+4}" font-size="13" fill="currentColor">${stationName?stationName(s.nameEn):s.nameEn}</text>`; });
    el.innerHTML=`<div class="map-fallback"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Bangladesh railway schematic map" style="width:100%;height:100%;display:block;background:linear-gradient(160deg,#0e2a3d,#081826);color:#dcebf2;border-radius:inherit">${lines}${dots}${labels}</svg><p class="small muted" style="margin:8px 2px">🗺️ অফলাইন স্কিম্যাটিক ম্যাপ (স্টেশনের আসল স্থানাঙ্ক) · ট্রেন SCHEDULED — লাইভ GPS নয়। ইন্টারনেট থাকলে স্যাটেলাইট ম্যাপ লোড হবে।</p></div>`;
  },
  fallbackRoute(el,a,b,label){
    if(!a||!b){ el.innerHTML='<div class="error">ম্যাপের তথ্য নেই।</div>'; return; }
    const same=a.nameEn===b.nameEn;
    el.innerHTML=`<svg viewBox="0 0 720 360" role="img" aria-label="Route map" style="width:100%;height:100%;display:block;background:linear-gradient(160deg,#0e2a3d,#081826);border-radius:inherit">
      ${same?'':`<line x1="110" y1="250" x2="610" y2="110" stroke="#5eead4" stroke-width="5" stroke-linecap="round" stroke-dasharray="2 10"/>`}
      <circle cx="${same?360:110}" cy="${same?180:250}" r="13" fill="#e8c476" stroke="#07131f" stroke-width="3"/>
      ${same?'':`<circle cx="610" cy="110" r="13" fill="#5eead4" stroke="#07131f" stroke-width="3"/>`}
      <text x="${same?360:110}" y="${same?220:292}" text-anchor="middle" font-size="22" fill="#f2f6fa">${a.nameEn}</text>
      ${same?'':`<text x="610" y="76" text-anchor="middle" font-size="22" fill="#f2f6fa">${b.nameEn}</text>`}
      ${label?`<text x="360" y="42" text-anchor="middle" font-size="17" fill="#9db4c6">${label} · SCHEDULED</text>`:''}</svg>`;
  },

  // Full map page. opts: {onSelect(train), num(n)} — returns api or null (fallback).
  init(el, stations, trains, statusOf, t, nameOf, stationName, opts) {
    opts = opts || {};
    if (!window.L) { this.fallback(el, stations, trains, statusOf, nameOf, stationName); return null; }
    const map = L.map(el, { zoomControl: false }).setView([23.9, 90.4], 7);
    this.map = map;
    const layers = this.layers();
    let current = 'satellite';
    layers.satellite.addTo(map);
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    const byName = {}; stations.forEach(s => byName[s.nameEn] = s);
    stations.forEach(s => L.circleMarker([s.lat, s.lng],
      { radius: 5, color: '#07131f', weight: 2, fillColor: '#f2f6fa', fillOpacity: 1 }).addTo(map)
      .bindPopup(`<b>${stationName(s.nameEn)}</b><br>${s.code}<br><a href="#/station/${encodeURIComponent(s.nameEn)}">${t.details}</a>`));
    const trainMarkers = {};
    trains.forEach(tr => {
      const st = statusOf(tr); if (!st.running) return;
      const a = byName[tr.from_], b = byName[tr.to]; if (!a || !b) return;
      L.polyline([[a.lat, a.lng], [b.lat, b.lng]], { color: '#e8c476', weight: 2, dashArray: '6 6', opacity: .8 }).addTo(map);
      const lat = a.lat + (b.lat - a.lat) * st.progress, lng = a.lng + (b.lng - a.lng) * st.progress;
      const label = `${nameOf(tr)} <b>${opts.num ? opts.num(tr.no) : tr.no}</b>`;
      const mk = L.marker([lat, lng], { icon: this.chipIcon(label) }).addTo(map)
        .bindPopup(`<b>${tr.no} ${nameOf(tr)}</b><br>${stationName(tr.from_)} → ${stationName(tr.to)}<br><span class="badge scheduled">SCHEDULED</span> ${Math.round(st.progress * 100)}%<br><a href="#/train/${tr.no}">${t.details}</a>`);
      mk.on('click', () => { if (opts.onSelect) opts.onSelect(tr); });
      trainMarkers[tr.no] = mk;
    });
    // voluntary user-reported positions (this device)
    Store.gpsReports().forEach(r => {
      L.circleMarker([r.lat, r.lng], { radius: 7, color: '#07131f', fillColor: '#e8c476', fillOpacity: 1 }).addTo(map)
        .bindPopup(`<b>${r.trainNo}</b><br><span class="badge user">USER REPORTED</span><br>${new Date(r.ts).toLocaleString()}`);
    });
    const syncChips = () => el.classList.toggle('chips-hidden', map.getZoom() < 8);
    map.on('zoomend', syncChips); syncChips();
    return {
      map, trainMarkers,
      setLayer(name) {
        if (name === current || !layers[name]) return current;
        map.removeLayer(layers[current]); layers[name].addTo(map); current = name; return current;
      },
      layer() { return current; },
      follow(tr) {
        const mk = trainMarkers[tr.no];
        if (mk) { map.flyTo(mk.getLatLng(), Math.max(map.getZoom(), 10)); mk.openPopup(); return true; }
        const a = byName[tr.from_]; if (a) map.flyTo([a.lat, a.lng], 10);
        return false;
      }
    };
  },

  // Train detail map: satellite route + scheduled position chip + user GPS.
  // info: {label, progress|null, running, userPos|null} returns api or null.
  trainMap(el, a, b, info) {
    if (!window.L) { this.fallbackRoute(el, a, b, info && info.label); return null; }
    if (!a || !b) return null;
    const map = L.map(el, { zoomControl: false });
    const layers = this.layers();
    let current = 'satellite';
    layers.satellite.addTo(map);
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    L.marker([a.lat, a.lng]).addTo(map).bindPopup(a.nameEn);
    L.marker([b.lat, b.lng]).addTo(map).bindPopup(b.nameEn);
    const line = L.polyline([[a.lat, a.lng], [b.lat, b.lng]],
      { color: '#5eead4', weight: 4, dashArray: '2 8', lineCap: 'round' }).addTo(map);
    map.fitBounds(line.getBounds().pad(0.2));
    let trainMarker = null, userMarker = null;
    if (info && info.running && info.progress != null) {
      const lat = a.lat + (b.lat - a.lat) * info.progress, lng = a.lng + (b.lng - a.lng) * info.progress;
      trainMarker = L.marker([lat, lng], { icon: this.chipIcon(info.label || '') }).addTo(map)
        .bindPopup(`<b>${info.label || ''}</b><br><span class="badge scheduled">SCHEDULED</span> ${Math.round(info.progress * 100)}%`);
    }
    const setUser = pos => {
      if (!pos) { if (userMarker) { map.removeLayer(userMarker); userMarker = null; } return; }
      const ll = [pos.lat, pos.lng];
      if (userMarker) userMarker.setLatLng(ll);
      else userMarker = L.marker(ll, { icon: this.chipIcon(info.userLabel || 'USER REPORTED', 'user') }).addTo(map)
        .bindPopup(`<span class="badge user">USER REPORTED</span><br>${new Date(pos.ts).toLocaleString()}`);
    };
    if (info && info.userPos) setUser(info.userPos);
    return {
      map, setUser,
      setLayer(name) {
        if (name === current || !layers[name]) return current;
        map.removeLayer(layers[current]); layers[name].addTo(map); current = name; return current;
      },
      layer() { return current; },
      follow() {
        const target = userMarker || trainMarker;
        if (target) { map.flyTo(target.getLatLng(), Math.max(map.getZoom(), 11)); target.openPopup(); return true; }
        map.fitBounds(line.getBounds().pad(0.2)); return false;
      }
    };
  },

  route(el, a, b, label) {
    if (!window.L) { this.fallbackRoute(el, a, b, label); return null; }
    if (!a || !b) return null;
    const m = L.map(el, { zoomControl: false });
    this.layers().street.addTo(m);
    L.marker([a.lat, a.lng]).addTo(m).bindPopup(a.nameEn);
    L.marker([b.lat, b.lng]).addTo(m).bindPopup(b.nameEn);
    const line = L.polyline([[a.lat, a.lng], [b.lat, b.lng]], { color: '#5eead4', weight: 4 }).addTo(m);
    m.fitBounds(line.getBounds().pad(0.2));
    if (label) line.bindPopup(label);
    return m;
  }
};
