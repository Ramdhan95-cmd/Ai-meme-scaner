(function(){
  var PER_CHAIN=25;
  function listFrom(path){return api(path).then(function(r){return Array.isArray(r)?r:[]}).catch(function(){return []})}
  function pairsOf(path){return api(path).then(function(d){return d.pairs||[]}).catch(function(){return []})}

  window.loadDash=async function(){
    var id=S.rq=(S.rq||0)+1;
    S.dash={loading:true};render();
    try{
      var lists=await Promise.all(['/token-boosts/top/v1','/token-boosts/latest/v1','/token-profiles/latest/v1'].map(listFrom));
      var by={solana:[],bsc:[],ethereum:[]},seen={};
      lists.forEach(function(l){l.forEach(function(x){
        var c=x&&x.chainId,a=x&&x.tokenAddress;
        if(by[c]&&a&&!seen[c+a]){seen[c+a]=1;by[c].push(a)}
      })});
      var addrs=[];
      Object.keys(by).forEach(function(c){addrs=addrs.concat(by[c].slice(0,PER_CHAIN))});
      var batches=[];
      for(var i=0;i<addrs.length;i+=30)batches.push(addrs.slice(i,i+30));
      var res=await Promise.all(batches.map(function(b){return pairsOf('/latest/dex/tokens/'+b.join(','))}));
      var pairs=[].concat.apply([],res);
      if(best(pairs).length<40){
        var qs=['pepe','bonk','doge','shib','wojak','cat','inu','trump'];
        var more=await Promise.all(qs.map(function(q){return pairsOf('/latest/dex/search?q='+q)}));
        pairs=pairs.concat([].concat.apply([],more));
      }
      if(id!==S.rq)return;
      S.dash={items:best(pairs)};
    }catch(e){if(id===S.rq)S.dash={error:true}}
    if(id===S.rq)render();
  };

  function imgFor(k){
    var p=S.cache[k],u=p&&p.info&&p.info.imageUrl;
    return typeof u==='string'&&u.indexOf('https://')===0?u:null;
  }
  function decorate(){
    document.querySelectorAll('.card[data-k] .av:not([data-i])').forEach(function(av){
      av.dataset.i='1';
      var u=imgFor(av.parentElement.dataset.k);if(!u)return;
      var im=new Image();im.alt='';im.referrerPolicy='no-referrer';
      im.style.cssText='width:100%;height:100%;object-fit:cover;display:block';
      im.onload=function(){av.textContent='';av.style.overflow='hidden';av.appendChild(im)};
      im.src=u;
    });
    var ph=document.querySelector('#panel .ph');
    if(ph&&!ph.dataset.i){
      ph.dataset.i='1';
      var u2=imgFor(S.open);
      if(u2){
        var im2=new Image();im2.alt='';im2.referrerPolicy='no-referrer';
        im2.style.cssText='width:44px;height:44px;border-radius:10px;object-fit:cover;flex:none';
        im2.onload=function(){ph.insertBefore(im2,ph.firstChild)};
        im2.src=u2;
      }
    }
  }
  var mo=new MutationObserver(decorate);
  mo.observe(document.querySelector('#view'),{childList:true});
  mo.observe(document.querySelector('#panel'),{childList:true});
})();
