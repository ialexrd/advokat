import { card, categories, fields } from './card.mjs';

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
const placeholders = { category: 'Категория дела', title: 'Название дела', summary: 'Краткое описание', circumstances: 'Обстоятельства дела', result: 'Результат дела' };
for (const category of categories) form.elements.category.add(new Option(category, category));

function render() {
  const data = Object.fromEntries(fields.map(key => [key, form.elements[key].value || placeholders[key]]));
  const template = document.createElement('template');
  template.innerHTML = card(data, { open: preview.querySelector('details')?.open });
  preview.replaceChildren(template.content);
}
form.addEventListener('input', render);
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
    login.hidden = Boolean(user);
    logout.hidden = !user;
    workerCheck.hidden = !active;
    workerStatus.textContent = '';
    status.textContent = active ? 'Вход подтверждён: ' + user.email :
      user ? 'Требуется подтверждённый Google-аккаунт.' : 'Войдите под тестовым Google-аккаунтом.';
    if (active) render();
    else { form.reset(); preview.replaceChildren(); }
  });
  login.disabled = false;
  login.addEventListener('click', async () => {
    login.disabled = true;
    try { await sdk.signInWithPopup(auth, provider); }
    catch (error) {
      status.textContent = ({
        'auth/unauthorized-domain': 'Добавьте адрес тестового стенда в Authorized domains в Firebase.',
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
      const response = await fetch('https://advokatvia-studio.alex-zzzz-99.workers.dev/verify', {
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
} catch {
  status.textContent = 'Firebase не загрузился. Проверьте подключение и обновите страницу.';
}
