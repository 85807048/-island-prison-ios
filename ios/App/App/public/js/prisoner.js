import * as THREE from 'three';

// ============================================================
// 实体建模囚犯 —— 纯 3D 几何，无任何贴图/图片
// 参照 SCUM(人渣) 真实造型：
//   男生：橙色囚服 + 短发/黑针织帽 + 肤色手 + 无马甲
//   女生：绿色囚服 + 黑色马尾辫 + 灰绿多口袋马甲 + 黑战术手套
//   真人比例 + 鹅蛋脸精致五官，各部位独立网格，材质完全分离。
// 关节 Group 层级支持走路/跑步/待机动画。
// ============================================================

// 囚服配色（可换色）
export const CLOTH_COLORS={
  orange:0xc45228, green:0x6a7245, grey:0x9a9786, blue:0x4a6a9c,
  tan:0xa98d5f, wine:0x7c3b3b, charcoal:0x42474a,
};
export const DEFAULT_SKIN=0xd8a878;

function mat(color,{rough=0.88,metal=0}={}){
  return new THREE.MeshStandardMaterial({color,roughness:rough,metalness:metal});
}
function capsule(r,len,material,rseg=14){
  const g=new THREE.CapsuleGeometry(r,Math.max(0.001,len-2*r),8,rseg);
  const m=new THREE.Mesh(g,material);m.castShadow=true;m.receiveShadow=true;return m;
}
function ellipsoid(rx,ry,rz,material,seg=18){
  const g=new THREE.SphereGeometry(1,seg,Math.max(10,seg/2));
  const m=new THREE.Mesh(g,material);m.scale.set(rx,ry,rz);m.castShadow=true;m.receiveShadow=true;return m;
}

/**
 * 创建实体建模囚犯
 * @param {object} look {gender:'male'|'female', skin:hex, uniform:key, build:number}
 */
