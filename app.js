{
const {weeks:D,lessons:LS}=SAH;
const $=s=>document.querySelector(s),F='abcdefgh',RO={K:'R',Q:'D',R:'T',B:'N',N:'C'},ro=s=>s.replace(/[KQRBN]/g,c=>RO[c]);
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))||d}catch(e){return d}},store=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const day=(t=new Date())=>`${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}-${String(t.getDate()).padStart(2,'0')}`,ago=n=>{const t=new Date();t.setDate(t.getDate()-n);return day(t)};
const P={};PRACTICE.bank.forEach(p=>P[p.id]=p);LS.forEach((l,i)=>l.ex=PRACTICE.groups[i]);D.forEach((w,i)=>w.d.forEach((d,j)=>d.p.forEach(p=>{P[p.id]=p;p.w=i;p.dy=j})));
let R=load('sahT1',{}),LOG=load('sahLog',{}),LD=load('sahLec',{}),O=load('sahOpt',{sound:1,board:0}),GM=load('sahJoc',null);
{const o=load('mat2s1',{});for(const i in o)if(P[i]&&!R[i])R[i]={s:1,o:1}}
const ids=Object.keys(P),pc=(n,c='w')=>`<svg viewBox="0 0 45 45" aria-hidden="true"><use href="#${c+n}"/></svg>`;
const xp=()=>ids.reduce((a,i)=>a+(R[i]?[0,5,10][R[i].s]:0),0)+Object.keys(LD).length*10;
const LV=[['Pion','p',0],['Cal','n',100],['Nebun','b',220],['Turn','r',360],['Damă','q',520],['Rege','k',660]];
const level=()=>{const x=xp();let i=LV.length-1;while(LV[i][2]>x)i--;return{i,x,n:LV[i],next:LV[i+1]}};
const streak=()=>{let n=0,k=LOG[ago(0)]?0:1;while(LOG[ago(k)]){n++;k++}return n};
const todo=()=>ids.filter(i=>R[i]&&R[i].s<2&&!R[i].o),due=()=>todo().filter(i=>!R[i].d||R[i].d<=ago(2));
const next=()=>{for(const w of [1,0])for(let d=0;d<5;d++)if(D[w].d[d].p.some(p=>!R[p.id]))return{w,d};return null};
const nr=(n,a,b)=>n==1?'1 '+a:n+(n==0||(n%100>0&&n%100<20)?' ':' de ')+b;
// sunet
let ac;const beep=(f,t=.08,w='triangle',d=0,v=.16)=>{if(!O.sound)return;try{ac=ac||new AudioContext();if(ac.state=='suspended')ac.resume();const o=ac.createOscillator(),g=ac.createGain(),s=ac.currentTime+d;o.type=w;o.frequency.value=f;g.gain.setValueAtTime(v,s);g.gain.exponentialRampToValueAtTime(.001,s+t);o.connect(g).connect(ac.destination);o.start(s);o.stop(s+t)}catch(e){}};
const snd={mv:c=>c?(beep(190,.09),beep(130,.1,'triangle',.03)):beep(260,.07),ok:()=>[523,659,784].forEach((f,i)=>beep(f,.18,'sine',i*.09)),no:()=>beep(150,.22,'sine')};
// tabla
const TH=[['Albastru','#f4f0e4','#7b9fe0'],['Lemn','#f0d9b5','#b58863'],['Turneu','#eeeed2','#769656']];
const theme=()=>{document.documentElement.style.setProperty('--lt',TH[O.board][1]);document.documentElement.style.setProperty('--dk',TH[O.board][2])};theme();
const Board=(el,o)=>{const S={G:null,sel:null,hi:[],flip:false,mark:null,cur:'e2'};let drag=null;
 const xy=q=>{const x=F.indexOf(q[0]),y=8-q[1];return S.flip?[7-x,7-y]:[x,y]},sq=(x,y)=>S.flip?F[7-x]+(y+1):F[x]+(8-y);
 const at=e=>{const r=el.getBoundingClientRect(),x=Math.floor((e.clientX-r.left)/r.width*8),y=Math.floor((e.clientY-r.top)/r.height*8);return x<0||y<0||x>7||y>7?null:sq(x,y)};
 const mine=q=>{const p=S.G.get(q);return p&&p.color==S.G.turn()&&o.can()};
 const draw=an=>{const G=S.G,L=S.sel?G.moves({square:S.sel,verbose:true}).map(m=>m.to):[],ck=G.in_check()?G.turn():0;let s='',t='';
  for(let y=0;y<8;y++)for(let x=0;x<8;x++){const q=sq(x,y),X=x*45,Y=y*45,p=G.get(q),d=(x+y)%2;
   s+=`<rect x="${X}" y="${Y}" width="45" height="45" fill="var(--${d?'dk':'lt'})"/>`;
   if(q==S.sel||S.hi.includes(q)||q==S.mark)s+=`<rect x="${X}" y="${Y}" width="45" height="45" fill="#ffc933" opacity="${q==S.sel||q==S.mark?.95:.6}"/>`;
   if(ck&&p&&p.type=='k'&&p.color==ck)s+=`<circle cx="${X+22.5}" cy="${Y+22.5}" r="21" fill="#e5484d" opacity=".65"/>`;
   if(x==0)s+=`<text x="${X+2.5}" y="${Y+11}">${q[1]}</text>`;if(y==7)s+=`<text x="${X+42.5}" y="${Y+42.5}" text-anchor="end">${q[0]}</text>`;
   if(L.includes(q))s+=p?`<circle cx="${X+22.5}" cy="${Y+22.5}" r="20" fill="none" stroke="#14224a" stroke-opacity=".45" stroke-width="4"/>`:`<circle cx="${X+22.5}" cy="${Y+22.5}" r="7" fill="#14224a" opacity=".4"/>`;
   if(S.kb&&q==S.cur)s+=`<rect x="${X+2}" y="${Y+2}" width="41" height="41" fill="none" stroke="#14224a" stroke-width="3"/>`;
   if(p)t+=`<use data-p="${q}" href="#${p.color+p.type}" x="${X}" y="${Y}" width="45" height="45"/>`}
  el.innerHTML=s+t;
  if(an&&!matchMedia('(prefers-reduced-motion:reduce)').matches){const a=xy(an[0]),z=xy(an[1]),e=el.querySelector(`[data-p=${an[1]}]`);if(e&&e.animate)e.animate([{transform:`translate(${(a[0]-z[0])*45}px,${(a[1]-z[1])*45}px)`},{transform:'none'}],{duration:220,easing:'ease-out'})}};
 const pick=q=>{if(mine(q)){S.sel=S.sel==q?null:q;S.mark=null;draw()}else if(S.sel&&o.can()){const a=S.sel;S.sel=null;if(!o.move(a,q)){draw();o.bad&&o.bad()}}};
 el.setAttribute('viewBox','0 0 360 360');el.setAttribute('font-size','10');el.setAttribute('font-weight','700');el.setAttribute('fill','#14224a');el.setAttribute('tabindex','0');el.setAttribute('role','application');el.setAttribute('aria-label','Tabla de șah. Săgețile mută cursorul, Enter alege.');el.classList.add('bd');
 el.addEventListener('pointerdown',e=>{if(e.button)return;S.kb=0;const q=at(e);if(!q)return;if(mine(q)){const was=S.sel==q;S.sel=q;S.mark=null;draw();drag={q,was,x:e.clientX,y:e.clientY,on:false};try{el.setPointerCapture(e.pointerId)}catch(x){}}else pick(q)});
 el.addEventListener('pointermove',e=>{if(!drag)return;if(!drag.on&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<7)return;drag.on=true;const r=el.getBoundingClientRect(),u=el.querySelector(`[data-p=${drag.q}]`);if(!u)return;if(u.nextSibling)el.appendChild(u);u.setAttribute('x',(e.clientX-r.left)/r.width*360-22.5);u.setAttribute('y',(e.clientY-r.top)/r.height*360-22.5-(e.pointerType=='touch'?16:0))});
 el.addEventListener('pointerup',e=>{if(!drag)return;const d=drag;drag=null;const q=at(e);if(!d.on){if(d.was){S.sel=null;draw()}return}if(!q||q==d.q)return draw();S.sel=null;if(!o.move(d.q,q,true)){draw();o.bad&&o.bad()}});
 el.addEventListener('pointercancel',()=>{drag=null;draw()});
 el.addEventListener('keydown',e=>{const k={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(k){const[x,y]=xy(S.cur);S.cur=sq(Math.max(0,Math.min(7,x+k[0])),Math.max(0,Math.min(7,y+k[1])));S.kb=1;draw();e.preventDefault()}else if(e.key=='Enter'||e.key==' '){S.kb=1;pick(S.cur);e.preventDefault()}});
 S.draw=draw;S.set=(G,hi,an)=>{S.G=G;S.sel=null;S.mark=null;S.hi=hi||[];draw(an)};return S};
// ecrane
const NAV=[['acasa','Acasă','k'],['lectii','Lecții','b'],['joaca','Joacă','r'],['progres','Progres','q'],['parinte','Părinte','p']];
let scr='',run=0,act={};
const focus=v=>$('#app').classList.toggle('focus',v);
const view=(id,html,f)=>{run++;scr=id;focus(!!f);act={};$('#m').innerHTML=html;$('#nav').innerHTML='<strong>Antrenament de șah</strong>'+NAV.map(n=>`<button data-go="${n[0]}" ${n[0]==id?'aria-current="page"':''}>${pc(n[2],n[0]==id?'b':'w')}${n[1]}</button>`).join('');scrollTo(0,0)};
const wait=(f,ms)=>{const k=run;setTimeout(()=>{if(k==run)f()},ms)};
const go=id=>{if(!SC[id])id='acasa';if(location.hash!='#'+id)history.replaceState(null,'','#'+id);SC[id]()};
document.addEventListener('click',e=>{const b=e.target.closest('[data-go],[data-a]');if(!b||b.disabled)return;if(b.dataset.go)return go(b.dataset.go);const[k,v]=b.dataset.a.split(':');act[k]&&act[k](v,b)});
addEventListener('hashchange',()=>go(location.hash.slice(1)));
let wk=(next()||{w:1}).w;
const cnt=(w,d)=>D[w].d[d].p.filter(p=>R[p.id]).length;
const SC={
acasa(){const n=next(),l=level(),q=due(),wn=D[wk],cur=wn.d.findIndex(d=>d.p.some(p=>!R[p.id])),st=streak();
 view('acasa',`<section class="hero"><h1>${n?(cnt(n.w,n.d)?'Continuă antrenamentul':'Gata de antrenament?'):'Toate zilele sunt făcute!'}</h1><p>${n?`${D[n.w].n}, ziua ${n.d+1}${D[n.w].d[n.d].n?': '+D[n.w].d[n.d].n:''}`:'Reia problemele sau joacă o partidă.'}</p>
 <div class="path">${wn.d.map((d,i)=>{const c=cnt(wk,i),t=d.p.length;return`<button data-a="day:${i}" class="${c==t?'done':''}" aria-label="Ziua ${i+1}, ${c} din ${t} făcute">${i==cur?pc('n','b'):`<b>${i+1}</b>`}<span>${c}/${t}</span></button>`}).join('')}</div>
 <div class="r">${n?`<button class="go" data-a="start">${cnt(n.w,n.d)?'Continuă':'Începe'} ziua ${n.d+1}</button>`:'<button class="go" data-go="joaca">Joacă o partidă</button>'}<button data-a="wk">Arată ${D[1-wk].n.toLowerCase()}</button></div></section>
 <div class="stats"><p><b>${l.n[0]}</b>nivelul tău</p><p><b>${l.x}</b>puncte${l.next?`, mai ai ${l.next[2]-l.x} până la ${l.next[0]}`:''}</p><p><b>${st}</b>${st==1?'zi':'zile'} la rând</p></div>
 <h2>Azi mai poți</h2><div class="rows">
 <button class="row" data-a="rev" ${todo().length?'':'disabled'}>${pc('n')}<span><b>Refă greșelile</b>${todo().length?(q.length?nr(q.length,'problemă gata','probleme gata')+' de reluat':'Mai bine peste o zi sau două'):'Nimic de refăcut'}</span><em>${todo().length||''}</em></button>
 ${(()=>{const x=LS.find(a=>!LD[a.id])||LS[0];return`<button class="row" data-a="les:${x.id}">${pc(x.pc)}<span><b>Lecție: ${x.n}</b>${x.sub}<br>${x.ex.filter(q=>R[q]?.s).length} din ${x.ex.length} exerciții rezolvate</span><em>${LD[x.id]?'✓':'+10'}</em></button>`})()}
 <button class="row" data-go="joaca">${pc('r')}<span><b>Joacă o partidă</b>${GM&&GM.pgn&&!GM.over?'Ai una începută':'Alege nivelul calculatorului'}</span></button></div>`);
 act={day:i=>session(D[wk].d[+i].p.map(p=>p.id),{w:wk,d:+i}),start:()=>session(D[n.w].d[n.d].p.map(p=>p.id),n),wk:()=>{wk=1-wk;SC.acasa()},rev:()=>session(q.length?q:todo(),{rev:1}),les:lesson}},
lectii(){view('lectii',`<h1>Lecții</h1><p class="dim">Alege o lecție ca să vezi explicația sau să exersezi în serii de câte 5.</p><div class="rows">${LS.map(x=>`<button class="row" data-a="les:${x.id}">${pc(x.pc)}<span><b>${x.n}</b>${x.sub}<br>${x.ex.filter(q=>R[q]?.s).length} din ${x.ex.length} exerciții rezolvate</span><em>${LD[x.id]?'✓ făcută':'+10'}</em></button>`).join('')}</div>`);act={les:practiceSets}},
joaca(){play()},
progres(){const l=level(),K=[['Mat în 1',p=>p.k=='m1'],['Mat în 2',p=>p.k=='m2'],['Mat în 3',p=>p.k=='m3'],['Combinații',p=>p.k=='t'],['Finaluri',p=>p.k=='e']],f=n=>ids.filter(i=>R[i]&&R[i].s==n&&!R[i].o).length,done=(w,d)=>D[w].d[d].p.every(p=>R[p.id]);
 const best=ids.filter(i=>R[i]&&R[i].s==2).length,B=[['p','Prima problemă',ids.some(i=>R[i])],['n','10 din prima',best>=10],['b','3 zile la rând',(LOG.best||0)>=3||streak()>=3],['r','Săptămâna 2 încheiată',[0,1,2,3,4].every(d=>done(1,d))],['q','Toate lecțiile',LS.every(x=>LD[x.id])],['k','Concurs fără greșeală',D[1].d[4].p.every(p=>R[p.id]&&R[p.id].s==2)]];
 view('progres',`<h1>Nivel: ${l.n[0]}</h1><p class="dim" style="margin:4px 0 10px">${l.x} puncte${l.next?`. ${l.next[0]} începe la ${l.next[2]}.`:'. Cel mai înalt nivel!'}</p><div class="bar" style="margin-bottom:26px"><i style="width:${l.next?(l.x-l.n[2])/(l.next[2]-l.n[2])*100:100}%"></i></div>
 <div class="stats"><p><b>${f(2)}</b>din prima</p><p><b>${f(1)}</b>din a doua sau cu indiciu</p><p><b>${f(0)}</b>ratate</p></div>
 <div class="cols"><section><h2>Pe tipuri de probleme</h2><p class="dim">Rezolvate din prima, din cele încercate</p>${K.map(([n,t])=>{const a=ids.filter(i=>t(P[i])&&R[i]&&!R[i].o),g=a.filter(i=>R[i].s==2).length;return`<p style="margin:12px 0 4px;display:flex;justify-content:space-between"><b>${n}</b><span>${a.length?g+' din '+a.length:'încă nimic'}</span></p><div class="bar"><i style="width:${a.length?g/a.length*100:0}%"></i></div>`}).join('')}</section>
 <section><h2>Ultimele 14 zile</h2><div class="days">${[...Array(14)].map((_,i)=>`<i class="${LOG[ago(13-i)]?'on':''}" title="${ago(13-i)}: ${LOG[ago(13-i)]||0}"></i>`).join('')}</div><p class="dim">Azi: ${nr(LOG[ago(0)]||0,'activitate','activități')}</p><h2 style="margin-top:24px">Insigne</h2><div class="badges">${B.map(b=>`<div class="${b[2]?'':'no'}">${pc(b[0])}<b>${b[1]}</b><br>${b[2]?'Câștigată':'Încă nu'}</div>`).join('')}</div></section></div>`)},
parinte(){view('parinte',`<h1>Pentru părinte</h1><div class="r" style="margin:16px 0 8px"><button class="go" data-a="copy">Copiază raportul</button><button data-a="wipe">Șterge rezultatele</button></div><p id="rep" style="white-space:pre-wrap;margin-bottom:22px" class="dim">Lipește raportul în conversația cu Claude ca să potrivească săptămâna următoare.</p>
 <h2>Setări</h2><div class="seg" style="margin-top:10px"><button data-a="snd" aria-pressed="${!!O.sound}">Sunet ${O.sound?'pornit':'oprit'}</button>${TH.map((t,i)=>`<button data-a="brd:${i}" aria-pressed="${O.board==i}"><i class="sw" style="background:${t[2]}"></i>${t[0]}</button>`).join('')}</div>
 <div class="cols"><div><h3>Înainte de fiecare mutare</h3><ol><li>Ce vrea adversarul?</li><li>Găsește 2 sau 3 mutări bune, nu doar una.</li><li>Calculează fiecare până la capăt, cu răspunsul negrului.</li><li>Spune soluția cu voce tare, apoi mută.</li></ol></div>
 <div><h3>Ritmul săptămânii 2</h3><ul><li>Zilele 1-4: câte 6 probleme, cel mult 25 de minute.</li><li>Ziua 5: concurs. Aplicația nu mai spune ce să caute.</li><li>Weekend: o partidă lentă, notată, cu un om. O discutați întâi voi doi.</li><li>Greșelile revin după 2 zile.</li></ul></div>
 <div><h3>Ce am luat din școala rusă</h3><ul><li>Botvinnik: analizează-ți singur partidele și exersează cu ceasul.</li><li>Ivașcenko: probleme pe trepte, apoi poziții fără temă anunțată.</li><li>Programele de cerc: finaluri în fiecare an și concursuri de rezolvat probleme.</li></ul></div>
 <div><h3>Puncte</h3><ul><li>10 pentru o problemă rezolvată din prima, fără indiciu.</li><li>5 din a doua încercare sau cu indiciu.</li><li>10 pentru fiecare lecție nouă.</li></ul></div></div>
 <p class="dim" style="font-size:14px;margin-top:28px">Notație: R rege, D damă, T turn, N nebun, C cal; + șah, # mat. Rezultatele se păstrează doar pe acest dispozitiv. Piese desenate de Colin M.L. Burnett (CC BY-SA 3.0). Reguli de mutare: chess.js.</p>`);
 let arm=0;act={snd:()=>{O.sound=O.sound?0:1;store('sahOpt',O);SC.parinte();snd.ok()},brd:i=>{O.board=+i;store('sahOpt',O);theme();SC.parinte()},
 copy:async()=>{const t=D.map(w=>w.n+'\n'+w.d.map((d,i)=>`Ziua ${i+1}: `+d.p.map((p,k)=>{const r=R[p.id];return(k+1)+' '+(!r?'nefăcută':r.o?'rezolvată (versiunea veche)':['ratată','a doua/indiciu','din prima'][r.s]+' '+r.t+'s')}).join(', ')).join('\n')).join('\n')+'\nLecții: '+(LS.filter(x=>LD[x.id]).map(x=>x.n).join(', ')||'niciuna');try{await navigator.clipboard.writeText(t);$('#rep').textContent='Raport copiat.'}catch(e){$('#rep').textContent=t}},
 wipe:(v,b)=>{if(!arm){arm=1;b.textContent='Sigur? Apasă din nou';wait(()=>{arm=0;b.textContent='Șterge rezultatele'},4000);return}R={};LOG={};LD={};store('sahT1',R);store('sahLog',LOG);store('sahLec',LD);try{localStorage.removeItem('mat2s1')}catch(e){}SC.parinte();$('#rep').textContent='Rezultatele au fost șterse.'}}}};
const log=()=>{const t=ago(0);LOG[t]=(LOG[t]||0)+1;LOG.best=Math.max(LOG.best||0,streak());store('sahLog',LOG)};
const fen=f=>f+' w - - 0 1',mv=u=>({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]||'q'});
const where=f=>{const g=new Chess(fen(f)),A={w:[],b:[]};for(const t of'kqrbnp')g.board().forEach((r,y)=>r.forEach((p,x)=>{if(p&&p.type==t)A[p.color].push((t=='p'?'':RO[t.toUpperCase()])+F[x]+(8-y))}));return`Alb: ${A.w.join(', ')}<br>Negru: ${A.b.join(', ')}`};
const shell=(right)=>`<div class="top"><button data-a="quit" aria-label="Închide">✕</button><div class="bar"><i id="pg"></i></div><span id="pn"></span></div><div class="tr"><svg id="bd"></svg><div>${right}</div></div>`;
// antrenor
const TX={m1:'Albul dă mat într-o mutare',m2:'Albul dă mat în 2 mutări',m3:'Albul dă mat în 3 mutări',t:'Albul câștigă material',e:'Final: găsește mutarea care câștigă'};
const session=(list,info)=>{let k=list.findIndex(i=>!R[i]);if(k<0)k=0;const x0=xp(),t0=Date.now(),res={},again=info.rev||list.every(i=>R[i]);let S,cur,G;
 const contest=()=>info.w==1&&info.d==4;
 view('antrenor',shell('<h2 id="task"></h2><div class="pips" id="pips"></div><p class="msg" id="msg" aria-live="polite"></p><div class="r" id="act"></div><p class="line" id="line"></p><details class="pos"><summary>Poziția pentru tabla de acasă</summary><p id="pos"></p></details>'),1);
 const B=Board($('#bd'),{can:()=>S&&!S.end&&!S.lock,move:(a,z,dr)=>play1(a,z,dr),bad:()=>{say('Piesa nu poate ajunge acolo. Nu se pune ca încercare.')}});
 const say=(t,c)=>{S.msg=t;S.c=c||'';const m=$('#msg');m.textContent=t;m.className='msg '+S.c};
 const ui=()=>{const n=list.length;$('#pg').style.width=(k+(S.end?1:0))/n*100+'%';$('#pn').textContent=`${k+1} din ${n}`;$('#task').textContent=contest()&&!S.end?'Concurs: găsește cea mai bună mutare':TX[cur.k];
  $('#pips').innerHTML=S.end?'':`<i></i><i class="${S.left<2?'no':''}"></i> ${S.left==2?'2 încercări':'ultima încercare'}`;say(S.msg,S.c);
  $('#act').innerHTML=S.end?`<button class="go" data-a="next">${k<n-1?'Următoarea':'Gata'}</button><button data-a="prev" aria-label="O mutare înapoi">‹</button><button data-a="fwd" aria-label="O mutare înainte">›</button><button data-a="redo">Încă o dată</button>`:S.lock=='wrong'?'<button class="go" data-a="retry">Mai încerc</button>':`<button data-a="hint">Indiciu</button><button data-a="give">Arată soluția</button>`;
  $('#line').textContent=S.end?(cur.alt?'O soluție: ':'Soluția: ')+cur.s.map((x,i)=>i%2?x:(i/2+1)+'. '+x).join(' ')+(cur.th?' ('+cur.th+')':''):''};
 const open=redo=>{cur=P[list[k]];G=new Chess(fen(cur.f));S={st:0,left:2,hint:0,lock:0,end:0,t:Date.now(),redo,msg:k==0?'Trage piesa sau atinge-o, apoi atinge câmpul. Gândește întâi toată soluția.':'Albul mută. Ce mutări bune vezi?',c:''};$('#pos').innerHTML=where(cur.f);B.set(G);ui()};
 const finish=(ok,msg)=>{const s=ok?(S.left==2&&!S.hint?2:1):0,o=R[cur.id],t=Math.min(900,Math.round((Date.now()-S.t)/1000));
  if(!S.redo||!o||o.o||s>o.s){R[cur.id]={s,t,d:ago(0)};store('sahT1',R)}else if(!s){o.d=ago(0);store('sahT1',R)}
  if(res[cur.id]==null)res[cur.id]=s;log();S.end=1;S.lock=0;S.msg=msg;S.c=ok?'good':'bad';ok?snd.ok():snd.no()};
 const step=n=>{G=new Chess(fen(cur.f));let hi=[];const old=S.at==null?cur.l.length:S.at;cur.l.slice(0,n).forEach(u=>{G.move(mv(u));hi=[u.slice(0,2),u.slice(2,4)]});S.at=n;B.set(G,hi,n>old?hi:null);if(n>old)snd.mv()};
 const fail=t=>{S.left--;if(S.left<=0){finish(0,t+' Vezi soluția cu săgeata ›. O refaci peste două zile.');step(0)}else{S.lock='wrong';S.msg=t+' Mai ai o încercare.';S.c='bad';snd.no()}};
 const good=()=>finish(1,(S.left==2&&!S.hint?'Din prima! ':'Rezolvată! ')+(cur.k[0]=='m'?'Șah mat.':cur.k=='e'?'Asta e singura mutare care câștigă.':'Material câștigat.'));
 const play1=(a,z,dr)=>{const pre=G.fen(),m=G.move({from:a,to:z,promotion:'q'});if(!m)return false;const U=a+z+(m.promotion?'q':''),san=ro(m.san),mate=G.in_checkmate(),kk=cur.k,an=dr?null:[a,z];let ok;snd.mv(m.captured);
  if(S.st==0)ok=U==cur.m||!!cur.alt?.[U]||(kk=='m1'&&mate);else if(S.st==1&&kk=='t')ok=mate||S.br[1].includes(U);else if(S.st==1&&kk=='m3')ok=mate||S.br[1].some(x=>x[0]==U);else ok=mate;
  B.set(G,[a,z],an);
  if(!ok){S.back=pre;const x=S.st==0&&cur.x[U];
   if(x&&x[1]<1&&x[0]){S.lock='b';S.msg=san+'... negrul răspunde.';S.c='';ui();wait(()=>{const r=G.move(mv(x[0]));snd.mv(r.captured);B.set(G,[r.from,r.to],[r.from,r.to]);fail(kk=='e'?`După ${san} ${ro(r.san)} este remiză.`:`După ${san} negrul joacă ${ro(r.san)} și scapă.`);ui()},600);return true}
   fail(x&&x[1]==2?`${san} duce la mat, dar mai încet.`:x&&x[1]==1?`${san} e bună, dar există ceva mai tare.`:G.in_stalemate()?`${san} este pat, adică remiză!`:`${san} nu e destul.`);ui();return true}
  if(mate||kk=='e'||kk=='m1'||(kk=='t'&&S.st==1)){good();ui();return true}
  let r;if(S.st==0){const replies=cur.alt?.[U]||cur.d;S.br=replies[Math.floor(Math.random()*replies.length)];r=S.br[0]}else r=S.br[1].find(x=>x[0]==U)[1];
  S.st++;S.msg='Bun! Negrul se gândește...';S.c='';S.lock='b';ui();wait(()=>{const q=G.move(mv(r));snd.mv(q.captured);S.lock=0;S.msg=`Negrul a jucat ${ro(q.san)}. Continuă!`;B.set(G,[q.from,q.to],[q.from,q.to]);ui()},600);return true};
 const end=()=>{const v=Object.values(res),a=v.filter(x=>x==2).length,g=xp()-x0,min=Math.max(1,Math.round((Date.now()-t0)/60000));
  view('antrenor',`<div class="end">${pc(a==v.length?'k':a*2>=v.length?'q':'n')}<h1>${a==v.length?'Toate din prima!':'Sesiune încheiată'}</h1><div class="stats"><p><b>${a}/${v.length}</b>din prima</p><p><b>+${g}</b>puncte</p><p><b>${min}</b>${min==1?'minut':'minute'}</p></div><p class="dim">${v.some(x=>x<2)?'Problemele ratate sau făcute din a doua revin la „Refă greșelile”.':'Acum o pauză. Mâine e o zi nouă.'}</p><div class="r">${info.lesson?'<button class="go" data-a="sets">Înapoi la serii</button>':'<button class="go" data-go="acasa">Acasă</button>'}<button data-go="progres">Vezi progresul</button></div></div>`,1);if(info.lesson)act={sets:()=>practiceSets(info.lesson)};snd.ok()};
 act={quit:()=>info.lesson?practiceSets(info.lesson):go('acasa'),next:()=>{if(k<list.length-1){k++;open(again||!!R[list[k]])}else end()},redo:()=>open(true),
  hint:()=>{if(S.lock)return;S.hint++;if(S.st)S.msg=cur.k==='t'?'Ce piesă poți lua acum?':'Caută un șah care nu lasă nicio scăpare.';else{S.msg=cur.h;if(S.hint>1){B.mark=cur.m.slice(0,2);S.msg+=' Începe piesa marcată.';B.draw()}}ui()},
  retry:()=>{G=new Chess(S.back);S.lock=0;S.c='';S.msg='Caută altă mutare. Ce a oprit ideea ta?';B.set(G);ui()},
  give:()=>{if(S.lock)return;finish(0,'Vezi soluția cu săgeata ›. O refaci peste două zile.');step(0);ui()},
  prev:()=>step(Math.max(0,(S.at==null?cur.l.length:S.at)-1)),fwd:()=>step(Math.min(cur.l.length,(S.at==null?cur.l.length:S.at)+1))};
 open(again||!!R[list[k]])};
