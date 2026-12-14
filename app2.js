function card(p){
  const ch=p.priceChange||{};
  return `<button class="card" data-k="${esc(key(p))}">
    <div class="av">${esc((p.baseToken.symbol||'?').slice(0,1).toUpperCase())}</div>
    <div><div class="sym">${esc(p.baseToken.symbol)}<span class="tag">${esc(CH[p.chainId])}</span></div>
    <div class="nm">${esc(p.baseToken.name)}</div>
    <div class="meta"><span>Vol <b>${usd(p.volume&&p.volume.h24)}</b></span><span>Liq <b>${usd(p.liquidity&&p.liquidity.usd)}</b></span><span>MC <b>${usd(p.marketCap||p.fdv)}</b></span></div></div>
    <div class="rt"><div>${price(p.priceUsd)}</div><div>${pct(ch.h24)}</div></div></button>`;
}
function listHTML(st,empty,sorter){
  if(!st||st.loading)return '<div class="state">Memuat data…</div>';
  if(st.error)return '<div class="state">Gagal memuat data. Periksa koneksi lalu coba lagi.<br><button class="btn" data-act="retry">Coba lagi</button></div>';
  let a=st.items.filter(p=>S.chain==='all'||p.chainId===S.chain);
  if(!a.length)return `<div class="state">${empty}</div>`;
  if(sorter)a=sorter(a.slice());
  return a.map(card).join('');
}
function viewDash(){
  const st=S.dash;let h='';
  if(st&&st.items){
    const a=st.items.filter(p=>S.chain==='all'||p.chainId===S.chain);
    const tv=a.reduce((s,p)=>s+num(p.volume&&p.volume.h24),0);
    const up=a.filter(p=>num(p.priceChange&&p.priceChange.h24)>0).length;
    h+=`<div class="tiles"><div><span>Token</span><b>${a.length}</b></div><div><span>Volume 24 jam</span><b>${usd(tv)}</b></div><div><span>Naik 24 jam</span><b>${up}/${a.length}</b></div></div>`;
  }
  const sorts=[['vol','Volume'],['up','Naik'],['new','Terbaru']];
  h+=`<div class="sub"><span class="mu">Token yang sedang ramai</span>${sorts.map(s=>`<button class="chip ${S.sort===s[0]?'on':''}" data-sort="${s[0]}">${s[1]}</button>`).join('')}</div>`;
  const sorter=a=>a.sort((x,y)=>S.sort==='up'?num(y.priceChange&&y.priceChange.h24)-num(x.priceChange&&x.priceChange.h24):S.sort==='new'?num(y.pairCreatedAt)-num(x.pairCreatedAt):num(y.volume&&y.volume.h24)-num(x.volume&&x.volume.h24));
  return h+listHTML(st,'Tidak ada token untuk jaringan ini.',sorter);
}
function viewScan(){
  if(!S.scan)return '<div class="state">Ketik nama token atau tempel contract address di kolom pencarian, lalu tekan Cari.</div>';
  return `<div class="sub"><span class="mu">Hasil untuk “${esc(S.q)}”</span></div>`+listHTML(S.scan,'Token tidak ditemukan. Periksa ejaan atau contract address.');
}
function viewWatch(){
  return listHTML(S.watchData,'Watchlist masih kosong. Buka sebuah token lalu tap ★.');
}
function simTotals(){
  let val=0;
  for(const [k,o] of Object.entries(S.sim.pos)){const p=S.cache[k];val+=o.qty*(p?num(p.priceUsd):o.cost/Math.max(o.qty,1e-12)*1)}
  return {val,eq:S.sim.cash+val};
}
function viewSim(){
  const t=simTotals(),pl=t.eq-1000;
  let h=`<div class="tiles"><div><span>Saldo virtual</span><b>${usd(S.sim.cash)}</b></div><div><span>Nilai posisi</span><b>${usd(t.val)}</b></div><div><span>Total P/L</span><b class="${pl>=0?'up':'dn'}">${pl>=0?'+':'-'}${usd(Math.abs(pl))}</b></div></div>`;
  const ps=Object.entries(S.sim.pos);
  h+=`<div class="sub"><span class="mu">Posisi terbuka</span></div>`;
  if(!ps.length)h+='<div class="state">Belum ada posisi. Buka token, lalu tap BUY untuk mencoba.</div>';
  for(const [k,o] of ps){
    const p=S.cache[k],pr=p?num(p.priceUsd):0,v=o.qty*pr,pn=o.cost?(v-o.cost)/o.cost*100:0;
    h+=`<button class="card" data-k="${esc(k)}"><div class="av">${esc((o.sym||'?').slice(0,1).toUpperCase())}</div><div><div class="sym">${esc(o.sym)}<span class="tag">${esc(CH[o.chain]||o.chain)}</span></div><div class="meta"><span>Modal <b>${usd(o.cost)}</b></span><span>Nilai <b>${pr?usd(v):'—'}</b></span></div></div><div class="rt">${pr?pct(pn):'—'}</div></button>`;
  }
  if(S.sim.log.length){
    h+=`<div class="blk"><h3>Riwayat</h3><div class="log">${S.sim.log.slice(0,15).map(l=>`<div><span>${esc(l.a)} ${esc(l.s)}</span><span class="mu">${l.u?usd(l.u):''} ${new Date(l.t).toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'})}</span></div>`).join('')}</div></div>`;
  }
  h+=`<p class="note">Semua angka di sini virtual. Tidak ada transaksi nyata, tidak ada private key, dan biaya jaringan serta slippage tidak dihitung.</p><button class="btn" data-act="reset" style="margin-top:12px">Reset simulasi ke $1.000</button>`;
  return h;
}
function render(){
  $('#chips').innerHTML=[['all','Semua'],['solana','Solana'],['bsc','BNB Chain'],['ethereum','Ethereum']].map(c=>`<button class="chip ${S.chain===c[0]?'on':''}" data-chain="${c[0]}">${c[1]}</button>`).join('');
  document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('on',b.dataset.tab===S.tab));
  const v={dash:viewDash,scan:viewScan,sim:viewSim,watch:viewWatch}[S.tab];
  $('#view').innerHTML=v();
}

