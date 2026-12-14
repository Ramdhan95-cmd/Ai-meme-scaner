const $=s=>document.querySelector(s);
const API='https://api.dexscreener.com';
const CH={solana:'Solana',bsc:'BNB Chain',ethereum:'Ethereum'};
const S={tab:'dash',chain:'all',sort:'vol',q:'',dash:null,scan:null,watchData:null,watch:[],sim:null,cache:{},open:null};

function load(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}}
function save(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
S.watch=load('ams_watch',[]);
S.sim=load('ams_sim',{cash:1000,pos:{},log:[]});
const saveSim=()=>save('ams_sim',S.sim);

const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>{const n=Number(v);return Number.isFinite(n)?n:0};

async function api(path){
  const c=new AbortController();const t=setTimeout(()=>c.abort(),12000);
  try{const r=await fetch(API+path,{signal:c.signal});if(!r.ok)throw new Error('HTTP '+r.status);return await r.json()}
  finally{clearTimeout(t)}
}

function usd(v){const n=num(v);if(!n)return '—';const a=Math.abs(n);
  if(a>=1e9)return '$'+(n/1e9).toFixed(2)+'B';
  if(a>=1e6)return '$'+(n/1e6).toFixed(2)+'M';
  if(a>=1e3)return '$'+(n/1e3).toFixed(1)+'K';
  return '$'+n.toFixed(2)}
function price(v){const n=num(v);if(!n)return '—';
  if(n>=1)return '$'+n.toLocaleString('en-US',{maximumFractionDigits:4});
  const d=Math.min(12,Math.max(4,2-Math.floor(Math.log10(n))));
  return '$'+n.toFixed(d)}
function pct(v){if(v===undefined||v===null)return '<span class="mute">—</span>';
  const n=num(v);return `<span class="${n>=0?'up':'dn'}">${n>=0?'+':''}${n.toFixed(2)}%</span>`}
function ageText(ms){if(!ms)return '—';const h=(Date.now()-ms)/36e5;
  if(h<1)return Math.max(1,Math.round(h*60))+' menit';
  if(h<48)return Math.round(h)+' jam';
  return Math.round(h/24)+' hari'}
function toast(t){const e=$('#toast');e.textContent=t;e.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove('show'),2200)}

const key=p=>p.chainId+':'+p.baseToken.address;
function best(pairs){
  const m=new Map();
  for(const p of pairs||[]){
    if(!CH[p.chainId]||!p.baseToken||!p.baseToken.address)continue;
    const k=key(p),o=m.get(k);
    if(!o||num(p.liquidity&&p.liquidity.usd)>num(o.liquidity&&o.liquidity.usd))m.set(k,p);
  }
  const out=[...m.values()];out.forEach(p=>S.cache[key(p)]=p);return out;
}

async function loadDash(){
  S.dash={loading:true};render();
  try{
    const addrs=[];
    try{
      const b=await api('/token-boosts/top/v1');
      const seen=new Set();
      for(const x of (Array.isArray(b)?b:[])){
        if(CH[x.chainId]&&x.tokenAddress&&!seen.has(x.tokenAddress)){seen.add(x.tokenAddress);addrs.push(x.tokenAddress)}
      }
    }catch(e){}
    let pairs=[];
    if(addrs.length){const d=await api('/latest/dex/tokens/'+addrs.slice(0,30).join(','));pairs=d.pairs||[]}
    if(best(pairs).length<6){
      for(const q of ['pepe','bonk','doge']){
        try{const d=await api('/latest/dex/search?q='+q);pairs=pairs.concat(d.pairs||[])}catch(e){}
      }
    }
    S.dash={items:best(pairs)};
  }catch(e){S.dash={error:true}}
  render();
}
async function doSearch(q){
  S.q=q;S.tab='scan';S.scan={loading:true};render();
  try{
    const isAddr=/^0x[a-fA-F0-9]{40}$/.test(q)||/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(q);
    const d=await api(isAddr?'/latest/dex/tokens/'+encodeURIComponent(q):'/latest/dex/search?q='+encodeURIComponent(q));
    S.scan={items:best(d.pairs)};
  }catch(e){S.scan={error:true}}
  render();
}
async function fetchByAddrs(addrs){
  const out=[];
  for(let i=0;i<addrs.length;i+=30){
    const d=await api('/latest/dex/tokens/'+addrs.slice(i,i+30).join(','));
    out.push(...(d.pairs||[]));
  }
  return best(out);
}
async function loadWatch(){
  if(!S.watch.length){S.watchData={items:[]};render();return}
  S.watchData={loading:true};render();
  try{
    const all=await fetchByAddrs([...new Set(S.watch.map(w=>w.addr))]);
    const ks=new Set(S.watch.map(w=>w.chain+':'+w.addr));
    S.watchData={items:all.filter(p=>ks.has(key(p)))};
  }catch(e){S.watchData={error:true}}
  render();
}
async function refreshSim(){
  const addrs=[...new Set(Object.values(S.sim.pos).map(o=>o.addr))];
  if(!addrs.length)return;
  try{await fetchByAddrs(addrs);if(S.tab==='sim')render()}catch(e){}
}

