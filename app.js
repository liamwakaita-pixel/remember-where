/* 請記得我在哪 — 個人物品收納紀錄 */
(() => {
'use strict';

const cfg = window.APP_CONFIG || {};
const DEMO = !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY;
const DEFAULT_CATS = ['衣物', '鞋包配件', '文件證件', '3C 電子', '藥品保健', '工具五金', '廚房用品', '清潔日用', '季節用品', '書籍文具', '紀念收藏', '其他'];

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uuid = () => (crypto.randomUUID ? crypto.randomUUID()
  : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16)));
const pad = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const nowIso = () => new Date().toISOString();
const toDate = s => { if (!s) return null; const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
const daysFrom = s => { const d = toDate(s); return d ? Math.round((d - toDate(today())) / 864e5) : null; };
const fmtDate = s => s ? String(s).slice(0, 10).replace(/-/g, '/') : '';
const fmtTime = iso => { const d = new Date(iso); return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const ago = iso => {
  const days = Math.floor((Date.now() - new Date(iso)) / 864e5);
  if (!(days >= 1)) return '今天';
  if (days < 30) return `${days} 天前`;
  if (days < 365) return `${Math.floor(days / 30)} 個月前`;
  return `${(days / 365).toFixed(1).replace(/\.0$/, '')} 年前`;
};
const th = p => String(p).replace(/\.jpg$/, '_t.jpg');
const norm = s => String(s ?? '').toLowerCase();
const store = {
  get(k, d) { try { const v = localStorage.getItem('rw-' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('rw-' + k, JSON.stringify(v)); } catch { /* ignore */ } }
};
const errText = e => {
  const m = String(e?.message || e || '');
  if (/relation .* does not exist|Could not find the table|PGRST205|42P01/i.test(m + (e?.code || ''))) return '資料表還沒建立：請到 Supabase 的 SQL Editor 執行 supabase/schema.sql。';
  if (/permission denied for (table|schema)|42501/i.test(m + (e?.code || ''))) return '資料表沒有開放存取權限：請到 Supabase 的 SQL Editor 再執行一次 supabase/schema.sql。';
  if (/Bucket not found/i.test(m)) return '照片空間還沒建立：請到 Supabase 的 SQL Editor 執行 supabase/schema.sql。';
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return '連不上網路，請稍後再試。';
  if (/Invalid login credentials/i.test(m)) return 'Email 或密碼不對。';
  if (/Email not confirmed/i.test(m)) return '這個 Email 還沒完成驗證，請先點確認信裡的連結。';
  if (/User already registered/i.test(m)) return '這個 Email 已經註冊過了，請直接登入。';
  if (/Password should be at least/i.test(m)) return '密碼至少要 6 個字元。';
  if (/rate limit/i.test(m)) return '操作太頻繁，請稍等一下再試。';
  return m || '發生錯誤';
};

function blobToData(b) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); }); }
async function shrink(file, max, q) {
  let src;
  try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch {
    src = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('無法讀取這張照片')); i.src = URL.createObjectURL(file); });
  }
  const w = src.width, h = src.height, s = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas'); c.width = Math.round(w * s); c.height = Math.round(h * s);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('照片轉換失敗')), 'image/jpeg', q));
}
function download(name, blob) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}

/* ---------- data backends ---------- */
function supaApi() {
  const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  let userId = null;
  const ok = ({ data, error }) => { if (error) throw error; return data; };
  const back = location.origin + location.pathname;
  return {
    mode: 'cloud',
    start(cb) { sb.auth.onAuthStateChange((ev, s) => { userId = s?.user?.id || null; setTimeout(() => cb(ev, s?.user || null), 0); }); },
    signIn: async (email, password) => ok(await sb.auth.signInWithPassword({ email, password })),
    signUp: async (email, password) => ok(await sb.auth.signUp({ email, password, options: { emailRedirectTo: back } })),
    reset: async email => ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: back })),
    setPassword: async password => ok(await sb.auth.updateUser({ password })),
    signOut: () => sb.auth.signOut(),
    async all(t) {
      let out = [];
      for (let from = 0; ; from += 1000) {
        const rows = ok(await sb.from(t).select('*').order('id').range(from, from + 999));
        out = out.concat(rows);
        if (rows.length < 1000) return out;
      }
    },
    movesOf: async id => ok(await sb.from('moves').select('*').eq('item_id', id).order('moved_at', { ascending: false })),
    insert: async (t, row) => ok(await sb.from(t).insert(row).select().single()),
    update: async (t, id, patch) => ok(await sb.from(t).update(patch).eq('id', id).select().single()),
    remove: async (t, id) => { ok(await sb.from(t).delete().eq('id', id)); },
    async upsert(t, rows) { for (let i = 0; i < rows.length; i += 500) ok(await sb.from(t).upsert(rows.slice(i, i + 500))); },
    async putPhoto(full, thumb) {
      const p = `${userId}/${uuid()}.jpg`;
      ok(await sb.storage.from('photos').upload(p, full, { contentType: 'image/jpeg' }));
      ok(await sb.storage.from('photos').upload(th(p), thumb, { contentType: 'image/jpeg' }));
      return p;
    },
    async urls(paths) {
      const m = {};
      ok(await sb.storage.from('photos').createSignedUrls(paths, 3600)).forEach(d => { if (d.signedUrl) m[d.path] = d.signedUrl; });
      return m;
    },
    async dropPhotos(paths) { if (paths.length) ok(await sb.storage.from('photos').remove(paths)); }
  };
}

function demoApi() {
  const KEY = 'rw-demo-v1';
  let db = null;
  try { db = JSON.parse(localStorage.getItem(KEY)); } catch { /* ignore */ }
  db = db || { categories: [], locations: [], items: [], moves: [], photos: {} };
  db.tags = db.tags || [];
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(db)); }
    catch { throw new Error('這台裝置的瀏覽器空間滿了。示範模式只能放少量照片，接上雲端就沒有這個限制。'); }
  };
  const base = {
    categories: () => ({ sort: 0 }),
    tags: () => ({ sort: 0 }),
    locations: () => ({ parent_id: null, note: '', photos: [] }),
    items: () => ({ category_id: null, location_id: null, stored_at: today(), quantity: 1, tags: [], note: '', photos: [], expires_at: null, lent_to: null, lent_at: null, moved_at: nowIso(), updated_at: nowIso() }),
    moves: () => ({ from_path: '', to_path: '', note: '', moved_at: nowIso() })
  };
  const copy = r => JSON.parse(JSON.stringify(r));
  return {
    mode: 'demo',
    start(cb) { setTimeout(() => cb('INITIAL_SESSION', { id: 'demo', email: '' }), 0); },
    signOut: async () => {},
    all: async t => copy(db[t]),
    movesOf: async id => copy(db.moves.filter(m => m.item_id === id).sort((a, b) => b.moved_at.localeCompare(a.moved_at))),
    async insert(t, row) { const r = { id: uuid(), ...base[t](), created_at: nowIso(), ...row }; db[t].push(r); save(); return copy(r); },
    async update(t, id, patch) { const r = db[t].find(x => x.id === id); if (!r) throw new Error('找不到這筆資料'); Object.assign(r, patch); save(); return copy(r); },
    async remove(t, id) {
      if (t === 'locations' && db.locations.some(l => l.parent_id === id)) throw new Error('裡面還有下一層');
      db[t] = db[t].filter(x => x.id !== id);
      if (t === 'items') db.moves = db.moves.filter(m => m.item_id !== id);
      if (t === 'categories') db.items.forEach(i => { if (i.category_id === id) i.category_id = null; });
      save();
    },
    async upsert(t, rows) {
      rows.forEach(row => { const i = db[t].findIndex(x => x.id === row.id); if (i >= 0) db[t][i] = { ...db[t][i], ...row }; else db[t].push({ ...base[t](), created_at: nowIso(), ...row }); });
      save();
    },
    async putPhoto(full, thumb) {
      const p = `demo/${uuid()}.jpg`;
      db.photos[p] = await blobToData(full); db.photos[th(p)] = await blobToData(thumb);
      try { save(); } catch (e) { delete db.photos[p]; delete db.photos[th(p)]; throw e; }
      return p;
    },
    urls: async paths => Object.fromEntries(paths.filter(p => db.photos[p]).map(p => [p, db.photos[p]])),
    async dropPhotos(paths) { paths.forEach(p => delete db.photos[p]); save(); }
  };
}

/* ---------- state ---------- */
const S = {
  user: null, ready: false, cats: [], locs: [], items: [],
  tags: [], tagsOk: true,
  q: '', f: { cat: '', tag: '', st: '', sort: 'recent' },
  open: new Set(store.get('open', [])), deep: store.get('deep', true), sel: null, selLoc: null,
  urls: {}, urlAt: 0, loadedAt: 0
};
let locMap = new Map(), catMap = new Map(), kids = new Map(), totals = new Map();
let api = null;
let lastHash = null;

