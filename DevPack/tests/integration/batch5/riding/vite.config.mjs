import {defineConfig,defaultClientConditions} from 'vite';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
const root=fileURLToPath(new URL('../../../../',import.meta.url)),client=resolve(root,'apps/client'),entry=resolve(client,'src/render/animation/preview.html');
const missing=server=>{server.middlewares.use((req,res,next)=>{if(req.url?.startsWith('/deliberately-missing/')){res.statusCode=404;res.end('Intentional failed-load fixture');}else next();});};
export default defineConfig({plugins:[{name:'riding-failed-load',configureServer:missing,configurePreviewServer:missing}],root:client,cacheDir:resolve(root,'test-results/riding/vite-cache'),resolve:{conditions:['stopthatguy-source',...defaultClientConditions]},build:{outDir:resolve(root,'test-results/riding/build'),emptyOutDir:true,rollupOptions:{input:entry}},optimizeDeps:{entries:[entry]},server:{host:'127.0.0.1',port:5223,strictPort:true},preview:{host:'127.0.0.1',port:5223,strictPort:true}});
