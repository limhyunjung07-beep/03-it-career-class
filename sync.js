/* ===== 기기 간 동기화: 컴퓨터·휴대폰이 같은 일정·할 일·바로가기를 보도록 =====
   구글 Apps Script(apps-script/Code.gs)를 저장소로 써요. 다른 스크립트보다 먼저 불러와야 해요.
   이 브라우저에 저장하는 값 중 아래 이름으로 시작하는 것만 함께 저장해요. */
(function(){
  const PREFIX=['schedule:','todo:','quick:','work:','flow:','pumui:','research:'];
  const SKIP=['schedule:view','schedule:fileCount'];        // 기기마다 따로 두는 것
  const CFG='sync:cfg',META='sync:meta';
  let LS;try{LS=window.localStorage;LS.getItem('x')}catch(e){return}
  const P=Storage.prototype,oSet=P.setItem,oRem=P.removeItem,oGet=P.getItem;
  const isSync=k=>typeof k==='string'&&PREFIX.some(p=>k.startsWith(p))&&!SKIP.includes(k);
  const jget=(k,d)=>{try{const v=JSON.parse(oGet.call(LS,k));return v??d}catch(e){return d}};
  const jset=(k,v)=>{try{oSet.call(LS,k,JSON.stringify(v))}catch(e){}};
  const cfg=()=>jget(CFG,null);
  const on=()=>{const c=cfg();return !!(c&&c.url&&c.t)};
  let applying=false,dirty={},timer=null,state='off',msg='',lastOk=0,pendingReload=false;

  /* 이 사이트의 모든 저장을 가로채서 '바뀐 항목'으로 표시 */
  P.setItem=function(k,v){oSet.call(this,k,v);if(this===LS&&!applying&&isSync(k))mark(k)};
  P.removeItem=function(k){oRem.call(this,k);if(this===LS&&!applying&&isSync(k))mark(k)};
  function mark(k){const m=jget(META,{});m[k]=Date.now();jset(META,m);dirty[k]=1;if(on()){clearTimeout(timer);timer=setTimeout(push,1200);setState('wait')}}

  async function post(body,keepalive){
    const c=cfg();
    const r=await fetch(c.url,{method:'POST',body:JSON.stringify(Object.assign({},body,{t:c.t})),keepalive:!!keepalive});
    const j=await r.json();
    if(!j.ok)throw new Error(j.err==='password'?'비밀번호가 맞지 않아요':'저장소 오류 ('+j.err+')');
    return j;
  }
  function apply(data){
    const m=jget(META,{});let changed=false;applying=true;
    try{
      Object.keys(data||{}).forEach(k=>{
        const x=data[k];if(!isSync(k)||!x)return;
        if((m[k]||0)<(x.ts||0)){
          const cur=oGet.call(LS,k);
          if(x.v==null){if(cur!=null){oRem.call(LS,k);changed=true}}
          else if(cur!==x.v){oSet.call(LS,k,x.v);changed=true}
          m[k]=x.ts;
        }
      });
    }finally{applying=false}
    jset(META,m);return changed;
  }
  async function push(){
    if(!on())return;const keys=Object.keys(dirty);if(!keys.length)return;dirty={};
    const m=jget(META,{}),items={};
    keys.forEach(k=>{items[k]={v:oGet.call(LS,k),ts:m[k]||Date.now()}});
    setState('saving');
    try{const j=await post({op:'push',items});const ch=apply(j.data);lastOk=Date.now();setState('ok');if(ch)refresh()}
    catch(e){keys.forEach(k=>dirty[k]=1);setState('err',e.message||'저장하지 못했어요');clearTimeout(timer);timer=setTimeout(push,15000)}
  }
  let pulling=false;
  async function pull(){
    if(!on()||pulling)return;pulling=true;setState('saving');
    try{
      const c=cfg();
      const r=await fetch(c.url+(c.url.includes('?')?'&':'?')+'t='+encodeURIComponent(c.t)+'&_='+Date.now());
      const j=await r.json();
      if(!j.ok)throw new Error(j.err==='password'?'비밀번호가 맞지 않아요':'저장소 오류 ('+j.err+')');
      const data=j.data||{},m=jget(META,{});
      for(let i=0;i<LS.length;i++){const k=LS.key(i);if(isSync(k)&&!data[k]){if(!m[k])m[k]=Date.now();dirty[k]=1}}
      jset(META,m);
      const ch=apply(data);lastOk=Date.now();setState('ok');
      if(Object.keys(dirty).length)push();
      if(ch)refresh();
    }catch(e){setState('err',e.message||'연결할 수 없어요')}
    finally{pulling=false}
  }
  /* 다른 기기에서 바뀐 내용이 오면 화면 다시 그리기(새로고침). 입력 중이면 기다렸다가 */
  function busy(){const a=document.activeElement;return !!(document.querySelector('dialog[open]')||(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)))}
  function refresh(){if(busy()){pendingReload=true;setState('new');return}location.reload()}

  /* ---- 화면: 오른쪽 아래 ☁ 버튼 + 설정 창 ---- */
  const css=`.sync-fab{position:fixed;right:14px;bottom:14px;z-index:60;display:inline-flex;align-items:center;gap:6px;font:700 12.5px 'Noto Sans KR',system-ui,sans-serif;color:#1d2b53;background:#fff;border:1.5px solid #d6dbe6;border-radius:999px;padding:6px 12px;box-shadow:0 4px 14px rgba(29,43,83,.15);cursor:pointer}
.sync-fab i{width:8px;height:8px;border-radius:50%;background:#b6bccb}
.sync-fab[data-s=ok] i{background:#1f9d74}.sync-fab[data-s=saving] i,.sync-fab[data-s=wait] i{background:#f5a623}.sync-fab[data-s=err] i{background:#e63946}.sync-fab[data-s=new] i{background:#2f6fd6}
.sync-fab:hover{border-color:#1d2b53}
dialog.sync-dlg{border:0;border-radius:18px;padding:18px;width:min(420px,calc(100vw - 24px));box-shadow:0 20px 50px rgba(29,43,83,.3);font-family:'Noto Sans KR',system-ui,sans-serif;color:#1f2433}
dialog.sync-dlg::backdrop{background:rgba(29,43,83,.45)}
.sync-dlg h3{margin:0 0 6px;font-family:'Jua','Noto Sans KR',sans-serif;font-weight:400;font-size:22px;color:#1d2b53}
.sync-dlg p{margin:0 0 10px;font-size:13px;color:#5b6275;line-height:1.5}
.sync-dlg label{display:grid;gap:3px;margin-bottom:9px;font-size:13px;font-weight:700;color:#5b6275}
.sync-dlg input{font:inherit;font-size:14px;border:1.5px solid #e3e6ee;border-radius:10px;padding:7px 10px;width:100%;box-sizing:border-box}
.sync-dlg .row{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px}
.sync-dlg .row span{flex:1}
.sync-dlg button{font:inherit;font-size:14px;font-weight:700;border-radius:999px;padding:6px 14px;border:1.5px solid #e3e6ee;background:#fff;color:#1d2b53;cursor:pointer}
.sync-dlg button.main{background:#1f9d74;border-color:#1f9d74;color:#fff}
.sync-dlg .st{font-size:13px;font-weight:700;margin:4px 0 0}
.sync-dlg .st.err{color:#e63946}.sync-dlg .st.ok{color:#1f9d74}
@media print{.sync-fab{display:none}}`;
  let fab,dlg;
  const LABEL={off:'동기화 설정',ok:'저장됨',saving:'저장 중…',wait:'저장 대기',err:'연결 오류',new:'새 내용 · 새로고침'};
  function setState(s,m){state=s;msg=m||'';if(fab){fab.dataset.s=s;fab.querySelector('b').textContent=LABEL[s]||'';fab.title=s==='err'?msg:(s==='ok'&&lastOk?'마지막 저장 '+new Date(lastOk).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'}):'')}if(dlg&&dlg.open)drawStatus()}
  function drawStatus(){const el=dlg.querySelector('.st');if(!on()){el.className='st';el.textContent='아직 연결하지 않았어요. 이 기기에만 저장돼요.';return}
    el.className='st '+(state==='err'?'err':'ok');el.textContent=state==='err'?'⚠ '+msg:state==='ok'?'✓ 연결됨'+(lastOk?' · 마지막 저장 '+new Date(lastOk).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'}):''):'저장 중…'}
  function ui(){
    const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
    fab=document.createElement('button');fab.type='button';fab.className='sync-fab';fab.innerHTML='<i></i>☁ <b></b>';
    fab.onclick=()=>{if(state==='new'&&!busy()){location.reload();return}openDlg()};
    document.body.appendChild(fab);
    dlg=document.createElement('dialog');dlg.className='sync-dlg';
    dlg.innerHTML='<form method="dialog"><h3>☁ 기기 동기화</h3><p>컴퓨터와 휴대폰에 같은 웹 앱 URL과 비밀번호를 넣으면 일정·할 일·바로가기·일정 관련 파일이 함께 보여요. (기기마다 한 번만)</p>'
      +'<label>웹 앱 URL<input name="url" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off"></label>'
      +'<label>비밀번호<input name="t" type="password" autocomplete="off"></label>'
      +'<p class="st"></p><div class="row"><button type="button" class="off">연결 끊기</button><span></span><button value="cancel">닫기</button><button type="button" class="main">저장하고 연결</button></div></form>';
    document.body.appendChild(dlg);
    dlg.querySelector('.main').onclick=async()=>{
      const url=dlg.querySelector('[name=url]').value.trim(),t=dlg.querySelector('[name=t]').value;
      if(!/^https:\/\/script\.google(usercontent)?\.com\//.test(url)){const el=dlg.querySelector('.st');el.className='st err';el.textContent='⚠ Apps Script 웹 앱 URL(…/exec)을 넣어 주세요.';return}
      if(!t){const el=dlg.querySelector('.st');el.className='st err';el.textContent='⚠ 비밀번호를 넣어 주세요.';return}
      jset(CFG,{url,t});await pull();drawStatus();if(pendingReload&&state!=='err')setTimeout(()=>location.reload(),600);
    };
    dlg.querySelector('.off').onclick=()=>{try{oRem.call(LS,CFG)}catch(e){}setState('off');drawStatus()};
    dlg.addEventListener('close',()=>{if(pendingReload&&!busy())location.reload()});
    setState(on()?'ok':'off');
  }
  function openDlg(){const c=cfg()||{};dlg.querySelector('[name=url]').value=c.url||'';dlg.querySelector('[name=t]').value=c.t||'';drawStatus();dlg.showModal()}

  /* 파일 올리기(구글 드라이브) */
  function b64(file){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>{const s=String(r.result);res(s.slice(s.indexOf(',')+1))};r.onerror=()=>rej(r.error);r.readAsDataURL(file)})}
  async function upload(file){const data=await b64(file);const j=await post({op:'upload',name:file.name,type:file.type||'',data});return j.file}
  async function trash(id){try{await post({op:'trash',id})}catch(e){}}

  window.SYNC={on,pull,push,upload,trash,state:()=>state,openSettings:()=>dlg&&openDlg()};
  const start=()=>{ui();if(on())pull()};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')pull();else if(Object.keys(dirty).length)push()});
  setInterval(()=>{if(document.visibilityState==='visible'&&!busy())pull()},60000);
  window.addEventListener('pagehide',()=>{if(on()&&Object.keys(dirty).length){const m=jget(META,{}),items={};Object.keys(dirty).forEach(k=>{items[k]={v:oGet.call(LS,k),ts:m[k]||Date.now()}});dirty={};post({op:'push',items},true).catch(()=>{})}});
  document.addEventListener('focusout',()=>{setTimeout(()=>{if(pendingReload&&!busy())location.reload()},300)});
})();
