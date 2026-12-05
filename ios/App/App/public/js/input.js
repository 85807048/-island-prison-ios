// ===== 输入系统：键鼠 + 手机虚拟摇杆 =====
export class Input {
  constructor(){
    this.keys=new Set(); this.pressed=new Set();
    this.lookX=0; this.lookY=0;
    this.mouseDown=false; this.rightDown=false;
    this.touch={mx:0,my:0,fire:false,jump:false,reload:false,sprint:false};
    this.isMobile=('ontouchstart' in window)||navigator.maxTouchPoints>0;
    this.locked=false; this.canvas=null; this.cb={};
    this.sensitivity=0.0021;
    this._lastTouch=null;
  }
  init(canvas,cb){
    this.canvas=canvas; this.cb=cb;
    // 键盘
    window.addEventListener('keydown',e=>{
      if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) e.preventDefault();
      if(!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
      if(e.code==='Escape' && this.cb.onPause) this.cb.onPause();
      const dm=e.code.match(/^Digit([1-8])$/);
      if(dm) this.cb.onWeapon?.(parseInt(dm[1])-1);
      if(e.code==='KeyV') this.cb.onView?.();
      if(e.code==='KeyB') this.cb.onInventory?.();
    });
    window.addEventListener('keyup',e=>this.keys.delete(e.code));
    window.addEventListener('blur',()=>{this.keys.clear();this.mouseDown=false;});
    // 鼠标视角
    document.addEventListener('mousemove',e=>{
      if(this.locked){ this.lookX+=e.movementX; this.lookY+=e.movementY; }
    });
    canvas.addEventListener('mousedown',e=>{
      if(!this.locked){ this.requestLock(); return; }
      if(e.button===0) this.mouseDown=true;
      if(e.button===2) this.rightDown=true;
    });
    window.addEventListener('mouseup',e=>{
      if(e.button===0) this.mouseDown=false;
      if(e.button===2) this.rightDown=false;
    });
    canvas.addEventListener('contextmenu',e=>e.preventDefault());
    document.addEventListener('pointerlockchange',()=>{
      this.locked=document.pointerLockElement===canvas;
      if(!this.locked && this.cb.onUnlock) this.cb.onUnlock();
    });
    this._initTouch();
  }
  requestLock(){ try{ if(this.canvas&&this.canvas.requestPointerLock&&document.contains(this.canvas)){ const r=this.canvas.requestPointerLock(); if(r&&r.catch)r.catch(()=>{}); } }catch(e){} }
  exitLock(){ if(document.pointerLockElement) document.exitPointerLock(); }

  _initTouch(){
    const stick=document.getElementById('move-stick');
    const knob=document.getElementById('move-knob');
    const look=document.getElementById('look-zone');
    if(stick&&knob){
      const radius=42;
      const move=(x,y)=>{
        const r=stick.getBoundingClientRect();
        let dx=(x-(r.left+r.width/2))/radius, dy=(y-(r.top+r.height/2))/radius;
        const len=Math.hypot(dx,dy); if(len>1){dx/=len;dy/=len;}
        this.touch.mx=dx; this.touch.my=dy;
        knob.style.transform=`translate(${dx*radius}px,${dy*radius}px)`;
      };
      stick.addEventListener('touchstart',e=>{e.preventDefault();move(e.touches[0].clientX,e.touches[0].clientY);},{passive:false});
      stick.addEventListener('touchmove',e=>{e.preventDefault();move(e.touches[0].clientX,e.touches[0].clientY);},{passive:false});
      const end=e=>{e.preventDefault();this.touch.mx=0;this.touch.my=0;knob.style.transform='translate(0,0)';};
      stick.addEventListener('touchend',end,{passive:false});
      stick.addEventListener('touchcancel',end,{passive:false});
    }
    if(look){
      look.addEventListener('touchstart',e=>{e.preventDefault();this._lastTouch={x:e.touches[0].clientX,y:e.touches[0].clientY};},{passive:false});
      look.addEventListener('touchmove',e=>{
        e.preventDefault();
        if(!this._lastTouch){this._lastTouch={x:e.touches[0].clientX,y:e.touches[0].clientY};return;}
        const t=e.touches[0];
        this.lookX+=(t.clientX-this._lastTouch.x)*1.6;
        this.lookY+=(t.clientY-this._lastTouch.y)*1.6;
        this._lastTouch={x:t.clientX,y:t.clientY};
      },{passive:false});
      const end=e=>{e.preventDefault();this._lastTouch=null;};
      look.addEventListener('touchend',end,{passive:false});
      look.addEventListener('touchcancel',end,{passive:false});
    }
    const bind=(id,down,up)=>{
      const el=document.getElementById(id); if(!el) return;
      el.addEventListener('touchstart',e=>{e.preventDefault();down();},{passive:false});
      el.addEventListener('touchend',e=>{e.preventDefault();up();},{passive:false});
      el.addEventListener('touchcancel',e=>{e.preventDefault();up();},{passive:false});
      el.addEventListener('mousedown',e=>{e.preventDefault();down();});
      window.addEventListener('mouseup',e=>{up();});
    };
    bind('t-fire',()=>this.touch.fire=true,()=>this.touch.fire=false);
    bind('t-jump',()=>{this.pressed.add('Space');},()=>{});
    bind('t-reload',()=>{this.pressed.add('KeyR');},()=>{});
    bind('t-sprint',()=>this.touch.sprint=true,()=>this.touch.sprint=false);
    bind('t-weapon',()=>this.cb.onWeapon?.((this.cb.getWeapon?.()??0)+1),()=>{});
    bind('t-view',()=>this.cb.onView?.(),()=>{});
  }

  // 每帧读取后清零增量
  getLook(){
    const x=this.lookX*this.sensitivity, y=this.lookY*this.sensitivity;
    this.lookX=0; this.lookY=0;
    return {x,y};
  }
  getMove(){
    let x=0,z=0;
    if(this.keys.has('KeyW')||this.keys.has('ArrowUp')) z-=1;
    if(this.keys.has('KeyS')||this.keys.has('ArrowDown')) z+=1;
    if(this.keys.has('KeyA')||this.keys.has('ArrowLeft')) x-=1;
    if(this.keys.has('KeyD')||this.keys.has('ArrowRight')) x+=1;
    x+=this.touch.mx; z+=this.touch.my;
    const len=Math.hypot(x,z); if(len>1){x/=len;z/=len;}
    return {x,z};
  }
  isFire(){ return this.mouseDown||this.touch.fire; }
  isAim(){ return this.rightDown; }
  isSprint(){ return this.keys.has('ShiftLeft')||this.keys.has('ShiftRight')||this.touch.sprint; }
  just(code){ return this.pressed.has(code); }
  endFrame(){ this.pressed.clear(); }
}
