import * as THREE from 'three';
import { LEVELS, WEAPONS, WEAPON_BY_ID, CATEGORIES } from './config.js';
import { ITEM_DEFS } from './inventory.js';

const ITEM_NAMES={medkit:'医疗包',bandage:'绷带',splint:'夹板',painkill:'止痛药',survkit:'缝合包',bloodbag:'血袋',shield:'护甲板',ammo:'弹药箱',grenade:'手雷',TNT:'炸药',material:'合金材料',food:'压缩口粮',water:'饮用水',goldbar:'金条'};
const GUN_NAMES={};WEAPONS.forEach(w=>GUN_NAMES[w.id]=w.name);
const itemName=(k)=>ITEM_NAMES[k]||GUN_NAMES[k]||k;

export class UI{
  constructor(){
    this.el={};
    ['hud','menu','level-select','help','pause','result','loading','touch-controls',
     'hp-fill','hp-num','shield-fill','shield-num','ammo-cur','ammo-res','weapon-name',
     'score','combo','fps','enemy-count','level-name','level-index','objective-text',
     'crosshair','hitmarker','damage-flash','kill-flash','toast','minimap',
     'boss-bar','boss-fill','body-map','bm-status'].forEach(id=>this.el[id]=document.getElementById(id));
    this.miniCtx=this.el.minimap?.getContext('2d');
    this.damageT=0;this.killT=0;this.hitT=0;this.toastT=0;this.crossT=0;
    this._lastCombo=0;this._gunFilter='all';this._gunPage=0;
    this._buildSlots();
  }
  $(id){return document.getElementById(id);}
  show(id){const e=this.el[id]||this.$(id);if(e)e.classList.remove('hidden');}
  hide(id){const e=this.el[id]||this.$(id);if(e)e.classList.add('hidden');}
  showScreen(id){['menu','level-select','help','settings','pause','result','loading','lobby','inventory-panel','death-panel','gun-catalog','cc-screen'].forEach(s=>this.hide(s));if(id)this.show(id);}
  setHudVisible(v){v?this.show('hud'):this.hide('hud');}
  setTouchVisible(v){v?this.show('touch-controls'):this.hide('touch-controls');}

  _buildSlots(){
    const slots=document.getElementById('weapon-slots');if(!slots)return;
    slots.innerHTML='<div class="wslot" data-slot="0"><b>1</b><span>主武器</span></div><div class="wslot" data-slot="1"><b>2</b><span>副武器</span></div>';
  }
  flashCrosshair(){this.crossT=0.09;this.el.crosshair.classList.add('fire');}
  hitmarker(head){this.hitT=head?0.22:0.13;this.el.hitmarker.style.color=head?'#ffd766':'#fff';this.el.hitmarker.textContent=head?'✕':'×';this.el.hitmarker.classList.add('show');}
  damageFlash(){this.damageT=0.22;}
  killFlash(){this.killT=0.25;}
  toast(text,dur=2){if(!this.el.toast)return;this.el.toast.textContent=text;this.el.toast.classList.add('show');this.toastT=dur;}
  setBoss(visible,ratio=1){if(visible)this.show('boss-bar');else this.hide('boss-bar');if(this.el['boss-fill'])this.el['boss-fill'].style.width=Math.max(0,ratio*100)+'%';}

