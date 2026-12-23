// TB_WIDGET v9 — Tableau de bord : widget Scriptable (code public, sans clé).
// Widgets selon CONF.type : « ca » (chiffre d'affaires), « avis » (objectif d'avis du mois), « fiche » (fiche Google), « appo » (apporteurs d'affaires), « devis » (devis en cours), « appels » (appels câlins) ; « vis » et « mix » restent pour les widgets déjà installés.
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
async function lireVis() {
  const fm = FileManager.local(), f = fm.joinPath(fm.documentsDirectory(), "tableau-bord-widget-vis.json");
  try {
    const r = new Request(CONF.url + "?k=" + encodeURIComponent(CONF.cle) + "&seo=1&t=" + Date.now());
    r.timeoutInterval = 25;
    const j = await r.loadJSON();
    if (!j || !j.ok) throw new Error("réponse invalide");
    fm.writeString(f, JSON.stringify(j));
    return { s: j, frais: true };
  } catch (e) {
    if (fm.fileExists(f)) return { s: JSON.parse(fm.readString(f)), frais: false };
    return null;
  }
}
// avis (3 plateformes), mots clés (dernier relevé), fiche Google (dernier mois complet)
function calcVis(s) {
  const n = new Date(), mk = n.getFullYear() + "-" + p2(n.getMonth() + 1), ok = new Set(s.avisOk || []), tx = s.textes || {};
  const P = [["g", "Google", s.avis], ["av", "Avis Vérifiés", s.avisAV], ["tp", "Trustpilot", s.avisTP]].filter((p) => p[2] && p[2].l);
  const plats = P.map(([k, nom, d]) => {
    const l = d.l || [], moy = l.filter((x) => x[1]).length ? l.reduce((a, x) => a + (x[1] || 0), 0) / l.filter((x) => x[1]).length : null;
    return { k, nom, court: k === "g" ? "Google" : k === "av" ? "Avis Vérif." : "Trustpilot", note: k === "tp" && moy ? moy : d.note, nb: Math.max(d.nb || 0, l.length),
      mois: l.filter((x) => String(x[0]).startsWith(mk)).length, arep: l.filter((x) => !x[2] && !ok.has(k + "|" + x[0] + "|" + x[3])).length };
  });
  const tous = []; P.forEach(([k, nom, d]) => (d.l || []).forEach((x) => tous.push({ k, plat: nom, d: x[0], note: x[1], nom: x[3], t: tx[k + "|" + x[0] + "|" + x[3]] || x[4] || "" })));
  tous.sort((a, b) => (a.d < b.d ? 1 : -1));
  const parMois = []; for (let i = 11; i >= 0; i--) { const d = new Date(n.getFullYear(), n.getMonth() - i, 1), k = d.getFullYear() + "-" + p2(d.getMonth() + 1); parMois.push({ k, m: d.getMonth(), v: tous.filter((x) => String(x.d).startsWith(k)).length }); }
  const nb = plats.reduce((a, p) => a + p.nb, 0), notes = plats.filter((p) => p.note);
  const moyenne = notes.length ? notes.reduce((a, p) => a + p.note * p.nb, 0) / notes.reduce((a, p) => a + p.nb, 0) : null;
  // mots clés : dernière position relevée (0 = absent)
  const mots = (s.mots || []).map((k) => { const h = (s.hist || {})[k.id] || [], r = h[h.length - 1], a = h[h.length - 2]; return { mot: k.mot, p: r ? r[1] : null, c: r ? r[2] : null, av: a ? a[1] : null, d: r ? r[0] : null }; });
  const pos = (p) => p != null && p > 0 && p <= 50;
  // relevé chaque lundi : positions exactes de 1 à 50 (pages 1 à 5), 99 = au-delà
  const kw = { n: mots.length, p1: mots.filter((m) => pos(m.p) && m.p <= 10).length, p2: mots.filter((m) => m.p >= 11 && m.p <= 50).length, carte: mots.filter((m) => m.c >= 1).length,
    meilleurs: mots.filter((m) => pos(m.p)).sort((a, b) => a.p - b.p).slice(0, 3), releve: mots.map((m) => m.d).filter(Boolean).sort().pop() || null };
  // fiche Google : dernier mois terminé et le précédent
  const gm = (s.gbp && s.gbp.mois) || {}, ks = Object.keys(gm).sort().filter((k) => k < mk), gk = ks[ks.length - 1];
  const fiche = gk ? { k: gk, nom: MOIS[+gk.slice(5, 7) - 1], m: gm[gk], p: gm[ks[ks.length - 2]] || null } : null;
  return { plats, nb, moyenne, mois: plats.reduce((a, p) => a + p.mois, 0), arep: plats.reduce((a, p) => a + p.arep, 0), dernier: tous[0] || null, derniers: tous.slice(0, 3), parMois, kw, fiche };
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

// ---- visibilité ----
const vir = (v, d) => v == null ? "—" : (Math.round(v * Math.pow(10, d || 1)) / Math.pow(10, d || 1)).toFixed(d == null ? 1 : d).replace(".", ",");
const evo = (v, p) => { if (v == null || !p) return ""; const d = Math.round((v - p) / p * 100); return (d > 0 ? " ▲" : d < 0 ? " ▼" : " =") + (d ? Math.abs(d) + " %" : ""); };
const jourCourt = (iso) => { const d = new Date(String(iso).slice(0, 10) + "T12:00:00"); return d.getDate() + " " + ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."][d.getMonth()]; };
function etoilesTxt(n) { n = Math.round(n || 0); return "★".repeat(n) + "☆".repeat(Math.max(0, 5 - n)); }
function histo(pm, W, H) { // avis reçus par mois (12 mois)
  const dc = new DrawContext(); dc.size = new Size(W, H); dc.opaque = false; dc.respectScreenScale = true;
  const lab = 12, ch = H - lab - 12, cw = W / pm.length, bw = Math.min(cw * 0.6, 16), max = Math.max(1, ...pm.map((x) => x.v));
  dc.setFont(Font.semiboldSystemFont(9)); dc.setTextAlignedCenter();
  pm.forEach((x, i) => {
    const bx = i * cw + (cw - bw) / 2, bas = 12 + ch, h = x.v ? Math.max(3, ch * x.v / max) : 0, der = i === pm.length - 1;
    rr(dc, bx, 12, bw, ch, 3, blanc(0.1)); if (h) rr(dc, bx, bas - h, bw, h, 3, der ? BLANC : blanc(0.6));
    if (x.v) { dc.setTextColor(blanc(0.9)); dc.drawTextInRect(String(x.v), new Rect(i * cw, bas - h - 12, cw, 11)); }
    dc.setTextColor(der ? BLANC : blanc(0.65)); dc.drawTextInRect("JFMAMJJASOND"[x.m], new Rect(i * cw, H - lab, cw, lab));
  });
  return dc.getImage();
}
function tuileV(st, l, v, w, sub, petitTxt) {
  const t = st.addStack(); t.layoutVertically(); t.size = new Size(w, 0);
  t.backgroundColor = blanc(0.14); t.cornerRadius = 12; t.setPadding(7, 9, 7, 7);
  const a = t.addStack(); txt(a, l, 10, false, 0.8); a.addSpacer();
  const b = t.addStack(); txt(b, v, petitTxt ? 14 : 16, true); b.addSpacer();
  if (sub) { const s2 = t.addStack(); txt(s2, sub, 9, false, 0.8); s2.addSpacer(); }
}
function blocPlateformes(w, v, W) { // une tuile par plateforme : note + nombre d'avis
  const n = v.plats.length, tw = (W - 8 * (n - 1)) / n, ts = w.addStack();
  v.plats.forEach((p, i) => { if (i) ts.addSpacer(8); tuileV(ts, p.court, "★ " + vir(p.note), tw, p.nb + " avis" + (p.mois ? " · +" + p.mois : "")); });
}
function ligneAvis(w, v) { // total, nouveaux du mois, à répondre
  const l = w.addStack(); l.centerAlignContent();
  txt(l, v.nb + " avis" + (v.moyenne ? " · ★ " + vir(v.moyenne) : ""), 12, true); l.addSpacer();
  txt(l, (v.mois ? "+" + v.mois + " ce mois" : "Aucun ce mois") + " · " + (v.arep ? v.arep + " à répondre" : "tout répondu ✓"), 11, true, v.arep ? 1 : 0.85);
}
function blocDernier(w, v, W, lignes) {
  const d = v.dernier; if (!d) return;
  const b = w.addStack(); b.layoutVertically(); b.size = new Size(W, 0); b.backgroundColor = blanc(0.14); b.cornerRadius = 12; b.setPadding(7, 10, 8, 10);
  const h = b.addStack(); h.centerAlignContent(); txt(h, "Dernier avis · " + d.nom, 11, true); h.addSpacer(); txt(h, etoilesTxt(d.note), 10, true);
  const s2 = b.addStack(); txt(s2, jourCourt(d.d) + " · " + d.plat, 9, false, 0.75); s2.addSpacer();
  if (d.t && lignes) { b.addSpacer(2); const e = b.addText("« " + d.t + " »"); e.font = Font.italicSystemFont(11); e.textColor = blanc(0.95); e.lineLimit = lignes; e.minimumScaleFactor = 0.85; }
}
const rang = (p) => p === 1 ? "1er" : p + "e";
const court = (mot) => { const t = String(mot).replace(/^diagnostic immobilier /i, "diag. ").replace(/^diagnostiqueur immobilier/i, "diagnostiqueur"); return t.length > 18 ? t.slice(0, 17) + "…" : t; };
function blocMots(w, v, W) {
  const k = v.kw, tw = (W - 16) / 3, ts = w.addStack();
  tuileV(ts, "1re page", k.p1 + " / " + k.n, tw, "mots clés", true); ts.addSpacer(8);
  tuileV(ts, "Pages 2 à 5", k.p2 + " / " + k.n, tw, "mots clés", true); ts.addSpacer(8);
  const mb = k.meilleurs[0]; tuileV(ts, "Meilleure", mb ? rang(mb.p) : "—", tw, mb ? court(mb.mot) : "aucune", true);
}
function blocFiche(w, v, W) {
  const f = v.fiche; if (!f) return;
  const m = f.m, p = f.p || {}, tw = (W - 24) / 4, ts = w.addStack();
  tuileV(ts, "Interact.", String(m.i ?? "—"), tw, evo(m.i, p.i).trim() || " ", true); ts.addSpacer(8);
  tuileV(ts, "Appels", String(m.a ?? "—"), tw, evo(m.a, p.a).trim() || " ", true); ts.addSpacer(8);
  tuileV(ts, "Itinér.", String(m.it ?? "—"), tw, evo(m.it, p.it).trim() || " ", true); ts.addSpacer(8);
  tuileV(ts, "Site web", String(m.s ?? "—"), tw, evo(m.s, p.s).trim() || " ", true);
}
function titre(w, t, droite) { const h = w.addStack(); h.centerAlignContent(); txt(h, t, 11, true, 0.85); h.addSpacer(); if (droite) txt(h, droite, 9, false, 0.7); }
const heureV = (frais) => frais ? "" : "Hors connexion";

function visGrand(w, v, frais, xl) {
  const W = largeur() - 32; w.setPadding(16, 16, 14, 16);
  const h = w.addStack(); h.centerAlignContent();
  if (!logo(h, 17)) txt(h, "VISIBILITÉ EN LIGNE", 12, true, 0.85); h.addSpacer(); txt(h, heureV(frais) || "Avis · Google", 10, false, 0.7);
  w.addSpacer(8);
  ligneAvis(w, v); w.addSpacer(6);
  blocPlateformes(w, v, W); w.addSpacer(8);
  blocDernier(w, v, W, xl ? 4 : 2);
  if (xl) { w.addSpacer(8); titre(w, "Avis reçus par mois"); w.addSpacer(2); w.addImage(histo(v.parMois, W, 70)).imageSize = new Size(W, 70); }
  w.addSpacer(8);
  titre(w, "Mots clés suivis", v.kw.releve ? "relevé du " + jourCourt(v.kw.releve) : ""); w.addSpacer(3);
  blocMots(w, v, W);
  if (v.fiche) { w.addSpacer(8); titre(w, "Fiche Google · " + v.fiche.nom, "vs mois précédent"); w.addSpacer(3); blocFiche(w, v, W); }
  w.addSpacer();
}
function visMoyen(w, v, frais) {
  const W = largeur() - 28; w.setPadding(14, 14, 12, 14);
  const ligne = w.addStack();
  const g1 = ligne.addStack(); g1.layoutVertically(); g1.size = new Size(Math.round(W * 0.5), 0);
  txt(g1, "AVIS CLIENTS", 11, true, 0.85); g1.addSpacer(1);
  const r = g1.addStack(); r.bottomAlignContent(); txt(r, String(v.nb), 30, true); r.addSpacer(4); const z = r.addStack(); z.setPadding(0, 0, 5, 0); txt(z, v.moyenne ? "★ " + vir(v.moyenne) : "", 14, true, 0.9); r.addSpacer();
  g1.addSpacer(2);
  txt(g1, (v.mois ? "+" + v.mois + " ce mois" : "Aucun ce mois") + " · " + (v.arep ? v.arep + " à répondre" : "tout répondu ✓"), 10, true, 0.95);
  g1.addSpacer(4);
  v.plats.forEach((p) => { const l = g1.addStack(); txt(l, p.court, 10, false, 0.8); l.addSpacer(); txt(l, "★ " + vir(p.note) + " · " + p.nb, 10, true); });
  ligne.addSpacer(12);
  const g2 = ligne.addStack(); g2.layoutVertically();
  const info = (l, val) => { txt(g2, l, 10, false, 0.75); txt(g2, val, 14, true); g2.addSpacer(4); };
  info("1re page Google", v.kw.p1 + " / " + v.kw.n + " mots clés");
  info("Pages 2 à 5", v.kw.p2 + " / " + v.kw.n);
  if (v.fiche) info("Fiche · " + v.fiche.nom, v.fiche.m.i + " interactions" + evo(v.fiche.m.i, v.fiche.p && v.fiche.p.i));
  w.addSpacer();
}
function visPetit(w, v, frais) {
  w.setPadding(14, 14, 12, 14);
  txt(w, "AVIS CLIENTS", 11, true, 0.85); w.addSpacer(1);
  txt(w, v.nb + " avis", 26, true);
  txt(w, v.moyenne ? "★ " + vir(v.moyenne) + " de moyenne" : "", 11, true, 0.9);
  w.addSpacer(6);
  txt(w, v.mois ? "+" + v.mois + " ce mois" : "Aucun ce mois", 11, false, 0.9);
  txt(w, v.arep ? v.arep + " à répondre" : "Tout répondu ✓", 11, true, v.arep ? 1 : 0.85);
  w.addSpacer();
  txt(w, "1re page : " + v.kw.p1 + "/" + v.kw.n + " · pages 2-5 : " + v.kw.p2, 10, false, 0.8);
  if (!frais) txt(w, "Hors connexion", 9, false, 0.7);
}
// ---- CA + visibilité ----
function mixPetit(w, c, v, frais) {
  const pc = c.obj ? c.ca / c.obj : null, W = largeur() >= 364 ? 142 : 128;
  w.setPadding(14, 14, 12, 14);
  txt(w, "CA " + c.mois.toUpperCase(), 11, true, 0.85); w.addSpacer(1);
  txt(w, eur(c.ca), 24, true); w.addSpacer(5);
  w.addImage(barre(pc || 0, W, 6)).imageSize = new Size(W, 12); w.addSpacer(2);
  txt(w, pc !== null ? Math.round(pc * 100) + " % de l’objectif" : c.nb + " dossiers", 10, false, 0.9);
  w.addSpacer();
  if (v) { txt(w, "★ " + vir(v.moyenne) + " · " + v.nb + " avis", 12, true); txt(w, (v.mois ? "+" + v.mois + " ce mois" : "Aucun ce mois") + (v.arep ? " · " + v.arep + " à rép." : ""), 10, false, 0.85); }
}
function mixMoyen(w, c, v, frais) {
  const pc = c.obj ? c.ca / c.obj : null, W = largeur() - 28; w.setPadding(14, 14, 12, 14);
  const ligne = w.addStack();
  const g1 = ligne.addStack(); g1.layoutVertically();
  txt(g1, "CA " + c.mois.toUpperCase(), 11, true, 0.85); g1.addSpacer(1);
  txt(g1, eur(c.ca), 28, true); g1.addSpacer(5);
  const bw = Math.round(W * 0.5); g1.addImage(barre(pc || 0, bw, 7)).imageSize = new Size(bw, 13); g1.addSpacer(3);
  txt(g1, pc !== null ? Math.round(pc * 100) + " % · obj. " + eur(c.obj) : c.nb + " dossiers", 10, false, 0.9); g1.addSpacer(2);
  txt(g1, c.atterrissage ? "Atterrissage ≈ " + eur(c.atterrissage) : "", 10, true, 0.95);
  ligne.addSpacer();
  const g2 = ligne.addStack(); g2.layoutVertically();
  const info = (l, val) => { txt(g2, l, 10, false, 0.75); txt(g2, val, 14, true); g2.addSpacer(4); };
  if (v) {
    info("Avis clients", v.nb + " · ★ " + vir(v.moyenne));
    info("Ce mois", (v.mois ? "+" + v.mois : "0") + (v.arep ? " · " + v.arep + " à rép." : " · tout répondu"));
    info("1re page Google", v.kw.p1 + " / " + v.kw.n);
  } else info("Visibilité", "indisponible");
  w.addSpacer();
}
function mixGrand(w, c, v, frais, xl) {
  const W = largeur() - 32, pc = c.obj ? c.ca / c.obj : null; w.setPadding(16, 16, 14, 16);
  const h = w.addStack(); h.centerAlignContent();
  if (logo(h, 16)) { h.addSpacer(); txt(h, heure(c, frais), 10, false, 0.7); } else { txt(h, "TABLEAU DE BORD", 12, true, 0.85); h.addSpacer(); txt(h, heure(c, frais), 10, false, 0.7); }
  w.addSpacer(6);
  const t = w.addStack(); t.bottomAlignContent(); txt(t, "CA " + c.mois.toUpperCase(), 12, true, 0.85); t.addSpacer(); if (pc !== null) txt(t, Math.round(pc * 100) + " %", 14, true, 0.9);
  txt(w, eur(c.ca), 32, true); w.addSpacer(4);
  w.addImage(barre(pc || 0, W, 8)).imageSize = new Size(W, 14); w.addSpacer(2);
  const o = w.addStack(); txt(o, c.obj ? "Objectif " + eur(c.obj) : "Pas d’objectif", 10, false, 0.85); o.addSpacer(); txt(o, c.atterrissage ? "Atterrissage ≈ " + eur(c.atterrissage) : "", 10, true, 0.95);
  if (xl) {
    w.addSpacer(8);
    const tw = (W - 16) / 3, ts = w.addStack();
    tuile(ts, "Réalisé", eur(c.fait), tw); ts.addSpacer(8); tuile(ts, "À venir", eur(c.ca - c.fait), tw); ts.addSpacer(8); tuile(ts, "Cette semaine", eur(c.sem.ca), tw);
    w.addSpacer(6); const y1 = w.addStack(); txt(y1, "Réalisé " + c.y, 10, true, 0.85); y1.addSpacer(); txt(y1, eur(c.caY) + (c.objY ? " · " + Math.round(c.caY / c.objY * 100) + " %" : ""), 11, true);
  }
  w.addSpacer(10);
  const sep = w.addStack(); sep.size = new Size(W, 1); sep.backgroundColor = blanc(0.3);
  w.addSpacer(8);
  if (!v) { txt(w, "Visibilité indisponible pour l’instant", 11, false, 0.8); w.addSpacer(); return; }
  ligneAvis(w, v); w.addSpacer(6);
  blocPlateformes(w, v, W); w.addSpacer(8);
  if (xl) { blocDernier(w, v, W, 3); w.addSpacer(8); blocMots(w, v, W); if (v.fiche) { w.addSpacer(8); titre(w, "Fiche Google · " + v.fiche.nom, "vs mois précédent"); w.addSpacer(3); blocFiche(w, v, W); } }
  else { blocDernier(w, v, W, 2); w.addSpacer(6); const k = w.addStack(); k.centerAlignContent(); txt(k, "Mots clés Google : " + v.kw.p1 + "/" + v.kw.n + " en 1re page · " + v.kw.p2 + "/" + v.kw.n + " en pages 2 à 5", 10, true, 0.9); k.addSpacer(); }
  w.addSpacer();
}

// ---- objectif d'avis : 120 par an, répartis selon la saisonnalité du CA (même calcul que l'appli), toutes plateformes ----
const SAISON_DEF = { "01": 0.8792, "02": 0.9487, "03": 1.1141, "04": 1.058, "05": 1.0416, "06": 1.1067, "07": 1.0408, "08": 0.7938, "09": 1.0452, "10": 1.1103, "11": 0.9749, "12": 0.8867 };
function cibles() {
  const co = CONF.saison && Object.keys(CONF.saison).length === 12 ? CONF.saison : SAISON_DEF, an = +CONF.avisAn || 120;
  const w = [...Array(12).keys()].map((i) => +co[p2(i + 1)] || 1), sw = w.reduce((t, x) => t + x, 0), brut = w.map((x) => an * x / sw), v = brut.map(Math.floor);
  brut.map((x, i) => [x - v[i], i]).sort((a, b) => b[0] - a[0]).slice(0, an - v.reduce((t, x) => t + x, 0)).forEach(([, i]) => v[i]++);
  return { v, an };
}
function calcObj(s) {
  const n = new Date(), y = n.getFullYear(), mo = n.getMonth() + 1, cle = y + "-" + p2(mo), c = cibles();
  const src = [["Google", s.avis], ["Avis Vérif.", s.avisAV], ["Trustpilot", s.avisTP]].filter((p) => p[1] && p[1].l);
  const nb = (pre) => src.map(([nom, d]) => [nom, d.l.filter((x) => String(x[0]).startsWith(pre)).length]), som = (l) => l.reduce((t, z) => t + z[1], 0);
  const par = nb(cle), fait = som(par), obj = c.v[mo - 1], nbJ = new Date(y, mo, 0).getDate(), jour = n.getDate();
  const pm = []; for (let i = 11; i >= 0; i--) { const d = new Date(y, mo - 1 - i, 1), k = d.getFullYear() + "-" + p2(d.getMonth() + 1); pm.push({ k, m: d.getMonth(), v: som(nb(k)), obj: c.v[d.getMonth()] }); }
  return { mois: MOIS[mo - 1], fait, obj, par, jour, nbJ, att: Math.floor(obj * jour / nbJ), an: y, faitAn: som(nb(y + "-")), cible: c.an, pm, prec: pm[10] };
}
const etatObj = (o, long) => o.fait >= o.obj ? "🎉 Objectif atteint" + (o.fait > o.obj ? " (+" + (o.fait - o.obj) + ")" : "") : "Encore " + (o.obj - o.fait) + (long ? " avis d’ici le " + o.nbJ : "") + " · " + (o.fait >= o.att ? "dans le rythme" : "en retard");
function jauge(o, W, H) { // demi-cercle : piste translucide, progression blanche, repère (rond foncé) du rythme attendu aujourd'hui
  const dc = new DrawContext(); dc.size = new Size(W, H); dc.opaque = false; dc.respectScreenScale = true;
  const t = Math.max(8, Math.round(W * 0.09)), R = Math.min(W / 2 - t / 2 - 1, H - t - 2), cx = W / 2, cy = t / 2 + 1 + R, N = Math.ceil(Math.PI * R / 1.2);
  const pt = (f) => { const a = Math.PI * (1 - f); return [cx + R * Math.cos(a), cy - R * Math.sin(a)]; };
  const rond = (f, r, col) => { const [x, y] = pt(f); rr(dc, x - r, y - r, 2 * r, 2 * r, r, col); };
  const p = Math.min(1, o.fait / o.obj);
  const piste = new Color("#EB9055"); for (let i = 0; i <= N; i++) rond(i / N, t / 2, piste); // couleur pleine : des points translucides se superposeraient
  if (o.fait) for (let i = 0; i <= N && i / N <= p + 1e-9; i++) rond(i / N, t / 2, BLANC);
  if (o.fait < o.obj) { rond(Math.min(1, o.jour / o.nbJ), t * 0.36, FONCE); rond(Math.min(1, o.jour / o.nbJ), t * 0.17, BLANC); }
  const fs = Math.round(R * 0.44); dc.setFont(Font.boldSystemFont(fs)); dc.setTextColor(BLANC); dc.setTextAlignedCenter();
  dc.drawTextInRect(o.fait + " / " + o.obj, new Rect(t, cy - fs * 1.15, W - 2 * t, fs * 1.25));
  return dc.getImage();
}
function histoObj(pm, W, H) { // avis reçus par mois (12 mois) et objectif de chaque mois (trait foncé)
  const dc = new DrawContext(); dc.size = new Size(W, H); dc.opaque = false; dc.respectScreenScale = true;
  const lab = 12, ch = H - lab - 12, cw = W / pm.length, bw = Math.min(cw * 0.6, 16), max = Math.max(1, ...pm.map((x) => Math.max(x.v, x.obj)));
  dc.setFont(Font.semiboldSystemFont(9)); dc.setTextAlignedCenter();
  pm.forEach((x, i) => {
    const bx = i * cw + (cw - bw) / 2, bas = 12 + ch, h = x.v ? Math.max(3, ch * x.v / max) : 0, der = i === pm.length - 1;
    rr(dc, bx, 12, bw, ch, 3, blanc(0.1)); if (h) rr(dc, bx, bas - h, bw, h, 3, x.v >= x.obj ? BLANC : blanc(der ? 0.85 : 0.55));
    rr(dc, bx - 2, bas - ch * x.obj / max - 1, bw + 4, 2.5, 1, FONCE);
    if (x.v) { dc.setTextColor(blanc(0.9)); dc.drawTextInRect(String(x.v), new Rect(i * cw, Math.min(bas - h, bas - ch * x.obj / max) - 12, cw, 11)); }
    dc.setTextColor(der ? BLANC : blanc(0.65)); dc.drawTextInRect("JFMAMJJASOND"[x.m], new Rect(i * cw, H - lab, cw, lab));
  });
  return dc.getImage();
}
const capi = (t) => t.charAt(0).toUpperCase() + t.slice(1);
function centre(w, img, sz) { const l = w.addStack(); l.addSpacer(); l.addImage(img).imageSize = sz; l.addSpacer(); }
function objPetit(w, o, frais) {
  w.setPadding(12, 12, 10, 12);
  const h = w.addStack(); txt(h, "AVIS · " + o.mois.toUpperCase(), 10, true, 0.85); h.addSpacer();
  w.addSpacer(4); centre(w, jauge(o, 132, 74), new Size(132, 74)); w.addSpacer(4);
  const l = w.addStack(); l.addSpacer(); txt(l, etatObj(o), 11, true); l.addSpacer();
  const l2 = w.addStack(); l2.addSpacer(); txt(l2, o.an + " : " + o.faitAn + " / " + o.cible, 10, false, 0.8); l2.addSpacer();
  if (!frais) { const l3 = w.addStack(); l3.addSpacer(); txt(l3, "Hors connexion", 9, false, 0.7); l3.addSpacer(); }
  w.addSpacer();
}
function objMoyen(w, o, frais) {
  const W = largeur() - 28; w.setPadding(14, 14, 12, 14);
  const ligne = w.addStack(); ligne.centerAlignContent();
  const g1 = ligne.addStack(); g1.layoutVertically(); g1.size = new Size(140, 0);
  g1.addImage(jauge(o, 140, 80)).imageSize = new Size(140, 80); g1.addSpacer(2);
  const m = g1.addStack(); m.addSpacer(); txt(m, "avis en " + o.mois, 10, false, 0.85); m.addSpacer();
  ligne.addSpacer(14);
  const g2 = ligne.addStack(); g2.layoutVertically();
  txt(g2, "OBJECTIF D’AVIS", 11, true, 0.85); g2.addSpacer(2);
  txt(g2, etatObj(o), 13, true); g2.addSpacer(5);
  o.par.forEach(([nom, n]) => { const l = g2.addStack(); txt(l, nom, 10, false, 0.8); l.addSpacer(); txt(l, String(n), 10, true); });
  g2.addSpacer(4);
  txt(g2, o.an + " : " + o.faitAn + " / " + o.cible + " avis" + (frais ? "" : " · hors connexion"), 10, true, 0.9);
  w.addSpacer();
}
function objGrand(w, o, frais, xl) {
  const W = largeur() - 32; w.setPadding(16, 16, 14, 16);
  const h = w.addStack(); h.centerAlignContent();
  if (!logo(h, 17)) txt(h, "OBJECTIF D’AVIS", 12, true, 0.85); h.addSpacer(); txt(h, frais ? capi(o.mois) + " " + o.an : "Hors connexion", 10, false, 0.75);
  w.addSpacer(xl ? 12 : 6);
  const gw = xl ? 250 : 190, gh = Math.round(gw * 0.56); centre(w, jauge(o, gw, gh), new Size(gw, gh));
  w.addSpacer(2);
  const l = w.addStack(); l.addSpacer(); txt(l, etatObj(o, true), 13, true); l.addSpacer();
  w.addSpacer(8);
  const n = o.par.length, tw = (W - 8 * (n - 1)) / n, ts = w.addStack();
  o.par.forEach(([nom, v], i) => { if (i) ts.addSpacer(8); tuileV(ts, nom, String(v), tw, "en " + o.mois, true); });
  w.addSpacer(8);
  titre(w, "Avis reçus par mois", "trait foncé : objectif"); w.addSpacer(2);
  const hh = xl ? 150 : 62; w.addImage(histoObj(o.pm, W, hh)).imageSize = new Size(W, hh);
  w.addSpacer(6);
  titre(w, "Année " + o.an, o.faitAn + " / " + o.cible + " avis"); w.addSpacer(3);
  w.addImage(barre(o.faitAn / o.cible, W, 8, 0)).imageSize = new Size(W, 14);
  if (xl && o.prec) { w.addSpacer(8); const q = w.addStack(); txt(q, capi(MOIS[o.prec.m]) + " : " + o.prec.v + " avis pour un objectif de " + o.prec.obj + (o.prec.v >= o.prec.obj ? " ✓" : ""), 11, true, 0.9); q.addSpacer(); }
  w.addSpacer();
}
async function mainObj(fam, xl) {
  const rv = await lireVis(), w = new ListWidget(); w.url = CONF.appli; w.refreshAfterDate = new Date(Date.now() + 60 * 60 * 1000);
  const o = rv ? calcObj(rv.s) : null;
  if (fam.startsWith("accessory")) {
    if (!o) { w.addText("Avis indisponibles"); return w; }
    if (fam === "accessoryInline") { w.addText("★ Avis " + o.mois.slice(0, 4) + ". " + o.fait + "/" + o.obj); return w; }
    const a = w.addText("Avis " + o.mois); a.font = Font.semiboldSystemFont(12);
    const b = w.addText(o.fait + " / " + o.obj); b.font = Font.boldSystemFont(20); b.minimumScaleFactor = 0.6;
    if (fam !== "accessoryCircular") { const d = w.addText(etatObj(o)); d.font = Font.systemFont(11); d.minimumScaleFactor = 0.7; }
    return w;
  }
  const g = new LinearGradient(); g.colors = [ORANGE, ORANGE2]; g.locations = [0, 1]; w.backgroundGradient = g;
  if (!o) { w.setPadding(14, 14, 14, 14); txt(w, "Objectif d’avis", 13, true); w.addSpacer(6); txt(w, "Script injoignable", 12, false, 0.8); return w; }
  if (fam === "small") objPetit(w, o, rv.frais); else if (fam === "medium") objMoyen(w, o, rv.frais); else objGrand(w, o, rv.frais, xl);
  return w;
}

// ---- fiche Google (fiche d'établissement) : dernier mois terminé, comparé au précédent, et mois en cours ----
function calcFiche(s) {
  const g = s && s.gbp; if (!g || !g.mois || !Object.keys(g.mois).length) return null;
  const n = new Date(), cur = n.getFullYear() + "-" + p2(n.getMonth() + 1), ks = Object.keys(g.mois).sort(), fini = ks.filter((k) => k < cur);
  const k = fini[fini.length - 1] || ks[ks.length - 1], m = g.mois[k], p = fini.length > 1 ? g.mois[fini[fini.length - 2]] : null;
  const tmM = ((g.termesMois && g.termesMois[k]) || []).filter((x) => x[1] > 0), tm6 = ((g.termes && g.termes.l) || []).filter((x) => x[1] > 0);
  const tm = tmM.length >= 3 ? tmM : tm6.length ? tm6 : tmM, tmLib = tm === tmM ? "en " + MOIS[+k.slice(5, 7) - 1] : "sur 6 mois";
  const pl = (g.platMois && g.platMois[k]) || null;
  return { k, nom: MOIS[+k.slice(5, 7) - 1], an: k.slice(0, 4), m, p, enc: k < cur ? g.mois[cur] || null : null, nomEnc: MOIS[n.getMonth()],
    pm: ks.slice(-12).map((x) => Object.assign({ k: x, mo: +x.slice(5, 7) - 1 }, g.mois[x])), termes: tm.slice().sort((a, b) => b[1] - a[1]), tmLib, pl, lu: g.lu };
}
const nbf = (v) => v == null ? "—" : String(v);
function histoFiche(pm, W, H) { // interactions par mois : itinéraires (blanc), appels, clics site (plus clairs), total au-dessus
  const dc = new DrawContext(); dc.size = new Size(W, H); dc.opaque = false; dc.respectScreenScale = true;
  const lab = 12, ch = H - lab - 12, cw = W / pm.length, bw = Math.min(cw * 0.6, 16), max = Math.max(1, ...pm.map((x) => (x.it || 0) + (x.a || 0) + (x.s || 0)));
  dc.setFont(Font.semiboldSystemFont(9)); dc.setTextAlignedCenter();
  pm.forEach((x, i) => {
    const bx = i * cw + (cw - bw) / 2, bas = 12 + ch, der = i === pm.length - 1; let yb = bas;
    rr(dc, bx, 12, bw, ch, 3, blanc(0.1));
    [["it", BLANC], ["a", blanc(0.72)], ["s", blanc(0.45)]].forEach(([c, col]) => { const v = x[c] || 0; if (!v) return; const h = Math.max(2, ch * v / max); rr(dc, bx, yb - h, bw, h, 2, col); yb -= h; });
    const t = (x.it || 0) + (x.a || 0) + (x.s || 0); if (t) { dc.setTextColor(blanc(0.9)); dc.drawTextInRect(String(t), new Rect(i * cw, yb - 12, cw, 11)); }
    dc.setTextColor(der ? BLANC : blanc(0.65)); dc.drawTextInRect("JFMAMJJASOND"[x.mo], new Rect(i * cw, H - lab, cw, lab));
  });
  return dc.getImage();
}
function fichePetit(w, f, frais) {
  w.setPadding(13, 14, 11, 14);
  txt(w, "FICHE GOOGLE · " + f.nom.toUpperCase(), 10, true, 0.85); w.addSpacer(2);
  txt(w, nbf(f.m.i), 30, true);
  txt(w, "interactions" + evo(f.m.i, f.p && f.p.i), 11, true, 0.95);
  w.addSpacer(5);
  const l = (t, v, pv) => { const r = w.addStack(); txt(r, t, 10, false, 0.85); r.addSpacer(); txt(r, nbf(v) + evo(v, pv), 10, true); };
  l("Site web", f.m.s, f.p && f.p.s); l("Appels", f.m.a, f.p && f.p.a); l("Itinéraires", f.m.it, f.p && f.p.it);
  w.addSpacer();
  if (f.enc) txt(w, capi(f.nomEnc) + " en cours : " + nbf(f.enc.i), 9, false, 0.8); else if (!frais) txt(w, "Hors connexion", 9, false, 0.7);
}
function ficheMoyen(w, f, frais) {
  const W = largeur() - 28; w.setPadding(14, 14, 12, 14);
  const ligne = w.addStack();
  const g1 = ligne.addStack(); g1.layoutVertically(); g1.size = new Size(Math.round(W * 0.44), 0);
  txt(g1, "FICHE GOOGLE", 11, true, 0.85); txt(g1, capi(f.nom) + " " + f.an, 10, false, 0.8); g1.addSpacer(3);
  txt(g1, nbf(f.m.i), 30, true); txt(g1, "interactions" + evo(f.m.i, f.p && f.p.i), 10, true, 0.95);
  g1.addSpacer(4);
  txt(g1, nbf(f.m.v) + " impressions" + evo(f.m.v, f.p && f.p.v), 10, false, 0.9);
  if (f.enc) txt(g1, capi(f.nomEnc) + " en cours : " + nbf(f.enc.i), 9, false, 0.75);
  ligne.addSpacer(12);
  const g2 = ligne.addStack(); g2.layoutVertically();
  const info = (l, v, pv) => { const r = g2.addStack(); r.centerAlignContent(); txt(r, l, 11, false, 0.85); r.addSpacer(6); const c = r.addStack(); c.size = new Size(32, 0); c.addSpacer(); txt(c, nbf(v), 14, true); const e = r.addStack(); e.size = new Size(50, 0); e.addSpacer(); txt(e, evo(v, pv).trim() || " ", 10, true, 0.85); g2.addSpacer(5); };
  g2.addSpacer(2);
  info("Recherches", f.m.r, f.p && f.p.r); info("Site web", f.m.s, f.p && f.p.s); info("Appels", f.m.a, f.p && f.p.a); info("Itinéraires", f.m.it, f.p && f.p.it);
  w.addSpacer();
}
function ficheGrand(w, f, frais, xl) {
  const W = largeur() - 32; w.setPadding(16, 16, 14, 16);
  const h = w.addStack(); h.centerAlignContent();
  if (!logo(h, 17)) txt(h, "FICHE GOOGLE", 12, true, 0.85); h.addSpacer(); txt(h, frais ? capi(f.nom) + " " + f.an + " · vs mois précédent" : "Hors connexion", 10, false, 0.75);
  w.addSpacer(8);
  const tw = (W - 16) / 3, p = f.p || {};
  const r1 = w.addStack(); tuileV(r1, "Impressions", nbf(f.m.v), tw, evo(f.m.v, p.v).trim() || " "); r1.addSpacer(8); tuileV(r1, "Interactions", nbf(f.m.i), tw, evo(f.m.i, p.i).trim() || " "); r1.addSpacer(8); tuileV(r1, "Recherches", nbf(f.m.r), tw, evo(f.m.r, p.r).trim() || " ");
  w.addSpacer(8);
  const r2 = w.addStack(); tuileV(r2, "Site web", nbf(f.m.s), tw, evo(f.m.s, p.s).trim() || " "); r2.addSpacer(8); tuileV(r2, "Appels", nbf(f.m.a), tw, evo(f.m.a, p.a).trim() || " "); r2.addSpacer(8); tuileV(r2, "Itinéraires", nbf(f.m.it), tw, evo(f.m.it, p.it).trim() || " ");
  w.addSpacer(8);
  titre(w, "Interactions par mois", "itinéraires · appels · site"); w.addSpacer(2);
  const hh = xl ? 120 : 66; w.addImage(histoFiche(f.pm, W, hh)).imageSize = new Size(W, hh);
  if (xl && f.pl) {
    const P = [["rm", "Rech. mobile"], ["rd", "Rech. ordi."], ["mm", "Maps mobile"], ["md", "Maps ordi."]], tot = P.reduce((a, [c]) => a + (f.pl[c] || 0), 0);
    if (tot) { w.addSpacer(8); titre(w, "D’où viennent les vues", "en " + f.nom); w.addSpacer(3); const tw2 = (W - 24) / 4, ts = w.addStack();
      P.forEach(([c, l], i) => { if (i) ts.addSpacer(8); tuileV(ts, l, Math.round((f.pl[c] || 0) / tot * 100) + " %", tw2, (f.pl[c] || 0) + " vues", true); }); }
  }
  const nT = xl ? 5 : 3, T = f.termes.slice(0, nT);
  if (T.length) {
    w.addSpacer(6); titre(w, "Recherches qui mènent à ta fiche", f.tmLib); w.addSpacer(2);
    T.forEach(([t, v]) => { const r = w.addStack(); txt(r, t, 11, false, 0.95); r.addSpacer(); txt(r, String(v), 11, true); });
  }
  if (f.enc) { w.addSpacer(6); const q = w.addStack(); txt(q, capi(f.nomEnc) + " en cours : " + nbf(f.enc.i) + " interactions · " + nbf(f.enc.v) + " impressions", 10, false, 0.8); q.addSpacer(); }
  w.addSpacer();
}
async function mainFiche(fam, xl) {
  const rv = await lireVis(), w = new ListWidget(); w.url = CONF.appli; w.refreshAfterDate = new Date(Date.now() + 3 * 60 * 60 * 1000);
  const f = rv ? calcFiche(rv.s) : null;
  if (fam.startsWith("accessory")) {
    if (!f) { w.addText("Fiche Google indisponible"); return w; }
    if (fam === "accessoryInline") { w.addText("Fiche " + f.nom.slice(0, 4) + ". " + nbf(f.m.i) + " interactions" + evo(f.m.i, f.p && f.p.i)); return w; }
    const a = w.addText("Fiche · " + f.nom); a.font = Font.semiboldSystemFont(12);
    const b = w.addText(nbf(f.m.i)); b.font = Font.boldSystemFont(20); b.minimumScaleFactor = 0.6;
    if (fam !== "accessoryCircular") { const d = w.addText("interactions" + evo(f.m.i, f.p && f.p.i)); d.font = Font.systemFont(11); d.minimumScaleFactor = 0.7; }
    return w;
  }
  const g = new LinearGradient(); g.colors = [ORANGE, ORANGE2]; g.locations = [0, 1]; w.backgroundGradient = g;
  if (!f) { w.setPadding(14, 14, 14, 14); txt(w, "Fiche Google", 13, true); w.addSpacer(6); txt(w, rv ? "Pas encore de chiffres importés" : "Script injoignable", 12, false, 0.8); return w; }
  if (fam === "small") fichePetit(w, f, rv.frais); else if (fam === "medium") ficheMoyen(w, f, rv.frais); else ficheGrand(w, f, rv.frais, xl);
  return w;
}

// ---- Apporteurs d'affaires (DiagPilot, importés depuis l'appli) : 12 derniers mois, montants TTC ----
const TVA = 1.2, CLUBS = [["BNI", "BNI"], ["BIG", "BIG"], ["PROS", "Pros de l’Immo"], ["", "Hors club"]];
function calcAppo(s) {
  const P = s && s.prescr; if (!P || !P.mois || !P.l || !P.l.length) return null;
  const n = P.mois.length, now = new Date(), cur = now.getFullYear() + "-" + p2(now.getMonth() + 1), fin = P.mois[n - 1] === cur ? n - 1 : n;
  let d = 0; P.l.forEach((x) => x[1].forEach((v, i) => { if (v > 0 && i > d) d = i; }));
  const deb = Math.max(0, d - 11), som = (a, i0, i1) => a.slice(i0, i1).reduce((t, v) => t + (+v || 0), 0), clubs = P.clubs || {};
  const l = P.l.map(([nom, vol, val]) => {
    let der = -1; vol.forEach((v, i) => { if (v > 0) der = i; });
    const vol12 = som(vol, Math.max(0, fin - 12), fin), actifs = vol.slice(Math.max(0, fin - 12), fin).filter((v) => v > 0).length;
    return { nom, court: String(nom).replace(/\s*\(.*$/, "").trim() || nom, nb: som(vol, deb, d + 1), ca: som(val, deb, d + 1) * TVA, der, endormi: vol12 >= 3 && actifs >= 2 && der < fin - 2, club: clubs[nom] || "" };
  });
  const act = l.filter((x) => x.nb || x.ca).sort((a, b) => b.ca - a.ca), endo = l.filter((x) => x.endormi).sort((a, b) => b.der - a.der);
  const C = CLUBS.map(([k, nom]) => { const g = act.filter((x) => x.club === k); return { k, nom, l: g, ca: g.reduce((t, x) => t + x.ca, 0), cmd: g.reduce((t, x) => t + x.nb, 0), nb: g.length, endo: endo.filter((x) => x.club === k).length }; });
  const moisD = P.mois[d], mD = l.reduce((t, x) => t + (+P.l.find((y) => y[0] === x.nom)[2][d] || 0), 0) * TVA;
  return { act, endo, clubs: C, rangesClubs: Object.keys(clubs).length > 0, tot: act.reduce((t, x) => t + x.ca, 0), nb: act.reduce((t, x) => t + x.nb, 0),
    deb: P.mois[deb], fin: moisD, moisD: MOIS[+moisD.slice(5, 7) - 1], mD, nbD: P.l.reduce((t, x) => t + (+x[1][d] || 0), 0), lu: P.lu, mois: P.mois.slice(deb, d + 1).map((k, i) => ({ k, v: P.l.reduce((t, x) => t + (+x[2][deb + i] || 0), 0) * TVA })) };
}
const MC = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const nomMois = (k) => k ? MC[+k.slice(5, 7) - 1] + " " + k.slice(2, 4) : "—";
const eurK = (v) => v >= 10000 ? String(Math.round(v / 100) / 10).replace(".", ",") + " k€" : eur(v);
function barresAppo(a, W, H) { // CA des apporteurs par mois (12 mois)
  const dc = new DrawContext(); dc.size = new Size(W, H); dc.opaque = false; dc.respectScreenScale = true;
  const lab = 12, ch = H - lab - 4, cw = W / a.mois.length, bw = Math.min(cw * 0.6, 16), max = Math.max(1, ...a.mois.map((x) => x.v));
  dc.setFont(Font.semiboldSystemFont(9)); dc.setTextAlignedCenter();
  a.mois.forEach((x, i) => { const bx = i * cw + (cw - bw) / 2, h = x.v ? Math.max(2, ch * x.v / max) : 0, der = i === a.mois.length - 1;
    rr(dc, bx, 4, bw, ch, 3, blanc(0.1)); if (h) rr(dc, bx, 4 + ch - h, bw, h, 3, der ? BLANC : blanc(0.75));
    dc.setTextColor(der ? BLANC : blanc(0.65)); dc.drawTextInRect("JFMAMJJASOND"[+x.k.slice(5, 7) - 1], new Rect(i * cw, H - lab, cw, lab)); });
  return dc.getImage();
}
function ligneApp(w, x, i, max, W, taille) { // rang, nom, barre, montant
  const r = w.addStack(); r.centerAlignContent(); txt(r, String(i + 1), taille - 1, true, 0.7); r.addSpacer(6);
  const c = r.addStack(); c.layoutVertically(); c.size = new Size(W - 90, 0); txt(c, x.court, taille, true);
  if (max) { c.addSpacer(2); c.addImage((() => { const dc = new DrawContext(); dc.size = new Size(W - 90, 4); dc.opaque = false; dc.respectScreenScale = true; rr(dc, 0, 0, W - 90, 4, 2, blanc(0.18)); rr(dc, 0, 0, Math.max(4, (W - 90) * x.ca / max), 4, 2, BLANC); return dc.getImage(); })()).imageSize = new Size(W - 90, 4); }
  r.addSpacer(); txt(r, eur(x.ca), taille, true);
}
// mise en avant des clubs (BNI, BIG, Les Pros de l'Immo) ; « Hors club » regroupe le reste
const CLUBS3 = (a) => a.clubs.filter((c) => c.k);
function barreClub(c, max, W) { const dc = new DrawContext(); dc.size = new Size(W, 5); dc.opaque = false; dc.respectScreenScale = true; rr(dc, 0, 0, W, 5, 2.5, blanc(0.18)); if (c.ca) rr(dc, 0, 0, Math.max(5, W * c.ca / max), 5, 2.5, BLANC); return dc.getImage(); }
function appoPetit(w, a, frais) {
  w.setPadding(13, 14, 11, 14);
  txt(w, "CLUBS · 12 MOIS · TTC", 10, true, 0.85); w.addSpacer(6);
  if (!a.rangesClubs) { txt(w, eur(a.tot), 22, true); txt(w, "apporteurs", 10, true, 0.9); w.addSpacer(); txt(w, "Range tes apporteurs par club dans l’appli", 9, false, 0.85).lineLimit = 3; return; }
  CLUBS3(a).forEach((c) => { const r = w.addStack(); r.centerAlignContent(); txt(r, c.k === "PROS" ? "Pros Immo" : c.nom, 12, true, 0.9); r.addSpacer(); txt(r, eurK(c.ca), 13, true); w.addSpacer(5); });
  w.addSpacer();
  const h = a.clubs.find((c) => !c.k); txt(w, "Hors club : " + eurK(h ? h.ca : 0), 9, false, 0.8);
}
function appoMoyen(w, a, frais) {
  const W = largeur() - 28; w.setPadding(13, 14, 11, 14);
  const t = w.addStack(); t.centerAlignContent(); txt(t, "CLUBS D’APPORTEURS", 11, true, 0.85); t.addSpacer(); txt(t, frais ? "12 mois · TTC" : "Hors connexion", 10, false, 0.75);
  w.addSpacer(8);
  if (!a.rangesClubs) { txt(w, eur(a.tot) + " · " + a.nb + " commandes", 18, true); w.addSpacer(4); txt(w, "Range tes apporteurs par club dans l’appli (Réglages › Clubs d’apporteurs).", 10, false, 0.85).lineLimit = 2; w.addSpacer(); return; }
  const C = CLUBS3(a), tw = (W - 16) / 3, r = w.addStack();
  C.forEach((c, i) => { if (i) r.addSpacer(8); const top = c.l[0]; tuileV(r, c.k === "PROS" ? "Pros de l’Immo" : c.nom, eurK(c.ca), tw, c.nb ? c.cmd + " cmd · " + (top ? top.court.split(" ")[0] : "") : "aucun", false); });
  w.addSpacer(6);
  const h = a.clubs.find((c) => !c.k), tc = C.reduce((t, c) => t + c.ca, 0), q = w.addStack();
  txt(q, "Clubs : " + (a.tot ? Math.round(tc / a.tot * 100) : 0) + " % de tes apporteurs · hors club " + eurK(h ? h.ca : 0), 10, false, 0.85);
  w.addSpacer();
}
function appoGrand(w, a, frais, xl) {
  const W = largeur() - 32; w.setPadding(16, 16, 14, 16);
  const h = w.addStack(); h.centerAlignContent();
  if (!logo(h, 17)) txt(h, "CLUBS D’APPORTEURS", 12, true, 0.85); h.addSpacer(); txt(h, frais ? "12 mois · " + nomMois(a.deb) + " – " + nomMois(a.fin) : "Hors connexion", 10, false, 0.75);
  w.addSpacer(8);
  if (!a.rangesClubs) { txt(w, eur(a.tot) + " · " + a.nb + " commandes", 20, true); w.addSpacer(6); txt(w, "Range tes apporteurs par club dans l’appli (Réglages › Clubs d’apporteurs) pour voir ici le CA de BNI, BIG et Les Pros de l’Immo.", 11, false, 0.9).lineLimit = 4; w.addSpacer(); return; }
  const C = CLUBS3(a), max = Math.max(1, ...C.map((c) => c.ca)), tc = C.reduce((t, c) => t + c.ca, 0), N = xl ? 4 : 2;
  C.forEach((c, i) => {
    if (i) w.addSpacer(7);
    const b = w.addStack(); b.layoutVertically(); b.backgroundColor = blanc(0.14); b.cornerRadius = 12; b.setPadding(8, 10, 8, 10); b.size = new Size(W, 0);
    const l1 = b.addStack(); l1.centerAlignContent(); txt(l1, c.k === "PROS" ? "Les Pros de l’Immo" : c.nom, 13, true); l1.addSpacer(); txt(l1, eur(c.ca), 15, true);
    b.addSpacer(3); b.addImage(barreClub(c, max, W - 20)).imageSize = new Size(W - 20, 5); b.addSpacer(3);
    const l2 = b.addStack(); txt(l2, c.nb ? c.cmd + " commande" + (c.cmd > 1 ? "s" : "") + " · " + c.nb + " apporteur" + (c.nb > 1 ? "s" : "") + (c.endo ? " · 😴 " + c.endo : "") : "Aucune commande sur 12 mois", 10, false, 0.85); l2.addSpacer();
    if (c.l.length) { const l3 = b.addStack(); txt(l3, c.l.slice(0, N).map((x) => x.court + " " + eurK(x.ca)).join(" · "), 10, true, 0.95); l3.addSpacer(); }
  });
  w.addSpacer(8);
  const hc = a.clubs.find((c) => !c.k), q = w.addStack();
  txt(q, "Clubs : " + eurK(tc) + " (" + (a.tot ? Math.round(tc / a.tot * 100) : 0) + " %) · hors club : " + eurK(hc ? hc.ca : 0), 10, true, 0.9); q.addSpacer();
  if (xl) { w.addSpacer(8); titre(w, "Tous apporteurs par mois", "CA TTC"); w.addSpacer(2); w.addImage(barresAppo(a, W, 80)).imageSize = new Size(W, 80); }
  w.addSpacer();
}
async function mainAppo(fam, xl) {
  const rv = await lireVis(), w = new ListWidget(); w.url = CONF.appli; w.refreshAfterDate = new Date(Date.now() + 3 * 60 * 60 * 1000);
  const a = rv ? calcAppo(rv.s) : null;
  if (fam.startsWith("accessory")) {
    if (!a) { w.addText("Apporteurs indisponibles"); return w; }
    if (fam === "accessoryInline") { w.addText(a.rangesClubs ? CLUBS3(a).map((c) => (c.k === "PROS" ? "Pros" : c.nom) + " " + eurK(c.ca)).join(" · ") : "Apporteurs 12 m : " + eur(a.tot)); return w; }
    const t = w.addText(a.rangesClubs ? "Clubs · 12 m" : "Apporteurs"); t.font = Font.semiboldSystemFont(12);
    const b = w.addText(a.rangesClubs ? eurK(CLUBS3(a).reduce((s2, c) => s2 + c.ca, 0)) : eur(a.tot)); b.font = Font.boldSystemFont(18); b.minimumScaleFactor = 0.6;
    if (fam !== "accessoryCircular") { const d = w.addText(a.rangesClubs ? CLUBS3(a).map((c) => (c.k === "PROS" ? "Pros" : c.nom) + " " + eurK(c.ca)).join(" · ") : "12 mois · TTC"); d.font = Font.systemFont(11); d.minimumScaleFactor = 0.7; }
    return w;
  }
  const g = new LinearGradient(); g.colors = [ORANGE, ORANGE2]; g.locations = [0, 1]; w.backgroundGradient = g;
  if (!a) { w.setPadding(14, 14, 14, 14); txt(w, "Apporteurs", 13, true); w.addSpacer(6); txt(w, rv ? "Importe d’abord tes apporteurs depuis DiagPilot" : "Script injoignable", 12, false, 0.8); return w; }
  if (fam === "small") appoPetit(w, a, rv.frais); else if (fam === "medium") appoMoyen(w, a, rv.frais); else appoGrand(w, a, rv.frais, xl);
  return w;
}

// ---- Devis en cours (DiagPilot, relevés chaque matin) ----
const JMS = 864e5, jDepuis = (iso) => iso ? (Date.now() - new Date(String(iso).length <= 10 ? iso + "T12:00:00" : iso).getTime()) / JMS : 999;
function teinte(j) { // même dégradé que l'appli : vert → orange (7 à 10 jours) → rouge (21 jours et plus)
  const P = [[0, [46, 158, 79]], [4, [139, 181, 49]], [7, [242, 140, 0]], [10, [242, 140, 0]], [21, [211, 47, 47]]];
  j = Math.max(0, Math.min(21, j)); let k = 0; while (k < P.length - 2 && j > P[k + 1][0]) k++;
  const [a, ca] = P[k], [b, cb] = P[k + 1], t = b > a ? (j - a) / (b - a) : 0, c = ca.map((v, i) => Math.round(v + (cb[i] - v) * t));
  return new Color("#" + c.map((v) => p2(v.toString(16))).join(""));
}
const duree = (j) => j < 2 ? Math.max(1, Math.round(j * 24)) + " h" : Math.round(j) + " j";
function calcDevis(s) {
  const V = s && s.prescr && s.prescr.devis; if (!V || !V.l) return null;
  const now = new Date(), mois = now.getFullYear() + "-" + p2(now.getMonth() + 1), cat = (x) => x[7] === "web" ? "web" : x[7] === "ec" ? "ec" : "rel";
  const act = V.l.filter((x) => jDepuis(x[2]) <= 30), rel = act.filter((x) => cat(x) === "rel").map((x) => { const v = x[8] && x[8].v; return { nom: String(x[5] || "n° " + x[0]).replace(/\s+/g, " ").trim(), px: +x[4] || 0, j: v ? jDepuis(v) : jDepuis(x[2]), vu: !!v }; });
  rel.sort((a, b) => b.j - a.j);
  const web = V.l.filter((x) => cat(x) === "web" && String(x[2]).startsWith(mois)), q15 = V.l.filter((x) => cat(x) !== "web" && jDepuis(x[2]) < 15);
  return { rel, nRel: rel.length, caRel: rel.reduce((t, x) => t + x.px, 0), alerte: rel.filter((x) => x.vu && x.j >= 2).length, nWeb: web.length, caWeb: web.reduce((t, x) => t + (+x[4] || 0), 0),
    ca15: q15.reduce((t, x) => t + (+x[4] || 0), 0), n15: q15.length, ec: act.filter((x) => cat(x) === "ec").length, lu: V.lu, mois: MOIS[now.getMonth()] };
}
function pastille(st, x, taille) { const p = st.addStack(); p.backgroundColor = teinte(x.j); p.cornerRadius = 6; p.setPadding(2, 6, 2, 6); txt(p, (x.vu ? "👁 " : "✉ ") + duree(x.j), taille || 9, true); }
function ligneDevis(w, x, W, taille) {
  const r = w.addStack(); r.centerAlignContent(); r.size = new Size(W, 0);
  const n = r.addStack(); n.size = new Size(W - 120, 0); txt(n, x.nom, taille || 11, true, 0.95); n.addSpacer();
  r.addSpacer(); const pr = r.addStack(); pr.size = new Size(54, 0); pr.addSpacer(); txt(pr, eur(x.px), taille || 11, true); r.addSpacer(6);
  const pc = r.addStack(); pc.size = new Size(58, 0); pc.addSpacer(); pastille(pc, x);
}
function devisPetit(w, d, frais) {
  w.setPadding(13, 14, 11, 14);
  txt(w, "DEVIS EN COURS", 10, true, 0.85); w.addSpacer(2);
  txt(w, String(d.nRel), 30, true); txt(w, "à relancer · " + eur(d.caRel), 11, true, 0.95);
  w.addSpacer(5);
  const l = (t, v) => { const r = w.addStack(); txt(r, t, 10, false, 0.85); r.addSpacer(); txt(r, v, 10, true); };
  l("Vus > 48 h", String(d.alerte)); l("Web · " + d.mois.slice(0, 4) + ".", String(d.nWeb));
  w.addSpacer(); if (!frais) txt(w, "Hors connexion", 9, false, 0.7);
}
function devisMoyen(w, d, frais) {
  const W = largeur() - 28; w.setPadding(14, 14, 12, 14);
  const ligne = w.addStack();
  const g1 = ligne.addStack(); g1.layoutVertically(); g1.size = new Size(Math.round(W * 0.36), 0);
  txt(g1, "DEVIS", 11, true, 0.85); txt(g1, "30 derniers jours", 9, false, 0.75); g1.addSpacer(3);
  txt(g1, String(d.nRel), 30, true); txt(g1, "à relancer", 10, true, 0.95); txt(g1, eur(d.caRel), 10, false, 0.9);
  g1.addSpacer(3); txt(g1, "Web " + d.mois + " : " + d.nWeb, 9, false, 0.8);
  ligne.addSpacer(10);
  const g2 = ligne.addStack(); g2.layoutVertically(); const W2 = W - Math.round(W * 0.36) - 10;
  d.rel.slice(0, 4).forEach((x, i) => { if (i) g2.addSpacer(4); const r = g2.addStack(); r.centerAlignContent(); const n = r.addStack(); n.size = new Size(W2 - 64, 0); txt(n, x.nom, 10, true, 0.95); n.addSpacer(); r.addSpacer(); pastille(r, x); });
  if (!d.rel.length) txt(g2, "Aucun devis à relancer", 11, false, 0.85);
  w.addSpacer();
}
function devisGrand(w, d, frais, xl) {
  const W = largeur() - 32; w.setPadding(16, 16, 14, 16);
  const h = w.addStack(); h.centerAlignContent();
  if (!logo(h, 17)) txt(h, "DEVIS EN COURS", 12, true, 0.85); h.addSpacer(); txt(h, frais ? "30 derniers jours" : "Hors connexion", 10, false, 0.75);
  w.addSpacer(8);
  const tw = (W - 16) / 3, r1 = w.addStack();
  tuileV(r1, "À relancer", String(d.nRel), tw, eur(d.caRel)); r1.addSpacer(8);
  tuileV(r1, "Vus > 48 h", String(d.alerte), tw, "pas signés"); r1.addSpacer(8);
  tuileV(r1, "Web · " + d.mois, String(d.nWeb), tw, eur(d.caWeb));
  w.addSpacer(6);
  const q = w.addStack(); txt(q, "Devis hors web de moins de 15 jours : " + eur(d.ca15) + " (" + d.n15 + ")", 10, false, 0.85); q.addSpacer();
  w.addSpacer(8); titre(w, "À relancer, du plus ancien au plus récent", "👁 vu · ✉ envoyé"); w.addSpacer(4);
  const nb = xl ? 14 : 7; d.rel.slice(0, nb).forEach((x, i) => { if (i) w.addSpacer(4); ligneDevis(w, x, W); });
  if (d.rel.length > nb) { w.addSpacer(4); txt(w, "+ " + (d.rel.length - nb) + " autres dans l’appli", 9, false, 0.75); }
  if (!d.rel.length) txt(w, "Aucun devis à relancer 👍", 12, false, 0.9);
  w.addSpacer();
}
async function mainDevis(fam, xl) {
  const rv = await lireVis(), w = new ListWidget(); w.url = CONF.appli; w.refreshAfterDate = new Date(Date.now() + 60 * 60 * 1000);
  const d = rv ? calcDevis(rv.s) : null;
  if (fam.startsWith("accessory")) {
    if (!d) { w.addText("Devis indisponibles"); return w; }
    if (fam === "accessoryInline") { w.addText("Devis : " + d.nRel + " à relancer · " + d.alerte + " vus > 48 h"); return w; }
    const a = w.addText("Devis à relancer"); a.font = Font.semiboldSystemFont(12);
    const b = w.addText(String(d.nRel)); b.font = Font.boldSystemFont(20);
    if (fam !== "accessoryCircular") { const c = w.addText(eur(d.caRel) + " · " + d.alerte + " vus > 48 h"); c.font = Font.systemFont(11); c.minimumScaleFactor = 0.7; }
    return w;
  }
  const g = new LinearGradient(); g.colors = [ORANGE, ORANGE2]; g.locations = [0, 1]; w.backgroundGradient = g;
  if (!d) { w.setPadding(14, 14, 14, 14); txt(w, "Devis en cours", 13, true); w.addSpacer(6); txt(w, rv ? "Pas encore de relevé des devis" : "Script injoignable", 12, false, 0.8); return w; }
  if (fam === "small") devisPetit(w, d, rv.frais); else if (fam === "medium") devisMoyen(w, d, rv.frais); else devisGrand(w, d, rv.frais, xl);
  return w;
}

// ---- Appels câlins (fichier « Appels calin ») ----
async function lireAppels() {
  const fm = FileManager.local(), f = fm.joinPath(fm.documentsDirectory(), "tableau-bord-widget-appels.json");
  try {
    const r = new Request(CONF.url + "?k=" + encodeURIComponent(CONF.cle) + "&appels=1&t=" + Date.now()); r.timeoutInterval = 25;
    const j = await r.loadJSON(); if (!j || !j.ok || !j.rows) throw new Error("réponse invalide");
    fm.writeString(f, JSON.stringify(j)); return { j, frais: true };
  } catch (e) { if (fm.fileExists(f)) return { j: JSON.parse(fm.readString(f)), frais: false }; return null; }
}
const etoiles = (t) => { const m = /([1-5])\s*(?:[ée]toiles?|\*|★)/i.exec(t || ""); return m ? +m[1] : null; };
const isoFr = (d) => { const m = String(d || "").match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? m[3] + "-" + p2(m[2]) + "-" + p2(m[1]) : String(d || "").slice(0, 10); };
function calcAppels(j, s) {
  const up = (v) => String(v || "").trim().toUpperCase(), cli = j.rows.filter((x) => !String(x.type || "").trim());
  const relT = (x) => String(x.relanceLe || ""), relDate = (x) => /^\s*(\d{1,2}\/\d{1,2}\/\d{2,4}|\d{4}-\d{2}-\d{2})/.test(relT(x)), relFaite = (x) => /^\s*effectu/i.test(relT(x)), pasBesoin = (x) => /^\s*pas besoin/i.test(relT(x));
  const remRel = (x) => relT(x) && !relDate(x) && !relFaite(x) && !pasBesoin(x) ? relT(x) : "", estRelance = (x) => relDate(x) || relFaite(x) || up(x.relance) === "X";
  const jour = (t) => { const d = isoFr(t); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null; const r = new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)); return r; };
  const k = (x) => etoiles(x.com) !== null || etoiles(remRel(x)) !== null ? "done" : up(x.avis) === "OUI" ? "review" : !up(x.contact) ? "todo" : "rep";
  const n = { todo: 0, review: 0, done: 0, rep: 0 }; cli.forEach((x) => n[k(x)]++);
  const mails = cli.filter((x) => up(x.avis) === "OUI" || etoiles(x.com) !== null).length;
  const aAppeler = cli.filter((x) => k(x) === "todo").map((x) => ({ nom: String(x.nom || "").replace(/\s+/g, " ").trim(), d: isoFr(x.date) })).sort((a, b) => a.d.localeCompare(b.d));
  const auj = new Date(); auj.setHours(0, 0, 0, 0); const lim = new Date(auj); lim.setDate(lim.getDate() - 8); const lim2 = new Date(lim); lim2.setDate(lim2.getDate() - 6); // mail d'avis envoyé il y a 7 à 15 jours, comme l'appli
  const rels = cli.filter((x) => { const d = jour(x.date); return k(x) === "review" && up(x.satisf) !== "NON" && !pasBesoin(x) && !estRelance(x) && d && (jour(x.rappel) ? true : d <= lim && d >= lim2); }) // une date de rappel choisie remplace la fenêtre
    .map((x) => { const r = jour(x.rappel); return { nom: String(x.nom || "").replace(/\s+/g, " ").trim(), r, futur: !!r && r > auj, j: Math.round((auj - jour(x.date)) / 864e5) }; });
  const aRel = rels.filter((x) => !x.futur).sort((a, b) => b.j - a.j), rappels = rels.filter((x) => x.futur).sort((a, b) => a.r - b.r);
  const src = [["Google", s && s.avis], ["Avis Vérifiés", s && s.avisAV], ["Trustpilot", s && s.avisTP]].filter((p) => p[1] && p[1].l);
  const tous = []; src.forEach(([p, d]) => d.l.forEach((r) => tous.push({ p, d: String(r[0]).slice(0, 10), n: +r[1] || 0, nom: String(r[3] || "").trim() })));
  tous.sort((a, b) => b.d.localeCompare(a.d));
  const moy = tous.length ? tous.reduce((t, x) => t + x.n, 0) / tous.length : null;
  return { n, fiches: cli.length, mails, aAppeler, aRel, rappels, nAvis: tous.length, moy, derniers: tous.slice(0, 5), taux: mails ? Math.round(n.done / mails * 100) : null };
}
const jm = (d) => p2(d.getDate()) + "/" + p2(d.getMonth() + 1);
const moyTxt = (m) => m == null ? "" : String(Math.round(m * 10) / 10).replace(".", ",") + " ★";
function appelsPetit(w, a, frais) {
  w.setPadding(13, 14, 11, 14);
  txt(w, "APPELS CÂLINS", 10, true, 0.85); w.addSpacer(2);
  txt(w, String(a.n.todo), 30, true); txt(w, "à appeler", 11, true, 0.95);
  w.addSpacer(5);
  const l = (t, v) => { const r = w.addStack(); txt(r, t, 10, false, 0.85); r.addSpacer(); txt(r, v, 10, true); };
  l("À relancer", String(a.aRel.length)); if (a.rappels.length) l("Rappel " + jm(a.rappels[0].r), String(a.rappels.length)); else l("Sans avis", String(a.n.review)); l("Avis publiés", a.nAvis + (a.moy ? " · " + moyTxt(a.moy) : ""));
  w.addSpacer(); if (!frais) txt(w, "Hors connexion", 9, false, 0.7);
}
function appelsMoyen(w, a, frais) {
  const W = largeur() - 28; w.setPadding(14, 14, 12, 14);
  const h = w.addStack(); h.centerAlignContent(); txt(h, "APPELS CÂLINS", 11, true, 0.85); h.addSpacer(); txt(h, frais ? a.fiches + " fiches clients" : "Hors connexion", 9, false, 0.75);
  w.addSpacer(8);
  const tw = (W - 24) / 4, r = w.addStack();
  tuileV(r, "À appeler", String(a.n.todo), tw, " ", true); r.addSpacer(8);
  tuileV(r, "À relancer", String(a.aRel.length), tw, a.rappels.length ? "📅 " + a.rappels.length + " prévu" + (a.rappels.length > 1 ? "s" : "") : "mail > 7 j", true); r.addSpacer(8);
  tuileV(r, "Avis", String(a.nAvis), tw, moyTxt(a.moy) || " ", true); r.addSpacer(8);
  tuileV(r, "Taux", a.taux == null ? "—" : a.taux + " %", tw, "avis / mail", true);
  w.addSpacer(6);
  if (a.aAppeler.length) { const q = w.addStack(); txt(q, "📞 " + a.aAppeler.slice(0, 3).map((x) => x.nom).join(" · "), 10, false, 0.9); q.addSpacer(); }
  if (a.aRel.length) { w.addSpacer(2); const q = w.addStack(); txt(q, "📨 " + a.aRel.slice(0, 3).map((x) => x.nom).join(" · "), 10, false, 0.9); q.addSpacer(); }
  else if (a.rappels.length) { w.addSpacer(2); const q = w.addStack(); txt(q, "📅 " + a.rappels.slice(0, 2).map((x) => x.nom + " le " + jm(x.r)).join(" · "), 10, false, 0.9); q.addSpacer(); }
  w.addSpacer();
}
function appelsGrand(w, a, frais, xl) {
  const W = largeur() - 32; w.setPadding(16, 16, 14, 16);
  const h = w.addStack(); h.centerAlignContent();
  if (!logo(h, 17)) txt(h, "APPELS CÂLINS", 12, true, 0.85); h.addSpacer(); txt(h, frais ? "Appels câlins" : "Hors connexion", 10, false, 0.75);
  w.addSpacer(8);
  const tw = (W - 24) / 4, r = w.addStack();
  tuileV(r, "À appeler", String(a.n.todo), tw, " ", true); r.addSpacer(8);
  tuileV(r, "À relancer", String(a.aRel.length), tw, a.rappels.length ? "📅 " + a.rappels.length + " prévu" + (a.rappels.length > 1 ? "s" : "") : "mail > 7 j", true); r.addSpacer(8);
  tuileV(r, "Avis publiés", String(a.nAvis), tw, moyTxt(a.moy) || " ", true); r.addSpacer(8);
  tuileV(r, "Fiches", String(a.fiches), tw, "clients", true);
  w.addSpacer(8);
  titre(w, "Taux de transformation", "fiches → mails → avis"); w.addSpacer(3);
  const f = w.addStack(); f.centerAlignContent();
  const et = (l, v, pc) => { const t = f.addStack(); t.layoutVertically(); txt(t, l, 9, false, 0.8); const b = t.addStack(); txt(b, String(v), 15, true); if (pc != null) { b.addSpacer(4); txt(b, pc + " %", 10, true, 0.85); } };
  et("Fiches", a.fiches); f.addSpacer(); txt(f, "›", 14, true, 0.6); f.addSpacer(); et("Mails d’avis", a.mails, a.fiches ? Math.round(a.mails / a.fiches * 100) : null); f.addSpacer(); txt(f, "›", 14, true, 0.6); f.addSpacer(); et("Avis reçus", a.n.done, a.taux);
  w.addSpacer(8);
  if (a.aAppeler.length) {
    titre(w, "À appeler", a.aAppeler.length + " dossier" + (a.aAppeler.length > 1 ? "s" : "")); w.addSpacer(2);
    a.aAppeler.slice(0, xl ? 6 : 3).forEach((x) => { const q = w.addStack(); txt(q, "📞 " + x.nom, 11, false, 0.95); q.addSpacer(); txt(q, x.d ? x.d.slice(8, 10) + "/" + x.d.slice(5, 7) : "", 10, false, 0.8); });
    w.addSpacer(6);
  }
  if (a.aRel.length || a.rappels.length) {
    titre(w, "À relancer", a.rappels.length ? "📅 " + a.rappels.length + " rappel" + (a.rappels.length > 1 ? "s" : "") + " prévu" + (a.rappels.length > 1 ? "s" : "") : ""); w.addSpacer(2);
    const L = a.aRel.map((x) => ({ t: "📨 " + x.nom, d: x.r ? "rappel " + jm(x.r) : "mail il y a " + x.j + " j" })).concat(a.rappels.map((x) => ({ t: "📅 " + x.nom, d: "le " + jm(x.r) })));
    L.slice(0, xl ? 6 : 3).forEach((x) => { const q = w.addStack(); txt(q, x.t, 11, false, 0.95); q.addSpacer(); txt(q, x.d, 10, false, 0.8); });
    w.addSpacer(6);
  }
  if (a.derniers.length) {
    titre(w, "Derniers avis", ""); w.addSpacer(2);
    a.derniers.slice(0, xl ? 5 : 3).forEach((x) => { const q = w.addStack(); txt(q, "★".repeat(x.n) + " " + x.nom, 11, false, 0.95); q.addSpacer(); txt(q, x.p + " · " + x.d.slice(8, 10) + "/" + x.d.slice(5, 7), 9, false, 0.8); });
  }
  w.addSpacer();
}
async function mainAppels(fam, xl) {
  const [ra, rv] = await Promise.all([lireAppels(), lireVis()]), w = new ListWidget(); w.url = CONF.appli; w.refreshAfterDate = new Date(Date.now() + 60 * 60 * 1000);
  const a = ra ? calcAppels(ra.j, rv && rv.s) : null;
  if (fam.startsWith("accessory")) {
    if (!a) { w.addText("Appels indisponibles"); return w; }
    if (fam === "accessoryInline") { w.addText("Câlins : " + a.n.todo + " à appeler · " + a.aRel.length + " à relancer"); return w; }
    const t = w.addText("À appeler"); t.font = Font.semiboldSystemFont(12);
    const b = w.addText(String(a.n.todo)); b.font = Font.boldSystemFont(20);
    if (fam !== "accessoryCircular") { const c = w.addText(a.aRel.length + " à relancer · " + a.nAvis + " avis"); c.font = Font.systemFont(11); }
    return w;
  }
  const g = new LinearGradient(); g.colors = [ORANGE, ORANGE2]; g.locations = [0, 1]; w.backgroundGradient = g;
  if (!a) { w.setPadding(14, 14, 14, 14); txt(w, "Appels câlins", 13, true); w.addSpacer(6); txt(w, "Script injoignable", 12, false, 0.8); return w; }
  if (fam === "small") appelsPetit(w, a, ra.frais); else if (fam === "medium") appelsMoyen(w, a, ra.frais); else appelsGrand(w, a, ra.frais, xl);
  return w;
}

async function main() {
  const fam = config.widgetFamily || CONF.apercu || "large", type = CONF.type || "ca";
  const xl0 = /extra/i.test(fam) || /\b(xl|tres|très|max)\b/i.test(String((typeof args !== "undefined" && args.widgetParameter) || ""));
  if (type === "vis") return mainVis(fam, xl0);
  if (type === "avis") return mainObj(fam, xl0);
  if (type === "fiche") return mainFiche(fam, xl0);
  if (type === "appo") return mainAppo(fam, xl0);
  if (type === "devis") return mainDevis(fam, xl0);
  if (type === "appels") return mainAppels(fam, xl0);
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
  if (type === "mix") {
    const rv = await lireVis(), v = rv ? calcVis(rv.s) : null; w.url = CONF.appli;
    if (fam === "small") mixPetit(w, c, v, res.frais); else if (fam === "medium") mixMoyen(w, c, v, res.frais); else mixGrand(w, c, v, res.frais, xl);
    return w;
  }
  if (fam === "small") petit(w, c, res.frais); else if (fam === "medium") moyen(w, c, res.frais); else grand(w, c, res.frais, xl);
  return w;
}
async function mainVis(fam, xl) {
  const rv = await lireVis(), w = new ListWidget(); w.url = CONF.appli; w.refreshAfterDate = new Date(Date.now() + 60 * 60 * 1000);
  const v = rv ? calcVis(rv.s) : null;
  if (fam.startsWith("accessory")) {
    if (!v) { w.addText("Avis indisponibles"); return w; }
    if (fam === "accessoryInline") { w.addText("★ " + vir(v.moyenne) + " · " + v.nb + " avis" + (v.mois ? " · +" + v.mois : "")); return w; }
    const a = w.addText("Avis clients"); a.font = Font.semiboldSystemFont(12);
    const b = w.addText(v.nb + " · ★ " + vir(v.moyenne)); b.font = Font.boldSystemFont(18); b.minimumScaleFactor = 0.6;
    const d = w.addText((v.mois ? "+" + v.mois + " ce mois" : "Aucun ce mois") + " · 1re page : " + v.kw.p1); d.font = Font.systemFont(11);
    return w;
  }
  const g = new LinearGradient(); g.colors = [ORANGE, ORANGE2]; g.locations = [0, 1]; w.backgroundGradient = g;
  if (!v) { w.setPadding(14, 14, 14, 14); txt(w, "Visibilité", 13, true); w.addSpacer(6); txt(w, "Script injoignable", 12, false, 0.8); return w; }
  if (fam === "small") visPetit(w, v, rv.frais); else if (fam === "medium") visMoyen(w, v, rv.frais); else visGrand(w, v, rv.frais, xl);
  return w;
}
const widget = await main();
if (config.runsInWidget) Script.setWidget(widget);
else if ((CONF.apercu || "large") === "small") await widget.presentSmall();
else if (CONF.apercu === "medium") await widget.presentMedium();
else if (/extra/i.test(String(CONF.apercu))) await (widget.presentExtraLarge ? widget.presentExtraLarge() : widget.presentLarge());
else await widget.presentLarge();
Script.complete();
