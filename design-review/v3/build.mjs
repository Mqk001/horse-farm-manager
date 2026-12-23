// Rebuilds index.html from src/. Run: node design-review/v3/build.mjs
import {readFileSync as r,writeFileSync as w,readdirSync} from 'node:fs';
const d=new URL('./',import.meta.url),p=f=>new URL(f,d),b=f=>'data:image/webp;base64,'+r(p(f)).toString('base64');
const img=Object.fromEntries(readdirSync(p('src/img')).filter(f=>f.endsWith('.webp')).map(f=>[f.slice(0,-5),b('src/img/'+f)]));for(const f of readdirSync(p('src/cut')).filter(f=>f.endsWith('.webp')))img['c_'+f.slice(0,-5)]=b('src/cut/'+f);for(const f of readdirSync(p('src/tok')).filter(f=>f.endsWith('.webp')))img['t_'+f.slice(0,-5)]=b('src/tok/'+f);for(const f of readdirSync(p('src/small')).filter(f=>f.endsWith('.webp')))img['s_'+f.slice(0,-5)]=b('src/small/'+f);delete img.field;
const v={CSS:r(p('src/style.css'),'utf8'),JS:(r(p('src/map.js'),'utf8')+r(p('src/app.js'),'utf8')).replace('__IMG__',()=>JSON.stringify(img)),PLUS:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14M12 5v14"/></svg>'};
w(p('index.html'),r(p('src/page.html'),'utf8').replace(/\{\{(\w+)\}\}/g,(_,k)=>v[k]));
