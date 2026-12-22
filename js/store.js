// Local store (device only). Backend sync interface: when Supabase is connected,
// replace these with REST calls documented in docs/API.md — never put service-role keys here.
window.Store = {
  get(k, d) { try { const v = localStorage.getItem('rlbd_' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('rlbd_' + k, JSON.stringify(v)); } catch (e) {} },
  favourites() { return this.get('favs', []); },
  toggleFav(no) { let f = this.favourites(); f = f.includes(no) ? f.filter(x => x !== no) : [...f, no]; this.set('favs', f); return f.includes(no); },
  isFav(no) { return this.favourites().includes(no); },
  recent() { return this.get('recent', []); },
  addRecent(r) { let a = this.recent().filter(x => !(x.from === r.from && x.to === r.to)); a.unshift(r); this.set('recent', a.slice(0, 6)); },
  gpsReports() { return this.get('gps', []); },
  addGps(r) { const a = this.gpsReports(); a.unshift(r); this.set('gps', a.slice(0, 20)); }
};
window.Backend = { connected: false, supabaseUrl: '', anonKey: '' }; // filled by owner; anon key only, RLS protects data
