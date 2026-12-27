/**
 * The Apps menu: the same button and the same list, top right, in every app of
 * ours, so you can go from one to the next without passing through
 * www.goddijn.net.
 *
 *   <goddijn-apps current="guests"></goddijn-apps>
 *
 * THIS FILE IS THE SAME IN FOUR REPOS. Change it in Goddijn-net-launchpad
 * (public/apps-menu.js) and copy it to goddijn-visit-manager,
 * where-is-my-stuff and vehicle-collection (src/apps-menu.js).
 *
 * To add, rename or remove an app, change only public/apps.json in
 * Goddijn-net-launchpad: every app reads that list. BUILT_IN is what people
 * see when the list cannot be reached.
 *
 * Our own apps open in the same tab, because this menu is there too. Software
 * of others cannot carry the menu, so it opens in a new tab: close it and you
 * are back. This is a list of addresses, not a lock: each app checks for
 * itself who may come in.
 *
 * Colours come from the page: --apps-bg, --apps-ink, --apps-muted,
 * --apps-line, --apps-soft, --apps-accent, --apps-shadow. Set
 * --apps-label: none for the icon alone. Something placed inside the element
 * (a Sign out link) appears at the foot of the menu.
 */
(() => {
  const LIST = 'https://goddijn-net-launchpad.vercel.app/apps.json';
  const BUILT_IN = [
    { id: 'guide', name: 'House guide', url: 'https://www.goddijn.net/', own: true },
    { id: 'guests', name: 'Guests', url: 'https://visits.goddijn.net/?sso=1', own: true },
    { id: 'vehicles', name: 'Vehicle Collection', url: 'https://vehicles.goddijn.net/?sso=1', own: true },
    { id: 'stuff', name: 'Where is it?', url: 'https://stuff.goddijn.net/?sso=1', own: true },
    { id: 'home-assistant', name: 'Home Assistant', url: 'https://ha.goddijn.net/' },
    { id: 'dashboards', name: 'Loveland dashboards', url: 'https://grafana.goddijn.net/' },
    { id: 'meraki', name: 'Meraki Dashboard', url: 'https://myapps.microsoft.com/signin/Meraki%20Dashboard/a21e7419-eed4-4dba-8ef4-6e3a70eee2e6?tenantId=218d37ef-bc09-4297-a3d1-e036d7bce9fe' },
    { id: '2n', name: '2N Access Commander', url: 'https://commander.goddijn.net/' },
  ];

  const STYLE = `
    :host { display: inline-block; flex: none; }
    :host([hidden]) { display: none; }
    * { box-sizing: border-box; }
    .open {
      display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-width: 44px; height: 44px;
      margin: 0; padding: 0; border: 0; background: none; color: inherit; font: inherit; font-weight: 500;
      cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent;
    }
    .open svg { width: 20px; height: 20px; }
    .open span { display: var(--apps-label, inline); }
    .open:hover span { text-decoration: underline; text-underline-offset: 4px; text-decoration-thickness: 1px; }
    :focus-visible { outline: 3px solid var(--apps-accent, #23483a); outline-offset: 2px; border-radius: 4px; }
    .menu {
      position: fixed; inset: auto; width: 300px; overflow-y: auto;
      margin: 0; padding: 8px; border: 1px solid var(--apps-line, #d5dcd8); border-radius: 6px;
      background: var(--apps-bg, #fff); color: var(--apps-ink, #16201b); box-shadow: var(--apps-shadow, 0 8px 24px rgba(22, 32, 27, .14), 0 2px 6px rgba(22, 32, 27, .07));
      font-size: 16px; line-height: 1.4; font-weight: 500; letter-spacing: normal; text-align: left;
    }
    ul { margin: 0; padding: 0; list-style: none; }
    .row, ::slotted(*) {
      display: flex !important; align-items: center; justify-content: space-between; gap: 12px; width: 100%; min-height: 44px; margin: 0; padding: 6px 12px !important;
      border: 0; border-radius: 4px; background: none; color: inherit; font: inherit; text-align: left; text-decoration: none; cursor: pointer; box-sizing: border-box;
    }
    .row:hover, ::slotted(:hover) { background: var(--apps-soft, #f1f4f2); }
    .here, .here:hover { background: none; color: var(--apps-accent, #23483a); font-weight: 700; cursor: default; }
    small { color: var(--apps-muted, #55625b); font-size: 14px; font-weight: 400; }
    .row svg { flex: none; width: 16px; height: 16px; color: var(--apps-muted, #55625b); }
    h2 { margin: 8px 0 0; padding: 14px 12px 4px; border-top: 1px solid var(--apps-line, #d5dcd8); color: var(--apps-muted, #55625b); font: inherit; font-size: 14px; font-weight: 400; }
    .foot { margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--apps-line, #d5dcd8); }
    .foot[hidden] { display: none; }
  `;

  // Only web addresses: whatever is in the list becomes a link inside a signed-in app.
  const usable = (list) => Array.isArray(list) && list.length > 0
    && list.every((a) => a && typeof a.id === 'string' && typeof a.name === 'string' && a.name && /^https:\/\//.test(a.url));

  let current = BUILT_IN;
  let asked = null;
  const newest = () => (asked ||= fetch(LIST).then((r) => (r.ok ? r.json() : null)).then((list) => { if (usable(list)) current = list; }).catch(() => {}));

  const el = (tag, props = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) node.setAttribute(k, v);
    node.append(...children);
    return node;
  };
  const icon = (inner) => {
    const box = document.createElement('template');
    box.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
    return box.content.firstChild;
  };

  class GoddijnApps extends HTMLElement {
    static observedAttributes = ['current'];

    constructor() {
      super();
      const root = this.attachShadow({ mode: 'open' });
      this.button = el('button', { type: 'button', class: 'open', 'aria-label': 'Apps', 'aria-expanded': 'false' },
        icon('<rect x="4" y="4" width="6.5" height="6.5" rx="1.2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.2"/>'),
        el('span', {}, 'Apps'));
      root.append(el('style', {}, STYLE), this.button);
      // A browser too old for this menu still gets a way back.
      if (!HTMLElement.prototype.showPopover) {
        this.button.addEventListener('click', () => window.location.assign(BUILT_IN[0].url));
        return;
      }
      this.list = el('div');
      const slot = el('slot');
      const foot = el('div', { class: 'foot', hidden: '' }, slot);
      slot.addEventListener('slotchange', () => { foot.hidden = !slot.assignedElements().length; });
      this.menu = el('nav', { class: 'menu', popover: 'auto', 'aria-label': 'Apps' }, this.list, foot);
      this.button.popoverTargetElement = this.menu;
      root.append(this.menu);

      this.menu.addEventListener('beforetoggle', (event) => { if (event.newState === 'open') this.place(); });
      this.menu.addEventListener('toggle', (event) => this.button.setAttribute('aria-expanded', String(event.newState === 'open')));
      // Closed before leaving, or Back would show the page with the menu still open.
      this.menu.addEventListener('click', (event) => { if (event.composedPath().some((n) => n.localName === 'a')) this.menu.hidePopover(); });
      this.menu.addEventListener('keydown', (event) => { if (event.key === 'Escape') this.button.focus(); });
      this.onMove = () => { if (this.menu.matches(':popover-open')) this.place(); };
      // Some iPhones do not close it on a tap beside it by themselves.
      this.onTap = (event) => { if (this.menu.matches(':popover-open') && !event.composedPath().includes(this)) this.menu.hidePopover(); };
    }

    connectedCallback() {
      if (!this.menu) return;
      this.draw();
      newest().then(() => this.draw());
      window.addEventListener('resize', this.onMove);
      window.addEventListener('scroll', this.onMove, { capture: true, passive: true });
      document.addEventListener('pointerdown', this.onTap, true);
    }

    disconnectedCallback() {
      window.removeEventListener('resize', this.onMove);
      window.removeEventListener('scroll', this.onMove, { capture: true });
      document.removeEventListener('pointerdown', this.onTap, true);
    }

    attributeChangedCallback() { if (this.list) this.draw(); }

    place() {
      const at = this.button.getBoundingClientRect();
      const wide = document.documentElement.clientWidth;
      const right = Math.max(12, wide - at.right);
      const top = Math.max(12, at.bottom + 4);
      Object.assign(this.menu.style, { top: `${top}px`, right: `${right}px`, maxWidth: `${wide - right - 12}px`, maxHeight: `${window.innerHeight - top - 12}px` });
    }

    draw() {
      const row = (app) => el('li', {}, app.id === this.getAttribute('current')
        ? el('span', { class: 'row here', 'aria-current': 'page' }, app.name, el('small', {}, 'You are here'))
        : app.own
          ? el('a', { class: 'row', href: app.url }, app.name)
          : el('a', { class: 'row', href: app.url, target: '_blank', rel: 'noopener' }, app.name, icon('<path d="M7 17L17 7M9 7h8v8"/>')));
      const own = current.filter((app) => app.own);
      const others = current.filter((app) => !app.own);
      this.list.replaceChildren(el('ul', {}, ...own.map(row)),
        ...(others.length ? [el('h2', { id: 'others' }, 'Opens in a new tab'), el('ul', { 'aria-labelledby': 'others' }, ...others.map(row))] : []));
    }
  }

  if (!customElements.get('goddijn-apps')) customElements.define('goddijn-apps', GoddijnApps);
})();
