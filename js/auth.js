/**
 * SMART GROCERY - Separated Authentication Screen Controller
 * Mengelola layar Login / Daftar / Verifikasi Email secara terpisah di awal
 * sebelum pengguna masuk ke shell utama aplikasi (#mobile-frame).
 */

const AuthUI = {
  initialized: false,
  isRegisterMode: false,
  emailResendTimer: null,
  emailResendCountdown: 60,
  autoVerifyInterval: null,

  init() {
    if (this.initialized) return;
    this.initialized = true;

    this.bindEvents();
    this.updateGateView();

    // Fallback aman jika Firebase SDK lambat / offline agar layar tidak terjebak di splash
    setTimeout(() => {
      if (window.FirebaseSync && !FirebaseSync.authStateResolved) {
        console.warn('[AuthUI] Timeout menunggu Firebase Auth; membuka tampilan sesuai status lokal.');
        FirebaseSync.authStateResolved = true;
        this.updateGateView();
      }
    }, 2500);
  },

  // Tampilkan atau sembunyikan Boot Splash, Auth Screen, dan Main App Frame
  updateGateView() {
    const bootSplash = document.getElementById('app-boot-splash');
    const authScreen = document.getElementById('auth-screen');
    const mobileFrame = document.getElementById('mobile-frame');
    const authResolved = window.FirebaseSync ? Boolean(FirebaseSync.authStateResolved) : true;

    if (!authResolved) {
      if (bootSplash) bootSplash.style.display = 'flex';
      if (authScreen) authScreen.style.display = 'none';
      if (mobileFrame) mobileFrame.style.display = 'none';
      return;
    }

    if (bootSplash) bootSplash.style.display = 'none';

    const currentUser = window.FirebaseSync ? FirebaseSync.currentUser : null;
    const isGuestUnlocked = sessionStorage.getItem('sg_guest_unlocked') === 'true';

    if (currentUser || isGuestUnlocked) {
      this.stopAutoVerifyPolling();
      if (authScreen) authScreen.style.display = 'none';
      if (mobileFrame) mobileFrame.style.display = 'flex';

      const fabBtn = document.getElementById('fab-add-grocery');
      if (fabBtn && window.App) {
        fabBtn.style.display = App.activeTab === 'view-belanja' ? 'flex' : 'none';
      }

      const safetyCapWidget = document.getElementById('safety-cap-widget');
      if (safetyCapWidget) {
        safetyCapWidget.style.display = 'block';
      }

      if (window.App && typeof App.renderSafetyCap === 'function') {
        App.renderSafetyCap();
      }
    } else {
      if (mobileFrame) mobileFrame.style.display = 'none';
      if (authScreen) authScreen.style.display = 'flex';

      // Tutup modal aplikasi bila sebelumnya terbuka saat logout / ganti ke login
      if (window.App && typeof App.closeCloudSyncModal === 'function') {
        App.closeCloudSyncModal();
      }

      const stepForm = document.getElementById('auth-step-form');
      const stepVerify = document.getElementById('auth-step-verify');
      const pending = window.FirebaseSync && FirebaseSync.pendingEmailVerification;

      if (stepForm && stepVerify) {
        if (pending) {
          stepForm.style.display = 'none';
          stepVerify.style.display = 'block';
          const targetEmail = document.getElementById('auth-verify-target-email');
          if (targetEmail && pending.email) {
            targetEmail.textContent = pending.email;
          }
          this.startAutoVerifyPolling();
        } else {
          stepForm.style.display = 'block';
          stepVerify.style.display = 'none';
          this.stopAutoVerifyPolling();
        }
      }
    }

    if (window.App && typeof App.initLucideIcons === 'function') {
      App.initLucideIcons();
    }
  },

  continueAsGuest() {
    sessionStorage.setItem('sg_guest_unlocked', 'true');
    this.updateGateView();
    if (window.FirebaseSync) {
      FirebaseSync.updateAuthUI(null);
    }
    if (window.SoundEngine) SoundEngine.playTick();
    if (window.App) {
      App.showToast('Mode Tamu Aktif: Data belanja tersimpan lokal di perangkat ini');
    }
  },

  goToLogin() {
    sessionStorage.removeItem('sg_guest_unlocked');
    if (window.App && typeof App.closeCloudSyncModal === 'function') {
      App.closeCloudSyncModal();
    }
    this.setAuthMode(false);
    this.hideAlert();
    this.updateGateView();
    const authScreen = document.getElementById('auth-screen');
    if (authScreen) authScreen.scrollTop = 0;
    if (window.SoundEngine) SoundEngine.playTick();
  },

  setAuthMode(registerMode) {
    this.isRegisterMode = Boolean(registerMode);
    this.hideAlert();

    const titleEl = document.getElementById('auth-screen-title');
    const subtitleEl = document.getElementById('auth-screen-subtitle');
    const submitTextEl = document.getElementById('btn-email-submit-text');
    const submitIconEl = document.getElementById('btn-email-icon');
    const modeDescEl = document.getElementById('auth-mode-desc');
    const switchBtn = document.getElementById('btn-switch-auth-mode');
    const passwordInput = document.getElementById('auth-password-input');

    if (this.isRegisterMode) {
      if (titleEl) titleEl.textContent = 'Buat Akun Smart Grocery';
      if (subtitleEl) subtitleEl.textContent = 'Daftar akun agar data belanja aman di Cloud.';
      if (submitTextEl) submitTextEl.textContent = 'Daftar Akun Baru';
      if (submitIconEl) submitIconEl.setAttribute('data-lucide', 'user-plus');
      if (modeDescEl) modeDescEl.textContent = 'Sudah punya akun?';
      if (switchBtn) switchBtn.textContent = 'Masuk di sini';
      if (passwordInput) passwordInput.setAttribute('autocomplete', 'new-password');
    } else {
      if (titleEl) titleEl.textContent = 'Masuk ke Smart Grocery';
      if (subtitleEl) subtitleEl.textContent = 'Simpan & sinkronkan troli belanja di Cloud.';
      if (submitTextEl) submitTextEl.textContent = 'Masuk dengan Email';
      if (submitIconEl) submitIconEl.setAttribute('data-lucide', 'log-in');
      if (modeDescEl) modeDescEl.textContent = 'Belum punya akun?';
      if (switchBtn) switchBtn.textContent = 'Daftar Akun Baru';
      if (passwordInput) passwordInput.setAttribute('autocomplete', 'current-password');
    }

    if (window.App && typeof App.initLucideIcons === 'function') {
      App.initLucideIcons();
    }
  },

  hideAlert() {
    const alertBox = document.getElementById('auth-error-alert');
    const actionsBox = document.getElementById('auth-error-actions');
    if (alertBox) {
      alertBox.style.display = 'none';
      alertBox.className = 'auth-alert-box';
    }
    if (actionsBox) actionsBox.style.display = 'none';
  },

  showAlert(message, { type = 'error', showSwitch = false, showReset = false } = {}) {
    const alertBox = document.getElementById('auth-error-alert');
    const alertText = document.getElementById('auth-error-text');
    const alertIcon = document.getElementById('auth-error-icon');
    const actionsBox = document.getElementById('auth-error-actions');
    const btnSwitch = document.getElementById('btn-alert-switch-mode');
    const btnReset = document.getElementById('btn-alert-reset-pwd');

    if (!alertBox || !alertText) return;

    alertBox.className = type === 'success' ? 'auth-alert-box state-success' : 'auth-alert-box';
    alertText.textContent = message;
    if (alertIcon) {
      alertIcon.setAttribute('data-lucide', type === 'success' ? 'check-circle' : 'alert-circle');
    }
    alertBox.style.display = 'block';

    if (actionsBox) {
      const hasActions = showSwitch || showReset;
      actionsBox.style.display = hasActions ? 'flex' : 'none';
      if (btnSwitch) {
        btnSwitch.style.display = showSwitch ? 'inline-block' : 'none';
        btnSwitch.textContent = this.isRegisterMode ? 'Beralih ke Masuk' : 'Beralih ke Daftar';
      }
      if (btnReset) {
        btnReset.style.display = showReset ? 'inline-block' : 'none';
      }
    }

    if (window.App && typeof App.initLucideIcons === 'function') {
      App.initLucideIcons();
    }
  },

  showVerifyStep(email) {
    const stepForm = document.getElementById('auth-step-form');
    const stepVerify = document.getElementById('auth-step-verify');
    const targetEmail = document.getElementById('auth-verify-target-email');
    const statusBox = document.getElementById('auth-verify-status-box');
    const statusText = document.getElementById('auth-verify-status-text');

    if (stepForm) stepForm.style.display = 'none';
    if (stepVerify) stepVerify.style.display = 'block';
    if (targetEmail) targetEmail.textContent = email;

    if (statusBox && statusText) {
      statusBox.className = 'auth-alert-box state-info';
      statusText.textContent = 'Menunggu Anda mengklik tautan di email...';
    }

    this.startEmailResendTimer();
    this.startAutoVerifyPolling();
  },

  resetToFormStep() {
    this.stopAutoVerifyPolling();
    const stepForm = document.getElementById('auth-step-form');
    const stepVerify = document.getElementById('auth-step-verify');
    const inputPassword = document.getElementById('auth-password-input');

    if (stepForm) stepForm.style.display = 'block';
    if (stepVerify) stepVerify.style.display = 'none';
    if (inputPassword) inputPassword.value = '';
  },

  startAutoVerifyPolling() {
    this.stopAutoVerifyPolling();
    this.autoVerifyInterval = setInterval(async () => {
      if (!window.FirebaseSync || !FirebaseSync.pendingEmailVerification) {
        this.stopAutoVerifyPolling();
        return;
      }
      try {
        const isVerified = await FirebaseSync.checkEmailVerificationStatus();
        if (isVerified) {
          this.handleVerificationVerified();
        }
      } catch (e) {
        console.warn('[AuthUI] Polling verification check notice:', e);
      }
    }, 2500);
  },

  stopAutoVerifyPolling() {
    if (this.autoVerifyInterval) {
      clearInterval(this.autoVerifyInterval);
      this.autoVerifyInterval = null;
    }
  },

  startEmailResendTimer() {
    if (this.emailResendTimer) clearInterval(this.emailResendTimer);
    this.emailResendCountdown = 60;
    const btnResend = document.getElementById('btn-resend-otp');
    const btnResendText = document.getElementById('btn-resend-otp-text');

    if (btnResend && btnResendText) {
      btnResend.disabled = true;
      btnResendText.textContent = `Kirim Ulang Email (${this.emailResendCountdown}s)`;
      this.emailResendTimer = setInterval(() => {
        this.emailResendCountdown--;
        if (this.emailResendCountdown <= 0) {
          clearInterval(this.emailResendTimer);
          this.emailResendTimer = null;
          btnResend.disabled = false;
          btnResendText.textContent = 'Kirim Ulang Email';
        } else {
          btnResendText.textContent = `Kirim Ulang Email (${this.emailResendCountdown}s)`;
        }
      }, 1000);
    }
  },

  handleVerificationVerified() {
    this.stopAutoVerifyPolling();
    if (this.emailResendTimer) {
      clearInterval(this.emailResendTimer);
      this.emailResendTimer = null;
    }
    if (window.SoundEngine) SoundEngine.playSuccessChime();
    this.resetToFormStep();
    this.updateGateView();
  },

  async checkVerificationNow() {
    const stepVerify = document.getElementById('auth-step-verify');
    if (!stepVerify || stepVerify.style.display === 'none' || !window.FirebaseSync) return;
    if (!FirebaseSync.pendingEmailVerification && !FirebaseSync.pendingEmailUser) return;

    const isVerified = await FirebaseSync.checkEmailVerificationStatus();
    if (isVerified) {
      this.handleVerificationVerified();
    }
  },

  bindEvents() {
    const btnGoogleLogin = document.getElementById('btn-google-login');
    const emailForm = document.getElementById('auth-email-form');
    const inputEmail = document.getElementById('auth-email-input');
    const inputPassword = document.getElementById('auth-password-input');
    const btnTogglePwd = document.getElementById('btn-toggle-pwd');
    const btnForgotPassword = document.getElementById('btn-forgot-password');
    const btnEmailSubmit = document.getElementById('btn-email-submit');
    const btnEmailSubmitText = document.getElementById('btn-email-submit-text');
    const btnSwitchAuthMode = document.getElementById('btn-switch-auth-mode');
    const btnAlertSwitchMode = document.getElementById('btn-alert-switch-mode');
    const btnAlertResetPwd = document.getElementById('btn-alert-reset-pwd');

    const btnCheckVerifyLink = document.getElementById('btn-check-verify-link');
    const btnCheckVerifyText = document.getElementById('btn-check-verify-text');
    const btnResendOtp = document.getElementById('btn-resend-otp');
    const btnCancelVerify = document.getElementById('btn-cancel-verify');
    const verifyStatusBox = document.getElementById('auth-verify-status-box');
    const verifyStatusText = document.getElementById('auth-verify-status-text');

    const btnGateGuest = document.getElementById('btn-gate-guest');
    const btnGateGuide = document.getElementById('btn-gate-guide');
    const btnAuthTheme = document.getElementById('btn-auth-theme');
    const btnModalGoLogin = document.getElementById('btn-modal-go-login');
    const btnLogout = document.getElementById('btn-logout');

    // 1. Google Login
    if (btnGoogleLogin) {
      btnGoogleLogin.addEventListener('click', async () => {
        if (!window.FirebaseSync) return;
        this.hideAlert();
        btnGoogleLogin.disabled = true;
        const originalContent = btnGoogleLogin.innerHTML;
        btnGoogleLogin.innerHTML = '<span class="spinner-inline" style="border-top-color: #4285F4;"></span><span>Menghubungkan ke Google...</span>';

        try {
          await FirebaseSync.loginWithGoogle();
          if (window.SoundEngine) SoundEngine.playSuccessChime();
          this.updateGateView();
        } catch (err) {
          console.error('[AuthUI] Google login error:', err);
          if (err.code !== 'auth/popup-closed-by-user' && err.code !== 'auth/cancelled-popup-request') {
            const msg = `Gagal login Google: ${err.message}`;
            this.showAlert(msg);
            if (window.App) App.showToast(msg, 'error');
            if (window.SoundEngine) SoundEngine.playAlertBeep();
          }
        } finally {
          btnGoogleLogin.disabled = false;
          btnGoogleLogin.innerHTML = originalContent;
        }
      });
    }

    // 2. Toggle Show/Hide Password
    if (btnTogglePwd && inputPassword) {
      btnTogglePwd.addEventListener('click', () => {
        const isPassword = inputPassword.type === 'password';
        inputPassword.type = isPassword ? 'text' : 'password';
        btnTogglePwd.innerHTML = isPassword
          ? '<i data-lucide="eye-off" style="width: 15px; height: 15px;"></i>'
          : '<i data-lucide="eye" style="width: 15px; height: 15px;"></i>';
        if (window.App && typeof App.initLucideIcons === 'function') App.initLucideIcons();
      });
    }

    // 3. Switch Login <-> Register Mode
    if (btnSwitchAuthMode) {
      btnSwitchAuthMode.addEventListener('click', () => {
        this.setAuthMode(!this.isRegisterMode);
        if (window.SoundEngine) SoundEngine.playTick();
      });
    }

    if (btnAlertSwitchMode) {
      btnAlertSwitchMode.addEventListener('click', () => {
        this.setAuthMode(!this.isRegisterMode);
        if (window.SoundEngine) SoundEngine.playTick();
      });
    }

    // 4. Forgot / Reset Password
    const handlePasswordReset = async () => {
      if (!window.FirebaseSync) return;
      const email = (inputEmail ? inputEmail.value : '').trim();
      if (!email || !email.includes('@') || !email.includes('.')) {
        this.showAlert('Silakan ketikkan alamat email Anda pada kotak di atas terlebih dahulu.');
        if (inputEmail) inputEmail.focus();
        if (window.SoundEngine) SoundEngine.playAlertBeep();
        return;
      }

      try {
        await FirebaseSync.sendPasswordReset(email);
        if (window.SoundEngine) SoundEngine.playSuccessChime();
        this.showAlert(
          `Tautan pengaturan kata sandi telah dikirim ke ${email}. Buka email Anda untuk mengatur sandi baru, lalu kembali ke sini untuk masuk.`,
          { type: 'success' }
        );
        if (window.App) App.showToast(`Tautan reset sandi dikirim ke ${email}`, 'success');
      } catch (err) {
        console.error('[AuthUI] Password reset error:', err);
        this.showAlert(`Gagal mengirim reset sandi: ${err.message}`);
        if (window.SoundEngine) SoundEngine.playAlertBeep();
      }
    };

    if (btnForgotPassword) btnForgotPassword.addEventListener('click', handlePasswordReset);
    if (btnAlertResetPwd) btnAlertResetPwd.addEventListener('click', handlePasswordReset);

    // 5. Email & Password Form Submit
    const handleEmailSubmit = async () => {
      if (!window.FirebaseSync) return;
      const email = (inputEmail ? inputEmail.value : '').trim();
      const password = (inputPassword ? inputPassword.value : '').trim();

      this.hideAlert();

      if (!email || !email.includes('@') || !email.includes('.')) {
        this.showAlert('Silakan masukkan alamat email yang valid.');
        if (inputEmail) inputEmail.focus();
        if (window.SoundEngine) SoundEngine.playAlertBeep();
        return;
      }

      if (!password || password.length < 6) {
        this.showAlert('Kata sandi minimal 6 karakter.');
        if (inputPassword) inputPassword.focus();
        if (window.SoundEngine) SoundEngine.playAlertBeep();
        return;
      }

      if (btnEmailSubmit) btnEmailSubmit.disabled = true;
      const originalSubmitText = btnEmailSubmitText ? btnEmailSubmitText.textContent : 'Memproses...';
      if (btnEmailSubmitText) {
        btnEmailSubmitText.textContent = this.isRegisterMode ? 'Mendaftarkan akun...' : 'Memverifikasi kata sandi...';
      }

      try {
        await FirebaseSync.requestEmailLogin(email, password, this.isRegisterMode);
        if (window.SoundEngine) SoundEngine.playSuccessChime();
        this.showVerifyStep(email);
        if (window.App) App.showToast(`Tautan verifikasi dikirim ke <strong>${email}</strong>`, 'info');
      } catch (err) {
        console.error('[AuthUI] Email auth error:', err);
        let errorMsg = err.message || 'Terjadi kesalahan saat masuk.';
        let showSwitch = false;
        let showReset = false;

        if (err.code === 'auth/email-already-in-use') {
          errorMsg = 'Email ini sudah terdaftar. Silakan beralih ke menu Masuk di bawah atau klik Reset Sandi jika lupa kata sandi.';
          showSwitch = true;
          showReset = true;
        } else if (err.code === 'auth/wrong-password') {
          errorMsg = 'Kata sandi salah. Silakan periksa kembali atau gunakan opsi Reset Sandi.';
          showReset = true;
        } else if (err.code === 'auth/google-account-exists') {
          errorMsg = 'Akun email belum dibuat untuk alamat ini (email ini sebelumnya digunakan via akun Google). Silakan gunakan tombol Google di atas, atau klik "Daftar Akun Baru" untuk membuat akun email terpisah.';
          showSwitch = true;
        } else if (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') {
          errorMsg = 'Akun dengan email ini belum terdaftar. Silakan pilih "Daftar Akun Baru" di bawah.';
          showSwitch = true;
        } else if (err.code === 'auth/weak-password') {
          errorMsg = 'Kata sandi terlalu pendek. Gunakan minimal 6 karakter.';
        } else if (err.code === 'auth/too-many-requests') {
          errorMsg = 'Terlalu banyak percobaan gagal. Silakan tunggu beberapa saat atau klik Reset Sandi.';
          showReset = true;
        }

        this.showAlert(errorMsg, { showSwitch, showReset });
        if (window.SoundEngine) SoundEngine.playAlertBeep();
      } finally {
        if (btnEmailSubmit) btnEmailSubmit.disabled = false;
        if (btnEmailSubmitText) btnEmailSubmitText.textContent = originalSubmitText;
      }
    };

    if (emailForm) {
      emailForm.addEventListener('submit', (e) => {
        e.preventDefault();
        handleEmailSubmit();
      });
    }

    // 6. Step 2: Verification Buttons & Auto-Detection
    if (btnCheckVerifyLink) {
      btnCheckVerifyLink.addEventListener('click', async () => {
        if (!window.FirebaseSync) return;
        btnCheckVerifyLink.disabled = true;
        const originalText = btnCheckVerifyText ? btnCheckVerifyText.textContent : 'Saya Sudah Klik Tautan di Email';
        if (btnCheckVerifyText) btnCheckVerifyText.textContent = 'Memeriksa status verifikasi...';

        try {
          const isVerified = await FirebaseSync.checkEmailVerificationStatus();
          if (isVerified) {
            this.handleVerificationVerified();
          } else {
            if (verifyStatusBox && verifyStatusText) {
              verifyStatusBox.className = 'auth-alert-box';
              verifyStatusText.textContent = 'Tautan belum diklik atau belum terdeteksi. Silakan buka email Anda, klik tautan verifikasi, lalu tekan tombol ini lagi.';
            }
            if (window.SoundEngine && typeof SoundEngine.playWarningBuzz === 'function') {
              SoundEngine.playWarningBuzz();
            }
            if (window.App) App.showToast('Belum terdeteksi. Silakan klik tautan verifikasi di email Anda terlebih dahulu.', 'error');
          }
        } catch (err) {
          console.error('[AuthUI] Check verify link error:', err);
          if (verifyStatusBox && verifyStatusText) {
            verifyStatusBox.className = 'auth-alert-box';
            verifyStatusText.textContent = 'Belum terdeteksi mengklik tautan. Pastikan Anda sudah membuka email dan mengklik tautan verifikasi.';
          }
          if (window.SoundEngine && typeof SoundEngine.playWarningBuzz === 'function') {
            SoundEngine.playWarningBuzz();
          }
        } finally {
          btnCheckVerifyLink.disabled = false;
          if (btnCheckVerifyText) btnCheckVerifyText.textContent = originalText;
        }
      });
    }

    if (btnResendOtp) {
      btnResendOtp.addEventListener('click', async () => {
        if (this.emailResendTimer || !window.FirebaseSync) return;
        try {
          await FirebaseSync.resendEmailVerification();
          this.startEmailResendTimer();
          if (verifyStatusBox && verifyStatusText) {
            verifyStatusBox.className = 'auth-alert-box state-info';
            verifyStatusText.textContent = 'Tautan verifikasi baru telah dikirim ke email Anda.';
          }
          if (window.App) App.showToast('Tautan verifikasi baru telah dikirim!', 'info');
          if (window.SoundEngine) SoundEngine.playTick();
        } catch (err) {
          if (window.App) App.showToast(`Gagal kirim ulang: ${err.message}`, 'error');
          if (window.SoundEngine) SoundEngine.playAlertBeep();
        }
      });
    }

    if (btnCancelVerify) {
      btnCancelVerify.addEventListener('click', async () => {
        this.stopAutoVerifyPolling();
        if (this.emailResendTimer) {
          clearInterval(this.emailResendTimer);
          this.emailResendTimer = null;
        }
        if (window.FirebaseSync) {
          await FirebaseSync.cancelEmailVerification();
        }
        this.resetToFormStep();
        this.hideAlert();
        if (window.SoundEngine) SoundEngine.playTick();
      });
    }

    window.addEventListener('focus', () => this.checkVerificationNow());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        this.checkVerificationNow();
      }
    });

    // 7. Auth Screen Utility Buttons (Guest, Guide, Theme)
    if (btnGateGuest) {
      btnGateGuest.addEventListener('click', () => this.continueAsGuest());
    }

    if (btnGateGuide) {
      btnGateGuide.addEventListener('click', () => {
        if (window.App) App.openGuideModal();
      });
    }

    if (btnAuthTheme) {
      btnAuthTheme.addEventListener('click', () => {
        if (window.App) App.openThemeModal();
      });
    }

    // 8. Account Modal Actions (Switch from Guest -> Login, and Logout)
    if (btnModalGoLogin) {
      btnModalGoLogin.addEventListener('click', () => this.goToLogin());
    }

    if (btnLogout) {
      btnLogout.addEventListener('click', () => {
        if (!window.FirebaseSync || !window.App) return;
        App.openConfirmModal({
          title: 'Keluar dari Akun?',
          message: 'Data troli dan riwayat belanja Anda akan tetap aman tersimpan di cloud.',
          confirmText: 'Ya, Keluar',
          icon: 'log-out',
          onConfirm: async () => {
            sessionStorage.removeItem('sg_guest_unlocked');
            await FirebaseSync.logout();
            this.resetToFormStep();
            this.setAuthMode(false);
            this.updateGateView();
            if (window.SoundEngine) SoundEngine.playTick();
          }
        });
      });
    }
  }
};

window.AuthUI = AuthUI;