function index() {
  locMap = new Map(S.locs.map(l => [l.id, l]));
  catMap = new Map(S.cats.map(c => [c.id, c]));
  kids = new Map();
  S.locs.forEach(l => {
    const k = l.parent_id && locMap.has(l.parent_id) ? l.parent_id : '';
    if (!kids.has(k)) kids.set(k, []);
    kids.get(k).push(l);
  });
  kids.forEach(a => a.sort((x, y) => x.name.localeCompare(y.name, 'zh-Hant')));
  S.cats.sort((a, b) => (a.sort - b.sort) || a.name.localeCompare(b.name, 'zh-Hant'));
  S.tags.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'));
  const direct = new Map();
  S.items.forEach(i => direct.set(i.location_id, (direct.get(i.location_id) || 0) + 1));
  totals = new Map();
  const walk = (id, seen) => {
    if (seen.has(id)) return 0; seen.add(id);
    let n = direct.get(id) || 0;
    (kids.get(id) || []).forEach(c => { n += walk(c.id, seen); });
    totals.set(id, n); return n;
  };
  const seen = new Set();
  (kids.get('') || []).forEach(l => walk(l.id, seen));
}
const chain = id => { const out = [], seen = new Set(); let l = locMap.get(id); while (l && !seen.has(l.id)) { seen.add(l.id); out.unshift(l); l = locMap.get(l.parent_id); } return out; };
const pathText = id => chain(id).map(l => l.name).join(' › ') || '（未指定收納地）';
const descendants = id => { const out = []; const walk = i => (kids.get(i) || []).forEach(c => { if (!out.includes(c.id)) { out.push(c.id); walk(c.id); } }); walk(id); return out; };
const itemsIn = (id, deep) => { const set = new Set([id, ...(deep ? descendants(id) : [])]); return S.items.filter(i => set.has(i.location_id)); };
const treeOrder = () => { const out = []; const walk = (pid, d) => (kids.get(pid) || []).forEach(l => { out.push({ l, d }); walk(l.id, d + 1); }); walk('', 0); return out; };
const replaceItem = r => { const k = S.items.findIndex(x => x.id === r.id); if (k >= 0) S.items[k] = r; else S.items.push(r); };
const replaceLoc = r => { const k = S.locs.findIndex(x => x.id === r.id); if (k >= 0) S.locs[k] = r; else S.locs.push(r); };
const tagCounts = () => { const m = new Map(); S.items.forEach(i => (i.tags || []).forEach(t => m.set(t, (m.get(t) || 0) + 1))); return m; };
// 自訂的標籤清單在前，物品上用過但不在清單裡的接在後面（用得多的排前面）
const allTags = () => {
  const m = tagCounts(), saved = S.tags.map(t => t.name);
  return [...saved, ...[...m.keys()].filter(t => !saved.includes(t)).sort((a, b) => m.get(b) - m.get(a))];
};
const splitTags = s => [...new Set(String(s).split(/[\s,，、]+/).map(x => x.trim()).filter(Boolean))];
// 把新名稱加進標籤清單（已存在就略過）
async function saveTags(names) {
  if (!S.tagsOk) return;
  for (const name of names) {
    if (S.tags.some(t => t.name === name)) continue;
    try { S.tags.push(await api.insert('tags', { name })); } catch (e) { console.warn(e); if (/tags|42P01|PGRST205/i.test(String(e?.message) + e?.code)) { S.tagsOk = false; return; } }
  }
}
const catOptions = sel => `<option value="">（不分類）</option>${S.cats.map(c => `<option value="${esc(c.id)}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}<option value="__new">＋ 新增分類…</option>`;
async function newCategory() {
  const name = await askText('新增分類', '', '例如：露營用品');
  if (!name) return null;
  const ex = S.cats.find(c => c.name === name);
  if (ex) return ex;
  const c = await api.insert('categories', { name, sort: S.cats.length ? Math.max(...S.cats.map(x => x.sort)) + 1 : 0 });
  S.cats.push(c); index(); return c;
}
const idleLimit = () => store.get('idle', 365);
const touchedAt = i => i.updated_at || i.moved_at || i.created_at;
const isIdle = i => (Date.now() - new Date(touchedAt(i))) / 864e5 >= idleLimit();
const expState = i => {
  const d = daysFrom(i.expires_at);
  if (d === null) return null;
  if (d < 0) return { cls: 'bad', txt: `已過期 ${-d} 天` };
  if (d === 0) return { cls: 'bad', txt: '今天到期' };
  if (d <= 30) return { cls: 'warn', txt: `${d} 天後到期` };
  return { cls: '', txt: `${fmtDate(i.expires_at)} 到期` };
};
function search(q, list = S.items) {
  const terms = norm(q).split(/\s+/).filter(Boolean);
  if (!terms.length) return list;
  return list.filter(i => {
    const h = norm([i.name, (i.tags || []).join(' '), i.note, catMap.get(i.category_id)?.name, pathText(i.location_id), i.lent_to].join(' '));
    return terms.every(t => h.includes(t));
  });
}

/* ---------- small UI pieces ---------- */
const ICON_SEARCH = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
const thumb = (p, name) => p ? `<img class="thumb" data-p="${esc(th(p))}" alt="">` : `<span class="thumb ph" aria-hidden="true">${esc([...(name || '?')][0])}</span>`;
function itemRow(i) {
  const c = catMap.get(i.category_id), ex = expState(i);
  return `<a class="row" href="#item-${esc(i.id)}">${thumb(i.photos?.[0], i.name)}
    <span class="row-main"><b>${esc(i.name)}${i.quantity > 1 ? ` <small>×${esc(i.quantity)}</small>` : ''}</b>
    <span class="path">${esc(pathText(i.location_id))}</span>
    <span class="meta">${c ? `<span class="chip">${esc(c.name)}</span>` : ''}${i.lent_to ? `<span class="chip lent">借給 ${esc(i.lent_to)}</span>` : ''}${ex && ex.cls ? `<span class="chip ${ex.cls}">${esc(ex.txt)}</span>` : ''}</span></span></a>`;
}
const selRow = i => `<label class="selrow"><input type="checkbox" data-sel="${esc(i.id)}" ${S.sel?.has(i.id) ? 'checked' : ''}>${thumb(i.photos?.[0], i.name)}<span class="row-main"><b>${esc(i.name)}</b><span class="path">${esc(pathText(i.location_id))}</span></span></label>`;
const gallery = photos => photos?.length ? `<div class="gallery">${photos.map(p => `<button type="button" data-view="${esc(p)}" aria-label="放大照片"><img data-p="${esc(p)}" alt=""></button>`).join('')}</div>` : '';
const crumbs = (id, big) => { const ch = chain(id); return `<div class="crumbs${big ? ' big' : ''}">${ch.length ? ch.map(l => `<a href="#loc-${esc(l.id)}">${esc(l.name)}</a>`).join('<i>›</i>') : '<span class="muted">未指定收納地</span>'}</div>`; };

async function hydrate(root = document) {
  const imgs = $$('img[data-p]:not([src])', root);
  if (!imgs.length) return;
  if (Date.now() - S.urlAt > 50 * 60e3) { Object.keys(S.urls).forEach(k => { if (!String(S.urls[k]).startsWith('blob:')) delete S.urls[k]; }); S.urlAt = Date.now(); }
  const need = [...new Set(imgs.map(i => i.dataset.p).filter(p => !(p in S.urls)))];
  for (let k = 0; k < need.length; k += 100) {
    const part = need.slice(k, k + 100);
    try { Object.assign(S.urls, await api.urls(part)); } catch (e) { console.warn(e); }
    part.forEach(p => { if (!(p in S.urls)) S.urls[p] = ''; });
  }
  imgs.forEach(i => { const u = S.urls[i.dataset.p]; if (u) i.src = u; else i.classList.add('broken'); });
}

let toastTimer;
function toast(msg, action) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button">${esc(action.label)}</button>` : ''}`;
  if (action) t.querySelector('button').onclick = () => { t.classList.remove('on'); action.fn(); };
  t.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), action ? 7000 : 3500);
}
const fail = e => { console.error(e); toast(errText(e)); };

function ask(msg, okLabel = '確定', danger = false) {
  return new Promise(res => {
    const d = $('#ask');
    d.innerHTML = `<form method="dialog" class="form"><p>${esc(msg)}</p><div class="acts"><button type="button" class="btn" data-close>取消</button><button class="btn pri" value="yes" ${danger ? 'style="background:var(--bad);border-color:var(--bad);color:#fff"' : ''}>${esc(okLabel)}</button></div></form>`;
    d.onclose = () => { if (!d.open) res(d.returnValue === 'yes'); };
    d.returnValue = ''; if (d.open) d.close(); d.showModal();
  });
}
function askText(title, value = '', placeholder = '') {
  return new Promise(res => {
    const d = $('#ask');
    d.innerHTML = `<form method="dialog" class="form"><p><b>${esc(title)}</b></p><input id="askIn" maxlength="80" value="${esc(value)}" placeholder="${esc(placeholder)}"><div class="acts"><button type="button" class="btn" data-close>取消</button><button class="btn pri" value="yes">確定</button></div></form>`;
    d.onclose = () => { if (!d.open) res(d.returnValue === 'yes' ? $('#askIn', d).value.trim() : null); };
    d.returnValue = ''; if (d.open) d.close(); d.showModal(); $('#askIn', d).select();
  });
}
function info(msg) { return ask(msg, '知道了'); }

function openSheet(html, id = 'sheet') {
  const d = $('#' + id);
  d.innerHTML = html;
  if (!d.open) d.showModal();
  d.scrollTop = 0;
  return d;
}
function closeSheet(id = 'sheet') { const d = $('#' + id); if (d.open) d.close(); }
document.addEventListener('click', e => {
  const d = e.target.closest('dialog');
  if (e.target.matches('dialog.sheet')) { const r = e.target.getBoundingClientRect(); if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) e.target.close(); }
  if (d && e.target.closest('[data-close]')) d.close();
});
$('#viewer').addEventListener('click', () => $('#viewer').close());
function viewPhoto(p) { const v = $('#viewer'), img = $('img', v); img.removeAttribute('src'); img.dataset.p = p; v.showModal(); hydrate(v); }

/* ---------- views ---------- */
function main(html) { $('#main').innerHTML = html; }

