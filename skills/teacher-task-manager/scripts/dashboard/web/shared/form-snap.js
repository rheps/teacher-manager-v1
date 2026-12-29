// What one press or one drag on a form picks. P = {w,h,words:[[t,x0,y0,x1,y1,color]],V:[[x,y0,y1]],H:[[y,x0,x1]]}
(function(g){
const SIGN=/^[\(（\[]?\s*(인|印|서명|날인|직인|서명 ?또는 ?인|싸인|사인)\s*[\)）\]]?\.?$/, TICK=/^[□☐▢◻❑❏]$/, UNIT=/^(년|월|일)[\s.,)]*$/, HOLD=/[○●◯ㅇ△▲□_]{2,}|^[○◯△]$|O{2,}|0{3,}/;
const tidy=s=>{ s=s.replace(/(^|\s)([가-힣])\s([가-힣])(?=\s|$)/g,'$1$2$3'); const n=(s.match(/\(/g)||[]).length-(s.match(/\)/g)||[]).length; return n>0&&s.length>6?s+')':s; };
const clean=s=>tidy(s.replace(/^[\s:：()（）\[\]※*•·\-–,.ㆍ■□○◦▶]+|[\s:：()（）\[\],.ㆍ]+$/g,'').replace(/\s+/g,' '));
const joinK=W=>{ // letters set far apart ("성      명") become one word
  let o=''; W.forEach((w,i)=>{const p=W[i-1]; if(p){const same=Math.abs(p[2]-w[2])<3; const single=p[0].length===1&&w[0].length===1; o+= (same&&single)?'':' ';} o+=w[0];}); return clean(o)};
function cellAt(P,x,y){
  let L=null,R=null,T=null,B=null; const e=.8;
  for(const [v,a,b] of P.V) if(y>a-e&&y<b+e){ if(v<=x&&(L===null||v>L))L=v; if(v>x&&(R===null||v<R))R=v; }
  for(const [h,a,b] of P.H) if(x>a-e&&x<b+e){ if(h<=y&&(T===null||h>T))T=h; if(h>y&&(B===null||h<B))B=h; }
  const table=L!==null&&R!==null&&T!==null&&B!==null;
  return {x0:L===null?P.m[0]:L,x1:R===null?P.m[2]:R,y0:T===null?P.m[1]:T,y1:B===null?P.m[3]:B,table};
}
const inside=(P,C)=>P.words.filter(w=>{const cx=(w[1]+w[3])/2,cy=(w[2]+w[4])/2;return cx>C.x0-1&&cx<C.x1+1&&cy>C.y0-1&&cy<C.y1+1});
const key=C=>[C.x0,C.y0,C.x1,C.y1].map(v=>Math.round(v)).join();
const text=(P,C)=>joinK(inside(P,C));
const TINT=c=>{const r=c>>16,g=c>>8&255,b=c&255;return Math.max(r,g,b)-Math.min(r,g,b)>70};
const sample=W=>W.length>0&&W.every(w=>TINT(w[5]))&&!/^[※*▶■□]/.test(W[0][0])&&!W.some(w=>TICK.test(w[0])); // coloured example text that somebody else replaces
function around(P,C){ // the name of an empty cell: the label left of it, else the heading over it
  const cy=(C.y0+C.y1)/2,cx=(C.x0+C.x1)/2; let c=null,at=C.x0; for(let i=0;i<4&&at-3>P.m[0]-4;i++){ c=cellAt(P,at-3,cy); if(!c.table||c.x1-c.x0>14||inside(P,c).length)break; at=c.x0; }
  const short=s=>s.length>26?'':s; let left=c&&c.table&&!sample(inside(P,c))?short(text(P,c)):''; let up='',u=C,head=null;
  for(let i=0;i<60;i++){ if(u.y0-3<P.m[1]-4)break; u=cellAt(P,cx,u.y0-3); if(!u.table)break; const t=text(P,u); if(t&&!sample(inside(P,u))){up=short(t);head=u;break;} }
  const num=/^[\d.\-\s]*$/.test(left);
  if(left&&!num&&up&&head&&Math.abs(head.x0-C.x0)<3&&Math.abs(head.x1-C.x1)<3&&[head.x0-3,head.x1+3].every(x=>{const n=cellAt(P,x,(head.y0+head.y1)/2),w=inside(P,n);return n.table&&w.length&&label(n,w)&&Math.abs(n.y0-head.y0)<2})&&label(head,inside(P,head))) return {name:left+' '+up,list:false};
  if(left&&!num) return {name:left,list:false};
  if(up&&!left&&head&&Math.abs(head.x0-C.x0)<3&&Math.abs(head.x1-C.x1)<3){ // a table with names on both sides: 1회차 x 2순위
    let a=C.x0; for(let i=0;i<30&&a-3>P.m[0]-4;i++){ const l=cellAt(P,a-3,cy); if(!l.table)break; const w=inside(P,l); if(w.length&&!sample(w)){ const n=text(P,l); if(!/^[\d.\-\s]*$/.test(n)&&n.length<14&&a<C.x0) return {name:n+' '+up,list:false}; break; } a=l.x0; } }
  if(up){ return {name:up,list:true}; }
  return {name:left||'',list:false};
}
function column(P,C){ // the other empty cells of the same column
  const o=[C]; for(const d of [-1,1]){ let u=C; for(let i=0;i<80;i++){ const y=d<0?u.y0-3:u.y1+3; if(y<P.m[1]||y>P.m[3])break; const n=cellAt(P,(C.x0+C.x1)/2,y); if(!n.table||Math.abs(n.x0-C.x0)>2||Math.abs(n.x1-C.x1)>2||inside(P,n).length&&!sample(inside(P,n)))break; o.push(n); u=n; } }
  return o.sort((a,b)=>a.y0-b.y0);
}
const kindOf=n=>/서명|날인|\(인\)/.test(n)?'서명':/생년월일|일자|날짜|년월일|일시/.test(n)?'날짜':'짧은 글';
const box=C=>[C.x0+1.6,C.y0+1.6,C.x1-1.6,C.y1-1.6];
function emptyCell(P,C){ const a=around(P,C),cs=a.list?column(P,C):[C]; return {boxes:cs.map(box),name:a.name,kind:C.y1-C.y0>70&&!a.list?'긴 글':kindOf(a.name),how:a.list?'열':'칸'}; }
function words(P,C,row,hit){ // printed words that somebody else replaces: the phrase that was pressed
  const i=row.indexOf(hit); let a=i,b=i; while(a>0&&row[a][1]-row[a-1][3]<9)a--; while(b<row.length-1&&row[b+1][1]-row[b][3]<9)b++;
  const R=row.slice(a,b+1); return {boxes:[[R[0][1]-1.5,Math.min(...R.map(w=>w[2]))-1,R[R.length-1][3]+1.5,Math.max(...R.map(w=>w[4]))+1]],name:(C.table&&around(P,C).name)||joinK(R),kind:'짧은 글',how:'글자'};
}
const BOXES=/^[□☐▢◻❑❏☑☒]$/;
function title(P,C,row,w){ // the title of the form: a centred line outside a table, in larger letters than the page has, or else the first line with no gap in it
  if(C.table) return false; const H=q=>q[4]-q[2],s=P.words.map(H).sort((a,b)=>a-b),mean=s[s.length>>1],last=row[row.length-1],at=(row[0][1]+last[3])/2;
  if(Math.min(Math.abs(at-P.w/2),Math.abs(at-(P.m[0]+P.m[2])/2))>6) return false; if(H(w)>mean*1.25) return true;
  return !P.words.some(q=>q[4]<=row[0][2])&&row.every((q,i)=>!i||q[1]-row[i-1][3]<H(q)*1.5);
}
const mid=w=>(w[2]+w[4])/2, line=(P,C,w)=>inside(P,C).filter(q=>Math.abs(mid(q)-mid(w))<(w[4]-w[2])*.5+1).sort((a,b)=>a[1]-b[1]);
function option(L,i){ let n=[]; for(let k=i+1;k<L.length;k++){ if(BOXES.test(L[k][0])||(n.length&&L[k][1]-L[k-1][3]>11))break; n.push(L[k]); } return joinK(n); }
function ticks(P,C,w){ // the choices that belong together: every tick box of the cell, or of the line
  const all=inside(P,C).filter(q=>BOXES.test(q[0])); let T=line(P,C,w).filter(q=>BOXES.test(q[0]));
  if(C.table){ const a=Math.min(...all.map(mid)),b=Math.max(...all.map(mid)); const lone=inside(P,C).some(q=>mid(q)>a-2&&mid(q)<b+2&&!all.some(z=>Math.abs(mid(z)-mid(q))<6)); if(!lone) T=all; }
  const one=q=>{const s=Math.min(q[3]-q[1],q[4]-q[2])/2+1,cx=(q[1]+q[3])/2,cy=mid(q);return [cx-s,cy-s,cx+s,cy+s]};
  const o=T.map(q=>{const L=line(P,C,q);return option(L,L.indexOf(q))}); const L=line(P,C,w),f=L.findIndex(q=>BOXES.test(q[0]));
  const before=!C.table&&f>0?joinK(L.slice(Math.max(0,f-3),f)):''; const n=C.table?around(P,C).name:before;
  return {boxes:T.map(one),options:o,name:n||before||o[0]||'',kind:'체크',how:'체크'};
}
function choice(P,C,row,x){ // ( 질병, 생리, 기타 ) or 가정 방문 / 전화 연락 / 기타: one of the printed words is circled
  const S=[]; row.forEach(w=>{ const g=c=>/[ -~ㆍ·]/.test(c)?.5:1,cw=(w[3]-w[1])/[...w[0]].reduce((a,c)=>a+g(c),0); let at=w[1]; if(S.length)S.push([' ',S[S.length-1][2],w[1],w]); [...w[0]].forEach(c=>{const e=at+g(c)*cw;S.push([c,at,e,w]);at=e}); });
  const str=S.map(s=>s[0]).join(''); const at=S.findIndex(s=>x>=s[1]&&x<=s[2]); if(at<0)return null;
  let a=0,b=str.length; const l=str.lastIndexOf('(',at),r=str.indexOf(')',at); if(l>=0&&r>0&&str.lastIndexOf(')',at-1)<l&&str.indexOf('(',at+1)!==-1?str.indexOf('(',at+1)>r||true:l>=0&&r>0&&str.lastIndexOf(')',at-1)<l){a=l+1;b=r;} else if(!C.table) return null;
  const part=str.slice(a,b),sep=/\s*[,\/ㆍ·]\s*/; const O=part.split(sep).map(s=>s.trim()).filter(Boolean); if(O.length<2||/등\)?$/.test(part.trim())||(O.length===2&&!/^(남|여|유|무|예|아니오|O|X|찬성|반대|동의|미동의|동의함|참가|불참)$/.test(O[0]))||O.some(o=>o.length>9)||/\d{2,}/.test(part)||/[~:]\s*\S/.test(part)) return null;
  let p=a; const boxes=O.map(o=>{const i=str.indexOf(o,p);p=i+o.length;const q=S.slice(i,p);return [q[0][1]-2,Math.min(...q.map(z=>z[3][2]))-1,q[q.length-1][2]+2,Math.max(...q.map(z=>z[3][4]))+1]});
  const names=O.map(o=>o.replace(/[:：]$/,'')); return {boxes,options:names,name:(C.table&&around(P,C).name)||names.join('·'),kind:'고르기',how:'고르기'};
}
const CLOSE=/^(학년|반|번|년|월|일|명|원|장|귀하|교시|시간|회|점|고등학교|중학교|초등학교|학교|\)|\((인|서명|시|도))/, OPEN=/([:：(（)\]]|^20|번호|성명|이름|소속|주소|연락처|직위|학교|담당자|명)$/;
function label(C,W){ // a heading cell: one or two short centred lines, no colon and no bracket left open
  const l=Math.min(...W.map(w=>w[1]))-C.x0,r=C.x1-Math.max(...W.map(w=>w[3])),s=W.map(w=>w[0]).join(''); if(/^\([^()]*\)$/.test(s)) return false; return Math.abs(l-r)<Math.max(6,(C.x1-C.x0)*.12)&&s.length<34&&!/[:：]$/.test(s)&&!/\(\s*\)/.test(s)&&!W.some(w=>/^(년|월|일|학년|반|번)$/.test(w[0]))&&!HOLD.test(s)&&!/^\d+$/.test(s);
}
function beside(P,C){ // the blank that belongs to a heading cell: right of it, else below it
  let at=C.x1; for(let i=0;i<4&&at+3<P.m[2]+4;i++){ const r=cellAt(P,at+3,(C.y0+C.y1)/2); if(!r.table)break; if(inside(P,r).length)break; if(r.x1-r.x0<14){at=r.x1;continue;} return emptyCell(P,r); }
  let u=C; for(let k=0;k<6;k++){ if(u.y1+3>P.m[3]+4)break; u=cellAt(P,(C.x0+C.x1)/2,u.y1+3); if(!u.table)break; if(!inside(P,u).length){ if(Math.abs(u.x0-C.x0)<3&&Math.abs(u.x1-C.x1)<3) return emptyCell(P,u); break; } }
  return null;
}
function snap(P,x,y,deep,loose){
  const C=cellAt(P,x,y),W=inside(P,C);
  { const near=W.filter(q=>BOXES.test(q[0])&&x>=q[1]-5&&x<=q[3]+7&&y>=q[2]-3&&y<=q[4]+3).sort((a,b)=>Math.abs((a[1]+a[3])/2-x)-Math.abs((b[1]+b[3])/2-x))[0]; if(near) return ticks(P,C,near);
    const on=W.find(q=>x>=q[1]-.5&&x<=q[3]+.5&&y>=q[2]-2&&y<=q[4]+2); if(on){ const L=line(P,C,on); let k=L.indexOf(on); while(k>0&&!BOXES.test(L[k][0])&&L[k][1]-L[k-1][3]<9)k--; if(BOXES.test(L[k][0])&&!SIGN.test(on[0])) return ticks(P,C,L[k]); } }
  if(!W.length&&(P.G||[]).some(g=>(C.x0+C.x1)/2>g[0]&&(C.x0+C.x1)/2<g[2]&&(C.y0+C.y1)/2>g[1]&&(C.y0+C.y1)/2<g[3])) return null;
  if(!W.length) return C.table&&C.x1-C.x0>7&&C.y1-C.y0>6&&(loose||!(C.y1-C.y0<11.5&&C.x1-C.x0>100)&&!(C.y1-C.y0<13&&C.x1-C.x0>300))?emptyCell(P,C):null;
  if(C.table&&/^사\s*진/.test(text(P,C))&&text(P,C).length<14) return {boxes:[box(C)],name:'사진',kind:'사진',how:'사진'};
  if(C.table&&/^(FALSE|TRUE)$/i.test(text(P,C))){ const r=cellAt(P,C.x1+3,(C.y0+C.y1)/2),n=r.table?text(P,r):''; return {boxes:[box(C)],options:[n],name:n.length>26?n.slice(0,25)+'…':n,kind:'체크',how:'체크'}; }
  if(C.table&&sample(W)){ const a=around(P,C); if(a.name){ const cs=a.list?column(P,C):[C]; return {boxes:cs.map(box),name:a.name,kind:C.y1-C.y0>40?'긴 글':kindOf(a.name),how:a.list?'열':'예시 글'}; } }
  if(!loose&&/^([※*]|예\s*[:)])/.test(W[0][0])&&!sample(W)) return null;
  if(!loose&&C.table&&!sample(W)&&!label(C,W)&&(P.G||[]).some(g=>(C.x0+C.x1)/2>g[0]&&(C.x0+C.x1)/2<g[2]&&(C.y0+C.y1)/2>g[1]&&(C.y0+C.y1)/2<g[3])) return null;
  const row=W.filter(w=>y>=w[2]-2.5&&y<=w[4]+2.5).sort((a,b)=>a[1]-b[1]);
  { const ch=choice(P,C,row,x); if(ch) return ch; }
  if(!row.length){
    if(!C.table) return null;
    if(label(C,W)){ const o=beside(P,C); if(o||!loose) return o; }
    const up=W.filter(w=>w[4]<=y),dn=W.filter(w=>w[2]>=y); const lines=new Set(W.map(w=>Math.round(mid(w)/7))).size; if(!loose&&(dn.length||lines>2)) return null; const t=up.length?Math.max(...up.map(w=>w[4]))+1.5:C.y0+1.6,b=dn.length?Math.min(...dn.map(w=>w[2]))-1.5:C.y1-1.6;
    if(b-t<9) return null; const a=around(P,C); return {boxes:[[C.x0+1.6,t,C.x1-1.6,b]],name:a.name||clean(W[0][0]),kind:'짧은 글',how:'아래'};
  }
  let hit=row.find(w=>x>=w[1]-.5&&x<=w[3]+.5); if(hit&&/^(년|월|일|학년|반|번)[\s.,)]*$/.test(hit[0])&&row.filter(w=>/^(년|월|일|학년|반|번)[\s.,)]*$/.test(w[0])).length>1){ x=hit[1]-.6; hit=null; }
  if(hit){
    const i=row.indexOf(hit),nm=k=>clean(row.slice(Math.max(0,k-2),k).map(w=>w[0]).join(' '));
    if(SIGN.test(hit[0])){ return {boxes:[[hit[1]-2,hit[2]-2,hit[3]+2,hit[4]+2]],name:(nm(i)||around(P,C).name||'')+' 서명',kind:'서명',how:'서명'}; }
    const m=hit[0].match(/[□☐▢◻❑❏]/); if(m){ const cw=(hit[3]-hit[1])/hit[0].length,k=hit[0].indexOf(m[0]); return {boxes:[[hit[1]+k*cw-1,hit[2]-1,hit[1]+(k+1)*cw+1,hit[4]+1]],name:clean(hit[0])||clean((row[i+1]||[''])[0]),kind:'체크',how:'체크'}; }
    const tint=(c=>{const r=c>>16,gg=c>>8&255,b=c&255;return Math.max(r,gg,b)-Math.min(r,gg,b)>70&&!(C.table&&false)})(hit[5]);
    const dark=W.some(w=>w!==hit&&w[5]!==hit[5]);
    if(HOLD.test(hit[0])) return {boxes:[[hit[1]-1,hit[2]-1,hit[3]+1,hit[4]+1]],name:nm(i)||around(P,C).name,kind:'짧은 글',how:'예시 글'};
    if(tint){ const S=W.filter(w=>w[5]===hit[5]); const near=S.filter(w=>C.table||Math.abs(w[2]-hit[2])<4); return {boxes:[[Math.min(...near.map(w=>w[1]))-1,Math.min(...near.map(w=>w[2]))-1,Math.max(...near.map(w=>w[3]))+1,Math.max(...near.map(w=>w[4]))+1]],name:around(P,C).name||clean(hit[0]),kind:'짧은 글',how:'예시 글'}; }
    if(deep) return null; if(!C.table) return words(P,C,row,hit);
    return beside(P,C)||words(P,C,row,hit);
  }
  if(C.table&&label(C,W)){ const o=beside(P,C); if(o||!loose) return o; }
  const a=[...row].reverse().find(w=>w[3]<=x),b=row.find(w=>w[1]>=x);
  // one press on a date takes year, month and day
  const units=row.filter(w=>UNIT.test(w[0])||/^20\s*년?$|^\d{0,4}\s*년$/.test(w[0]));
  const y0=Math.max(C.y0+.8,Math.min(...row.map(w=>w[2]))-1.5),y1=Math.min(C.y1-.8,Math.max(...row.map(w=>w[4]))+1.5);
  const gap=(p,q)=>{ const l=p?p[3]+1.5:C.table?C.x0+1.6:Math.max(C.x0,q[1]-(q[0].length<4?46:150)),r=q?q[1]-1.5:C.table?C.x1-1.6:Math.min(C.x1,p[3]+230); return r-l<5?null:[l,y0,r,y1]; };
  const U=[/^(년|월|일)[\s.,)]*$/,/^(학년|반|번)[\s.,)]*$/].find(r=>row.filter(w=>r.test(w[0])).length>1&&(b&&r.test(b[0])||a&&r.test(a[0])&&row.some(w=>r.test(w[0])&&w[1]>=x)));
  if(U){
    const gs=[]; let g=null; row.forEach((w,i)=>{ if(U.test(w[0])){ const first=/^(년|학년)/.test(w[0]); if(!g||first){g=[];gs.push(g);} g.push(i); } else if(!/^20$|^\d{0,4}$/.test(w[0])) g=null; });
    const near=gs.map(G=>({G,d:Math.min(...G.map(i=>Math.abs(row[i][1]-x)))})).sort((p,q)=>p.d-q.d)[0];
    if(near&&near.G.length>1){ const out=[]; for(const i of near.G){ const w=row[i],p=row[i-1],l=p?p[3]+1.5:Math.max(C.x0+1.6,w[1]-46),L=Math.max(l,w[1]-60); if(w[1]-1.5-L>=5)out.push([L,y0,w[1]-1.5,y1]); }
      if(out.length){ const day=/^(년|월|일)/.test(row[near.G[0]][0]); const lead=row.slice(0,near.G[0]).filter(w=>!/^20$/.test(w[0])&&!U.test(w[0])); const nm=C.table?around(P,C).name:joinK(lead.slice(-3)).replace(/^\d+\.?\s*/,''); const k=gs.indexOf(near.G);
        return {boxes:out,name:day?(gs.length>1?(nm||'날짜').replace(/\s*[~\-:：]+$/,'')+(k?' 끝':' 시작'):(C.table&&C.y1-C.y0>60?'날짜':nm||'날짜')):'학년 반 번',kind:day?'날짜':'짧은 글',how:'날짜'}; } } }
  const UNIT1=/^(년|월|일|학년|반|번)[\s.,)]*$/, own=/^\([^(),\/]{1,9}\)$/; const tail=a?(joinK(row.slice(Math.max(0,row.indexOf(a)-2),row.indexOf(a)+1)).length,row.slice(Math.max(0,row.indexOf(a)-2),row.indexOf(a)+1).map(w=>w[0]).join('')):'', br=(tail.match(/\([^()]*\)$/)||[''])[0];
  const after=a&&!SIGN.test(br)&&(own.test(br)||(!/\)$/.test(a[0])&&OPEN.test(a[0])&&!UNIT1.test(a[0]))), before=b&&(CLOSE.test(b[0])||/^\([^()]*\)$/.test(b[0]));
  if(!loose){ if(b&&/^[:：~,./]+$/.test(b[0])) return null; if(!after&&!before) return null; if(!a&&!before) return null; if(a&&!b&&!after) return null; if(a&&b&&/^\(/.test(b[0])&&!after&&b[1]-a[3]<24) return null;
    // Beside a title there is no blank, and between its words only after a bracket or a colon, or where a word would have room.
    if(title(P,C,row,b||a)&&!(a&&/[(（:：]$/.test(a[0]))&&!(b&&/^[)）]/.test(b[0]))&&(!a||!b||b[1]-a[3]<(b[4]-b[2])*2.5||a[0].length===1&&b[0].length===1)) return null; }
  const G=gap(a,b); if(!G||G[2]-G[0]<12) return null;
  let nm=''; if(a){ const i=row.indexOf(a); let s=[a]; for(let k=i-1;k>=0&&s.length<5;k--){ const d=s[0][1]-row[k][3]; if(d<14||(row[k][0].length===1&&s[0][0].length===1&&d<60))s.unshift(row[k]); else break; } nm=joinK(s); if(/(^|\s)\/\s/.test(nm))nm=clean(nm.split('/').pop())||nm; }
  const lab=C.table?around(P,C).name:''; if(!nm&&b&&!C.table)nm=clean(b[0]); if(!nm)nm=lab||clean((b||[''])[0]); else if(lab&&C.y1-C.y0<=60&&nm.length<6&&!nm.includes(lab)&&nm!==lab)nm=lab+' '+nm;
  return {boxes:[G],name:nm,kind:kindOf(nm),how:'빈자리'};
}
function drag(P,r){ // every blank inside the dragged area in one go, or a box of the dragged size
  const got=[],A=b=>(b[2]-b[0])*(b[3]-b[1]),over=(p,q)=>{const w=Math.min(p[2],q[2])-Math.max(p[0],q[0]),h=Math.min(p[3],q[3])-Math.max(p[1],q[1]);return w>0&&h>0?w*h/Math.min(A(p),A(q)):0;};
  const inR=b=>{const w=Math.min(b[2],r[2])-Math.max(b[0],r[0]),h=Math.min(b[3],r[3])-Math.max(b[1],r[1]);return w>0&&h>0&&w*h>A(b)*.55;};
  const sx=Math.max(5,(r[2]-r[0])/90),sy=Math.max(4,(r[3]-r[1])/60);
  for(let y=r[1]+2;y<r[3];y+=sy) for(let x=r[0]+2;x<r[2];x+=sx){ const s=snap(P,x,y); if(!s||s.how==='글자'||!s.boxes.some(inR)) continue; if(got.some(g=>g.boxes.some(p=>s.boxes.some(q=>over(p,q)>.5)))) continue; got.push(s); }
  if(got.length) return got; const m=pick(P,(r[0]+r[2])/2,(r[1]+r[3])/2); return [{boxes:[r],name:names(P,{boxes:[r],name:''},1)[0]||'',kind:m&&m.kind!=='고르기'?m.kind:'짧은 글',how:'직접'}];
}
function pick(P,x,y){ const s=snap(P,x,y); if(s&&s.how!=='글자') return Object.assign(s,{sure:1}); return snap(P,x,y,false,true)||s; }
function names(P,s,left){ // other names to choose from: the heading at the left, the heading above, the words around it
  const q=s.boxes[0],C=cellAt(P,(q[0]+q[2])/2,(q[1]+q[3])/2),out=[]; const add=v=>{v=clean(v||'');if(v&&v.length<27&&!out.includes(v))out.push(v);}; add(s.name);
  if(C.table){ const l=C.x0-3>P.m[0]-4?cellAt(P,C.x0-3,(C.y0+C.y1)/2):null; if(l&&l.table)add(text(P,l)); let u=C; for(let i=0;i<40;i++){ if(u.y0-3<P.m[1]-4)break; u=cellAt(P,(C.x0+C.x1)/2,u.y0-3); if(!u.table)break; const t=text(P,u); if(t){add(t);break;} } }
  const row=P.words.filter(w=>Math.abs((w[2]+w[4])/2-(q[1]+q[3])/2)<7).sort((a,b)=>a[1]-b[1]),L=row.filter(w=>w[3]<=q[0]+2),R=row.filter(w=>w[1]>=q[2]-2); add(joinK(L.slice(-2))); add(L.length?L[L.length-1][0]:''); if(!left)add(R.length?R[0][0]:''); return out.slice(0,5);
}
g.Snap={cellAt,inside,snap,pick,names,drag,text};
})(typeof window==='undefined'?module.exports:window);
