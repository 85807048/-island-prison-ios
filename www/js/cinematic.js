import * as THREE from 'three';

// ===== 写实电影级后期：轻微对比/饱和度 + 极淡暗角 + 胶片颗粒（无赛博冷调/色差）=====
export const CinematicShader={
  name:'CinematicShader',
  uniforms:{
    tDiffuse:{value:null},
    uTime:{value:0},
    uVignette:{value:0.55},
    uGrain:{value:0.014},
    uAberration:{value:0.0},
    uContrast:{value:1.03},
    uSaturation:{value:1.02},
    uTint:{value:new THREE.Color(0x000000)},
    uFlash:{value:0.0},
  },
  vertexShader:`
    varying vec2 vUv;
    void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }
  `,
  fragmentShader:`
    uniform sampler2D tDiffuse;
    uniform float uTime,uVignette,uGrain,uAberration,uContrast,uSaturation,uFlash;
    uniform vec3 uTint;
    varying vec2 vUv;
    float rand(vec2 co){ return fract(sin(dot(co.xy,vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec2 uv=vUv;
      vec2 dir=uv-0.5;
      float dist=length(dir);
      float ab=uAberration*dist;
      vec3 col;
      col.r=texture2D(tDiffuse,uv+dir*ab).r;
      col.g=texture2D(tDiffuse,uv).g;
      col.b=texture2D(tDiffuse,uv-dir*ab).b;
      // 对比度（写实：轻微）
      col=(col-0.5)*uContrast+0.5;
      // 饱和度（自然）
      float lum=dot(col,vec3(0.299,0.587,0.114));
      col=mix(vec3(lum),col,uSaturation);
      col+=uTint*(1.0-lum);
      col+=uFlash;
      // 柔和暗角
      float vig=smoothstep(1.05,0.28,dist*uVignette);
      col*=mix(0.72,1.0,vig);
      // 极细胶片颗粒
      float g=(rand(uv*vec2(1234.0,5678.0)+uTime)-0.5)*uGrain;
      col+=g;
      gl_FragColor=vec4(col,1.0);
    }
  `
};
