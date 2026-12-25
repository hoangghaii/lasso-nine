// Kiểm tra lõi của prototype-v3.html: node check-v3.mjs
import fs from 'node:fs';import assert from 'node:assert/strict';
const src=fs.readFileSync(new URL('prototype-v3.html',import.meta.url),'utf8').split('/*CORE-START*/')[1].split('/*CORE-END*/')[0];
const C=new Function(src+';return{World,inPoly,selfLoop,judge,area,phase,revealPlan,INK,COUNT,W,H,GAP,guideWorld,GUIDE,body,spots,gaps,inCloud,ranking,LOOKS,SLOTS,R}')();
const sq=[[0,0],[100,0],[100,100],[0,100]].map(([x,y])=>({x,y}));
assert(C.inPoly(sq,50,50)&&!C.inPoly(sq,150,50));
const p=[[0,50],[200,50],[200,200],[100,200],[100,0]].map(([x,y])=>({x,y}));
assert.equal(C.area(C.selfLoop(p)),15000);assert.equal(C.selfLoop(p.slice(0,4)),null);
assert.deepEqual(C.judge({sum:9},4),{pts:4500,streak:5,kind:'nine'});assert.equal(C.judge({sum:9},5).pts,4500);
assert.equal(C.judge({sum:10},3).pts,300);assert.equal(C.judge({sum:9,bad:true},3).pts,0);assert.equal(C.judge({sum:7},3).streak,0);
let seed=7;const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2**32};
const [p8,p9,p12]=[8,9,12].map(n=>C.revealPlan(n));
assert.deepEqual(p8.times,p9.times.slice(0,8));assert.deepEqual(p8.times,p12.times.slice(0,8));
assert.equal(p8.done,p9.times[8]);assert.equal(p9.done,p9.times[8]);assert(p9.done>1&&p9.done<1.8);assert(C.revealPlan(30).done<2.5);
console.log('đếm tới 9 mất',p9.done.toFixed(2),'giây; 8, 9 và 12 giống hệt nhau tới hết cú khựng');
const hull=q=>{q=[...q].sort((a,b)=>a.x-b.x||a.y-b.y);const h=r=>{const o=[];for(const c of r){while(o.length>1&&(o.at(-1).x-o.at(-2).x)*(c.y-o.at(-2).y)-(o.at(-1).y-o.at(-2).y)*(c.x-o.at(-2).x)<=0)o.pop();o.push(c)}o.pop();return o};return[...h(q),...h(q.reverse())]};
const per=h=>h.reduce((s,a,i)=>{const b=h[(i+1)%h.length];return s+Math.hypot(a.x-b.x,a.y-b.y)},0);
{const o=C.guideWorld(rnd),t=o.take(C.GUIDE);assert.equal(o.dots.length,C.COUNT);assert.equal(t.sum,9);assert(!t.bad)}
// Vòng đúng 9: mọi tổ hợp 3-4 mây cộng lại bằng 9, vẽ quanh các tâm mây và nới ra 60px.
const combos=(a,n,sum)=>n===0?(sum===0?[[]]:[]):a.flatMap((g,i)=>g.n>sum?[]:combos(a.slice(i+1),n-1,sum-g.n).map(z=>[g,...z]));
const grow=(h,m)=>{const pts=h.flatMap(z=>Array.from({length:12},(_,i)=>({x:z.x+m*Math.cos(i*Math.PI/6),y:z.y+m*Math.sin(i*Math.PI/6)})));return hull(pts)};
// Vòng uốn cong: đi men theo cây nối ngắn nhất giữa các mây, chừa mỗi bên 55px và không chạm mây hay gai khác.
const seg=(p,a,b)=>{const x=b.x-a.x,y=b.y-a.y,t=Math.max(0,Math.min(1,((p.x-a.x)*x+(p.y-a.y)*y)/(x*x+y*y||1)));return Math.hypot(p.x-a.x-t*x,p.y-a.y-t*y)};
const bend=(o,z)=>{const inn=[z[0]],out=z.slice(1),e=[];let L=0;while(out.length){let b=[1e9];for(const p of inn)for(const q of out){const d=Math.hypot(p.x-q.x,p.y-q.y);if(d<b[0])b=[d,p,q]}L+=b[0];e.push([b[1],b[2]]);inn.push(b[2]);out.splice(out.indexOf(b[2]),1)}
  return 2*L+2*Math.PI*55<C.INK&&[...o.groups.filter(g=>!z.includes(g)),...o.spikes].every(p=>e.every(([a,b])=>seg(p,a,b)>55))};