function route() {
  if (!S.ready) return;
  const h = decodeURIComponent(location.hash.slice(1)) || 'home';
  const changed = h !== lastHash;
  if (changed) S.sel = null;
  lastHash = h;
  const tab = h.startsWith('item-') ? 'items' : h.startsWith('loc-') ? 'places' : h;
  $$('#nav a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
  if (h === 'items') vItems();
  else if (h === 'places') vPlaces();
  else if (h === 'more') vMore();
  else if (h.startsWith('item-')) vItem(h.slice(5));
  else if (h.startsWith('loc-')) vLoc(h.slice(4));
  else vHome();
  hydrate($('#main'));
  if (changed) window.scrollTo(0, 0);
}
const refresh = () => { index(); route(); };

function vHome() {
  const hasAny = S.items.length || S.locs.length;
  main(`<section class="hero">
    <h1>請記得我在哪${DEMO ? '<a class="pill" href="#more">示範模式</a>' : ''}</h1>
    <label class="search">${ICON_SEARCH}<input id="q" type="search" placeholder="找什麼？例如：護照、冬季外套" value="${esc(S.q)}" autocomplete="off" enterkeyhint="search" aria-label="搜尋物品"></label>
    <p class="stat"><b>${S.items.length}</b> 件物品 · <b>${S.locs.length}</b> 個收納地</p>
  </section>
  <div id="res"></div>
  <div id="dash">${hasAny ? dash() : emptyHome()}</div>`);
  const q = $('#q');
  const upd = () => {
    S.q = q.value;
    const has = S.q.trim();
    $('#dash').hidden = !!has;
    $('#res').innerHTML = has ? results(S.q) : '';
    hydrate($('#res'));
  };
  q.addEventListener('input', upd);
  if (S.q) upd();
}
function results(q) {
  const its = search(q);
  const terms = norm(q).split(/\s+/).filter(Boolean);
  const locs = S.locs.filter(l => { const h = norm(pathText(l.id)); return terms.every(t => h.includes(t)); }).slice(0, 6);
  return `${locs.length ? `<section class="card"><h3>收納地</h3>${locs.map(l => `<a class="row slim" href="#loc-${esc(l.id)}"><span class="row-main"><b>${esc(l.name)}</b><span class="path">${esc(pathText(l.id))}</span></span><span class="n">${totals.get(l.id) || 0} 件</span></a>`).join('')}</section>` : ''}
  <section class="card"><h3>物品 <span class="muted">${its.length}</span></h3><div class="list">${its.slice(0, 60).map(itemRow).join('') || '<p class="muted pad">找不到符合的物品。試試別的關鍵字，或用標籤、收納地名稱搜尋。</p>'}</div>
  ${its.length > 60 ? `<p class="pad"><a href="#items">在「物品」頁看全部 ${its.length} 件 ›</a></p>` : ''}</section>`;
}
function emptyHome() {
  return `<section class="card empty"><h3>開始記錄你的東西</h3>
    <p>先建立收納地，再把物品收進去。之後忘了放哪，搜尋一下就知道。</p>
    <ol class="steps"><li>建立收納地，例如「臥室 › 衣櫃」</li><li>收東西：拍照、填名稱</li><li>要找時搜尋</li></ol>
    <div class="acts"><button class="btn" data-act="newLoc">＋ 新增收納地</button><button class="btn pri" data-act="add">＋ 收東西</button></div></section>`;
}
function dash() {
  const exp = S.items.filter(i => { const d = daysFrom(i.expires_at); return d !== null && d <= 30; }).sort((a, b) => a.expires_at.localeCompare(b.expires_at));
  const expired = exp.filter(i => daysFrom(i.expires_at) <= 0).length;
  const lent = S.items.filter(i => i.lent_to);
  const idle = S.items.filter(isIdle);
  const recent = [...S.items].sort((a, b) => String(b.moved_at).localeCompare(String(a.moved_at))).slice(0, 8);
  const cards = [
    exp.length && `<a class="alert ${expired ? 'bad' : 'warn'}" href="#items" data-st="exp"><b>${exp.length}</b><span>件快到期${expired ? `（${expired} 件已過期）` : ''}</span></a>`,
    lent.length && `<a class="alert lent" href="#items" data-st="lent"><b>${lent.length}</b><span>件借出中</span></a>`,
    idle.length && `<a class="alert" href="#items" data-st="idle"><b>${idle.length}</b><span>件超過 ${idleLimit() >= 365 ? idleLimit() / 365 + ' 年' : Math.round(idleLimit() / 30) + ' 個月'}沒動</span></a>`
  ].filter(Boolean);
  return `${cards.length ? `<div class="alerts">${cards.join('')}</div>` : ''}
  ${exp.length ? `<section class="card"><h3>快到期</h3><div class="list">${exp.slice(0, 5).map(itemRow).join('')}</div></section>` : ''}
  ${lent.length ? `<section class="card"><h3>借出中</h3><div class="list">${lent.slice(0, 5).map(itemRow).join('')}</div></section>` : ''}
  <section class="card"><h3>最近收納</h3><div class="list">${recent.map(itemRow).join('') || '<p class="muted pad">還沒有物品。按下方「收東西」開始。</p>'}</div></section>`;
}

function vItems() {
  const tags = allTags();
  main(`<header class="bar"><h2>物品</h2><span class="count" id="cnt"></span></header>
  <div class="filters">
    <label class="search sm">${ICON_SEARCH}<input id="q2" type="search" placeholder="搜尋名稱、標籤、位置、備註" value="${esc(S.q)}" autocomplete="off" aria-label="搜尋物品"></label>
    <div class="frow">
      <select id="fCat" aria-label="分類"><option value="">全部分類</option>${S.cats.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}<option value="none">（未分類）</option></select>
      <select id="fTag" aria-label="標籤"><option value="">全部標籤</option>${tags.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('')}</select>
      <select id="fSt" aria-label="狀態"><option value="">全部狀態</option><option value="exp">快到期／已過期</option><option value="lent">借出中</option><option value="idle">很久沒動</option><option value="nophoto">沒有照片</option></select>
      <select id="fSort" aria-label="排序"><option value="recent">最近收納</option><option value="name">名稱</option><option value="exp">到期日</option><option value="old">最久沒動</option></select>
    </div>
  </div>
  <section class="card"><div class="list" id="list"></div></section>`);
  const ids = { fCat: 'cat', fTag: 'tag', fSt: 'st', fSort: 'sort' };
  Object.entries(ids).forEach(([el, k]) => { const s = $('#' + el); s.value = S.f[k]; if (s.value !== S.f[k]) S.f[k] = s.value; s.onchange = () => { S.f[k] = s.value; draw(); }; });
  $('#q2').addEventListener('input', e => { S.q = e.target.value; draw(); });
  function draw() {
    let list = search(S.q);
    const f = S.f;
    if (f.cat) list = list.filter(i => f.cat === 'none' ? !catMap.has(i.category_id) : i.category_id === f.cat);
    if (f.tag) list = list.filter(i => (i.tags || []).includes(f.tag));
    if (f.st === 'exp') list = list.filter(i => { const d = daysFrom(i.expires_at); return d !== null && d <= 30; });
    if (f.st === 'lent') list = list.filter(i => i.lent_to);
    if (f.st === 'idle') list = list.filter(isIdle);
    if (f.st === 'nophoto') list = list.filter(i => !(i.photos || []).length);
    const by = {
      recent: (a, b) => String(b.moved_at).localeCompare(String(a.moved_at)),
      name: (a, b) => a.name.localeCompare(b.name, 'zh-Hant'),
      exp: (a, b) => (a.expires_at || '9999').localeCompare(b.expires_at || '9999'),
      old: (a, b) => String(touchedAt(a)).localeCompare(String(touchedAt(b)))
    }[f.sort] || (() => 0);
    list = [...list].sort(by);
    $('#cnt').textContent = `${list.length} 件`;
    $('#list').innerHTML = list.map(itemRow).join('') || `<p class="muted pad">${S.items.length ? '沒有符合條件的物品。' : '還沒有物品。按下方「收東西」開始。'}</p>`;
    hydrate($('#list'));
  }
  draw();
}

function vItem(id) {
  const i = S.items.find(x => x.id === id);
  if (!i) return main(`<header class="bar"><button class="back" data-act="back">‹ 返回</button></header><section class="card"><p>找不到這件物品，可能已經刪除了。</p></section>`);
  const c = catMap.get(i.category_id), ex = expState(i);
  main(`<header class="bar"><button class="back" data-act="back">‹ 返回</button></header>
  ${gallery(i.photos)}
  <section class="card">
    <h2>${esc(i.name)}${i.quantity > 1 ? ` <small>×${esc(i.quantity)}</small>` : ''}</h2>
    <div class="where"><span class="lbl">放在</span>${crumbs(i.location_id, true)}</div>
    <div class="acts">
      <button class="btn pri" data-act="move" data-id="${esc(i.id)}">搬到別處</button>
      <button class="btn" data-act="edit" data-id="${esc(i.id)}">編輯</button>
      <button class="btn" data-act="lend" data-id="${esc(i.id)}">${i.lent_to ? '已歸還' : '借出'}</button>
    </div>
    <dl class="facts">
      <dt>分類</dt><dd>${c ? `<a href="#items" data-cat="${esc(c.id)}">${esc(c.name)}</a>` : '—'}</dd>
      <dt>收納日期</dt><dd>${esc(fmtDate(i.stored_at))}</dd>
      ${ex ? `<dt>到期日</dt><dd class="${ex.cls}">${esc(ex.cls ? `${fmtDate(i.expires_at)}（${ex.txt}）` : fmtDate(i.expires_at))}</dd>` : ''}
      ${i.lent_to ? `<dt>借出</dt><dd class="warn">借給 ${esc(i.lent_to)}${i.lent_at ? `（${esc(fmtDate(i.lent_at))}）` : ''}</dd>` : ''}
      ${(i.tags || []).length ? `<dt>標籤</dt><dd class="chips">${i.tags.map(t => `<a class="chip" href="#items" data-tag="${esc(t)}">${esc(t)}</a>`).join('')}</dd>` : ''}
      ${i.note ? `<dt>備註</dt><dd class="note">${esc(i.note)}</dd>` : ''}
      <dt>最後動過</dt><dd>${esc(ago(touchedAt(i)))}</dd>
    </dl>
  </section>
  <section class="card"><h3>紀錄</h3><ol class="hist" id="hist"><li class="muted">載入中…</li></ol></section>
  <div class="danger">
    <button class="btn ghost" data-act="touch" data-id="${esc(i.id)}">還在用（重新計算沒動的時間）</button>
    <button class="btn ghost bad" data-act="del" data-id="${esc(i.id)}">刪除這件物品</button>
  </div>`);
  api.movesOf(id).then(ms => {
    const h = $('#hist'); if (!h) return;
    h.innerHTML = ms.map(m => `<li><time>${esc(fmtTime(m.moved_at))}</time>${m.note ? `${esc(m.note)}` : m.from_path ? `從 ${esc(m.from_path)}<br>搬到 <b>${esc(m.to_path)}</b>` : `收進 <b>${esc(m.to_path)}</b>`}</li>`).join('') || `<li><time>${esc(fmtTime(i.created_at))}</time>建立紀錄</li>`;
  }).catch(e => { const h = $('#hist'); if (h) h.innerHTML = `<li class="muted">${esc(errText(e))}</li>`; });
}

function vPlaces() {
  if (!S.open.size && !store.get('openSet', false)) (kids.get('') || []).forEach(l => S.open.add(l.id));
  main(`<header class="bar"><h2>收納地</h2><button class="btn sm" data-act="toggleAll">${S.open.size ? '全部收合' : '全部展開'}</button><button class="btn sm pri" data-act="newLoc">＋ 新增</button></header>
  <p class="hint">由大到小一層一層建，例如「臥室 › 衣櫃 › 第二層抽屜」，層數不限。數字是裡面（含下一層）的物品數。</p>
  ${S.locs.length ? `<div class="tree">${tree('', 0)}</div>` : `<section class="card empty"><h3>還沒有收納地</h3><p>先建立最大的空間，例如「臥室」「儲藏室」，再往下加櫃子、抽屜、箱子。</p><div class="acts"><button class="btn pri" data-act="newLoc">＋ 新增收納地</button></div></section>`}`);
}
function tree(pid, d) {
  return (kids.get(pid) || []).map(l => {
    const ks = kids.get(l.id) || [], open = S.open.has(l.id);
    return `<div class="node" style="--d:${d}">${ks.length ? `<button class="tog" data-act="tog" data-id="${esc(l.id)}" aria-expanded="${open}" aria-label="${open ? '收合' : '展開'}">${open ? '▾' : '▸'}</button>` : '<span class="tog" aria-hidden="true">·</span>'}
      <a class="nm" href="#loc-${esc(l.id)}">${esc(l.name)}</a><span class="n">${totals.get(l.id) || 0}</span></div>${ks.length && open ? tree(l.id, d + 1) : ''}`;
  }).join('');
}

function vLoc(id) {
  const l = locMap.get(id);
  if (!l) return main(`<header class="bar"><button class="back" data-act="back">‹ 返回</button></header><section class="card"><p>找不到這個收納地，可能已經刪除了。</p></section>`);
  const ch = chain(id), sub = kids.get(id) || [];
  const its = itemsIn(id, S.deep).sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'));
  main(`<header class="bar"><button class="back" data-act="back">‹ 返回</button></header>
  ${gallery(l.photos)}
  <section class="card">
    ${ch.length > 1 ? `<div class="crumbs">${ch.slice(0, -1).map(a => `<a href="#loc-${esc(a.id)}">${esc(a.name)}</a>`).join('<i>›</i>')}<i>›</i></div>` : ''}
    <h2>${esc(l.name)}</h2>
    ${l.note ? `<p class="note">${esc(l.note)}</p>` : ''}
    <div class="acts">
      <button class="btn pri" data-act="addHere" data-id="${esc(id)}">＋ 收東西到這裡</button>
      <button class="btn" data-act="newSub" data-id="${esc(id)}">＋ 下一層</button>
      <button class="btn" data-act="editLoc" data-id="${esc(id)}">編輯</button>
      <button class="btn" data-act="qr" data-id="${esc(id)}">QR 標籤</button>
    </div>
  </section>
  ${sub.length ? `<section class="card"><h3>下一層</h3><div class="list">${sub.map(s => `<a class="row slim" href="#loc-${esc(s.id)}"><span class="row-main"><b>${esc(s.name)}</b></span><span class="n">${totals.get(s.id) || 0} 件 ›</span></a>`).join('')}</div></section>` : ''}
  <section class="card">
    <div class="bar in"><h3>物品 <span class="muted">${its.length}</span></h3>
      ${sub.length ? `<label class="chip" style="gap:6px;cursor:pointer"><input type="checkbox" id="deep" ${S.deep ? 'checked' : ''}> 含下一層</label>` : ''}
      ${its.length ? `<button class="btn sm" data-act="selMode">${S.sel ? '取消' : '選取搬移'}</button>` : ''}
    </div>
    ${S.sel ? `<div class="selbar"><span id="selN">已選 ${S.sel.size} 件</span><button class="btn sm" data-act="selAll">全選</button><button class="btn sm pri" data-act="bulkMove">搬到…</button></div>` : ''}
    <div class="list">${its.map(i => S.sel ? selRow(i) : itemRow(i)).join('') || '<p class="muted pad">這裡還沒有東西。</p>'}</div>
  </section>
  <div class="danger"><button class="btn ghost bad" data-act="delLoc" data-id="${esc(id)}">刪除這個收納地</button></div>`);
  const deep = $('#deep');
  if (deep) deep.onchange = () => { S.deep = deep.checked; store.set('deep', S.deep); route(); };
  $$('[data-sel]').forEach(cb => cb.onchange = () => { cb.checked ? S.sel.add(cb.dataset.sel) : S.sel.delete(cb.dataset.sel); $('#selN').textContent = `已選 ${S.sel.size} 件`; });
}

function vMore() {
  const idle = idleLimit();
  main(`<header class="bar"><h2>更多</h2></header>
  ${DEMO ? `<div class="banner">示範模式：資料只存在這台裝置的瀏覽器裡。照著 README 接上 Supabase 後，手機和電腦就能同步。</div>` : ''}
  <section class="card"><h3>分類</h3>
    <div id="cats">${S.cats.map((c, k) => `<div class="cat"><span>${esc(c.name)}</span><span class="n">${S.items.filter(i => i.category_id === c.id).length} 件</span>
      <button class="ib" data-act="catUp" data-id="${esc(c.id)}" ${k ? '' : 'disabled'} aria-label="往上">↑</button>
      <button class="ib" data-act="catDown" data-id="${esc(c.id)}" ${k < S.cats.length - 1 ? '' : 'disabled'} aria-label="往下">↓</button>
      <button class="ib" data-act="catRen" data-id="${esc(c.id)}" aria-label="改名">✎</button>
      <button class="ib" data-act="catDel" data-id="${esc(c.id)}" aria-label="刪除">×</button></div>`).join('') || '<p class="muted pad">沒有分類。</p>'}</div>
    <form class="addrow" id="catForm"><input id="catNew" placeholder="新增分類，例如：露營用品" maxlength="40" aria-label="新分類名稱"><button class="btn">新增</button></form>
  </section>
  <section class="card"><h3>標籤</h3>
    ${S.tagsOk ? '' : '<div class="banner">要先到 Supabase 的 SQL Editor 再執行一次 supabase/schema.sql，才能儲存標籤清單。在此之前，物品上的標籤照樣可以用。</div>'}
    ${(() => { const m = tagCounts(); return allTags().map(t => `<div class="cat"><span>${esc(t)}</span><span class="n">${m.get(t) || 0} 件</span>
      <button class="ib" data-act="tagRen" data-t="${esc(t)}" aria-label="改名">✎</button>
      <button class="ib" data-act="tagDel" data-t="${esc(t)}" aria-label="刪除">×</button></div>`).join('') || '<p class="muted pad">還沒有標籤。</p>'; })()}
    <form class="addrow" id="tagForm"><input id="tagNew2" placeholder="新增標籤，例如：出國用、冬季" maxlength="30" aria-label="新標籤名稱"><button class="btn">新增</button></form>
  </section>
  <section class="card"><h3>收納箱 QR 標籤</h3>
    <p class="muted" style="margin:0 0 10px">印出來貼在箱子或抽屜上。用手機相機掃描，就會打開這個收納地，看到裡面有什麼。</p>
    <button class="btn" data-act="printPick" ${S.locs.length ? '' : 'disabled'}>選擇收納地並列印</button>
  </section>
  <section class="card"><h3>「很久沒動」的標準</h3>
    <select id="idleSel" aria-label="很久沒動的標準">${[[90, '3 個月'], [180, '6 個月'], [365, '1 年'], [730, '2 年']].map(([v, t]) => `<option value="${v}" ${v === idle ? 'selected' : ''}>超過 ${t}沒有搬移或編輯</option>`).join('')}</select>
  </section>
  <section class="card"><h3>匯出與備份</h3>
    <div class="acts" style="margin-top:0">
      <button class="btn" data-act="csv">匯出 Excel 清單（CSV）</button>
      <button class="btn" data-act="json">下載完整備份（JSON）</button>
      <label class="btn">匯入備份<input type="file" accept="application/json,.json" id="importFile" hidden></label>
    </div>
    <p class="muted" style="margin:10px 0 0;font-size:14px">備份檔包含所有文字資料；照片仍留在雲端，不在檔案裡。</p>
  </section>
  <section class="card"><h3>放到手機主畫面</h3>
    <ol class="howto"><li>iPhone：用 Safari 打開這個網站 → 分享按鈕 → 「加入主畫面」</li><li>Android：用 Chrome 打開 → 右上角 ⋮ → 「安裝應用程式」或「加到主畫面」</li></ol>
  </section>
  <section class="card"><h3>帳號</h3>
    <div class="kv"><span class="muted">模式</span><span>${DEMO ? '示範（只存在這台裝置）' : '雲端同步'}</span></div>
    ${DEMO ? '' : `<div class="kv"><span class="muted">登入身分</span><span>${esc(S.user?.email || '')}</span></div>
    <div class="acts"><button class="btn" data-act="reload">重新載入資料</button><button class="btn" data-act="logout">登出</button></div>`}
  </section>`);
  $('#idleSel').onchange = e => { store.set('idle', Number(e.target.value)); toast('已更新'); };
  $('#catForm').onsubmit = async e => {
    e.preventDefault();
    const name = $('#catNew').value.trim(); if (!name) return;
    if (S.cats.some(c => c.name === name)) return toast('已經有這個分類');
    try { S.cats.push(await api.insert('categories', { name, sort: S.cats.length ? Math.max(...S.cats.map(c => c.sort)) + 1 : 0 })); refresh(); toast(`已新增分類「${name}」`); } catch (er) { fail(er); }
  };
  $('#tagForm').onsubmit = async e => {
    e.preventDefault();
    const names = splitTags($('#tagNew2').value).filter(n => !allTags().includes(n));
    if (!names.length) return toast($('#tagNew2').value.trim() ? '已經有這個標籤' : '請輸入標籤名稱');
    if (!S.tagsOk) return info('要先到 Supabase 的 SQL Editor 再執行一次 supabase/schema.sql，才能儲存標籤清單。');
    await saveTags(names); refresh(); toast(`已新增標籤：${names.join('、')}`);
  };
  $('#importFile').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) importJson(f); };
}
async function renameTag(old) {
  const name = (await askText('標籤改名', old) || '').replace(/[\s,，、]+/g, '');
  if (!name || name === old) return;
  for (const it of S.items.filter(i => (i.tags || []).includes(old))) {
    replaceItem(await api.update('items', it.id, { tags: [...new Set(it.tags.map(t => t === old ? name : t))] }));
  }
  const row = S.tags.find(t => t.name === old), exists = S.tags.some(t => t.name === name);
  if (row && exists) { await api.remove('tags', row.id); S.tags = S.tags.filter(t => t !== row); }
  else if (row) { const r = await api.update('tags', row.id, { name }); S.tags = S.tags.map(t => t === row ? r : t); }
  else await saveTags([name]);
  if (S.f.tag === old) S.f.tag = name;
  refresh(); toast(`已改名為「${name}」`);
}
async function deleteTag(name) {
  const its = S.items.filter(i => (i.tags || []).includes(name));
  if (!await ask(`刪除標籤「${name}」？${its.length ? `${its.length} 件物品上的這個標籤會一起拿掉，物品本身不會刪除。` : ''}`, '刪除', true)) return;
  for (const it of its) replaceItem(await api.update('items', it.id, { tags: it.tags.filter(t => t !== name) }));
  const row = S.tags.find(t => t.name === name);
  if (row) { await api.remove('tags', row.id); S.tags = S.tags.filter(t => t !== row); }
  if (S.f.tag === name) S.f.tag = '';
  refresh(); toast(`已刪除標籤「${name}」`);
}

