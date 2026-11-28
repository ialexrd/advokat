(() => {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let observer;
  const restore = () => {
    observer?.disconnect();
    document.querySelectorAll('.bento-revealing,.bento-hero-motion').forEach(el => el.classList.remove('bento-revealing','bento-hero-motion'));
  };
  const groups = '.services-tiles,.article-cards,.case-cards,.episodes,.about-facts,.contact-panel-steps,.service-aside,.article-aside';
  const child = '.service-tile,.article-card,.case-card,.episodes article,.about-facts > div,.contact-panel-steps > li,.service-aside > *, .article-aside > *';
  function start() {
    if (motion.matches || location.hash || scrollY > 0 || performance.getEntriesByType('navigation')[0]?.type === 'back_forward') return;
    document.querySelector('h1')?.closest('.office-banner,.service-banner,.articles-banner,.editorial-intro,.intro')?.classList.add('bento-hero-motion');
    if (!('IntersectionObserver' in window)) return;
    observer = new IntersectionObserver(entries => {
      const indexes = new Map();
      for (const {target,isIntersecting} of entries) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        if (motion.matches || target.contains(document.activeElement)) continue;
        const group = target.closest(groups);
        const index = group ? (indexes.get(group) || 0) : 0;
        if(group) indexes.set(group,index+1);
        target.style.setProperty('--enter-delay', 'calc(var(--motion-stagger) * '+Math.min(index,3)+')');
        target.classList.add('bento-revealing');
        const clear = event => { if(event.target===target) { target.classList.remove('bento-revealing'); target.removeEventListener('animationend',clear); } };
        target.addEventListener('animationend',clear);
      }
    }, {threshold:.12});
    const candidates = new Set(document.querySelectorAll(child+', main > section:not(.hero), .service-page #content, .article-prose'));
    for (const target of candidates) {
      if(target.hidden || target.closest('[hidden]') || target.getBoundingClientRect().top < innerHeight) continue;
      if([...candidates].some(other=>other!==target && target.contains(other))) continue;
      observer.observe(target);
    }
  }
  function readingProgress() {
    const prose = document.querySelector('.article-prose');
    if (!prose) return;
    const track = document.createElement('div'); track.className='article-reading-progress'; track.setAttribute('aria-hidden','true');
    track.append(document.createElement('span')); document.body.append(track);
    let pending=false;
    const update=()=>{pending=false;const box=prose.getBoundingClientRect();const value=Math.max(0,Math.min(1,(innerHeight-box.top)/Math.max(1,box.height)));track.style.setProperty('--reading-progress',String(value));};
    const schedule=()=>{if(!pending){pending=true;requestAnimationFrame(update);}};
    addEventListener('scroll',schedule,{passive:true});addEventListener('resize',schedule);update();
  }
  function init() { readingProgress(); if(document.hidden) document.addEventListener('visibilitychange',()=>{if(!document.hidden)start();},{once:true}); else start(); }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init,{once:true}); else init();
  addEventListener('hashchange',restore);addEventListener('pageshow',e=>{if(e.persisted)restore();});motion.addEventListener('change',restore);
})();
