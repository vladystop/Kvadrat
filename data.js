(function () {
  function isoDateOffset(daysAgo) {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  const CATEGORIES = ['Все', 'Демонтаж', 'Черновые', 'Отделка', 'Электрика', 'Сантехника', 'Прочее'];
  const UNITS = ['м²', 'м.п.', 'шт', 'м³', 'точка', 'кг', 'усл'];

  function createEmptyState() {
    return {
      version: 1,
      settings: {
        projectName: 'Новый объект',
        currency: '₽',
        warnThreshold: 85,
        darkTheme: false,
        siteLat: null,
        siteLng: null,
        siteRadius: 200,
        geminiApiKey: '',
        geminiModel: 'gemini-2.5-flash',
        webhookUrl: ''
      },
      workers: [
        { id: 'w1', name: 'Прораб (я)', role: 'Управление', phone: '', sharePct: 100 }
      ],
      items: [],
      materials: [],
      reports: [],
      syncQueue: []
    };
  }

  window.KvadratData = {
    CATEGORIES,
    UNITS,
    uid,
    isoDateOffset,
    createEmptyState
  };
})();