const isWatched=k=>S.watch.some(w=>w.chain+':'+w.addr===k);
function sheetHTML(p){
  const k=key(p),ch=p.priceChange||{},tx=(p.txns&&p.txns.h24)||{buys:0,sells:0};
  const r=risk(p),a=analyst(p),pos=S.sim.pos[k];
  const link=typeof p.url==='string'&&p.url.startsWith('https://dexscreener.com/')?p.url:null;
  return `<div class="ph"><div><h2>${esc(p.baseToken.symbol)}</h2><div class="mu">${esc(p.baseToken.name)} <span class="tag">${esc(CH[p.chainId])}</span></div></div>
    <div class="x"><button class="ib ${isWatched(k)?'on':''}" data-act="star" aria-label="Watchlist">★</button><button class="ib" data-act="close" aria-label="Tutup">✕</button></div></div>
  <div class="big">${price(p.priceUsd)} <span style="font-size:15px">${pct(ch.h24)}</span></div>
  <div class="chg"><div><span>5 mnt</span>${pct(ch.m5)}</div><div><span>1 jam</span>${pct(ch.h1)}</div><div><span>6 jam</span>${pct(ch.h6)}</div><div><span>24 jam</span>${pct(ch.h24)}</div></div>
  <div class="grid2">
    <div class="stat"><span>Volume 24 jam</span><b>${usd(p.volume&&p.volume.h24)}</b></div>
    <div class="stat"><span>Likuiditas</span><b>${usd(p.liquidity&&p.liquidity.usd)}</b></div>
    <div class="stat"><span>Market cap</span><b>${usd(p.marketCap)}</b></div>
    <div class="stat"><span>FDV</span><b>${usd(p.fdv)}</b></div>
    <div class="stat"><span>Usia pair</span><b>${ageText(p.pairCreatedAt)}</b></div>
    <div class="stat"><span>Transaksi 24 jam</span><b>${tx.buys} beli / ${tx.sells} jual</b></div>
  </div>
  <div class="addr"><code>${esc(p.baseToken.address)}</code><button class="btn" data-act="copy" style="padding:6px 10px">Salin</button></div>

  <div class="blk"><h3>Security Risk Checker</h3>
    <div class="risk"><b style="color:${r.color}">${r.level}</b><div class="bar"><i style="width:${Math.max(4,r.score)}%;background:${r.color}"></i></div><span class="mu">${r.score}/100</span></div>
    <ul class="f">${r.items.map(i=>`<li class="${i.lvl}">${esc(i.txt)}</li>`).join('')}</ul>
    <p class="note">Penilaian dari data pasar saja, bukan audit kontrak. Untuk kepastian, cek juga di RugCheck (Solana) atau GoPlus dan Token Sniffer (BNB Chain dan Ethereum).</p></div>

  <div class="blk"><h3>AI Fundamental Analyst</h3>
    <div class="risk"><b style="color:${a.color}">${esc(a.verdict)}</b><div class="bar"><i style="width:${Math.max(4,a.score)}%;background:${a.color}"></i></div><span class="mu">${a.score}/100</span></div>
    <ul class="f">${a.pts.map(t=>`<li>${esc(t)}</li>`).join('')}</ul>
    <p class="note">Analisis otomatis berbasis aturan dari data DexScreener. Bukan saran keuangan.</p></div>

  <div class="blk"><h3>Simulator BUY / SELL / HOLD</h3>
    <p class="mu" style="font-size:13px;margin-bottom:8px">Saldo virtual ${usd(S.sim.cash)}${pos?` · Posisi ${usd(pos.qty*num(p.priceUsd))}`:''}</p>
    <input class="amt" id="amt" type="number" inputmode="decimal" min="1" value="100" aria-label="Jumlah dalam USD">
    <div class="row3"><button class="btn buy" data-act="buy">BUY</button><button class="btn sell" data-act="sell">SELL</button><button class="btn" data-act="hold">HOLD</button></div>
    ${pos?'<button class="btn" data-act="sellall" style="width:100%;margin-top:8px">Jual semua posisi</button>':''}</div>
  ${link?`<a class="link" href="${esc(link)}" target="_blank" rel="noopener noreferrer">Buka grafik di DexScreener</a>`:''}`;
}
function openSheet(k){
  const p=S.cache[k];if(!p)return;
  S.open=k;$('#panel').innerHTML=sheetHTML(p);$('#sheet').hidden=false;document.body.classList.add('lock');
}
function closeSheet(){S.open=null;$('#sheet').hidden=true;document.body.classList.remove('lock');if(S.tab==='sim')render()}
function refreshSheet(){const p=S.cache[S.open];if(p){const sc=$('#panel').scrollTop;$('#panel').innerHTML=sheetHTML(p);$('#panel').scrollTop=sc}}

