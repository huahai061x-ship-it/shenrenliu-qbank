'use strict';
// In-memory subset of the document SDK used by the real sync repository.
// Transactions publish a copy only on success. No credentials or network.
function createTestDatabase(){
  let data=new Map(),tail=Promise.resolve();
  const cost={},reset=()=>Object.assign(cost,{reads:0,writes:0,queries:0,returned:0});
  reset();
  const command={gt:value=>({gt:value})};
  function access(view){
    return {command,collection(name){
      const key=id=>name+'|'+id;
      return {
        doc:id=>({
          async get(){cost.reads++;return {data:structuredClone(view().get(key(id)))};},
          async set(value){
            if(db.failHead&&value.token)throw Error('simulated rollback');
            cost.writes++;
            view().set(key(id),structuredClone(value));
          }
        }),
        where:where=>({orderBy:()=>({limit:n=>({async get(){
          cost.queries++;
          const rows=[...view()].filter(([k,r])=>k.startsWith(name+'|')&&r.owner===where.owner&&
            r.recordId>(where.recordId?.gt||'')).map(([,r])=>r)
            .sort((a,b)=>a.recordId<b.recordId?-1:1).slice(0,n);
          cost.returned+=rows.length;
          return {data:structuredClone(rows)};
        }})})})
      };
    }};
  }
  const db={...access(()=>data),cost,reset,runTransaction(fn){
    const run=tail.then(async()=>{
      const copy=new Map(data);
      const result=await fn(access(()=>copy));
      data=copy;
      return result;
    });
    tail=run.catch(()=>{});
    return run;
  }};
  return db;
}
module.exports={createTestDatabase};