/* ---------- forms ---------- */
function photoPicker(existing, max, q) {
  const st = { keep: [...existing], removed: [], pending: [] };
  st.render = box => {
    box.innerHTML = st.keep.map((p, k) => `<div class="ph"><img data-p="${esc(th(p))}" alt=""><button type="button" data-rmk="${k}" aria-label="移除照片">×</button></div>`).join('')
      + st.pending.map((p, k) => `<div class="ph"><img src="${p.url}" alt=""><button type="button" data-rmp="${k}" aria-label="移除照片">×</button></div>`).join('');
    hydrate(box);
    $$('[data-rmk]', box).forEach(b => b.onclick = () => { st.removed.push(...st.keep.splice(+b.dataset.rmk, 1)); st.render(box); });
    $$('[data-rmp]', box).forEach(b => b.onclick = () => { st.pending.splice(+b.dataset.rmp, 1); st.render(box); });
  };
  st.add = async (files, box) => {
    for (const f of files) {
      try {
        const full = await shrink(f, max, q), thumbB = await shrink(f, 360, 0.75);
        st.pending.push({ full, thumb: thumbB, url: URL.createObjectURL(thumbB) });
      } catch (e) { fail(e); }
    }
    st.render(box);
  };
  st.upload = async btn => {
    const out = [];
    for (let k = 0; k < st.pending.length; k++) {
      if (btn) btn.textContent = `上傳照片 ${k + 1}/${st.pending.length}…`;
      const p = st.pending[k];
      const path = await api.putPhoto(p.full, p.thumb);
      S.urls[path] = URL.createObjectURL(p.full); S.urls[th(path)] = p.url;
      out.push(path);
    }
    st.pending = [];
    return [...st.keep, ...out];
  };
  return st;
}
const photoButtons = `<div class="ph-btns"><label class="btn">拍照<input type="file" accept="image/*" capture="environment" hidden data-ph></label><label class="btn">從相簿選<input type="file" accept="image/*" multiple hidden data-ph></label></div>`;
const PH_MAX = DEMO ? 900 : 1600, PH_Q = DEMO ? 0.72 : 0.82;

