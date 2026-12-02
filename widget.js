// TB_WIDGET v2 — Tableau de bord : widget Scriptable (code public, sans clé).
// Chargé par le petit script installé dans Scriptable, qui fournit CONF (adresse, clé, objectifs de secours, saisonnalité).
const BLANC = Color.white(), ORANGE = new Color("#E2600C"), ORANGE2 = new Color("#C24F07"), FONCE = new Color("#5C2104");
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const p2 = (n) => String(n).padStart(2, "0");
const eur = (v) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " €";
const blanc = (a) => new Color("#ffffff", a);

// ---- jours ouvrés (France) ----
function feries(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const pm = Math.floor((h + l - 7 * m + 114) / 31), pj = ((h + l - 7 * m + 114) % 31) + 1, paques = new Date(y, pm - 1, pj);
  const plus = (n) => { const t = new Date(paques); t.setDate(t.getDate() + n); return (t.getMonth() + 1) + "-" + t.getDate(); };
  return new Set(["1-1", "5-1", "5-8", "7-14", "8-15", "11-1", "11-11", "12-25", plus(1), plus(39), plus(50)]);
}
let CONGES = new Set(); // jours de congé saisis dans l'appli (Réglages)
function ouvresApres(y, mo, jour) {
  const nd = new Date(y, mo, 0).getDate(), fe = feries(y); let n = 0;
  for (let d = jour + 1; d <= nd; d++) { const wd = new Date(y, mo - 1, d).getDay(); if (wd && wd !== 6 && !fe.has(mo + "-" + d) && !CONGES.has(y + "-" + p2(mo) + "-" + p2(d))) n++; }
  return n;
}

// ---- données ----
async function lire() {
  const fm = FileManager.local(), f = fm.joinPath(fm.documentsDirectory(), "tableau-bord-widget.json");
  try {
    const r = new Request(CONF.url + "?k=" + encodeURIComponent(CONF.cle) + "&t=" + Date.now());
    r.timeoutInterval = 25;
    const j = await r.loadJSON();
    if (!j || !j.ok || !j.months) throw new Error("réponse invalide");
    fm.writeString(f, JSON.stringify(j));
    return { j, frais: true };
  } catch (e) {
    if (fm.fileExists(f)) return { j: JSON.parse(fm.readString(f)), frais: false };
    return null;
  }
}
function calculer(j) {
  const n = new Date(), y = n.getFullYear(), mo = n.getMonth() + 1, auj = y + "-" + p2(mo) + "-" + p2(n.getDate());
  const objs = (j.reglages && j.reglages.objectifs) || CONF.objectifs || {}, saison = CONF.saison || {};
  CONGES = new Set();
  ((j.reglages && j.reglages.conges) || []).forEach((p) => { for (let t = new Date(p.d + "T12:00:00"), f = new Date(p.f + "T12:00:00"); t <= f; t.setDate(t.getDate() + 1)) CONGES.add(t.getFullYear() + "-" + p2(t.getMonth() + 1) + "-" + p2(t.getDate())); });
  const coef = (m) => Number(saison[p2(m)]) || 1;
  const mois = (yy, mm) => {
    const k = yy + "-" + p2(mm), jours = ((j.months || {})[k] || {}).days || {};
    let ca = 0, fait = 0, nb = 0;
    for (const d in jours) {
      const v = (jours[d].v || []).map(Number).filter((x) => x > 0), t = v.reduce((a, b) => a + b, 0);
      ca += t; nb += v.length; if (k + "-" + p2(d) < auj) fait += t;
    }
    return { ca, fait, nb, obj: Number(objs[k]) || 0 };
  };
  const an = []; for (let m = 1; m <= 12; m++) an.push(mois(y, m));
  const c = an[mo - 1];
  // atterrissage : réalisé + max(planifié, rythme des 3 derniers mois corrigé de la saisonnalité)
  let caS = 0, wS = 0;
  for (let i = 1; i <= 3; i++) {
    const d = new Date(y, mo - 1 - i, 1), yy = d.getFullYear(), mm = d.getMonth() + 1, x = mois(yy, mm);
    if (x.ca > 0) { caS += x.ca; wS += ouvresApres(yy, mm, 0) * coef(mm); }
  }
  const base = wS ? caS / wS : 0, reste = ouvresApres(y, mo, n.getDate() - 1);
  const atterrissage = base ? c.fait + Math.max(c.ca - c.fait, base * coef(mo) * reste) : null;
  let caY = 0, objY = 0, attendu = 0;
  const nd = new Date(y, mo, 0).getDate();
  an.forEach((x, i) => { objY += x.obj; if (i < mo) caY += i < mo - 1 ? x.ca : x.fait; if (i < mo - 1) attendu += x.obj; else if (i === mo - 1) attendu += x.obj * (n.getDate() - 1) / nd; });
  // semaine en cours (lundi → dimanche), prochains rendez-vous, mois suivant (pour le très grand widget)
  const jourDe = (d) => (((j.months || {})[d.getFullYear() + "-" + p2(d.getMonth() + 1)] || {}).days || {})[String(d.getDate())];
  const isoDe = (d) => d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
  const lun = new Date(y, mo - 1, n.getDate() - ((n.getDay() + 6) % 7));
  const sem = { ca: 0, nb: 0, fait: 0 };
  for (let i = 0; i < 7; i++) {
    const d = new Date(lun.getFullYear(), lun.getMonth(), lun.getDate() + i), e = jourDe(d); if (!e) continue;
    const v = (e.v || []).map(Number).filter((x) => x > 0), t = v.reduce((a, b) => a + b, 0);
    sem.ca += t; sem.nb += v.length; if (isoDe(d) < auj) sem.fait += t;
  }
  const prochains = [], hNow = p2(n.getHours()) + ":" + p2(n.getMinutes());
  for (let i = 0; i < 90 && prochains.length < 3; i++) {
    const d = new Date(y, mo - 1, n.getDate() + i), e = jourDe(d);
    if (!e || !e.m) continue;
    e.m.forEach((x) => { if (prochains.length < 3 && !(i === 0 && (x.h || "") < hNow)) prochains.push(Object.assign({ date: d }, x)); });
  }
  const suiv = mois(mo === 12 ? y + 1 : y, mo === 12 ? 1 : mo + 1);
  suiv.nom = MOIS[mo === 12 ? 0 : mo];
  return { y, mo, mois: MOIS[mo - 1], ...c, an, atterrissage, reste, caY, objY, attendu, sem, prochains, suiv, at: j.generatedAt };
}

