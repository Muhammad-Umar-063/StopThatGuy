// Deterministic original GLB authoring. Official Babylon loader remains the only runtime parser.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {PARTS,model} from './model.mjs';
export const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const hash=b=>createHash('sha256').update(b).digest('hex');
export function makeKit(){
 const chunks=[],parts=[],doc={asset:{version:'2.0',generator:'Stop That Guy! original city prop kit v1',copyright:'assets/licenses/props/ORIGINAL.txt'},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],materials:[{name:'props:vertex-palette',pbrMetallicRoughness:{baseColorFactor:[1,1,1,1],metallicFactor:.12,roughnessFactor:.8}}],buffers:[{byteLength:0}],bufferViews:[],accessors:[]};let bytes=0;
 function acc(a,type,bounds=false){const raw=Buffer.from(a.buffer,a.byteOffset,a.byteLength),pad=Buffer.alloc(Math.ceil(raw.length/4)*4);raw.copy(pad);const view=doc.bufferViews.length;doc.bufferViews.push({buffer:0,byteOffset:bytes,byteLength:raw.length,target:type==='SCALAR'?34963:34962});chunks.push(pad);bytes+=pad.length;const size={SCALAR:1,VEC3:3,VEC4:4}[type],out={bufferView:view,componentType:a instanceof Uint16Array?5123:5126,count:a.length/size,type};if(bounds){out.min=Array(size).fill(Infinity);out.max=Array(size).fill(-Infinity);a.forEach((x,i)=>{out.min[i%size]=Math.min(out.min[i%size],x);out.max[i%size]=Math.max(out.max[i%size],x);});}doc.accessors.push(out);return doc.accessors.length-1;}
 for(const part of PARTS)for(let lod=0;lod<2;lod++){
  const g=model(part,lod),name=`props:${part}:LOD${lod}`,i=doc.meshes.length;
  if(g.positions.length/3>65535)throw new Error('Prop exceeds Uint16 geometry limit');
  const attributes={POSITION:acc(new Float32Array(g.positions),'VEC3',true),NORMAL:acc(new Float32Array(g.normals),'VEC3'),COLOR_0:acc(new Float32Array(g.colors),'VEC4')};
  doc.meshes.push({name,primitives:[{attributes,indices:acc(new Uint16Array(g.indices),'SCALAR'),material:0}]});doc.nodes.push({name,mesh:i});doc.scenes[0].nodes.push(i);
  parts.push({part,lod,triangles:g.indices.length/3,vertices:g.positions.length/3,bufferBytes:g.positions.length/3*40+g.indices.length*2,boundsM:{min:[0,1,2].map(k=>Math.min(...g.positions.filter((_,i)=>i%3===k))*(k===0?-1:1)),max:[0,1,2].map(k=>Math.max(...g.positions.filter((_,i)=>i%3===k))*(k===0?-1:1))}});
  // Store project-space bounds after reversing the export reflection.
  [parts.at(-1).boundsM.min[0],parts.at(-1).boundsM.max[0]]=[parts.at(-1).boundsM.max[0],parts.at(-1).boundsM.min[0]];
 }
 doc.buffers[0].byteLength=bytes;const json=Buffer.from(JSON.stringify(doc)),pad=Buffer.alloc(Math.ceil(json.length/4)*4,32);json.copy(pad);const bin=Buffer.concat(chunks),glb=Buffer.alloc(28+pad.length+bin.length);
 glb.writeUInt32LE(0x46546c67);glb.writeUInt32LE(2,4);glb.writeUInt32LE(glb.length,8);glb.writeUInt32LE(pad.length,12);glb.writeUInt32LE(0x4e4f534a,16);pad.copy(glb,20);glb.writeUInt32LE(bin.length,20+pad.length);glb.writeUInt32LE(0x004e4942,24+pad.length);bin.copy(glb,28+pad.length);
 return{glb,parts,sha256:hash(glb),doc};
}
export function build(check=false){
 const r=makeKit(),report={sourceHashes:Object.fromEntries(['assets-source/props/model.mjs','assets-source/props/export.mjs','assets-source/vehicles/geometry.mjs'].map(p=>[p,hash(readFileSync(resolve(ROOT,p)))])),sha256:r.sha256,fileSizeBytes:r.glb.length,parts:r.parts};
 const manifest={schemaVersion:1,status:'active',description:'Original Lisbon street furniture, static cosmetic adults and foot-only wayfinding; visual-only. User art approval/device performance pending.',assets:[{id:'props.lisbon-street',kind:'model',runtimePath:'assets/props/lisbon-street.glb',source:{path:'assets-source/props/model.mjs',url:null},creator:'Chat C (Codex), original AI-assisted procedural art for Stop That Guy!',origin:'self-authored',license:{id:'LicenseRef-Project-Original',textPath:'assets/licenses/props/ORIGINAL.txt',url:null},attribution:{required:false,text:null},modifications:'Original rounded furniture, neutral adult silhouettes and geometric A PÉ sign/pictograms; two resolutions, one shared vertex palette, no image textures. Reuses unmodified original project surface primitives. Metres/Y-up/+Z-forward, X reflection and reversed winding for glTF. Collision remains authored world data.',fileSizeBytes:r.glb.length,generatorTermsCheckedAt:null,technical:{triangles:r.parts.reduce((a,p)=>a+p.triangles,0),lods:2,materials:1,textureSizes:[],animations:[]}}]};
 for(const [p,b] of [['apps/client/public/assets/props/lisbon-street.glb',r.glb],['assets/manifest-props.json',JSON.stringify(manifest,null,2)+'\n'],['assets-source/props/export-report.json',JSON.stringify(report,null,2)+'\n']]){const path=resolve(ROOT,p);if(check){if(!readFileSync(path).equals(Buffer.from(b)))throw new Error(`Stale props output: ${p}`);}else{mkdirSync(dirname(path),{recursive:true});writeFileSync(path,b);}}
 return report;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){const r=build(process.argv.includes('--check'));console.log(`${r.fileSizeBytes} bytes; ${r.parts.reduce((a,p)=>a+p.triangles,0)} resident triangles; 1 material, 0 images`);}
