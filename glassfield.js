// Glassfield: original game controller for the Battle.training simulator.
// Route-field navigation and stable objective assignment.
const F=65536, TURN=4096, TAU=2*Math.PI;
let R,M,S,O,fields,goals,mem,assign,lastPlan;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const norm=a=>((a+2048)&4095)-2048;
const ang=(x,y)=>Math.round(Math.atan2(y,x)*TURN/TAU)&4095;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function cell(x,y){return clamp(Math.floor(y/F),0,M.height-1)*M.width+clamp(Math.floor(x/F),0,M.width-1)}
function center(k){return [(k%M.width+.5)*F,(Math.floor(k/M.width)+.5)*F]}
function pass(k){return k>=0&&k<M.terrain.length&&(R.terrainSpeed[M.terrain[k]]||0)>0}
function neighbors(k){let a=[];if(k%M.width>0)a.push(k-1);if(k%M.width<M.width-1)a.push(k+1);if(k>=M.width)a.push(k-M.width);if(k<M.width*(M.height-1))a.push(k+M.width);return a}
function field(tx,ty){
 const N=M.width*M.height,d=new Float32Array(N);d.fill(1e9);let root=cell(tx,ty);
 if(!pass(root)){let bd=1e20;for(let k=0;k<N;k++)if(pass(k)){let c=center(k),v=(c[0]-tx)**2+(c[1]-ty)**2;if(v<bd){bd=v;root=k}}}
 const keys=[],vals=[];
 function push(k,v){let i=keys.length;keys.push(k);vals.push(v);while(i){let j=(i-1)>>1;if(vals[j]<=v)break;keys[i]=keys[j];vals[i]=vals[j];i=j}keys[i]=k;vals[i]=v}
 function pop(){let k=keys[0],v=vals[0],q=keys.pop(),z=vals.pop();if(keys.length){let i=0;while(2*i+1<keys.length){let j=2*i+1;if(j+1<keys.length&&vals[j+1]<vals[j])j++;if(vals[j]>=z)break;keys[i]=keys[j];vals[i]=vals[j];i=j}keys[i]=q;vals[i]=z}return [k,v]}
 d[root]=0;push(root,0);
 while(keys.length){let [k,v]=pop();if(v>d[k]+1e-4)continue;for(let n of neighbors(k)){if(!pass(n))continue;let speed=R.terrainSpeed[M.terrain[n]],nv=v+F/speed+.004*Math.abs(M.heights[k]-M.heights[n]);if(nv<d[n]-1e-5){d[n]=nv;push(n,d[n])}}}
 return d
}
function clear(x,y,X,Y){
 let len=Math.hypot(X-x,Y-y),n=Math.max(1,Math.ceil(len/F*2));
 for(let j=1;j<=n;j++){let xx=x+(X-x)*j/n,yy=y+(Y-y)*j/n;if(xx<0||yy<0||xx>=M.width*F||yy>=M.height*F||!pass(cell(xx,yy)))return false}return true
}
function plan(o){
 let units=o.units.filter(u=>u.alive), best=-1e30, sol=[],cur=[],cnt=Array(O.length).fill(0);
 function rec(i,s){
  if(i===units.length){let bonus=0;for(let j=0;j<O.length;j++)if(cnt[j])bonus+=O[j].weight*34+(cnt[j]>1?O[j].weight*6:0);if(s+bonus>best){best=s+bonus;sol=cur.slice()}return}
  let u=units[i],k=cell(u.x,u.y);
  for(let j=0;j<O.length;j++){let d=fields[j][k];if(d>1e8)continue;let v=O[j].weight*(u.kind==="apc"?9:4)-d*(u.kind==="mbt"?.8:.55)-(cnt[j]>1?25:0)+(assign[u.id]===j?7:0);cnt[j]++;cur.push(j);rec(i+1,s+v);cur.pop();cnt[j]--}
 }
 rec(0,0);for(let i=0;i<units.length;i++)assign[units[i].id]=sol[i]??0;lastPlan=o.tick;
}
function way(u,j){
 let obj=O[j],k=cell(u.x,u.y),d=fields[j],best=k;
 for(let n of neighbors(k))if(d[n]<d[best])best=n;
 if(clear(u.x,u.y,obj.x,obj.y))return [obj.x,obj.y];
 // Follow the distance field, smoothing only unobstructed segments.
 let next=best;
 for(let i=0;i<5;i++){let b=next;for(let n of neighbors(next))if(d[n]<d[b])b=n;if(b===next)break;let c=center(b);if(!clear(u.x,u.y,c[0],c[1]))break;next=b}
 return center(next)
}
function move(u,g,o,order){
 let spec=R.units[u.kind], dx=g[0]-u.x,dy=g[1]-u.y, want=ang(dx,dy),delta=norm(want-u.heading);
 const state=mem[u.id]??(mem[u.id]={b:0,turn:0});
 state.b=u.blocked?state.b+1:Math.max(0,state.b-1);
 if(state.b>5&&state.turn<o.tick){state.turn=o.tick+18;state.sign=((u.id+o.tick)&1)?1:-1}
 if(state.turn>o.tick){order.throttle=-Math.round(F*.6);order.steer=state.sign*F;return}
 // Reject headings leading through blocked cells or a stationary friendly hull.
 let best=null,bd=1e20;
 for(let off of [0,256,-256,512,-512,768,-768,1024,-1024]){
  let a=(want+off)&4095,rad=a*TAU/TURN,X=u.x+Math.cos(rad)*F*1.35,Y=u.y+Math.sin(rad)*F*1.35;
  if(!clear(u.x,u.y,X,Y))continue;
  let v=Math.abs(off)+.3*Math.abs(norm(a-u.heading));
  for(let f of o.units)if(f.alive&&f.id!==u.id&&Math.hypot(X-f.x,Y-f.y)<(R.units[f.kind].radius+spec.radius)*.95)v+=750;
  if(v<bd){bd=v;best=a}
 }
 if(best===null){order.steer=F;order.throttle=0;return}
 delta=norm(best-u.heading);order.steer=clamp(Math.round(delta/spec.turnRate*F),-F,F);
 order.throttle=Math.abs(delta)>650?0:Math.round(F*(Math.abs(delta)>300?.45:1));
 if(Math.hypot(dx,dy)<F*1.2)order.throttle=0;
}
globalThis.controller={
 draft(h){let a=["mbt","apc","apc","scout"];return a.every(k=>h.draft.roster.includes(k))&&a.reduce((s,k)=>s+h.draft.costs[k],0)<=h.draft.budget?a:undefined},
 hello(h){R=h.rules;M=h.map;S=h.side;O=h.objectives;fields=O.map(q=>field(q.x,q.y));assign={};mem={};lastPlan=-1e4},
 tick(o){
 if(o.tick-lastPlan>=100||lastPlan<0)plan(o);
 let out=[];
 for(let u of o.units){if(!u.alive)continue;let spec=R.units[u.kind],gun=spec.gun,order={id:u.id},j=assign[u.id]??0,obj=O[j],goal=way(u,j),target=null,rank=-1e20;
 for(let c of o.contacts){if(c.kind==="drone"&&!gun.antiAir)continue;let d=dist(u,c),v=-d/F+(c.kind==="artillery"?6:c.kind==="missile"?4:0)+10*(1-c.hpFrac/F);if(d<=gun.maxRange)v+=25;if(v>rank){rank=v;target=c}}
 let inside=dist(u,obj)<obj.radius*.78,hold=inside;
 if(target&&gun.mode==="direct"){
  let d=dist(u,target),a=target.heading*TAU/TURN,t=Math.min(12,d/(gun.shellSpeed||F)),x=Math.round(target.x+Math.cos(a)*target.speed*t),y=Math.round(target.y+Math.sin(a)*target.speed*t);
  order.aimAt=[x,y];let friendly=false;
  for(let f of o.units)if(f.alive&&f.id!==u.id){let dx=x-u.x,dy=y-u.y,q=((f.x-u.x)*dx+(f.y-u.y)*dy)/(dx*dx+dy*dy||1);if(q>0&&q<1&&Math.hypot(f.x-u.x-q*dx,f.y-u.y-q*dy)<R.units[f.kind].radius+F*.2)friendly=true}
  if(d<gun.maxRange*.99&&d>=gun.minRange&&u.reload===0&&u.ammo!==0&&!friendly&&Math.abs(norm(ang(x-u.x,y-u.y)-u.turret))<=gun.aimTolerance){order.fire=[x,y];hold=true}
  if(u.kind==="mbt"&&d<gun.maxRange*.83&&u.reload<8)hold=true;
 }
 if(o.canMove&&!hold)move(u,goal,o,order);out.push(order)
 }return {units:out}
 }
};