  // ===== 联机大厅 =====
  renderLobby(net){
    if(!net)return;
    this.$('lobby-money')&&(this.$('lobby-money').textContent=net.money.toLocaleString());
    const status=this.$('lobby-status');if(status)status.textContent=net.connected?'● 已连接 · 进入战场即可生存':'未连接 · 点击进入战场自动连接';
    // 携带武器（最多2把），可点选择
    const load=this.$('loadout-list');
    if(load){
      const keys=net.loadout.length?net.loadout:['ar_0','shotgun_0'];
      load.innerHTML=keys.map((k,i)=>`<div class="loadout-item"><span class="lo-num">${i+1}</span><b>${itemName(k)}</b><span class="lo-tag">${WEAPON_BY_ID[k]?.categoryCN||'武器'}</span></div>`).join('')+
        `<button class="btn" id="btn-open-catalog" style="margin-top:8px;"><span>🔫 枪械库（${WEAPONS.length}把）</span><small>选择携带武器</small></button>`+
        `<div class="loadout-hint">最多携带 2 把 · 全部物资需在战场拾取或用战备币购买</div>`;
      const bc=this.$('btn-open-catalog');if(bc)bc.onclick=()=>this.openGunCatalog(net);
    }
    this.renderShop(net,net._shopCh||'exchange');
    this.renderCharacter(this.game.character);
  }
  renderCharacter(ch){
    if(!ch)return;
    const lv=this.$('char-level');if(lv)lv.textContent=`LV.${ch.level} · ${ch.points}点`;
    const A=[['strength','力量'],['endurance','体质'],['agility','敏捷'],['intelligence','智力']];
    const S=[['assault','突击'],['sniper','射击'],['survival','生存'],['stealth','潜行'],['medical','医疗'],['engineering','工程']];
    const attrs=this.$('char-attrs');
    if(attrs){
      attrs.innerHTML=A.map(([k,n])=>`<div class="attr-row"><span class="attr-name">${n}</span><div class="attr-pips">${Array.from({length:10},(_,i)=>`<i class="${i<ch.attrs[k]?'on':''}"></i>`).join('')}</div><button class="attr-add" data-a="${k}">+</button></div>`).join('')+
        `<div class="skill-line">${S.map(([k,n])=>`<span>${n} <b>${ch.skills[k]}</b></span>`).join('')}</div>`;
      attrs.querySelectorAll('.attr-add').forEach(b=>b.onclick=()=>{if(ch.addAttr(b.dataset.a)){this.game._saveCharacter();this.renderCharacter(ch);this.game.audio.play('ui');}else this.toast('属性点不足',1);});
    }
    const sv=this.$('char-survival');
    if(sv)sv.innerHTML=`<div class="surv-row"><span>🍖 饥饿</span><div class="surv-track"><div class="surv-fill food" style="width:${ch.hunger}%"></div></div></div>
      <div class="surv-row"><span>💧 口渴</span><div class="surv-track"><div class="surv-fill water" style="width:${ch.thirst}%"></div></div></div>
      <div class="surv-bonus">生命上限 ${ch.maxHp} · 移速 ×${ch.speedMul.toFixed(2)} · 伤害 ×${ch.damageMul.toFixed(2)}</div>`;
  }

