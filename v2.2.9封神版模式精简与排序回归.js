const assert=require('assert/strict'),fs=require('fs'),{boot:rawBoot}=require('./scripts/test-app-harness.cjs');
function boot(initial={}){return rawBoot({...initial,settings:{...initial.settings,quickEntryMigration:'quick-entry-migrated-v2.2.9-fengshen-r3'}})}
const equal=(a,b)=>assert.equal(JSON.stringify(a),JSON.stringify(b)),defaults=['real','specialExam','random','specialRecite'];
let x=boot();equal(x.t.getStore().settings.homeShortcuts,defaults);assert.equal(x.t.getStore().settings.quickEntryCustomized,false);
const more=x.main.innerHTML.match(/<details class="more-modes[\s\S]*?<\/details>/)[0];equal([...more.matchAll(/<h3>(.*?)<\/h3>/g)].map(m=>m[1]),['概念释义与简答训练','顺序背题','BUG 反馈','题库搜索']);
assert(!x.w.__V22_TEST__.shortcutCatalog.some(s=>s.id==='mixedExam'));assert(!more.includes('模拟考试'));assert(!fs.readFileSync('index.html','utf8').includes('ratioSetting'));
for(const spec of [
 {settings:{},want:defaults,flag:false},
 {settings:{quickEntryCustomized:false,homeShortcuts:['specialExam','real','sequence','review']},want:defaults,flag:false},
 {settings:{quickEntryCustomized:true,homeShortcuts:['today','real','sequence','review']},want:['specialExam','real','sequence','review'],flag:true},
 {settings:{homeShortcuts:['specialExam','real','sequence','review']},want:['specialExam','real','sequence','review'],flag:true},
 {settings:{homeShortcuts:['search','specialRecite','review','balanced']},want:['search','specialRecite','review','specialExam'],flag:true},
 {settings:{quickEntryCustomized:true,homeShortcuts:['search','mixedExam','review','balanced']},want:['search','review','specialExam','real'],flag:true},
 {settings:{homeShortcuts:['mixedExam','real','search','review']},want:['real','search','review','specialExam'],flag:true}
]){x=boot({settings:spec.settings});equal(x.t.getStore().settings.homeShortcuts,spec.want);assert.equal(x.t.getStore().settings.quickEntryCustomized,spec.flag);let y=boot(JSON.parse(x.store.shenrenliu_qbank_v1));equal(y.t.getStore().settings.homeShortcuts,spec.want)}
x=boot();x.w.renderExamSetup('mixed');assert.equal(x.t.getSession(),null);assert(!x.main.innerHTML.includes('id="fillRatio"'));x.w.beginExam('mixed');assert.equal(x.t.getSession(),null);
const initial={settings:{quickEntryCustomized:true,homeShortcuts:['search','specialRecite','review','specialExam']}};
x=boot(initial);let sels=initial.settings.homeShortcuts.map(value=>({value}));x.c.document.querySelectorAll=s=>s==='.shortcutSetting'?sels:[];x.w.openSettings();x.w.saveSettings();equal(x.t.getStore().settings.homeShortcuts,initial.settings.homeShortcuts);assert(x.t.getStore().settings.quickEntryCustomized);
x.w.openShortcutSettings();x.w.restoreDefaultShortcuts();equal(sels.map(s=>s.value),defaults);x.w.saveShortcuts();assert.equal(x.t.getStore().settings.quickEntryCustomized,false);equal(x.t.getStore().settings.homeShortcuts,defaults);
x.w.openShortcutSettings();sels.forEach((s,i)=>s.value=['specialExam','real','sequence','review'][i]);x.w.markShortcutsCustomized();x.w.saveShortcuts();assert(x.t.getStore().settings.quickEntryCustomized);let y=boot(JSON.parse(x.store.shenrenliu_qbank_v1));equal(y.t.getStore().settings.homeShortcuts,['specialExam','real','sequence','review']);
const catalog=x.w.__V22_TEST__.shortcutCatalog;assert(!catalog.some(s=>s.id==='fillStrong'));assert(catalog.find(s=>s.id==='real').action.includes("renderRealExamSetup('real')"));assert(catalog.find(s=>s.id==='openConcept').action.includes('renderOpenStudy()'));assert(catalog.find(s=>s.id==='random').action.includes("startStudy('random')"));
assert(fs.readFileSync('sw.js','utf8').includes('v4.0-public-${BUILD_VERSION}'));console.log('兼容回归通过：Ultra入口排序、新默认顺序、自定义标记、旧快捷迁移、刷新/保存/恢复默认、旧模式入口拦截、新缓存。');
