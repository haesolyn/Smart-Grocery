/**
 * SMART GROCERY - Main Application Controller
 * Menghubungkan seluruh modul UI, Navigasi Tab, Ergonomi Mobile, dan Kebutuhan SRS F-01 s/d F-06
 */

const App = {
  activeTab: 'view-belanja',
  selectedCategory: 'staples',
  selectedUnit: 'pcs',
  currentThemeColor: 'emerald',
  currentThemeMode: 'dark',
  DEFAULT_STORES: [
    'Lotte Mart Grocery - Puri Indah',
    'Superindo Kaliurang',
    'Hypermart Puri Indah',
    'Indomaret Point',
    'Alfamidi Super'
  ],

  THEME_CONFIG: {
    emerald: { name: 'Emerald Fresh', color: '#10b981' },
    'pastel-mint': { name: 'Pastel Mint', color: '#34d399' },
    'pastel-lilac': { name: 'Pastel Lilac', color: '#c084fc' },
    'pastel-peach': { name: 'Pastel Peach', color: '#fb923c' },
    'pastel-sky': { name: 'Pastel Sky', color: '#38bdf8' },
    'pastel-sakura': { name: 'Pastel Sakura', color: '#f472b6' },
    'pastel-matcha': { name: 'Pastel Matcha', color: '#a3e635' },
    'pastel-butter': { name: 'Pastel Butter', color: '#facc15' },
    cyan: { name: 'Ocean Cyan', color: '#06b6d4' },
    violet: { name: 'Amethyst Violet', color: '#8b5cf6' },
    amber: { name: 'Sunset Amber', color: '#f59e0b' },
    rose: { name: 'Rose Berry', color: '#f43f5e' }
  },

  init() {
    console.log('[App] Initializing Smart Grocery PWA...');

    // Pastikan semua perangkat memulai dari kondisi bersih (troli & riwayat kosong, dompet default Rp 350.000 Kasus Rian)
    const CLEAN_SLATE_KEY = 'sg_clean_slate_v3';
    if (!localStorage.getItem(CLEAN_SLATE_KEY)) {
      localStorage.removeItem('sg_cart_items');
      localStorage.removeItem('sg_shopping_history');
      localStorage.setItem('sg_budget_cap', '350000');
      localStorage.setItem(CLEAN_SLATE_KEY, 'true');
    }

    SoundEngine.init();
    PWAHandler.init();

    if (window.AuthUI && typeof AuthUI.init === 'function') {
      AuthUI.init();
    }

    if (window.FirebaseSync && typeof FirebaseSync.init === 'function') {
      FirebaseSync.init();
    }

    this.initTheme();
    this.initClock();
    this.initLucideIcons();
    this.setupCategoryPills();
    this.setupUnitPills();
    this.setupDiscountChips();
    this.setupEventListeners();
    this.setupInputCalculators();
    this.initSessionStoreAndDate();

    // Sinkronkan tampilan awal antara Boot Splash / Auth Screen / Main App
    this.checkLandingGate();

    // Render initial views
    this.renderCart();
    this.renderSafetyCap();
    this.renderHistory();
    this.renderCatalog();
    this.updateStats();

    // Setup sound toggle button state
    this.updateSoundButtonUI();

    // Realtime cross-tab sync untuk beberapa tab/jendela di perangkat yang sama
    this.initCrossTabSync();
  },

  // Helper untuk format Rupiah
  formatRupiah(number) {
    const num = Math.round(parseFloat(number) || 0);
    return 'Rp ' + num.toLocaleString('id-ID');
  },

  // Inisialisasi ikon Lucide secara aman dengan fallback SVG offline
  initLucideIcons() {
    if (typeof lucide !== 'undefined' && lucide.createIcons) {
      try {
        lucide.createIcons();
        return;
      } catch (e) {
        console.warn('Lucide icon render warning:', e);
      }
    }

    // Fallback SVG icons jika Lucide CDN belum termuat atau sedang offline
    const svgMap = {
      'shopping-cart': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/></svg>',
      'shopping-bag': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>',
      'shield-check': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/></svg>',
      'receipt': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6"/><path d="M16 12h-6"/><path d="M14 16h-4"/></svg>',
      'wallet': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/></svg>',
      'volume-2': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
      'volume-x': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" x2="16" y1="9" y2="15"/><line x1="16" x2="22" y1="9" y2="15"/></svg>',
      'chevron-right': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>',
      'chevron-down': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
      'check-circle-2': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>',
      'check-circle': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/></svg>',
      'check-check': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 7 17l-5-5"/><path d="m22 10-7.5 7.5L13 16"/></svg>',
      'check': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
      'plus': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>',
      'plus-circle': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 12h8"/><path d="M12 8v8"/></svg>',
      'trash-2': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/></svg>',
      'tag': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l6.58-6.58c.94-.94.94-2.48 0-3.42L12 2Z"/><circle cx="7" cy="7" r=".5" fill="currentColor"/></svg>',
      'x': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>',
      'alert-circle': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/></svg>',
      'alert-triangle': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" x2="12" y1="9" y2="13"/><line x1="12" x2="12.01" y1="17" y2="17"/></svg>',
      'alert-octagon': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86 7.86 2"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/></svg>',
      'trending-up': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>',
      'copy': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>',
      'list': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="8" x2="21" y1="6" y2="6"/><line x1="8" x2="21" y1="12" y2="12"/><line x1="8" x2="21" y1="18" y2="18"/><line x1="3" x2="3.01" y1="6" y2="6"/><line x1="3" x2="3.01" y1="12" y2="12"/><line x1="3" x2="3.01" y1="18" y2="18"/></svg>',
      'signal': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 20h.01"/><path d="M7 20v-4"/><path d="M12 20v-8"/><path d="M17 20V4"/></svg>',
      'wifi': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h.01"/><path d="M2 8.82a15 15 0 0 1 20 0"/><path d="M5 12.86a10 10 0 0 1 14 0"/><path d="M8.5 16.43a5 5 0 0 1 7 0"/></svg>',
      'battery': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="16" height="10" x="2" y="7" rx="2" ry="2"/><line x1="22" x2="22" y1="11" y2="13"/></svg>',
      'download': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>',
      'upload': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/></svg>',
      'palette': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>',
      'moon': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>',
      'sun': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>',
      'sliders': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" x2="4" y1="21" y2="14"/><line x1="4" x2="4" y1="10" y2="3"/><line x1="12" x2="12" y1="21" y2="12"/><line x1="12" x2="12" y1="8" y2="3"/><line x1="20" x2="20" y1="21" y2="16"/><line x1="20" x2="20" y1="12" y2="3"/><line x1="1" x2="7" y1="14" y2="14"/><line x1="9" x2="15" y1="8" y2="8"/><line x1="17" x2="23" y1="16" y2="16"/></svg>',
      'cloud': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>',
      'cloud-off': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m2 2 20 20"/><path d="M5.782 5.782A7 7 0 0 0 9 19h8.5a4.5 4.5 0 0 0 2.69-8.118"/><path d="M22.61 16.9A5 5 0 0 0 18 10h-1.26a8 8 0 0 0-7.05-6M5 5a8 8 0 0 0-4 7h1.08"/></svg>',
      'refresh-cw': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/></svg>',
      'database': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.66 4.03 3 9 3s9-1.34 9-3V5"/><path d="M3 12c0 1.66 4.03 3 9 3s9-1.34 9-3"/></svg>',
      'user': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
      'log-out': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/></svg>'
    };

    document.querySelectorAll('[data-lucide]').forEach(el => {
      const name = el.getAttribute('data-lucide');
      if (svgMap[name]) {
        el.innerHTML = svgMap[name];
      }
    });
  },

  // Jam status bar digital ala iOS/Android
  initClock() {
    const clock = document.getElementById('clock-display');
    const updateTime = () => {
      const now = new Date();
      const hours = String(now.getHours()).padStart(2, '0');
      const minutes = String(now.getMinutes()).padStart(2, '0');
      if (clock) clock.textContent = `${hours}:${minutes}`;
    };
    updateTime();
    setInterval(updateTime, 30000);
  },

  // Render Kategori Pills Selector pada Form Tambah Barang
  setupCategoryPills() {
    const container = document.getElementById('category-pills-container');
    if (!container) return;

    container.innerHTML = '';
    Object.keys(GroceryEngine.CATEGORIES).forEach((key) => {
      const cat = GroceryEngine.CATEGORIES[key];
      const pill = document.createElement('div');
      pill.className = `cat-pill ${key === this.selectedCategory ? 'active' : ''}`;
      pill.dataset.category = key;
      pill.innerHTML = `
        <span class="cat-pill-icon">${cat.icon}</span>
        <span class="cat-pill-label">${cat.name}</span>
      `;
      pill.addEventListener('click', () => {
        container.querySelectorAll('.cat-pill').forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        this.selectedCategory = key;
        SoundEngine.playTick();
      });
      container.appendChild(pill);
    });
  },

  // Setup Unit (Satuan) Selector Pills
  setupUnitPills() {
    const container = document.getElementById('unit-pills-container');
    if (!container) return;

    container.querySelectorAll('.unit-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        container.querySelectorAll('.unit-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.selectedUnit = btn.dataset.unit;
        SoundEngine.playTick();
        this.recalculateModalItem();
      });
    });
  },

  // Setup Preset Chips Diskon F-03
  setupDiscountChips() {
    const chips = document.querySelectorAll('.discount-chip');
    const discountInput = document.getElementById('input-item-discount');

    chips.forEach(chip => {
      chip.addEventListener('click', () => {
        chips.forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        const discVal = chip.dataset.disc;
        if (discountInput) {
          discountInput.value = discVal === '0' ? '' : discVal;
        }
        SoundEngine.playTick();
        this.recalculateModalItem();
      });
    });
  },

  // Sound Toggle UI
  updateSoundButtonUI() {
    const btn = document.getElementById('btn-toggle-sound');
    const icon = document.getElementById('sound-icon');
    if (!btn || !icon) return;

    if (SoundEngine.isMuted) {
      btn.classList.remove('active');
      icon.setAttribute('data-lucide', 'volume-x');
    } else {
      btn.classList.add('active');
      icon.setAttribute('data-lucide', 'volume-2');
    }
    this.initLucideIcons();
  },

  // Inisialisasi Tema & Tampilan Layar
  initTheme() {
    try {
      const savedColor = localStorage.getItem('sg_theme_color');
      const savedMode = localStorage.getItem('sg_theme_mode');
      if (savedColor && this.THEME_CONFIG[savedColor]) {
        this.currentThemeColor = savedColor;
      }
      if (savedMode === 'light' || savedMode === 'dark') {
        this.currentThemeMode = savedMode;
      }
    } catch (e) { }

    this.applyTheme(false);
  },

  // Terapkan Tema ke Dokumen dan Komponen
  applyTheme(showToast = true) {
    document.documentElement.setAttribute('data-theme-color', this.currentThemeColor);
    document.documentElement.setAttribute('data-theme-mode', this.currentThemeMode);
    if (document.body) {
      document.body.setAttribute('data-theme-color', this.currentThemeColor);
      document.body.setAttribute('data-theme-mode', this.currentThemeMode);
    }

    // Update meta theme-color di header secara presisi & reaktif
    const themeColor = this.THEME_CONFIG[this.currentThemeColor] ? this.THEME_CONFIG[this.currentThemeColor].color : '#10b981';
    try {
      let metaTheme = document.getElementById('theme-color-meta') || document.querySelector('meta[name="theme-color"]');
      if (!metaTheme) {
        metaTheme = document.createElement('meta');
        metaTheme.name = 'theme-color';
        metaTheme.id = 'theme-color-meta';
        document.head.appendChild(metaTheme);
      }
      metaTheme.setAttribute('content', themeColor);
      metaTheme.content = themeColor;

      // Update styling CSS variable root langsung agar sinkron seketika
      document.documentElement.style.setProperty('--accent-primary', themeColor);
    } catch (e) {
      console.warn('Failed to update meta theme-color:', e);
    }

    // Update label tema di card pengaturan
    const themeLabel = document.getElementById('current-theme-label');
    if (themeLabel) {
      const cfg = this.THEME_CONFIG[this.currentThemeColor];
      themeLabel.textContent = cfg ? cfg.name : 'Emerald Fresh';
    }

    // Update active state swatches di modal
    document.querySelectorAll('.theme-color-item').forEach(item => {
      if (item.dataset.theme === this.currentThemeColor) {
        item.classList.add('active');
      } else {
        item.classList.remove('active');
      }
    });

    // Update active state quick swatches di tab pengaturan
    document.querySelectorAll('.quick-swatch').forEach(swatch => {
      if (swatch.dataset.theme === this.currentThemeColor) {
        swatch.classList.add('active');
      } else {
        swatch.classList.remove('active');
      }
    });

    // Update active state tombol mode terang / gelap
    const btnDark = document.getElementById('btn-mode-dark');
    const btnLight = document.getElementById('btn-mode-light');
    if (btnDark && btnLight) {
      if (this.currentThemeMode === 'light') {
        btnLight.classList.add('active');
        btnDark.classList.remove('active');
      } else {
        btnDark.classList.add('active');
        btnLight.classList.remove('active');
      }
    }

    // Simpan ke localStorage
    try {
      localStorage.setItem('sg_theme_color', this.currentThemeColor);
      localStorage.setItem('sg_theme_mode', this.currentThemeMode);
    } catch (e) { }

    this.initLucideIcons();

    if (showToast) {
      const cfg = this.THEME_CONFIG[this.currentThemeColor];
      const modeText = this.currentThemeMode === 'light' ? 'Mode Terang' : 'Mode Gelap';
      this.showToast(`Tema ${cfg ? cfg.name : ''} (${modeText})`);
    }
  },

  setThemeColor(color, showToast = true) {
    if (!color) return;
    this.currentThemeColor = color;
    this.applyTheme(showToast);
    if (window.SoundEngine) SoundEngine.playTick();
    if (window.FirebaseSync && typeof FirebaseSync.syncPreferences === 'function') {
      FirebaseSync.syncPreferences();
    }
  },

  setThemeMode(mode, showToast = true) {
    if (mode === 'light' || mode === 'dark') {
      this.currentThemeMode = mode;
      this.applyTheme(showToast);
      SoundEngine.playTick();
      if (window.FirebaseSync && typeof FirebaseSync.syncPreferences === 'function') {
        FirebaseSync.syncPreferences();
      }
    }
  },

  openThemeModal() {
    const modal = document.getElementById('modal-theme');
    if (modal) {
      modal.classList.add('active');
      SoundEngine.playTick();
    }
  },

  closeThemeModal() {
    const modal = document.getElementById('modal-theme');
    if (modal) {
      modal.classList.remove('active');
    }
  },

  openCloudSyncModal() {
    const modal = document.getElementById('modal-cloud-sync');
    if (window.FirebaseSync && typeof FirebaseSync.updateSharedAccountUI === 'function') {
      FirebaseSync.updateSharedAccountUI();
    }
    if (modal) {
      modal.classList.add('active');
      this.initLucideIcons();
      SoundEngine.playTick();
    }
  },

  closeCloudSyncModal() {
    const modal = document.getElementById('modal-cloud-sync');
    if (modal) {
      modal.classList.remove('active');
    }
  },

  // Modal Panduan Aplikasi (SRS F-01 s/d F-06)
  openGuideModal() {
    const modal = document.getElementById('modal-guide');
    if (modal) {
      modal.classList.add('active');
      if (window.SoundEngine) SoundEngine.playTick();
      this.initLucideIcons();
    }
  },

  closeGuideModal() {
    const modal = document.getElementById('modal-guide');
    if (modal) {
      modal.classList.remove('active');
      if (window.SoundEngine) SoundEngine.playTick();
    }
  },

  async refreshApp() {
    const btn = document.getElementById('btn-header-refresh');
    if (btn) {
      btn.classList.add('is-spinning');
      btn.disabled = true;
    }
    if (window.SoundEngine) SoundEngine.playTick();

    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) await reg.update();
      }
    } catch (err) {
      console.warn('[App] Service worker update check skipped:', err);
    }

    setTimeout(() => {
      window.location.reload();
    }, 180);
  },

  switchGuideTab(tabId) {
    if (!tabId) return;
    document.querySelectorAll('.guide-pill-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.guideTab === tabId);
    });
    document.querySelectorAll('.guide-tab-panel').forEach(panel => {
      panel.classList.toggle('active', panel.id === tabId);
    });
    if (window.SoundEngine) SoundEngine.playTick();
    this.initLucideIcons();
  },

  // Delegasikan status tampilan Gate (Splash / Halaman Login Terpisah / Main App) ke AuthUI
  checkLandingGate() {
    if (window.AuthUI && typeof AuthUI.updateGateView === 'function') {
      AuthUI.updateGateView();
    }
  },

  // Tamu memilih mencoba belanja dulu tanpa login
  continueAsGuest() {
    if (window.AuthUI && typeof AuthUI.continueAsGuest === 'function') {
      AuthUI.continueAsGuest();
    }
  },

  // Event Listeners Utama
  setupEventListeners() {
    // 1. Bottom Navigation Tabs
    const tabButtons = document.querySelectorAll('.nav-tab-btn');
    tabButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        const targetViewId = btn.dataset.tab;
        this.switchTab(targetViewId);
        SoundEngine.playTick();
      });
    });

    // 2. Sound Toggle
    const soundToggle = document.getElementById('btn-toggle-sound');
    if (soundToggle) {
      soundToggle.addEventListener('click', () => {
        const isEnabled = SoundEngine.toggleMute();
        this.updateSoundButtonUI();
        this.showToast(isEnabled ? 'Bunyi diaktifkan' : 'Bunyi dibisukan');
      });
    }

    // 3. Floating Action Button (FAB) -> Buka modal tambah barang
    const fabBtn = document.getElementById('fab-add-grocery');
    if (fabBtn) {
      fabBtn.addEventListener('click', () => {
        this.openItemModal(null); // Mode tambah baru
        SoundEngine.playScanBeep();
      });
    }

    // 4. Modal Item Close Buttons
    const btnCloseItem = document.getElementById('btn-close-item-modal');
    const btnCancelItem = document.getElementById('btn-cancel-item-modal');
    if (btnCloseItem) btnCloseItem.addEventListener('click', () => this.closeItemModal());
    if (btnCancelItem) btnCancelItem.addEventListener('click', () => this.closeItemModal());

    // 5. Modal Item Form Submit
    const formItem = document.getElementById('form-grocery-item');
    if (formItem) {
      formItem.addEventListener('submit', (e) => {
        e.preventDefault();
        this.saveGroceryItem();
      });
    }

    // 6. Stepper pada Modal Qty
    const btnQtyMinus = document.getElementById('modal-qty-minus');
    const btnQtyPlus = document.getElementById('modal-qty-plus');
    const inputQty = document.getElementById('input-item-qty');

    if (btnQtyMinus && inputQty) {
      btnQtyMinus.addEventListener('click', () => {
        let val = parseFloat(inputQty.value) || 1;
        if (val > 1) {
          inputQty.value = Math.round(val - 1);
        } else if (val > 0.1) {
          inputQty.value = (Math.max(0.1, val - 0.5)).toFixed(1);
        }
        SoundEngine.playTick();
        this.recalculateModalItem();
      });
    }

    if (btnQtyPlus && inputQty) {
      btnQtyPlus.addEventListener('click', () => {
        let val = parseFloat(inputQty.value) || 1;
        inputQty.value = Math.min(GroceryEngine.MAX_QTY, Math.round(val + 1));
        SoundEngine.playTick();
        this.recalculateModalItem();
      });
    }

    // 7. Selesai Belanja / Checkout Button
    const btnFinish = document.getElementById('btn-finish-shopping');
    if (btnFinish) {
      btnFinish.addEventListener('click', () => {
        const totals = GroceryEngine.getCartTotals();
        if (totals.totalCount === 0) {
          this.showToast('Troli belanja masih kosong!', 'error');
          return;
        }
        this.openCheckoutModal();
        SoundEngine.playTick();
      });
    }

    // 8. Checkout Modal Confirm & Close
    const btnCloseCheckout = document.getElementById('btn-close-checkout-modal');
    const btnCancelCheckout = document.getElementById('btn-cancel-checkout');
    const btnConfirmCheckout = document.getElementById('btn-confirm-checkout');

    if (btnCloseCheckout) btnCloseCheckout.addEventListener('click', () => this.closeCheckoutModal());
    if (btnCancelCheckout) btnCancelCheckout.addEventListener('click', () => this.closeCheckoutModal());
    if (btnConfirmCheckout) {
      btnConfirmCheckout.addEventListener('click', () => {
        this.processCheckout();
      });
    }

    // 9. Quick Budget Edit dari Header Safety Cap
    const btnOpenBudget = document.getElementById('btn-open-budget-modal');
    if (btnOpenBudget) {
      btnOpenBudget.addEventListener('click', () => {
        this.switchTab('view-anggaran');
        const inputSetting = document.getElementById('input-budget-setting');
        if (inputSetting) {
          inputSetting.value = BudgetSafetyCap.getCap();
          inputSetting.focus();
        }
      });
    }

    // 10. Save Budget Limit di Tab Anggaran
    const btnSaveBudget = document.getElementById('btn-save-budget-setting');
    if (btnSaveBudget) {
      btnSaveBudget.addEventListener('click', () => {
        const inputSetting = document.getElementById('input-budget-setting');
        const rawVal = parseFloat(inputSetting.value);
        const val = BudgetSafetyCap.setCap(isNaN(rawVal) ? BudgetSafetyCap.DEFAULT_CAP : rawVal);
        inputSetting.value = val;
        this.renderSafetyCap();
        this.showToast(`Batas limit diatur ke <strong>${this.formatRupiah(val)}</strong>`);
        SoundEngine.playSuccessChime();
      });
    }

    // 11. Modal Detail Komparasi Tutup
    const btnClosePriceDetail = document.getElementById('btn-close-price-detail');
    const btnDismissPriceDetail = document.getElementById('btn-dismiss-price-detail');
    if (btnClosePriceDetail) btnClosePriceDetail.addEventListener('click', () => this.closePriceDetailModal());
    if (btnDismissPriceDetail) btnDismissPriceDetail.addEventListener('click', () => this.closePriceDetailModal());

    // 12. Pilihan Tema & Tampilan
    const btnOpenTheme = document.getElementById('btn-open-theme-modal');
    const btnCloseTheme = document.getElementById('btn-close-theme-modal');
    const btnSaveTheme = document.getElementById('btn-save-theme-modal');
    const btnOpenThemeSettings = document.getElementById('btn-open-theme-settings');

    if (btnOpenTheme) btnOpenTheme.addEventListener('click', () => this.openThemeModal());
    if (btnCloseTheme) btnCloseTheme.addEventListener('click', () => this.closeThemeModal());
    if (btnSaveTheme) btnSaveTheme.addEventListener('click', () => this.closeThemeModal());
    if (btnOpenThemeSettings) btnOpenThemeSettings.addEventListener('click', () => this.openThemeModal());

    // Mode Terang / Gelap buttons
    const btnModeDark = document.getElementById('btn-mode-dark');
    const btnModeLight = document.getElementById('btn-mode-light');
    if (btnModeDark) btnModeDark.addEventListener('click', () => this.setThemeMode('dark'));
    if (btnModeLight) btnModeLight.addEventListener('click', () => this.setThemeMode('light'));

    // Theme color items in modal (with event delegation)
    const themeGrid = document.querySelector('.theme-colors-grid');
    if (themeGrid) {
      themeGrid.addEventListener('click', (e) => {
        const item = e.target.closest('.theme-color-item');
        if (item && item.dataset.theme) {
          this.setThemeColor(item.dataset.theme);
        }
      });
    }

    // Quick swatches in settings card (with event delegation)
    document.querySelectorAll('.theme-quick-swatches').forEach(container => {
      container.addEventListener('click', (e) => {
        const swatch = e.target.closest('.quick-swatch');
        if (swatch && swatch.dataset.theme) {
          this.setThemeColor(swatch.dataset.theme);
        }
      });
    });

    // Close theme modal when clicking outside on overlay
    const modalThemeOverlay = document.getElementById('modal-theme');
    if (modalThemeOverlay) {
      modalThemeOverlay.addEventListener('click', (e) => {
        if (e.target === modalThemeOverlay) {
          this.closeThemeModal();
        }
      });
    }

    // 13. Pencarian Katalog Acuan
    const inputSearchCatalog = document.getElementById('catalog-search-input');
    if (inputSearchCatalog) {
      inputSearchCatalog.addEventListener('input', (e) => {
        this.renderCatalog(e.target.value);
      });
    }

    // 13. Backup Data Export & Import
    const btnExport = document.getElementById('btn-export-data');
    if (btnExport) {
      btnExport.addEventListener('click', () => {
        const json = ShoppingHistory.exportData();
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `SmartGrocery_Backup_${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        this.showToast('Data berhasil diexport!');
      });
    }

    const btnImport = document.getElementById('btn-import-data');
    const fileImport = document.getElementById('file-import-input');
    if (btnImport && fileImport) {
      btnImport.addEventListener('click', () => fileImport.click());
      fileImport.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (evt) => {
          const success = ShoppingHistory.importData(evt.target.result);
          if (success) {
            this.syncStoreSelectFromStorage();
            this.renderCart();
            this.renderSafetyCap();
            this.renderHistory();
            this.renderCatalog();
            this.showToast('Data berhasil diimpor!');
            SoundEngine.playSuccessChime();
          } else {
            this.showToast('Format data tidak valid!', 'error');
          }
        };
        reader.readAsText(file);
      });
    }

    // 14. Firebase Cloud Sync Modal
    const btnCloseCloud = document.getElementById('btn-close-cloud-sync');

    if (btnCloseCloud) btnCloseCloud.addEventListener('click', () => this.closeCloudSyncModal());

    // 14B. Sinkronisasi Lintas Akun Gmail (Persisten, Tanpa URL ?session=)
    const inputLinkGmail = document.getElementById('input-link-gmail');
    const btnLinkGmail = document.getElementById('btn-link-gmail');
    const inputJoinRoom = document.getElementById('input-join-room-code');
    const btnJoinRoom = document.getElementById('btn-join-room-code');
    const btnCopyRoomCode = document.getElementById('btn-copy-room-code');
    const btnUnlinkRoom = document.getElementById('btn-unlink-shared-room');

    const handleLinkGmail = async () => {
      if (!window.FirebaseSync || typeof FirebaseSync.linkGmailAccount !== 'function') return;
      const email = inputLinkGmail ? inputLinkGmail.value.trim() : '';
      try {
        if (btnLinkGmail) btnLinkGmail.disabled = true;
        const res = await FirebaseSync.linkGmailAccount(email);
        if (inputLinkGmail) inputLinkGmail.value = '';
        if (window.SoundEngine) SoundEngine.playSuccessChime();
        this.showToast(`🔗 Terhubung dengan <strong>${res.targetEmail}</strong> (${res.roomId})`);
        this.initLucideIcons();
      } catch (err) {
        this.showToast(err.message || 'Gagal menautkan akun Gmail', 'error');
      } finally {
        if (btnLinkGmail) btnLinkGmail.disabled = false;
      }
    };

    const handleJoinRoom = async () => {
      if (!window.FirebaseSync || typeof FirebaseSync.joinSharedRoom !== 'function') return;
      const code = inputJoinRoom ? inputJoinRoom.value.trim() : '';
      try {
        if (btnJoinRoom) btnJoinRoom.disabled = true;
        const res = await FirebaseSync.joinSharedRoom(code);
        if (inputJoinRoom) inputJoinRoom.value = '';
        if (window.SoundEngine) SoundEngine.playSuccessChime();
        this.showToast(`🔗 Bergabung ke grup sinkronisasi <strong>${res.roomId}</strong>`);
        this.initLucideIcons();
      } catch (err) {
        this.showToast(err.message || 'Gagal bergabung ke grup sinkronisasi', 'error');
      } finally {
        if (btnJoinRoom) btnJoinRoom.disabled = false;
      }
    };

    if (btnLinkGmail) btnLinkGmail.addEventListener('click', handleLinkGmail);
    if (inputLinkGmail) {
      inputLinkGmail.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleLinkGmail();
        }
      });
    }
    if (btnJoinRoom) btnJoinRoom.addEventListener('click', handleJoinRoom);
    if (inputJoinRoom) {
      inputJoinRoom.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleJoinRoom();
        }
      });
    }
    if (btnCopyRoomCode) {
      btnCopyRoomCode.addEventListener('click', async () => {
        const code = window.FirebaseSync && FirebaseSync.activeSharedRoomId;
        if (!code) return;
        try {
          await navigator.clipboard.writeText(code);
          this.showToast(`Kode grup <strong>${code}</strong> disalin!`);
        } catch (e) {
          this.showToast(`Kode grup: <strong>${code}</strong>`);
        }
      });
    }
    if (btnUnlinkRoom) {
      btnUnlinkRoom.addEventListener('click', async () => {
        if (!window.FirebaseSync || typeof FirebaseSync.unlinkSharedRoom !== 'function') return;
        await FirebaseSync.unlinkSharedRoom();
        if (window.SoundEngine) SoundEngine.playTick();
        this.showToast('Tautan diputus. Kembali ke akun pribadi.');
        this.initLucideIcons();
      });
    }

    // Tutup modal cloud sync saat ketuk overlay di luar
    const modalCloudOverlay = document.getElementById('modal-cloud-sync');
    if (modalCloudOverlay) {
      modalCloudOverlay.addEventListener('click', (e) => {
        if (e.target === modalCloudOverlay) {
          this.closeCloudSyncModal();
        }
      });
    }

    // 15. Header Account Button Handler (Login terkelola di AuthUI)
    const btnHeaderAuth = document.getElementById('btn-header-auth');
    if (btnHeaderAuth) {
      btnHeaderAuth.addEventListener('click', () => {
        this.openCloudSyncModal();
      });
    }

    // 16. Panduan Penggunaan Aplikasi Modal Listeners
    const btnOpenGuideModal = document.getElementById('btn-open-guide-modal');
    if (btnOpenGuideModal) {
      btnOpenGuideModal.addEventListener('click', () => {
        this.openGuideModal();
      });
    }

    const btnCloseGuide = document.getElementById('btn-close-guide');
    if (btnCloseGuide) {
      btnCloseGuide.addEventListener('click', () => {
        this.closeGuideModal();
      });
    }

    const btnGuideStart = document.getElementById('btn-guide-start');
    if (btnGuideStart) {
      btnGuideStart.addEventListener('click', () => {
        this.closeGuideModal();
      });
    }

    const modalGuideOverlay = document.getElementById('modal-guide');
    if (modalGuideOverlay) {
      modalGuideOverlay.addEventListener('click', (e) => {
        if (e.target === modalGuideOverlay) {
          this.closeGuideModal();
        }
      });
    }

    // Guide Tab Navigation Pills
    document.querySelectorAll('.guide-pill-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const tab = e.currentTarget.dataset.guideTab;
        if (tab) this.switchGuideTab(tab);
      });
    });
  },

  // Setup input listener untuk perhitungan realtime dan autocomplete
  setupInputCalculators() {
    const inputName = document.getElementById('input-item-name');
    const inputPrice = document.getElementById('input-item-price');
    const inputQty = document.getElementById('input-item-qty');
    const inputDiscount = document.getElementById('input-item-discount');
    const suggestionsBox = document.getElementById('item-name-suggestions');

    // Autocomplete nama produk
    if (inputName && suggestionsBox) {
      inputName.addEventListener('input', (e) => {
        const query = e.target.value;
        const matches = PriceComparator.getSuggestions(query);
        if (matches.length > 0) {
          suggestionsBox.innerHTML = '';
          matches.forEach(item => {
            const div = document.createElement('div');
            div.className = 'autocomplete-item';
            div.innerHTML = `
              <span>${item.name}</span>
              <span class="autocomplete-prev-price">Bln lalu: ${this.formatRupiah(item.prevPrice)}</span>
            `;
            div.addEventListener('click', () => {
              inputName.value = item.name;
              suggestionsBox.style.display = 'none';

              // Auto-fill category & unit & harga jika kosong
              if (item.category) this.selectCategory(item.category);
              if (item.unit) this.selectUnit(item.unit);
              if (!inputPrice.value || inputPrice.value === '0') {
                inputPrice.value = item.prevPrice;
              }

              this.recalculateModalItem();
              SoundEngine.playTick();
            });
            suggestionsBox.appendChild(div);
          });
          suggestionsBox.style.display = 'block';
        } else {
          suggestionsBox.style.display = 'none';
        }

        this.recalculateModalItem();
      });

      // Tutup suggestions jika klik di luar atau tekan Escape
      document.addEventListener('click', (e) => {
        if (!inputName.contains(e.target) && !suggestionsBox.contains(e.target)) {
          suggestionsBox.style.display = 'none';
        }
      });

      inputName.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          suggestionsBox.style.display = 'none';
        }
      });
    }

    // Live recalculation F-02, F-03, F-04 saat input berubah + guard batas wajar
    if (inputPrice) {
      inputPrice.addEventListener('input', () => {
        const val = parseFloat(inputPrice.value);
        if (isFinite(val) && val > GroceryEngine.MAX_UNIT_PRICE) {
          inputPrice.value = GroceryEngine.MAX_UNIT_PRICE;
          this.showToast(`Harga satuan maksimal ${this.formatRupiah(GroceryEngine.MAX_UNIT_PRICE)}`, 'error');
        }
        this.recalculateModalItem();
      });
    }

    if (inputQty) {
      inputQty.addEventListener('input', () => {
        const val = parseFloat(inputQty.value);
        if (isFinite(val) && val > GroceryEngine.MAX_QTY) {
          inputQty.value = GroceryEngine.MAX_QTY;
          this.showToast(`Kuantitas maksimal ${GroceryEngine.MAX_QTY}`, 'error');
        }
        this.recalculateModalItem();
      });
    }

    if (inputDiscount) {
      inputDiscount.addEventListener('input', () => {
        if (inputDiscount.value.length > 40) {
          inputDiscount.value = inputDiscount.value.slice(0, 40);
        }
        this.recalculateModalItem();
      });
    }
  },

  // Switch Tab View
  switchTab(viewId) {
    this.activeTab = viewId;

    // Sembunyikan semua tab view
    document.querySelectorAll('.tab-view').forEach(view => {
      view.classList.remove('active');
    });

    // Tampilkan view target
    const targetView = document.getElementById(viewId);
    if (targetView) targetView.classList.add('active');

    // Update state bottom nav buttons
    document.querySelectorAll('.nav-tab-btn').forEach(btn => {
      if (btn.dataset.tab === viewId) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    // Tampilkan / sembunyikan FAB (Hanya di tab Belanja)
    const fab = document.getElementById('fab-add-grocery');
    if (fab) {
      fab.style.display = viewId === 'view-belanja' ? 'flex' : 'none';
    }

    // Refresh konten jika pindah ke tab terkait
    if (viewId === 'view-riwayat') this.renderHistory();
    if (viewId === 'view-anggaran') {
      this.renderCatalog();
      this.updateStats();
    }
  },

  // =========================================================================
  // F-01, F-02, F-03, F-04: RENDER CART ITEMS
  // =========================================================================
  renderCart() {
    const listContainer = document.getElementById('cart-items-list');
    const badgeCount = document.getElementById('cart-count-badge');
    const navBadge = document.getElementById('nav-cart-badge');
    const summaryBox = document.getElementById('trolley-summary-box');

    const totals = GroceryEngine.getCartTotals();
    const items = totals.items;

    // Update badge counter
    if (badgeCount) badgeCount.textContent = `${totals.totalCount} Barang`;
    if (navBadge) {
      navBadge.textContent = totals.totalCount;
      navBadge.style.display = totals.totalCount > 0 ? 'flex' : 'none';
    }
    const desktopNavBadge = document.getElementById('desktop-cart-badge');
    if (desktopNavBadge) {
      desktopNavBadge.textContent = totals.totalCount;
      desktopNavBadge.style.display = totals.totalCount > 0 ? 'inline-flex' : 'none';
    }

    // Update Summary Box
    const elSubtotal = document.getElementById('summary-subtotal');
    const elSavings = document.getElementById('summary-savings');
    const elFinal = document.getElementById('summary-final-total');

    if (elSubtotal) elSubtotal.textContent = this.formatRupiah(totals.totalRaw);
    if (elSavings) elSavings.textContent = totals.totalSavings > 0 ? `-${this.formatRupiah(totals.totalSavings)}` : 'Rp 0';
    if (elFinal) elFinal.textContent = this.formatRupiah(totals.totalExpenditure);

    const btnClearAll = document.getElementById('btn-clear-all-cart');
    const belanjaWrapper = document.querySelector('.belanja-layout-wrapper');
    if (items.length === 0) {
      if (btnClearAll) btnClearAll.style.display = 'none';
      if (belanjaWrapper) belanjaWrapper.classList.add('is-empty');
      if (listContainer) {
        listContainer.classList.add('is-empty');
        listContainer.innerHTML = `
          <div class="empty-cart-card">
            <img src="icons/app-logo.png?v=9.7" alt="Smart Grocery Logo" class="empty-cart-logo">
            <div class="empty-cart-title">Troli Belanja Kosong</div>
            <div class="empty-cart-subtitle">
              Troli masih kosong, tambahkan barang pertamamu untuk memantau batas aman anggaran secara realtime.
            </div>
            <button type="button" class="empty-cart-btn" onclick="App.openItemModal(null)">
              <i data-lucide="plus"></i>
              <span>Mulai Belanja</span>
            </button>
            <div class="empty-cart-hint">
              <i data-lucide="sparkles" style="width: 13px; height: 13px;"></i>
              <span>Atau tekan tombol <strong>(+)</strong> di pojok kanan bawah</span>
            </div>
          </div>
        `;
      }
      if (summaryBox) summaryBox.style.display = 'none';
      this.initLucideIcons();
      this.renderSafetyCap();
      return;
    }

    if (btnClearAll) btnClearAll.style.display = 'inline-flex';
    if (belanjaWrapper) belanjaWrapper.classList.remove('is-empty');
    if (listContainer) listContainer.classList.remove('is-empty');
    if (summaryBox) summaryBox.style.display = 'block';
    if (!listContainer) return;

    listContainer.innerHTML = '';

    items.forEach(item => {
      const cat = GroceryEngine.CATEGORIES[item.category] || GroceryEngine.CATEGORIES.others;

      // F-04: Kalkulasi Komparasi vs Bulan Lalu
      const comp = PriceComparator.comparePrice(item.name, item.unitPrice, item.unit);

      const card = document.createElement('div');
      card.className = 'grocery-card';
      card.dataset.id = item.id;

      let discountBadgeHtml = '';
      if (item.totalDiscount > 0) {
        discountBadgeHtml = `
          <span class="item-discount-pill" title="${item.discountInfo.displayText}">
            <i data-lucide="tag" style="width: 11px; height: 11px;"></i>
            <span>${item.discountInfo.displayText}</span>
          </span>
        `;
      }

      // Format unit display
      const unitText = item.unit || 'pcs';

      card.innerHTML = `
        <div class="grocery-card-top">
          <div class="item-main-info" onclick="App.openItemModal('${item.id}')" style="cursor: pointer;">
            <div class="item-name-row">
              <span class="item-cat-emoji">${cat.icon}</span>
              <span class="item-name">${item.name}</span>
            </div>
            <div class="item-unit-tag">@ ${this.formatRupiah(item.unitPrice)} / ${unitText}</div>
          </div>
          <button type="button" class="item-delete-btn" title="Hapus Barang" onclick="App.deleteCartItem('${item.id}')">
            <i data-lucide="trash-2" style="width: 15px; height: 15px;"></i>
          </button>
        </div>

        <!-- F-04 Komparator & F-03 Diskon Badges Row -->
        <div class="item-badges-row">
          <span class="comparator-badge ${comp.badgeClass}" onclick="App.openPriceDetail('${item.name}', ${item.unitPrice}, '${item.unit}')" title="Detail tren harga vs bulan lalu">
            <span class="comp-arrow">${comp.arrow}</span>
            <span class="comp-label">${comp.label}</span>
          </span>
          ${discountBadgeHtml}
        </div>

        <!-- Card Footer: Stepper & Realtime Total (F-02) -->
        <div class="grocery-card-footer">
          <!-- Stepper Kuantitas (Ramah Jempol) -->
          <div class="stepper-control">
            <button type="button" class="stepper-btn" onclick="App.stepCartQty('${item.id}', -1)" aria-label="Kurangi">-</button>
            <div class="stepper-val-wrap">
              <span>${item.qty}</span>
              <span class="unit">${unitText}</span>
            </div>
            <button type="button" class="stepper-btn" onclick="App.stepCartQty('${item.id}', 1)" aria-label="Tambah">+</button>
          </div>

          <!-- Total Harga Realtime (F-02) -->
          <div class="item-price-column" onclick="App.openItemModal('${item.id}')" style="cursor: pointer;">
            ${item.totalDiscount > 0 ? `<div class="item-original-striked">${this.formatRupiah(item.rawSubtotal)}</div>` : ''}
            <div class="item-final-price">${this.formatRupiah(item.finalPrice)}</div>
          </div>
        </div>
      `;

      listContainer.appendChild(card);
    });

    this.initLucideIcons();
    this.renderSafetyCap();
  },

  // Stepper Qty langsung dari Card Belanja
  stepCartQty(id, delta) {
    const prevTotal = GroceryEngine.getCartTotals().totalExpenditure;
    const res = GroceryEngine.changeQty(id, delta);
    if (res && res.deleted) {
      this.showToast('Barang dikeluarkan dari troli');
    }
    SoundEngine.playTick();
    this.renderCart();

    if (delta > 0 && res && !res.deleted && res.item) {
      const nextTotal = GroceryEngine.getCartTotals().totalExpenditure;
      const cap = BudgetSafetyCap.getCap();
      if (nextTotal > cap && nextTotal > prevTotal) {
        this.openOverbudgetModal({
          itemName: res.item.name,
          totalExpenditure: nextTotal,
          cap,
          actionType: 'qty'
        });
      }
    }
  },

  // Hapus item dari Cart
  deleteCartItem(id) {
    GroceryEngine.deleteItem(id);
    SoundEngine.playTick();
    this.renderCart();
    this.showToast('Barang dihapus dari troli');
  },

  // =========================================================================
  // F-05: PENGENDALI ANGGARAN (SAFETY CAP)
  // =========================================================================
  renderSafetyCap() {
    const widget = document.getElementById('safety-cap-widget');
    const currentUser = window.FirebaseSync ? FirebaseSync.currentUser : null;
    const isGuestUnlocked = sessionStorage.getItem('sg_guest_unlocked') === 'true';

    // Sembunyikan total belanja & safety cap saat pengguna belum login / belum memilih mode tamu
    if (!currentUser && !isGuestUnlocked) {
      if (widget) widget.style.display = 'none';
      return;
    }

    if (widget) widget.style.display = 'block';

    const totals = GroceryEngine.getCartTotals();
    const evaluation = BudgetSafetyCap.evaluateStatus(totals.totalExpenditure);

    const badge = document.getElementById('safety-badge');
    const badgeText = document.getElementById('safety-badge-text');
    const badgeIcon = document.getElementById('safety-badge-icon');
    const spentText = document.getElementById('cart-total-spent');
    const remainingLabel = document.getElementById('cart-remaining-label');
    const remainingText = document.getElementById('cart-remaining-budget');
    const barFill = document.getElementById('safety-bar-fill');
    const msgText = document.getElementById('safety-msg-text');
    const msgIcon = document.getElementById('safety-msg-icon');
    const capText = document.getElementById('cap-display-text');

    if (spentText) spentText.textContent = this.formatRupiah(evaluation.spent);
    if (capText) capText.textContent = this.formatRupiah(evaluation.cap);
    if (remainingLabel) {
      remainingLabel.textContent = evaluation.remaining >= 0 ? 'Sisa:' : 'Lewat:';
    }
    if (remainingText) {
      if (evaluation.remaining >= 0) {
        remainingText.textContent = this.formatRupiah(evaluation.remaining);
        remainingText.style.color = 'var(--text-main)';
      } else {
        remainingText.textContent = `-${this.formatRupiah(Math.abs(evaluation.remaining))}`;
        remainingText.style.color = 'var(--color-danger-light)';
      }
    }

    if (barFill) {
      barFill.style.width = `${Math.min(100, evaluation.percentage)}%`;
    }

    if (widget) {
      widget.classList.remove('state-safe', 'state-warn', 'state-warning', 'state-danger');
      widget.classList.add(`state-${evaluation.status}`);
      if (evaluation.status === 'warning') {
        widget.classList.add('state-warn');
      }
    }

    if (badgeText) badgeText.textContent = evaluation.label;
    if (badgeIcon) badgeIcon.setAttribute('data-lucide', evaluation.icon);
    if (msgText) msgText.textContent = evaluation.message;
    if (msgIcon) {
      msgIcon.setAttribute('data-lucide', evaluation.status === 'safe' ? 'pie-chart' : (evaluation.status === 'warning' ? 'alert-circle' : 'alert-octagon'));
    }

    // F-05: Peringatan Banner Merah Tegas saat > 100% Saldo Dompet (floating tanpa menggeser UI)
    const overbudgetBanner = document.getElementById('overbudget-alert-banner');
    if (overbudgetBanner) {
      if (!overbudgetBanner.dataset.dismissBound) {
        const btnDismiss = document.getElementById('btn-dismiss-overbudget');
        if (btnDismiss) {
          btnDismiss.addEventListener('click', () => {
            this.overbudgetDismissedForAmount = this.lastOverbudgetAmount;
            overbudgetBanner.style.display = 'none';
          });
        }
        overbudgetBanner.dataset.dismissBound = '1';
      }

      if (totals.totalExpenditure > evaluation.cap) {
        this.lastOverbudgetAmount = totals.totalExpenditure;
        if (this.overbudgetDismissedForAmount !== totals.totalExpenditure) {
          overbudgetBanner.style.display = 'flex';
        }
      } else {
        this.overbudgetDismissedForAmount = null;
        this.lastOverbudgetAmount = null;
        overbudgetBanner.style.display = 'none';
      }
    }

    // Audio / Haptic alert jika kondisi bahaya / overbudget
    if (evaluation.status === 'danger' && totals.totalExpenditure > evaluation.cap) {
      SoundEngine.playWarningBuzz();
    }

    // Highlight matching preset chip di tab anggaran
    document.querySelectorAll('.budget-setting-card .quick-chip').forEach(chip => {
      const chipVal = parseFloat(chip.textContent.replace(/[^\d]/g, '')) || 0;
      if (chipVal === evaluation.cap) {
        chip.classList.add('active');
      } else {
        chip.classList.remove('active');
      }
    });

    this.initLucideIcons();
  },

  // Preset Anggaran Cepat
  setBudgetPreset(amount) {
    const input = document.getElementById('input-budget-setting');
    if (input) input.value = amount;
    BudgetSafetyCap.setCap(amount);
    this.renderSafetyCap();
    this.showToast(`Batas limit diatur ke <strong>${this.formatRupiah(amount)}</strong>`);
    SoundEngine.playSuccessChime();
  },

  // =========================================================================
  // MODAL BOTTOM SHEET: TAMBAH & EDIT BARANG (F-01, F-02, F-03, F-04)
  // =========================================================================
  openItemModal(itemId) {
    const modal = document.getElementById('modal-grocery-item');
    const title = document.getElementById('modal-item-title');
    const btnText = document.getElementById('btn-save-item-text');
    const editIdInput = document.getElementById('item-edit-id');

    const inputName = document.getElementById('input-item-name');
    const inputQty = document.getElementById('input-item-qty');
    const inputPrice = document.getElementById('input-item-price');
    const inputDiscount = document.getElementById('input-item-discount');

    if (!modal) return;

    if (itemId) {
      // Edit existing item
      const items = GroceryEngine.getItems();
      const item = items.find(i => i.id === itemId);
      if (!item) return;

      if (title) title.textContent = 'Edit Barang Belanja';
      if (btnText) btnText.textContent = 'Simpan Perubahan';
      if (editIdInput) editIdInput.value = item.id;

      if (inputName) inputName.value = item.name;
      if (inputQty) inputQty.value = item.qty;
      if (inputPrice) inputPrice.value = item.unitPrice;
      if (inputDiscount) inputDiscount.value = item.discountStr || '';

      this.selectCategory(item.category);
      this.selectUnit(item.unit || 'pcs');
    } else {
      // New item
      if (title) title.textContent = 'Catat Barang Belanja';
      if (btnText) btnText.textContent = 'Tambah ke Troli';
      if (editIdInput) editIdInput.value = '';

      if (inputName) inputName.value = '';
      if (inputQty) inputQty.value = '1';
      if (inputPrice) inputPrice.value = '';
      if (inputDiscount) inputDiscount.value = '';

      this.selectCategory('staples');
      this.selectUnit('pcs');
    }

    this.recalculateModalItem();
    const suggestionsBox = document.getElementById('item-name-suggestions');
    if (suggestionsBox) suggestionsBox.style.display = 'none';
    modal.classList.add('active');

    // Auto-focus pada input nama jika barang baru
    setTimeout(() => {
      if (!itemId && inputName) inputName.focus();
    }, 200);
  },

  closeItemModal() {
    const modal = document.getElementById('modal-grocery-item');
    if (modal) modal.classList.remove('active');
    const suggestionsBox = document.getElementById('item-name-suggestions');
    if (suggestionsBox) suggestionsBox.style.display = 'none';
  },

  selectCategory(catKey) {
    this.selectedCategory = catKey || 'others';
    const container = document.getElementById('category-pills-container');
    if (container) {
      container.querySelectorAll('.cat-pill').forEach(pill => {
        if (pill.dataset.category === this.selectedCategory) {
          pill.classList.add('active');
        } else {
          pill.classList.remove('active');
        }
      });
    }
  },

  selectUnit(unit) {
    this.selectedUnit = unit || 'pcs';
    const container = document.getElementById('unit-pills-container');
    if (container) {
      container.querySelectorAll('.unit-btn').forEach(btn => {
        if (btn.dataset.unit === this.selectedUnit) {
          btn.classList.add('active');
        } else {
          btn.classList.remove('active');
        }
      });
    }
  },

  // Tambah harga dengan tombol chip cepat
  addPriceChip(amount) {
    const input = document.getElementById('input-item-price');
    if (!input) return;
    const current = parseFloat(input.value) || 0;
    input.value = Math.min(GroceryEngine.MAX_UNIT_PRICE, current + amount);
    SoundEngine.playTick();
    this.recalculateModalItem();
  },

  // Tambah "000" pada harga
  appendPriceZeros() {
    const input = document.getElementById('input-item-price');
    if (!input) return;
    const val = input.value.trim();
    if (val && !isNaN(val)) {
      const next = parseFloat(val + '000');
      input.value = isFinite(next) ? Math.min(GroceryEngine.MAX_UNIT_PRICE, next) : GroceryEngine.MAX_UNIT_PRICE;
    } else {
      input.value = '1000';
    }
    SoundEngine.playTick();
    this.recalculateModalItem();
  },

  // Realtime recalculation inside Modal (F-02, F-03, F-04)
  recalculateModalItem() {
    const inputName = document.getElementById('input-item-name');
    const inputPrice = document.getElementById('input-item-price');
    const inputQty = document.getElementById('input-item-qty');
    const inputDiscount = document.getElementById('input-item-discount');

    const name = inputName ? inputName.value.trim() : '';
    const unitPrice = GroceryEngine.clampUnitPrice(inputPrice ? inputPrice.value : 0);
    const qty = GroceryEngine.clampQty(inputQty ? inputQty.value : 1);
    const discountStr = inputDiscount ? inputDiscount.value.trim().slice(0, 40) : '0';

    // 1. F-04: Komparator Harga Preview vs Bulan Lalu
    const compBox = document.getElementById('comparator-preview-box');
    const compBadge = document.getElementById('modal-comp-badge');
    const compArrow = document.getElementById('modal-comp-arrow');
    const compText = document.getElementById('modal-comp-text');
    const compDetail = document.getElementById('modal-comp-detail');
    const benchmarkTag = document.getElementById('modal-benchmark-tag');

    if (name && unitPrice > 0) {
      const comp = PriceComparator.comparePrice(name, unitPrice, this.selectedUnit);
      if (compBox) compBox.style.display = 'flex';
      if (compBadge) {
        compBadge.className = `comparator-badge ${comp.badgeClass}`;
      }
      if (compArrow) compArrow.textContent = comp.arrow;
      if (compText) compText.textContent = comp.label;
      if (compDetail) compDetail.textContent = comp.detailText || comp.label;
      if (benchmarkTag && comp.prevPrice > 0) {
        benchmarkTag.textContent = `Bln lalu: ${this.formatRupiah(comp.prevPrice)}`;
      } else if (benchmarkTag) {
        benchmarkTag.textContent = '';
      }
    } else {
      if (compBox) compBox.style.display = 'none';
      if (benchmarkTag) benchmarkTag.textContent = '';
    }

    // 2. F-02 & F-03: Kalkulasi Diskon Bertingkat
    const rawSubtotal = qty * unitPrice;
    const discountInfo = GroceryEngine.calculateTieredDiscount(rawSubtotal, discountStr);

    const effBadge = document.getElementById('discount-effective-badge');
    const breakdownBox = document.getElementById('discount-breakdown-box');
    const calcStriked = document.getElementById('modal-calc-striked');
    const calcFinal = document.getElementById('modal-calc-final');

    if (effBadge) {
      if (discountInfo.totalDiscount > 0) {
        effBadge.textContent = `${discountInfo.effectivePercent}% (Hemat ${this.formatRupiah(discountInfo.totalDiscount)})`;
      } else {
        effBadge.textContent = '0%';
      }
    }

    // Render step-by-step breakdown jika diskon bertingkat (F-03)
    if (breakdownBox) {
      if (discountInfo.steps.length > 0) {
        let html = '';
        discountInfo.steps.forEach(step => {
          html += `
            <div class="step-row">
              <span>${step.description || `Tahap ${step.step}`}:</span>
              <span>-${this.formatRupiah(step.discountAmount)} &rarr; ${this.formatRupiah(step.priceAfter)}</span>
            </div>
          `;
        });
        html += `
          <div class="effective-row step-row">
            <span>Total Diskon Efektif:</span>
            <span>Hemat ${this.formatRupiah(discountInfo.totalDiscount)} (${discountInfo.effectivePercent}%)</span>
          </div>
        `;
        breakdownBox.innerHTML = html;
        breakdownBox.style.display = 'block';
      } else {
        breakdownBox.style.display = 'none';
      }
    }

    // Update Preview Total Akhir Item (F-02)
    if (calcFinal) calcFinal.textContent = this.formatRupiah(discountInfo.finalPrice);
    if (calcStriked) {
      if (discountInfo.totalDiscount > 0) {
        calcStriked.textContent = this.formatRupiah(rawSubtotal);
        calcStriked.style.display = 'inline';
      } else {
        calcStriked.style.display = 'none';
      }
    }
  },

  // Simpan barang ke Cart (F-01)
  saveGroceryItem() {
    const editIdInput = document.getElementById('item-edit-id');
    const inputName = document.getElementById('input-item-name');
    const inputQty = document.getElementById('input-item-qty');
    const inputPrice = document.getElementById('input-item-price');
    const inputDiscount = document.getElementById('input-item-discount');

    const name = inputName ? inputName.value.trim() : '';
    const rawPrice = inputPrice ? inputPrice.value.trim() : '';
    const unitPrice = parseFloat(rawPrice) || 0;
    const qty = parseFloat(inputQty ? inputQty.value : 1) || 1;
    const discountStr = inputDiscount ? inputDiscount.value.trim() : '';

    // Validasi Form Tegas (SRS F-01 & DT2 Uji Validasi)
    if (!name) {
      this.showToast('Nama barang belanjaan wajib diisi!', 'error');
      if (inputName) inputName.focus();
      return;
    }

    if (rawPrice === '' || isNaN(unitPrice) || unitPrice <= 0) {
      this.showToast('Harga satuan harus berupa angka positif lebih dari Rp 0 (tidak boleh minus atau 0)!', 'error');
      if (inputPrice) inputPrice.focus();
      return;
    }

    if (qty <= 0 || isNaN(qty)) {
      this.showToast('Kuantitas barang harus lebih dari 0!', 'error');
      if (inputQty) inputQty.focus();
      return;
    }

    const safeUnitPrice = GroceryEngine.clampUnitPrice(unitPrice);
    const safeQty = GroceryEngine.clampQty(qty);

    const itemData = {
      name,
      category: this.selectedCategory,
      unit: this.selectedUnit,
      qty: safeQty,
      unitPrice: safeUnitPrice,
      discountStr: discountStr.slice(0, 40)
    };

    const editId = editIdInput ? editIdInput.value : '';
    const previousTotal = GroceryEngine.getCartTotals().totalExpenditure;

    if (editId) {
      GroceryEngine.updateItem(editId, itemData);
    } else {
      GroceryEngine.addItem(itemData);
      SoundEngine.playScanBeep();
    }

    const updatedTotals = GroceryEngine.getCartTotals();
    const cap = BudgetSafetyCap.getCap();
    const isNowOverBudget = updatedTotals.totalExpenditure > cap;
    const shouldShowOverbudgetPopup = isNowOverBudget && (!editId || updatedTotals.totalExpenditure > previousTotal);

    this.closeItemModal();
    this.renderCart();

    if (shouldShowOverbudgetPopup) {
      this.openOverbudgetModal({
        itemName: itemData.name,
        totalExpenditure: updatedTotals.totalExpenditure,
        cap,
        actionType: editId ? 'edit' : 'add'
      });
    } else {
      this.showToast(editId ? 'Barang berhasil diperbarui' : 'Barang dimasukkan ke troli!');
    }
  },

  // Modal Peringatan Overbudget di Tengah Layar (SRS F-05)
  openOverbudgetModal({ itemName = '', totalExpenditure = 0, cap = 0, actionType = 'add' } = {}) {
    const modal = document.getElementById('modal-overbudget-alert');
    if (!modal) return;

    const msgEl = document.getElementById('overbudget-modal-message');
    const capEl = document.getElementById('overbudget-modal-cap');
    const totalEl = document.getElementById('overbudget-modal-total');
    const excessEl = document.getElementById('overbudget-modal-excess');

    const overBy = Math.max(0, Math.round(totalExpenditure - cap));
    if (msgEl) {
      const cleanName = String(itemName || '').trim();
      if (actionType === 'qty' && cleanName) {
        msgEl.textContent = `Penambahan jumlah "${cleanName}" membuat total belanja melewati batas anggaran awal Anda.`;
      } else if (actionType === 'edit' && cleanName) {
        msgEl.textContent = `Perubahan pada "${cleanName}" membuat total belanja melewati batas anggaran awal Anda.`;
      } else if (cleanName) {
        msgEl.textContent = `Penambahan "${cleanName}" membuat total belanja melewati batas anggaran awal Anda.`;
      } else {
        msgEl.textContent = 'Total belanja Anda saat ini sudah melewati batas anggaran awal.';
      }
    }
    if (capEl) capEl.textContent = this.formatRupiah(cap);
    if (totalEl) totalEl.textContent = this.formatRupiah(totalExpenditure);
    if (excessEl) excessEl.textContent = `+${this.formatRupiah(overBy)}`;

    if (!modal.dataset.overbudgetBound) {
      const btnOk = document.getElementById('btn-overbudget-ok');
      const btnAdjust = document.getElementById('btn-overbudget-adjust');

      if (btnOk) {
        btnOk.addEventListener('click', () => {
          this.closeOverbudgetModal();
          if (window.SoundEngine) SoundEngine.playTick();
        });
      }

      if (btnAdjust) {
        btnAdjust.addEventListener('click', () => {
          this.closeOverbudgetModal();
          this.switchTab('view-anggaran');
          const inputSetting = document.getElementById('input-budget-setting');
          if (inputSetting) {
            inputSetting.value = BudgetSafetyCap.getCap();
            inputSetting.focus();
          }
          if (window.SoundEngine) SoundEngine.playTick();
        });
      }

      modal.addEventListener('click', (e) => {
        if (e.target === modal) {
          this.closeOverbudgetModal();
        }
      });

      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modal.classList.contains('active')) {
          this.closeOverbudgetModal();
        }
      });

      modal.dataset.overbudgetBound = '1';
    }

    modal.classList.add('active');
    this.initLucideIcons();
  },

  closeOverbudgetModal() {
    const modal = document.getElementById('modal-overbudget-alert');
    if (modal) modal.classList.remove('active');
  },

  // =========================================================================
  // DETAIL KOMPARASI HARGA BOTTOM SHEET (F-04)
  // =========================================================================
  openPriceDetail(productName, currentUnitPrice, unit) {
    const modal = document.getElementById('modal-price-detail');
    const content = document.getElementById('price-detail-content');
    if (!modal || !content) return;

    const comp = PriceComparator.comparePrice(productName, currentUnitPrice, unit);
    const benchmark = PriceComparator.findBenchmarkItem(productName);

    let html = `
      <div style="margin-bottom: 14px;">
        <div style="font-size: 16px; font-weight: 800; margin-bottom: 4px;">${productName}</div>
        <div style="font-size: 12px; color: var(--text-muted);">Satuan: ${unit || 'pcs'}</div>
      </div>

      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 16px;">
        <div style="background: var(--bg-surface-elevated); padding: 12px; border-radius: var(--radius-md); border: 1px solid var(--border-subtle);">
          <div style="font-size: 11px; color: var(--text-muted); margin-bottom: 2px;">Harga Bulan Lalu</div>
          <div style="font-size: 16px; font-weight: 800; color: var(--text-main);">
            ${comp.prevPrice > 0 ? this.formatRupiah(comp.prevPrice) : 'Tidak ada data'}
          </div>
        </div>
        <div style="background: var(--bg-surface-elevated); padding: 12px; border-radius: var(--radius-md); border: 1px solid var(--border-subtle);">
          <div style="font-size: 11px; color: var(--text-muted); margin-bottom: 2px;">Harga Saat Ini</div>
          <div style="font-size: 16px; font-weight: 800; color: var(--color-safe-light);">
            ${this.formatRupiah(currentUnitPrice)}
          </div>
        </div>
      </div>

      <div style="padding: 12px; border-radius: var(--radius-md); margin-bottom: 12px; ${comp.status === 'higher' ? 'background: var(--color-danger-bg); border: 1px solid var(--color-danger-border);' : (comp.status === 'lower' ? 'background: var(--color-safe-bg); border: 1px solid var(--color-safe-border);' : 'background: rgba(255,255,255,0.05);')}">
        <div style="font-size: 13px; font-weight: 700; margin-bottom: 4px; display: flex; align-items: center; gap: 6px;">
          <span>${comp.arrow}</span>
          <span>${comp.label}</span>
        </div>
        <div style="font-size: 12px; color: var(--text-muted); line-height: 1.4;">
          ${comp.detailText || 'Data harga otomatis tersimpan untuk kalkulasi inflasi bulanan.'}
        </div>
      </div>
    `;

    content.innerHTML = html;
    modal.classList.add('active');
  },

  closePriceDetailModal() {
    const modal = document.getElementById('modal-price-detail');
    if (modal) modal.classList.remove('active');
  },

  // =========================================================================
  // CHECKOUT & RIWAYAT (F-06)
  // =========================================================================
  getAvailableStores() {
    const storeSelect = document.getElementById('select-store-location');
    const seen = new Set();
    const list = [];

    const addUnique = (name) => {
      const trimmed = String(name || '').trim();
      if (!trimmed || trimmed === '__ADD_NEW__') return;
      const key = trimmed.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(trimmed);
      }
    };

    if (storeSelect && storeSelect.options && storeSelect.options.length > 0) {
      Array.from(storeSelect.options).forEach(opt => addUnique(opt.value));
    } else {
      this.DEFAULT_STORES.forEach(addUnique);
      try {
        const customStores = JSON.parse(localStorage.getItem('sg_custom_stores') || '[]');
        if (Array.isArray(customStores)) customStores.forEach(addUnique);
      } catch (e) { }
    }

    const activeStore = localStorage.getItem('sg_active_store');
    if (activeStore) addUnique(activeStore);

    return list;
  },

  updateCheckoutStoreChipHighlight(currentValue) {
    const chipsContainer = document.getElementById('checkout-store-chips');
    if (!chipsContainer) return;
    const target = String(currentValue || '').trim().toLowerCase();
    chipsContainer.querySelectorAll('.quick-chip').forEach(chip => {
      const chipStore = String(chip.dataset.store || chip.textContent || '').trim().toLowerCase();
      chip.classList.toggle('active', Boolean(target) && chipStore === target);
    });
  },

  isCustomStore(storeName) {
    const trimmed = String(storeName || '').trim();
    if (!trimmed || trimmed === '__ADD_NEW__') return false;
    return !this.DEFAULT_STORES.some(d => d.toLowerCase() === trimmed.toLowerCase());
  },

  renderCheckoutStoreChips(selectedStore) {
    const chipsContainer = document.getElementById('checkout-store-chips');
    if (!chipsContainer) return;

    const stores = this.getAvailableStores();
    const activeLower = String(selectedStore || '').trim().toLowerCase();
    chipsContainer.innerHTML = '';

    stores.forEach(storeName => {
      const isCustom = this.isCustomStore(storeName);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quick-chip'
        + (isCustom ? ' checkout-store-chip' : '')
        + (storeName.toLowerCase() === activeLower ? ' active' : '');
      btn.dataset.store = storeName;

      const labelSpan = document.createElement('span');
      labelSpan.textContent = storeName;
      btn.appendChild(labelSpan);

      if (isCustom) {
        const removeBtn = document.createElement('span');
        removeBtn.className = 'checkout-chip-remove';
        removeBtn.setAttribute('role', 'button');
        removeBtn.setAttribute('tabindex', '0');
        removeBtn.setAttribute('title', `Hapus ${storeName}`);
        removeBtn.setAttribute('aria-label', `Hapus lokasi ${storeName}`);
        removeBtn.textContent = '×';
        const handleRemove = (e) => {
          e.stopPropagation();
          e.preventDefault();
          this.removeCustomStoreFromCheckout(storeName);
        };
        removeBtn.addEventListener('click', handleRemove);
        removeBtn.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') handleRemove(e);
        });
        btn.appendChild(removeBtn);
      }

      btn.addEventListener('click', () => this.setStoreChip(storeName));
      chipsContainer.appendChild(btn);
    });
  },

  saveCustomStoreFromCheckout() {
    const storeInput = document.getElementById('checkout-store-name');
    const raw = storeInput ? storeInput.value.trim() : '';
    if (!raw || raw === '__ADD_NEW__') {
      this.showToast('Masukkan nama lokasi toko terlebih dahulu!', 'error');
      if (storeInput) storeInput.focus();
      return;
    }

    const canonical = this.syncActiveStoreSelection(raw) || raw;
    if (storeInput) storeInput.value = canonical;
    this.renderCheckoutStoreChips(canonical);
    if (window.SoundEngine) SoundEngine.playTick();
    const safeName = canonical.replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c]));
    this.showToast(`Lokasi disimpan ke daftar: <strong>${safeName}</strong>`);
    if (window.FirebaseSync && typeof FirebaseSync.pushToCloud === 'function') {
      FirebaseSync.pushToCloud(true);
    }
  },

  removeCustomStoreFromCheckout(storeName) {
    const target = String(storeName || '').trim();
    if (!this.isCustomStore(target)) return;

    const targetLower = target.toLowerCase();
    let list = [];
    try {
      list = JSON.parse(localStorage.getItem('sg_custom_stores') || '[]');
      if (!Array.isArray(list)) list = [];
    } catch (e) {
      list = [];
    }
    list = list.filter(item => String(item).trim().toLowerCase() !== targetLower);
    localStorage.setItem('sg_custom_stores', JSON.stringify(list));

    const storeSelect = document.getElementById('select-store-location');
    const fallbackStore = this.DEFAULT_STORES[0];
    if (storeSelect) {
      const optToRemove = Array.from(storeSelect.options).find(
        opt => opt.value !== '__ADD_NEW__' && opt.value.trim().toLowerCase() === targetLower
      );
      if (optToRemove) optToRemove.remove();
      if (!storeSelect.value || storeSelect.value === '__ADD_NEW__' || storeSelect.value.trim().toLowerCase() === targetLower) {
        storeSelect.value = fallbackStore;
      }
      const btnDeleteCustom = document.getElementById('btn-delete-custom-store');
      if (btnDeleteCustom) {
        btnDeleteCustom.style.display = this.isCustomStore(storeSelect.value) ? 'inline-flex' : 'none';
      }
    }

    const activeStore = localStorage.getItem('sg_active_store') || '';
    if (activeStore.trim().toLowerCase() === targetLower) {
      localStorage.setItem('sg_active_store', fallbackStore);
    }

    const storeInput = document.getElementById('checkout-store-name');
    if (storeInput && storeInput.value.trim().toLowerCase() === targetLower) {
      storeInput.value = (storeSelect && storeSelect.value && storeSelect.value !== '__ADD_NEW__')
        ? storeSelect.value
        : fallbackStore;
    }

    const currentSelected = (storeInput && storeInput.value.trim())
      ? storeInput.value.trim()
      : (localStorage.getItem('sg_active_store') || fallbackStore);
    this.renderCheckoutStoreChips(currentSelected);
    if (window.SoundEngine) SoundEngine.playTick();
    const safeName = target.replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c]));
    this.showToast(`Lokasi dihapus dari daftar: <strong>${safeName}</strong>`);
    if (window.FirebaseSync && typeof FirebaseSync.pushToCloud === 'function') {
      FirebaseSync.pushToCloud(true);
    }
  },

  openCheckoutModal() {
    const modal = document.getElementById('modal-checkout');
    const totalDisplay = document.getElementById('checkout-total-display');
    const savingsDisplay = document.getElementById('checkout-savings-display');
    const storeInput = document.getElementById('checkout-store-name');
    const storeSelect = document.getElementById('select-store-location');
    const btnAddStore = document.getElementById('btn-checkout-add-store');
    const totals = GroceryEngine.getCartTotals();

    const selectedStore = (storeSelect && storeSelect.value && storeSelect.value !== '__ADD_NEW__')
      ? storeSelect.value
      : (localStorage.getItem('sg_active_store') || this.DEFAULT_STORES[0]);

    if (storeInput) {
      storeInput.value = selectedStore;
      if (!storeInput.dataset.chipSyncBound) {
        storeInput.addEventListener('input', () => {
          this.updateCheckoutStoreChipHighlight(storeInput.value);
        });
        storeInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            this.saveCustomStoreFromCheckout();
          }
        });
        storeInput.dataset.chipSyncBound = '1';
      }
    }

    if (btnAddStore && !btnAddStore.dataset.checkoutAddBound) {
      btnAddStore.addEventListener('click', () => this.saveCustomStoreFromCheckout());
      btnAddStore.dataset.checkoutAddBound = '1';
    }

    this.renderCheckoutStoreChips(selectedStore);

    if (totalDisplay) totalDisplay.textContent = this.formatRupiah(totals.totalExpenditure);
    if (savingsDisplay) {
      if (totals.totalSavings > 0) {
        savingsDisplay.textContent = `Kamu menghemat ${this.formatRupiah(totals.totalSavings)} berkat diskon!`;
      } else {
        savingsDisplay.textContent = 'Semua barang tanpa promo diskon.';
      }
    }

    const overbudgetNote = document.getElementById('checkout-overbudget-note');
    if (overbudgetNote) {
      const cap = BudgetSafetyCap.getCap();
      if (totals.totalExpenditure > cap) {
        const excess = Math.round(totals.totalExpenditure - cap);
        overbudgetNote.innerHTML = `<i data-lucide="alert-octagon" style="width: 14px; height: 14px; flex-shrink: 0;"></i><span>Melebihi anggaran awal (${this.formatRupiah(cap)}) sebesar +${this.formatRupiah(excess)}</span>`;
        overbudgetNote.style.display = 'flex';
      } else {
        overbudgetNote.style.display = 'none';
      }
    }

    if (modal) modal.classList.add('active');
    this.initLucideIcons();
  },

  closeCheckoutModal() {
    const modal = document.getElementById('modal-checkout');
    if (modal) modal.classList.remove('active');
  },

  setStoreChip(storeName) {
    const input = document.getElementById('checkout-store-name');
    const canonical = this.syncActiveStoreSelection(storeName) || storeName;
    if (input) input.value = canonical;
    this.updateCheckoutStoreChipHighlight(canonical);
    SoundEngine.playTick();
    if (window.FirebaseSync && typeof FirebaseSync.pushToCloud === 'function') {
      FirebaseSync.pushToCloud(true);
    }
  },

  syncActiveStoreSelection(storeName) {
    const trimmed = String(storeName || '').trim();
    if (!trimmed || trimmed === '__ADD_NEW__') return '';
    const storeSelect = document.getElementById('select-store-location');
    const isCustom = this.isCustomStore(trimmed);
    let canonical = trimmed;

    if (storeSelect) {
      canonical = this.ensureStoreOption(storeSelect, trimmed) || trimmed;
      storeSelect.value = canonical;
      const btnDeleteCustom = document.getElementById('btn-delete-custom-store');
      if (btnDeleteCustom) {
        btnDeleteCustom.style.display = this.isCustomStore(canonical) ? 'inline-flex' : 'none';
      }
    }

    if (this.isCustomStore(canonical)) {
      let list = [];
      try {
        list = JSON.parse(localStorage.getItem('sg_custom_stores') || '[]');
        if (!Array.isArray(list)) list = [];
      } catch (e) {
        list = [];
      }
      if (!list.some(item => String(item).toLowerCase() === canonical.toLowerCase())) {
        list.push(canonical);
        localStorage.setItem('sg_custom_stores', JSON.stringify(list));
      }
    }

    localStorage.setItem('sg_active_store', canonical);
    return canonical;
  },

  processCheckout() {
    const activeStore = localStorage.getItem('sg_active_store') || this.DEFAULT_STORES[0];
    const storeInput = document.getElementById('checkout-store-name');
    const storeName = storeInput && storeInput.value.trim() ? storeInput.value.trim() : activeStore;

    this.syncActiveStoreSelection(storeName);
    const session = ShoppingHistory.finishCurrentShopping(storeName);
    this.closeCheckoutModal();

    if (session) {
      SoundEngine.playSuccessChime();
      this.showToast(`Belanja disimpan! Total: ${this.formatRupiah(session.totalSpent)}`);
      this.renderCart();
      this.switchTab('view-riwayat');
    }
  },

  // Render Riwayat Transaksi (F-06)
  renderHistory() {
    const container = document.getElementById('history-items-list');
    const badge = document.getElementById('history-count-badge');
    const historyList = ShoppingHistory.getHistory();

    if (badge) badge.textContent = `${historyList.length} Transaksi`;
    this.updateStats();
    if (!container) return;

    if (historyList.length === 0) {
      container.classList.add('is-empty');
      container.innerHTML = `
        <div class="empty-cart-card" style="width: 100%; max-width: 460px; margin: 20px auto; grid-column: 1 / -1;">
          <img src="icons/app-logo.png?v=10.0" alt="Smart Grocery Logo" class="empty-cart-logo">
          <div class="empty-cart-title">Belum Ada Riwayat Belanja</div>
          <div class="empty-cart-subtitle">
            Selesaikan belanja di toko untuk menyimpan riwayat dan acuan harga.
          </div>
          <button type="button" class="empty-cart-btn" onclick="App.switchTab('view-belanja')">
            <i data-lucide="shopping-cart"></i>
            <span>Mulai Belanja</span>
          </button>
          <div class="empty-cart-hint">
            <i data-lucide="receipt" style="width: 13px; height: 13px;"></i>
            <span>Tersimpan otomatis saat "Selesai Belanja"</span>
          </div>
        </div>
      `;
      this.initLucideIcons();
      return;
    }

    container.classList.remove('is-empty');
    container.innerHTML = '';
    historyList.forEach((session) => {
      const card = document.createElement('div');
      const hasBudgetCap = typeof session.budgetCap === 'number' && isFinite(session.budgetCap) && session.budgetCap > 0;
      const isOverBudget = Boolean(session.isOverBudget);
      const overAmount = Math.max(0, Math.round(session.overBudgetAmount || (hasBudgetCap ? Math.max(0, session.totalSpent - session.budgetCap) : 0)));

      card.className = 'history-card' + (isOverBudget ? ' is-overbudget' : '');

      const budgetStatusHtml = isOverBudget
        ? `<div class="value" style="color: var(--color-danger-light);">Overbudget</div>`
        : (hasBudgetCap
          ? `<div class="value" style="color: var(--color-safe-light);">Sesuai Anggaran</div><div class="history-meta-sub">Limit ${this.formatRupiah(session.budgetCap)}</div>`
          : `<div class="value" style="color: var(--color-safe-light);">Tercatat</div>`);

      const overbudgetBannerHtml = isOverBudget
        ? `
          <div class="history-overbudget-info">
            <div class="history-overbudget-head">
              <i data-lucide="alert-octagon" style="width: 15px; height: 15px; flex-shrink: 0;"></i>
              <span>Melebihi Anggaran Awal${overAmount > 0 ? ` (+${this.formatRupiah(overAmount)})` : ''}</span>
            </div>
            ${hasBudgetCap ? `<div class="history-overbudget-sub">Anggaran awal: <strong>${this.formatRupiah(session.budgetCap)}</strong> &bull; Total belanja: <strong>${this.formatRupiah(session.totalSpent)}</strong></div>` : ''}
          </div>
        `
        : '';

      // Items list accordion HTML
      let itemsHtml = '';
      session.items.forEach(it => {
        const cat = GroceryEngine.CATEGORIES[it.category] || GroceryEngine.CATEGORIES.others;
        itemsHtml += `
          <div class="history-item-row">
            <div style="display: flex; align-items: center; gap: 8px;">
              <span style="font-size: 15px;">${cat.icon}</span>
              <div>
                <span style="font-weight: 700; color: var(--text-main); font-size: 13px;">${it.name}</span>
                <span style="font-size: 11px; color: var(--text-muted); display: block;">${it.qty} ${it.unit || 'pcs'} @ ${this.formatRupiah(it.unitPrice)}</span>
              </div>
            </div>
            <div style="font-weight: 700; color: var(--text-main); font-size: 13px; text-align: right;">${this.formatRupiah(it.finalPrice)}</div>
          </div>
        `;
      });

      card.innerHTML = `
        <div class="history-card-header">
          <div class="history-store-group">
            <div class="history-store">${session.storeName}</div>
            <div class="history-date">
              <i data-lucide="calendar" style="width: 12px; height: 12px; display: inline-block; vertical-align: -1px; margin-right: 4px;"></i>
              ${session.dateFormatted}
            </div>
          </div>
          <div class="history-spent-group">
            <div class="history-total-spent">${this.formatRupiah(session.totalSpent)}</div>
            ${session.totalSavings > 0 ? `<div class="history-total-saved">Hemat ${this.formatRupiah(session.totalSavings)}</div>` : ''}
          </div>
        </div>

        <div class="history-meta-row">
          <div class="history-meta-item">
            <div class="label">Total Barang</div>
            <div class="value">${session.itemCount || session.items.length} item</div>
          </div>
          <div class="history-meta-item">
            <div class="label">Status Anggaran</div>
            ${budgetStatusHtml}
          </div>
        </div>
        ${overbudgetBannerHtml}

        <!-- Accordion Toggle Barang Belanja -->
        <div class="history-items-accordion">
          <button type="button" class="history-accordion-toggle" onclick="App.toggleHistoryDetails('hist-detail-${session.id}')">
            <div class="toggle-left">
              <i data-lucide="shopping-bag" style="width: 14px; height: 14px; color: var(--color-safe-light);"></i>
              <span>Detail ${session.items.length} Barang</span>
            </div>
            <i data-lucide="chevron-down" id="chevron-hist-detail-${session.id}" style="width: 14px; height: 14px; transition: transform 0.2s ease;"></i>
          </button>
          <div id="hist-detail-${session.id}" class="history-items-detail" style="display: none;">
            ${itemsHtml}
          </div>
        </div>

        <div class="history-card-actions">
          <button type="button" class="btn-history-action btn-history-clone" onclick="App.cloneHistoryToCart('${session.id}')" title="Salin semua barang ke keranjang belanja saat ini">
            <i data-lucide="copy" style="width: 14px; height: 14px;"></i>
            <span>Salin ke Troli</span>
          </button>
          <button type="button" class="btn-history-action btn-history-delete" onclick="App.deleteHistorySession('${session.id}')" title="Hapus Riwayat">
            <i data-lucide="trash-2" style="width: 14px; height: 14px;"></i>
            <span>Hapus Riwayat</span>
          </button>
        </div>
      `;

      container.appendChild(card);
    });

    this.initLucideIcons();
  },

  toggleHistoryDetails(elemId) {
    const el = document.getElementById(elemId);
    if (!el) return;
    const isHidden = el.style.display === 'none';
    el.style.display = isHidden ? 'block' : 'none';
    const chevron = document.getElementById(`chevron-${elemId}`);
    if (chevron) {
      chevron.style.transform = isHidden ? 'rotate(180deg)' : 'rotate(0deg)';
    }
  },

  cloneHistoryToCart(sessionId) {
    const ok = ShoppingHistory.cloneSessionToCart(sessionId);
    if (ok) {
      SoundEngine.playScanBeep();
      this.showToast('Barang riwayat berhasil disalin ke troli!');
      this.renderCart();
      this.switchTab('view-belanja');
    }
  },

  deleteHistorySession(sessionId) {
    this.openConfirmModal({
      title: 'Hapus Arsip Riwayat?',
      message: 'Catatan transaksi belanja ini akan dihapus permanen dari riwayat.',
      confirmText: 'Ya, Hapus',
      icon: 'trash-2',
      onConfirm: () => {
        ShoppingHistory.deleteSession(sessionId);
        this.renderHistory();
        this.updateStats();
        SoundEngine.playTick();
        this.showToast('Riwayat dihapus');
      }
    });
  },

  // =========================================================================
  // KATALOG ACUAN & STATISTIK (F-04, F-05, F-06)
  // =========================================================================
  activeCatalogSection: 1,

  renderCatalog(filterQuery) {
    const container = document.getElementById('catalog-list-container');
    const badge = document.getElementById('catalog-count-badge');
    const sections = PriceComparator.getCatalogSections();
    const totalItems = sections.reduce((sum, sec) => sum + sec.items.length, 0);
    const q = filterQuery && filterQuery.trim() !== '' ? filterQuery.toLowerCase().trim() : '';

    if (!container) return;

    const createItemRow = (item) => {
      const cat = GroceryEngine.CATEGORIES[item.category] || GroceryEngine.CATEGORIES.others;
      const row = document.createElement('div');
      row.className = 'catalog-item-row';
      row.innerHTML = `
        <div style="min-width: 0; flex: 1;">
          <div class="catalog-item-name">${cat.icon} ${item.name}</div>
          <div class="catalog-item-cat">Satuan: ${item.unit || 'pcs'} &bull; ${item.lastUpdated || 'Bulan Lalu'}</div>
        </div>
        <div class="catalog-item-price">${this.formatRupiah(item.prevPrice)}</div>
      `;
      return row;
    };

    if (totalItems === 0) {
      if (badge) badge.textContent = '0 Produk';
      container.innerHTML = `<div style="text-align: center; color: var(--text-muted); padding: 14px; font-size: 13px;">Belum ada data katalog acuan.</div>`;
      return;
    }

    container.innerHTML = '';

    // Mode pencarian: cari lintas semua section & tampilkan terkelompok per section
    if (q) {
      let matchedTotal = 0;
      sections.forEach(sec => {
        const matched = sec.items.filter(item => item.name.toLowerCase().includes(q));
        if (matched.length === 0) return;
        matchedTotal += matched.length;

        const block = document.createElement('div');
        block.className = 'catalog-section-block';
        block.innerHTML = `
          <div class="catalog-section-header">
            <span>${sec.title}</span>
            <span class="catalog-section-count">${matched.length} cocok</span>
          </div>
        `;
        matched.forEach(item => block.appendChild(createItemRow(item)));
        container.appendChild(block);
      });

      if (badge) badge.textContent = `${matchedTotal} Cocok`;
      if (matchedTotal === 0) {
        container.innerHTML = `<div style="text-align: center; color: var(--text-muted); padding: 14px; font-size: 13px;">Tidak ada barang yang cocok.</div>`;
      }
      return;
    }

    if (badge) badge.textContent = `${totalItems} Produk • ${sections.length} Bagian`;

    if (this.activeCatalogSection < 1 || this.activeCatalogSection > sections.length) {
      this.activeCatalogSection = 1;
    }

    // Tab selector antar section (maks 15 item per section)
    const tabsWrap = document.createElement('div');
    tabsWrap.className = 'catalog-section-tabs';
    sections.forEach(sec => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'catalog-section-tab' + (sec.index === this.activeCatalogSection ? ' active' : '');
      btn.innerHTML = `<span>${sec.title}</span><span class="tab-count">${sec.items.length}/${sec.max}</span>`;
      btn.addEventListener('click', () => {
        this.activeCatalogSection = sec.index;
        SoundEngine.playTick();
        this.renderCatalog();
      });
      tabsWrap.appendChild(btn);
    });
    container.appendChild(tabsWrap);

    const activeSec = sections[this.activeCatalogSection - 1];
    const block = document.createElement('div');
    block.className = 'catalog-section-block';
    block.innerHTML = `
      <div class="catalog-section-header">
        <span>${activeSec.title}</span>
        <span class="catalog-section-count">${activeSec.items.length} / ${activeSec.max} item</span>
      </div>
    `;
    activeSec.items.forEach(item => block.appendChild(createItemRow(item)));
    container.appendChild(block);
  },

  updateStats() {
    const historyList = ShoppingHistory.getHistory();
    const statAvg = document.getElementById('stat-avg-spent');
    const statSaved = document.getElementById('stat-total-saved');
    const statsGrid = (statAvg && statAvg.closest('.budget-stats-grid')) || document.querySelector('.budget-stats-grid');

    if (historyList.length === 0) {
      if (statAvg) statAvg.textContent = 'Rp 0';
      if (statSaved) statSaved.textContent = 'Rp 0';
      if (statsGrid) statsGrid.classList.remove('is-stacked');
      return;
    }

    let totalSpent = 0;
    let totalSaved = 0;
    historyList.forEach(s => {
      totalSpent += s.totalSpent;
      totalSaved += (s.totalSavings || 0);
    });

    const avg = totalSpent / historyList.length;
    const avgStr = this.formatRupiah(avg);
    const savedStr = this.formatRupiah(totalSaved);

    if (statAvg) statAvg.textContent = avgStr;
    if (statSaved) statSaved.textContent = savedStr;
    if (statsGrid) {
      statsGrid.classList.toggle('is-stacked', avgStr.length > 13 || savedStr.length > 13);
    }
  },

  // Toast Notification (Menyesuaikan Tema Dinamis)
  showToast(message, type = 'info') {
    const toast = document.getElementById('toast-notice');
    const text = document.getElementById('toast-text');
    const icon = document.getElementById('toast-icon');

    if (!toast || !text) return;

    text.innerHTML = message;
    toast.className = 'toast-notice show' + (type === 'error' ? ' error' : '');

    if (icon) {
      icon.setAttribute('data-lucide', type === 'error' ? 'alert-triangle' : 'check');
      this.initLucideIcons();
    }

    clearTimeout(this.toastTimeout);
    this.toastTimeout = setTimeout(() => {
      toast.classList.remove('show');
    }, 2500);
  },

  // Pastikan opsi lokasi toko ada di <select> sebelum item "+ Tambah Lokasi Baru..."
  ensureStoreOption(storeSelect, storeName) {
    if (!storeSelect || !storeName) return null;
    const trimmed = storeName.trim();
    if (!trimmed || trimmed === '__ADD_NEW__') return null;

    const existing = Array.from(storeSelect.options).find(
      opt => opt.value !== '__ADD_NEW__' && opt.value.toLowerCase() === trimmed.toLowerCase()
    );
    if (existing) return existing.value;

    const option = document.createElement('option');
    option.value = trimmed;
    option.textContent = trimmed;
    const addNewOpt = storeSelect.querySelector('option[value="__ADD_NEW__"]');
    if (addNewOpt) {
      storeSelect.insertBefore(option, addNewOpt);
    } else {
      storeSelect.appendChild(option);
    }
    return trimmed;
  },

  // Sinkronkan ulang <select> lokasi toko dari localStorage (misal setelah Cloud Sync)
  syncStoreSelectFromStorage() {
    const storeSelect = document.getElementById('select-store-location');
    if (!storeSelect) return;

    const defaultStore = this.DEFAULT_STORES[0];
    const savedStore = localStorage.getItem('sg_active_store') || defaultStore;
    let customStores = [];
    try {
      customStores = JSON.parse(localStorage.getItem('sg_custom_stores') || '[]');
      if (!Array.isArray(customStores)) customStores = [];
    } catch (e) {
      customStores = [];
    }

    // Hapus opsi kustom lama yang sudah tidak ada di storage
    const validLower = new Set([
      ...this.DEFAULT_STORES.map(s => s.toLowerCase()),
      ...customStores.map(s => String(s).trim().toLowerCase()),
      String(savedStore).trim().toLowerCase()
    ]);
    Array.from(storeSelect.options).forEach(opt => {
      if (opt.value !== '__ADD_NEW__' && !validLower.has(opt.value.toLowerCase())) {
        opt.remove();
      }
    });

    customStores.forEach(s => this.ensureStoreOption(storeSelect, s));
    const activeVal = this.ensureStoreOption(storeSelect, savedStore) || defaultStore;
    storeSelect.value = activeVal;

    const btnDeleteCustom = document.getElementById('btn-delete-custom-store');
    if (btnDeleteCustom) {
      const isCustom = !this.DEFAULT_STORES.some(d => d.toLowerCase() === activeVal.toLowerCase());
      btnDeleteCustom.style.display = isCustom ? 'inline-flex' : 'none';
    }
  },

  syncSessionDateFromStorage() {
    const dateInput = document.getElementById('input-session-date');
    if (!dateInput) return;
    const savedDate = localStorage.getItem('sg_active_date');
    if (savedDate && dateInput.value !== savedDate) {
      dateInput.value = savedDate;
    }
  },

  syncThemeFromStorage() {
    let changed = false;
    try {
      const savedColor = localStorage.getItem('sg_theme_color');
      const savedMode = localStorage.getItem('sg_theme_mode');
      if (savedColor && this.THEME_CONFIG[savedColor] && savedColor !== this.currentThemeColor) {
        this.currentThemeColor = savedColor;
        changed = true;
      }
      if ((savedMode === 'light' || savedMode === 'dark') && savedMode !== this.currentThemeMode) {
        this.currentThemeMode = savedMode;
        changed = true;
      }
    } catch (e) { }
    if (changed) {
      this.applyTheme(false);
    }
  },

  refreshOpenModalsOnSync(changedFields = {}) {
    const totals = GroceryEngine.getCartTotals();
    const cap = BudgetSafetyCap.getCap();

    // Sinkronkan input limit anggaran di tab Anggaran bila tidak sedang diketik
    const capInput = document.getElementById('input-budget-cap');
    if (capInput && document.activeElement !== capInput) {
      capInput.value = cap;
    }

    // 1. Jika Modal Checkout sedang terbuka, perbarui live tanpa perlu tutup/refresh
    const checkoutModal = document.getElementById('modal-checkout');
    if (checkoutModal && checkoutModal.classList.contains('active')) {
      if (totals.items.length === 0) {
        this.closeCheckoutModal();
        this.showToast('Belanja telah diselesaikan dari perangkat lain', 'info');
      } else {
        const totalDisplay = document.getElementById('checkout-total-display');
        const savingsDisplay = document.getElementById('checkout-savings-display');
        const overbudgetNote = document.getElementById('checkout-overbudget-note');
        const storeInput = document.getElementById('checkout-store-name');
        const activeStore = localStorage.getItem('sg_active_store') || this.DEFAULT_STORES[0];

        if (totalDisplay) totalDisplay.textContent = this.formatRupiah(totals.totalExpenditure);
        if (savingsDisplay) {
          savingsDisplay.textContent = totals.totalSavings > 0
            ? `Kamu menghemat ${this.formatRupiah(totals.totalSavings)} berkat diskon!`
            : 'Semua barang tanpa promo diskon.';
        }
        if (overbudgetNote) {
          if (totals.totalExpenditure > cap) {
            const excess = Math.round(totals.totalExpenditure - cap);
            overbudgetNote.innerHTML = `<i data-lucide="alert-octagon" style="width: 14px; height: 14px; flex-shrink: 0;"></i><span>Melebihi anggaran awal (${this.formatRupiah(cap)}) sebesar +${this.formatRupiah(excess)}</span>`;
            overbudgetNote.style.display = 'flex';
          } else {
            overbudgetNote.style.display = 'none';
          }
        }
        if (storeInput && document.activeElement !== storeInput) {
          storeInput.value = activeStore;
        }
        this.renderCheckoutStoreChips(storeInput && storeInput.value.trim() ? storeInput.value.trim() : activeStore);
      }
    }

    // 2. Jika Popup Overbudget sedang terbuka, perbarui angka atau tutup bila sudah aman
    const overbudgetModal = document.getElementById('modal-overbudget-warning');
    if (overbudgetModal && overbudgetModal.classList.contains('active')) {
      if (totals.totalExpenditure <= cap) {
        overbudgetModal.classList.remove('active');
      } else {
        const excess = Math.round(totals.totalExpenditure - cap);
        const totalEl = document.getElementById('overbudget-modal-total');
        const capEl = document.getElementById('overbudget-modal-cap');
        const excessEl = document.getElementById('overbudget-modal-excess');
        if (totalEl) totalEl.textContent = this.formatRupiah(totals.totalExpenditure);
        if (capEl) capEl.textContent = this.formatRupiah(cap);
        if (excessEl) excessEl.textContent = `+${this.formatRupiah(excess)}`;
      }
    }
  },

  // Render ulang seluruh layar & modal terbuka dari localStorage (dipanggil oleh Cloud Snapshot & Cross-Tab Storage)
  syncAllFromStorage(opts = {}) {
    const changedFields = opts.changedFields || {};
    this.syncStoreSelectFromStorage();
    this.syncSessionDateFromStorage();
    this.syncThemeFromStorage();
    this.renderCart();
    this.renderSafetyCap();
    this.renderHistory();
    this.renderCatalog();
    this.updateStats();
    this.refreshOpenModalsOnSync(changedFields);
    this.initLucideIcons();
  },

  // Sinkronisasi instan antar tab/jendela pada browser yang sama (termasuk Mode Tamu / Offline)
  initCrossTabSync() {
    if (this._crossTabSyncBound) return;
    this._crossTabSyncBound = true;

    const WATCHED_KEYS = {
      sg_cart_items: 'cart',
      sg_budget_cap: 'budget',
      sg_shopping_history: 'history',
      sg_custom_stores: 'stores',
      sg_active_store: 'stores',
      sg_active_date: 'date',
      sg_benchmark_prices: 'catalog',
      sg_theme_color: 'theme',
      sg_theme_mode: 'theme'
    };

    window.addEventListener('storage', (e) => {
      if (!e.key || !WATCHED_KEYS[e.key]) return;
      const field = WATCHED_KEYS[e.key];
      this.syncAllFromStorage({ source: 'storage', changedFields: { [field]: true } });
    });
  },

  // Sesi Toko & Tanggal Aktif (SRS F-01 & F-06A)
  initSessionStoreAndDate() {
    const storeSelect = document.getElementById('select-store-location');
    const selectRow = document.getElementById('session-select-row');
    const btnDeleteCustom = document.getElementById('btn-delete-custom-store');
    const customWrap = document.getElementById('session-custom-store');
    const customInput = document.getElementById('input-custom-store');
    const btnSaveCustom = document.getElementById('btn-save-custom-store');
    const btnCancelCustom = document.getElementById('btn-cancel-custom-store');
    const dateInput = document.getElementById('input-session-date');

    const DEFAULT_STORES = this.DEFAULT_STORES;
    const defaultStore = DEFAULT_STORES[0];
    const savedStore = localStorage.getItem('sg_active_store') || defaultStore;

    // Default tanggal belanja saat ini (format YYYY-MM-DD)
    const todayStr = new Date().toISOString().split('T')[0];
    const savedDate = localStorage.getItem('sg_active_date') || todayStr;

    if (storeSelect) {
      const isCustomStore = (name) => {
        if (!name || name === '__ADD_NEW__') return false;
        return !DEFAULT_STORES.some(d => d.toLowerCase() === String(name).trim().toLowerCase());
      };

      const updateDeleteBtnVisibility = () => {
        if (!btnDeleteCustom) return;
        const show = isCustomStore(storeSelect.value);
        btnDeleteCustom.style.display = show ? 'inline-flex' : 'none';
        if (show) this.initLucideIcons();
      };

      let customStores = [];
      try {
        customStores = JSON.parse(localStorage.getItem('sg_custom_stores') || '[]');
      } catch (e) {
        customStores = [];
      }
      if (Array.isArray(customStores)) {
        customStores.forEach(s => this.ensureStoreOption(storeSelect, s));
      }
      const activeVal = this.ensureStoreOption(storeSelect, savedStore) || defaultStore;
      storeSelect.value = activeVal;
      updateDeleteBtnVisibility();

      const showSelectMode = () => {
        if (customWrap) customWrap.style.display = 'none';
        if (selectRow) selectRow.style.display = 'flex';
        else storeSelect.style.display = '';
        updateDeleteBtnVisibility();
      };

      const saveCustomStore = () => {
        const raw = customInput ? customInput.value.trim() : '';
        if (!raw) {
          this.showToast('Masukkan nama lokasi toko terlebih dahulu!', 'error');
          if (customInput) customInput.focus();
          return;
        }
        const canonical = this.ensureStoreOption(storeSelect, raw);
        if (!canonical) return;

        let list = [];
        try {
          list = JSON.parse(localStorage.getItem('sg_custom_stores') || '[]');
          if (!Array.isArray(list)) list = [];
        } catch (e) {
          list = [];
        }
        if (isCustomStore(canonical) && !list.some(item => String(item).toLowerCase() === canonical.toLowerCase())) {
          list.push(canonical);
          localStorage.setItem('sg_custom_stores', JSON.stringify(list));
        }

        storeSelect.value = canonical;
        localStorage.setItem('sg_active_store', canonical);
        showSelectMode();
        if (window.SoundEngine) SoundEngine.playTick();
        this.showToast(`Lokasi baru disimpan: <strong>${canonical}</strong>`);
        if (window.FirebaseSync && typeof FirebaseSync.pushToCloud === 'function') {
          FirebaseSync.pushToCloud();
        }
      };

      const deleteCurrentCustomStore = () => {
        const target = storeSelect.value;
        if (!isCustomStore(target)) return;

        this.openConfirmModal({
          title: 'Hapus Lokasi Toko?',
          message: `Lokasi "${target}" akan dihapus dari daftar pilihan toko.`,
          confirmText: 'Ya, Hapus',
          icon: 'trash-2',
          onConfirm: () => {
            let list = [];
            try {
              list = JSON.parse(localStorage.getItem('sg_custom_stores') || '[]');
              if (!Array.isArray(list)) list = [];
            } catch (e) {
              list = [];
            }
            list = list.filter(item => String(item).toLowerCase() !== target.toLowerCase());
            localStorage.setItem('sg_custom_stores', JSON.stringify(list));

            const optToRemove = Array.from(storeSelect.options).find(
              opt => opt.value !== '__ADD_NEW__' && opt.value.toLowerCase() === target.toLowerCase()
            );
            if (optToRemove) optToRemove.remove();

            storeSelect.value = defaultStore;
            localStorage.setItem('sg_active_store', defaultStore);
            updateDeleteBtnVisibility();

            if (window.SoundEngine) SoundEngine.playTick();
            this.showToast(`Lokasi dihapus: <strong>${target}</strong>`);
            if (window.FirebaseSync && typeof FirebaseSync.pushToCloud === 'function') {
              FirebaseSync.pushToCloud();
            }
          }
        });
      };

      const cancelCustomStore = () => {
        storeSelect.value = localStorage.getItem('sg_active_store') || defaultStore;
        showSelectMode();
      };

      storeSelect.addEventListener('change', (e) => {
        const val = e.target.value;
        if (val === '__ADD_NEW__') {
          if (selectRow) selectRow.style.display = 'none';
          else storeSelect.style.display = 'none';
          if (customWrap) customWrap.style.display = 'flex';
          if (customInput) {
            customInput.value = '';
            customInput.focus();
          }
          this.initLucideIcons();
          return;
        }
        localStorage.setItem('sg_active_store', val);
        updateDeleteBtnVisibility();
        this.showToast(`Lokasi toko: <strong>${val}</strong>`);
        if (window.FirebaseSync && typeof FirebaseSync.pushToCloud === 'function') {
          FirebaseSync.pushToCloud();
        }
      });

      if (btnDeleteCustom) btnDeleteCustom.addEventListener('click', deleteCurrentCustomStore);
      if (btnSaveCustom) btnSaveCustom.addEventListener('click', saveCustomStore);
      if (btnCancelCustom) btnCancelCustom.addEventListener('click', cancelCustomStore);
      if (customInput) {
        customInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            saveCustomStore();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            cancelCustomStore();
          }
        });
      }
    }

    if (dateInput) {
      dateInput.value = savedDate;
      dateInput.addEventListener('change', (e) => {
        const val = e.target.value;
        localStorage.setItem('sg_active_date', val);
        this.showToast(`Tanggal transaksi: <strong>${val}</strong>`);
        if (window.FirebaseSync && typeof FirebaseSync.pushToCloud === 'function') {
          FirebaseSync.pushToCloud();
        }
      });
    }
  },

  // Modal Konfirmasi In-App Aman (SRS F-06A & UX Non-blocking)
  confirmCallback: null,

  openConfirmModal({ title, message, confirmText = 'Ya, Lanjutkan', icon = 'trash-2', onConfirm } = {}) {
    const modal = document.getElementById('modal-confirm-clear');
    const titleEl = document.getElementById('confirm-modal-title');
    const msgEl = document.getElementById('confirm-modal-message');
    const btnEl = document.getElementById('btn-confirm-proceed');
    const iconEl = document.getElementById('confirm-modal-icon');

    if (titleEl && title) titleEl.textContent = title;
    if (msgEl && message) msgEl.textContent = message;
    if (btnEl) btnEl.textContent = confirmText;
    if (iconEl) iconEl.setAttribute('data-lucide', icon);

    this.confirmCallback = typeof onConfirm === 'function' ? onConfirm : null;

    if (modal) {
      if (!modal.dataset.backdropBound) {
        modal.addEventListener('click', (e) => {
          if (e.target === modal) this.closeConfirmClearModal();
        });
        modal.dataset.backdropBound = '1';
      }
      modal.classList.add('active');
      this.initLucideIcons();
    }
  },

  openConfirmClearModal() {
    this.openConfirmModal({
      title: 'Kosongkan Troli Belanja?',
      message: 'Seluruh daftar barang yang ada di troli saat ini akan dihapus permanen. Aksi ini tidak dapat dibatalkan.',
      confirmText: 'Ya, Kosongkan',
      icon: 'trash-2',
      onConfirm: () => this.executeClearCart()
    });
  },

  closeConfirmClearModal() {
    const modal = document.getElementById('modal-confirm-clear');
    if (modal) modal.classList.remove('active');
    this.confirmCallback = null;
  },

  async executeConfirmAction() {
    const cb = this.confirmCallback;
    this.closeConfirmClearModal();
    if (typeof cb === 'function') {
      await cb();
    }
  },

  executeClearCart() {
    GroceryEngine.clearCart();
    this.renderCart();
    this.showToast('Seluruh isi troli berhasil dikosongkan!');
    SoundEngine.playTick();
  }
};

// Expose globally
window.App = App;

// Jalankan ketika DOM sudah siap
document.addEventListener('DOMContentLoaded', () => {
  App.init();
});
