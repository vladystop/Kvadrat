(function () {
  function isoDateOffset(daysAgo) {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function isoTimestampOffset(daysAgo, hour, minute) {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    d.setHours(hour, minute, 0, 0);
    return d.toISOString();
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

  function createDemoState() {
    return {
      version: 1,
      settings: {
        projectName: 'ЖК Северный, кв. 42 (демо)',
        currency: '₽',
        warnThreshold: 85,
        darkTheme: false,
        siteLat: 55.7558,
        siteLng: 37.6173,
        siteRadius: 250,
        geminiApiKey: '',
        geminiModel: 'gemini-2.5-flash',
        webhookUrl: ''
      },
      workers: [
        { id: 'w1', name: 'Алексей Иванов', role: 'Плиточник', phone: '+7 900 111-22-33', sharePct: 70 },
        { id: 'w2', name: 'Дмитрий Петров', role: 'Штукатур-маляр', phone: '+7 900 444-55-66', sharePct: 65 },
        { id: 'w3', name: 'Сергей Соколов', role: 'Электрик / Сантехник', phone: '+7 900 777-88-99', sharePct: 70 }
      ],
      materials: [
        { id: 'm1', name: 'Штукатурка гипсовая (30 кг)', unit: 'кг', stock: 420, minStock: 180, price: 22 },
        { id: 'm2', name: 'Клей плиточный C1/C2', unit: 'кг', stock: 95, minStock: 60, price: 34 },
        { id: 'm3', name: 'Грунтовка глубокого проникн.', unit: 'л', stock: 18, minStock: 10, price: 140 },
        { id: 'm4', name: 'Шпаклёвка финишная полимерная', unit: 'кг', stock: 110, minStock: 40, price: 48 },
        { id: 'm5', name: 'Краска интерьерная матовая', unit: 'л', stock: 35, minStock: 10, price: 520 },
        { id: 'm6', name: 'Кабель ВВГнг 3×2.5 + гофра', unit: 'м.п.', stock: 75, minStock: 40, price: 115 },
        { id: 'm7', name: 'Керамогранит 60×60 (пол)', unit: 'м²', stock: 18, minStock: 6, price: 1950 }
      ],
      items: [
        { id: 'i1', category: 'Демонтаж', name: 'Демонтаж старых перегородок', unit: 'м²', price: 450, plan: 28, completed: 28, paid: 12600, spent: 9200, manualPercent: null, materialId: '', matPerUnit: 0 },
        { id: 'i2', category: 'Черновые', name: 'Штукатурка стен по маякам', unit: 'м²', price: 680, plan: 145, completed: 128, paid: 60000, spent: 44000, manualPercent: null, materialId: 'm1', matPerUnit: 12 },
        { id: 'i3', category: 'Черновые', name: 'Стяжка пола полусухая', unit: 'м²', price: 750, plan: 74, completed: 74, paid: 55500, spent: 38000, manualPercent: null, materialId: '', matPerUnit: 0 },
        { id: 'i4', category: 'Черновые', name: 'Грунтовка стен глубокого проникновения', unit: 'м²', price: 120, plan: 190, completed: 110, paid: 10000, spent: 4800, manualPercent: null, materialId: 'm3', matPerUnit: 0.2 },
        { id: 'i5', category: 'Отделка', name: 'Шпаклёвка стен под покраску', unit: 'м²', price: 520, plan: 145, completed: 48, paid: 20000, spent: 14500, manualPercent: null, materialId: 'm4', matPerUnit: 1.5 },
        { id: 'i6', category: 'Отделка', name: 'Укладка керамической плитки (пол)', unit: 'м²', price: 1850, plan: 26, completed: 12, paid: 22000, spent: 14000, manualPercent: null, materialId: 'm2', matPerUnit: 5 },
        { id: 'i7', category: 'Отделка', name: 'Укладка плитки (стены санузел)', unit: 'м²', price: 2100, plan: 34, completed: 8, paid: 15000, spent: 9500, manualPercent: null, materialId: 'm2', matPerUnit: 4.5 },
        { id: 'i8', category: 'Отделка', name: 'Покраска стен в 2 слоя', unit: 'м²', price: 420, plan: 145, completed: 0, paid: 0, spent: 0, manualPercent: null, materialId: 'm5', matPerUnit: 0.25 },
        { id: 'i9', category: 'Отделка', name: 'Укладка ламината', unit: 'м²', price: 550, plan: 48, completed: 0, paid: 0, spent: 0, manualPercent: null, materialId: '', matPerUnit: 0 },
        { id: 'i10', category: 'Электрика', name: 'Монтаж электроточек (подрозетники)', unit: 'точка', price: 1100, plan: 42, completed: 30, paid: 30000, spent: 19500, manualPercent: null, materialId: '', matPerUnit: 0 },
        { id: 'i11', category: 'Электрика', name: 'Прокладка кабеля в гофре', unit: 'м.п.', price: 180, plan: 210, completed: 165, paid: 25000, spent: 14200, manualPercent: null, materialId: 'm6', matPerUnit: 1.05 },
        { id: 'i12', category: 'Сантехника', name: 'Разводка труб водоснабжения', unit: 'точка', price: 2800, plan: 10, completed: 7, paid: 16000, spent: 11500, manualPercent: null, materialId: '', matPerUnit: 0 }
      ],
      reports: [
        {
          id: 'r1', date: isoDateOffset(5), timestamp: isoTimestampOffset(5, 16, 40),
          workerId: 'w2', workerName: 'Дмитрий Петров', itemId: 'i2', itemName: 'Штукатурка стен по маякам',
          volume: 32, unit: 'м²', unitPrice: 680, earned: 21760, note: 'Гостиная, длинная стена',
          gps: { lat: 55.7559, lng: 37.6174, accuracy: 12, distanceMeters: 13 }, hasPhoto: false, synced: true,
          matUsed: { materialId: 'm1', name: 'Штукатурка гипсовая (30 кг)', amount: 384, unit: 'кг' }
        },
        {
          id: 'r2', date: isoDateOffset(4), timestamp: isoTimestampOffset(4, 17, 15),
          workerId: 'w3', workerName: 'Сергей Соколов', itemId: 'i11', itemName: 'Прокладка кабеля в гофре',
          volume: 65, unit: 'м.п.', unitPrice: 180, earned: 11700, note: 'Потолочные трассы кухня/коридор',
          gps: { lat: 55.7557, lng: 37.6172, accuracy: 15, distanceMeters: 13 }, hasPhoto: false, synced: true,
          matUsed: { materialId: 'm6', name: 'Кабель ВВГнг 3×2.5 + гофра', amount: 68.25, unit: 'м.п.' }
        },
        {
          id: 'r3', date: isoDateOffset(3), timestamp: isoTimestampOffset(3, 18, 5),
          workerId: 'w1', workerName: 'Алексей Иванов', itemId: 'i6', itemName: 'Укладка керамической плитки (пол)',
          volume: 8, unit: 'м²', unitPrice: 1850, earned: 14800, note: 'Кухня, раскладка со смещением',
          gps: { lat: 55.7558, lng: 37.6175, accuracy: 9, distanceMeters: 12 }, hasPhoto: false, synced: true,
          matUsed: { materialId: 'm2', name: 'Клей плиточный C1/C2', amount: 40, unit: 'кг' }
        },
        {
          id: 'r4', date: isoDateOffset(2), timestamp: isoTimestampOffset(2, 16, 20),
          workerId: 'w2', workerName: 'Дмитрий Петров', itemId: 'i5', itemName: 'Шпаклёвка стен под покраску',
          volume: 28, unit: 'м²', unitPrice: 520, earned: 14560, note: 'Спальня, первый слой',
          gps: { lat: 55.7560, lng: 37.6171, accuracy: 14, distanceMeters: 26 }, hasPhoto: false, synced: true,
          matUsed: { materialId: 'm4', name: 'Шпаклёвка финишная полимерная', amount: 42, unit: 'кг' }
        },
        {
          id: 'r5', date: isoDateOffset(1), timestamp: isoTimestampOffset(1, 17, 50),
          workerId: 'w3', workerName: 'Сергей Соколов', itemId: 'i10', itemName: 'Монтаж электроточек (подрозетники)',
          volume: 10, unit: 'точка', unitPrice: 1100, earned: 11000, note: 'Блоки розеток у ТВ и кухни',
          gps: { lat: 55.7558, lng: 37.6173, accuracy: 10, distanceMeters: 4 }, hasPhoto: false, synced: true,
          matUsed: null
        },
        {
          id: 'r6', date: isoDateOffset(0), timestamp: isoTimestampOffset(0, 14, 10),
          workerId: 'w1', workerName: 'Алексей Иванов', itemId: 'i7', itemName: 'Укладка плитки (стены санузел)',
          volume: 8, unit: 'м²', unitPrice: 2100, earned: 16800, note: 'Санузел, две стены до потолка',
          gps: { lat: 55.7559, lng: 37.6172, accuracy: 8, distanceMeters: 13 }, hasPhoto: false, synced: true,
          matUsed: { materialId: 'm2', name: 'Клей плиточный C1/C2', amount: 36, unit: 'кг' }
        },
        {
          id: 'r7', date: isoDateOffset(0), timestamp: isoTimestampOffset(0, 16, 30),
          workerId: 'w2', workerName: 'Дмитрий Петров', itemId: 'i2', itemName: 'Штукатурка стен по маякам',
          volume: 16, unit: 'м²', unitPrice: 680, earned: 10880, note: 'Коридор и откосы',
          gps: { lat: 55.7558, lng: 37.6174, accuracy: 11, distanceMeters: 6 }, hasPhoto: false, synced: false,
          matUsed: { materialId: 'm1', name: 'Штукатурка гипсовая (30 кг)', amount: 192, unit: 'кг' }
        }
      ],
      syncQueue: []
    };
  }

  window.KvadratData = {
    CATEGORIES,
    UNITS,
    uid,
    isoDateOffset,
    createEmptyState,
    createDemoState
  };
})();
