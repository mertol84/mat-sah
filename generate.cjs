const fs=require('fs'),vm=require('vm')
const read=file=>fs.readFileSync(file,'utf8')
const Chess=vm.runInNewContext(read('chess.js').replace('moves: function(options)', 'raw:generate_moves, push:make_move, pop:undo_move, moves: function(options)')+';Chess')

const {weeks,lessons}=JSON.parse(fs.readFileSync('data.js','utf8').trim().slice(10,-1))
const old=weeks.flatMap(w=>w.d.flatMap(d=>d.p))
const seen=new Set([...old,...lessons].map(p=>p.f))
const groups=lessons.map(()=>[])
let seed=123456
const rand=n=>((seed=Math.imul(seed,1664525)+1013904223>>>0)>>>8)%n
const pick=a=>a[rand(a.length)], files='abcdefgh'
const sq=(x,y)=>x>=0&&x<8&&y>=1&&y<=8?files[x]+y:''
const offset=(a,x,y)=>sq(files.indexOf(a[0])+x,+a[1]+y)
const all=Array.from({length:64},(_,i)=>sq(i%8,1+(i>>3)))
const knights=a=>all.filter(b=>Math.abs((files.indexOf(a[0])-files.indexOf(b[0]))*(a[1]-b[1]))===2)
function fen(pieces){
 let b=Array(64).fill('1')
 for(let p of pieces){
  if(p.length!==3||!all.includes(p.slice(1)))return
  let i=all.indexOf(p.slice(1))^56
  if(b[i]!='1')return
  b[i]=p[0]
 }
 return b.join('').match(/.{8}/g).join('/').replace(/1+/g,s=>s.length)
}
const play=(g,u)=>g.move({from:u.slice(0,2),to:u.slice(2),promotion:'q'})
const moves=g=>g.moves({verbose:true})
const u=m=>m.from+m.to
const game=(f,c='w')=>new Chess(f+' '+c+' - - 0 1')
const bank=[]
function add(i,f,l,h,d,th=lessons[i].th[0],x={}){
 let g=game(f),s=l.map(a=>play(g,a).san.replace(/[KQRBN]/g,c=>({K:'R',Q:'D',R:'T',B:'N',N:'C'})[c]))
 let id=lessons[i].id+'-v2-'+(bank.filter(p=>p.id.startsWith(lessons[i].id+'-')).length+1)
 bank.push({id,f,k:i<4?'t':i<7?'m2':'e',m:l[0],l,h,d,th,s,x})
 groups[i].push(id)
 seen.add(f)
}
function generate(i,fn){
 for(let j=0;groups[i].length<50;j++){
  if(j>1000000)throw Error('stuck '+i+' '+groups[i].length)
  fn(j)
 }
 console.log(i,groups[i].length)
}
﻿const stage=i=>Math.floor(groups[i].length/10)
const names={q:'dama',r:'turnul',b:'nebunul',n:'calul',p:'pionul',k:'regele'}
const name=c=>names[c.toLowerCase()]
const rays=[[1,0],[0,1],[0,-1],[-1,0],[1,1],[1,-1],[-1,1],[-1,-1]]
function along(a,[x,y],n){return offset(a,n*x,n*y)}
const randomKing=()=>pick(all)
const linesSeen=new Set()
// Add more pieces only after the basic pattern has been learnt.
function context(i,p){
 const n=stage(i)
 if(n>=1)p.push('P'+pick(files)+pick('23'))
 if(n>=2)p.push('p'+pick(files)+pick('67'))
 if(n>=3)p.push(pick('NB')+pick(files)+pick('123'))
 if(n>=4)p.push('P'+pick(files)+'2','p'+pick(files)+'7')
 return p
}
function tactic(i,p,m,t,h){
 if(m.length!==4||t.length!==4||linesSeen.has(i+m+t))return
 const f=fen(context(i,p))
 if(!f||seen.has(f)||game(f,'b').in_check())return
 const g=game(f),target=t.slice(2)
 if(g.in_check()||moves(g).some(a=>a.to===target||a.san.endsWith('#')))return
 const a=play(g,m)
 if(!a||!g.in_check())return
 const replies=moves(g),d=[]
 if(!replies.length)return
 for(const r of replies){
  if(r.captured)return
  play(g,u(r))
  const c=play(g,t)
  if(!c||!c.captured||g.in_draw()||moves(g).some(b=>b.captured&&b.captured!=='p'))return
  g.undo();g.undo()
  d.push([u(r),[t]])
 }
 linesSeen.add(i+m+t)
 add(i,f,[m,d[0][0],t],h,d)
 bank.at(-1).task='Dă șah și câștigă piesa de pe '+target
}
generate(0,()=>{
 const a=pick(all),n=knights(a),type=stage(0)<2?'N':pick('NRBQ'),victim=type==='R'?'q':pick('qr')
 let b,k,q
 if(type==='N'){
  b=pick(n);k=pick(n);q=pick(n)
  if(knights(b).filter(z=>knights(k).includes(z)&&knights(q).includes(z)).length!==1)return
 }else{
  const dirs=type==='R'?rays.slice(0,4):type==='B'?rays.slice(4):rays
  const point=()=>along(a,pick(dirs),2+rand(3))
  b=point();k=point();q=point()
  if(!b||!q||!k||a===b)return
 }
 const extra='NBR'.includes(type)&&type!=='R'?['R'+pick(all)]:[]
 tactic(0,['K'+randomKing(),type+b,'k'+k,victim+q,...extra],b+a,a+q,
  'Unde poate ajunge '+name(type)+' de pe '+b+' ca să atace și regele, și '+name(victim)+'?')
})
generate(1,()=>{
 const x=1+rand(6),y=4+rand(3),s=pick([-1,1]),b=sq(x,y),a=sq(x+s,y-2),z=sq(x+s,y-1)
 const diag=stage(1)>0&&rand(2),dir=diag?s:0
 const at=n=>sq(x+n*dir,y+n)
 const r=at(-2-rand(y-3)),k=at(2+rand(7-y)),guard=sq(x-s,y+1)
 const target=stage(1)<2?'n':pick(diag?'nr':'nb')
 const f=fen(context(1,['K'+randomKing(),(diag?'B':'R')+r,'P'+a,'k'+k,target+b,'p'+guard]))
 if(!f||seen.has(f)||game(f,'b').in_check()||linesSeen.has(1+a+z+b+target))return
 const g=game(f)
 if(g.in_check()||moves(g).some(m=>m.san.endsWith('#')||(m.to===b&&m.from!==r))||!play(g,a+z))return
 const d=[]
 for(const rep of moves(g)){
  if(rep.captured||rep.from===b)return
  play(g,u(rep))
  if(!play(g,z+b)||g.in_draw()||moves(g).some(m=>m.captured&&m.captured!=='p'))return
  g.undo();g.undo();d.push([u(rep),[z+b]])
 }
 if(!d.length)return
 linesSeen.add(1+a+z+b+target)
 add(1,f,[a+z,d[0][0],z+b],'Privește linia dintre '+r+' și '+k+'. Ce pion poate ataca piesa de pe '+b+'?',d)
 bank.at(-1).task='Atacă piesa legată cu un pion'
})
generate(2,()=>{
 const a=pick(all),dir=pick(rays),r=along(a,dir,-1-rand(3)),q=along(a,dir,1+rand(3))
 if(!r||!q)return
 const c=stage(2)<2?'N':pick('RBN')
 const dirs=c==='R'?rays.slice(0,4):rays.slice(4)
 const jump=z=>c==='N'?pick(knights(z)):along(z,pick(dirs),1+rand(3))
 const b=jump(a)
 if(!b)return
 const k=jump(b)
 if(!k)return
 const back=dir[0]*dir[1]?'B':'R'
 if(c===back)return
 tactic(2,['K'+randomKing(),back+r,c+a,'k'+k,'q'+q],a+b,r+q,
  'Dă șah cu '+name(c)+' de pe '+a+'. Ce drum se deschide pentru '+name(back)+'?')
})
generate(3,()=>{
 const a=pick(all),dir=pick(rays),n=2+rand(2),k=along(a,dir,n),q=along(a,dir,n+2)
 const r=along(a,[-dir[1],dir[0]],pick([-1,1])*(1+rand(5)))
 if(!r||!k||!q)return
 const c=stage(3)>=2&&rand(2)?'Q':dir[0]*dir[1]?'B':'R'
 tactic(3,['K'+randomKing(),c+r,'k'+k,(c==='R'?'q':'r')+q,...(c==='B'?['R'+pick(all)]:[])],r+a,a+q,
  'Privește de la '+k+' spre '+q+'. Dă șah cu '+name(c)+' din partea cealaltă.')
})