// ---- dessin ----
function rr(dc, x, y, w, h, r, col) { const p = new Path(); p.addRoundedRect(new Rect(x, y, w, h), r, r); dc.addPath(p); dc.setFillColor(col); dc.fillPath(); }
function barre(p, w, h, repere) {
  const dc = new DrawContext(); dc.size = new Size(w, h + 6); dc.opaque = false; dc.respectScreenScale = true;
  rr(dc, 0, 3, w, h, h / 2, blanc(0.28));
  if (p > 0) rr(dc, 0, 3, Math.max(h, Math.min(1, p) * w), h, h / 2, BLANC);
  if (repere > 0 && repere < 1) rr(dc, repere * w - 1, 0, 2.5, h + 6, 1, FONCE);
  return dc.getImage();
}
function graphe(an, mo, W, H) {
  const dc = new DrawContext(); dc.size = new Size(W, H); dc.opaque = false; dc.respectScreenScale = true;
  const lab = 13, ch = H - lab - 2, cw = W / 12, bw = Math.min(cw * 0.62, 18);
  const max = Math.max(1, ...an.map((m) => Math.max(m.ca, m.obj))) * 1.04;
  dc.setFont(Font.semiboldSystemFont(10)); dc.setTextAlignedCenter();
  an.forEach((m, i) => {
    const x = i * cw + (cw - bw) / 2, bas = 2 + ch;
    rr(dc, x, 2, bw, ch, 3, blanc(0.1));
    if (m.ca > 0) {
      const h = Math.max(2, ch * m.ca / max); rr(dc, x, bas - h, bw, h, 3, blanc(0.45));
      if (m.fait > 0) { const hf = Math.max(2, ch * m.fait / max); rr(dc, x, bas - hf, bw, hf, 3, BLANC); }
    }
    if (m.obj > 0) rr(dc, x - 2, bas - ch * m.obj / max - 1, bw + 4, 2.5, 1, FONCE);
    dc.setTextColor(i === mo - 1 ? BLANC : blanc(0.65));
    dc.drawTextInRect("JFMAMJJASOND"[i], new Rect(i * cw, H - lab, cw, lab));
  });
  return dc.getImage();
}
function txt(st, t, taille, gras, op) {
  const e = st.addText(t); e.font = gras ? Font.boldSystemFont(taille) : Font.mediumSystemFont(taille);
  e.textColor = op ? blanc(op) : BLANC; e.lineLimit = 1; e.minimumScaleFactor = 0.55; return e;
}
function largeur() { const s = Device.screenSize(), w = Math.min(s.width, s.height); return w >= 428 ? 364 : w >= 390 ? 338 : w >= 375 ? 329 : 292; }
// Logo : fourni par le script installé sur l'iPhone (jamais publié sur GitHub), posé sur une pastille blanche
let LOGO = null;
try { if (CONF.logo) LOGO = Image.fromData(Data.fromBase64String(String(CONF.logo).split(",").pop())); } catch (e) { LOGO = null; }
function logo(st, h) {
  if (!LOGO) return false;
  const p = st.addStack(); p.backgroundColor = BLANC; p.cornerRadius = (h + 8) / 2; p.setPadding(4, 9, 4, 9);
  p.addImage(LOGO).imageSize = new Size(Math.round(h * LOGO.size.width / LOGO.size.height), h);
  return true;
}
const heure = (c, frais) => { const h = c.at ? new Date(c.at) : null; return (frais ? "Mis à jour à " : "Hors connexion · ") + (h ? h.getHours() + "h" + p2(h.getMinutes()) : ""); };

