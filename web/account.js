const cloudConfig = /* CLOUD_CONFIG */ null;
const sdkUrl = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js';
const sdkIntegrity = 'sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV';

async function connectAccount() {
  if (!cloudConfig) return { reason: 'Supabase 연결 설정이 필요합니다. 기기 저장은 사용할 수 있습니다.' };
  if (!['http:', 'https:'].includes(location.protocol)) {
    return { reason: '계정 기능은 웹 주소에서 열었을 때 사용할 수 있습니다.' };
  }
  try {
    await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const timer = setTimeout(() => { script.remove(); reject(new Error('SDK timeout')); }, 5000);
      script.onload = () => { clearTimeout(timer); resolve(); };
      script.onerror = () => { clearTimeout(timer); reject(new Error('SDK unavailable')); };
      script.src = sdkUrl;
      script.integrity = sdkIntegrity;
      script.crossOrigin = 'anonymous';
      document.head.append(script);
    });
    const client = supabase.createClient(cloudConfig.url, cloudConfig.key, {
      auth: {storageKey: 'runebound_v12_auth:' + new URL(cloudConfig.url).host}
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
const gameStorage = {
  getItem: key => localStorage.getItem(profilePrefix + key),
  setItem: (key, value) => localStorage.setItem(profilePrefix + key, value),
  removeItem: key => localStorage.removeItem(profilePrefix + key)
};

function installAccountMenu() {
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
    form.querySelectorAll('input, button').forEach(control => control.disabled = working);
  }
  function query() {
    return account.client.from('runebound_saves');
  }
  async function readRemote() {
    const { data, error } = await query().select('revision,updated_at')
      .eq('user_id', accountId).maybeSingle();
    if (error) throw error;
    remote = data;
  }
  async function run(action, failureMessage) {
    if (working) return;
    working = true;
    showVersion();
    try { await action(); }
    catch { report(failureMessage, true); }
    finally { working = false; showVersion(); }
  }

  function open() {
    if (dialog.open) return;
    form.hidden = !account.client || !!accountId;
    actions.hidden = !accountId;
    report(account.reason || (accountId ? '' : '회원가입 후 인증 이메일을 확인하세요.'));
    if (account.user) $('accountEmail').textContent = account.user.email || '';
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
    const credentials = {email: form.elements.email.value.trim(), password: form.elements.password.value};
    const signup = event.submitter?.value === 'signup';
    run(async () => {
      const { data, error } = signup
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

  refresh.onclick = checkRemote;
  upload.onclick = () => {
    if (localBattle() || remote === undefined) return;
    const revision = remote?.revision;
    const payload = snapshot();
    if (revision && !confirm('현재 진행으로 계정의 클라우드 저장을 교체할까요?')) return;
    run(async () => {
      const request = revision
        ? query().update({payload}).eq('user_id', accountId).eq('revision', revision)
        : query().insert({payload});
      const { data, error } = await request.select('revision,updated_at').maybeSingle();
      if (error?.code === '23505' || (!error && !data)) {
        remote = undefined;
        report('다른 기기에서 저장이 변경됐습니다. 저장 확인 후 불러오거나 다시 저장하세요.', true);
        return;
      }
      if (error) throw error;
      remote = data;
      report('클라우드에 저장했습니다.');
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
}
