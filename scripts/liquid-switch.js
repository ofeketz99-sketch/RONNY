/* Liquid glass switches, after A.NAV (98-liquid-switch.js / 99-liquid-switch.css, v067).
   One glass drop slides to the selected item of each switch and stops softly. The markup, the ids and the way an item is
   chosen stay as they were: this only reads which item is selected and draws the drop under it.

   LiquidSwitch.init([{ track: '.seg', item: 'button', on: '.on' }, ...])
     track  a selector for the switch rows
     item   a selector for the items inside a row
     on     a selector that matches the selected item (one per row; none or several = no drop)
   An item may set --lq-item-accent to tint the drop while it is selected. */
(function (root) {
  'use strict';
  if (root.LiquidSwitch) return;
  const SLIDE = { duration: 380, easing: 'cubic-bezier(.32,.72,0,1)' };
  const sets = [];
  const places = new WeakMap(); // track -> last place
  const named = new Map();      // name -> last place, for rows that are rebuilt on every change
  const seen = new WeakSet();
  let due = 0, anim = true, mo = null, ro = null;

  const motionAllowed = () => !root.matchMedia || !root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const own = (node) => node && node.nodeType === 1 && /(^|\s)lq-/.test(node.className || '');

  function nameOf(track, set) {
    const host = track.closest('[id]');
    return [sets.indexOf(set), track.id || (host && host.id) || '', track.getAttribute('aria-label') || '', track.className].join('|');
  }

  function itemsOf(track, set) {
    return [...track.querySelectorAll(set.item)].filter((el) => el.closest(set.track) === track);
  }

  function dropOf(track) {
    let drop = track.querySelector(':scope > .lq-drop');
    if (!drop) {
      drop = document.createElement('i');
      drop.className = 'lq-drop';
      drop.setAttribute('aria-hidden', 'true');
      track.insertAdjacentElement('afterbegin', drop);
    }
    return drop;
  }

  function clear(track) {
    track.classList.remove('lq');
    track.querySelector(':scope > .lq-drop')?.remove();
  }

  function place(track, set, animate) {
    if (!seen.has(track)) {
      seen.add(track);
      track.classList.add('lq-track');
      ro?.observe(track);
    }
    const items = itemsOf(track, set);
    let chosen = null, count = 0;
    for (const el of items) {
      el.setAttribute('data-lq-item', '');
      const on = el.matches(set.on);
      if (on) { chosen = el; count++; }
      if (on) el.setAttribute('data-lq-on', ''); else el.removeAttribute('data-lq-on');
    }
    if (count !== 1) { clear(track); return; }
    if (!chosen.offsetWidth) return; // hidden: keep the last place until it is shown
    const fresh = !track.classList.contains('lq');
    track.classList.add('lq'); // makes the row the offset parent
    const drop = dropOf(track);
    const tint = getComputedStyle(chosen).getPropertyValue('--lq-item-accent').trim();
    if (tint) drop.style.setProperty('--lq-accent', tint); else drop.style.removeProperty('--lq-accent');
    // Layout places, not what is seen: an item that is being moved is measured where it will end.
    const to = { x: chosen.offsetLeft, y: chosen.offsetTop, w: chosen.offsetWidth, h: chosen.offsetHeight };
    const key = nameOf(track, set);
    const was = places.get(track) || named.get(key);
    if (!fresh && was && ['x', 'y', 'w', 'h'].every((k) => Math.abs(was[k] - to[k]) < 0.5) && drop.style.width) return;
    let from = was;
    // Interrupted: continue from where the drop is now.
    if (drop.getAnimations && drop.getAnimations().length) {
      const d = drop.getBoundingClientRect(), e = track.getBoundingClientRect();
      from = { x: d.left - e.left - track.clientLeft + track.scrollLeft, y: d.top - e.top - track.clientTop + track.scrollTop, w: d.width, h: d.height };
      drop.getAnimations().forEach((a) => a.cancel());
    }
    places.set(track, to); named.set(key, to);
    Object.assign(drop.style, { left: to.x + 'px', top: to.y + 'px', width: to.w + 'px', height: to.h + 'px' });
    if (!animate || !from || !drop.animate || !motionAllowed() || (Math.abs(from.x - to.x) < 1 && Math.abs(from.y - to.y) < 1)) return;
    // The way and the size are two animations, so the slide stays smooth while the screen below is being drawn.
    drop.animate([{ transform: 'translate(' + (from.x - to.x) + 'px,' + (from.y - to.y) + 'px)' }, { transform: 'none' }], SLIDE);
    if (Math.abs(from.w - to.w) >= 1 || Math.abs(from.h - to.h) >= 1) {
      drop.animate([{ width: from.w + 'px', height: from.h + 'px' }, { width: to.w + 'px', height: to.h + 'px' }], SLIDE);
    }
  }

  function refresh() {
    due = 0;
    const a = anim; anim = true;
    for (const set of sets) for (const track of document.querySelectorAll(set.track)) place(track, set, a);
  }

  function soon(animate) {
    if (!animate) anim = false;
    if (!due) due = requestAnimationFrame(refresh);
  }

  function start() {
    if (mo || typeof MutationObserver !== 'function') return;
    mo = new MutationObserver((list) => {
      // Its own drops and marks are not a reason to look again.
      if (list.some((m) => m.type === 'attributes'
        ? !(m.attributeName === 'class' && m.target.classList.contains('lq-track'))
        : [...m.addedNodes, ...m.removedNodes].some((n) => n.nodeType === 1 && !own(n)))) soon(true);
    });
    mo.observe(document.documentElement, {
      subtree: true, childList: true, attributes: true,
      attributeFilter: ['class', 'aria-selected', 'aria-pressed', 'aria-checked', 'hidden', 'data-style', 'data-active-slot', 'open'],
    });
    // A checked radio changes no attribute.
    document.addEventListener('change', () => soon(true), true);
    // A change of size moves the drop without a show.
    if (typeof ResizeObserver === 'function') ro = new ResizeObserver(() => soon(false));
    root.addEventListener('resize', () => soon(false));
    document.fonts?.ready.then(() => soon(false));
    soon(false);
  }

  root.LiquidSwitch = {
    init(list) {
      for (const s of list || []) if (s && s.track && s.item && s.on) sets.push(s);
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
      else start();
      soon(false);
    },
    refresh: () => soon(false),
  };
})(typeof window !== 'undefined' ? window : globalThis);

// RONNY's switches (patch 150): the planning resolution, the base map, the leg drawing modes, the leg time modes and the
// strip of day groups.
window.LiquidSwitch.init([
  { track: '.resolution-switch', item: 'button', on: '[aria-pressed="true"]' },
  { track: '.map-base-switch', item: 'button', on: '[aria-checked="true"]' },
  { track: '.leg-modes', item: '.leg-mode', on: '[aria-pressed="true"]' },
  { track: '.leg-time-modes', item: 'label', on: ':has(input:checked)' },
  { track: '.ronny-group-strip', item: '.ronny-group-chip', on: '.selected' },
]);