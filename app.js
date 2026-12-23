import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAnalytics,
  isSupported as isAnalyticsSupported,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-analytics.js";
import {
  initializeAppCheck,
  ReCaptchaV3Provider,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app-check.js";
import {
  getFirestore,
  collection,
  addDoc,
  doc,
  getDoc,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyBnx6LzpNYPZjZvTyt7DXbns068BVcfrQE",
  authDomain: "p-key-usyb7upcd6z1.firebaseapp.com",
  projectId: "p-key-usyb7upcd6z1",
  storageBucket: "p-key-usyb7upcd6z1.firebasestorage.app",
  messagingSenderId: "100542529488",
  appId: "1:100542529488:web:e88015d415ebe25e29c3d5",
  measurementId: "G-KBV630XBJY",
};

// Replace with your reCAPTCHA v3 site key from Firebase Console -> App Check
const RECAPTCHA_V3_SITE_KEY = "YOUR_RECAPTCHA_V3_SITE_KEY";

const app = initializeApp(firebaseConfig);

let analytics = null;
isAnalyticsSupported()
  .then((supported) => {
    if (supported) {
      analytics = getAnalytics(app);
    }
  })
  .catch(() => {
    // Analytics blocked or unavailable in this environment
  });

const isLocalhost =
  window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1";

if (isLocalhost) {
  self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
}

if (RECAPTCHA_V3_SITE_KEY && RECAPTCHA_V3_SITE_KEY !== "YOUR_RECAPTCHA_V3_SITE_KEY") {
  initializeAppCheck(app, {
    provider: new ReCaptchaV3Provider(RECAPTCHA_V3_SITE_KEY),
    isTokenAutoRefreshEnabled: true,
  });
}

const db = getFirestore(app);

// Built-in music-box songs. Audio files are discovered from /audio by the local server.
const LOCAL_SONGS = [
  {
    id: "jingle-bells",
    label: "Jingle Bells (Music Box)",
    file: null,
    tempo: 0.42,
    notes: [
      [659.25, 0.5], [659.25, 0.5], [659.25, 1.0],
      [659.25, 0.5], [659.25, 0.5], [659.25, 1.0],
      [659.25, 0.5], [783.99, 0.5], [523.25, 0.75], [587.33, 0.25], [659.25, 1.5],
      [698.46, 0.5], [698.46, 0.5], [698.46, 0.75], [698.46, 0.25],
      [698.46, 0.5], [659.25, 0.5], [659.25, 0.5], [659.25, 0.25], [659.25, 0.25],
      [783.99, 0.5], [783.99, 0.5], [698.46, 0.5], [587.33, 0.5], [523.25, 1.5],
    ],
  },
  {
    id: "we-wish-you",
    label: "We Wish You a Merry Christmas (Music Box)",
    file: null,
    tempo: 0.46,
    notes: [
      [392.0, 0.5],
      [523.25, 0.5], [523.25, 0.25], [587.33, 0.25], [523.25, 0.25], [493.88, 0.25],
      [440.0, 0.5], [440.0, 0.5], [440.0, 0.5],
      [587.33, 0.5], [587.33, 0.25], [659.25, 0.25], [587.33, 0.25], [523.25, 0.25],
      [493.88, 0.5], [392.0, 0.5], [392.0, 0.5],
      [659.25, 0.5], [659.25, 0.25], [698.46, 0.25], [659.25, 0.25], [587.33, 0.25],
      [523.25, 0.5], [440.0, 0.5], [392.0, 0.25], [392.0, 0.25],
      [440.0, 0.5], [587.33, 0.5], [493.88, 0.5], [523.25, 1.25],
    ],
  },
];

let availableSongs = [...LOCAL_SONGS];
let SONG_MAP = Object.fromEntries(availableSongs.map((song) => [song.id, song]));

const DEFAULT_CARD = {
  to: "To Someone Special",
  headline: "Merry Christmas",
  message: "Wishing you warm lights, peaceful nights, and a joyful new year ahead.",
  from: "With love, Adrian",
  theme: "midnight",
  font: "script",
  song: LOCAL_SONGS[0].id,
};

const els = {
  envelopeOverlay: document.getElementById("envelope-overlay"),
  openEnvelopeBtn: document.getElementById("open-envelope-btn"),
  envelopeTo: document.getElementById("envelope-to"),
  envelopeFrom: document.getElementById("envelope-from"),
  workspace: document.getElementById("workspace"),
  createOwnBtn: document.getElementById("create-own-btn"),
  toggleMusicBtn: document.getElementById("toggle-music-btn"),
  toggleEditorBtn: document.getElementById("toggle-editor-btn"),
  statusBanner: document.getElementById("status-banner"),
  cardTo: document.getElementById("card-to"),
  cardHeadline: document.getElementById("card-headline"),
  cardMessage: document.getElementById("card-message"),
  cardFrom: document.getElementById("card-from"),
  cardSongLabel: document.getElementById("card-song-label"),
  inputTo: document.getElementById("input-to"),
  inputHeadline: document.getElementById("input-headline"),
  inputMessage: document.getElementById("input-message"),
  inputFrom: document.getElementById("input-from"),
  selectTheme: document.getElementById("select-theme"),
  selectFont: document.getElementById("select-font"),
  selectSong: document.getElementById("select-song"),
  saveShareBtn: document.getElementById("save-share-btn"),
  shareBox: document.getElementById("share-box"),
  shareLinkInput: document.getElementById("share-link-input"),
  copyLinkBtn: document.getElementById("copy-link-btn"),
  qrContainer: document.getElementById("qr-container"),
  qrFallback: document.getElementById("qr-fallback"),
  downloadQrBtn: document.getElementById("download-qr-btn"),
};

let state = { ...DEFAULT_CARD };
let isSharedViewer = false;
let userMuted = false;
let latestQrCanvas = null;
let lastSaveAt = 0;
const SAVE_COOLDOWN_MS = 4000;

function populateSongSelect() {
  els.selectSong.innerHTML = "";
  for (const song of availableSongs) {
    const opt = document.createElement("option");
    opt.value = song.id;
    opt.textContent = song.label;
    els.selectSong.appendChild(opt);
  }
  els.selectSong.value = SONG_MAP[state.song] ? state.song : LOCAL_SONGS[0].id;
}

async function loadSongCatalog() {
  const response = await fetch("/api/songs", { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Song catalog request failed (${response.status}).`);
  }

  const audioFiles = await response.json();
  if (!Array.isArray(audioFiles)) {
    throw new Error("Song catalog response was not a list.");
  }

  const normalizedFiles = audioFiles
    .filter((song) => song && typeof song.id === "string" && typeof song.file === "string")
    .map((song) => ({
      id: song.id,
      label: typeof song.label === "string" && song.label.trim() ? song.label.trim() : song.id,
      file: song.file,
    }));

  const updatedSongs = [...LOCAL_SONGS, ...normalizedFiles];
  const unchanged =
    updatedSongs.length === availableSongs.length &&
    updatedSongs.every((song, index) => {
      const current = availableSongs[index];
      return current.id === song.id && current.label === song.label && current.file === song.file;
    });

  if (unchanged) return;

  availableSongs = updatedSongs;
  SONG_MAP = Object.fromEntries(availableSongs.map((song) => [song.id, song]));
  populateSongSelect();
  els.cardSongLabel.textContent = `Song: ${getSelectedSong().label}`;
}

function getSelectedSong() {
  return SONG_MAP[state.song] || LOCAL_SONGS[0];
}

function renderQrCode(url) {
  els.qrContainer.innerHTML = "";
  latestQrCanvas = null;

  if (typeof window.qrcode !== "function") {
    els.qrContainer.classList.add("hidden");
    els.qrFallback.classList.remove("hidden");
    els.downloadQrBtn.disabled = true;
    return;
  }

  const qr = window.qrcode(0, "M");
  qr.addData(url);
  qr.make();

  const moduleCount = qr.getModuleCount();
  const scale = 5;
  const quietZone = 3;
  const size = (moduleCount + quietZone * 2) * scale;

  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = "#0b182b";
  for (let row = 0; row < moduleCount; row += 1) {
    for (let col = 0; col < moduleCount; col += 1) {
      if (qr.isDark(row, col)) {
        ctx.fillRect(
          (col + quietZone) * scale,
          (row + quietZone) * scale,
          scale,
          scale
        );
      }
    }
  }

  els.qrContainer.appendChild(canvas);
  els.qrContainer.classList.remove("hidden");
  els.qrFallback.classList.add("hidden");
  els.downloadQrBtn.disabled = false;
  latestQrCanvas = canvas;
}

const audioPlayer = {
  playing: false,
  timerId: null,
  audioCtx: null,
  htmlAudio: null,
  gestureArmed: false,
  gestureHandler: null,

  updateButtonLabel() {
    if (userMuted) {
      els.toggleMusicBtn.textContent = "Unmute Song";
    } else if (this.playing) {
      els.toggleMusicBtn.textContent = "Mute Song";
    } else {
      els.toggleMusicBtn.textContent = "Play Song";
    }
  },

  stop() {
    this.playing = false;
    if (this.timerId) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
    if (this.htmlAudio) {
      this.htmlAudio.pause();
      this.htmlAudio.currentTime = 0;
      this.htmlAudio = null;
    }
    this.updateButtonLabel();
  },

  armGestureAutoplay() {
    if (this.gestureArmed || userMuted) return;
    this.gestureArmed = true;

    const unlock = async () => {
      this.disarmGestureAutoplay();
      if (userMuted || this.playing) return;
      try {
        await this.start(true);
        hideStatus();
      } catch {
        // Ignore if still blocked
      }
    };

    this.gestureHandler = unlock;
    window.addEventListener("pointerdown", unlock, { once: true, passive: true });
    window.addEventListener("keydown", unlock, { once: true });
    window.addEventListener("touchstart", unlock, { once: true, passive: true });
  },

  disarmGestureAutoplay() {
    if (!this.gestureArmed || !this.gestureHandler) return;
    window.removeEventListener("pointerdown", this.gestureHandler);
    window.removeEventListener("keydown", this.gestureHandler);
    window.removeEventListener("touchstart", this.gestureHandler);
    this.gestureArmed = false;
    this.gestureHandler = null;
  },

  async start(fromUserGesture = false) {
    if (userMuted && !fromUserGesture) return false;
    userMuted = false;
    this.stop();

    const song = getSelectedSong();

    if (song.file) {
      this.htmlAudio = new Audio(song.file);
      this.htmlAudio.loop = true;
      this.htmlAudio.preload = "auto";
      this.htmlAudio.addEventListener("error", () => {
        showStatus(`Missing local file (${song.file}). Add it to /audio or pick another song.`);
        this.stop();
      }, { once: true });

      try {
        await this.htmlAudio.play();
        this.playing = true;
        this.updateButtonLabel();
        return true;
      } catch (err) {
        this.stop();
        throw err;
      }
    }

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!this.audioCtx) {
      this.audioCtx = new AudioContextClass();
    }

    if (this.audioCtx.state === "suspended") {
      await this.audioCtx.resume();
    }

    if (this.audioCtx.state !== "running") {
      return false;
    }

    this.playing = true;
    this.updateButtonLabel();

    const melody = song.notes ? song : LOCAL_SONGS[0];
    let index = 0;

    const playNext = () => {
      if (!this.playing || userMuted) return;
      const [freq, beats] = melody.notes[index % melody.notes.length];
      const durationSec = beats * melody.tempo;

      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = "triangle";
      osc.frequency.value = freq;

      const now = this.audioCtx.currentTime;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.11, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + durationSec * 1.15);

      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start(now);
      osc.stop(now + durationSec * 1.2);

      index += 1;
      this.timerId = setTimeout(playNext, durationSec * 1000);
    };

    playNext();
    return true;
  },

  async tryAutoplay() {
    if (userMuted) return;
    try {
      const started = await this.start(false);
      if (started) {
        hideStatus();
        return;
      }
    } catch {
      // Blocked by browser autoplay policy
    }

    this.armGestureAutoplay();
    showStatus("Click or tap anywhere on the card to start the holiday music automatically.");
  },
};

function showEnvelopeCover(data) {
  const cleanTo = (data.to || "Someone Special").replace(/^to\s+/i, "");
  els.envelopeTo.textContent = cleanTo;
  els.envelopeFrom.textContent = data.from || "A Holiday Greeting";
  els.envelopeOverlay.classList.remove("opening", "hidden");
}

function hideEnvelopeCover() {
  els.envelopeOverlay.classList.add("opening");
  setTimeout(() => {
    els.envelopeOverlay.classList.add("hidden");
  }, 360);
}

function showStatus(text) {
  els.statusBanner.textContent = text;
  els.statusBanner.classList.remove("hidden");
}

function hideStatus() {
  els.statusBanner.classList.add("hidden");
}

function applyCardToUI(data, { syncInputs = true, restartIfChanged = true } = {}) {
  const prevSong = state.song;

  state = { ...DEFAULT_CARD, ...data };
  if (!SONG_MAP[state.song]) {
    state.song = LOCAL_SONGS[0].id;
  }

  document.body.dataset.theme = state.theme;
  document.body.dataset.font = state.font;

  els.cardTo.textContent = state.to || "To Someone Special";
  els.cardHeadline.textContent = state.headline || "Merry Christmas";
  els.cardMessage.textContent = state.message || "";
  els.cardFrom.textContent = state.from || "";
  els.cardSongLabel.textContent = `Song: ${getSelectedSong().label}`;

  if (syncInputs) {
    els.inputTo.value = state.to;
    els.inputHeadline.value = state.headline;
    els.inputMessage.value = state.message;
    els.inputFrom.value = state.from;
    els.selectTheme.value = state.theme;
    els.selectFont.value = state.font;
    els.selectSong.value = state.song;
  }

  if (restartIfChanged && audioPlayer.playing && prevSong !== state.song) {
    audioPlayer.start(true).catch(() => {});
  }
}

function setViewerMode(enabled) {
  isSharedViewer = enabled;
  els.workspace.classList.toggle("viewer-mode", enabled);
  els.createOwnBtn.classList.toggle("hidden", !enabled);
  els.toggleEditorBtn.textContent = enabled ? "Open Editor" : "Preview Mode";
}

function bindEditorInputs() {
  const syncLive = () => {
    applyCardToUI(
      {
        to: els.inputTo.value,
        headline: els.inputHeadline.value,
        message: els.inputMessage.value,
        from: els.inputFrom.value,
        theme: els.selectTheme.value,
        font: els.selectFont.value,
        song: els.selectSong.value,
      },
      { syncInputs: false, restartIfChanged: true }
    );
  };

  [
    els.inputTo,
    els.inputHeadline,
    els.inputMessage,
    els.inputFrom,
    els.selectTheme,
    els.selectFont,
    els.selectSong,
  ].forEach((input) => input.addEventListener("input", syncLive));
}

async function saveAndCreateLink() {
  const now = Date.now();
  if (now - lastSaveAt < SAVE_COOLDOWN_MS) {
    const waitSec = Math.ceil((SAVE_COOLDOWN_MS - (now - lastSaveAt)) / 1000);
    showStatus(`Please wait ${waitSec}s before saving another card.`);
    return;
  }

  const payload = {
    to: (state.to || DEFAULT_CARD.to).trim().slice(0, 60),
    headline: (state.headline || DEFAULT_CARD.headline).trim().slice(0, 80),
    message: (state.message || DEFAULT_CARD.message).trim().slice(0, 400),
    from: (state.from || DEFAULT_CARD.from).trim().slice(0, 60),
    theme: state.theme,
    font: state.font,
    song: SONG_MAP[state.song] ? state.song : LOCAL_SONGS[0].id,
  };

  state = { ...DEFAULT_CARD, ...payload };

  els.saveShareBtn.disabled = true;
  els.saveShareBtn.textContent = "Saving...";

  try {
    const docRef = await addDoc(collection(db, "cards"), {
      ...payload,
      createdAt: serverTimestamp(),
    });
    lastSaveAt = Date.now();

    const shareUrl = `${window.location.origin}${window.location.pathname}?card=${docRef.id}`;
    els.shareLinkInput.value = shareUrl;
    els.shareBox.classList.remove("hidden");
    renderQrCode(shareUrl);

    await navigator.clipboard?.writeText(shareUrl).catch(() => {});
    showStatus("Card saved to Firebase! Link & QR code ready to share.");
  } catch (err) {
    console.error(err);
    showStatus("Could not save card. Check Firebase config, App Check, and Firestore rules.");
  } finally {
    els.saveShareBtn.disabled = false;
    els.saveShareBtn.textContent = "Save & Copy Share Link";
  }
}

async function loadCardFromQuery() {
  const params = new URLSearchParams(window.location.search);
  const cardId = params.get("card");

  if (!cardId) {
    els.envelopeOverlay.classList.add("hidden");
    setViewerMode(false);
    applyCardToUI(DEFAULT_CARD, { syncInputs: true, restartIfChanged: false });
    await audioPlayer.tryAutoplay();
    return;
  }

  setViewerMode(true);
  showStatus("Loading your holiday card...");

  try {
    const snap = await getDoc(doc(db, "cards", cardId));
    if (!snap.exists()) {
      els.envelopeOverlay.classList.add("hidden");
      showStatus("Card not found. You can create your own below.");
      setViewerMode(false);
      await audioPlayer.tryAutoplay();
      return;
    }

    const cardData = snap.data();
    applyCardToUI(cardData, { syncInputs: true, restartIfChanged: false });
    hideStatus();
    showEnvelopeCover(cardData);
  } catch (err) {
    console.error(err);
    els.envelopeOverlay.classList.add("hidden");
    showStatus("Failed to load shared card from Firebase.");
  }
}

function initSnow() {
  const canvas = document.getElementById("snow-canvas");
  const ctx = canvas.getContext("2d");
  let width = (canvas.width = window.innerWidth);
  let height = (canvas.height = window.innerHeight);

  const flakes = Array.from({ length: 75 }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    r: 1.2 + Math.random() * 2.8,
    speedY: 0.35 + Math.random() * 0.75,
    drift: (Math.random() - 0.5) * 0.4,
    alpha: 0.35 + Math.random() * 0.6,
  }));

  window.addEventListener("resize", () => {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
  });

  function draw() {
    ctx.clearRect(0, 0, width, height);
    for (const f of flakes) {
      f.y += f.speedY;
      f.x += f.drift + Math.sin(f.y * 0.01) * 0.25;

      if (f.y > height) {
        f.y = -8;
        f.x = Math.random() * width;
      }
      if (f.x > width) f.x = 0;
      if (f.x < 0) f.x = width;

      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${f.alpha})`;
      ctx.fill();
    }
    requestAnimationFrame(draw);
  }

  draw();
}

els.openEnvelopeBtn.addEventListener("click", async () => {
  hideEnvelopeCover();
  audioPlayer.disarmGestureAutoplay();
  userMuted = false;

  try {
    await audioPlayer.start(true);
    hideStatus();
  } catch {
    showStatus("Tap 'Play Song' in the top bar if your browser blocks audio playback.");
  }
});

els.toggleMusicBtn.addEventListener("click", async (e) => {
  e.stopPropagation();
  audioPlayer.disarmGestureAutoplay();

  if (audioPlayer.playing) {
    userMuted = true;
    audioPlayer.stop();
  } else {
    userMuted = false;
    try {
      await audioPlayer.start(true);
      hideStatus();
    } catch {
      showStatus("Unable to play that local song file.");
    }
  }
});

els.toggleEditorBtn.addEventListener("click", () => {
  setViewerMode(!isSharedViewer);
});

els.createOwnBtn.addEventListener("click", async () => {
  history.replaceState({}, "", window.location.pathname);
  setViewerMode(false);
  applyCardToUI(DEFAULT_CARD, { syncInputs: true, restartIfChanged: false });
  hideStatus();
  await audioPlayer.tryAutoplay();
});

els.saveShareBtn.addEventListener("click", saveAndCreateLink);

els.copyLinkBtn.addEventListener("click", async () => {
  await navigator.clipboard?.writeText(els.shareLinkInput.value).catch(() => {});
  els.copyLinkBtn.textContent = "Copied";
  setTimeout(() => {
    els.copyLinkBtn.textContent = "Copy";
  }, 1500);
});

els.downloadQrBtn.addEventListener("click", () => {
  if (!latestQrCanvas) return;
  const link = document.createElement("a");
  link.download = "xmas-card-qr.png";
  link.href = latestQrCanvas.toDataURL("image/png");
  link.click();
});

async function initialize() {
  initSnow();
  bindEditorInputs();
  populateSongSelect();

  let catalogError = null;
  try {
    await loadSongCatalog();
  } catch (err) {
    console.error(err);
    catalogError = err;
  }

  await loadCardFromQuery();
  if (catalogError) {
    showStatus("Could not load songs from /audio. Start the app with `npm start` and refresh.");
  }

  window.setInterval(() => {
    loadSongCatalog().catch((err) => {
      console.error("Could not refresh the song catalog:", err);
    });
  }, 5000);
}

initialize();