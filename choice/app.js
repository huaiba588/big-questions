(() => {
  const DATA = window.CHOICE_DATA;
  const KEY = 'choice-app-v1';
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const escapeHtml = s => String(s || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const defaultState = () => ({stats:{}, wrong:{}, session:null, subject:'857', wrongSubject:'857', chapter:{}, dark:false});
  function load(){
    try { const raw=localStorage.getItem(KEY); if(!raw) return defaultState(); const p=JSON.parse(raw), b=defaultState();
      return {...b,...p,stats:p.stats||{},wrong:p.wrong||{},chapter:p.chapter||{},session:p.session||null};
    } catch(e){ return defaultState(); }
  }
  let state=load();
  let subject='857';
  const save=()=>{ try{ localStorage.setItem(KEY,JSON.stringify(state)); }catch(e){ toast('保存失败'); } };

  const items = s => DATA.subjects[s].items;
  const byId = id => { for (const s of ['857','history']) { const x=items(s).find(y=>y.id===id); if(x) return x; } return null; };
  const subjectOf = id => id && id.startsWith('857-') ? '857' : 'history';
  const wrongIds = s => items(s).filter(x=>state.wrong[x.id]).map(x=>x.id);
  const subjectStats = s => {
    const arr=items(s); let done=0,corr=0,seen=0;
    arr.forEach(x=>{const p=state.stats[x.id]; if(p&&p.seen){done++; seen+=p.seen; corr+=p.correct||0;}});
    return {total:arr.length,done,answers:seen,correct:corr,acc:seen?Math.round(corr/seen*100):0,wrong:wrongIds(s).length};
  };
  let toastTimer=null;
  function toast(msg){ const el=$('#toast'); el.textContent=msg; el.classList.add('show'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.classList.remove('show'),1900); }
  function showScreen(name){
    $$('.screen').forEach(s=>s.classList.toggle('active',s.id===`screen-${name}`));
    $$('.tab').forEach(t=>t.classList.toggle('active',t.dataset.goto===name));
    $('#backBtn').classList.toggle('hidden',name==='home');
    window.scrollTo({top:0,behavior:'instant'});
  }
  function applyTheme(){ document.body.classList.toggle('dark',!!state.dark); $('#themeBtn').textContent=state.dark?'☀':'☾'; }

  function renderHome(){
    $('#meta857').textContent=`选择题 ${items('857').length} 题 · 错题 ${wrongIds('857').length}`;
    $('#metahistory').textContent=`选择题 ${items('history').length} 题 · 错题 ${wrongIds('history').length}`;
    const all=['857','history'].map(subjectStats);
    const total=all.reduce((a,b)=>a+b.total,0), done=all.reduce((a,b)=>a+b.done,0), wrong=all.reduce((a,b)=>a+b.wrong,0);
    const answers=all.reduce((a,b)=>a+b.answers,0), correct=all.reduce((a,b)=>a+b.correct,0);
    $('#homeDone').textContent=done; $('#homeWrong').textContent=wrong; $('#homeAcc').textContent=`${answers?Math.round(correct/answers*100):0}%`;
    const has=state.session && !state.session.finished;
    $('#resumeBtn').classList.toggle('hidden',!has);
    if(has) $('#resumeBtn').textContent=`继续上次练习 ${state.session.subject==='857'?'857 园林生态学':'中外园林史'} →`;
    showScreen('home');
  }

  function openSubject(s){
    subject=s; state.subject=s; save();
    $('#subjKicker').textContent=`${s==='857'?'857 园林生态学':'中外园林史'} · 选择题`;
    $('#subjTitle').textContent=s==='857'?'园林生态学':'中外园林史';
    renderSubject();
    showScreen('subject');
  }

  function chaptersOf(s){ return Array.from(new Set(items(s).map(x=>x.chapter).filter(Boolean))); }
  function currentChapter(){ return state.chapter[subject]||'all'; }
  function poolFor(onlyWrong=false){
    let arr=items(subject);
    const ch=currentChapter();
    if(ch!=='all') arr=arr.filter(x=>x.chapter===ch);
    if(onlyWrong) arr=arr.filter(x=>state.wrong[x.id]);
    return arr;
  }

  function renderSubject(){
    const s=subject; const st=subjectStats(s);
    $('#subjTotal').textContent=st.total; $('#subjDone').textContent=st.done; $('#subjWrong').textContent=st.wrong; $('#subjAcc').textContent=`${st.acc}%`;
    $('#subjWrongCount').textContent=st.wrong;
    $('#subjProgressText').textContent=`${st.done} / ${st.total}`;
    $('#subjProgressBar').style.width=`${st.total?Math.round(st.done/st.total*100):0}%`;
    const sel=$('#chapterSelect'); const ch=currentChapter();
    const opts=['<option value="all">全部章节</option>'].concat(chaptersOf(s).map(c=>`<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`)).join('');
    sel.innerHTML=opts; sel.value=chaptersOf(s).includes(ch)?ch:'all';
    const active=state.session && !state.session.finished && state.session.subject===s;
    $('#startBtn').textContent=active?'继续上次练习':'开始顺序练习';
    $('#subjNote').textContent=active?`上次练到第 ${Math.min(state.session.index+1,state.session.ids.length)} / ${state.session.ids.length} 题，点“继续上次练习”接着做。`:(ch==='all'?'先做一遍，再反复清错题。':`当前只练：${ch}`);
  }

  function shuffle(a){ for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]];} return a; }
  function startSession(mode='seq', onlyWrong=false, forceIds=null, subj=subject){
    let pool=forceIds ? forceIds.map(byId).filter(Boolean) : poolFor(onlyWrong);
    if(mode==='random') pool=shuffle(pool.slice());
    if(!pool.length){ toast(onlyWrong?'当前没有错题':'当前没有题目'); return; }
    state.session={subject:subj,ids:pool.map(x=>x.id),index:0,mode,onlyWrong,correct:0,wrong:0,missed:[],answered:false,selected:null,finished:false};
    save(); showScreen('practice'); renderPractice();
  }
  function startWrongAll(){
    const arr=wrongIds(state.wrongSubject).map(byId).filter(Boolean);
    if(!arr.length){ toast('当前科目没有错题'); return; }
    state.session={subject:state.wrongSubject,ids:arr.map(x=>x.id),index:0,mode:'wrong',onlyWrong:true,correct:0,wrong:0,missed:[],answered:false,selected:null,finished:false};
    save(); showScreen('practice'); renderPractice();
  }

  function renderPractice(){
    const sess=state.session;
    if(!sess){ renderHome(); return; }
    if(sess.index>=sess.ids.length){ finishSession(); return; }
    const item=byId(sess.ids[sess.index]); if(!item){ finishSession(); return; }
    $('#practiceKicker').textContent=`${sess.subject==='857'?'857 园林生态学':'中外园林史'} · ${sess.mode==='random'?'随机练习':sess.mode==='wrong'?'错题重做':'顺序练习'}`;
    $('#practiceProgressText').textContent=`${sess.index+1} / ${sess.ids.length}`;
    $('#practiceProgressBar').style.width=`${Math.round((sess.index+1)/sess.ids.length*100)}%`;
    $('#practiceChapter').textContent=item.chapter||'选择题';
    $('#practiceIndex').textContent=`第 ${sess.index+1} 题`;
    $('#questionStem').textContent=item.stem;
    const cls=['A','B','C','D'];
    $('#options').innerHTML=cls.map(k=>{
      let extra='';
      if(sess.answered){ if(k===item.answer) extra=' correct'; else if(k===sess.selected) extra=' wrong'; else extra=' disabled'; }
      return `<button class="option${extra}" data-opt="${k}" ${sess.answered?'disabled':''}><b>${k}</b><span>${escapeHtml(item.options[k]||'')}</span></button>`;
    }).join('');
    const fb=$('#feedback');
    if(sess.answered){
      const ok=sess.selected===item.answer;
      fb.className=`feedback ${ok?'ok':'bad'}`;
      fb.innerHTML=`<b>${ok?'✓ 回答正确':'✗ 回答错误'}${ok?'':'，正确答案：'+item.answer}</b>${item.explain?`<p>${escapeHtml(item.explain)}</p>`:''}`;
      $('#nextBtn').textContent=sess.index+1>=sess.ids.length?'查看结果':'下一题 →';
    } else { fb.className='feedback hidden'; fb.innerHTML=''; $('#nextBtn').textContent='下一题 →'; }
    $('#nextBtn').classList.toggle('hidden',!sess.answered);
  }

  function answerOption(opt){
    const sess=state.session; if(!sess||sess.answered||sess.finished) return;
    const item=byId(sess.ids[sess.index]); if(!item) return;
    const ok=opt===item.answer;
    sess.answered=true; sess.selected=opt;
    if(ok) sess.correct++; else { sess.wrong++; sess.missed.push(item.id); }
    const st=state.stats[item.id]||{seen:0,correct:0,wrong:0};
    st.seen++; st.correct+=ok?1:0; st.wrong+=ok?0:1; st.last=Date.now(); state.stats[item.id]=st;
    if(!ok){ const w=state.wrong[item.id]||{count:0,corrected:false}; w.count++; w.last=Date.now(); w.corrected=false; state.wrong[item.id]=w; }
    else if(state.wrong[item.id]){ state.wrong[item.id].corrected=true; }
    save(); renderPractice();
  }
  function nextQuestion(){
    const sess=state.session; if(!sess) return;
    if(!sess.answered){ toast('先选一个答案'); return; }
    sess.index++; sess.answered=false; sess.selected=null; save();
    if(sess.index>=sess.ids.length) finishSession(); else renderPractice();
  }
  function finishSession(){
    const sess=state.session; if(!sess) return;
    sess.finished=true; save(); renderResult();
  }
  function renderResult(){
    const sess=state.session;
    const total=sess.ids.length, score=total?Math.round(sess.correct/total*100):0;
    $('#resultScore').textContent=`${score}%`;
    $('#resultDetail').textContent=`答对 ${sess.correct} / ${total}`;
    $('#resultTitle').textContent=sess.wrong? '还有错题要清掉' : '本次全对';
    $('#redoWrongBtn').classList.toggle('hidden',!sess.missed.length);
    showScreen('result');
  }

  function renderWrong(){
    const s=state.wrongSubject;
    $$('#wrongSubjectChips .chip').forEach(c=>c.classList.toggle('active',c.dataset.wrongSubject===s));
    const arr=wrongIds(s).map(byId).filter(Boolean);
    $('#wrongTotal').textContent=`${arr.length} 题`;
    $('#wrongList').innerHTML=arr.length?arr.map(x=>{
      const w=state.wrong[x.id];
      return `<div class="wrong-item"><div class="wrong-item-top"><div class="wrong-stem">${escapeHtml(x.stem)}</div></div><div class="wrong-meta">${escapeHtml(x.chapter||'')} · 错 ${w.count} 次 · 正确答案 ${x.answer}${w.corrected?' · 已订正':''}</div><div class="wrong-actions"><button class="redo" data-wrong-redo="${x.id}">重做</button><button class="remove" data-wrong-remove="${x.id}">移出</button></div></div>`;
    }).join(''):'<div class="empty-list">这个科目还没有错题。<br>做错的题会自动收进来。</div>';
    $('#redoAllWrongBtn').disabled=!arr.length;
    $('#clearWrongBtn').disabled=!arr.length;
  }

  function exportData(){
    const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json;charset=utf-8'});
    const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=`choice-data-${new Date().toISOString().slice(0,10)}.json`; document.body.appendChild(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1000);
    toast('已导出本地数据');
  }
  function importFile(file){
    if(!file) return; const r=new FileReader(); r.onload=()=>{ try{ const obj=JSON.parse(String(r.result)); state={...defaultState(),...obj,stats:obj.stats||{},wrong:obj.wrong||{},chapter:obj.chapter||{},session:obj.session||null}; save(); toast('导入成功'); setTimeout(()=>location.reload(),400); }catch(e){ toast('导入失败'); } }; r.readAsText(file);
  }

  function bind(){
    $('#themeBtn').addEventListener('click',()=>{state.dark=!state.dark; save(); applyTheme();});
    $('#backBtn').addEventListener('click',()=>{
      const cur=$$('.screen').find(x=>x.classList.contains('active'))?.id.replace('screen-','');
      if(cur==='practice'){ renderSubject(); showScreen('subject'); }
      else if(cur==='result'){ openSubject(state.session?.subject||state.subject); }
      else if(cur==='subject'){ renderHome(); }
      else { renderHome(); }
    });
    $('.subject-grid')?.addEventListener('click',e=>{ const b=e.target.closest('[data-subject]'); if(b) openSubject(b.dataset.subject); });
    $('#resumeBtn').addEventListener('click',()=>{ if(state.session){ showScreen('practice'); renderPractice(); } });
    $('#chapterSelect').addEventListener('change',e=>{ state.chapter[subject]=e.target.value; save(); renderSubject(); });
    $('#startBtn').addEventListener('click',()=>{
      const active=state.session && !state.session.finished && state.session.subject===subject;
      if(active){ showScreen('practice'); renderPractice(); }
      else startSession('seq');
    });
    $('#randomBtn').addEventListener('click',()=>startSession('random'));
    $('#wrongPracticeBtn').addEventListener('click',()=>startSession('wrong',true));
    $('#subjWrongBtn').addEventListener('click',()=>{ state.wrongSubject=subject; save(); renderWrong(); showScreen('wrong'); });
    $('#options').addEventListener('click',e=>{ const b=e.target.closest('[data-opt]'); if(b) answerOption(b.dataset.opt); });
    $('#nextBtn').addEventListener('click',nextQuestion);
    $('#finishPracticeBtn').addEventListener('click',()=>{ if(confirm('结束本次练习？')) renderSubject(),showScreen('subject'); });
    $('#redoWrongBtn').addEventListener('click',()=>{ const ids=state.session.missed.slice(); if(ids.length) startSession('wrong',false,ids,state.session.subject); });
    $('#backSubjectBtn').addEventListener('click',()=>openSubject(state.session?.subject||state.subject));
    $('#wrongSubjectChips').addEventListener('click',e=>{ const b=e.target.closest('[data-wrong-subject]'); if(b){ state.wrongSubject=b.dataset.wrongSubject; save(); renderWrong(); } });
    $('#wrongList').addEventListener('click',e=>{
      const r=e.target.closest('[data-wrong-redo]'); if(r){ startSession('wrong',false,[r.dataset.wrongRedo],subjectOf(r.dataset.wrongRedo)); return; }
      const x=e.target.closest('[data-wrong-remove]'); if(x){ delete state.wrong[x.dataset.wrongRemove]; save(); renderWrong(); toast('已移出错题本'); }
    });
    $('#redoAllWrongBtn').addEventListener('click',startWrongAll);
    $('#clearWrongBtn').addEventListener('click',()=>{ if(confirm(`清空${state.wrongSubject==='857'?'857 园林生态学':'中外园林史'}的全部错题？`)){ items(state.wrongSubject).forEach(x=>delete state.wrong[x.id]); save(); renderWrong(); toast('错题已清空'); } });
    $('#exportBtn').addEventListener('click',exportData);
    $('#importBtn').addEventListener('click',()=>$('#importFile').click());
    $('#importFile').addEventListener('change',e=>{importFile(e.target.files[0]); e.target.value='';});
    $$('.tab').forEach(t=>t.addEventListener('click',()=>{ const n=t.dataset.goto; if(n==='home') renderHome(); else if(n==='wrong'){ renderWrong(); showScreen('wrong'); } else showScreen('settings'); }));
  }

  applyTheme(); renderHome(); bind();
  window.addEventListener('pagehide',save);
  if('serviceWorker' in navigator){ navigator.serviceWorker.register('./sw.js').catch(()=>{}); }
})();
