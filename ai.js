// Motor mic: mutările legale din rădăcină vin de la chess.js, căutarea e proprie.
// Rulează în Worker. Unde Worker nu pornește, pagina cheamă direct aiMove.
const aiMove=(()=>{
if(typeof importScripts=='function')importScripts('chess.js');
const V={p:100,n:320,b:330,r:500,q:900,k:20000},DI={n:[-33,-31,-18,-14,14,18,31,33],b:[-17,-15,15,17],r:[-16,-1,1,16],q:[-17,-15,15,17,-16,-1,1,16],k:[-17,-15,15,17,-16,-1,1,16]};
let B,end=0,nodes=0;
const load=f=>{B=new Array(128).fill(null);let s=0;for(const c of f.split(' ')[0]){if(c=='/')s+=8;else if(+c)s+=+c;else{const l=c.toLowerCase();B[s++]={t:l,w:c!=l}}}};
const pst=(p,s)=>{const f=s&7,r=p.w?7-(s>>4):s>>4,c=3.5-Math.max(Math.abs(f-3.5),Math.abs(r-3.5));return p.t=='p'?r*r*2+(f>2&&f<5?r*6:0):p.t=='n'?c*12-20:p.t=='b'?c*7:p.t=='k'?(ph>2600?(r==0?(f>5||f<3?30:0):-r*20):c*12):p.t=='q'?c*2:r==6?20:0};
let ph=0;
const ev=w=>{let s=0;ph=0;for(let i=0;i<128;i++)if(!(i&136)&&B[i]&&B[i].t!='k'&&B[i].t!='p')ph+=V[B[i].t];for(let i=0;i<128;i++)if(!(i&136)&&B[i]){const p=B[i],v=V[p.t]+pst(p,i);s+=p.w==w?v:-v}return s};
const gen=(w,cap)=>{const m=[];for(let s=0;s<128;s++){if(s&136)continue;const p=B[s];if(!p||p.w!=w)continue;
 if(p.t=='p'){const d=w?-16:16,a=s+d;if(!(a&136)&&!B[a]){const pr=(a>>4)==(w?0:7);if(!cap||pr)m.push([s,a,pr?800:0]);if(!cap&&(s>>4)==(w?6:1)&&!B[a+d])m.push([s,a+d,0])}
  for(const x of[a-1,a+1])if(!(x&136)&&B[x]&&B[x].w!=w)m.push([s,x,V[B[x].t]*10+900])}
 else for(const d of DI[p.t]){let a=s+d;while(!(a&136)){const q=B[a];if(q){if(q.w!=w)m.push([s,a,V[q.t]*10-V[p.t]/10]);break}if(!cap)m.push([s,a,0]);if(p.t=='n'||p.t=='k')break;a+=d}}}
 return m.sort((a,b)=>b[2]-a[2])};
const attacked=w=>{for(const m of gen(!w,true))if(B[m[1]]&&B[m[1]].t=='k')return true;return false};
const srch=(w,d,a,b,ply)=>{if((++nodes&1023)==0&&Date.now()>end)throw 0;let best=-30000;
 if(d<=0){best=ev(w);if(best>=b||d<-5)return best;if(best>a)a=best}
 const ms=gen(w,d<=0);if(d>0&&!ms.length)return 0;
 for(const[s,t]of ms){const c=B[t],p=B[s];if(c&&c.t=='k')return 25000-ply;
  B[t]=p.t=='p'&&((t>>4)==0||(t>>4)==7)?{t:'q',w}:p;B[s]=null;let v;try{v=-srch(!w,d-1,-b,-a,ply+1)}finally{B[s]=p;B[t]=c}
  if(v>best)best=v;if(v>a)a=v;if(a>=b)break}
 if(d>0&&best<-24000+0&&best>=-25000&&!attacked(w))return ms.length?(best==-(25000-ply-1)?0:best):0;
 return best};
return({fen,level,id})=>{const G=new Chess(fen),w=G.turn()=='w',L=G.moves({verbose:true}).map(m=>{G.move(m);const r={m,f:G.fen(),mate:G.in_checkmate(),dr:G.in_draw(),v:0};G.undo();return r});
 const max=[1,2,5][level],noise=[130,35,0][level];end=Date.now()+[600,1200,1800][level];
 try{for(let d=1;d<=max;d++){for(const r of L){if(r.mate){r.n=30000;continue}if(r.dr){r.n=0;continue}load(r.f);r.n=-srch(!w,d-1,-31000,31000,1)}for(const r of L)r.v=r.n;L.sort((a,b)=>b.v-a.v)}}catch(x){if(x!==0)throw x}
 for(const r of L)if(!r.mate)r.v+=Math.random()*noise;L.sort((a,b)=>b.v-a.v);
 const m=L[0].m;return{id,from:m.from,to:m.to,promotion:m.promotion||'q'}}})();
if(typeof importScripts=='function')onmessage=e=>postMessage(aiMove(e.data));