function itemForm(item, presetLoc) {
  const it = item || { name: '', location_id: presetLoc || (locMap.has(store.get('lastLoc', '')) ? store.get('lastLoc', '') : ''), category_id: '', tags: [], quantity: 1, stored_at: today(), expires_at: '', note: '', photos: [] };
  let loc = it.location_id && locMap.has(it.location_id) ? it.location_id : '';
  const ph = photoPicker(it.photos || [], PH_MAX, PH_Q);
  const picked = new Set(it.tags || []);
  const d = openSheet(`<form class="form" id="itemF" novalidate>
    <header class="sh"><h2>${item ? '編輯物品' : '收東西'}</h2><button type="button" class="x" data-close aria-label="關閉">×</button></header>
    <div class="phs" id="phs"></div>${photoButtons}
    <label class="fld"><span>名稱 *</span><input name="name" maxlength="120" value="${esc(it.name)}" placeholder="例如：護照、聖誕燈串" autocomplete="off"></label>
    <div class="fld"><span>收納地 *</span><button type="button" class="pickloc" id="locBtn"></button></div>
    <label class="fld"><span>分類</span><select name="category_id">${catOptions(it.category_id)}</select></label>
    <div class="fld"><span>標籤 <small>點一下選取，可以選很多個</small></span>
      <div class="chips" id="tagBox"></div>
      <div class="addrow" style="margin-top:4px"><input id="tagNew" maxlength="30" placeholder="新增標籤，例如：出國用" autocomplete="off" aria-label="新增標籤" enterkeyhint="done"><button type="button" class="btn" id="tagAdd">新增</button></div>
    </div>
    <div class="two">
      <label class="fld"><span>數量</span><input name="quantity" type="number" min="0" inputmode="numeric" value="${esc(it.quantity ?? 1)}"></label>
      <label class="fld"><span>收納日期</span><input name="stored_at" type="date" value="${esc(it.stored_at || today())}"></label>
    </div>
    <label class="fld"><span>到期日 <small>藥品、食品、保固、證件…（可不填）</small></span><input name="expires_at" type="date" value="${esc(it.expires_at || '')}"></label>
    <label class="fld"><span>備註</span><textarea name="note" rows="2" maxlength="1000">${esc(it.note || '')}</textarea></label>
    <footer class="sf"><button class="btn pri wide" id="saveBtn">儲存</button></footer>
  </form>`);
  const f = $('#itemF', d), box = $('#phs', d);
  ph.render(box);
  const showLoc = () => { const b = $('#locBtn', d); b.textContent = loc ? pathText(loc) : '點這裡選擇收納地'; b.classList.toggle('empty', !loc); };
  showLoc();
  $('#locBtn', d).onclick = async () => { const r = await pickLoc(loc, { title: '放在哪裡？' }); if (r != null) { loc = r; showLoc(); } };
  $$('[data-ph]', d).forEach(inp => inp.onchange = () => { const fs = [...inp.files]; inp.value = ''; ph.add(fs, box); });
  const tagBox = $('#tagBox', d), tagNew = $('#tagNew', d);
  const drawTags = () => {
    const all = [...new Set([...allTags(), ...picked])];
    tagBox.innerHTML = all.map(t => `<button type="button" class="chip${picked.has(t) ? ' on' : ''}" aria-pressed="${picked.has(t)}" data-tg="${esc(t)}">${picked.has(t) ? '✓ ' : ''}${esc(t)}</button>`).join('') || '<span class="muted" style="font-size:14px">還沒有標籤，在下面新增一個。</span>';
  };
  drawTags();
  tagBox.onclick = e => { const b = e.target.closest('[data-tg]'); if (!b) return; const t = b.dataset.tg; picked.has(t) ? picked.delete(t) : picked.add(t); drawTags(); };
  const addTag = async () => { const names = splitTags(tagNew.value); if (!names.length) return tagNew.focus(); names.forEach(n => picked.add(n)); tagNew.value = ''; drawTags(); await saveTags(names); };
  $('#tagAdd', d).onclick = addTag;
  tagNew.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addTag(); } };
  let prevCat = f.category_id.value;
  f.category_id.onchange = async () => {
    if (f.category_id.value !== '__new') { prevCat = f.category_id.value; return; }
    try { const c = await newCategory(); if (c) prevCat = c.id; } catch (er) { fail(er); }
    f.category_id.innerHTML = catOptions(prevCat); f.category_id.value = prevCat;
  };
  if (!item) setTimeout(() => f.name.focus(), 50);
  f.onsubmit = async e => {
    e.preventDefault();
    const name = f.name.value.trim();
    if (!name) { f.name.focus(); return toast('請填物品名稱'); }
    if (!loc) { toast('請選擇收納地'); return $('#locBtn', d).click(); }
    const btn = $('#saveBtn', d); btn.disabled = true;
    try {
      const photos = await ph.upload(btn);
      btn.textContent = '儲存中…';
      const data = {
        name, location_id: loc, category_id: (f.category_id.value !== '__new' && f.category_id.value) || null,
        tags: [...picked, ...splitTags(tagNew.value).filter(t => !picked.has(t))],
        quantity: Math.max(0, parseInt(f.quantity.value, 10) || 0), stored_at: f.stored_at.value || today(),
        expires_at: f.expires_at.value || null, note: f.note.value.trim(), photos, updated_at: nowIso()
      };
      store.set('lastLoc', loc);
      await saveTags(data.tags);
      if (item) {
        const moved = item.location_id !== loc;
        if (moved) data.moved_at = nowIso();
        const r = await api.update('items', item.id, data);
        if (moved) await api.insert('moves', { item_id: item.id, from_path: pathText(item.location_id), to_path: pathText(loc) });
        replaceItem(r);
        if (ph.removed.length) api.dropPhotos(ph.removed.flatMap(p => [p, th(p)])).catch(console.warn);
        closeSheet(); refresh(); toast('已更新');
      } else {
        data.moved_at = nowIso();
        const r = await api.insert('items', data);
        await api.insert('moves', { item_id: r.id, from_path: '', to_path: pathText(loc) });
        replaceItem(r);
        closeSheet(); refresh();
        toast(`已記下：${name} → ${pathText(loc)}`, { label: '再收一件', fn: () => itemForm(null, loc) });
      }
    } catch (er) { fail(er); btn.disabled = false; btn.textContent = '儲存'; }
  };
}