for(const T of[2,30,50]){let ok=0,any=0,n=0,ways=0,len=[],rad={},gap=0,pairs=0;
  for(let w=0;w<400;w++){const o=new C.World(rnd);for(o.t=0;o.t<T;o.t+=1/30)o.step(1/30);assert.equal(o.dots.length,C.COUNT);assert(o.groups.every(g=>g.n>=1&&g.n<=4)&&o.groups.filter(g=>g.n===1).length<=2);
    const good=[3,4].flatMap(m=>combos(o.groups,m,9)).map(z=>grow(z,60)).filter(p=>{const t=o.take(p);return t.sum===9&&!t.bad&&per(p)<C.INK});
    n++;ways+=good.length;any+=good.length>0||[3,4].flatMap(m=>combos(o.groups,m,9)).some(z=>bend(o,z));if(good.length){ok++;len.push(Math.min(...good.map(per)))}
    for(const g of o.groups){pairs++;gap+=o.groups.every(q=>q===g||Math.hypot(q.x-g.x,q.y-g.y)>120)}
    for(const r of[200,260,320])for(let i=0;i<20;i++){const x=r+rnd()*(C.W-2*r),y=r+rnd()*(C.H-2*r),t=o.take(Array.from({length:24},(_,i)=>({x:x+r*Math.cos(i*Math.PI/12),y:y+r*Math.sin(i*Math.PI/12)})));rad[r]=(rad[r]||0)+(t.sum===9&&!t.bad)}}
  len.sort((a,b)=>a-b);console.log(`giây ${T}: vòng tròn đều ${ok}/${n}, kể cả vòng uốn cong ${any}/${n}, trung bình ${(ways/n).toFixed(1)} cách, vòng ngắn nhất ${Math.round(len[len.length>>1])}px, mây tách rời ${(100*gap/pairs).toFixed(0)}%; khoanh bừa trúng 9:`,Object.entries(rad).map(([r,k])=>r+'px '+(k/n/20*100).toFixed(0)+'%').join(', '));assert(any/n>.98)}
{const o=new C.World(rnd);let miss=0;for(let i=0;i<200;i++){const z=[3,4].flatMap(m=>combos(o.groups,m,9))[0];if(!z){miss++;break}o.remove(o.dots.filter(d=>z.includes(d.g)));for(let j=0;j<60;j++)o.step(1/30);assert.equal(o.dots.length,C.COUNT)}assert.equal(miss,0);console.log('200 lần bắt liên tiếp: luôn còn tổ hợp 9')}
{let bad=0,all=0;for(let w=0;w<200;w++){const o=new C.World(rnd);const z=[3,4].flatMap(m=>combos(o.groups,m,9))[0];o.remove(o.dots.filter(d=>z.includes(d.g)));const n=o.dots.length;for(let i=0;i<90;i++)o.step(1/30,true);assert.equal(o.dots.length,n);
  for(let i=0;i<20;i++)o.step(1/30);assert.equal(o.dots.length,C.COUNT);for(const g of o.groups){all++;assert(g.x>=90&&g.x<=C.W-90&&g.y>=150&&g.y<=C.H-85);bad+=o.groups.some(q=>q!==g&&Math.hypot(q.x-g.x,q.y-g.y)<110)}}
  console.log('mây chạm nhau ngay sau khi bù:',(100*bad/all).toFixed(1)+'%');assert(bad/all<.03)}
{let min=1e9,wide=0,tall=0,skew=0,seen=new Set();for(const n of[1,2,3,4])for(let v=0;v<C.LOOKS;v++){const b=C.body(n,v);
  for(const[x,y]of C.spots(n,v)){let m=0;while(m<60&&Array.from({length:72},(_,i)=>i*Math.PI/36).every(a=>C.inCloud(b,x+(C.R+m)*Math.cos(a),y+(C.R+m)*Math.sin(a))))m++;min=Math.min(min,m-1)}
  const[l,q,t,d]=C.gaps(b,n);skew=Math.max(skew,Math.abs(l-q),Math.abs(t-d));tall=Math.max(tall,b.base,...b.puffs.map(([,y,k])=>k-y));
  // Múi liền kề phải chồng lên nhau, không múi nào thò xuống dưới đáy.
  b.puffs.forEach(([x,y,k],i)=>{assert(y+k<=b.base+.01);if(i){const p=b.puffs[i-1];assert(Math.hypot(x-p[0],y-p[1])<k+p[2])}});
  wide=Math.max(wide,...b.puffs.map(([x,,k])=>Math.abs(x)+k));seen.add(n+':'+b.puffs.map(p=>p.map(Math.round)).join('|'))}
  let same=0;for(const n of[1,2,3,4]){const W=49,g=Array.from({length:C.LOOKS},(_,v)=>{const b=C.body(n,v),o=[];for(let y=-90;y<=90;y+=5)for(let x=-120;x<=120;x+=5)o.push(C.inCloud(b,x,y)?1:0);return o});
    const iou=(a,b)=>{let p=0,q=0;for(let i=0;i<a.length;i++){p+=a[i]&b[i];q+=a[i]|b[i]}return p/q};for(let i=0;i<g.length;i++)for(let j=0;j<i;j++)same=Math.max(same,iou(g[i],g[j]),iou(g[i],g[j].map((_,k,a)=>a[k-k%W+W-1-k%W])))}
  console.log(`hai mây giống nhau nhất chồng khít ${(same*100).toFixed(0)}%`);
  console.log(`cụm chấm lệch tâm nhiều nhất ${skew.toFixed(1)}px; nửa bề cao lớn nhất ${tall.toFixed(0)}px`);assert(skew<=2);assert(tall<=105);assert(min>=10);assert(wide<=125);assert.equal(seen.size,C.LOOKS*4);console.log(`${seen.size} hình mây khác nhau; chấm cách mép mây ít nhất ${min}px; nửa bề ngang lớn nhất ${wide.toFixed(0)}px`)}
