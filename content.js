/*
 * Изолированный мир, document_start.
 *
 * Резервная линия защиты: если окно «Вход через мессенджер MAX» по какой-то
 * причине всё же появилось в DOM (например, сайт переименовал модуль или
 * поменял способ вызова), удаляем само окно и его подложку, а также снимаем
 * блокировку прокрутки (body.modal-open).
 *
 * Чужие модальные окна Moodle не трогаем: удаляем только окно с ссылкой
 * на /auth/max или с заголовком «Вход через мессенджер MAX».
 */
(() => {
  'use strict';

  const MAX_TEXT_RE = /мессенджер\s*MAX/i;
  const MAX_LINK_SELECTOR = 'a[href*="/auth/max"]';

  function isMaxModal(modal) {
    if (modal.querySelector(MAX_LINK_SELECTOR)) return true;
    return MAX_TEXT_RE.test(modal.textContent || '');
  }

  function cleanup() {
    if (!document.body) return;

    // Быстрый выход, если на странице вообще нет модальных окон/подложек.
    if (!document.querySelector('.modal, .modal-backdrop') && !document.body.classList.contains('modal-open')) {
      return;
    }

    let removedMaxModal = false;

    document.querySelectorAll('.modal').forEach((modal) => {
      if (isMaxModal(modal)) {
        modal.remove();
        removedMaxModal = true;
      }
    });

    // Если открытых модальных окон не осталось — убираем подложку и блокировку прокрутки.
    const openModal = document.querySelector('.modal.show, .modal.in');
    if (!openModal && (removedMaxModal || document.querySelector('.modal-backdrop'))) {
      document.querySelectorAll('.modal-backdrop').forEach((backdrop) => backdrop.remove());

      if (document.body.classList.contains('modal-open')) {
        document.body.classList.remove('modal-open');
      }
      if (document.body.style.overflow === 'hidden') {
        document.body.style.removeProperty('overflow');
      }
      if (document.body.style.paddingRight) {
        document.body.style.removeProperty('padding-right');
      }
    }
  }

  let scheduled = false;

  function scheduleCleanup() {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      cleanup();
    });
  }

  function start() {
    cleanup();
    const observer = new MutationObserver(scheduleCleanup);
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class']
    });
  }

  if (document.documentElement) {
    start();
  } else {
    document.addEventListener('readystatechange', start, { once: true });
  }

  document.addEventListener('DOMContentLoaded', cleanup, { once: true });
})();