function risk(p){
  let s=0;const it=[];
  const add=(pts,lvl,txt)=>{s+=pts;it.push({lvl,txt})};
  const liq=num(p.liquidity&&p.liquidity.usd),mc=num(p.marketCap||p.fdv),vol=num(p.volume&&p.volume.h24);
  const ageH=p.pairCreatedAt?(Date.now()-p.pairCreatedAt)/36e5:null;
  const tx=(p.txns&&p.txns.h24)||{buys:0,sells:0};
  const ch=p.priceChange||{};
  if(liq<5000)add(30,'bad','Likuiditas sangat tipis (di bawah $5K): sulit dijual dan harga mudah dimanipulasi.');
  else if(liq<25000)add(18,'warn','Likuiditas rendah (di bawah $25K).');
  else if(liq<100000)add(6,'warn','Likuiditas sedang (di bawah $100K).');
  else add(0,'ok','Likuiditas cukup tebal ('+usd(liq)+').');
  if(mc&&liq){const r=liq/mc;
    if(r<0.02)add(15,'bad','Likuiditas hanya '+(r*100).toFixed(1)+'% dari market cap: harga bisa jatuh dalam sekali jual besar.');
    else if(r<0.05)add(7,'warn','Rasio likuiditas terhadap market cap rendah ('+(r*100).toFixed(1)+'%).');}
  if(ageH!==null){
    if(ageH<24)add(18,'bad','Pair baru berumur kurang dari 24 jam.');
    else if(ageH<24*7)add(8,'warn','Pair berumur kurang dari 7 hari.');
    else add(0,'ok','Pair sudah berumur '+ageText(p.pairCreatedAt)+'.');
  }
  if(liq&&vol/liq>25)add(10,'warn','Volume 24 jam sekitar '+Math.round(vol/liq)+'x likuiditas: indikasi pompa atau wash trading.');
  if(tx.sells===0&&tx.buys>=20)add(20,'bad','Ada '+tx.buys+' pembelian tetapi 0 penjualan dalam 24 jam: waspada honeypot.');
  else if(tx.buys>=30&&tx.sells/Math.max(1,tx.buys)<0.1)add(10,'warn','Penjualan sangat sedikit dibanding pembelian: cek apakah token bisa dijual.');
  if(num(ch.h24)>300)add(8,'warn','Naik lebih dari 300% dalam 24 jam: rawan koreksi tajam.');
  if(num(ch.h24)<-70)add(10,'bad','Turun lebih dari 70% dalam 24 jam.');
  const info=p.info||{};
  if(!((info.websites&&info.websites.length)||(info.socials&&info.socials.length)))add(5,'warn','Tidak ada website atau sosial media terdaftar di DexScreener.');
  s=Math.min(100,s);
  const level=s<25?'Rendah':s<50?'Sedang':s<75?'Tinggi':'Sangat tinggi';
  const color=s<25?'var(--g)':s<50?'var(--am)':'var(--rd)';
  return {score:s,level,color,items:it};
}
function analyst(p){
  const liq=num(p.liquidity&&p.liquidity.usd),mc=num(p.marketCap),fdv=num(p.fdv);
  const ch=p.priceChange||{},tx=(p.txns&&p.txns.h24)||{buys:0,sells:0};
  const ageH=p.pairCreatedAt?(Date.now()-p.pairCreatedAt)/36e5:null;
  const r=risk(p);let sc=50;const pts=[];
  if(liq>=250000){sc+=12;pts.push('Likuiditas '+usd(liq)+' tergolong tebal untuk token meme, slippage relatif kecil.')}
  else if(liq>=50000){sc+=5;pts.push('Likuiditas '+usd(liq)+' cukup, tetapi order besar tetap menggeser harga.')}
  else{sc-=10;pts.push('Likuiditas '+usd(liq)+' tipis, biaya masuk dan keluar posisi bisa mahal.')}
  const h1=num(ch.h1),h24=num(ch.h24);
  if(h24>0&&h1>=0){sc+=8;pts.push('Momentum naik: '+h24.toFixed(1)+'% dalam 24 jam dan searah di 1 jam terakhir.')}
  else if(h24>0){sc+=1;pts.push('Naik '+h24.toFixed(1)+'% dalam 24 jam, tetapi 1 jam terakhir turun '+Math.abs(h1).toFixed(1)+'%: ada tanda pelemahan.')}
  else if(h1>0){sc+=2;pts.push('Turun '+Math.abs(h24).toFixed(1)+'% dalam 24 jam, namun 1 jam terakhir mulai memantul.')}
  else{sc-=8;pts.push('Tren turun di 24 jam maupun 1 jam terakhir.')}
  const tot=tx.buys+tx.sells;
  if(tot>0){const br=tx.buys/tot;
    if(br>=0.55){sc+=5;pts.push('Tekanan beli dominan: '+tx.buys+' beli berbanding '+tx.sells+' jual.')}
    else if(br<=0.4){sc-=5;pts.push('Tekanan jual dominan: '+tx.sells+' jual berbanding '+tx.buys+' beli.')}
    else pts.push('Beli dan jual relatif seimbang ('+tx.buys+' berbanding '+tx.sells+').');}
  if(mc&&fdv&&fdv/mc>1.5){sc-=4;pts.push('FDV '+usd(fdv)+' jauh di atas market cap '+usd(mc)+': masih banyak suplai yang belum beredar.')}
  else if(mc||fdv)pts.push('Valuasi '+usd(mc||fdv)+(mc?' (market cap).':' (FDV).'));
  if(ageH!==null){
    if(ageH>=24*30){sc+=6;pts.push('Sudah bertahan lebih dari sebulan, sinyal komunitas yang lebih matang.')}
    else if(ageH<24){sc-=6;pts.push('Baru diluncurkan, riwayat harga belum cukup untuk dinilai.')}
  }
  sc-=Math.round(r.score*0.4);
  sc=Math.max(0,Math.min(100,Math.round(sc)));
  const verdict=sc>=65?'Layak dipantau':sc>=45?'Netral, tunggu konfirmasi':'Hindari atau sangat berhati-hati';
  const color=sc>=65?'var(--g)':sc>=45?'var(--am)':'var(--rd)';
  return {score:sc,verdict,color,pts};
}
