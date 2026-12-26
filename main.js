var loadingText = document.querySelector('#loading-text');
const originalFetch = window.fetch;
const PCK_TOTAL_BYTES = 540769488;
let loadedBytes = 0;

function setLoadingText(text) {
  if (loadingText) loadingText.textContent = text;
}

function hideLoadingText() {
  if (loadingText) loadingText.hidden = true;
}

async function fetchWithProgress(url) {
  const response = await originalFetch(url);
  if (!response.ok) throw new Error(`Failed to load ${url}: HTTP ${response.status}`);
  const reader = response.body.getReader();
  const chunks = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.length;
    loadedBytes += value.length;
    chunks.push(value);
    const mbDone = (loadedBytes / (1024 * 1024)).toFixed(1);
    const mbTotal = (PCK_TOTAL_BYTES / (1024 * 1024)).toFixed(1);
    setLoadingText(`LOADING… ${mbDone} MB / ${mbTotal} MB`);
  }
  const fullBuffer = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    fullBuffer.set(chunk, offset);
    offset += chunk.length;
  }
  return fullBuffer.buffer;
}

async function mergeFiles(fileParts) {
  // The merged pack is larger than 500 MB, which browsers refuse to store
  // as a single Cache API entry. Build it in memory and hand Godot a blob URL.
  const buffers = await Promise.all(fileParts.map((part) => fetchWithProgress(part)));
  return URL.createObjectURL(new Blob(buffers));
}

function getParts(file, start, end) {
  const parts = [];
  for (let i = start; i <= end; i++) parts.push(`${file}.part${i}`);
  return parts;
}

(async () => {
  try {
    const [pckUrl] = await Promise.all([mergeFiles(getParts('index.pck', 1, 28))]);
    setLoadingText('STARTING ENGINE…');
    window.fetch = async function (url, ...args) {
      if (typeof url === 'string' && url.endsWith('index.pck')) {
        return originalFetch(pckUrl, ...args);
      }
      return originalFetch(url, ...args);
    };
    window.__crueltyHideLoader = hideLoadingText;
    window.godotRunStart();
  } catch (err) {
    setLoadingText(`Could not start Cruelty Squad: ${err && err.message ? err.message : err}`);
    console.error(err);
  }
})();
