import vm from 'node:vm';
import {cp, mkdir, readFile, rm, writeFile} from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const output = path.join(root, 'dist');
const version = (process.env.BUILD_VERSION || 'local').replace(/[^a-zA-Z0-9._-]/g, '-');
const publishedAt=new Date().toISOString();
const announcement=JSON.parse(await readFile(path.join(root,'release-announcement.json'),'utf8'));
if(typeof announcement.title!=='string'||!Array.isArray(announcement.items)||announcement.items.some(x=>typeof x!=='string'))throw Error('Invalid release announcement');
const files = [
  'boot-guard.js', 'browser-compat.js', 'index.html', '①点我打开题库.html', 'release-notes.md', 'styles.css', 'questions.js',
  'culture-insights.js', 'hos-analysis.js', 'explanation-core.js', 'forming-comparisons.js', 'exam-history-core.js', 'backup-core.js', 'backup-ui.js', 'fflate-0.8.2.js', 'bank-core.js', 'bank-runtime.js', 'pedagogy.js', 'enhanced-fill.js', 'transfer-code.js', 'lulu-cheeks.js', 'lulu.js', 'lulu-art.js', 'lulu-avatar.js', 'routine-eggs.js', 'private-banks.js', 'cloud-sync-config.js', 'cloud-sync-recovery.js', 'cloud-sync-payload.js', 'cloud-sync-core.js', 'cloud-sync-cloudbase.js', 'cloud-sync.js', 'local-mode.js', 'bug-feedback.js', 'beijing-clock.js', 'study-plan-core.js', 'study-plan-ui.js', 'lulu-fortunes.js', 'ultra-content.js', 'ultra-core.js', 'lulu-mascot.png', 'app.js', 'pwa-install.js', 'manifest.webmanifest',
  'icon-source.svg', 'icon-16.png', 'icon-32.png', 'icon-48.png', 'icon-64.png', 'icon-128.png', 'icon-256.png', 'icon-192.png', 'icon-512.png', 'icon-192-maskable.png', 'icon-512-maskable.png'
];

await rm(output, {recursive: true, force: true});
await mkdir(output, {recursive: true});
const cloudConfigContext={window:{}};
vm.runInNewContext(await readFile(path.join(root,'cloud-sync-config.js'),'utf8'),cloudConfigContext,{timeout:100});
const cloudConfig=cloudConfigContext.window.QBANK_CLOUD_CONFIG;
if(cloudConfig?.enabled){
  if(!cloudConfig.envId)throw Error('Cloud sync enabled without an environment ID');
  if(cloudConfig.sdkURL!=='vendor/cloudbase-auth-functions-3.10.3.js')throw Error('Unreviewed cloud client path');
  await mkdir(path.join(output,'vendor'),{recursive:true});
  await cp(path.join(root,'cloud/build/client/cloudbase-auth-functions-3.10.3.js'),path.join(output,cloudConfig.sdkURL));
  await cp(path.join(root,'cloud/build/client/cloudbase-3.10.3.js'),path.join(output,'vendor/cloudbase-3.10.3.js'));
  await cp(path.join(root,'cloud/client-sdk/node_modules/@cloudbase/js-sdk/LICENSE'),path.join(output,'vendor/cloudbase-LICENSE.txt'));
}

for (const file of files) await cp(path.join(root, file), path.join(output, file));
await cp(path.join(root,'media'),path.join(output,'media'),{recursive:true});
const assetBase=`assets/${version}/`;
let html = (await readFile(path.join(output,'index.html'),'utf8')).replaceAll('__BUILD_VERSION__',version);
html=html.replace('<meta name="build-version"',`<meta name="asset-base" content="${assetBase}"><meta name="build-time" content="${publishedAt}"><meta name="build-version"`);
html=html.replace(/\b(src|href)="([^"?#]+\.(?:js|css))(?:\?[^"#]*)?"/g,(match,attribute,file)=>`${attribute}="${assetBase}${file}"`);
await writeFile(path.join(output,'index.html'),html,'utf8');
await mkdir(path.join(output,'releases'),{recursive:true});
const releasePage=`releases/${version}.html`;
await writeFile(path.join(output,releasePage),html.replace('<head>','<head><base data-release-root href="../">'),'utf8');
await cp(path.join(root,'latest.html'),path.join(output,'latest.html'));
await writeFile(path.join(output,'release.json'),JSON.stringify({schemaVersion:1,version,appVersion:'V4.0',page:releasePage,assetBase,publishedAt,announcement}),'utf8');
// Publish the registered banks and their approved assets only.
const publicBanks=['banks/catalog.js','banks/sinotruk-culture-official.js','banks/sinotruk-culture-official.json','banks/forming_forging_2026.js','banks/forming_casting_2026.js'];
await mkdir(path.join(output,'banks'),{recursive:true});
for(const file of publicBanks)await cp(path.join(root,file),path.join(output,file));
await mkdir(path.join(output,'source'),{recursive:true});
for(let number=1;number<=111;number++){
  const image='source/image'+number+'.webp';
  await cp(path.join(root,image),path.join(output,image));
}
for(const file of [...files.filter(f=>/\.(js|css)$/.test(f)&&f!=='culture-insights.js'), ...publicBanks.filter(f=>f.endsWith('.js'))]){
  const target=path.join(output,assetBase,file);await mkdir(path.dirname(target),{recursive:true});
  const content=await readFile(path.join(root,file),'utf8');await writeFile(target,`/* ShenRenLiu build: ${version} */\n${content}`,'utf8');
}
await cp(path.join(root, 'licenses'), path.join(output, 'licenses'), {recursive: true});
await writeFile(path.join(output, '.nojekyll'), '', 'utf8');

const serviceWorker = (await readFile(path.join(root, 'sw.js'), 'utf8'))
  .replaceAll('__BUILD_VERSION__', version);
await writeFile(path.join(output, 'sw.js'), serviceWorker, 'utf8');
console.log(`Built dist/ with cache version ${version}`);
