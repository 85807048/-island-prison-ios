// ===== 程序化音效合成系统（Web Audio API，零外部资源） =====
export class AudioSystem {
  constructor(){
    this.ctx=null; this.master=null; this.noiseBuf=null;
    this.enabled=true; this.musicTimer=null; this.step=0; this.musicOn=false;
    this.musicVolume=0.6; this.sfxVolume=0.8; this._target=this.master;
  }
  init(){
    if(this.ctx){ if(this.ctx.state==='suspended') this.ctx.resume(); return; }
    const AC=window.AudioContext||window.webkitAudioContext;
    if(!AC) return;
    this.ctx=new AC();
    this.master=this.ctx.createGain();
    this.master.gain.value=0.9;
    this.master.connect(this.ctx.destination);
    // 音效/音乐分离增益
    this.sfxGain=this.ctx.createGain(); this.sfxGain.gain.value=this.sfxVolume;
    this.musicGain=this.ctx.createGain(); this.musicGain.gain.value=this.musicVolume;
    this.sfxGain.connect(this.master); this.musicGain.connect(this.master);
    this._target=this.sfxGain;
    const len=this.ctx.sampleRate;
    this.noiseBuf=this.ctx.createBuffer(1,len,this.ctx.sampleRate);
    const d=this.noiseBuf.getChannelData(0);
    for(let i=0;i<len;i++) d[i]=Math.random()*2-1;
  }
  _now(){ return this.ctx.currentTime; }
  _tone(freq,dur,gain=0.3,type='sine',slideTo=null,delay=0){
    if(!this.ctx||!this.enabled) return;
    const t=this._now()+delay;
    const o=this.ctx.createOscillator(), g=this.ctx.createGain();
    o.type=type; o.frequency.setValueAtTime(freq,t);
    if(slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20,slideTo),t+dur);
    g.gain.setValueAtTime(gain,t);
    g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
    o.connect(g); g.connect(this._target||this.master);
    o.start(t); o.stop(t+dur+0.02);
  }
  _noise(dur,gain=0.3,filterFreq=2000,type='lowpass',delay=0,q=1){
    if(!this.ctx||!this.enabled) return;
    const t=this._now()+delay;
    const s=this.ctx.createBufferSource(); s.buffer=this.noiseBuf;
    const f=this.ctx.createBiquadFilter(); f.type=type; f.frequency.value=filterFreq; f.Q.value=q;
    const g=this.ctx.createGain();
    g.gain.setValueAtTime(gain,t);
    g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
    s.connect(f); f.connect(g); g.connect(this._target||this.master);
    s.start(t); s.stop(t+dur+0.02);
  }
  play(name){
    if(!this.ctx||!this.enabled) return;
    this._target=this.sfxGain||this.master;
    switch(name){
      case 'rifle':
        this._noise(0.12,0.35,3200,'lowpass');
        this._tone(180,0.10,0.24,'square',60);
        this._noise(0.05,0.14,6000,'highpass');
        break;
      case 'shotgun':
        this._noise(0.26,0.55,1800,'lowpass');
        this._tone(110,0.22,0.35,'sawtooth',35);
        this._noise(0.09,0.2,5000,'highpass');
        break;
      case 'plasma':
        this._tone(880,0.28,0.28,'sawtooth',140);
        this._tone(1320,0.2,0.14,'sine',220);
        this._noise(0.14,0.12,4000,'bandpass');
        break;
      case 'hit':      this._tone(1200,0.05,0.16,'square',700); break;
      case 'kill':     this._tone(900,0.12,0.2,'sine',1600); this._tone(1350,0.16,0.14,'sine',2200,0.04); break;
      case 'headshot': this._tone(1500,0.08,0.22,'square',2600); this._tone(2200,0.12,0.12,'sine',3000,0.05); break;
      case 'explode':
        this._noise(0.6,0.6,900,'lowpass');
        this._tone(90,0.5,0.5,'sine',28);
        this._noise(0.2,0.3,3000,'bandpass');
        break;
      case 'reload':   this._noise(0.05,0.2,2500,'bandpass'); this._tone(300,0.06,0.14,'square',180,0.28); break;
      case 'jump':     this._tone(320,0.12,0.12,'sine',520); break;
      case 'hurt':     this._tone(160,0.18,0.3,'sawtooth',70); this._noise(0.12,0.15,800,'lowpass'); break;
      case 'shield':   this._tone(600,0.2,0.16,'sine',200); break;
      case 'empty':    this._tone(200,0.05,0.18,'square',140); break;
      case 'enemyfire':this._tone(420,0.09,0.1,'sawtooth',150); break;
      case 'alert':    this._tone(700,0.12,0.2,'square',500); this._tone(500,0.14,0.18,'square',700,0.13); break;
      case 'levelstart':
        [440,554,659,880].forEach((f,i)=>this._tone(f,0.4,0.18,'triangle',f,i*0.11));
        break;
      case 'levelclear':
        [523,659,784,1047,1319].forEach((f,i)=>this._tone(f,0.5,0.2,'triangle',f,i*0.13));
        break;
      case 'ui':       this._tone(660,0.06,0.12,'sine',880); break;
      case 'boss':     this._tone(70,1.2,0.5,'sawtooth',40); this._noise(0.9,0.25,400,'lowpass'); break;
    }
  }
  // 简易 synthwave 背景律动
  startMusic(){
    if(!this.ctx||this.musicOn) return;
    this.musicOn=true; this.step=0;
    const bass=[55,55,65.4,49,55,55,73.4,49];
    const arp=[220,261.6,329.6,392,329.6,261.6,220,196];
    this.musicTimer=setInterval(()=>{
      if(!this.musicOn||!this.enabled) return;
      this._target=this.musicGain;
      const s=this.step%8;
      // kick
      if(s%2===0) this._tone(120,0.14,0.14,'sine',40);
      // hihat
      this._noise(0.03,0.035,7000,'highpass');
      // bass
      this._tone(bass[s],0.22,0.09,'sawtooth',bass[s]);
      // arp
      this._tone(arp[s],0.14,0.035,'square',arp[s]);
      this.step++;
    },230);
  }
  stopMusic(){ this.musicOn=false; if(this.musicTimer){clearInterval(this.musicTimer);this.musicTimer=null;} }
  setEnabled(v){ this.enabled=v; if(this.master) this.master.gain.value=v?0.55:0; }
}
