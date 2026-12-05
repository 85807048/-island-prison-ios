// 真实枪械数据库：500+ 把现实枪型。按类别生成，参数稳定可复现。
const H=(s)=>{let h=0;for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))|0;return Math.abs(h);};
const jit=(h,k,a=0.85,b=1.15)=>a+((h>>(k%20))%100)/100*(b-a);

// 类别基准参数
const CATS={
  pistol:{cn:'手枪',dmg:22,rate:0.17,mag:15,reserve:90,reload:1.3,spread:0.020,range:80,auto:false,recoil:0.018,sound:'rifle',pellets:1,models:['m416.glb']},
  smg:{cn:'冲锋枪',dmg:14,rate:0.070,mag:30,reserve:210,reload:1.5,spread:0.028,range:130,auto:true,recoil:0.012,sound:'rifle',pellets:1,models:['famas.glb','mp5.glb']},
  ar:{cn:'突击步枪',dmg:18,rate:0.090,mag:30,reserve:180,reload:1.7,spread:0.018,range:220,auto:true,recoil:0.014,sound:'rifle',pellets:1,models:['m416.glb','m16a4.glb','famas.glb','barrett.glb','sr25.glb']},
  dmr:{cn:'精确射手',dmg:44,rate:0.35,mag:10,reserve:70,reload:2.0,spread:0.009,range:280,auto:false,recoil:0.030,sound:'rifle',pellets:1,models:['sr25.glb','svd.glb','vss.glb']},
  sniper:{cn:'狙击步枪',dmg:92,rate:1.0,mag:5,reserve:35,reload:2.6,spread:0.003,range:340,auto:false,recoil:0.060,sound:'shotgun',pellets:1,models:['awm.glb','m200.glb','awm2.glb','barrett.glb','svd.glb','vss.glb']},
  shotgun:{cn:'霰弹枪',dmg:13,rate:0.70,mag:8,reserve:56,reload:2.1,spread:0.10,range:55,auto:false,recoil:0.045,sound:'shotgun',pellets:9,models:['spas12.glb']},
  lmg:{cn:'轻机枪',dmg:20,rate:0.075,mag:60,reserve:300,reload:3.2,spread:0.030,range:220,auto:true,recoil:0.020,sound:'rifle',pellets:1,models:['m416.glb','barrett.glb']},
  hmg:{cn:'重机枪',dmg:32,rate:0.060,mag:100,reserve:400,reload:4.5,spread:0.035,range:260,auto:true,recoil:0.035,sound:'shotgun',pellets:1,models:['barrett.glb']},
  launcher:{cn:'发射器',dmg:120,rate:1.4,mag:1,reserve:12,reload:2.8,spread:0.004,range:180,auto:false,recoil:0.08,sound:'shotgun',pellets:1,models:['m200.glb']},
  special:{cn:'特殊',dmg:60,rate:0.5,mag:8,reserve:48,reload:2.4,spread:0.015,range:200,auto:false,recoil:0.04,sound:'rifle',pellets:1,models:['vss.glb','svd.glb']},
};