function pickLoc(current, { title = '選擇收納地', exclude = new Set(), allowRoot = false } = {}) {
  return new Promise(res => {
    let done = false;
    const finish = v => { if (done) return; done = true; res(v); closeSheet('sheet2'); };
    const recentIds = [...new Set([...S.items].sort((a, b) => String(b.moved_at).localeCompare(String(a.moved_at))).map(i => i.location_id).filter(id => locMap.has(id) && !exclude.has(id)))].slice(0, 5);
    const d = openSheet(`<div class="form">
      <header class="sh"><h2>${esc(title)}</h2><button type="button" class="x" data-close aria-label="關閉">×</button></header>
      ${S.locs.length > 6 ? `<label class="search sm">${ICON_SEARCH}<input id="lq" type="search" placeholder="搜尋收納地" autocomplete="off" aria-label="搜尋收納地"></label>` : ''}
      ${recentIds.length ? `<div class="chips"><span class="muted" style="font-size:14px;align-self:center">最近用過</span>${recentIds.map(id => `<button type="button" class="chip" data-pick="${esc(id)}">${esc(locMap.get(id).name)}</button>`).join('')}</div>` : ''}
      <div class="opts" id="lopts"></div>
      <div class="newloc"><b>新增收納地</b>
        <select id="nlPar" aria-label="放在哪一層下面"><option value="">放在最上層</option>${treeOrder().filter(({ l }) => !exclude.has(l.id)).map(({ l }) => `<option value="${esc(l.id)}" ${l.id === current ? 'selected' : ''}>放在「${esc(pathText(l.id))}」下面</option>`).join('')}</select>
        <form class="addrow" id="nlForm" style="margin:0"><input id="nlName" placeholder="名稱，例如：書桌抽屜" maxlength="60" aria-label="新收納地名稱"><button class="btn pri">新增並選擇</button></form>
      </div>
    </div>`, 'sheet2');
    d.onclose = () => finish(undefined);
    const draw = () => {
      const q = norm($('#lq', d)?.value || '').split(/\s+/).filter(Boolean);
      let rows = treeOrder().filter(({ l }) => !exclude.has(l.id));
      if (q.length) rows = rows.filter(({ l }) => { const h = norm(pathText(l.id)); return q.every(t => h.includes(t)); }).map(({ l }) => ({ l, d: 0, full: true }));
      $('#lopts', d).innerHTML = (allowRoot ? `<button type="button" class="opt ${current === '' ? 'cur' : ''}" data-pick="">（最上層，不放在任何地方下面）</button>` : '')
        + (rows.map(({ l, d: dep, full }) => `<button type="button" class="opt ${l.id === current ? 'cur' : ''}" style="--d:${dep}" data-pick="${esc(l.id)}">${esc(l.name)}${full || dep ? `<small>${esc(pathText(l.id))}</small>` : ''}</button>`).join('')
        || `<p class="muted pad" style="padding:12px">${S.locs.length ? '找不到，可以在下面新增。' : '還沒有收納地，先在下面新增一個。'}</p>`);
    };
    draw();
    $('#lq', d)?.addEventListener('input', draw);
    d.onclick = e => { const b = e.target.closest('[data-pick]'); if (b) finish(b.dataset.pick); };
    $('#nlForm', d).onsubmit = async e => {
      e.preventDefault();
      const name = $('#nlName', d).value.trim(); if (!name) return $('#nlName', d).focus();
      try {
        const r = await api.insert('locations', { name, parent_id: $('#nlPar', d).value || null });
        replaceLoc(r); index(); if (r.parent_id) S.open.add(r.parent_id);
        finish(r.id); route();
      } catch (er) { fail(er); }
    };
    if (!S.locs.length) setTimeout(() => $('#nlName', d).focus(), 50);
  });
}

function locForm(l, parentId) {
  const it = l || { name: '', parent_id: parentId || null, note: '', photos: [] };
  let parent = it.parent_id && locMap.has(it.parent_id) ? it.parent_id : '';
  const ph = photoPicker(it.photos || [], PH_MAX, PH_Q);
  const d = openSheet(`<form class="form" id="locF" novalidate>
    <header class="sh"><h2>${l ? '編輯收納地' : '新增收納地'}</h2><button type="button" class="x" data-close aria-label="關閉">×</button></header>
    <label class="fld"><span>名稱 *</span><input name="name" maxlength="60" value="${esc(it.name)}" placeholder="例如：臥室、衣櫃、第二層抽屜、藍色收納箱" autocomplete="off"></label>
    <div class="fld"><span>在哪裡面</span><button type="button" class="pickloc" id="parBtn"></button></div>
    <label class="fld"><span>備註</span><textarea name="note" rows="2" maxlength="500" placeholder="例如：床底下靠窗那一箱">${esc(it.note || '')}</textarea></label>
    <div class="fld"><span>照片 <small>拍下收納地，找的時候比較好認</small></span></div>
    <div class="phs" id="phs"></div>${photoButtons}
    <footer class="sf"><button class="btn pri wide" id="saveBtn">儲存</button></footer>
  </form>`);
  const f = $('#locF', d), box = $('#phs', d);
  ph.render(box);
  const showPar = () => { $('#parBtn', d).textContent = parent ? pathText(parent) : '最上層（例如：一個房間）'; };
  showPar();
  $('#parBtn', d).onclick = async () => {
    const ex = l ? new Set([l.id, ...descendants(l.id)]) : new Set();
    const r = await pickLoc(parent, { title: '放在哪裡面？', exclude: ex, allowRoot: true });
    if (r != null) { parent = r; showPar(); }
  };
  $$('[data-ph]', d).forEach(inp => inp.onchange = () => { const fs = [...inp.files]; inp.value = ''; ph.add(fs, box); });
  if (!l) setTimeout(() => f.name.focus(), 50);
  f.onsubmit = async e => {
    e.preventDefault();
    const name = f.name.value.trim(); if (!name) { f.name.focus(); return toast('請填名稱'); }
    const btn = $('#saveBtn', d); btn.disabled = true;
    try {
      const photos = await ph.upload(btn);
      btn.textContent = '儲存中…';
      const data = { name, parent_id: parent || null, note: f.note.value.trim(), photos };
      const r = l ? await api.update('locations', l.id, data) : await api.insert('locations', data);
      replaceLoc(r);
      if (r.parent_id) S.open.add(r.parent_id);
      if (ph.removed.length) api.dropPhotos(ph.removed.flatMap(p => [p, th(p)])).catch(console.warn);
      closeSheet(); refresh();
      toast(l ? '已更新' : `已新增：${pathText(r.id)}`, l ? null : { label: '打開', fn: () => { location.hash = 'loc-' + r.id; } });
    } catch (er) { fail(er); btn.disabled = false; btn.textContent = '儲存'; }
  };
}

/* ---------- actions ---------- */
async function moveItems(ids) {
  const first = S.items.find(i => i.id === ids[0]); if (!first) return;
  const to = await pickLoc(ids.length === 1 ? first.location_id : '', { title: ids.length > 1 ? `把 ${ids.length} 件搬到…` : `把「${first.name}」搬到…` });
  if (to == null) return;
  const undo = [];
  try {
    for (const id of ids) {
      const it = S.items.find(i => i.id === id);
      if (!it || it.location_id === to) continue;
      const prev = { location_id: it.location_id, stored_at: it.stored_at, moved_at: it.moved_at };
      const now = nowIso();
      const r = await api.update('items', id, { location_id: to, stored_at: today(), moved_at: now, updated_at: now });
      const mv = await api.insert('moves', { item_id: id, from_path: pathText(prev.location_id), to_path: pathText(to) });
      replaceItem(r); undo.push({ id, prev, mv: mv.id });
    }
  } catch (e) { fail(e); }
  S.sel = null; refresh();
  if (!undo.length) return toast('位置沒有改變');
  store.set('lastLoc', to);
  toast(`已搬到 ${pathText(to)}`, {
    label: '復原', fn: async () => {
      try { for (const u of undo) { replaceItem(await api.update('items', u.id, { ...u.prev, updated_at: nowIso() })); await api.remove('moves', u.mv); } refresh(); toast('已復原'); } catch (e) { fail(e); }
    }
  });
}