function mateLines(f){
 const g=new Chess(f+' w - - 0 1')
 function tryMove(m,test){
  g.push(m)
  let result=test()
  g.pop()
  return result
 }
 const solutions=g.raw().filter(m=>tryMove(m,()=>{
  const replies=g.raw()
  return replies.length&&replies.every(r=>tryMove(r,()=>g.raw().some(t=>tryMove(t,()=>g.in_checkmate()))))
 }))
 const fromTo=m=>[m.from,m.to].map(a=>files[a%16]+(8-(a>>4))).join('')
 return Object.fromEntries(solutions.map(m=>[fromTo(m),tryMove(m,()=>g.raw().map(r=>[fromTo(r)]))]))
}
const starts=new Set()
function mate(i,p,m,t,h,mirror){
 let flip=s=>mirror?s.replace(/[a-h](?=\d)/g,c=>files[7-files.indexOf(c)]):s
 let f=fen(p.map(flip))
 m=flip(m);t=flip(t)
 if(!f||seen.has(f)||starts.has(i+m+t+(i===6?p[4]:''))||game(f,'b').in_check())return
 let g=game(f)
 if(g.in_check()||moves(g).some(a=>a.san.endsWith('#'))||!play(g,m)||!g.in_check())return
 let d=moves(g).map(a=>[u(a)])
 if(d.length!==1||!play(g,d[0][0])||!play(g,t)||!g.in_checkmate())return
 const lines=mateLines(f);if(!lines[m])throw Error(f)
 starts.add(i+m+t+(i===6?p[4]:''))
 add(i,f,[m,d[0][0],t],h,d,i===6?'mat sufocat':undefined);delete lines[m];if(Object.keys(lines).length)bank.at(-1).alt=lines
}
generate(4,()=>{
 let r=pick(['e1','e2','e3','e4','e5','e6','e7','a4','b5','c6','d7'])
 let b=pick(['b1','c2','d3','e4','f5'])
 mate(4,['K'+pick(['b1','g1','c1','a2']),'Q'+r,'B'+b,'Bh6','Ng5','kg8','Nf7','nf6','r'+pick(['d4','b4','a5','a3','b6','c5'])],r+'e8',b+'h7','Calul păzește un câmp lângă rege. Atrage-l cu un șah de damă!',rand(2))
})
generate(5,()=>{
 let x=pick('abcde'),a=x+(3+rand(5)),b=x+(1+rand(2)),z=x+'8'
 let side=pick(['a8','b8','c8','d8','e8','f8'])
 if(side[0]>=x)return
 mate(5,['K'+pick(['g1','h1','f2']),pick('RQ')+a,'R'+b,'kg8','pf7','pg7','ph7','r'+side],a+z,b+z,'Două piese pe aceeași coloană. Cine intră prima pe ultima linie?',rand(2))
})
generate(6,()=>{
 let q=pick(['b3','c4','d5','e6','f7','g2','g3','g4','g5','g6','a2'])
 let n=pick(['h6','e7']),r=pick('abcdef')+'8'
 let shift=rand(3),tr=a=>offset(a,-shift,0)
 mate(6,['K'+pick(['g1','b1','c2']),'Q'+tr(q),'N'+tr(n),'k'+tr('h8'),'r'+tr(r),'p'+tr('g7'),'p'+tr('h7'),...(shift?['b'+sq(8-shift,8),'p'+sq(8-shift,7)]:[])],tr(q)+tr('g8'),tr(n)+tr(n==='h6'?'f7':'g6'),'Dă șah cu dama. Lasă turnul negru să blocheze regele!',rand(2))
})





