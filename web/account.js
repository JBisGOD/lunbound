const cloudConfig = /* CLOUD_CONFIG */ null;
const playtestAlias = 'lunbound-playtest+';
const playtestInviteKey = 'lunbound_playtest_invite';
const usernamePattern = /^[a-z0-9][a-z0-9_-]{2,23}$/;
let playtestInvite;
if (cloudConfig?.playtest) {
  const fragment = new URLSearchParams(location.hash.slice(1));
  playtestInvite = fragment.get('join');
  try {
    if (playtestInvite && /^[A-Za-z0-9_-]{32}$/.test(playtestInvite)) {
      sessionStorage.setItem(playtestInviteKey, playtestInvite);
      history.replaceState(null, '', location.pathname + location.search);
    } else playtestInvite = sessionStorage.getItem(playtestInviteKey);
  } catch { /* The current visit can use its invite without session storage. */ }
}

async function createPlaytestAccount(username, password) {
  if (!playtestInvite) throw new Error('invite_required');
  if (!usernamePattern.test(username) || new TextEncoder().encode(password).length > 72) {
    throw new Error('invalid_details');
  }
  const response = await fetch(cloudConfig.url + '/functions/v1/lunbound-playtest-signup', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: cloudConfig.key,
      'x-lunbound-invite': playtestInvite
    },
    body: JSON.stringify({username, password})
  });
  if (!response.ok) throw new Error((await response.json()).error || 'signup_unavailable');
}

async function connectAccount() {
  if (!cloudConfig) return { reason: 'Supabase 연결 설정이 필요합니다. 기기 저장은 사용할 수 있습니다.' };
  if (!['http:', 'https:'].includes(location.protocol)) {
    return { reason: '계정 기능은 웹 주소에서 열었을 때 사용할 수 있습니다.' };
  }
  try {
    const client = supabase.createClient(cloudConfig.url, cloudConfig.key, {
      auth: {storageKey: 'runebound_v12_auth:' + new URL(cloudConfig.url).host},
      global: {fetch: (input, options) => {
        const request = String(input);
        const save = request.includes('/rest/v1/runebound_saves');
        const body = options?.body;
        const keepalive = save && typeof body === 'string' && new Blob([body]).size <= 60 * 1024;
        const controller = options?.signal ? null : new AbortController();
        const timer = controller && setTimeout(() => controller.abort(), 12000);
        return fetch(input, {...options, keepalive, signal: options?.signal || controller.signal})
          .finally(() => clearTimeout(timer));
      }}
    });
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    return { client, user: data.session?.user };
  } catch {
    return { reason: '계정 서비스에 연결하지 못했습니다. 연결을 확인하고 새로고침하세요.' };
  }
}

const account = await connectAccount();
const accountId = account.user?.id;
const profilePrefix = accountId ? 'runebound_profile_' + accountId + ':' : '';
let trackLocalSave = () => {};
const gameStorage = {
  getItem: key => localStorage.getItem(profilePrefix + key),
  setItem: (key, value) => {
    localStorage.setItem(profilePrefix + key, value);
    if (accountId && key === 'runebound_v06_run') trackLocalSave(JSON.parse(value));
  },
  removeItem: key => localStorage.removeItem(profilePrefix + key)
};

