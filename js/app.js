(function () {
'use strict';
const D = window.RLBD_DATA, TRAINS = D.trains, STATIONS = D.stations;
const byStation = {}; STATIONS.forEach(s => byStation[s.nameEn] = s);
let lang = Store.get('lang', 'bn'), theme = Store.get('theme', 'dark');
const t = () => I18N[lang];
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
const num = n => lang === 'bn' ? String(n).replace(/\d/g, d => BN_DIGITS[d]) : String(n);
const nameOf = tr => lang === 'bn' ? tr.nameBn : tr.nameEn;
const stName = en => { const s = byStation[en]; return s ? (lang === 'bn' ? s.nameBn : s.nameEn) : en; };
const DAYS_BN = ['রবিবার','সোমবার','মঙ্গলবার','বুধবার','বৃহস্পতিবার','শুক্রবার','শনিবার'];
const DAYS_EN = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
// off: 0=none, 1=Sun..7=Sat (from source data)
const offText = tr => tr.off === 0 ? t().noOff : t().offDay + ': ' + (lang === 'bn' ? DAYS_BN[tr.off - 1] : DAYS_EN[tr.off - 1]);
const mins = hhmm => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
function duration(tr) { let d = mins(tr.arr) - mins(tr.dep); if (d <= 0) d += 1440; return d; }
const durText = d => num(Math.floor(d / 60)) + (lang === 'bn' ? ' ঘণ্টা ' : 'h ') + num(d % 60) + (lang === 'bn' ? ' মিনিট' : 'm');
const timeText = hhmm => num(hhmm);
const localToday = () => { const d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); };
function isOffOn(tr, date) { return tr.off !== 0 && (date.getDay() + 1) === tr.off; }
// Schedule-based status. Never claims verified live GPS.
function statusOf(tr, now) {
  now = now || new Date();
  const nowM = now.getHours() * 60 + now.getMinutes();
  for (const dayOffset of [0, -1]) {
    const depDate = new Date(now); depDate.setDate(depDate.getDate() + dayOffset);
    if (isOffOn(tr, depDate)) continue;
    const dep = mins(tr.dep) + dayOffset * 1440, arr = dep + duration(tr);
    if (nowM >= dep && nowM < arr) return { running: true, progress: (nowM - dep) / (arr - dep), etaMins: arr - nowM, status: 'SCHEDULED' };
  }
  return { running: false, progress: 0, status: isOffOn(tr, now) ? 'OFF' : 'SCHEDULED' };
}

// straight-line distance between known station coordinates (labelled approx)
function distKm(a, b) {
  if (!a || !b) return null;
  const R = 6371, rad = x => x * Math.PI / 180;
  const dLa = rad(b.lat - a.lat), dLo = rad(b.lng - a.lng);
  const h = Math.sin(dLa/2)**2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLo/2)**2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const clockText = date => num(String(date.getHours()).padStart(2,'0') + ':' + String(date.getMinutes()).padStart(2,'0'));
function trainPos(tr, st) {
  const a = byStation[tr.from_], b = byStation[tr.to];
  if (!a || !b || !st.running) return null;
  return { lat: a.lat + (b.lat - a.lat) * st.progress, lng: a.lng + (b.lng - a.lng) * st.progress };
}
let gpsWatchId = null, gpsWatchTrain = null;
function stopGpsWatch() {
  if (gpsWatchId !== null && navigator.geolocation) navigator.geolocation.clearWatch(gpsWatchId);
  gpsWatchId = null; gpsWatchTrain = null;
}
function toast(msg) { const el = $('#toast'); el.textContent = msg; el.classList.add('show'); setTimeout(() => el.classList.remove('show'), 3200); }

function trainCard(tr) {
  const st = statusOf(tr), fav = Store.isFav(tr.no);
  const badge = st.status === 'OFF' ? `<span class="badge off">${t().todayOff}</span>`
    : st.running ? `<span class="badge scheduled">● ${t().running} · SCHEDULED</span>` : `<span class="badge scheduled">${t().notRunning}</span>`;
  return `<article class="card train-card">
    <div class="row"><h3>${num(tr.no)} · ${esc(nameOf(tr))}</h3><span class="spacer"></span>
    <button class="fav-btn" data-fav="${tr.no}" aria-label="${t().favourite}">${fav ? '⭐' : '☆'}</button></div>
    <div class="muted">${esc(stName(tr.from_))} → ${esc(stName(tr.to))} · ${esc(offText(tr))}</div>
    <div class="times"><span>🕐 ${timeText(tr.dep)}</span><span class="muted small">${durText(duration(tr))}</span><span>🏁 ${timeText(tr.arr)}</span></div>
    ${st.running ? `<div class="bar" role="progressbar" aria-valuenow="${Math.round(st.progress * 100)}"><i style="width:${Math.round(st.progress * 100)}%"></i></div>
    <p class="small muted">${t().progress}: ${num(Math.round(st.progress * 100))}% · ${t().eta}: ${durText(st.etaMins)} (${t().scheduled})</p>` : ''}
    <div class="row">${badge}<span class="spacer"></span><a class="btn ghost" href="#/train/${tr.no}">${t().details}</a></div>
  </article>`;
}
function bindFavs(root, after) {
  root.querySelectorAll('[data-fav]').forEach(b => b.onclick = () => {
    const on = Store.toggleFav(+b.dataset.fav); b.textContent = on ? '⭐' : '☆';
    toast(on ? '⭐ ' + t().favourites : '☆'); if (after) after();
  });
}
const POPULAR = [['Dhaka','Chattogram'],['Dhaka','Sylhet'],['Dhaka',"Cox's Bazar"],['Dhaka','Rajshahi'],['Dhaka','Khulna'],['Chattogram',"Cox's Bazar"]];

function autocomplete(input, listEl, onPick) {
  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase(); input.dataset.value = '';
    if (!q) { listEl.innerHTML = ''; return; }
    const hits = STATIONS.filter(s => s.nameEn.toLowerCase().includes(q) || s.nameBn.includes(input.value.trim()) || s.code.toLowerCase().includes(q) || (q==='chittagong'&&s.nameEn==='Chattogram') || (q==='barisal'&&s.nameEn==='Barishal')).slice(0, 8);
    listEl.innerHTML = hits.map(s => `<button type="button" data-v="${esc(s.nameEn)}">${esc(lang === 'bn' ? s.nameBn : s.nameEn)} <span class="muted small">${s.code} · ${esc(s.nameEn)}</span></button>`).join('');
    listEl.querySelectorAll('button').forEach(b => b.onclick = () => { input.value = stName(b.dataset.v); input.dataset.value = b.dataset.v; listEl.innerHTML = ''; if (onPick) onPick(b.dataset.v); });
  });
  input.addEventListener('blur', () => setTimeout(() => listEl.innerHTML = '', 200));
}