// lecții
const practiceSets=id=>{
 const L=LS.find(x=>x.id===id),sets=[];
 for(let i=0;i<L.ex.length;i+=5)sets.push(L.ex.slice(i,i+5));
 view('lectii',`<h1>${L.n}</h1><p class="dim">${L.idea}</p>
 <div class="r" style="margin-top:16px"><button class="go" data-a="demo">Vezi lecția</button><button data-go="lectii">Toate lecțiile</button></div>
 <div class="rows">${sets.map((list,i)=>{
  const done=list.filter(q=>R[q]?.s).length;
  return `<button class="row" data-a="start:${i}">${pc(done===list.length?'k':L.pc)}<span><b>Seria ${i+1}</b>Exercițiile ${5*i+1}–${5*i+list.length}</span><em>${done}/${list.length} rezolvate</em></button>`
 }).join('')}</div>`);
 act={demo:()=>lesson(id),start:i=>session(sets[i],{rev:1,lesson:id})};
};
const lesson=id=>{const L=LS.find(x=>x.id==id);let G=new Chess(fen(L.f)),i=0,lock=0;
 view('lectie',shell(`<h2>${L.n}</h2><p style="margin-top:6px">${L.idea}</p><p class="msg" id="msg" aria-live="polite"></p><div class="r" id="act"></div>`),1);
 const n=L.l.length,ex=L.ex;
 const say=(t,c='')=>{$('#msg').textContent=t;$('#msg').className='msg '+c;$('#pg').style.width=i/n*100+'%';$('#act').innerHTML=i>=n?`<button class="go" data-a="nx">${LS[LS.indexOf(L)+1]?'Lecția următoare':'Toate lecțiile'}</button>${ex.length?`<button data-a="ex">Exersează (${ex.length})</button>`:''}<button data-a="re">De la capăt</button>`:'<button data-a="mk">Arată piesa</button>'};
 const B=Board($('#bd'),{can:()=>!lock&&i<n,move:(a,z,dr)=>{const u=L.l[i],m=G.move({from:a,to:z,promotion:'q'});if(!m)return false;if(a+z!=u.slice(0,4)&&!(i==n-1&&L.s[i].endsWith('#')&&G.in_checkmate())){G.undo();snd.no();B.set(G);say('Nu încă. '+L.cap[i/2],'bad');return true}
  snd.mv(m.captured);i++;B.set(G,[a,z],dr?null:[a,z]);if(i>=n){if(!LD[id]){LD[id]=ago(0);store('sahLec',LD)}log();snd.ok();say(L.end,'good');return true}
  lock=1;say('Exact! Negrul răspunde...');wait(()=>{const q=G.move(mv(L.l[i]));i++;lock=0;snd.mv(q.captured);B.set(G,[q.from,q.to],[q.from,q.to]);say(L.cap[i/2])},700);return true}});
 B.set(G);say(L.cap[0]);act={quit:()=>go('lectii'),re:()=>lesson(id),mk:()=>{B.mark=L.l[i].slice(0,2);B.draw()},ex:()=>practiceSets(id),nx:()=>{const x=LS[LS.indexOf(L)+1];x?lesson(x.id):go('lectii')}}};