// 真实枪型名称（逗号分隔）
const NAMES={
pistol:`Glock 17,Glock 18,Glock 19,Glock 20,Glock 21,Glock 22,Glock 23,Glock 26,Glock 27,Glock 30,Glock 34,Glock 35,Glock 40,Glock 41,Glock 43,Glock 44,Glock 45,Glock 47,Glock 48,Glock 17 Gen5,Glock 19X,
Colt M1911,Colt M1911A1,Colt Commander,Colt Gold Cup,Colt Python,Colt Anaconda,Colt Detective Special,Colt Mustang,
SIG P220,SIG P226,SIG P228,SIG P229,SIG P320,SIG P365,SIG P938,SIG SP2022,SIG P245,SIG P239,SIG P224,SIG Mosquito,
Beretta 92,92FS,Beretta M9,Beretta M9A1,Beretta Px4 Storm,Beretta APX,Beretta 8045,Beretta 9000S,Beretta 70S,Beretta 21A Bobcat,
Walther P38,Walther PPK,Walther PPK/S,Walther P99,Walther PPQ,Walther PPS,Walther PPX,Walther Q5 Match,Walther PD350,
HK USP,HK USP Compact,HK P2000,HK P30,HK P30SK,HK VP9,HK VP70,HK P7,HK P9S,HK HK45,HK USP Tactical,
FN Five-seveN,FN Hi-Power,Browning Hi-Power,Desert Eagle,Desert Eagle .50AE,Magnum Baby Eagle,
CZ 75,CZ 75B,CZ 82,CZ 83,CZ 97B,CZ P-07,CZ P-09,CZ P-10 C,CZ P-10 F,CZ Shadow 2,CZ 75 Compact,
Springfield XD,Springfield XDm,Springfield XDM Elite,Springfield 1911 A1,
S&W M&P9,S&W M&P40,S&W M&P45,S&W Model 10,S&W Model 19,S&W Model 29,S&W Model 500,S&W Model 686,S&W 5906,S&W 3953,
Ruger P89,Ruger P90,Ruger P94,Ruger SR9,Ruger SR40,Ruger SR45,Ruger LC9,Ruger LCP,Ruger GP100,Ruger SP101,Ruger Mark IV,
Makarov PM,TT-33,Stechkin APS,PB Silenced,Luger P08,Mauser C96,QSZ-92,Type 64,Type 77,P-64,P-83 Wanad,Glock 18C`,
smg:`HK MP5,MP5A2,MP5A3,MP5SD,MP5K,MP5K-PDW,HK MP7,HK MP9,HK MP10,HK UMP40,HK UMP45,HK UMP9,
Uzi,Mini Uzi,Micro Uzi,Uzi Pro,MAC-10,MAC-11,M10,M11,
Thompson M1928,Thompson M1A1,Thompson M1,
PP-19 Bizon,PP-19 Vityaz,PP-90,PP-2000,PPSh-41,PPS-43,PPD-40,
FN P90,FN PS90,Kriss Vector,KRISS KARD,Scorpion EVO 3A1,CZ Scorpion,
SIG MPX,SIG MPX Copperhead,B&T MP9,B&T TP9,B&T APC9,B&T GHM9,
Sterling L2A3,Sten Mk II,Sten Mk V,M3 Grease Gun,M1 Grease Gun,
Beretta PMX,Beretta PM12S,Agram 2000,Spectre M4,Calico M960,American-180,Ruger MP9,Type 100,Owen gun,Austen,F1 SMG,CZ 23,CZ 25,Vigneron,Madsen,SIG MPX Rifle`,
ar:`M16A1,M16A2,M16A3,M16A4,M4,M4A1,M4A3,M4A1 Plus,
AK-47,AKM,AK-74,AK-74M,AK-103,AK-104,AK-105,AK-107,AK-108,AK-12,AK-15,AK-19,AKS-74U,AK-63,AMD-65,AK-101,AK-102,AK-200,AK-400,
FN SCAR-L,FN SCAR-H,F2000,F2000 Tactical,HK G36,G36C,G36K,G36E,HK416,HK416A5,HK417,G41,
Steyr AUG A1,AUG A2,AUG A3,AUG A3 CQC,SIG SG 550,SG 551,SG 552,SG 556,SG 540,
FAMAS F1,FAMAS G2,Galil,Galil ACE,Galil SAR,Tavor TAR-21,Tavor X95,
QBZ-95,QBZ-95-1,QBZ-03,QBZ-191,QBZ-192,QBZ-97,Type 95,Type 97,INSAS,
L85A1,L85A2,L85A3,SA80,CZ 805 BREN,CZ 805 BREN A2,MSBS Grot,MSBS Radon,
Beretta ARX-160,AR70/90,Howa Type 64,Howa Type 89,Howa Type 20,R4,R5,R6 Vektor,CR-21,
Zastava M70,M72,M80,M90,M92,Norinco Type 56,Type 56-1,Type 56-2,PMK,MPi-KM,vz.58,
M1 Carbine,M2 Carbine,M3 Carbine,FN CAL,Daniel Defense DDM4,BCM RECCE,LWRC M6A2,Noveske N4,Radical Arms,Rock River Arms,Spikes Tactical,ColtExpanse,M4 Carbine,AR-15,AR-15A2,M16A4 MWS`,
dmr:`SVD,Dragunov,SVDS,SVU,M110,M110A1,M110K1,SR-25,Mk11 Mod 0,FN SCAR-H PR,Mk20 SSR,Mk20,FN SSR,
HK417,G28,MR308,SIG 716,SIG SG 308,M14,M14EBR,M14 DMR,M39 EMR,
Galil ACE 52,Galil ACE 53,VSS Vintorez,AS Val,SV-98,PSG-1,MSG90,QBU-88,Type 88,KNT-76,
Remington 700 DMR,Ruger SR-762,Springfield M1A,Barrett MRAD,Accuracy AXMC,Sako TRG-22,Sako TRG-42,
McMillan TAC-338,Orsis T-5000,Steyr SSG 08,CHEYTAC M200,KSVK,Mk12 SPR,SPR M4,FN SCAR 17S DMR,M110 SASS,Zastava M76,Zastava M91`,
sniper:`AWM,AWSM,AWP,AW50,AX50,AXMC,AXSR,Barrett M82,M82A1,M107,MRAD,M99,M98B,
CheyTac M200,CheyTac Intervention,Remington 700,700P,MSR,700 SPS Tactical,M24,M24 SWS,M24A2,M24A3,
Sako TRG-22,TRG-42,McMillan TAC-50,TAC-338,TAC-300,Accuracy International Arctic Warfare,
Steyr SSG 69,SSG 08,HS .50,SIG SSG 3000,Blaser R93,R93 Tactical,Kar98k,Karabiner 98k,
Mosin-Nagant M91/30,M38,M44,M1891/30,SVT-40,Orsis T-5000,Denel NTW-20,NTW-14.5,Izhmash SV-98,
Zastava M76,M91,Ruger Precision Rifle,Savage 10FP,110,Winchester Model 70,Weatherby Vanguard,Browning A-Bolt,
SMASH 2000,Remington 700PSS,Barrett M82A1A,M249 SAW Conversion,AWM .338,AI AE Mk III,
Steyr SSG 69 PII,Accuracy AWM,FN SPR,M40,M40A1,M40A6,M24A1,Type 97 Sniper,Galil Sniper`,
shotgun:`SPAS-12,SPAS-15,Remington 870,870 MCS,Remington 1100,Remington 11-87,Versa Max,
M1014,Benelli M4,M3,M2,M1 Super 90,Nova,Supernova,Mossberg 500,590,590A1,930,940,835,
Winchester SXP,Model 1897,Model 12,Super X3,Kel-Tec KSG,KS7,Saiga-12,S12K,S12G,
MP-133,MP-155,MP-43,Baikal,H&K CAWS,USAS-12,AA-12,Pancor Jackhammer,
Beretta 1301,A400,Beretta Px4,Franchi SPAS,Stoeger M3000,Type 97,Yildiz,
Browning Auto-5,BPS,IZH-43,TOZ-34,Stoeger P3000,Remington 887,Norinco 1897,Mossberg 590 Shockwave`,
lmg:`M249,M249 SAW,Minimi,Minimi Mk3,M60,M60E3,M60E4,M60E6,PK,PKM,PKP Pecheneg,PKT,
RPK,RPK-74,RPK-16,MG3,MG4,MG5,MG6,MG34,MG42,FN Evolys,Mk46,Mk48,Mk43,
Negev,Negev NG7,Ultimax 100,Stoner 63,Bren,M1919A4,M1919A6,ZB vz.26,DP-28,DPM,FM 24/29,RPD,
Type 99,Type 96,Type 92,Madsen,Chatellerault,MG 15,DShK Light,UK Mk I,Vickers-Berthier`,
hmg:`M2 Browning,M2HB,M3M,M134 Minigun,M134D,DShK,DShKM,NSV,Kord,KPV,KPVT,
Browning M1919,Vickers,MG08,Maxim,GAU-19,GAU-18,M85,FN M3M,M2 .50,M1919A4 HMG,
Browning M1917,Hotchkiss M1914,Colt-Browning M1895,Madsen HMG,Type 92 HMG,Type 93`,
launcher:`RPG-7,RPG-16,RPG-22,RPG-26,RPG-29,RPG-30,RPG-32,M72 LAW,AT4,M136,Panzerfaust 3,
Carl Gustaf M4,FIM-92 Stinger,9K32 Strela-2,9K333 Verba,M203,GP-25,GP-30,M320,Mk19,Milkor MGL,
GL-06,RGS-40,FN 40GL,HK 40mm,Type 69 RPG, RPG-43, M1 Bazooka, Panzerschreck`,
special:`VSS Vintorez,AS Val,PP-19,Steyr ACR,HK CAWS,AA-12 Auto,USAS-12 Auto,
Vector CRB, Kel-Tec RFB,Steyr HS .50,Barrett M99 .416,Ballista,Orsis T-5000 .338,
Gepard antitank,SIG Sauer SSG,PGM Ultima Ratio,PGM Hecate,Accuracy AW50,
Daytona guns,Mare's Leg,Marlin Model 1894,Winchester 1886,Springfield M1903,M1 Garand`,
};