function homePage() {
  const running = TRAINS.filter(tr => statusOf(tr).running).slice(0, 6);
  const favs = Store.favourites().map(no => TRAINS.find(x => x.no === no)).filter(Boolean);
  const recent = Store.recent();
  const today = localToday();
  const bn = lang === 'bn';
  const soon = () => toast(bn ? '🕘 শীঘ্রই আসছে — এই ফিচারটি এখনো তৈরি হয়নি।' : '🕘 Coming soon — this feature is not built yet.');
  const icon = (paths) => `<svg class="classic-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
  const ICONS = {
    pin: icon('<path d="M12 21s-6.5-5.4-6.5-10.2a6.5 6.5 0 1 1 13 0C18.5 15.6 12 21 12 21Z"/><circle cx="12" cy="10.6" r="2.3"/><circle cx="12" cy="10.6" r=".7" fill="currentColor" stroke="none"/>'),
    train: icon('<rect x="4" y="6" width="11" height="10" rx="2.6"/><path d="M4 11h11"/><circle cx="7.4" cy="13.7" r=".8" fill="currentColor" stroke="none"/><circle cx="11.6" cy="13.7" r=".8" fill="currentColor" stroke="none"/><path d="M6.4 20l2-4M12.6 20l-2-4"/><circle cx="16.8" cy="8.2" r=".9" fill="currentColor" stroke="none"/><path d="M19 6a3.2 3.2 0 0 1 0 4.4M20.8 4.2a5.8 5.8 0 0 1 0 8"/>'),
    chat: icon('<path d="M4 5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-5 4V5Z"/><circle cx="8" cy="9.5" r=".8" fill="currentColor" stroke="none"/><circle cx="12" cy="9.5" r=".8" fill="currentColor" stroke="none"/><circle cx="16" cy="9.5" r=".8" fill="currentColor" stroke="none"/>'),
    target: icon('<circle cx="12" cy="12" r="8.6"/><circle cx="12" cy="12" r="4.8"/><path d="M12 12l5.8-5.8"/><circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none"/><circle cx="16.4" cy="15.4" r="1" fill="currentColor" stroke="none"/><path d="M12 1.8v2.4M22.2 12h-2.4M12 22.2v-2.4M1.8 12h2.4"/>'),
    board: icon('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M6.8 8h6.4M6.8 11.6h10.4"/><circle cx="17.2" cy="8" r=".8" fill="currentColor" stroke="none"/><path d="M8 20l1.2-4M16 20l-1.2-4"/>'),
    home: icon('<path d="M3.5 9.5 12 4l8.5 5.5"/><path d="M5 9.5h14"/><path d="M6.5 9.5V19M17.5 9.5V19"/><path d="M10 19v-3.5a2 2 0 0 1 4 0V19"/><path d="M4 20.5h16"/>'),
    lost: icon('<rect x="3.5" y="10" width="11" height="9.5" rx="2"/><path d="M6.5 10V7.5a2.5 2.5 0 0 1 5 0V10"/><circle cx="9" cy="14" r="1.1"/><path d="M9 15.1v1.7"/><circle cx="16.8" cy="15.8" r="3.7"/><path d="m19.5 18.5 2 2"/>'),
    coach: icon('<rect x="2.5" y="7" width="8.5" height="8" rx="1.8"/><rect x="13" y="7" width="8.5" height="8" rx="1.8"/><path d="M5 10.2h2M8.3 10.2h1.5M15.5 10.2h2M18.8 10.2h1.5M11 12h2"/><circle cx="5.4" cy="18" r="1.3"/><circle cx="9.4" cy="18" r="1.3"/><circle cx="15.4" cy="18" r="1.3"/><circle cx="19.4" cy="18" r="1.3"/>'),
    mic: icon('<rect x="9" y="2.8" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>'),
    route: icon('<circle cx="6" cy="18" r="2.3"/><circle cx="18" cy="6" r="2.3"/><circle cx="6" cy="18" r=".7" fill="currentColor" stroke="none"/><circle cx="18" cy="6" r=".7" fill="currentColor" stroke="none"/><path d="M7.9 16.7c2.7-2.2 1.7-5.6 4.7-7.4 1.1-.7 2.3-1 3.5-1.2"/>'),
    trainTab: icon('<rect x="5" y="3.5" width="14" height="12.5" rx="3"/><path d="M5 10h14"/><circle cx="9" cy="13.2" r=".8" fill="currentColor" stroke="none"/><circle cx="15" cy="13.2" r=".8" fill="currentColor" stroke="none"/><path d="m8 20 2.4-4M16 20l-2.4-4"/>'),
    search: icon('<circle cx="11" cy="11" r="6.5"/><path d="m16 16 5 5"/>')
  };
  const gridItems = [
    ['locator', ICONS.pin, bn ? 'ট্রেন লোকেটর' : 'Train Locator'],
    ['status', ICONS.train, bn ? 'লাইভ স্ট্যাটাস' : 'Live Status'],
    ['chat', ICONS.chat, bn ? 'লাইভ চ্যাট' : 'Live Chat'],
    ['near', ICONS.target, bn ? 'কাছের ট্রেন' : 'Nearby Train'],
    ['board', ICONS.board, bn ? 'স্টেশন বোর্ড' : 'Station Board'],
    ['station', ICONS.home, bn ? 'স্টেশন অবস্থা' : 'Station Status'],
    ['lost', ICONS.lost, bn ? 'হারানো-পাওয়া' : 'Lost & Found'],
    ['coach', ICONS.coach, bn ? 'বগির অবস্থান' : 'Coach Position']
  ];
  $('#app').innerHTML = `
  <div class="home-wrap">
  <header class="home-head">
    <svg class="night-art" viewBox="0 0 430 150" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
      <defs><radialGradient id="moonGlow" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#d9f2ec" stop-opacity=".55"/><stop offset="55%" stop-color="#9fd3c7" stop-opacity=".18"/><stop offset="100%" stop-color="#9fd3c7" stop-opacity="0"/></radialGradient>
      <linearGradient id="skyGlow" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#10283b"/><stop offset="58%" stop-color="#0a1622"/><stop offset="100%" stop-color="#0a0e13"/></linearGradient>
      <linearGradient id="windowGlow" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#ffe3a3"/><stop offset="100%" stop-color="#f2b95c"/></linearGradient></defs>
      <rect width="430" height="150" fill="url(#skyGlow)"/>
      <g fill="#e8f6f2"><circle class="twinkle" cx="22" cy="44" r="1.1"/><circle class="twinkle d1" cx="126" cy="24" r="1.4"/><circle class="twinkle d2" cx="232" cy="42" r="1.1"/><circle class="twinkle d1" cx="282" cy="54" r="1.3"/><circle class="twinkle" cx="392" cy="64" r="1.1"/><circle cx="54" cy="72" r=".9" opacity=".45"/><circle cx="318" cy="70" r=".9" opacity=".4"/></g>
      <circle cx="374" cy="78" r="38" fill="url(#moonGlow)"/>
      <g fill="#cfe6ef"><circle cx="36" cy="26" r="1.3" opacity=".7"/><circle cx="96" cy="14" r="1" opacity=".5"/><circle cx="150" cy="34" r="1.2" opacity=".6"/><circle cx="205" cy="16" r="1" opacity=".45"/><circle cx="258" cy="30" r="1.3" opacity=".65"/><circle cx="300" cy="12" r="1" opacity=".5"/><circle cx="70" cy="52" r="1" opacity=".4"/><circle cx="180" cy="56" r="1" opacity=".35"/></g>
      <path transform="translate(30,46) scale(.82)" d="M338 18a17 17 0 1 0 12 29 13.5 13.5 0 0 1-12-29z" fill="#e6f2ef" opacity=".95"/>
      <path d="M0 104 Q90 78 190 96 T430 88 V150 H0 Z" fill="#101a22"/>
      <path d="M0 118 Q120 98 240 110 T430 104 V150 H0 Z" fill="#0b141c"/>
      <g><rect x="296" y="96" width="72" height="13" rx="3" fill="#0a0f14"/><g fill="url(#windowGlow)"><rect x="303" y="100" width="7" height="5"/><rect x="315" y="100" width="7" height="5"/><rect x="327" y="100" width="7" height="5"/><rect x="339" y="100" width="7" height="5"/></g><path d="M368 99l12 4-12 5z" fill="#0a0f14"/></g>
      <ellipse cx="333" cy="119" rx="58" ry="5" fill="#f2c96b" opacity=".13"/><g stroke="#526573" stroke-width="1.7"><path d="M0 122 H430"/><path d="M0 130 H430"/></g>
      <g stroke="#2c3842" stroke-width="2">${Array.from({length: 15}, (_, i) => `<path d="M${i * 31 + 4} 120 v12"/>`).join('')}</g>
    </svg>
    <div class="home-toprow">
      <div class="home-brand">RAILWAY <b>LIVE</b> BD</div>
      <div class="home-round-btns">
        <button id="homeLang" class="round-btn" aria-label="Language / Theme" title="${bn ? 'ভাষা বদলান' : 'Switch language'}">${bn ? 'EN' : 'বাং'}</button>
        <button id="homeMenuBtn" class="round-btn dots" aria-label="Menu" aria-haspopup="true">⋮</button>
      </div>
    </div>
    <div id="homeMenu" class="home-menu" hidden>
      <a href="#/trains">🚆 ${t().trains}</a><a href="#/stations">📍 ${t().stations}</a>
      <a href="#/map">🗺️ ${t().map}</a><a href="#/favourites">⭐ ${t().favourites}</a>
      <a href="#/account">👤 ${t().account}</a>
      <button id="homeTheme" type="button">${theme === 'dark' ? '☀️ ' + (bn ? 'লাইট থিম' : 'Light theme') : '🌙 ' + (bn ? 'ডার্ক থিম' : 'Dark theme')}</button>
      <span class="home-net" id="homeNet"></span>
    </div>
    <button id="runningPill" class="running-pill" type="button"><span class="pill-star">★</span> ${bn ? 'চলমান ট্রেন দেখতে ট্যাপ করুন' : 'Tap to see running trains'}</button>
  </header>

  <figure class="train-hero">
    <img src="assets/train-hero.webp" alt="${bn ? 'রাতে নদীর সেতুর ওপর দিয়ে যাওয়া সবুজ-লাল বাংলাদেশি ট্রেন' : 'Green and red Bangladeshi train crossing a river bridge at night'}" loading="eager" decoding="async">
    <figcaption><span class="train-hero-title">${bn ? 'বাংলাদেশের ট্রেন, এক নজরে' : 'Bangladesh trains at a glance'}</span><span class="train-hero-sub">${bn ? 'সময়সূচি · লাইভ অবস্থা · রুট পরিকল্পনা' : 'Schedules · Live status · Route planning'}</span></figcaption>
  </figure>

  <section class="home-panel">
    <div class="home-tabs" role="tablist">
      <button type="button" role="tab" data-htab="train" class="active">${ICONS.trainTab}<span>${bn ? 'ট্রেন' : 'Train'}</span></button>
      <button type="button" role="tab" data-htab="route">${ICONS.route}<span>${bn ? 'রুট' : 'Route'}</span></button>
      <button type="button" role="tab" data-htab="voice">${ICONS.mic}<span>${bn ? 'বলে খুঁজুন' : 'Voice'}</span></button>
    </div>

    <div id="pane-train" class="home-pane">
      <div class="big-search">
        <span class="big-search-icon">${ICONS.search}</span>
        <input id="trainQ" type="search" autocomplete="off" placeholder="${bn ? 'নাম বা নম্বর লিখুন — যেমন ৭০১' : 'Train name or number — e.g. 701'}" aria-label="${t().searchTrain}">
        <button type="button" id="trainDrop" class="drop-btn" aria-label="${bn ? 'তালিকা দেখুন' : 'Show list'}">⌄</button>
        <div id="trainSuggest" class="train-suggest" hidden></div>
      </div>
      <button type="button" id="trainGo" class="mint-btn">${bn ? 'ট্রেন দেখুন' : 'Show Train'}</button>
      <div id="trainResults"></div>
    </div>

    <div id="pane-route" class="home-pane" hidden>
      <form id="searchForm" novalidate>
        <div class="ac"><label for="fromIn">${t().from}</label><input id="fromIn" autocomplete="off" placeholder="${bn ? 'ঢাকা / Dhaka' : 'Dhaka'}"><div class="ac-list" id="fromList"></div></div>
        <button type="button" class="swap" id="swapBtn" aria-label="Swap">⇄</button>
        <div class="ac"><label for="toIn">${t().to}</label><input id="toIn" autocomplete="off" placeholder="${bn ? 'চট্টগ্রাম / Chattogram' : 'Chattogram'}"><div class="ac-list" id="toList"></div></div>
        <div><label for="dateIn">${t().date}</label><input type="date" id="dateIn" value="${today}" min="${today}"></div>
        <p id="searchErr" class="error" style="display:none;border:0;padding:8px 0 0;text-align:left"></p>
        <button class="mint-btn" type="submit">🔍 ${t().search}</button>
      </form>
    </div>

    <div id="pane-voice" class="home-pane" hidden>
      <button type="button" id="voiceBtn" class="voice-btn">${ICONS.mic}<span>${bn ? 'বলুন — ট্রেনের নাম বা নম্বর' : 'Speak — train name or number'}</span></button>
      <p id="voiceMsg" class="muted small" style="text-align:center"></p>
    </div>
  </section>

  <nav class="icon-grid" aria-label="${bn ? 'ফিচার' : 'Features'}">
    ${gridItems.map(([key, ic, label]) => `<button type="button" class="icon-cell" data-grid="${key}"><span class="icon-circle">${ic}</span><span class="icon-label">${label}</span></button>`).join('')}
  </nav>

  <section id="runningSection">
    <h2>● <span class="gold">${t().liveNow}</span> <span class="badge scheduled">SCHEDULED</span></h2>
    ${running.length ? `<div class="grid">${running.map(trainCard).join('')}</div>` : `<div class="empty">${t().notRunning}</div>`}
  </section>
  <h2>${t().popular}</h2><div class="row">${POPULAR.map(([a, b]) =>
    `<button class="chip" data-route="${esc(a)}|${esc(b)}">${esc(stName(a))} → ${esc(stName(b))}</button>`).join('')}</div>
  ${favs.length ? `<h2>⭐ ${t().favTrains}</h2><div class="grid">${favs.map(trainCard).join('')}</div>` : ''}
  ${recent.length ? `<h2>🕘 ${t().recent}</h2><div class="row">${recent.map(r =>
    `<button class="chip" data-route="${esc(r.from)}|${esc(r.to)}">${esc(stName(r.from))} → ${esc(stName(r.to))}</button>`).join('')}</div>` : ''}
  <h2>📢 ${t().notices}</h2><div class="card"><p class="muted">${t().noNotice}</p></div>
  <h2>📍 ${t().stationFinder}</h2><div class="row">${STATIONS.map(s =>
    `<a class="chip" href="#/station/${encodeURIComponent(s.nameEn)}">${esc(stName(s.nameEn))}</a>`).join('')}</div>
  </div>`;

  // header buttons
  $('#homeLang').onclick = () => { lang = bn ? 'en' : 'bn'; Store.set('lang', lang); router(); };
  $('#homeTheme').onclick = () => { theme = theme === 'dark' ? 'light' : 'dark'; Store.set('theme', theme); document.documentElement.dataset.theme = theme; router(); };
  const menu = $('#homeMenu');
  $('#homeMenuBtn').onclick = e => { e.stopPropagation(); menu.hidden = !menu.hidden; };
  document.onclick = e => { if (document.body.contains(menu) && !menu.contains(e.target) && e.target !== $('#homeMenuBtn')) menu.hidden = true; };
  $('#homeNet').textContent = navigator.onLine ? '● ' + t().online : '● ' + t().offline;
  const goRunning = () => $('#runningSection').scrollIntoView({ behavior: 'smooth' });
  $('#runningPill').onclick = goRunning;

  // tabs
  document.querySelectorAll('[data-htab]').forEach(b => b.onclick = () => {
    document.querySelectorAll('[data-htab]').forEach(x => x.classList.toggle('active', x === b));
    ['train', 'route', 'voice'].forEach(k => $('#pane-' + k).hidden = k !== b.dataset.htab);
  });

  // train search
  const trainQ = $('#trainQ'), suggest = $('#trainSuggest'), results = $('#trainResults');
  const matchTrains = q => {
    q = (q || '').trim().toLowerCase();
    const bnQ = q.replace(/[০-৯]/g, d => BN_DIGITS.indexOf(d));
    if (!q) return [];
    return TRAINS.filter(tr => String(tr.no).includes(bnQ) || tr.nameEn.toLowerCase().includes(q)
      || tr.nameBn.includes(q) || tr.from_.toLowerCase().includes(q) || tr.to.toLowerCase().includes(q)
      || stName(tr.from_).includes(q) || stName(tr.to).includes(q)
      || (byStation[tr.from_]||{}).code?.toLowerCase().includes(q) || (byStation[tr.to]||{}).code?.toLowerCase().includes(q));
  };
  const showSuggest = list => {
    suggest.innerHTML = list.slice(0, 8).map(tr =>
      `<button type="button" data-no="${tr.no}">${num(tr.no)} · ${esc(nameOf(tr))} <span class="muted small">${esc(stName(tr.from_))} → ${esc(stName(tr.to))}</span></button>`).join('')
      || `<p class="muted small" style="padding:10px 14px;margin:0">🚫 ${t().noResult}</p>`;
    suggest.hidden = false;
    suggest.querySelectorAll('[data-no]').forEach(b => b.onclick = () => { location.hash = '#/train/' + b.dataset.no; });
  };
  trainQ.addEventListener('input', () => { const q = trainQ.value.trim(); if (q) showSuggest(matchTrains(q)); else suggest.hidden = true; });
  $('#trainDrop').onclick = () => {
    if (!suggest.hidden) { suggest.hidden = true; return; }
    showSuggest(trainQ.value.trim() ? matchTrains(trainQ.value) : TRAINS.filter(tr => statusOf(tr).running).concat(TRAINS).slice(0, 8));
  };
  const doTrainSearch = () => {
    const q = trainQ.value.trim();
    if (!q) { location.hash = '#/trains'; return; }
    const list = matchTrains(q);
    suggest.hidden = true;
    results.innerHTML = list.length
      ? `<p class="muted small" style="margin:14px 0 8px">${num(list.length)} ${bn ? 'টি ট্রেন পাওয়া গেছে' : 'trains found'}</p><div class="grid">${list.slice(0, 12).map(trainCard).join('')}</div>`
      : `<div class="empty" style="margin-top:14px">🚫 ${t().noResult}</div>`;
    bindFavs(results);
    results.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  $('#trainGo').onclick = doTrainSearch;
  trainQ.addEventListener('blur', () => setTimeout(() => suggest.hidden = true, 250));
  trainQ.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); doTrainSearch(); } });

  // voice search (Web Speech API)
  $('#voiceBtn').onclick = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const msg = $('#voiceMsg');
    if (!SR) { msg.textContent = bn ? '🎤 এই ব্রাউজারে ভয়েস সার্চ নেই — ট্রেন ট্যাবে লিখে খুঁজুন।' : '🎤 Voice search is not available in this browser — type in the Train tab.'; return; }
    const rec = new SR(); rec.lang = bn ? 'bn-BD' : 'en-US'; rec.interimResults = false;
    msg.textContent = bn ? '🎤 শুনছি… বলুন' : '🎤 Listening… speak now';
    rec.onresult = e => {
      const said = e.results[0][0].transcript;
      msg.textContent = (bn ? 'শুনেছি: ' : 'Heard: ') + said;
      trainQ.value = said;
      document.querySelector('[data-htab="train"]').click();
      doTrainSearch();
    };
    rec.onerror = () => { msg.textContent = bn ? '🎤 শোনা যায়নি — মাইকের অনুমতি দিন, আবার চেষ্টা করুন।' : '🎤 Could not hear — allow microphone and try again.'; };
    try { rec.start(); } catch (e) { msg.textContent = bn ? '🎤 ভয়েস সার্চ শুরু করা যায়নি।' : '🎤 Voice search could not start.'; }
  };

  // icon grid actions
  document.querySelectorAll('[data-grid]').forEach(b => b.onclick = () => {
    const k = b.dataset.grid;
    if (k === 'locator') location.hash = '#/map';
    else if (k === 'status') location.hash = '#/live';
    else if (k === 'chat') location.hash = '#/reports';
    else if (k === 'lost') location.hash = '#/lost';
    else if (k === 'coach') location.hash = '#/coach';
    else if (k === 'board') location.hash = '#/stations';
    else if (k === 'station') location.hash = '#/station-status';
    else if (k === 'near') {
      if (!navigator.geolocation) { toast(bn ? '📍 এই ডিভাইসে অবস্থান পাওয়া যায় না — স্টেশন বেছে নিন।' : '📍 Location unavailable — pick a station.'); location.hash = '#/stations'; return; }
      toast(bn ? '📍 কাছের স্টেশন খুঁজছি…' : '📍 Finding nearest station…');
      navigator.geolocation.getCurrentPosition(pos => {
        const { latitude: la, longitude: lo } = pos.coords;
        let best = null, bestD = 1e18;
        STATIONS.forEach(s => { const d = (s.lat - la) ** 2 + (s.lng - lo) ** 2; if (d < bestD) { bestD = d; best = s; } });
        if (best) { toast('📍 ' + stName(best.nameEn)); location.hash = '#/station/' + encodeURIComponent(best.nameEn); }
      }, () => { toast(bn ? '📍 অবস্থানের অনুমতি পাওয়া যায়নি — স্টেশন বেছে নিন।' : '📍 Location permission denied — pick a station.'); location.hash = '#/stations'; },
      { timeout: 12000 });
    }
  });

  // route search (existing behaviour)
  const fromIn = $('#fromIn'), toIn = $('#toIn');
  autocomplete(fromIn, $('#fromList')); autocomplete(toIn, $('#toList'));
  $('#swapBtn').onclick = () => { [fromIn.value, toIn.value] = [toIn.value, fromIn.value]; [fromIn.dataset.value, toIn.dataset.value] = [toIn.dataset.value || '', fromIn.dataset.value || '']; };
  document.querySelectorAll('[data-route]').forEach(b => b.onclick = () => {
    const [a, c] = b.dataset.route.split('|');
    location.hash = `#/route/${encodeURIComponent(a)}/${encodeURIComponent(c)}/${today}`;
  });
  $('#searchForm').onsubmit = e => {
    e.preventDefault();
    const err = $('#searchErr'); const show = m => { err.textContent = '⚠️ ' + m; err.style.display = 'block'; };
    const resolve = inp => inp.dataset.value || (STATIONS.find(s => s.nameEn.toLowerCase() === inp.value.trim().toLowerCase() || s.nameBn === inp.value.trim() || s.code.toLowerCase() === inp.value.trim().toLowerCase()) || {}).nameEn || '';
    const a = resolve(fromIn), b = resolve(toIn), date = $('#dateIn').value;
    if (!fromIn.value.trim() || !toIn.value.trim()) return show(t().pickBoth);
    if (!a || !b) return show(t().invalidStation);
    if (a === b) return show(t().sameStation);
    if (!date || date < today) return show(t().pastDate);
    Store.addRecent({ from: a, to: b });
    location.hash = `#/route/${encodeURIComponent(a)}/${encodeURIComponent(b)}/${date}`;
  };
  bindFavs($('#app'));
}
function routePage(from, to, dateStr) {
  const date = new Date(dateStr + 'T12:00:00');
  let direct = TRAINS.filter(tr => tr.from_ === from && tr.to === to && !isOffOn(tr, date));
  // connecting: A->X then X->B, at least 45 min transfer, same/next day
  const connecting = [];
  TRAINS.filter(tr => tr.from_ === from && tr.to !== to && !isOffOn(tr, date)).forEach(t1 => {
    TRAINS.filter(tr => tr.from_ === t1.to && tr.to === to).forEach(t2 => {
      let arr1 = mins(t1.dep) + duration(t1), dep2 = mins(t2.dep);
      while (dep2 < arr1 + 45) dep2 += 1440;
      if (dep2 - arr1 <= 720) connecting.push({ t1, t2, wait: dep2 - arr1, total: (dep2 + duration(t2)) - mins(t1.dep) });
    });
  });
  const sorters = { dep: (a, b) => mins(a.dep) - mins(b.dep), arr: (a, b) => mins(a.arr) - mins(b.arr),
    dur: (a, b) => duration(a) - duration(b), name: (a, b) => nameOf(a).localeCompare(nameOf(b)) };
  const render = (sort, filter) => {
    let list = [...direct].sort(sorters[sort]);
    const connHtml = (filter === 'all' || filter === 'connecting') && connecting.length
      ? `<h2>🔀 ${t().connecting}</h2>` + connecting.sort((x, y) => x.total - y.total).slice(0, 5).map(c => `
        <article class="card"><h3>${num(c.t1.no)} ${esc(nameOf(c.t1))} → ${num(c.t2.no)} ${esc(nameOf(c.t2))}</h3>
        <p>${esc(stName(from))} ${timeText(c.t1.dep)} → ${esc(stName(c.t1.to))} ${timeText(c.t1.arr)} · ${t().change}: ${t().wait} ${durText(c.wait)} · ${esc(stName(c.t1.to))} ${timeText(c.t2.dep)} → ${esc(stName(to))} ${timeText(c.t2.arr)}</p>
        <p class="muted">${t().total}: ${durText(c.total)}</p>
        <div class="row"><a class="btn ghost" href="#/train/${c.t1.no}">${num(c.t1.no)} ${t().details}</a>
        <a class="btn ghost" href="#/train/${c.t2.no}">${num(c.t2.no)} ${t().details}</a></div></article>`).join('') : '';
    $('#results').innerHTML = ((filter === 'all' || filter === 'direct')
      ? (list.length ? `<div class="grid">${list.map(trainCard).join('')}</div>` : '') : '') + connHtml
      || `<div class="empty">🚫 ${t().noResult}</div>`;
    bindFavs($('#results'));
  };
  $('#app').innerHTML = `<h1>${esc(stName(from))} → ${esc(stName(to))}</h1>
    <p class="muted">📅 ${num(dateStr)} · ${num(direct.length)} ${t().direct}</p>
    <div class="row"><label>${lang === 'bn' ? 'সাজান' : 'Sort'} <select id="sortSel" style="width:auto">
      <option value="dep">${t().sortDep}</option><option value="arr">${t().sortArr}</option>
      <option value="dur">${t().sortDur}</option><option value="name">${t().sortName}</option></select></label>
    <label>${lang === 'bn' ? 'ধরন' : 'Type'} <select id="filterSel" style="width:auto">
      <option value="all">${t().all}</option><option value="direct">${t().direct}</option>
      <option value="connecting">${t().connecting}</option></select></label>
    <span class="spacer"></span><button class="btn ghost" id="shareBtn">🔗 ${t().share}</button></div>
    <div id="routeMap" style="height:320px;border-radius:20px;border:1px solid var(--border);margin:14px 0"></div>
    <div id="results"><div class="loading"><div class="spinner"></div></div></div>`;
  render('dep', 'all');
  $('#sortSel').onchange = e => render(e.target.value, $('#filterSel').value);
  $('#filterSel').onchange = e => render($('#sortSel').value, e.target.value);
  $('#shareBtn').onclick = () => shareLink(`${stName(from)} → ${stName(to)}`);
  RailMap.route($('#routeMap'), byStation[from], byStation[to], `${from} → ${to}`);
}

