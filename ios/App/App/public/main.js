import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CinematicShader } from './cinematic.js';
import { Inventory } from './inventory.js';
import { Pickups } from './pickups.js';
import { Airdrops } from './airdrop.js';
import { Network } from './network.js';
import { Character } from './character.js';
import { LEVELS, WEAPONS, WEAPON_BY_ID, DEFAULT_LOADOUT, STORAGE_KEY } from './config.js';
import { Input } from './input.js';
import { AudioSystem } from './audio.js';
import { Effects } from './effects.js';
import { Player } from './player.js';
import { Enemies } from './enemies.js';
import { UI } from './ui.js';
import { buildLevel } from './levels.js';
import { CharacterCreator } from './characterCreator.js';
import { CCPreview } from './ccPreview.js';

class Game{
  constructor(){
    this.canvas=document.getElementById('game');
    this.isMobile=('ontouchstart' in window)||navigator.maxTouchPoints>0||window.innerWidth<820;
    this.quality=this.isMobile?'low':'high';
    this.state='menu';this.time=0;this.last=performance.now();
    this.score=0;this.combo=0;this.comboTimer=0;this.kills=0;
    this.levelIndex=0;this.levelDef=null;this.currentLevel=null;
    this.levelStart=0;this.fps=60;this.fpsAccum=0;this.frameCount=0;
    this.endTimer=0;this.pendingResult=null;
    this._tmp=new THREE.Vector3();this._ray=new THREE.Ray();
    this.unlocked=this._loadSave();
    this._initRenderer();
    this.input=new Input();
    this.audio=new AudioSystem();
    this.effects=new Effects(this.scene,this.quality);
    this.creator=new CharacterCreator(); // 捏脸外观（在玩家模型创建前应用）
    this.player=new Player(this.camera,this.scene);
    this.player.setLoadout(DEFAULT_LOADOUT);
    this.enemies=new Enemies();
    this.player.inventory=new Inventory();this.player.inventory.reset();
    this.pickups=new Pickups(this.scene);
    this.airdrops=new Airdrops(this.scene);
    this.net=new Network(this);
    this.character=new Character();this.character.load(this._loadCharacter());
    this.multiplayer=false;
    this.ui=new UI();this.ui.game=this;
    this._bindUI();
    this.input.init(this.canvas,{
      onPause:()=>{if(this.state==='playing')this.pause();},
      onUnlock:()=>{if(this.state==='playing'&&!this.inventoryOpen)this.pause();},
      onWeapon:(i)=>{if(this.state!=='playing')return;const n=this.player.slotIds.length;i=((i%n)+n)%n;this.player.switchWeapon(i);},
      onView:()=>{if(this.state==='playing'){const t=this.player.toggleView();this.ui.toast(t?'第三人称视角':'第一人称视角',1.2);this.audio.play('ui');}},
      onInventory:()=>this.toggleInventory(),
      getWeapon:()=>this.player.wIdx,
    });
    this._loadLevel(0,true);
    this.player.rig.visible=false;
    this._loadWeaponModels();
    window.addEventListener('resize',()=>this._resize());
    this.loop=this.loop.bind(this);
    requestAnimationFrame(this.loop);
    setTimeout(()=>{this.ui.hide('loading');this.ui.show('menu');},1500);
  }
  _initRenderer(){
    const r=new THREE.WebGLRenderer({canvas:this.canvas,antialias:this.quality!=='low',powerPreference:'high-performance',stencil:false});
    r.setPixelRatio(Math.min(window.devicePixelRatio||1,this.quality==='low'?1:1.6));
    r.setSize(window.innerWidth,window.innerHeight);
    r.shadowMap.enabled=this.quality!=='low';r.shadowMap.type=THREE.PCFSoftShadowMap;
    r.toneMapping=THREE.ACESFilmicToneMapping;
    r.toneMappingExposure=1.28; // 写实：自然明亮不过曝
    r.outputColorSpace=THREE.SRGBColorSpace;this.renderer=r;
    this.scene=new THREE.Scene();
    this.camera=new THREE.PerspectiveCamera(76,window.innerWidth/window.innerHeight,0.05,600);
    this.scene.add(this.camera);
    this.composer=new EffectComposer(r);
    this.composer.addPass(new RenderPass(this.scene,this.camera));
    // 写实质感：不使用霓虹 Bloom，保持自然光照
    this.composer.addPass(new OutputPass());
    this.cinematic=new ShaderPass(CinematicShader);
    this.cinematic.uniforms.uVignette.value=0.55;
    this.cinematic.uniforms.uContrast.value=1.03;
    this.cinematic.uniforms.uSaturation.value=1.02;
    if(this.isMobile){this.cinematic.uniforms.uGrain.value=0.012;this.cinematic.uniforms.uAberration.value=0.0;}
    this.composer.addPass(this.cinematic);
  }
  _loadWeaponModels(){
    // 使用程序化写实枪械模型（按类别区分造型），保证任意枪械都稳定显示清晰。
    // 真实 GLB 枪械模型加载后会出现朝向/尺寸异常（黑块），故不启用替换。
    // 593 把枪按 10 个类别生成对应写实造型，切换武器即时生效。
  }
  _resize(){const w=window.innerWidth,h=window.innerHeight;this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.renderer.setSize(w,h);this.composer.setSize(w,h);}
  _loadSave(){try{return Math.min(4,Math.max(0,parseInt(localStorage.getItem(STORAGE_KEY)||'0')||0));}catch(e){return 0;}}
  _save(){try{localStorage.setItem(STORAGE_KEY,String(this.unlocked));}catch(e){}}
  _loadCharacter(){try{return JSON.parse(localStorage.getItem('survival-frontline-character')||'null');}catch(e){return null;}}
  _saveCharacter(){try{localStorage.setItem('survival-frontline-character',JSON.stringify(this.character.serialize()));}catch(e){}this.character.load(this._loadCharacter());}