const RARITY=['common','common','common','uncommon','uncommon','rare','rare','epic','legendary'];
const CAL={pistol:'9mm/.45',smg:'9mm/.45',ar:'5.56/.223',dmr:'7.62/.308',sniper:'.338/.50',shotgun:'12号',lmg:'5.56/7.62',hmg:'.50/7.62',launcher:'40mm/RPG',special:'多种'};

export const WEAPONS=[];
for(const [cat,def] of Object.entries(CATS)){
  const names=NAMES[cat].split(',').map(s=>s.trim()).filter(Boolean);
  names.forEach((name,idx)=>{
    const h=H(name+cat);
    const scale=(b)=>Math.round(b*jit(h,idx,0.88,1.14));
    const mag=Math.max(1,Math.round(def.mag*jit(h,idx+3,0.85,1.2)));
    const dmg=scale(def.dmg);
    const price=Math.round((dmg*18+def.range*4+mag*6)*(cat==='sniper'||cat==='dmr'?1.4:1)*(cat==='launcher'?2:1));
    WEAPONS.push({
      id:cat+'_'+idx,
      name, short:name.replace(/^(HK|SIG|S&W|FN|Beretta|Colt|Walther|Remington|Mossberg|Springfield|Steyr|Ruger|Benelli|CZ|Makarov|Norinco|Barrett|Accuracy|Steyr)\s*/i,'').slice(0,14)||name,
      category:cat, categoryCN:def.cn, caliber:CAL[cat],
      dmg, rate:+(def.rate*jit(h,idx+5,0.9,1.1)).toFixed(3),
      mag, reserve:Math.round(def.reserve*jit(h,idx+7,0.9,1.15)),
      reload:+(def.reload*jit(h,idx+9,0.9,1.15)).toFixed(2),
      spread:+(def.spread*jit(h,idx+11,0.85,1.15)).toFixed(4),
      pellets:def.pellets, range:scale(def.range), auto:def.auto,
      recoil:+(def.recoil*jit(h,idx+13,0.9,1.1)).toFixed(4),
      sound:def.sound, type:'bullet',
      color:0xffcc66,
      model:def.models[idx%def.models.length],
      rarity:RARITY[H(name)%RARITY.length],
      price,
    });
  });
}

export const WEAPON_BY_ID={};
WEAPONS.forEach(w=>WEAPON_BY_ID[w.id]=w);
export const CATEGORIES=Object.keys(CATS).map(k=>({key:k,cn:CATS[k].cn}));
const _spas=WEAPONS.find(w=>w.name==='SPAS-12')||WEAPONS.find(w=>w.category==='shotgun');
export const DEFAULT_LOADOUT=['ar_0',_spas?_spas.id:'shotgun_0'];