  // 枪械库：593把，分类浏览 + 选择携带
  openGunCatalog(net){
    const wrap=this.$('gun-catalog');if(!wrap)return;
    this.showScreen('gun-catalog');this._catalogNet=net;
    const cats=this.$('catalog-cats');
    if(cats&&!cats.dataset.built){
      cats.dataset.built='1';
      cats.innerHTML=`<button class="cat-btn on" data-c="all">全部 ${WEAPONS.length}</button>`+
        CATEGORIES.map(c=>`<button class="cat-btn" data-c="${c.key}">${c.cn}</button>`).join('');
      cats.querySelectorAll('.cat-btn').forEach(b=>b.onclick=()=>{
        cats.querySelectorAll('.cat-btn').forEach(x=>x.classList.remove('on'));b.classList.add('on');
        this._gunFilter=b.dataset.c;this._gunPage=0;this.renderGunCatalog(net);this.game.audio.play('ui');
      });
    }
    this.renderGunCatalog(net);
  }
  renderGunCatalog(net){
    const list=this.$('catalog-list');if(!list)return;
    const filtered=this._gunFilter==='all'?WEAPONS:WEAPONS.filter(w=>w.category===this._gunFilter);
    const PAGE=24,pages=Math.ceil(filtered.length/PAGE);
    if(this._gunPage>=pages)this._gunPage=0;
    const slice=filtered.slice(this._gunPage*PAGE,(this._gunPage+1)*PAGE);
    const rarityColor={common:'#9a9a86',uncommon:'#6fc98a',rare:'#6aa8d8',epic:'#b07ad8',legendary:'#d8b24a'};
    list.innerHTML=slice.map(w=>{
      const owned=net.loadout.includes(w.id)?'已携带':'';
      return `<div class="gun-card"><div class="gun-card-top"><b>${w.name}</b><span style="color:${rarityColor[w.rarity]||'#9a9a86'}">${w.rarity}</span></div>
        <div class="gun-card-meta">${w.categoryCN} · ${w.caliber} · 伤害${w.dmg} · 弹容${w.mag}</div>
        <div class="gun-card-bot"><span>¥${w.price.toLocaleString()}</span><button data-gun="${w.id}" ${owned?'disabled':''}>${owned||'携带'}</button></div></div>`;
    }).join('');
    list.querySelectorAll('button[data-gun]').forEach(b=>b.onclick=()=>{
      const id=b.dataset.gun;const cur=net.loadout.slice();
      if(cur.includes(id))return;
      if(cur.length>=2)cur.shift();cur.push(id);
      net.setLoadout(cur);this.toast('已更新携带武器',1.2);this.game.audio.play('ui');
      setTimeout(()=>this.renderGunCatalog(net),200);
    });
    const pg=this.$('catalog-page');if(pg)pg.textContent=`${this._gunPage+1} / ${pages} · 共 ${filtered.length} 把`;
    const prev=this.$('catalog-prev'),next=this.$('catalog-next');
    if(prev)prev.onclick=()=>{this._gunPage=Math.max(0,this._gunPage-1);this.renderGunCatalog(net);};
    if(next)next.onclick=()=>{this._gunPage=Math.min(pages-1,this._gunPage+1);this.renderGunCatalog(net);};
  }

