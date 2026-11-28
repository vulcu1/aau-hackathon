const STORAGE_KEY = 'mira-found-reports-v1';
export const FOUND_ITEM_MAX = 60;
export const FOUND_LOCATION_MAX = 160;

export function foundDetails(item, where) {
  if (typeof item !== 'string' || typeof where !== 'string') return null;
  const details = { item: item.trim(), where: where.trim() };
  if (!details.item || !details.where || details.item.length > FOUND_ITEM_MAX || details.where.length > FOUND_LOCATION_MAX) return null;
  return details;
}

export function unreadFoundNotices(state) {
  return state.lostItems.filter((item) => item.notifyUser === state.user && !item.noticeRead);
}

export function loadFoundReports(rooms, users) {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!Array.isArray(saved)) return [];
    return saved.filter((item) => item?.source === 'report' && typeof item.id === 'string' &&
      Object.hasOwn(rooms, item.roomId) && Number.isFinite(item.foundAt) &&
      (item.notifyUser == null || Object.hasOwn(users, item.notifyUser)) && foundDetails(item.item, item.where));
  } catch {
    return [];
  }
}

export function saveFoundReports(items) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items.filter((item) => item.source === 'report')));
  } catch {
    // Reports stay available for this page when the browser restricts storage.
  }
}
