(() => {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  if (reducedMotion.matches || typeof Element.prototype.animate !== 'function') return;

  const easing = 'cubic-bezier(.2, .65, .3, 1)';
  const restoredPage = performance.getEntriesByType('navigation')[0]?.type === 'back_forward';
  if (!restoredPage && !location.hash && scrollY === 0) {
    for (const element of document.querySelectorAll('.home-hero h1, .home-hero .actions')) {
      element.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing });
    }
  }

  if (!('IntersectionObserver' in window)) return;

  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting, boundingClientRect } of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      if (reducedMotion.matches || location.hash || boundingClientRect.top < 0 ||
          target.contains(document.activeElement)) continue;

      target.animate(
        [{ opacity: 0.25, translate: '0 14px' }, { opacity: 1, translate: '0 0' }],
        { duration: 250, easing }
      );
    }
  });

  for (const section of document.querySelectorAll('main section[data-home-reveal]')) {
    if (section.getBoundingClientRect().top >= innerHeight) observer.observe(section);
  }
})();
