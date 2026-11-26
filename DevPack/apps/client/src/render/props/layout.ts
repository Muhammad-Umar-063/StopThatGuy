import type { Vec3, WorldData, RouteEdge } from '@stopthatguy/shared';
export type PropKind='bench'|'bin'|'bollard'|'planter'|'cafe'|'resident'|'shortcut'|'plinth';
export interface PropPlacement { id:string; kind:PropKind; worldId:string; position:Vec3; yaw:number; scale:Vec3; up:Vec3; essential:boolean }
const one=()=>({x:1,y:1,z:1});
/** Read-only metric sampling; not a simulation surface or collision query. */
export function sampleEdge(edge:RouteEdge,distance:number){
 let remaining=Math.max(0,Math.min(distance,edge.lengthM));
 for(let i=1;i<edge.centerline.length;i++){
  const a=edge.centerline[i-1]!,b=edge.centerline[i]!,length=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);
  if(remaining<=length||i===edge.centerline.length-1){const t=Math.min(1,remaining/length);return{position:{x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t},yaw:Math.atan2(b.x-a.x,b.z-a.z)};}
  remaining-=length;
 }throw new Error(`Missing route segment ${edge.id}`);
}
export function horizontalDistance(p:Vec3,a:Vec3,b:Vec3){const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz)));return Math.hypot(p.x-a.x-dx*t,p.z-a.z-dz*t);}
/** Keep furniture outside full road/foot ribbons, junction landings and buildings.
 * A conservative footprint margin also leaves camera sightlines and player silhouettes clear.
 */
export function decorationFits(world:WorldData,p:Vec3,radius=1.2){
 if(world.nodes.some(n=>Math.hypot(p.x-n.position.x,p.z-n.position.z)<12+radius))return false;
 if(world.edges.some(e=>e.centerline.slice(1).some((b,i)=>horizontalDistance(p,e.centerline[i]!,b)<(e.allowedModes.length===1?2:6)+radius)))return false;
 return !world.colliders.some(c=>{if(c.shape==='cylinder')return Math.hypot(p.x-c.center.x,p.z-c.center.z)<c.radiusM+radius;const x=p.x-c.center.x,z=p.z-c.center.z,co=Math.cos(c.yaw),si=Math.sin(c.yaw);return Math.abs(co*x-si*z)<c.halfExtents.x+radius&&Math.abs(si*x+co*z)<c.halfExtents.z+radius;});
}
/** Match the existing rendered ribbons/landings at the actual decoration position.
 * This is visual grounding only; it never creates a navigable surface.
 */
export function visualGround(world:WorldData,p:Vec3){
 let height=Math.min(...world.nodes.map(n=>n.position.y))-.12;
 for(const e of world.edges)for(let i=1;i<e.centerline.length;i++){
  const a=e.centerline[i-1]!,b=e.centerline[i]!,dx=b.x-a.x,dz=b.z-a.z,len2=dx*dx+dz*dz,t=((p.x-a.x)*dx+(p.z-a.z)*dz)/len2;
  if(t<0||t>1)continue;
  const lateral=Math.abs((p.x-a.x)*dz-(p.z-a.z)*dx)/Math.sqrt(len2),foot=e.allowedModes.length===1;
  if(lateral<=(foot?2:6))height=Math.max(height,a.y+(b.y-a.y)*t+.005);
  else if(!foot&&lateral<=14)height=Math.max(height,a.y+(b.y-a.y)*t-.015);
 }
 for(const n of world.nodes)if(Math.abs(p.x-n.position.x)<=6&&Math.abs(p.z-n.position.z)<=6)height=Math.max(height,n.position.y-.005);
 return height;
}
export function propPlan(world:WorldData):PropPlacement[]{
 const result:PropPlacement[]=[],physical=new Set<string>();
 const add=(kind:PropKind,worldId:string,position:Vec3,yaw=0,essential=false,scale=one())=>{
  const grounded=kind==='plinth'||essential&&kind==='bollard'?position:{...position,y:visualGround(world,position)};
  let up={x:0,y:1,z:0};
  if(!essential){
   const dx=(visualGround(world,{...position,x:position.x+.02})-visualGround(world,{...position,x:position.x-.02}))/.04;
   const dz=(visualGround(world,{...position,z:position.z+.02})-visualGround(world,{...position,z:position.z-.02}))/.04;
   const length=Math.hypot(dx,1,dz);up={x:-dx/length,y:1/length,z:-dz/length};
  }
  result.push({id:`props:${worldId}:${kind}:${result.length}`,kind,worldId,position:grounded,yaw,essential,scale,up});
 };
 for(const edge of world.edges){
  const key=[edge.from,edge.to].sort().join('/');if(physical.has(key))continue;physical.add(key);
  if(edge.allowedModes.length===1&&edge.allowedModes[0]==='foot'){
   // One plaque for each directed entrance, past the broad junction landing.
   for(const [distance,reverse] of [[Math.min(14,edge.lengthM/3),false],[edge.lengthM-Math.min(14,edge.lengthM/3),true]] as const){
    const s=sampleEdge(edge,distance),yaw=s.yaw+(reverse?Math.PI:0),p={x:s.position.x+Math.cos(yaw)*2.8,y:s.position.y,z:s.position.z-Math.sin(yaw)*2.8};
    add('shortcut',edge.id,p,yaw+Math.PI,true);
   }
   continue;
  }
  for(let distance=22,index=0;distance<edge.lengthM-18;distance+=27,index++)for(const side of [-1,1]){
   const s=sampleEdge(edge,distance),p={x:s.position.x+Math.cos(s.yaw)*side*8.5,y:s.position.y-.015,z:s.position.z-Math.sin(s.yaw)*side*8.5};
   if(!decorationFits(world,p))continue;
   const kind:PropKind[]=['bench','planter','bin','cafe','bollard'];
   add(kind[(index+(side===1?2:0))%kind.length]!,edge.id,p,s.yaw+(side===1?-Math.PI/2:Math.PI/2));
   // A small, fixed set of adults stays on pavement; never routes/spawns/actions.
   if(index%2===0){const q={x:p.x+Math.sin(s.yaw)*2.8,y:p.y,z:p.z+Math.cos(s.yaw)*2.8};if(decorationFits(world,q,.45))add('resident',edge.id,q,s.yaw+(side===1?-Math.PI/2:Math.PI/2));}
  }
 }
 // Stone bases reinforce the EXACT authored obstacle silhouettes at both settings.
 // Existing city shells remain visible too. These strips are never colliders.
 for(const c of world.colliders){
  if(c.shape==='box')for(let face=0;face<4;face++){
   const localYaw=face*Math.PI/2,yaw=c.yaw+localYaw,h=c.halfExtents,normal=face%2?h.x:h.z,length=face%2?h.z*2:h.x*2;
   add('plinth',c.id,{x:c.center.x+Math.sin(yaw)*(normal-.08),y:c.center.y-h.y,z:c.center.z+Math.cos(yaw)*(normal-.08)},yaw,true,{x:length,y:1,z:1});
  }else add('bollard',c.id,{...c.center,y:c.center.y-c.heightM/2},0,true,{x:c.radiusM/.13,y:c.heightM/.89,z:c.radiusM/.13});
 }
 return result;
}
