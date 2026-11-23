import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { CharacterPresentation } from '../characters/animation.js';
import { loadCharacter, type Character, type CharacterIdentity } from '../characters/character.js';
import type { VehicleVisual, VehiclePresentation } from '../vehicles/vehicle.js';
import type { VehicleSeat } from '../vehicles/definitions.js';
import { Limb } from './ik.js';
import { AssetLoadError } from '../assets/loadVisualAsset.js';

export interface RidingFrame {
  /** Accepted/presented on-foot pose, also the destination of an accepted dismount. */
  readonly onFoot:CharacterPresentation;
  /** Same presentation used to update the vehicle BEFORE this rider. */
  readonly vehicle?:VehiclePresentation;
  readonly cameraDistanceM:number;
  /** Supplied visual intensity only. Never decides stun, ejection or recovery. */
  readonly stumble?:number;
}
export type RidingPhase='onFoot'|'mounting'|'riding'|'dismounting';
const smooth=(x:number)=>x*x*(3-2*x),TAU=2*Math.PI;

/** Cosmetic crank cadence (2.8 metres per revolution), not gearing or speed authority.
 * Call once per vehicle, then supply the phase to VehicleVisual.update. At rest it freezes. */
export function advancePedalPhase(phase:number,speedMps:number,dt:number):number{
  if(!Number.isFinite(phase)||!Number.isFinite(speedMps)||Math.abs(speedMps)>40||!Number.isFinite(dt)||dt<0||dt>.25)throw new RangeError('Invalid pedal presentation');
  return ((phase+dt*speedMps/2.8*TAU)%TAU+TAU)%TAU;
}

/** Owns pose state only. Borrowed character/vehicle lifetimes remain with the caller.
 * attach/detach reflect ACCEPTED state changes, never input intentions or claims.
 * No network imports, simulation writes, timers, render observers or event listeners. */
