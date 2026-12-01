import { card, categories, fields, validate } from './card.mjs';

const config = {
  apiKey: 'AIzaSyDq5Ca2NFCenP6gQpfrcgm2RWG5-e_Ip6M',
  authDomain: 'advokatvia.firebaseapp.com',
  projectId: 'advokatvia',
  appId: '1:1031737085091:web:f4dbb64bf92a5244aa8316'
};
const login = document.getElementById('google-login');
const logout = document.getElementById('google-logout');
const workerCheck = document.getElementById('google-worker-check');
const workerStatus = document.getElementById('google-worker-status');
const status = document.getElementById('google-status');
const editor = document.getElementById('google-editor');
const form = document.getElementById('preview-form');
const preview = document.getElementById('preview');
const confirmation = document.getElementById('preview-confirm');
const publicationButton = document.getElementById('preview-publish');
const publicationStatus = document.getElementById('preview-publish-status');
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
  sdk.onAuthStateChanged(auth, user => {
    const active = Boolean(user?.emailVerified && user.providerData.some(item => item.providerId === 'google.com'));
    editor.hidden = !active;
    status.removeAttribute('data-error');
    login.hidden = Boolean(user);
    logout.hidden = !user;
    workerCheck.hidden = !active;
    workerStatus.textContent = '';
    status.textContent = active ? 'Вход подтверждён: ' + user.email :
      user ? 'Требуется подтверждённый Google-аккаунт.' : 'Войдите под тестовым Google-аккаунтом.';
    if (active) render();
    else { form.reset(); preview.replaceChildren(); publicationId = undefined; publicationStatus.textContent = ''; }
  });
  login.disabled = false;
  login.addEventListener('click', async () => {
    login.disabled = true;
    try { await sdk.signInWithPopup(auth, provider); }
    catch (error) {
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
  logout.addEventListener('click', async () => {
    try { await sdk.signOut(auth); }
    catch { status.textContent = 'Не удалось выйти. Закройте вкладку и откройте её заново.'; }
  });
  workerCheck.addEventListener('click', async () => {
    workerCheck.disabled = true;
    workerStatus.textContent = 'Проверяем доступ…';
    const user = auth.currentUser;
    let message;
    try {
      const token = await user.getIdToken();
      const response = await fetch(workerUrl + '/verify', {
        method: 'POST', headers: { Authorization: 'Bearer ' + token }, credentials: 'omit'
      });
      message = response.ok && (await response.json()).ok === true
        ? 'Worker подтвердил доступ.' : 'Worker не подтвердил доступ (' + response.status + ').';
    } catch { message = 'Проверка недоступна. Убедитесь, что новый код Worker развёрнут.'; }
    finally {
      if (auth.currentUser === user) workerStatus.textContent = message;
      workerCheck.disabled = false;
    }
  });
  form.addEventListener('submit', async () => {
    if (publicationButton.disabled) return;
    const user = auth.currentUser;
    if (!user || !confirmation.checked) {
      publicationStatus.textContent = 'Сначала войдите и подтвердите проверку текста.';
      return;
    }
    let data;
    try { data = validate(values(), true); }
    catch (error) { publicationStatus.textContent = error.message; return; }
    publicationId ??= crypto.randomUUID();
    const id = publicationId;
    publicationButton.disabled = true;
    publicationStatus.textContent = 'Проверяем карточку и доступ к GitHub…';
    const show = message => {
      if (auth.currentUser === user && publicationId === id) publicationStatus.textContent = message;
    };
    try {
      const token = await user.getIdToken();
      if (auth.currentUser !== user || publicationId !== id) return;
      const response = await fetch(workerUrl + '/publish', {
        method: 'POST', credentials: 'omit',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, data, confirmed: true })
      });
      const result = await response.json();
      show(response.ok && result.state === 'dry-run'
        ? 'Проверка пройдена. Карточка подготовлена, сайт не изменился.'
        : 'Проверка не прошла (' + (result.code || response.status) + ').');
    } catch { show('Не удалось связаться с Worker. Проверьте его версию и повторите.'); }
    finally { publicationButton.disabled = false; }
  });
} catch {
  status.dataset.error = '';
  status.textContent = 'Firebase не загрузился. Проверьте подключение и обновите страницу.';
}
