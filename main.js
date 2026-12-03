(() => {
  const root = document.documentElement;
  const compactNavigation = matchMedia('(max-width: 1120px)');
  const header = document.querySelector('.forum-header');
  const menu = document.getElementById('forum-navigation');
  const navSections = Array.from(menu.querySelectorAll('a'), link => ({
    link,
    section: document.getElementById(link.hash.slice(1))
  })).sort((a, b) => a.section.compareDocumentPosition(b.section) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
  let activeSection;
  const toggle = document.querySelector('.nav-toggle');
  const drawerClose = menu.querySelector('.nav-close');
  const backdrop = header.querySelector('.nav-backdrop');
  const drawerItems = Array.from(menu.querySelectorAll('button, a[href]'));
  const behindMenu = document.querySelectorAll('main, .skip-link, .brand, .nav-toggle');
  let menuOpen = false;

  function setMenu(open, restoreFocus = true) {
    const wasOpen = menuOpen;
    menuOpen = open && compactNavigation.matches;
    open = menuOpen;
    header.classList.toggle('menu-open', open);
    root.classList.toggle('has-open-menu', open);
    menu.inert = compactNavigation.matches && !open;
    for (const element of behindMenu) element.inert = open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
    if (open) drawerClose.focus({preventScroll:true});
    else if (wasOpen && restoreFocus && compactNavigation.matches) toggle.focus({preventScroll:true});
  }
  toggle.addEventListener('click', () => setMenu(!menuOpen));
  drawerClose.addEventListener('click', () => setMenu(false));
  backdrop.addEventListener('click', () => setMenu(false));
  menu.addEventListener('click', event => {
    if (menuOpen && event.target.closest('a')) setMenu(false);
  });
  compactNavigation.addEventListener('change', () => setMenu(false));
  setMenu(false);
  document.addEventListener('keydown', event => {
    if (!menuOpen) return;
    if (event.key === 'Escape') setMenu(false);
    if (event.key !== 'Tab') return;
    const first = drawerItems[0];
    const last = drawerItems.at(-1);
    const atEdge = event.shiftKey ? document.activeElement === first : document.activeElement === last;
    if (!atEdge) return;
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  });

  function updateNavigation() {
    header.classList.toggle('is-scrolled', scrollY > 8);
    const threshold = header.offsetHeight + Math.min(120, innerHeight * .14);
    const atBottom = Math.ceil(scrollY + innerHeight) >= root.scrollHeight - 1;
    const visible = atBottom ? navSections.at(-1) :
      navSections.findLast(({section}) => section.getBoundingClientRect().top <= threshold);
    if (visible === activeSection) return;
    activeSection?.link.removeAttribute('aria-current');
    visible?.link.setAttribute('aria-current', 'location');
    activeSection = visible;
  }
  function measureHeader() {
    root.style.setProperty('--header-height', header.offsetHeight + 'px');
    updateNavigation();
  }
  new ResizeObserver(measureHeader).observe(header);
  measureHeader();

  function followScroll(current, target, elapsed, timeConstant, threshold) {
    const next = current + (target - current) * (1 - Math.exp(-elapsed / timeConstant));
    return Math.abs(next - target) < threshold ? target : next;
  }

  const wheelMotion = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  let wheelFrame = 0;
  let wheelPosition;
  let wheelTarget;
  let wheelLastScroll;
  let wheelTime;

  function stopWheelScroll() {
    cancelAnimationFrame(wheelFrame);
    wheelFrame = 0;
  }

  function stepWheelScroll(now) {
    wheelFrame = 0;
    // Yield when another control moves the page while wheel momentum is settling.
    if (scrollY !== wheelLastScroll) return;
    const elapsed = Math.max(0, Math.min(32, now - wheelTime));
    wheelPosition = followScroll(wheelPosition, wheelTarget, elapsed, 72, .75);
    wheelTime = now;
    window.scrollTo({top: wheelPosition, behavior: 'instant'});
    wheelLastScroll = scrollY;
    if (wheelPosition !== wheelTarget) wheelFrame = requestAnimationFrame(stepWheelScroll);
  }

  function smoothWheel(event) {
    if (event.defaultPrevented || !event.cancelable || menuOpen ||
        event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
        Math.abs(event.deltaX) >= Math.abs(event.deltaY)) {
      stopWheelScroll();
      return;
    }
    const mode = event.deltaMode;
    const unit = mode === WheelEvent.DOM_DELTA_LINE ? 16 : mode === WheelEvent.DOM_DELTA_PAGE ? root.clientHeight : 1;
    const delta = event.deltaY * unit;
    const current = scrollY;
    const continuing = wheelFrame && current === wheelLastScroll;
    const sameDirection = continuing && Math.sign(wheelTarget - current) === Math.sign(delta);
    const target = Math.max(0, Math.min(root.scrollHeight - root.clientHeight, (sameDirection ? wheelTarget : current) + delta));
    if (!continuing && target === current) return;
    event.preventDefault();
    if (!continuing) {
      wheelPosition = wheelLastScroll = current;
      wheelTime = performance.now();
    }
    wheelTarget = target;
    if (!wheelFrame) wheelFrame = requestAnimationFrame(stepWheelScroll);
  }

  function bindWheelMotion() {
    if (wheelMotion.matches) window.addEventListener('wheel', smoothWheel, {passive:false});
    else {
      window.removeEventListener('wheel', smoothWheel);
      stopWheelScroll();
    }
  }
  wheelMotion.addEventListener('change', bindWheelMotion);
  window.addEventListener('pointerdown', stopWheelScroll, {passive:true});
  window.addEventListener('keydown', stopWheelScroll);
  bindWheelMotion();

  let navigationFrame = 0;

  window.addEventListener('scroll', () => {
    if (navigationFrame) return;
    navigationFrame = requestAnimationFrame(() => {
      navigationFrame = 0;
      updateNavigation();
    });
  }, { passive: true });
  window.addEventListener('pageshow', updateNavigation);
})();