function shareLink(title) {
  const url = location.href;
  if (navigator.share) navigator.share({ title, url }).catch(() => {});
  else if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => toast('🔗 ' + t().copied));
  else toast(url);
}

function trainsPage() {
  $('#app').innerHTML = `<h1>🚆 ${t().allTrains} <span class="muted small">(${num(TRAINS.length)})</span></h1>
    <input id="q" type="search" placeholder="🔍 ${t().searchTrain}" aria-label="${t().searchTrain}">
    <div id="list" style="margin-top:16px"></div>`;
  const render = q => {
    q = (q || '').trim().toLowerCase();
    const bnQ = (q || '').replace(/[০-৯]/g, d => BN_DIGITS.indexOf(d));
    const list = TRAINS.filter(tr => !q || String(tr.no).includes(bnQ) || tr.nameEn.toLowerCase().includes(q)
      || tr.nameBn.includes(q) || tr.from_.toLowerCase().includes(q) || tr.to.toLowerCase().includes(q)
      || stName(tr.from_).includes(q) || stName(tr.to).includes(q)
      || (byStation[tr.from_]||{}).code?.toLowerCase().includes(q) || (byStation[tr.to]||{}).code?.toLowerCase().includes(q));
    $('#list').innerHTML = list.length ? `<div class="grid">${list.map(trainCard).join('')}</div>`
      : `<div class="empty">🚫 ${t().noResult}</div>`;
    bindFavs($('#list'));
  };
  render(''); $('#q').oninput = e => render(e.target.value);
}

