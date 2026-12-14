const Storage = (() => {
  const KEY = 'clear_scanner_v1';

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return defaultState();
      const data = JSON.parse(raw);
      return {
        documents: data.documents || [],
        folders: data.folders || [],
        trash: data.trash || [],
        settings: Object.assign({ pageSize: 'a4' }, data.settings || {})
      };
    } catch {
      return defaultState();
    }
  }

  function defaultState() {
    return { documents: [], folders: [], trash: [], settings: { pageSize: 'a4' } };
  }

  function save(state) {
    localStorage.setItem(KEY, JSON.stringify({
      documents: state.documents,
      folders: state.folders,
      trash: state.trash,
      settings: state.settings
    }));
  }

  function uid() {
    return 'id_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function formatDocName(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    return `Scan ${y}-${m}-${d} ${hh}:${mm}`;
  }

  function formatDate(ts) {
    const d = new Date(ts);
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    return `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
  }

  return { load, save, uid, formatDocName, formatDate, KEY };
})();