export class RiderAnimation {
  private binding:{vehicle:VehicleVisual;seat:VehicleSeat}|null=null;
  private phase:RidingPhase='onFoot';
  private blend=0;
  private disposed=false;
  private stumble=0;
  private readonly nodes;
  private readonly hips;
  private readonly footRotations:Quaternion[];
  private readonly footHip=new Vector3();
  private readonly root=new Vector3();
  private readonly seatPoint=new Vector3();
  private readonly up=new Vector3();
  private readonly pole=new Vector3();
  private readonly scratch=new Vector3();
  private readonly frame=Matrix.Identity();
  private readonly rideRotation=Quaternion.Identity();
  private readonly footRotation=Quaternion.Identity();
  private readonly rootRotation=Quaternion.Identity();
  private readonly additive=Quaternion.Identity();
  private readonly limbs:Limb[];
  private readonly footTargets:Vector3[];
  private readonly footPoles:Vector3[];
  private readonly limbRotations:Quaternion[][];
  private readonly contacts=Array.from({length:4},()=>new Vector3());
  private lastFrame:RidingFrame|null=null;
  constructor(readonly character:Character){
    if(character.isDisposed)throw new Error('Character disposed');
    this.nodes=[...character.animator.joints.values()];this.hips=character.animator.joints.get('hips')!;
    this.footRotations=this.nodes.map(()=>Quaternion.Identity());
    const j=character.animator.joints;
    this.limbs=['L','R'].map(s=>new Limb(j.get(`upperArm.${s}`)!,j.get(`forearm.${s}`)!,j.get(`hand.${s}`)!,this.hips))
      .concat(['L','R'].map(s=>new Limb(j.get(`thigh.${s}`)!,j.get(`shin.${s}`)!,j.get(`foot.${s}`)!,this.hips)));
    this.footTargets=this.limbs.map(()=>new Vector3());
    this.footPoles=this.limbs.map(()=>new Vector3());
    this.limbRotations=this.limbs.map(()=>[Quaternion.Identity(),Quaternion.Identity(),Quaternion.Identity()]);
  }
  private alive(){if(this.disposed||this.character.isDisposed)throw new Error('Rider animation disposed');}
  attach(vehicle:VehicleVisual,seatId:string,immediate=false){
    this.alive();const seat=vehicle.definition.seats.find(s=>s.id===seatId);if(!seat)throw new RangeError(`Unknown vehicle seat: ${seatId}`);
    // Validate the borrowed visual before changing state; repeated snapshots are idempotent.
    vehicle.anchorToRef(seat.seat,this.scratch);
    if(this.binding?.vehicle===vehicle&&this.binding.seat===seat&&this.phase!=='dismounting')return;
    if(this.binding&&(this.binding.vehicle!==vehicle||this.binding.seat!==seat))this.reset();
    this.binding={vehicle,seat};if(immediate)this.blend=1;
    this.phase=this.blend===1?'riding':'mounting';
  }
  detach(immediate=false){
    this.alive();if(!this.binding)return;
    if(immediate){this.reset();return;}this.phase='dismounting';
  }
  /** Teleport/rematch/scene replacement: immediately release stale vehicle references. */
  reset(){
    this.alive();this.binding=null;this.blend=0;this.phase='onFoot';this.stumble=0;
    if(this.lastFrame)this.character.update(0,this.lastFrame.onFoot,this.lastFrame.cameraDistanceM);
    this.lastFrame=null;
  }
  update(dt:number,input:RidingFrame){
    this.alive();const stumble=input.stumble??0,p=input.vehicle;
    if(!Number.isFinite(dt)||dt<0||dt>.25||!Number.isFinite(stumble)||stumble<0||stumble>1)throw new RangeError('Invalid riding presentation');
    if(this.binding&&(!p||!Number.isFinite(p.yaw)||!Number.isFinite(p.pitch??0)||Math.abs(p.pitch??0)>.6||!Number.isFinite(p.roll??0)||Math.abs(p.roll??0)>.6||!Number.isFinite(p.steeringRadians)||Math.abs(p.steeringRadians)>.6||!Number.isFinite(p.speedMps)||Math.abs(p.speedMps)>40))throw new RangeError('Riding requires the current vehicle presentation');
    this.character.update(dt,input.onFoot,input.cameraDistanceM);this.lastFrame=input;
    this.stumble+=(stumble-this.stumble)*(1-Math.exp(-dt/.09));
    this.footStumble();
    if(!this.binding)return;
    if(this.phase==='mounting')this.blend=Math.min(1,this.blend+dt/.75);
    if(this.phase==='dismounting')this.blend=Math.max(0,this.blend-dt/.65);
    if(this.blend>1-1e-9)this.blend=1;else if(this.blend<1e-9)this.blend=0;
    if(this.blend===0&&this.phase==='dismounting'){this.binding=null;this.phase='onFoot';return;}
    if(this.blend===1&&this.phase==='mounting')this.phase='riding';
    if(this.blend===0)return;
    const {vehicle,seat}=this.binding,w=smooth(this.blend);
    this.footHip.copyFrom(this.hips.position);
    for(let i=0;i<this.nodes.length;i++)this.footRotations[i]!.copyFrom(this.nodes[i]!.rotationQuaternion!);
    for(let i=0;i<4;i++){
      const l=this.limbs[i]!;l.c.computeWorldMatrix(true);l.b.computeWorldMatrix(true);l.a.computeWorldMatrix(true);
      this.footTargets[i]!.copyFrom(l.c.absolutePosition);l.b.absolutePosition.subtractToRef(l.a.absolutePosition,this.footPoles[i]!);this.footPoles[i]!.normalize();
      this.limbRotations[i]![0]!.copyFrom(l.a.rotationQuaternion!);this.limbRotations[i]![1]!.copyFrom(l.b.rotationQuaternion!);this.limbRotations[i]![2]!.copyFrom(l.c.rotationQuaternion!);
    }
    Quaternion.RotationYawPitchRollToRef(p!.yaw,p!.pitch??0,p!.roll??0,this.rideRotation);
    Matrix.FromQuaternionToRef(this.rideRotation,this.frame);Vector3.TransformNormalToRef(Vector3.UpReadOnly,this.frame,this.up);
    vehicle.anchorToRef(seat.seat,this.seatPoint);
    // Anthropometric offsets of the committed 17-joint rig, not vehicle contact offsets.
    this.up.scaleToRef(.12-.91,this.root);this.root.addInPlace(this.seatPoint);
    this.scratch.set(input.onFoot.position.x,input.onFoot.position.y,input.onFoot.position.z);
    Vector3.LerpToRef(this.scratch,this.root,w,this.root);
    const lift=Math.sin(Math.PI*this.blend);this.root.y+=.42*lift;
    Quaternion.RotationYawPitchRollToRef(input.onFoot.yaw,-(input.onFoot.slope??0),0,this.footRotation);
    Quaternion.SlerpToRef(this.footRotation,this.rideRotation,w,this.rootRotation);
    this.character.placeVisual(this.root,this.rootRotation,input.cameraDistanceM,false);
    for(const n of this.nodes)n.rotationQuaternion!.set(0,0,0,1);
    this.hips.position.set(0,.91,0);
    const turning=vehicle.type==='lift'?0:p!.steeringRadians;
    const lean=seat.role==='passenger'?0:Math.max(-.1,Math.min(.12,p!.steeringRadians*p!.speedMps*.02));
    const forwardLean=Math.min(.88,seat.fitLeanRadians+Math.abs(turning)*.65+.03);
    const j=this.character.animator.joints;
    Quaternion.RotationYawPitchRollToRef(0,forwardLean+this.stumble*.10,-turning*.45+lean*.1+this.stumble*.04,j.get('spine')!.rotationQuaternion!);
    Quaternion.RotationYawPitchRollToRef(-turning*1.1,forwardLean*.5,-lean*.1,j.get('chest')!.rotationQuaternion!);
    Quaternion.RotationYawPitchRollToRef(0,-forwardLean*.65,0,j.get('neck')!.rotationQuaternion!);
    // Blend upper body and hips; limbs solve moving contact targets instead of stretching
    // between unrelated rotations. Lift the transfer path clear of the top tube/deck.
    for(let i=0;i<this.nodes.length;i++)Quaternion.SlerpToRef(this.footRotations[i]!,this.nodes[i]!.rotationQuaternion!,w,this.nodes[i]!.rotationQuaternion!);
    Vector3.LerpToRef(this.footHip,this.hips.position,w,this.hips.position);
    for(let i=0;i<4;i++){
      const limb=this.limbs[i]!,hand=i<2,side=i%2;
      vehicle.anchorToRef((hand?seat.hands:seat.feet)[side]!,this.contacts[i]!);
      // Rotate the long palm over the grip; the actual skin surface is 17 mm below
      // and 36 mm ahead of the wrist. Soles are 82 mm below the ankle in this rig.
      this.scratch.set(hand?(side===0?.012:-.012):0,hand?.017:.082,hand?-.036:0);
      Vector3.TransformNormalToRef(this.scratch,this.frame,limb.target);limb.target.addInPlace(this.contacts[i]!);
      Vector3.LerpToRef(this.footTargets[i]!,limb.target,w,limb.target);limb.target.y+=(hand?.35:.8)*lift;
      this.scratch.set(hand?(side===0?-.8:.8):0,hand?-1:0,hand?-.2:1);
      Vector3.TransformNormalToRef(this.scratch,this.frame,this.pole);this.pole.normalize();Vector3.LerpToRef(this.footPoles[i]!,this.pole,w,this.pole);
      limb.solve(this.pole);limb.orientContact(hand?-Math.PI/2:0);
      // Preserve every on-foot joint at the boundary, including axial twist and
      // wrist orientation. Contact constraints take full weight only when seated.
      Quaternion.SlerpToRef(this.limbRotations[i]![0]!,limb.a.rotationQuaternion!,w,limb.a.rotationQuaternion!);
      Quaternion.SlerpToRef(this.limbRotations[i]![1]!,limb.b.rotationQuaternion!,w,limb.b.rotationQuaternion!);
      Quaternion.SlerpToRef(this.limbRotations[i]![2]!,limb.c.rotationQuaternion!,w,limb.c.rotationQuaternion!);
      limb.c.computeWorldMatrix(true);limb.errorM=Vector3.Distance(limb.c.absolutePosition,limb.target);
    }
  }
  private footStumble(){
    if(this.stumble<1e-5)return;
    const j=this.character.animator.joints;
    Quaternion.RotationYawPitchRollToRef(0,.28*this.stumble,.12*this.stumble,this.additive);
    j.get('spine')!.rotationQuaternion!.multiplyInPlace(this.additive);
    Quaternion.RotationYawPitchRollToRef(0,-.18*this.stumble,0,this.additive);
    j.get('neck')!.rotationQuaternion!.multiplyInPlace(this.additive);
  }
  get currentPhase(){return this.phase;}
  inspect(){return {phase:this.phase,blend:this.blend,stumble:this.stumble,seat:this.binding?.seat.id??null,contacts:this.limbs.map((l,i)=>({kind:i<2?'palm':'sole',side:i%2===0?'L':'R',errorM:l.errorM,reachM:l.reachM,availableM:l.lengthM})),disposed:this.disposed};}
  dispose(){if(this.disposed)return;if(!this.character.isDisposed)this.reset();this.binding=null;this.lastFrame=null;this.disposed=true;}
}

/** Lazy composition for callers that do not already own a Character. Cancellation remains
 * tied to the load; callers dispose the returned owner when a completed load is obsolete. */
export async function loadRidingCharacter(scene:Scene,identity:CharacterIdentity,options:Parameters<typeof loadCharacter>[2]={}){
  const character=await loadCharacter(scene,identity,options);
  try{if(options.signal?.aborted)throw new AssetLoadError(identity==='player'?'character.player':'character.robber','cancelled','riding character loading cancelled');const animation=new RiderAnimation(character);return {character,animation,dispose(){animation.dispose();character.dispose();}};}catch(error){character.dispose();throw error;}
}