function trainPage(no) {
  const tr = TRAINS.find(x => x.no === +no);
  if (!tr) { $('#app').innerHTML = `<div class="error">🚫 ${t().noResult}</div>`; return; }
  const bn = lang === 'bn';
  const st = statusOf(tr), pair = TRAINS.find(x => x.nameEn === tr.nameEn && x.no !== tr.no);
  const a = byStation[tr.from_], b = byStation[tr.to];
  const km = distKm(a, b);
  const reports = Store.gpsReports().filter(r => r.trainNo === tr.no);
  const lastUser = reports[0] || null;
  const engine = Store.get('engine_' + tr.no, '');
  const etaDate = st.running ? new Date(Date.now() + st.etaMins * 60000) : null;
  const today = new Date();
  const dateLine = bn
    ? '📅 ' + ['রবি','সোম','মঙ্গল','বুধ','বৃহস্পতি','শুক্র','শনি'][today.getDay()] + ', ' + num(today.getDate()) + ' ' + ['জানু.','ফেব্রু.','মার্চ','এপ্রি.','মে','জুন','জুলাই','আগ.','সেপ্টে.','অক্টো.','নভে.','ডিসে.'][today.getMonth()]
    : '📅 ' + today.toDateString();
  const pct = st.running ? Math.round(st.progress * 100) : 0;
  $('#app').innerHTML = `
  <div class="train-head">
    <a class="back-btn" href="#/trains" aria-label="${bn ? 'ফিরে যান' : 'Back'}">←</a>
    <div><h1>${esc(nameOf(tr))} <span class="no-pill">${num(tr.no)}</span>
      <button class="fav-btn" data-fav="${tr.no}" aria-label="${t().favourite}">${Store.isFav(tr.no) ? '⭐' : '☆'}</button></h1>
    <div class="route-line">${esc(stName(tr.from_))} → <b>${esc(stName(tr.to))}</b> · ${esc(offText(tr))}</div></div>
  </div>

  <section class="ontrain-panel" aria-label="${bn ? 'আমি এই ট্রেনে আছি' : 'I am on this train'}">
    <div class="engine">
      <label for="engineIn">${bn ? 'ইঞ্জিন নম্বর' : 'Engine number'}</label>
      <div class="engine-row"><input id="engineIn" value="${esc(engine)}" placeholder="${bn ? 'জানান +' : 'Report +'}" autocomplete="off">
      <button type="button" id="engineSave">${bn ? 'সেভ' : 'Save'}</button></div>
    </div>
    <div class="toggle-side">
      <span class="lbl">${bn ? 'আমি এই ট্রেনে আছি' : 'I am on this train'}</span>
      <button type="button" id="onTrainToggle" class="switch" role="switch" aria-checked="false" aria-label="${bn ? 'আমি এই ট্রেনে আছি' : 'I am on this train'}"><i></i></button>
    </div>
  </section>
  <p class="gps-state" id="gpsState">${lastUser
    ? `<span class="badge user">USER REPORTED</span> ${bn ? 'শেষ অবস্থান' : 'Last position'}: ${num(lastUser.lat.toFixed(4))}, ${num(lastUser.lng.toFixed(4))} · ${new Date(lastUser.ts).toLocaleString()}`
    : (bn ? 'টগল চালু করলে আপনার অনুমতি নিয়ে অবস্থান «যাত্রীর রিপোর্ট» হিসেবে ম্যাপে দেখাবে (শুধু এই ডিভাইসে)।' : 'Turn the toggle on to share your position as USER REPORTED on the map (this device only).')}</p>

  <div class="tl-head"><span></span><span>${dateLine} <span class="badge scheduled">SCHEDULED</span></span>
    <span class="c">${bn ? 'আগমন' : 'Arrival'}</span><span class="c">${bn ? 'প্রস্থান' : 'Departure'}</span></div>
  <section class="tl-wrap" aria-label="${bn ? 'স্টেশন টাইমলাইন' : 'Station timeline'}">
    <div class="tl-line"><i style="height:${st.running ? pct : 0}%"></i></div>
    <div class="tl-row ${st.running ? 'passed' : ''}">
      <span class="tl-dot"></span>
      <div><div class="tl-name">${esc(stName(tr.from_))}</div>
        <div class="tl-sub">${a ? esc(a.code) : ''}${km ? ' · ' + num(0) + (bn ? ' কিমি' : ' km') : ''}</div></div>
      <div class="tl-time"><span class="dim">--:--</span></div>
      <div class="tl-time">${timeText(tr.dep)}</div>
    </div>
    <div class="tl-row ${st.running ? 'current' : ''}">
      <span class="tl-dot">${st.running ? '🚆' : ''}</span>
      <div><div class="tl-name">${st.running
          ? (bn ? 'ট্রেন চলছে' : 'Train en route') + ' · ' + num(pct) + '%'
          : (bn ? 'এখন চলছে না' : 'Not running now')}</div>
        <div class="tl-sub">${bn ? 'মাঝের স্টেশনের নাম/সময়/প্ল্যাটফর্ম এই ডাটায় নেই — বানানো হয়নি।' : 'Intermediate stations, times and platforms are not in this dataset — not fabricated.'}</div>
        ${st.running && etaDate ? `<span class="eta-chip">🕐 ${bn ? 'ইটিএ' : 'ETA'}: ${clockText(etaDate)} (${durText(st.etaMins)})</span>` : ''}
      </div>
      <div class="tl-time"><span class="dim">--:--</span></div>
      <div class="tl-time"><span class="dim">--:--</span></div>
    </div>
    <div class="tl-row">
      <span class="tl-dot"></span>
      <div><div class="tl-name">${esc(stName(tr.to))}</div>
        <div class="tl-sub">${b ? esc(b.code) : ''}${km ? ' · ≈' + num(Math.round(km)) + (bn ? ' কিমি (সরলরেখা)' : ' km (straight line)') : ''}</div>
        ${st.running && etaDate ? `<span class="eta-chip">🕐 ${bn ? 'ইটিএ' : 'ETA'}: ${clockText(etaDate)} (${t().scheduled})</span>` : ''}
      </div>
      <div class="tl-time">${timeText(tr.arr)}</div>
      <div class="tl-time"><span class="dim">--:--</span></div>
    </div>
  </section>
  <p class="tl-note">${bn
    ? 'বিলম্বের আসল তথ্য এই ডাটায় নেই, তাই বিলম্ব «—»। অবস্থান সময়সূচি-ভিত্তিক (SCHEDULED) — যাচাইকৃত লাইভ GPS নয়।'
    : 'Real delay data is not in this dataset, so delay is shown as “—”. Position is schedule-based (SCHEDULED), not verified live GPS.'}
    ${bn ? 'বিলম্ব' : 'Delay'}: <b>—</b></p>

  <div class="row" style="margin:14px 0">
    <button class="btn ghost" id="shareBtn">🔗 ${t().share}</button>
    <button class="btn ghost" id="remindBtn">⏰ ${t().remind}</button>
    ${pair ? `<a class="btn ghost" href="#/train/${pair.no}">↩ ${num(pair.no)} ${esc(nameOf(pair))}</a>` : ''}
  </div>

  <h2>🛰️ ${bn ? 'স্যাটেলাইট ম্যাপ' : 'Satellite Map'}</h2>
  <div class="map-shell train-map" id="trainMapShell">
    <div id="routeMap" style="height:100%"></div>
    <div class="map-controls">
      <button type="button" class="map-ctl active" id="layerSat">🛰️ ${bn ? 'স্যাটেলাইট' : 'Satellite'}</button>
      <button type="button" class="map-ctl" id="layerStreet">🗺️ ${bn ? 'মানচিত্র' : 'Map'}</button>
    </div>
    <button type="button" class="follow-btn" id="followBtn">◎ ${bn ? 'ট্রেনের সাথে চলুন' : 'Follow train'}</button>
  </div>
  <p class="small muted">${t().mapNote}</p>`;

  bindFavs($('#app'));
  const mapApi = RailMap.trainMap($('#routeMap'), a, b, {
    label: `${esc(nameOf(tr))} <b>${num(tr.no)}</b>`,
    userLabel: `${bn ? 'আমি' : 'Me'} · USER REPORTED`,
    running: st.running, progress: st.progress, userPos: lastUser
  });
  const satBtn = $('#layerSat'), streetBtn = $('#layerStreet');
  const setLayer = name => {
    if (!mapApi) { toast(bn ? '🗺️ ম্যাপ লোড হয়নি — ইন্টারনেট থাকলে স্যাটেলাইট ম্যাপ আসবে।' : '🗺️ Map not loaded — satellite map needs internet.'); return; }
    mapApi.setLayer(name);
    satBtn.classList.toggle('active', name === 'satellite');
    streetBtn.classList.toggle('active', name === 'street');
  };
  satBtn.onclick = () => setLayer('satellite');
  streetBtn.onclick = () => setLayer('street');
  $('#followBtn').onclick = () => {
    if (!mapApi) { toast(bn ? '🗺️ ম্যাপ লোড হয়নি।' : '🗺️ Map not loaded.'); return; }
    if (!mapApi.follow()) toast(bn ? '🚆 ট্রেন এখন চলছে না — পুরো রুট দেখানো হলো।' : '🚆 Train is not running — showing the full route.');
  };
  $('#engineSave').onclick = () => {
    const v = $('#engineIn').value.trim();
    Store.set('engine_' + tr.no, v);
    toast(v ? '✅ ' + (bn ? 'ইঞ্জিন নম্বর এই ডিভাইসে সেভ হয়েছে' : 'Engine number saved on this device') : '🗑');
  };
  const toggle = $('#onTrainToggle'), gpsState = $('#gpsState');
  const setToggle = on => toggle.setAttribute('aria-checked', on ? 'true' : 'false');
  if (gpsWatchTrain === tr.no && gpsWatchId !== null) setToggle(true);
  toggle.onclick = () => {
    const on = toggle.getAttribute('aria-checked') !== 'true';
    if (!on) {
      stopGpsWatch(); setToggle(false);
      if (mapApi) mapApi.setUser(null);
      gpsState.textContent = bn ? 'অবস্থান জানানো বন্ধ করা হয়েছে।' : 'Position sharing stopped.';
      toast('⏹ ' + (bn ? 'বন্ধ' : 'Stopped'));
      return;
    }
    if (!navigator.geolocation) { toast('📍 ' + t().unavailable); return; }
    gpsState.textContent = bn ? '📡 অবস্থান নেওয়া হচ্ছে…' : '📡 Getting your position…';
    stopGpsWatch();
    gpsWatchTrain = tr.no;
    gpsWatchId = navigator.geolocation.watchPosition(pos => {
      const r = { trainNo: tr.no, lat: pos.coords.latitude, lng: pos.coords.longitude,
        accuracy: pos.coords.accuracy, speed: pos.coords.speed, ts: Date.now(), status: 'USER_REPORTED' };
      Store.addGps(r); setToggle(true);
      if (mapApi) mapApi.setUser(r);
      gpsState.innerHTML = `<span class="badge user">USER REPORTED</span> ${num(r.lat.toFixed(4))}, ${num(r.lng.toFixed(4))} · ${new Date(r.ts).toLocaleTimeString()}`;
    }, () => {
      stopGpsWatch(); setToggle(false);
      gpsState.textContent = bn ? '📍 অবস্থানের অনুমতি পাওয়া যায়নি — টগল বন্ধ আছে।' : '📍 Location permission denied — toggle is off.';
      toast('📍 ' + (bn ? 'অনুমতি পাওয়া যায়নি' : 'Permission denied'));
    }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 10000 });
  };
  $('#shareBtn').onclick = () => shareLink(`${tr.no} ${nameOf(tr)}`);
  $('#remindBtn').onclick = async () => {
    if (!('Notification' in window)) return toast('🔕 ' + t().unavailable);
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return toast('🔕 ' + (bn ? 'নোটিফিকেশনের অনুমতি পাওয়া যায়নি।' : 'Notification permission denied.'));
    const now = new Date(); let dep = new Date(now); dep.setHours(...tr.dep.split(':').map(Number), 0, 0);
    if (dep < now) dep.setDate(dep.getDate() + 1);
    const ms = dep - now - 30 * 60000;
    if (ms > 0 && ms < 86400000) { setTimeout(() => new Notification('🚆 ' + nameOf(tr), { body: stName(tr.from_) + ' ' + tr.dep }), ms); toast('⏰ ' + (bn ? '৩০ মিনিট আগে মনে করিয়ে দেওয়া হবে (অ্যাপ খোলা থাকলে)।' : 'Reminder set for 30 min before departure (while app stays open).')); }
    else toast('⏰ ' + t().etaNa);
  };
}

