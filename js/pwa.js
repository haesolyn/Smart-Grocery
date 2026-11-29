/**
 * SMART GROCERY - Progressive Web App (PWA) Handler
 * Mengelola instalasi Add to Home Screen (A2HS) dan Service Worker
 */

const PWAHandler = {
  deferredPrompt: null,
  DISMISS_KEY: 'sg_pwa_banner_dismissed',

  isStandaloneMode() {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  },

  isIOSBrowser() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
  },

  hideInstallUI() {
    const banner = document.getElementById('pwa-install-banner');
    if (banner) banner.style.display = 'none';
  },

  showInstallUI() {
    if (this.isStandaloneMode()) {
      this.hideInstallUI();
      return;
    }

    const banner = document.getElementById('pwa-install-banner');
    const isDismissed = localStorage.getItem(this.DISMISS_KEY) === '1';

    if (banner && !isDismissed && this.deferredPrompt) {
      banner.style.display = 'flex';
    }
    if (window.App && typeof App.initLucideIcons === 'function') {
      App.initLucideIcons();
    }
  },

  async triggerInstall() {
    if (!this.deferredPrompt) {
      if (window.App && typeof App.showToast === 'function') {
        App.showToast('📱 Pasang di iPhone: Ketuk Bagikan lalu "Tambah ke Layar Utama"');
      }
      return;
    }

    this.deferredPrompt.prompt();
    const { outcome } = await this.deferredPrompt.userChoice;
    console.log(`[PWA] Keputusan pengguna: ${outcome}`);
    this.deferredPrompt = null;
    this.hideInstallUI();
  },

  swRegistration: null,
  lastUpdateCheckAt: 0,
  initialSwVersion: null,
  isReloading: false,

  async fetchSwVersion() {
    try {
      const res = await fetch('./sw.js?t=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) return null;
      const text = await res.text();
      const match = text.match(/CACHE_NAME\s*=\s*['"]([^'"]+)['"]/);
      return match ? match[1] : null;
    } catch (e) {
      return null;
    }
  },

  triggerAutoReload() {
    if (this.isReloading) return;
    this.isReloading = true;
    window.location.reload();
  },

  async checkForUpdates(force = false) {
    if (!navigator.onLine || this.isReloading) return;
    const now = Date.now();
    if (!force && now - this.lastUpdateCheckAt < 10000) return;
    this.lastUpdateCheckAt = now;

    try {
      if (this.swRegistration) {
        await this.swRegistration.update();
        if (this.swRegistration.waiting) {
          this.swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      }

      // Fallback untuk browser tanpa controller SW aktif
      if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller) {
        const latestVersion = await this.fetchSwVersion();
        if (latestVersion && this.initialSwVersion && latestVersion !== this.initialSwVersion) {
          console.log('[PWA] Versi baru terdeteksi (' + latestVersion + '), memuat ulang otomatis...');
          this.triggerAutoReload();
        }
      }
    } catch (err) {
      console.warn('[PWA] Update check notice:', err);
    }
  },

  init() {
    // 1. Daftarkan Service Worker dengan auto-update instan tanpa tunggu user refresh manual
    if ('serviceWorker' in navigator) {
      let hadController = Boolean(navigator.serviceWorker.controller);

      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (hadController) {
          this.triggerAutoReload();
        } else {
          hadController = true;
        }
      });

      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
          .then((reg) => {
            console.log('[PWA] Service Worker terdaftar dengan scope:', reg.scope);
            this.swRegistration = reg;

            if (reg.waiting && navigator.serviceWorker.controller) {
              reg.waiting.postMessage({ type: 'SKIP_WAITING' });
            }

            reg.addEventListener('updatefound', () => {
              const newWorker = reg.installing;
              if (!newWorker) return;
              newWorker.addEventListener('statechange', () => {
                if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                  newWorker.postMessage({ type: 'SKIP_WAITING' });
                }
              });
            });

            this.checkForUpdates(true);
          })
          .catch((err) => {
            console.warn('[PWA] Service Worker gagal didaftarkan:', err);
          });
      });
    }

    // Simpan versi awal sw.js untuk fallback auto-reload jika SW belum mengontrol halaman
    this.fetchSwVersion().then((ver) => {
      if (ver) this.initialSwVersion = ver;
    });

    // Cek pembaruan otomatis saat tab dibuka kembali, fokus, online, atau berkala tiap 30 detik
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        this.checkForUpdates();
      }
    });
    window.addEventListener('focus', () => this.checkForUpdates());
    window.addEventListener('online', () => this.checkForUpdates(true));
    setInterval(() => {
      if (document.visibilityState === 'visible') {
        this.checkForUpdates();
      }
    }, 30000);

    // 2. Tangkap event beforeinstallprompt untuk custom install banner & tombol di Anggaran
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.deferredPrompt = e;
      this.showInstallUI();
    });

    // 3. Tangani klik tombol install
    const installBtn = document.getElementById('btn-pwa-install');
    if (installBtn) {
      installBtn.addEventListener('click', () => this.triggerInstall());
    }

    // 4. Tangani klik tombol tutup banner
    const dismissBtn = document.getElementById('btn-pwa-dismiss');
    if (dismissBtn) {
      dismissBtn.addEventListener('click', () => {
        localStorage.setItem(this.DISMISS_KEY, '1');
        const banner = document.getElementById('pwa-install-banner');
        if (banner) banner.style.display = 'none';
      });
    }

    // 5. Deteksi apakah sudah terpasang (standalone mode) atau iOS Safari
    window.addEventListener('appinstalled', () => {
      console.log('[PWA] Aplikasi Smart Grocery berhasil dipasang ke Home Screen!');
      this.deferredPrompt = null;
      this.hideInstallUI();
    });

    if (this.isStandaloneMode()) {
      this.hideInstallUI();
    } else if (this.isIOSBrowser()) {
      this.showInstallUI();
    }
  }
};

window.PWAHandler = PWAHandler;