function logSim(a,p,u,pr){S.sim.log.unshift({t:Date.now(),a,s:p.baseToken.symbol,u,p:pr});S.sim.log=S.sim.log.slice(0,30)}
function simBuy(p,amt){
  const pr=num(p.priceUsd);
  if(!pr)return toast('Harga tidak tersedia');
  if(!(amt>0))return toast('Masukkan jumlah dalam USD');
  if(amt>S.sim.cash+1e-9)return toast('Saldo virtual tidak cukup');
  const k=key(p),o=S.sim.pos[k]||{sym:p.baseToken.symbol,chain:p.chainId,addr:p.baseToken.address,qty:0,cost:0};
  o.qty+=amt/pr;o.cost+=amt;S.sim.pos[k]=o;S.sim.cash-=amt;
  logSim('BUY',p,amt,pr);saveSim();toast('BUY '+usd(amt)+' '+p.baseToken.symbol);refreshSheet();
}
function simSell(p,amt,all){
  const k=key(p),o=S.sim.pos[k],pr=num(p.priceUsd);
  if(!o||o.qty<=0)return toast('Belum ada posisi di token ini');
  if(!pr)return toast('Harga tidak tersedia');
  if(!all&&!(amt>0))return toast('Masukkan jumlah dalam USD');
  const q=all?o.qty:Math.min(o.qty,amt/pr),val=q*pr,frac=q/o.qty;
  o.cost-=o.cost*frac;o.qty-=q;
  if(o.qty<=1e-12)delete S.sim.pos[k];
  S.sim.cash+=val;logSim('SELL',p,val,pr);saveSim();toast('SELL '+usd(val)+' '+p.baseToken.symbol);refreshSheet();
}
function simHold(p){logSim('HOLD',p,0,num(p.priceUsd));saveSim();toast('HOLD '+p.baseToken.symbol+' dicatat')}

document.addEventListener('click',e=>{
  const t=e.target.closest('[data-k],[data-act],[data-tab],[data-chain],[data-sort]');
  if(!t){if(e.target.id==='sheet')closeSheet();return}
  if(t.dataset.tab){S.tab=t.dataset.tab;render();
    if(S.tab==='dash'&&(!S.dash||S.dash.error))loadDash();
    if(S.tab==='watch')loadWatch();
    if(S.tab==='sim')refreshSim();
    window.scrollTo(0,0);return}
  if(t.dataset.chain){S.chain=t.dataset.chain;render();return}
  if(t.dataset.sort){S.sort=t.dataset.sort;render();return}
  if(t.dataset.k){openSheet(t.dataset.k);return}
  const a=t.dataset.act,p=S.cache[S.open];
  if(a==='close')closeSheet();
  else if(a==='retry'){S.tab==='dash'?loadDash():S.tab==='watch'?loadWatch():S.q&&doSearch(S.q)}
  else if(a==='star'&&p){
    const k=key(p),i=S.watch.findIndex(w=>w.chain+':'+w.addr===k);
    if(i>=0){S.watch.splice(i,1);toast('Dihapus dari watchlist')}
    else{S.watch.push({chain:p.chainId,addr:p.baseToken.address,sym:p.baseToken.symbol});toast('Ditambahkan ke watchlist')}
    save('ams_watch',S.watch);refreshSheet();
  }
  else if(a==='copy'&&p){
    (navigator.clipboard?navigator.clipboard.writeText(p.baseToken.address):Promise.reject()).then(()=>toast('Alamat disalin')).catch(()=>toast('Tidak bisa menyalin, tahan lama pada alamat'));
  }
  else if(a==='buy'&&p)simBuy(p,num($('#amt').value));
  else if(a==='sell'&&p)simSell(p,num($('#amt').value),false);
  else if(a==='sellall'&&p)simSell(p,0,true);
  else if(a==='hold'&&p)simHold(p);
  else if(a==='reset'){if(confirm('Reset saldo dan semua posisi simulasi?')){S.sim={cash:1000,pos:{},log:[]};saveSim();render()}}
});
$('#sf').addEventListener('submit',e=>{e.preventDefault();const q=$('#q').value.trim();if(q)doSearch(q);document.activeElement&&document.activeElement.blur()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&S.open)closeSheet()});

render();loadDash();
if('serviceWorker' in navigator){window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}))}
