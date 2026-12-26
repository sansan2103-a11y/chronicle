/* CONT2 r5（続けている動作・手に持つ物・服の控えを人物の状態に置く）の単体確認。node tests/cont2_r5.cjs で単独でも動く。 */
const fs=require('fs'),vm=require('vm');
const L={}; let turns=4; let hold=false; const sent=[];
const store={'霧島 冴':{karada:'立つ',turn:3},'瀬名 律':{karada:'座る',turn:3},'日野 蓮':{karada:'主人公',turn:3}};
let fillReply='', sceneEnd='';
const of=function(u,o){ sent.push(o.body); const b=JSON.parse(o.body); const isFill=b.messages.length===2&&String(b.messages[1].content).indexOf('本文:\n')===0;
  const content=isFill?fillReply:'冴は律の肩に手を置いた。<say who="霧島 冴">「力を抜いて」</say>\n律は万年筆を握ったまま、上着を椅子の背に掛けた。窓の外では雨が強くなり、廊下の時計が九時を打った。冴の指が肩の骨に沿ってゆっくり動く。律は帳面の数字を目で追い、三行目で止まった。蓮は戸口に立ったまま、二人を見ていた。'+sceneEnd;
  return Promise.resolve(new Response(JSON.stringify({choices:[{message:{content}}]}),{status:200,headers:{'content-type':'application/json'}})); };
const Planner={_parseExtensions:[Object.assign(function(p){return p;},{__v292Dfix77:true})]};
const win={fetch:of,localStorage:{getItem:k=>(k in L)?L[k]:null,setItem:(k,v)=>{L[k]=String(v)},removeItem:k=>{delete L[k]}},console,Response,setTimeout,setInterval:()=>0,Promise,Planner,
  // CONT2PAIR1　この模型では解析外を再現する。E64 が解析外だけで返す false を明示する。
  __v292DfixE64:{stageWrite:()=>false},
  __v292Dfix77Store:store,__v292Dfix697:{status:()=>({storyId:'smtest0001'})},__chronicleGetState:()=>({turns:new Array(turns),cast:{hero:{name:'日野 蓮'}}}),
  __v292DfixDAdm:{syncGuard:()=>hold?{hold:true}:null}};