  // 三渠道商店：交易行 exchange / 人机 sellNpc,buyNpc / 金条 gold
  renderShop(net,ch){
    net._shopCh=ch;
    const tabs=this.$('shop-tabs');
    if(tabs){
      tabs.innerHTML=`<button class="shop-tab ${ch==='exchange'?'on':''}" data-ch="exchange">交易行（浮动）</button>
        <button class="shop-tab ${ch==='npc'?'on':''}" data-ch="npc">人机商店</button>
        <button class="shop-tab ${ch==='gold'?'on':''}" data-ch="gold">金条兑换</button>`;
      tabs.querySelectorAll('.shop-tab').forEach(b=>b.onclick=()=>{document.querySelectorAll('.shop-tab').forEach(x=>x.classList.remove('on'));b.classList.add('on');this.renderShop(net,b.dataset.ch);this.game.audio.play('ui');});
    }
    const list=this.$('shop-list');if(!list)return;
    const hint=this.$('shop-hint');
    const basic=['medkit','bandage','splint','painkill','survkit','bloodbag','shield','ammo','grenade','TNT','material','food','water'];
    if(ch==='gold'){
      if(hint)hint.textContent='金条极贵，是高级复活卡。可在交易行高价转卖。';
      const price=8800;
      list.innerHTML=`<div class="shop-row"><div class="shop-icon">🪙</div><div class="shop-info"><b>金条</b><small>持有 ${net.bag.goldbar||0} 根 · 高级复活卡</small></div><div class="shop-price">💰${price.toLocaleString()}</div><button class="shop-buy" data-gold="1">兑换</button></div>`+
        `<div class="shop-row"><div class="shop-icon">🪙</div><div class="shop-info"><b>金条 ×5</b><small>批量兑换</small></div><div class="shop-price">💰${(price*5).toLocaleString()}</div><button class="shop-buy" data-gold="5">兑换</button></div>`;
      list.querySelectorAll('[data-gold]').forEach(b=>b.onclick=()=>{net.exchangeGold(parseInt(b.dataset.gold));});
      return;
    }
    if(ch==='npc'){
      if(hint)hint.textContent='人机收购价固定（比交易行便宜很多，交易行更低时人机也会降价）；人机出售价有时贵有时便宜。';
      list.innerHTML=basic.map(k=>{
        const buy=net.npcSell[k]||Math.round((ITEM_BASE[k]||100)*1.1);
        const sell=net.npcBuy[k]||Math.round((ITEM_BASE[k]||100)*0.6);
        const owned=net.bag[k]||0;
        return `<div class="shop-row"><div class="shop-icon">${ITEM_ICON[k]||'📦'}</div><div class="shop-info"><b>${itemName(k)}</b><small>持有 ${owned} · 收购 ¥${sell}</small></div>
          <div class="shop-row-btns"><button class="shop-buy" data-nbuysell="${k}">买 ¥${buy}</button><button class="shop-sell" data-npc-sell="${k}">卖 ¥${sell}</button></div></div>`;
      }).join('');
      list.querySelectorAll('[data-nbuysell]').forEach(b=>b.onclick=()=>net.buy(b.dataset.nbuysell,'npc',1));
      list.querySelectorAll('[data-npc-sell]').forEach(b=>b.onclick=()=>net.sell(b.dataset.npcSell,'npc',1));
      return;
    }
    // exchange
    if(hint)hint.textContent='交易行：价格每20秒浮动，系统自动补货。玩家可买卖全部物资与枪械。';
    const keys=basic.filter(k=>net.exchange[k]).concat(WEAPONS.filter(w=>net.exchange[w.id]).slice(0,30).map(w=>w.id));
    list.innerHTML=keys.map(k=>{
      const d=net.exchange[k];if(!d)return '';
      const owned=(ITEM_NAMES[k]?(net.bag[k]||0):(net.loadout.includes(k)?'已携带':0));
      return `<div class="shop-row"><div class="shop-icon">${ITEM_ICON[k]||'🔫'}</div><div class="shop-info"><b>${itemName(k)}</b><small>持有 ${owned} · 库存 ${d.stock}</small></div>
        <div class="shop-price">💰${d.price}</div><div class="shop-row-btns"><button class="shop-buy" data-ex-buy="${k}">买</button><button class="shop-sell" data-ex-sell="${k}">卖</button></div></div>`;
    }).join('');
    list.querySelectorAll('[data-ex-buy]').forEach(b=>b.onclick=()=>net.buy(b.dataset.exBuy,'exchange',1));
    list.querySelectorAll('[data-ex-sell]').forEach(b=>b.onclick=()=>net.sell(b.dataset.exSell,'exchange',1));
  }

  updateBRHUD(net){
    if(!net||!net.connected)return;
    const a=this.$('br-alive'),t=this.$('br-total'),z=this.$('br-zone'),k=this.$('br-kills');
    if(a)a.textContent=net.aliveCount;if(t)t.textContent=net.totalCount;
    if(z)z.textContent=net.airdropNext>0?`空投 ${net.airdropNext}s`:'空投进行中';
    if(k)k.textContent=this.game.kills||0;
  }
  setBRVisible(v){const h=this.$('br-hud'),q=this.$('br-quickshop');if(h)v?h.classList.remove('hidden'):h.classList.add('hidden');if(q)v?q.classList.remove('hidden'):q.classList.add('hidden');}

