/* Datenhaltung: IndexedDB auf dem Gerät. Keine Netzwerkzugriffe. */
(function () {
  'use strict';

  var DEMO = /[?&]demo(=|&|$)/.test(location.search);
  var NAME = DEMO ? 'vs-crm-demo' : 'vs-crm';
  var VERSION = 1;
  var STORES = ['kundinnen', 'anamnesen', 'einwilligungen', 'befunde', 'behandlungen', 'fotos', 'einstellungen'];
  var dbPromise = null;

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error('IndexedDB wird von diesem Browser nicht unterstützt.')); return; }
      var req = indexedDB.open(NAME, VERSION);
      req.onupgradeneeded = function () {
        var db = req.result, s;
        if (!db.objectStoreNames.contains('kundinnen')) db.createObjectStore('kundinnen', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('anamnesen')) {
          s = db.createObjectStore('anamnesen', { keyPath: 'id' });
          s.createIndex('kundinId', 'kundinId');
        }
        if (!db.objectStoreNames.contains('einwilligungen')) db.createObjectStore('einwilligungen', { keyPath: 'kundinId' });
        if (!db.objectStoreNames.contains('befunde')) db.createObjectStore('befunde', { keyPath: 'kundinId' });
        if (!db.objectStoreNames.contains('behandlungen')) {
          s = db.createObjectStore('behandlungen', { keyPath: 'id' });
          s.createIndex('kundinId', 'kundinId');
          s.createIndex('datum', 'datum');
        }
        if (!db.objectStoreNames.contains('fotos')) {
          s = db.createObjectStore('fotos', { keyPath: 'id' });
          s.createIndex('kundinId', 'kundinId');
          s.createIndex('behandlungId', 'behandlungId');
        }
        if (!db.objectStoreNames.contains('einstellungen')) db.createObjectStore('einstellungen', { keyPath: 'key' });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
    return dbPromise;
  }

  function p(req) {
    return new Promise(function (resolve, reject) {
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function done(tx) {
    return new Promise(function (resolve, reject) {
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { reject(tx.error); };
      tx.onabort = function () { reject(tx.error || new Error('Vorgang abgebrochen')); };
    });
  }

  function store(name, mode) {
    return open().then(function (db) { return db.transaction(name, mode || 'readonly').objectStore(name); });
  }

  var DB = {
    demo: DEMO,
    name: NAME,
    stores: STORES,

    get: function (name, key) { return store(name).then(function (s) { return p(s.get(key)); }); },
    all: function (name) { return store(name).then(function (s) { return p(s.getAll()); }); },
    by: function (name, index, value) {
      return store(name).then(function (s) { return p(s.index(index).getAll(value)); });
    },
    put: function (name, obj) { return store(name, 'readwrite').then(function (s) { return p(s.put(obj)); }); },
    del: function (name, key) { return store(name, 'readwrite').then(function (s) { return p(s.delete(key)); }); },
    clear: function (name) { return store(name, 'readwrite').then(function (s) { return p(s.clear()); }); },
    count: function (name) { return store(name).then(function (s) { return p(s.count()); }); },

    /* Kundin mit allen zugehörigen Daten löschen */
    deleteKundin: function (id) {
      return open().then(function (db) {
        var tx = db.transaction(['kundinnen', 'anamnesen', 'einwilligungen', 'befunde', 'behandlungen', 'fotos'], 'readwrite');
        tx.objectStore('kundinnen').delete(id);
        tx.objectStore('einwilligungen').delete(id);
        tx.objectStore('befunde').delete(id);
        ['anamnesen', 'behandlungen', 'fotos'].forEach(function (n) {
          var st = tx.objectStore(n);
          st.index('kundinId').getAllKeys(id).onsuccess = function (e) {
            e.target.result.forEach(function (k) { st.delete(k); });
          };
        });
        return done(tx);
      });
    },

    /* Behandlung mit zugehörigen Fotos löschen */
    deleteBehandlung: function (id) {
      return open().then(function (db) {
        var tx = db.transaction(['behandlungen', 'fotos'], 'readwrite');
        tx.objectStore('behandlungen').delete(id);
        var st = tx.objectStore('fotos');
        st.index('behandlungId').getAllKeys(id).onsuccess = function (e) {
          e.target.result.forEach(function (k) { st.delete(k); });
        };
        return done(tx);
      });
    },

    /* Sicherung: alle Daten als JSON, Bilder als Data-URL */
    exportAll: function () {
      var out = { format: 'vs-crm-sicherung', version: 1, erstelltAm: new Date().toISOString(), daten: {} };
      return STORES.reduce(function (chain, name) {
        return chain.then(function () { return DB.all(name); }).then(function (rows) {
          return Promise.all(rows.map(encodeRow)).then(function (enc) { out.daten[name] = enc; });
        });
      }, Promise.resolve()).then(function () { return out; });
    },

    /* Wiederherstellung: ersetzt alle Daten in einem Vorgang */
    importAll: function (obj) {
      if (!obj || obj.format !== 'vs-crm-sicherung' || !obj.daten || typeof obj.daten !== 'object') {
        return Promise.reject(new Error('Die Datei ist keine gültige Sicherung dieser App.'));
      }
      var decoded = {};
      STORES.forEach(function (n) {
        var rows = obj.daten[n];
        decoded[n] = Array.isArray(rows) ? rows.map(decodeRow) : [];
      });
      return open().then(function (db) {
        var tx = db.transaction(STORES, 'readwrite');
        STORES.forEach(function (n) {
          var st = tx.objectStore(n);
          st.clear();
          decoded[n].forEach(function (r) { st.put(r); });
        });
        return done(tx);
      });
    }
  };

  function blobToDataURL(blob) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(fr.result); };
      fr.onerror = function () { reject(fr.error); };
      fr.readAsDataURL(blob);
    });
  }

  function dataURLToBlob(url) {
    var m = /^data:([^;,]*)(;base64)?,(.*)$/.exec(url || '');
    if (!m) return null;
    var bin = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
    var arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: m[1] || 'application/octet-stream' });
  }

  function encodeRow(row) {
    var copy = {}, jobs = [];
    Object.keys(row).forEach(function (k) {
      var v = row[k];
      if (v instanceof Blob) {
        jobs.push(blobToDataURL(v).then(function (u) { copy[k] = { __blob: u }; }));
      } else copy[k] = v;
    });
    return Promise.all(jobs).then(function () { return copy; });
  }

  function decodeRow(row) {
    var copy = {};
    Object.keys(row || {}).forEach(function (k) {
      var v = row[k];
      copy[k] = (v && typeof v === 'object' && typeof v.__blob === 'string') ? dataURLToBlob(v.__blob) : v;
    });
    return copy;
  }

  DB.dataURLToBlob = dataURLToBlob;
  window.DB = DB;
})();
