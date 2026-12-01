import { collectMediaReferences, isRetiredMediaOrphan, LOCAL_STORAGE_VERSION } from './localDataMigration.js';

const databaseName = 'doosii-shop-application-media';
const storeName = 'files';

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('Trình duyệt không hỗ trợ lưu tệp tải lên.'));
      return;
    }

    const request = window.indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(storeName)) {
        request.result.createObjectStore(storeName);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Không mở được nơi lưu tệp trên trình duyệt.'));
  });
}

async function withStore(mode, operation) {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, mode);
      const request = operation(transaction.objectStore(storeName));
      transaction.oncomplete = () => resolve(request.result);
      request.onerror = () => reject(new Error('Không lưu hoặc đọc được tệp tải lên.'));
      transaction.onabort = () => reject(new Error('Lưu tệp đã bị hủy.'));
    });
  } finally {
    db.close();
  }
}

export function getApplicationMedia(id) {
  return withStore('readonly', store => store.get(id));
}

// One atomic transaction. Unknown keys (including CCCD/application UUIDs),
// archived references and shared images survive. No cloud files are touched.
export async function pruneRetiredMedia({ storage = globalThis.localStorage, open = openDatabase } = {}) {
  const snapshot = storage.getItem('doosii-storage');
  const persisted = JSON.parse(snapshot || 'null');
  if (persisted?.version !== LOCAL_STORAGE_VERSION || !persisted.state?.legacyArchive?.data || !Array.isArray(persisted.state?.sellerVerifications)) {
    throw new Error('Chưa lưu xong lịch sử cũ. Hãy tải lại trang trước khi dọn tệp.');
  }
  const references = collectMediaReferences(persisted.state);
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      let count = 0;
      const transaction = db.transaction(storeName, 'readwrite');
      const current = () => storage.getItem('doosii-storage') === snapshot;
      const cursorRequest = transaction.objectStore(storeName).openCursor();
      transaction.oncomplete = () => resolve(count);
      transaction.onerror = () => reject(new Error('Không dọn được tệp. Bạn có thể thử lại.'));
      transaction.onabort = () => reject(new Error('Dữ liệu đã thay đổi hoặc không dọn được tệp. Bạn có thể thử lại.'));
      cursorRequest.onsuccess = () => {
        try {
          if (!current()) { transaction.abort(); return; }
          const cursor = cursorRequest.result;
          if (!cursor) return;
          if (isRetiredMediaOrphan(cursor.key, references)) { cursor.delete(); count += 1; }
          cursor.continue();
        } catch { transaction.abort(); }
      };
    });
  } finally { db.close(); }
}