function stationsPage() {
  $('#app').innerHTML = `<h1>📍 ${t().allStations}</h1><div class="grid">${STATIONS.map(s => {
    const dep = TRAINS.filter(x => x.from_ === s.nameEn).length, arr = TRAINS.filter(x => x.to === s.nameEn).length;
    return `<article class="card"><h3>${esc(stName(s.nameEn))}</h3><p class="muted">${esc(s.nameEn)} · ${s.code}<br>
      ${lang === 'bn' ? 'ছাড়ে' : 'Departures'}: ${num(dep)} · ${lang === 'bn' ? 'পৌঁছায়' : 'Arrivals'}: ${num(arr)}</p>
      <a class="btn ghost" href="#/station/${encodeURIComponent(s.nameEn)}">${t().details}</a></article>`;
  }).join('')}</div>`;
}

function stationPage(name) {
  const s = byStation[name];
  if (!s) { $('#app').innerHTML = `<div class="error">🚫 ${t().noResult}</div>`; return; }
  const deps = TRAINS.filter(x => x.from_ === name).sort((a, b) => mins(a.dep) - mins(b.dep));
  const arrs = TRAINS.filter(x => x.to === name).sort((a, b) => mins(a.arr) - mins(b.arr));
  const row = (tr, time, other) => `<tr><td>${timeText(time)}</td><td><a href="#/train/${tr.no}">${num(tr.no)} ${esc(nameOf(tr))}</a></td>
    <td>${esc(stName(other))}</td><td>${statusOf(tr).running ? `<span class="badge scheduled">● ${t().running}</span>` : `<span class="muted small">${esc(offText(tr))}</span>`}</td></tr>`;
  const table = (list, timeKey, otherKey) => list.length
    ? `<div class="card" style="overflow-x:auto"><table><thead><tr><th>${lang === 'bn' ? 'সময় (সময়সূচি)' : 'Time (scheduled)'}</th><th>${t().trains}</th><th>${lang === 'bn' ? 'স্টেশন' : 'Station'}</th><th>${lang === 'bn' ? 'অবস্থা' : 'Status'}</th></tr></thead>
       <tbody>${list.map(tr => row(tr, tr[timeKey], tr[otherKey])).join('')}</tbody></table></div>`
    : `<div class="empty">${t().noResult}</div>`;
  $('#app').innerHTML = `<h1>📍 ${esc(stName(name))}</h1><p class="muted">${esc(s.nameEn)} · ${s.code} · ${num(s.lat)}, ${num(s.lng)}</p>
    <div class="tabs" role="tablist">
      <button data-tab="dep" class="active">${t().departures} (${num(deps.length)})</button>
      <button data-tab="arr">${t().arrivals} (${num(arrs.length)})</button>
      <button data-tab="all">${t().all}</button></div>
    <div id="board"></div>
    <div id="stMap" style="height:340px;border-radius:20px;border:1px solid var(--border)"></div>`;
  const show = tab => { $('#board').innerHTML = tab === 'dep' ? table(deps, 'dep', 'to')
    : tab === 'arr' ? table(arrs, 'arr', 'from')
    : `<h2>${t().departures}</h2>${table(deps, 'dep', 'to')}<h2>${t().arrivals}</h2>${table(arrs, 'arr', 'from')}`; };
  show('dep');
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => {
    document.querySelectorAll('[data-tab]').forEach(x => x.classList.remove('active')); b.classList.add('active'); show(b.dataset.tab);
  });
  RailMap.route($('#stMap'), s, s, s.nameEn);
}

