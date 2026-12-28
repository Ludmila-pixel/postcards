/* Форма входа хаба: сокрытие ссылок от случайных глаз, а не авторизация. */
(function () {
  'use strict';

  var STORAGE_KEY = 'postcards:hub:unlockedUntil';
  var PROBE_KEY = 'postcards:hub:probe';
  var UNLOCK_DURATION = 60 * 60 * 1000;

  /* При добавлении нового файла в img/form/ обновить массив вручную. */
  var LANGUAGES = [
    { file: 'clojure.png', prefix: 'clojure' },
    { file: 'golang.png', prefix: 'golang' },
    { file: 'java.jpg', prefix: 'java' },
    { file: 'javascript.png', prefix: 'javascript' },
    { file: 'kotlin.jpg', prefix: 'kotlin' },
    { file: 'python.png', prefix: 'python' },
    { file: 'rlanguage.png', prefix: 'rlanguage' },
    { file: 'rust.png', prefix: 'rust' }
  ];

  var memoryUnlockedUntil = 0;

  function pickStore(kind) {
    try {
      var store = kind === 'local' ? window.localStorage : window.sessionStorage;
      if (!store) return null;
      store.setItem(PROBE_KEY, '1');
      store.removeItem(PROBE_KEY);
      return store;
    } catch (err) {
      return null;
    }
  }

  var store = pickStore('local') || pickStore('session');

  function readUnlockedUntil() {
    if (!store) return memoryUnlockedUntil;
    try {
      var value = Number(store.getItem(STORAGE_KEY));
      return isFinite(value) ? value : 0;
    } catch (err) {
      return 0;
    }
  }

  function writeUnlockedUntil(value) {
    memoryUnlockedUntil = value;
    if (!store) return;
    try {
      store.setItem(STORAGE_KEY, String(value));
    } catch (err) {
      /* хранилище внезапно отказало: останется значение в памяти */
    }
  }

  function randomIndex(length) {
    try {
      if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
        var buffer = new Uint32Array(1);
        window.crypto.getRandomValues(buffer);
        return buffer[0] % length;
      }
    } catch (err) {
      /* ниже резервный вариант */
    }
    return Math.floor(Math.random() * length);
  }

  function pad2(number) {
    return (number < 10 ? '0' : '') + number;
  }

  function expectedPassword(prefix) {
    var now = new Date();
    var stamp =
      pad2(now.getDate()) +
      pad2(now.getMonth() + 1) +
      String(now.getFullYear()) +
      pad2(now.getHours());
    return prefix + stamp;
  }

  function unlock() {
    document.documentElement.classList.remove('hub-locked');
  }

  function buildLogin(language) {
    var section = document.createElement('section');
    section.className = 'hub-login';
    section.setAttribute('aria-label', 'Вход');

    var card = document.createElement('div');
    card.className = 'hub-login__card';

    var form = document.createElement('form');
    form.className = 'hub-login__form';
    form.noValidate = true;

    var head = document.createElement('div');
    head.className = 'hub-login__head';

    var label = document.createElement('label');
    label.className = 'hub-login__title';
    label.htmlFor = 'hub-password';
    label.textContent = 'Вход';

    var icon = document.createElement('span');
    icon.className = 'hub-login__icon';

    var image = document.createElement('img');
    image.src = 'img/form/' + language.file;
    image.alt = '';
    image.decoding = 'async';
    image.addEventListener('error', function () {
      icon.textContent = '';
      var fallback = document.createElement('span');
      fallback.className = 'hub-login__icon-text';
      fallback.textContent = language.prefix;
      icon.appendChild(fallback);
    });
    icon.appendChild(image);

    head.appendChild(label);
    head.appendChild(icon);

    var row = document.createElement('div');
    row.className = 'hub-login__row';

    var input = document.createElement('input');
    input.type = 'password';
    input.id = 'hub-password';
    input.name = 'hub-password';
    input.autocomplete = 'off';
    input.setAttribute('autocapitalize', 'none');
    input.setAttribute('autocorrect', 'off');
    input.spellcheck = false;
    input.placeholder = 'Пароль';
    input.setAttribute('aria-describedby', 'hub-login-error');

    var submit = document.createElement('button');
    submit.type = 'submit';
    submit.textContent = 'Войти';

    var error = document.createElement('p');
    error.className = 'hub-login__error';
    error.id = 'hub-login-error';
    error.setAttribute('role', 'alert');
    error.setAttribute('aria-live', 'assertive');

    row.appendChild(input);
    row.appendChild(submit);
    form.appendChild(head);
    form.appendChild(row);
    form.appendChild(error);
    card.appendChild(form);
    section.appendChild(card);

    form.addEventListener('submit', function (event) {
      event.preventDefault();

      var entered = input.value.trim().toLowerCase();
      var expected = expectedPassword(language.prefix).toLowerCase();

      if (entered === expected) {
        error.textContent = '';
        writeUnlockedUntil(Date.now() + UNLOCK_DURATION);
        if (section.parentNode) section.parentNode.removeChild(section);
        unlock();
        return;
      }

      error.textContent = 'Неверный пароль';
      input.focus();
    });

    return section;
  }

  function init() {
    if (readUnlockedUntil() > Date.now()) {
      unlock();
      return;
    }

    var language = LANGUAGES[randomIndex(LANGUAGES.length)];
    var login = buildLogin(language);
    var main = document.querySelector('main');

    if (main && main.parentNode) {
      main.parentNode.insertBefore(login, main);
    } else {
      document.body.insertBefore(login, document.body.firstChild);
    }
  }

  init();
})();
