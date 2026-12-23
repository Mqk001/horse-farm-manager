// Draws any farm from its list of areas: {id,name,kind,x,y,w,h}, x/y/w/h in % of the plot. Same shape the real app stores.
const FARM=(()=>{const D=66,VB=[-61,-7,152,98],n=v=>v.toFixed(2),P=(x,y,z=0)=>[(x-y)*.866,(x+y)*.5-z];
const pts=a=>a.map(p=>P(...p)).map(p=>n(p[0])+','+n(p[1])).join(' '),poly=(a,f,x='')=>`<polygon points="${pts(a)}" fill="${f}"${x}/>`;
const quad=(x0,y0,x1,y1,f,x='',z=0)=>poly([[x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z]],f,x);
const oval=(cx,cy,rx,ry,f,x='')=>poly(Array.from({length:36},(_,i)=>[cx+rx*Math.cos(i*Math.PI/18),cy+ry*Math.sin(i*Math.PI/18)]),f,x);
const rnd=(i,j,k)=>{const s=Math.sin(i*127.1+j*311.7+k*74.7)*43758.5453;return s-Math.floor(s)};
const box=a=>({x0:a.x,y0:a.y*D/100,x1:a.x+a.w,y1:(a.y+a.h)*D/100});
const tree=(x,y,r,k)=>{const [a,b]=P(x,y),c=['#2c6644','#35774f','#255a3b'][Math.floor(k*3)];return `<ellipse cx="${n(a+r*.35)}" cy="${n(b+.1)}" rx="${n(r*1.05)}" ry="${n(r*.5)}" fill="#12301f" opacity=".28"/><path d="M${n(a)} ${n(b)}v${n(-r*.9)}" stroke="#5d4630" stroke-width="${n(r*.24)}"/><circle cx="${n(a)}" cy="${n(b-r*1.35)}" r="${n(r)}" fill="${c}"/><circle cx="${n(a-r*.28)}" cy="${n(b-r*1.7)}" r="${n(r*.62)}" fill="#fff" opacity=".1"/>`};
function building(b,house){const s=house?.6:.66,cx=(b.x0+b.x1)/2,cy=(b.y0+b.y1)/2,w=(b.x1-b.x0)*s/2,h=(b.y1-b.y0)*s/2,x0=cx-w,x1=cx+w,y0=cy-h,y1=cy+h,m=Math.min(w,h)*2,H=Math.min(6,Math.max(2.4,m*.36)),T=H+Math.min(6.5,m*.42),wl=house?'#efe2c8':'#f6f0e4',wd=house?'#d8c7a5':'#ddd2bd',r1=house?'#8a5a37':'#2b4a3b',r2=house?'#6c4428':'#1d3529',dr=house?'#6c4428':'#8a3b2a';let o=poly([[x0,y1],[x1,y1],[x1,y0],[x1+H*.8,y0+H*.2],[x1+H*.8,y1+H*.5],[x0+H*.5,y1+H*.5]],'#12301f',' opacity=".25"');
 if(w>=h)o+=poly([[x0,y0,H],[x1,y0,H],[x1,cy,T],[x0,cy,T]],r2)+poly([[x0,y1],[x1,y1],[x1,y1,H],[x0,y1,H]],wl)+poly([[x1,y0],[x1,y1],[x1,y1,H],[x1,cy,T],[x1,y0,H]],wd)+poly([[x0-.6,y1+.6,H-.4],[x1+.6,y1+.6,H-.4],[x1+.6,cy,T],[x0-.6,cy,T]],r1)+poly([[x1,cy-h*.32],[x1,cy+h*.32],[x1,cy+h*.32,H*.8],[x1,cy-h*.32,H*.8]],dr);
 else o+=poly([[x0,y0,H],[x0,y1,H],[cx,y1,T],[cx,y0,T]],r2)+poly([[x1,y0],[x1,y1],[x1,y1,H],[x1,y0,H]],wd)+poly([[x0,y1],[x1,y1],[x1,y1,H],[cx,y1,T],[x0,y1,H]],wl)+poly([[x1+.6,y0-.6,H-.4],[x1+.6,y1+.6,H-.4],[cx,y1+.6,T],[cx,y0-.6,T]],r1)+poly([[cx-w*.32,y1],[cx+w*.32,y1],[cx+w*.32,y1,H*.8],[cx-w*.32,y1,H*.8]],dr);
 return {s:o,top:T}}
function fence(b,put){const run=(ax,ay,bx,by)=>{const k=Math.max(2,Math.round(Math.hypot(bx-ax,by-ay)/4));for(let i=0;i<k;i++){const q=t=>[ax+(bx-ax)*t/k,ay+(by-ay)*t/k],u=q(i),v=q(i+1),l=z=>{const s=P(...u,z),e=P(...v,z);return `M${n(s[0])} ${n(s[1])}L${n(e[0])} ${n(e[1])}`},g=P(...u);put((u[0]+v[0]+u[1]+v[1])/2,`<path d="${l(1.9)}${l(1)}M${n(g[0])} ${n(g[1])}v-2.3" stroke="#f7f2e6" stroke-width=".42" fill="none"/>`)}};run(b.x0,b.y0,b.x1,b.y0);run(b.x0,b.y0,b.x0,b.y1);run(b.x1,b.y0,b.x1,b.y1);run(b.x0,b.y1,b.x1,b.y1)}
function draw(areas,{act='',sel=null}={}){const obj=[],put=(d,s)=>obj.push([d,s]),B=areas.map(a=>({a,...box(a)})),mid=b=>[(b.x0+b.x1)/2,(b.y0+b.y1)/2];
 let o=poly([[0,D],[100,D],[100,D,-5],[0,D,-5]],'#5b4634')+poly([[100,0],[100,D],[100,D,-5],[100,0,-5]],'#463526')+quad(0,0,100,D,'#5d9152');
 const hub=B.find(b=>b.a.kind==='BARN')||B.find(b=>b.a.kind==='HOUSE')||B[0],roads=[];if(hub){const [hx,hy]=mid(hub),R=1.7;roads.push([hx-R,hy,hx+R,D]);B.forEach(b=>{if(b===hub)return;const [x,y]=mid(b);roads.push([Math.min(x,hx)-R,y-R,Math.max(x,hx)+R,y+R],[hx-R,Math.min(y,hy)-R,hx+R,Math.max(y,hy)+R])})}
 roads.forEach(r=>o+=quad(r[0],r[1],r[2],Math.min(D,r[3]),'#d3c09a'));
 [...B].sort((p,q)=>p.x0+p.y0-q.x0-q.y0).forEach(b=>{const {a,x0,y0,x1,y1}=b,[cx,cy]=mid(b),w=x1-x0,h=y1-y0;let s='';
  if(a.kind==='WATER')s=oval(cx,cy,w/2,h/2,'#cbb78e')+oval(cx,cy,w/2-1,h/2-1,'#4f95a8')+oval(cx-w*.08,cy-h*.08,w*.26,h*.22,'#fff',' opacity=".16"');
  else if(a.kind==='ARENA'){s=quad(x0,y0,x1,y1,'#dcb983');for(const k of [.42,.3,.17])s+=oval(cx,cy,w*k,h*k,'none',' stroke="#c69f68" stroke-width=".5"')}
  else if(a.kind==='BARN'||a.kind==='HOUSE')s=quad(x0,y0,x1,y1,a.kind==='BARN'?'#d3c09a':'#79ab62');
  else{const c=a.kind==='PASTURE'?['#7cb163','#73a75b']:['#93be70','#8ab667'];s=quad(x0,y0,x1,y1,c[0]);for(let x=x0+4;x<x1;x+=8)s+=quad(x,y0,Math.min(x+4,x1),y1,c[1])}
  o+=`<g class="plot${sel===a.id?' on':''}"${act?` data-act="${act}" data-id="${a.id}"`:''}>${s}${sel===a.id?quad(x0,y0,x1,y1,'none',' stroke="#fff" stroke-width="1.3" stroke-linejoin="round"'):''}</g>`;
  if(['PASTURE','PADDOCK','ARENA'].includes(a.kind))fence(b,put);
  if(a.kind==='PASTURE'&&w>16&&h>12)put(x0+y0+9,tree(x0+5,y0+4.5,2.5,rnd(x0,y0,1)));
  if(a.kind==='BARN'||a.kind==='HOUSE'){const g=building(b,a.kind==='HOUSE');put(cx+cy,g.s)}});
 for(let i=0;i<17;i++)for(let j=0;j<12;j++){if(rnd(i,j,1)>.8)continue;const x=3+i*5.9+(rnd(i,j,2)-.5)*3.4,y=2.6+j*5.5+(rnd(i,j,3)-.5)*3,r=1.7+rnd(i,j,4)*1.35;if(x<2||x>98||y<2||y>D-2)continue;if(B.some(b=>x>b.x0-2.6&&x<b.x1+3&&y>b.y0-2.6&&y<b.y1+3)||roads.some(q=>x>q[0]-1.8&&x<q[2]+1.8&&y>q[1]-1.8&&y<q[3]+1.8))continue;put(x+y,tree(x,y,r,rnd(i,j,5)))}
 obj.sort((p,q)=>p[0]-q[0]);return `<svg class="farm" viewBox="${VB.join(' ')}" aria-hidden="true">${o}${obj.map(q=>q[1]).join('')}</svg>`}
// where a label sits, in % of the drawing
const spot=a=>{const b=box(a),z=a.kind==='BARN'||a.kind==='HOUSE'?building(b,a.kind==='HOUSE').top-2:0,p=P((b.x0+b.x1)/2,(b.y0+b.y1)/2,z);return [(p[0]-VB[0])/VB[2]*100,(p[1]-VB[1])/VB[3]*100]};
return {draw,spot}})();
