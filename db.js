(function () {
  const STORAGE_KEY = 'kvadrat_state_v1';
  const IDB_NAME = 'kvadrat_photos_db';
  const IDB_STORE = 'photos';
  let idbPromise = null;

  function openPhotoDB() {
    if (idbPromise) return idbPromise;
    idbPromise = new Promise((resolve) => {
      if (!('indexedDB' in window)) {
        resolve(null);
        return;
      }
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    });
    return idbPromise;
  }

  async function savePhoto(reportId, dataUrl) {
    const db = await openPhotoDB();
    if (!db || !dataUrl) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(dataUrl, reportId);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (e) {
        resolve(false);
      }
    });
  }

  async function getPhoto(reportId) {
    const db = await openPhotoDB();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(reportId);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    });
  }

  async function deletePhoto(reportId) {
    const db = await openPhotoDB();
    if (!db) return;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(reportId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch (e) {
        resolve();
      }
    });
  }

  async function clearPhotos() {
    const db = await openPhotoDB();
    if (!db) return;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch (e) {
        resolve();
      }
    });
  }

  const OLD_DEMO_PROJECT = 'ЖК Северный, кв. 42 (демо)';

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const empty = window.KvadratData.createEmptyState();
        saveState(empty);
        return empty;
      }
      const parsed = JSON.parse(raw);
      if (parsed && parsed.settings && parsed.settings.projectName === OLD_DEMO_PROJECT) {
        const empty = window.KvadratData.createEmptyState();
        saveState(empty);
        clearPhotos();
        return empty;
      }
      const base = window.KvadratData.createEmptyState();
      return {
        ...base,
        ...parsed,
        settings: { ...base.settings, ...(parsed.settings || {}) },
        workers: Array.isArray(parsed.workers) ? parsed.workers : base.workers,
        items: Array.isArray(parsed.items) ? parsed.items : [],
        materials: Array.isArray(parsed.materials) ? parsed.materials : [],
        reports: Array.isArray(parsed.reports) ? parsed.reports : [],
        syncQueue: Array.isArray(parsed.syncQueue) ? parsed.syncQueue : []
      };
    } catch (e) {
      const empty = window.KvadratData.createEmptyState();
      saveState(empty);
      return empty;
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      console.error('Ошибка сохранения localStorage:', e);
      return false;
    }
  }

  function computeItemMetrics(item) {
    const price = Number(item.price) || 0;
    const plan = Number(item.plan) || 0;
    const completed = Number(item.completed) || 0;
    const paid = Number(item.paid) || 0;
    const spent = Number(item.spent) || 0;
    const planSum = price * plan;
    let earned = price * completed;
    let pct = plan > 0 ? (completed / plan) * 100 : (completed > 0 ? 100 : 0);

    if (item.manualPercent !== null && item.manualPercent !== undefined && item.manualPercent !== '') {
      const mp = Number(item.manualPercent);
      if (!Number.isNaN(mp) && mp >= 0) {
        pct = mp;
        earned = planSum * (mp / 100);
      }
    }

    const balance = paid - spent;
    const debt = earned - paid;
    return { planSum, earned, paid, spent, balance, debt, pct };
  }

  function computeTotals(state) {
    const todayStr = window.KvadratData.isoDateOffset(0);
    let planSum = 0, earned = 0, paid = 0, spent = 0;
    for (const it of state.items) {
      const m = computeItemMetrics(it);
      planSum += m.planSum;
      earned += m.earned;
      paid += m.paid;
      spent += m.spent;
    }
    let todayEarned = 0;
    let todayCount = 0;
    for (const r of state.reports) {
      if (r.date === todayStr) {
        todayEarned += Number(r.earned) || 0;
        todayCount += 1;
      }
    }
    return {
      planSum,
      earned,
      paid,
      spent,
      balance: paid - spent,
      debt: earned - paid,
      workPct: planSum > 0 ? (earned / planSum) * 100 : 0,
      paidPct: earned > 0 ? (paid / earned) * 100 : 0,
      spentPct: paid > 0 ? (spent / paid) * 100 : 0,
      todayEarned,
      todayCount
    };
  }

  async function flushSyncQueue(state) {
    const url = (state.settings.webhookUrl || '').trim();
    if (!url) return { ok: false, reason: 'Не указан Webhook URL Google Таблицы' };
    if (!navigator.onLine) return { ok: false, reason: 'Нет интернета — данные ждут в очереди' };
    if (!state.syncQueue.length) return { ok: true, count: 0, reason: 'Очередь пуста' };

    const recordsToSend = state.syncQueue.slice();
    const payload = {
      projectName: state.settings.projectName,
      sentAt: new Date().toISOString(),
      records: recordsToSend,
      estimate: state.items
    };

    try {
      // Apps Script accepts text/plain cleanly without triggering CORS preflight issues
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        return { ok: false, reason: `HTTP ${res.status}` };
      }
      const sentIds = new Set(recordsToSend.map((r) => r.id));
      state.syncQueue = state.syncQueue.filter((r) => !sentIds.has(r.id));
      for (const rep of state.reports) {
        if (sentIds.has(rep.id)) rep.synced = true;
      }
      saveState(state);
      return { ok: true, count: recordsToSend.length };
    } catch (err) {
      return { ok: false, reason: err.message || 'Ошибка сети при отправке' };
    }
  }

  window.KvadratDB = {
    loadState,
    saveState,
    savePhoto,
    getPhoto,
    deletePhoto,
    clearPhotos,
    computeItemMetrics,
    computeTotals,
    flushSyncQueue
  };
})();
