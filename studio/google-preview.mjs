import { card, categories, fields, validate } from './card.mjs';

const config = {
  apiKey: 'AIzaSyDq5Ca2NFCenP6gQpfrcgm2RWG5-e_Ip6M',
  authDomain: 'advokatvia.firebaseapp.com',
  projectId: 'advokatvia',
  appId: '1:1031737085091:web:f4dbb64bf92a5244aa8316'
};
const emailLogin = document.getElementById('email-login');
const setupPassword = document.getElementById('setup-password');
const login = document.getElementById('google-login');
const logout = document.getElementById('google-logout');
const retry = document.getElementById('google-retry');
const diagnostics = document.getElementById('studio-diagnostics');
const workerCheck = document.getElementById('google-worker-check');
const workerStatus = document.getElementById('google-worker-status');
const status = document.getElementById('google-status');
const editor = document.getElementById('google-editor');
const form = document.getElementById('preview-form');
const preview = document.getElementById('preview');
const confirmation = document.getElementById('preview-confirm');
const publicationButton = document.getElementById('preview-publish');
const liveButton = document.getElementById('publish-live');
const publicationStatus = document.getElementById('preview-publish-status');
const publishedCases = document.getElementById('published-cases');
const casesList = document.getElementById('cases-list');
const casesStatus = document.getElementById('cases-status');
const refreshCases = document.getElementById('refresh-cases');
const workerUrl = 'https://advokatvia-studio.alex-zzzz-99.workers.dev';
const values = () => Object.fromEntries(fields.map(key => [key, form.elements[key].value]));
let publicationId;
const placeholders = { category: 'Категория дела', title: 'Название дела', summary: 'Краткое описание', circumstances: 'Обстоятельства дела', result: 'Результат дела' };
for (const category of categories) form.elements.category.add(new Option(category, category));

function render() {
  const data = Object.fromEntries(fields.map(key => [key, form.elements[key].value || placeholders[key]]));
  const template = document.createElement('template');
  template.innerHTML = card(data, { open: preview.querySelector('details')?.open });
  preview.replaceChildren(template.content);
}
form.addEventListener('input', event => {
  if (event.target !== confirmation) {
    confirmation.checked = false;
    publicationId = undefined;
    publicationStatus.textContent = '';
  }
  render();
});
form.addEventListener('submit', event => event.preventDefault());

