/*
 * MAIN-мир, document_start.
 *
 * Moodle вызывает баннер так (inline-скрипт на странице):
 *
 *   M.util.js_pending('local_bsubanner/banner');
 *   require(['local_bsubanner/banner'], function(amd) {
 *       amd.init("https://pegas.bsuedu.ru/auth/max/");
 *       M.util.js_complete('local_bsubanner/banner');
 *   });
 *
 * Модуль local_bsubanner/banner создаёт модальное окно через ModalFactory.
 * Мы перехватываем глобальные require/requirejs и подменяем этот модуль
 * заглушкой { init() {} }: скрипт баннера не загружается и не выполняется,
 * а колбэк страницы всё равно вызывается — поэтому счётчик M.util.js_pending
 * корректно закрывается и страница не остаётся в «загружающемся» состоянии.
 */
(() => {
  'use strict';

  const BLOCKED_MODULE = 'local_bsubanner/banner';
  const DUMMY_MODULE = Object.freeze({ init() {} });
  const wrappers = new WeakMap();

  function wrapRequire(original) {
    if (typeof original !== 'function') return original;
    if (wrappers.has(original)) return wrappers.get(original);

    const wrapper = new Proxy(original, {
      apply(target, thisArg, args) {
        try {
          const deps = args[0];

          // Синхронная форма: require('local_bsubanner/banner').
          if (deps === BLOCKED_MODULE) return DUMMY_MODULE;

          // Обычный вызов — пропускаем без изменений.
          if (!Array.isArray(deps) || deps.indexOf(BLOCKED_MODULE) === -1) {
            return Reflect.apply(target, thisArg, args);
          }

          const callback = args[1];
          const errback = args[2];
          const optional = args[3];
          const filtered = deps.filter((dep) => dep !== BLOCKED_MODULE);
          const forward = (finalCallback) =>
            Reflect.apply(target, thisArg, [filtered, finalCallback, errback, optional]);

          if (typeof callback !== 'function') {
            return forward(callback);
          }

          // Если запрошен только заблокированный модуль — сразу отдаём заглушку.
          if (filtered.length === 0) {
            setTimeout(() => {
              try {
                callback(DUMMY_MODULE);
              } catch (error) {
                setTimeout(() => {
                  throw error;
                }, 0);
              }
            }, 0);
            return undefined;
          }

          // Если в списке есть другие модули — грузим их, а заглушку
          // подставляем на место заблокированного в исходном порядке.
          const wrappedCallback = function (...loaded) {
            let next = 0;
            const ordered = deps.map((dep) => (dep === BLOCKED_MODULE ? DUMMY_MODULE : loaded[next++]));
            return callback.apply(this, ordered);
          };

          return forward(wrappedCallback);
        } catch (error) {
          return Reflect.apply(target, thisArg, args);
        }
      }
    });

    wrappers.set(original, wrapper);
    return wrapper;
  }

  function hookGlobal(name) {
    let wrapped;
    try {
      Object.defineProperty(window, name, {
        configurable: true,
        enumerable: true,
        get() {
          return wrapped;
        },
        set(value) {
          wrapped = wrapRequire(value);
        }
      });
    } catch (error) {
      // Если глобал переопределить не удалось, остаются DNR-правило и DOM-очистка.
    }
  }

  hookGlobal('require');
  hookGlobal('requirejs');
})();
