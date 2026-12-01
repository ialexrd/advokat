const button = document.querySelector('[data-step]');
button.addEventListener('click', async () => {
  button.disabled = true;
  try {
    const response = await fetch('/api/' + button.dataset.step, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}'
    });
    if (!response.ok) throw Error((await response.json()).message);
    location.reload();
  } catch (error) {
    document.getElementById('login-error').textContent = error.message;
    button.disabled = false;
  }
});
