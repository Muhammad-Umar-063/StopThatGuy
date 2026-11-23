import type { ColliderPrimitive, Vec3 } from '@stopthatguy/shared';
type Box=Extract<ColliderPrimitive,{shape:'box'}>;
/** Conservative visual-only occlusion. Every corner must lie strictly inside the
 * shadow of ONE opaque authored building. No gameplay collision is changed. */
export function boundsOccluded(camera:Vec3,corners:readonly Vec3[],boxes:readonly Box[]):boolean{
  if(corners.length!==8)return false;
  return boxes.some(box=>{
    const c=Math.cos(box.yaw),s=Math.sin(box.yaw);
    const x=camera.x-box.center.x,z=camera.z-box.center.z;
    const origin=[c*x-s*z,camera.y-box.center.y,s*x+c*z];
    const half=[box.halfExtents.x-.01,box.halfExtents.y-.01,box.halfExtents.z-.01];
    if(half.some(h=>h<=0)||origin.every((v,i)=>Math.abs(v)<=half[i]!))return false;
    return corners.every(point=>{
      const px=point.x-box.center.x,pz=point.z-box.center.z;
      const target=[c*px-s*pz,point.y-box.center.y,s*px+c*pz];
      let enter=0,exit=1;
      for(let i=0;i<3;i++){
        const delta=target[i]!-origin[i]!,h=half[i]!;
        if(Math.abs(delta)<1e-9){if(Math.abs(origin[i]!)>=h)return false;continue;}
        const a=(-h-origin[i]!)/delta,b=(h-origin[i]!)/delta;
        enter=Math.max(enter,Math.min(a,b));exit=Math.min(exit,Math.max(a,b));
        if(enter>=exit)return false;
      }
      return enter>0&&enter<.999&&exit>enter;
    });
  });
}