async function lendItem(it) {
  const where = pathText(it.location_id);
  if (it.lent_to) {
    try {
      replaceItem(await api.update('items', it.id, { lent_to: null, lent_at: null, updated_at: nowIso() }));
      await api.insert('moves', { item_id: it.id, from_path: where, to_path: where, note: `${it.lent_to} 已歸還` });
      refresh(); toast('已標記為歸還');
    } catch (e) { fail(e); }
    return;
  }
  const d = openSheet(`<form class="form" id="lendF"><header class="sh"><h2>借出「${esc(it.name)}」</h2><button type="button" class="x" data-close aria-label="關閉">×</button></header>
    <label class="fld"><span>借給誰 *</span><input name="who" maxlength="60" placeholder="例如：小明" autocomplete="off"></label>
    <label class="fld"><span>借出日期</span><input name="when" type="date" value="${today()}"></label>
    <footer class="sf"><button class="btn pri wide">記下來</button></footer></form>`);
  const f = $('#lendF', d); setTimeout(() => f.who.focus(), 50);
  f.onsubmit = async e => {
    e.preventDefault();
    const who = f.who.value.trim(); if (!who) return f.who.focus();
    try {
      replaceItem(await api.update('items', it.id, { lent_to: who, lent_at: f.when.value || today(), updated_at: nowIso() }));
      await api.insert('moves', { item_id: it.id, from_path: where, to_path: where, note: `借給 ${who}` });
      closeSheet(); refresh(); toast(`已記下：借給 ${who}`);
    } catch (er) { fail(er); }
  };
}

function qrSvg(id) {
  if (!window.qrcode) return '<p class="muted">QR 程式庫載入失敗，請檢查網路。</p>';
  const qr = window.qrcode(0, 'M');
  qr.addData(location.origin + location.pathname + '#loc-' + id);
  qr.make();
  return qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
}
function showQr(id) {
  const url = location.origin + location.pathname + '#loc-' + id;
  openSheet(`<div class="form"><header class="sh"><h2>QR 標籤</h2><button type="button" class="x" data-close aria-label="關閉">×</button></header>
    <div class="qrbig">${qrSvg(id)}</div>
    <p style="margin:0;text-align:center"><b>${esc(pathText(id))}</b></p>
    <p class="muted" style="margin:0;font-size:14px">貼在這個收納地上。用手機相機掃描，就會直接打開這一頁。</p>
    <div class="urlbox">${esc(url)}</div>
    <div class="acts" style="margin-top:0"><button class="btn pri" data-act="printOne" data-id="${esc(id)}">列印</button><button class="btn" data-act="copyUrl" data-url="${esc(url)}">複製連結</button></div></div>`);
}
function printLabels(ids) {
  $('#print').innerHTML = `<div class="labels">${ids.map(id => { const ch = chain(id); return `<div class="label">${qrSvg(id)}<div><small>${esc(ch.slice(0, -1).map(l => l.name).join(' › '))}</small><b>${esc(ch.at(-1)?.name || '')}</b><span>掃描看裡面有什麼</span></div></div>`; }).join('')}</div>`;
  setTimeout(() => window.print(), 60);
}
function printPick() {
  const d = openSheet(`<form class="form" id="prF"><header class="sh"><h2>選擇要印的收納地</h2><button type="button" class="x" data-close aria-label="關閉">×</button></header>
    <div class="acts" style="margin:0"><button type="button" class="btn sm" id="prAll">全選</button><button type="button" class="btn sm" id="prNone">全不選</button></div>
    <div class="checks">${treeOrder().map(({ l, d: dep }) => `<label style="--d:${dep}"><input type="checkbox" value="${esc(l.id)}">${esc(l.name)}</label>`).join('')}</div>
    <footer class="sf"><button class="btn pri wide">列印標籤</button></footer></form>`);
  const f = $('#prF', d);
  $('#prAll', d).onclick = () => $$('input[type=checkbox]', d).forEach(c => { c.checked = true; });
  $('#prNone', d).onclick = () => $$('input[type=checkbox]', d).forEach(c => { c.checked = false; });
  f.onsubmit = e => { e.preventDefault(); const ids = $$('input:checked', d).map(c => c.value); if (!ids.length) return toast('請至少選一個'); closeSheet(); printLabels(ids); };
}

