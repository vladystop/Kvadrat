(function () {
  const state = window.KvadratDB.loadState();

  const ui = {
    activeTab: 'dashboard',
    estCategory: 'Все',
    estView: 'cards',
    estSearch: '',
    chartDays: 7,
    stockSub: 'materials',
    selectedWorkerId: state.workers[0] ? state.workers[0].id : '',
    pendingPhotoDataUrl: null,
    pendingGps: null,
    isRecording: false,
    recognition: null,
    logFilterWorker: '',
    logFilterDate: ''
  };

  // Helpers
  const $ = (id) => document.getElementById(id);
  const esc = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const fmtMoney = (n) => `${Math.round(Number(n) || 0).toLocaleString('ru-RU')} ${state.settings.currency || '₽'}`;
  const fmtNum = (n) => {
    const num = Number(n) || 0;
    return Number.isInteger(num) ? String(num) : String(Number(num.toFixed(2)));
  };

  function toast(msg, type = 'info') {
    const c = $('toastContainer');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    c.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s';
      setTimeout(() => el.remove(), 260);
    }, 3200);
  }

  function save() {
    window.KvadratDB.saveState(state);
    updateHeaderAndAlerts();
  }

  function haversineMeters(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const toRad = (x) => (x * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  // Modal helpers
  function openModal(title, htmlContent, onBind) {
    $('modalTitle').textContent = title;
    $('modalBody').innerHTML = htmlContent;
    $('modalBackdrop').classList.remove('hidden');
    if (typeof onBind === 'function') onBind($('modalBody'));
  }

  function closeModal() {
    $('modalBackdrop').classList.add('hidden');
    $('modalBody').innerHTML = '';
  }

  // Theme & network
  function applyTheme() {
    document.body.classList.toggle('theme-dark', Boolean(state.settings.darkTheme));
  }

  function updateNetworkBadge() {
    const online = navigator.onLine;
    const pill = $('netStatusPill');
    pill.classList.toggle('offline', !online);
    $('netStatusText').textContent = online ? 'Онлайн' : 'Офлайн';
  }

  function updateHeaderAndAlerts() {
    $('topProjectName').textContent = state.settings.projectName || 'Kvadrat';
    const qCount = state.syncQueue.length;
    $('syncQueueCount').textContent = String(qCount);
    $('syncQueueBtn').classList.toggle('hidden', qCount === 0);
    if ($('settingsQueueCount')) $('settingsQueueCount').textContent = String(qCount);

    const alerts = window.KvadratAlerts.evaluateAlerts(state);
    const badge = $('alertsCount');
    badge.textContent = String(alerts.length);
    badge.classList.toggle('hidden', alerts.length === 0);

    const hasAi = Boolean((state.settings.geminiApiKey || '').trim());
    $('aiActiveBadge').classList.toggle('hidden', !hasAi);
    $('parseAiBtn').classList.toggle('hidden', !hasAi);
  }

  // Navigation
  function switchTab(tabName) {
    ui.activeTab = tabName;
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    const target = $(`tab-${tabName}`);
    if (target) target.classList.add('active');
    document.querySelectorAll('.nav-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === tabName);
    });
    renderActiveTab();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function renderActiveTab() {
    updateHeaderAndAlerts();
    if (ui.activeTab === 'dashboard') renderDashboard();
    else if (ui.activeTab === 'estimate') renderEstimate();
    else if (ui.activeTab === 'report') renderReportTab();
    else if (ui.activeTab === 'stock') renderStockTab();
    else if (ui.activeTab === 'settings') renderSettings();
  }

  // ============== TAB 1: DASHBOARD ==============
  function renderDashboard() {
    const totals = window.KvadratDB.computeTotals(state);
    const cur = state.settings.currency || '₽';

    $('kpiToday').textContent = fmtMoney(totals.todayEarned);
    $('kpiTodayMeta').textContent = `${totals.todayCount} отч. за сегодня`;

    $('kpiEarned').textContent = fmtMoney(totals.earned);
    $('kpiEarnedMeta').textContent = `${Math.round(totals.workPct)}% от сметы`;

    $('kpiPaid').textContent = fmtMoney(totals.paid);
    const debtEl = $('kpiPaidMeta');
    debtEl.textContent = totals.debt >= 0 ? `К получению: ${fmtMoney(totals.debt)}` : `Аванс: ${fmtMoney(-totals.debt)}`;
    debtEl.className = 'kpi-meta ' + (totals.debt <= 0 ? 'good' : '');

    $('kpiSpent').textContent = fmtMoney(totals.spent);
    const balEl = $('kpiSpentMeta');
    balEl.textContent = `Сальдо: ${fmtMoney(totals.balance)}`;
    balEl.className = 'kpi-meta ' + (totals.balance >= 0 ? 'good' : 'bad');

    $('planTotalLabel').textContent = `Общий план по смете: ${fmtMoney(totals.planSum)}`;
    $('progWorkPct').textContent = `${Math.round(totals.workPct)}%`;
    $('progWorkBar').style.width = `${Math.min(100, Math.max(0, totals.workPct))}%`;
    $('progWorkBar').className = 'progress-fill ' + (totals.workPct > 100 ? 'red' : 'green');

    $('progPaidPct').textContent = `${Math.round(totals.paidPct)}%`;
    $('progPaidBar').style.width = `${Math.min(100, Math.max(0, totals.paidPct))}%`;

    $('progSpentPct').textContent = `${Math.round(totals.spentPct)}%`;
    $('progSpentBar').style.width = `${Math.min(100, Math.max(0, totals.spentPct))}%`;
    $('progSpentBar').className = 'progress-fill ' + (totals.spentPct > 100 ? 'red' : totals.spentPct >= 85 ? 'amber' : 'green');

    // Top 2 alerts inline on dashboard
    const alerts = window.KvadratAlerts.evaluateAlerts(state);
    const dashAlerts = $('dashboardAlerts');
    if (alerts.length) {
      const top = alerts.slice(0, 2);
      dashAlerts.innerHTML =
        top
          .map(
            (a) => `
        <div class="alert-banner ${a.level}">
          <div><strong>${esc(a.title)}</strong><span>${esc(a.text)}</span></div>
          ${alerts.length > 2 ? `<button class="link-btn" style="color:inherit;white-space:nowrap" data-open-alerts="1">Ещё ${alerts.length - 2}</button>` : ''}
        </div>`
          )
          .join('');
      dashAlerts.querySelectorAll('[data-open-alerts]').forEach((btn) =>
        btn.addEventListener('click', openAlertsModal)
      );
    } else {
      dashAlerts.innerHTML = '';
    }

    // Daily chart
    window.KvadratCharts.renderDailyChart($('dailyChartBox'), state.reports, ui.chartDays, cur);

    // Worker stats
    const todayStr = window.KvadratData.isoDateOffset(0);
    const workerBox = $('workerStatsList');
    if (!state.workers.length) {
      workerBox.innerHTML = '<div class="empty-state">Работники ещё не добавлены.</div>';
    } else {
      workerBox.innerHTML = state.workers
        .map((w) => {
          const wToday = state.reports
            .filter((r) => r.workerId === w.id && r.date === todayStr)
            .reduce((s, r) => s + (Number(r.earned) || 0), 0);
          const wAll = state.reports
            .filter((r) => r.workerId === w.id)
            .reduce((s, r) => s + (Number(r.earned) || 0), 0);
          return `
            <div class="stat-row">
              <div>
                <strong>${esc(w.name)}</strong>
                <div class="muted">${esc(w.role || '')}</div>
              </div>
              <div style="text-align:right" class="num">
                <strong style="color:var(--primary)">${fmtMoney(wToday)}</strong>
                <div class="muted">Всего: ${fmtMoney(wAll)}</div>
              </div>
            </div>
          `;
        })
        .join('');
    }

    // Recent reports (last 4)
    const recBox = $('recentLogsList');
    const recent = [...state.reports]
      .sort((a, b) => (b.timestamp || b.date).localeCompare(a.timestamp || a.date))
      .slice(0, 4);
    if (!recent.length) {
      recBox.innerHTML = '<div class="empty-state">Пока нет ни одного отчёта. Нажмите «+ Отчёт».</div>';
    } else {
      recBox.innerHTML = recent.map(renderLogItemHtml).join('');
      bindLogItemEvents(recBox);
    }
  }

  // ============== TAB 2: ESTIMATE ==============
  function getFilteredItems() {
    const q = ui.estSearch.trim().toLowerCase();
    return state.items.filter((it) => {
      const catOk = ui.estCategory === 'Все' || it.category === ui.estCategory;
      const qOk = !q || it.name.toLowerCase().includes(q) || (it.category || '').toLowerCase().includes(q);
      return catOk && qOk;
    });
  }

  function renderEstimate() {
    const cats = ['Все', ...new Set([...window.KvadratData.CATEGORIES.slice(1), ...state.items.map((x) => x.category).filter(Boolean)])];
    const chipBox = $('estCategoryChips');
    chipBox.innerHTML = cats
      .map((c) => `<button class="chip ${ui.estCategory === c ? 'active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`)
      .join('');
    chipBox.querySelectorAll('.chip').forEach((ch) => {
      ch.addEventListener('click', () => {
        ui.estCategory = ch.dataset.cat;
        renderEstimate();
      });
    });

    const items = getFilteredItems();
    const cardsBox = $('estimateCardsContainer');
    const tableBox = $('estimateTableContainer');

    cardsBox.classList.toggle('hidden', ui.estView !== 'cards');
    tableBox.classList.toggle('hidden', ui.estView !== 'table');

    if (!items.length) {
      const empty = '<div class="card empty-state">Позиций не найдено. Добавьте работу или импортируйте смету CSV/Excel.</div>';
      cardsBox.innerHTML = empty;
      tableBox.innerHTML = empty;
      return;
    }

    if (ui.estView === 'cards') {
      const warnPct = Number(state.settings.warnThreshold) || 85;
      cardsBox.innerHTML = items
        .map((it) => {
          const m = window.KvadratDB.computeItemMetrics(it);
          const isOver = it.plan > 0 && it.completed > it.plan * 1.001;
          const isDone = m.pct >= 100 && !isOver;
          const isWarn = m.pct >= warnPct && m.pct < 100;
          const cls = isOver ? 'overrun' : isDone ? 'done' : isWarn ? 'warn' : '';
          const barCls = isOver ? 'red' : isDone ? 'green' : isWarn ? 'amber' : '';
          const mat = it.materialId ? state.materials.find((x) => x.id === it.materialId) : null;
          const manualTag = it.manualPercent !== null && it.manualPercent !== undefined && it.manualPercent !== ''
            ? '<span class="tag amber">Ручной %</span>' : '';
          return `
            <div class="est-card ${cls}">
              <div class="est-top">
                <div>
                  <h3 class="est-name">${esc(it.name)}</h3>
                  <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:3px">
                    <span class="tag">${esc(it.category)}</span>
                    <span class="tag blue num">${fmtMoney(it.price)} / ${esc(it.unit)}</span>
                    ${manualTag}
                    ${mat ? `<span class="tag">📦 ${esc(mat.name)} (${fmtNum(it.matPerUnit)} ${esc(mat.unit)}/${esc(it.unit)})</span>` : ''}
                  </div>
                </div>
                <strong class="num" style="font-size:13.5px;color:${isOver ? 'var(--danger)' : isDone ? 'var(--success)' : 'var(--text)'}">${Math.round(m.pct)}%</strong>
              </div>
              <div class="progress-track" style="height:7px">
                <div class="progress-fill ${barCls}" style="width:${Math.min(100, Math.max(0, m.pct))}%"></div>
              </div>
              <div class="est-metrics">
                <div>
                  <div class="est-m-label">Объём (факт/план)</div>
                  <div class="est-m-val">${fmtNum(it.completed)} / ${fmtNum(it.plan)} ${esc(it.unit)}</div>
                </div>
                <div>
                  <div class="est-m-label">Заработано</div>
                  <div class="est-m-val" style="color:var(--success)">${fmtMoney(m.earned)}</div>
                </div>
                <div>
                  <div class="est-m-label">План сумма</div>
                  <div class="est-m-val">${fmtMoney(m.planSum)}</div>
                </div>
                <div>
                  <div class="est-m-label">Получено</div>
                  <div class="est-m-val" style="color:var(--info)">${fmtMoney(m.paid)}</div>
                </div>
                <div>
                  <div class="est-m-label">Ушло в работу</div>
                  <div class="est-m-val" style="color:var(--warning)">${fmtMoney(m.spent)}</div>
                </div>
                <div>
                  <div class="est-m-label">Сальдо</div>
                  <div class="est-m-val" style="color:${m.balance >= 0 ? 'var(--success)' : 'var(--danger)'}">${fmtMoney(m.balance)}</div>
                </div>
              </div>
              <div class="est-actions">
                <div class="btn-row">
                  <button class="btn btn-primary btn-sm" data-quick-report="${esc(it.id)}">+ Отчёт</button>
                  <button class="btn btn-sm" data-pay-item="${esc(it.id)}">₽ Оплата/расход</button>
                </div>
                <button class="btn btn-sm" data-edit-item="${esc(it.id)}">Изменить</button>
              </div>
            </div>
          `;
        })
        .join('');

      cardsBox.querySelectorAll('[data-quick-report]').forEach((b) =>
        b.addEventListener('click', () => {
          switchTab('report');
          $('repWorkSelect').value = b.dataset.quickReport;
          updateReportPreview();
        })
      );
      cardsBox.querySelectorAll('[data-pay-item]').forEach((b) =>
        b.addEventListener('click', () => openPaymentModal(b.dataset.payItem))
      );
      cardsBox.querySelectorAll('[data-edit-item]').forEach((b) =>
        b.addEventListener('click', () => openItemModal(b.dataset.editItem))
      );
    } else {
      // Excel-like editable grid
      let sumPlan = 0, sumEarned = 0, sumPaid = 0, sumSpent = 0;
      const rowsHtml = items
        .map((it) => {
          const m = window.KvadratDB.computeItemMetrics(it);
          sumPlan += m.planSum;
          sumEarned += m.earned;
          sumPaid += m.paid;
          sumSpent += m.spent;
          const pctColor = m.pct > 100.1 ? 'var(--danger)' : m.pct >= 100 ? 'var(--success)' : 'var(--text)';
          return `
            <tr>
              <td class="left sticky-col">
                <strong>${esc(it.name)}</strong>
                <div class="muted">${esc(it.category)} • ${esc(it.unit)}</div>
              </td>
              <td><input type="number" step="1" class="inline-edit" data-id="${esc(it.id)}" data-field="price" value="${it.price}" /></td>
              <td><input type="number" step="0.1" class="inline-edit" data-id="${esc(it.id)}" data-field="plan" value="${it.plan}" /></td>
              <td class="num">${fmtMoney(m.planSum)}</td>
              <td><input type="number" step="0.1" class="inline-edit" data-id="${esc(it.id)}" data-field="completed" value="${it.completed}" /></td>
              <td class="num" style="color:var(--success);font-weight:700">${fmtMoney(m.earned)}</td>
              <td><input type="number" step="100" class="inline-edit" data-id="${esc(it.id)}" data-field="paid" value="${it.paid}" /></td>
              <td><input type="number" step="100" class="inline-edit" data-id="${esc(it.id)}" data-field="spent" value="${it.spent}" /></td>
              <td class="num" style="color:${m.balance >= 0 ? 'var(--success)' : 'var(--danger)'};font-weight:700">${fmtMoney(m.balance)}</td>
              <td class="num" style="color:${pctColor};font-weight:700">${Math.round(m.pct)}%</td>
              <td style="text-align:center"><button class="btn btn-sm" data-edit-item="${esc(it.id)}">✎</button></td>
            </tr>
          `;
        })
        .join('');

      const totalPct = sumPlan > 0 ? Math.round((sumEarned / sumPlan) * 100) : 0;
      tableBox.innerHTML = `
        <div class="card" style="padding:8px">
          <p class="muted" style="margin:0 0 6px 4px">Ячейки «Цена», «План», «Факт», «Получено», «Ушло» можно редактировать прямо в таблице.</p>
          <div class="table-wrap">
            <table class="excel-table">
              <thead>
                <tr>
                  <th class="left sticky-col">Вид работ</th>
                  <th>Цена</th>
                  <th>План</th>
                  <th>План ∑</th>
                  <th>Факт</th>
                  <th>Заработано</th>
                  <th>Получено</th>
                  <th>Ушло</th>
                  <th>Сальдо</th>
                  <th>%</th>
                  <th>Действ.</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
              <tfoot>
                <tr>
                  <td class="left sticky-col">ИТОГО (${items.length} поз.)</td>
                  <td>—</td>
                  <td>—</td>
                  <td class="num">${fmtMoney(sumPlan)}</td>
                  <td>—</td>
                  <td class="num">${fmtMoney(sumEarned)}</td>
                  <td class="num">${fmtMoney(sumPaid)}</td>
                  <td class="num">${fmtMoney(sumSpent)}</td>
                  <td class="num">${fmtMoney(sumPaid - sumSpent)}</td>
                  <td class="num">${totalPct}%</td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      `;

      tableBox.querySelectorAll('.inline-edit').forEach((inp) => {
        inp.addEventListener('change', () => {
          const it = state.items.find((x) => x.id === inp.dataset.id);
          if (!it) return;
          it[inp.dataset.field] = Math.max(0, parseFloat(inp.value) || 0);
          if (inp.dataset.field === 'completed') it.manualPercent = null;
          save();
          renderEstimate();
          toast('Смета обновлена', 'success');
        });
      });
      tableBox.querySelectorAll('[data-edit-item]').forEach((b) =>
        b.addEventListener('click', () => openItemModal(b.dataset.editItem))
      );
    }
  }

  function openItemModal(itemId) {
    const existing = itemId ? state.items.find((x) => x.id === itemId) : null;
    const it = existing || {
      category: 'Отделка', name: '', unit: 'м²', price: 0, plan: 0, completed: 0,
      paid: 0, spent: 0, manualPercent: null, materialId: '', matPerUnit: 0
    };
    const catOpts = window.KvadratData.CATEGORIES.slice(1)
      .map((c) => `<option value="${esc(c)}" ${it.category === c ? 'selected' : ''}>${esc(c)}</option>`)
      .join('');
    const unitOpts = window.KvadratData.UNITS
      .map((u) => `<option value="${esc(u)}" ${it.unit === u ? 'selected' : ''}>${esc(u)}</option>`)
      .join('');
    const matOpts = `<option value="">— без автосписания —</option>` + state.materials
      .map((m) => `<option value="${esc(m.id)}" ${it.materialId === m.id ? 'selected' : ''}>${esc(m.name)} (${esc(m.unit)})</option>`)
      .join('');

    openModal(existing ? 'Редактировать позицию' : 'Новая позиция сметы', `
      <div class="field"><label>Наименование работы</label><input id="mItName" class="input" value="${esc(it.name)}" placeholder="Например: Укладка плитки на пол" /></div>
      <div class="form-grid-2">
        <div class="field"><label>Категория</label><select id="mItCat" class="select">${catOpts}</select></div>
        <div class="field"><label>Ед. изм.</label><select id="mItUnit" class="select">${unitOpts}</select></div>
      </div>
      <div class="form-grid-3">
        <div class="field"><label>Цена за ед.</label><input type="number" step="1" id="mItPrice" class="input num" value="${it.price}" /></div>
        <div class="field"><label>План объём</label><input type="number" step="0.1" id="mItPlan" class="input num" value="${it.plan}" /></div>
        <div class="field"><label>Факт объём</label><input type="number" step="0.1" id="mItComp" class="input num" value="${it.completed}" /></div>
      </div>
      <div class="form-grid-3">
        <div class="field"><label>Получено</label><input type="number" step="100" id="mItPaid" class="input num" value="${it.paid}" /></div>
        <div class="field"><label>Ушло в работу</label><input type="number" step="100" id="mItSpent" class="input num" value="${it.spent}" /></div>
        <div class="field"><label>Ручной % (опц.)</label><input type="number" step="1" min="0" max="200" id="mItManualPct" class="input num" value="${it.manualPercent ?? ''}" placeholder="авто" /></div>
      </div>
      <div class="divider"></div>
      <div class="form-grid-2">
        <div class="field"><label>Связанный материал</label><select id="mItMat" class="select">${matOpts}</select></div>
        <div class="field"><label>Расход на 1 ед. работы</label><input type="number" step="0.01" id="mItMatRate" class="input num" value="${it.matPerUnit || 0}" /></div>
      </div>
      <div class="btn-row" style="justify-content:space-between;margin-top:10px">
        ${existing ? `<button class="btn btn-danger btn-sm" id="mItDeleteBtn">Удалить</button>` : '<span></span>'}
        <div class="btn-row">
          <button class="btn btn-sm" id="mItCancelBtn">Отмена</button>
          <button class="btn btn-primary btn-sm" id="mItSaveBtn">Сохранить</button>
        </div>
      </div>
    `, (body) => {
      body.querySelector('#mItCancelBtn').onclick = closeModal;
      body.querySelector('#mItSaveBtn').onclick = () => {
        const name = body.querySelector('#mItName').value.trim();
        if (!name) return toast('Укажите название работы', 'danger');
        const manualRaw = body.querySelector('#mItManualPct').value.trim();
        const obj = {
          id: existing ? existing.id : window.KvadratData.uid('i'),
          category: body.querySelector('#mItCat').value,
          name,
          unit: body.querySelector('#mItUnit').value,
          price: Math.max(0, parseFloat(body.querySelector('#mItPrice').value) || 0),
          plan: Math.max(0, parseFloat(body.querySelector('#mItPlan').value) || 0),
          completed: Math.max(0, parseFloat(body.querySelector('#mItComp').value) || 0),
          paid: Math.max(0, parseFloat(body.querySelector('#mItPaid').value) || 0),
          spent: Math.max(0, parseFloat(body.querySelector('#mItSpent').value) || 0),
          manualPercent: manualRaw === '' ? null : Math.max(0, parseFloat(manualRaw) || 0),
          materialId: body.querySelector('#mItMat').value,
          matPerUnit: Math.max(0, parseFloat(body.querySelector('#mItMatRate').value) || 0)
        };
        if (existing) {
          Object.assign(existing, obj);
        } else {
          state.items.push(obj);
        }
        save();
        closeModal();
        renderEstimate();
        toast(existing ? 'Позиция обновлена' : 'Позиция добавлена', 'success');
      };
      const delBtn = body.querySelector('#mItDeleteBtn');
      if (delBtn) {
        delBtn.onclick = () => {
          state.items = state.items.filter((x) => x.id !== existing.id);
          save();
          closeModal();
          renderEstimate();
          toast('Позиция удалена');
        };
      }
    });
  }

  function openPaymentModal(preselectItemId) {
    if (!state.items.length) return toast('Сначала добавьте позиции в смету', 'danger');
    const opts = state.items
      .map((i) => `<option value="${esc(i.id)}" ${i.id === preselectItemId ? 'selected' : ''}>${esc(i.name)}</option>`)
      .join('');
    openModal('Внести оплату или расход', `
      <div class="field"><label>Позиция сметы</label><select id="mPayItem" class="select">${opts}</select></div>
      <div class="form-grid-2">
        <div class="field">
          <label>Тип операции</label>
          <select id="mPayType" class="select">
            <option value="paid">Получено денег (+)</option>
            <option value="spent">Ушло в работу (−)</option>
          </select>
        </div>
        <div class="field"><label>Сумма (${esc(state.settings.currency)})</label><input type="number" step="100" id="mPaySum" class="input num" placeholder="10000" /></div>
      </div>
      <div class="btn-row" style="justify-content:flex-end;margin-top:8px">
        <button class="btn btn-sm" id="mPayCancel">Отмена</button>
        <button class="btn btn-primary btn-sm" id="mPaySave">Провести</button>
      </div>
    `, (body) => {
      body.querySelector('#mPayCancel').onclick = closeModal;
      body.querySelector('#mPaySave').onclick = () => {
        const it = state.items.find((x) => x.id === body.querySelector('#mPayItem').value);
        const type = body.querySelector('#mPayType').value;
        const sum = parseFloat(body.querySelector('#mPaySum').value) || 0;
        if (!it || sum <= 0) return toast('Введите сумму больше нуля', 'danger');
        it[type] = (Number(it[type]) || 0) + sum;
        save();
        closeModal();
        renderActiveTab();
        toast(type === 'paid' ? `Зачислено ${fmtMoney(sum)}` : `Списано ${fmtMoney(sum)}`, 'success');
      };
    });
  }

  // ============== TAB 3: FIELD REPORT (VOICE + PHOTO + GPS) ==============
  function renderReportTab() {
    const wBox = $('reportWorkerChips');
    if (!state.workers.some((w) => w.id === ui.selectedWorkerId) && state.workers[0]) {
      ui.selectedWorkerId = state.workers[0].id;
    }
    wBox.innerHTML =
      state.workers
        .map((w) => `<button type="button" class="chip amber ${ui.selectedWorkerId === w.id ? 'active' : ''}" data-wid="${esc(w.id)}">${esc(w.name)}</button>`)
        .join('') + `<button type="button" class="chip" id="repQuickAddWorker">+ Работник</button>`;
    wBox.querySelectorAll('[data-wid]').forEach((b) => {
      b.addEventListener('click', () => {
        ui.selectedWorkerId = b.dataset.wid;
        renderReportTab();
      });
    });
    const addW = $('repQuickAddWorker');
    if (addW) addW.onclick = () => openWorkerModal(null, () => renderReportTab());

    const sel = $('repWorkSelect');
    const prevVal = sel.value;
    sel.innerHTML = state.items.length
      ? state.items.map((it) => `<option value="${esc(it.id)}">${esc(it.name)} (${fmtMoney(it.price)}/${esc(it.unit)})</option>`).join('')
      : '<option value="">— сначала добавьте работы в смету —</option>';
    if (prevVal && state.items.some((x) => x.id === prevVal)) sel.value = prevVal;

    if (!$('repDate').value) {
      $('repDate').value = window.KvadratData.isoDateOffset(0);
    }

    updateGpsStrip();
    updateReportPreview();
  }

  function updateReportPreview() {
    const it = state.items.find((x) => x.id === $('repWorkSelect').value);
    const vol = parseFloat($('repVolume').value) || 0;
    const pctOverrideRaw = $('repProgressOverride').value.trim();
    const matBox = $('repMaterialImpact');

    if (!it) {
      $('repUnitLabel').textContent = 'ед.';
      $('repPreviewFormula').textContent = '—';
      $('repPreviewSum').textContent = fmtMoney(0);
      $('repPreviewProgress').textContent = 'Нет выбранной позиции';
      matBox.classList.add('hidden');
      return;
    }

    $('repUnitLabel').textContent = it.unit;
    let deltaVol = vol;
    let earnedNow = vol * it.price;
    if (pctOverrideRaw !== '') {
      const targetPct = Math.max(0, parseFloat(pctOverrideRaw) || 0);
      const targetVol = it.plan > 0 ? (it.plan * targetPct) / 100 : vol;
      deltaVol = Math.max(0, targetVol - it.completed);
      earnedNow = deltaVol * it.price;
    }

    $('repPreviewFormula').textContent = `${fmtNum(deltaVol)} ${it.unit} × ${fmtMoney(it.price)}`;
    $('repPreviewSum').textContent = `+ ${fmtMoney(earnedNow)}`;
    const newTotalVol = it.completed + deltaVol;
    const newPct = it.plan > 0 ? Math.round((newTotalVol / it.plan) * 100) : 0;
    $('repPreviewProgress').textContent = `Прогресс по позиции станет: ${fmtNum(newTotalVol)} / ${fmtNum(it.plan)} ${it.unit} (${newPct}%)`;
    $('repPreviewProgress').style.color = newPct > 100 ? '#FCA5A5' : '#CBD5E1';

    // Material preview
    if (it.materialId && it.matPerUnit > 0 && deltaVol > 0) {
      const mat = state.materials.find((m) => m.id === it.materialId);
      if (mat) {
        const needed = deltaVol * it.matPerUnit;
        const leftAfter = mat.stock - needed;
        matBox.classList.remove('hidden');
        matBox.innerHTML = `
          <strong>Автосписание материала:</strong> ${esc(mat.name)}<br/>
          Расход: <strong>−${fmtNum(needed)} ${esc(mat.unit)}</strong> •
          Остаток станет: <strong style="color:${leftAfter < 0 ? 'var(--danger)' : leftAfter <= mat.minStock ? 'var(--warning)' : 'var(--success)'}">${fmtNum(leftAfter)} ${esc(mat.unit)}</strong>
        `;
      } else {
        matBox.classList.add('hidden');
      }
    } else {
      matBox.classList.add('hidden');
    }
  }

  function updateGpsStrip() {
    const txt = $('gpsStatusText');
    const mapBtn = $('gpsOpenMapBtn');
    if (!ui.pendingGps) {
      txt.textContent = '📍 GPS ещё не зафиксирован';
      mapBtn.classList.add('hidden');
      return;
    }
    const { lat, lng, distanceMeters } = ui.pendingGps;
    const rad = Number(state.settings.siteRadius) || 200;
    let distStr = '';
    if (distanceMeters !== null) {
      distStr = distanceMeters <= rad ? ` • ✅ ${distanceMeters} м от объекта` : ` • ⚠️ ${distanceMeters} м (вне зоны!)`;
    }
    txt.textContent = `📍 ${lat.toFixed(5)}, ${lng.toFixed(5)}${distStr}`;
    mapBtn.classList.remove('hidden');
    mapBtn.onclick = () => window.open(`https://yandex.ru/maps/?pt=${lng},${lat}&z=16&l=map`, '_blank');
  }

  function requestGps() {
    return new Promise((resolve) => {
      if (!('geolocation' in navigator)) {
        toast('Геолокация не поддерживается браузером', 'danger');
        return resolve(null);
      }
      $('gpsStatusText').textContent = '📍 Определяем координаты...';
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          const accuracy = Math.round(pos.coords.accuracy || 0);
          let distanceMeters = null;
          if (state.settings.siteLat !== null && state.settings.siteLng !== null && state.settings.siteLat !== '' && state.settings.siteLng !== '') {
            distanceMeters = haversineMeters(lat, lng, Number(state.settings.siteLat), Number(state.settings.siteLng));
          }
          ui.pendingGps = { lat, lng, accuracy, distanceMeters };
          updateGpsStrip();
          resolve(ui.pendingGps);
        },
        () => {
          $('gpsStatusText').textContent = '📍 Не удалось получить GPS (разрешите доступ)';
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }
      );
    });
  }

  async function processPhotoFile(file) {
    if (!file) return;
    const gps = ui.pendingGps || (await requestGps());
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 1024;
        const scale = Math.min(1, maxW / img.width);
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);

        // Watermark engineering stamp
        const barH = Math.max(46, Math.round(h * 0.085));
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.fillRect(0, h - barH, w, barH);
        const worker = state.workers.find((x) => x.id === ui.selectedWorkerId);
        const dtStr = new Date().toLocaleString('ru-RU');
        const gpsStr = gps
          ? `GPS: ${gps.lat.toFixed(5)}, ${gps.lng.toFixed(5)}${gps.distanceMeters !== null ? ` (${gps.distanceMeters} м)` : ''}`
          : 'GPS: нет данных';
        ctx.fillStyle = '#FBBF24';
        ctx.font = `bold ${Math.max(13, Math.round(barH * 0.30))}px sans-serif`;
        ctx.fillText(`${state.settings.projectName} • ${worker ? worker.name : 'Работник'}`, 14, h - barH + Math.round(barH * 0.42));
        ctx.fillStyle = '#F8FAFC';
        ctx.font = `${Math.max(11, Math.round(barH * 0.25))}px monospace`;
        ctx.fillText(`${dtStr}   |   ${gpsStr}`, 14, h - Math.round(barH * 0.20));

        const dataUrl = canvas.toDataURL('image/jpeg', 0.76);
        ui.pendingPhotoDataUrl = dataUrl;
        $('photoPreviewImg').src = dataUrl;
        $('photoPreviewBox').classList.remove('hidden');
        $('aiPhotoResult').textContent = 'Фото готово со штампом времени и GPS.';
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  // Voice Recognition
  function toggleVoiceRecording() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      toast('Браузер не поддерживает диктовку напрямую — нажмите на микрофон на клавиатуре Android в поле текста.', 'info');
      $('voiceTranscript').focus();
      return;
    }

    if (ui.isRecording && ui.recognition) {
      ui.recognition.stop();
      return;
    }

    const rec = new SpeechRec();
    rec.lang = 'ru-RU';
    rec.interimResults = true;
    rec.continuous = false;
    ui.recognition = rec;

    const btn = $('voiceRecordBtn');
    const lbl = $('voiceRecordLabel');

    rec.onstart = () => {
      ui.isRecording = true;
      btn.classList.add('recording');
      lbl.textContent = 'Слушаю... Нажмите, чтобы остановить';
    };

    rec.onresult = (e) => {
      let text = '';
      for (let i = 0; i < e.results.length; i++) {
        text += e.results[i][0].transcript;
      }
      $('voiceTranscript').value = text.trim();
    };

    rec.onerror = (e) => {
      toast('Ошибка микрофона: ' + e.error, 'danger');
    };

    rec.onend = () => {
      ui.isRecording = false;
      btn.classList.remove('recording');
      lbl.textContent = 'Надиктовать работу голосом';
      if ($('voiceTranscript').value.trim()) {
        applyLocalParse();
      }
    };

    try {
      rec.start();
    } catch (err) {
      toast('Не удалось запустить микрофон', 'danger');
    }
  }

  function applyLocalParse() {
    const text = $('voiceTranscript').value.trim();
    const res = window.KvadratParser.parseLocalVoiceText(text, state);
    if (!res.ok) return toast(res.reason, 'danger');

    const msg = [];
    if (res.intent === 'payment' || res.intent === 'expense') {
      const label = res.intent === 'payment' ? 'получение денег' : 'расход';
      $('parseStatusMsg').innerHTML = `Похоже на <strong>${label}</strong> (${res.volume || 0} ${esc(state.settings.currency)}). <button class="link-btn" id="openPayFromVoice">Открыть форму оплаты</button>`;
      const lnk = $('openPayFromVoice');
      if (lnk) lnk.onclick = () => openPaymentModal(res.itemId || undefined);
      return;
    }

    if (res.workerId) {
      ui.selectedWorkerId = res.workerId;
      renderReportTab();
      msg.push(`работник: ${res.workerName}`);
    }
    if (res.itemId) {
      $('repWorkSelect').value = res.itemId;
      msg.push(`работа: ${res.itemName}`);
    }
    if (res.volume !== null) {
      $('repVolume').value = res.volume;
      $('repProgressOverride').value = '';
      msg.push(`объём: ${res.volume}`);
    } else if (res.percent !== null) {
      $('repProgressOverride').value = res.percent;
      msg.push(`готовность: ${res.percent}%`);
    }
    if (text && !$('repNote').value) {
      $('repNote').value = text.slice(0, 80);
    }
    updateReportPreview();
    $('parseStatusMsg').textContent = msg.length
      ? `Распознано → ${msg.join(' • ')}`
      : 'Не удалось точно сопоставить — выберите работу и объём вручную.';
    if (msg.length) toast('Поля заполнены из текста', 'success');
  }

  async function applyAiParse() {
    const text = $('voiceTranscript').value.trim();
    if (!text) return toast('Сначала введите или надиктуйте текст', 'danger');
    $('parseStatusMsg').textContent = '✨ Gemini разбирает фразу...';
    try {
      const r = await window.KvadratParser.parseWithGemini(text, state);
      if (r.workerId && state.workers.some((w) => w.id === r.workerId)) {
        ui.selectedWorkerId = r.workerId;
        renderReportTab();
      }
      if (r.itemId && state.items.some((i) => i.id === r.itemId)) {
        $('repWorkSelect').value = r.itemId;
      }
      if (r.volume !== null && r.volume !== undefined) {
        $('repVolume').value = r.volume;
        $('repProgressOverride').value = '';
      } else if (r.percent !== null && r.percent !== undefined) {
        $('repProgressOverride').value = r.percent;
      }
      if (r.note) $('repNote').value = r.note;
      updateReportPreview();
      $('parseStatusMsg').textContent = '✨ Gemini успешно заполнил поля — проверьте и сохраните.';
    } catch (e) {
      $('parseStatusMsg').textContent = 'Ошибка Gemini: ' + e.message;
      toast('Ошибка ИИ-разбора', 'danger');
    }
  }

  async function handleAiAnalyzePhoto() {
    if (!ui.pendingPhotoDataUrl) return toast('Сначала сделайте или выберите фото', 'danger');
    const it = state.items.find((x) => x.id === $('repWorkSelect').value);
    if (!(state.settings.geminiApiKey || '').trim()) {
      openModal('ИИ-анализ фото не настроен', `
        <p style="margin-top:0">Чтобы оценивать объём работы по фото автоматически, вставьте бесплатный или рабочий ключ <strong>Gemini API</strong> в разделе <strong>Ещё → ИИ-помощник</strong>.</p>
        <p class="muted">Либо воспользуйтесь встроенным калькулятором площади (Длина × Высота − проёмы) прямо сейчас — он работает без интернета и без ключа.</p>
        <div class="btn-row" style="justify-content:flex-end;margin-top:10px">
          <button class="btn btn-sm" id="aiGoCalcBtn">🧮 Открыть калькулятор</button>
          <button class="btn btn-primary btn-sm" id="aiGoSetBtn">Перейти в настройки</button>
        </div>
      `, (body) => {
        body.querySelector('#aiGoCalcBtn').onclick = () => { closeModal(); openAreaCalcModal(); };
        body.querySelector('#aiGoSetBtn').onclick = () => { closeModal(); switchTab('settings'); };
      });
      return;
    }

    $('aiPhotoResult').textContent = '✨ Gemini анализирует фото...';
    try {
      const r = await window.KvadratParser.analyzePhotoWithGemini(
        ui.pendingPhotoDataUrl,
        it,
        $('repNote').value.trim(),
        state
      );
      if (r.estimatedVolume !== null && r.estimatedVolume !== undefined) {
        $('repVolume').value = r.estimatedVolume;
        $('repProgressOverride').value = '';
        updateReportPreview();
      }
      $('aiPhotoResult').innerHTML = `<strong>Оценка ИИ (${esc(r.confidence || 'средняя')}):</strong> ${r.estimatedVolume ?? '—'} ${esc(r.unit || (it ? it.unit : ''))}. ${esc(r.comment || '')}`;
      toast('ИИ оценил объём — проверьте число перед сохранением!', 'success');
    } catch (e) {
      $('aiPhotoResult').textContent = 'Ошибка анализа фото: ' + e.message;
      toast('Не удалось проанализировать фото', 'danger');
    }
  }

  function openAreaCalcModal() {
    openModal('Калькулятор площади / объёма', `
      <div class="form-grid-2">
        <div class="field"><label>Длина / Ширина (м)</label><input type="number" step="0.01" id="calcL" class="input num" value="4.2" /></div>
        <div class="field"><label>Высота / Вторая сторона (м)</label><input type="number" step="0.01" id="calcH" class="input num" value="2.7" /></div>
      </div>
      <div class="form-grid-2">
        <div class="field"><label>Кол-во одинаковых зон</label><input type="number" step="1" id="calcCnt" class="input num" value="1" /></div>
        <div class="field"><label>Вычесть проёмы (м²)</label><input type="number" step="0.01" id="calcMinus" class="input num" value="0" /></div>
      </div>
      <div class="card" style="background:var(--surface-2);text-align:center;margin:8px 0">
        <div class="muted">Итоговый расчёт:</div>
        <div style="font-size:22px;font-weight:800;color:var(--primary)" class="num" id="calcOut">11.34</div>
      </div>
      <div class="btn-row" style="justify-content:flex-end">
        <button class="btn btn-sm" id="calcCancel">Отмена</button>
        <button class="btn btn-primary btn-sm" id="calcApply">Подставить в отчёт</button>
      </div>
    `, (body) => {
      const recalc = () => {
        const l = parseFloat(body.querySelector('#calcL').value) || 0;
        const h = parseFloat(body.querySelector('#calcH').value) || 0;
        const c = parseFloat(body.querySelector('#calcCnt').value) || 1;
        const m = parseFloat(body.querySelector('#calcMinus').value) || 0;
        const res = Math.max(0, l * h * c - m);
        body.querySelector('#calcOut').textContent = fmtNum(res);
        return Number(res.toFixed(2));
      };
      ['#calcL', '#calcH', '#calcCnt', '#calcMinus'].forEach((s) =>
        body.querySelector(s).addEventListener('input', recalc)
      );
      recalc();
      body.querySelector('#calcCancel').onclick = closeModal;
      body.querySelector('#calcApply').onclick = () => {
        $('repVolume').value = recalc();
        $('repProgressOverride').value = '';
        updateReportPreview();
        closeModal();
      };
    });
  }

  async function saveReport() {
    const it = state.items.find((x) => x.id === $('repWorkSelect').value);
    const worker = state.workers.find((x) => x.id === ui.selectedWorkerId);
    if (!it) return toast('Выберите вид работ из сметы', 'danger');
    if (!worker) return toast('Выберите работника', 'danger');

    let vol = parseFloat($('repVolume').value) || 0;
    const pctOverrideRaw = $('repProgressOverride').value.trim();
    if (pctOverrideRaw !== '') {
      const targetPct = Math.max(0, parseFloat(pctOverrideRaw) || 0);
      const targetVol = it.plan > 0 ? (it.plan * targetPct) / 100 : vol;
      vol = Math.max(0, Number((targetVol - it.completed).toFixed(2)));
    }
    if (vol <= 0) return toast('Укажите выполненный объём больше 0', 'danger');

    const dateVal = $('repDate').value || window.KvadratData.isoDateOffset(0);
    const noteVal = $('repNote').value.trim();
    const earned = Number((vol * it.price).toFixed(2));
    const reportId = window.KvadratData.uid('r');

    // Update estimate item
    it.completed = Number((it.completed + vol).toFixed(2));
    if (pctOverrideRaw !== '') {
      it.manualPercent = parseFloat(pctOverrideRaw);
    } else {
      it.manualPercent = null;
    }

    // Auto-deduct linked material
    let matUsed = null;
    if (it.materialId && it.matPerUnit > 0) {
      const mat = state.materials.find((m) => m.id === it.materialId);
      if (mat) {
        const amt = Number((vol * it.matPerUnit).toFixed(2));
        mat.stock = Number((mat.stock - amt).toFixed(2));
        matUsed = { materialId: mat.id, name: mat.name, amount: amt, unit: mat.unit };
      }
    }

    // Save photo in IndexedDB
    let hasPhoto = false;
    if (ui.pendingPhotoDataUrl) {
      hasPhoto = await window.KvadratDB.savePhoto(reportId, ui.pendingPhotoDataUrl);
    }

    const reportObj = {
      id: reportId,
      date: dateVal,
      timestamp: new Date().toISOString(),
      workerId: worker.id,
      workerName: worker.name,
      itemId: it.id,
      itemName: it.name,
      volume: vol,
      unit: it.unit,
      unitPrice: it.price,
      earned,
      progressOverride: pctOverrideRaw !== '' ? Number(pctOverrideRaw) : null,
      note: noteVal,
      gps: ui.pendingGps ? { ...ui.pendingGps } : null,
      hasPhoto,
      synced: false,
      matUsed
    };

    state.reports.unshift(reportObj);
    state.syncQueue.push({
      id: reportObj.id,
      timestamp: reportObj.timestamp,
      workerName: reportObj.workerName,
      itemName: reportObj.itemName,
      volume: reportObj.volume,
      unit: reportObj.unit,
      unitPrice: reportObj.unitPrice,
      earned: reportObj.earned,
      progressOverride: reportObj.progressOverride,
      gps: reportObj.gps,
      note: reportObj.note
    });
    save();

    // Check critical alerts & notify
    const alerts = window.KvadratAlerts.evaluateAlerts(state);
    const crit = alerts.find((a) => a.level === 'danger' && (a.title.includes(it.name) || (matUsed && a.title.includes(matUsed.name))));
    if (crit) {
      toast(`⚠️ ${crit.title}`, 'danger');
      window.KvadratAlerts.sendBrowserNotification(crit.title, crit.text);
    } else {
      toast(`Сохранено! +${fmtMoney(earned)} в смету`, 'success');
    }

    // Reset report inputs
    $('repVolume').value = '';
    $('repProgressOverride').value = '';
    $('repNote').value = '';
    $('voiceTranscript').value = '';
    $('parseStatusMsg').textContent = '';
    ui.pendingPhotoDataUrl = null;
    $('photoPreviewBox').classList.add('hidden');
    $('aiPhotoResult').textContent = '';
    updateReportPreview();

    // Attempt background sync if webhook configured & online
    if (state.settings.webhookUrl && navigator.onLine) {
      window.KvadratDB.flushSyncQueue(state).then((r) => {
        if (r.ok && r.count > 0) {
          updateHeaderAndAlerts();
          toast(`Синхронизировано с Google Таблицей (${r.count})`, 'success');
        }
      });
    }
  }

  // ============== TAB 4: STOCK / LOGS / WORKERS ==============
  function renderStockTab() {
    $('sub-materials').classList.toggle('hidden', ui.stockSub !== 'materials');
    $('sub-logs').classList.toggle('hidden', ui.stockSub !== 'logs');
    $('sub-workers').classList.toggle('hidden', ui.stockSub !== 'workers');

    if (ui.stockSub === 'materials') renderMaterials();
    else if (ui.stockSub === 'logs') renderLogs();
    else renderWorkers();
  }

  function renderMaterials() {
    const box = $('materialsList');
    if (!state.materials.length) {
      box.innerHTML = '<div class="empty-state">Склад пуст. Добавьте материалы и привяжите их к позициям сметы.</div>';
      return;
    }
    box.innerHTML = state.materials
      .map((m) => {
        const isEmpty = m.stock <= 0;
        const isLow = m.stock <= m.minStock && !isEmpty;
        const linked = state.items.filter((i) => i.materialId === m.id).map((i) => i.name).join(', ');
        return `
          <div class="stat-row" style="align-items:flex-start;padding:10px 0">
            <div style="flex:1;padding-right:8px">
              <strong>${esc(m.name)}</strong>
              ${isEmpty ? '<span class="tag red">Нет</span>' : isLow ? '<span class="tag amber">Мало</span>' : '<span class="tag green">Норма</span>'}
              <div class="muted">Минимум: ${fmtNum(m.minStock)} ${esc(m.unit)} • Цена: ${fmtMoney(m.price)}/${esc(m.unit)}</div>
              ${linked ? `<div class="muted">Привязка: ${esc(linked)}</div>` : ''}
            </div>
            <div style="text-align:right">
              <div class="num" style="font-size:15px;font-weight:800;color:${isEmpty ? 'var(--danger)' : isLow ? 'var(--warning)' : 'var(--text)'}">${fmtNum(m.stock)} ${esc(m.unit)}</div>
              <div class="btn-row" style="justify-content:flex-end;margin-top:4px">
                <button class="btn btn-sm" data-mat-plus="${esc(m.id)}">+ Приход</button>
                <button class="btn btn-sm" data-mat-edit="${esc(m.id)}">✎</button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');
    box.querySelectorAll('[data-mat-plus]').forEach((b) =>
      b.addEventListener('click', () => openMaterialAdjustModal(b.dataset.matPlus))
    );
    box.querySelectorAll('[data-mat-edit]').forEach((b) =>
      b.addEventListener('click', () => openMaterialModal(b.dataset.matEdit))
    );
  }

  function openMaterialAdjustModal(matId) {
    const m = state.materials.find((x) => x.id === matId);
    if (!m) return;
    openModal(`Движение: ${m.name}`, `
      <p class="muted" style="margin-top:0">Текущий остаток: <strong>${fmtNum(m.stock)} ${esc(m.unit)}</strong></p>
      <div class="form-grid-2">
        <div class="field">
          <label>Операция</label>
          <select id="mAdjType" class="select">
            <option value="in">Приход (+)</option>
            <option value="out">Списание (−)</option>
          </select>
        </div>
        <div class="field"><label>Количество (${esc(m.unit)})</label><input type="number" step="0.1" id="mAdjQty" class="input num" placeholder="10" /></div>
      </div>
      <div class="btn-row" style="justify-content:flex-end;margin-top:8px">
        <button class="btn btn-sm" id="mAdjCancel">Отмена</button>
        <button class="btn btn-primary btn-sm" id="mAdjSave">Применить</button>
      </div>
    `, (body) => {
      body.querySelector('#mAdjCancel').onclick = closeModal;
      body.querySelector('#mAdjSave').onclick = () => {
        const qty = parseFloat(body.querySelector('#mAdjQty').value) || 0;
        if (qty <= 0) return toast('Введите количество > 0', 'danger');
        const dir = body.querySelector('#mAdjType').value === 'in' ? 1 : -1;
        m.stock = Number((m.stock + dir * qty).toFixed(2));
        save();
        closeModal();
        renderMaterials();
        toast('Остаток обновлён', 'success');
      };
    });
  }

  function openMaterialModal(matId) {
    const existing = matId ? state.materials.find((x) => x.id === matId) : null;
    const m = existing || { name: '', unit: 'кг', stock: 0, minStock: 10, price: 0 };
    openModal(existing ? 'Изменить материал' : 'Новый материал', `
      <div class="field"><label>Наименование</label><input id="mMatName" class="input" value="${esc(m.name)}" placeholder="Например: Клей плиточный" /></div>
      <div class="form-grid-2">
        <div class="field"><label>Ед. изм.</label><input id="mMatUnit" class="input" value="${esc(m.unit)}" placeholder="кг, л, меш, м²" /></div>
        <div class="field"><label>Цена за ед.</label><input type="number" step="1" id="mMatPrice" class="input num" value="${m.price}" /></div>
      </div>
      <div class="form-grid-2">
        <div class="field"><label>Остаток сейчас</label><input type="number" step="0.1" id="mMatStock" class="input num" value="${m.stock}" /></div>
        <div class="field"><label>Порог уведомления</label><input type="number" step="0.1" id="mMatMin" class="input num" value="${m.minStock}" /></div>
      </div>
      <div class="btn-row" style="justify-content:space-between;margin-top:8px">
        ${existing ? '<button class="btn btn-danger btn-sm" id="mMatDel">Удалить</button>' : '<span></span>'}
        <div class="btn-row">
          <button class="btn btn-sm" id="mMatCancel">Отмена</button>
          <button class="btn btn-primary btn-sm" id="mMatSave">Сохранить</button>
        </div>
      </div>
    `, (body) => {
      body.querySelector('#mMatCancel').onclick = closeModal;
      body.querySelector('#mMatSave').onclick = () => {
        const name = body.querySelector('#mMatName').value.trim();
        if (!name) return toast('Укажите название материала', 'danger');
        const obj = {
          id: existing ? existing.id : window.KvadratData.uid('m'),
          name,
          unit: body.querySelector('#mMatUnit').value.trim() || 'шт',
          price: Math.max(0, parseFloat(body.querySelector('#mMatPrice').value) || 0),
          stock: parseFloat(body.querySelector('#mMatStock').value) || 0,
          minStock: Math.max(0, parseFloat(body.querySelector('#mMatMin').value) || 0)
        };
        if (existing) Object.assign(existing, obj);
        else state.materials.push(obj);
        save();
        closeModal();
        renderMaterials();
        toast('Материал сохранён', 'success');
      };
      const del = body.querySelector('#mMatDel');
      if (del) {
        del.onclick = () => {
          state.materials = state.materials.filter((x) => x.id !== existing.id);
          state.items.forEach((it) => { if (it.materialId === existing.id) { it.materialId = ''; it.matPerUnit = 0; } });
          save();
          closeModal();
          renderMaterials();
          toast('Материал удалён');
        };
      }
    });
  }

  function renderLogItemHtml(r) {
    const t = r.timestamp ? new Date(r.timestamp).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '';
    const rad = Number(state.settings.siteRadius) || 200;
    const outOfZone = r.gps && r.gps.distanceMeters !== null && r.gps.distanceMeters > rad;
    const thumb = r.hasPhoto
      ? `<img class="log-thumb" data-photo-id="${esc(r.id)}" alt="Фото" src="" />`
      : `<div class="log-thumb-placeholder">📝</div>`;
    return `
      <div class="log-item">
        ${thumb}
        <div class="log-body">
          <div class="log-title">
            <span>${esc(r.itemName)}</span>
            <span class="log-sum">+${fmtMoney(r.earned)}</span>
          </div>
          <div class="log-meta">
            <strong>${esc(r.workerName)}</strong> • ${fmtNum(r.volume)} ${esc(r.unit)} • ${esc(r.date)} ${t}
          </div>
          ${r.note ? `<div class="log-meta">${esc(r.note)}</div>` : ''}
          <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:4px;align-items:center">
            <span class="tag ${r.synced ? 'green' : 'amber'}">${r.synced ? 'Синхр.' : 'Локально'}</span>
            ${r.gps ? `<button class="link-btn" data-map-lat="${r.gps.lat}" data-map-lng="${r.gps.lng}">${outOfZone ? '⚠️ Вне зоны' : '📍 GPS'}${r.gps.distanceMeters !== null ? ` (${r.gps.distanceMeters}м)` : ''}</button>` : ''}
            ${r.matUsed ? `<span class="tag">−${fmtNum(r.matUsed.amount)} ${esc(r.matUsed.unit)}</span>` : ''}
            <button class="link-btn" style="color:var(--danger);margin-left:auto" data-del-log="${esc(r.id)}">Откатить</button>
          </div>
        </div>
      </div>
    `;
  }

  function bindLogItemEvents(container) {
    container.querySelectorAll('[data-photo-id]').forEach(async (img) => {
      const id = img.dataset.photoId;
      const dataUrl = await window.KvadratDB.getPhoto(id);
      if (dataUrl) {
        img.src = dataUrl;
        img.onclick = () => openModal('Фотоотчёт (со штампом GPS)', `<img class="photo-full-img" src="${dataUrl}" alt="Фотоотчёт" />`);
      } else {
        img.replaceWith(Object.assign(document.createElement('div'), { className: 'log-thumb-placeholder', textContent: '📷' }));
      }
    });
    container.querySelectorAll('[data-map-lat]').forEach((btn) => {
      btn.onclick = () => window.open(`https://yandex.ru/maps/?pt=${btn.dataset.mapLng},${btn.dataset.mapLat}&z=16&l=map`, '_blank');
    });
    container.querySelectorAll('[data-del-log]').forEach((btn) => {
      btn.onclick = () => rollbackReport(btn.dataset.delLog);
    });
  }

  async function rollbackReport(reportId) {
    const idx = state.reports.findIndex((r) => r.id === reportId);
    if (idx < 0) return;
    if (!confirm('Удалить отчёт и откатить выполненный объём и списанный материал обратно?')) return;
    const r = state.reports[idx];
    const it = state.items.find((i) => i.id === r.itemId);
    if (it) {
      it.completed = Math.max(0, Number((it.completed - r.volume).toFixed(2)));
      it.manualPercent = null;
    }
    if (r.matUsed) {
      const m = state.materials.find((x) => x.id === r.matUsed.materialId);
      if (m) m.stock = Number((m.stock + r.matUsed.amount).toFixed(2));
    }
    state.reports.splice(idx, 1);
    state.syncQueue = state.syncQueue.filter((q) => q.id !== reportId);
    await window.KvadratDB.deletePhoto(reportId);
    save();
    renderActiveTab();
    toast('Отчёт удалён, смета и склад откачены');
  }

  function renderLogs() {
    const wf = $('logFilterWorker');
    wf.innerHTML = `<option value="">Все работники</option>` + state.workers
      .map((w) => `<option value="${esc(w.id)}" ${ui.logFilterWorker === w.id ? 'selected' : ''}>${esc(w.name)}</option>`)
      .join('');
    $('logFilterDate').value = ui.logFilterDate;

    const filtered = state.reports
      .filter((r) => (!ui.logFilterWorker || r.workerId === ui.logFilterWorker) && (!ui.logFilterDate || r.date === ui.logFilterDate))
      .sort((a, b) => (b.timestamp || b.date).localeCompare(a.timestamp || a.date));

    const box = $('allLogsList');
    if (!filtered.length) {
      box.innerHTML = '<div class="empty-state">Записей по выбранному фильтру нет.</div>';
    } else {
      box.innerHTML = filtered.map(renderLogItemHtml).join('');
      bindLogItemEvents(box);
    }
  }

  function renderWorkers() {
    const box = $('workersList');
    if (!state.workers.length) {
      box.innerHTML = '<div class="empty-state">Добавьте работников бригады.</div>';
      return;
    }
    const todayStr = window.KvadratData.isoDateOffset(0);
    box.innerHTML = state.workers
      .map((w) => {
        const logs = state.reports.filter((r) => r.workerId === w.id);
        const totalEarn = logs.reduce((s, r) => s + (Number(r.earned) || 0), 0);
        const todayEarn = logs.filter((r) => r.date === todayStr).reduce((s, r) => s + (Number(r.earned) || 0), 0);
        return `
          <div class="stat-row" style="padding:10px 0;align-items:flex-start">
            <div>
              <strong>${esc(w.name)}</strong>
              <div class="muted">${esc(w.role || 'Мастер')} ${w.phone ? '• ' + esc(w.phone) : ''}</div>
              <div class="muted">Отчётов: ${logs.length} • Сегодня: ${fmtMoney(todayEarn)} • Всего: ${fmtMoney(totalEarn)}</div>
            </div>
            <button class="btn btn-sm" data-edit-worker="${esc(w.id)}">✎</button>
          </div>
        `;
      })
      .join('');
    box.querySelectorAll('[data-edit-worker]').forEach((b) =>
      b.addEventListener('click', () => openWorkerModal(b.dataset.editWorker, () => renderWorkers()))
    );
  }

  function openWorkerModal(workerId, onDone) {
    const existing = workerId ? state.workers.find((x) => x.id === workerId) : null;
    const w = existing || { name: '', role: '', phone: '', sharePct: 70 };
    openModal(existing ? 'Редактировать работника' : 'Новый работник', `
      <div class="field"><label>Имя и фамилия</label><input id="mWName" class="input" value="${esc(w.name)}" placeholder="Например: Алексей Иванов" /></div>
      <div class="form-grid-2">
        <div class="field"><label>Специальность</label><input id="mWRole" class="input" value="${esc(w.role)}" placeholder="Плиточник" /></div>
        <div class="field"><label>Телефон</label><input id="mWPhone" class="input" value="${esc(w.phone)}" placeholder="+7 900 ..." /></div>
      </div>
      <div class="btn-row" style="justify-content:space-between;margin-top:8px">
        ${existing ? '<button class="btn btn-danger btn-sm" id="mWDel">Удалить</button>' : '<span></span>'}
        <div class="btn-row">
          <button class="btn btn-sm" id="mWCancel">Отмена</button>
          <button class="btn btn-primary btn-sm" id="mWSave">Сохранить</button>
        </div>
      </div>
    `, (body) => {
      body.querySelector('#mWCancel').onclick = closeModal;
      body.querySelector('#mWSave').onclick = () => {
        const name = body.querySelector('#mWName').value.trim();
        if (!name) return toast('Введите имя работника', 'danger');
        const obj = {
          id: existing ? existing.id : window.KvadratData.uid('w'),
          name,
          role: body.querySelector('#mWRole').value.trim(),
          phone: body.querySelector('#mWPhone').value.trim(),
          sharePct: w.sharePct || 70
        };
        if (existing) Object.assign(existing, obj);
        else {
          state.workers.push(obj);
          ui.selectedWorkerId = obj.id;
        }
        save();
        closeModal();
        if (typeof onDone === 'function') onDone();
        toast('Работник сохранён', 'success');
      };
      const del = body.querySelector('#mWDel');
      if (del) {
        del.onclick = () => {
          if (state.workers.length <= 1) return toast('Нельзя удалить последнего работника', 'danger');
          state.workers = state.workers.filter((x) => x.id !== existing.id);
          save();
          closeModal();
          if (typeof onDone === 'function') onDone();
          toast('Работник удалён');
        };
      }
    });
  }

  // ============== TAB 5: SETTINGS ==============
  function renderSettings() {
    const s = state.settings;
    $('setProjectName').value = s.projectName || '';
    $('setCurrency').value = s.currency || '₽';
    $('setWarnThreshold').value = s.warnThreshold || 85;
    $('setDarkTheme').checked = Boolean(s.darkTheme);
    $('setSiteLat').value = s.siteLat ?? '';
    $('setSiteLng').value = s.siteLng ?? '';
    $('setSiteRadius').value = s.siteRadius || 200;
    $('setGeminiKey').value = s.geminiApiKey || '';
    $('setGeminiModel').value = s.geminiModel || 'gemini-2.5-flash';
    $('setWebhookUrl').value = s.webhookUrl || '';
    $('settingsQueueCount').textContent = String(state.syncQueue.length);
  }

  function openAlertsModal() {
    const alerts = window.KvadratAlerts.evaluateAlerts(state);
    if (!alerts.length) {
      openModal('Контроль лимитов', '<div class="empty-state">✅ Всё в порядке: превышений сметы, дефицита материалов и нарушений геозоны нет.</div>');
      return;
    }
    openModal(`Уведомления (${alerts.length})`, alerts.map((a) => `
      <div class="alert-banner ${a.level}">
        <div><strong>${esc(a.title)}</strong><span>${esc(a.text)}</span></div>
      </div>
    `).join(''));
  }

  // Import CSV/Excel handler
  async function handleImportEstimateFile(file) {
    if (!file) return;
    const res = await window.KvadratExcel.importFile(file);
    if (!res.ok) return toast(res.reason, 'danger');
    if (!res.items.length) return toast('В файле не найдены строки работ', 'danger');

    openModal(`Найдено позиций: ${res.items.length}`, `
      <p class="muted" style="margin-top:0">Проверьте первые строки и выберите режим загрузки:</p>
      <div class="card" style="background:var(--surface-2);padding:8px;max-height:180px;overflow-y:auto">
        ${res.items.slice(0, 8).map((i) => `<div class="stat-row"><span>${esc(i.name)}</span><strong class="num">${fmtNum(i.plan)} ${esc(i.unit)} × ${fmtMoney(i.price)}</strong></div>`).join('')}
        ${res.items.length > 8 ? `<div class="muted" style="padding-top:6px">...и ещё ${res.items.length - 8} поз.</div>` : ''}
      </div>
      <div class="btn-row" style="justify-content:flex-end;margin-top:10px">
        <button class="btn btn-sm" id="impAppend">Добавить к смете</button>
        <button class="btn btn-primary btn-sm" id="impReplace">Заменить смету</button>
      </div>
    `, (body) => {
      body.querySelector('#impAppend').onclick = () => {
        state.items.push(...res.items);
        save(); closeModal(); renderEstimate();
        toast(`Добавлено ${res.items.length} позиций`, 'success');
      };
      body.querySelector('#impReplace').onclick = () => {
        state.items = res.items;
        save(); closeModal(); renderEstimate();
        toast(`Смета заменена (${res.items.length} позиций)`, 'success');
      };
    });
  }

  // ============== EVENT BINDINGS ==============
  function bindEvents() {
    document.querySelectorAll('.nav-btn').forEach((b) =>
      b.addEventListener('click', () => switchTab(b.dataset.tab))
    );
    $('alertsBtn').onclick = openAlertsModal;
    $('syncQueueBtn').onclick = async () => {
      const r = await window.KvadratDB.flushSyncQueue(state);
      updateHeaderAndAlerts();
      toast(r.ok ? `Отправлено записей: ${r.count}` : r.reason, r.ok ? 'success' : 'danger');
    };

    // Dashboard
    $('quickReportBtn').onclick = () => switchTab('report');
    $('gotoLogsBtn').onclick = () => { ui.stockSub = 'logs'; switchTab('stock'); };
    document.querySelectorAll('#chartPeriodSeg .seg-btn').forEach((b) =>
      b.addEventListener('click', () => {
        document.querySelectorAll('#chartPeriodSeg .seg-btn').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        ui.chartDays = Number(b.dataset.days);
        renderDashboard();
      })
    );

    // Estimate
    $('estSearch').addEventListener('input', (e) => { ui.estSearch = e.target.value; renderEstimate(); });
    document.querySelectorAll('#estViewSeg .seg-btn').forEach((b) =>
      b.addEventListener('click', () => {
        document.querySelectorAll('#estViewSeg .seg-btn').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        ui.estView = b.dataset.view;
        renderEstimate();
      })
    );
    $('addWorkBtn').onclick = () => openItemModal(null);
    $('addPaymentQuickBtn').onclick = () => openPaymentModal(null);
    $('exportEstBtn').onclick = () => { window.KvadratExcel.exportEstimateCSV(state); toast('Смета экспортирована в CSV', 'success'); };
    $('importExcelBtn').onclick = () => $('importFileInput').click();
    $('importFileInput').onchange = (e) => { handleImportEstimateFile(e.target.files[0]); e.target.value = ''; };

    // Report tab
    $('voiceRecordBtn').onclick = toggleVoiceRecording;
    $('parseTextBtn').onclick = applyLocalParse;
    $('parseAiBtn').onclick = applyAiParse;
    $('takePhotoBtn').onclick = () => $('cameraInput').click();
    $('pickPhotoBtn').onclick = () => $('galleryInput').click();
    $('cameraInput').onchange = (e) => { processPhotoFile(e.target.files[0]); e.target.value = ''; };
    $('galleryInput').onchange = (e) => { processPhotoFile(e.target.files[0]); e.target.value = ''; };
    $('refreshGpsBtn').onclick = requestGps;
    $('removePhotoBtn').onclick = () => {
      ui.pendingPhotoDataUrl = null;
      $('photoPreviewBox').classList.add('hidden');
      $('aiPhotoResult').textContent = '';
    };
    $('aiAnalyzePhotoBtn').onclick = handleAiAnalyzePhoto;
    $('openAreaCalcBtn').onclick = openAreaCalcModal;
    $('openAreaCalcBtn2').onclick = openAreaCalcModal;
    $('repWorkSelect').onchange = updateReportPreview;
    $('repVolume').oninput = () => { if ($('repVolume').value) $('repProgressOverride').value = ''; updateReportPreview(); };
    $('repProgressOverride').oninput = updateReportPreview;
    $('saveReportBtn').onclick = saveReport;

    // Stock tab
    document.querySelectorAll('#stockSubSeg .seg-btn').forEach((b) =>
      b.addEventListener('click', () => {
        document.querySelectorAll('#stockSubSeg .seg-btn').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        ui.stockSub = b.dataset.sub;
        renderStockTab();
      })
    );
    $('addMaterialBtn').onclick = () => openMaterialModal(null);
    $('addWorkerBtn').onclick = () => openWorkerModal(null, () => renderWorkers());
    $('exportLogsBtn').onclick = () => { window.KvadratExcel.exportLogsCSV(state); toast('Отчёты выгружены в CSV', 'success'); };
    $('logFilterWorker').onchange = (e) => { ui.logFilterWorker = e.target.value; renderLogs(); };
    $('logFilterDate').onchange = (e) => { ui.logFilterDate = e.target.value; renderLogs(); };

    // Settings
    $('setDarkTheme').onchange = (e) => { state.settings.darkTheme = e.target.checked; applyTheme(); save(); };
    $('saveProjectSettingsBtn').onclick = () => {
      state.settings.projectName = $('setProjectName').value.trim() || 'Мой объект';
      state.settings.currency = $('setCurrency').value;
      state.settings.warnThreshold = Math.min(100, Math.max(50, Number($('setWarnThreshold').value) || 85));
      save();
      toast('Настройки объекта сохранены', 'success');
    };
    $('setCurrentGpsSiteBtn').onclick = async () => {
      const gps = await requestGps();
      if (gps) {
        $('setSiteLat').value = gps.lat.toFixed(6);
        $('setSiteLng').value = gps.lng.toFixed(6);
        toast('Координаты получены — нажмите «Сохранить геозону»', 'success');
      }
    };
    $('saveGeoBtn').onclick = () => {
      const lat = $('setSiteLat').value.trim();
      const lng = $('setSiteLng').value.trim();
      state.settings.siteLat = lat === '' ? null : parseFloat(lat);
      state.settings.siteLng = lng === '' ? null : parseFloat(lng);
      state.settings.siteRadius = Math.max(20, parseInt($('setSiteRadius').value, 10) || 200);
      save();
      toast('Геозона объекта сохранена', 'success');
    };
    $('saveAiSettingsBtn').onclick = () => {
      state.settings.geminiApiKey = $('setGeminiKey').value.trim();
      state.settings.geminiModel = $('setGeminiModel').value.trim() || 'gemini-2.5-flash';
      save();
      toast('Настройки Gemini сохранены локально', 'success');
    };
    $('testAiBtn').onclick = async () => {
      const tempSettings = {
        geminiApiKey: $('setGeminiKey').value.trim(),
        geminiModel: $('setGeminiModel').value.trim() || 'gemini-2.5-flash'
      };
      $('aiTestResult').textContent = 'Проверка соединения...';
      try {
        const resp = await window.KvadratParser.testGeminiKey(tempSettings);
        $('aiTestResult').textContent = `✅ Связь работает! Ответ модели: ${resp}`;
      } catch (e) {
        $('aiTestResult').textContent = `❌ Ошибка: ${e.message}`;
      }
    };
    $('saveWebhookBtn').onclick = () => {
      state.settings.webhookUrl = $('setWebhookUrl').value.trim();
      save();
      toast('URL синхронизации сохранён', 'success');
    };
    $('flushQueueBtn').onclick = async () => {
      $('syncStatusMsg').textContent = 'Отправка...';
      const r = await window.KvadratDB.flushSyncQueue(state);
      updateHeaderAndAlerts();
      $('syncStatusMsg').textContent = r.ok ? `✅ Отправлено записей: ${r.count}` : `⚠️ ${r.reason}`;
      renderLogs();
    };
    $('enableNotifBtn').onclick = async () => {
      if (!('Notification' in window)) return toast('Браузер не поддерживает системные уведомления', 'danger');
      const perm = await Notification.requestPermission();
      toast(perm === 'granted' ? 'Уведомления включены!' : 'Разрешение не выдано', perm === 'granted' ? 'success' : 'danger');
    };
    $('exportBackupBtn').onclick = () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `kvadrat-backup-${window.KvadratData.isoDateOffset(0)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1200);
      toast('JSON-бэкап сохранён', 'success');
    };
    $('importBackupBtn').onclick = () => $('importBackupInput').click();
    $('importBackupInput').onchange = async (e) => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        if (!Array.isArray(parsed.items)) throw new Error('Неверный формат файла');
        Object.assign(state, window.KvadratData.createEmptyState(), parsed);
        save(); applyTheme(); renderActiveTab();
        toast('Резервная копия восстановлена!', 'success');
      } catch (err) {
        toast('Ошибка чтения бэкапа: ' + err.message, 'danger');
      }
    };
    $('resetDemoBtn').onclick = async () => {
      if (!confirm('Заменить текущие данные демонстрационным объектом?')) return;
      await window.KvadratDB.clearPhotos();
      Object.assign(state, window.KvadratData.createDemoState());
      save(); applyTheme(); renderActiveTab();
      toast('Загружен демо-объект', 'success');
    };
    $('wipeAllBtn').onclick = async () => {
      if (!confirm('Удалить всю смету, материалы и отчёты без возможности восстановления?')) return;
      await window.KvadratDB.clearPhotos();
      Object.assign(state, window.KvadratData.createEmptyState());
      save(); applyTheme(); renderActiveTab();
      toast('Все данные очищены');
    };

    // Modal close
    $('modalCloseBtn').onclick = closeModal;
    $('modalBackdrop').addEventListener('click', (e) => {
      if (e.target === $('modalBackdrop')) closeModal();
    });

    // Online / offline auto-sync
    window.addEventListener('online', () => {
      updateNetworkBadge();
      if (state.settings.webhookUrl && state.syncQueue.length > 0) {
        window.KvadratDB.flushSyncQueue(state).then((r) => {
          if (r.ok && r.count > 0) {
            updateHeaderAndAlerts();
            toast(`Сеть появилась — отправлено записей: ${r.count}`, 'success');
          }
        });
      }
    });
    window.addEventListener('offline', updateNetworkBadge);
  }

  // Init
  applyTheme();
  updateNetworkBadge();
  bindEvents();
  renderDashboard();

  // Register Service Worker for offline PWA (skip on file://)
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
})();
