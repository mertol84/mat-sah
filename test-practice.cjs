const fs=require('fs'),vm=require('vm'),assert=require('assert/strict')
const read=file=>fs.readFileSync(file,'utf8')
const elements={},storage={}
const element=id=>elements[id]??={style:{setProperty(){}},classList:{toggle(){},add(){}},setAttribute(){},addEventListener(){}}
const env={addEventListener(){},Chess:require('./chess.js').Chess,document:{querySelector:element,documentElement:element('html'),addEventListener(){}},history:{replaceState(){}},location:{hash:'#lectii'},localStorage:{getItem:k=>storage[k],setItem:(k,v)=>storage[k]=v},scrollTo(){},matchMedia:()=>({matches:true}),setTimeout:f=>f()}
vm.runInNewContext('Math.random=()=>0;'+read('data.js')+read('practice.js')+read('app.js').replace('const Board=(el,o)=>{','const Board=(el,o)=>{globalThis.board=o;').replace("go(location.hash.slice(1)||","globalThis.api={LS,P,go,actions:()=>act,R};go(location.hash.slice(1)||"),env)
const {LS,P,go,actions,R}=env.api
const ids=LS.flatMap(l=>l.ex)
assert.equal(new Set(ids).size,400)
assert.equal(new Set(ids.map(id=>P[id].f)).size,400)
let alternatives=0
for(const l of LS){
 assert.equal(l.ex.length,50)
 go('lectii')
 actions().les(l.id)
 for(let i=0;i<10;i++){
  actions().start(i)
  for(const id of l.ex.slice(i*5,i*5+5)){
   const p=P[id],g=new env.Chess(p.f+' w - - 0 1')
   const play=u=>assert(g.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]||'q'}),id+u)
   for(const [m,branches] of Object.entries(p.alt||{})){
    play(m)
    assert.equal(g.moves().length,branches.length)
    for(const [r] of branches){
     play(r);assert(g.moves().some(s=>s.endsWith('#')));g.undo();alternatives++
    }
    g.undo()
   }
   for(const u of p.l)play(u)
   if(p.k.startsWith('m'))assert(g.in_checkmate(),id)
   for(let j=0;j<p.l.length;j+=2){
    if(j&&p.k==='e')break
    let u=p.l[j]
    assert(env.board.move(u.slice(0,2),u.slice(2,4)),id)
   }
   assert.equal(R[id]?.s,2,id)
   actions().next()
  }
  actions().sets()
 }
}
assert.equal(Object.keys(JSON.parse(storage.sahT1)).length,400)
console.log('400 positions, 80 sets, alternate replies:',alternatives)



