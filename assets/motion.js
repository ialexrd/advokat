(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let observer;
  const finish = element => {
    element.classList.remove('bento-revealing', 'bento-hero-motion');
    element.style.removeProperty('--enter-delay');
  };

  function restore() {
    observer?.disconnect();
    document.querySelectorAll('.bento-revealing,.bento-hero-motion').forEach(finish);
  }

  function start() {
    if (reduced.matches || location.hash || scrollY > 0 ||
        performance.getEntriesByType('navigation')[0]?.type === 'back_forward') return;

    const hero = document.querySelector('main h1')?.closest('.office-banner,.service-banner,.articles-banner,.editorial-intro,.intro');
    if (hero) hero.classList.add('bento-hero-motion');
    if (!('IntersectionObserver' in window)) return;

    observer = new IntersectionObserver(entries => {
      const groupCounts = new Map();
      for (const {target, isIntersecting, boundingClientRect} of entries) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        if (reduced.matches || location.hash || target.contains(document.activeElement) ||
            (!scrollY && boundingClientRect.top < innerHeight)) continue;
        const group = target.closest('[data-stagger]');
        if (group) {
          const count = groupCounts.get(group) || 0;
          target.style.setProperty('--enter-delay', `calc(${Math.min(count, 3)} * var(--motion-stagger))`);
          groupCounts.set(group, count + 1);
        }
        target.classList.add('bento-revealing');
        target.addEventListener('animationend', function onRevealEnd(event) {
          if (event.target !== target) return;
          target.removeEventListener('animationend', onRevealEnd);
          finish(target);
        });
      }
    }, {threshold: 0, rootMargin: '0px 0px -8% 0px'});

    document.querySelectorAll('[data-reveal]').forEach(element => {
      if (element.parentElement.closest('[data-reveal]')) return;
      if (!element.getClientRects().length || element.getBoundingClientRect().top >= innerHeight) observer.observe(element);
    });
  }

  const progress = document.querySelector('.reading-progress');
  const prose = document.querySelector('.article-prose');
  if (progress && prose) {
    let queued = false;
    function updateProgress() {
      const {top, height} = prose.getBoundingClientRect();
      const readableDistance = Math.max(height - innerHeight, 1);
      const fraction = Math.min(1, Math.max(0, -top / readableDistance));
      progress.style.setProperty('--reading-fraction', fraction);
      queued = false;
    }
    function scheduleProgress() {
      if (!queued) {
        queued = true;
        requestAnimationFrame(updateProgress);
      }
    }
    progress.hidden = false;
    addEventListener('scroll', scheduleProgress, {passive: true});
    addEventListener('resize', scheduleProgress);
    if ('ResizeObserver' in window) new ResizeObserver(scheduleProgress).observe(prose);
    scheduleProgress();
  }

  if (document.hidden) {
    document.addEventListener('visibilitychange', () => { if (!document.hidden) start(); }, {once: true});
  } else start();
  addEventListener('hashchange', restore);
  addEventListener('pageshow', event => { if (event.persisted) restore(); });
  reduced.addEventListener('change', restore);
})();
