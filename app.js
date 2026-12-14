(() => {
  const DATA = window.UNIFIED_DATA;
  const KEY = 'unified-344857-v1';
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const GROUP = 7;
  const ROLLING_GAP = 3;
  const SUBJECT_NAMES = {344:'344 风景园林基础', 857:'857 园林生态学'};
  const todayKey = () => { const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
  const addDays = n => { const d=new Date(); d.setDate(d.getDate()+n); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
  const yesterdayKey = () => addDays(-1);
  const REVIEW_CAP = {term:30, big:15};
  const escapeHtml = s => String(s||'').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  const defaultState = () => ({progress:{},plans:{},custom:{},titles:{},deleted:[],extra:{},marked:[],favorites:[],settings:{dark:false,dailyTerm:20,dailyBrief:7,dailyEssay:3,dailyComp:2}});
  const quotas = () => ({简答:Math.max(0,Number(state.settings.dailyBrief)||0),论述:Math.max(0,Number(state.settings.dailyEssay)||0),综合:Math.max(0,Number(state.settings.dailyComp)||0)});
  function load() {
    try {
      const raw=localStorage.getItem(KEY); if(!raw) return defaultState();
      const p=JSON.parse(raw), b=defaultState();
      return {...b,...p,progress:p.progress||{},plans:p.plans||{},custom:p.custom||{},titles:p.titles||{},deleted:p.deleted||[],extra:p.extra||{},marked:[],favorites:Array.from(new Set([...(p.favorites||[]),...(p.marked||[])])),settings:{...b.settings,...(p.settings||{})}};
    } catch(e){ return defaultState(); }
  }
  let state=load();
  let subject='857', module='term';
  let currentCat='all', currentFilter='all', currentLearn='all';
  let currentItem=null, currentKind='new';
  let modalId=null;
  let answerLongTimer=null, answerLongFired=false, editId=null;
  let toastTimer=null;

  const save=()=>{ try{localStorage.setItem(KEY,JSON.stringify(state));}catch(e){toast('保存失败，存储空间可能已满');} };
  const subjectData = s => DATA[s];
  const items = (s,m) => {
    const base = (m==='term' ? DATA[s].terms : DATA[s].bigs).filter(x=>!state.deleted.includes(x.id));
    const extra = ((state.extra && state.extra[`${s}:${m}`]) || []).filter(x=>!state.deleted.includes(x.id));
    return base.concat(extra);
  };
  const byId = (s,m,id) => items(s,m).find(x=>x.id===id);
  const displayName = x => (state.titles && state.titles[x.id]) || x.term || x.title || '';
  const keyOf = (s,m) => `${s}:${m}`;
  const planOf = (s,m) => state.plans[keyOf(s,m)];
  const progressOf = id => state.progress[id];
  const isDue = p => p && p.due && p.due <= todayKey();
  const isFail = r => r==='陌生'||r==='模糊';
  const categoryRank = x => x.category==='重点'?0:1;
  const idNum = x => Number(x.id.split('-').pop()) || 0;

  function toast(msg){ const el=$('#toast'); el.textContent=msg; el.classList.add('show'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.classList.remove('show'),1900); }
  function showScreen(name){
    $$('.screen').forEach(s=>s.classList.toggle('active',s.id===`screen-${name}`));
    $$('.tab').forEach(t=>t.classList.toggle('active',t.dataset.goto===name));
    $('#backBtn').classList.toggle('hidden',name==='home');
    if(name!=='study') $('#summary').classList.add('hidden');
    if(name==='settings') renderSettings();
    window.scrollTo({top:0,behavior:'instant'});
  }
  function applyTheme(){ document.body.classList.toggle('dark',!!state.settings.dark); $('#themeBtn').textContent=state.settings.dark?'☀':'☾'; $('#themeState').textContent=state.settings.dark?'开':'关'; }

  function renderHome(){
    subject='857'; module='term';
    $('#brandText').textContent='344/857';
    ['857','344'].forEach(s=>{
      const card=document.querySelector(`.subject-card[data-subject="${s}"] .subject-meta`);
      if(card) card.textContent=`名解 ${items(s,'term').length} · 大题 ${items(s,'big').length}`;
    });
    showScreen('home');
  }

  function openSubject(s){
    subject=s; module='term';
    $('#brandText').textContent=s;
    $('#subjKicker').textContent=`${s} · 四川农业大学 086200`;
    $('#subjTitle').textContent=SUBJECT_NAMES[s];
    const t=items(s,'term'), b=items(s,'big');
    $('#termMeta').textContent=`${t.length} 个 · 每天 ${state.settings.dailyTerm} 个 · 7 个一组`;
    const q=quotas();
    $('#bigMeta').textContent=`简答 ${q.简答} · 论述 ${q.论述}${q.综合?` · 综合 ${q.综合}`:''} · 共 ${b.length} 题`;
    $('#backBtn').classList.remove('hidden');
    showScreen('subject');
  }

  function openModule(m){
    module=m;
    $('#brandText').textContent=`${subject} · ${m==='term'?'名解':'大题'}`;
    renderDash();
    showScreen('dash');
  }

  function planProgress(plan){
    if(!plan) return {done:0,total:0,newLeft:0,due:0};
    const done=plan.passed.length+plan.reviewIndex;
    return {done,total:plan.newIds.length+plan.reviewIds.length,newLeft:Math.max(0,plan.newIds.length-plan.passed.length),due:plan.reviewIds.length-plan.reviewIndex};
  }
  function dueTotal(s,m){
    return items(s,m).filter(x=>isDue(progressOf(x.id))).length;
  }
  function channelStats(plan){
    if(!plan) return {total:0,seen:0,mastered:0};
    const ids=plan.reviewOnly ? plan.reviewIds : plan.newIds;
    let seen=0, mastered=0;
    ids.forEach(id=>{
      const p=progressOf(id);
      if(p && p.last===todayKey()){
        seen++;
        if(p.status!=='learning') mastered++;
      }
    });
    return {total:ids.length,seen,mastered};
  }
  function renderDash(){
    const plan=planOf(subject,module);
    const pp=planProgress(plan);
    const due=dueTotal(subject,module);
    const learned=items(subject,module).filter(x=>progressOf(x.id)).length;
    const mastered=items(subject,module).filter(x=>progressOf(x.id)?.status==='mastered').length;
    $('#dashKicker').textContent=`${subject} · ${module==='term'?'名词解释':'大题'}`;
    $('#dashTitle').textContent=module==='term'?'今日名解':'今日大题';
    $('#dashDone').textContent=pp.done;
    $('#dashTotal').textContent=pp.total;
    $('#dashRing').style.setProperty('--p', `${pp.total?Math.round(pp.done/pp.total*100):0}%`);
    $('#dashDue').textContent=due;
    $('#dashNew').textContent=pp.newLeft;
    $('#dashPassed').textContent=plan?plan.passed.length:0;
    $('#dashTotalCount').textContent=items(subject,module).length;
    $('#dashMastered').textContent=mastered;
    $('#dashDueCard').textContent=due;
    $('#dashSummary').textContent=`已学 ${learned} / ${items(subject,module).length}`;
    const reviewTotal=plan?plan.reviewIds.length:0, reviewDone=plan?Math.min(plan.reviewIndex||0,reviewTotal):0;
    const newTotal=plan?plan.newIds.length:0, newDone=plan?Math.min(plan.newIndex||0,newTotal):0;
    const completed=!!plan && (plan.done || (pp.total>0 && pp.done>=pp.total));
    $('#reviewProgressText').textContent=`${reviewDone} / ${reviewTotal}`;
    $('#reviewProgressBar').style.width=`${reviewTotal?Math.round(reviewDone/reviewTotal*100):0}%`;
    $('#newProgressText').textContent=`${newDone} / ${newTotal}`;
    $('#newProgressBar').style.width=`${completed?100:(newTotal?Math.round(newDone/newTotal*100):0)}%`;
    if(completed){ $('#dashDone').textContent='✓'; $('#dashTotal').textContent='完成'; $('#dashRing').style.setProperty('--p','100%'); }
    $('#reviewBtn').textContent=plan?.reviewOnly?(completed?'复习已完成':'继续复习'):'复习';
    if(module==='term') $('#dashNote').textContent=`每天 ${state.settings.dailyTerm} 个新词；7 个一组；今日学习只学新词，复习走单独通道（本轮上限 ${REVIEW_CAP.term} 个）`;
    else {
      const q=quotas();
      $('#dashNote').textContent=`今日学习只学新题；复习走单独通道（本轮上限 ${REVIEW_CAP.big} 题）：简答 ${q.简答} · 论述 ${q.论述}${q.综合?` · 综合 ${q.综合}`:''}`;
    }
    if(plan?.summary) $('#startBtn').textContent='继续本组总结 →';
    else if(completed && !plan?.reviewOnly) $('#startBtn').textContent='今日学习已完成 →';
    else if(pp.total && pp.done<pp.total) $('#startBtn').textContent='继续今日学习 →';
    else $('#startBtn').textContent='开始今日学习 →';
  }

  function reviewQueue(s,m){
    return items(s,m).filter(x=>isDue(progressOf(x.id))).sort((a,b)=>{
      const ay=progressOf(a.id)?.due===yesterdayKey()?0:1;
      const by=progressOf(b.id)?.due===yesterdayKey()?0:1;
      return ay-by || idNum(a)-idNum(b);
    }).slice(0,REVIEW_CAP[m]);
  }
  function makeTermPlan(s){
    const pool=items(s,'term');
    const review=reviewQueue(s,'term');
    const fresh=pool.filter(x=>!progressOf(x.id)).sort((a,b)=>categoryRank(a)-categoryRank(b)||idNum(a)-idNum(b)).slice(0,Math.max(0,Number(state.settings.dailyTerm)||0));
    return {subject:s,module:'term',date:todayKey(),reviewIds:review.map(x=>x.id),reviewIndex:0,reviewGroupStart:0,newIds:fresh.map(x=>x.id),newIndex:0,groupStart:0,passed:[],retry:[],retryActive:false,sinceRetry:0,summary:null};
  }
  function makeBigPlan(s){
    const pool=items(s,'big');
    const review=reviewQueue(s,'big');
    const q=quotas();
    const fresh=pool.filter(x=>!progressOf(x.id));
    const picked=[];
    Object.entries(q).forEach(([type,n])=>{
      if(!n) return;
      const typePool=fresh.filter(x=>x.type===type && !picked.includes(x.id));
      const key=typePool.filter(x=>x.category==='重点').sort((a,b)=>idNum(a)-idNum(b));
      const know=typePool.filter(x=>x.category==='了解').sort((a,b)=>idNum(a)-idNum(b));
      picked.push(...key.slice(0,n).map(x=>x.id));
      if(picked.filter(id=>byId(s,'big',id)?.type===type).length<n){
        const need=n-picked.filter(id=>byId(s,'big',id)?.type===type).length;
        picked.push(...know.slice(0,need).map(x=>x.id));
      }
    });
    return {subject:s,module:'big',date:todayKey(),reviewIds:review.map(x=>x.id),reviewIndex:0,reviewGroupStart:0,newIds:picked,newIndex:0,passed:[],retry:[],retryActive:false,summary:null};
  }
  function ensurePlan(){
    const existing=planOf(subject,module);
    if(existing && existing.date===todayKey()) return existing;
    const p=module==='term'?makeTermPlan(subject):makeBigPlan(subject);
    state.plans[keyOf(subject,module)]=p; save(); return p;
  }

  function getCurrent(){
    const plan=planOf(subject,module);
    if(!plan || plan.summary) return null;
    while(plan.reviewIndex<plan.reviewIds.length && !byId(subject,module,plan.reviewIds[plan.reviewIndex])) plan.reviewIndex++;
    if(plan.reviewIndex<plan.reviewIds.length) return {item:byId(subject,module,plan.reviewIds[plan.reviewIndex]),kind:'review'};
    while(plan.retry.length && !byId(subject,module,plan.retry[0])) plan.retry.shift();
    while(plan.newIndex<plan.newIds.length && !byId(subject,module,plan.newIds[plan.newIndex])) plan.newIndex++;
    if(plan.reviewOnly){
      if(plan.retry.length) return {item:byId(subject,module,plan.retry[0]),kind:'retry'};
      return null;
    }
    if(module==='term'){
      const retryReady = plan.groupStart>0 || plan.newIds.length===0;
      if(plan.retry.length && retryReady && (plan.sinceRetry>=ROLLING_GAP || plan.newIndex>=plan.newIds.length)) return {item:byId(subject,module,plan.retry[0]),kind:'retry'};
      if(plan.newIndex<plan.newIds.length) return {item:byId(subject,module,plan.newIds[plan.newIndex]),kind:'new'};
      if(plan.retry.length) return {item:byId(subject,module,plan.retry[0]),kind:'retry'};
    } else {
      if(plan.newIndex<plan.newIds.length) return {item:byId(subject,module,plan.newIds[plan.newIndex]),kind:'new'};
      if(plan.retry.length) return {item:byId(subject,module,plan.retry[0]),kind:'retry'};
    }
    return null;
  }

  function answerHtml(item){
    const custom=state.custom[item.id];
    if(custom) return `<div class="prewrap">${escapeHtml(custom)}</div>`;
    if(module==='term') return `<div class="prewrap">${escapeHtml(item.answer)}</div>`;
    if(item.answer && (!item.full || !item.full.length)) return `<div class="prewrap">${escapeHtml(item.answer)}</div>`;
    return (item.full||[]).map(s=>`<div class="ans-point"><b>${escapeHtml(s.h)}：</b>${escapeHtml(s.t)}</div>`).join('') + (item.pit?`<div class="ans-pit">易漏：${escapeHtml(item.pit)}</div>`:'');
  }
  function plainAnswer(item){
    if(state.custom[item.id]) return state.custom[item.id];
    if(module==='term') return item.answer;
    if(item.answer && (!item.full || !item.full.length)) return item.answer;
    return (item.full||[]).map(s=>`${s.h}：${s.t}`).join('\n') + (item.pit?`\n易漏：${item.pit}`:'');
  }

  function openStartChoice(){
    const due=dueTotal(subject,module);
    if(!due){ startStudy('default'); return; }
    $('#choiceTitle').textContent=module==='term'?'先复习，还是先学新词？':'先复习，还是先学新题？';
    $('#choiceDue').textContent=`当前有 ${due} 个到期内容。先复习会从到期内容开始；直接学新内容会暂时跳过今天剩余的复习。`;
    $('#startChoice').classList.remove('hidden');
  }
  function closeStartChoice(){ $('#startChoice').classList.add('hidden'); }

  function startStudy(mode='new'){
    const plan=ensurePlan();
    plan.done=false;
    if(mode==='review'){
      plan.reviewOnly=true;
      plan.summary=null;
      plan.reviewGroupStart=0;
      if(plan.reviewIndex>=plan.reviewIds.length) plan.reviewIndex=0;
    } else {
      plan.reviewOnly=false;
      plan.summary=null;
      plan.reviewIndex=plan.reviewIds.length;
    }
    save();
    showScreen('study');
    $('#summary').classList.add('hidden');
    $('#studyEmpty').classList.add('hidden');
    $('#studyArea').classList.remove('hidden');
    if(plan.summary){ renderSummary(); return; }
    if(!getCurrent()){ finish(); return; }
    renderStudy();
  }

  function renderStudy(){
    const plan=planOf(subject,module);
    if(plan?.summary){ renderSummary(); return; }
    $('#summary').classList.add('hidden');
    $('#studyArea').classList.remove('hidden');
    $('#studyEmpty').classList.add('hidden');
    const cur=getCurrent();
    if(!cur){ finish(); return; }
    currentItem=cur.item; currentKind=cur.kind;
    const pp=planProgress(plan);
    $('#studyProgressText').textContent=`${pp.done} / ${pp.total}`;
    $('#studyProgressBar').style.width=`${pp.total?Math.round(pp.done/pp.total*100):0}%`;
    const cs=channelStats(plan);
    $('#recognizedText').textContent=`${cs.seen} / ${cs.total}`;
    $('#recognizedBar').style.width=`${cs.total?Math.round(cs.seen/cs.total*100):0}%`;
    $('#masteredText').textContent=`${cs.mastered} / ${cs.total}`;
    $('#masteredBar').style.width=`${cs.total?Math.round(cs.mastered/cs.total*100):0}%`;
    $('#studyMode').textContent=currentKind==='review'?'复习':currentKind==='retry'?'补练 · 必须通过':(module==='term'?'新词':'新题');
    $('#studyChapter').textContent=module==='term'?(currentItem.chapter||'名解'):`${currentItem.type} · ${currentItem.score}分`;
    $('#studyTerm').textContent=displayName(currentItem);
    const fp=progressOf(currentItem.id);
    const firstGood=fp&&(fp.firstRating==='记得'||fp.firstRating==='熟记');
    const firstBad=fp&&(fp.firstRating==='陌生'||fp.firstRating==='模糊');
    $('#studyTerm').classList.toggle('first-good',!!firstGood);
    $('#studyTerm').classList.toggle('first-bad',!!firstBad);
    $('#studyAnswer').innerHTML=answerHtml(currentItem);
    $('#answerBox').classList.add('hidden');
    $('#rating').classList.add('hidden');
    $('#revealBtn').classList.remove('hidden');
    $('#draft').classList.remove('hidden');
    $('#draft').value='';
    $('#starBtn').textContent=state.favorites.includes(currentItem.id)?'★':'☆';
  }

  function reveal(){ if(!getCurrent()) return; $('#answerBox').classList.remove('hidden'); $('#rating').classList.remove('hidden'); $('#revealBtn').classList.add('hidden'); $('#draft').classList.add('hidden'); }
  function hide(){ $('#answerBox').classList.add('hidden'); $('#rating').classList.add('hidden'); $('#revealBtn').classList.remove('hidden'); $('#draft').classList.remove('hidden'); }

  function rate(r){
    const plan=planOf(subject,module); const cur=getCurrent(); if(!plan||!cur) return;
    const item=cur.item, pass=!isFail(r);
    const isFirst=!progressOf(item.id);
    const p=progressOf(item.id)||{reps:0,lapses:0};
    p.reps++; p.lastRating=r; p.last=todayKey();
    if(isFirst){ p.firstRating=r; p.firstAt=todayKey(); }
    if(!pass){ p.interval=1; p.due=addDays(1); p.status='learning'; p.lapses=(p.lapses||0)+1; }
    else if(r==='记得'){ p.interval=2; p.due=addDays(2); p.status='review'; }
    else { p.interval=4; p.due=addDays(4); p.status='mastered'; }
    state.progress[item.id]=p;

    if(cur.kind==='review'){
      plan.reviewIndex++;
      if(!pass){ plan.retry.push(item.id); plan.sinceRetry=0; }
      const rs=plan.reviewGroupStart||0;
      if(plan.reviewIndex-rs>=GROUP || plan.reviewIndex===plan.reviewIds.length){
        const ids=plan.reviewIds.slice(rs,plan.reviewIndex);
        if(ids.length){ plan.summary={ids,kind:'review'}; plan.reviewGroupStart=plan.reviewIndex; }
      }
    } else if(cur.kind==='retry'){
      const at=plan.retry.indexOf(item.id);
      if(at>=0) plan.retry.splice(at,1);
      if(pass){ if(plan.newIds.includes(item.id)&&!plan.passed.includes(item.id)) plan.passed.push(item.id); }
      else { plan.retry.push(item.id); plan.sinceRetry=0; }
    } else {
      if(pass){ if(!plan.passed.includes(item.id)) plan.passed.push(item.id); }
      else plan.retry.push(item.id);
      plan.newIndex++;
      if(module==='term') plan.sinceRetry=(plan.sinceRetry||0)+1;
      if(module==='term' && (plan.newIndex-plan.groupStart>=GROUP || plan.newIndex===plan.newIds.length)){
        const ids=plan.newIds.slice(plan.groupStart,Math.min(plan.groupStart+GROUP,plan.newIds.length));
        plan.summary={ids,kind:'new'}; plan.groupStart=plan.newIndex;
      }
    }
    save();
    if(plan.summary) renderSummary(); else renderStudy();
  }

  function renderSummary(){
    const plan=planOf(subject,module); if(!plan?.summary){ renderStudy(); return; }
    showScreen('study'); $('#studyArea').classList.add('hidden'); $('#studyEmpty').classList.add('hidden');
    $('#summary').classList.remove('hidden');
    const kind=plan.summary.kind||'new';
    const ids=plan.summary.ids.filter(id=>byId(subject,module,id));
    $('#summaryKicker').textContent=kind==='review'?'本组复习小结':'本组小结';
    $('#summaryTitle').textContent=kind==='review'?`这 ${ids.length} 个，再巩固一遍`:`这 ${ids.length} 个，先过一遍`;
    $('#summaryTip').textContent=kind==='review'?'复习也要成组收口：点答案显示，再点遮住；长按答案可编辑。':'点答案显示，再点遮住；长按答案可编辑。红色内容会在后面滚动回插，不挡新内容。';
    $('#summaryList').innerHTML=ids.map(id=>{
      const t=byId(subject,module,id), p=progressOf(id), fail=p&&(p.firstRating==='陌生'||p.firstRating==='模糊');
      return `<div class="summary-item"><div class="summary-term ${fail?'term-fail':''}">${escapeHtml(displayName(t))}${fail?'<span class="fail-tag">需重练</span>':''}</div><button class="summary-answer covered" data-summary-id="${id}">${escapeHtml(plainAnswer(t))}</button></div>`;
    }).join('');
    $('#summaryCount').textContent=`${ids.length} 个`;
    if(kind==='review' && plan.reviewIndex<plan.reviewIds.length) $('#summaryContinue').textContent='继续复习';
    else if(plan.reviewOnly) $('#summaryContinue').textContent='完成复习';
    else if(plan.newIndex<plan.newIds.length) $('#summaryContinue').textContent=module==='term'?'继续学新词':'继续学新题';
    else $('#summaryContinue').textContent='继续补练';
  }

  function finish(){
    const plan=planOf(subject,module);
    if(plan){ plan.done=true; save(); }
    $('#summary').classList.add('hidden'); $('#studyArea').classList.add('hidden'); $('#studyEmpty').classList.remove('hidden');
    $('#studyProgressBar').style.width='100%';
    const pp=planProgress(plan);
    $('#studyProgressText').textContent=`${pp.done} / ${pp.total}`;
    const cs=channelStats(plan);
    $('#recognizedText').textContent=`${cs.seen} / ${cs.total}`;
    $('#recognizedBar').style.width=`${cs.total?Math.round(cs.seen/cs.total*100):100}%`;
    $('#masteredText').textContent=`${cs.mastered} / ${cs.total}`;
    $('#masteredBar').style.width=`${cs.total?Math.round(cs.mastered/cs.total*100):100}%`;
    $('#emptyText').textContent = plan?.reviewOnly ? '今天的复习完成了。' : (pp.newLeft||pp.due ? `还有 ${pp.newLeft} 个新内容、${pp.due} 个复习，回首页继续。` : '今天的内容完成了。');
  }

  function renderLibrary(){
    let list=items(subject,module);
    if(currentCat==='favorites') list=list.filter(x=>state.favorites.includes(x.id));
    else if(currentCat!=='all') list=list.filter(x=>x.category===currentCat);
    if(currentLearn==='today') list=list.filter(x=>progressOf(x.id)?.last===todayKey());
    else if(currentLearn==='past') list=list.filter(x=>progressOf(x.id) && progressOf(x.id).last!==todayKey());
    else if(currentLearn==='new') list=list.filter(x=>!progressOf(x.id));
    const q=($('#searchInput').value||'').trim().toLowerCase();
    const filtered=q?list.filter(x=>((displayName(x))+(x.answer||'')+(x.full?JSON.stringify(x.full):'')).toLowerCase().includes(q)):list;
    $('#libKicker').textContent=`${subject} · ${module==='term'?'名词解释':'大题'}`;
    $('#libTitle').textContent=module==='term'?'名词解释题库':'大题题库';
    $('#libraryCount').textContent=`${filtered.length} 条`;
    const markedCount=items(subject,module).filter(x=>state.favorites.includes(x.id)).length;
    const markChip=document.querySelector('#catChips [data-cat="favorites"]');
    if(markChip) markChip.textContent=`★ 收藏 ${markedCount}`;
    $('#libraryList').innerHTML=filtered.map(x=>{
      const p=progressOf(x.id), dot=p?.status==='mastered'?'mastered':p?'learning':'';
      const firstGood=p&&(p.firstRating==='记得'||p.firstRating==='熟记');
      const firstBad=p&&(p.firstRating==='陌生'||p.firstRating==='模糊');
      const learn=p?(p.last===todayKey()?'今天已学':'以往学过'):'未学习';
      return `<button class="term-item" data-lib-id="${x.id}"><span class="status-dot ${dot}"></span><span class="term-left"><span class="term-name ${firstGood?'first-good':firstBad?'first-bad':''}">${state.favorites.includes(x.id)?'<span class="mark-tag">★</span>':''}${escapeHtml(displayName(x))}${state.custom[x.id]?'<span class="custom-tag">已改</span>':''}</span><span class="term-sub">${escapeHtml(learn)} · ${escapeHtml(x.category)}${x.type?` · ${x.type} ${x.score}分`:''}</span></span><span style="color:var(--muted)">›</span></button>`;
    }).join('') || `<div class="empty-list">${currentCat==='favorites'?'当前科目/模块没有收藏题目。收藏按“科目 + 名解/大题”分开显示。':'没有匹配内容。'}</div>`;
  }

  function openModal(id){
    const item=byId(subject,module,id); if(!item) return;
    $('#modalChapter').textContent=item.category;
    $('#modalTerm').textContent=displayName(item);
    $('#modalAnswer').innerHTML=answerHtml(item);
    $('#modalAnswer').classList.remove('hidden');
    $('#modalEditor').classList.add('hidden');
    $('#modalTitleEditor').classList.add('hidden');
    modalId=id;
    $('#modalStar').textContent=state.favorites.includes(id)?'★ 已收藏':'★ 收藏';
    $('#modal').classList.remove('hidden'); document.body.style.overflow='hidden';
  }
  function closeModal(){ $('#modal').classList.add('hidden'); document.body.style.overflow=''; modalId=null; }

  function editModalTitle(){
    const item=modalId?byId(subject,module,modalId):null;
    if(!item) return;
    $('#modalTitleInput').value=displayName(item);
    $('#modalTitleEditor').classList.remove('hidden');
    $('#modalAnswer').classList.add('hidden');
    $('#modalEditor').classList.add('hidden');
    $('#modalTitleInput').focus();
  }

  function saveModalTitle(){
    const item=modalId?byId(subject,module,modalId):null;
    if(!item) return;
    const text=($('#modalTitleInput').value||'').trim();
    if(!text) return toast('题目不能为空');
    state.titles[item.id]=text; save();
    $('#modalTerm').textContent=text;
    $('#modalTitleEditor').classList.add('hidden');
    $('#modalAnswer').classList.remove('hidden');
    if(currentItem && currentItem.id===item.id) $('#studyTerm').textContent=text;
    renderLibrary();
    toast('题目已保存');
  }

  function removeItemFromPlans(id){
    Object.values(state.plans).forEach(p=>{
      if(!p) return;
      const oldReview=p.reviewIds||[];
      p.reviewIds=oldReview.filter(x=>x!==id);
      p.reviewIndex=Math.min(p.reviewIndex||0,oldReview.slice(0,p.reviewIndex||0).filter(x=>x!==id).length);
      const oldNew=p.newIds||[];
      p.newIds=oldNew.filter(x=>x!==id);
      p.newIndex=Math.min(p.newIndex||0,oldNew.slice(0,p.newIndex||0).filter(x=>x!==id).length);
      p.retry=(p.retry||[]).filter(x=>x!==id);
      p.passed=(p.passed||[]).filter(x=>x!==id);
      if(p.summary) p.summary.ids=(p.summary.ids||[]).filter(x=>x!==id);
    });
  }

  function deleteModalItem(){
    const item=modalId?byId(subject,module,modalId):null;
    if(!item) return;
    if(!confirm(`删除这道题？\n\n${displayName(item)}`)) return;
    if(!state.deleted.includes(item.id)) state.deleted.push(item.id);
    delete state.custom[item.id]; delete state.titles[item.id]; delete state.progress[item.id];
    state.favorites=state.favorites.filter(x=>x!==item.id);
    state.marked=state.marked.filter(x=>x!==item.id);
    Object.values(state.extra||{}).forEach(arr=>{ const i=arr.findIndex(x=>x.id===item.id); if(i>=0) arr.splice(i,1); });
    removeItemFromPlans(item.id);
    save(); closeModal(); renderLibrary();
    toast('题目已删除');
  }

  function openAddQuestion(){
    $('#addKicker').textContent=`${subject} · ${module==='term'?'名词解释':'大题'}`;
    $('#addTitleLabel').textContent=module==='term'?'添加名词解释':'添加大题';
    $('#addTitleInput').value='';
    $('#addAnswerInput').value='';
    $('#addCategory').value='重点';
    $('#addTypeWrap').style.display=module==='term'?'none':'';
    $('#addScoreWrap').style.display=module==='term'?'none':'';
    $('#addType').value='简答'; $('#addScore').value='10';
    $('#addModal').classList.remove('hidden'); document.body.style.overflow='hidden';
    setTimeout(()=>$('#addTitleInput').focus(),80);
  }
  function closeAddQuestion(){ $('#addModal').classList.add('hidden'); document.body.style.overflow=''; }

  function saveAddQuestion(){
    const title=($('#addTitleInput').value||'').trim();
    const answer=($('#addAnswerInput').value||'').trim();
    if(!title) return toast('题干不能为空');
    if(!answer) return toast('答案不能为空');
    const id=`add-${Date.now()}-${Math.random().toString(36).slice(2,6)}`;
    const base={id,category:$('#addCategory').value,chapter:'我的添加'};
    const item=module==='term'
      ? {...base,term:title,answer}
      : {...base,title,answer,type:$('#addType').value,score:Math.max(0,parseInt($('#addScore').value||'0',10)||0),source:'我的添加',full:[]};
    const key=`${subject}:${module}`;
    (state.extra[key]=state.extra[key]||[]).push(item);
    save(); closeAddQuestion(); currentCat='all';
    $$('#catChips .chip').forEach(x=>x.classList.toggle('active',x.dataset.cat==='all'));
    renderLibrary(); toast('已添加到题库');
  }

  function editModalAnswer(){
    const item=modalId?byId(subject,module,modalId):null;
    if(!item) return;
    $('#modalEditInput').value=state.custom[item.id]||plainAnswer(item);
    $('#modalAnswer').classList.add('hidden');
    $('#modalTitleEditor').classList.add('hidden');
    $('#modalEditor').classList.remove('hidden');
    $('#modalEditInput').focus();
  }

  function saveModalAnswer(){
    const item=modalId?byId(subject,module,modalId):null;
    if(!item) return;
    const text=($('#modalEditInput').value||'').trim();
    if(!text) return toast('答案不能为空');
    state.custom[item.id]=text;
    save();
    $('#modalAnswer').innerHTML=answerHtml(item);
    $('#modalAnswer').classList.remove('hidden');
    $('#modalEditor').classList.add('hidden');
    renderLibrary();
    toast('答案已保存');
  }

  function restoreModalAnswer(){
    const item=modalId?byId(subject,module,modalId):null;
    if(!item) return;
    delete state.custom[item.id];
    save();
    $('#modalEditInput').value=plainAnswer(item);
    $('#modalAnswer').innerHTML=answerHtml(item);
    $('#modalAnswer').classList.remove('hidden');
    $('#modalEditor').classList.add('hidden');
    renderLibrary();
    toast('已恢复原答案');
  }

  function beginEdit(el,id){ editId=id; el.contentEditable='true'; el.classList.add('editing'); el.focus(); toast('直接修改，点空白处保存'); }
  function endEdit(el){ if(el.contentEditable!=='true') return; const text=el.textContent.trim(); if(editId&&text){ state.custom[editId]=text; save(); toast('答案已更新'); } el.contentEditable='false'; el.classList.remove('editing'); editId=null; }
  function bindGestures(){
    const box=$('#answerBox'), ans=$('#studyAnswer');
    ans.addEventListener('pointerdown',()=>{ answerLongFired=false; clearTimeout(answerLongTimer); answerLongTimer=setTimeout(()=>{ if(currentItem){ answerLongFired=true; beginEdit(ans,currentItem.id); } },650); });
    ['pointerup','pointerleave','pointercancel'].forEach(e=>ans.addEventListener(e,()=>clearTimeout(answerLongTimer)));
    ans.addEventListener('blur',()=>endEdit(ans));
    box.addEventListener('click',e=>{ if(answerLongFired){answerLongFired=false;return;} if(e.target.closest('#studyAnswer')&&ans.contentEditable==='true')return; if(!box.classList.contains('hidden')) hide(); });
    const list=$('#summaryList');
    list.addEventListener('click',e=>{ if(answerLongFired){answerLongFired=false;return;} const a=e.target.closest('.summary-answer'); if(a&&a.contentEditable!=='true') a.classList.toggle('covered'); });
    list.addEventListener('pointerdown',e=>{ const a=e.target.closest('.summary-answer'); if(!a)return; answerLongFired=false; clearTimeout(answerLongTimer); answerLongTimer=setTimeout(()=>{ answerLongFired=true; beginEdit(a,a.dataset.summaryId); },650); });
    ['pointerup','pointerleave','pointercancel'].forEach(e=>list.addEventListener(e,()=>clearTimeout(answerLongTimer)));
    list.addEventListener('focusout',e=>{ const a=e.target.closest('.summary-answer'); if(a) endEdit(a); });
  }

  function renderSettings(){
    const map={setDailyTerm:'dailyTerm',setDailyBrief:'dailyBrief',setDailyEssay:'dailyEssay',setDailyComp:'dailyComp'};
    Object.entries(map).forEach(([id,key])=>{ const el=$('#'+id); if(el) el.value=state.settings[key]; });
  }

  function downloadJSON(name,obj){
    const blob=new Blob([JSON.stringify(obj,null,2)],{type:'application/json;charset=utf-8'});
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob); a.download=name; document.body.appendChild(a); a.click();
    setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1000);
  }

  function exportBank(subject){
    const src=DATA[subject];
    const out={
      subject,
      exportedAt:new Date().toISOString(),
      terms:items(subject,'term').map(x=>({...x,term:displayName(x),answer:state.custom[x.id]||x.answer,isEdited:!!state.custom[x.id]})),
      bigs:items(subject,'big').map(x=>({...x,title:displayName(x),custom:state.custom[x.id]||'',isEdited:!!state.custom[x.id]}))
    };
    downloadJSON(`${subject}_题库_含修改_${todayKey()}.json`,out);
    toast(`已导出 ${subject} 题库`);
  }

  function exportLocal(){
    downloadJSON(`本地数据_${todayKey()}.json`,{app:'344857',exportedAt:new Date().toISOString(),state});
    toast('已导出本地数据');
  }

  function importLocalFile(file){
    if(!file) return;
    const reader=new FileReader();
    reader.onload=()=>{
      try{
        const obj=JSON.parse(String(reader.result||''));
        const st=obj.state||obj;
        if(!st||typeof st!=='object'||!st.progress) throw new Error('bad');
        state={...defaultState(),...st,progress:st.progress||{},plans:st.plans||{},custom:st.custom||{},titles:st.titles||{},deleted:st.deleted||[],extra:st.extra||{},marked:[],favorites:Array.from(new Set([...(st.favorites||[]),...(st.marked||[])])),settings:{...defaultState().settings,...(st.settings||{})}};
        save(); toast('导入成功，正在刷新');
        setTimeout(()=>location.reload(),500);
      }catch(e){ toast('导入失败：文件格式不对'); }
    };
    reader.readAsText(file);
  }

  function exportEdits(){
    downloadJSON(`我的题库修改_${todayKey()}.json`,{exportedAt:new Date().toISOString(),custom:state.custom});
    toast('已导出修改');
  }

  function bind(){
    $$('[data-subject]').forEach(b=>b.addEventListener('click',()=>openSubject(b.dataset.subject)));
    $$('[data-module]').forEach(b=>b.addEventListener('click',()=>openModule(b.dataset.module)));
    $('#backBtn').addEventListener('click',()=>{ if($('#screen-study').classList.contains('active')){ showScreen('dash'); renderDash(); } else if($('#screen-dash').classList.contains('active')){ openSubject(subject); } else showScreen('home'); });
    $('#startBtn').addEventListener('click',()=>startStudy('new'));
    $('#reviewBtn').addEventListener('click',()=>{ if(dueTotal(subject,module)) startStudy('review'); else toast('当前没有到期复习'); });
    $('#choiceReview').addEventListener('click',()=>startStudy('review'));
    $('#choiceNew').addEventListener('click',()=>startStudy('new'));
    $('#choiceCancel').addEventListener('click',closeStartChoice);
    $('#startChoice').addEventListener('click',e=>{ if(e.target.closest('[data-close="startChoice"]')) closeStartChoice(); });
    $('#emptyHomeBtn').addEventListener('click',()=>{ showScreen('home'); });
    $('#dashLibBtn').addEventListener('click',()=>{ renderLibrary(); showScreen('library'); });
    $('#revealBtn').addEventListener('click',reveal);
    $$('.rate').forEach(b=>b.addEventListener('click',()=>rate(b.dataset.rate)));
    $('#summaryContinue').addEventListener('click',()=>{ const p=planOf(subject,module); if(p){ p.summary=null; p.sinceRetry=0; save(); } $('#summary').classList.add('hidden'); renderStudy(); });
    $('#starBtn').addEventListener('click',()=>{ if(!currentItem)return; const i=state.favorites.indexOf(currentItem.id); if(i>=0)state.favorites.splice(i,1); else state.favorites.push(currentItem.id); save(); renderStudy(); });
    $('#themeBtn').addEventListener('click',()=>{ state.settings.dark=!state.settings.dark; save(); applyTheme(); });
    $('#themeRow').addEventListener('click',()=>{ state.settings.dark=!state.settings.dark; save(); applyTheme(); });
    $('#export857').addEventListener('click',()=>exportBank('857'));
    $('#export344').addEventListener('click',()=>exportBank('344'));
    $('#exportEdits').addEventListener('click',exportEdits);
    $('#exportLocal').addEventListener('click',exportLocal);
    $('#importLocal').addEventListener('click',()=>$('#importFile').click());
    $('#importFile').addEventListener('change',e=>{ importLocalFile(e.target.files[0]); e.target.value=''; });
    const dailyMap={setDailyTerm:'dailyTerm',setDailyBrief:'dailyBrief',setDailyEssay:'dailyEssay',setDailyComp:'dailyComp'};
    Object.entries(dailyMap).forEach(([id,key])=>{
      $('#'+id).addEventListener('change',(e)=>{
        const v=Math.max(0,Math.min(80,parseInt(e.target.value||'0',10)||0));
        state.settings[key]=v; save(); renderSettings();
        toast('已保存，从下一次新计划生效');
      });
    });
    $$('.tab').forEach(t=>t.addEventListener('click',()=>{
      const n=t.dataset.goto;
      if(n==='home') renderHome();
      else if(n==='library'){ if(!subject) subject='857'; renderLibrary(); showScreen('library'); }
      else { applyTheme(); showScreen('settings'); }
    }));
    $('#searchInput').addEventListener('input',renderLibrary);
    $('#catChips').addEventListener('click',e=>{ const c=e.target.closest('.chip'); if(!c)return; currentCat=c.dataset.cat; $$('.chip',$('#catChips')).forEach(x=>x.classList.toggle('active',x===c)); renderLibrary(); });
    $('#learnChips').addEventListener('click',e=>{ const c=e.target.closest('.chip'); if(!c)return; currentLearn=c.dataset.learn; $$('.chip',$('#learnChips')).forEach(x=>x.classList.toggle('active',x===c)); renderLibrary(); });
    $('#libraryList').addEventListener('click',e=>{ const b=e.target.closest('[data-lib-id]'); if(b) openModal(b.dataset.libId); });
    $('#modal').addEventListener('click',e=>{ if(e.target.closest('[data-close="modal"]')) closeModal(); });
    $('#modalStar').addEventListener('click',()=>{ if(!modalId)return; const i=state.favorites.indexOf(modalId); if(i>=0)state.favorites.splice(i,1); else state.favorites.push(modalId); save(); $('#modalStar').textContent=state.favorites.includes(modalId)?'★ 已收藏':'★ 收藏'; renderLibrary(); });
    $('#addQuestionBtn').addEventListener('click',openAddQuestion);
    $('#addSaveBtn').addEventListener('click',saveAddQuestion);
    $('#addModal').addEventListener('click',e=>{ if(e.target.closest('[data-close="addModal"]')) closeAddQuestion(); });
    $('#modalEditBtn').addEventListener('click',editModalAnswer);
    $('#modalEditTitleBtn').addEventListener('click',editModalTitle);
    $('#modalTitleSave').addEventListener('click',saveModalTitle);
    $('#modalTitleCancel').addEventListener('click',()=>{ $('#modalTitleEditor').classList.add('hidden'); $('#modalAnswer').classList.remove('hidden'); });
    $('#modalDeleteBtn').addEventListener('click',deleteModalItem);
    $('#modalSaveBtn').addEventListener('click',saveModalAnswer);
    $('#modalRestoreBtn').addEventListener('click',restoreModalAnswer);
    bindGestures();
  }

  applyTheme(); renderHome(); bind();
})();
