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
  css.href = new URL('cookie-consent.css?v=1', document.currentScript.src).href;
  document.head.append(css);

  const policyUrl = new URL('../politics/', document.currentScript.src).href;
  const consentUrl = new URL('../soglasie-na-analitiku/', document.currentScript.src).href;
  const banner = document.createElement('section');
  banner.className = 'cookie-consent';
  banner.setAttribute('aria-label', 'Настройки cookie');
  banner.hidden = true;
  banner.innerHTML = `<div class="cookie-consent__body"><strong>Файлы cookie и аналитика</strong><p>Сайт использует Яндекс Метрику для анализа посещений. Вы можете разрешить её работу или отказаться. Подробнее — в <a href="${policyUrl}">политике конфиденциальности</a> и <a href="${consentUrl}">согласии на веб-аналитику</a>.</p></div><div class="cookie-consent__actions"><button type="button" data-cookie-choice="accepted">Разрешить аналитику</button><button type="button" data-cookie-choice="rejected">Не разрешать</button></div>`;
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
