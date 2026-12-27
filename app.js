(() => {
  'use strict';

  const STORAGE_KEY = 'freshkeep_items_v1';
  const SHOPPING_LIST_KEY = 'freshkeep_shopping_list_v1';
  const SETTINGS_KEY = 'freshkeep_settings_v1';
  const IST_TZ = 'Asia/Kolkata';

  // --- Date & IST Helpers ---
  function getISTNowParts() {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: IST_TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    });
    const parts = Object.fromEntries(fmt.formatToParts(new Date()).map((p) => [p.type, p.value]));
    return {
      year: Number(parts.year),
      month: Number(parts.month),
      day: Number(parts.day),
      hour: Number(parts.hour === '24' ? 0 : parts.hour),
      minute: Number(parts.minute),
      second: Number(parts.second),
      dateStr: `${parts.year}-${parts.month}-${parts.day}`
    };
  }

  function todayIST() {
    return getISTNowParts().dateStr;
  }

  function parseDateStr(str) {
    const [y, m, d] = (str || todayIST()).split('-').map(Number);
    return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  }

  function formatDateStr(dateObj) {
    const y = dateObj.getUTCFullYear();
    const m = String(dateObj.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function addDays(dateStr, days) {
    const d = parseDateStr(dateStr);
    d.setUTCDate(d.getUTCDate() + days);
    return formatDateStr(d);
  }

  function diffDays(startStr, endStr) {
    const ms = parseDateStr(endStr).getTime() - parseDateStr(startStr).getTime();
    return Math.round(ms / 86400000);
  }

  function formatPrettyDate(dateStr) {
    if (!dateStr) return '—';
    const d = parseDateStr(dateStr);
    return d.toLocaleDateString('en-IN', {
      timeZone: 'UTC',
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  }

  function formatShortDate(dateStr) {
    if (!dateStr) return '—';
    const d = parseDateStr(dateStr);
    return d.toLocaleDateString('en-IN', {
      timeZone: 'UTC',
      day: 'numeric',
      month: 'short'
    });
  }

  function formatTime12(hhmm) {
    const [hStr, mStr] = (hhmm || '10:00').split(':');
    let h = Number(hStr);
    const m = mStr || '00';
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return `${h}:${m} ${ampm}`;
  }

  // --- 1/4 Expiry Automation Engine ---
  function computeSchedule(item) {
    const start = item.startDate || item.addedDate || todayIST();
    const expiry = item.expiryDate;
    const today = todayIST();

    const totalDays = Math.max(1, diffDays(start, expiry));
    const daysLeft = diffDays(today, expiry);
    const rawInterval = totalDays / 4;
    const intervalDays = Math.max(1, Math.round(rawInterval));

    // Generate repeating notification dates starting intervalDays after startDate through expiryDate
    const dates = [];
    let cursor = intervalDays;
    while (cursor <= totalDays) {
      const triggerDate = addDays(start, cursor);
      dates.push(triggerDate);
      cursor += intervalDays;
    }
    if (!dates.length || dates[dates.length - 1] !== expiry) {
      if (daysLeft >= 0) dates.push(expiry);
    }

    const nowParts = getISTNowParts();
    const [notifyH, notifyM] = (state.settings.notifyTime || '10:00').split(':').map(Number);
    const pastNotifyTimeToday = nowParts.hour > notifyH || (nowParts.hour === notifyH && nowParts.minute >= notifyM);

    let nextDate = null;
    for (const d of dates) {
      if (d > today || (d === today && !pastNotifyTimeToday)) {
        nextDate = d;
        break;
      }
    }

    const isDueToday = dates.includes(today);

    let status = 'fresh';
    if (daysLeft < 0) status = 'expired';
    else if (daysLeft <= 1) status = 'urgent';
    else if (daysLeft <= 3) status = 'soon';

    const elapsed = Math.max(0, Math.min(totalDays, totalDays - Math.max(0, daysLeft)));
    const pctRemaining = totalDays > 0 ? Math.max(0, Math.min(100, Math.round((Math.max(0, daysLeft) / totalDays) * 100))) : 0;

    return {
      start,
      expiry,
      totalDays,
      daysLeft,
      rawInterval,
      intervalDays,
      dates,
      nextDate,
      isDueToday,
      status,
      elapsed,
      pctRemaining
    };
  }

  function intervalLabel(intervalDays) {
    if (intervalDays === 1) return 'Daily';
    return `Every ${intervalDays} days`;
  }

  // --- Sample Starter Data (uses crisp generated images) ---
  function buildSampleItems() {
    const t = todayIST();
    return [
      {
        id: 'sample-milk',
        name: 'Fresh Glass Bottle Milk',
        image: 'assets/milk.jpg',
        emoji: '🥛',
        addedDate: t,
        startDate: t,
        mfgProvided: false,
        expiryDate: addDays(t, 4),
        reminderEnabled: true,
        source: 'sample'
      },
      {
        id: 'sample-yogurt',
        name: 'Greek Yogurt',
        image: 'assets/yogurt.jpg',
        emoji: '🥣',
        addedDate: t,
        startDate: t,
        mfgProvided: false,
        expiryDate: addDays(t, 16),
        reminderEnabled: true,
        source: 'sample'
      },
      {
        id: 'sample-spinach',
        name: 'Organic Baby Spinach',
        image: 'assets/spinach.jpg',
        emoji: '🥬',
        addedDate: t,
        startDate: t,
        mfgProvided: false,
        expiryDate: addDays(t, 6),
        reminderEnabled: true,
        source: 'sample'
      },
      {
        id: 'sample-bread',
        name: 'Whole Wheat Sourdough',
        image: 'assets/bread.jpg',
        emoji: '🍞',
        addedDate: t,
        startDate: t,
        mfgProvided: false,
        expiryDate: addDays(t, 8),
        reminderEnabled: true,
        source: 'sample'
      }
    ];
  }

  // --- State ---
  const state = {
    items: [],
    shoppingList: [],
    shoppingListCloudLoaded: false,
    settings: {
      notifyTime: '10:00',
      geminiApiKey: '',
      supabaseUrl: '',
      supabaseAnonKey: ''
    },
    view: 'pantry',
    filter: 'all',
    search: '',
    expandedId: null,
    expandedBatchesId: null,
    editingNameId: null,
    capturedImageDataUrl: '',
    liveStream: null,
    supabase: null,
    realtimeChannel: null
  };

  function getRuntimeConfig() {
    const cfg = (typeof window !== 'undefined' && window.FRESHKEEP_CONFIG) || {};
    const rawUrl = (state.settings.supabaseUrl || cfg.SUPABASE_URL || '').trim();
    return {
      supabaseUrl: rawUrl.replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, ''),
      supabaseAnonKey: (state.settings.supabaseAnonKey || cfg.SUPABASE_ANON_KEY || '').trim()
    };
  }

  function loadState() {
    try {
      const savedSettings = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
      if (savedSettings && typeof savedSettings === 'object') {
        state.settings = { ...state.settings, ...savedSettings };
      }
    } catch (_) {}

    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (Array.isArray(saved)) {
        state.items = saved;
      } else {
        state.items = buildSampleItems();
        saveItems();
      }
    } catch (_) {
      state.items = buildSampleItems();
    }

    try {
      const savedList = JSON.parse(localStorage.getItem(SHOPPING_LIST_KEY) || '[]');
      const legacyList = Array.isArray(savedList) ? savedList.filter((entry) => entry && entry.key && entry.name) : [];
      const legacyKeys = new Set(legacyList.map((entry) => entry.key));
      let migrated = false;
      state.items.forEach((item) => {
        if (!item.shoppingList && legacyKeys.has(itemNameKey(item.name))) {
          item.shoppingList = true;
          migrated = true;
        }
      });
      if (migrated) saveItems();
    } catch (_) {
      // A damaged old list is rebuilt from synced grocery records below.
    }
    rebuildShoppingListFromItems();
  }

  function saveItems() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.items));
    } catch (err) {
      showToast('Storage almost full — try removing old large photos.');
    }
  }

  function saveSettings() {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings));
  }

  function rebuildShoppingListFromItems() {
    const entries = new Map();
    state.shoppingList.filter((entry) => entry.standalone === true).forEach((entry) => entries.set(entry.key, entry));
    state.items.filter((item) => item.shoppingList === true).forEach((item) => {
      const key = itemNameKey(item.name);
      if (!key) return;
      const entry = entries.get(key) || {
        key,
        name: String(item.name || '').trim(),
        addedAt: item.closedDate || item.addedDate || todayIST(),
        source: 'manual'
      };
      if (item.disposition === 'used') entry.source = 'used';
      entries.set(key, entry);
    });
    state.shoppingList = Array.from(entries.values());
    try { localStorage.setItem(SHOPPING_LIST_KEY, JSON.stringify(state.shoppingList)); } catch (_) {}
  }

  function addToShoppingList(name) {
    const key = itemNameKey(name);
    if (!key || state.shoppingList.some((entry) => entry.key === key)) return false;
    const matches = state.items.filter((item) => itemNameKey(item.name) === key);
    if (!matches.length) return false;
    matches.forEach((item) => {
      item.shoppingList = true;
    });
    saveItems();
    rebuildShoppingListFromItems();
    matches.forEach(cloudUpsertItem);
    renderShoppingListButton();
    return true;
  }

  function addStandaloneShoppingListItem(name) {
    const cleanName = String(name || '').trim().replace(/\s+/g, ' ');
    const key = itemNameKey(cleanName);
    if (!key || state.shoppingList.some((entry) => entry.key === key)) return false;
    if (state.items.some((item) => itemNameKey(item.name) === key)) return addToShoppingList(cleanName);
    const id = `shopping-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const entry = { id, key, name: cleanName, addedAt: todayIST(), source: 'manual', standalone: true };
    state.shoppingList.push(entry);
    try { localStorage.setItem(SHOPPING_LIST_KEY, JSON.stringify(state.shoppingList)); } catch (_) {}
    renderShoppingListButton();
    cloudUpsertShoppingListItem(entry);
    return true;
  }

  function removeFromShoppingList(key) {
    const standaloneEntries = state.shoppingList.filter((entry) => entry.key === key && entry.standalone === true);
    const matches = state.items.filter((item) => itemNameKey(item.name) === key && item.shoppingList === true);
    matches.forEach((item) => { item.shoppingList = false; });
    state.shoppingList = state.shoppingList.filter((entry) => entry.key !== key || entry.standalone !== true);
    saveItems();
    rebuildShoppingListFromItems();
    matches.forEach(cloudUpsertItem);
    standaloneEntries.forEach((entry) => cloudDeleteShoppingListItem(entry.id));
    renderShoppingListButton();
    renderShoppingList();
  }

  function upsertStandaloneShoppingState(row) {
    const key = itemNameKey(row.name);
    if (!key) return;
    const entry = { id: row.id, key, name: row.name, addedAt: row.added_date || todayIST(), source: 'manual', standalone: true };
    state.shoppingList = state.shoppingList.filter((existing) => existing.key !== key || existing.standalone !== true);
    state.shoppingList.push(entry);
  }

  function renderShoppingListButton() {
    const count = document.getElementById('shopping-list-count');
    const button = document.getElementById('nav-shopping-mobile');
    const desktopCount = document.getElementById('shopping-list-desktop-count');
    const label = `Open shopping list, ${state.shoppingList.length} ${state.shoppingList.length === 1 ? 'item' : 'items'}`;
    if (count) {
      count.textContent = state.shoppingList.length;
      count.classList.toggle('hidden', state.shoppingList.length === 0);
    }
    if (desktopCount) {
      desktopCount.textContent = state.shoppingList.length;
      desktopCount.classList.toggle('hidden', state.shoppingList.length === 0);
    }
    if (button) button.setAttribute('aria-label', label);
    const desktopButton = document.getElementById('open-shopping-list-desktop-btn');
    if (desktopButton) desktopButton.setAttribute('aria-label', label);
  }

  function renderShoppingList() {
    const container = document.getElementById('shopping-list-items');
    if (!container) return;
    rebuildShoppingListFromItems();
    renderShoppingListButton();
    if (!state.shoppingList.length) {
      container.innerHTML = '<div class="shopping-list-empty"><span aria-hidden="true">✓</span><strong>Your list is clear</strong><p>Add pantry items with the cart button when you need to restock.</p></div>';
      return;
    }
    container.innerHTML = state.shoppingList.map((entry) => `
      <label class="shopping-list-item">
        <input type="checkbox" data-shopping-ordered="${escapeHtml(entry.key)}" aria-label="Mark ${escapeHtml(entry.name)} as ordered and remove it" />
        <span class="shopping-list-item-name">${escapeHtml(entry.name)}</span>
        ${entry.source === 'used' ? '<span class="shopping-list-reason">Used</span>' : ''}
      </label>
    `).join('');
  }

  // --- Supabase Cloud Sync (Laptop <-> Phone) ---
  function setSyncStatus(mode, label) {
    const pill = document.getElementById('sync-status-pill');
    const text = document.getElementById('sync-status-text');
    if (!pill || !text) return;
    pill.className = 'sync-pill' + (mode && mode !== 'local' ? ` ${mode}` : '');
    text.textContent = label;
    pill.setAttribute('aria-label', mode === 'syncing' ? 'Syncing now' : `${label}. Tap to sync now`);
  }

  function itemToCloudRow(item) {
    return {
      id: item.id,
      name: item.name,
      image_url: item.image || '',
      emoji: item.emoji || '🛒',
      added_date: item.addedDate || todayIST(),
      start_date: item.startDate || item.addedDate || todayIST(),
      mfg_provided: Boolean(item.mfgProvided),
      expiry_date: item.expiryDate,
      reminder_enabled: item.reminderEnabled !== false,
      pack_status: item.packStatus === 'sealed' ? 'sealed' : 'opened',
      quantity: item.quantity == null ? 1 : Math.max(0, Math.trunc(Number(item.quantity) || 0)),
      initial_quantity: item.initialQuantity == null ? (item.quantity == null ? 1 : Math.max(0, Math.trunc(Number(item.quantity) || 0))) : Math.max(0, Math.trunc(Number(item.initialQuantity) || 0)),
      disposition: ['active', 'used', 'thrown'].includes(item.disposition) ? item.disposition : 'active',
      closed_date: item.closedDate || null,
      shopping_list: item.shoppingList === true,
      source: item.source || 'photo',
      updated_at: new Date().toISOString()
    };
  }

  function cloudRowToItem(row) {
    return {
      id: row.id,
      name: row.name,
      image: row.image_url || '',
      emoji: row.emoji || '🛒',
      addedDate: row.added_date || todayIST(),
      startDate: row.start_date || row.added_date || todayIST(),
      mfgProvided: Boolean(row.mfg_provided),
      expiryDate: row.expiry_date,
      reminderEnabled: row.reminder_enabled !== false,
      packStatus: row.pack_status === 'sealed' ? 'sealed' : 'opened',
      quantity: row.quantity == null ? 1 : Math.max(0, Math.trunc(Number(row.quantity) || 0)),
      initialQuantity: row.initial_quantity == null ? (row.quantity == null ? 1 : Math.max(0, Math.trunc(Number(row.quantity) || 0))) : Math.max(0, Math.trunc(Number(row.initial_quantity) || 0)),
      disposition: ['active', 'used', 'thrown'].includes(row.disposition) ? row.disposition : 'active',
      closedDate: row.closed_date || null,
      shoppingList: row.shopping_list === true,
      source: row.source || 'cloud'
    };
  }

  function dataUrlToBlob(dataUrl) {
    const [header, b64] = dataUrl.split(',');
    const mime = (header.match(/:(.*?);/) || [])[1] || 'image/jpeg';
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  }

  async function cloudUploadPhotoIfNeeded(item) {
    if (!state.supabase || !item.image || !item.image.startsWith('data:image/')) {
      return item.image || '';
    }
    try {
      const path = `${item.id}.jpg`;
      const blob = dataUrlToBlob(item.image);
      const { error } = await state.supabase.storage
        .from('grocery-photos')
        .upload(path, blob, { contentType: blob.type, upsert: true });
      if (error) return item.image;
      const { data } = state.supabase.storage.from('grocery-photos').getPublicUrl(path);
      return data?.publicUrl ? `${data.publicUrl}?v=${Date.now()}` : item.image;
    } catch (_) {
      return item.image;
    }
  }

  async function cloudUpsertItem(item) {
    if (!state.supabase) return;
    try {
      setSyncStatus('syncing', 'Syncing…');
      const finalUrl = await cloudUploadPhotoIfNeeded(item);
      if (finalUrl && finalUrl !== item.image) {
        item.image = finalUrl;
        saveItems();
      }
      const { error } = await state.supabase.from('groceries').upsert(itemToCloudRow(item));
      if (error) throw error;
      setSyncStatus('synced', 'Synced');
    } catch (err) {
      console.warn('Supabase upsert failed:', err);
      setSyncStatus('error', 'Sync err');
    }
  }

  async function cloudUpsertShoppingListItem(entry) {
    if (!state.supabase || !entry?.standalone) return;
    try {
      const { error } = await state.supabase.from('shopping_list_items').upsert({
        id: entry.id,
        name: entry.name,
        added_date: entry.addedAt || todayIST(),
        updated_at: new Date().toISOString()
      });
      if (error) throw error;
    } catch (err) {
      console.warn('Shopping list sync failed:', err);
      setSyncStatus('error', 'Sync err');
    }
  }

  async function cloudDeleteShoppingListItem(id) {
    if (!state.supabase || !id) return;
    try {
      const { error } = await state.supabase.from('shopping_list_items').delete().eq('id', id);
      if (error) throw error;
    } catch (err) {
      console.warn('Shopping list delete sync failed:', err);
      setSyncStatus('error', 'Sync err');
    }
  }

  async function cloudPullShoppingListItems() {
    if (!state.supabase) return false;
    const { data, error } = await state.supabase.from('shopping_list_items').select('*').order('added_date', { ascending: true });
    if (error) throw error;
    const localEntries = state.shoppingList.filter((entry) => entry.standalone === true);
    const remoteIds = new Set((data || []).map((row) => row.id));
    state.shoppingList = state.shoppingList.filter((entry) => entry.standalone !== true);
    (data || []).forEach(upsertStandaloneShoppingState);
    if (!state.shoppingListCloudLoaded) {
      const unsyncedLocalEntries = localEntries.filter((entry) => !remoteIds.has(entry.id));
      unsyncedLocalEntries.forEach((entry) => {
        state.shoppingList.push(entry);
        cloudUpsertShoppingListItem(entry);
      });
    }
    state.shoppingListCloudLoaded = true;
    rebuildShoppingListFromItems();
    renderShoppingListButton();
    renderShoppingList();
    return true;
  }

  async function cloudDeleteItem(id) {
    if (!state.supabase) return;
    try {
      setSyncStatus('syncing', 'Syncing…');
      const { error } = await state.supabase.from('groceries').delete().eq('id', id);
      if (error) throw error;
      state.supabase.storage.from('grocery-photos').remove([`${id}.jpg`]).catch(() => {});
      setSyncStatus('synced', 'Synced');
    } catch (err) {
      console.warn('Supabase delete failed:', err);
      setSyncStatus('error', 'Sync err');
    }
  }

  async function cloudClearAll() {
    if (!state.supabase) return;
    try {
      setSyncStatus('syncing', 'Syncing…');
      const ids = state.items.map((i) => i.id);
      const { error } = await state.supabase.from('groceries').delete().neq('id', '');
      if (error) throw error;
      if (ids.length) {
        state.supabase.storage.from('grocery-photos').remove(ids.map((id) => `${id}.jpg`)).catch(() => {});
      }
      setSyncStatus('synced', 'Synced');
    } catch (err) {
      console.warn('Supabase clear failed:', err);
      setSyncStatus('error', 'Sync err');
    }
  }

  async function cloudPullAll(pushIfEmpty = false) {
    if (!state.supabase) return false;
    try {
      setSyncStatus('syncing', 'Syncing…');
      const { data, error } = await state.supabase
        .from('groceries')
        .select('*')
        .order('expiry_date', { ascending: true });
      if (error) throw error;

      if (data && data.length > 0) {
        const localShoppingKeys = new Set(state.items.filter((item) => item.shoppingList === true).map((item) => itemNameKey(item.name)));
        state.items = data.map(cloudRowToItem);
        state.items.forEach((item) => {
          if (localShoppingKeys.has(itemNameKey(item.name))) item.shoppingList = true;
        });
        saveItems();
        state.items.filter((item) => item.shoppingList === true).forEach(cloudUpsertItem);
        renderPantry();
        renderScheduleView();
      } else if (pushIfEmpty && state.items.length > 0) {
        for (const item of state.items) {
          await cloudUpsertItem(item);
        }
      }
      setSyncStatus('synced', 'Synced');
      return true;
    } catch (err) {
      console.warn('Supabase pull failed:', err);
      setSyncStatus('error', 'Sync err');
      return false;
    }
  }

  function cloudSubscribeRealtime() {
    if (!state.supabase) return;
    if (state.realtimeChannel) {
      state.supabase.removeChannel(state.realtimeChannel);
      state.realtimeChannel = null;
    }
    state.realtimeChannel = state.supabase
      .channel('freshkeep-groceries-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'groceries' }, (payload) => {
        if (payload.eventType === 'DELETE') {
          const id = payload.old?.id;
          if (!id) return;
          state.items = state.items.filter((i) => i.id !== id);
        } else if (payload.new) {
          const updated = cloudRowToItem(payload.new);
          const idx = state.items.findIndex((i) => i.id === updated.id);
          if (idx >= 0) state.items[idx] = updated;
          else state.items.unshift(updated);
        }
        saveItems();
        renderPantry();
        renderScheduleView();
        setSyncStatus('synced', 'Synced');
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'shopping_list_items' }, (payload) => {
        if (payload.eventType === 'DELETE') {
          const id = payload.old?.id;
          state.shoppingList = state.shoppingList.filter((entry) => entry.id !== id || entry.standalone !== true);
        } else if (payload.new) {
          upsertStandaloneShoppingState(payload.new);
        }
        rebuildShoppingListFromItems();
        renderShoppingListButton();
        renderShoppingList();
        setSyncStatus('synced', 'Synced');
      })
      .subscribe();
  }

  async function initCloudSync(interactive = false) {
    const { supabaseUrl, supabaseAnonKey } = getRuntimeConfig();
    if (!supabaseUrl || !supabaseAnonKey) {
      state.supabase = null;
      setSyncStatus('local', 'Local');
      if (interactive) showToast('Enter Supabase URL and Anon Key to enable cloud sync.');
      return false;
    }
    if (!window.supabase || !window.supabase.createClient) {
      setSyncStatus('error', 'SDK offline');
      if (interactive) showToast('Supabase SDK unavailable (check internet connection).');
      return false;
    }
    try {
      state.supabase = window.supabase.createClient(supabaseUrl, supabaseAnonKey);
      const ok = await cloudPullAll(true);
      if (ok) {
        try {
          await cloudPullShoppingListItems();
        } catch (err) {
          console.warn('Shopping list table is not ready:', err);
          if (interactive) showToast('Run the latest supabase/schema.sql to sync shopping list items.');
        }
        cloudSubscribeRealtime();
        if (interactive) showToast('Connected! Laptop & phone are now synced live.');
      } else if (interactive) {
        showToast('Could not connect — check URL, key, and supabase/schema.sql.');
      }
      return ok;
    } catch (err) {
      console.warn('Supabase init failed:', err);
      setSyncStatus('error', 'Sync err');
      if (interactive) showToast('Invalid Supabase URL or Anon Key.');
      return false;
    }
  }

  // --- Toast helper ---
  function showToast(message) {
    const container = document.getElementById('toast-container');
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<span class="toast-dot"></span><span>${escapeHtml(message)}</span>`;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(-8px)';
      el.style.transition = 'all 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, 3200);
  }

  function showUndoToast(message, onUndo, onExpire, duration = 5000) {
    const container = document.getElementById('toast-container');
    const el = document.createElement('div');
    el.className = 'toast undo-toast';
    const label = document.createElement('span');
    label.className = 'toast-message';
    label.textContent = message;
    const undo = document.createElement('button');
    undo.type = 'button';
    undo.className = 'toast-undo-btn';
    undo.textContent = 'Undo';
    container.append(el);
    el.append(label, undo);
    const timer = setTimeout(() => {
      onExpire();
      el.remove();
    }, duration);
    undo.addEventListener('click', () => {
      clearTimeout(timer);
      onUndo();
      el.remove();
    }, { once: true });
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // --- Clock & Notification Loop ---
  function updateISTClock() {
    const p = getISTNowParts();
    const h12 = p.hour % 12 || 12;
    const ampm = p.hour >= 12 ? 'PM' : 'AM';
    const min = String(p.minute).padStart(2, '0');
    const el = document.getElementById('ist-clock-text');
    if (el) el.textContent = `${h12}:${min} ${ampm} IST`;

    const notifyLabel = formatTime12(state.settings.notifyTime);
    const nextRunEl = document.getElementById('metric-next-run');
    const nextRunSub = document.getElementById('metric-next-run-sub');
    if (nextRunEl) nextRunEl.textContent = notifyLabel;

    const [nh, nm] = (state.settings.notifyTime || '10:00').split(':').map(Number);
    const nowMin = p.hour * 60 + p.minute;
    const targetMin = nh * 60 + nm;
    if (nextRunSub) {
      if (nowMin < targetMin) {
        const diff = targetMin - nowMin;
        const hrs = Math.floor(diff / 60);
        const mins = diff % 60;
        nextRunSub.textContent = `In ${hrs > 0 ? hrs + 'h ' : ''}${mins}m (IST)`;
      } else {
        nextRunSub.textContent = 'Tomorrow · IST';
      }
    }
  }

  function checkScheduledNotifications() {
    const p = getISTNowParts();
    const target = state.settings.notifyTime || '10:00';
    const currentHHMM = `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
    if (currentHHMM !== target) return;

    const firedKey = `freshkeep_fired_${p.dateStr}_${target}`;
    if (localStorage.getItem(firedKey)) return;

    const dueItems = state.items.filter((item) => {
      if (!isActiveItem(item)) return false;
      if (!item.reminderEnabled) return false;
      const sched = computeSchedule(item);
      return sched.isDueToday && sched.daysLeft >= 0;
    });

    if (dueItems.length > 0) {
      localStorage.setItem(firedKey, '1');
      dueItems.forEach((item) => {
        const sched = computeSchedule(item);
        const msg = `${item.name} expires in ${sched.daysLeft === 0 ? 'today!' : sched.daysLeft + ' day(s)'} (every ${sched.intervalDays}d alert).`;
        fireBrowserNotification(`FreshKeep · ${formatTime12(target)} IST`, msg);
        showToast(msg);
      });
    }
  }

  function fireBrowserNotification(title, body) {
    if (!('Notification' in window)) return;
    if (Notification.permission === 'granted') {
      try {
        new Notification(title, {
          body,
          tag: 'freshkeep-reminder'
        });
      } catch (_) {}
    }
  }

  // --- Image Compression & Smart Identification ---
  function compressImage(fileOrDataUrl, maxSize = 360) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;
        if (width > height && width > maxSize) {
          height = Math.round((height * maxSize) / width);
          width = maxSize;
        } else if (height > maxSize) {
          width = Math.round((width * maxSize) / height);
          height = maxSize;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        const avgColor = sampleAverageColor(ctx, width, height);
        resolve({
          dataUrl: canvas.toDataURL('image/jpeg', 0.78),
          avgColor
        });
      };
      img.onerror = () => resolve({ dataUrl: '', avgColor: null });

      if (typeof fileOrDataUrl === 'string') {
        img.src = fileOrDataUrl;
      } else {
        const reader = new FileReader();
        reader.onload = (e) => { img.src = e.target.result; };
        reader.readAsDataURL(fileOrDataUrl);
      }
    });
  }

  function sampleAverageColor(ctx, w, h) {
    try {
      const data = ctx.getImageData(Math.floor(w * 0.25), Math.floor(h * 0.25), Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5))).data;
      let r = 0, g = 0, b = 0, n = 0;
      for (let i = 0; i < data.length; i += 16) {
        r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
      }
      return { r: Math.round(r / n), g: Math.round(g / n), b: Math.round(b / n) };
    } catch (_) {
      return null;
    }
  }

  const KEYWORD_CATALOG = [
    { match: /milk|doodh|amul|nandini/, name: 'Fresh Milk', days: 4 },
    { match: /paneer|tofu|cottage/, name: 'Paneer', days: 5 },
    { match: /curd|yogurt|dahi/, name: 'Greek Yogurt', days: 16 },
    { match: /bread|loaf|sourdough|bun|roti/, name: 'Whole Wheat Bread', days: 4 },
    { match: /spinach|palak|leaf|greens|lettuce|coriander|dhania|mint/, name: 'Leafy Greens', days: 6 },
    { match: /egg|anda/, name: 'Farm Eggs', days: 20 },
    { match: /cheese|butter|makkhan/, name: 'Cheese / Butter', days: 21 },
    { match: /tomato|tamatar/, name: 'Tomatoes', days: 7 },
    { match: /apple|seb/, name: 'Apples', days: 14 },
    { match: /banana|kela/, name: 'Bananas', days: 5 },
    { match: /mango|aam/, name: 'Mangoes', days: 6 },
    { match: /chicken|meat|fish|salmon/, name: 'Fresh Protein', days: 3 },
    { match: /juice|drink|smoothie/, name: 'Fresh Juice', days: 4 }
  ];

  async function identifyFromPhoto(dataUrl, fileName, avgColor) {
    const statusPill = document.getElementById('scan-status-pill');
    const detectHint = document.getElementById('detect-hint');
    statusPill.classList.remove('hidden');
    statusPill.textContent = 'Analyzing photo…';

    // Tier 1: Gemini Vision API if user configured key in Settings
    if (state.settings.geminiApiKey && state.settings.geminiApiKey.trim().length > 10) {
      try {
        const base64Data = dataUrl.split(',')[1];
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(state.settings.geminiApiKey.trim())}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{
                parts: [
                  {
                    text: 'Identify the main grocery item in this photo. Return ONLY a JSON object with keys: "name" (short product name, max 4 words), "suggestedDays" (typical shelf life in days as integer), "mfgDate" (YYYY-MM-DD if clearly visible on packaging else null), "expiryDate" (YYYY-MM-DD if clearly visible on packaging else null).'
                  },
                  {
                    inline_data: { mime_type: 'image/jpeg', data: base64Data }
                  }
                ]
              }]
            })
          }
        );
        const json = await res.json();
        const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const match = text.match(/\{[\s\S]*\}/);
        if (match) {
          const parsed = JSON.parse(match[0]);
          statusPill.textContent = `Detected: ${parsed.name}`;
          detectHint.textContent = 'AI Vision identified this item — edit anytime if needed.';
          setTimeout(() => statusPill.classList.add('hidden'), 1800);
          return parsed;
        }
      } catch (err) {
        console.warn('Gemini Vision fallback:', err);
      }
    }

    // Tier 2: Filename keyword matching
    const cleanName = (fileName || '').toLowerCase();
    for (const entry of KEYWORD_CATALOG) {
      if (entry.match.test(cleanName)) {
        statusPill.textContent = `Suggested: ${entry.name}`;
        detectHint.textContent = 'Matched from image name — tap the name field to edit if wrong.';
        setTimeout(() => statusPill.classList.add('hidden'), 1800);
        return { name: entry.name, suggestedDays: entry.days };
      }
    }

    // Tier 3: Lightweight visual color heuristic fallback
    let suggestion = { name: 'Grocery Item', days: 7 };
    if (avgColor) {
      const { r, g, b } = avgColor;
      if (g > r + 14 && g > b + 14) {
        suggestion = { name: 'Fresh Greens', days: 6 };
      } else if (r > 195 && g > 190 && b > 180) {
        suggestion = { name: 'Dairy / Milk Pack', days: 4 };
      } else if (r > g + 35 && r > b + 35) {
        suggestion = { name: 'Tomatoes / Produce', days: 6 };
      } else if (r > 150 && g > 110 && b < 95) {
        suggestion = { name: 'Bakery / Bread', days: 4 };
      }
    }

    statusPill.textContent = `Suggested: ${suggestion.name}`;
    detectHint.textContent = 'Quick suggestion applied — edit the name or pick a preset chip below.';
    setTimeout(() => statusPill.classList.add('hidden'), 2000);
    return suggestion;
  }

  // --- Calendar .ICS Export (Real 10:00 AM IST Phone Alerts) ---
  function icsEscape(str) {
    return String(str || '').replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
  }

  function toICSDate(dateStr, hhmm = '10:00') {
    const cleanDate = dateStr.replace(/-/g, '');
    const [h, m] = hhmm.split(':');
    return `${cleanDate}T${h.padStart(2, '0')}${m.padStart(2, '0')}00`;
  }

  function buildICSContent(items) {
    const notifyTime = state.settings.notifyTime || '10:00';
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//FreshKeep//Grocery Expiry Tracker//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:FreshKeep Expiry Reminders',
      'X-WR-TIMEZONE:Asia/Kolkata',
      'BEGIN:VTIMEZONE',
      'TZID:Asia/Kolkata',
      'BEGIN:STANDARD',
      'TZOFFSETFROM:+0530',
      'TZOFFSETTO:+0530',
      'TZNAME:IST',
      'DTSTART:19700101T000000',
      'END:STANDARD',
      'END:VTIMEZONE'
    ];

    items.forEach((item) => {
      if (!isActiveItem(item) || !item.reminderEnabled) return;
      const sched = computeSchedule(item);
      if (sched.daysLeft < 0) return;
      const firstDate = sched.nextDate || sched.dates[0] || todayIST();
      const untilStr = `${sched.expiry.replace(/-/g, '')}T182959Z`;

      lines.push(
        'BEGIN:VEVENT',
        `UID:freshkeep-${item.id}@local`,
        `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').split('.')[0]}Z`,
        `DTSTART;TZID=Asia/Kolkata:${toICSDate(firstDate, notifyTime)}`,
        `DTEND;TZID=Asia/Kolkata:${toICSDate(firstDate, `${String(Math.min(23, Number(notifyTime.split(':')[0]))).padStart(2, '0')}:15`)}`,
        `RRULE:FREQ=DAILY;INTERVAL=${sched.intervalDays};UNTIL=${untilStr}`,
        `SUMMARY:${icsEscape(`FreshKeep: Check ${item.name}`)}`,
        `DESCRIPTION:${icsEscape(`${item.name} expires on ${formatPrettyDate(item.expiry)}. Repeating every ${sched.intervalDays} day(s) (1/4 of ${sched.totalDays}-day shelf life) at ${formatTime12(notifyTime)} IST.`)}`,
        'BEGIN:VALARM',
        'TRIGGER:-PT0M',
        'ACTION:DISPLAY',
        `DESCRIPTION:${icsEscape(`Check ${item.name} before it expires on ${formatPrettyDate(item.expiry)}`)}`,
        'END:VALARM',
        'END:VEVENT'
      );
    });

    lines.push('END:VCALENDAR');
    return lines.join('\r\n');
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      a.remove();
    }, 100);
  }

  // --- Rendering ---
  function isActiveItem(item) {
    return !item.disposition || item.disposition === 'active';
  }

  function archiveExpiredItems() {
    const today = todayIST();
    const changedItems = [];
    let normalized = false;

    state.items.forEach((item) => {
      if (item.quantity == null) { item.quantity = 1; normalized = true; }
      if (item.initialQuantity == null) { item.initialQuantity = item.quantity; normalized = true; }
      if (!['active', 'used', 'thrown'].includes(item.disposition)) {
        item.disposition = 'active';
        normalized = true;
      }

      if (item.disposition !== 'active') return;
      if (item.expiryDate < today) {
        item.disposition = 'thrown';
      } else if (Number(item.quantity) <= 0) {
        item.disposition = 'used';
      } else {
        return;
      }
      item.closedDate = today;
      item.reminderEnabled = false;
      changedItems.push(item);
    });

    if (normalized || changedItems.length) saveItems();
    changedItems.forEach(cloudUpsertItem);
    changedItems.filter((item) => item.disposition === 'used').forEach((item) => addToShoppingList(item.name));
    return changedItems.length > 0;
  }

  function renderItemHistory() {
    const container = document.getElementById('item-history');
    if (!container) return;
    const used = state.items.filter((item) => item.disposition === 'used');
    const thrown = state.items.filter((item) => item.disposition === 'thrown');

    const renderGroup = (title, items, type, emptyText) => `
      <section class="history-group ${type}">
        <h3>${title}<span>${items.length}</span></h3>
        ${items.length ? items.slice().sort((a, b) => (b.closedDate || '').localeCompare(a.closedDate || '')).map((item) => `
          <article class="history-item">
            <div class="history-item-icon" aria-hidden="true">${type === 'used' ? '✓' : '!'}</div>
            <div class="history-item-copy">
              <strong>${escapeHtml(item.name)}</strong>
              <span>${type === 'used'
                ? `Used ${formatPrettyDate(item.closedDate || todayIST())} · Before expiry ${formatPrettyDate(item.expiryDate)}`
                : `Expired ${formatPrettyDate(item.expiryDate)} · Thrown away ${formatPrettyDate(item.closedDate || todayIST())}`}</span>
            </div>
          </article>
        `).join('') : `<p class="history-empty">${emptyText}</p>`}
      </section>
    `;

    container.innerHTML = renderGroup('Used before expiry', used, 'used', 'No items used yet.') +
      renderGroup('Thrown after expiry', thrown, 'thrown', 'No expired items thrown away yet.');
  }

  function renderMetrics() {
    const activeItems = state.items.filter(isActiveItem);
    const total = activeItems.length;
    const soon = activeItems.filter((i) => {
      const s = computeSchedule(i);
      return s.daysLeft >= 0 && s.daysLeft <= 5;
    }).length;
    const usedCount = state.items.filter((i) => i.disposition === 'used').length;
    const thrownCount = state.items.filter((i) => i.disposition === 'thrown').length;

    document.getElementById('metric-total').textContent = total;
    document.getElementById('metric-soon').textContent = soon;
    document.getElementById('metric-history-used').textContent = usedCount;
    document.getElementById('metric-history-thrown').textContent = thrownCount;

    const dueCount = activeItems.filter((i) => {
      const s = computeSchedule(i);
      return i.reminderEnabled && (s.isDueToday || s.daysLeft <= 2);
    }).length;
    const badge = document.getElementById('notif-badge');
    if (dueCount > 0) {
      badge.textContent = dueCount;
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
  }

  function getFilteredItems() {
    const q = state.search.trim().toLowerCase();
    return state.items.filter(isActiveItem)
      .map((item) => ({ item, sched: computeSchedule(item) }))
      .filter(({ item, sched }) => {
        if (q && !item.name.toLowerCase().includes(q)) return false;
        if (state.filter === 'soon') return sched.daysLeft >= 0 && sched.daysLeft <= 5;
        if (state.filter === 'fresh') return sched.daysLeft > 5;
        if (state.filter === 'reminders') return item.reminderEnabled;
        if (state.filter === 'expired') return sched.daysLeft < 0;
        return true;
      })
      .sort((a, b) => a.sched.daysLeft - b.sched.daysLeft);
  }

  function statusBadgeText(daysLeft) {
    if (daysLeft < 0) return `Expired ${Math.abs(daysLeft)}d ago`;
    if (daysLeft === 0) return 'Expires today';
    if (daysLeft === 1) return '1 day left';
    return `${daysLeft} days left`;
  }

  function itemNameKey(name) {
    return String(name || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
  }

  function changeItemQuantity(item, step) {
    if (!item || !isActiveItem(item)) return null;
    if (item.expiryDate < todayIST()) {
      item.disposition = 'thrown';
      item.closedDate = todayIST();
      item.reminderEnabled = false;
    } else {
      item.quantity = Math.max(0, Number(item.quantity ?? 1) + step);
      item.initialQuantity = Math.max(Number(item.initialQuantity ?? item.quantity), item.quantity);
      if (item.quantity === 0) {
        item.disposition = 'used';
        item.closedDate = todayIST();
        item.reminderEnabled = false;
        addToShoppingList(item.name);
      }
    }
    saveItems();
    cloudUpsertItem(item);
    return item;
  }

  function groupPantryRows(rows) {
    const groups = [];
    const byName = new Map();
    rows.forEach((row) => {
      const key = itemNameKey(row.item.name);
      if (!byName.has(key)) {
        const group = { key, id: key, rows: [] };
        byName.set(key, group);
        groups.push(group);
      }
      byName.get(key).rows.push(row);
    });
    return groups;
  }

  function renderPantryGroup(group, notifyLabel) {
    const { rows } = group;
    const { item, sched } = rows[0];
    const isScheduleExpanded = state.expandedId === group.id;
    const isBatchesExpanded = state.expandedBatchesId === group.id;
    const isEditingName = state.editingNameId === group.id;
    const totalQuantity = rows.reduce((sum, row) => sum + Math.max(0, Number(row.item.quantity ?? 1)), 0);
    const remindersEnabled = rows.every((row) => row.item.reminderEnabled !== false);
    const photoItem = rows.find((row) => row.item.image)?.item || item;
    const batchCount = rows.length;
    const batchesLabel = `${batchCount} expiry batch${batchCount === 1 ? '' : 'es'} · ${totalQuantity} pack${totalQuantity === 1 ? '' : 's'}`;
    const nearestText = sched.daysLeft < 0 ? 'Expired' : `${statusBadgeText(sched.daysLeft)}`;
    const cardTone = sched.daysLeft >= 0 && sched.daysLeft <= 5
      ? 'is-near-expiry'
      : sched.daysLeft > 5 && sched.daysLeft <= 15 ? 'is-upcoming-expiry' : '';

    const nameHtml = isEditingName
      ? `<input type="text" class="inline-name-input" data-inline-input="${escapeHtml(group.id)}" value="${escapeHtml(item.name)}" aria-label="Edit item name" />`
      : `<h3 class="item-name" data-edit-name="${escapeHtml(group.id)}" title="Tap to edit name">${escapeHtml(item.name)}</h3>`;

    const scheduleDetails = isScheduleExpanded ? `
      <div class="item-schedule-drawer">
        ${rows.map(({ item: batchItem, sched: batchSched }, index) => `
          <div class="group-schedule-batch">
            <div class="drawer-head">
              <span>Repeating ${notifyLabel} IST alerts · Batch ${index + 1} · Expires ${formatShortDate(batchItem.expiryDate)}</span>
              <span class="drawer-formula">${batchSched.totalDays}d ÷ 4 = every ${batchSched.intervalDays}d</span>
            </div>
            <div class="date-chip-list">
              ${batchSched.dates.map((date) => {
                const isNext = date === batchSched.nextDate;
                const isPast = date < todayIST();
                return `<span class="sched-pill ${isNext ? 'next' : isPast ? 'past' : ''}">${formatShortDate(date)}${isNext ? ' · Next' : ''}</span>`;
              }).join('')}
            </div>
          </div>
        `).join('')}
      </div>` : '';

    const batchDetails = batchCount === 1 || isBatchesExpanded ? `
      <div class="group-batches-drawer ${batchCount === 1 ? 'single-batch-details' : ''}">
        ${rows.map(({ item: batchItem, sched: batchSched }, index) => `
          <article class="batch-row">
            <div class="batch-row-main">
              ${batchCount > 1 ? `<div class="batch-row-heading"><strong>Batch ${index + 1}</strong><span class="status-badge ${batchSched.status}">${statusBadgeText(batchSched.daysLeft)}</span></div>` : ''}
              <div class="batch-row-details">
                ${batchCount > 1 ? `<span>Expires ${formatPrettyDate(batchItem.expiryDate)}</span>` : ''}
                <span class="pack-status ${batchItem.packStatus === 'sealed' ? 'sealed' : 'opened'}">${batchItem.packStatus === 'sealed' ? 'Sealed pack' : 'Opened'}</span>
                ${batchCount > 1 ? `<div class="quantity-control" role="group" aria-label="${escapeHtml(item.name)} batch ${index + 1} quantity">
                  <button type="button" data-quantity-step="-1" data-quantity-id="${batchItem.id}" aria-label="Use one ${escapeHtml(item.name)} from batch ${index + 1}">−</button>
                  <span><strong>${Math.max(0, Number(batchItem.quantity ?? 1))}</strong></span>
                  <button type="button" data-quantity-step="1" data-quantity-id="${batchItem.id}" aria-label="Add one ${escapeHtml(item.name)} to batch ${index + 1}">+</button>
                </div>` : ''}
              </div>
            </div>
            <div class="batch-row-actions">
              <button type="button" class="card-action-btn" data-export-ics="${batchItem.id}">.ics</button>
              <button type="button" class="card-action-btn" data-edit-full="${batchItem.id}">Edit</button>
              <button type="button" class="card-action-btn danger" data-delete="${batchItem.id}" aria-label="Delete ${escapeHtml(item.name)} batch ${index + 1}">Delete</button>
            </div>
          </article>
        `).join('')}
      </div>` : '';

    return `
      <article class="item-card ${sched.status === 'expired' ? 'is-expired' : ''} ${cardTone}" data-item-id="${escapeHtml(group.id)}">
        <div class="item-main">
          <button type="button" class="item-thumb-btn" data-lightbox="${photoItem.id}" aria-label="Preview photo of ${escapeHtml(item.name)}">
            ${photoItem.image ? `<img src="${photoItem.image}" alt="${escapeHtml(item.name)}" />` : `<span class="thumb-placeholder">${item.emoji || '🛒'}</span>`}
          </button>
          <div class="item-content">
            <div class="item-top-row">
              <div class="item-name-group">${nameHtml}</div>
              <div class="item-card-side-actions">
                <span class="status-badge ${sched.status}">${nearestText}</span>
                <div class="item-card-top-actions">
                  <button type="button" class="card-action-btn cart-add-btn ${state.shoppingList.some((entry) => entry.key === group.key) ? 'is-added' : ''}" data-add-to-cart="${escapeHtml(group.key)}" aria-label="${state.shoppingList.some((entry) => entry.key === group.key) ? `${escapeHtml(item.name)} is on shopping list` : `Add ${escapeHtml(item.name)} to shopping list`}" title="${state.shoppingList.some((entry) => entry.key === group.key) ? 'On shopping list' : 'Add to shopping list'}" ${state.shoppingList.some((entry) => entry.key === group.key) ? 'disabled' : ''}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>
                  </button>
                  <button type="button" class="inline-edit-btn" data-edit-name="${escapeHtml(group.id)}" aria-label="Edit name of ${escapeHtml(item.name)}" title="Edit name">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                  </button>
                </div>
              </div>
            </div>
            <div class="group-batch-summary">${batchesLabel}</div>
            <div class="item-dates">
              <span class="date-tag">Nearest expiry</span>
              <span class="date-chip" style="font-weight:600;color:var(--ink);">${formatShortDate(sched.expiry)}</span>
            </div>
            <div class="item-meta-row">
              <div class="quantity-control" role="group" aria-label="${escapeHtml(item.name)} total quantity">
                <button type="button" data-group-quantity-step="-1" data-group-id="${escapeHtml(group.id)}" aria-label="Use one ${escapeHtml(item.name)} pack">−</button>
                <span><strong>${totalQuantity}</strong></span>
                <button type="button" data-group-quantity-step="1" data-group-id="${escapeHtml(group.id)}" aria-label="Add one ${escapeHtml(item.name)} pack">+</button>
              </div>
            </div>
            <div class="life-bar" title="${sched.pctRemaining}% shelf life remaining">
              <div class="life-fill ${sched.status}" style="width:${sched.pctRemaining}%"></div>
            </div>
          </div>
        </div>

        ${scheduleDetails}
        ${batchDetails}

        <div class="item-actions group-item-actions">
          <div class="reminder-strip ${remindersEnabled ? '' : 'paused'}" title="${remindersEnabled ? 'Expiry reminders on for this item' : 'Expiry reminders off for this item'}">
            <button type="button" class="card-action-btn schedule-icon-btn notification-details-btn ${isScheduleExpanded ? 'is-open' : ''}" data-expand="${escapeHtml(group.id)}" aria-label="${isScheduleExpanded ? 'Hide' : 'Show'} notification schedule for ${escapeHtml(item.name)}" title="${isScheduleExpanded ? 'Hide' : 'Show'} notification schedule">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
            </button>
            <label class="switch" title="Toggle reminders for ${escapeHtml(item.name)} batches">
              <input type="checkbox" data-toggle-reminder="${escapeHtml(group.id)}" aria-label="Expiry notifications for ${escapeHtml(item.name)}" ${remindersEnabled ? 'checked' : ''} />
              <span class="slider"></span>
            </label>
          </div>
          ${batchCount > 1 ? `<button type="button" class="card-action-btn batches-toggle-btn" data-expand-batches="${escapeHtml(group.id)}" aria-expanded="${isBatchesExpanded}">
            ${isBatchesExpanded ? 'Hide batches' : `View all ${batchCount} batches`}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
          </button>` : ''}
        </div>
      </article>
    `;
  }

  function renderPantry() {
    archiveExpiredItems();
    rebuildShoppingListFromItems();
    renderShoppingListButton();
    renderItemHistory();
    renderMetrics();
    const grid = document.getElementById('items-grid');
    const rows = getFilteredItems();

    if (rows.length === 0) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column:1 / -1;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
            <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
            <circle cx="12" cy="13" r="4" />
          </svg>
          <h3>No matching items</h3>
          <p>Snap a quick photo of your groceries to track expiry dates and automate 10:00 AM IST alerts.</p>
          <button class="primary-cta" id="empty-capture-btn">Capture First Item</button>
        </div>
      `;
      const btn = document.getElementById('empty-capture-btn');
      if (btn) btn.addEventListener('click', () => openItemModal(null));
      return;
    }

    const notifyLabel = formatTime12(state.settings.notifyTime);
    const groups = groupPantryRows(rows);
    groups.forEach((group) => {
      group.rows = state.items
        .filter((item) => isActiveItem(item) && itemNameKey(item.name) === group.key)
        .map((item) => ({ item, sched: computeSchedule(item) }))
        .sort((a, b) => a.sched.daysLeft - b.sched.daysLeft);
    });
    grid.innerHTML = groups.map((group) => renderPantryGroup(group, notifyLabel)).join('');

    grid.querySelectorAll('[data-toggle-reminder]').forEach((toggle) => {
      const group = groups.find((entry) => entry.id === toggle.dataset.toggleReminder);
      if (!group) return;
      const reminders = group.rows.map((row) => row.item.reminderEnabled !== false);
      toggle.indeterminate = reminders.some(Boolean) && !reminders.every(Boolean);
    });

    if (state.editingNameId) {
      const inp = Array.from(grid.querySelectorAll('[data-inline-input]'))
        .find((input) => input.dataset.inlineInput === state.editingNameId);
      if (inp) {
        inp.focus();
        inp.select();
        const commit = () => {
          const val = inp.value.trim();
          const target = state.items.find((i) => itemNameKey(i.name) === state.editingNameId);
          if (target && val) {
            const key = itemNameKey(target.name);
            const matchingItems = state.items.filter((item) => isActiveItem(item) && itemNameKey(item.name) === key);
            matchingItems.forEach((item) => { item.name = val; });
            saveItems();
            matchingItems.forEach(cloudUpsertItem);
            showToast(`Renamed to "${val}"`);
          }
          state.editingNameId = null;
          renderPantry();
          renderScheduleView();
        };
        inp.addEventListener('blur', commit);
        inp.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); inp.blur(); }
          if (e.key === 'Escape') { state.editingNameId = null; renderPantry(); }
        });
      }
    }
  }

  function renderScheduleView() {
    const queueContainer = document.getElementById('schedule-queue');
    const today = todayIST();
    const notifyLabel = formatTime12(state.settings.notifyTime);

    const events = [];
    state.items.forEach((item) => {
      if (!isActiveItem(item)) return;
      if (!item.reminderEnabled) return;
      const sched = computeSchedule(item);
      if (sched.daysLeft < 0) return;
      sched.dates.forEach((d) => {
        if (d >= today) {
          events.push({ date: d, item, sched });
        }
      });
    });

    events.sort((a, b) => a.date.localeCompare(b.date) || a.item.name.localeCompare(b.item.name));
    document.getElementById('queue-count-pill').textContent = `${events.length} scheduled alerts`;

    if (events.length === 0) {
      queueContainer.innerHTML = `<p style="color:var(--ink-muted);margin:8px 0 0;">No active upcoming reminders. Enable a reminder toggle on any pantry item to schedule 10:00 AM IST alerts.</p>`;
      return;
    }

    const grouped = new Map();
    events.slice(0, 28).forEach((ev) => {
      if (!grouped.has(ev.date)) grouped.set(ev.date, []);
      grouped.get(ev.date).push(ev);
    });

    queueContainer.innerHTML = Array.from(grouped.entries()).map(([date, list]) => {
      const daysAway = diffDays(today, date);
      const dayTitle = daysAway === 0
        ? `Today · ${formatPrettyDate(date)}`
        : daysAway === 1
          ? `Tomorrow · ${formatPrettyDate(date)}`
          : `${formatPrettyDate(date)} · in ${daysAway}d`;

      return `
        <div class="queue-day-group">
          <div class="queue-day-label">
            <span>${dayTitle}</span>
            <span class="date-tag">${list.length} item${list.length > 1 ? 's' : ''}</span>
          </div>
          ${list.map(({ item, sched }) => `
            <div class="queue-row">
              <div class="queue-left">
                ${item.image ? `<img class="queue-thumb" src="${item.image}" alt="" />` : `<div class="queue-thumb" style="display:grid;place-items:center;background:var(--surface-subtle);">${item.emoji || '🛒'}</div>`}
                <div style="min-width:0;">
                  <div class="queue-title">${escapeHtml(item.name)}</div>
                  <div class="queue-sub">Every ${sched.intervalDays}d (${sched.totalDays}d ÷ 4) · Expires ${formatShortDate(item.expiryDate)}</div>
                </div>
              </div>
              <span class="queue-time">${notifyLabel} IST</span>
            </div>
          `).join('')}
        </div>
      `;
    }).join('');
  }

  function renderNotifsModal() {
    const listEl = document.getElementById('notifs-list');
    const notifyLabel = formatTime12(state.settings.notifyTime);
    const items = state.items.filter(isActiveItem)
      .map((item) => ({ item, sched: computeSchedule(item) }))
      .filter(({ item, sched }) => item.reminderEnabled && (sched.isDueToday || sched.daysLeft <= 4))
      .sort((a, b) => a.sched.daysLeft - b.sched.daysLeft);

    if (items.length === 0) {
      listEl.innerHTML = `<p style="color:var(--ink-muted);">All caught up! Nothing urgent right now.</p>`;
      return;
    }

    listEl.innerHTML = items.map(({ item, sched }) => `
      <div class="notif-item">
        ${item.image ? `<img src="${item.image}" alt="" />` : `<div style="width:44px;height:44px;border-radius:10px;background:var(--surface-subtle);display:grid;place-items:center;font-size:20px;">${item.emoji || '🛒'}</div>`}
        <div class="notif-item-body">
          <div class="notif-item-title">${escapeHtml(item.name)}</div>
          <div class="notif-item-sub">${statusBadgeText(sched.daysLeft)} · ${intervalLabel(sched.intervalDays)} at ${notifyLabel} IST</div>
        </div>
      </div>
    `).join('');
  }

  // --- Interactive Calculator ---
  function updateCalculator(days) {
    const d = Math.max(2, Math.min(40, Number(days)));
    const raw = d / 4;
    const interval = Math.max(1, Math.round(raw));
    document.getElementById('calc-days-range').value = d;
    document.getElementById('calc-days-label').textContent = `${d} days`;
    document.getElementById('calc-formula').textContent = `${d} days ÷ 4 = ${raw.toFixed(raw % 1 === 0 ? 0 : 2)} days`;
    document.getElementById('calc-result').textContent =
      interval === 1
        ? `Notify every day · ${formatTime12(state.settings.notifyTime)} IST`
        : `Notify every ${interval} days · ${formatTime12(state.settings.notifyTime)} IST`;

    const chips = [];
    for (let cursor = interval; cursor <= d; cursor += interval) {
      chips.push(`<span class="sched-pill ${cursor === interval ? 'next' : ''}">Day ${cursor}</span>`);
    }
    if (chips.length > 0 && d % interval !== 0) {
      chips.push(`<span class="sched-pill">Day ${d} (Exp)</span>`);
    }
    document.getElementById('calc-days-chips').innerHTML = chips.join('');

    document.querySelectorAll('[data-calc]').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.calc) === d);
    });
  }

  // --- Modal Helpers ---
  function openModal(id) {
    document.getElementById(id).classList.add('open');
  }

  function closeModal(id) {
    document.getElementById(id).classList.remove('open');
    if (id === 'item-modal') stopLiveCamera();
  }

  function updateFormRulePreview() {
    const startVal = document.getElementById('item-start-date').value || todayIST();
    const expVal = document.getElementById('item-expiry-date').value;
    if (!expVal) return;
    const total = Math.max(1, diffDays(startVal, expVal));
    const interval = Math.max(1, Math.round(total / 4));
    const notifyLabel = formatTime12(state.settings.notifyTime);
    document.getElementById('form-rule-title').textContent =
      `Auto Reminder: ${intervalLabel(interval)} at ${notifyLabel} IST`;
    document.getElementById('form-rule-math').textContent =
      `${total} day${total === 1 ? '' : 's'} ÷ 4 = ${(total / 4).toFixed((total / 4) % 1 === 0 ? 0 : 2)} → repeats every ${interval} day${interval === 1 ? '' : 's'}`;
  }

  function openItemModal(item) {
    stopLiveCamera();
    const titleEl = document.getElementById('item-modal-title');
    const saveBtn = document.getElementById('save-item-btn');
    const previewWrap = document.getElementById('capture-preview-wrap');
    const previewImg = document.getElementById('capture-preview-img');
    const scanPill = document.getElementById('scan-status-pill');

    scanPill.classList.add('hidden');
    document.getElementById('camera-video').classList.add('hidden');
    previewImg.classList.remove('hidden');

    if (item) {
      titleEl.textContent = 'Edit Grocery Item';
      saveBtn.textContent = 'Save Changes';
      document.getElementById('edit-item-id').value = item.id;
      document.getElementById('item-name-input').value = item.name;
      document.getElementById('item-quantity-label').textContent = 'Quantity remaining';
      document.getElementById('item-quantity').value = Math.max(0, Number(item.quantity ?? 1));
      document.getElementById('item-start-date').value = item.startDate || item.addedDate || todayIST();
      document.getElementById('item-expiry-date').value = item.expiryDate;
      document.getElementById('item-pack-status').value = item.packStatus === 'sealed' ? 'sealed' : 'opened';
      document.getElementById('item-reminder-toggle').checked = item.reminderEnabled !== false;
      state.capturedImageDataUrl = item.image || '';
      if (item.image) {
        previewImg.src = item.image;
        previewWrap.classList.remove('hidden');
      } else {
        previewWrap.classList.add('hidden');
      }
    } else {
      titleEl.textContent = 'Capture & Add Item';
      saveBtn.textContent = 'Add Item to Pantry';
      document.getElementById('edit-item-id').value = '';
      document.getElementById('item-name-input').value = '';
      document.getElementById('item-quantity-label').textContent = 'Starting quantity';
      document.getElementById('item-quantity').value = '1';
      document.getElementById('item-start-date').value = todayIST();
      document.getElementById('item-expiry-date').value = addDays(todayIST(), 4);
      document.getElementById('item-pack-status').value = 'opened';
      document.getElementById('item-reminder-toggle').checked = true;
      state.capturedImageDataUrl = '';
      previewWrap.classList.add('hidden');
      document.getElementById('detect-hint').textContent =
        'Capture a photo to auto-suggest the item name (add an optional Gemini API key in Settings for AI OCR).';
    }

    updateFormRulePreview();
    openModal('item-modal');
  }

  // --- Live Camera ---
  async function startLiveCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast('Live camera unavailable — use Take Photo button instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false
      });
      state.liveStream = stream;
      const video = document.getElementById('camera-video');
      video.srcObject = stream;
      video.classList.remove('hidden');
      document.getElementById('capture-preview-img').classList.add('hidden');
      document.getElementById('capture-preview-wrap').classList.remove('hidden');
      document.getElementById('snap-live-cam-btn').classList.remove('hidden');
      document.getElementById('stop-live-cam-btn').classList.remove('hidden');
      document.getElementById('start-live-cam-btn').classList.add('hidden');
    } catch (_) {
      showToast('Camera permission declined — use Upload Image instead.');
    }
  }

  function stopLiveCamera() {
    if (state.liveStream) {
      state.liveStream.getTracks().forEach((t) => t.stop());
      state.liveStream = null;
    }
    const video = document.getElementById('camera-video');
    if (video) {
      video.srcObject = null;
      video.classList.add('hidden');
    }
    document.getElementById('capture-preview-img').classList.remove('hidden');
    document.getElementById('snap-live-cam-btn').classList.add('hidden');
    document.getElementById('stop-live-cam-btn').classList.add('hidden');
    document.getElementById('start-live-cam-btn').classList.remove('hidden');
  }

  async function handleFileSelected(file) {
    if (!file) return;
    const { dataUrl, avgColor } = await compressImage(file, 360);
    if (!dataUrl) return;
    state.capturedImageDataUrl = dataUrl;
    const previewImg = document.getElementById('capture-preview-img');
    previewImg.src = dataUrl;
    previewImg.classList.remove('hidden');
    document.getElementById('capture-preview-wrap').classList.remove('hidden');

    const guess = await identifyFromPhoto(dataUrl, file.name, avgColor);
    if (guess) {
      const nameInput = document.getElementById('item-name-input');
      if (!nameInput.value.trim()) nameInput.value = guess.name;
      if (guess.mfgDate) document.getElementById('item-start-date').value = guess.mfgDate;
      if (guess.expiryDate) {
        document.getElementById('item-expiry-date').value = guess.expiryDate;
      } else if (guess.suggestedDays) {
        const base = document.getElementById('item-start-date').value || todayIST();
        document.getElementById('item-expiry-date').value = addDays(base, guess.suggestedDays);
      }
      updateFormRulePreview();
    }
  }

  // --- View Switcher ---
  function switchView(view) {
    state.view = view;
    document.getElementById('view-pantry').classList.toggle('hidden', view !== 'pantry');
    document.getElementById('view-schedule').classList.toggle('hidden', view !== 'schedule');

    document.querySelectorAll('[data-view]').forEach((el) => {
      el.classList.toggle('active', el.dataset.view === view);
    });
    document.getElementById('open-schedule-btn').classList.toggle('active', view === 'schedule');

    if (view === 'schedule') renderScheduleView();
  }

  // --- Event Bindings ---
  function bindEvents() {
    document.querySelectorAll('[data-view]').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    document.getElementById('capture-cta-desktop').addEventListener('click', () => openItemModal(null));
    document.getElementById('nav-capture-mobile').addEventListener('click', () => openItemModal(null));
    document.getElementById('nav-shopping-mobile').addEventListener('click', () => {
      renderShoppingList();
      openModal('shopping-list-modal');
    });
    document.getElementById('open-shopping-list-desktop-btn').addEventListener('click', () => {
      renderShoppingList();
      openModal('shopping-list-modal');
    });
    document.getElementById('open-schedule-btn').addEventListener('click', () => {
      switchView(state.view === 'schedule' ? 'pantry' : 'schedule');
    });

    document.getElementById('shopping-list-items').addEventListener('change', (e) => {
      const ordered = e.target.closest('[data-shopping-ordered]');
      if (!ordered || !ordered.checked) return;
      removeFromShoppingList(ordered.dataset.shoppingOrdered);
      renderPantry();
      showToast('Removed from shopping list');
    });
    document.getElementById('shopping-list-add-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('shopping-list-new-item');
      const name = input.value.trim();
      if (!name) return;
      if (!addStandaloneShoppingListItem(name)) {
        showToast(`${name} is already on the shopping list`);
        return;
      }
      input.value = '';
      renderShoppingList();
      renderPantry();
      showToast(`${name} added to shopping list`);
    });

    document.getElementById('item-history-toggle').addEventListener('click', () => {
      const section = document.getElementById('item-history-section');
      const button = document.getElementById('item-history-toggle');
      const isOpen = !section.classList.contains('hidden');
      section.classList.toggle('hidden', isOpen);
      button.setAttribute('aria-expanded', String(!isOpen));
      if (!isOpen) section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    document.getElementById('open-notifs-btn').addEventListener('click', () => {
      renderNotifsModal();
      openModal('notifs-modal');
    });

    function openSettingsModal() {
      const cfg = getRuntimeConfig();
      document.getElementById('setting-notify-time').value = state.settings.notifyTime || '10:00';
      document.getElementById('setting-gemini-key').value = state.settings.geminiApiKey || '';
      document.getElementById('setting-supabase-url').value = cfg.supabaseUrl;
      document.getElementById('setting-supabase-key').value = cfg.supabaseAnonKey;
      openModal('settings-modal');
    }

    document.getElementById('open-settings-btn').addEventListener('click', openSettingsModal);
    document.getElementById('sync-status-pill').addEventListener('click', () => {
      if (state.supabase) {
        cloudPullAll(false).then(async (ok) => {
          if (!ok) return;
          try {
            await cloudPullShoppingListItems();
            showToast('Synced latest items from cloud.');
          } catch (err) {
            console.warn('Shopping list sync failed:', err);
            showToast('Run the latest supabase/schema.sql to sync shopping list items.');
          }
        });
      } else {
        openSettingsModal();
      }
    });

    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.close));
    });

    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) closeModal(backdrop.id);
      });
    });

    document.getElementById('search-input').addEventListener('input', (e) => {
      state.search = e.target.value;
      renderPantry();
    });

    document.getElementById('filter-pills').addEventListener('click', (e) => {
      const pill = e.target.closest('[data-filter]');
      if (!pill) return;
      state.filter = pill.dataset.filter;
      document.querySelectorAll('[data-filter]').forEach((p) => p.classList.toggle('active', p === pill));
      renderPantry();
    });

    // Delegated card interactions
    document.getElementById('items-grid').addEventListener('click', (e) => {
      const cartBtn = e.target.closest('[data-add-to-cart]');
      if (cartBtn) {
        const group = groupPantryRows(getFilteredItems()).find((entry) => entry.key === cartBtn.dataset.addToCart);
        const item = group?.rows[0]?.item;
        if (item && addToShoppingList(item.name)) {
          renderPantry();
          showToast(`${item.name} added to shopping list`);
        }
        return;
      }

      const lightboxBtn = e.target.closest('[data-lightbox]');
      if (lightboxBtn) {
        const item = state.items.find((i) => i.id === lightboxBtn.dataset.lightbox);
        if (item && item.image) {
          document.getElementById('lightbox-title').textContent = item.name;
          document.getElementById('lightbox-img').src = item.image;
          const sched = computeSchedule(item);
          document.getElementById('lightbox-caption').textContent =
            `Expires ${formatPrettyDate(item.expiryDate)} · ${intervalLabel(sched.intervalDays)} at ${formatTime12(state.settings.notifyTime)} IST`;
          openModal('lightbox-modal');
        }
        return;
      }

      const groupQuantityBtn = e.target.closest('[data-group-quantity-step]');
      if (groupQuantityBtn) {
        const step = Number(groupQuantityBtn.dataset.groupQuantityStep);
        const batches = state.items
          .filter((item) => isActiveItem(item) && itemNameKey(item.name) === groupQuantityBtn.dataset.groupId)
          .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
        const target = step < 0 ? batches.find((item) => Number(item.quantity ?? 1) > 0) : batches[0];
        const changed = changeItemQuantity(target, step);
        if (!changed) return;
        renderPantry();
        renderScheduleView();
        if (changed.disposition === 'used') showToast(`${changed.name} batch marked as used before expiry.`);
        if (changed.disposition === 'thrown') showToast(`${changed.name} batch moved to thrown item history.`);
        return;
      }

      const quantityBtn = e.target.closest('[data-quantity-step]');
      if (quantityBtn) {
        const item = state.items.find((i) => i.id === quantityBtn.dataset.quantityId);
        const changed = changeItemQuantity(item, Number(quantityBtn.dataset.quantityStep));
        if (!changed) return;
        renderPantry();
        renderScheduleView();
        if (changed.disposition === 'used') showToast(`${changed.name} batch marked as used before expiry.`);
        if (changed.disposition === 'thrown') showToast(`${changed.name} batch moved to thrown item history.`);
        return;
      }

      const batchesToggle = e.target.closest('[data-expand-batches]');
      if (batchesToggle) {
        const id = batchesToggle.dataset.expandBatches;
        state.expandedBatchesId = state.expandedBatchesId === id ? null : id;
        renderPantry();
        return;
      }

      const editNameBtn = e.target.closest('[data-edit-name]');
      if (editNameBtn) {
        state.editingNameId = editNameBtn.dataset.editName;
        renderPantry();
        return;
      }

      const expandBtn = e.target.closest('[data-expand]');
      if (expandBtn) {
        const id = expandBtn.dataset.expand;
        state.expandedId = state.expandedId === id ? null : id;
        renderPantry();
        return;
      }

      const icsBtn = e.target.closest('[data-export-ics]');
      if (icsBtn) {
        const item = state.items.find((i) => i.id === icsBtn.dataset.exportIcs);
        if (item) {
          downloadFile(`${item.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-reminder.ics`, buildICSContent([item]), 'text/calendar');
          showToast(`Exported 10:00 AM IST calendar alert for ${item.name}`);
        }
        return;
      }

      const editFullBtn = e.target.closest('[data-edit-full]');
      if (editFullBtn) {
        const item = state.items.find((i) => i.id === editFullBtn.dataset.editFull);
        if (item) openItemModal(item);
        return;
      }

      const delBtn = e.target.closest('[data-delete]');
      if (delBtn) {
        const id = delBtn.dataset.delete;
        const itemIndex = state.items.findIndex((i) => i.id === id);
        const item = state.items[itemIndex];
        if (!item) return;
        state.items = state.items.filter((i) => i.id !== id);
        saveItems();
        renderPantry();
        renderScheduleView();
        showUndoToast(`Removed "${item.name}"`, () => {
          state.items.splice(Math.min(itemIndex, state.items.length), 0, item);
          saveItems();
          cloudUpsertItem(item);
          renderPantry();
          renderScheduleView();
          showToast(`Restored "${item.name}"`);
        }, () => cloudDeleteItem(id));
      }
    });

    document.getElementById('items-grid').addEventListener('change', (e) => {
      const toggle = e.target.closest('[data-toggle-reminder]');
      if (!toggle) return;
      const items = state.items.filter((item) => isActiveItem(item) && itemNameKey(item.name) === toggle.dataset.toggleReminder);
      if (items.length) {
        items.forEach((item) => { item.reminderEnabled = toggle.checked; });
        saveItems();
        items.forEach(cloudUpsertItem);
        renderPantry();
        renderScheduleView();
        showToast(`${items[0].name} reminders ${toggle.checked ? 'enabled' : 'paused'}`);
      }
    });

    // Capture & Form handlers
    document.getElementById('camera-file-input').addEventListener('change', (e) => handleFileSelected(e.target.files[0]));
    document.getElementById('upload-file-input').addEventListener('change', (e) => handleFileSelected(e.target.files[0]));
    document.getElementById('start-live-cam-btn').addEventListener('click', startLiveCamera);
    document.getElementById('stop-live-cam-btn').addEventListener('click', () => {
      stopLiveCamera();
      if (!state.capturedImageDataUrl) {
        document.getElementById('capture-preview-wrap').classList.add('hidden');
      }
    });
    document.getElementById('snap-live-cam-btn').addEventListener('click', async () => {
      const video = document.getElementById('camera-video');
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 480;
      canvas.height = video.videoHeight || 480;
      canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
      const rawUrl = canvas.toDataURL('image/jpeg', 0.86);
      stopLiveCamera();
      const { dataUrl, avgColor } = await compressImage(rawUrl, 360);
      state.capturedImageDataUrl = dataUrl;
      document.getElementById('capture-preview-img').src = dataUrl;
      document.getElementById('capture-preview-wrap').classList.remove('hidden');
      const guess = await identifyFromPhoto(dataUrl, 'camera_snap.jpg', avgColor);
      if (guess) {
        const nameInput = document.getElementById('item-name-input');
        if (!nameInput.value.trim()) nameInput.value = guess.name;
        if (guess.suggestedDays) {
          const base = document.getElementById('item-start-date').value || todayIST();
          document.getElementById('item-expiry-date').value = addDays(base, guess.suggestedDays);
        }
        updateFormRulePreview();
      }
    });

    document.querySelectorAll('[data-quick-name]').forEach((chip) => {
      chip.addEventListener('click', () => {
        document.getElementById('item-name-input').value = chip.dataset.quickName;
        const base = document.getElementById('item-start-date').value || todayIST();
        document.getElementById('item-expiry-date').value = addDays(base, Number(chip.dataset.quickDays));
        updateFormRulePreview();
      });
    });

    document.querySelectorAll('[data-add-days]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const base = document.getElementById('item-start-date').value || todayIST();
        document.getElementById('item-expiry-date').value = addDays(base, Number(chip.dataset.addDays));
        updateFormRulePreview();
      });
    });

    document.getElementById('item-start-date').addEventListener('change', updateFormRulePreview);
    document.getElementById('item-expiry-date').addEventListener('change', updateFormRulePreview);

    document.getElementById('item-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const id = document.getElementById('edit-item-id').value;
      const name = document.getElementById('item-name-input').value.trim();
      const startInput = document.getElementById('item-start-date').value;
      const expiryDate = document.getElementById('item-expiry-date').value;
      const reminderEnabled = document.getElementById('item-reminder-toggle').checked;
      const packStatus = document.getElementById('item-pack-status').value;
      const quantity = Math.max(0, Math.trunc(Number(document.getElementById('item-quantity').value)));

      if (!name || !expiryDate) return;

      let savedItem = null;
      if (id) {
        const existing = state.items.find((i) => i.id === id);
        if (existing) {
          existing.name = name;
          existing.startDate = startInput || existing.addedDate || todayIST();
          existing.mfgProvided = Boolean(startInput);
          existing.expiryDate = expiryDate;
          existing.reminderEnabled = reminderEnabled;
          existing.packStatus = packStatus;
          existing.quantity = quantity;
          existing.initialQuantity = Math.max(Number(existing.initialQuantity ?? quantity), quantity);
          existing.disposition = expiryDate < todayIST() ? 'thrown' : quantity === 0 ? 'used' : 'active';
          existing.closedDate = existing.disposition === 'active' ? null : todayIST();
          if (existing.disposition !== 'active') existing.reminderEnabled = false;
          if (state.capturedImageDataUrl) existing.image = state.capturedImageDataUrl;
          savedItem = existing;
        }
        showToast(`Updated "${name}"`);
      } else {
        const addedDate = todayIST();
        savedItem = {
          id: `item-${Date.now()}`,
          name,
          image: state.capturedImageDataUrl || '',
          emoji: '🛒',
          addedDate,
          startDate: startInput || addedDate,
          mfgProvided: Boolean(startInput && startInput !== addedDate),
          expiryDate,
          reminderEnabled,
          packStatus,
          quantity,
          initialQuantity: quantity,
          disposition: expiryDate < todayIST() ? 'thrown' : quantity === 0 ? 'used' : 'active',
          closedDate: expiryDate < todayIST() || quantity === 0 ? todayIST() : null,
          source: state.capturedImageDataUrl ? 'photo' : 'manual'
        };
        if (savedItem.disposition !== 'active') savedItem.reminderEnabled = false;
        state.items.unshift(savedItem);
        showToast(savedItem.disposition === 'active'
          ? `Added "${name}" with 1/4 expiry reminders`
          : savedItem.disposition === 'used'
            ? `Added "${name}" to used item history`
            : `Added "${name}" to thrown item history`);
      }

      saveItems();
      if (savedItem) cloudUpsertItem(savedItem);
      closeModal('item-modal');
      renderPantry();
      renderScheduleView();
    });

    // Calculator
    document.getElementById('calc-days-range').addEventListener('input', (e) => updateCalculator(e.target.value));
    document.querySelectorAll('[data-calc]').forEach((btn) => {
      btn.addEventListener('click', () => updateCalculator(btn.dataset.calc));
    });

    // Schedule Actions
    document.getElementById('enable-browser-notifs-btn').addEventListener('click', async () => {
      if (!('Notification' in window)) {
        showToast('Browser notifications unavailable here — use Export .ics for phone alerts.');
        return;
      }
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        showToast('Alerts enabled! You will be notified at 10:00 AM IST.');
        fireBrowserNotification('FreshKeep Alerts Active', 'Your repeating 1/4 shelf-life reminders are set for 10:00 AM IST.');
      } else {
        showToast('Permission not granted — use Export .ics for guaranteed phone alerts.');
      }
    });

    document.getElementById('test-notif-btn').addEventListener('click', () => {
      const sample = state.items.find(isActiveItem);
      if (!sample) return showToast('Add an item first to test alerts.');
      const sched = computeSchedule(sample);
      const body = `${sample.name}: ${statusBadgeText(sched.daysLeft)}. Repeating every ${sched.intervalDays}d at ${formatTime12(state.settings.notifyTime)} IST.`;
      fireBrowserNotification(`FreshKeep Test Alert`, body);
      showToast(`Test alert: ${body}`);
    });

    document.getElementById('export-all-ics-btn').addEventListener('click', () => {
      downloadFile('freshkeep-10am-ist-reminders.ics', buildICSContent(state.items), 'text/calendar');
      showToast('Downloaded .ics — open it on your phone to automate 10:00 AM IST alerts!');
    });

    document.getElementById('export-json-btn').addEventListener('click', () => {
      const exportPayload = state.items.map(({ image, ...rest }) => ({ ...rest, schedule: computeSchedule({ image, ...rest }) }));
      downloadFile('groceries.json', JSON.stringify(exportPayload, null, 2), 'application/json');
      showToast('Exported groceries.json for cron automation.');
    });

    // Settings
    document.getElementById('settings-save-btn').addEventListener('click', async () => {
      state.settings.notifyTime = document.getElementById('setting-notify-time').value || '10:00';
      state.settings.geminiApiKey = document.getElementById('setting-gemini-key').value.trim();
      state.settings.supabaseUrl = document.getElementById('setting-supabase-url').value.trim();
      state.settings.supabaseAnonKey = document.getElementById('setting-supabase-key').value.trim();
      saveSettings();
      updateISTClock();
      updateCalculator(document.getElementById('calc-days-range').value);
      renderPantry();
      renderScheduleView();
      closeModal('settings-modal');
      await initCloudSync(Boolean(state.settings.supabaseUrl && state.settings.supabaseAnonKey));
      if (!state.settings.supabaseUrl) {
        showToast(`Settings saved · Alerts at ${formatTime12(state.settings.notifyTime)} IST`);
      }
    });

    document.getElementById('settings-sync-now-btn').addEventListener('click', async () => {
      state.settings.supabaseUrl = document.getElementById('setting-supabase-url').value.trim();
      state.settings.supabaseAnonKey = document.getElementById('setting-supabase-key').value.trim();
      saveSettings();
      await initCloudSync(true);
    });

    document.getElementById('settings-reset-demo-btn').addEventListener('click', async () => {
      state.items = buildSampleItems();
      saveItems();
      if (state.supabase) {
        for (const item of state.items) await cloudUpsertItem(item);
      }
      renderPantry();
      renderScheduleView();
      closeModal('settings-modal');
      showToast('Sample pantry items restored');
    });

    document.getElementById('settings-clear-all-btn').addEventListener('click', async () => {
      await cloudClearAll();
      state.items = [];
      saveItems();
      renderPantry();
      renderScheduleView();
      closeModal('settings-modal');
      showToast('Pantry cleared');
    });
  }

  // --- Init ---
  function init() {
    loadState();
    bindEvents();
    updateISTClock();
    updateCalculator(16);
    renderPantry();
    renderScheduleView();
    initCloudSync(false);

    setInterval(() => {
      updateISTClock();
      checkScheduledNotifications();
      if (archiveExpiredItems()) {
        renderPantry();
        renderScheduleView();
      }
    }, 30000);

    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  init();
})();