function mapPage() {
  const bn = lang === 'bn';
  const running = TRAINS.filter(tr => statusOf(tr).running)
    .sort((x, y) => statusOf(y).progress - statusOf(x).progress);
  $('#app').innerHTML = `<h1>🛰️ ${bn ? 'লাইভ ম্যাপ' : 'Live Map'}</h1><p class="muted">${t().mapNote}</p>
    <p><span class="badge live">LIVE</span> ${bn ? 'যাচাইকৃত GPS (এখনো সংযুক্ত নয়)' : 'Verified GPS (not connected yet)'} ·
    <span class="badge user">USER REPORTED</span> ${bn ? 'যাত্রীর রিপোর্ট' : 'Passenger report'} ·
    <span class="badge scheduled">SCHEDULED</span> ${t().scheduled} ·
    <span class="badge unavailable">UNAVAILABLE</span> ${t().unavailable}</p>
    <div class="map-shell" id="mapShell">
      <div id="map"></div>
      <div class="map-controls">
        <button type="button" class="map-ctl active" id="layerSat">🛰️ ${bn ? 'স্যাটেলাইট' : 'Satellite'}</button>
        <button type="button" class="map-ctl" id="layerStreet">🗺️ ${bn ? 'মানচিত্র' : 'Map'}</button>
      </div>
      <button type="button" class="follow-btn" id="followBtn">◎ ${bn ? 'ট্রেনের সাথে চলুন' : 'Follow train'}</button>
    </div>
    <div id="mapCard"></div>`;
  let selected = running[0] || null;
  const renderCard = () => {
    const el = $('#mapCard');
    if (!selected) {
      el.innerHTML = `<div class="empty" style="margin-top:14px">${t().notRunning} · ${t().etaNa}</div>`;
      return;
    }
    const tr = selected, st = statusOf(tr);
    const a = byStation[tr.from_], b = byStation[tr.to], km = distKm(a, b);
    const remainKm = (km && st.running) ? km * (1 - st.progress) : null;
    const avgSpeed = (km && duration(tr)) ? Math.round(km / (duration(tr) / 60)) : null;
    const etaDate = st.running ? new Date(Date.now() + st.etaMins * 60000) : null;
    const user = Store.gpsReports().find(r => r.trainNo === tr.no);
    el.innerHTML = `<section class="map-card" aria-label="${bn ? 'নির্বাচিত ট্রেন' : 'Selected train'}">
      <div class="speed"><b>${avgSpeed ? num(avgSpeed) : '—'}</b><span class="muted small">${bn ? 'কি/ঘ (গড়)' : 'km/h (avg)'}</span></div>
      <div class="next">${bn ? 'পরবর্তী' : 'Next'} <b>${esc(stName(tr.to))}</b>
        ${remainKm !== null ? `(${num(Math.round(remainKm))} ${bn ? 'কিমি' : 'km'})` : ''}</div>
      <div>${num(tr.no)} · ${esc(nameOf(tr))} · ${esc(stName(tr.from_))} → ${esc(stName(tr.to))}</div>
      <div class="delay-line">${bn ? 'বিলম্ব' : 'Delay'}: — ·
        ${user ? `<span class="ok">● USER REPORTED · ${new Date(user.ts).toLocaleTimeString()}</span>`
               : `<span class="ok">● SCHEDULED · ${bn ? 'সময়সূচি অনুযায়ী' : 'schedule-based'}</span>`}</div>
      ${st.running ? `<div class="bar" style="margin-top:12px"><i style="width:${Math.round(st.progress * 100)}%"></i></div>
      <p class="small muted">${t().progress}: ${num(Math.round(st.progress * 100))}% · ${bn ? 'ইটিএ' : 'ETA'}: ${etaDate ? clockText(etaDate) : '—'} (${t().scheduled})</p>` : ''}
      <div class="actions">
        <a href="#/train/${tr.no}">🚆 ${t().details}</a>
        <a href="#/reports">💬 ${bn ? 'চ্যাট / রিপোর্ট' : 'Chat / Reports'}</a>
      </div></section>`;
  };
  renderCard();
  const api = RailMap.init($('#map'), STATIONS, TRAINS, tr => statusOf(tr), t(), nameOf, stName, {
    num, onSelect: tr => { selected = tr; renderCard(); }
  });
  const satBtn = $('#layerSat'), streetBtn = $('#layerStreet');
  const setLayer = name => {
    if (!api) { toast(bn ? '🗺️ ম্যাপ লোড হয়নি — ইন্টারনেট থাকলে স্যাটেলাইট ম্যাপ আসবে।' : '🗺️ Map not loaded — satellite map needs internet.'); return; }
    api.setLayer(name);
    satBtn.classList.toggle('active', name === 'satellite');
    streetBtn.classList.toggle('active', name === 'street');
  };
  satBtn.onclick = () => setLayer('satellite');
  streetBtn.onclick = () => setLayer('street');
  $('#followBtn').onclick = () => {
    if (!api) { toast(bn ? '🗺️ ম্যাপ লোড হয়নি।' : '🗺️ Map not loaded.'); return; }
    if (!selected) { toast(bn ? '🚆 এখন কোনো ট্রেন চলছে না।' : '🚆 No train is running now.'); return; }
    api.follow(selected);
  };
}