function tuile(st, l, v, w, sub) {
  const t = st.addStack(); t.layoutVertically(); t.size = new Size(w, 0);
  t.backgroundColor = blanc(0.14); t.cornerRadius = 12; t.setPadding(8, 10, 8, 8);
  const a = t.addStack(); txt(a, l, 10, false, 0.8); a.addSpacer();
  const b = t.addStack(); txt(b, v, 16, true); b.addSpacer();
  if (sub) { const s2 = t.addStack(); txt(s2, sub, 10, false, 0.8); s2.addSpacer(); }
}

function grand(w, c, frais, xl) {
  const W = largeur() - 32, pc = c.obj ? c.ca / c.obj : null;
  w.setPadding(16, 16, 14, 16);
  const h = w.addStack(); h.centerAlignContent();
  if (logo(h, 17)) { h.addSpacer(); txt(h, heure(c, frais), 10, false, 0.7); w.addSpacer(8); const t = w.addStack(); txt(t, "CA " + c.mois.toUpperCase() + " " + c.y, 12, true, 0.85); }
  else { txt(h, "CA " + c.mois.toUpperCase() + " " + c.y, 12, true, 0.85); h.addSpacer(); txt(h, heure(c, frais), 10, false, 0.7); }
  w.addSpacer(LOGO ? 0 : 2);
  const r = w.addStack(); r.bottomAlignContent();
  txt(r, eur(c.ca), LOGO ? 36 : 40, true); r.addSpacer();
  if (pc !== null) { const z = r.addStack(); z.setPadding(0, 0, 6, 0); txt(z, Math.round(pc * 100) + " %", 22, true, 0.9); }
  w.addSpacer(6);
  w.addImage(barre(pc || 0, W, 9)).imageSize = new Size(W, 15);
  w.addSpacer(3);
  const o = w.addStack();
  txt(o, c.obj ? "Objectif " + eur(c.obj) : "Pas d’objectif", 11, false, 0.85); o.addSpacer();
  if (c.obj) txt(o, c.ca >= c.obj ? "Atteint · +" + eur(c.ca - c.obj) : "Reste " + eur(c.obj - c.ca), 11, true, 0.95);
  w.addSpacer(LOGO ? 8 : 10);
  const tw = (W - 16) / 3, ts = w.addStack();
  tuile(ts, "Réalisé", eur(c.fait), tw); ts.addSpacer(8);
  tuile(ts, "À venir", eur(c.ca - c.fait), tw); ts.addSpacer(8);
  tuile(ts, "Atterrissage", c.atterrissage ? "≈ " + eur(c.atterrissage) : "—", tw);
  w.addSpacer(10);
  const gh = w.addStack(); txt(gh, c.y + " mois par mois", 10, true, 0.8); gh.addSpacer(); const lg = txt(gh, "▬ ", 10, true); lg.textColor = FONCE; txt(gh, "objectif", 9, false, 0.75);
  w.addSpacer(4);
  const GH = xl ? 96 : LOGO ? 64 : 84; w.addImage(graphe(c.an, c.mo, W, GH)).imageSize = new Size(W, GH);
  if (xl) {
    w.addSpacer();
    const tw2 = (W - 8) / 2, t2 = w.addStack();
    tuile(t2, "Cette semaine", eur(c.sem.ca), tw2, c.sem.nb + " dossier" + (c.sem.nb > 1 ? "s" : "") + (c.sem.fait ? " · " + eur(c.sem.fait) + " fait" : ""));
    t2.addSpacer(8);
    tuile(t2, "En " + c.suiv.nom + " (planifié)", eur(c.suiv.ca), tw2, c.suiv.nb + " dossier" + (c.suiv.nb > 1 ? "s" : "") + (c.suiv.obj ? " · " + Math.round(c.suiv.ca / c.suiv.obj * 100) + " % obj." : ""));
    w.addSpacer();
    const pt = w.addStack(); txt(pt, "Prochains rendez-vous", 10, true, 0.8); pt.addSpacer();
    w.addSpacer(3);
    if (!c.prochains.length) txt(w, "Aucun rendez-vous à venir", 11, false, 0.8);
    c.prochains.forEach((x) => {
      const r2 = w.addStack(); r2.centerAlignContent();
      const jj = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."][x.date.getDay()] + " " + x.date.getDate() + " " + ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."][x.date.getMonth()];
      const ville = x.lib || (x.ville ? String(x.ville).toLowerCase().replace(/(^|[\s'-])\S/g, (m) => m.toUpperCase()) : "");
      txt(r2, jj + " · " + (x.h || "").replace(":", "h") + (ville ? " · " + ville : ""), 11, false, 0.95); r2.addSpacer(); txt(r2, eur(x.v), 11, true);
      w.addSpacer(2);
    });
  }
  w.addSpacer(8);
  w.addSpacer();
  const y1 = w.addStack(); y1.bottomAlignContent();
  txt(y1, "Réalisé " + c.y, 11, true, 0.85); y1.addSpacer();
  txt(y1, eur(c.caY) + (c.objY ? " / " + eur(c.objY) : ""), 13, true);
  w.addSpacer(3);
  if (c.objY) {
    w.addImage(barre(c.caY / c.objY, W, 7, c.attendu / c.objY)).imageSize = new Size(W, 13);
    w.addSpacer(2);
    const ecart = c.caY - c.attendu, l = w.addStack();
    txt(l, Math.round(c.caY / c.objY * 100) + " % de l’objectif annuel", 10, false, 0.8); l.addSpacer();
    txt(l, (ecart >= 0 ? "En avance de " : "En retard de ") + eur(Math.abs(ecart)), 10, true, 0.95);
  }
}
function moyen(w, c, frais) {
  const pc = c.obj ? c.ca / c.obj : null, W = largeur() - 28;
  w.setPadding(14, 14, 12, 14);
  const ligne = w.addStack();
  const g1 = ligne.addStack(); g1.layoutVertically();
  txt(g1, "CA " + c.mois.toUpperCase(), 11, true, 0.85);
  g1.addSpacer(1);
  txt(g1, eur(c.ca), 30, true);
  g1.addSpacer(6);
  const bw = Math.round(W * 0.52);
  g1.addImage(barre(pc || 0, bw, 7)).imageSize = new Size(bw, 13);
  g1.addSpacer(3);
  txt(g1, pc !== null ? Math.round(pc * 100) + " % · obj. " + eur(c.obj) : c.nb + " dossier" + (c.nb > 1 ? "s" : ""), 11, false, 0.9);
  ligne.addSpacer();
  const g2 = ligne.addStack(); g2.layoutVertically();
  const info = (l, v) => { txt(g2, l, 10, false, 0.75); txt(g2, v, 14, true); g2.addSpacer(4); };
  info("Réalisé", eur(c.fait));
  info("À venir", eur(c.ca - c.fait));
  info("Atterrissage", c.atterrissage ? "≈ " + eur(c.atterrissage) : "—");
  w.addSpacer();
  const b = w.addStack(); b.centerAlignContent();
  if (logo(b, 13)) b.addSpacer(10);
  txt(b, "Réalisé " + c.y + " : " + eur(c.caY) + (c.objY ? " · " + Math.round(c.caY / c.objY * 100) + " %" : ""), 10, true, 0.85);
  b.addSpacer(); txt(b, LOGO ? heure(c, frais).replace("Mis à jour à ", "") : heure(c, frais), 9, false, 0.7);
}
function petit(w, c, frais) {
  const pc = c.obj ? c.ca / c.obj : null, W = largeur() >= 364 ? 142 : 128;
  w.setPadding(LOGO ? 12 : 14, 14, 12, 14);
  if (LOGO) { const l = w.addStack(); logo(l, 12); w.addSpacer(6); }
  txt(w, "CA " + c.mois.toUpperCase(), 11, true, 0.85);
  w.addSpacer(1);
  txt(w, eur(c.ca), LOGO ? 25 : 27, true);
  w.addSpacer(6);
  w.addImage(barre(pc || 0, W, 7)).imageSize = new Size(W, 13);
  w.addSpacer(3);
  txt(w, pc !== null ? Math.round(pc * 100) + " % · obj. " + eur(c.obj) : c.nb + " dossier" + (c.nb > 1 ? "s" : ""), 11, false, 0.9);
  w.addSpacer();
  if (c.atterrissage) { txt(w, "Atterrissage ≈ " + eur(c.atterrissage), 11, true, 0.95); w.addSpacer(2); }
  if (!LOGO || !frais) txt(w, heure(c, frais), 9, false, 0.7);
}

async function main() {
  const fam = config.widgetFamily || CONF.apercu || "large";
  const res = await lire();
  const w = new ListWidget(); w.url = CONF.appli; w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
  if (fam.startsWith("accessory")) {
    if (!res) { w.addText("CA indisponible"); return w; }
    const c = calculer(res.j), pc = c.obj ? Math.round(c.ca / c.obj * 100) : null;
    if (fam === "accessoryInline") { w.addText("CA " + eur(c.ca) + (pc !== null ? " · " + pc + " %" : "")); return w; }
    const a = w.addText("CA " + c.mois); a.font = Font.semiboldSystemFont(12);
    const b = w.addText(eur(c.ca)); b.font = Font.boldSystemFont(20); b.minimumScaleFactor = 0.6;
    if (pc !== null) { const d = w.addText(pc + " % de " + eur(c.obj)); d.font = Font.systemFont(11); }
    return w;
  }
  const g = new LinearGradient(); g.colors = [ORANGE, ORANGE2]; g.locations = [0, 1]; w.backgroundGradient = g;
  if (!res) { w.setPadding(14, 14, 14, 14); txt(w, "Tableau de bord", 13, true); w.addSpacer(6); txt(w, "Agenda injoignable", 12, false, 0.8); return w; }
  const c = calculer(res.j);
  // très grand (4×6, iOS 27) : famille « extraLarge », ou paramètre du widget « xl »
  const xl = /extra/i.test(fam) || /\b(xl|tres|très|max)\b/i.test(String((typeof args !== "undefined" && args.widgetParameter) || ""));
  if (fam === "small") petit(w, c, res.frais); else if (fam === "medium") moyen(w, c, res.frais); else grand(w, c, res.frais, xl);
  return w;
}
const widget = await main();
if (config.runsInWidget) Script.setWidget(widget);
else if ((CONF.apercu || "large") === "small") await widget.presentSmall();
else if (CONF.apercu === "medium") await widget.presentMedium();
else if (/extra/i.test(String(CONF.apercu))) await (widget.presentExtraLarge ? widget.presentExtraLarge() : widget.presentLarge());
else await widget.presentLarge();
Script.complete();