  // 手机全屏 + 锁定横屏（必须在用户点击手势里调用）
  _enterFullscreen(){
    const el=document.documentElement;
    try{
      if(el.requestFullscreen)el.requestFullscreen().catch(()=>{});
      else if(el.webkitRequestFullscreen)el.webkitRequestFullscreen();
    }catch(e){}
    // 尝试锁横屏：Android Chrome 支持；iOS Safari 不支持，靠 CSS 提示用户手动转
    setTimeout(()=>{
      try{
        const so=screen.orientation;
        if(so&&so.lock)so.lock('landscape').catch(()=>{});
      }catch(e){}
    },300);
  }

  _bindUI(){
    // 竖屏提示层的"横屏并全屏开始"按钮
    const rb=document.getElementById('btn-rotate-full');
    if(rb)rb.addEventListener('click',()=>{this.audio.init();this._enterFullscreen();this.ui.toast('请把手机横过来',3);});
    const on=(id,fn)=>{const e=document.getElementById(id);if(e)e.addEventListener('click',()=>{this.audio.init();this.audio.play('ui');fn();});};
    on('btn-start',()=>{this._enterFullscreen();this.startLevel(Math.min(this.unlocked,LEVELS.length-1));});
    on('btn-levels',()=>{this.ui.buildLevelGrid(this.unlocked,i=>this.startLevel(i));this.ui.showScreen('level-select');});
    on('btn-help',()=>this.ui.showScreen('help'));
    on('btn-settings',()=>this.ui.showScreen('settings'));
    on('btn-cc',()=>this._openCreator());
    on('btn-cc-back',()=>this._closeCreator());
    on('btn-multiplayer',()=>{this.ui.showScreen('lobby');this._initLobby();});
    on('btn-join-battle',()=>{
      const name=(document.getElementById('lobby-name')?.value||'').trim();
      this.ui.setBRVisible(true);this.joinMultiplayer(name);
    });
    const quick=document.getElementById('br-quickshop');if(quick)quick.addEventListener('click',()=>this.toggleInventory(true));
    on('btn-revive-gold',()=>{this.net.revive('gold');this.ui.hide('death-panel');});
    on('btn-revive-free',()=>{this.net.revive('free');this.ui.hide('death-panel');});
    this.onDeath=(gold)=>{this.ui.show('death-panel');const n=document.getElementById('death-gold-num');if(n)n.textContent=gold;};
    this.onRevived=(msg)=>{this.ui.toast(msg,2.5);this.ui.hide('death-panel');};
    this.ui.net=this.net;this.net.onBatch=()=>this.ui.renderLobby(this.net);
    document.querySelectorAll('[data-back]').forEach(e=>e.addEventListener('click',()=>{this.audio.play('ui');if(this.multiplayer)this.leaveMultiplayer();else this.ui.showScreen('menu');}));
    this._setupSettings();
    on('btn-resume',()=>this.resume());
    on('btn-restart',()=>this.startLevel(this.levelIndex));
    on('btn-quit',()=>this.toMenu());
    on('btn-next',()=>this.startLevel(Math.min(LEVELS.length-1,this.levelIndex+1)));
    on('btn-retry',()=>this.startLevel(this.levelIndex));
    on('btn-result-menu',()=>this.toMenu());
    const invClose=document.getElementById('inv-close');if(invClose)invClose.addEventListener('click',()=>this.toggleInventory(false));
  }
  // 捏脸面板：独立 3D 预览窗，实时应用外观（无需进入战场）
  _openCreator(){
    this.ui.showScreen('cc-screen');
    const body=document.getElementById('cc-body');
    if(!body)return;
    // 初始化 3D 预览渲染器
    const canvas=document.getElementById('cc-canvas');
    if(canvas&&!this.ccPreview){this.ccPreview=new CCPreview(canvas);this.ccPreview.start();}
    else if(this.ccPreview)this.ccPreview.resize();
    const refresh=()=>{this._refreshAvatarLook();};
    const render=()=>{
      body.innerHTML=this.creator.renderHTML();
      body.querySelectorAll('[data-cc-key]').forEach(b=>b.addEventListener('click',()=>{
        const key=b.dataset.ccKey;let val=b.dataset.ccVal;
        if(val==='null')val=null;
        else if(val==='true'||val==='false')val=(val==='true');
        else if(key==='build')val=parseFloat(val);
        else if(key==='skin')val=parseInt(val);
        this.creator.set(key,val);this.audio.play('ui');
        refresh();render();
      }));
      const rnd=document.getElementById('cc-random');
      if(rnd)rnd.addEventListener('click',()=>{this.creator.randomize();refresh();render();this.audio.play('ui');});
      const rst=document.getElementById('cc-reset');
      if(rst)rst.addEventListener('click',()=>{this.creator.reset();refresh();render();this.audio.play('ui');});
    };
    render();refresh();
  }
  _closeCreator(){
    if(this.ccPreview){this.ccPreview.stop();}
    this.ui.showScreen('menu');
  }
  _refreshAvatarLook(){
    // 同步到 3D 预览窗 + 战场中的玩家模型
    if(this.ccPreview)this.ccPreview.applyLook(this.creator.look);
    const av=this.player.avatarReal;
    if(av&&av.applyLook)av.applyLook(this.creator.look);
  }
  toggleInventory(force){
    if(this.state!=='playing'&&force!==false)return;
    const panel=document.getElementById('inventory-panel');if(!panel)return;
    const willOpen=force===undefined?panel.classList.contains('hidden'):force;
    this.inventoryOpen=willOpen;
    if(willOpen){panel.classList.remove('hidden');this.ui.updateInventory();this.input.exitLock();}
    else{panel.classList.add('hidden');this.inventoryOpen=false;if(!this.isMobile&&this.state==='playing')this.input.requestLock();}
  }
  _setupSettings(){
    const KEY='survival-frontline-settings';
    const defaults={sens:100,music:60,sfx:80,gyro:'off',shake:'on',cine:'on'};let cfg=defaults;
    try{cfg=Object.assign({},defaults,JSON.parse(localStorage.getItem(KEY)||'{}'));}catch(e){}
    const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(cfg));}catch(e){}this.applySettings(cfg);};
    const bindRange=(id,valId,key)=>{const el=document.getElementById(id),lab=document.getElementById(valId);if(!el)return;el.value=cfg[key];if(lab)lab.textContent=cfg[key]+'%';el.addEventListener('input',()=>{cfg[key]=parseInt(el.value);if(lab)lab.textContent=cfg[key]+'%';this.applySettings(cfg);save();});};
    bindRange('set-sens','val-sens','sens');bindRange('set-music','val-music','music');bindRange('set-sfx','val-sfx','sfx');
    const bindOpts=(id,key)=>{const box=document.getElementById(id);if(!box)return;const btns=box.querySelectorAll('button');btns.forEach(b=>b.classList.toggle('on',b.dataset.val===String(cfg[key])));btns.forEach(b=>b.addEventListener('click',()=>{btns.forEach(x=>x.classList.remove('on'));b.classList.add('on');cfg[key]=b.dataset.val;save();this.audio.play('ui');}));};
    bindOpts('set-gyro','gyro');bindOpts('set-shake','shake');bindOpts('set-cine','cine');
    const qbox=document.getElementById('set-quality');if(qbox){const cur=this.quality;qbox.querySelectorAll('button').forEach(b=>{b.classList.toggle('on',b.dataset.val===cur);b.addEventListener('click',()=>{const q=b.dataset.val;if(q!==this.quality){qbox.querySelectorAll('button').forEach(x=>x.classList.remove('on'));b.classList.add('on');this.quality=q;this.isMobile=q==='low';this.ui.toast('画质已切换，重新开始生效',2);this.audio.play('ui');try{localStorage.setItem('survival-frontline-quality',q);}catch(e){}}});});}
    this.applySettings(cfg);
  }
  applySettings(cfg){
    if(this.input)this.input.sensitivity=0.0021*(cfg.sens/100);
    if(this.audio){this.audio.musicVolume=cfg.music/100;this.audio.sfxVolume=cfg.sfx/100;
      if(this.audio.musicGain)this.audio.musicGain.gain.value=cfg.music/100;if(this.audio.sfxGain)this.audio.sfxGain.gain.value=cfg.sfx/100;}
    if(this.cinematic)this.cinematic.enabled=cfg.cine!=='off';
    if(this.player)this.player.shakeEnabled=cfg.shake!=='off';
    this.gyroEnabled=cfg.gyro==='on';
    if(this.gyroEnabled&&!this._gyroBound){this._gyroBound=true;const enable=()=>{window.addEventListener('deviceorientation',e=>{if(!this.gyroEnabled||this.state!=='playing')return;const dx=(e.gamma||0)*0.0008,dy=(e.beta||0)*0.0006;this.player.yaw-=dx;this.player.pitch-=dy;});};
      if(typeof DeviceOrientationEvent!=='undefined'&&DeviceOrientationEvent.requestPermission){DeviceOrientationEvent.requestPermission().then(r=>{if(r==='granted')enable();}).catch(()=>{});}else enable();}
  }
  _loadLevel(i,background=false){
    if(this.currentLevel)this.currentLevel.dispose();
    this.enemies.clear(this);this.effects.clear();this.pickups.clear();this.airdrops.clear();
    this.levelIndex=i;this.levelDef=LEVELS[i];
    this.currentLevel=buildLevel(i,this.scene,this.quality);
    this.colliders=this.currentLevel.colliders;
    if(!background){
      this.player.reset(this.levelDef.playerSpawn);
      this.levelDef.enemies.forEach((type,k)=>{const p=this.currentLevel.spawns[k%this.currentLevel.spawns.length].clone();p.x+=(Math.random()-.5)*3;p.z+=(Math.random()-.5)*3;this.enemies.spawn(type,p,this);});
      this.score=0;this.combo=0;this.kills=0;this.comboTimer=0;
      this.levelStart=this.time;this.pendingResult=null;this.endAt=0;
      this.ui.setBoss(false);
      this.pickups.populate(['medkit','bandage','splint','painkill','survkit','bloodbag','shield','ammo','grenade','TNT','food','water'],40,110);
      // 生存模式：定时空投
      this._singleAirdropAt=this.time+25;
    }
  }
  startLevel(i){
    this.multiplayer=false;this._loadLevel(i,false);
    this.state='playing';this.ui.showScreen(null);this.ui.setHudVisible(true);this.ui.setTouchVisible(this.isMobile);
    this.ui.setBRVisible(false);this.player.rig.visible=true;
    this.audio.init();this.audio.startMusic();this.audio.play('levelstart');
    this.ui.toast(`区域 0${i+1} · ${this.levelDef.name}`,2.6);
    if(!this.isMobile)this.input.requestLock();
  }
  joinMultiplayer(name){
    this.multiplayer=true;this._loadLevel(0,false);this.enemies.clear(this);
    // 联机：不刷 AI 敌人，靠人机和空投
    this.state='playing';this.ui.showScreen(null);this.ui.setHudVisible(true);this.ui.setTouchVisible(this.isMobile);
    this.ui.setBRVisible(true);this.player.rig.visible=true;
    this.audio.init();this.audio.startMusic();
    if(this.net.connected)this.net.send({t:'rename',name:name||'战士'});else this.net.connect(name);
    this.ui.toast('🌐 已进入战场 · 生存模式',2);
    if(!this.isMobile)this.input.requestLock();
  }
  leaveMultiplayer(){this.multiplayer=false;this.net.disconnect();this.ui.setBRVisible(false);this.toMenu();}
  _initLobby(){
    this.ui.renderCharacter(this.character);
    if(!this.net.connected){this.net.connect((document.getElementById('lobby-name')?.value||'').trim());setTimeout(()=>this.ui.renderLobby(this.net),600);}
    else this.ui.renderLobby(this.net);
    document.querySelectorAll('.shop-tab').forEach(b=>{b.onclick=()=>{document.querySelectorAll('.shop-tab').forEach(x=>x.classList.remove('on'));b.classList.add('on');this.ui.renderShop(this.net,b.dataset.ch);this.audio.play('ui');};});
  }
  pause(){if(this.state!=='playing')return;this.state='paused';this.ui.showScreen('pause');this.ui.setTouchVisible(false);this.input.exitLock();}
  resume(){if(this.state!=='paused')return;this.state='playing';this.ui.showScreen(null);this.ui.setTouchVisible(this.isMobile);if(!this.isMobile)this.input.requestLock();}
  toMenu(){this.state='menu';this.ui.showScreen('menu');this.ui.setHudVisible(false);this.ui.setTouchVisible(false);this.ui.setBRVisible(false);this.player.rig.visible=false;this.input.exitLock();this.audio.stopMusic();this._loadLevel(this.levelIndex,true);}

  addScore(n){this.score+=n+(this.combo>1?Math.round(n*this.combo*0.15):0);}
  onEnemyKilled(enemy,head){
    this.kills++;this.combo++;this.comboTimer=3.5;this.ui.killFlash();this.ui.toast(head?'爆头击杀!':`击杀 ${enemy.cfg.label}`,0.9);
    // 掉落：有时少、有时丰富
    const rich=Math.random()<0.25;
    const drops=['ammo','medkit','bandage','splint','painkill','bloodbag','shield','grenade','TNT','material','food','water'];
    const n=rich?(5+Math.floor(Math.random()*6)):(1+Math.floor(Math.random()*3));
    for(let i=0;i<n;i++){const key=drops[Math.floor(Math.random()*drops.length)];const pos=enemy.group.position.clone();pos.x+=(Math.random()-.5)*2;pos.z+=(Math.random()-.5)*2;this.pickups.spawn(key,pos);}
    if(rich)this.ui.toast('💰 发现丰富物资掉落！',1.6);
    if(this.enemies.aliveCount()===0&&!this.pendingResult){this.pendingResult={win:true};this.endAt=performance.now()+1800;this.ui.toast('区域肃清!',1.8);this.audio.play('levelclear');}
  }
  onPlayerDeath(){this.pendingResult={win:false};this.endAt=performance.now()+1600;this.ui.toast('作战单元离线...',1.6);}
  _finishLevel(){
    const win=this.pendingResult.win;
    if(win){this.unlocked=Math.max(this.unlocked,Math.min(LEVELS.length-1,this.levelIndex+1));this._save();}
    const t=Math.floor(this.time-this.levelStart);const mm=Math.floor(t/60),ss=String(t%60).padStart(2,'0');
    this.ui.showResult({win,score:this.score,kills:this.kills,accuracy:this.player.accuracy,time:`${mm}:${ss}`,levelIndex:this.levelIndex,isLast:this.levelIndex===LEVELS.length-1});
    this.state='result';this.ui.setTouchVisible(false);this.input.exitLock();this.audio.stopMusic();this.player.rig.visible=false;
  }
  _updateProjectiles(dt){
    for(const p of this.effects.projectiles){if(!p.active)continue;p.life-=dt;if(p.life<=0){p.active=false;p.mesh.visible=false;continue;}
      const prev=this._tmp.copy(p.mesh.position).clone();p.mesh.position.addScaledVector(p.vel,dt);const pos=p.mesh.position;
      if(p.owner&&p.owner.cfg){const pc=this._tmp.set(this.player.pos.x,this.player.pos.y+1.2,this.player.pos.z);if(pos.distanceTo(pc)<1.15){this.player.takeDamage(p.damage,this);this.effects.explode(pos.clone(),p.color,0.45);p.active=false;p.mesh.visible=false;continue;}}
      let hitE=null;if(!(p.owner&&p.owner.cfg)){for(const e of this.enemies.list){if(!e.alive)continue;const ec=new THREE.Vector3(e.group.position.x,e.group.position.y+1.2*e.cfg.scale,e.group.position.z);if(pos.distanceTo(ec)<1.05*e.cfg.scale){hitE=e;break;}}}
      let hitWall=false;const dir=p.vel.clone().normalize();this._ray.set(prev,dir);const d=prev.distanceTo(pos),pt=new THREE.Vector3();
      for(const b of this.colliders){if(this._ray.intersectBox(b,pt)&&pt.distanceTo(prev)<=d){hitWall=true;break;}}
      if(pos.y<0)hitWall=true;
      if(hitE||hitWall){if(p.splash>0){this.effects.explode(pos.clone(),p.color,p.splash/2.6);this.audio.play('explode');if(hitE)hitE.damage(p.damage,false,this);for(const e of this.enemies.list){if(e.alive&&e!==hitE&&e.group.position.distanceTo(pos)<p.splash)e.damage(p.damage*0.5,false,this);}}else{if(hitE)hitE.damage(p.damage,false,this);this.effects.impact(pos.clone(),p.color);}p.active=false;p.mesh.visible=false;}
    }
  }
  loop(now){
    requestAnimationFrame(this.loop);
    const dt=Math.min(0.05,(now-this.last)/1000);this.last=now;this.time+=dt;
    if(this.state==='playing'){
      this.character.update(dt);
      // 生存惩罚：饥饿/口渴归零持续掉血
      if(this.character.hunger<=0||this.character.thirst<=0){this.player.hp-=dt*2.5;if(this.player.hp<=0)this.player.takeDamage(0.1,this);}
      this.player.update(dt,this);
      if(this.multiplayer){this.net.update(dt);}
      else{this.enemies.update(dt,this);
        // 生存空投
        if(this.time>=this._singleAirdropAt){this.airdrops.randomSpawn(110);this._singleAirdropAt=this.time+60;}}
      this.pickups.update(dt,this);
      this.airdrops.update(dt,this);
      this._updateProjectiles(dt);this.effects.update(dt);
      this.currentLevel?.update(dt,this.time);this.ui.update(dt,this);
      if(this.multiplayer)this.ui.updateBRHUD(this.net);
      if(this.comboTimer>0){this.comboTimer-=dt;if(this.comboTimer<=0)this.combo=0;}
      if(this.endAt&&performance.now()>=this.endAt){this.endAt=0;this._finishLevel();}
    }else if(this.state==='menu'){
      const t=this.time*0.08;
      this.camera.position.set(Math.sin(t)*24,9,Math.cos(t)*24+8);
      this.camera.lookAt(0,3.5,-2);
      this.currentLevel?.update(dt,this.time);this.effects.update(dt);
    }else{this.effects.update(dt);}
    if(this.player&&this.player.shakeEnabled===false)this.effects.shake=0;
    this.cinematic.uniforms.uTime.value=this.time;
    this.composer.render();
    this.fpsAccum+=dt;this.frameCount++;
    if(this.fpsAccum>0.5){this.fps=Math.round(this.frameCount/this.fpsAccum);this.fpsAccum=0;this.frameCount=0;}
    this.input.endFrame();
  }
}
window.addEventListener('error',e=>console.error('[SURVIVAL FRONTLINE]',e.error||e.message));
window.__game=new Game();