function favouritesPage() {
  const favs = Store.favourites().map(no => TRAINS.find(x => x.no === no)).filter(Boolean);
  $('#app').innerHTML = `<h1>⭐ ${t().favourites}</h1>` + (favs.length
    ? `<div class="grid">${favs.map(trainCard).join('')}</div>`
    : `<div class="empty">☆ ${lang === 'bn' ? 'এখনো কোনো প্রিয় ট্রেন নেই। ট্রেনের কার্ডে ☆ চাপুন।' : 'No favourites yet. Tap ☆ on a train card.'}</div>`);
  bindFavs($('#app'), favouritesPage);
}

function accountPage() {
  const prefs = Store.get('notifyPrefs', { departure: true, delay: true, destination: true, notices: false });
  $('#app').innerHTML = `<h1>👤 ${t().account}</h1><div class="card"><p class="muted">${t().accountNote}</p>
    <label>${lang === 'bn' ? 'আপনার নাম (এই ডিভাইসে)' : 'Your name (on this device)'}
    <input id="nameIn" value="${esc(Store.get('profileName', ''))}"></label>
    <p><button class="btn" id="saveName">${lang === 'bn' ? 'সেভ করুন' : 'Save'}</button>
    <button class="btn ghost" id="notifyBtn">🔔 ${t().notify}</button></p>
    <h3>🔔 ${lang === 'bn' ? 'নোটিফিকেশন পছন্দ' : 'Notification preferences'}</h3>
    ${Object.keys(prefs).map(k => `<p><label style="color:var(--text)"><input type="checkbox" data-pref="${k}" ${prefs[k] ? 'checked' : ''} style="width:auto"> ${{departure:lang==='bn'?'ছাড়ার রিমাইন্ডার':'Departure reminders',delay:lang==='bn'?'দেরির আপডেট':'Delay updates',destination:lang==='bn'?'গন্তব্য অ্যালার্ট':'Destination alerts',notices:lang==='bn'?'রেলওয়ে ঘোষণা':'Railway announcements'}[k]||k}</label></p>`).join('')}
    <p class="small muted">${lang === 'bn' ? 'পুশ নোটিফিকেশন ব্যাকএন্ড যুক্ত হলে কাজ করবে; এখন পছন্দ এই ডিভাইসে সেভ থাকে।' : 'Push works once the backend is connected; preferences are saved on this device.'}</p></div>`;
  $('#saveName').onclick = () => { Store.set('profileName', $('#nameIn').value.trim()); toast('✅'); };
  $('#notifyBtn').onclick = async () => {
    if (!('Notification' in window)) return toast('🔕 ' + t().unavailable);
    toast(await Notification.requestPermission() === 'granted' ? '🔔 ✅' : '🔕');
  };
  document.querySelectorAll('[data-pref]').forEach(c => c.onchange = () => { prefs[c.dataset.pref] = c.checked; Store.set('notifyPrefs', prefs); toast('✅'); });
}

function routesPage() {
  const bn = lang === 'bn', today = localToday();
  $('#app').innerHTML = `<h1>📍 ${bn ? 'রুট পরিকল্পনা' : 'Route Planner'}</h1>
  <section class="card route-planner"><form id="routesForm" novalidate>
    <div class="ac"><label for="rFrom">${t().from}</label><input id="rFrom" autocomplete="off" placeholder="${bn ? 'ঢাকা / Dhaka / DA' : 'Dhaka / DA'}"><div class="ac-list" id="rFromList"></div></div>
    <button type="button" class="swap" id="rSwap" aria-label="Swap">⇄</button>
    <div class="ac"><label for="rTo">${t().to}</label><input id="rTo" autocomplete="off" placeholder="${bn ? 'চট্টগ্রাম / Chattogram' : 'Chattogram'}"><div class="ac-list" id="rToList"></div></div>
    <div><label for="rDate">${t().date}</label><input type="date" id="rDate" value="${today}" min="${today}"></div>
    <p id="rErr" class="error" style="display:none;border:0;padding:8px 0 0;text-align:left"></p>
    <button class="btn" type="submit" style="width:100%">🔍 ${t().search}</button></form></section>
  <h2>${t().popular}</h2><div class="row">${POPULAR.map(([a,b]) => `<button class="chip" data-rroute="${esc(a)}|${esc(b)}">${esc(stName(a))} → ${esc(stName(b))}</button>`).join('')}</div>
  ${Store.recent().length ? `<h2>🕘 ${t().recent}</h2><div class="row">${Store.recent().map(r => `<button class="chip" data-rroute="${esc(r.from)}|${esc(r.to)}">${esc(stName(r.from))} → ${esc(stName(r.to))}</button>`).join('')}</div>` : ''}`;
  const a = $('#rFrom'), b = $('#rTo');
  autocomplete(a, $('#rFromList')); autocomplete(b, $('#rToList'));
  $('#rSwap').onclick = () => { [a.value,b.value]=[b.value,a.value]; [a.dataset.value,b.dataset.value]=[b.dataset.value||'',a.dataset.value||'']; };
  document.querySelectorAll('[data-rroute]').forEach(x => x.onclick = () => { const [f,to]=x.dataset.rroute.split('|'); location.hash=`#/route/${encodeURIComponent(f)}/${encodeURIComponent(to)}/${today}`; });
  $('#routesForm').onsubmit = e => { e.preventDefault();
    const err=$('#rErr'), show=m=>{err.textContent='⚠️ '+m;err.style.display='block';};
    const resolve=inp=>inp.dataset.value||(STATIONS.find(s=>s.nameEn.toLowerCase()===inp.value.trim().toLowerCase()||s.nameBn===inp.value.trim()||s.code.toLowerCase()===inp.value.trim().toLowerCase())||{}).nameEn||'';
    const f=resolve(a), to=resolve(b), date=$('#rDate').value;
    if(!a.value.trim()||!b.value.trim()) return show(t().pickBoth);
    if(!f||!to) return show(t().invalidStation);
    if(f===to) return show(t().sameStation);
    if(!date||date<today) return show(t().pastDate);
    Store.addRecent({from:f,to}); location.hash=`#/route/${encodeURIComponent(f)}/${encodeURIComponent(to)}/${date}`;
  };
}
function livePage() {
  const bn=lang==='bn', running=TRAINS.filter(tr=>statusOf(tr).running).sort((a,b)=>statusOf(b).progress-statusOf(a).progress);
  $('#app').innerHTML=`<div class="row"><h1 style="margin:0">● ${t().liveNow}</h1><span class="badge scheduled">SCHEDULED</span><span class="spacer"></span><button class="btn ghost" id="liveRefresh">↻ ${bn?'রিফ্রেশ':'Refresh'}</button></div>
  <p class="muted">${t().mapNote}</p>${running.length?`<div class="grid">${running.map(trainCard).join('')}</div>`:`<div class="empty">${t().notRunning}</div>`}`;
  $('#liveRefresh').onclick=livePage; bindFavs($('#app'));
}
function stationStatusPage() {
  const bn=lang==='bn', now=new Date(), nowM=now.getHours()*60+now.getMinutes();
  $('#app').innerHTML=`<h1>🏠 ${bn?'স্টেশন অবস্থা':'Station Status'}</h1><p class="muted">${bn?'সময়সূচি অনুযায়ী আজকের পরের ছাড়া/পৌঁছানো — আসল লাইভ তথ্য নয়।':'Next scheduled departures/arrivals today — not verified live data.'}</p>
  <div class="grid">${STATIONS.map(s=>{
    const deps=TRAINS.filter(x=>x.from_===s.nameEn&&!isOffOn(x,now)&&mins(x.dep)>=nowM).sort((a,b)=>mins(a.dep)-mins(b.dep));
    const arrs=TRAINS.filter(x=>x.to===s.nameEn&&!isOffOn(x,now)&&mins(x.arr)>=nowM).sort((a,b)=>mins(a.arr)-mins(b.arr));
    return `<article class="card"><h3>${esc(stName(s.nameEn))}</h3><p class="muted">${esc(s.nameEn)} · ${s.code}</p>
    <p>🚆 ${bn?'পরের ছাড়া':'Next departure'}: ${deps[0]?`<a href="#/train/${deps[0].no}">${timeText(deps[0].dep)} · ${num(deps[0].no)} ${esc(nameOf(deps[0]))}</a>`:'—'}<br>
    🏁 ${bn?'পরের পৌঁছানো':'Next arrival'}: ${arrs[0]?`<a href="#/train/${arrs[0].no}">${timeText(arrs[0].arr)} · ${num(arrs[0].no)} ${esc(nameOf(arrs[0]))}</a>`:'—'}</p>
    <a class="btn ghost" href="#/station/${encodeURIComponent(s.nameEn)}">${t().details}</a></article>`;
  }).join('')}</div>`;
}
function localListPage(kind) {
  const bn=lang==='bn', isLost=kind==='lost';
  const key=isLost?'lostFound':'passengerReports';
  const items=Store.get(key,[]);
  const title=isLost?(bn?'হারানো-পাওয়া':'Lost & Found'):(bn?'যাত্রী রিপোর্ট বোর্ড':'Passenger Report Board');
  $('#app').innerHTML=`<h1>${isLost?'🔐':'💬'} ${title}</h1>
  <div class="card"><p class="muted">${bn?'এটি এই ডিভাইসের স্থানীয় বোর্ড — সার্ভারে পাঠানো হয় না, অন্য যাত্রীরা দেখতে পাবেন না। ব্যাকএন্ড যুক্ত হলে সবার জন্য চালু হবে।':'This is a local board on this device — not sent to a server or visible to other passengers. It becomes public when the backend is connected.'}</p>
  <form id="localForm">
    <label>${isLost?(bn?'ধরন':'Type'):(bn?'ট্রেন / স্টেশন':'Train / station')}
    ${isLost?`<select id="lfType"><option>${bn?'হারিয়েছি':'I lost something'}</option><option>${bn?'পেয়েছি':'I found something'}</option></select>`
             :`<input id="lfType" placeholder="${bn?'যেমন ৭০১ সুবর্ণ এক্সপ্রেস':'e.g. 701 Subarna Express'}">`}</label>
    <label>${isLost?(bn?'জিনিসের বিবরণ':'Item description'):(bn?'আপনার রিপোর্ট':'Your report')}
    <input id="lfText" required placeholder="${isLost?(bn?'যেমন: কালো ব্যাগ, ঢাকা স্টেশন':'e.g. Black bag, Dhaka station'):(bn?'যেমন: ট্রেনটি স্টেশনে দাঁড়িয়ে আছে':'e.g. Train is waiting at the station')}"></label>
    <label>${bn?'যোগাযোগ (ঐচ্ছিক, শুধু এই ডিভাইসে)':'Contact (optional, this device only)'}<input id="lfContact" autocomplete="off"></label>
    <p id="lfErr" class="error" style="display:none;border:0;padding:8px 0;text-align:left"></p>
    <button class="btn" type="submit" style="width:100%">${bn?'সেভ করুন':'Save'}</button></form></div>
  <h2>${bn?'সেভ করা তালিকা':'Saved list'} (${num(items.length)})</h2>
  <div id="localList">${items.length?items.map((x,i)=>`<article class="card"><div class="row"><b>${esc(x.type||'')}</b><span class="spacer"></span><button class="btn ghost" data-del="${i}">🗑 ${bn?'মুছুন':'Delete'}</button></div><p>${esc(x.text)}</p>${x.contact?`<p class="muted">📞 ${esc(x.contact)}</p>`:''}<p class="small muted">${new Date(x.ts).toLocaleString()} · ${bn?'শুধু এই ডিভাইসে':'This device only'}</p></article>`).join(''):`<div class="empty">${bn?'এখনো কিছু সেভ করা হয়নি।':'Nothing saved yet.'}</div>`}</div>`;
  $('#localForm').onsubmit=e=>{e.preventDefault();const text=$('#lfText').value.trim();
    if(!text){const er=$('#lfErr');er.textContent='⚠️ '+(bn?'বিবরণ লিখুন।':'Please write a description.');er.style.display='block';return;}
    const a=Store.get(key,[]);a.unshift({type:$('#lfType').value.trim(),text,contact:$('#lfContact').value.trim(),ts:Date.now()});Store.set(key,a.slice(0,50));
    toast('✅ '+(bn?'এই ডিভাইসে সেভ হয়েছে':'Saved on this device'));localListPage(kind);};
  document.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{const a=Store.get(key,[]);a.splice(+b.dataset.del,1);Store.set(key,a);toast('🗑');localListPage(kind);});
}
function reportsPage(){ localListPage('reports'); }
function lostPage(){ localListPage('lost'); }
function coachPage() {
  const bn=lang==='bn', saved=Store.get('coachNote',{});
  $('#app').innerHTML=`<h1>🚃 ${bn?'বগির অবস্থান':'Coach Position'}</h1>
  <div class="card"><p class="muted">${bn?'আসল বগি-সাজানো রেলওয়ের লাইভ ডাটা ছাড়া জানা যায় না, তাই ভুয়া অবস্থান দেখানো হয় না। এখানে নিজের ট্রেন, বগি ও আসন সেভ করে প্ল্যাটফর্মে খোঁজার চেকলিস্ট ব্যবহার করুন।':'Real coach order cannot be known without live railway data, so no fake position is shown. Save your train, coach and seat here and use the platform checklist.'}</p>
  <form id="coachForm"><label>${bn?'ট্রেনের নাম / নম্বর':'Train name / number'}<input id="coachTrain" value="${esc(saved.train||'')}" placeholder="${bn?'যেমন ৭০১ সুবর্ণ এক্সপ্রেস':'e.g. 701 Subarna Express'}"></label>
  <div class="row"><label style="flex:1">${bn?'বগি':'Coach'}<input id="coachName" value="${esc(saved.coach||'')}" placeholder="KA / খ"></label>
  <label style="flex:1">${bn?'আসন':'Seat'}<input id="coachSeat" value="${esc(saved.seat||'')}" placeholder="12"></label></div>
  <button class="btn" type="submit" style="width:100%">${bn?'সেভ করুন':'Save'}</button></form>
  <div id="coachSaved">${saved.train?`<p>✅ <b>${esc(saved.train)}</b> · ${bn?'বগি':'Coach'} ${esc(saved.coach||'—')} · ${bn?'আসন':'Seat'} ${esc(saved.seat||'—')}</p>`:''}</div></div>
  <section class="card"><h2 style="margin-top:0">✅ ${bn?'প্ল্যাটফর্ম চেকলিস্ট':'Platform checklist'}</h2>
  <p>1. ${bn?'স্টেশনের ডিসপ্লে/ঘোষণায় বগির ক্রম মিলিয়ে নিন।':'Check the station display/announcement for coach order.'}</p>
  <p>2. ${bn?'টিকিটের বগি ও আসন আবার দেখুন।':'Recheck coach and seat on your ticket.'}</p>
  <p>3. ${bn?'ট্রেন থামার পর বগির গায়ের নাম মিলিয়ে উঠুন।':'After the train stops, match the coach name on its side before boarding.'}</p>
  <p><a class="btn ghost" href="#/trains">🚆 ${t().allTrains}</a> <a class="btn ghost" href="#/stations">📍 ${t().allStations}</a></p></section>`;
  $('#coachForm').onsubmit=e=>{e.preventDefault();Store.set('coachNote',{train:$('#coachTrain').value.trim(),coach:$('#coachName').value.trim(),seat:$('#coachSeat').value.trim()});toast('✅');coachPage();};
}