  buildLevelGrid(unlocked,onPick){
    const grid=this.$('level-grid');if(!grid)return;grid.innerHTML='';
    const colors=['#7a8c5a','#4a6b3a','#c2a878','#bec9d2','#8a8f80'];
    LEVELS.forEach((lv,i)=>{const locked=i>unlocked;const card=document.createElement('div');card.className='level-card'+(locked?' locked':'');
      card.innerHTML=`<span class="tag" style="color:${colors[i]}">${lv.tag}</span><div class="num">0${i+1}</div><h3>${lv.name}</h3><p>${lv.desc}</p>`;
      if(!locked)card.addEventListener('click',()=>onPick(i));grid.appendChild(card);});
  }
  updateInventory(){
    const g=this.game;if(!g||!g.player.inventory)return;const inv=g.player.inventory;
    const cap=this.$('inv-cap'),max=this.$('inv-max'),fill=this.$('inv-cap-fill'),grid=this.$('inv-grid');if(!grid)return;
    if(cap)cap.textContent=inv.used.toFixed(0);if(max)max.textContent=inv.capacity;if(fill)fill.style.width=Math.min(100,inv.used/inv.capacity*100)+'%';
    grid.innerHTML='';
    const keys=Object.keys(inv.items).filter(k=>inv.items[k]>0);
    for(let i=0;i<Math.max(12,keys.length);i++){
      const slot=document.createElement('div');const key=keys[i];
      if(!key){slot.className='inv-slot empty';slot.innerHTML='<div class="ico">·</div>';}
      else{const def=ITEM_DEFS[key];slot.className='inv-slot';
        slot.innerHTML=`<span class="ct">x${inv.items[key]}</span><div class="ico" style="color:#${new THREE.Color(def.color).getHexString()}">${def.icon}</div><div class="nm">${def.name}</div>`;
        slot.addEventListener('click',()=>{const msg=inv.use(key,g);if(msg){this.toast(msg,1.2);this.updateInventory();}});}
      grid.appendChild(slot);
    }
  }
  showResult(data){
    const {win,score,kills,accuracy,time,levelIndex,isLast}=data;
    this.$('result-badge').textContent=win?(isLast?'囚岛通关':'生存成功'):'生存失败';this.$('result-badge').classList.toggle('fail',!win);
    this.$('result-title').innerHTML=(win?(isLast?'囚岛通关':'生存成功'):'生存失败')+` <small>${win?'SURVIVED':'ELIMINATED'}</small>`;
    this.$('res-score').textContent=score;this.$('res-kills').textContent=kills;this.$('res-acc').textContent=accuracy+'%';this.$('res-time').textContent=time;
    const next=this.$('btn-next');next.style.display=(win&&!isLast)?'':'none';this.show('result');
  }
  update(dt,game){
    const p=game.player;
    if(this.el['hp-fill'])this.el['hp-fill'].style.width=Math.max(0,p.hp/p.maxHp*100)+'%';
    if(this.el['hp-num'])this.el['hp-num'].textContent=Math.ceil(p.hp);
    if(this.el['shield-fill'])this.el['shield-fill'].style.width=Math.max(0,p.shield/p.maxShield*100)+'%';
    if(this.el['shield-num'])this.el['shield-num'].textContent=Math.ceil(p.shield);
    // SCUM 分部位身体图
    if(p.body&&this.el['body-map']){
      const bm=this.el['body-map'];
      bm.querySelectorAll('.bm-part').forEach(el=>{
        let k=el.dataset.part;
        if(k==='armL2')k='armL';if(k==='armR2')k='armR';
        const part=p.body.parts[k];if(!part)return;
        const hp=part.hp;
        const color=hp>65?'#4a8c58':hp>35?'#c8a13a':hp>15?'#d8722e':'#c0392b';
        el.style.background=color;
        el.classList.toggle('bleeding',part.wounds.some(w=>w.type==='bleed'));
        el.classList.toggle('fracture',part.wounds.some(w=>w.type==='fracture'));
      });
      const st=this.el['bm-status'];
      if(st){
        const bleed=p.body.anyWound('bleed'),frac=p.body.anyWound('fracture');
        st.textContent=p.body.unconscious?'昏迷':bleed?'🩸流血':frac?'🦴骨折':p.body.blood<50?'低血压':'';
      }
    }
    if(this.el['ammo-cur'])this.el['ammo-cur'].textContent=p.ammo[p.weaponId]??0;
    if(this.el['ammo-res'])this.el['ammo-res'].textContent=p.reserve[p.weaponId]??0;
    if(this.el['weapon-name'])this.el['weapon-name'].textContent=p.weapon.name;
    if(this.el.score)this.el.score.textContent=game.score;
    if(this.el['enemy-count'])this.el['enemy-count'].textContent=game.enemies.aliveCount();
    if(game.combo>=2){this.el.combo.textContent=`连杀 x${game.combo}`;this.el.combo.classList.add('show');}else this.el.combo.classList.remove('show');
    if(game.levelDef){this.el['level-name'].textContent=game.levelDef.name;this.el['level-index'].textContent=`区域 0${game.levelIndex+1} / 05`;this.el['objective-text'].textContent=game.levelDef.objective;}
    if(game.fpsAccum>0.45)this.el.fps.textContent=game.fps+' FPS';
    // 武器槽：显示当前携带2把
    document.querySelectorAll('.wslot').forEach((s,i)=>{s.classList.toggle('active',i===p.wIdx);const sp=s.querySelector('span');if(sp&&p.slotIds[i])sp.textContent=(WEAPON_BY_ID[p.slotIds[i]]?.short||'武器').slice(0,8);});
    if(this.damageT>0){this.damageT-=dt;this.el['damage-flash'].style.opacity=Math.min(0.7,this.damageT*2.2);}else this.el['damage-flash'].style.opacity=0;
    if(this.killT>0){this.killT-=dt;this.el['kill-flash'].style.opacity=Math.min(1,this.killT*4);}else this.el['kill-flash'].style.opacity=0;
    if(this.hitT>0){this.hitT-=dt;if(this.hitT<=0)this.el.hitmarker.classList.remove('show');}
    if(this.crossT>0){this.crossT-=dt;if(this.crossT<=0)this.el.crosshair.classList.remove('fire');}
    if(this.toastT>0){this.toastT-=dt;if(this.toastT<=0)this.el.toast.classList.remove('show');}
    const boss=game.enemies.boss;if(boss)this.setBoss(boss.alive,boss.hp/boss.maxHp);else this.setBoss(false);
    this.drawMinimap(game);
  }
  drawMinimap(game){
    const c=this.miniCtx;if(!c)return;const W=160,H=160;c.clearRect(0,0,W,H);
    c.fillStyle='rgba(30,36,28,0.6)';c.fillRect(0,0,W,H);
    const px=W/2,py=H/2,scale=0.55;
    // 空投
    if(game.airdrops)for(const a of game.airdrops.list){const x=px+(a.x-game.player.pos.x)*scale,y=py+(a.z-game.player.pos.z)*scale;if(x>=0&&x<=W&&y>=0&&y<=H){c.fillStyle='#e0b84a';c.beginPath();c.arc(x,y,4,0,6.28);c.fill();}}
    // 敌人/人机
    for(const e of game.enemies.list){if(!e.alive)continue;const x=px+(e.group.position.x-game.player.pos.x)*scale,y=py+(e.group.position.z-game.player.pos.z)*scale;if(x<0||x>W||y<0||y>H)continue;c.fillStyle='#d86a4a';c.beginPath();c.arc(x,y,2.6,0,6.28);c.fill();}
    if(game.multiplayer&&game.net){for(const p of game.net.players.values()){const d=p.data;if(!d.alive)continue;const x=px+(d.x-game.player.pos.x)*scale,y=py+(d.z-game.player.pos.z)*scale;if(x<0||x>W||y<0||y>H)continue;c.fillStyle='#7fd48a';c.beginPath();c.arc(x,y,2.6,0,6.28);c.fill();}}
    // 玩家
    c.save();c.translate(px,py);c.rotate(-game.player.yaw);c.fillStyle='#fff';c.beginPath();c.moveTo(0,-8);c.lineTo(5,6);c.lineTo(0,3);c.lineTo(-5,6);c.closePath();c.fill();c.restore();
  }
}
const ITEM_BASE={medkit:180,bandage:45,splint:70,painkill:55,survkit:320,bloodbag:400,shield:140,ammo:120,grenade:260,TNT:520,material:90,food:60,water:45,goldbar:8800};
const ITEM_ICON={medkit:'➕',bandage:'🩹',splint:'🦴',painkill:'💊',survkit:'🩺',bloodbag:'🩸',shield:'🛡',ammo:'🔫',grenade:'💣',TNT:'💥',material:'🔩',food:'🥫',water:'💧',goldbar:'🪙'};
