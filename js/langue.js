// ============================================================
// LANGUE DE L'APP : français (par défaut), anglais, espagnol
// ------------------------------------------------------------
// Le client choisit sa langue avec le bouton globe en haut à droite.
// Le choix est gardé dans son navigateur (il reste même s'il ferme le site).
// Les pages sont écrites en français ; ce fichier traduit le texte affiché
// à partir des listes de traductions (js/traductions.js).
// Ce que tu écris toi-même (noms d'exercices, consignes, recettes) n'est pas traduit.
// ============================================================

const LANGUES = [
  { code: "fr", court: "FR", nom: "Français", locale: "fr-CA" },
  { code: "en", court: "EN", nom: "English", locale: "en-CA" },
  { code: "es", court: "ES", nom: "Español", locale: "es-MX" },
];
const CLE_LANGUE = "coachplan-langue";

// Seulement pour les pages ouvertes avec le lien du client (?code=…) : les pages du coach restent en français
const LANGUE = (() => {
  if (!new URLSearchParams(location.search).get("code")) return "fr";
  try {
    const garde = localStorage.getItem(CLE_LANGUE);
    if (LANGUES.some(l => l.code === garde)) return garde;
  } catch (e) { }
  return "fr";
})();
const LOCALE = LANGUES.find(l => l.code === LANGUE).locale;
document.documentElement.lang = LANGUE;

function changerLangue(code) {
  try { localStorage.setItem(CLE_LANGUE, code); } catch (e) { }
  location.reload(); // la page se redessine dans la nouvelle langue
}

// Bouton de langue (globe) affiché dans le menu
function selecteurLangue() {
  const actuelle = LANGUES.find(l => l.code === LANGUE);
  return `<label class="langue" title="Langue / Language / Idioma">
    <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8">
      <circle cx="12" cy="12" r="9.2"/><path d="M2.8 12h18.4M12 2.8c2.6 2.5 4 5.7 4 9.2s-1.4 6.7-4 9.2c-2.6-2.5-4-5.7-4-9.2s1.4-6.7 4-9.2z"/></svg>
    <span class="langue-court" data-notrad>${actuelle.court}</span>
    <select aria-label="Langue / Language / Idioma" onchange="changerLangue(this.value)" data-notrad>
      ${LANGUES.map(l => `<option value="${l.code}" ${l.code === LANGUE ? "selected" : ""}>${l.nom}</option>`).join("")}
    </select>
  </label>`;
}

// ---------- Traduction d'un texte ----------
// TRADUCTIONS (texte exact) et MODELES (texte avec des nombres ou des noms) viennent de js/traductions.js
function normaliser(t) { return t.replace(/\s+/g, " ").trim(); }
function tr(texte) {
  if (LANGUE === "fr" || texte == null) return texte;
  const brut = String(texte);
  const cle = normaliser(brut);
  if (!cle) return brut;
  let traduit = null;
  const entree = (typeof TRADUCTIONS !== "undefined") && TRADUCTIONS[cle];
  if (entree && entree[LANGUE]) traduit = entree[LANGUE];
  else if (typeof MODELES !== "undefined") {
    for (const [motif, cibles] of MODELES) {
      const m = cle.match(motif);
      if (m && cibles[LANGUE]) {
        traduit = cibles[LANGUE].replace(/\$(\d)/g, (_, n) => tr(m[Number(n)] ?? ""));
        break;
      }
    }
  }
  if (traduit === null) {
    // (outil de vérification : liste les textes sans traduction, sauf ceux déjà traduits)
    if (window.__textesManquants && !window.__textesTraduits?.has(cle)) window.__textesManquants.add(cle);
    return brut;
  }
  if (window.__textesTraduits) window.__textesTraduits.add(normaliser(traduit));
  // On garde les espaces du début et de la fin (ex. « Bonjour <b>…</b> »)
  const debut = brut.match(/^\s*/)[0], fin = brut.match(/\s*$/)[0];
  return debut + traduit + fin;
}

// ---------- Traduction de la page ----------
const ATTRIBUTS_TRADUITS = ["placeholder", "aria-label", "title", "alt"];
function horsTraduction(el) {
  return !el || el.closest("script, style, textarea, [data-notrad]");
}
function traduireNoeud(racine) {
  if (LANGUE === "fr" || !racine) return;
  if (racine.nodeType === Node.TEXT_NODE) {
    if (!horsTraduction(racine.parentElement)) {
      const t = tr(racine.nodeValue);
      if (t !== racine.nodeValue) racine.nodeValue = t;
    }
    return;
  }
  if (racine.nodeType !== Node.ELEMENT_NODE) return;
  if (horsTraduction(racine)) return;
  const elements = [racine, ...racine.querySelectorAll("*")];
  for (const el of elements) {
    if (horsTraduction(el)) continue;
    for (const a of ATTRIBUTS_TRADUITS) {
      const v = el.getAttribute(a);
      if (v) { const t = tr(v); if (t !== v) el.setAttribute(a, t); }
    }
  }
  const marcheur = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = marcheur.nextNode())) {
    if (!n.nodeValue.trim() || horsTraduction(n.parentElement)) continue;
    const t = tr(n.nodeValue);
    if (t !== n.nodeValue) n.nodeValue = t;
  }
}

if (LANGUE !== "fr") {
  // Messages et confirmations
  const confirmerOriginal = window.confirm.bind(window);
  window.confirm = m => confirmerOriginal(tr(m));
  const alerteOriginale = window.alert.bind(window);
  window.alert = m => alerteOriginale(tr(m));

  // Tout ce qui s'affiche (au chargement et ensuite) est traduit au passage
  const traduireTitre = () => {
    const t = document.title.split(" — ").map(tr).join(" — ");
    if (t !== document.title) document.title = t;
  };
  const observateur = new MutationObserver(changements => {
    for (const c of changements) {
      if (c.type === "characterData") traduireNoeud(c.target);
      else if (c.type === "attributes") traduireNoeud(c.target.nodeType === 1 ? c.target : null);
      else c.addedNodes.forEach(traduireNoeud);
    }
    traduireTitre();
  });
  const demarrer = () => {
    traduireNoeud(document.body);
    traduireTitre();
    observateur.observe(document.body, { childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ATTRIBUTS_TRADUITS });
    observateur.observe(document.head, { childList: true, subtree: true, characterData: true });
  };
  if (document.body) demarrer(); else document.addEventListener("DOMContentLoaded", demarrer);
}
