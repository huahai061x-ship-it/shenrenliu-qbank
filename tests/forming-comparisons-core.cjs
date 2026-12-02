const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const vm = require('node:vm');
const context = vm.createContext({window:{}});
function load(file) {vm.runInContext(fs.readFileSync(file,'utf8'),context,{filename:file});}
load('forming-comparisons.js');
const lookup = context.window.FORMING_COMPARISONS.lookup;
// A change in the wording, key or verification status calls for reviewing the affected notes.
const editions = {
  forming_casting_2026: 'f92f19197eb7db376af53f5235a74fd6dfa7609d523b6867f6ee29f315064631',
  forming_forging_2026: '6ee84ed6fd280813e83e40f4ae00fb7db31aa83bb41592b5d2ce7444bc67baea'
};
const banks = new Map();
for(const bank of Object.keys(editions)){
  load('banks/'+bank+'.js');
  const questions=context.window.QBANK_BUNDLE.questions;
  banks.set(bank,new Map(questions.map(q=>[q.id,q])));
  const linked=questions.filter(q=>lookup(bank,q.id).length);
  const content=linked.map(q=>[q.id,q.type,q.stem,q.options,q.answers,q.analysis.status]);
  assert.equal(crypto.createHash('sha256').update(JSON.stringify(content)).digest('hex'),editions[bank],bank+' linked edition changed');
}
const choices=new Map(),key=list=>JSON.stringify(list.map(t=>t.normalize('NFKC').replace(/\s+/g,'')).sort());
let directed=0;
for(const [bank,questions] of banks){
  for(const q of questions.values()){
    const links=lookup(bank,q.id),seen=new Set();
    for(const link of links){
      const id=link.bankId+':'+link.questionId;
      assert(banks.get(link.bankId)?.has(link.questionId)&&id!==bank+':'+q.id,'Missing or self '+id);
      assert(!seen.has(id),'Duplicate '+id);
      seen.add(id);
      assert(link.note.trim().length>15);
      assert(lookup(link.bankId,link.questionId).some(x=>x.bankId===bank&&x.questionId===q.id&&x.note===link.note),'One-way '+id);
      directed++;
    }
    if(q.type==='judge'||q.options.length<3)continue;
    const options=key(q.options);
    if(!choices.has(options))choices.set(options,[]);
    const prior=choices.get(options);
    for(const other of prior){
      if(key(q.answers)!==key(other.answers))
        assert(seen.has(other.bank+':'+other.id),'Missing same choices/different key '+bank+':'+q.id+' ↔ '+other.bank+':'+other.id);
    }
    prior.push({bank,id:q.id,answers:q.answers});
  }
}
assert.equal(lookup('hos_2026',12).length,0);
console.log('PASS',directed/2,'reviewed reciprocal forming-bank comparisons and all identical-choice/different-key pairs');

// Count each direction, since the panel belongs to its source question. Source ids are local to each bank.
function auditRelations(bank,questions,analysisFor){
  const counts={questions:questions.size,ordinary:0,confusable:0,overlap:0,union:0,overlappingSources:0,reasonTexts:0,sharedReasonSources:0};
  const duplicatedPairs=new Set();
  for(const q of questions.values()){
    const ordinary=analysisFor(q)?.connections||[];
    const ordinaryIds=new Set(),comparisonIds=new Set();
    for(const target of ordinary){
      assert(questions.has(target.questionId),bank+' dangling ordinary target '+target.questionId);
      assert.notEqual(q.id,target.questionId);
      assert(target.reason.trim());
      ordinaryIds.add(bank+'/'+target.questionId);
    }
    for(const row of lookup(bank,q.id))comparisonIds.add(row.bankId+'/'+row.questionId);
    const overlap=[...ordinaryIds].filter(id=>comparisonIds.has(id));
    for(const target of overlap)duplicatedPairs.add([bank+'/'+q.id,target].sort().join(' ↔ '));
    const uniqueReasons=new Set(ordinary.map(link=>link.reason)).size;
    counts.reasonTexts+=uniqueReasons;
    counts.sharedReasonSources+=Number(ordinary.length>uniqueReasons);
    counts.ordinary+=ordinaryIds.size;
    counts.confusable+=comparisonIds.size;
    counts.overlap+=overlap.length;
    counts.overlappingSources+=Number(overlap.length>0);
    counts.union+=new Set([...ordinaryIds,...comparisonIds]).size;
  }
  assert.equal(counts.ordinary+counts.confusable-counts.overlap,counts.union);
  return {counts,duplicatedPairs};
}
load('hos-analysis.js');
const hos=JSON.parse(fs.readFileSync('questions.json'));
const culture=JSON.parse(fs.readFileSync('banks/sinotruk-culture-official.json')).questions;
const audited=[
  ...[...banks].map(([bank,questions])=>auditRelations(bank,questions,q=>q.analysis)),
  ...[['hos_2026',hos,q=>context.window.HOS_ANALYSIS[q.id]],['sinotruk_culture_2025_official',culture,q=>q.analysis]].map(
    ([bank,rows,analysisFor])=>auditRelations(bank,new Map(rows.map(q=>[q.id,q])),analysisFor))
];
const totals=Object.fromEntries(Object.keys(audited[0].counts).map(key=>[key,audited.reduce((n,x)=>n+x.counts[key],0)]));
const duplicatePairs=new Set(audited.flatMap(x=>[...x.duplicatedPairs]));
assert(duplicatePairs.has('forming_forging_2026/163 ↔ forming_forging_2026/164'));
assert(totals.overlap>0);
console.log('PASS 全部已发布题库关系核对',totals,'重复的无向题对',duplicatePairs.size);
