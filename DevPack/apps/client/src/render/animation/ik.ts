import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';

/** Two-bone visual solver. Parent-space directions retain Babylon's reflected glTF root.
 * Each chain owns scratch storage; unreachable targets clamp without stretching bones. */
export class Limb {
  readonly target=new Vector3();
  errorM=0;
  reachM=0;
  readonly lengthM:number;
  private readonly inverse=Matrix.Identity();
  private readonly direction=new Vector3();
  private readonly bend=new Vector3();
  private readonly knee=new Vector3();
  private readonly local=new Vector3();
  private readonly rest=new Vector3();
  private readonly total=Quaternion.Identity();
  private readonly temp=Quaternion.Identity();
  constructor(readonly a:TransformNode,readonly b:TransformNode,readonly c:TransformNode,private readonly hips:TransformNode){
    this.lengthM=b.position.length()+c.position.length();
  }
  private aim(node:TransformNode,child:TransformNode,target:Vector3){
    node.computeWorldMatrix(true);target.subtractToRef(node.absolutePosition,this.local);
    (node.parent as TransformNode).computeWorldMatrix(true).invertToRef(this.inverse);
    Vector3.TransformNormalToRef(this.local,this.inverse,this.local);this.local.normalize();
    this.rest.copyFrom(child.position).normalize();
    Quaternion.FromUnitVectorsToRef(this.rest,this.local,node.rotationQuaternion!);node.computeWorldMatrix(true);
  }
  solve(pole:Vector3){
    this.a.computeWorldMatrix(true);const start=this.a.absolutePosition;
    this.target.subtractToRef(start,this.direction);this.reachM=this.direction.length();
    if(this.reachM<1e-7)this.direction.set(0,-1,0);else this.direction.scaleInPlace(1/this.reachM);
    const l1=this.b.position.length(),l2=this.c.position.length(),d=Math.max(Math.abs(l1-l2)+1e-6,Math.min(l1+l2-1e-6,this.reachM));
    this.direction.scaleToRef(Vector3.Dot(pole,this.direction),this.bend);pole.subtractToRef(this.bend,this.bend);
    if(this.bend.lengthSquared()<1e-8){this.bend.set(Math.abs(this.direction.x)<.9?1:0,Math.abs(this.direction.x)<.9?0:1,0);this.direction.scaleToRef(Vector3.Dot(this.bend,this.direction),this.local);this.bend.subtractInPlace(this.local);}
    this.bend.normalize();const along=(l1*l1-l2*l2+d*d)/(2*d);
    this.direction.scaleToRef(along,this.knee);this.bend.scaleToRef(Math.sqrt(Math.max(0,l1*l1-along*along)),this.local);this.knee.addInPlace(this.local).addInPlace(start);
    this.aim(this.a,this.b,this.knee);this.aim(this.b,this.c,this.target);
    this.c.computeWorldMatrix(true);this.errorM=Vector3.Distance(this.c.absolutePosition,this.target);
  }
  /** Restore the imported root's axes at the palm/sole, including vehicle slope/roll. */
  orientContact(pitch=0){
    this.total.set(0,0,0,1);
    let node=this.c.parent as TransformNode;
    while(node){node.rotationQuaternion!.multiplyToRef(this.total,this.temp);this.total.copyFrom(this.temp);if(node===this.hips)break;node=node.parent as TransformNode;}
    this.total.conjugateToRef(this.c.rotationQuaternion!);
    if(pitch!==0){Quaternion.RotationYawPitchRollToRef(0,pitch,0,this.temp);this.c.rotationQuaternion!.multiplyToRef(this.temp,this.c.rotationQuaternion!);}
    this.c.computeWorldMatrix(true);
  }
}