async function installAccountMenu() {
  const dialog = $('accountDialog');
  const actions = $('cloudActions');
  const form = $('accountForm');
  const status = $('accountStatus');
  const button = $('accountMenu');
  const guest = $('importGuest');
  const upload = $('uploadSave');
  const download = $('downloadSave');
  const refresh = $('readSaveVersion');
  let remote;
  let working = false;
  let automatic = false;
  let autoTimer;
  let queued;
  let writing = false;
  const syncKey = 'runebound_v13_cloud_checkpoint';
  let checkpoint = readJSON(syncKey, null);

  function meaningful(payload) {
    if (payload?.v !== 6 || !payload.S?.heroes?.length || payload.pending?.kind === 'founder') return false;
    return payload.S.heroes.some(hero => hero.founder) || payload.S.draws > 0 || payload.S.completed > 0;
  }
  function signature(payload) {
    const {at, ...progress} = payload;
    return JSON.stringify(progress);
  }
  function markSaved(payload) {
    checkpoint = { revision: remote?.revision, signature: signature(payload) };
    store(syncKey, checkpoint);
  }

  function report(message, error = false) {
    status.textContent = message;
    status.dataset.error = String(error);
  }
  function showVersion() {
    $('cloudVersion').textContent = remote
      ? '클라우드 저장 · ' + new Date(remote.updated_at).toLocaleString('ko-KR')
      : remote === null ? '클라우드 저장이 없습니다.' : '클라우드 저장 상태를 확인하세요.';
    upload.disabled = working || remote === undefined;
    download.disabled = working || !remote;
    guest.disabled = working;
    refresh.disabled = working;
    $('signOut').disabled = working;
    $('cloudAutoState').textContent = automatic
      ? queued ? '자동 저장 대기 중' : '자동 저장 켜짐'
      : '자동 저장 일시 중지 · 저장 확인 또는 불러오기를 선택하세요.';
    form.querySelectorAll('input, button').forEach(control => control.disabled = working);
  }
  const loginInput = form.elements.email;
  if (cloudConfig?.playtest) {
    loginInput.type = 'text';
    loginInput.autocomplete = 'username';
    loginInput.autocapitalize = 'none';
    loginInput.spellcheck = false;
    $('loginLabel').textContent = '아이디';
  }
  function query() {
    return account.client.from('runebound_saves');
  }
  async function readRemote(includePayload = false) {
    const fields = includePayload ? 'payload,revision,updated_at' : 'revision,updated_at';
    const { data, error } = await query().select(fields)
      .eq('user_id', accountId).maybeSingle();
    if (error) throw error;
    remote = data ? {revision: data.revision, updated_at: data.updated_at} : null;
    return data?.payload;
  }
  async function run(action, failureMessage) {
    if (working) return;
    working = true;
    showVersion();
    try { await action(); }
    catch { report(failureMessage, true); }
    finally {
      working = false;
      showVersion();
      if (automatic && queued) scheduleSave(800);
    }
  }

  function open() {
    if (dialog.open) return;
    form.hidden = !account.client || !!accountId;
    actions.hidden = !accountId;
    const signupHint = cloudConfig?.playtest
      ? playtestInvite ? '처음이라면 영문·숫자 아이디와 비밀번호를 정해 회원가입하세요.' :
        '초대 링크로 가입할 수 있습니다. 기존 계정은 여기서 로그인하세요.'
      : '회원가입 후 인증 이메일을 확인하세요.';
    report(account.reason || (accountId ? '' : signupHint));
    if (account.user) {
      const email = account.user.email || '';
      $('accountEmail').textContent = account.user.app_metadata?.lunbound_playtest && email.startsWith(playtestAlias)
        ? email.slice(playtestAlias.length).split('@')[0] : email;
    }
    try {
      guest.hidden = !accountId || !localStorage.getItem(SAVE6);
    } catch { guest.hidden = true; }
    dialog.showModal();
    if (accountId) {
      if (remote === undefined) checkRemote();
      else showVersion();
    }
  }
  function checkRemote() {
    return run(async () => { await readRemote(); report(''); },
      '클라우드 저장을 확인하지 못했습니다. 연결 상태를 확인하고 다시 시도하세요.');
  }
  function localBattle() {
    if (!combat && !spinning) return false;
    report('전투나 소환이 끝난 후 다시 시도하세요.', true);
    return true;
  }

  button.onclick = open;
  const founder = chooseFounder;
  chooseFounder = function () {
    founder();
    const accountEntry = document.createElement('button');
    accountEntry.type = 'button';
    accountEntry.textContent = accountId ? '클라우드 저장 불러오기' : '계정 · 로그인';
    accountEntry.onclick = open;
    $('modal').append(accountEntry);
  };
  dialog.addEventListener('cancel', event => { if (working) event.preventDefault(); });
  form.onsubmit = event => {
    event.preventDefault();
    if (working) return;
    const login = loginInput.value.trim().toLowerCase();
    const password = form.elements.password.value;
    const email = cloudConfig?.playtest && !login.includes('@')
      ? playtestAlias + login + '@example.com' : login;
    const credentials = {email, password};
    const signup = event.submitter?.value === 'signup';
    run(async () => {
      if (signup && cloudConfig?.playtest) {
        try {
          await createPlaytestAccount(login, password);
        } catch (error) {
          const messages = {
            invite_required: '가입하려면 친구에게 받은 초대 링크로 접속하세요.',
            invalid_details: '아이디는 영문·숫자로 시작하고 영문·숫자·하이픈·밑줄 3~24자를 사용하세요. 비밀번호는 8자 이상이어야 합니다.',
            username_taken: '이미 사용 중인 아이디입니다.',
            try_again_later: '잠시 후 다시 가입해 주세요.'
          };
          report(messages[error.message] || '회원가입을 완료하지 못했습니다. 잠시 후 다시 시도하세요.', true);
          return;
        }
      }
      const { data, error } = signup && !cloudConfig?.playtest
        ? await account.client.auth.signUp({
          ...credentials,
          options: {emailRedirectTo: location.origin + location.pathname}
        })
        : await account.client.auth.signInWithPassword(credentials);
      form.elements.password.value = '';
      if (error) throw error;
      if (data.session) location.reload();
      else report('인증 이메일의 링크를 누른 뒤 로그인하세요.');
    }, signup ? '회원가입을 완료하지 못했습니다. 이메일과 비밀번호를 확인하세요.' :
      '로그인하지 못했습니다. 입력값과 이메일 인증 상태를 확인하세요.');
  };

  async function writeCloud(payload) {
    const revision = remote?.revision;
    const request = revision
      ? query().update({payload}).eq('user_id', accountId).eq('revision', revision)
      : query().insert({payload});
    writing = true;
    let result;
    try { result = await request.select('revision,updated_at').maybeSingle(); }
    finally { writing = false; }
    const { data, error } = result;
    if (error?.code === '23505' || (!error && !data)) {
      remote = undefined;
      automatic = false;
      report('다른 기기에서 저장이 변경됐습니다. 저장 확인 후 불러오거나 다시 저장하세요.', true);
      return false;
    }
    if (error) throw error;
    remote = data;
    markSaved(payload);
    report('클라우드에 저장했습니다.');
    return true;
  }
  function scheduleSave(delay = 800) {
    if (!automatic || !queued || autoTimer) return;
    autoTimer = setTimeout(() => {
      autoTimer = null;
      flushSave();
    }, delay);
  }
  async function flushSave() {
    if (!automatic || !queued || working) return;
    const payload = queued;
    queued = null;
    if (checkpoint?.signature === signature(payload)) return;
    await run(async () => {
      try {
        if (!await writeCloud(payload)) queued ??= payload;
      } catch (error) {
        queued ??= payload;
        automatic = false;
        throw error;
      }
    }, '자동 저장에 실패했습니다. 기기에는 저장됐습니다. 계정 메뉴에서 다시 저장하세요.');
  }
  trackLocalSave = payload => {
    if (!meaningful(payload)) return;
    queued = !writing && checkpoint?.signature === signature(payload) ? null : payload;
    scheduleSave();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && accountId) {
      saveRun();
      clearTimeout(autoTimer);
      autoTimer = null;
      flushSave();
    }
  });

  refresh.onclick = checkRemote;
  upload.onclick = () => {
    if (localBattle() || remote === undefined) return;
    if (remote && !automatic && !confirm('현재 진행으로 계정의 클라우드 저장을 교체할까요?')) return;
    run(async () => {
      if (await writeCloud(snapshot())) {
        queued = null;
        automatic = true;
      }
    }, '클라우드 저장에 실패했습니다. 현재 기기의 게임 진행은 유지됩니다.');
  };

  function restoreSnapshot(payload) {
    if (payload?.v !== 6 || !payload.S?.heroes?.length) throw new Error('Unsupported save');
    const previous = snapshot();
    try {
      if (!restoreData(payload)) throw new Error('Invalid save');
      if (!saveRun()) {
        // Some game overlays suppress auto-save, so persist the restored snapshot directly.
        if (!store(SAVE6, snapshot())) throw new Error('Local storage unavailable');
      }
    } catch (error) {
      restoreData(previous);
      store(SAVE6, previous);
      throw error;
    }
  }
  download.onclick = () => {
    if (localBattle() || !remote) return;
    if (!confirm('클라우드 진행으로 이 기기의 계정 진행을 교체할까요?')) return;
    run(async () => {
      const { data, error } = await query().select('payload,revision,updated_at')
        .eq('user_id', accountId).single();
      if (error) throw error;
      if (localBattle()) return;
      restoreSnapshot(data.payload);
      remote = {revision: data.revision, updated_at: data.updated_at};
      markSaved(snapshot());
      queued = null;
      automatic = true;
      report('클라우드 저장을 불러왔습니다.');
      dialog.close();
    }, '클라우드 저장을 불러오지 못했습니다. 저장 형식과 연결을 확인하세요.');
  };
  guest.onclick = () => {
    if (localBattle() || !confirm('이 기기의 게스트 진행을 계정의 기기 저장에 복사할까요?')) return;
    run(async () => {
      restoreSnapshot(JSON.parse(localStorage.getItem(SAVE6)));
      report('게스트 진행을 복사했습니다. 동기화하려면 클라우드 저장을 누르세요.');
    }, '게스트 기록을 읽지 못했습니다.');
  };
  $('signOut').onclick = () => {
    if (localBattle()) return;
    run(async () => {
      if (automatic && queued && checkpoint?.signature !== signature(queued) && !await writeCloud(queued)) return;
      const { error } = await account.client.auth.signOut({scope: 'local'});
      if (error) throw error;
      location.reload();
    }, '로그아웃하지 못했습니다. 연결 상태를 확인하고 다시 시도하세요.');
  };
  if (account.client) {
    account.client.auth.onAuthStateChange((event, session) => {
      if ((event === 'SIGNED_OUT' && accountId) || (event === 'SIGNED_IN' && session?.user?.id !== accountId)) {
        location.reload();
      }
    });
  }
  if (accountId) {
    try {
      const cloud = await readRemote(true);
      const local = readJSON(SAVE6, null);
      const unchanged = local && checkpoint?.signature === signature(local);
      if (cloud && (!local || unchanged && checkpoint?.revision !== remote.revision)) {
        if (cloud.v !== 6 || !cloud.S?.heroes?.length || !store(SAVE6, cloud)) {
          throw new Error('Saved game unavailable');
        }
        markSaved(cloud);
        queued = null;
        automatic = true;
      } else {
        automatic = !cloud || checkpoint?.revision === remote.revision;
        if (meaningful(local) && checkpoint?.signature !== signature(local)) trackLocalSave(local);
      }
    } catch {
      // An unavailable cloud save must never overwrite this device's last good save.
      automatic = false;
    }
  }
}
