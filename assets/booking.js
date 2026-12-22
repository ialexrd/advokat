const booking = document.getElementById('booking');
const thankYouUrl = new URL('../spasibo/', document.currentScript.src);

for (const trigger of document.querySelectorAll('#booking-open, .about-button')) {
  trigger.addEventListener('click', event => {
    event.preventDefault();
    booking.showModal();
  });
}

document.getElementById('booking-close').addEventListener('click', () => booking.close());

function validateBookingPhone(input) {
  const phone = input.value.trim();
  const digits = phone.replace(/\D/g, '');
  const valid = /^\+?[0-9 ()-]+$/.test(phone) && digits.length >= 7 && digits.length <= 15;
  input.setCustomValidity(valid ? '' : 'Введите номер телефона с кодом города или страны.');
  if (!valid) input.reportValidity();
  return valid;
}

for (const bookingForm of document.querySelectorAll('#booking-form, #contact-booking-form')) {
  const bookingPhone = bookingForm.elements.phone;
  bookingPhone.addEventListener('input', () => bookingPhone.setCustomValidity(''));

  const submit = bookingForm.querySelector('button[type="submit"]');
  const status = document.createElement('p');
  status.className = 'booking-note';
  status.setAttribute('role', 'status');
  bookingForm.append(status);

  bookingForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled || !validateBookingPhone(bookingPhone)) return;
    return submitLead(bookingForm, submit, status);
  });
}

async function submitLead(bookingForm, submit, status, quizSummary) {
    if (submit.disabled || !bookingForm.reportValidity()) return;
    if (location.protocol !== 'https:') {
      status.textContent = 'Для отправки заявки откройте сайт по защищённому адресу HTTPS.';
      return;
    }
    const fields = new FormData(bookingForm);
    submit.disabled = true;
    status.textContent = 'Отправляем заявку…';
    try {
      const response = await fetch('https://advokatvia-leads.alex-zzzz-99.workers.dev/lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: fields.get('name').trim(),
          phone: fields.get('phone').trim(),
          question: quizSummary ?? [fields.get('direction'), fields.get('question').trim()].filter(Boolean).join(' — '),
          consent: fields.has('consent')
        }),
        signal: AbortSignal.timeout(12000)
      });
      if (!response.ok || (await response.json()).ok !== true) throw Error('delivery-failed');
      bookingForm.reset();
      // Analytics must never prevent the confirmation page from opening.
      try {
        if (typeof window.ym === 'function' && document.querySelector('script[data-metrika="114960358"]') &&
            localStorage.getItem('advokatvia_analytics_consent') === 'accepted') {
          await new Promise(resolve => {
            const timer = setTimeout(resolve, 750);
            window.ym(114960358, 'reachGoal', 'lead_success', {}, () => {
              clearTimeout(timer);
              resolve();
            });
          });
        }
      } catch { /* Storage or analytics blocked. */ }
      window.location.assign(thankYouUrl.href);
    } catch {
      status.textContent = 'Не удалось отправить заявку. Попробуйте ещё раз или позвоните адвокату.';

      submit.disabled = false;
    }
}

if (new URLSearchParams(window.location.search).get('zapis') === '1') booking.showModal();
