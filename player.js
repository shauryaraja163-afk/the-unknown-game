'use strict';
(() => {
  const get = id => document.getElementById(id);
  const canvas = get('unity-canvas'), enter = get('enter'), cover = get('cover');
  const screen = get('screen'), loading = get('loading'), step = get('step');
  let state = 'initial', timer, percentage = 0, player;
  const urls = [];
  function disposeUrls() { while (urls.length) URL.revokeObjectURL(urls.pop()); }
  function progress(n, label) {
    if (state !== 'starting') return;
    percentage = Math.max(percentage, Math.min(100, Math.floor(n)));
    get('meter').value = percentage;
    get('number').textContent = percentage + '%';
    if (label) step.textContent = label;
  }
  function fail(problem) {
    if (state === 'failed') return;
    state = 'failed';
    clearTimeout(timer);
    disposeUrls();
    cover.hidden = false;
    document.body.classList.remove('playing');
    if (document.pointerLockElement) document.exitPointerLock();
    canvas.blur();
    loading.hidden = true;
    enter.hidden = false;
    enter.querySelector('span').textContent = 'Try again';
    get('message').textContent = String(problem.message || problem).slice(0, 245);
    enter.focus({preventScroll:true});
  }

  if (!document.fullscreenEnabled) screen.hidden = true;
  screen.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
      enter.focus({preventScroll:true});
    } catch { screen.hidden = true; }
  });
  document.addEventListener('fullscreenchange', () => {
    screen.title = document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen';
    screen.setAttribute('aria-label', screen.title);
  });

  // Script fragments also load when this folder is opened directly from disk.
  // They contain the exact compressed Unity bytes, split for static file hosts.
  function script(src) {
    return new Promise((resolve, reject) => {
      const tag = document.createElement('script');
      tag.src = src;
      tag.onload = () => { tag.remove(); resolve(); };
      tag.onerror = () => { tag.remove(); reject(new Error('A game file could not load. Check your connection or extract the entire folder before opening index.html.')); };
      document.head.appendChild(tag);
    });
  }

  async function assemble(pack) {
    const groups = new Map();
    let bytes = 0, next = 0;
    window.receiveUnknown = (name, i, encoded) => {
      if (state !== 'starting') return;
      const bin = atob(encoded);
      const chunk = new Uint8Array(bin.length);
      for (let k = 0; k < bin.length; k++) chunk[k] = bin.charCodeAt(k);
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name)[i] = chunk;
      bytes += chunk.length;
      progress(72 * bytes / pack.bytes, 'Loading game');
    };
    const read = async () => {
      while (next < pack.files.length && state === 'starting') await script(pack.files[next++]);
    };
    try {
      await Promise.all([read(), read(), read()]);
      if (bytes !== pack.bytes) throw new Error('The game download was incomplete. Please try again.');
    } finally {
      delete window.receiveUnknown;
    }
    progress(73, 'Opening files');
    const config = {};
    for (const [name, file] of Object.entries(pack.payload)) {
      const parts = groups.get(name);
      let blob = new Blob(parts, {type:'application/octet-stream'});
      groups.delete(name);
      if (blob.size !== file.bytes) throw new Error('A game file is incomplete. Please try again.');
      // Modern browsers can inflate gzip natively. Unity has its own fallback.
      if (window.DecompressionStream) {
        const raw = await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).blob();
        if (raw.size !== file.unpacked) throw new Error('Unexpected size for ' + name);
        blob = raw.slice(0, raw.size, file.type);
      }
      config[name] = URL.createObjectURL(blob);
      urls.push(config[name]);
    }
    return config;
  }

  async function start() {
    if (state === 'failed') return location.reload();
    if (state !== 'initial') return;
    state = 'starting';
    enter.hidden = true;
    loading.hidden = false;
    progress(0);
    try {
      if (!window.WebAssembly || !document.createElement('canvas').getContext('webgl2')) {
        throw new Error('This game needs WebGL 2 and WebAssembly. Open it in a desktop browser with hardware acceleration enabled.');
      }
      if (!window.unknownGame) throw new Error('Missing game files. Extract the whole folder together and open index.html.');
      const pack = window.unknownGame;
      const [assets] = await Promise.all([assemble(pack),script(pack.loader)]);
      if (state !== 'starting') return;
      progress(78, 'Preparing the city');
      const ready = new Promise(resolve => { window.unknownReady = resolve; });
      timer = window.setTimeout(() => fail('The city took too long to start. Close other heavy tabs and retry.'), 120000);
      player = await window.createUnityInstance(canvas, {
        ...assets, arguments:[], companyName:pack.company, productName:pack.product, productVersion:pack.version,
        streamingAssetsUrl:'StreamingAssets',
        devicePixelRatio:Math.max(0.75, Math.min(devicePixelRatio || 1, 1.5, 2560 / innerWidth, 1600 / innerHeight)),
        showBanner(message, type) {
          if (type === 'error') fail(message);
          else console.warn(message);
        }
      }, p => progress(78 + p * 20, p > .8 ? 'Starting the case files' : 'Preparing the city'));
      await ready;
      if (state !== 'starting') return;
      clearTimeout(timer);
      delete window.unknownReady;
      disposeUrls();
      progress(100,'Ready');
      state = 'playing';
      document.body.classList.add('playing');
      canvas.focus({preventScroll:true});
      window.setTimeout(() => { if (state === 'playing') cover.hidden = true; }, 650);
    } catch (err) { fail(err); }
  }
  enter.addEventListener('click', start);
  window.addEventListener('keydown', ev => {
    if (ev.key === 'Enter' && !ev.repeat && ev.target !== screen && state === 'initial') {
      ev.preventDefault();
      start();
    }
  });
  canvas.addEventListener('contextmenu', ev => ev.preventDefault());
  canvas.addEventListener('pointerdown', () => {
    if (state !== 'playing') return;
    canvas.focus({preventScroll:true});
    if (canvas.dataset.lock === 'yes' && !document.pointerLockElement && canvas.requestPointerLock) {
      try { canvas.requestPointerLock()?.catch(() => {}); } catch {}
    }
  });
})();
