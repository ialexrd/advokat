(() => {
  const key = 'advokatvia_analytics_consent';
  const counterId = 114960358;

  function loadMetrika() {
    // Keep application details and form entries out of Webvisor recordings.
    document.querySelectorAll('input, textarea, select').forEach(field => field.classList.add('ym-disable-keys'));
    document.querySelectorAll('#quiz, #booking, #contact-booking-form').forEach(section => section.classList.add('ym-hide-content'));
    if (window.ym || document.querySelector('script[data-metrika]')) return;
    window.ym = window.ym || function () {
      (window.ym.a = window.ym.a || []).push(arguments);
    };
    window.ym.l = Date.now();
    const script = document.createElement('script');
    script.async = true;
    script.dataset.metrika = String(counterId);
    script.src = `https://mc.yandex.ru/metrika/tag.js?id=${counterId}`;
    document.head.append(script);
    window.ym(counterId, 'init', {
      ssr: true,
      webvisor: true,
      clickmap: true,
      ecommerce: 'dataLayer',
      referrer: document.referrer,
      url: location.href,
      accurateTrackBounce: true,
      trackLinks: true
    });
  }

  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = new URL('cookie-consent.css?v=5', document.currentScript.src).href;
  document.head.append(css);

  const policyUrl = new URL('../politics/', document.currentScript.src).href;
  const consentUrl = new URL('../soglasie-na-analitiku/', document.currentScript.src).href;
  const banner = document.createElement('section');
  banner.className = 'cookie-consent';
  banner.setAttribute('aria-label', 'Настройки cookie');
  banner.hidden = true;
  banner.innerHTML = `<div class="cookie-consent__panel"><div class="cookie-consent__intro"><span class="cookie-consent__icon" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none"><path d="M25.5 9.5a5 5 0 0 1-5.2-5.2A12 12 0 1 0 27.7 16a5 5 0 0 1-2.2-6.5Z" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/><circle cx="10.5" cy="13" r="1.5" fill="currentColor"/><circle cx="18" cy="18.5" r="1.5" fill="currentColor"/><circle cx="11.5" cy="22" r="1.5" fill="currentColor"/></svg></span><div class="cookie-consent__body"><h2>Файлы cookie и аналитика</h2><p>Мы используем необходимые cookie. <span class="cookie-consent__analytics">С вашего согласия подключаем аналитику для улучшения сайта.</span></p><div class="cookie-consent__links"><a href="${policyUrl}">Политика конфиденциальности <span aria-hidden="true">↗</span></a><a href="${consentUrl}">Согласие на обработку данных для аналитики</a></div></div></div><div class="cookie-consent__actions"><button type="button" data-cookie-choice="rejected">Только необходимые</button><button type="button" data-cookie-choice="accepted">Принять все</button></div></div>`;
  document.body.append(banner);

  const footer = document.querySelector('.footer-meta');
  if (footer) {
    const settings = document.createElement('button');
    settings.type = 'button';
    settings.className = 'cookie-consent__settings';
    settings.textContent = 'Настройки cookie';
    settings.addEventListener('click', () => {
      banner.hidden = false;
      banner.querySelector('button').focus();
    });
    const consentLink = document.createElement('a');
    consentLink.href = consentUrl;
    consentLink.textContent = 'Согласие на веб-аналитику';
    footer.prepend(consentLink);
    footer.prepend(settings);
  }

  banner.addEventListener('click', event => {
    const button = event.target.closest('[data-cookie-choice]');
    if (!button) return;
    const choice = button.dataset.cookieChoice;
    try { localStorage.setItem(key, choice); } catch { /* Continue without persistence. */ }
    banner.hidden = true;
    if (choice === 'accepted') loadMetrika();
    else if (window.ym) location.reload();
  });

  let choice;
  try { choice = localStorage.getItem(key); } catch { choice = null; }
  if (choice === 'accepted') loadMetrika();
  else if (choice !== 'rejected') banner.hidden = false;
})();
