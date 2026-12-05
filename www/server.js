// SURVIVAL FRONTLINE 服务器：HTTP 静态 + WebSocket 大地图生存同步 + 空投 + 交易行/人机
const http=require('http');
const fs=require('fs');
const path=require('path');
const {WebSocketServer,WebSocket}=require('ws');

const PORT=process.env.PORT||3000;
const ROOT=__dirname;
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.json':'application/json','.glb':'model/gltf-binary',
  '.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.ico':'image/x-icon',
  '.mp3':'audio/mpeg','.ogg':'audio/ogg'};
const server=http.createServer((req,res)=>{
  let p=decodeURIComponent(req.url.split('?')[0]);
  if(p==='/')p='/index.html';
  let file=path.join(ROOT,p);
  if(!file.startsWith(ROOT)){res.writeHead(403);res.end('forbidden');return;}
  fs.stat(file,(err,st)=>{
    if(err||st.isDirectory()){res.writeHead(404);res.end('not found');return;}
    res.writeHead(200,{'Content-Type':MIME[path.extname(file)]||'application/octet-stream','Cache-Control':'no-cache'});
    fs.createReadStream(file).pipe(res);
  });
});

// ---------- 物资定义 ----------
const ITEMS={
  medkit:{name:'医疗包',base:180,type:'item',icon:'➕'},
  shield:{name:'护甲板',base:140,type:'item',icon:'🛡'},
  ammo:{name:'弹药箱',base:120,type:'item',icon:'🔫'},
  grenade:{name:'破片手雷',base:260,type:'item',icon:'💣'},
  material:{name:'合金材料',base:90,type:'item',icon:'🔩'},
  food:{name:'压缩口粮',base:60,type:'item',icon:'🥫'},
  water:{name:'饮用水',base:45,type:'item',icon:'💧'},
  goldbar:{name:'金条',base:8800,type:'gold',icon:'🪙'}, // 金条很贵
};
// 枪械：从 guns 数据读取基础价格（逐步加载）
let GUNS=[];
try{
  const gsrc=fs.readFileSync(path.join(ROOT,'js','guns.js'),'utf8');
  const m=gsrc.match(/price,[\s\S]*?\n\s*\}\);/);
  // 直接解析 price = Math.round(...) 不便，用近似：按名称生成稳定价格
  GUNS=[];
  const re=/(pistol|smg|ar|dmr|sniper|shotgun|lmg|hmg|launcher|special):`([^`]+)`/g;let mm;
  const baseByCat={pistol:1400,smg:2200,ar:3400,dmr:5200,sniper:7800,shotgun:2600,lmg:6000,hmg:9000,launcher:11000,special:6500};
  while(mm=re.exec(gsrc)){
    const cat=mm[1];
    mm[2].split(',').map(s=>s.trim()).filter(Boolean).forEach((name,i)=>{
      let h=0;for(let k=0;k<name.length;k++)h=(h*31+name.charCodeAt(k))|0;h=Math.abs(h);
      const price=Math.round(baseByCat[cat]*(0.75+(h%60)/100));
      GUNS.push({id:cat+'_'+i,name,price,category:cat});
    });
  }
}catch(e){console.warn('guns load',e.message);}
const GUN_BY_ID={};GUNS.forEach(g=>GUN_BY_ID[g.id]=g);
function itemBase(key){return ITEMS[key]?ITEMS[key].base:(GUN_BY_ID[key]?GUN_BY_ID[key].price:500);}
function itemName(key){return ITEMS[key]?ITEMS[key].name:(GUN_BY_ID[key]?GUN_BY_ID[key].name:key);}

// ---------- 三个 markets ----------
// 交易行（玩家间）：价格浮动、库存、系统补货
const exchange={};
// 人机收购价：固定，通常比交易行便宜很多；若交易行更便宜则人机也跟着降
const npcBuy={};
// 人机出售价：有时比交易行贵、有时便宜
const npcSell={};
const ALL_KEYS=[...Object.keys(ITEMS),...GUNS.map(g=>g.id)];

function refreshMarkets(){
  for(const k of ALL_KEYS){
    const base=itemBase(k);
    if(!exchange[k])exchange[k]={price:base,stock:18};
    // 交易行价格浮动 0.82~1.28
    exchange[k].price=Math.round(base*(0.82+Math.random()*0.46));
    exchange[k].stock=Math.min(40,exchange[k].stock+1+Math.floor(Math.random()*4));
    // 人机收购价：基准约交易行的 55%~70%，且如果交易行更便宜，则跟随下探
    const npcFloor=Math.round(base*0.55);
    const follow=Math.min(exchange[k].price,Math.round(base*0.70));
    npcBuy[k]=Math.max(npcFloor*0.7,Math.min(follow,Math.round(base*(0.55+Math.random()*0.12))));
    // 人机出售价：有时比交易行贵（1.05~1.3），有时便宜（0.8~0.98）
    npcSell[k]=Math.round(exchange[k].price*(Math.random()<0.5?(1.05+Math.random()*0.25):(0.80+Math.random()*0.18)));
  }
}
refreshMarkets();

// ---------- 房间 / 大地图 ----------
const players=new Map();
let nextId=1;
const MAP_R=140; // 大地图半径（米）—— 支持大规模玩家分散
const AIRDROP_INTERVAL=45; // 空投刷新间隔（秒）
const airdrops=[];
let nextAirdropAt=20;
function broadcast(obj,except){
  const s=JSON.stringify(obj);
  for(const p of players.values()){
    if(except&&p.ws===except)continue;
    if(p.ws.readyState===WebSocket.OPEN)p.ws.send(s);
  }
}
function send(ws,obj){if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify(obj));}
function pubPlayer(p){return {id:p.id,name:p.name,x:p.x,y:p.y,z:p.z,yaw:p.yaw,hp:p.hp,shield:p.shield,alive:p.alive,kills:p.kills,weapon:p.weaponId,color:p.color,loadout:p.loadout,bot:!!p.bot};}
function spawnPoint(){
  // 生成远离已有玩家/人机的落点，避免出生贴脸
  let best=null,bestMin=0;
  for(let attempt=0;attempt<12;attempt++){
    const a=Math.random()*Math.PI*2,r=15+Math.random()*(MAP_R*0.6);
    const c={x:Math.cos(a)*r,z:Math.sin(a)*r};
    let mn=1e9;
    for(const p of players.values())mn=Math.min(mn,Math.hypot(p.x-c.x,p.z-c.z));
    for(const b of bots)mn=Math.min(mn,Math.hypot(b.x-c.x,b.z-c.z));
    if(mn>bestMin){bestMin=mn;best=c;}
    if(mn>25)break;
  }
  return best||{x:0,z:20};
}
function killPlayer(victim,killer){
  if(!victim.alive)return;
  victim.alive=false;victim.hp=0;
  victim.deathPos={x:victim.x,y:victim.y,z:victim.z};
  send(victim.ws,{t:'dead',gold:victim.bag.goldbar||0,pos:victim.deathPos});
  if(killer&&killer.id!==victim.id){killer.kills++;killer.money+=300;broadcast({t:'kill',killer:killer.name,victim:victim.name,by:killer.id});}
  broadcast({t:'death',id:victim.id,by:killer?killer.id:null});
  // 击杀掉落：人机身上物资（有时少、有时丰富）
  const rich=Math.random()<0.25;
  const n=rich?(5+Math.floor(Math.random()*6)):(1+Math.floor(Math.random()*3));
  const keys=['medkit','shield','ammo','grenade','material','food','water'];
  const drops=[];for(let i=0;i<n;i++)drops.push(keys[Math.floor(Math.random()*keys.length)]);
  broadcast({t:'drop',x:victim.x,z:victim.z,items:drops,rich});
}
function spawnAirdrop(){
  const a=Math.random()*Math.PI*2,r=20+Math.random()*(MAP_R*0.6);
  const lootKeys=['medkit','shield','ammo','grenade','material','food','water'];
  const n=5+Math.floor(Math.random()*5);const loot=[];
  for(let i=0;i<n;i++)loot.push({key:lootKeys[Math.floor(Math.random()*lootKeys.length)],count:1+Math.floor(Math.random()*3)});
  // 稀有枪械空投
  if(Math.random()<0.35){const guns=GUNS.filter(g=>g.category==='sniper'||g.category==='dmr');loot.push({key:guns[Math.floor(Math.random()*guns.length)].id,count:1});}
  const ad={id:'ad_'+(nextId++)+'_'+Date.now(),x:Math.cos(a)*r,z:Math.sin(a)*r,state:'falling',fuse:300,loot,hp:300};
  airdrops.push(ad);
  broadcast({t:'airdrop',ad});
  broadcast({t:'sys',msg:'🪂 空投降临！地图标记已更新'});
}
function explodeAirdrop(ad,early){
  if(ad.state==='exploded')return;
  ad.state='exploded';
  broadcast({t:'airdrop_boom',id:ad.id,x:ad.x,z:ad.z});
  broadcast({t:'sys',msg:'💥 一处空投引爆！'});
  // 范围伤害
  for(const p of players.values()){
    if(!p.alive)continue;
    const d=Math.hypot(p.x-ad.x,p.z-ad.z);
    if(d<9){const dmg=Math.round(120*(1-d/12));damagePlayer(p,dmg,null,true);}
  }
  const i=airdrops.indexOf(ad);if(i>=0)airdrops.splice(i,1);
}
function damagePlayer(target,dmg,killer,zone){
  if(target.shield>0){const a=Math.min(target.shield,dmg);target.shield-=a;dmg-=a;}
  if(dmg>0)target.hp-=dmg;
  send(target.ws,{t:'hitackSelf',hp:target.hp,shield:target.shield,zone:!!zone});
  broadcast({t:'hurt',id:target.id,hp:target.hp,shield:target.shield,by:killer?killer.id:null,zone:!!zone});
  if(target.hp<=0)killPlayer(target,killer);
}

// ---------- 人机 NPC（巡逻拾荒者，身上带物资）----------
const bots=[];
function spawnBot(){
  const sp=spawnPoint();
  const b={id:'bot'+(nextId++),name:'拾荒者'+Math.floor(Math.random()*900+100),
    x:sp.x,y:1.7,z:sp.z,yaw:0,hp:80,shield:0,alive:true,kills:0,
    weaponId:'ar_0',color:'#8a6a3a',bot:true,
    bag:{},wander:new THREEless(),home:{x:sp.x,z:sp.z},think:0,fireT:2+Math.random()*3};
  const rich=Math.random()<0.25;
  const keys=['medkit','shield','ammo','grenade','material','food','water'];
  const n=rich?(5+Math.floor(Math.random()*6)):(1+Math.floor(Math.random()*3));
  for(let i=0;i<n;i++){const k=keys[Math.floor(Math.random()*keys.length)];b.bag[k]=(b.bag[k]||0)+1;}
  b.rich=rich;bots.push(b);return b;
}
function THREEless(){return {x:0,z:0};}
for(let i=0;i<12;i++)spawnBot();

// ---------- WebSocket ----------
const wss=new WebSocketServer({server});
wss.on('connection',(ws)=>{
  const sp=spawnPoint();
  const p={ws,id:nextId++,name:'战士'+Math.floor(Math.random()*900+100),
    x:sp.x,y:1.7,z:sp.z,yaw:0,pitch:0,hp:100,shield:100,alive:true,kills:0,
    money:5000,weaponId:'ar_0',loadout:['ar_0',GUNS.find(g=>g.name==='SPAS-12')?.id||'shotgun_0'],
    color:'#'+Math.floor(Math.random()*0xffffff).toString(16).padStart(6,'0'),
    bag:{medkit:2,shield:1,ammo:2,grenade:1,material:0,food:1,water:1,goldbar:0},deathPos:null};
  players.set(p.id,p);
  send(ws,{t:'init',self:pubPlayer(p),money:p.money,bag:p.bag,players:[...players.values()].filter(x=>x.id!==p.id).map(pubPlayer),
    bots:bots.map(pubPlayer),exchange,npcBuy,npcSell,airdrops,fuse:300,tick:Date.now()});
  broadcast({t:'join',player:pubPlayer(p)},ws);
  broadcast({t:'sys',msg:`🟢 ${p.name} 进入战场 · 当前 ${players.size} 人`});

  ws.on('message',raw=>{
    let m;try{m=JSON.parse(raw);}catch(e){return;}
    if(!p.alive&&!['buy','sell','buyNpc','sellNpc','loadout','revive','exchangeGold','rename'].includes(m.t))return;
    switch(m.t){
      case 'state':
        p.x=m.x;p.y=m.y;p.z=m.z;p.yaw=m.yaw;p.pitch=m.pitch||0;p.weaponId=m.weapon||p.weaponId;
        broadcast({t:'state',id:p.id,x:p.x,y:p.y,z:p.z,yaw:p.yaw,pitch:p.pitch,weapon:p.weaponId},ws);break;
      case 'shoot': broadcast({t:'shoot',id:p.id,x:p.x,y:p.y,z:p.z,yaw:p.yaw,weapon:p.weaponId},ws);break;
      case 'hit':{
        let target=players.get(m.to);
        if(!target||!target.alive){target=bots.find(b=>b.id===m.to&&b.alive);}
        if(!target)break;
        const dist=Math.hypot(target.x-p.x,target.z-p.z);if(dist>200)break;
        let dmg=Math.min(250,Math.max(0,m.dmg||10));
        if(target.shield>0){const a=Math.min(target.shield,dmg);target.shield-=a;dmg-=a;}
        if(dmg>0)target.hp-=dmg;
        send(ws,{t:'hitack',to:target.id,hp:target.hp,shield:target.shield,head:!!m.head});
        broadcast({t:'hurt',id:target.id,hp:target.hp,shield:target.shield,by:p.id,head:!!m.head});
        if(target.hp<=0){
          if(target.bot){killBot(target,p);}
          else killPlayer(target,p);
        }
        break;
      }
      // 交易行：玩家买卖（浮动价）
      case 'buy':{
        const key=m.item,ex=exchange[key],base=itemBase(key);if(!ex||!base)break;
        const qty=Math.max(1,Math.min(20,m.qty||1));
        if(ex.stock<qty){send(ws,{t:'buyrs',ok:false,msg:'交易行库存不足'});break;}
        const cost=ex.price*qty;
        if(p.money<cost){send(ws,{t:'buyrs',ok:false,msg:'资金不足'});break;}
        p.money-=cost;ex.stock-=qty;grantItem(p,key,qty);
        send(ws,{t:'buyrs',ok:true,msg:`交易行购入 ${itemName(key)}×${qty}`,money:p.money,bag:p.bag,loadout:p.loadout,exchange});
        broadcast({t:'market',market:exchange});break;
      }
      case 'sell':{
        const key=m.item;if(!p.bag[key]||p.bag[key]<=0)break;
        const qty=Math.min(p.bag[key],m.qty||1);
        takeItem(p,key,qty);p.money+=Math.round(exchange[key].price*0.85*qty);
        exchange[key].stock+=qty;
        send(ws,{t:'buyrs',ok:true,msg:`卖出 ${itemName(key)}×${qty}`,money:p.money,bag:p.bag,loadout:p.loadout});
        broadcast({t:'market',market:exchange});break;
      }
      // 人机出售：价格有时贵有时便宜
      case 'buyNpc':{
        const key=m.item,qty=Math.max(1,Math.min(20,m.qty||1));
        const price=npcSell[key];if(!price)break;
        const cost=price*qty;if(p.money<cost){send(ws,{t:'buyrs',ok:false,msg:'资金不足'});break;}
        p.money-=cost;grantItem(p,key,qty);
        send(ws,{t:'buyrs',ok:true,msg:`人机商店购入 ${itemName(key)}×${qty}`,money:p.money,bag:p.bag,loadout:p.loadout});break;
      }
      // 卖给人机：固定价，且若交易行更便宜则跟随降价
      case 'sellNpc':{
        const key=m.item;if(!p.bag[key]||p.bag[key]<=0)break;
        const qty=Math.min(p.bag[key],m.qty||1);
        takeItem(p,key,qty);p.money+=npcBuy[key]*qty;
        send(ws,{t:'buyrs',ok:true,msg:`出售给人机 ${itemName(key)}×${qty}（¥${npcBuy[key]}）`,money:p.money,bag:p.bag,loadout:p.loadout});break;
      }
      // 金条兑换：很贵
      case 'exchangeGold':{
        const qty=Math.max(1,Math.min(5,m.qty||1));
        const cost=ITEMS.goldbar.base*qty; // 8800/根
        if(p.money<cost){send(ws,{t:'buyrs',ok:false,msg:`金条很贵，需要 ¥${cost}`});break;}
        p.money-=cost;p.bag.goldbar=(p.bag.goldbar||0)+qty;
        send(ws,{t:'buyrs',ok:true,msg:`兑换金条×${qty}（花费¥${cost}）`,money:p.money,bag:p.bag,loadout:p.loadout});break;
      }
      case 'loadout':{
        const arr=(m.list||[]).filter(k=>GUN_BY_ID[k]).slice(0,2);
        if(arr.length){p.loadout=arr;p.weaponId=arr[0];}
        send(ws,{t:'buyrs',ok:true,msg:'已更新携带武器（最多2把）',money:p.money,bag:p.bag,loadout:p.loadout});break;
      }
      case 'use':{
        const key=m.item;if(!p.bag[key]||p.bag[key]<=0)break;
        if(key==='medkit')p.hp=Math.min(100,p.hp+40);
        else if(key==='shield')p.shield=Math.min(100,p.shield+40);
        else if(key==='food'||key==='water'){} // 生存需求在客户端
        p.bag[key]--;
        send(ws,{t:'buyrs',ok:true,msg:`使用 ${itemName(key)}`,money:p.money,bag:p.bag,loadout:p.loadout,hp:p.hp,shield:p.shield});break;
      }
      case 'revive':{
        if(p.alive)break;
        if(m.mode==='gold'){
          if((p.bag.goldbar||0)<=0){send(ws,{t:'buyrs',ok:false,msg:'没有金条'});break;}
          p.bag.goldbar--;
          const dp=p.deathPos||{x:p.x,y:1.7,z:p.z};p.x=dp.x;p.y=dp.y;p.z=dp.z;p.hp=100;p.shield=100;p.alive=true;
          send(ws,{t:'revived',self:pubPlayer(p),bag:p.bag,money:p.money,msg:'🪙 金条复活！原地重生，物资保留'});
          broadcast({t:'revive',id:p.id,x:p.x,y:p.y,z:p.z});
        }else{
          p.bag={medkit:0,shield:0,ammo:0,grenade:0,material:0,food:0,water:0,goldbar:0};
          const sp=spawnPoint();p.x=sp.x;p.z=sp.z;p.y=1.7;p.hp=100;p.shield=100;p.alive=true;
          send(ws,{t:'revived',self:pubPlayer(p),bag:p.bag,money:p.money,msg:'☠ 免费复活！物资已清空'});
          broadcast({t:'revive',id:p.id,x:p.x,y:p.y,z:p.z});
        }
        break;
      }
      case 'chat':{const txt=String(m.msg||'').slice(0,60);broadcast({t:'chat',name:p.name,msg:txt});break;}
      case 'rename':{p.name=String(m.name||'').slice(0,12)||p.name;broadcast({t:'rename',id:p.id,name:p.name});break;}
      case 'loot':{ // 玩家拾取空投/掉落
        const items=m.items||[];
        for(const k of items)grantItem(p,k,1);
        send(ws,{t:'buyrs',ok:true,msg:'拾取物资',money:p.money,bag:p.bag,loadout:p.loadout});break;
      }
    }
  });
  ws.on('close',()=>{players.delete(p.id);broadcast({t:'leave',id:p.id,name:p.name});});
});

function grantItem(p,key,qty){
  if(GUN_BY_ID[key]){if(!p.loadout.includes(key)&&p.loadout.length<2)p.loadout.push(key);}
  else p.bag[key]=(p.bag[key]||0)+qty;
}
function takeItem(p,key,qty){
  if(GUN_BY_ID[key]){const i=p.loadout.indexOf(key);if(i>=0)p.loadout.splice(i,1);}
  else p.bag[key]=Math.max(0,(p.bag[key]||0)-qty);
}
function killBot(bot,killer){
  if(!bot.alive)return;bot.alive=false;
  broadcast({t:'death',id:bot.id,by:killer?killer.id:null});
  broadcast({t:'drop',x:bot.x,z:bot.z,items:Object.keys(bot.bag).flatMap(k=>Array(bot.bag[k]).fill(k)),rich:bot.rich});
  const idx=bots.indexOf(bot);bots[idx]=spawnBot(); // 人机补充
  sendToAllBots();
}
function sendToAllBots(){broadcast({t:'bots',bots:bots.map(pubPlayer)});}

// ---------- 游戏时钟：空投 + 人机AI + 市场刷新（无！毒圈、无吃鸡判定）----------
setInterval(()=>{
  const now=Date.now();
  // 空投定时生成
  if(players.size>0&&now>=nextAirdropAt){
    spawnAirdrop();nextAirdropAt=now+AIRDROP_INTERVAL*1000;
  }
  // 空投倒计时与爆炸
  for(const ad of [...airdrops]){
    if(ad.state==='falling'){ad.state='landed';ad.landedAt=now;}
    else if(ad.state==='landed'){
      ad.fuse--;
      if(ad.fuse<=0)explodeAirdrop(ad);
    }
  }
  if(airdrops.length)broadcast({t:'airdrop_tick',list:airdrops.map(a=>({id:a.id,state:a.state,fuse:a.fuse,x:a.x,z:a.z}))});
  // 人机 AI：巡逻 + 偶尔攻击附近玩家
  for(const b of bots){
    if(!b.alive)continue;
    b.think--;
    if(b.think<=0){b.think=2+Math.floor(Math.random()*3);b.wander.x=(Math.random()-.5)*8;b.wander.z=(Math.random()-.5)*8;}
    const dx=b.home.x+b.wander.x-b.x,dz=b.home.z+b.wander.z-b.z;
    const d=Math.hypot(dx,dz);
    if(d>1){b.x+=dx/d*1.2;b.z+=dz/d*1.2;b.yaw=Math.atan2(dx,dz);}
    b.fireT--;
    if(b.fireT<=0){
      b.fireT=3+Math.random()*4;
      let nearest=null,nd=1e9;
      for(const p of players.values()){if(!p.alive)continue;const dd=Math.hypot(p.x-b.x,p.z-b.z);if(dd<30&&dd<nd){nd=dd;nearest=p;}}
      if(nearest){broadcast({t:'bot_fire',id:b.id,x:b.x,z:b.z,yaw:Math.atan2(nearest.x-b.x,nearest.z-b.z)});
        if(Math.random()<0.45)damagePlayer(nearest,6+Math.floor(Math.random()*8),null,false);}
    }
  }
  broadcast({t:'bots',bots:bots.map(pubPlayer)});
  broadcast({t:'clock',alive:[...players.values()].filter(p=>p.alive).length,total:players.size,airdropNext:Math.max(0,Math.ceil((nextAirdropAt-now)/1000))});
},1000);

setInterval(()=>{refreshMarkets();broadcast({t:'market',market:exchange});broadcast({t:'npcPrices',npcBuy,npcSell});},20000);

server.listen(PORT,'0.0.0.0',()=>console.log(`SURVIVAL FRONTLINE server on ${PORT} · map R=${MAP_R}`));