// Solve king and pawn vs king. White needs one winning move, Black must
// have no drawing reply. Cycles outside the winning set are draws.
const dist=(a,b)=>Math.max(Math.abs(a%8-b%8),Math.abs((a>>3)-(b>>3)))
const near=all.map((_,a)=>all.map((_,b)=>b).filter(b=>dist(a,b)===1))
const win=new Uint8Array(64*8192)
const key=(p,w,b,c)=>p*8192+w*128+b*2+c
const attacks=(p,b)=>(b>>3)===(p>>3)+1&&Math.abs(p%8-b%8)===1
function promotion(p,w,b){
 if(dist(p,b)===1&&dist(p,w)>1)return false
 return ['Q','R'].some(t=>{
  const g=game(fen([t+all[p],'K'+all[w],'k'+all[b]]),'b')
  return !g.in_stalemate()
 })
}
const endings=[]
for(let p=55;p>=8;p--){
 const states=[]
 for(let w=0;w<64;w++)for(let b=0;b<64;b++){
  if(dist(w,b)<=1||p===b||p===w)continue
  let id=key(p,w,b,0)
  const black=near[b].filter(a=>dist(a,w)>1&&!attacks(p,a)).map(a=>a===p?0:key(p,w,a,0))
  if(black.length)states.push([id+1,black])
  else if(attacks(p,b))win[id+1]=1
  if(attacks(p,b))continue
  const white=near[w].filter(a=>dist(a,b)>1&&a!==p).map(a=>key(p,a,b,1))
  if(p+8!==w&&p+8!==b){
   if(p>=48)win[id]=+promotion(p+8,w,b)
   else white.push(key(p+8,w,b,1))
   if(p<16&&p+16!==w&&p+16!==b)white.push(key(p+16,w,b,1))
  }
  states.push([id,white])
 }
 let changed
 do{
  changed=false
  for(let [id,list] of states)if(!win[id]&&(id%2?list.every(a=>win[a]):list.some(a=>win[a]))){
   win[id]=1;changed=true
  }
 }while(changed)
 if(p>=48||p%8===0||p%8===7)continue
 for(let [id,list] of states){
  if(id%2||!win[id])continue
  let w=(id>>7)%64,b=(id>>1)%64,good=list.filter(a=>win[a])
  if(good.length!==1||dist(w,p)>3||dist(b,p)>4||b<p-8)continue
  let z=(good[0]>>7)%64
  if(z===w||z<w-1)continue
  let f=fen(['K'+all[w],'k'+all[b],'P'+all[p]])
  if(seen.has(f))continue
  let m=all[w]+all[z],g=game(f)
  play(g,m)
  let r=moves(g).sort((a,b)=>dist(all.indexOf(a.to),p)-dist(all.indexOf(b.to),p))[0]
  if(!r)continue
  play(g,u(r))
  let t=moves(g).find(a=>a.piece==='k'&&win[key(p,all.indexOf(a.to),all.indexOf(r.to),1)])
  if(t)endings.push([f,[m,u(r),u(t)],list.filter(a=>!win[a]).map(a=>a>>13===p?all[w]+all[(a>>7)%64]:all[p]+all[a>>13])])
 }
}
console.log(endings.length);generate(7,()=>{
 let [f,l,bad]=pick(endings)
 if(seen.has(f))return
 const x={}
 for(let m of bad){
  const g=game(f)
  play(g,m)
  let a=g.board().flat()
  const pos=t=>(a.findIndex(q=>q&&q.type===t&&q.color==='w')^56)
  let r=moves(g).find(q=>q.captured||!win[key(pos('p'),pos('k'),all.indexOf(q.to),0)])
  if(r)x[m]=[u(r),0]
 }
 add(7,f,l,'Mută regele alb. Cum îl ajuți pe pion să ajungă la capăt?',undefined,'regele merge înainte',x)
})
fs.writeFileSync('practice.js','const PRACTICE = '+JSON.stringify({groups,bank})+';\n')







