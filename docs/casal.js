// Liga o Chameguinho ao Supabase. Oferece db, assets e user no formato que as telas já usam.
(() => {
const URL_ = 'https://qeftdbzisperkbrdrlpo.supabase.co', KEY = 'sb_publishable_ncgM384k-Mgp-T4z4WVO7w_7N9a8Kx6';
const sb = supabase.createClient(URL_, KEY), $ = i => document.getElementById(i);
const COLS = ['people', 'notes', 'photos', 'titles', 'dates', 'events', 'ciclos', 'ciclo'];
const store = Object.fromEntries(COLS.map(c => [c, new Map()])), subs = {};
let me = null, role = null, couple = null, loaded = false;
const ls = { get: k => { try { return JSON.parse(localStorage.getItem('cham.' + k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('cham.' + k, JSON.stringify(v)); } catch {} }, del: () => { try { Object.keys(localStorage).filter(k => k.startsWith('cham.')).forEach(k => localStorage.removeItem(k)); } catch {} } };

// ---- dados ----
const fail = e => { throw { code: ['42501', '23514', '22P02'].includes(e?.code) ? 'invalid_argument' : 'unavailable', message: e?.message || '' } };
const snap = (c, by, max) => { let d = [...store[c]].map(([id, data]) => ({ id, exists: true, data: () => data })); if (by) d.sort((a, b) => (a.data()[by] < b.data()[by] ? 1 : -1)); return { docs: max ? d.slice(0, max) : d, metadata: { fromCache: !loaded } }; };
const tell = c => (subs[c] || []).forEach(f => f());

// ---- fila de envio: sem internet, a mudança fica guardada e segue quando a conexão voltar ----
let fila = [], enviando = false;
const semRede = e => !e?.code && (!navigator.onLine || /fetch|network|load failed|timeout/i.test(e?.message || ''));
const junta = (a, b) => { const o = { ...a }; for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) ? junta(o[k] || {}, b[k]) : b[k]; return o; };
const aplica = (o, falta) => { const m = store[o.c]; if (o.op === 'del') m.delete(o.id); else { const d = o.op === 'set' ? o.data : junta(m.get(o.id) || {}, o.data); m.set(o.id, falta && o.c === 'notes' && o.novo ? { ...d, falta: 1 } : d); } };
const manda = async o => {
  if (o.op === 'set') return (await sb.from('docs').upsert({ couple_id: couple, col: o.c, id: o.id, data: o.data, updated_at: new Date().toISOString() })).error;
  if (o.op === 'del') return (await sb.from('docs').delete().eq('col', o.c).eq('id', o.id)).error;
  const { data, error } = await sb.rpc('doc_update', { p_col: o.c, p_id: o.id, p_patch: o.data }); return error || (data ? null : { code: '42501' });
};
const guarda = () => { ls.set('fila', fila); ls.set('docs', COLS.flatMap(c => [...store[c]].map(([id, d]) => [c, id, d]))); };
const faz = async o => {
  const e = fila.length ? { message: 'fetch' } : await manda(o).catch(x => x);
  if (e && !semRede(e) && !fila.length) fail(e);
  if (e) { fila.push(o); aplica(o, true); guarda(); tell(o.c); envia(); return true; }
  aplica(o); guarda(); tell(o.c); if (o.novo && o.c === 'notes') call('avisar', { bilhete: o.id });
};
const envia = async () => {
  if (enviando || !fila.length || !me) return; enviando = true;
  try { while (fila.length) { const o = fila[0], e = await manda(o).catch(x => x); if (e && semRede(e)) break; fila.shift(); if (!e) { aplica(o); if (o.novo && o.c === 'notes') { const d = store.notes.get(o.id); if (d) { delete d.falta; } call('avisar', { bilhete: o.id }); } } guarda(); tell(o.c); } } finally { enviando = false; }
};
const load = async () => {
  await envia(); const all = [];
  for (let i = 0; ; i += 1000) { const { data, error } = await sb.from('docs').select('col,id,data').order('col').order('id').range(i, i + 999); if (error) return false; all.push(...data); if (data.length < 1000) break; }
  COLS.forEach(c => store[c].clear()); all.forEach(r => store[r.col]?.set(r.id, r.data)); fila.forEach(o => aplica(o, true)); loaded = true; guarda(); COLS.forEach(tell); return true;
};
const doDisco = () => { fila = ls.get('fila') || []; for (const [c, id, d] of ls.get('docs') || []) store[c]?.set(id, d); if (ls.get('docs')) { loaded = true; COLS.forEach(tell); } };
const doc = p => { const [c, id] = p.split('/'); return { set: data => faz({ op: 'set', c, id, data }), update: data => faz({ op: 'mud', c, id, data }), delete: () => faz({ op: 'del', c, id }) }; };
const query = (c, by, max) => ({ orderBy: f => query(c, f, max), limit: n => query(c, by, n),
  add: async data => { const id = crypto.randomUUID(); return { id, falta: await faz({ op: 'set', c, id, data, novo: 1 }) }; },
  onSnapshot: next => { const f = () => next(snap(c, by, max)); (subs[c] ||= []).push(f); if (loaded) f(); } });
const live = () => sb.channel('casal').on('postgres_changes', { event: '*', schema: 'public', table: 'docs' }, p => {
  const n = p.eventType === 'DELETE' ? p.old : p.new; if (n.couple_id !== couple || !store[n.col] || fila.some(o => o.c === n.col && o.id === n.id)) return;
  if (p.eventType === 'DELETE') store[n.col].delete(n.id); else store[n.col].set(n.id, n.data); guarda(); tell(n.col); }).subscribe(s => { if (s === 'SUBSCRIBED') load(); });
addEventListener('online', () => me && load()); setInterval(envia, 20000);

// ---- fotos: links temporários, só para quem está logado ----
const urls = new Map(), asked = new Set();
const blob = id => { const u = urls.get(id); if (u && u.t > Date.now()) return u.u; if (!asked.has(id)) { asked.add(id); sb.storage.from('fotos').createSignedUrl(id, 86400).then(({ data }) => { asked.delete(id); if (data) { urls.set(id, { u: data.signedUrl, t: Date.now() + 8e7 }); tell('photos'); tell('titles'); } }); } return 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='; };
const assets = { upload: async b => { const id = couple + '/' + crypto.randomUUID() + '.jpg', { error } = await sb.storage.from('fotos').upload(id, b, { contentType: 'image/jpeg' }); if (error) fail(error); return { id }; }, delete: async id => { await sb.storage.from('fotos').remove([id]); } };
const foto = async id => { const { data } = await sb.storage.from('fotos').createSignedUrl(id, 120); if (!data) throw new Error('foto'); return data.signedUrl; };
const call = async (n, body) => { const { data, error } = await sb.functions.invoke(n, { body }); if (error) { let m; try { m = (await error.context.json()).erro; } catch {} return { erro: m || 'Não consegui falar com o servidor. Confira a internet.' }; } return data; };

// ---- entrada ----
const pronto = (m, done) => { me = m.user_id; role = m.role; couple = m.couple_id; if (ls.get('eu')?.user_id !== me) ls.del(); ls.set('eu', m); doDisco(); $('login').close(); live(); load(); done(); if (window.Android) android().catch(() => {}); return true; };
const finish = async done => {
  const { data: { session } } = await sb.auth.getSession(), eu = ls.get('eu');
  if (!session) return eu && !navigator.onLine ? pronto(eu, done) : false;
  const ver = () => sb.from('members').select('user_id,role,couple_id').eq('user_id', session.user.id).maybeSingle();
  // já entrou antes neste aparelho: abre na hora com o que está guardado e confere por trás
  if (eu?.user_id === session.user.id) { ver().then(async ({ data, error }) => { if (!error && !data) { ls.del(); await sb.auth.signOut({ scope: 'local' }); location.reload(); } }); return pronto(eu, done); }
  const { data, error } = await ver(); if (error) throw error;
  if (!data) { await sb.auth.signOut(); return false; }
  return pronto(data, done);
};
// no Android, o app guarda o código do widget e recebe os avisos do Google
const android = async () => {
  if (!Android.temCodigo()) { const { data } = await sb.rpc('criar_token_widget'); if (data) Android.guardarCodigo(data); }
  // na primeira abertura, o Google pode levar alguns segundos para dar o endereço do celular
  let t = Android.aviso(); for (let i = 0; !t && i < 10; i++) { await new Promise(r => setTimeout(r, 3000)); t = Android.aviso(); }
  if (t) await sb.from('push_subs').upsert({ endpoint: t, kind: 'fcm', keys: {}, user_id: me });
};
let modo = 'entrar';
const TX = { entrar: ['Que bom te ver!', 'Entrar', 'Tenho um convite', ''], novo: ['Criar minha conta', 'Criar conta', 'Já tenho conta', 'Código do convite'], senha: ['Trocar a senha', 'Trocar e entrar', 'Voltar', 'Código que seu amor te mandou'] };
const mode = m => { modo = m; const x = TX[m]; $('lgT').textContent = x[0]; $('lgS').textContent = x[1]; $('lgM').textContent = x[2]; $('lgC').hidden = !x[3]; $('lgL').textContent = x[3]; $('lgQ').hidden = m !== 'entrar'; $('lgH').hidden = m !== 'senha'; $('lgPL').textContent = m === 'senha' ? 'Senha nova (8 caracteres ou mais)' : m === 'novo' ? 'Crie uma senha (8 caracteres ou mais)' : 'Senha'; $('lgP').autocomplete = m === 'entrar' ? 'current-password' : 'new-password'; $('lgE').textContent = ''; };
const login = () => new Promise(done => {
  $('login').oncancel = e => e.preventDefault();
  $('lgM').onclick = () => { $('lgCo').value = ''; mode(modo === 'entrar' ? 'novo' : 'entrar'); }; $('lgQ').onclick = () => { $('lgCo').value = ''; mode('senha'); };
  $('lgF').onsubmit = async e => { e.preventDefault(); const email = $('lgEm').value.trim(), password = $('lgP').value, b = $('lgS'); b.disabled = true; $('lgE').textContent = '';
    try {
      if (modo !== 'entrar') { const r = await call(modo === 'novo' ? 'entrar' : 'recuperar', { code: $('lgCo').value, email, password }); if (r.erro) { $('lgE').textContent = r.erro; return; } }
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) { $('lgE').textContent = /credential/i.test(error.message) ? 'E-mail ou senha não conferem.' : 'Não consegui entrar. Tente de novo.'; return; }
      $('lgP').value = ''; if (!await finish(done)) $('lgE').textContent = 'Essa conta não faz parte deste Chameguinho.';
    } catch { $('lgE').textContent = 'Não consegui entrar. Confira a internet.'; } finally { b.disabled = false; } };
  const show = () => { const c = new URLSearchParams(location.hash.slice(1)).get('convite'); mode(c ? 'novo' : 'entrar'); if (c) { $('lgCo').value = c; history.replaceState(null, '', location.pathname); } $('login').showModal(); };
  finish(done).then(ok => ok || show()).catch(show);
});

// ---- avisos e ajustes ----
const b64 = s => Uint8Array.from(atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const pushOn = async () => {
  if (window.Android) { Android.pedirAvisos(); await android(); return 'Se o celular perguntar, toque em Permitir.'; }
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return 'Para receber avisos no iPhone, primeiro adicione o app à Tela de Início e abra por lá.';
  if (await Notification.requestPermission() !== 'granted') return 'Os avisos estão bloqueados. Libere nos Ajustes do celular.';
  const r = await call('avisar', { acao: 'chave' }); if (r.erro) return r.erro;
  const reg = await navigator.serviceWorker.ready, s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(r.chave) }), j = s.toJSON();
  const { error } = await sb.from('push_subs').upsert({ endpoint: j.endpoint, kind: 'web', keys: j.keys, user_id: me }); return error ? 'Não consegui ligar os avisos.' : 'Avisos ligados!';
};
const say = t => { $('ajM').textContent = t; };
const settings = () => {
  $('ajV').hidden = role !== 'dona' || store.people.size > 1; $('ajR').hidden = store.people.size < 2; $('ajW').hidden = !!window.Android;
  $('ajR').onclick = async () => { const { data, error } = await sb.rpc('criar_recuperacao'); if (error) return say('Não consegui criar o código.'); show('Seu amor toca em “Esqueci a senha” e usa este código. Vale por 1 hora e uma vez só.', data); }; $('ajO').hidden = true; say('');
  $('ajA').onclick = async () => { say('Ligando…'); try { say(await pushOn()); } catch { say('Não consegui ligar os avisos.'); } };
  $('ajV').onclick = async () => { const { data, error } = await sb.rpc('criar_convite'); if (error) return say('Não consegui criar o convite.'); show('Mande este link só para o seu amor. Vale por 7 dias e funciona uma vez.', location.origin + location.pathname + '#convite=' + data); };
  $('ajW').onclick = async () => { const { data, error } = await sb.rpc('criar_token_widget'); if (error) return say('Não consegui criar o código.'); show('Código do widget. Não mostre para ninguém: ele permite ler o último bilhetinho.', data); };
  $('ajQ').onclick = async () => { if (fila.length && !$('ajQ').dataset.ok) { $('ajQ').dataset.ok = 1; return say('Ainda há algo esperando internet. Se sair agora, ele se perde. Toque de novo para sair.'); } try { if (window.Android) { const t = Android.aviso(); if (t) await sb.from('push_subs').delete().eq('endpoint', t); Android.saiu(); } else { const g = await navigator.serviceWorker?.getRegistration(), u = await g?.pushManager?.getSubscription(); if (u) { await sb.from('push_subs').delete().eq('endpoint', u.endpoint); await u.unsubscribe(); } } } catch {} await sb.auth.signOut({ scope: 'local' }); ls.del(); location.reload(); };
  $('ajX').onclick = () => $('ajustes').close(); $('ajustes').showModal();
};
const show = (t, v) => { say(t); $('ajO').hidden = false; $('ajT').value = v; $('ajC').onclick = async () => { try { await navigator.clipboard.writeText(v); $('ajC').textContent = 'Copiado'; setTimeout(() => $('ajC').textContent = 'Copiar', 2000); } catch { $('ajT').select(); } }; };

// ---- busca de capas ----
const okPoster = u => /^https:\/\/(image\.tmdb\.org|s4\.anilist\.co)\//.test(u || '');
const posters = form => {
  const box = document.createElement('div'); box.className = 'f'; box.innerHTML = '<p class="soft" id="cpM" role="status"></p><div class="cps" id="cpL"></div><input type="hidden" name="poster" id="f-poster">';
  $('f-name').closest('.f').after(box); let t, n = 0;
  const go = async () => { const nome = $('f-name').value.trim(), tipo = new FormData(form).get('type'), k = ++n; if (nome.length < 2) return; $('cpM').textContent = 'Procurando capas…'; const r = await call('capas', { nome, tipo }); if (k !== n || !$('cpL')) return;
    const l = (r.itens || []).filter(x => okPoster(x.capa)); $('cpM').textContent = r.erro || (l.length ? 'Toque na capa certa:' : 'Não achei capa com esse nome.'); $('cpL').replaceChildren(...l.map(x => { const b = document.createElement('button'), i = document.createElement('img'), s = document.createElement('span'); b.type = 'button'; b.setAttribute('aria-pressed', 'false'); i.src = x.capa; i.alt = ''; s.textContent = x.nome + (x.ano ? ' (' + x.ano + ')' : ''); b.append(i, s); b.onclick = () => { [...$('cpL').children].forEach(y => y.setAttribute('aria-pressed', y === b)); $('f-poster').value = x.capa; if (x.eps && !+$('f-total').value) $('f-total').value = x.eps; }; return b; })); };
  $('f-name').addEventListener('input', () => { clearTimeout(t); t = setTimeout(go, 700); });
  form.querySelectorAll('[name=type]').forEach(r => r.addEventListener('change', go));
};
// ---- aparência: segue o celular ou a escolha da pessoa, e pinta também as barras do aparelho ----
const noite = matchMedia('(prefers-color-scheme: dark)'), tema = () => { let t = ''; try { t = localStorage.getItem('tema') || ''; } catch {} if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; const e = t ? t === 'dark' : noite.matches; document.querySelector('meta[name=theme-color]').content = e ? '#4a363a' : '#fbdccb'; try { window.Android?.tema?.(e); } catch {} return t; };
noite.addEventListener('change', tema); $('ajTe').value = tema(); $('ajTe').onchange = e => { try { e.target.value ? localStorage.setItem('tema', e.target.value) : localStorage.removeItem('tema'); } catch {} tema(); };
document.addEventListener('visibilitychange', () => { if (!document.hidden && me) load(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
window.casal = { login, blob, foto, settings, posters, okPoster };
window.claude = { use: async n => ({ db: { doc, collection: c => query(c) }, assets, user: { id: async () => me, isOwner: async () => role === 'dona' } })[n] || null };
})();
