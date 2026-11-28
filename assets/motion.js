(() => {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let observer;
  const restore = () => {
    observer?.disconnect();
    document.querySelectorAll('.bento-revealing,.bento-hero-motion').forEach(element => {
      element.classList.remove('bento-revealing','bento-hero-motion');
    });
  };
  function start() {
    if (motion.matches || location.hash || scrollY > 0 ||
        performance.getEntriesByType('navigation')[0]?.type === 'back_forward') return;
    document.querySelector('h1')?.closest('.office-banner,.service-banner,.articles-banner,.editorial-intro,.intro')
      ?.classList.add('bento-hero-motion');
    if (!('IntersectionObserver' in window)) return;
    observer = new IntersectionObserver(entries => {
      let index = 0;
      for (const {target,isIntersecting} of entries) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        if (motion.matches || location.hash || target.contains(document.activeElement)) continue;
        target.style.setProperty('--enter-delay', target.matches('.article-card,.service-tile') ? `calc(var(--motion-stagger) * ${Math.min(index++,3)})` : '0ms');
        target.classList.add('bento-revealing');
        target.addEventListener('animationend', () => target.classList.remove('bento-revealing'), {once:true});
      }
    }, {threshold: .12});
    document.querySelectorAll('main > section:not(.hero):not(#quiz), .service-tile, .article-card').forEach(element => {
      if (!element.hidden && element.getBoundingClientRect().top >= innerHeight) observer.observe(element);
    });
  }
  if (document.hidden) {
    document.addEventListener('visibilitychange', () => { if (!document.hidden) start(); }, {once:true});
  } else start();
  addEventListener('hashchange', restore);
  addEventListener('pageshow', event => { if (event.persisted) restore(); });
  motion.addEventListener('change', restore);
})();
