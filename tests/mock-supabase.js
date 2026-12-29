(function(){
 const L=()=>JSON.parse(localStorage.getItem('MOCKDB')||'{"t":{},"session":null,"log":[]}');
 const S=d=>localStorage.setItem('MOCKDB',JSON.stringify(d));
 const tbl=(d,n)=>d.t[n]||(d.t[n]={});
 function q(name){const st={f:[],rng:null};const api={select(){return api},range(a,b){st.rng=[a,b];return api},eq(c,v){st.f.push([c,v]);return api},maybeSingle(){st.single=true;return api},
  upsert(row){const d=L();tbl(d,name)[row.id]=row.data;S(d);return Promise.resolve({error:null})},delete(){st.del=true;return api},
  then(res,rej){const d=L();if(st.del){delete tbl(d,name)[st.f[0][1]];S(d);return Promise.resolve({error:null}).then(res,rej)}
   let rows=Object.entries(tbl(d,name)).map(([id,data])=>({id,data}));for(const[c,v]of st.f)rows=rows.filter(r=>r[c]===v);
   if(st.single)return Promise.resolve({data:rows[0]||null,error:null}).then(res,rej);if(st.rng)rows=rows.slice(st.rng[0],st.rng[1]+1);return Promise.resolve({data:rows,error:null}).then(res,rej)}};return api}
 function cid(d,code){const e=Object.entries(tbl(d,'clients')).find(([,c])=>c.code===code);return e?e[0]:null}
 window.supabase={createClient(){return{from:q,storage:{from(){return{upload:async()=>({error:null}),getPublicUrl:p=>({data:{publicUrl:'https://x/'+p}})}}},
  auth:{getSession:async()=>({data:{session:L().session}}),signInWithPassword:async()=>({error:null}),signOut:async()=>{}},
  rpc:async(fn,a)=>{const d=L();const c=cid(d,a.p_code);const by=n=>Object.values(tbl(d,n));
   if(fn==='client_donnees'){if(!c)return{data:null,error:null};return{data:{clients:[tbl(d,'clients')[c]],exercices:by('exercices'),recettes:by('recettes'),programmes:by('programmes').filter(x=>x.clientId===c),seances:by('seances').filter(x=>x.clientId===c),plansNutrition:by('plans_nutrition').filter(x=>x.clientId===c),reglages:{}},error:null}}
   if(fn==='client_enregistrer'){tbl(d,a.p_table)[a.p_id]=a.p_data;S(d);return{error:null}}
   if(fn==='client_supprimer'){delete tbl(d,'seances')[a.p_id];S(d);return{error:null}}}}}};
})();
