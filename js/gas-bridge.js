(function () {
    'use strict';

    var DEFAULT_GAS_API_URL = 'https://script.google.com/macros/s/AKfycbysATak1-0gHUHCTY53JGhYuW4fNDEoq-lLcfKWuUu7WmC04vpFfsnU17h_xpeHGlMtoQ/exec';
    var STORAGE_KEY = 'bu_gas_api_url';
    var CACHE_PREFIX = 'bu_swr_v1:';
    var SESSION_KEY = 'bu_unified_session_v1';
    var SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 jam sliding session terpadu
    var FRESH_TTL_MS = 5 * 60 * 1000;         // 5 menit: segar (mutasi langsung invalidasi otomatis + sync antar tab)
    var STALE_TTL_MS = 24 * 60 * 60 * 1000;   // 24 jam: tampil instan (SWR), perbarui di latar belakang

    var IDB_NAME = 'bu_portal_cache_db';
    var IDB_VERSION = 1;
    var IDB_CACHE_STORE = 'api_cache';
    var IDB_SESSION_STORE = 'session_meta';
    var SYNC_CHANNEL_NAME = 'bu_portal_sync_v1';

    var CACHEABLE_ACTIONS = {
        getActiveInstansiList: true,
        getSchoolSettings: true,
        getKelasList: true,
        getMapelList: true,
        getListGuru: true,
        getAllUsers: true,
        getAllStudents: true,
        getDaftarSoal: true,
        getDashboardStats: true,
        getTahunPelajaranList: true,
        getTahunPelajaranFromSoal: true,
        getAllGradesSummary: true,
        getGradesInputStatus: true,
        getGuruPendingGradesDetail: true,
        getBukuBesarData: true,
        getCatatanRaport: true,
        getRaportStudentsByKelas: true,
        getRaportStudentDataBatch: true,
        getKonversiHistory: true,
        getKonversiLegger: true,
        getArsipUjianList: true,
        getLjkExamBundle: true,
        getSertifikatCandidateBatch: true,
        getRiwayatSertifikat: true,
        getJadwalUjianBundle: true
    };

    // Invalidasi cache spesifik per modul agar simpan 1 data tidak menghapus cache modul lain
    var WRITE_INVALIDATION_MAP = {
        simpanSoal: ['getDaftarSoal', 'getDashboardStats', 'getTahunPelajaranFromSoal', 'getTahunPelajaranList', 'getLjkExamBundle'],
        simpanBatchSoal: ['getDaftarSoal', 'getDashboardStats', 'getTahunPelajaranFromSoal', 'getTahunPelajaranList', 'getLjkExamBundle'],
        editSoal: ['getDaftarSoal', 'getDashboardStats', 'getLjkExamBundle'],
        hapusSoal: ['getDaftarSoal', 'getDashboardStats', 'getTahunPelajaranFromSoal', 'getLjkExamBundle'],
        simpanGrades: [
            'getGrades', 'getAllGradesSummary', 'getGradesInputStatus',
            'getGuruPendingGradesDetail', 'getBukuBesarData', 'getRaportPdfBundle',
            'getRaportStudentDataBatch', 'getDashboardStats', 'getKonversiLegger', 'getLjkExamBundle',
            'getSertifikatCandidateBatch', 'getTahunPelajaranList'
        ],
        simpanNilaiLjk: [
            'getGrades', 'getAllGradesSummary', 'getGradesInputStatus',
            'getGuruPendingGradesDetail', 'getBukuBesarData', 'getRaportPdfBundle',
            'getRaportStudentDataBatch', 'getDashboardStats', 'getKonversiLegger', 'getLjkExamBundle',
            'getSertifikatCandidateBatch', 'getTahunPelajaranList'
        ],
        arsipkanDataUjian: [
            'getArsipUjianList', 'getDaftarSoal', 'getGrades', 'getAllGradesSummary',
            'getGradesInputStatus', 'getBukuBesarData', 'getCatatanRaport',
            'getRaportPdfBundle', 'getRaportStudentDataBatch', 'getKonversiLegger',
            'getKonversiHistory', 'getGuruPendingGradesDetail', 'getTahunPelajaranFromSoal',
            'getTahunPelajaranList', 'getDashboardStats', 'getLjkExamBundle', 'getSertifikatCandidateBatch'
        ],
        hapusPaketNilai: [
            'getGrades', 'getAllGradesSummary', 'getGradesInputStatus',
            'getGuruPendingGradesDetail', 'getBukuBesarData', 'getRaportPdfBundle',
            'getRaportStudentDataBatch', 'getDashboardStats', 'getKonversiLegger', 'getLjkExamBundle',
            'getSertifikatCandidateBatch', 'getTahunPelajaranList'
        ],
        saveKonversiResults: [
            'getGrades', 'getAllGradesSummary', 'getGradesInputStatus',
            'getGuruPendingGradesDetail', 'getBukuBesarData', 'getRaportPdfBundle',
            'getRaportStudentDataBatch', 'getKonversiHistory', 'getKonversiLegger',
            'getDashboardStats', 'getLjkExamBundle', 'getSertifikatCandidateBatch', 'getTahunPelajaranList'
        ],
        restoreKonversiValues: [
            'getGrades', 'getAllGradesSummary', 'getGradesInputStatus',
            'getGuruPendingGradesDetail', 'getBukuBesarData', 'getRaportPdfBundle',
            'getRaportStudentDataBatch', 'getKonversiHistory', 'getKonversiLegger',
            'getDashboardStats', 'getLjkExamBundle', 'getSertifikatCandidateBatch', 'getTahunPelajaranList'
        ],
        deleteKonversiLog: ['getKonversiHistory'],
        simpanSiswa: [
            'getAllStudents', 'getRaportStudentsByKelas', 'getRaportPdfBundle',
            'getRaportStudentDataBatch', 'getBukuBesarData', 'getCatatanRaport',
            'getGrades', 'getAllGradesSummary', 'getGradesInputStatus',
            'getGuruPendingGradesDetail', 'getKonversiLegger', 'getLjkExamBundle', 'getDashboardStats',
            'getSertifikatCandidateBatch', 'getJadwalUjianBundle'
        ],
        importStudentsBulk: [
            'getAllStudents', 'getRaportStudentsByKelas', 'getRaportPdfBundle',
            'getRaportStudentDataBatch', 'getBukuBesarData', 'getCatatanRaport',
            'getGrades', 'getAllGradesSummary', 'getGradesInputStatus',
            'getGuruPendingGradesDetail', 'getKonversiLegger', 'getLjkExamBundle', 'getDashboardStats',
            'getSertifikatCandidateBatch', 'getJadwalUjianBundle'
        ],
        hapusSiswa: [
            'getAllStudents', 'getRaportStudentsByKelas', 'getRaportPdfBundle',
            'getRaportStudentDataBatch', 'getBukuBesarData', 'getCatatanRaport',
            'getGrades', 'getAllGradesSummary', 'getGradesInputStatus',
            'getGuruPendingGradesDetail', 'getKonversiLegger', 'getLjkExamBundle', 'getDashboardStats',
            'getSertifikatCandidateBatch', 'getJadwalUjianBundle'
        ],
        promosiSiswa: [
            'getAllStudents', 'getRaportStudentsByKelas', 'getRaportPdfBundle',
            'getRaportStudentDataBatch', 'getBukuBesarData', 'getCatatanRaport',
            'getGrades', 'getAllGradesSummary', 'getGradesInputStatus',
            'getGuruPendingGradesDetail', 'getKonversiLegger', 'getLjkExamBundle', 'getDashboardStats',
            'getSertifikatCandidateBatch', 'getJadwalUjianBundle'
        ],
        tambahKolomSiswa: ['getAllStudents', 'getRaportPdfBundle'],
        simpanCatatanRaport: ['getCatatanRaport', 'getRaportPdfBundle', 'getRaportStudentDataBatch'],
        tambahKolomCatatan: ['getCatatanRaport', 'getRaportPdfBundle'],
        simpanSchoolSettings: ['getSchoolSettings', 'getRaportPdfBundle', 'getBukuBesarData', 'getLjkExamBundle', 'getSertifikatCandidateBatch', 'getRiwayatSertifikat', 'getJadwalUjianBundle', 'getGuruPendingGradesDetail'],
        simpanJadwalUjian: ['getJadwalUjianBundle', 'getSchoolSettings'],
        terbitkanSertifikatBatch: ['getRiwayatSertifikat', 'getSchoolSettings', 'getSertifikatCandidateBatch'],
        updateStatusSertifikat: ['getRiwayatSertifikat'],
        arsipkanTampilanSertifikat: ['getRiwayatSertifikat'],
        simpanSertifikatWaliKelasTtd: ['getSchoolSettings', 'getSertifikatCandidateBatch', 'getRiwayatSertifikat'],
        hapusSertifikatRiwayat: ['getRiwayatSertifikat'],
        simpanUserBaru: ['getAllUsers', 'getListGuru', 'getDashboardStats'],
        importUsersBulk: ['getAllUsers', 'getListGuru', 'getDashboardStats'],
        hapusUser: ['getAllUsers', 'getListGuru', 'getDashboardStats'],
        simpanMapel: ['getMapelList', 'getDashboardStats', 'getJadwalUjianBundle', 'getBukuBesarData', 'getKonversiLegger'],
        tambahMapel: ['getMapelList', 'getDashboardStats', 'getJadwalUjianBundle', 'getBukuBesarData', 'getKonversiLegger', 'getRaportPdfBundle', 'getRaportStudentDataBatch', 'getSertifikatCandidateBatch'],
        editMapel: [
            'getMapelList', 'getDaftarSoal', 'getGrades', 'getAllGradesSummary',
            'getGradesInputStatus', 'getGuruPendingGradesDetail', 'getBukuBesarData', 'getRaportPdfBundle',
            'getRaportStudentDataBatch', 'getKonversiLegger', 'getLjkExamBundle', 'getDashboardStats',
            'getSertifikatCandidateBatch', 'getJadwalUjianBundle'
        ],
        hapusMapel: ['getMapelList', 'getDashboardStats', 'getJadwalUjianBundle', 'getBukuBesarData', 'getKonversiLegger', 'getRaportPdfBundle', 'getRaportStudentDataBatch', 'getSertifikatCandidateBatch'],
        simpanInstansi: ['getActiveInstansiList', 'getJadwalUjianBundle'],
        tambahInstansi: ['getActiveInstansiList', 'getJadwalUjianBundle'],
        hapusInstansi: ['getActiveInstansiList', 'getJadwalUjianBundle'],
        simpanInstansiPortal: ['getActiveInstansiList', 'getJadwalUjianBundle'],
        hapusInstansiPortal: ['getActiveInstansiList', 'getJadwalUjianBundle'],
        restoreDatabaseBackup: Object.keys(CACHEABLE_ACTIONS)
    };

    var memoryCache = new Map();
    var inflightRequests = new Map();
    var activeSyncCount = 0;
    var idbDb = null;
    var idbAvailable = typeof indexedDB !== 'undefined';
    var syncChannel = null;
    var crossTabLogoutListeners = [];
    var crossTabUpdateListeners = [];
    var lastWarmupStamp = '';

    // =========================================================================
    // 1. INDEXEDDB PERSISTENT CACHE ENGINE (L2) + L1 MEMORY HYDRATION
    // =========================================================================

    function openIdb() {
        if (!idbAvailable) return Promise.resolve(null);
        if (idbDb) return Promise.resolve(idbDb);

        return new Promise(function (resolve) {
            try {
                var req = indexedDB.open(IDB_NAME, IDB_VERSION);
                req.onupgradeneeded = function (ev) {
                    var db = ev.target.result;
                    if (!db.objectStoreNames.contains(IDB_CACHE_STORE)) {
                        var store = db.createObjectStore(IDB_CACHE_STORE, { keyPath: 'key' });
                        store.createIndex('by_action', 'action', { unique: false });
                        store.createIndex('by_ts', 'ts', { unique: false });
                    }
                    if (!db.objectStoreNames.contains(IDB_SESSION_STORE)) {
                        db.createObjectStore(IDB_SESSION_STORE, { keyPath: 'id' });
                    }
                };
                req.onsuccess = function (ev) {
                    idbDb = ev.target.result;
                    idbDb.onversionchange = function () {
                        if (idbDb) idbDb.close();
                        idbDb = null;
                    };
                    resolve(idbDb);
                };
                req.onerror = function () {
                    idbAvailable = false;
                    resolve(null);
                };
                req.onblocked = function () {
                    resolve(null);
                };
            } catch (e) {
                idbAvailable = false;
                resolve(null);
            }
        });
    }

    function idbPutCache(key, action, data, ts) {
        return openIdb().then(function (db) {
            if (!db) return false;
            return new Promise(function (resolve) {
                try {
                    var tx = db.transaction(IDB_CACHE_STORE, 'readwrite');
                    var store = tx.objectStore(IDB_CACHE_STORE);
                    var approxBytes = 0;
                    try {
                        approxBytes = JSON.stringify(data).length * 2;
                    } catch (e) {}
                    store.put({
                        key: key,
                        action: action,
                        ts: ts,
                        data: data,
                        approxBytes: approxBytes
                    });
                    tx.oncomplete = function () { resolve(true); };
                    tx.onerror = function () { resolve(false); };
                } catch (e) {
                    resolve(false);
                }
            });
        });
    }

    function idbGetCache(key) {
        return openIdb().then(function (db) {
            if (!db) return null;
            return new Promise(function (resolve) {
                try {
                    var tx = db.transaction(IDB_CACHE_STORE, 'readonly');
                    var req = tx.objectStore(IDB_CACHE_STORE).get(key);
                    req.onsuccess = function () { resolve(req.result || null); };
                    req.onerror = function () { resolve(null); };
                } catch (e) {
                    resolve(null);
                }
            });
        });
    }

    function idbDeleteByActions(actionList) {
        return openIdb().then(function (db) {
            if (!db) return false;
            return new Promise(function (resolve) {
                try {
                    var tx = db.transaction(IDB_CACHE_STORE, 'readwrite');
                    var store = tx.objectStore(IDB_CACHE_STORE);
                    if (!actionList || actionList.length === 0) {
                        store.clear();
                    } else {
                        var idx = store.index('by_action');
                        actionList.forEach(function (act) {
                            var range = IDBKeyRange.only(act);
                            var cursorReq = idx.openKeyCursor(range);
                            cursorReq.onsuccess = function (e) {
                                var cursor = e.target.result;
                                if (cursor) {
                                    store.delete(cursor.primaryKey);
                                    cursor.continue();
                                }
                            };
                        });
                    }
                    tx.oncomplete = function () { resolve(true); };
                    tx.onerror = function () { resolve(false); };
                } catch (e) {
                    resolve(false);
                }
            });
        });
    }

    function idbPutSession(sessionObj) {
        return openIdb().then(function (db) {
            if (!db) return false;
            return new Promise(function (resolve) {
                try {
                    var tx = db.transaction(IDB_SESSION_STORE, 'readwrite');
                    var store = tx.objectStore(IDB_SESSION_STORE);
                    if (sessionObj) {
                        store.put({ id: 'active_session', payload: sessionObj, ts: Date.now() });
                    } else {
                        store.delete('active_session');
                    }
                    tx.oncomplete = function () { resolve(true); };
                    tx.onerror = function () { resolve(false); };
                } catch (e) {
                    resolve(false);
                }
            });
        });
    }

    function idbGetStats() {
        return openIdb().then(function (db) {
            if (!db) return { idbCount: 0, idbBytes: 0, engine: 'localStorage' };
            return new Promise(function (resolve) {
                try {
                    var tx = db.transaction(IDB_CACHE_STORE, 'readonly');
                    var req = tx.objectStore(IDB_CACHE_STORE).getAll();
                    req.onsuccess = function () {
                        var rows = req.result || [];
                        var totalBytes = 0;
                        rows.forEach(function (r) { totalBytes += (r.approxBytes || 0); });
                        resolve({ idbCount: rows.length, idbBytes: totalBytes, engine: 'IndexedDB' });
                    };
                    req.onerror = function () { resolve({ idbCount: 0, idbBytes: 0, engine: 'IndexedDB' }); };
                } catch (e) {
                    resolve({ idbCount: 0, idbBytes: 0, engine: 'localStorage' });
                }
            });
        });
    }

    // Pra-hidrasi seluruh cache IndexedDB yang belum kedaluwarsa ke RAM (L1) saat script pertama dimuat
    function hydrateMemoryFromIdb() {
        return openIdb().then(function (db) {
            if (!db) return 0;
            return new Promise(function (resolve) {
                try {
                    var now = Date.now();
                    var tx = db.transaction(IDB_CACHE_STORE, 'readwrite');
                    var store = tx.objectStore(IDB_CACHE_STORE);
                    var req = store.openCursor();
                    var loaded = 0;
                    req.onsuccess = function (ev) {
                        var cursor = ev.target.result;
                        if (!cursor) return;
                        var rec = cursor.value;
                        if (!rec || typeof rec.ts !== 'number' || (now - rec.ts) > STALE_TTL_MS) {
                            cursor.delete();
                        } else {
                            if (!memoryCache.has(rec.key)) {
                                memoryCache.set(rec.key, { ts: rec.ts, data: rec.data, action: rec.action });
                            }
                            loaded++;
                        }
                        cursor.continue();
                    };
                    tx.oncomplete = function () { resolve(loaded); };
                    tx.onerror = function () { resolve(loaded); };
                } catch (e) {
                    resolve(0);
                }
            });
        });
    }

    var idbHydrationPromise = hydrateMemoryFromIdb();

    function waitForHydrationCapped(maxMs) {
        return Promise.race([
            idbHydrationPromise,
            new Promise(function (resolve) { setTimeout(resolve, maxMs || 120); })
        ]);
    }

    // =========================================================================
    // 2. CROSS-TAB SYNC (BroadcastChannel + storage event fallback)
    // =========================================================================

    function broadcastSync(msg) {
        try {
            if (syncChannel) {
                syncChannel.postMessage(msg);
            }
        } catch (e) {}
    }

    function initCrossTabSync() {
        if (typeof BroadcastChannel !== 'undefined') {
            try {
                syncChannel = new BroadcastChannel(SYNC_CHANNEL_NAME);
                syncChannel.onmessage = function (ev) {
                    var msg = ev && ev.data;
                    if (!msg || !msg.type) return;
                    if (msg.type === 'cache_invalidate') {
                        invalidateMemoryAndLocal(msg.actions || null);
                        crossTabUpdateListeners.forEach(function (fn) { try { fn(msg); } catch (e) {} });
                    } else if (msg.type === 'session_logout') {
                        crossTabLogoutListeners.forEach(function (fn) { try { fn(); } catch (e) {} });
                    }
                };
            } catch (e) {
                syncChannel = null;
            }
        }

        window.addEventListener('storage', function (ev) {
            if (ev.key === SESSION_KEY && !ev.newValue) {
                crossTabLogoutListeners.forEach(function (fn) { try { fn(); } catch (e) {} });
            }
        });
    }

    // =========================================================================
    // 3. CACHE READ / WRITE / GRANULAR INVALIDATION
    // =========================================================================

    function updateSyncBar(delta) {
        activeSyncCount = Math.max(0, activeSyncCount + delta);
        var bar = document.getElementById('buSyncBar');
        if (bar) {
            bar.classList.toggle('is-syncing', activeSyncCount > 0);
        }
    }

    function getApiUrl() {
        try {
            var saved = localStorage.getItem(STORAGE_KEY);
            if (saved && /^https:\/\/script\.google\.com\/macros\/s\/.+\/exec$/i.test(saved.trim())) {
                return saved.trim();
            }
        } catch (e) {}
        return DEFAULT_GAS_API_URL;
    }

    function setApiUrl(url) {
        var clean = String(url || '').trim();
        if (!/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec$/i.test(clean)) {
            return { ok: false, message: 'URL harus berupa alamat Web App Google Apps Script yang diakhiri /exec.' };
        }
        try {
            localStorage.setItem(STORAGE_KEY, clean);
        } catch (e) {}
        clearCache();
        return { ok: true, url: clean };
    }

    function resetApiUrl() {
        try {
            localStorage.removeItem(STORAGE_KEY);
        } catch (e) {}
        clearCache();
        return DEFAULT_GAS_API_URL;
    }

    function stableStringify(val) {
        if (val === null || val === undefined) return 'null';
        if (typeof val !== 'object') return JSON.stringify(val);
        if (Array.isArray(val)) {
            return '[' + val.map(stableStringify).join(',') + ']';
        }
        var keys = Object.keys(val).sort();
        return '{' + keys.map(function (k) {
            return JSON.stringify(k) + ':' + stableStringify(val[k]);
        }).join(',') + '}';
    }

    function normalizeRoleForCacheKey(role) {
        var r = String(role || '').trim().toLowerCase();
        if (r === 'super admin' || r === 'superadmin' || r === 'super_admin') return 'super_admin';
        if (r === 'admin instansi' || r === 'admin_instansi' || r === 'admininstansi') return 'admin_instansi';
        if (r === 'admin') return 'admin';
        return 'guru';
    }

    function makeCacheKey(action, args) {
        var list = Array.isArray(args) ? args : [];
        try {
            if (action === 'getDaftarSoal' && list[0] && typeof list[0] === 'object') {
                var ctx = list[0];
                var instVal = String(ctx.selectedInstansi || ctx.instansi || '').trim().toUpperCase();
                return action + ':' + stableStringify([{
                    instansi: instVal,
                    role: normalizeRoleForCacheKey(ctx.role),
                    mapel: ctx.mapel || '',
                    kelas: ctx.kelas || '',
                    kombinasi: ctx.kombinasi || ''
                }]);
            }
            if (action === 'getJadwalUjianBundle' && list[0] && typeof list[0] === 'object') {
                var jInst = String(list[0].instansi || '').trim().toUpperCase();
                var jRole = list[1] ? normalizeRoleForCacheKey(list[1].role) : '';
                return action + ':' + stableStringify([{ instansi: jInst, role: jRole }]);
            }
            if ((action === 'getAllUsers' || action === 'getRiwayatSertifikat') && list.length >= 1) {
                var uInst = String(list[0] || '').trim().toUpperCase();
                var uRole = list[1] ? normalizeRoleForCacheKey(list[1].role) : '';
                return action + ':' + stableStringify([uInst, uRole]);
            }
            if (action === 'getGuruPendingGradesDetail' && list[0] && typeof list[0] === 'object') {
                return action + ':' + stableStringify([{
                    instansi: String(list[0].instansi || '').trim().toUpperCase(),
                    allowedCombinations: Array.isArray(list[0].allowedCombinations) ? list[0].allowedCombinations : []
                }]);
            }
            return action + ':' + stableStringify(list);
        } catch (e) {
            return action + ':[]';
        }
    }

    function readCacheSync(key) {
        var entry = memoryCache.get(key);
        if (!entry) {
            try {
                var raw = localStorage.getItem(CACHE_PREFIX + key);
                if (raw) {
                    entry = JSON.parse(raw);
                    memoryCache.set(key, entry);
                }
            } catch (e) {}
        }
        if (!entry || typeof entry.ts !== 'number') return null;
        var age = Date.now() - entry.ts;
        if (age > STALE_TTL_MS) {
            memoryCache.delete(key);
            try { localStorage.removeItem(CACHE_PREFIX + key); } catch (e) {}
            return null;
        }
        return {
            data: entry.data,
            fresh: age <= FRESH_TTL_MS
        };
    }

    function readCacheAsync(key) {
        var syncHit = readCacheSync(key);
        if (syncHit) return Promise.resolve(syncHit);

        return waitForHydrationCapped(120).then(function () {
            var afterHydrate = readCacheSync(key);
            if (afterHydrate) return afterHydrate;
            return idbGetCache(key).then(function (rec) {
                if (!rec || typeof rec.ts !== 'number') return null;
                var age = Date.now() - rec.ts;
                if (age > STALE_TTL_MS) return null;
                memoryCache.set(key, { ts: rec.ts, data: rec.data, action: rec.action });
                return {
                    data: rec.data,
                    fresh: age <= FRESH_TTL_MS
                };
            });
        });
    }

    function writeCache(key, action, data) {
        var ts = Date.now();
        var entry = { ts: ts, data: data, action: action };
        memoryCache.set(key, entry);

        // L2 Utama: IndexedDB (mendukung payload besar Bank Soal, Foto WebP 3x4, & Raport)
        idbPutCache(key, action, data, ts);

        // Fallback cepat untuk payload ringan-menengah (< 180KB) di localStorage agar cold start 0ms
        try {
            var serialized = JSON.stringify(entry);
            if (serialized.length < 180000) {
                localStorage.setItem(CACHE_PREFIX + key, serialized);
            }
        } catch (e) {}
    }

    function clearLocalStorageCache(actionList) {
        try {
            var toDelete = [];
            for (var i = 0; i < localStorage.length; i++) {
                var k = localStorage.key(i);
                if (!k || k.indexOf(CACHE_PREFIX) !== 0) continue;
                if (!actionList || actionList.length === 0) {
                    toDelete.push(k);
                } else {
                    for (var a = 0; a < actionList.length; a++) {
                        if (k.indexOf(CACHE_PREFIX + actionList[a] + ':') === 0) {
                            toDelete.push(k);
                            break;
                        }
                    }
                }
            }
            for (var j = 0; j < toDelete.length; j++) {
                localStorage.removeItem(toDelete[j]);
            }
        } catch (e) {}
    }

    function invalidateMemoryAndLocal(actionList) {
        if (!actionList || actionList.length === 0) {
            memoryCache.clear();
            clearLocalStorageCache(null);
            return;
        }
        memoryCache.forEach(function (_v, k) {
            for (var i = 0; i < actionList.length; i++) {
                if (k.indexOf(actionList[i] + ':') === 0) {
                    memoryCache.delete(k);
                    break;
                }
            }
        });
        clearLocalStorageCache(actionList);
    }

    function clearCache(actionOrList) {
        var actionList = null;
        if (Array.isArray(actionOrList)) {
            actionList = actionOrList;
        } else if (typeof actionOrList === 'string' && actionOrList.trim()) {
            actionList = [actionOrList.trim()];
        }
        invalidateMemoryAndLocal(actionList);
        idbDeleteByActions(actionList);
        broadcastSync({ type: 'cache_invalidate', actions: actionList });
    }

    function isWriteAction(action) {
        return Boolean(WRITE_INVALIDATION_MAP[action]) ||
            /^(simpan|hapus|tambah|edit|promosi|save|restore|delete|generate|arsipkan|terbitkan|update)/i.test(action);
    }

    function invalidateForWriteAction(action) {
        var mapped = WRITE_INVALIDATION_MAP[action];
        if (mapped && mapped.length > 0) {
            clearCache(mapped);
        } else {
            clearCache();
        }
    }

    // =========================================================================
    // 4. NETWORK ENGINE + IN-FLIGHT DEDUPLICATION
    // =========================================================================

    function fetchGasNetwork(action, args, options) {
        var opts = options || {};
        var key = makeCacheKey(action, args);
        var cacheable = Boolean(CACHEABLE_ACTIONS[action]);

        if (cacheable && inflightRequests.has(key)) {
            return inflightRequests.get(key);
        }

        var customStored = '';
        try { customStored = String(localStorage.getItem(STORAGE_KEY) || '').trim(); } catch (e) {}
        var customUrl = getApiUrl();
        var useProxy = false;
        var endpoint = useProxy ? '/api/gas' : customUrl;
        var headers = {
            'Content-Type': 'text/plain;charset=utf-8'
        };
        if (useProxy && customStored) {
            headers['X-BU-GAS-URL'] = customStored;
            headers['X-BU-GAS-CUSTOM'] = '1';
        }

        if (!opts.silent) updateSyncBar(1);
        var reqPromise = fetch(endpoint, {
            method: 'POST',
            headers: headers,
            body: JSON.stringify({ action: action, args: args }),
            redirect: 'follow'
        })
            .then(function (response) {
                return response.text().then(function (rawText) {
                    var parsed;
                    try {
                        parsed = JSON.parse(rawText);
                    } catch (e) {
                        throw new Error('Respons server bukan JSON (HTTP ' + response.status + '). Deploy ulang Kode.gs terbaru di Google Apps Script.');
                    }
                    return parsed;
                });
            })
            .then(function (parsed) {
                if (parsed && parsed.ok === true) {
                    if (cacheable) {
                        var isAppErr = Boolean(parsed.result && typeof parsed.result === 'object' && parsed.result.success === false);
                        if (!isAppErr) {
                            writeCache(key, action, parsed.result);
                        }
                    } else if (isWriteAction(action)) {
                        invalidateForWriteAction(action);
                    }
                    return parsed.result;
                }
                throw new Error((parsed && parsed.error) || 'Permintaan API ditolak oleh server.');
            })
            .finally(function () {
                if (!opts.silent) updateSyncBar(-1);
                inflightRequests.delete(key);
            });

        if (cacheable) {
            inflightRequests.set(key, reqPromise);
        }
        return reqPromise;
    }

    // Prefetch hanya jika data belum segar di cache (tidak boros kuota)
    function prefetchIfStale(action, args) {
        if (navigator.onLine === false) return Promise.resolve();
        var key = makeCacheKey(action, args);
        return readCacheAsync(key).then(function (hit) {
            if (hit && hit.fresh) return hit.data;
            return fetchGasNetwork(action, args, { silent: true }).catch(function () {});
        });
    }

    // =========================================================================
    // 5. UNIFIED SESSION MANAGER (POLA SIPADU: TTL, MULTI-TAB, BACKGROUND PREFETCH)
    // =========================================================================

    function readRawUnifiedSession() {
        var raw = null;
        try {
            raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
        } catch (e) {}

        if (raw) {
            try {
                var parsed = JSON.parse(raw);
                if (parsed && parsed.user && parsed.user.role) {
                    if (typeof parsed.expiresAt === 'number' && Date.now() > parsed.expiresAt) {
                        clearUnifiedSession(false);
                        return null;
                    }
                    return parsed;
                }
            } catch (e) {}
        }

        // Migrasi otomatis dari format sesi lama (bu_user_session)
        try {
            var legacyUserStr = localStorage.getItem('bu_user_session') || sessionStorage.getItem('bu_user_session');
            if (legacyUserStr) {
                var legacyUser = JSON.parse(legacyUserStr);
                if (legacyUser && legacyUser.role) {
                    var legacyInstansi = null;
                    var legacyInstStr = localStorage.getItem('currentInstansi') || sessionStorage.getItem('currentInstansi');
                    if (legacyInstStr) {
                        try { legacyInstansi = JSON.parse(legacyInstStr); } catch (e) {}
                    }
                    var legacyMenu = sessionStorage.getItem('bu_active_menu') || 'dashboard';
                    return saveUnifiedSession(legacyUser, legacyInstansi, legacyMenu);
                }
            }
        } catch (e) {}

        return null;
    }

    function saveUnifiedSession(user, instansi, activeMenu) {
        if (!user || !user.role) return null;
        var now = Date.now();
        var existing = null;
        try {
            var prevRaw = localStorage.getItem(SESSION_KEY);
            if (prevRaw) existing = JSON.parse(prevRaw);
        } catch (e) {}

        var isSameUser = Boolean(
            existing && existing.user &&
            String(existing.user.id || existing.user.nama || '') === String(user.id || user.nama || '') &&
            String(existing.user.role || '') === String(user.role || '')
        );
        var sessionObj = {
            user: user,
            instansi: instansi !== undefined ? instansi : (isSameUser ? (existing.instansi || null) : null),
            activeMenu: activeMenu || (isSameUser && existing.activeMenu) || 'dashboard',
            createdAt: (isSameUser && existing.createdAt) || now,
            lastActiveAt: now,
            expiresAt: now + SESSION_TTL_MS
        };

        try {
            var str = JSON.stringify(sessionObj);
            localStorage.setItem(SESSION_KEY, str);
            sessionStorage.setItem(SESSION_KEY, str);
            // Tetap jaga kompatibilitas key lama untuk fungsi eksisting
            localStorage.setItem('bu_user_session', JSON.stringify(user));
            sessionStorage.setItem('bu_user_session', JSON.stringify(user));
            if (sessionObj.instansi) {
                localStorage.setItem('currentInstansi', JSON.stringify(sessionObj.instansi));
                sessionStorage.setItem('currentInstansi', JSON.stringify(sessionObj.instansi));
            }
            sessionStorage.setItem('bu_active_menu', sessionObj.activeMenu);
        } catch (e) {}

        idbPutSession(sessionObj);
        return sessionObj;
    }

    function touchUnifiedSession(activeMenu) {
        var current = readRawUnifiedSession();
        if (!current) return null;
        return saveUnifiedSession(current.user, current.instansi, activeMenu || current.activeMenu);
    }

    function clearUnifiedSession(broadcast) {
        try {
            localStorage.removeItem(SESSION_KEY);
            sessionStorage.removeItem(SESSION_KEY);
            localStorage.removeItem('bu_user_session');
            sessionStorage.removeItem('bu_user_session');
            localStorage.removeItem('currentInstansi');
            sessionStorage.removeItem('currentInstansi');
            sessionStorage.removeItem('bu_active_menu');
        } catch (e) {}
        lastWarmupStamp = '';
        idbPutSession(null);
        if (broadcast !== false) {
            broadcastSync({ type: 'session_logout' });
        }
    }

    function isAnyAdminSessionUser(user) {
        if (!user || !user.role) return false;
        var r = String(user.role).trim().toLowerCase();
        return r === 'admin' || r === 'super admin' || r === 'admin instansi';
    }

    function isAdminInstansiSessionUser(user) {
        if (!user || !user.role) return false;
        var r = String(user.role).trim().toLowerCase();
        var inst = String(user.instansi || '').trim().toUpperCase();
        if (inst === 'ALL') inst = '';
        return r === 'admin instansi' || (r === 'admin' && Boolean(inst));
    }

    function warmUpSessionData(user, instansiCode) {
        if (!user || !user.role || navigator.onLine === false) return Promise.resolve();
        var inst = isAdminInstansiSessionUser(user)
            ? String(user.instansi || 'PONPES').trim().toUpperCase()
            : String(instansiCode || user.instansi || 'PONPES').trim().toUpperCase();
        var stamp = user.role + ':' + (user.id || user.nama || '') + ':' + inst;
        if (lastWarmupStamp === stamp) return Promise.resolve();
        lastWarmupStamp = stamp;

        var soalCtx = {
            role: user.role,
            nama: user.nama || '',
            mapel: typeof user.mapel === 'string' ? user.mapel : JSON.stringify(user.allowedMapel || user.mapel || 'ALL'),
            kelas: typeof user.kelas === 'string' ? user.kelas : JSON.stringify(user.allowedKelas || user.kelas || 'ALL'),
            kombinasi: typeof user.kombinasi === 'string' ? user.kombinasi : JSON.stringify(user.allowedCombinations || user.kombinasi || 'ALL'),
            selectedInstansi: inst,
            instansi: inst
        };

        var userCtxLite = {
            role: user.role,
            nama: user.nama || '',
            instansi: user.instansi || '',
            mapel: soalCtx.mapel,
            kelas: soalCtx.kelas,
            kombinasi: soalCtx.kombinasi,
            allowedCombinations: Array.isArray(user.allowedCombinations) ? user.allowedCombinations : undefined
        };

        var runLegacyWarmup = function () {
            var tasks = [
                ['getSchoolSettings', [inst]],
                ['getKelasList', [inst]],
                ['getMapelList', [inst]],
                ['getTahunPelajaranList', [inst]],
                ['getTahunPelajaranFromSoal', [inst]],
                ['getDaftarSoal', [soalCtx]],
                ['getJadwalUjianBundle', [{ instansi: inst }, userCtxLite]]
            ];
            if (isAnyAdminSessionUser(user)) {
                tasks.push(['getDashboardStats', [inst]]);
                tasks.push(['getAllStudents', [inst]]);
                tasks.push(['getListGuru', [inst]]);
                tasks.push(['getAllUsers', [inst, userCtxLite]]);
                tasks.push(['getAllGradesSummary', [inst]]);
                tasks.push(['getGradesInputStatus', [inst]]);
                tasks.push(['getRiwayatSertifikat', [inst, userCtxLite]]);
            }
            var idx = 0;
            function runBatch() {
                if (idx >= tasks.length) return Promise.resolve();
                var slice = tasks.slice(idx, idx + 3);
                idx += 3;
                return Promise.all(slice.map(function (t) {
                    return prefetchIfStale(t[0], t[1]);
                })).then(function () {
                    return new Promise(function (r) { setTimeout(r, 80); });
                }).then(runBatch);
            }
            return runBatch();
        };

        var seedEntry = function (action, args, val) {
            if (val === null || val === undefined) return;
            if (typeof val === 'object' && val.success === false) return;
            writeCache(makeCacheKey(action, args), action, val);
        };

        return new Promise(function (resolve) {
            setTimeout(function () {
                fetchGasNetwork('getSessionBootstrapBundle', [{ instansi: inst }, userCtxLite], { silent: true })
                    .then(function (res) {
                        if (!res || !res.success || !res.bundle) {
                            return runLegacyWarmup();
                        }
                        var b = res.bundle;
                        var bInst = String(res.instansi || inst).trim().toUpperCase();
                        var bSoalCtx = Object.assign({}, soalCtx, { selectedInstansi: bInst, instansi: bInst });

                        seedEntry('getSchoolSettings', [bInst], b.schoolSettings);
                        seedEntry('getKelasList', [bInst], b.kelasList);
                        seedEntry('getMapelList', [bInst], b.mapelList);
                        seedEntry('getTahunPelajaranList', [bInst], b.tahunPelajaranList);
                        seedEntry('getTahunPelajaranFromSoal', [bInst], b.tahunPelajaranFromSoal);
                        seedEntry('getDaftarSoal', [bSoalCtx], b.daftarSoal);
                        seedEntry('getJadwalUjianBundle', [{ instansi: bInst }, userCtxLite], b.jadwalBundle);

                        if (b.dashboardStats) seedEntry('getDashboardStats', [bInst], b.dashboardStats);
                        if (b.allStudents) seedEntry('getAllStudents', [bInst], b.allStudents);
                        if (b.listGuru) seedEntry('getListGuru', [bInst], b.listGuru);
                        if (b.allUsers) seedEntry('getAllUsers', [bInst, userCtxLite], b.allUsers);
                        if (b.gradesSummary) seedEntry('getAllGradesSummary', [bInst], b.gradesSummary);
                        if (b.gradesStatus) seedEntry('getGradesInputStatus', [bInst], b.gradesStatus);
                        if (b.riwayatSertifikat) seedEntry('getRiwayatSertifikat', [bInst, userCtxLite], b.riwayatSertifikat);
                        if (b.pendingGrades) {
                            seedEntry('getGuruPendingGradesDetail', [{
                                allowedCombinations: Array.isArray(user.allowedCombinations) ? user.allowedCombinations : [],
                                instansi: bInst
                            }], b.pendingGrades);
                        }

                        try {
                            window.dispatchEvent(new CustomEvent('bu:bootstrap-ready', {
                                detail: { instansi: bInst, bundle: b }
                            }));
                        } catch (e) {}
                    })
                    .catch(function () {
                        return runLegacyWarmup();
                    })
                    .finally(resolve);
            }, 80);
        });
    }

    window.BU_SESSION = {
        get: readRawUnifiedSession,
        getSession: readRawUnifiedSession,
        save: saveUnifiedSession,
        touch: touchUnifiedSession,
        setActiveMenu: function (menu) {
            return touchUnifiedSession(menu);
        },
        clear: function () {
            clearUnifiedSession(true);
        },
        warmUp: warmUpSessionData,
        onCrossTabLogout: function (cb) {
            if (typeof cb === 'function') crossTabLogoutListeners.push(cb);
        },
        onCrossTabUpdate: function (cb) {
            if (typeof cb === 'function') crossTabUpdateListeners.push(cb);
        }
    };

    window.BU_API = {
        defaultUrl: DEFAULT_GAS_API_URL,
        getUrl: getApiUrl,
        setUrl: setApiUrl,
        resetUrl: resetApiUrl,
        clearCache: clearCache,
        invalidateActions: function (actions) {
            return clearCache(actions);
        },
        hasCached: function (action, args) {
            return Boolean(readCacheSync(makeCacheKey(action, args)));
        },
        prefetch: prefetchIfStale,
        getCacheStats: function () {
            var sess = readRawUnifiedSession();
            return idbGetStats().then(function (idbStats) {
                return {
                    engine: idbStats.engine,
                    memoryCount: memoryCache.size,
                    idbCount: idbStats.idbCount,
                    idbBytes: idbStats.idbBytes,
                    sessionActive: Boolean(sess),
                    sessionExpiresAt: sess ? sess.expiresAt : null
                };
            });
        },
        refreshApp: function () {
            invalidateMemoryAndLocal(null);
            broadcastSync({ type: 'cache_invalidate', actions: null });
            Promise.resolve(idbDeleteByActions(null)).finally(function () {
                window.location.reload();
            });
        },
        isNativeGas: Boolean(window.google && window.google.script && window.google.script.run),
        ping: function (overrideUrl) {
            var stored = '';
            try { stored = String(localStorage.getItem(STORAGE_KEY) || '').trim(); } catch (e) {}
            var targetUrl = (typeof overrideUrl === 'string' && overrideUrl.trim()) ? overrideUrl.trim() : (stored || getApiUrl());
            var useProxy = false;
            var reqUrl = useProxy ? '/api/gas?action=ping' : (targetUrl + '?action=ping');
            var headers = {};
            if (useProxy && (overrideUrl || stored)) {
                headers['X-BU-GAS-URL'] = targetUrl;
                headers['X-BU-GAS-CUSTOM'] = '1';
            }
            return fetch(reqUrl, { method: 'GET', headers: headers, redirect: 'follow' }).then(function (resp) {
                return resp.text().then(function (txt) {
                    var parsed;
                    try {
                        parsed = JSON.parse(txt);
                    } catch (e) {
                        throw new Error('Backend GAS belum merespons JSON. Pastikan Kode.gs terbaru sudah di-deploy ulang sebagai Web App.');
                    }
                    if (!parsed || parsed.ok !== true) {
                        throw new Error((parsed && parsed.error) || 'Server GAS belum merespons OK.');
                    }
                    return parsed;
                });
            });
        }
    };

    window.BU_API_CACHE = window.BU_API;

    initCrossTabSync();

    if (window.BU_API.isNativeGas) {
        return;
    }

    function dispatchAsyncMicrotask(fn) {
        if (typeof queueMicrotask === 'function') {
            queueMicrotask(fn);
        } else {
            Promise.resolve().then(fn);
        }
    }

    function invokeGas(action, args, successHandler, failureHandler, userObject) {
        var cacheable = Boolean(CACHEABLE_ACTIONS[action]);
        var key = cacheable ? makeCacheKey(action, args) : null;

        if (cacheable) {
            var deliverCacheHit = function (cached) {
                if (typeof successHandler === 'function') {
                    successHandler(cached.data, userObject);
                }
                if (!cached.fresh && navigator.onLine !== false) {
                    fetchGasNetwork(action, args, { silent: true })
                        .then(function (freshResult) {
                            if (action === 'getSchoolSettings' && typeof successHandler === 'function') {
                                try {
                                    if (JSON.stringify(freshResult) !== JSON.stringify(cached.data)) {
                                        successHandler(freshResult, userObject);
                                    }
                                } catch (e) {}
                            }
                        })
                        .catch(function () {});
                }
            };

            // Fast-Path L1 Sinkron (RAM / localStorage): < 1ms sebelum browser sempat paint loading overlay
            var syncHit = readCacheSync(key);
            if (syncHit) {
                dispatchAsyncMicrotask(function () { deliverCacheHit(syncHit); });
                return;
            }

            readCacheAsync(key).then(function (cached) {
                if (cached) {
                    deliverCacheHit(cached);
                    return;
                }

                if (typeof navigator !== 'undefined' && navigator.onLine === false) {
                    var offlineErr = new Error('Perangkat sedang offline dan data belum tersimpan di cache lokal.');
                    if (typeof failureHandler === 'function') {
                        failureHandler(offlineErr, userObject);
                    }
                    return;
                }

                fetchGasNetwork(action, args)
                    .then(function (result) {
                        if (typeof successHandler === 'function') {
                            successHandler(result, userObject);
                        }
                    })
                    .catch(function (err) {
                        var finalErr = err instanceof Error ? err : new Error(String(err));
                        if (typeof failureHandler === 'function') {
                            failureHandler(finalErr, userObject);
                        } else {
                            console.error('[BU_API] ' + action + ' error:', finalErr);
                        }
                    });
            });
            return;
        }

        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            var offlineMsg = isWriteAction(action)
                ? 'Perangkat sedang offline. Sambungkan ke internet untuk menyimpan data.'
                : 'Perangkat sedang offline. Sambungkan ke internet untuk memeriksa data terbaru.';
            var offlineErr = new Error(offlineMsg);
            if (typeof failureHandler === 'function') {
                failureHandler(offlineErr, userObject);
            }
            return;
        }

        fetchGasNetwork(action, args)
            .then(function (result) {
                if (typeof successHandler === 'function') {
                    successHandler(result, userObject);
                }
            })
            .catch(function (err) {
                var finalErr = err instanceof Error ? err : new Error(String(err));
                if (typeof failureHandler === 'function') {
                    failureHandler(finalErr, userObject);
                } else {
                    console.error('[BU_API] ' + action + ' error:', finalErr);
                }
            });
    }

    function createRunner(config) {
        var state = config || {
            successHandler: null,
            failureHandler: null,
            userObject: undefined
        };

        return new Proxy({}, {
            get: function (_target, prop) {
                if (prop === 'withSuccessHandler') {
                    return function (fn) {
                        return createRunner({
                            successHandler: fn,
                            failureHandler: state.failureHandler,
                            userObject: state.userObject
                        });
                    };
                }
                if (prop === 'withFailureHandler') {
                    return function (fn) {
                        return createRunner({
                            successHandler: state.successHandler,
                            failureHandler: fn,
                            userObject: state.userObject
                        });
                    };
                }
                if (prop === 'withUserObject') {
                    return function (obj) {
                        return createRunner({
                            successHandler: state.successHandler,
                            failureHandler: state.failureHandler,
                            userObject: obj
                        });
                    };
                }
                if (typeof prop === 'string') {
                    return function () {
                        var args = Array.prototype.slice.call(arguments);
                        invokeGas(prop, args, state.successHandler, state.failureHandler, state.userObject);
                    };
                }
                return undefined;
            }
        });
    }

    window.google = window.google || {};
    window.google.script = window.google.script || {};
    window.google.script.run = createRunner();
})();
