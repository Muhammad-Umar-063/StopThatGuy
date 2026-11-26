// Original modular street furniture. Metres, Y up, +Z is the front before glTF export.
// Reuse the accepted, unmodified project surface primitives; no external media.
import {geometry,tube,ellipsoid,body,finish} from '../vehicles/geometry.mjs';
export const palette={iron:[.055,.095,.09],wood:[.32,.17,.075],stone:[.63,.59,.47],tile:[.10,.29,.35],cream:[.88,.84,.67],terra:[.54,.24,.14],soil:[.12,.10,.065],leaf:[.23,.34,.15],cloth:[.38,.40,.34],skin:[.57,.36,.23],hair:[.095,.07,.045],shoe:[.10,.115,.105]};
// Flat rectangular insets are reserved for sign faces/lettering; furniture has curved profiles.
function box(g,c,s,col){
 const start=g.positions.length/3;
 for(const [axis,sign] of [[0,-1],[0,1],[1,-1],[1,1],[2,-1],[2,1]]){
  const u=(axis+1)%3,v=(axis+2)%3,base=g.positions.length/3;
  for(const [a,b] of [[-1,-1],[1,-1],[-1,1],[1,1]]){const p=[...c],n=[0,0,0];p[axis]+=sign*s[axis]/2;p[u]+=a*s[u]/2;p[v]+=b*s[v]/2;n[axis]=sign;g.positions.push(...p);g.normals.push(...n);g.colors.push(...col,1);}
  g.indices.push(...(sign>0?[base,base+1,base+2,base+1,base+3,base+2]:[base,base+2,base+1,base+1,base+2,base+3]));
 }
 return start;
}
function rounded(g,c,s,col,n){const [x,y,z]=s,b=Math.min(.035,y*.2,x*.1,z*.1);body(g,c,[[-y/2,.0001,.0001],[-y/2,x/2-b,z/2-b],[-y/2+b,x/2,z/2],[y/2-b,x/2,z/2],[y/2,x/2-b,z/2-b],[y/2,.0001,.0001]],col,n);}
const letters={A:['01110','10001','10001','11111','10001','10001','10001'],P:['11110','10001','10001','11110','10000','10000','10000'],E:['11111','10000','10000','11110','10000','10000','11111']};
function label(g){let x=-.34;for(const char of ['A','P','E']){letters[char].forEach((row,y)=>[...row].forEach((p,i)=>{if(p==='1')box(g,[x+i*.038,1.72-y*.038,.064],[.036,.036,.012],palette.cream);}));x+=char==='A'?.26:.23;}box(g,[.34,1.79,.064],[.07,.025,.012],palette.cream);}
export const PARTS=['bench','bin','bollard','planter','cafe','resident','shortcut','plinth'];
export function model(name,lod){
 const g=geometry(),p=palette,n=lod===0?16:8,m=lod===0?8:5;
 const rod=(a,b,r,c=p.iron)=>tube(g,a,b,r,c,n);
 const oval=(c,r,col)=>ellipsoid(g,c,r,col,n,m);
 const round=(c,s,col)=>rounded(g,c,s,col,Math.max(12,n));
 if(name==='bench'){
  for(const x of [-.66,.66]){for(const z of [-.22,.22])rod([x,0,z],[x,.46,z],.037);rod([x,.44,-.22],[x,.89,-.26],.037);rod([x,.45,-.30],[x,.45,.30],.035);}
  for(let i=0;i<4;i++)round([0,.46,-.23+i*.15],[1.8,.065,.12],p.wood);
  for(let i=0;i<3;i++)round([0,.62+i*.12,-.26],[1.8,.085,.055],p.wood);
  for(const x of [-.79,.79]){rod([x,.46,.18],[x,.67,.18],.026);rod([x,.67,.18],[x,.67,-.27],.029);}
 }else if(name==='bin'){
  body(g,[0,0,0],[[0,.24,.24],[.06,.28,.28],[.68,.28,.28],[.74,.24,.24]],p.iron,n);
  oval([0,.73,0],[.29,.045,.29],p.iron);box(g,[0,.74,.16],[.26,.02,.16],p.shoe);
  if(lod===0)for(let i=0;i<12;i++){const a=i*Math.PI/6;rod([.285*Math.cos(a),.12,.285*Math.sin(a)],[.285*Math.cos(a),.63,.285*Math.sin(a)],.008,p.cream);}
 }else if(name==='bollard'){
  rod([0,0,0],[0,.10,0],.13);rod([0,.08,0],[0,.78,0],.075);oval([0,.79,0],[.10,.10,.10],p.iron);rod([0,.64,0],[0,.69,0],.08,p.cream);
 }else if(name==='planter'){
  body(g,[0,0,0],[[0,.29,.29],[.04,.32,.32],[.50,.43,.43],[.57,.44,.44],[.59,.37,.37],[.51,.36,.36]],p.terra,n);
  oval([0,.51,0],[.36,.025,.36],p.soil);rod([0,.52,0],[0,1.30,0],.055,p.wood);
  for(const [x,y,z] of [[0,1.45,0],[-.25,1.27,.06],[.25,1.37,-.08],[.04,1.19,.23]])oval([x,y,z],[.33,.30,.28],p.leaf);
 }else if(name==='cafe'){
  rod([0,.04,0],[0,.72,0],.055);oval([0,.035,0],[.30,.035,.30],p.iron);round([0,.75,0],[.70,.065,.70],p.cream);
  for(const x of [-.7,.7]){for(const a of [-.17,.17])for(const b of [-.17,.17])rod([x+a,0,b],[x+a,.43,b],.018);round([x,.44,0],[.44,.045,.43],p.wood);rod([x-.19,.43,-.19],[x-.19,.82,-.23],.018);rod([x+.19,.43,-.19],[x+.19,.82,-.23],.018);round([x,.74,-.22],[.44,.20,.04],p.wood);}
 }else if(name==='resident'){
  // Quiet adult bystander, neutral wardrobe, no satchel/action marker. Static pose only.
  for(const x of [-.105,.105]){oval([x,.065,.06],[.095,.065,.20],p.shoe);rod([x,.13,0],[x,.52,0],.075,p.cloth);rod([x,.52,0],[x,.91,0],.09,p.cloth);}
  oval([0,.90,0],[.19,.14,.13],p.cloth);body(g,[0,0,0],[[.89,.16,.10],[1.03,.16,.11],[1.28,.22,.12],[1.37,.18,.10],[1.40,.10,.08]],p.cloth,n);
  for(const side of [-1,1]){oval([side*.22,1.28,0],[.085,.12,.085],p.cloth);rod([side*.25,1.29,0],[side*.29,1.04,.03],.065,p.cloth);rod([side*.29,1.04,.03],[side*.22,.87,.10],.049,p.skin);oval([side*.22,.85,.10],[.043,.065,.034],p.skin);}
  rod([0,1.37,0],[0,1.48,0],.06,p.skin);oval([0,1.57,.01],[.105,.145,.105],p.skin);oval([0,1.65,-.02],[.11,.075,.10],p.hair);oval([0,1.57,.11],[.025,.034,.025],p.skin);
 }else if(name==='shortcut'){
  rod([0,0,0],[0,2.15,0],.035);round([0,1.68,0],[1.05,.94,.09],p.cream);box(g,[0,1.68,.051],[.96,.85,.014],p.tile);
  label(g);
  // Large walking pictogram and arrow: meaning does not depend on color or font.
  oval([-.20,2.00,.074],[.049,.049,.018],p.cream);
  for(const [a,b] of [[[-.20,1.94,.074],[-.24,1.83,.074]],[[-.20,1.93,.074],[-.11,1.87,.074]],[[-.21,1.92,.074],[-.30,1.88,.074]]])rod(a,b,.018,p.cream);
  for(const [a,b] of [[[.18,1.85,.074],[.18,2.04,.074]],[[.18,2.04,.074],[.09,1.96,.074]],[[.18,2.04,.074],[.27,1.96,.074]]])rod(a,b,.019,p.cream);
  // Footstep pair beneath A PÉ.
  for(const x of [-.12,.12])oval([x,1.33+(x<0?.015:-.015),.074],[.055,.09,.018],p.cream);
 }else if(name==='plinth'){
  round([0,.3,0],[1,.6,.16],p.stone);box(g,[0,.52,.085],[1,.045,.018],p.cream);
 }else throw new Error(`Unknown prop ${name}`);
 // Viewed from the +Z front, the viewer's right is project -X.
 // Reflect the authored sign face so A PÉ reads normally after placement.
 if(name==='shortcut'){for(let i=0;i<g.positions.length;i+=3){g.positions[i]*=-1;g.normals[i]*=-1;}for(let i=0;i<g.indices.length;i+=3)[g.indices[i+1],g.indices[i+2]]=[g.indices[i+2],g.indices[i+1]];}
 return finish(g);
}
