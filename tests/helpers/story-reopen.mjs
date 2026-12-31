import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

export function part(source,start,end){
  const lo=source.indexOf(start),hi=source.indexOf(end,lo+start.length)
  if(lo<0||hi<=lo)throw Error('missing staged function '+start)
  return source.slice(lo,hi)
}
export class PanelClick {
  constructor(target,isTrusted=true){this.target=target; this.type='click'; this.isTrusted=isTrusted}
}
export function panel(root,SID,w,calls,created=new Map()){
  const home=fs.readFileSync(path.join(root,'home.html'),'utf8')
  const commit=fs.readFileSync(path.join(root,'v292Dfix697-shadow-story-commit.js'),'utf8')
  const scope='f'.repeat(64)
  const row=(id,rev)=>({id,rev,editEpoch:4,serverHash:'a'.repeat(64),editScope:scope})
  const list={stories:[row(SID,5)],marks:[],ok:true,editScope:scope}
  const ctx={window:w,document:{hidden:false,hasFocus:()=>true},Event:PanelClick,
    F757:list,ev3Opening:false,f757off:()=>false,previous:()=>false,pending:()=>false,
    openStory(id,user){if(user===true)calls.open.push(id)},
    async f757Fetch(valid,active){
      w.__v292Dfix757.refresh()
      await new Promise(resolve=>setTimeout(resolve,15))
      if(valid()&&active()&&w.__v292Dfix757.status().code==='OK')
        list.stories=[row(SID,calls.put?.length?6:5),...Array.from(created.keys(),id=>row(id,1))]
    }}
  w.__v292Diso2={owner:()=>({doc:'sample',now:'sample'})}
  const api=vm.runInNewContext(
    part(commit,'function stampOK(r){','function openIndex(')+'\nconst heads={stampOK};\n'+
    part(home,'const openOwner=','const heads=')+'\n'+
    part(home,'const tickets=new WeakMap()','async function intent(')+
    '\n({beginRestore,takeRestore,prepare:preparePanel,open:openFromPanel})',ctx)
  w.__v292DhomeRS1={...api,render(){}}
  return list
}
export async function historyContract(root,SID,A,source,kind){
  const {createHash,randomUUID}=await import('node:crypto')
  const hash=s=>createHash('sha256').update(s).digest('hex')
  const record={id:SID,schema:2,deleted:false,title:'灯台',body:{turns:[]},sidecar:{},turnCount:0}
  const expectedHash='a'.repeat(64),expectedRev=5
  const reads=[],writes=[],w={
    __v292Dfix893:{serverMe:()=>({accountId:'synthetic'})},
    __v292DfixRESTORE1:{who:()=>({on:true})},__v292DfixVAULTGATE2:{state:()=> 'visible'},
    __v292DfixSTORE1b:{restoreCheck:()=>null,restoreProof:()=>({rev:expectedRev,fp:expectedHash})}}
  const list=panel(root,SID,w,{}),bridge=w.__v292DhomeRS1
  let fault=''
  const api=vm.runInNewContext(
    part(source,'function stableStringify(v){','function snippetOf(')+
    part(source,'function validSnapshot(id,j){','function legacyHold(')+
    part(source,'function homeDocument(){','function postSaveOnce(')+
    source.match(/\n  (function putCanonicalOnceImpl\(payload, cb\)\{[\s\S]*?\n  \})\n/)[1]+
    '\n({put:putCanonicalOnceImpl,stableStringify})',{
      window:w,editMode:null,location:{pathname:'/home.html'},crypto:{randomUUID},
      canonicalString:v=>api.stableStringify(v),sha256hex:(str,cb)=>cb(hash(str)),
      postSaveOnce(body,cb){
        reads.push(body)
        const r={ok:true,id:SID,editEpoch:5,rev:expectedRev,serverHash:expectedHash,authority:'canonical',recordSchema:2,
          deleted:false,migration:'owned',originSupported:true,readReceipt:body.editOpen?.holder}
        if(fault==='stale')list.stories=list.stories.slice()
        if(fault==='receipt')r.readReceipt=randomUUID()
        if(fault==='epoch')r.editEpoch=6
        cb({status:200,j:r})
      },
      sendOnce(body,cb){writes.push(body);cb({status:200,j:{}},null)}
    })
  const from={rev:2,kind,hash:hash(api.stableStringify(record))}
  const ticket=trusted=>bridge.beginRestore(SID,new PanelClick({closest:s=>s==='[data-rs1="go"]'},trusted))
  const attempt=(restoreTicket,extra={})=>new Promise(resolve=>api.put({id:SID,expectedRev,expectedHash,mid:'test',
      record,restoreFrom:from,restoreTicket,...extra},(r,e)=>resolve(e||'ok')))
  A(await attempt(ticket(false))==='EDIT_HOLD'&&!reads.length&&!writes.length,'HOME rejects a scripted restore before requesting edit access')
  A(await attempt(ticket(true),{record:{...record,title:'別の版'}})==='EDIT_HOLD'&&!reads.length,'Version content must match the selected history entry')
  for(const f of ['stale','receipt','epoch']){
    fault=f
    A(await attempt(ticket(true))==='EDIT_HOLD'&&!writes.length,'HOME holds without writing on '+f)
  }
  fault=''
  const once=ticket(true),count=reads.length
  A(await attempt(once)==='ok'&&reads.length===count+1&&writes.length===1,'One matching edit receipt enables one restore')
  const request=reads.at(-1),lease=request?.editOpen,put=writes[0]
  A(request?.op==='getstory'&&request.id===SID&&request.receiptOk===true&&lease?.epoch===4&&
    lease.scope===list.editScope&&lease.rev===expectedRev&&lease.hash===expectedHash,'Restore claims the current story and version')
  A(put?.op==='putcanonical'&&put.id===SID&&put.editProof?.epoch===5&&put.editProof.holder===lease.holder&&
    put.restoreFrom.kind===kind&&put.restoreFrom.hash===from.hash&&!('restoreTicket' in put),'The restore carries the granted lease and selected version only')
  A(await attempt(once)==='EDIT_HOLD'&&reads.length===count+1&&writes.length===1,'A used click cannot request another grant')
}
