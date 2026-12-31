// Test complet de CoachPlan (Playwright). Utilisation : node tests/complet.js <dossier-de-l-app> tests/mock-supabase.js
// Full check of the app: coach side and client side (FR/EN/ES), phone and desktop
const { chromium, devices } = require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=process.argv[2], mock=fs.readFileSync(process.argv[3],'utf8');
const srv=http.createServer((q,r)=>{const p=path.join(root,decodeURIComponent(q.url.split('?')[0]));fs.readFile(p,(e,d)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':p.endsWith('.css')?'text/css':p.endsWith('.js')?'text/javascript':p.endsWith('.webmanifest')?'application/manifest+json':p.endsWith('.png')?'image/png':'text/html; charset=utf-8'});r.end(d)})}).listen(8796);
const U='http://localhost:8796/';const res=[];
const ok=(nom,cond,detail='')=>{res.push([cond?'OK ':'ÉCHEC',nom,detail]);};
async function etape(nom,fn){try{await fn()}catch(e){ok(nom,false,e.message.split('\n')[0])}}
async function contexte(b,appareil,coach,lang){
  const ctx=await b.newContext(appareil?{...devices[appareil]}:{viewport:{width:1280,height:900}});
  await ctx.route(/^https?:\/\/(?!localhost)/,r=>r.abort());await ctx.route(/supabase-js/,r=>r.fulfill({body:mock,contentType:'text/javascript'}));
  const pg=await ctx.newPage();pg.erreurs=[];pg.on('pageerror',e=>pg.erreurs.push(e.message));pg.on('dialog',d=>d.accept());
  await pg.goto(U+'connexion.html');
  await pg.evaluate(([coach,lang])=>{localStorage.clear();if(lang)localStorage.setItem('coachplan-langue',lang);
   const ex={};[['Développé couché','Poitrine'],['Rowing haltère','Dos'],['Squat','Quadriceps'],['Tractions','Dos'],['Curl biceps','Biceps'],['Planche','Core']].forEach(([n,c],i)=>ex['ex'+i]={id:'ex'+i,nom:n,categorie:c,secondaires:i==1?['Biceps']:[]});
   localStorage.setItem('MOCKDB',JSON.stringify({t:{exercices:ex,clients:{},seances:{},programmes:{},recettes:{},plans_nutrition:{}},session:coach?{user:{id:'u'}}:null,log:[]}));},[coach,lang]);
  return {ctx,pg};
}
const verifPage=async(pg,nom,telephone)=>{
  const m=await pg.evaluate(()=>({deborde:document.documentElement.scrollWidth>innerWidth+1,
    fixes:[...document.querySelectorAll('body *')].filter(e=>['fixed','sticky'].includes(getComputedStyle(e).position)&&e.id!=='toast'&&e.offsetParent!==null).map(e=>e.id||e.className)}));
  ok(nom+' : pas de débordement horizontal',!m.deborde);
  if(telephone) ok(nom+' : aucun élément fixe sur téléphone',!m.fixes.length,m.fixes.join(','));
  ok(nom+' : aucune erreur JavaScript',!pg.erreurs.length,pg.erreurs.join(' | '));pg.erreurs.length=0;
};
const db=pg=>pg.evaluate(()=>JSON.parse(localStorage.getItem('MOCKDB')).t);

(async()=>{const b=await chromium.launch();
for (const appareil of [null,'iPhone 13']){
  const tel=!!appareil, T=tel?'[téléphone] ':'[ordi] ';
  const {ctx,pg}=await contexte(b,appareil,true,'es'); // langue espagnole gardée : les pages coach doivent rester en français
  await etape(T+'Clients : ajouter un client',async()=>{
    await pg.goto(U+'index.html');await pg.waitForSelector('#btn-ajouter');
    ok(T+'Coach reste en français malgré langue ES',(await pg.textContent('#menu')).includes('Clients'));
    await pg.click('#btn-ajouter');await pg.fill('#form-client [name=nom]','Marie Tremblay');await pg.fill('#form-client [name=objectifs]','Force');
    await pg.click('#form-client button[type=submit], #form-client .principal');await pg.waitForTimeout(300);
    const c=Object.values((await db(pg)).clients);ok(T+'Client créé avec un code de lien',c.length===1&&!!c[0].code,JSON.stringify(c.map(x=>x.nom)));
    await verifPage(pg,T+'Clients',tel);});
  await etape(T+'Exercices : ajouter',async()=>{
    await pg.goto(U+'exercices.html');await pg.waitForSelector('#btn-ajouter');
    await pg.click('#btn-ajouter');await pg.fill('#form-ex [name=nom]','Fentes marchées');await pg.selectOption('#form-ex [name=categorie]','Fessiers');
    await pg.click('#form-ex button[type=submit], #form-ex .principal');await pg.waitForTimeout(300);
    ok(T+'Exercice ajouté',Object.values((await db(pg)).exercices).some(e=>e.nom==='Fentes marchées'));
    await pg.fill('#recherche','squat');await pg.waitForTimeout(200);
    ok(T+'Recherche d\'exercice',(await pg.textContent('#grille')).includes('Squat'));
    await verifPage(pg,T+'Exercices',tel);});
  const cid=Object.keys((await db(pg)).clients)[0];
  await etape(T+'Programme : créer',async()=>{
    await pg.goto(U+'programme.html?client='+cid);await pg.waitForSelector('#btn-creer');await pg.click('#btn-creer');await pg.waitForTimeout(300);
    const champs=await pg.$$('[data-w="0"] [data-champ="exercice"]');
    const noms=['Développé couché','Rowing haltère','Curl biceps'];
    for(let i=0;i<3;i++){let f=(await pg.$$('[data-w="0"] [data-champ="exercice"]'))[i];
      if(!f){await pg.click('[data-w="0"] [data-action="ajouter-exercice"]');await pg.waitForTimeout(150);f=(await pg.$$('[data-w="0"] [data-champ="exercice"]'))[i];}
      await f.fill(noms[i]);await f.dispatchEvent('change');await pg.waitForTimeout(150);}
    const repos=(await pg.$$('[data-w="0"] [data-champ="repos"]'))[0];if(repos){await repos.fill('60 s');await repos.dispatchEvent('change');}
    const ss=await pg.$$('[data-w="0"] [data-action="superset"]');if(ss[1]){await ss[1].click();await pg.waitForTimeout(150);}
    await pg.waitForTimeout(300);
    const p=Object.values((await db(pg)).programmes)[0];const w=p?.entrainements?.[0];
    ok(T+'Programme enregistré (4 entraînements)',p?.entrainements?.length===4,String(p?.entrainements?.length));
    ok(T+'Exercices ajoutés à l\'entraînement 1',w?.exercices?.filter(x=>x.exerciceId).length>=3,JSON.stringify(w?.exercices?.map(x=>x.exerciceId)));
    ok(T+'Superset et repos gardés',!!w?.exercices?.[2]?.superset && w?.exercices?.[0]?.repos==='60 s',JSON.stringify(w?.exercices?.map(x=>[x.superset,x.repos])));
    await verifPage(pg,T+'Programme',tel);});
  await etape(T+'Séance coach',async()=>{
    await pg.goto(U+'seance.html?client='+cid+'&entrainement=0');await pg.waitForSelector('.coche');
    await pg.fill('[data-ex="0"][data-serie="0"][data-champ=poids]','135');await pg.fill('[data-ex="0"][data-serie="0"][data-champ=reps]','10');
    await pg.click('[data-action=fait][data-ex="0"][data-serie="0"]');ok(T+'Minuterie démarre (60 s)',(await pg.textContent('#minuterie-temps')).trim()==='1:00',await pg.textContent('#minuterie-temps'));
    ok(T+'« Mesurer en » visible pour le coach',(await pg.$$('[data-mode]')).length>0);
    await pg.click('#btn-enregistrer');await pg.waitForTimeout(300);
    ok(T+'Séance coach enregistrée',Object.values((await db(pg)).seances).length===1);
    await verifPage(pg,T+'Séance coach',tel);});
  await etape(T+'Progression coach',async()=>{
    await pg.goto(U+'progression.html?client='+cid);await pg.waitForTimeout(800);
    ok(T+'Graphiques affichés',(await pg.$$('svg')).length>0);await verifPage(pg,T+'Progression',tel);});
  await etape(T+'Nutrition coach',async()=>{
    await pg.goto(U+'nutrition.html');await pg.waitForTimeout(600);await pg.click('#btn-nouveau').catch(()=>{});await pg.waitForTimeout(300);
    const f=await pg.$('#form-plan');ok(T+'Formulaire de plan nutritionnel s\'ouvre',!!f&&await f.isVisible());
    if(f){await pg.fill('#form-plan [name=nom]','Plan hiver');await pg.fill('#form-plan [name=client]','Marie Tremblay');await pg.dispatchEvent('#form-plan [name=client]','change');await pg.fill('#form-plan [name=debut]','2026-12-01');await pg.fill('#form-plan [name=poids]','150');
      await pg.click('#form-plan button[type=submit], #form-plan .principal');await pg.waitForTimeout(300);
      ok(T+'Plan nutritionnel enregistré',Object.values((await db(pg)).plans_nutrition).length===1);}
    await verifPage(pg,T+'Nutrition',tel);});
  await etape(T+'Recettes coach',async()=>{
    await pg.goto(U+'recettes.html');await pg.waitForSelector('#btn-ajouter');await pg.click('#btn-ajouter');
    await pg.fill('#form-recette [name=titre]','Bol protéiné');await pg.click('#form-recette button[type=submit], #form-recette .principal');await pg.waitForTimeout(300);
    ok(T+'Recette ajoutée',Object.values((await db(pg)).recettes).length===1);await verifPage(pg,T+'Recettes',tel);});
  await etape(T+'PDF coach',async()=>{
    await pg.goto(U+'plan-pdf.html?client='+cid);await pg.waitForTimeout(700);
    ok(T+'Plan PDF rempli',(await pg.textContent('#feuille')).includes('Développé couché'));await verifPage(pg,T+'PDF',tel);});
  const etat=await db(pg);await ctx.close();

  // ----- Côté client, dans les 3 langues -----
  const code=Object.values(etat.clients)[0].code, C='?code='+code;
  for(const lang of ['fr','en','es']){
    const L=T+'[client '+lang.toUpperCase()+'] ';
    const ctx2=await b.newContext(appareil?{...devices[appareil]}:{viewport:{width:1280,height:900}});
    await ctx2.route(/^https?:\/\/(?!localhost)/,r=>r.abort());await ctx2.route(/supabase-js/,r=>r.fulfill({body:mock,contentType:'text/javascript'}));
    const pg=await ctx2.newPage();pg.erreurs=[];pg.on('pageerror',e=>pg.erreurs.push(e.message));pg.on('dialog',d=>d.accept());
    await pg.goto(U+'connexion.html');await pg.evaluate(([t,lang])=>{localStorage.clear();localStorage.setItem('MOCKDB',JSON.stringify({t,session:null,log:[]}));localStorage.setItem('coachplan-langue',lang);},[etat,lang]);
    const mots={fr:['Mon plan','Commencer une séance','Enregistrer la séance','Mon progrès','Recettes'],en:['My plan','Start a workout','Save workout','My progress','Recipes'],es:['Mi plan','Empezar una sesión','Guardar la sesión','Mi progreso','Recetas']}[lang];
    await etape(L+'Mon plan',async()=>{await pg.goto(U+'client.html'+C);await pg.waitForTimeout(600);
      const t=await pg.textContent('body');ok(L+'Mon plan traduit',t.includes(mots[0])&&t.includes(mots[1]));
      ok(L+'Logo et bouton langue présents',!!(await pg.$('.marque .logo'))&&(await pg.textContent('.langue-court'))===lang.toUpperCase());
      ok(L+'Superset affiché',(await pg.$$('.titre-superset')).length===1);await verifPage(pg,L+'Mon plan',tel);});
    await etape(L+'Nutrition',async()=>{await pg.goto(U+'client.html'+C+'&vue=nutrition');await pg.waitForTimeout(500);
      const t=await pg.textContent('body');ok(L+'Nutrition : plan et recettes',t.includes('Plan hiver')&&t.includes('Bol protéiné')&&t.includes(mots[4]));await verifPage(pg,L+'Nutrition',tel);});
    await etape(L+'Séance',async()=>{await pg.goto(U+'seance.html'+C+'&entrainement=0');await pg.waitForSelector('.coche');
      ok(L+'« Avant » montre la dernière séance',(await pg.textContent('.precedent')).includes('135'));
      await pg.click('[data-action=fait][data-ex="0"][data-serie="0"]');
      ok(L+'Crochet remplit depuis la dernière fois',await pg.inputValue('[data-ex="0"][data-serie="0"][data-champ=reps]')==='10');
      ok(L+'Minuterie',!!(await pg.$('#minuterie')));
      await pg.fill('[data-ex="1"][data-serie="0"][data-champ=reps]','12');await pg.click('[data-action=fait][data-ex="1"][data-serie="0"]');
      ok(L+'Pas de minuterie au milieu du superset',!(await pg.$('#minuterie')));
      ok(L+'« Mesurer en » caché pour le client',(await pg.$$('[data-mode]')).length===0);
      await pg.fill('#notes','Bonne séance');await pg.reload();await pg.waitForSelector('.coche');
      ok(L+'Séance retrouvée après rechargement',!!(await pg.$('.bandeau-reprise'))&&await pg.inputValue('#notes')==='Bonne séance');
      ok(L+'Bouton enregistrer traduit',(await pg.textContent('#btn-enregistrer')).includes(mots[2]));
      await pg.click('#btn-enregistrer');await pg.waitForTimeout(300);
      const s=Object.values((await db(pg)).seances);ok(L+'Séance client enregistrée et envoyée au coach',s.length===2&&s.some(x=>x.notes==='Bonne séance'),String(s.length));
      ok(L+'Copie de secours effacée après enregistrement',!(await pg.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('coachplan-seance-en-cours')))));
      await verifPage(pg,L+'Séance',tel);
      // remettre la base comme avant pour la langue suivante
      await pg.evaluate(t=>{const d=JSON.parse(localStorage.getItem('MOCKDB'));d.t=t;localStorage.setItem('MOCKDB',JSON.stringify(d));},etat);});
    await etape(L+'Mon progrès',async()=>{await pg.goto(U+'progression.html'+C);await pg.waitForTimeout(700);
      ok(L+'Progrès traduit avec graphiques',(await pg.textContent('h1')).includes(mots[3])&&(await pg.$$('svg')).length>0);await verifPage(pg,L+'Progrès',tel);});
    await etape(L+'PDF',async()=>{await pg.goto(U+'plan-pdf.html'+C);await pg.waitForTimeout(600);
      ok(L+'PDF rempli',(await pg.textContent('#feuille')).includes('Développé couché'));await verifPage(pg,L+'PDF',tel);});
    if(lang==='fr') await etape(L+'Changer de langue et garder le choix',async()=>{await pg.goto(U+'client.html'+C);await pg.waitForTimeout(500);
      await pg.selectOption('.langue select','en');await pg.waitForLoadState();await pg.waitForTimeout(500);
      const p2=await ctx2.newPage();await p2.goto(U+'seance.html'+C);await p2.waitForTimeout(600);
      ok(L+'Langue gardée dans une nouvelle page',(await p2.textContent('h1')).includes('My workout'));await p2.close();});
    await ctx2.close();
  }
}
// ----- Séries en temps (temporisateur puis repos) et plan « Rest day » -----
for (const appareil of [null,'iPhone 13']){
  const tel=!!appareil,T=(tel?'[téléphone] ':'[ordi] ')+'Temps / Rest day : ';
  const {ctx,pg}=await contexte(b,appareil,true,null);
  await pg.evaluate(()=>{const d=JSON.parse(localStorage.getItem('MOCKDB'));
    d.t.clients.c1={id:'c1',nom:'Marie Tremblay',objectifs:'',code:'codeclient123',actif:true,poids:150};
    const x=(id,reps,autre={})=>({exerciceId:id,series:'3',reps,mode:'temps',tempo:'',rir:'',repos:'45 s',consignes:'',...autre});
    d.t.programmes.p1={id:'p1',clientId:'c1',nom:'Prog',entrainements:[{id:'e1',nom:'Core',exercices:[x('ex5','2'),x('ex0','30-45',{mode:undefined,reps:'10-12'}),x('ex1','30-45'),x('ex2','1 min 30',{superset:true})]}]};
    localStorage.setItem('MOCKDB',JSON.stringify(d));});
  await etape(T+'coach, séance',async()=>{
    await pg.goto(U+'seance.html?client=c1&entrainement=0');await pg.waitForSelector('.coche');
    await pg.selectOption('[data-mode][data-ex="1"]','temps');
    ok(T+'sans durée connue, le bouton n\'invente rien',(await pg.textContent('[data-chrono="1"]')).trim()==='▶ Démarrer la série 1',await pg.textContent('[data-chrono="1"]'));
    await pg.click('[data-chrono="1"] [data-action=effort-debut]');ok(T+'demande le temps si inconnu',!(await pg.$('#minuterie')));
    await pg.fill('[data-ex="1"][data-serie="0"][data-champ=temps]','20');
    ok(T+'la durée écrite apparaît sur le bouton',(await pg.textContent('[data-chrono="1"]')).includes('(20 s)'));
    await pg.check('#maj-programme');await pg.click('#btn-enregistrer');await pg.waitForTimeout(300);
    const x=(await db(pg)).programmes.p1.entrainements[0].exercices;
    ok(T+'changement reps → temps gardé dans le programme',x[1].mode==='temps'&&x[1].reps==='20'&&x[2].reps==='30-45',JSON.stringify(x[1]));
    await verifPage(pg,T+'séance coach',tel);});
  await etape(T+'coach, nutrition',async()=>{
    await pg.goto(U+'nutrition.html?client=c1&nouveau=1');await pg.waitForSelector('#btn-ajout-jour');
    await pg.fill('#form-plan [name=nom]','Sèche');
    for(const [m,v] of [['proteines','150'],['lipides','60'],['glucides','215'],['calories','2000'],['fibres','30']]) await pg.fill(`#lignes-objectifs [data-macro=${m}] [data-champ=valeur]`,v);
    await pg.click('#btn-ajout-jour');await pg.click('[data-jour] [data-ajuster="10"]');
    const v=m=>pg.inputValue(`[data-jour] [data-macro=${m}] [data-champ=valeur]`);
    ok(T+'−10 % : 1800 kcal, glucides 165, protéines pareilles',await v('calories')==='1800'&&await v('glucides')==='165'&&await v('proteines')==='150'&&await v('lipides')==='60',[await v('calories'),await v('glucides')].join());
    ok(T+'plan principal inchangé',await pg.inputValue('#lignes-objectifs [data-macro=calories] [data-champ=valeur]')==='2000');
    await pg.click('[data-jour] [data-macro=proteines] [data-raccourci="2"]');
    ok(T+'choix rapide seulement dans la bonne journée',await v('proteines')==='2'&&await pg.inputValue('#lignes-objectifs [data-macro=proteines] [data-champ=valeur]')==='150');
    await pg.fill('[data-jour-notes]','Marche légère');await verifPage(pg,T+'formulaire',tel);
    await pg.click('#form-plan button[type=submit]');await pg.waitForTimeout(300);
    const p=Object.values((await db(pg)).plans_nutrition)[0];
    ok(T+'journée enregistrée',p.jours?.length===1&&p.jours[0].nom==='Rest day'&&p.jours[0].notes==='Marche légère');
    ok(T+'liste des plans montre la journée',(await pg.textContent('#liste-plans')).includes('Rest day'));
    await pg.click('[data-modifier]');ok(T+'journée retrouvée en modifiant',await pg.inputValue('[data-jour-notes]')==='Marche légère'&&await v('calories')==='1800');});
  await etape(T+'ancien plan sans journée',async()=>{
    await pg.evaluate(()=>{const d=JSON.parse(localStorage.getItem('MOCKDB'));d.t.plans_nutrition.vieux={id:'vieux',clientId:'c1',nom:'Vieux',debut:'2025-01-01',semaines:4,poids:150,objectifs:{calories:{valeur:'1900',unite:'kcal'}},recettes:[]};localStorage.setItem('MOCKDB',JSON.stringify(d));});
    await pg.goto(U+'nutrition.html?plan=vieux');await pg.waitForTimeout(400);
    ok(T+'un ancien plan s\'ouvre',await pg.inputValue('#lignes-objectifs [data-macro=calories] [data-champ=valeur]')==='1900'&&!(await pg.$('[data-jour]')));
    await verifPage(pg,T+'ancien plan',tel);});
  for(const [lang,demarrer,repos,jour] of [['fr','Démarrer la série 1 (2 s)','Repos','Jours d\'entraînement'],['en','Start set 1 (2 s)','Rest','Training days'],['es','Empezar la serie 1 (2 s)','Descanso','Días de entrenamiento']]){
    const L=T+lang.toUpperCase()+' ';
    await pg.evaluate(l=>{localStorage.setItem('coachplan-langue',l);Object.keys(localStorage).filter(k=>k.startsWith('coachplan-seance')).forEach(k=>localStorage.removeItem(k));},lang);
    await etape(L+'séance client',async()=>{
      await pg.goto(U+'seance.html?code=codeclient123&entrainement=0');await pg.waitForSelector('.demarrer-effort');
      ok(L+'bouton Démarrer traduit',(await pg.textContent('[data-chrono="0"]')).includes(demarrer),await pg.textContent('[data-chrono="0"]'));
      ok(L+'30-45 → 45 s, 1 min 30 → 1:30',(await pg.textContent('[data-chrono="2"]')).includes('(45 s)')&&(await pg.textContent('[data-chrono="3"]')).includes('(1:30)'));
      await pg.click('[data-chrono="0"] [data-action=effort-debut]');
      ok(L+'temporisateur en marche',!!(await pg.$('.minuterie.effort')));
      await pg.focus('#notes');await pg.waitForSelector('.minuterie:not(.effort)',{timeout:5000});
      ok(L+'le repos part tout seul (45 s)',(await pg.textContent('#minuterie-temps')).startsWith('0:4')&&(await pg.textContent('.minuterie-etiquette'))===repos,await pg.textContent('#minuterie'));
      ok(L+'temps noté et série cochée',await pg.inputValue('[data-ex="0"][data-serie="0"][data-champ=temps]')==='2'&&await pg.getAttribute('[data-action=fait][data-ex="0"][data-serie="0"]','aria-pressed')==='true');
      ok(L+'la saisie en cours n\'est pas interrompue',await pg.evaluate(()=>document.activeElement.id)==='notes');
      ok(L+'prochain bouton : série 2',(await pg.getAttribute('[data-chrono="0"] .demarrer-effort','data-serie'))==='1');
      await pg.click('[data-chrono="2"] [data-action=effort-debut]');await pg.waitForTimeout(1600);await pg.click('[data-action=effort-fin]');
      const t=Number(await pg.inputValue('[data-ex="2"][data-serie="0"][data-champ=temps]'));ok(L+'arrêt plus tôt : temps réel noté',t>=1&&t<=3,String(t));
      ok(L+'superset : pas de repos au milieu',!(await pg.$('#minuterie')));
      await pg.click('[data-chrono="3"] [data-action=effort-debut]');await pg.click('[data-action=effort-annuler]');
      ok(L+'annuler ne note rien',await pg.inputValue('[data-ex="3"][data-serie="0"][data-champ=temps]')===''&&!!(await pg.$('[data-chrono="3"] .demarrer-effort')));
      await verifPage(pg,L+'séance',tel);
      await pg.reload();await pg.waitForSelector('.bandeau-reprise');ok(L+'série en temps gardée après rechargement',await pg.inputValue('[data-ex="0"][data-serie="0"][data-champ=temps]')==='2');});
    await etape(L+'nutrition client',async()=>{
      await pg.goto(U+'client.html?code=codeclient123&vue=nutrition');await pg.waitForTimeout(400);
      const t=await pg.textContent('#contenu');ok(L+'les deux journées affichées avec la note',t.includes(jour)&&t.includes('Marche légère')&&/1.800/.test(t)&&/2.000/.test(t));
      await verifPage(pg,L+'nutrition',tel);
      await pg.goto(U+'plan-pdf.html?code=codeclient123');await pg.waitForTimeout(400);
      ok(L+'journées dans le PDF',(await pg.textContent('#feuille')).includes('Marche légère'));await verifPage(pg,L+'PDF',tel);});
  }
  await ctx.close();
}
// Lien invalide
await etape('Lien invalide',async()=>{const {ctx,pg}=await contexte(b,'iPhone 13',false,null);await pg.goto(U+'client.html?code=faux');await pg.waitForTimeout(500);
  ok('Lien invalide : message clair',(await pg.textContent('body')).includes('Lien invalide'));await ctx.close();});
await b.close();srv.close();
const echecs=res.filter(r=>r[0]!=='OK ');console.log(`${res.length-echecs.length} réussis, ${echecs.length} échecs`);
for(const r of echecs)console.log(r.join(' | '));
fs.writeFileSync(path.join(__dirname,'resultats.txt'),res.map(r=>r.join(' | ')).join('\n'));
})();
