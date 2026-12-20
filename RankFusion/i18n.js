// ランクブレイカー: ことばの切りかえ（日本語 / かんたんなにほんご / English）
// しくみは TreasureCraft2/i18n.js と同じ：ゲームのコードは日本語のまま。画面に出た日本語の文を、辞書（i18n-dict.js の I18N_DICT）で引いて置きかえる。
//   ・辞書の見出しは日本語の文そのまま。{0} {1} は入れかわる部分（数・名前。名前は再帰で訳す）、{0#} は数だけ
//   ・タグがまざる文は、コード側で tr(`…`) を通してから innerHTML に入れる
//   ・人の名前など訳さない所は class="notr"。訳がない文は I18N.miss にたまる
//   ・言語を変えたら読みこみ直す（設定はタイトルからだけ開けるので、対戦の途中では変わらない）
'use strict';
const LANG_KEY='rankBreakerLang',LANGS=['ja','ja_easy','en'];
const LANG=(()=>{try{const v=localStorage.getItem(LANG_KEY);return LANGS.includes(v)?v:'ja';}catch(e){return'ja';}})();
const LANG_LABEL={ja:'日本語',ja_easy:'かんたんなにほんご',en:'English'};
const HAS_JA=/[぀-ヿ㐀-鿿！-～「」『』・…]/;
const I18N={exact:new Map(),tpl:[],cache:new Map(),miss:new Set(),outs:new Set()};
function setLang(l){try{localStorage.setItem(LANG_KEY,l);sessionStorage.setItem('rankBreakerOpenSet','1');}catch(e){}location.reload();}
(function build(){
  if(LANG==='ja')return;
  const col=LANG==='en'?2:1;
  for(const e of I18N_DICT){
    const ja=e[0],v=e[col]==null?(col===1?ja.replace(/#\}/g,'}'):null):e[col];if(v===null)continue;
    I18N.exact.set(ja,v);
    if(/\{\d#?\}/.test(ja)){
      const ks=[...ja.matchAll(/\{(\d)(#?)\}/g)];
      const re=new RegExp('^'+ja.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\\\{\d#\\\}/g,'(\\d+)').replace(/\\\{\d\\\}/g,'([\\s\\S]+?)')+'$');
      I18N.tpl.push({re,idx:ks.map(m=>+m[1]),out:v,len:ja.replace(/\{\d#?\}/g,'').length+ks.filter(m=>m[2]).length*.5});
    }
  }
  I18N.tpl.sort((a,b)=>b.len-a.len);   // 決まった文字の多い（くわしい）見出しを先に
})();
const trArg=a=>HAS_JA.test(a)?tr(a):a;
const trOut=s=>{I18N.outs.add(s);return s;};
function tr(s){
  if(LANG==='ja'||!s||!HAS_JA.test(s)||I18N.outs.has(s))return s;   // 訳した後の文（かんたんなにほんご）はそのまま
  let c=I18N.cache.get(s);if(c!==undefined)return c;
  c=I18N.exact.get(s);
  if(c===undefined){const t=s.trim();if(t!==s&&t)c=s.replace(t,()=>tr(t));}
  if(c===undefined){const m=s.match(/^(あなた|あいて)：([\s\S]+)$/);if(m)c=tr(m[1])+(LANG==='en'?': ':'：')+tr(m[2]);}   // きろくの「だれが：なにをした」
  if(c===undefined)for(const t of I18N.tpl){
    const m=s.match(t.re);if(!m)continue;
    const a=[];t.idx.forEach((n,i)=>{a[n]=m[i+1];});
    c=t.out.replace(/\{(\d)\}/g,(_,n)=>trArg(a[+n]));break;
  }
  if(c===undefined){c=s;I18N.miss.add(s);}
  if(I18N.cache.size>6000)I18N.cache.clear();
  I18N.cache.set(s,c);I18N.outs.add(c);return c;
}
// せまい所（カードの名前・スキル名・アイテムの説明）は、長さに合わせて文字を小さくする。幅は「全角＝1」で数える
const emLen=s=>{let n=0;for(const ch of s)n+=/[ -~]/.test(ch)?(/[ilIjtf.,' 1]/.test(ch)?.36:/[mwMW]/.test(ch)?.88:.6):1;return n;};
function trFit(el){
  const k=el.closest('.pkf .nm b');   // パックの名前（太い字なので、ふつうの字の1.3倍の幅）
  if(k){const m=emLen(k.textContent.trim())*(LANG==='en'?1.3:1);if(m>6.6)k.style.setProperty('font-size',`calc(var(--pw)*${(.13*6.6/m).toFixed(4)})`,'important');return;}
  const p=el.closest('.card .rib span,.card .skr .skl,.card .itx,.card .exl span');if(!p)return;
  const n=emLen(p.textContent.trim());let f=0;
  if(p.matches('.itx'))f=n>21?Math.max(.066,.095*Math.sqrt(21/n)):0;
  else if(p.matches('.skl')){const m=p.parentElement.children.length>1?5.6:11.5;f=n>m?.068*m/n:0;}
  else if(p.matches('.rib span')){const u=p.closest('.k-unit'),m=u?8.6:9,b=u?.082:.088;f=n>m?b*m/n:0;}
  else f=n>9?.085*9/n:0;
  if(f)p.style.fontSize=`calc(var(--w)*${f.toFixed(4)})`;
}
const I18N_SKIP=el=>el&&el.closest&&el.closest('script,style,.notr,.fgl-tut-layer');
function trNode(n){
  if(n.nodeType===3){
    const s=n.data,p=n.parentElement;if(!HAS_JA.test(s)||I18N_SKIP(p)||p&&p.tagName==='TEXTAREA')return;
    const o=tr(s);if(o!==s)n.data=o;
    if(p)trFit(p);return;
  }
  if(n.nodeType!==1||I18N_SKIP(n))return;
  for(const a of['placeholder','title'])if(n.hasAttribute(a)){const v=n.getAttribute(a);if(HAS_JA.test(v)){const o=tr(v);if(o!==v)n.setAttribute(a,o);}}
  if(n.tagName!=='TEXTAREA')for(const c of[...n.childNodes])trNode(c);
}
(function start(){
  if(LANG==='ja')return;
  const R=document.documentElement;
  R.lang=LANG==='en'?'en':'ja';R.classList.add(LANG==='en'?'lang-en':'lang-easy');
  if(LANG==='en')document.title='Rank Breaker | Merge card battle - Fun & Growth Lab';
  trNode(document.body);
  new MutationObserver(l=>{for(const m of l){if(m.type==='childList')m.addedNodes.forEach(trNode);else trNode(m.target);}})
    .observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['placeholder','title']});
})();
