/* =====================================================================
   G+ SSO — *.gpluskorea.kr 전체에서 Supabase 로그인 세션 공유
   ---------------------------------------------------------------------
   원본: G_Platform/gplus-sso.js
   복사본: G_PO/, G_ordering/, sales/  (수정하면 네 곳 모두 같게 맞출 것)

   사용법 (supabase-js 다음에 로드):
     <script src="gplus-sso.js"></script>
     sb = window.supabase.createClient(URL, KEY, GPLUS_SSO.options);

   - *.gpluskorea.kr 에서는 세션을 Domain=gpluskorea.kr 쿠키에 저장하므로
     한 곳(G+ HUB 또는 어느 앱이든)에서 로그인/로그아웃하면 모든 앱에 적용됨.
   - 그 밖의 주소(localhost, file:// 등 로컬 테스트)에서는 기존처럼 localStorage 사용.
   - 쿠키 1개 용량(4KB) 제한 때문에 값을 여러 조각(<key>.0, <key>.1 …)으로 나눠 저장.
   ===================================================================== */
(function () {
  var ROOT = 'gpluskorea.kr';
  var KEY = 'gplus-auth';
  var CHUNK = 3000;                  // 조각당 최대 글자 수 (쿠키 이름·속성 포함 4KB 이내)
  var MAX_AGE = 60 * 60 * 24 * 30;   // 30일 (refresh token 이 살아있는 동안 로그인 유지)

  var host = location.hostname;
  var shared = host === ROOT || host.slice(-(ROOT.length + 1)) === '.' + ROOT;

  function readCookies() {
    var out = {};
    document.cookie.split('; ').forEach(function (p) {
      var i = p.indexOf('=');
      if (i > 0) out[p.slice(0, i)] = p.slice(i + 1);
    });
    return out;
  }
  function writeCookie(name, value, maxAge) {
    document.cookie = name + '=' + value + '; Domain=' + ROOT + '; Path=/; Max-Age=' + maxAge +
      '; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '');
  }

  var cookieStorage = {
    getItem: function (key) {
      var c = readCookies(), n = parseInt(c[key + '.n'], 10);
      if (!n) return null;
      var s = '';
      for (var i = 0; i < n; i++) {
        if (c[key + '.' + i] == null) return null;   // 조각 누락 = 세션 없음
        s += c[key + '.' + i];
      }
      try { return decodeURIComponent(s); } catch (e) { return null; }
    },
    setItem: function (key, value) {
      var enc = encodeURIComponent(value), parts = [];
      for (var i = 0; i < enc.length; i += CHUNK) parts.push(enc.slice(i, i + CHUNK));
      if (!parts.length) parts.push('');
      var old = parseInt(readCookies()[key + '.n'], 10) || 0;
      parts.forEach(function (p, i) { writeCookie(key + '.' + i, p, MAX_AGE); });
      for (var j = parts.length; j < old; j++) writeCookie(key + '.' + j, '', 0);  // 남은 옛 조각 삭제
      writeCookie(key + '.n', String(parts.length), MAX_AGE);
    },
    removeItem: function (key) {
      var n = parseInt(readCookies()[key + '.n'], 10) || 0;
      for (var i = 0; i < n; i++) writeCookie(key + '.' + i, '', 0);
      writeCookie(key + '.n', '', 0);
    }
  };

  // 기존 세션 이전: SSO 적용 전에는 앱마다 localStorage 의 'sb-<프로젝트>-auth-token' 에
  // 세션을 저장했음. 공유 쿠키가 비어 있으면 그 세션을 쿠키로 옮겨 다시 로그인하지 않게 함.
  // 옛 키는 항상 지움 (남겨 두면 로그아웃 후 다시 로드할 때 되살아나기 때문).
  if (shared) {
    try {
      var legacy = Object.keys(localStorage).filter(function (k) { return /^sb-[a-z0-9]+-auth-token$/.test(k); });
      legacy.forEach(function (k) {
        var v = localStorage.getItem(k);
        if (!cookieStorage.getItem(KEY) && v && JSON.parse(v).refresh_token) cookieStorage.setItem(KEY, v);
        localStorage.removeItem(k);
      });
    } catch (e) { /* localStorage 접근 불가·손상된 값은 무시 → 로그인 화면 */ }
  }

  window.GPLUS_SSO = {
    shared: shared,
    options: {
      auth: {
        storageKey: KEY,
        storage: shared ? cookieStorage : window.localStorage,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false
      }
    }
  };
})();
