// Private video reader. Only the opaque path is requested from the server.
// The URL fragment never goes into a network request or persistent storage.
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const id = document.body.dataset.document;
  const fragment = location.hash.slice(1);
  const movie = $('movie');
  const buttons = Array.from(document.querySelectorAll('[data-chapter]'));
  const incomplete = 'Open the complete link from Perkins Production, including everything after the # sign.';
  const reload = () => location.reload();
  const gate = (message, retry = false) => {
    $('message').textContent = message;
    $('retry').hidden = !retry;
  };
  $('retry').onclick = reload;
  $('reload').onclick = reload;

  let localVideo;
  const release = () => {
    movie.pause();
    if (localVideo) URL.revokeObjectURL(localVideo);
  };
  window.addEventListener('hashchange', () => {
    document.body.hidden = true;
    release();
    reload();
  });
  window.addEventListener('pagehide', event => {
    movie.pause();
    if (!event.persisted) release();
  });

  if (!/^[0-9a-f]{20}$/.test(id) || !/^[A-Za-z0-9_-]{43}$/.test(fragment)) {
    gate(incomplete);
    return;
  }
  if (!window.crypto?.subtle) {
    gate('Please open this link in a current version of Safari or Chrome.');
    return;
  }

  async function readFile(kind, expectedSize, report) {
    const response = await fetch('/watch/' + id + '.' + kind + '.bin', {
      mode: 'same-origin', credentials: 'omit', cache: 'no-store',
      referrerPolicy: 'no-referrer', redirect: 'error',
      signal: window.AbortSignal?.timeout?.(120000)
    });
    if (!response.ok) throw new Error('File unavailable');
    if (!expectedSize || !response.body?.getReader) {
      const data = new Uint8Array(await response.arrayBuffer());
      if (expectedSize && data.length !== expectedSize) throw new Error('Incomplete file');
      return data;
    }
    // The authenticated manifest gives the exact size. Buffer just one
    // copy of the encrypted film while reporting progress on slower links.
    const buffer = new Uint8Array(expectedSize);
    const reader = response.body.getReader();
    let offset = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.length > expectedSize) {
        await reader.cancel();
        throw new Error('Unexpected size');
      }
      buffer.set(value, offset);
      offset += value.length;
      report(Math.floor(100 * offset / expectedSize));
    }
    if (offset !== expectedSize) throw new Error('Incomplete file');
    return buffer;
  }

  // Each asset has its own 12-byte IV and a 16-byte authentication tag.
  // Bind it to its purpose and the unique video link.
  function decrypt(key, kind, bytes) {
    return crypto.subtle.decrypt({
      name: 'AES-GCM', iv: bytes.subarray(0, 12),
      additionalData: new TextEncoder().encode('perkins-watch-v1/' + id + '/' + kind)
    }, key, bytes.subarray(12));
  }
  const timestamp = at => Math.floor(at / 60) + ':' + String(Math.floor(at % 60)).padStart(2, '0');

  async function showFilm(key, info) {
    const { name, first, last, idea, time, poster, demo, ask, bytes, site } = info;
    if (!Number.isSafeInteger(bytes) || bytes < 100000 || bytes > 32 * 1024 * 1024 ||
        !poster.startsWith('data:image/jpeg;base64,') || !(demo > 0 && ask > demo)) {
      gate(incomplete);
      return;
    }
    const stops = [0, demo, ask];
    const title = document.createElement('em');
    title.textContent = last;
    $('venue').replaceChildren(first + ' ', title);
    $('description').textContent = idea;
    $('length').textContent = time;
    $('poster').src = poster;
    document.title = name + ' · Website comparison · Perkins Production';
    movie.setAttribute('aria-label', name + ' mobile website comparison');
    movie.muted = true;
    $('play').setAttribute('aria-label', 'Play ' + name + ' comparison, ' + time);
    // A combined preview contains exactly one site link. Keep it inside
    // the authenticated metadata and only allow a first-party preview.
    if (typeof site === 'string' &&
        /^https:\/\/www\.perkinsproduction\.com\/preview\/[a-f0-9]{20}\/#[A-Za-z0-9_-]{43}$/.test(site)) {
      const action = $('trySite');
      action.href = site;
      action.setAttribute('aria-label', 'Try the new website for ' + name);
      action.hidden = false;
      action.addEventListener('click', () => movie.pause());
    }
    $('gate').hidden = true;
    $('feature').hidden = false;

    let pending = null;
    let failed = false;
    let percent = 0;
    const progress = $('progress');
    const progressText = () => {
      progress.textContent = 'Loading video' + (percent ? ' · ' + percent + '%' : '…');
      progress.hidden = false;
    };
    const timer = setTimeout(progressText, 550);
    const problem = message => {
      failed = true;
      clearTimeout(timer);
      progress.hidden = true;
      $('cover').hidden = false;
      $('play').hidden = true;
      $('errorText').textContent = message;
      $('issue').hidden = false;
      buttons.forEach(button => { button.disabled = true; });
    };
    const mark = () => {
      const current = movie.currentTime;
      const chapter = current >= ask ? 2 : current >= demo ? 1 : 0;
      buttons.forEach((button, i) => {
        if (i === chapter) button.setAttribute('aria-current', 'true');
        else button.removeAttribute('aria-current');
      });
    };
    function play(at) {
      if (failed) return;
      if (movie.readyState < 1) {
        pending = at;
        progressText();
        return;
      }
      pending = null;
      progress.hidden = true;
      $('cover').hidden = true;
      movie.controls = true;
      movie.currentTime = at;
      // On mobile a chapter can be tapped while the film is still loading.
      // Keep the native controls available if the browser needs another tap.
      movie.play().catch(error => {
        if (error.name === 'NotAllowedError' || error.name === 'AbortError') return;
        problem('This browser couldn’t play the video. Please try Safari or Chrome.');
      });
    }

    buttons.forEach((button, i) => {
      const label = button.querySelector('time');
      label.textContent = timestamp(stops[i]);
      label.dateTime = 'PT' + stops[i] + 'S';
      button.onclick = () => {
        const film = $('movie').getBoundingClientRect();
        if (film.top < -6 || film.bottom > innerHeight + 6) {
          $('movie').scrollIntoView({ block: 'center', behavior: 'instant' });
        }
        play(stops[i]);
      };
    });
    $('play').onclick = () => play(0);
    movie.addEventListener('loadedmetadata', () => {
      clearTimeout(timer);
      progress.hidden = true;
      if (pending !== null) play(pending);
    });
    movie.addEventListener('timeupdate', mark);
    movie.addEventListener('seeked', mark);
    movie.addEventListener('ended', () => {
      movie.controls = false;
      $('cover').hidden = false;
      $('play').setAttribute('aria-label', 'Replay ' + name + ' comparison');
      buttons.forEach(button => button.removeAttribute('aria-current'));
    });
    movie.addEventListener('error', () => problem('This browser couldn’t play the video. Please try Safari or Chrome.'));
    try {
      const sealed = await readFile('video', bytes + 28, p => {
        if (p === percent) return;
        percent = p;
        if (!progress.hidden) progressText();
      });
      const content = await decrypt(key, 'video', sealed);
      localVideo = URL.createObjectURL(new Blob([content], { type: 'video/mp4' }));
      movie.src = localVideo;
      movie.load();
    } catch {
      problem('The video didn’t finish loading. Check your connection and try again.');
    }
  }

  async function open() {
    let encrypted;
    try {
      encrypted = await readFile('info');
    } catch {
      gate('This video couldn’t load. Check your connection and try again.', true);
      return;
    }
    let key, manifest;
    try {
      const raw = atob(fragment.replace(/-/g, '+').replace(/_/g, '/') + '=');
      key = await crypto.subtle.importKey(
        'raw', Uint8Array.from(raw, c => c.charCodeAt(0)), 'AES-GCM', false, ['decrypt']
      );
      const clear = await decrypt(key, 'info', encrypted);
      manifest = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(clear));
    } catch {
      gate(incomplete);
      return;
    }
    await showFilm(key, manifest);
  }
  open().catch(() => gate('Please reopen the complete video link in your browser.', true));
})();
