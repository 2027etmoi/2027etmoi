// Page « Vérifier une affirmation » : recherche dans les faits du site, entièrement dans le navigateur.
//
// Ce n'est ni un agent ni un modèle de langage. La page télécharge /data/recherche.json (les faits
// déjà publiés ailleurs sur le site, avec leur source), puis rapproche la phrase saisie de ces faits :
//   1. noms de candidats reconnus ;
//   2. mots ramenés à leur racine, expressions figées (« salaire minimum » = « smic ») ;
//   3. notions voisines ajoutées avec un poids faible (« pension » pour « retraite ») ;
//   4. classement par mots en commun (formule BM25), les mots rares comptant davantage.
// Rien de ce qui est saisi ne quitte le navigateur : pas d'appel réseau, pas de paramètre d'adresse.
// Aucun verdict n'est rendu : la page affiche des faits, à lire avec leur source.

(function () {
  const input = $("vq"), form = $("vform"), out = $("vres");
  if (!input || !form || !out) return;
  document.querySelectorAll("#verifier .needs-js, #assistant").forEach((e) => e.classList.remove("needs-js"));

  const TYPES = {
    statut: "Statut de candidature", programme: "Programme", mesure: "Mesure", parole: "Déclaration",
    position: "Position", parcours: "Parcours", affaire: "Affaire judiciaire", sondage: "Sondages",
    vote: "Vote au Parlement", calendrier: "Calendrier",
  };

  // Mots sans contenu propre (après mise en minuscules et retrait des accents)
  const VIDES = new Set(("a ai ainsi alors an ans au aucun aussi aux avait avec avoir ca car ce cela ces cet cette ceux chez comme "
    + "d dans de des dire dit doit donc dont du elle elles en encore est et etait ete etre eu fait faire faut faux il ils j je l la le les "
    + "leur leurs lui m ma mais me meme mes moi moins mon n ne ni non nos notre nous on ont ou par pas pendant peu peut plus pour "
    + "pourquoi promet promis propose proposent proposer qu que quel quelle quelles quels qui quoi s sa sans se selon sera serait ses si "
    + "soit son sont sous sur t ta te tes toi ton tous tout toute toutes tres tu un une va vers veulent veut vont vos votre vouloir vous "
    + "vrai vraiment y affirme affirmation dirait parait semble lieu aura auront ete etes sommes suis").split(" "));

  // Expressions figées ramenées à un seul mot, dans la phrase saisie comme dans les faits
  const EXPRESSIONS = [
    [/\bunion europeenne\b/g, "ue"], [/\bsalaire minimum\b/g, "smic"], [/\bimpot sur la fortune\b/g, "isf"],
    [/\bsans papiers?\b/g, "sanspapiers"], [/\btitres? de sejour\b/g, "titresejour"], [/\bpouvoir d achat\b/g, "pouvoirachat"],
    [/\bservices? publics?\b/g, "servicepublic"], [/\bfonction publique\b/g, "fonctionpublique"],
    [/\bmises? en examen\b/g, "miseenexamen"], [/\bextreme droite\b/g, "extremedroite"], [/\bextreme gauche\b/g, "extremegauche"],
    [/\brassemblement national\b/g, "rn"], [/\b(?:la )?france insoumise\b/g, "lfi"], [/\bles republicains\b/g, "lr"],
    [/\bparti socialiste\b/g, "ps"], [/\b(?:premier|1er) tour\b/g, "premiertour"], [/\b(?:second|deuxieme|2e|2nd) tour\b/g, "secondtour"],
    [/\bintentions? de vote\b/g, "sondage"], [/\bdroits? de succession\b/g, "succession"],
    [/\benergies? renouvelables?\b/g, "renouvelable"], [/\blogements? socia(?:l|ux)\b/g, "hlm"],
    [/\bpeines? planchers?\b/g, "peineplancher"], [/\bdouble nationalite\b/g, "binationalite"], [/\bdroit du sol\b/g, "droitdusol"],
    [/\bage (?:legal|de depart)\b/g, "agelegal"], [/\bintelligence artificielle\b/g, "ia"],
    [/\bcommandement (?:militaire )?integre\b/g, "commandementintegre"], [/\balliance atlantique\b/g, "otan"],
    [/\bpremiere? ministre\b/g, "premierministre"], [/\b35 heures\b/g, "35heures"], [/\bdeserts? medica(?:l|ux)\b/g, "desertmedical"],
    [/\bimpots? de production\b/g, "impotproduction"], [/\bniches? fiscales?\b/g, "nichefiscale"], [/\bvotes? blancs?\b/g, "voteblanc"],
    [/\bdroit de vote\b/g, "droitdevote"], [/\bmariage pour tous\b/g, "mariagepourtous"], [/\bfin de vie\b/g, "findevie"],
  ];
  const FIGES = new Set(EXPRESSIONS.map((e) => e[1]));

  // Notions voisines : si la phrase contient un mot d'un groupe, les autres sont ajoutés avec un poids faible.
  // th : thèmes du site à favoriser ; ty : types de faits à favoriser.
  const NOTIONS = [
    { th: ["retraites"], m: "retraite pension agelegal annuite trimestre cotisation capitalisation repartition" },
    { th: ["travail"], m: "salaire smic remuneration pouvoirachat paie prime" },
    { th: ["travail"], m: "emploi chomage chomeur travail 35heures licenciement" },
    { th: ["economie"], m: "impot taxe fiscalite fiscal isf csg tva succession heritage nichefiscale impotproduction fortune" },
    { th: ["economie"], m: "dette deficit budget depense economies" },
    { th: ["immigration"], m: "immigration immigre etranger migrant sanspapiers asile oqtf titresejour regularisation expulsion frontiere droitdusol binationalite nationalite" },
    { th: ["securite"], m: "securite police policier delinquance delinquant prison peine peineplancher narcotrafic drogue gendarme" },
    { th: ["securite"], m: "justice magistrat juge tribunal parquet" },
    { th: ["sante"], m: "sante hopital medecin soignant vaccin vaccination desertmedical ehpad soins infirmier" },
    { th: ["education"], m: "ecole education enseignant professeur eleve parcoursup universite etudiant bac lycee college scolaire" },
    { th: ["ecologie"], m: "nucleaire epr reacteur energie renouvelable electricite eolien solaire" },
    { th: ["ecologie"], m: "ecologie climat carbone environnement zan pesticide phytosanitaire biodiversite" },
    { th: ["logement"], m: "logement loyer hlm apl locataire proprietaire immobilier" },
    { th: ["international"], m: "ue europe europeen frexit euro schengen bruxelles" },
    { th: ["international"], m: "otan defense armee militaire commandementintegre guerre ukraine russie" },
    { th: ["institutions"], m: "referendum ric constitution proportionnelle voteblanc droitdevote" },
    { th: ["institutions"], m: "parrainage signature" },
    { th: ["territoires"], m: "agriculture agriculteur agricole paysan rural ferme" },
    { th: ["societe"], m: "mariagepourtous ivg avortement findevie euthanasie laicite" },
    { ty: ["statut"], m: "candidat candidature declare officialise presente lice" },
    { ty: ["statut"], m: "retire retrait renonce abandonne abandon rallie" },
    { ty: ["statut"], m: "primaire departage designation investiture" },
    { ty: ["affaire"], m: "affaire condamne condamnation proces miseenexamen enquete ineligible ineligibilite relaxe judiciaire" },
    { ty: ["sondage"], m: "sondage pourcent score credite" },
    { ty: ["vote"], m: "vote scrutin parlement assemblee senat depute senateur" },
    { ty: ["programme"], m: "programme projet chiffrage" },
    { ty: ["calendrier"], m: "date calendrier premiertour secondtour quand" },
  ];

  // Racines : découpage volontairement simple, appliqué de la même façon à la phrase et aux faits
  const SUFFIXES = ["issement", "ement", "ation", "ition", "ution", "atrice", "ateur", "euse", "ielle", "ique", "isme", "iste",
    "able", "elle", "eur", "iel", "ite", "ive", "ant", "ent", "ee", "er", "ie", "if", "ir", "e"];
  // Mots proches par la forme mais pas par le sens : la retraite n'est pas un retrait, la droite n'est pas le droit
  const INVARIABLES = { droite: "droite", droites: "droite", gauche: "gauche", gauches: "gauche", parti: "parti", partis: "parti",
    partie: "partie", parties: "partie", centre: "centre", maire: "maire", maires: "maire",
    retraite: "retraite", retraites: "retraite", retraitee: "retraite", retraitees: "retraite", retrait: "retrait", retraits: "retrait" };

  function racine(m) {
    if (/\d/.test(m) || FIGES.has(m)) return m;
    if (INVARIABLES[m]) return INVARIABLES[m];
    if (m.length < 5) return m.length === 4 ? m.replace(/s$/, "") : m;
    let r = m.replace(/eaux$/, "eau").replace(/aux$/, "al").replace(/[sx]$/, "");
    for (const s of SUFFIXES) {
      if (r.endsWith(s) && r.length - s.length >= 3) { r = r.slice(0, -s.length); break; }
    }
    return r.slice(0, 8);
  }

  // Minuscules, sans accents ni ponctuation ; « 1 700 » devient « 1700 »
  function aplatir(s) {
    let t = normalize(String(s || "").replace(/œ/gi, "oe")).replace(/[’'`´\-–—\/.]/g, " ");
    for (let i = 0; i < 3; i++) t = t.replace(/(^|[^\d])(\d{1,3})[   ](\d{3})(?!\d)/g, "$1$2$3");
    return t;
  }

  function figer(t) {
    for (const [re, mot] of EXPRESSIONS) t = t.replace(re, mot);
    return t;
  }

  const MOT = /[a-z0-9]+(?:,[0-9]+)?/g;
  const motsDe = (texteAplati) => (figer(texteAplati).match(MOT) || []).filter((m) => !VIDES.has(m));

  for (const n of NOTIONS) n.r = new Set(n.m.split(" ").map(racine));

  // ----- Index -----
  let idx = null, docs = [], postings = new Map(), longueurMoyenne = 1, alias = [], enAttente = null;

  function preparer(data) {
    idx = data;
    docs = data.faits.map((f) => {
      const rs = motsDe(aplatir(f.x)).map(racine);
      const tf = new Map();
      for (const r of rs) tf.set(r, (tf.get(r) || 0) + 1);
      return { f, tf, n: rs.length || 1 };
    });
    longueurMoyenne = docs.reduce((s, d) => s + d.n, 0) / (docs.length || 1);
    docs.forEach((d, i) => {
      for (const [r, n] of d.tf) {
        if (!postings.has(r)) postings.set(r, []);
        postings.get(r).push([i, n]);
      }
    });
    // Noms des candidats : nom complet, puis nom de famille. Les noms qui sont aussi des mots courants
    // (« Royal », « Brun », « Le Maire »…) ne sont reconnus seuls que s'ils portent une majuscule.
    const COURANTS = new Set(["royal", "brun", "mathieu", "marechal", "le maire"]);
    for (const [id, c] of Object.entries(data.candidats)) {
      const plat = (s) => aplatir(s).replace(/\s+/g, " ").trim();
      alias.push({ a: plat(c.n), id });
      // Le prénom est le premier mot écrit (« Jean-Luc »), le reste est le nom de famille (« Le Pen », « de Villepin »)
      const brut = c.n.split(/\s+/).slice(1).join(" ");
      const famille = plat(brut);
      if (famille) {
        alias.push({ a: famille, id, brut: COURANTS.has(famille) ? brut : null });
        if (famille.startsWith("de ")) alias.push({ a: famille.slice(3), id });
      }
    }
    alias.sort((x, y) => y.a.length - x.a.length);
  }

  // « Philippe » seul désigne Édouard Philippe uniquement si aucun autre nom de la phrase ne le contient
  function reconnaitreCandidats(brut) {
    let t = " " + aplatir(brut).replace(/\s+/g, " ") + " ";
    const trouves = [];
    const seul = t.trim();
    for (const al of alias) {
      const cible = " " + al.a + " ";
      const pos = t.indexOf(cible);
      if (pos < 0) continue;
      // Nom qui est aussi un mot courant : accepté avec sa majuscule, ou s'il constitue toute la phrase
      if (al.brut && seul !== al.a
        && !new RegExp("(^|[^\\p{L}])" + al.brut.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "([^\\p{L}]|$)", "u").test(brut)) continue;
      if (!trouves.includes(al.id)) trouves.push(al.id);
      t = t.split(cible).join(" ");
    }
    // Faute de frappe d'une lettre sur un nom de famille d'un seul mot (« Melanchon », « Retaillau »)
    for (const mot of t.trim().split(" ")) {
      if (mot.length < 6 || postings.has(racine(mot))) continue;
      const al = alias.find((x) => !x.brut && !x.a.includes(" ") && x.a.length >= 6 && uneLettre(x.a, mot));
      if (!al) continue;
      if (!trouves.includes(al.id)) trouves.push(al.id);
      t = t.split(" " + mot + " ").join(" ");
    }
    return { ids: trouves, reste: t };
  }

  function variantes(r) {
    // Racines voisines présentes dans les faits : même début, ou une lettre d'écart (faute de frappe)
    const res = [];
    if (r.length < 4 || /\d/.test(r)) return res;
    for (const v of postings.keys()) {
      if (v === r || /\d/.test(v)) continue;
      const court = Math.min(v.length, r.length), ecart = Math.abs(v.length - r.length);
      if (court >= 4 && ecart <= 2 && (v.startsWith(r) || r.startsWith(v))) res.push(v);
      else if (court >= 5 && ecart <= 1 && uneLettre(v, r)) res.push(v);
    }
    return res.slice(0, 8);
  }

  // Vrai si les deux racines ne diffèrent que d'une lettre (ajoutée, retirée ou remplacée)
  function uneLettre(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    if (a.length < b.length) [a, b] = [b, a];
    let i = 0, j = 0, e = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++e > 1) return false;
      if (a.length > b.length) i++; else { i++; j++; }
    }
    return e + (a.length - i) <= 1;
  }

  function chercher(brut) {
    const { ids, reste } = reconnaitreCandidats(brut);
    const mots = motsDe(reste);
    const directs = [...new Set(mots.map(racine))];
    const themes = new Set(), types = new Set(), voisins = new Map();
    for (const r of directs) {
      for (const n of NOTIONS) {
        if (!n.r.has(r)) continue;
        (n.th || []).forEach((x) => themes.add(x));
        (n.ty || []).forEach((x) => types.add(x));
        for (const v of n.r) if (!directs.includes(v) && !voisins.has(v)) voisins.set(v, { p: 0.3 });
      }
    }
    for (const r of directs) for (const v of variantes(r)) if (!directs.includes(v)) voisins.set(v, { p: 0.6, de: r });

    const N = docs.length, K1 = 1.4, B = 0.6;
    const scores = new Map();
    const ajouter = (r, poids, origine) => {
      const liste = postings.get(r);
      if (!liste) return;
      const idf = Math.log(1 + (N - liste.length + 0.5) / (liste.length + 0.5));
      for (const [i, tf] of liste) {
        const d = docs[i];
        if (ids.length && !ids.includes(d.f.c)) continue;
        const s = poids * idf * (tf * (K1 + 1)) / (tf + K1 * (1 - B + B * d.n / longueurMoyenne));
        const e = scores.get(i) || { s: 0, vus: new Set(), touches: new Set() };
        e.s += s;
        e.touches.add(r);
        if (origine) e.vus.add(origine);
        scores.set(i, e);
      }
    };
    for (const r of directs) ajouter(r, /\d/.test(r) ? 1.6 : 1, r);
    for (const [r, v] of voisins) ajouter(r, v.p, v.de);

    let res = [];
    for (const [i, e] of scores) {
      const f = docs[i].f;
      let s = e.s * (directs.length ? 0.4 + 0.6 * e.vus.size / directs.length : 1);
      if (f.h && f.h.some((h) => themes.has(h))) s *= 1.25;
      if (types.has(f.t)) s *= 1.5;
      // Sans nom dans la phrase, les faits des personnes qui ne se présentent plus passent après ceux des candidats
      if (!ids.length && f.c && idx.candidats[f.c] && idx.candidats[f.c].s === "renonce") s *= 0.5;
      res.push({ f, s, touches: e.touches, exact: e.vus.size });
    }
    const avecMotExact = res.some((r) => r.exact > 0);
    if (avecMotExact) res = res.filter((r) => r.exact > 0);
    const meilleur = res.reduce((m, r) => Math.max(m, r.exact), 0);
    if (directs.length >= 3 && meilleur >= 2) res = res.filter((r) => r.exact >= 2);
    res.sort((a, b) => b.s - a.s || String(b.f.d || "").localeCompare(String(a.f.d || "")));
    if (res.length) res = res.filter((r) => r.s >= res[0].s * 0.3);

    // Un nom sans autre mot : le statut, puis les faits les plus récents de la personne
    const recents = ids.length > 0 && !directs.length;
    if (recents) {
      res = docs.filter((d) => ids.includes(d.f.c) && d.f.t !== "statut" && d.f.d)
        .sort((a, b) => String(b.f.d).localeCompare(String(a.f.d))).slice(0, 12)
        .map((d) => ({ f: d.f, s: 0, touches: new Set(), exact: 0 }));
    }
    const statuts = ids.map((id) => docs.find((d) => d.f.c === id && d.f.t === "statut")).filter(Boolean).map((d) => d.f);
    res = res.filter((r) => !statuts.includes(r.f));
    return { ids, mots: [...new Set(mots)], themes: [...themes], res, statuts, recents, voisinsSeuls: !avecMotExact && res.length > 0 && directs.length > 0 };
  }

  // ----- Affichage -----
  function surligner(texte, touches) {
    if (!touches || !touches.size) return esc(texte);
    return texte.split(/(\d{1,3}(?:[   ]\d{3})+|[\p{L}\p{N}]+(?:,\d+)?)/u).map((bout, k) => {
      if (k % 2 === 0) return esc(bout);
      const m = aplatir(bout).replace(/\s/g, "");
      return !VIDES.has(m) && touches.has(racine(m)) ? `<mark>${esc(bout)}</mark>` : esc(bout);
    }).join("");
  }

  function carte(f, touches) {
    const c = f.c && idx.candidats[f.c];
    const tete = [`<span class="badge vt vt-${esc(f.t)}">${esc(TYPES[f.t] || f.t)}</span>`];
    if (c) tete.push(`<a class="feed-cand" href="/candidats/${esc(f.c)}.html">${esc(c.n)}</a>`
      + (c.s === "renonce" && f.t !== "statut" ? ` <span class="badge renonce">${esc(STATUTS.renonce)}</span>` : ""));
    if (f.t === "mesure" && f.n) tete.push(`<span class="tag ${esc(f.n)}">${esc(NATURES[f.n] || f.n)}</span>`);
    if (f.t === "parole" && f.m) tete.push(`<span>${esc(f.k && !f.m.startsWith(f.k) ? f.k + " · " : "")}${esc(f.m)}</span>`);
    if (f.d) tete.push(`<span>${esc(formatDate(f.d))}${f.f && f.f !== f.d ? " – " + esc(formatDate(f.f)) : ""}</span>`);
    if (f.t === "statut" && f.v) tete.push(`<span>vérifié le ${esc(formatDate(f.v))}</span>`);
    const themes = (f.h || []).filter((h) => THEMES[h]).map((h) => `<a href="/themes/${esc(h)}.html">${esc(THEMES[h])}</a>`).join("");
    const source = f.su && safeUrl(f.su)
      ? `Source : ${extLink(f.su, f.st || "lien")}${f.sd ? `, ${esc(formatDate(f.sd))}` : ""} · ` : "";
    return `<li class="vf"><div class="feed-head">${tete.join(" ")}</div>`
      + `<p class="vx">${surligner(f.x, touches)}</p>`
      + (themes ? `<div class="themes">${themes}</div>` : "")
      + `<span class="source">${source}<a href="${esc(f.p)}">Voir sur le site</a></span></li>`;
  }

  const PAS = 12;
  let courant = null, affiches = PAS;

  function afficher() {
    const { q, r } = courant;
    const noms = r.ids.map((id) => idx.candidats[id].n);
    const compris = [];
    if (noms.length) compris.push(`${noms.length > 1 ? "personnes reconnues" : "personne reconnue"} : <strong>${noms.map(esc).join(", ")}</strong>`);
    if (r.mots.length) compris.push(`mots pris en compte : ${r.mots.map((m) => `<strong>${esc(m)}</strong>`).join(", ")}`);
    let h = "";
    if (!r.res.length && !r.statuts.length) {
      h = `<div class="card vvide"><p><strong>Aucun fait enregistré ne se rapproche de cette phrase.</strong></p>`
        + `<p>Cela ne veut pas dire qu'elle est fausse ou vraie : le site ne recense que ce qu'il a pu sourcer, et cette recherche ne reconnaît que des mots. `
        + `Essayez avec le nom d'un candidat et un ou deux mots précis (« Retailleau Parcoursup »), ou parcourez <a href="/themes/">les programmes par thème</a> et <a href="/questions/">les questions clés</a>.</p>`
        + (compris.length ? `<p class="notice">Lecture de votre phrase — ${compris.join(" ; ")}.</p>` : "") + `</div>`;
    } else {
      const n = r.res.length;
      h = (r.recents
        ? `<p class="vsum">Faits enregistrés pour « ${esc(q)} » dans les données du site, mises à jour le ${esc(formatDate(idx.maj))}. Ajoutez un ou deux mots pour préciser la recherche.</p>`
        : n ? `<p class="vsum"><strong>${n} fait${n > 1 ? "s" : ""}</strong> ${n > 1 ? "se rapprochent" : "se rapproche"} de « ${esc(q)} » dans les données du site, mises à jour le ${esc(formatDate(idx.maj))}. `
          + `Ce ne sont pas des confirmations : lisez chaque fait, sa date et sa source.</p>`
          : `<p class="vsum">Aucun autre fait enregistré pour ${noms.length > 1 ? "ces personnes" : "cette personne"} ne contient ces mots. Cela ne prouve rien : le site ne recense que ce qu'il a pu sourcer.</p>`)
        + (compris.length ? `<p class="notice">Lecture de votre phrase — ${compris.join(" ; ")}.</p>` : "")
        + (r.voisinsSeuls ? `<p class="notice">Aucun fait ne contient exactement ces mots : les résultats viennent de mots proches ou de notions voisines.</p>` : "");
      if (r.statuts.length) h += `<h2 class="vh">Statut de candidature enregistré</h2><ul class="measures feed vlist card">${r.statuts.map((f) => carte(f, null)).join("")}</ul>`;
      if (n) {
        h += `<h2 class="vh">${r.recents ? "Faits les plus récents" : r.statuts.length ? "Autres faits qui s'en rapprochent" : "Faits qui s'en rapprochent"}</h2>`
          + `<ul class="measures feed vlist card">${r.res.slice(0, affiches).map((x) => carte(x.f, x.touches)).join("")}</ul>`;
        if (n > affiches) h += `<p><button type="button" class="chip" id="vplus">Afficher ${Math.min(PAS, n - affiches)} résultats de plus (${n - affiches} restants)</button></p>`;
      }
    }
    out.innerHTML = h;
    const plus = $("vplus");
    if (plus) plus.addEventListener("click", () => { affiches += PAS; afficher(); });
  }

  // Texte prêt à coller dans un assistant : la question et l'adresse des données utiles.
  // Si un nom est reconnu, on indique le fichier texte de la personne ; sinon celui du thème ; à défaut, le fichier complet.
  function preparerTexte(q, r) {
    const zone = $("vprompt");
    if (!zone) return;
    const site = location.origin;
    const fichiers = [];
    if (r && idx) {
      for (const id of r.ids.slice(0, 3)) fichiers.push(`${site}/txt/${id}.txt (tout ce que le site a relevé sur ${idx.candidats[id].n})`);
      if (!r.ids.length) for (const th of r.themes.slice(0, 2)) fichiers.push(`${site}/txt/theme-${th}.txt (mesures, positions et déclarations de tous les candidats sur le thème « ${THEMES[th]} »)`);
    }
    if (!fichiers.length) fichiers.push(`${site}/llms-full.txt (tous les faits du site ; fichier volumineux)`);
    zone.value = `Vérifie ${q ? `l'affirmation suivante sur l'élection présidentielle française de 2027 : « ${q} »` : "une affirmation sur l'élection présidentielle française de 2027 : [écrivez-la ici]"}.\n\n`
      + `Appuie-toi d'abord sur les données sourcées du site 2027 et moi. Lis :\n- ${fichiers.join("\n- ")}\n- ${site}/llms.txt (sommaire du site, avec la liste des autres fichiers)\n\n`
      + `Pour chaque élément, cite la source d'origine et sa date. Distingue ce que la personne a déclaré de ce que contient son programme. `
      + `Si ces données ne permettent pas de conclure, dis-le clairement plutôt que de compléter.`;
  }

  function lancer(q, majAdresse = true) {
    q = String(q || "").trim().slice(0, 300);
    input.value = q;
    preparerTexte(q, null);
    // Le texte reste après le « # » : cette partie de l'adresse n'est pas transmise au serveur
    if (majAdresse) history.replaceState(null, "", location.pathname + (q ? "#q=" + encodeURIComponent(q) : ""));
    if (!q) { out.innerHTML = ""; return; }
    if (!idx) { enAttente = q; out.innerHTML = `<p class="notice">Chargement des données…</p>`; return; }
    courant = { q, r: chercher(q) };
    preparerTexte(q, courant.r);
    affiches = PAS;
    afficher();
  }

  form.addEventListener("submit", (e) => { e.preventDefault(); lancer(input.value); });
  document.querySelectorAll(".vex [data-ex]").forEach((b) => b.addEventListener("click", () => { lancer(b.dataset.ex); input.focus(); }));

  const copier = $("vcopy");
  if (copier) copier.addEventListener("click", async () => {
    const zone = $("vprompt"), etat = $("vcopied");
    let ok = false;
    try { await navigator.clipboard.writeText(zone.value); ok = true; } catch {
      zone.select();
      try { ok = document.execCommand("copy"); } catch { ok = false; }
    }
    if (etat) etat.textContent = ok ? "Texte copié." : "Copie impossible : sélectionnez le texte et copiez-le à la main.";
  });

  const depuisAdresse = () => {
    const m = /^#q=(.*)$/.exec(location.hash);
    if (!m) return "";
    try { return decodeURIComponent(m[1]); } catch { return ""; }
  };
  preparerTexte("", null);
  const initiale = depuisAdresse();
  if (initiale) lancer(initiale, false);
  window.addEventListener("hashchange", () => lancer(depuisAdresse(), false));

  fetch("/data/recherche.json", { cache: "no-cache" })
    .then((res) => { if (!res.ok) throw new Error(String(res.status)); return res.json(); })
    .then((data) => {
      preparer(data);
      if (enAttente) { const q = enAttente; enAttente = null; lancer(q, false); }
    })
    .catch(() => {
      out.innerHTML = `<p class="card warn">Les données de recherche n'ont pas pu être chargées. Rechargez la page, ou consultez directement <a href="/candidats.html">les fiches des candidats</a>.</p>`;
    });
})();
