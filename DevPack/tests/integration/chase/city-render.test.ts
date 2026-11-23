/// <reference lib="dom" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader.js';
import '@babylonjs/loaders/glTF/2.0/index.js';
import { LISBON_CITY_WORLD } from '@stopthatguy/world';
import { createCityEnvironment } from '../../../apps/client/src/render/city/environment.js';

test('city facade GPU transforms match each spatial chunk instead of another chunk', async () => {
  const engine=new NullEngine(),scene=new Scene(engine);
  try {
    // Real kit geometry; texture upload and rendered appearance are browser checks.
    const kit=await LoadAssetContainerAsync(new Uint8Array(readFileSync('apps/client/public/assets/environment/lisbon-kit.glb')),scene,
      {pluginExtension:'.glb',pluginOptions:{gltf:{skipMaterials:true,animationStartMode:0}}});
    kit.addAllToScene();
    for(const name of ['plaster','paving','asphalt','stone','roof'])kit.materials.push(new PBRMaterial(`kit/${name}`,scene));
    createCityEnvironment(scene,LISBON_CITY_WORLD,kit);
    const chunks=scene.meshes.filter((m):m is Mesh=>m instanceof Mesh&&m.thinInstanceCount>0);
    assert.ok(chunks.length>20,'city details occupy multiple independently culled chunks');
    for(const chunk of chunks){
      const declared=chunk.thinInstanceGetWorldMatrices().flatMap(m=>Array.from(m.m));
      const submitted=chunk.getVertexBuffer('world0')!.getData()!;
      assert.ok(submitted instanceof Float32Array,'instance matrices use floating-point attributes');
      assert.deepEqual(Array.from(submitted),declared,`${chunk.name}: GPU placement must match its culling transforms`);
    }
    scene.dispose();assert.equal(scene.meshes.length,0);
  }finally{scene.dispose();engine.dispose();}
});
