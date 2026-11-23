import type { Pose } from '@stopthatguy/shared';
/** Cosmetic steering only; poses and speed always come from accepted presentation. */
export class VehicleMotion {
  private previous:Pose|null=null;
  private steering=0;
  sample(pose:Pose,speed:number,dt:number){
    const p=this.previous;
    const moved=p?Math.hypot(pose.position.x-p.position.x,pose.position.y-p.position.y,pose.position.z-p.position.z):0;
    const yaw=p?Math.atan2(Math.sin(pose.yaw-p.yaw),Math.cos(pose.yaw-p.yaw)):0;
    if(!p||speed<.1||dt<=0||moved>Math.max(2,speed*dt*3)||Math.abs(yaw)>Math.PI/2)this.steering=0;
    else{
      const target=Math.max(-.6,Math.min(.6,Math.atan(1.1*yaw/(dt*speed))));
      this.steering+=(target-this.steering)*(1-Math.exp(-dt/.1));
    }
    this.previous={position:{...pose.position},yaw:pose.yaw};
    return this.steering;
  }
}
