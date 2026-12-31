// The full link grants read access to one self-contained document. Only
// request the public, opaque file ID. Never transmit or persist the fragment.
(() => {
  'use strict';
  const id = document.body.dataset.document;
  const fragment = location.hash.slice(1);
  const message = document.getElementById('message');
  const retry = document.getElementById('retry');
  const incomplete = 'Open the complete link from Perkins Production, including everything after the # sign.';
  const fail = (text, canRetry = false) => {
    message.textContent = text;
    retry.hidden = !canRetry;
  };

  retry.addEventListener('click', () => location.reload());
  // Pasting a different link to this same path can be an in-page navigation.
  window.addEventListener('hashchange', () => {
    document.body.hidden = true;
    location.reload();
  });
  if (!/^[0-9a-f]{20}$/.test(id) || !/^[A-Za-z0-9_-]{43}$/.test(fragment)) {
    fail(incomplete);
    return;
  }
  if (!window.crypto?.subtle) {
    fail('Please open the link in an up-to-date browser such as Safari or Chrome.');
    return;
  }

  async function openPreview() {
    let bytes;
    try {
      const response = await fetch('/preview/' + id + '.bin', {
        cache: 'no-store', credentials: 'omit', redirect: 'error',
        referrerPolicy: 'no-referrer', mode: 'same-origin',
        signal: window.AbortSignal?.timeout?.(60000)
      });
      if (!response.ok) throw new Error('Unavailable');
      bytes = new Uint8Array(await response.arrayBuffer());
    } catch {
      fail('We couldn’t load this preview. Check your connection and try again.', true);
      return;
    }

    let html;
    try {
      const raw = atob(fragment.replace(/-/g, '+').replace(/_/g, '/') + '=');
      const key = await crypto.subtle.importKey(
        'raw', Uint8Array.from(raw, c => c.charCodeAt(0)), 'AES-GCM', false, ['decrypt']
      );
      // Each file is a 12-byte IV, ciphertext, then the 16-byte GCM tag.
      const clear = await crypto.subtle.decrypt({
        name: 'AES-GCM', iv: bytes.subarray(0, 12),
        additionalData: new TextEncoder().encode('perkins-preview-v1/' + id)
      }, key, bytes.subarray(12));
      html = new TextDecoder('utf-8', { fatal: true }).decode(clear);
    } catch {
      fail(incomplete);
      return;
    }

    // Mount only authenticated, locally authored documents. Preserve the
    // top-level viewport for mobile dialogs, scrolling and native sharing.
    const page = new DOMParser().parseFromString(html, 'text/html');
    const scripts = page.querySelectorAll('script');
    if (scripts.length !== 1 || scripts[0].hasAttribute('src') || !page.querySelector('main')) {
      throw new Error('Unexpected document');
    }
    const source = new Blob([scripts[0].textContent], { type: 'text/javascript' });
    scripts[0].remove();
    // The templates run offline. Clamp connections after the initial download.
    const policy = page.querySelector('meta[http-equiv="Content-Security-Policy"]');
    policy.content = "default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'; script-src blob:; connect-src 'none'; worker-src 'none'; base-uri 'none'; form-action 'none'";
    const icon = document.querySelector('link[rel="icon"]');
    page.head.append(icon.cloneNode());
    const script = document.createElement('script');
    const url = URL.createObjectURL(source);
    script.src = url;
    script.addEventListener('load', () => URL.revokeObjectURL(url), { once: true });
    script.addEventListener('error', () => {
      URL.revokeObjectURL(url);
      fail('Please reopen the preview in Safari or Chrome.', true);
      document.documentElement.replaceChildren(originalHead, originalBody);
    }, { once: true });
    const originalHead = document.head;
    const originalBody = document.body;
    document.documentElement.replaceChildren(page.head, page.body);
    document.body.append(script);
  }

  openPreview().catch(() => fail('This preview couldn’t open. Please try again.', true));
})();
