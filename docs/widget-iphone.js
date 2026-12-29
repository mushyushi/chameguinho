// Widget do Chameguinho para o app Scriptable (iPhone).
// Na primeira vez, toque em ▶ e cole o código que aparece em Ajustes > Código do widget.
const SITE = "https://mushyushi.github.io/chameguinho/";
const API = "https://qeftdbzisperkbrdrlpo.supabase.co/functions/v1/widget";
const K = "chameguinho.codigo";

if (!config.runsInWidget) {
  const a = new Alert();
  a.title = "Chameguinho";
  a.message = Keychain.contains(K) ? "O widget já está ligado. Quer trocar o código?" : "Cole o código do widget:";
  a.addSecureTextField("código");
  a.addAction("Salvar");
  a.addCancelAction("Cancelar");
  if ((await a.presentAlert()) === 0) {
    const t = a.textFieldValue(0).trim();
    if (/^[0-9a-f]{64}$/.test(t)) Keychain.set(K, t);
    else { const e = new Alert(); e.title = "Esse código não parece certo"; e.message = "Copie de novo em Ajustes, no Chameguinho."; e.addAction("Ok"); await e.presentAlert(); }
  }
}

const fm = FileManager.local(), pasta = fm.documentsDirectory(), cache = fm.joinPath(pasta, "chameguinho.json");
let d = null, erro = "";
if (!Keychain.contains(K)) erro = "Abra o Scriptable e toque neste script para ligar.";
else {
  try {
    const r = new Request(API); r.headers = { "x-widget": Keychain.get(K) }; r.timeoutInterval = 15;
    const j = await r.loadJSON();
    if (r.response.statusCode === 200) { d = j; fm.writeString(cache, JSON.stringify(j)); }
    else erro = "O código mudou. Pegue outro em Ajustes.";
  } catch (e) { if (fm.fileExists(cache)) d = JSON.parse(fm.readString(cache)); else erro = "Sem internet agora."; }
}
async function coala(n) {
  const p = fm.joinPath(pasta, "chameguinho-" + n + ".png");
  if (!fm.fileExists(p)) { try { fm.writeImage(p, await new Request(SITE + n + ".png").loadImage()); } catch (e) { return null; } }
  return fm.readImage(p);
}

const cor = (a, b) => Color.dynamic(new Color(a), new Color(b)), tinta = cor("#4a322f", "#fbeadb"), suave = cor("#7b5d55", "#d3b7a9");
const w = new ListWidget(), b = d && d.bilhete, pequeno = config.widgetFamily === "small";
w.backgroundColor = cor("#fffaf1", "#3b2d30"); w.url = SITE; w.setPadding(14, 14, 14, 14);
w.refreshAfterDate = new Date(Date.now() + 5 * 60e3);
const topo = w.addStack(); topo.centerAlignContent();
const img = await coala(b ? b.coala : "ele");
if (img) { const i = topo.addImage(img); const z = pequeno ? 30 : 38; i.imageSize = new Size(z, z); topo.addSpacer(8); }
const de = topo.addText(b ? b.de : "Chameguinho"); de.font = Font.semiboldSystemFont(13); de.textColor = suave; de.lineLimit = 1;
w.addSpacer(8);
const t = w.addText(erro || (b ? b.texto : "Seu bilhetinho aparece aqui")); t.font = Font.boldRoundedSystemFont(pequeno ? 15 : 18); t.textColor = tinta; t.lineLimit = pequeno ? 4 : 3; t.minimumScaleFactor = 0.8;
w.addSpacer();
const p = d && d.proxima;
if (p && p.dias <= 7) { const x = w.addText(p.nome + (p.dias === 0 ? ": é hoje!" : p.dias === 1 ? ": é amanhã!" : ": faltam " + p.dias + " dias")); x.font = Font.mediumSystemFont(12); x.textColor = suave; x.lineLimit = 1; }
Script.setWidget(w);
if (!config.runsInWidget) await w.presentMedium();
Script.complete();