try {
  const [{ initializeApp }, sdk] = await Promise.all([
    import('https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js'),
    import('https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js')
  ]);
  const auth = sdk.getAuth(initializeApp(config));
  await sdk.setPersistence(auth, sdk.inMemoryPersistence);
  const provider = new sdk.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  let casesRequest = 0;
  let session;
  let signingOut = false;
  let signedOutMessage = '';
  const isCurrent = check => Boolean(check && session === check && auth.currentUser === check.user);
  const isGranted = check => isCurrent(check) && check.granted;

  function setStatus(message, error = false) {
    status.textContent = message;
    status.toggleAttribute('data-error', error);
  }

  function closeEditor() {
    setupPassword.hidden = true;
    emailLogin.reset();
    session?.controller.abort();
    session = undefined;
    editor.hidden = publishedCases.hidden = diagnostics.hidden = retry.hidden = true;
    diagnostics.open = false;
    workerCheck.disabled = refreshCases.disabled = publicationButton.disabled = liveButton.disabled = false;
    casesRequest++;
    casesList.replaceChildren();
    casesStatus.textContent = workerStatus.textContent = publicationStatus.textContent = '';
    publicationId = undefined;
    form.reset();
    preview.replaceChildren();
  }

  async function endSession(message = '') {
    if (signingOut) return;
    signingOut = true;
    signedOutMessage = message;
    closeEditor();
    login.hidden = true;
    logout.disabled = true;
    setStatus(message || 'Завершаем сеанс…', Boolean(message));
    try {
      await sdk.signOut(auth);
    } catch {
      setStatus((message ? message + ' ' : '') + 'Не удалось завершить сеанс. Нажмите «Выйти» ещё раз.', true);
    } finally {
      signingOut = false;
      logout.disabled = false;
      logout.hidden = !auth.currentUser;
      login.hidden = Boolean(auth.currentUser);
    }
  }

  async function verify(check) {
    const token = await check.user.getIdToken();
    if (!isCurrent(check)) return;
    const controller = new AbortController();
    const cancel = () => controller.abort();
    const timer = setTimeout(cancel, 10000);
    check.controller.signal.addEventListener('abort', cancel);
    try {
      return await fetch(workerUrl + '/verify', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token },
      credentials: 'omit',
      cache: 'no-store',
      signal: controller.signal
      });
    } finally {
      clearTimeout(timer);
      check.controller.signal.removeEventListener('abort', cancel);
    }
  }

  function rejectionMessage(response) {
    if (response.status === 403) return 'Доступ запрещён';
    if (response.status === 401) return 'Сеанс недействителен. Войдите ещё раз.';
    return '';
  }

  async function openSession(user) {
    closeEditor();
    const check = { user, controller: new AbortController(), granted: false };
    session = check;
    setStatus('Проверяем права доступа…');
    try {
      const response = await verify(check);
      if (!isCurrent(check)) return;
      const denial = rejectionMessage(response);
      if (denial) {
        await endSession(denial);
        return;
      }
      if (response.status !== 200 || (await response.json())?.ok !== true) throw Error('verification-failed');
      if (!isCurrent(check)) return;
      check.granted = true;
      setupPassword.hidden = !user.email;
      render();
      setStatus('Вход подтверждён: ' + user.email);
      editor.hidden = publishedCases.hidden = diagnostics.hidden = false;
      void loadCases(check);
    } catch {
      if (!isCurrent(check)) return;
      setStatus('Не удалось проверить права доступа. Проверьте подключение и повторите попытку.', true);
      retry.hidden = false;
    }
  }

  async function sendCaseRequest(check, path, input) {
    if (!isGranted(check)) throw Error('session-changed');
    const token = await check.user.getIdToken();
    if (!isGranted(check)) throw Error('session-changed');
    const headers = { Authorization: 'Bearer ' + token };
    if (input) headers['Content-Type'] = 'application/json';
    const response = await fetch(workerUrl + path, {
      method: 'POST', credentials: 'omit', headers,
      signal: check.controller.signal,
      body: input ? JSON.stringify(input) : undefined
    });
    if (response.status === 404) throw Error('worker-update');
    const result = await response.json();
    if (!response.ok || !result.ok) throw Error(result.code || String(response.status));
    return result;
  }

  function caseError(error) {
    if (error.message === 'worker-update') return 'Для управления делами обновите Worker в Cloudflare.';
    if (error.message === 'live-publication-not-enabled') return 'Изменения на сайте пока выключены в Worker.';
    return 'Не удалось выполнить запрос. Попробуйте ещё раз.';
  }

  async function loadCases(check) {
    if (!isGranted(check)) return;
    const version = ++casesRequest;
    refreshCases.disabled = true;
    casesList.replaceChildren();
    casesStatus.textContent = 'Загружаем дела…';
    try {
      const { cases } = await sendCaseRequest(check, '/cases');
      if (!isGranted(check) || version !== casesRequest) return;
      for (const entry of cases) {
        const row = document.createElement('li');
        const details = document.createElement('div');
        const title = document.createElement('h3');
        title.textContent = entry.title;
        const category = document.createElement('p');
        category.textContent = entry.category;
        details.append(title, category);
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'ui-button ui-button--secondary';
        button.textContent = 'Снять с публикации';
        button.setAttribute('aria-label', 'Снять с публикации «' + entry.title + '»');
        button.addEventListener('click', () => withdraw(check, entry, row));
        row.append(details, button);
        casesList.append(row);
      }
      casesStatus.textContent = cases.length ? '' : 'Через кабинет пока не опубликовано ни одного дела.';
    } catch (error) {
      if (isGranted(check) && version === casesRequest) casesStatus.textContent = caseError(error);
    } finally {
      if (isGranted(check) && version === casesRequest) refreshCases.disabled = false;
    }
  }

  async function withdraw(check, entry, row) {
    if (!isGranted(check) || refreshCases.disabled || !confirm('Снять с публикации дело «' + entry.title + '»?')) return;
    const version = casesRequest;
    const current = () => isGranted(check) && version === casesRequest;
    const buttons = casesList.querySelectorAll('button');
    for (const button of buttons) button.disabled = true;
    refreshCases.disabled = true;
    casesStatus.textContent = 'Снимаем дело с публикации…';
    try {
      const result = await sendCaseRequest(check, '/withdraw', { id: entry.id, confirmed: true });
      if (!current()) return;
      if (!['submitted', 'unchanged'].includes(result.state) || result.anchor !== 'delo-' + entry.id) throw Error('unexpected-response');
      row.remove();
      casesStatus.textContent = 'Изменение принято. Ждём обновления сайта…';
      const page = new URL('../praktika/', location.href);
      for (let attempt = 0; attempt < 12 && current(); attempt++) {
        page.searchParams.set('studio-check', crypto.randomUUID());
        try {
          const response = await fetch(page, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
          if (response.ok && !(await response.text()).includes('id="' + result.anchor + '"')) {
            if (current()) casesStatus.textContent = 'Дело снято с публикации.';
            return;
          }
        } catch { /* Continue while Pages deploys. */ }
        if (attempt < 11) await new Promise(resolve => setTimeout(resolve, 3000));
      }
      if (current()) casesStatus.textContent = 'Карточка снята в GitHub. Сайт ещё обновляется.';
    } catch (error) {
      if (current()) casesStatus.textContent = caseError(error);
    } finally {
      if (current()) {
        for (const button of buttons) button.disabled = false;
        refreshCases.disabled = false;
      }
    }
  }

  refreshCases.addEventListener('click', () => void loadCases(session));
  retry.addEventListener('click', () => {
    if (isCurrent(session) && !retry.hidden) void openSession(session.user);
  });
  sdk.onAuthStateChanged(auth, user => {
    if (user !== auth.currentUser) return;
    closeEditor();
    login.hidden = Boolean(user);
    logout.hidden = !user;
    if (!user) {
      setStatus(signedOutMessage || 'Доступ только для приглашённых пользователей.', Boolean(signedOutMessage));
      signedOutMessage = '';
    } else if (!signingOut) {
      void openSession(user);
    }
  });
  const syncLogin = () => { emailLogin.hidden = login.hidden || login.disabled || Boolean(auth.currentUser); };
  new MutationObserver(syncLogin).observe(login, { attributes: true, attributeFilter: ['hidden', 'disabled'] });
  const reveal = document.getElementById('show-password');
  const passwordInput = emailLogin.elements.password;
  reveal.addEventListener('change', () => {
    passwordInput.type = reveal.checked ? 'text' : 'password';
  });
  emailLogin.addEventListener('submit', async event => {
    event.preventDefault();
    if (login.disabled || signingOut || auth.currentUser) return;
    const fields = emailLogin.elements;
    reveal.checked = false;
    passwordInput.type = 'password';
    const extraSpaces = fields.password.value !== fields.password.value.trim();
    login.disabled = true;
    setStatus('Входим…');
    try {
      await sdk.signInWithEmailAndPassword(auth, fields.email.value.trim(), fields.password.value);
    } catch (error) {
      if (auth.currentUser || signingOut) return;
      const code = error.code || '';
      const invalid = ['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-login-credentials'].includes(code);
      if (invalid) {
        setStatus(extraSpaces ? 'В начале или конце пароля есть пробел. Проверьте ввод.' : 'Почта или пароль не подошли. Проверьте раскладку, Caps Lock и сохранённый пароль.', true);
        return;
      }
      setStatus(({
        'auth/invalid-email': 'Проверьте адрес электронной почты.',
        'auth/user-disabled': 'Вход для этого аккаунта отключён.',
        'auth/internal-error': 'Ошибка Firebase. Попробуйте обновить браузер или сменить сеть (auth/internal-error).',
        'auth/network-request-failed': 'Проверьте подключение и повторите вход.',
        'auth/too-many-requests': 'Слишком много попыток. Попробуйте позже.'
      })[code] || 'Ошибка входа в Firebase. Код: ' + (/^auth\/[a-z-]+$/.test(code) ? code : 'неизвестен'), true);
    } finally {
      fields.password.value = '';
      login.disabled = false;
    }
  });
  setupPassword.addEventListener('click', async () => {
    const check = session;
    if (!isGranted(check) || setupPassword.disabled) return;
    setupPassword.disabled = true;
    try {
      auth.languageCode = 'ru';
      await sdk.sendPasswordResetEmail(auth, check.user.email);
      if (isGranted(check)) setStatus('Письмо для установки пароля отправлено на ' + check.user.email);
    } catch {
      if (isGranted(check)) setStatus('Не удалось отправить письмо. Повторите позже.', true);
    } finally { setupPassword.disabled = false; }
  });
  login.disabled = false;
  login.addEventListener('click', async () => {
    login.disabled = true;
    try { await sdk.signInWithPopup(auth, provider); }
    catch (error) {
      if (auth.currentUser || signingOut) return;
      status.dataset.error = '';
      status.textContent = ({
        'auth/unauthorized-domain': 'Вход с этого домена пока запрещён. В Firebase → Authentication → Settings → Authorized domains добавьте ' + location.hostname + ' и повторите вход.',
        'auth/operation-not-allowed': 'Включите провайдера Google в Firebase Authentication.',
        'auth/popup-blocked': 'Разрешите всплывающее окно входа и повторите.',
        'auth/popup-closed-by-user': 'Окно входа закрыто. Можно попробовать ещё раз.',
        'auth/multi-factor-auth-required': 'Для этого аккаунта требуется MFA. Проверка второго фактора пока не подключена в этом превью.'
      })[error.code] ?? 'Не удалось войти. ' + (error.code ?? 'Попробуйте ещё раз.');
    } finally { login.disabled = false; }
  });
  logout.addEventListener('click', () => void endSession());
  workerCheck.addEventListener('click', async () => {
    const check = session;
    if (!isGranted(check)) return;
    workerCheck.disabled = true;
    workerStatus.textContent = 'Проверяем доступ…';
    try {
      const response = await verify(check);
      if (!isGranted(check)) return;
      const denial = rejectionMessage(response);
      if (denial) {
        await endSession(denial);
        return;
      }
      const verified = response.status === 200 && (await response.json())?.ok === true;
      if (isGranted(check)) workerStatus.textContent = verified
        ? 'Worker подтвердил доступ.' : 'Worker не подтвердил доступ.';
    } catch {
      if (isGranted(check)) workerStatus.textContent = 'Не удалось проверить доступ. Попробуйте ещё раз.';
    } finally {
      if (isGranted(check)) workerCheck.disabled = false;
    }
  });
  form.addEventListener('submit', async event => {
    if (publicationButton.disabled) return;
    const live = event.submitter === liveButton;
    const check = session;
    if (!isGranted(check) || !confirmation.checked) {
      publicationStatus.textContent = 'Сначала войдите и подтвердите проверку текста.';
      return;
    }
    let data;
    try { data = validate(values(), true); }
    catch (error) { publicationStatus.textContent = error.message; return; }
    if (live && !confirm('Опубликовать этот текст в общедоступном разделе «Из практики»?')) return;
    publicationId ??= crypto.randomUUID();
    const id = publicationId;
    publicationButton.disabled = true;
    liveButton.disabled = true;
    publicationStatus.textContent = live ? 'Отправляем карточку на сайт…' : 'Проверяем карточку и доступ к GitHub…';
    const show = message => {
      if (isGranted(check) && publicationId === id) publicationStatus.textContent = message;
    };
    try {
      const token = await check.user.getIdToken();
      if (!isGranted(check) || publicationId !== id) return;
      const response = await fetch(workerUrl + '/publish', {
        method: 'POST', credentials: 'omit', signal: check.controller.signal,
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, data, confirmed: true, mode: live ? 'live' : 'preview' })
      });
      const result = await response.json();
      if (!isGranted(check) || publicationId !== id) return;
      if (live && response.ok && ['submitted', 'unchanged'].includes(result.state) && result.anchor === 'delo-' + id) {
        show('GitHub принял карточку. Ждём обновления сайта…');
        if (isGranted(check) && publicationId === id && !refreshCases.disabled) void loadCases(check);
        const page = new URL('../praktika/', location.href);
        for (let attempt = 0; attempt < 12; attempt++) {
          if (!isGranted(check) || publicationId !== id) return;
          page.searchParams.set('studio-check', id + '-' + attempt);
          try {
            const published = await fetch(page, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
            if (published.ok && (await published.text()).includes('id="' + result.anchor + '"')) {
              show('Опубликовано. Карточка появилась в разделе «Из практики».');
              return;
            }
          } catch { /* Continue checking while Pages deploys. */ }
          if (attempt < 11) await new Promise(resolve => setTimeout(resolve, 3000));
        }
        show('GitHub принял карточку, но сайт ещё обновляется. Повторная проверка не создаст копию.');
      } else if (response.ok && result.state === 'dry-run') {
        show(live ? 'Рабочая публикация пока выключена. Сайт не изменился.'
          : 'Проверка пройдена. Карточка подготовлена, сайт не изменился.');
      } else if (result.code === 'live-publication-not-enabled') {
        show('Рабочая публикация пока выключена в Worker.');
      } else {
        show('Запрос не выполнен (' + (result.code || response.status) + ').');
      }
    } catch { show('Не удалось связаться с Worker. Проверьте его версию и повторите.'); }
    finally {
      if (isGranted(check)) publicationButton.disabled = liveButton.disabled = false;
    }
  });
} catch {
  status.dataset.error = '';
  status.textContent = 'Firebase не загрузился. Проверьте подключение и обновите страницу.';
}