function renderNav() {
  const items = [['#/', t().home], ['#/trains', t().trains], ['#/stations', t().stations],
    ['#/map', t().map], ['#/favourites', t().favourites], ['#/account', t().account]];
  const cur = location.hash || '#/';
  $('#mainNav').innerHTML = items.map(([h, label]) =>
    `<a href="${h}" class="${cur === h || (h !== '#/' && cur.startsWith(h)) ? 'active' : ''}">${label}</a>`).join('');
  $('#langBtn').textContent = lang === 'bn' ? 'EN' : 'বাংলা';
  $('#themeBtn').textContent = theme === 'dark' ? '☀️' : '🌙';
  $('#footNote').textContent = t().foot;
  const bottomLabels = lang === 'bn' ? ['হোম','রুট','লাইভ ম্যাপ','ট্রেন','প্রোফাইল'] : ['Home','Routes','Live Map','Trains','Profile'];
  document.querySelectorAll('.bottom-nav a').forEach((a, i) => {
    if (a.lastChild) a.lastChild.textContent = bottomLabels[i];
    const h = a.getAttribute('href');
    a.classList.toggle('active', cur === h || (h === '#/routes' && cur.startsWith('#/route/')) || (h === '#/trains' && cur.startsWith('#/train/')));
  });
  document.documentElement.lang = lang;
}
function netStatus() {
  const el = $('#netStatus'); el.textContent = navigator.onLine ? t().online : t().offline;
  el.classList.toggle('off', !navigator.onLine);
}
function router() {
  document.body.classList.toggle('home-mode', !(location.hash||'#/').replace(/^#\//,'').split('/')[0]);
  renderNav(); netStatus();
  const parts = (location.hash || '#/').replace(/^#\//, '').split('/').map(decodeURIComponent);
  window.scrollTo(0, 0);
  try {
    if (!parts[0]) homePage();
    else if (parts[0] === 'route') routePage(parts[1], parts[2], parts[3]);
    else if (parts[0] === 'trains') trainsPage();
    else if (parts[0] === 'train') trainPage(parts[1]);
    else if (parts[0] === 'stations') stationsPage();
    else if (parts[0] === 'station') stationPage(parts[1]);
    else if (parts[0] === 'map') mapPage();
    else if (parts[0] === 'favourites') favouritesPage();
    else if (parts[0] === 'account') accountPage();
    else if (parts[0] === 'routes') routesPage();
    else if (parts[0] === 'live') livePage();
    else if (parts[0] === 'station-status') stationStatusPage();
    else if (parts[0] === 'reports') reportsPage();
    else if (parts[0] === 'lost') lostPage();
    else if (parts[0] === 'coach') coachPage();
    else $('#app').innerHTML = `<div class="error">🚫 ${t().noResult}</div>`;
  } catch (e) {
    $('#app').innerHTML = `<div class="error">⚠️ ${lang === 'bn' ? 'কিছু একটা ভুল হয়েছে। পেজটি আবার লোড করুন।' : 'Something went wrong. Please reload.'}</div>`;
  }
  document.title = 'RAILWAY LIVE BD — ' + (parts[0] || t().home);
}
document.documentElement.dataset.theme = theme;
$('#langBtn').onclick = () => { lang = lang === 'bn' ? 'en' : 'bn'; Store.set('lang', lang); router(); };
$('#themeBtn').onclick = () => { theme = theme === 'dark' ? 'light' : 'dark'; Store.set('theme', theme); document.documentElement.dataset.theme = theme; renderNav(); };
window.addEventListener('hashchange', router);
window.addEventListener('online', netStatus); window.addEventListener('offline', netStatus);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('service-worker.js').catch(() => {});
router();
})();
