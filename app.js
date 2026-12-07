(function() {
  const BAHARS = window.ARUDH_BAHARS || [];

  const STORAGE_KEY = 'arudh_exam_studio_v1';
  const defaultProgress = { mindmaps: {}, examples: {}, bestQuiz: {}, theme: 'light' };

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return JSON.parse(JSON.stringify(defaultProgress));
      const parsed = JSON.parse(raw);
      return {
        mindmaps: parsed.mindmaps || {},
        examples: parsed.examples || {},
        bestQuiz: parsed.bestQuiz || {},
        theme: parsed.theme === 'dark' ? 'dark' : 'light'
      };
    } catch (e) {
      return JSON.parse(JSON.stringify(defaultProgress));
    }
  }

  function saveProgress() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.progress)); } catch (e) {}
  }

  const state = {
    activeTab: 'mindmap',
    activeBahrNum: 1,
    focusedBranch: null,
    examplesSearch: '',
    examplesFilter: 'all',
    hideScansionGlobal: false,
    revealedIds: {},
    progress: loadProgress(),
    quiz: {
      active: false, finished: false, scope: 'all', count: 10,
      useTimer: false, secondsLeft: 0, timerId: null,
      questions: [], currentIndex: 0, selectedOption: null, answers: []
    }
  };

  function esc(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function stripHarakat(text) {
    return String(text || '').replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();
  }

  function toArabicDigits(num) {
    return String(num).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  }

  function getBadgeClass(status) {
    const s = status || '';
    if (/(خرم|أثلم|مثلوم|أثرم|أعضب|أقصم|أعقص|أجم|مشعث)/.test(s)) return 'badge-kharm';
    if (/(محذوف|مقطوع|مقطوف|مذال|مرفّل|أحذ|مقصور|أصلم|مكشوف|موقوف|أبتر|مشطور)/.test(s)) return 'badge-illah';
    if (/(مقبوض|مكفوف|مخبون|مطوي|مخبول|معصوب|معقول|منقوص|مضمر|موقوص|مجزول|مشكول)/.test(s)) return 'badge-zihaf';
    return 'badge-salim';
  }

  function getCurrentBahr() {
    return BAHARS.find(b => b.num === state.activeBahrNum) || BAHARS[0];
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  function computeBahrProgress(bahr) {
    const mmDone = state.progress.mindmaps[bahr.num] ? 1 : 0;
    const totalEx = bahr.examples.length;
    const doneEx = bahr.examples.filter(e => state.progress.examples[e.id]).length;
    const totalUnits = 1 + totalEx;
    const doneUnits = mmDone + doneEx;
    const pct = totalUnits > 0 ? Math.round((doneUnits / totalUnits) * 100) : 0;
    return { mmDone: !!mmDone, doneEx, totalEx, pct };
  }

  function computeOverallProgress() {
    let totalUnits = 0, doneUnits = 0, masteredBahars = 0, totalReviewedEx = 0, totalExAll = 0;
    BAHARS.forEach(b => {
      const bp = computeBahrProgress(b);
      totalUnits += (1 + bp.totalEx);
      doneUnits += ((bp.mmDone ? 1 : 0) + bp.doneEx);
      totalReviewedEx += bp.doneEx;
      totalExAll += bp.totalEx;
      if (bp.pct === 100) masteredBahars++;
    });
    const pct = totalUnits > 0 ? Math.round((doneUnits / totalUnits) * 100) : 0;
    return { pct, masteredBahars, totalReviewedEx, totalExAll };
  }

  function applyTheme() {
    const isDark = state.progress.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const icon = document.getElementById('theme-icon');
    const label = document.getElementById('theme-label');
    if (icon) icon.textContent = isDark ? '☀️' : '🌙';
    if (label) label.textContent = isDark ? 'الوَضْعُ النَّهَارِيُّ' : 'الوَضْعُ اللَّيْلِيُّ';
  }

  function updateHeaderProgress() {
    const ov = computeOverallProgress();
    const el = document.getElementById('header-progress-pct');
    if (el) el.textContent = toArabicDigits(ov.pct) + '٪';
  }

  function renderNavState() {
    document.querySelectorAll('.tab-btn').forEach(btn => {
      const isActive = btn.dataset.tab === state.activeTab;
      btn.className = 'tab-btn font-ui text-xs sm:text-sm font-bold px-4 py-2 rounded-xl transition flex items-center gap-1.5 ' + (
        isActive ? 'bg-amber-400 text-slate-950 shadow-md' : 'bg-white/10 text-white hover:bg-white/20'
      );
    });
    const showBahrBar = (state.activeTab === 'mindmap' || state.activeTab === 'examples');
    const bar = document.getElementById('bahr-selector-bar');
    if (bar) bar.classList.toggle('hidden', !showBahrBar);
    ['mindmap', 'examples', 'quiz', 'progress'].forEach(t => {
      const sec = document.getElementById('view-' + t);
      if (sec) sec.classList.toggle('hidden', state.activeTab !== t);
    });
  }

  function renderBahrPills() {
    const container = document.getElementById('bahr-pills');
    if (!container) return;
    container.innerHTML = BAHARS.map(b => {
      const active = b.num === state.activeBahrNum;
      const bp = computeBahrProgress(b);
      const checkMark = bp.pct === 100 ? ' ✓' : '';
      return `
        <button type="button" data-bahr="${b.num}"
          class="bahr-pill font-ui text-xs sm:text-sm font-bold whitespace-nowrap px-3.5 py-1.5 rounded-full border transition flex items-center gap-1.5 ${active ? 'text-white shadow-sm' : 'surface-subtle hover:opacity-85'}"
          style="${active ? `background:${b.accent}; border-color:${b.accent};` : `color:var(--text-main);`}">
          <span class="w-5 h-5 rounded-full text-xs inline-flex items-center justify-center font-extrabold"
            style="${active ? 'background:rgba(255,255,255,0.22); color:#fff;' : `background:${b.accent}; color:#fff;`}">${toArabicDigits(b.num)}</span>
          <span>${esc(b.name.replace('البَحْرُ ', ''))}${checkMark}</span>
        </button>
      `;
    }).join('');
    container.querySelectorAll('.bahr-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        state.activeBahrNum = Number(btn.dataset.bahr);
        state.focusedBranch = null;
        renderBahrPills();
        if (state.activeTab === 'mindmap') renderMindMap();
        if (state.activeTab === 'examples') renderExamples();
      });
    });
  }

  function renderMindMap() {
    const container = document.getElementById('view-mindmap');
    const b = getCurrentBahr();
    if (!b) return;
    const bp = computeBahrProgress(b);
    const branches = [
      { key: 'definition', num: '١', title: 'التَّعْرِيفُ وَسَبَبُ التَّسْمِيَةِ', color: '#0F766E', items: b.definition, gridPos: 'lg:col-start-1 lg:row-start-1' },
      { key: 'arudh_dharb', num: '٢', title: 'الأَعَارِيضُ وَالأَضْرُبُ', color: '#3730A3', items: b.arudh_dharb, gridPos: 'lg:col-start-3 lg:row-start-1' },
      { key: 'zihafat', num: '٣', title: 'الزِّحَافَاتُ الجَائِزَةُ', color: '#B45309', items: b.zihafat, gridPos: 'lg:col-start-1 lg:row-start-2' },
      { key: 'ilal_exchange', num: '٤', title: 'العِلَلُ وَمَا يَجْرِي مَجْرَى الآخَرِ', color: '#9F1239', items: b.ilal_exchange, gridPos: 'lg:col-start-3 lg:row-start-2' }
    ];
    const renderBranchCard = (br) => {
      const isFocused = state.focusedBranch === br.key;
      const isDimmed = state.focusedBranch && !isFocused;
      return `
        <div data-branch="${br.key}" class="mm-branch-card overflow-hidden ${br.gridPos} ${isFocused ? 'is-focused' : ''} ${isDimmed ? 'is-dimmed' : ''}"
             style="${isFocused ? `border-color:${br.color};` : ''}">
          <div class="font-ui text-sm font-extrabold text-white px-4 py-2.5 flex items-center justify-between" style="background:${br.color};">
            <span>${br.num}. ${br.title}</span>
            <span class="text-xs bg-white/20 px-2 py-0.5 rounded-full">${isFocused ? 'إِلْغَاءُ التَّرْكِيزِ' : 'تَرْكِيزٌ'}</span>
          </div>
          <ul class="p-4 space-y-2 text-base leading-relaxed">
            ${br.items.map(it => `<li class="flex items-start gap-2"><span class="mt-2 w-1.5 h-1.5 rounded-full shrink-0" style="background:${br.color};"></span><span>${esc(it.replace(/^[•–-]\s*/, ''))}</span></li>`).join('')}
          </ul>
        </div>
      `;
    };
    container.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 class="font-ui text-lg sm:text-xl font-extrabold flex items-center gap-2" style="color:${b.accent};">
            <span>الخَرِيطَةُ الذِّهْنِيَّةُ — ${esc(b.name)}</span>
          </h2>
          <p class="font-ui text-xs sm:text-sm mt-0.5" style="color:var(--text-muted);">
            اضْغَطْ عَلَى أَيِّ فَرْعٍ لِلتَّرْكِيزِ عَلَيْهِ أَثْنَاءَ الحِفْظِ، أَوِ انْتَقِلْ مُبَاشَرَةً إِلَى شَوَاهِدِ البَحْرِ.
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2 font-ui text-xs sm:text-sm font-bold">
          <button id="toggle-mm-mastery" type="button" class="px-3.5 py-2 rounded-xl border transition flex items-center gap-1.5 ${bp.mmDone ? 'bg-emerald-700 text-white border-emerald-700' : 'surface hover:opacity-85'}">
            <span>${bp.mmDone ? '✅' : '⬜'}</span>
            <span>${bp.mmDone ? 'أَتْقَنْتُ الخَرِيطَةَ' : 'تَحْدِيدُ الخَرِيطَةِ كَمُتْقَنَةٍ'}</span>
          </button>
          <button id="jump-to-examples" type="button" class="px-3.5 py-2 rounded-xl text-white transition hover:opacity-90" style="background:${b.accent};">
            شَوَاهِدُ البَحْرِ (${toArabicDigits(b.examples.length)}) ←
          </button>
        </div>
      </div>
      <div class="surface rounded-2xl p-4 sm:p-6 shadow-sm relative">
        <div class="mm-desktop-grid">
          <svg class="mm-svg-layer absolute inset-0 w-full h-full pointer-events-none z-0" viewBox="0 0 1000 500" preserveAspectRatio="none">
            <path d="M 500 250 C 590 250, 610 125, 675 125" fill="none" stroke="#0F766E" stroke-width="3.5" stroke-linecap="round" opacity="0.65"/>
            <path d="M 500 250 C 410 250, 390 125, 325 125" fill="none" stroke="#3730A3" stroke-width="3.5" stroke-linecap="round" opacity="0.65"/>
            <path d="M 500 250 C 590 250, 610 375, 675 375" fill="none" stroke="#B45309" stroke-width="3.5" stroke-linecap="round" opacity="0.65"/>
            <path d="M 500 250 C 410 250, 390 375, 325 375" fill="none" stroke="#9F1239" stroke-width="3.5" stroke-linecap="round" opacity="0.65"/>
          </svg>
          <div class="lg:col-start-2 lg:row-start-1 lg:row-span-2 z-10 order-first lg:order-none">
            <div class="surface rounded-2xl p-4 text-center shadow-lg" style="border: 3px solid ${b.accent};">
              <div class="font-ui text-xs font-extrabold text-white inline-block px-3 py-0.5 rounded-full mb-2" style="background:${b.accent};">البَحْرُ ${toArabicDigits(b.num)} مِنْ ٨</div>
              <div class="font-ui text-xl font-extrabold mb-2" style="color:${b.accent};">${esc(b.name)}</div>
              <div class="surface-subtle rounded-xl px-3 py-2 text-base font-bold mb-2 leading-relaxed">${esc(b.wazn)}</div>
              <div class="font-ui text-xs font-bold" style="color:var(--text-muted);">${esc(b.parts)}</div>
            </div>
          </div>
          ${branches.map(renderBranchCard).join('')}
        </div>
      </div>
      <div class="mt-4 surface rounded-2xl p-4 shadow-sm" style="border-right: 5px solid ${b.accent};">
        <div class="font-ui text-sm font-extrabold mb-2 flex items-center gap-2" style="color:${b.accent};"><span>💡</span><span>فَوَائِدُ وَتَنْبِيهَاتٌ مُهِمَّةٌ لِلامْتِحَانِ (${esc(b.name)})</span></div>
        <ul class="space-y-1.5 text-base pr-4 list-disc">${b.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>
      </div>
    `;
    container.querySelectorAll('.mm-branch-card').forEach(card => {
      card.addEventListener('click', () => {
        const key = card.dataset.branch;
        state.focusedBranch = (state.focusedBranch === key) ? null : key;
        renderMindMap();
      });
    });
    const masterBtn = document.getElementById('toggle-mm-mastery');
    if (masterBtn) {
      masterBtn.addEventListener('click', () => {
        state.progress.mindmaps[b.num] = !state.progress.mindmaps[b.num];
        saveProgress(); updateHeaderProgress(); renderBahrPills(); renderMindMap();
        showToast(state.progress.mindmaps[b.num] ? 'أَحْسَنْتَ! تَمَّ تَسْجِيلُ إِتْقَانِ الخَرِيطَةِ' : 'تَمَّ إِلْغَاءُ تَحْدِيدِ الخَرِيطَةِ');
      });
    }
    const jumpBtn = document.getElementById('jump-to-examples');
    if (jumpBtn) {
      jumpBtn.addEventListener('click', () => {
        state.activeTab = 'examples'; renderNavState(); renderExamples();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }
  }

  function renderExamples() {
    const container = document.getElementById('view-examples');
    const b = getCurrentBahr();
    if (!b) return;
    const q = stripHarakat(state.examplesSearch);
    const filtered = b.examples.filter(ex => {
      if (state.examplesFilter !== 'all' && !(ex.tags || []).includes(state.examplesFilter)) return false;
      if (q) {
        const haystack = stripHarakat(ex.title + ' ' + ex.sadr + ' ' + ex.ajuz + ' ' + ex.explain + ' ' + (ex.poet || ''));
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
    const filters = [
      { id: 'all', label: 'الكُلُّ' }, { id: 'salim', label: 'سَالِمٌ' },
      { id: 'zihaf', label: 'زِحَافٌ' }, { id: 'illah', label: 'عِلَّةٌ' }, { id: 'kharm', label: 'خَرْمٌ / تَشْعِيثٌ' }
    ];
    const renderHalf = (label, arr) => `
      <div class="surface-subtle rounded-xl p-2.5 flex flex-col sm:flex-row items-stretch gap-2">
        <div class="font-ui text-xs font-extrabold px-2.5 py-1 rounded-lg flex items-center justify-center shrink-0" style="background:var(--bg-surface); color:var(--text-muted);">${label}</div>
        <div class="grid grid-cols-2 sm:grid-cols-${Math.min(arr.length, 4)} gap-2 flex-1">
          ${arr.map(([aruz, tafil, st]) => `
            <div class="surface rounded-lg p-2 text-center flex flex-col justify-between">
              <div class="text-sm" style="color:var(--text-muted);">${esc(aruz)}</div>
              <div class="text-base font-bold my-0.5">${esc(tafil)}</div>
              <div class="font-ui text-[11px] font-bold rounded-md px-1.5 py-0.5 ${getBadgeClass(st)}">${esc(st)}</div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    const cardsHtml = filtered.length === 0
      ? `<div class="surface rounded-2xl p-8 text-center font-ui text-sm" style="color:var(--text-muted);">لَا تُوجَدُ شَوَاهِدُ مُطَابِقَةٌ لِلْبَحْثِ أَوِ الفِلْتَرِ المُخْتَارِ.</div>`
      : filtered.map((ex, i) => {
          const isReviewed = !!state.progress.examples[ex.id];
          const isHidden = state.hideScansionGlobal && !state.revealedIds[ex.id];
          return `
            <article class="surface rounded-2xl p-4 shadow-sm transition" style="border-right: 4px solid ${b.accent};">
              <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div class="flex items-center gap-2">
                  <span class="font-ui text-xs font-extrabold text-white w-6 h-6 rounded-lg inline-flex items-center justify-center" style="background:${b.accent};">${toArabicDigits(i + 1)}</span>
                  <h3 class="font-ui text-sm sm:text-base font-extrabold">${esc(ex.title)}</h3>
                </div>
                <div class="flex items-center gap-2">
                  ${ex.poet ? `<span class="font-ui text-xs surface-subtle px-2.5 py-1 rounded-full" style="color:var(--text-muted);">${esc(ex.poet)}</span>` : ''}
                  <button type="button" data-review-id="${ex.id}" class="review-ex-btn font-ui text-xs font-bold px-2.5 py-1 rounded-lg border transition ${isReviewed ? 'bg-emerald-700 text-white border-emerald-700' : 'surface-subtle hover:opacity-80'}">${isReviewed ? '✅ تَمَّتْ مُرَاجَعَتُهُ' : '⬜ حِفْظٌ'}</button>
                </div>
              </div>
              <div class="surface-subtle rounded-xl px-4 py-3 text-center text-lg sm:text-xl font-bold leading-loose mb-3">
                <span>${esc(ex.sadr)}</span><span class="mx-3 text-amber-600">❖</span><span>${esc(ex.ajuz)}</span>
              </div>
              ${state.hideScansionGlobal ? `<div class="mb-2 flex justify-end"><button type="button" data-reveal-id="${ex.id}" class="reveal-ex-btn font-ui text-xs font-bold px-3 py-1 rounded-lg text-white" style="background:${b.accent};">${isHidden ? '👁️ إِظْهَارُ التَّقْطِيعِ وَالتَّحْلِيلِ' : '🙈 إِخْفَاءُ التَّقْطِيعِ'}</button></div>` : ''}
              <div class="${isHidden ? 'blurred-answer' : 'revealed-answer'}">
                <div class="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-2.5">
                  ${renderHalf('الصَّدْرُ', ex.scansion_sadr)}
                  ${renderHalf('العَجُزُ', ex.scansion_ajuz)}
                </div>
                <div class="text-base leading-relaxed pt-1" style="color:var(--text-muted);">
                  <strong class="font-ui text-xs sm:text-sm" style="color:var(--text-main);">التَّحْلِيلُ العَرُوضِيُّ:</strong> ${esc(ex.explain)}
                </div>
              </div>
            </article>
          `;
        }).join('');
    container.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 class="font-ui text-lg sm:text-xl font-extrabold" style="color:${b.accent};">شَوَاهِدُ ${esc(b.name)} وَتَقْطِيعُهَا (${toArabicDigits(filtered.length)} مِنْ ${toArabicDigits(b.examples.length)})</h2>
          <p class="font-ui text-xs sm:text-sm mt-0.5" style="color:var(--text-muted);">جَمِيعُ أَمْثِلَةِ الكِتَابِ بِمَا فِيهَا المُصَرَّعُ وَالمُقَفَّى وَأَبْيَاتُ الزِّحَافِ — فَعِّلْ وَضْعَ الإِخْفَاءِ لِتَدْرِيبِ نَفْسِكَ عَلَى التَّقْطِيعِ.</p>
        </div>
        <button id="toggle-hide-global" type="button" class="font-ui text-xs sm:text-sm font-bold px-4 py-2 rounded-xl border transition flex items-center gap-1.5 ${state.hideScansionGlobal ? 'bg-amber-600 text-white border-amber-600 shadow' : 'surface hover:opacity-85'}">
          <span>${state.hideScansionGlobal ? '👁️' : '🙈'}</span>
          <span>${state.hideScansionGlobal ? 'إِظْهَارُ كُلِّ التَّقْطِيعَاتِ' : 'وَضْعُ المُرَاجَعَةِ (إِخْفَاءُ التَّقْطِيعِ)'}</span>
        </button>
      </div>
      <div class="surface rounded-2xl p-3.5 mb-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div class="relative flex-1">
          <input id="examples-search-input" type="text" value="${esc(state.examplesSearch)}" placeholder="ابْحَثْ فِي الأَبْيَاتِ أَوِ الزِّحَافَاتِ (بِدُونِ تَشْكِيلٍ أَيْضاً)..." class="font-ui text-sm w-full surface-subtle rounded-xl px-4 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-600" />
        </div>
        <div class="flex flex-wrap items-center gap-1.5 font-ui text-xs font-bold">
          ${filters.map(f => `<button type="button" data-filter="${f.id}" class="ex-filter-btn px-3 py-1.5 rounded-lg transition ${state.examplesFilter === f.id ? 'text-white' : 'surface-subtle hover:opacity-80'}" style="${state.examplesFilter === f.id ? `background:${b.accent};` : ''}">${f.label}</button>`).join('')}
        </div>
      </div>
      <div class="space-y-4">${cardsHtml}</div>
    `;
    const searchInput = document.getElementById('examples-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        state.examplesSearch = e.target.value; renderExamples();
        const reFocus = document.getElementById('examples-search-input');
        if (reFocus) { reFocus.focus(); reFocus.setSelectionRange(reFocus.value.length, reFocus.value.length); }
      });
    }
    container.querySelectorAll('.ex-filter-btn').forEach(btn => btn.addEventListener('click', () => { state.examplesFilter = btn.dataset.filter; renderExamples(); }));
    const hideBtn = document.getElementById('toggle-hide-global');
    if (hideBtn) hideBtn.addEventListener('click', () => { state.hideScansionGlobal = !state.hideScansionGlobal; state.revealedIds = {}; renderExamples(); });
    container.querySelectorAll('.reveal-ex-btn').forEach(btn => btn.addEventListener('click', () => { const id = btn.dataset.revealId; state.revealedIds[id] = !state.revealedIds[id]; renderExamples(); }));
    container.querySelectorAll('.review-ex-btn').forEach(btn => btn.addEventListener('click', () => { const id = btn.dataset.reviewId; state.progress.examples[id] = !state.progress.examples[id]; saveProgress(); updateHeaderProgress(); renderBahrPills(); renderExamples(); }));
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  function generateQuestions(scope, count) {
    const targetBahars = scope === 'all' ? BAHARS : BAHARS.filter(b => String(b.num) === String(scope));
    const pool = [];
    if (scope === 'all') {
      BAHARS.forEach(b => {
        b.examples.forEach(ex => {
          const sadrOne = ex.sadr.split(' / ')[0], ajuzOne = ex.ajuz.split(' / ')[0];
          const distractors = shuffle(BAHARS.filter(o => o.num !== b.num)).slice(0, 3).map(o => o.name);
          pool.push({
            type: 'تَعَرَّفْ عَلَى البَحْرِ', prompt: 'مِنْ أَيِّ بَحْرٍ هَذَا البَيْتُ الشِّعْرِيُّ؟',
            verse: `${sadrOne} ❖ ${ajuzOne}`, options: shuffle([b.name, ...distractors]), correct: b.name,
            explanation: `هَذَا البَيْتُ مِنَ (${b.name}) — وَزْنُهُ: ${b.wazn}. ${ex.explain}`
          });
        });
      });
    }
    targetBahars.forEach(b => {
      const distractors = shuffle(BAHARS.filter(o => o.num !== b.num)).slice(0, 3).map(o => o.wazn);
      pool.push({
        type: 'وَزْنُ البَحْرِ', prompt: `مَا الوَزْنُ الأَصْلِيُّ لِـ (${b.name})؟`, verse: '',
        options: shuffle([b.wazn, ...distractors]), correct: b.wazn,
        explanation: `الأَجْزَاءُ الأَصْلِيَّةُ لِـ (${b.name}): ${b.wazn} (${b.parts}).`
      });
    });
    const allStatuses = ['مقبوض','مكفوف','مخبون','مطوي','مخبول','معصوب','معقول','منقوص','مضمر','موقوص','مجزول','مشكول','محذوف','مقطوع','مقطوف','مذال','مرفّل','أحذّ مضمر','أصلم','مطوي موقوف','مطوي مكشوف','مشعث','أبتر','أثلم','أثرم'];
    targetBahars.forEach(b => {
      b.examples.forEach(ex => {
        const interesting = [...ex.scansion_sadr, ...ex.scansion_ajuz].filter(x => !x[2].startsWith('سالم'));
        if (interesting.length > 0) {
          const pick = interesting[interesting.length - 1];
          const cleanCorrect = pick[2].replace(/\s*\(.*?\)\s*/g, '').trim();
          const distractors = shuffle(allStatuses.filter(s => s !== cleanCorrect)).slice(0, 3);
          const sadrOne = ex.sadr.split(' / ')[0], ajuzOne = ex.ajuz.split(' / ')[0];
          pool.push({
            type: 'الزِّحَافُ وَالعِلَّةُ',
            prompt: `فِي قَوْلِ الشَّاعِرِ (${b.name})، مَا الحَالَةُ العَرُوضِيَّةُ لِلتَّفْعِيلَةِ (${pick[1]}) المُوافِقَةِ لِـ «${pick[0]}»؟`,
            verse: `${sadrOne} ❖ ${ajuzOne}`, options: shuffle([cleanCorrect, ...distractors]), correct: cleanCorrect,
            explanation: ex.explain
          });
        }
      });
    });
    return shuffle(pool).slice(0, Math.min(count, pool.length));
  }

  function stopQuizTimer() {
    if (state.quiz.timerId) { clearInterval(state.quiz.timerId); state.quiz.timerId = null; }
  }

  function startQuiz() {
    stopQuizTimer();
    const qs = generateQuestions(state.quiz.scope, state.quiz.count);
    state.quiz.questions = qs; state.quiz.currentIndex = 0; state.quiz.selectedOption = null;
    state.quiz.answers = []; state.quiz.active = true; state.quiz.finished = false;
    if (state.quiz.useTimer) {
      state.quiz.secondsLeft = qs.length * 30;
      state.quiz.timerId = setInterval(() => {
        state.quiz.secondsLeft--;
        const tEl = document.getElementById('quiz-timer-display');
        if (tEl) {
          const m = Math.floor(Math.max(0, state.quiz.secondsLeft) / 60);
          const s = Math.max(0, state.quiz.secondsLeft) % 60;
          tEl.textContent = `${toArabicDigits(m)}:${toArabicDigits(s < 10 ? '0' + s : s)}`;
        }
        if (state.quiz.secondsLeft <= 0) finishQuiz();
      }, 1000);
    }
    renderQuiz();
  }

  function finishQuiz() {
    stopQuizTimer();
    state.quiz.active = false; state.quiz.finished = true;
    const total = state.quiz.questions.length;
    const score = state.quiz.answers.filter(a => a.isCorrect).length;
    const pct = total > 0 ? Math.round((score / total) * 100) : 0;
    const key = String(state.quiz.scope);
    const prev = state.progress.bestQuiz[key];
    if (!prev || pct >= prev.pct) { state.progress.bestQuiz[key] = { score, total, pct }; saveProgress(); updateHeaderProgress(); }
    renderQuiz();
  }

  function renderQuiz() {
    const container = document.getElementById('view-quiz');
    const qz = state.quiz;
    if (!qz.active && !qz.finished) {
      container.innerHTML = `
        <div class="max-w-2xl mx-auto surface rounded-2xl p-6 shadow-sm">
          <div class="text-center mb-6">
            <div class="text-3xl mb-2">✍️</div>
            <h2 class="font-ui text-xl font-extrabold" style="color:var(--emerald);">الاخْتِبَارُ التَّفَاعُلِيُّ لِلامْتِحَانِ</h2>
            <p class="font-ui text-sm mt-1" style="color:var(--text-muted);">اخْتَبِرْ نَفْسَكَ فِي الأَوْزَانِ وَالشَّوَاهِدِ وَالزِّحَافَاتِ وَالعِلَلِ المَأْخُوذَةِ مُبَاشَرَةً مِنْ كِتَابِ المُقَرَّرِ.</p>
          </div>
          <div class="space-y-4 font-ui text-sm">
            <div>
              <label class="block font-bold mb-1.5">نِطَاقُ الاخْتِبَارِ:</label>
              <select id="quiz-scope-select" class="w-full surface-subtle rounded-xl px-4 py-2.5 font-bold">
                <option value="all" ${qz.scope === 'all' ? 'selected' : ''}>جَمِيعُ البُحُورِ الثَّمَانِيَةِ (اخْتِبَارٌ شَامِلٌ)</option>
                ${BAHARS.map(b => `<option value="${b.num}" ${String(qz.scope) === String(b.num) ? 'selected' : ''}>${esc(b.name)} فَقَطْ</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block font-bold mb-1.5">عَدَدُ الأَسْئِلَةِ:</label>
              <div class="grid grid-cols-3 gap-2">
                ${[5, 10, 15].map(n => `<button type="button" data-qcount="${n}" class="qcount-btn py-2 rounded-xl font-bold border transition ${qz.count === n ? 'bg-emerald-800 text-white border-emerald-800' : 'surface-subtle'}">${toArabicDigits(n)} أَسْئِلَةٍ</button>`).join('')}
              </div>
            </div>
            <label class="flex items-center justify-between surface-subtle rounded-xl px-4 py-3 cursor-pointer">
              <span class="font-bold">تَفْعِيلُ المُؤَقِّتِ (٣٠ ثَانِيَةً لِكُلِّ سُؤَالٍ)</span>
              <input id="quiz-timer-check" type="checkbox" ${qz.useTimer ? 'checked' : ''} class="w-5 h-5 accent-emerald-700" />
            </label>
            <button id="start-quiz-btn" type="button" class="w-full py-3 rounded-xl font-extrabold text-base text-white bg-emerald-800 hover:bg-emerald-900 shadow-md transition">ابْدَأِ الاخْتِبَارَ الآنَ</button>
          </div>
        </div>
      `;
      document.getElementById('quiz-scope-select').addEventListener('change', e => { state.quiz.scope = e.target.value; });
      container.querySelectorAll('.qcount-btn').forEach(btn => btn.addEventListener('click', () => { state.quiz.count = Number(btn.dataset.qcount); renderQuiz(); }));
      document.getElementById('quiz-timer-check').addEventListener('change', e => { state.quiz.useTimer = e.target.checked; });
      document.getElementById('start-quiz-btn').addEventListener('click', startQuiz);
      return;
    }
    if (qz.active) {
      const q = qz.questions[qz.currentIndex];
      const answered = qz.selectedOption !== null;
      const m = Math.floor(Math.max(0, qz.secondsLeft) / 60), s = Math.max(0, qz.secondsLeft) % 60;
      const pctBar = Math.round(((qz.currentIndex + (answered ? 1 : 0)) / qz.questions.length) * 100);
      container.innerHTML = `
        <div class="max-w-3xl mx-auto surface rounded-2xl p-5 sm:p-6 shadow-sm">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-3 font-ui text-xs sm:text-sm font-bold">
            <span class="badge-illah px-3 py-1 rounded-full">${esc(q.type)}</span>
            <div class="flex items-center gap-3">
              ${qz.useTimer ? `<span class="badge-kharm px-3 py-1 rounded-full">⏱️ <span id="quiz-timer-display">${toArabicDigits(m)}:${toArabicDigits(s < 10 ? '0' + s : s)}</span></span>` : ''}
              <span style="color:var(--text-muted);">السُّؤَالُ ${toArabicDigits(qz.currentIndex + 1)} مِنْ ${toArabicDigits(qz.questions.length)}</span>
            </div>
          </div>
          <div class="w-full h-2 surface-subtle rounded-full overflow-hidden mb-5"><div class="h-full bg-emerald-700 transition-all" style="width:${pctBar}%;"></div></div>
          <h3 class="font-ui text-base sm:text-lg font-extrabold mb-3">${esc(q.prompt)}</h3>
          ${q.verse ? `<div class="surface-subtle rounded-xl px-4 py-3 text-center text-lg sm:text-xl font-bold mb-4">${esc(q.verse)}</div>` : ''}
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
            ${q.options.map((opt, idx) => {
              let cls = 'surface-subtle hover:opacity-90 border';
              if (answered) {
                if (opt === q.correct) cls = 'bg-emerald-700 text-white border-emerald-700';
                else if (opt === qz.selectedOption) cls = 'bg-rose-700 text-white border-rose-700';
                else cls = 'surface-subtle opacity-60 border';
              }
              return `<button type="button" data-opt-idx="${idx}" ${answered ? 'disabled' : ''} class="quiz-opt-btn text-right px-4 py-3 rounded-xl font-bold text-base transition ${cls}">${esc(opt)}</button>`;
            }).join('')}
          </div>
          ${answered ? `
            <div class="rounded-xl p-4 mb-4 text-base leading-relaxed ${qz.selectedOption === q.correct ? 'badge-salim' : 'badge-kharm'}">
              <strong class="font-ui text-sm block mb-1">${qz.selectedOption === q.correct ? '✅ إِجَابَةٌ صَحِيحَةٌ!' : `❌ الإِجَابَةُ الصَّحِيحَةُ: ${esc(q.correct)}`}</strong>
              <span>${esc(q.explanation)}</span>
            </div>
            <div class="flex justify-end"><button id="next-quiz-btn" type="button" class="font-ui text-sm font-extrabold px-6 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white">${qz.currentIndex + 1 < qz.questions.length ? 'السُّؤَالُ التَّالِي ←' : 'عَرْضُ النَّتِيجَةِ النِّهَائِيَّةِ'}</button></div>
          ` : ''}
        </div>
      `;
      if (!answered) {
        container.querySelectorAll('.quiz-opt-btn').forEach(btn => btn.addEventListener('click', () => {
          const chosen = q.options[Number(btn.dataset.optIdx)];
          state.quiz.selectedOption = chosen;
          state.quiz.answers.push({ question: q, chosen, isCorrect: chosen === q.correct });
          renderQuiz();
        }));
      } else {
        document.getElementById('next-quiz-btn').addEventListener('click', () => {
          if (state.quiz.currentIndex + 1 < state.quiz.questions.length) { state.quiz.currentIndex++; state.quiz.selectedOption = null; renderQuiz(); }
          else finishQuiz();
        });
      }
      return;
    }
    const total = qz.questions.length, score = qz.answers.filter(a => a.isCorrect).length;
    const pct = total > 0 ? Math.round((score / total) * 100) : 0;
    const wrong = qz.answers.filter(a => !a.isCorrect);
    container.innerHTML = `
      <div class="max-w-3xl mx-auto surface rounded-2xl p-6 shadow-sm">
        <div class="text-center pb-5 border-b" style="border-color:var(--border-soft);">
          <div class="text-4xl mb-2">${pct >= 80 ? '🏆' : pct >= 50 ? '📘' : '💪'}</div>
          <h2 class="font-ui text-2xl font-extrabold" style="color:var(--emerald);">نَتِيجَتُكَ: ${toArabicDigits(score)} مِنْ ${toArabicDigits(total)} (${toArabicDigits(pct)}٪)</h2>
          <p class="font-ui text-sm mt-1" style="color:var(--text-muted);">${pct >= 80 ? 'مُمْتَازٌ! مُسْتَوَاكَ جَاهِزٌ جِدّاً لِلامْتِحَانِ.' : 'بِدَايَةٌ جَيِّدَةٌ! رَاجِعِ الأَخْطَاءَ أَدْنَاهُ ثُمَّ أَعِدِ الاخْتِبَارَ.'}</p>
          <div class="mt-4 flex flex-wrap justify-center gap-2 font-ui text-sm font-bold">
            <button id="restart-quiz-btn" type="button" class="px-5 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white">إِعَادَةُ الاخْتِبَارِ</button>
            <button id="new-quiz-setup-btn" type="button" class="px-5 py-2.5 rounded-xl surface-subtle">تَغْيِيرُ الإِعْدَادَاتِ</button>
          </div>
        </div>
        ${wrong.length > 0 ? `
          <div class="mt-5">
            <h3 class="font-ui text-base font-extrabold mb-3" style="color:var(--crimson);">مُرَاجَعَةُ الأَخْطَاءِ (${toArabicDigits(wrong.length)}):</h3>
            <div class="space-y-3">
              ${wrong.map(w => `
                <div class="surface-subtle rounded-xl p-3.5 text-sm">
                  <div class="font-ui font-bold mb-1">${esc(w.question.prompt)}</div>
                  ${w.question.verse ? `<div class="font-verse text-base font-bold mb-1">${esc(w.question.verse)}</div>` : ''}
                  <div class="font-ui text-xs flex flex-wrap gap-3 mb-1">
                    <span class="badge-kharm px-2 py-0.5 rounded">إِجَابَتُكَ: ${esc(w.chosen)}</span>
                    <span class="badge-salim px-2 py-0.5 rounded">الصَّحِيحُ: ${esc(w.question.correct)}</span>
                  </div>
                  <div style="color:var(--text-muted);">${esc(w.question.explanation)}</div>
                </div>
              `).join('')}
            </div>
          </div>
        ` : `<div class="mt-5 text-center font-ui text-sm font-bold badge-salim p-4 rounded-xl">لَا تُوجَدُ أَيُّ أَخْطَاءٍ — مَا شَاءَ اللهُ!</div>`}
      </div>
    `;
    document.getElementById('restart-quiz-btn').addEventListener('click', startQuiz);
    document.getElementById('new-quiz-setup-btn').addEventListener('click', () => { state.quiz.finished = false; state.quiz.active = false; renderQuiz(); });
  }

  function renderProgress() {
    const container = document.getElementById('view-progress');
    const ov = computeOverallProgress(), bestAll = state.progress.bestQuiz['all'];
    container.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h2 class="font-ui text-xl font-extrabold" style="color:var(--emerald);">مُتَابِعُ الإِنْجَازِ وَالاسْتِعْدَادِ لِلامْتِحَانِ</h2>
          <p class="font-ui text-xs sm:text-sm mt-0.5" style="color:var(--text-muted);">يُحْفَظُ تَقَدُّمُكَ تِلْقَائِيّاً فِي هَذَا المُتَصَفِّحِ.</p>
        </div>
        <button id="open-reset-modal-btn" type="button" class="font-ui text-xs font-bold px-3.5 py-2 rounded-xl border border-rose-300 text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40">إِعَادَةُ تَعْيِينِ التَّقَدُّمِ</button>
      </div>
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6 font-ui">
        <div class="surface rounded-2xl p-4"><div class="text-xs font-bold" style="color:var(--text-muted);">نِسْبَةُ الجَاهِزِيَّةِ الكُلِّيَّةِ</div><div class="text-2xl font-extrabold mt-1" style="color:var(--emerald);">${toArabicDigits(ov.pct)}٪</div></div>
        <div class="surface rounded-2xl p-4"><div class="text-xs font-bold" style="color:var(--text-muted);">البُحُورُ المُتْقَنَةُ تَمَاماً</div><div class="text-2xl font-extrabold mt-1" style="color:var(--gold);">${toArabicDigits(ov.masteredBahars)} / ٨</div></div>
        <div class="surface rounded-2xl p-4"><div class="text-xs font-bold" style="color:var(--text-muted);">الشَّوَاهِدُ المُرَاجَعَةُ</div><div class="text-2xl font-extrabold mt-1" style="color:var(--indigo);">${toArabicDigits(ov.totalReviewedEx)} / ${toArabicDigits(ov.totalExAll)}</div></div>
        <div class="surface rounded-2xl p-4"><div class="text-xs font-bold" style="color:var(--text-muted);">أَعْلَى نَتِيجَةٍ فِي الاخْتِبَارِ الشَّامِلِ</div><div class="text-2xl font-extrabold mt-1" style="color:var(--crimson);">${bestAll ? toArabicDigits(bestAll.pct) + '٪' : '—'}</div></div>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        ${BAHARS.map(b => {
          const bp = computeBahrProgress(b), bBest = state.progress.bestQuiz[String(b.num)];
          return `
            <div class="surface rounded-2xl p-4 shadow-sm" style="border-top: 4px solid ${b.accent};">
              <div class="flex items-center justify-between mb-2">
                <div class="font-ui font-extrabold text-base" style="color:${b.accent};">${toArabicDigits(b.num)}. ${esc(b.name)}</div>
                <span class="font-ui text-xs font-extrabold px-2.5 py-0.5 rounded-full ${bp.pct === 100 ? 'badge-salim' : 'surface-subtle'}">${toArabicDigits(bp.pct)}٪</span>
              </div>
              <div class="w-full h-2 surface-subtle rounded-full overflow-hidden mb-3"><div class="h-full transition-all" style="width:${bp.pct}%; background:${b.accent};"></div></div>
              <div class="font-ui text-xs flex flex-wrap gap-3 mb-3" style="color:var(--text-muted);">
                <span>الخَرِيطَةُ: <strong>${bp.mmDone ? 'مُتْقَنَةٌ ✅' : 'لَمْ تُحَدَّدْ'}</strong></span>
                <span>الشَّوَاهِدُ: <strong>${toArabicDigits(bp.doneEx)} / ${toArabicDigits(bp.totalEx)}</strong></span>
                <span>أَعْلَى اخْتِبَارٍ: <strong>${bBest ? toArabicDigits(bBest.pct) + '٪' : '—'}</strong></span>
              </div>
              <div class="flex flex-wrap gap-2 font-ui text-xs font-bold">
                <button type="button" data-go-mm="${b.num}" class="prog-go-mm surface-subtle px-3 py-1.5 rounded-lg hover:opacity-80">الخَرِيطَةُ</button>
                <button type="button" data-go-ex="${b.num}" class="prog-go-ex surface-subtle px-3 py-1.5 rounded-lg hover:opacity-80">الشَّوَاهِدُ</button>
                <button type="button" data-go-qz="${b.num}" class="prog-go-qz text-white px-3 py-1.5 rounded-lg hover:opacity-90" style="background:${b.accent};">اخْتِبَارُ البَحْرِ</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
    document.getElementById('open-reset-modal-btn').addEventListener('click', () => {
      const m = document.getElementById('reset-modal'); m.classList.remove('hidden'); m.classList.add('flex');
    });
    container.querySelectorAll('.prog-go-mm').forEach(btn => btn.addEventListener('click', () => { state.activeBahrNum = Number(btn.dataset.goMm); state.activeTab = 'mindmap'; renderAll(); }));
    container.querySelectorAll('.prog-go-ex').forEach(btn => btn.addEventListener('click', () => { state.activeBahrNum = Number(btn.dataset.goEx); state.activeTab = 'examples'; renderAll(); }));
    container.querySelectorAll('.prog-go-qz').forEach(btn => btn.addEventListener('click', () => { state.quiz.scope = String(btn.dataset.goQz); state.quiz.active = false; state.quiz.finished = false; state.activeTab = 'quiz'; renderAll(); }));
  }

  function renderAll() {
    applyTheme(); updateHeaderProgress(); renderNavState(); renderBahrPills();
    if (state.activeTab === 'mindmap') renderMindMap();
    if (state.activeTab === 'examples') renderExamples();
    if (state.activeTab === 'quiz') renderQuiz();
    if (state.activeTab === 'progress') renderProgress();
  }

  document.querySelectorAll('.tab-btn').forEach(btn => btn.addEventListener('click', () => {
    if (state.activeTab === 'quiz' && btn.dataset.tab !== 'quiz') stopQuizTimer();
    state.activeTab = btn.dataset.tab; renderAll();
  }));
  document.getElementById('theme-toggle').addEventListener('click', () => {
    state.progress.theme = state.progress.theme === 'dark' ? 'light' : 'dark'; saveProgress(); applyTheme();
  });
  document.getElementById('cancel-reset-btn').addEventListener('click', () => {
    const m = document.getElementById('reset-modal'); m.classList.add('hidden'); m.classList.remove('flex');
  });
  document.getElementById('confirm-reset-btn').addEventListener('click', () => {
    const keepTheme = state.progress.theme;
    state.progress = { mindmaps: {}, examples: {}, bestQuiz: {}, theme: keepTheme };
    saveProgress();
    const m = document.getElementById('reset-modal'); m.classList.add('hidden'); m.classList.remove('flex');
    renderAll(); showToast('تَمَّتْ إِعَادَةُ تَعْيِينِ جَمِيعِ التَّقَدُّمِ');
  });

  renderAll();
})();