// partidă
let ai,aid=0;
const play=()=>{const LN=['Ușor','Mediu','Greu'];let G=new Chess(),me='w',lv=0,think=0,hi=[],tip='';
 if(GM&&GM.pgn!=null){me=GM.me;lv=GM.lv;G.load_pgn(GM.pgn);const h=G.history({verbose:true}).pop();if(h)hi=[h.from,h.to]}
 view('joaca',`<h1 style="margin-bottom:12px">Joacă o partidă</h1><div class="tr"><svg id="bd"></svg><div><div class="seg" id="lv" style="margin-bottom:8px"></div><p class="msg" id="msg" aria-live="polite"></p><div class="r"><button data-a="tip">Sfat</button><button data-a="undo">Mutare înapoi</button></div><p class="moves" id="mv" tabindex="0"></p><div class="r"><button data-a="new:w">Joc nou cu albul</button><button data-a="new:b">Joc nou cu negrul</button><button data-a="pgn">Copiază partida</button></div></div></div>`);
 const over=()=>G.game_over();
 const save=()=>{GM={pgn:G.pgn(),me,lv,over:over()};store('sahJoc',GM)};
 const ask=(l,f)=>{const n=++aid,k=run;think=1;if(!ai){try{ai=new Worker('ai.js')}catch(e){think=0;$('#msg').textContent='Adversarul nu pornește pe acest dispozitiv.';return}}ai.onerror=()=>{think=0;$('#msg').textContent='Adversarul nu pornește pe acest dispozitiv.'};ai.onmessage=e=>{if(e.data.id!=n||k!=run)return;think=0;f(e.data)};ai.postMessage({fen:G.fen(),level:l,id:n})};
 const ui=()=>{$('#lv').innerHTML=LN.map((x,i)=>`<button data-a="lv:${i}" aria-pressed="${i==lv}">${x}</button>`).join('');const h=G.history().map(ro);$('#mv').textContent=h.map((x,i)=>i%2?x:(i/2+1)+'. '+x).join(' ')||'Mutările apar aici.';$('#mv').scrollTop=9999;
  const m=$('#msg');m.className='msg';if(over()){if(G.in_checkmate()){const w=G.turn()!=me;m.textContent=w?'Șah mat! Ai câștigat partida.':'Șah mat. De data asta a câștigat calculatorul. Unde s-a schimbat partida?';m.className='msg '+(w?'good':'bad')}else m.textContent=G.in_stalemate()?'Pat. Partida este remiză.':'Remiză.'}
  else m.textContent=tip||(think?'Calculatorul se gândește...':G.in_check()?'Ești în șah! Apără-ți regele.':'E rândul tău. Ce vrea adversarul?')};
 const reply=()=>{if(over()||G.turn()==me)return ui();ask(lv,r=>{const m=G.move(r);snd.mv(m.captured);hi=[m.from,m.to];B.set(G,hi,hi);save();if(over()&&G.turn()!=me)snd.ok();ui()});ui()};
 const B=Board($('#bd'),{can:()=>!think&&!over()&&G.turn()==me,move:(a,z,dr)=>{const m=G.move({from:a,to:z,promotion:'q'});if(!m)return false;tip='';snd.mv(m.captured);hi=[a,z];B.set(G,hi,dr?null:hi);save();if(over()){if(G.in_checkmate())snd.ok();log()}wait(reply,150);ui();return true}});
 B.flip=me=='b';B.set(G,hi);ui();if(G.turn()!=me)reply();
 act={lv:i=>{lv=+i;save();ui()},new:c=>{aid++;think=0;G=new Chess();me=c;hi=[];tip='';B.flip=c=='b';B.set(G);save();reply()},undo:()=>{aid++;think=0;tip='';if(!G.history().length)return;G.undo();while(G.history().length&&G.turn()!=me)G.undo();hi=[];B.set(G);save();if(G.turn()!=me)reply();else ui()},
 tip:()=>{if(think||over()||G.turn()!=me)return;ask(2,r=>{const p=G.get(r.from);tip=`Uită-te la ${({p:'pionul',n:'calul',b:'nebunul',r:'turnul',q:'dama',k:'regele'})[p.type]} de pe ${r.from}. Unde ar ajuta?`;B.mark=r.from;B.draw();ui()});ui()},
 pgn:async()=>{const t=G.pgn()||'';try{await navigator.clipboard.writeText(t);tip='Partida a fost copiată. O poți lipi într-un program de analiză.'}catch(e){tip=t}ui()}}};
go(location.hash.slice(1)||'acasa');
}