function exportCsv() {
  const head = ['名稱', '數量', '分類', '收納地', '標籤', '收納日期', '到期日', '借給', '借出日期', '備註', '照片數', '建立日期'];
  const rows = [...S.items].sort((a, b) => pathText(a.location_id).localeCompare(pathText(b.location_id), 'zh-Hant')).map(i => [
    i.name, i.quantity, catMap.get(i.category_id)?.name || '', pathText(i.location_id), (i.tags || []).join(' '), i.stored_at || '', i.expires_at || '',
    i.lent_to || '', i.lent_at || '', i.note || '', (i.photos || []).length, String(i.created_at || '').slice(0, 10)]);
  const cell = v => { v = String(v ?? ''); if (/^[=+\-@]/.test(v)) v = "'" + v; return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
  const csv = '﻿' + [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n');
  download(`請記得我在哪_${today()}.csv`, new Blob([csv], { type: 'text/csv;charset=utf-8' }));
}
async function exportJson() {
  try {
    const strip = rs => rs.map(({ user_id, ...r }) => r);
    const data = { app: '請記得我在哪', version: 1, exported_at: nowIso(), categories: strip(S.cats), tags: strip(S.tags), locations: strip(S.locs), items: strip(S.items), moves: strip(await api.all('moves')) };
    download(`請記得我在哪_備份_${today()}.json`, new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
  } catch (e) { fail(e); }
}
async function importJson(file) {
  let data;
  try { data = JSON.parse(await file.text()); } catch { return info('這個檔案不是有效的備份檔。'); }
  if (!data || !Array.isArray(data.items) || !Array.isArray(data.locations)) return info('這個檔案不是「請記得我在哪」的備份檔。');
  if (!await ask(`要匯入 ${data.items.length} 件物品、${data.locations.length} 個收納地嗎？同一筆資料會被備份裡的內容覆蓋，其他資料不受影響。`, '匯入')) return;
  const strip = rs => (rs || []).map(({ user_id, ...r }) => r);
  try {
    toast('匯入中…');
    await api.upsert('categories', strip(data.categories));
    if (S.tagsOk && Array.isArray(data.tags)) await api.upsert('tags', strip(data.tags).filter(t => !S.tags.some(x => x.name === t.name && x.id !== t.id)));
    const locs = strip(data.locations), byId = new Map(locs.map(l => [l.id, l]));
    const depth = l => { let n = 0, p = l, seen = new Set(); while (p && p.parent_id && byId.has(p.parent_id) && !seen.has(p.id)) { seen.add(p.id); p = byId.get(p.parent_id); n++; } return n; };
    await api.upsert('locations', locs.sort((a, b) => depth(a) - depth(b)));
    await api.upsert('items', strip(data.items));
    await api.upsert('moves', strip(data.moves));
    await load(); refresh(); toast('匯入完成');
  } catch (e) { fail(e); }
}

$('#main').addEventListener('click', async e => {
  const v = e.target.closest('[data-view]'); if (v) return viewPhoto(v.dataset.view);
  const st = e.target.closest('[data-st]'); if (st) { S.f = { cat: '', tag: '', st: st.dataset.st, sort: st.dataset.st === 'exp' ? 'exp' : st.dataset.st === 'idle' ? 'old' : 'recent' }; S.q = ''; return; }
  const tg = e.target.closest('[data-tag]'); if (tg) { S.f = { cat: '', tag: tg.dataset.tag, st: '', sort: 'recent' }; S.q = ''; return; }
  const ct = e.target.closest('[data-cat]'); if (ct) { S.f = { cat: ct.dataset.cat, tag: '', st: '', sort: 'recent' }; S.q = ''; return; }
  const b = e.target.closest('[data-act]'); if (!b) return;
  const id = b.dataset.id, act = b.dataset.act;
  const item = () => S.items.find(i => i.id === id);
  try {
    switch (act) {
      case 'back': if (history.length > 1) history.back(); else location.hash = 'home'; break;
      case 'add': itemForm(null); break;
      case 'addHere': itemForm(null, id); break;
      case 'newLoc': locForm(null, null); break;
      case 'newSub': locForm(null, id); break;
      case 'editLoc': locForm(locMap.get(id)); break;
      case 'edit': itemForm(item()); break;
      case 'move': moveItems([id]); break;
      case 'lend': lendItem(item()); break;
      case 'qr': showQr(id); break;
      case 'touch': replaceItem(await api.update('items', id, { updated_at: nowIso() })); refresh(); toast('好，重新開始計算'); break;
      case 'del': {
        const it = item();
        if (!await ask(`刪除「${it.name}」？照片和紀錄也會一起刪除，無法復原。`, '刪除', true)) break;
        await api.remove('items', id);
        S.items = S.items.filter(i => i.id !== id);
        if ((it.photos || []).length) api.dropPhotos(it.photos.flatMap(p => [p, th(p)])).catch(console.warn);
        index(); toast(`已刪除「${it.name}」`);
        if (history.length > 1) history.back(); else location.hash = 'items';
        break;
      }
      case 'delLoc': {
        const l = locMap.get(id), n = itemsIn(id, false).length, k = (kids.get(id) || []).length;
        if (n || k) { await info(`「${l.name}」裡面還有${n ? ` ${n} 件物品` : ''}${n && k ? '和' : ''}${k ? ` ${k} 個下一層` : ''}。請先把它們搬走或刪除，再刪除這個收納地。`); break; }
        if (!await ask(`刪除收納地「${l.name}」？`, '刪除', true)) break;
        await api.remove('locations', id);
        S.locs = S.locs.filter(x => x.id !== id);
        if ((l.photos || []).length) api.dropPhotos(l.photos.flatMap(p => [p, th(p)])).catch(console.warn);
        index(); toast('已刪除');
        location.hash = l.parent_id && locMap.has(l.parent_id) ? 'loc-' + l.parent_id : 'places';
        break;
      }
      case 'tog': S.open.has(id) ? S.open.delete(id) : S.open.add(id); store.set('open', [...S.open]); store.set('openSet', true); route(); break;
      case 'toggleAll': if (S.open.size) S.open.clear(); else S.locs.forEach(l => S.open.add(l.id)); store.set('open', [...S.open]); store.set('openSet', true); route(); break;
      case 'selMode': S.sel = S.sel ? null : new Set(); route(); break;
      case 'selAll': { const l = location.hash.slice(5); itemsIn(l, S.deep).forEach(i => S.sel.add(i.id)); route(); break; }
      case 'bulkMove': if (!S.sel?.size) { toast('請先勾選物品'); break; } moveItems([...S.sel]); break;
      case 'catUp': case 'catDown': {
        const k = S.cats.findIndex(c => c.id === id), j = act === 'catUp' ? k - 1 : k + 1;
        if (j < 0 || j >= S.cats.length) break;
        const arr = [...S.cats];[arr[k], arr[j]] = [arr[j], arr[k]];
        for (let n = 0; n < arr.length; n++) if (arr[n].sort !== n) { const r = await api.update('categories', arr[n].id, { sort: n }); arr[n] = r; }
        S.cats = arr; refresh(); break;
      }
      case 'catRen': {
        const c = catMap.get(id), name = await askText('分類改名', c.name);
        if (!name || name === c.name) break;
        if (S.cats.some(x => x.name === name)) { toast('已經有這個分類'); break; }
        const r = await api.update('categories', id, { name }); S.cats = S.cats.map(x => x.id === id ? r : x); refresh(); break;
      }
      case 'catDel': {
        const c = catMap.get(id), n = S.items.filter(i => i.category_id === id).length;
        if (!await ask(`刪除分類「${c.name}」？${n ? `裡面的 ${n} 件物品會變成「未分類」，物品本身不會被刪除。` : ''}`, '刪除', true)) break;
        await api.remove('categories', id);
        S.cats = S.cats.filter(x => x.id !== id); S.items.forEach(i => { if (i.category_id === id) i.category_id = null; });
        refresh(); break;
      }
      case 'tagRen': await renameTag(b.dataset.t); break;
      case 'tagDel': await deleteTag(b.dataset.t); break;
      case 'printPick': printPick(); break;
      case 'csv': exportCsv(); break;
      case 'json': exportJson(); break;
      case 'reload': await load(); refresh(); toast('已重新載入'); break;
      case 'logout': if (await ask('要登出嗎？', '登出')) { await api.signOut(); } break;
    }
  } catch (er) { fail(er); }
});
document.addEventListener('click', async e => {
  const b = e.target.closest('#sheet [data-act]'); if (!b) return;
  if (b.dataset.act === 'printOne') { closeSheet(); printLabels([b.dataset.id]); }
  if (b.dataset.act === 'copyUrl') { try { await navigator.clipboard.writeText(b.dataset.url); toast('已複製連結'); } catch { toast('無法複製，請長按上面的網址'); } }
});
$('#addBtn').onclick = () => { const h = location.hash.slice(1); itemForm(null, h.startsWith('loc-') ? h.slice(4) : undefined); };

/* ---------- auth ---------- */
function showAuth(mode = 'in', msg = '', err = false) {
  $('#app').hidden = true;
  const a = $('#auth'); a.hidden = false;
  a.innerHTML = `<div class="top"><h1>請記得我在哪</h1><p>東西收好，位置記好。要找的時候，問它就知道。</p></div>
  <form id="authF" novalidate>
    <h2 style="margin:0;font-size:22px">${mode === 'up' ? '建立帳號' : mode === 'reset' ? '重設密碼' : '登入'}</h2>
    ${msg ? `<div class="msg ${err ? 'err' : ''}">${esc(msg)}</div>` : ''}
    <label class="fld"><span>Email</span><input name="email" type="email" autocomplete="email" inputmode="email" required></label>
    ${mode === 'reset' ? '' : `<label class="fld"><span>密碼 ${mode === 'up' ? '<small>至少 6 個字元</small>' : ''}</span><input name="pw" type="password" autocomplete="${mode === 'up' ? 'new-password' : 'current-password'}" minlength="6" required></label>`}
    <button class="btn pri wide" id="authBtn">${mode === 'up' ? '建立帳號' : mode === 'reset' ? '寄送重設信' : '登入'}</button>
    <div style="display:flex;justify-content:space-between;flex-wrap:wrap">
      ${mode === 'in' ? '<button type="button" class="linkbtn" data-m="up">還沒有帳號？建立一個</button><button type="button" class="linkbtn" data-m="reset">忘記密碼</button>' : '<button type="button" class="linkbtn" data-m="in">‹ 回到登入</button>'}
    </div>
  </form>`;
  $$('[data-m]', a).forEach(b => b.onclick = () => showAuth(b.dataset.m));
  const f = $('#authF', a);
  f.onsubmit = async e => {
    e.preventDefault();
    const email = f.email.value.trim(), pw = f.pw?.value || '';
    if (!email) return f.email.focus();
    if (mode !== 'reset' && pw.length < 6) return showAuth(mode, '密碼至少要 6 個字元。', true);
    const btn = $('#authBtn', a); btn.disabled = true; btn.textContent = '請稍候…';
    try {
      if (mode === 'in') await api.signIn(email, pw);
      else if (mode === 'up') { const r = await api.signUp(email, pw); if (!r.session) showAuth('in', `確認信已寄到 ${email}。請點信裡的連結完成驗證，再回來登入。`); }
      else { await api.reset(email); showAuth('in', `重設密碼的信已寄到 ${email}，請點信裡的連結。`); }
    } catch (er) { showAuth(mode, errText(er), true); }
  };
}
function setNewPassword() {
  const d = openSheet(`<form class="form" id="npF"><header class="sh"><h2>設定新密碼</h2></header>
    <label class="fld"><span>新密碼 <small>至少 6 個字元</small></span><input name="pw" type="password" autocomplete="new-password" minlength="6"></label>
    <footer class="sf"><button class="btn pri wide">儲存新密碼</button></footer></form>`);
  const f = $('#npF', d);
  f.onsubmit = async e => {
    e.preventDefault();
    if (f.pw.value.length < 6) return toast('密碼至少要 6 個字元');
    try { await api.setPassword(f.pw.value); closeSheet(); toast('新密碼已設定'); } catch (er) { fail(er); }
  };
}

/* ---------- boot ---------- */
async function load() {
  const [cats, locs, items] = await Promise.all([api.all('categories'), api.all('locations'), api.all('items')]);
  S.cats = cats; S.locs = locs; S.items = items;
  try { S.tags = await api.all('tags'); S.tagsOk = true; } catch (e) { console.warn('標籤清單無法載入', e); S.tags = []; S.tagsOk = false; }
  if (!cats.length && !locs.length && !items.length) {
    // 預設分類的 id 由帳號決定，就算同時執行兩次也只會有一份
    const rows = await Promise.all(DEFAULT_CATS.map(async (name, sort) => ({ id: await seedId(S.user?.id || 'demo', sort), name, sort })));
    await api.upsert('categories', rows);
    S.cats = await api.all('categories');
  }
  await mergeDupCats();
  S.loadedAt = Date.now();
  index();
}
async function seedId(uid, k) {
  if (!crypto.subtle) return uuid();
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${uid}:default-category:${k}`));
  const h = [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${(8 | (parseInt(h[16], 16) & 3)).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
// 同名的分類合併成一個：物品改掛到最早建立的那個，其餘刪除
async function mergeDupCats() {
  const keep = new Map(), dups = [];
  [...S.cats].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)) || (a.sort - b.sort)).forEach(c => {
    const k = c.name.trim();
    if (keep.has(k)) dups.push([c, keep.get(k)]); else keep.set(k, c);
  });
  for (const [dup, into] of dups) {
    for (const it of S.items.filter(i => i.category_id === dup.id)) replaceItem(await api.update('items', it.id, { category_id: into.id }));
    await api.remove('categories', dup.id);
    S.cats = S.cats.filter(c => c.id !== dup.id);
  }
}
async function enter(user) {
  S.user = user;
  $('#auth').hidden = true; $('#app').hidden = false;
  S.ready = false;
  main('<p class="loading">載入中…</p>');
  try { await load(); S.ready = true; lastHash = null; route(); }
  catch (e) {
    console.error(e);
    main(`<section class="card" style="margin-top:24px"><h3>資料載入失敗</h3><p>${esc(errText(e))}</p><div class="acts"><button class="btn pri" id="retry">重試</button></div></section>`);
    $('#retry').onclick = () => enter(user);
  }
}

window.addEventListener('hashchange', route);
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !S.ready || DEMO) return;
  if (Date.now() - S.loadedAt < 60e3 || $$('dialog[open]').length) return;
  try { await load(); route(); } catch (e) { console.warn(e); }
});

if (DEMO) api = demoApi();
else if (window.supabase?.createClient) api = supaApi();
if (!api) {
  $('#auth').hidden = false;
  $('#auth').innerHTML = '<div class="top"><h1>請記得我在哪</h1><p>無法載入雲端程式庫，請檢查網路後重新整理。</p></div>';
} else {
  api.start((ev, user) => {
    if (ev === 'PASSWORD_RECOVERY') { if (user) enter(user).then(setNewPassword); return; }
    if (!user) { S.user = null; S.ready = false; S.items = []; S.locs = []; S.cats = []; showAuth(); return; }
    // 登入時 Supabase 會連續送出好幾個事件；同一個帳號只載入一次，避免重複建立預設分類
    if (S.user?.id === user.id) return;
    enter(user);
  });
}
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