export function buildPrisoner(look={}){
  const gender=look.gender==='male'?'male':'female';
  const isFemale=gender==='female';
  const skinHex=look.skin??DEFAULT_SKIN;
  const clothHex=CLOTH_COLORS[look.uniform]??(isFemale?CLOTH_COLORS.green:CLOTH_COLORS.orange);
  const build=look.build??1.0;

  const M={
    skin:mat(skinHex,{rough:0.88}),
    skinShadow:mat(new THREE.Color(skinHex).multiplyScalar(0.84),{rough:0.9}),
    cloth:mat(clothHex,{rough:0.92}),
    clothDark:mat(new THREE.Color(clothHex).multiplyScalar(0.8),{rough:0.92}),
    clothLight:mat(new THREE.Color(clothHex).lerp(new THREE.Color(0xffffff),0.12),{rough:0.92}),
    vest:mat(0x6f745f,{rough:0.9}),
    vestDark:mat(0x5a5f4c,{rough:0.9}),
    vestLight:mat(0x828770,{rough:0.9}),
    zipper:mat(0x3a3a34,{rough:0.65,metal:0.25}),
    hair:mat(0x201812,{rough:0.92}),
    beanie:mat(0x181818,{rough:0.95}),
    brow:mat(0x33261e,{rough:0.92}),
    eyeWhite:mat(0xf0ece4,{rough:0.35}),
    eyeIris:mat(0x5b7a8c,{rough:0.3}),
    pupil:mat(0x141414,{rough:0.25}),
    eyeShine:mat(0xffffff,{rough:0.2}),
    lip:mat(new THREE.Color(skinHex).lerp(new THREE.Color(0x9c4a44),0.55),{rough:0.75}),
    glove:mat(isFemale?0x24221f:skinHex,{rough:isFemale?0.85:0.88}),
    shoe:mat(0x2b2723,{rough:0.88}),
    belt:mat(0x2e2b26,{rough:0.8}),
  };

  const root=new THREE.Group();
  const figure=new THREE.Group();
  root.add(figure);

  // 关节层级
  const hip=new THREE.Group(); hip.position.y=0.92; figure.add(hip);
  const spine=new THREE.Group(); hip.add(spine);
  const chest=new THREE.Group(); chest.position.y=0.28; spine.add(chest);
  const neck=new THREE.Group(); neck.position.y=0.26; chest.add(neck);
  const head=new THREE.Group(); head.position.y=0.12; neck.add(head);

  // ---------- 躯干（囚服）----------
  const pelvis=ellipsoid(0.185,0.14,0.125,M.clothDark); pelvis.position.y=-0.02; hip.add(pelvis);
  const abdomen=ellipsoid(0.16,0.20,0.112,M.cloth); abdomen.position.y=0.13; spine.add(abdomen);
  const ribcage=ellipsoid(0.215,0.20,0.13,M.cloth); spine.add(ribcage);
  const chestMesh=ellipsoid(0.22,0.185,0.13,M.cloth); chestMesh.position.y=0.06; chest.add(chestMesh);
  const belt=new THREE.Mesh(new THREE.CylinderGeometry(0.19,0.19,0.05,20),M.belt);
  belt.position.y=-0.06; hip.add(belt);

  // ---------- 女生：灰绿多口袋马甲 ----------
  if(isFemale){
    const vestBody=ellipsoid(0.228,0.275,0.142,M.vest,20); vestBody.position.y=0.18; spine.add(vestBody);
    const zip=new THREE.Mesh(new THREE.BoxGeometry(0.02,0.44,0.012),M.zipper);
    zip.position.set(0,0.18,0.143); zip.castShadow=true; spine.add(zip);
    const zipPull=new THREE.Mesh(new THREE.BoxGeometry(0.028,0.035,0.016),M.vestDark);
    zipPull.position.set(0,0.40,0.152); spine.add(zipPull);
    function chestPocket(x){
      const g=new THREE.Group(); g.position.set(x,0.02,0.142); chest.add(g);
      const bag=new THREE.Mesh(new THREE.BoxGeometry(0.105,0.11,0.035),M.vestDark); bag.castShadow=true; g.add(bag);
      const flap=new THREE.Mesh(new THREE.BoxGeometry(0.115,0.045,0.02),M.vestLight); flap.position.set(0,0.07,0.012); flap.castShadow=true; g.add(flap);
      const snap=ellipsoid(0.008,0.008,0.005,M.zipper,8); snap.position.set(0,0.07,0.024); g.add(snap);
    }
    chestPocket(-0.105); chestPocket(0.105);
    function waistPocket(x){
      const g=new THREE.Group(); g.position.set(x,-0.02,0.148); spine.add(g);
      const bag=new THREE.Mesh(new THREE.BoxGeometry(0.095,0.10,0.03),M.vestDark); bag.castShadow=true; g.add(bag);
      const flap=new THREE.Mesh(new THREE.BoxGeometry(0.105,0.04,0.018),M.vestLight); flap.position.set(0,0.062,0.01); g.add(flap);
    }
    waistPocket(-0.13); waistPocket(0.13);
    function strap(s){
      const st=new THREE.Mesh(new THREE.BoxGeometry(0.055,0.22,0.02),M.vestDark);
      st.position.set(s*0.15,0.18,0.135); st.rotation.z=s*0.22; st.castShadow=true; chest.add(st);
    }
    strap(-1); strap(1);
    const collar=new THREE.Mesh(new THREE.TorusGeometry(0.09,0.028,8,20,Math.PI*1.5),M.vestDark);
    collar.rotation.x=Math.PI/2; collar.rotation.z=Math.PI*0.75; collar.position.set(0,0.24,0.01); chest.add(collar);
  }else{
    // 男生：囚服胸前编号布块 + 门襟（参考 SCUM 橙囚服背印）
    const placket=new THREE.Mesh(new THREE.BoxGeometry(0.022,0.5,0.012),M.clothDark);
    placket.position.set(0,0.02,0.135); chest.add(placket);
    const badge=new THREE.Mesh(new THREE.BoxGeometry(0.09,0.07,0.008),M.clothLight);
    badge.position.set(-0.10,0.05,0.142); chest.add(badge);
  }

  // ---------- 头 / 脸（真人比例，面朝 +Z）----------
  const neckMesh=capsule(0.058,0.15,M.skin); neckMesh.position.y=0.0; neck.add(neckMesh);
  const skull=ellipsoid(0.10,0.125,0.108,M.skin,24); skull.position.y=0.10; head.add(skull);
  const jaw=ellipsoid(0.082,0.072,0.092,M.skin,20); jaw.position.set(0,0.022,0.028); head.add(jaw);
  const chin=ellipsoid(0.048,0.032,0.045,M.skin,16); chin.position.set(0,-0.018,0.078); head.add(chin);
  const cheekL=ellipsoid(0.042,0.045,0.03,M.skin,14); cheekL.position.set(-0.052,0.068,0.082); head.add(cheekL);
  const cheekR=cheekL.clone(); cheekR.position.x=0.052; head.add(cheekR);
  const bridge=ellipsoid(0.013,0.048,0.016,M.skin,12); bridge.position.set(0,0.078,0.112); head.add(bridge);
  const noseTip=ellipsoid(0.021,0.017,0.02,M.skin,14); noseTip.position.set(0,0.042,0.128); head.add(noseTip);
  const nostrilL=ellipsoid(0.008,0.006,0.008,M.skinShadow,8); nostrilL.position.set(-0.014,0.034,0.135); head.add(nostrilL);
  const nostrilR=nostrilL.clone(); nostrilR.position.x=0.014; head.add(nostrilR);
  function ear(s){
    const g=new THREE.Group(); g.position.set(s*0.104,0.072,-0.005); head.add(g);
    g.add(ellipsoid(0.016,0.036,0.014,M.skin,12));
    const inner=ellipsoid(0.008,0.022,0.006,M.skinShadow,10); inner.position.set(0,0,0.01); g.add(inner);
    const lobe=ellipsoid(0.011,0.012,0.01,M.skin,10); lobe.position.set(0,-0.028,0.002); g.add(lobe);
  }
  ear(-1); ear(1);
  function eye(x){
    const g=new THREE.Group(); g.position.set(x,0.098,0.096); head.add(g);
    const socket=ellipsoid(0.031,0.017,0.006,M.skinShadow,14); socket.position.z=-0.002; g.add(socket);
    const white=ellipsoid(0.027,0.013,0.008,M.eyeWhite,16); white.position.z=0.003; g.add(white);
    const iris=ellipsoid(0.011,0.011,0.005,M.eyeIris,14); iris.position.set(0,0,0.010); g.add(iris);
    const pup=ellipsoid(0.005,0.005,0.003,M.pupil,12); pup.position.set(0,0,0.014); g.add(pup);
    const shine=ellipsoid(0.003,0.003,0.002,M.eyeShine,8); shine.position.set(-0.003,0.004,0.016); g.add(shine);
    const lid=ellipsoid(0.029,0.006,0.009,M.skin,14); lid.position.set(0,0.011,0.006); g.add(lid);
  }
  eye(-0.043); eye(0.043);
  function brow(x){
    const b=ellipsoid(0.033,0.006,0.008,M.brow,14);
    b.position.set(x,0.128,0.100); b.rotation.z=x<0?-0.09:0.09; head.add(b);
  }
  brow(-0.043); brow(0.043);
  const upperLip=ellipsoid(0.030,0.007,0.008,M.lip,14); upperLip.position.set(0,0.010,0.116); head.add(upperLip);
  const lowerLip=ellipsoid(0.029,0.009,0.008,M.lip,14); lowerLip.position.set(0,-0.002,0.115); head.add(lowerLip);

  // 头发：女生马尾 / 男生短发+黑帽
  if(isFemale){
    const hairCap=ellipsoid(0.105,0.095,0.112,M.hair,20); hairCap.position.set(0,0.165,-0.008); head.add(hairCap);
    const bangL=ellipsoid(0.045,0.028,0.05,M.hair,14); bangL.position.set(-0.04,0.175,0.075); bangL.rotation.z=0.3; head.add(bangL);
    const bangR=ellipsoid(0.045,0.028,0.05,M.hair,14); bangR.position.set(0.04,0.175,0.075); bangR.rotation.z=-0.3; head.add(bangR);
    const sideL=ellipsoid(0.022,0.075,0.045,M.hair,14); sideL.position.set(-0.098,0.10,-0.01); head.add(sideL);
    const sideR=sideL.clone(); sideR.position.x=0.098; head.add(sideR);
    const tie=ellipsoid(0.026,0.022,0.026,M.vestDark,12); tie.position.set(0,0.145,-0.105); head.add(tie);
    const pony1=ellipsoid(0.045,0.085,0.045,M.hair,14); pony1.position.set(0,0.06,-0.145); pony1.rotation.x=-0.25; head.add(pony1);
    const pony2=ellipsoid(0.030,0.075,0.030,M.hair,14); pony2.position.set(0,-0.03,-0.17); pony2.rotation.x=-0.35; head.add(pony2);
    const pony3=ellipsoid(0.018,0.05,0.018,M.hair,12); pony3.position.set(0,-0.10,-0.185); pony3.rotation.x=-0.4; head.add(pony3);
  }else{
    // 男生短发 + 黑色针织帽（参考 SCUM 男囚）
    const hairCap=ellipsoid(0.104,0.09,0.11,M.hair,18); hairCap.position.set(0,0.16,-0.008); head.add(hairCap);
    const sideL=ellipsoid(0.02,0.05,0.04,M.hair,12); sideL.position.set(-0.098,0.09,-0.01); head.add(sideL);
    const sideR=sideL.clone(); sideR.position.x=0.098; head.add(sideR);
    const beanie=ellipsoid(0.111,0.07,0.116,M.beanie,20); beanie.position.set(0,0.19,-0.005); head.add(beanie);
    const brim=new THREE.Mesh(new THREE.CylinderGeometry(0.107,0.107,0.028,20),M.beanie);
    brim.position.set(0,0.16,0); head.add(brim);
  }

  // ---------- 手臂（囚服袖 + 手：女生黑手套 / 男生肤色）----------
  function makeArm(side){
    const s=side==='L'?-1:1;
    const shoulder=new THREE.Group(); shoulder.position.set(s*0.205,0.10,0); chest.add(shoulder);
    const deltoid=ellipsoid(0.055,0.055,0.055,M.cloth,16); shoulder.add(deltoid);
    const upper=capsule(0.05,0.35,M.cloth); upper.position.y=-0.22; shoulder.add(upper);
    const elbow=new THREE.Group(); elbow.position.y=-0.355; shoulder.add(elbow);
    const fore=capsule(0.045,0.31,M.cloth); fore.position.y=-0.17; elbow.add(fore);
    const cuff=ellipsoid(0.048,0.03,0.048,M.clothDark,12); cuff.position.y=-0.30; elbow.add(cuff);
    const wrist=new THREE.Group(); wrist.position.y=-0.33; elbow.add(wrist);
    const hand=ellipsoid(0.046,0.072,0.032,M.glove,14); hand.position.y=-0.045; wrist.add(hand);
    const fingers=ellipsoid(0.038,0.045,0.025,M.glove,12); fingers.position.set(0,-0.10,0.012); wrist.add(fingers);
    const thumb=ellipsoid(0.015,0.038,0.015,M.glove,10); thumb.position.set(s*0.042,-0.03,0.02); wrist.add(thumb);
    return {shoulder,elbow,wrist};
  }
  const armL=makeArm('L'), armR=makeArm('R');

  // ---------- 腿（囚服长裤 + 鞋）----------
  // 关节世界坐标目标：脚底 y=0；大腿底 0.445 / 小腿顶 0.48 相互重叠，无缝
  function makeLeg(side){
    const s=side==='L'?-1:1;
    const thigh=new THREE.Group(); thigh.position.set(s*0.095,-0.01,0); hip.add(thigh);
    const upper=capsule(0.082,0.47,M.cloth); upper.position.y=-0.23; thigh.add(upper);       // 0.445~0.915
    const knee=new THREE.Group(); knee.position.y=-0.44; thigh.add(knee);                    // 世界 0.47
    const shin=capsule(0.066,0.44,M.cloth); shin.position.y=-0.21; knee.add(shin);            // 0.04~0.48
    const kneeCap=ellipsoid(0.068,0.075,0.072,M.cloth,12); kneeCap.position.y=0; knee.add(kneeCap);
    const cuff=ellipsoid(0.068,0.03,0.068,M.clothDark,12); cuff.position.y=-0.41; knee.add(cuff);
    const ankle=new THREE.Group(); ankle.position.y=-0.42; knee.add(ankle);                   // 世界 0.05
    const shoe=ellipsoid(0.082,0.05,0.135,M.shoe,16); shoe.position.set(0,0,0.045); ankle.add(shoe);
    const sole=new THREE.Mesh(new THREE.BoxGeometry(0.14,0.03,0.25),M.shoe); sole.position.set(0,-0.038,0.05); ankle.add(sole);
    return {thigh,knee,ankle};
  }
  const legL=makeLeg('L'), legR=makeLeg('R');

  figure.scale.setScalar(build);
  figure.rotation.y=Math.PI;
  figure.position.y=0.0;

  const shadow=new THREE.Mesh(
    new THREE.CircleGeometry(0.42,24),
    new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:0.32,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2; shadow.position.y=0.01; shadow.name='contactShadow';
  root.add(shadow);

  // ===== 换装 / 换色 =====
  // 注意：gender 改变需要重建模型（头发/马甲结构不同），此处只改颜色/体型
  function setLook(look={}){
    if(look.skin!==undefined){
      const h=look.skin;
      M.skin.color.setHex(h);
      M.skinShadow.color.setHex(h).multiplyScalar(0.84);
      M.lip.color.setHex(h).lerp(new THREE.Color(0x9c4a44),0.55);
      if(!isFemale)M.glove.color.setHex(h);
    }
    if(look.uniform!==undefined && CLOTH_COLORS[look.uniform]!==undefined){
      const h=CLOTH_COLORS[look.uniform];
      M.cloth.color.setHex(h);
      M.clothDark.color.setHex(h).multiplyScalar(0.8);
      M.clothLight.color.setHex(h).lerp(new THREE.Color(0xffffff),0.12);
    }
    if(look.build!==undefined)figure.scale.setScalar(look.build);
  }

  // ===== 动画 =====
  let anim='Idle', t=0;
  const parts={hip,spine,chest,neck,head,armL,armR,legL,legR};
  function setAnim(kind){
    const k=(kind||'Idle').toLowerCase();
    anim=(k==='walk'||k==='run')?k:'idle';
  }
  function update(dt){
    dt=Math.min(dt||0.016,0.05);
    t+=dt;
    if(anim==='idle'){
      const b=Math.sin(t*1.8)*0.012;
      chest.position.y=0.28+b;
      armL.shoulder.rotation.x=b*0.6; armR.shoulder.rotation.x=-b*0.6;
      armL.elbow.rotation.x=-0.05; armR.elbow.rotation.x=-0.05;
      legL.thigh.rotation.x=0; legR.thigh.rotation.x=0;
      legL.knee.rotation.x=0; legR.knee.rotation.x=0;
      head.rotation.y=Math.sin(t*0.5)*0.05;
    }else{
      const speed=anim==='run'?11:7;
      const sw=Math.sin(t*speed);
      const amp=anim==='run'?0.62:0.42;
      legL.thigh.rotation.x=sw*amp; legR.thigh.rotation.x=-sw*amp;
      legL.knee.rotation.x=Math.max(0,-sw)*amp*1.1; legR.knee.rotation.x=Math.max(0,sw)*amp*1.1;
      armL.shoulder.rotation.x=-sw*amp*0.9; armR.shoulder.rotation.x=sw*amp*0.9;
      armL.elbow.rotation.x=-0.25-Math.max(0,sw)*0.25; armR.elbow.rotation.x=-0.25-Math.max(0,-sw)*0.25;
      chest.position.y=0.28+Math.abs(Math.sin(t*speed))*0.02;
      head.rotation.y=0;
    }
  }

  return {group:root, figure, parts, materials:M, gender, setLook, setAnim, update};
}