// Đội hình chấm cân đối: đối xứng trái phải, hàng thẳng, nằm sát giữa bề ngang mây.
{let off=[],near=1e9;for(const n of[1,2,3,4])for(let v=0;v<C.LOOKS;v++){const b=C.body(n,v),p=C.spots(n,v),l=Math.min(...b.puffs.map(([x,,k])=>x-k)),r=Math.max(...b.puffs.map(([x,,k])=>x+k)),c=n===1?p[0][0]:(p[n-1][0]+p[n-2][0])/2;off.push(Math.abs(c-(l+r)/2)/(r-l));
  if(n>1)assert(Math.abs(p[n-1][1]-p[n-2][1])<.01);if(n===3)assert(Math.abs(p[0][0]-c)<.01);if(n===4)assert(Math.abs(p[0][0]-p[2][0])<.01&&Math.abs(p[1][0]-p[3][0])<.01&&p[0][1]===p[1][1]);
  p.forEach((q,i)=>p.forEach((o,j)=>{if(j<i)near=Math.min(near,Math.hypot(q[0]-o[0],q[1]-o[1]))}))}
  const max=Math.max(...off);console.log(`cụm chấm nằm giữa bề ngang mây ở ${off.filter(o=>o<.02).length}/80 hình, lệch nhiều nhất ${(100*max).toFixed(0)}% bề ngang; hai chấm gần nhau nhất ${near.toFixed(0)}px`);assert(max<=.1);assert(near>=33)}
// Trôi mượt: giữa hai khung hình liền nhau vận tốc không được nhảy, kể cả lúc bắt đầu và ngừng vẽ.
{let jump=0,top=0;for(let w=0;w<20;w++){const o=new C.World(rnd);let old=new Map();for(let f=0;f<3600;f++){o.t=f/60;const was=o.groups.map(g=>[g,g.x,g.y]);o.step(1/60,f%300>200);const now=new Map();for(const[g,x,y]of was){const v=[(g.x-x)*60,(g.y-y)*60],p=old.get(g);now.set(g,v);top=Math.max(top,Math.hypot(...v));if(p)jump=Math.max(jump,Math.hypot(v[0]-p[0],v[1]-p[1]))}old=now}}
  console.log(`vận tốc đổi nhiều nhất giữa hai khung hình ${jump.toFixed(1)}px/giây (nhanh nhất ${top.toFixed(0)}px/giây)`);assert(jump<20)}
// Bảng xếp hạng: chỉ tính hôm nay, bỏ điểm 0 và lượt cũ không có giờ, bằng điểm thì ai trước đứng trên.
{const n=new Date(2027,0,5,15).getTime(),h=3600e3,L=[{id:'a',score:900,at:n-h},{id:'b',score:2700,at:n-2*h},{id:'c',score:9000,at:n-24*h},{id:'d',score:0,at:n},{id:'e',score:5000},{id:'f',score:900,at:n-3*h}];
assert(C.ranking(L,n).map(r=>r.id).join('')==='bfa');assert(L[0].id==='a');console.log('bảng xếp hạng: đúng thứ tự, đúng ngày')}
console.log('Mọi kiểm tra đều đạt');
