(() => {
  'use strict';
  let loading;
  function temporaryFailure(error){
    const code=String(error?.code||error?.errCode||'');
    const status=Number(error?.status||error?.statusCode||error?.response?.status);
    if([400,401,403,404,409,429].includes(status)||/TOKEN|CREDENTIAL|PERMISSION|UNAUTHENTICATED|INVALID_ARGUMENT|RATE_LIMIT|TOO_MANY_REQUESTS/i.test(code))return false;
    const message=String(error?.message||error?.errMsg||error||'');
    return [499,502,503,504].includes(status)||/REQUEST_CANCELED|ECONN|ENETUNREACH|ETIMEDOUT|UNREACHABLE|network|failed to fetch|timeout|网络|超时|连接中断/i.test(code+' '+message);
  }
  const failure=(result,stage)=>{if(result?.error){const hints={invalid_argument:stage==='send'?'发送未完成，请核对邮箱地址后重试':'验证码不正确或已过期，请核对邮件后重试',invalid_credentials:'验证码不正确或已过期，请核对邮件后重试',too_many_requests:'请求较频繁，请稍后重试',rate_limit_exceeded:'请求较频繁，请稍后重试',unreachable:'网络暂不可用，本机记录仍保留'};const code=result.error.code||result.error.errCode;throw Object.assign(Error(hints[code]||(temporaryFailure(result.error)?'网络暂不可用，本机记录仍保留':'云服务未完成操作，请检查配置或稍后重试')),{code});}return result?.data;};
  window.createQbankCloudbase=async config=>{
    if(!config.enabled||!config.envId||! /^[a-zA-Z0-9_-]+$/.test(config.functionName))throw Error('云同步尚未配置');
    if(!window.cloudbase){const url=new URL(config.sdkURL,document.baseURI);if(url.origin!==location.origin)throw Error('登录组件必须由本站提供');loading ||= new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=url.href;const timer=setTimeout(()=>reject(Error('登录组件下载超时，本机学习记录仍保留')),30000);script.onload=()=>{clearTimeout(timer);window.cloudbase?resolve():reject(Error('登录组件无效'));};script.onerror=()=>{clearTimeout(timer);loading=null;reject(Error('登录组件暂不可用，本机学习记录仍保留'));};document.head.append(script);});try{await loading;}catch(error){loading=null;throw error;}}
    const app=window.cloudbase.init({env:config.envId,region:config.region}),auth=typeof app.auth==='function'?app.auth({persistence:'local',autoRefreshToken:true}):app.auth;let verification=null,verificationEmail='',verificationEpoch=0;
    // Replacing the account cache also isolates late replies after sign-out.
    let accountCache;
    function cacheFor(owner){
      if(owner&&accountCache?.owner===owner)return accountCache;
      const chunkCache=new Map(),payloadCache=new Map(),maxBytes=8*1024*1024;
      let chunkBytes=0,payloadBytes=0;
      function rememberPayload(ref,value){
        if(payloadCache.has(ref.hash)||ref.bytes>maxBytes)return;
        while(payloadCache.size>=8||payloadBytes+ref.bytes>maxBytes){
          const key=payloadCache.keys().next().value;
          payloadBytes-=payloadCache.get(key).size;
          payloadCache.delete(key);
        }
        payloadCache.set(ref.hash,{size:ref.bytes,value});
        payloadBytes+=ref.bytes;
      }
      function rememberChunk(hash,text){
        if(chunkCache.has(hash))return;
        const size=window.CLOUD_SYNC_PAYLOAD.length(text);
        if(size>maxBytes)return;
        while(chunkCache.size>=2048||chunkBytes+size>maxBytes){
          const key=chunkCache.keys().next().value;
          chunkBytes-=window.CLOUD_SYNC_PAYLOAD.length(chunkCache.get(key));
          chunkCache.delete(key);
        }
        chunkCache.set(hash,text);chunkBytes+=size;
      }
      accountCache={owner,chunkCache,payloadCache,rememberChunk,rememberPayload,inline:false,batch:4};
      return accountCache;
    }
    const timeoutMs=Math.min(45000,Math.max(500,Number(config.requestTimeoutMs)||15000));
    async function timed(task){let timer;try{return await Promise.race([task(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('网络响应超时，本机记录与待同步变更仍保留，请稍后重试')),timeoutMs);})]);}finally{clearTimeout(timer);}}
    function identity(value){const uid=value?.id||value?.uid;return uid?{uid,email:value.email||''}:null;}
    async function user(){const data=failure(await timed(()=>auth.getUser()));if(!data?.user)return null;const result=identity(data.user);if(!result)throw Error('登录身份无效');return result;}
    async function currentUser(){const result=await timed(()=>auth.getSession());if(result?.error?.code==='unauthenticated')return null;const data=failure(result);return data?.session?(identity(data.session.user)||user()):null;}
    return {
      currentUser,
      async sendCode(email){const clean=window.CLOUD_SYNC_CORE.email(email);const ticket=++verificationEpoch;const data=failure(await timed(()=>auth.signInWithOtp({email:clean})),'send');if(ticket!==verificationEpoch)throw Error('验证码请求已变化，请重新获取');if(typeof data?.verifyOtp!=='function')throw Error('验证码通道尚未开通');verification=data.verifyOtp;verificationEmail=clean;},
      async verifyCode(email,code){if(!verification||window.CLOUD_SYNC_CORE.email(email)!==verificationEmail)throw Error('请先为当前邮箱获取验证码');if(! /^[a-zA-Z0-9]{4,12}$/.test(code))throw Error('请输入邮件中的验证码');const data=failure(await timed(()=>verification({token:code})));verification=null;verificationEmail='';return identity(data?.user)||identity(data?.session?.user)||user();},
      async signOut(){accountCache=null;verificationEpoch++;verification=null;verificationEmail='';const result=await timed(()=>auth.signOut());if(result?.error?.code!=='unauthenticated')failure(result);},
      async request(data,options={}){
        const P=window.CLOUD_SYNC_PAYLOAD,cache=cacheFor(options.expectedUid);
        const {payloadCache,chunkCache,rememberChunk,rememberPayload}=cache;
        // Retry transport interruptions only. Preserve the exact operation IDs so a lost
        // reply after a committed write cannot duplicate learning records.
        const invoke=async payload=>{for(let attempt=0;;attempt++){try{
          if(options.expectedUid&&(await currentUser())?.uid!==options.expectedUid)throw Error('登录账号已变化或会话已过期。请退出后重新登录原邮箱；待同步记录保留在本机。');
          return await timed(()=>app.callFunction({name:config.functionName,data:payload}));}catch(error){if(attempt>=2||!temporaryFailure(error)||document.hidden===true||(typeof navigator!=='undefined'&&navigator.onLine===false))throw error;await new Promise(resolve=>setTimeout(resolve,[300,1000][attempt]));if(document.hidden===true||(typeof navigator!=='undefined'&&navigator.onLine===false))throw error;}}};
        const raw=async payload=>{
          const response=await invoke(payload),result=response?.result;
          if(!result?.ok||result.schemaVersion!==1)throw Error(result?.error||'云同步暂不可用');
          if(result.protocolVersion!==2)throw Error('云同步服务版本过旧，请联系维护者更新');
          cache.inline=result.inlinePush===1;
          cache.batch=result.blockBatch===16?16:4;
          return result;
        };
        async function blockRequest(payload){
          try{return await raw(payload);}
          catch(error){
            if((payload.indices||payload.chunks).length<=4||error.message!=='每批最多传输4块')throw error;
            cache.batch=4;
            return null;
          }
        }
        async function sendParts(ref,chunks,missing){
          for(let i=0;i<missing.length;){
            let bytes=256;
            const parts=[];
            for(const index of missing.slice(i,i+cache.batch)){
              const part={index,content:chunks[index]};
              bytes+=P.length(JSON.stringify(part))+1;
              if(bytes>240000)break;
              parts.push(part);
            }
            if(!parts.length)throw Error('同步分块过大');
            if(await blockRequest({action:'putBlobs',hash:ref.hash,total:ref.parts,chunks:parts}))i+=parts.length;
          }
        }
        const expand=async row=>{
          if(!P.manifest(row.value))return row;
          const ref=P.validateManifest(row.value);
          let value=payloadCache.get(ref.hash)?.value;
          if(value===undefined){
            const chunks=new Array(ref.parts),missing=[];
            // After a reload only the saved snapshot survives. Reuse its blocks
            // by digest and verify the final byte count, each hash and the whole.
            const local=ref.chunkHashes&&options.localValue?.(window.CLOUD_SYNC_CORE.recordId(row.key,row.field));
            let available;
            if(local&&ref.chunkHashes.some(h=>!chunkCache.has(h))){
              const prior=P.encode(local);
              if(prior.chunks.length)available=new Map(prior.value.chunkHashes.map((h,i)=>[h,prior.chunks[i]]));
            }
            for(let i=0;i<ref.parts;i++){
              const digest=ref.chunkHashes?.[i],cached=digest?(chunkCache.get(digest)??available?.get(digest)):undefined;
              if(cached!==undefined)chunks[i]=cached;
              else missing.push(i);
            }
            for(let i=0;i<missing.length;){
              const indices=missing.slice(i,i+cache.batch);
              const result=await blockRequest({action:'getBlobs',hash:ref.hash,indices,total:ref.parts});
              if(!result)continue;
              if(!Array.isArray(result.chunks)||!result.chunks.length||result.chunks.length>indices.length||
                (result.chunks.length!==indices.length&&!(indices.length>4&&result.partial===true))||
                result.chunks.some((p,n)=>p.index!==indices[n]))throw Error('学习进度分块顺序无效');
              for(const part of result.chunks){
                if(typeof part.content!=='string'||P.length(part.content)>48000)throw Error('学习进度分块无效');
                chunks[part.index]=part.content;
              }
              i+=result.chunks.length;
            }
            value=P.decode(ref,chunks);
            if(ref.chunkHashes)chunks.forEach((text,i)=>rememberChunk(ref.chunkHashes[i],text));
            rememberPayload(ref,value);
          }
          return {...row,value:JSON.parse(JSON.stringify(value))};
        };
        if(data.action==='createFeedback'){
          const encoded=P.encode(data.value);
          if(encoded.chunks.length){const prepared=await raw({action:'prepareBlob',manifest:encoded.value}),missing=prepared.missing;if(!Array.isArray(missing)||new Set(missing).size!==missing.length||missing.some(i=>!Number.isSafeInteger(i)||i<0||i>=encoded.chunks.length))throw Error('反馈截图分块无效');await sendParts(encoded.value,encoded.chunks,missing);}
          data={...data,value:encoded.value};
        }
        async function push(ops){
          const encoded=ops.map(op=>P.encode(op.value));
          const operations=ops.map((op,i)=>({...op,value:encoded[i].value}));
          const base={action:'push',operations};
          const changes=[];
          let bytes;
          async function upload(i){
            const {chunks,value}=encoded[i];
            const {missing}=await raw({action:'prepareBlob',manifest:value});
            if(!Array.isArray(missing)||new Set(missing).size!==missing.length||
              missing.some(n=>!Number.isSafeInteger(n)||n<0||n>=chunks.length))throw Error('同步分块索引无效');
            await sendParts(value,chunks,missing);
          }
          for(const [operation,{value,chunks}] of encoded.entries()){
            if(!chunks.length)continue;
            if(cache.inline){
              const parts=[],seen=new Set();
              for(const [index,digest] of value.chunkHashes.entries()){
                if(!chunkCache.has(digest)&&!seen.has(digest))parts.push({index,content:chunks[index]});
                if(parts.length>4)break;
                seen.add(digest);
              }
              if(parts.length<=4){
                bytes??=P.length(JSON.stringify(base))+64;
                const change={operation,chunks:parts},extra=P.length(JSON.stringify(change))+1;
                if(bytes+extra<=240000){changes.push(change);bytes+=extra;continue;}
              }
            }
            await upload(operation);
          }
          let reply;
          if(cache.inline){
            try{reply=await raw({...base,compact:1,...(changes.length?{blobUpdates:changes}:{})});}
            catch(error){
              // A rolling deployment may route this push to an older instance.
              if(error.message!=='同步请求无效')throw error;
              cache.inline=false;
            }
          }
          if(!reply||reply.retryBlobs===true){
            // Missing content is reported before committing any record. Reuse the
            // original operation IDs and retry once with the protocol-v2 handshake.
            for(const {operation} of changes)await upload(operation);
            reply=await raw(base);
          }
          if(!Array.isArray(reply.results)||reply.results.length!==operations.length)throw Error('同步响应不完整');
          for(const [i,item] of reply.results.entries()){
            const op=ops[i],{value,chunks}=encoded[i];
            if(item.acceptedRev!==undefined){
              if(item.record!==undefined||item.id!==op.id||item.status!=='accepted'||item.key!==op.key||item.field!==op.field||
                !Number.isSafeInteger(item.acceptedRev)||item.acceptedRev<1)throw Error('同步确认无效');
              item.record={key:op.key,field:op.field,value:op.value,rev:item.acceptedRev};
            }
            if(chunks.length){
              chunks.forEach((text,j)=>rememberChunk(value.chunkHashes[j],text));
              // Avoid downloading an oversized snapshot just to acknowledge its
              // upload on old servers. A conflict with different data still expands.
              if(item.status==='accepted'&&item.id===op.id&&item.record?.key===op.key&&item.record.field===op.field&&
                item.record.value?.hash===value.hash&&window.CLOUD_SYNC_CORE.same(item.record.value,value)){
                item.record={...item.record,value:op.value};
              }
            }
          }
          return reply;
        }
        const result=data.action==='push'?await push(data.operations):await raw(data.action==='pull'?{...data,plans:1}:data);
        if(result.records){
          const seen=new Set(),needed=[];
          for(const row of result.records){
            window.CLOUD_SYNC_CORE.validateRecord(row);
            const id=window.CLOUD_SYNC_CORE.recordId(row.key,row.field);
            if(seen.has(id))throw Error('云端分页包含重复记录');
            seen.add(id);
            if(options.alreadyStored?.(id,row.rev)||options.knownVersions?.[id]===row.rev)continue;
            needed.push(row);
          }
          // Bound concurrent downloads even when a fresh device has many old sessions.
          result.records=[];
          for(let i=0;i<needed.length;i+=4)result.records.push(...await Promise.all(needed.slice(i,i+4).map(expand)));
        }
        if(result.results)for(const item of result.results)if(item.record)item.record=await expand(item.record);
        if(result.feedbackItem?.value)result.feedbackItem=await expand(result.feedbackItem);
        return result;
      }
    };
  };
  window.createQbankCloudbase.temporaryFailure=temporaryFailure;
})();
