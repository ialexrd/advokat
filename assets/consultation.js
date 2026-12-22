(() => {
  const topic = document.getElementById('quiz-topic');
  const questions = [
    ['С каким вопросом нужна помощь?', ['Гражданский спор', 'Уголовное дело', 'Арбитражный спор', 'Спор с государственным органом', 'Административное правонарушение', 'Нужна консультация, пока не знаю']],
    ['На каком этапе ваше дело?', ['Проблема только возникла', 'Уже есть спор с другой стороной', 'Идёт проверка или следствие', 'Дело в суде', 'Уже есть решение']],
    ['Насколько срочно нужна помощь?', ['В ближайшие дни', 'В течение недели', 'Пока изучаю варианты']],
    ['Есть ли документы по делу?', ['Есть все документы', 'Есть часть документов', 'Документов пока нет', 'Нужно уточнить, что подготовить']],
    ['Как вам удобно проконсультироваться?', ['По телефону', 'В мессенджере', 'На личной встрече', 'Онлайн']]
  ];
  if (topic) questions.splice(0, 1, JSON.parse(topic.textContent));
  const answers = [];
  let step = 0;
  const get = id => document.getElementById(id);
  const panel = get('quiz-step');
  const skip = get('quiz-skip');
  const contactForm = get('contact-booking-form');
  const contactFields = skip && contactForm ? document.createElement('fieldset') : null;
  const sendButton = get('quiz-send');
  let contactPhone;
  if (contactFields) {
    contactFields.className = 'quiz-contact-fields';
    const legend = document.createElement('legend');
    legend.textContent = 'Оставьте контакты';
    const fields = contactForm.querySelector('.contact-fields').cloneNode(true);
    const consent = contactForm.querySelector('.booking-consent').cloneNode(true);
    const consentInput = consent.querySelector('input[type="checkbox"]');
    consentInput.defaultChecked = true;
    consentInput.checked = true;
    const contactSubmit = contactForm.querySelector('button[type="submit"]').cloneNode(true);
    contactSubmit.id = 'quiz-contact-submit';
    contactFields.append(legend, fields, contactSubmit, consent);
    contactPhone = fields.querySelector('[name="phone"]');
    contactPhone.addEventListener('input', () => contactPhone.setCustomValidity(''));
  }
  const categories = ['scale', 'shield', 'document', 'court', 'check', 'chat'];
  const iconSprite = new URL('bento-icons.svg', document.currentScript.src);
  const svgNamespace = 'http://www.w3.org/2000/svg';
  function render() {
    const finished = step === questions.length;
    const previousProgress = panel.querySelector('.quiz-progress');
    for (const child of [...panel.children]) {
      if (child !== previousProgress) child.remove();
    }
    get('quiz-back').hidden = !step;
    get('quiz-next').hidden = finished;
    sendButton.hidden = true;
    if (skip) skip.hidden = finished;
    if (skip) {
      const progress = previousProgress || document.createElement('div');
      progress.className = 'quiz-progress';
      const current = Math.min(step + 1, questions.length);
      const position = progress.children[0] || document.createElement('span');
      position.textContent = finished ? 'Проверка ответов' : 'Вопрос ' + current + ' из ' + questions.length;
      const percentage = progress.children[1] || document.createElement('span');
      percentage.textContent = Math.round(current / questions.length * 100) + '%';
      const track = progress.children[2] || document.createElement('div');
      const bar = track.firstElementChild || document.createElement('progress');
      track.className = 'quiz-progress-track';
      track.style.setProperty('--progress-value', current / questions.length);
      bar.max = questions.length;
      bar.value = current;
      bar.setAttribute('aria-label', 'Положение в анкете');
      if (!previousProgress) {
        track.append(bar);
        progress.append(position, percentage, track);
        panel.append(progress);
      }
    }
    if (finished) {
      const heading = document.createElement('h3');
      heading.textContent = 'Проверьте обращение';
      const list = document.createElement('dl');
      questions.forEach(([question], index) => {
        const term = document.createElement('dt');
        const value = document.createElement('dd');
        term.textContent = question;
        value.textContent = answers[index] || 'Пропущено';
        list.append(term, value);
      });
      panel.append(heading, list);
      if (contactFields) {
        panel.append(contactFields);
      } else {
        panel.append('Чтобы оставить заявку, воспользуйтесь формой записи внизу страницы.');
      }
    } else {
      const counter = document.createElement('small');
      counter.textContent = 'Вопрос ' + (step + 1) + ' из ' + questions.length;
      const field = document.createElement('fieldset');
      const legend = document.createElement('legend');
      legend.textContent = questions[step][0];
      field.append(legend);
      const options = document.createElement('div');
      options.className = 'quiz-options';
      questions[step][1].forEach((option, index) => {
        const label = document.createElement('label');
        const input = document.createElement('input');
        input.type = 'radio';
        input.name = 'answer';
        input.required = true;
        input.value = option;
        input.checked = answers[step] === option;
        input.onchange = () => { answers[step] = option; };
        label.append(input);
        if (skip && step === 0 && !topic) {
          const icon = document.createElement('span');
          icon.className = 'quiz-option-icon';
          icon.setAttribute('aria-hidden', 'true');
          const svg = document.createElementNS(svgNamespace, 'svg');
          svg.classList.add('bento-icon');
          const use = document.createElementNS(svgNamespace, 'use');
          use.setAttribute('href', iconSprite.href + '#' + categories[index]);
          svg.append(use);
          icon.append(svg);
          label.append(icon);
        }
        const text = document.createElement('span');
        text.textContent = option;
        label.append(text);
        options.append(label);
      });
      field.append(options);
      if (!skip) panel.append(counter);
      panel.append(field);
      const next = get('quiz-next');
      const nextLabel = next.querySelector('.ui-button-label') || next;
      nextLabel.textContent = step === questions.length - 1 ? 'Проверить ответы' : 'Далее';
    }
  }
  function move(delta) {
    step += delta;
    render();
    const question = panel.querySelector('fieldset:not(.quiz-contact-fields), h3');
    if (question) {
      question.classList.add('quiz-step-transition');
      question.dataset.direction = delta < 0 ? 'back' : 'forward';
    }
    panel.tabIndex = -1;
    panel.focus();
  }
  get('quiz-form').onsubmit = async event => {
    event.preventDefault();
    if (step < questions.length) {
      if (answers[step]) move(1);
      return;
    }
    if (!contactFields || !validateBookingPhone(contactPhone)) return;
    const form = event.currentTarget;
    const button = get('quiz-contact-submit');
    if (button.disabled) return;
    const back = get('quiz-back');
    let status = contactFields.querySelector('[role="status"]');
    if (!status) {
      status = document.createElement('p');
      status.className = 'booking-note';
      status.setAttribute('role', 'status');
      contactFields.append(status);
    }
    const summary = questions.map(([question], i) =>
      question + ' — ' + (answers[i] || 'Пропущено')
    ).join('\n');
    back.disabled = true;
    try {
      await submitLead(form, button, status, 'Квиз: ' + summary);
    } catch {
      status.textContent = 'Не удалось отправить заявку. Обновите страницу или позвоните адвокату.';
    } finally {
      back.disabled = false;
    }
  };
  get('quiz-back').onclick = () => move(-1);
  if (skip) skip.onclick = () => {
    delete answers[step];
    move(1);
  };
  render();
  get('quiz').hidden = false;
  if (get('quiz-entry')) get('quiz-entry').hidden = false;
})();