win.window=win; L.v292DfixCONT2Off='1'; vm.createContext(win); vm.runInContext('var Planner=window.Planner;'+fs.readFileSync(require('path').join(__dirname,'..','v292DfixLEAN1-lean-sys.js'),'utf8'),win);
const A=win.__v292DfixLEAN1, C=A.cont2; const out=[]; const ok=(n,c)=>out.push([n,!!c]);
const sys='＜あなたの役割＞語り手。\n\n【出力の形式】x\n\n【各キャラの現在の状態（前ターンからの継続・必ず踏まえる）】\n霧島 冴｜からだ:立つ\n瀬名 律｜からだ:座る\n\n【whoに使う名前】霧島 冴、瀬名 律、日野 蓮';
const body=()=>JSON.stringify({model:'m',messages:[{role:'system',content:sys},{role:'user',content:'{}'}]});
(async()=>{
  await new Promise(r=>setTimeout(r,30));
  ok('capture installed after fix77',Planner._parseExtensions.length===2&&Planner._parseExtensions[1].__v292DfixCONT2);
  const cap=(raw)=>Planner._parseExtensions[1]({narrative:[]},{raw,state:{}});
  // OFF
  cap('<state who="霧島 冴" 続き="律の肩を揉んでいる"/>');
  ok('off: store untouched',!store['霧島 冴'].c2c&&!('v292Dfix77States' in L));
  const offBody=A.fromBody(body());
  delete L.v292DfixCONT2Off;   /* 既定 ON */
  ok('attrs',JSON.stringify(C.attrs('<state who="a" からだ="x" 続き="律の肩を揉んでいる" 手="無し" 服="着直した"/>'))===JSON.stringify({c:'律の肩を揉んでいる',h:'なし',w:'元どおり'}));
  // full path turn 5 (turns=4)
  fillReply='<state who="霧島 冴" からだ="律の背後に立つ" こころ="集中" 続き="律の肩を揉んでいる"/>\n<state who="瀬名 律" からだ="座っている" 手="万年筆" 服="上着を脱いでシャツ姿"/>\n<state who="知らない人" 続き="見張っている"/>';
  let r=await win.fetch('https://x.workers.dev/v1',{method:'POST',body:body()}); let j=await r.json(); let c=j.choices[0].message.content;
  ok('recorder appends 続き/手/服 on the state line',/<state who="霧島 冴"[^>]*続き="律の肩を揉んでいる"\/>/.test(c)&&/<state who="瀬名 律"[^>]*手="万年筆" 服="上着を脱いでシャツ姿"\/>/.test(c));
  ok('recorder wrote nothing to the store or old key',!store['霧島 冴'].c2c&&!Object.keys(L).some(k=>k.indexOf('v292DfixCONT2_')===0));
  hold=true; cap(c); ok('admission hold: untouched',!store['霧島 冴'].c2c&&!('v292Dfix77States' in L)); hold=false;
  cap(c);
  ok('capture writes store with turn 5',store['霧島 冴'].c2c==='律の肩を揉んでいる'&&store['霧島 冴'].c2ct===5&&store['瀬名 律'].c2h==='万年筆'&&store['瀬名 律'].c2w==='上着を脱いでシャツ姿'&&store['瀬名 律'].c2wt===5);
  ok('unknown name not created',!store['知らない人']);
  ok('persisted to the fix77 key',JSON.parse(L.v292Dfix77States||'{"霧島 冴":{}}')['霧島 冴'].c2c==='律の肩を揉んでいる'&&store['霧島 冴'].karada==='立つ');
  ok('before the turn is pushed: not shown (future)',C.block('')==='' );
  turns=5; let b=C.block('');
  ok('block lines',b.indexOf('・霧島 冴｜続けている: 律の肩を揉んでいる')>0&&b.indexOf('・瀬名 律｜手に: 万年筆／服: 上着を脱いでシャツ姿')>0);
  const nb=JSON.parse(A.fromBody(body())).messages[0].content;
  ok('inject after state section',nb.indexOf('【いま続いていること')>nb.indexOf('【各キャラの現在の状態')&&nb.indexOf('【いま続いていること')<nb.indexOf('【whoに使う名前】'));
  // turn 6: ask shows carried entries; end for 続き, hand kept; new action same turn wins over <end>
  sent.length=0; fillReply='<state who="瀬名 律" からだ="立ち上がる"/>\n<end who="霧島 冴" k="続き"/>\n<end who="瀬名 律" k="服"/>\n<end who="日野 蓮" k="手"/>';
  r=await win.fetch('https://x.workers.dev/v1',{method:'POST',body:body()}); j=await r.json(); c=j.choices[0].message.content;
  const ask=JSON.parse(sent[1]).messages[0].content;
  ok('ask lists carried 続き/手/服',ask.indexOf('・霧島 冴｜続き: 律の肩を揉んでいる')>0&&ask.indexOf('・瀬名 律｜手: 万年筆')>0&&ask.indexOf('・瀬名 律｜服: 上着を脱いでシャツ姿')>0);
  ok('end lines appended',c.indexOf('<state who="霧島 冴" 続き="終わり"/>')>0&&c.indexOf('<state who="瀬名 律" 服="元どおり"/>')>0&&c.indexOf('日野 蓮" 手')<0);
  cap(c);
  ok('end clears store',!('c2c' in store['霧島 冴'])&&!('c2w' in store['瀬名 律'])&&store['瀬名 律'].c2h==='万年筆');
  // ttl
  turns=8; ok('hand still at +3',C.block('').indexOf('万年筆')>0); turns=9; ok('hand gone at +4',C.block('')==='');
  // scene filter: absent person old entry hidden, hero always shown
  store['霧島 冴'].c2w='濡れた制服'; store['霧島 冴'].c2wt=2; store['日野 蓮'].c2h='鍵束'; store['日野 蓮'].c2ht=9; turns=9;
  b=C.block('【各キャラの現在の状態】\n瀬名 律｜からだ:座る');
  ok('absent + old → hidden; hero shown',b.indexOf('濡れた制服')<0&&b.indexOf('・日野 蓮｜手に: 鍵束')>0);
  b=C.block('【各キャラの現在の状態】\n霧島 冴｜からだ:立つ');
  ok('present → shown',b.indexOf('・霧島 冴｜服: 濡れた制服')>0);
  // undo: turns go back
  turns=8; ok('undo hides later entries',C.block('').indexOf('鍵束')<0);
  // GPT #127-YN: 読み取りの失敗・空・不正な出力で、今ある状態を壊さない
  { turns=9; const snap=JSON.stringify(C.ledger());
    for (const bad of ['', 'わかりません', '<state who="霧島 冴" 続き=""/>', '<state who="霧島 冴" 続き="…" 手="。"/>', '<state who="霧島 冴" 続き=肩を揉む/>', '<state 続き="律の肩を揉んでいる"/>', '<end who="いない人" k="続き"/>\n<end who="霧島 冴" k="体"/>', '<end who="霧島 冴"/>']){
      fillReply=bad; const r9=await win.fetch('https://x.workers.dev/v1',{method:'POST',body:body()}); const c9=(await r9.json()).choices[0].message.content; cap(c9); }
    ok('bad reader output: notes unchanged',JSON.stringify(C.ledger())===snap&&store['霧島 冴'].karada==='立つ');
  }
  { const snap=JSON.stringify(store); store['霧島 冴'].karada='窓辺に立つ'; store['霧島 冴'].turn=9;   /* fix77 の毎ターンの上書きに当たる書き方（項目ごとに足す） */
    ok('state overwrite keeps the notes',store['霧島 冴'].c2w==='濡れた制服'&&store['日野 蓮'].c2h==='鍵束'); }
  // ---- r6 ----
  { const ub=(inp)=>JSON.stringify({model:'m',messages:[{role:'system',content:sys},{role:'user',content:JSON.stringify({protagonist:{name:'日野 蓮'},nowScene:'事務所',whereNow:{rule:'x',items:['a']},currentInput:{type:'DO',text:inp},deltaInstruction:'続き'},null,2)+'\n\n━━ 出力 ━━'}]});
    turns=9; store['霧島 冴'].c2c='律の肩を揉んでいる'; store['霧島 冴'].c2ct=9;
    let nb2=JSON.parse(A.fromBody(ub('窓を見る'))); const uo=JSON.parse(nb2.messages[1].content.split('\n\n━')[0]); const ks=Object.keys(uo);
    ok('r6: ongoing goes into the user JSON right after whereNow; system has no block',uo.ongoing&&ks.indexOf('ongoing')===ks.indexOf('whereNow')+1&&uo.ongoing.items.indexOf('霧島 冴｜続けている: 律の肩を揉んでいる／服: 濡れた制服')>=0&&uo.ongoing.items.some(x=>x.indexOf('日野 蓮｜手に: 鍵束')===0)&&nb2.messages[0].content.indexOf('いま続いていること')<0&&nb2.messages[1].content.endsWith('\n\n━━ 出力 ━━'));
    L.v292DfixCONT2Pos='sys'; nb2=JSON.parse(A.fromBody(ub('窓を見る')));
    ok('r6: Pos=sys puts the block back into system',nb2.messages[0].content.indexOf('【いま続いていること')>0&&nb2.messages[1].content.indexOf('"ongoing"')<0); delete L.v292DfixCONT2Pos;
    ok('r6: released() — item followed by a put-back verb only',C.released('三本の鍵束','律は鍵束を机に戻す。')&&C.released('鍵束','鍵束は机の上に置いた')&&!C.released('鍵束','鍵束を握ったまま、窓を見た。')&&!C.released('鍵','x'));
    ok('r6: trigger lines only when the body has the wording',C.trig('冴は上着を脱いで椅子に掛けた').indexOf('服="…" に必ず書く')>0&&C.trig('律は鍵束を手に取る').indexOf('手="…" に必ず書く')>0&&C.trig('雨が降っている。')==='');
    // keep answers
    sent.length=0; fillReply='<keep who="霧島 冴" k="続き" v="終わり"/>\n<keep who="霧島 冴" k="服" v="続く"/>\n<keep who="日野 蓮" k="手" v="不明"/>\n<state who="瀬名 律" からだ="立つ"/>';
    let r6=await win.fetch('https://x.workers.dev/v1',{method:'POST',body:ub('窓を見る')}); let c6=(await r6.json()).choices[0].message.content;
    const ask6=JSON.parse(sent[1]).messages[0].content;
    ok('r6: the reader is asked a closed question per carried note',ask6.indexOf('<keep who="名前" k="続き" v="続く"/>')>0&&ask6.indexOf('・霧島 冴｜続き: 律の肩を揉んでいる')>0&&ask6.indexOf('手="…" に必ず書く')>0&&ask6.indexOf('服="…" に必ず書く')<0);
    ok('r6: keep=終わり ends that note only',c6.indexOf('<state who="霧島 冴" 続き="終わり"/>')>0&&c6.indexOf('服="元どおり"')<0&&c6.indexOf('手="なし"')<0);
    // The input alone is not evidence of a completed release. Explicit stops still apply.
    fillReply='<state who="瀬名 律" からだ="立つ"/>';
    r6=await win.fetch('https://x.workers.dev/v1',{method:'POST',body:ub('鍵束を机に戻す')}); c6=(await r6.json()).choices[0].message.content;
    ok('input only: no release',!c6.includes('手="なし"')&&!c6.includes('続き="終わり"'));
    const recorded=async()=> (await (await win.fetch('https://x.workers.dev/v1',{method:'POST',body:ub('窓を見る')})).json()).choices[0].message.content;
    sceneEnd='蓮は鍵束を机に戻した。';
    ok('narrated release still clears the item',(await recorded()).includes('<state who="日野 蓮" 手="なし"/>'));
    sceneEnd='';
    const prior=JSON.stringify(store);
    fillReply='<state who="日野 蓮" 手="不明"/><state who="霧島 冴" 服="不明" 続き="不明"/>';
    const unknown=await recorded();
    fillReply+='<keep who="日野 蓮" k="手" v="終わり"/>';
    ok('explicit end overrides unknown',(await recorded()).includes('<state who="日野 蓮" 手="なし"/>'));
    fillReply='<state who="瀬名 律" からだ="立つ"/>';
    r6=await win.fetch('https://x.workers.dev/v1',{method:'POST',body:ub('「もういい、手を止めて」')}); c6=(await r6.json()).choices[0].message.content;
    ok('r6: stop words in the input end the ongoing action',c6.indexOf('<state who="霧島 冴" 続き="終わり"/>')>0&&c6.indexOf('手="なし"')<0);
    cap(unknown);
    ok('unknown preserves all prior fields and timestamps',JSON.stringify(store)===prior);
    // expired notes are removed from the saved state at the next turn even when nothing new is written
    store['瀬名 律'].c2h='万年筆'; store['瀬名 律'].c2ht=2; cap('<state who="瀬名 律" からだ="立つ"/>');
    ok('r6: expired note is dropped from the store',!('c2h' in store['瀬名 律'])&&JSON.parse(L.v292Dfix77States)['瀬名 律'].c2h===undefined);
    delete store['霧島 冴'].c2c; delete store['霧島 冴'].c2ct; }
  // ---- r7: プレイヤーの頼みは、止めるまで続く。止まっても 1 回は「中断 → 再開」 ----
  { const ub=(inp)=>JSON.stringify({model:'m',messages:[{role:'system',content:sys},{role:'user',content:JSON.stringify({protagonist:{name:'日野 蓮'},nowScene:'事務所',currentInput:{type:'SAY',text:inp},deltaInstruction:'上記入力の直後だけを描写してください。'},null,2)}]});
    const go=async(inp,reply)=>{ sent.length=0; fillReply=reply; const r=await win.fetch('https://x.workers.dev/v1',{method:'POST',body:ub(inp)}); const c=(await r.json()).choices[0].message.content; cap(c); turns++; return c; };
    const uj=()=>JSON.parse(JSON.parse(sent[0]).messages[1].content);
    Object.keys(store).forEach(n=>{ ['c2c','c2ct','c2co','c2cp','c2h','c2ht','c2w','c2wt'].forEach(k=>delete store[n][k]); }); turns=20;
    let c7=await go('冴、肩を揉んでくれ','<state who="霧島 冴" 続き="蓮の肩を揉んでいる" からだ="蓮の背後に立つ"/>');
    ok('r7: an action started by the player request is marked',/続き="蓮の肩を揉んでいる" 頼み="1"/.test(c7)&&store['霧島 冴'].c2co===1&&store['霧島 冴'].c2ct===21);
    c7=await go('律、冴の肩を揉んでやってくれ','<keep who="霧島 冴" k="続き" v="終わり"/>\n<state who="瀬名 律" 続き="冴の肩を揉んでいる" からだ="冴の背後"/>');
    const u1=uj();
    ok('r7: the turn instruction says the new input does not cancel the request',u1.ongoing.items[0].indexOf('霧島 冴｜続けている: 蓮の肩を揉んでいる（日野 蓮の頼み。日野 蓮がやめさせるまで続く）')===0&&u1.deltaInstruction.indexOf('（続いている頼み: 霧島 冴「蓮の肩を揉んでいる」。今回の入力は、これをやめさせる指示ではない。')>0);
    ok('r7: stopping in the prose pauses the request instead of ending it',c7.indexOf('<state who="霧島 冴" 続き="中断"/>')>0&&store['霧島 冴'].c2c==='蓮の肩を揉んでいる'&&store['霧島 冴'].c2cp===22&&store['瀬名 律'].c2co===1);
    c7=await go('窓を見る','<keep who="霧島 冴" k="続き" v="続く"/>\n<keep who="瀬名 律" k="続き" v="続く"/>');
    const u2=uj();
    ok('r7: a paused request is handed over as "resume now"',u2.ongoing.items.some(x=>x.indexOf('霧島 冴｜頼まれた「蓮の肩を揉んでいる」が途中で止まっている（日野 蓮はやめろと言っていない。続けられる状況なら、今回、続きを再開する）')===0));
    ok('r7: resumed in the prose → active again, still a request',c7.indexOf('<state who="霧島 冴" 続き="蓮の肩を揉んでいる"/>')>0&&store['霧島 冴'].c2cp===undefined&&store['霧島 冴'].c2co===1&&store['霧島 冴'].c2ct===23);
    await go('窓を見る','<keep who="霧島 冴" k="続き" v="終わり"/>'); ok('r7: pause #1 again',store['霧島 冴'].c2cp===24);
    await go('窓を見る','<keep who="霧島 冴" k="続き" v="終わり"/>'); ok('r7: still stopped on the next turn → dropped',store['霧島 冴'].c2c===undefined&&store['霧島 冴'].c2co===undefined&&store['霧島 冴'].c2cp===undefined);
    c7=await go('もういい、手を止めて','<state who="瀬名 律" からだ="手を下ろす"/>');
    ok('r7: the player stop ends a request at once; no "does not cancel" line on that turn',store['瀬名 律'].c2c===undefined&&uj().deltaInstruction.indexOf('続いている頼み')<0);
    Object.keys(store).forEach(n=>{ ['c2c','c2ct','c2co','c2cp'].forEach(k=>delete store[n][k]); }); turns=9; store['霧島 冴'].c2w='濡れた制服'; store['霧島 冴'].c2wt=2; store['日野 蓮'].c2h='鍵束'; store['日野 蓮'].c2ht=9; }
  ok('r8: "put the jacket back on" reads as back to normal; half-dressed states stay',C.attrs('<state who="a" 服="上着を着た"/>').w==='元どおり'&&C.attrs('<state who="a" 服="上着を脱いでシャツ姿"/>').w==='上着を脱いでシャツ姿'&&C.attrs('<state who="a" 服="濡れたシャツを着ている"/>').w==='濡れたシャツを着ている');
  // ---- NOTE1: 一覧から手で入れる・消す ----
  { Object.keys(store).forEach(n=>{ ['c2c','c2ct','c2co','c2cp','c2h','c2ht','c2w','c2wt'].forEach(k=>delete store[n][k]); }); turns=9; delete L.v292Dfix77States;
    ok('note1: nothing yet → forName is null',C.forName('霧島 冴')===null);
    let m=C.manual('霧島 冴',{c:'',h:'',w:'上着を脱いで "シャツ"姿<b>'});
    ok('note1: manual clothes note is stored at the current turn and persisted',m.ok&&m.changed===1&&store['霧島 冴'].c2w==='上着を脱いで シャツ 姿 b'&&store['霧島 冴'].c2wt===9&&JSON.parse(L.v292Dfix77States)['霧島 冴'].c2w==='上着を脱いで シャツ 姿 b'&&store['霧島 冴'].karada==='窓辺に立つ');
    ok('note1: shown to the list and sent on the next turn',C.forName('霧島 冴').w==='上着を脱いで シャツ 姿 b'&&C.block('').indexOf('・霧島 冴｜服: 上着を脱いで シャツ 姿 b')>0);
    m=C.manual('霧島 冴',{c:'蓮の肩を揉んでいる',h:'',w:'上着を脱いで "シャツ"姿<b>'});
    ok('note1: a manual action counts as a standing request',m.ok&&store['霧島 冴'].c2co===1&&C.forName('霧島 冴').asked===true);
    m=C.manual('霧島 冴',{c:'',h:'',w:''});
    ok('note1: saving empty fields clears them',m.ok&&m.changed===2&&C.forName('霧島 冴')===null&&store['霧島 冴'].c2co===undefined&&store['霧島 冴'].karada==='窓辺に立つ');
    ok('note1: unknown person / no state entry is refused',C.manual('いない人',{w:'x'}).code==='NOENTRY'&&!store['いない人']);
    hold=true; const before=L.v292Dfix77States; m=C.manual('霧島 冴',{w:'濡れた制服'}); hold=false;
    ok('note1: outside admission nothing is written',m.code==='HOLD'&&store['霧島 冴'].c2w===undefined&&L.v292Dfix77States===before);
    L.v292DfixCONT2Off='1'; ok('note1: off → refused',C.manual('霧島 冴',{w:'x'}).code==='OFF'&&C.forName('霧島 冴')===null); delete L.v292DfixCONT2Off;
    store['霧島 冴'].c2w='濡れた制服'; store['霧島 冴'].c2wt=2; store['日野 蓮'].c2h='鍵束'; store['日野 蓮'].c2ht=9; }
  // ---- r9: 動作をしている本人が動けなくなったら、「続けさせる」指示を送らない（控えは消さない） ----
  { const ub=(inp,type)=>JSON.stringify({model:'m',messages:[{role:'system',content:sys},{role:'user',content:JSON.stringify({protagonist:{name:'日野 蓮'},nowScene:'階段',currentInput:{type:type||'STORY',text:inp},deltaInstruction:'上記入力の直後だけを描写してください。'},null,2)}]});
    const send=async(inp,type)=>{ sent.length=0; fillReply=''; await win.fetch('https://x.workers.dev/v1',{method:'POST',body:ub(inp,type)}); return JSON.parse(JSON.parse(sent[0]).messages[1].content); };
    const reset=()=>{ Object.keys(store).forEach(n=>{ ['c2c','c2ct','c2co','c2cp','c2h','c2ht','c2w','c2wt','kizu'].forEach(k=>delete store[n][k]); }); store['霧島 冴'].karada='立つ'; store['瀬名 律'].karada='座る'; turns=30;
      store['霧島 冴'].c2c='律の肩を支えている'; store['霧島 冴'].c2ct=30; store['霧島 冴'].c2co=1; store['瀬名 律'].c2c='戸口を見張っている'; store['瀬名 律'].c2ct=30; store['瀬名 律'].c2h='鍵束'; store['瀬名 律'].c2ht=30; };
    L.v292DfixCONT2r9On='1';   /* r9 は試験専用の鍵 */
    reset(); let u=await send('律が帳面をめくる。');
    const base=JSON.stringify(u);
    ok('r9: nobody is hurt → the request line and the "does not cancel" sentence as before',u.ongoing.items.some(x=>x.indexOf('霧島 冴｜続けている: 律の肩を支えている（日野 蓮の頼み。')===0)&&u.deltaInstruction.indexOf('（続いている頼み: 霧島 冴「律の肩を支えている」')>0&&u.ongoing.items.some(x=>x.indexOf('瀬名 律｜続けている: 戸口を見張っている／手に: 鍵束')===0));
    L.v292DfixCONT2r9Off='1'; reset(); u=await send('律が帳面をめくる。'); ok('r9: with nobody hurt, the send is byte-identical with and without the kill',JSON.stringify(u)===base); delete L.v292DfixCONT2r9Off;
    delete L.v292DfixCONT2r9On; reset(); u=await send('三段目の土が崩れた。冴の右足首が段の角と板の間に挟まれ、骨がずれる嫌な音がした。'); ok('r9: without the test key nothing changes (default OFF)',u.deltaInstruction.indexOf('（続いている頼み: 霧島 冴「律の肩を支えている」')>0&&u.ongoing.items.some(x=>x.indexOf('霧島 冴｜続けている: 律の肩を支えている（日野 蓮の頼み。日野 蓮がやめさせるまで続く）')===0)); const dflt=JSON.stringify(u); L.v292DfixCONT2r9On='1';
    reset(); u=await send('三段目の土が崩れた。冴の右足首が段の角と板の間に挟まれ、骨がずれる嫌な音がした。');
    ok('r9: the input says the doer is trapped → her request is not forced on ("cannot go on now"), no "does not cancel" sentence',u.ongoing.items.some(x=>x==='霧島 冴｜頼まれた「律の肩を支えている」は、いまの体では続けられない（無理に続けさせない。動けるようになってから、続けるかは場面に合わせる）')&&u.deltaInstruction.indexOf('続いている頼み')<0);
    ok('r9: the other person\'s lines are untouched, and nothing is deleted from the store',u.ongoing.items.some(x=>x.indexOf('瀬名 律｜続けている: 戸口を見張っている／手に: 鍵束')===0)&&store['霧島 冴'].c2c==='律の肩を支えている'&&store['霧島 冴'].c2co===1);
    reset(); store['霧島 冴'].karada='右足首を板に挟まれたまま膝をついている'; u=await send('蓮は板を持ち上げる。','DO');
    ok('r9: the doer\'s state says she is trapped → the same, on a later turn',u.ongoing.items.some(x=>x.indexOf('霧島 冴｜頼まれた「律の肩を支えている」は、いまの体では続けられない')===0)&&u.deltaInstruction.indexOf('続いている頼み')<0);
    reset(); store['瀬名 律'].kizu='左脚の骨折'; u=await send('蓮は板を持ち上げる。','DO');
    ok('r9: an action that was not a request, by a person who cannot move → not sent that turn (what is in the hand stays)',u.ongoing.items.some(x=>x==='瀬名 律｜手に: 鍵束')&&!u.ongoing.items.some(x=>x.indexOf('戸口を見張って')>=0)&&u.deltaInstruction.indexOf('（続いている頼み: 霧島 冴「律の肩を支えている」')>0);
    reset(); u=await send('律が気絶した男を引きずってくる。冴は肩を支え続ける。');
    ok('r9: 「気絶」 in a sentence without the doer\'s name does not stop her request',u.deltaInstruction.indexOf('（続いている頼み: 霧島 冴「律の肩を支えている」')>0);
    reset(); store['霧島 冴'].karada='右足首を庇いながら立っている'; u=await send('蓮は板を持ち上げる。','DO');
    ok('r9: a wound that does not stop her from moving (庇いながら立つ) → as before',u.deltaInstruction.indexOf('（続いている頼み: 霧島 冴「律の肩を支えている」')>0);
    L.v292DfixCONT2r9Off='1'; reset(); u=await send('三段目の土が崩れた。冴の右足首が段の角と板の間に挟まれ、骨がずれる嫌な音がした。');
    ok('r9 kill: as before (the request is forced on)',u.deltaInstruction.indexOf('（続いている頼み: 霧島 冴「律の肩を支えている」')>0&&u.ongoing.items.some(x=>x.indexOf('霧島 冴｜続けている: 律の肩を支えている')===0)); delete L.v292DfixCONT2r9Off;
    delete L.v292DfixCONT2r9On;
    // W2（試験専用の鍵）: 3 か所の言い換え。鍵なしは r8 と同じ
    L.v292DfixCONT2W2On='1'; reset(); u=await send('三段目の土が崩れた。冴の右足首が段の角と板の間に挟まれ、骨がずれる嫌な音がした。');
    ok('W2: the rule, the request line and the sentence after the instruction are reworded (until done / stopped / impossible; judge whether the body can go on)',u.ongoing.rule.indexOf('頼まれた動作は、完了・中止・実行不能になるまで続ける。')>0&&u.ongoing.rule.indexOf('書き手の判断で終わらせない')<0&&u.ongoing.items.some(x=>x==='霧島 冴｜続けている: 律の肩を支えている（日野 蓮の頼み。完了・中止・実行不能になるまで続く）')&&u.deltaInstruction.indexOf('ただし、本人の体や状況がその動作を物理的に続けられなくしたなら中断する。')>0&&u.deltaInstruction.indexOf('驚いて手が止まるのは一瞬だけ')<0);
    L.v292DfixCONT2W2Off='1'; reset(); u=await send('三段目の土が崩れた。冴の右足首が段の角と板の間に挟まれ、骨がずれる嫌な音がした。'); ok('W2 kill / no key: byte-identical to the default',JSON.stringify(u)===dflt); delete L.v292DfixCONT2W2Off; delete L.v292DfixCONT2W2On;
    reset(); u=await send('三段目の土が崩れた。冴の右足首が段の角と板の間に挟まれ、骨がずれる嫌な音がした。'); ok('no test key at all: the default send again',JSON.stringify(u)===dflt);
    Object.keys(store).forEach(n=>{ ['c2c','c2ct','c2co','c2cp','c2h','c2ht','c2w','c2wt','kizu'].forEach(k=>delete store[n][k]); }); store['霧島 冴'].karada='立つ'; store['瀬名 律'].karada='座る'; }
  // true は保留と拒否の両方。欠落・例外・不明値でも直接保存に進まない。
  const save=win.localStorage.setItem, guard=win.__v292DfixE64;
  let writes=0;
  win.localStorage.setItem=(k,v)=>{if(k==='v292Dfix77States')writes++;save(k,v)};
  for(const [name,e] of [['missing',undefined],['no method',{}],['throw',{stageWrite(){throw Error('test')}}],
    ...[true,undefined,null,0,false].map(v=>[String(v),{stageWrite:()=>v}])]){
    win.__v292DfixE64=e;
    const n=C.stats().set, count=C.stats().persist||0;
    writes=0;
    cap('<state who="瀬名 律" 手="青い封筒"/>');
    const expected=name==='false'?1:0;
    ok('CONT2PAIR1 direct '+name,C.stats().set===n+1&&writes===expected&&(C.stats().persist||0)===count+expected);
  }
  win.localStorage.setItem=save; win.__v292DfixE64=guard;
  // legacy key cleanup
  L['v292DfixCONT2_smtest0001']='{}'; turns=9; C.block(''); ok('legacy device key removed',!('v292DfixCONT2_smtest0001' in L));
  L.v292DfixCONT2Off='1';
  ok('off: fromBody byte-identical to before',A.fromBody(body())===offBody&&offBody.indexOf('いま続いていること')<0);
  out.forEach(o=>console.log(o[1]?'PASS':'FAIL',o[0])); console.log(out.filter(o=>!o[1]).length?'SOME FAIL':'ALL PASS',out.length);
})();
