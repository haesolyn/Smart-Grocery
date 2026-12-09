/**
 * SMART GROCERY - Firebase Cloud Sync & Google Auth Integration
 * Project ID: gro-pilot
 * Database: Cloud Firestore (Per-User Realtime Isolation & Offline Persistence)
 * Authentication: Google Sign-In (Firebase Auth)
 */

const firebaseConfig = {
  apiKey: "AIzaSyAFJAdYFa72nqzCFzI6RFztcuvwiU8rBbk",
  authDomain: "gro-pilot.firebaseapp.com",
  projectId: "gro-pilot",
  storageBucket: "gro-pilot.firebasestorage.app",
  messagingSenderId: "1001272668381",
  appId: "1:1001272668381:web:17f27994a1ea4919bb6b34"
};

const FirebaseSync = {
  config: firebaseConfig,
  db: null,
  app: null,
  auth: null,
  currentUser: null,
  isInitialized: false,
  authStateResolved: false,
  isConnected: false,
  isSyncing: false,
  lastSyncedAt: null,
  clientId: 'client_' + Math.random().toString(36).substring(2, 9),
  unsubscribeSnapshot: null,
  unsubscribeAccountLink: null,
  syncDebounceTimer: null,
  pendingEmailVerification: null,
  pendingEmailUser: null,
  activeSharedRoomId: null,
  linkedEmails: [],
  hasExplicitSharedSession() {
    const urlParams = new URLSearchParams(window.location.search);
    return Boolean(urlParams.get('session'));
  },
  normalizeEmailKey(email) {
    const clean = this.fromAuthEmail(email || '');
    if (!clean || !clean.includes('@')) return '';
    return clean.replace(/[^a-z0-9]/g, '_');
  },
  getCurrentCleanEmail() {
    if (!this.currentUser || !this.currentUser.email) return '';
    return this.fromAuthEmail(this.currentUser.email);
  },
  generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = 'SG-';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  },
  // Mendapatkan dokumen referensi Firestore:
  // 1) Grup Sinkron Antar Akun Gmail (persisten di profil akun, tidak bergantung URL)
  // 2) Sesi Bersama eksplisit via ?session=...
  // 3) Akun Google/Email pribadi (users/{uid})
  getTargetDocRef() {
    if (!this.db) return null;
    if (this.currentUser && this.currentUser.uid && this.activeSharedRoomId) {
      return this.db.collection('shared_sessions').doc('room_' + this.activeSharedRoomId);
    }
    const urlParams = new URLSearchParams(window.location.search);
    const sessionId = urlParams.get('session');
    if (sessionId) {
      return this.db.collection('shared_sessions').doc(sessionId);
    }
    if (this.currentUser && this.currentUser.uid) {
      // PER-USER: Setiap user memiliki dokumen tersendiri yang terisolasi aman
      return this.db.collection('users').doc(this.currentUser.uid);
    }
    return null;
  },

  // Inisialisasi Firebase, Firestore & Auth
  init() {
    if (this.isInitialized) return;

    if (typeof firebase === 'undefined') {
      console.warn('[FirebaseSync] Firebase SDK belum termuat. Berjalan dalam mode LocalStorage murni.');
      this.authStateResolved = true;
      this.updateStatusBadge('offline', 'Firebase SDK tidak tersedia');
      this.notifyAuthGate();
      return;
    }

    try {
      console.log('[FirebaseSync] Menginisialisasi Firebase (gro-pilot) dengan Auth...');
      if (!firebase.apps.length) {
        this.app = firebase.initializeApp(this.config);
      } else {
        this.app = firebase.app();
      }

      this.db = firebase.firestore();
      this.auth = firebase.auth();

      // Aktifkan offline persistence jika didukung browser
      this.db.enablePersistence({ synchronizeTabs: true }).catch((err) => {
        if (err.code === 'failed-precondition') {
          console.warn('[FirebaseSync] Multiple tabs open, persistence enabled in first tab only.');
        } else if (err.code === 'unimplemented') {
          console.warn('[FirebaseSync] Browser tidak mendukung offline persistence.');
        }
      });

      this.isInitialized = true;
      this.updateStatusBadge('online', 'Terhubung ke Firebase (gro-pilot)');

      // Handle redirect login result jika popup diblokir browser
      this.auth.getRedirectResult().then((result) => {
        if (result && result.user) {
          console.log('[FirebaseSync] Berhasil masuk via redirect:', result.user.email);
        }
      }).catch((err) => {
        console.warn('[FirebaseSync] Redirect result error:', err);
      });

      // Cek apakah halaman dibuka langsung dari tautan verifikasi email di inbox (action oobCode)
      const urlParams = new URLSearchParams(window.location.search);
      const authMode = urlParams.get('mode');
      const actionCode = urlParams.get('oobCode');

      if (authMode === 'verifyEmail' && actionCode) {
        console.log('[FirebaseSync] 🔗 Menerapkan kode verifikasi dari tautan email URL...');
        this.auth.applyActionCode(actionCode).then(async () => {
          console.log('[FirebaseSync] ✅ ActionCode verifikasi email berhasil diterapkan!');
          window.history.replaceState({}, document.title, window.location.pathname);
          if (this.auth.currentUser) {
            try {
              await this.auth.currentUser.reload();
            } catch (e) {}
            await this.completeEmailVerification(this.auth.currentUser);
          }
        }).catch(err => {
          console.warn('[FirebaseSync] Notice applyActionCode:', err.message);
        });
      }

      // Pasang Auth State Listener
      this.auth.onAuthStateChanged((user) => {
        this.handleAuthStateChange(user);
      });

      // Pasang listener status koneksi browser
      window.addEventListener('online', () => {
        console.log('[FirebaseSync] Browser Online.');
        this.updateStatusBadge('online', 'Terhubung ke Firebase');
        this.pushToCloud();
      });

      window.addEventListener('offline', () => {
        console.log('[FirebaseSync] Browser Offline.');
        this.updateStatusBadge('offline', 'Offline (Disimpan di HP/PC)');
      });

    } catch (err) {
      console.error('[FirebaseSync] Inisialisasi gagal:', err);
      this.authStateResolved = true;
      this.updateStatusBadge('error', 'Gagal inisialisasi: ' + err.message);
      this.notifyAuthGate();
    }
  },

  notifyAuthGate() {
    if (window.AuthUI && typeof AuthUI.updateGateView === 'function') {
      AuthUI.updateGateView();
    } else if (window.App && typeof App.checkLandingGate === 'function') {
      App.checkLandingGate();
    }
  },

  // Handler isolasi akun Email vs akun Google (Genshin-style separation)
  toAuthEmail(email) {
    const clean = (email || '').trim().toLowerCase();
    if (!clean || !clean.includes('@')) return clean;
    // Beri namespace +email agar akun Email & Password terpisah murni dari akun Google
    return clean.replace('@', '+email@');
  },

  fromAuthEmail(authEmail) {
    const clean = (authEmail || '').trim().toLowerCase();
    return clean.replace('+email@', '@');
  },

  // Handler saat status login user berubah
  async handleAuthStateChange(user) {
    this.authStateResolved = true;

    if (user) {
      // Periksa apakah login via Google atau Email
      const isGoogle = user.providerData && user.providerData.some(p => p.providerId === 'google.com');

      // Jika user sudah mengklik link verifikasi di email (user.emailVerified === true)
      if (user.emailVerified) {
        localStorage.setItem('sg_email_verified_' + user.uid, 'true');
      }

      const isEmailVerifiedSession = localStorage.getItem('sg_email_verified_' + user.uid) === 'true';

      // Jika user login via email & password, tetapi belum verifikasi email:
      // TAHAN akses akun! ("walau udh bnr, pastiin kirim kode verifikasi ke email tsb")
      if (!isGoogle && !isEmailVerifiedSession && !user.emailVerified) {
        console.log(`[FirebaseSync] ⏳ Kredensial email benar untuk ${user.email}, menahan akses menunggu verifikasi tautan email.`);
        this.currentUser = null;
        this.pendingEmailUser = user;
        if (!this.pendingEmailVerification) {
          this.pendingEmailVerification = {
            user: user,
            email: this.fromAuthEmail(user.email),
            authEmail: user.email,
            startedAt: Date.now()
          };
        }
        this.updateAuthUI(null);
        return;
      }

      this.currentUser = user;
      this.pendingEmailUser = null;
      this.pendingEmailVerification = null;
      this.updateAuthUI(user);

      const displayEmail = this.fromAuthEmail(user.email);
      console.log(`[FirebaseSync] 👤 Login sebagai User: ${user.displayName || displayEmail} (UID: ${user.uid})`);
      this.updateStatusBadge('online', `Akun: ${user.displayName || displayEmail}`);

      // Muat room lintas akun yang tersimpan lokal (jika ada) lalu pasang listener tautan akun + data
      this.activeSharedRoomId = localStorage.getItem('sg_shared_room_id') || null;
      this.startAccountLinkListener();
      this.startRealtimeListener();
      this.updateSharedAccountUI();

      if (window.App && typeof App.showToast === 'function') {
        App.showToast(`👋 Masuk sebagai <strong>${user.displayName || displayEmail}</strong>`, 'success');
      }
    } else {
      this.currentUser = null;
      this.pendingEmailUser = null;
      this.updateAuthUI(null);
      if (this.unsubscribeAccountLink) {
        this.unsubscribeAccountLink();
        this.unsubscribeAccountLink = null;
      }
      this.activeSharedRoomId = null;
      this.linkedEmails = [];
      this.updateSharedAccountUI();
      if (this.hasExplicitSharedSession()) {
        console.log('[FirebaseSync] Mode Sesi Bersama Multi-Device (SRS F-06B). Siap sinkron live antar HP & PC.');
        this.updateStatusBadge('online', 'Sesi Realtime Cloud Aktif');
        this.startRealtimeListener();
      } else {
        if (this.unsubscribeSnapshot) {
          this.unsubscribeSnapshot();
          this.unsubscribeSnapshot = null;
        }
        this.isConnected = false;
        this.updateStatusBadge('offline', 'Mode Lokal / Tamu');
      }
    }
  },

  // 1. Login dengan Google (One-tap popup / redirect)
  async loginWithGoogle() {
    if (!this.auth) {
      throw new Error('Firebase Auth belum siap.');
    }

    const provider = new firebase.auth.GoogleAuthProvider();
    provider.addScope('profile');
    provider.addScope('email');

    try {
      this.updateStatusBadge('syncing', 'Menghubungkan ke Google...');
      const result = await this.auth.signInWithPopup(provider);
      console.log('[FirebaseSync] Google Sign-In Sukses:', result.user.email);
      return result.user;
    } catch (error) {
      console.warn('[FirebaseSync] Popup Google gagal/ditutup:', error.code, error.message);
      if (error.code === 'auth/popup-blocked') {
        console.log('[FirebaseSync] Mengalihkan ke redirect sign-in...');
        return this.auth.signInWithRedirect(provider);
      }
      throw error;
    }
  },

  // 2. Request Login / Daftar dengan Email & Kata Sandi
  // "walau udh bnr, pastiin kirim kode verifikasi ke email tsb"
  // Genshin-style: Akun Email & Akun Google berdiri sendiri-sendiri tanpa bentrok
  async requestEmailLogin(email, password, isRegister = false) {
    if (!this.auth) {
      throw new Error('Firebase Auth belum siap.');
    }

    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      throw new Error('Silakan masukkan alamat email yang valid.');
    }

    if (!password || password.length < 6) {
      throw new Error('Kata sandi minimal 6 karakter.');
    }

    // Genshin-style: Email akun terisolasi dari Google akun dengan alias +email
    const authEmail = this.toAuthEmail(cleanEmail);

    this.updateStatusBadge('syncing', isRegister ? 'Mendaftarkan akun email...' : 'Memverifikasi kata sandi...');

    let userCredential;
    if (isRegister) {
      // Registrasi Akun Baru (Genshin-style: terpisah murni dari Google)
      try {
        userCredential = await this.auth.createUserWithEmailAndPassword(authEmail, password);
      } catch (err) {
        // Fallback jika alias ditolak oleh provider domain tertentu
        if (err.code === 'auth/invalid-email') {
          userCredential = await this.auth.createUserWithEmailAndPassword(cleanEmail, password);
        } else {
          throw err;
        }
      }

      const namePart = cleanEmail.split('@')[0];
      const capitalized = namePart.charAt(0).toUpperCase() + namePart.slice(1);
      try {
        await userCredential.user.updateProfile({ displayName: capitalized });
      } catch (e) {
        console.warn('Update displayName notice:', e);
      }
    } else {
      // Masuk Akun Email yang Ada
      try {
        userCredential = await this.auth.signInWithEmailAndPassword(authEmail, password);
      } catch (err) {
        // Fallback: Jika pengguna mendaftar dengan cleanEmail sebelum pemisahan alias
        if (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') {
          try {
            userCredential = await this.auth.signInWithEmailAndPassword(cleanEmail, password);
          } catch (fallbackErr) {
            // Diagnosis akurat: bedakan akun belum terdaftar vs akun Google vs salah sandi
            const diagnosedErr = await this.diagnoseLoginFailure(cleanEmail, authEmail, fallbackErr);
            throw diagnosedErr;
          }
        } else {
          throw err;
        }
      }
    }

    const user = userCredential.user;

    // Kata sandi benar! Tahan akses sampai email diverifikasi
    localStorage.removeItem('sg_email_verified_' + user.uid);
    this.currentUser = null;
    this.pendingEmailUser = user;

    this.pendingEmailVerification = {
      user: user,
      email: cleanEmail,
      authEmail: user.email,
      startedAt: Date.now()
    };

    // Kirim email verifikasi resmi Firebase ke alamat email pengguna
    try {
      await user.sendEmailVerification();
      console.log('[FirebaseSync] ✉️ Tautan verifikasi resmi Firebase terkirim ke:', cleanEmail);
    } catch (e) {
      console.warn('[FirebaseSync] sendEmailVerification notice:', e.message);
    }

    return {
      status: 'pending_verification',
      email: cleanEmail
    };
  },

  // Mendiagnosis penyebab kegagalan login secara presisi (membedakan akun belum terdaftar vs salah sandi)
  async diagnoseLoginFailure(cleanEmail, authEmail, originalErr) {
    const apiKey = this.config && this.config.apiKey;
    if (!apiKey || typeof fetch === 'undefined') return originalErr;

    try {
      const probeEmail = async (email) => {
        const tempPass = 'Probe_' + Math.random().toString(36) + 'Aa9!#$';
        const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${apiKey}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password: tempPass, returnSecureToken: true })
        });
        const data = await res.json();
        if (data.error && data.error.message === 'EMAIL_EXISTS') {
          return true; // Email memang terdaftar di sistem!
        }
        if (res.ok && data.idToken) {
          // Email belum terdaftar; segera hapus akun probe secara instan
          await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:delete?key=${apiKey}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken: data.idToken })
          }).catch(() => { });
          return false;
        }
        return false;
      };

      // 1. Cek apakah akun authEmail (+email) sudah pernah terdaftar
      const authEmailExists = await probeEmail(authEmail);
      if (authEmailExists) {
        const err = new Error('Kata sandi salah. Silakan periksa kembali atau gunakan opsi Lupa Sandi.');
        err.code = 'auth/wrong-password';
        return err;
      }

      // 2. Cek apakah cleanEmail (misal akun Google) pernah terdaftar
      if (cleanEmail !== authEmail) {
        const cleanEmailExists = await probeEmail(cleanEmail);
        if (cleanEmailExists) {
          const err = new Error('Akun email belum dibuat untuk alamat ini (email ini sebelumnya digunakan via akun Google). Silakan gunakan tombol Google di atas, atau klik "Daftar Akun Baru" untuk membuat akun email terpisah.');
          err.code = 'auth/google-account-exists';
          return err;
        }
      }

      // 3. Jika kedua-duanya tidak ada di sistem:
      // Pengguna sama sekali belum pernah mendaftar!
      const err = new Error('Akun dengan email ini belum terdaftar. Silakan pilih "Daftar Akun Baru".');
      err.code = 'auth/user-not-found';
      return err;
    } catch (diagErr) {
      console.warn('[FirebaseSync] Diagnosis login notice:', diagErr);
      return originalErr;
    }
  },

  // 3. Cek Status Verifikasi Email (Auto-detect saat link di email diklik)
  async checkEmailVerificationStatus() {
    const targetUser = (this.pendingEmailVerification && this.pendingEmailVerification.user) || this.pendingEmailUser || this.auth.currentUser;
    if (!targetUser) return false;

    try {
      await targetUser.reload();
      if (targetUser.emailVerified) {
        console.log('[FirebaseSync] 🎉 Tautan email resmi terverifikasi!');
        await this.completeEmailVerification(targetUser);
        return true;
      }
    } catch (err) {
      console.warn('[FirebaseSync] checkEmailVerificationStatus notice:', err.message);
    }
    return false;
  },

  // Finalisasi login setelah email terverifikasi
  async completeEmailVerification(user) {
    if (!user) return null;
    localStorage.setItem('sg_email_verified_' + user.uid, 'true');

    this.pendingEmailVerification = null;
    this.pendingEmailUser = null;
    this.currentUser = user;

    this.updateAuthUI(user);
    const cleanDisplayEmail = this.fromAuthEmail(user.email);
    this.updateStatusBadge('online', `Akun: ${user.displayName || cleanDisplayEmail}`);
    this.activeSharedRoomId = localStorage.getItem('sg_shared_room_id') || null;
    this.startAccountLinkListener();
    this.startRealtimeListener();
    this.updateSharedAccountUI();

    if (window.App && typeof App.showToast === 'function') {
      const display = user.displayName || cleanDisplayEmail;
      App.showToast(`✅ Email berhasil diverifikasi! Selamat datang, <strong>${display}</strong>`, 'success');
    }

    return user;
  },

  // 4. Kirim Ulang Tautan Verifikasi Email
  async resendEmailVerification() {
    const targetUser = (this.pendingEmailVerification && this.pendingEmailVerification.user) || this.pendingEmailUser || this.auth.currentUser;
    if (!targetUser) {
      throw new Error('Tidak ada sesi verifikasi yang aktif.');
    }

    await targetUser.sendEmailVerification();
    console.log('[FirebaseSync] ✉️ Email verifikasi berhasil dikirim ulang ke:', targetUser.email);
    return this.fromAuthEmail(targetUser.email);
  },

  // 5. Batalkan Verifikasi Email (Kembali ke Step 1 atau ganti email)
  async cancelEmailVerification() {
    this.pendingEmailVerification = null;
    this.pendingEmailUser = null;
    if (this.auth) {
      try {
        await this.auth.signOut();
      } catch (e) {
        console.warn('Sign out on cancel notice:', e);
      }
    }
    this.currentUser = null;
    this.updateAuthUI(null);
  },

  // 6. Kirim Tautan Reset Kata Sandi ke Email
  async sendPasswordReset(email) {
    if (!this.auth) {
      throw new Error('Firebase Auth belum siap.');
    }
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      throw new Error('Silakan masukkan alamat email yang valid.');
    }

    const authEmail = this.toAuthEmail(cleanEmail);
    try {
      await this.auth.sendPasswordResetEmail(authEmail);
      console.log('[FirebaseSync] ✉️ Tautan reset sandi terkirim ke:', authEmail);
    } catch (err) {
      if (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-email') {
        await this.auth.sendPasswordResetEmail(cleanEmail);
        console.log('[FirebaseSync] ✉️ Tautan reset sandi terkirim ke fallback:', cleanEmail);
      } else {
        throw err;
      }
    }
    return cleanEmail;
  },

  // 7. Logout Akun
  async logout() {
    if (!this.auth) return;
    try {
      if (this.currentUser) {
        localStorage.removeItem('sg_email_verified_' + this.currentUser.uid);
      }
      this.pendingEmailVerification = null;
      this.pendingEmailUser = null;
      if (this.syncDebounceTimer) {
        clearTimeout(this.syncDebounceTimer);
        this.syncDebounceTimer = null;
      }
      if (this.unsubscribeSnapshot) {
        this.unsubscribeSnapshot();
        this.unsubscribeSnapshot = null;
      }
      if (this.unsubscribeAccountLink) {
        this.unsubscribeAccountLink();
        this.unsubscribeAccountLink = null;
      }
      this.activeSharedRoomId = null;
      this.linkedEmails = [];
      localStorage.removeItem('sg_shared_room_id');
      await this.auth.signOut();
      this.currentUser = null;
      localStorage.removeItem('sg_cart_items');
      localStorage.removeItem('sg_shopping_history');
      if (window.App) {
        if (typeof App.renderCart === 'function') App.renderCart();
        if (typeof App.renderSafetyCap === 'function') App.renderSafetyCap();
        if (typeof App.renderHistory === 'function') App.renderHistory();
        if (typeof App.updateStats === 'function') App.updateStats();
      }
      this.updateAuthUI(null);
      if (window.App && typeof App.showToast === 'function') {
        App.showToast('Berhasil keluar dari akun', 'info');
      }
    } catch (err) {
      console.error('[FirebaseSync] Logout gagal:', err);
    }
  },

  // 8. Update Tampilan UI Akun (Header dan Modal Akun)
  updateAuthUI(user) {
    const guestModalView = document.getElementById('auth-guest-modal-view');
    const loggedInCards = document.querySelectorAll('.auth-logged-in');
    const headerAvatar = document.getElementById('header-user-avatar');
    const authBadge = document.getElementById('user-auth-badge');
    const authMethodText = document.getElementById('user-auth-method-text');

    if (user) {
      // Tampilkan profil user di modal akun
      if (guestModalView) guestModalView.style.display = 'none';
      loggedInCards.forEach(el => el.style.display = 'block');

      const isGoogle = user.providerData && user.providerData.some(p => p.providerId === 'google.com');

      // Update badge metode login
      if (authBadge && authMethodText) {
        if (isGoogle) {
          authBadge.className = 'user-tag-verified badge-google-tag';
          authMethodText.textContent = 'Akun Google';
        } else {
          authBadge.className = 'user-tag-verified badge-email-tag';
          authMethodText.textContent = 'Akun Email (Terverifikasi)';
        }
      }

      // Update data profil di UI
      const cleanDisplayEmail = this.fromAuthEmail(user.email);
      const displayName = user.displayName || (cleanDisplayEmail ? cleanDisplayEmail.split('@')[0] : 'Pengguna');
      document.querySelectorAll('.user-display-name').forEach(el => {
        el.textContent = displayName;
      });

      document.querySelectorAll('.user-display-email').forEach(el => {
        el.textContent = cleanDisplayEmail;
      });

      document.querySelectorAll('.user-uid-short').forEach(el => {
        el.textContent = user.uid.substring(0, 12) + '...';
      });

      // Update foto profil atau inisial
      const photoUrls = user.photoURL;
      const initial = (displayName || 'U')[0].toUpperCase();

      document.querySelectorAll('.user-profile-photo').forEach(img => {
        if (photoUrls) {
          img.src = photoUrls;
          img.style.display = 'block';
        } else {
          img.style.display = 'none';
        }
      });

      document.querySelectorAll('.user-avatar-fallback').forEach(el => {
        el.textContent = initial;
        el.style.display = photoUrls ? 'none' : 'flex';
      });

      // Header button avatar
      if (headerAvatar) {
        if (photoUrls) {
          headerAvatar.innerHTML = `<img src="${photoUrls}" alt="${displayName}" class="header-avatar-img"><span class="avatar-online-dot"></span>`;
        } else {
          headerAvatar.innerHTML = `<div class="header-avatar-initial">${initial}</div><span class="avatar-online-dot"></span>`;
        }
      }
    } else {
      // Mode Tamu / Belum Login
      if (guestModalView) guestModalView.style.display = 'block';
      loggedInCards.forEach(el => el.style.display = 'none');

      // Reset step views di layar login terpisah
      const stepForm = document.getElementById('auth-step-form');
      const stepVerify = document.getElementById('auth-step-verify');
      if (stepForm && stepVerify) {
        if (this.pendingEmailVerification) {
          stepForm.style.display = 'none';
          stepVerify.style.display = 'block';
        } else {
          stepForm.style.display = 'block';
          stepVerify.style.display = 'none';
        }
      }

      // Reset avatar header
      if (headerAvatar) {
        headerAvatar.innerHTML = `<i data-lucide="user" style="width: 18px; height: 18px;"></i>`;
        if (window.App && typeof App.initLucideIcons === 'function') {
          App.initLucideIcons();
        }
      }
    }

    if (window.App && typeof App.initLucideIcons === 'function') {
      App.initLucideIcons();
    }

    // Sinkronkan tampilan gate layar login terpisah vs main app
    this.updateSharedAccountUI();
    this.notifyAuthGate();
  },

  // Listener Realtime Tautan Antar Akun Gmail (tanpa perlu ?session= di URL)
  startAccountLinkListener() {
    if (this.unsubscribeAccountLink) {
      this.unsubscribeAccountLink();
      this.unsubscribeAccountLink = null;
    }
    if (!this.db || !this.currentUser || !this.currentUser.uid) return;

    const myEmail = this.getCurrentCleanEmail();
    const myKey = this.normalizeEmailKey(myEmail);
    if (!myKey) return;

    const linkDocRef = this.db.collection('shared_sessions').doc('link_' + myKey);
    const userDocRef = this.db.collection('users').doc(this.currentUser.uid);

    // Daftarkan identitas email akun agar bisa ditautkan dari akun Gmail lain
    linkDocRef.set({
      email: myEmail,
      uid: this.currentUser.uid,
      displayName: this.currentUser.displayName || myEmail.split('@')[0],
      lastSeenAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true }).catch(err => {
      console.warn('[FirebaseSync] Notice register account link:', err.message);
    });

    this.unsubscribeAccountLink = linkDocRef.onSnapshot({ includeMetadataChanges: false }, (doc) => {
      const data = doc.exists ? doc.data() : null;
      const remoteRoomId = (data && typeof data.sharedRoomId === 'string' && data.sharedRoomId.trim())
        ? data.sharedRoomId.trim().toUpperCase()
        : null;

      if (remoteRoomId !== this.activeSharedRoomId) {
        const prevRoom = this.activeSharedRoomId;
        this.activeSharedRoomId = remoteRoomId;
        if (remoteRoomId) {
          localStorage.setItem('sg_shared_room_id', remoteRoomId);
        } else {
          localStorage.removeItem('sg_shared_room_id');
          this.linkedEmails = [];
        }

        // Sinkronkan juga ke profil users/{uid}
        userDocRef.set({ sharedRoomId: remoteRoomId || null }, { merge: true }).catch(() => { });

        // Alihkan realtime listener data ke dokumen grup baru / kembali ke pribadi
        this.startRealtimeListener();
        this.updateSharedAccountUI();

        if (window.App && typeof App.showToast === 'function') {
          if (remoteRoomId && data && data.linkedBy && data.linkedBy !== myEmail) {
            App.showToast(`🔗 Terhubung realtime dengan <strong>${data.linkedBy}</strong> (${remoteRoomId})`, 'success');
          } else if (!remoteRoomId && prevRoom) {
            App.showToast('Kembali ke sinkronisasi akun pribadi', 'info');
          }
        }
      } else {
        this.updateSharedAccountUI();
      }
    }, (err) => {
      console.warn('[FirebaseSync] Account link listener notice:', err.message);
    });
  },

  // Tautkan akun Gmail lain agar sinkron realtime lintas akun (persisten tanpa ?session=)
  async linkGmailAccount(targetEmailInput) {
    if (!this.db || !this.currentUser || !this.currentUser.uid) {
      throw new Error('Silakan masuk dengan akun Google/Email terlebih dahulu.');
    }

    const myEmail = this.getCurrentCleanEmail();
    const myKey = this.normalizeEmailKey(myEmail);
    const targetEmail = (targetEmailInput || '').trim().toLowerCase();
    const targetKey = this.normalizeEmailKey(targetEmail);

    if (!targetEmail || !targetEmail.includes('@') || !targetEmail.includes('.') || !targetKey) {
      throw new Error('Masukkan alamat Gmail yang valid.');
    }
    if (targetEmail === myEmail) {
      throw new Error('Tidak dapat menautkan ke alamat email Anda sendiri.');
    }

    const myLinkRef = this.db.collection('shared_sessions').doc('link_' + myKey);
    const targetLinkRef = this.db.collection('shared_sessions').doc('link_' + targetKey);
    const myUserRef = this.db.collection('users').doc(this.currentUser.uid);

    // Cek apakah akun target sudah tergabung di suatu grup sinkronisasi
    let targetExistingRoom = null;
    try {
      const targetSnap = await targetLinkRef.get();
      if (targetSnap.exists) {
        const tData = targetSnap.data();
        if (tData && typeof tData.sharedRoomId === 'string' && tData.sharedRoomId.trim()) {
          targetExistingRoom = tData.sharedRoomId.trim().toUpperCase();
        }
      }
    } catch (e) {
      console.warn('[FirebaseSync] Cek target room notice:', e.message);
    }

    const roomId = this.activeSharedRoomId || targetExistingRoom || this.generateRoomCode();
    const roomDocRef = this.db.collection('shared_sessions').doc('room_' + roomId);

    const roomSnap = await roomDocRef.get();
    const roomExists = roomSnap.exists;

    await Promise.all([
      myUserRef.set({ sharedRoomId: roomId }, { merge: true }),
      myLinkRef.set({
        email: myEmail,
        uid: this.currentUser.uid,
        displayName: this.currentUser.displayName || myEmail.split('@')[0],
        sharedRoomId: roomId,
        linkedBy: myEmail,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true }),
      targetLinkRef.set({
        email: targetEmail,
        sharedRoomId: roomId,
        linkedBy: myEmail,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true }),
      roomDocRef.set({
        roomId: roomId,
        linkedEmails: firebase.firestore.FieldValue.arrayUnion(myEmail, targetEmail),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true })
    ]);

    this.activeSharedRoomId = roomId;
    localStorage.setItem('sg_shared_room_id', roomId);
    if (!this.linkedEmails.includes(myEmail)) this.linkedEmails.push(myEmail);
    if (!this.linkedEmails.includes(targetEmail)) this.linkedEmails.push(targetEmail);

    this.startRealtimeListener();
    if (!roomExists) {
      this.pushToCloud(true);
    }
    this.updateSharedAccountUI();

    return { roomId, targetEmail };
  },

  // Gabung ke grup sinkronisasi lintas akun menggunakan Kode Grup (mis. SG-7K3M9P)
  async joinSharedRoom(rawCode) {
    if (!this.db || !this.currentUser || !this.currentUser.uid) {
      throw new Error('Silakan masuk dengan akun Google/Email terlebih dahulu.');
    }

    const cleanCode = (rawCode || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
    if (!cleanCode || cleanCode.length < 4) {
      throw new Error('Masukkan kode sinkronisasi yang valid (cth: SG-7K3M9P).');
    }

    const myEmail = this.getCurrentCleanEmail();
    const myKey = this.normalizeEmailKey(myEmail);
    const myLinkRef = this.db.collection('shared_sessions').doc('link_' + myKey);
    const myUserRef = this.db.collection('users').doc(this.currentUser.uid);
    const roomDocRef = this.db.collection('shared_sessions').doc('room_' + cleanCode);

    const roomSnap = await roomDocRef.get();
    const roomExists = roomSnap.exists;

    await Promise.all([
      myUserRef.set({ sharedRoomId: cleanCode }, { merge: true }),
      myLinkRef.set({
        email: myEmail,
        uid: this.currentUser.uid,
        displayName: this.currentUser.displayName || myEmail.split('@')[0],
        sharedRoomId: cleanCode,
        linkedBy: myEmail,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true }),
      roomDocRef.set({
        roomId: cleanCode,
        linkedEmails: firebase.firestore.FieldValue.arrayUnion(myEmail),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true })
    ]);

    this.activeSharedRoomId = cleanCode;
    localStorage.setItem('sg_shared_room_id', cleanCode);
    this.startRealtimeListener();
    if (!roomExists) {
      this.pushToCloud(true);
    }
    this.updateSharedAccountUI();

    return { roomId: cleanCode };
  },

  // Putuskan tautan lintas akun & kembali ke sinkronisasi akun pribadi
  async unlinkSharedRoom() {
    if (!this.db || !this.currentUser || !this.currentUser.uid) return;
    const oldRoomId = this.activeSharedRoomId;
    const myEmail = this.getCurrentCleanEmail();
    const myKey = this.normalizeEmailKey(myEmail);

    const ops = [
      this.db.collection('users').doc(this.currentUser.uid).set({ sharedRoomId: null }, { merge: true })
    ];
    if (myKey) {
      ops.push(this.db.collection('shared_sessions').doc('link_' + myKey).set({
        sharedRoomId: null,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true }));
    }
    if (oldRoomId && myEmail) {
      ops.push(this.db.collection('shared_sessions').doc('room_' + oldRoomId).set({
        linkedEmails: firebase.firestore.FieldValue.arrayRemove(myEmail)
      }, { merge: true }));
    }

    await Promise.all(ops).catch(err => console.warn('[FirebaseSync] Unlink notice:', err.message));

    this.activeSharedRoomId = null;
    this.linkedEmails = [];
    localStorage.removeItem('sg_shared_room_id');
    this.startRealtimeListener();
    this.updateSharedAccountUI();
  },

  // Perbarui UI panel Sinkronisasi Antar Akun Gmail di Modal Akun
  updateSharedAccountUI() {
    const statusBadge = document.getElementById('shared-sync-status-badge');
    const activeBox = document.getElementById('shared-sync-active-box');
    const roomCodeEl = document.getElementById('shared-sync-room-code');
    const membersEl = document.getElementById('shared-sync-members');

    if (!statusBadge) return;

    if (this.activeSharedRoomId) {
      statusBadge.textContent = `Grup Aktif: ${this.activeSharedRoomId}`;
      statusBadge.classList.add('is-linked');
      if (activeBox) activeBox.style.display = 'block';
      if (roomCodeEl) roomCodeEl.textContent = this.activeSharedRoomId;
      if (membersEl) {
        const myEmail = this.getCurrentCleanEmail();
        const emails = Array.isArray(this.linkedEmails) && this.linkedEmails.length > 0
          ? this.linkedEmails
          : (myEmail ? [myEmail] : []);
        membersEl.innerHTML = emails
          .map(em => `<span class="shared-member-pill">${em.replace(/[<>&"']/g, '')}</span>`)
          .join('');
      }
    } else {
      statusBadge.textContent = 'Mode Pribadi';
      statusBadge.classList.remove('is-linked');
      if (activeBox) activeBox.style.display = 'none';
      if (roomCodeEl) roomCodeEl.textContent = '-';
      if (membersEl) membersEl.innerHTML = '';
    }
  },

  // Realtime Snapshot Listener: Aktif untuk Akun Google maupun Sesi Bersama Multi-Device (SRS F-06B)
  startRealtimeListener() {
    if (!this.db) return;

    if (this.unsubscribeSnapshot) {
      this.unsubscribeSnapshot();
      this.unsubscribeSnapshot = null;
    }

    const docRef = this.getTargetDocRef();
    if (!docRef) return;

    const pathDesc = this.activeSharedRoomId
      ? `shared_sessions/room_${this.activeSharedRoomId} (Lintas Akun Gmail)`
      : (this.currentUser && this.currentUser.uid
        ? `users/${this.currentUser.uid} (${this.currentUser.email})`
        : `shared_sessions (Multi-Device)`);
    console.log(`[FirebaseSync] Memulai realtime onSnapshot listener pada: ${pathDesc}`);

    this.unsubscribeSnapshot = docRef.onSnapshot({ includeMetadataChanges: false }, (doc) => {
      this.isConnected = true;

      if (!doc.exists) {
        console.log(`[FirebaseSync] Data cloud belum ada pada ${pathDesc}. Mengunggah data awal lokal...`);
        this.pushToCloud(true);
        return;
      }

      const data = doc.data();
      if (!data) return;

      // Perbarui daftar akun yang terhubung bila ada pada dokumen grup
      if (Array.isArray(data.linkedEmails)) {
        this.linkedEmails = data.linkedEmails;
        this.updateSharedAccountUI();
      }

      // Cegah loop jika perubahan berasal dari aksi tulis client lokal ini
      if (data.updatedBy === this.clientId) {
        this.lastSyncedAt = new Date();
        this.updateStatusBadge('online', this.currentUser ? 'Tersimpan di Akun Google' : 'Sinkron dengan Cloud');
        return;
      }

      console.log('[FirebaseSync] Menerima data terbaru dari Cloud Firestore:', data);
      this.applyRemoteData(data);
    }, (error) => {
      console.error('[FirebaseSync] Firestore Snapshot Error:', error);
      this.isConnected = false;
      this.updateStatusBadge('error', 'Koneksi Firestore: ' + (error.message || 'Error'));
    });
  },

  // Terapkan snapshot data dari Cloud Firestore ke localStorage & seluruh UI secara realtime
  applyRemoteData(data) {
    if (!data || typeof data !== 'object') return false;

    let hasChanged = false;
    const changedFields = {
      cart: false,
      budget: false,
      history: false,
      stores: false,
      date: false,
      catalog: false,
      theme: false
    };

    // 1. Update Keranjang Belanja
    if (Array.isArray(data.cartItems)) {
      const currentCart = localStorage.getItem('sg_cart_items');
      const newCartStr = JSON.stringify(data.cartItems);
      if (currentCart !== newCartStr) {
        localStorage.setItem('sg_cart_items', newCartStr);
        hasChanged = true;
        changedFields.cart = true;
      }
    }

    // 2. Update Budget Cap
    if (data.budgetCap !== undefined && data.budgetCap !== null) {
      const currentCap = localStorage.getItem('sg_budget_cap');
      if (String(currentCap) !== String(data.budgetCap)) {
        localStorage.setItem('sg_budget_cap', String(data.budgetCap));
        hasChanged = true;
        changedFields.budget = true;
      }
    }

    // 3. Update Riwayat Belanja
    if (Array.isArray(data.shoppingHistory)) {
      const currentHist = localStorage.getItem('sg_shopping_history');
      const newHistStr = JSON.stringify(data.shoppingHistory);
      if (currentHist !== newHistStr) {
        localStorage.setItem('sg_shopping_history', newHistStr);
        hasChanged = true;
        changedFields.history = true;
      }
    }

    // 4. Update Lokasi Toko Kustom & Lokasi Aktif
    if (Array.isArray(data.customStores)) {
      const currentCustom = localStorage.getItem('sg_custom_stores');
      const newCustomStr = JSON.stringify(data.customStores);
      if (currentCustom !== newCustomStr) {
        localStorage.setItem('sg_custom_stores', newCustomStr);
        hasChanged = true;
        changedFields.stores = true;
      }
    }
    if (typeof data.activeStore === 'string' && data.activeStore.trim()) {
      const currentStore = localStorage.getItem('sg_active_store');
      const nextStore = data.activeStore.trim();
      if (currentStore !== nextStore) {
        localStorage.setItem('sg_active_store', nextStore);
        hasChanged = true;
        changedFields.stores = true;
      }
    }

    // 5. Update Tanggal Transaksi Aktif
    if (typeof data.activeDate === 'string' && data.activeDate.trim()) {
      const currentDate = localStorage.getItem('sg_active_date');
      const nextDate = data.activeDate.trim();
      if (currentDate !== nextDate) {
        localStorage.setItem('sg_active_date', nextDate);
        hasChanged = true;
        changedFields.date = true;
      }
    }

    // 6. Update Database Harga Acuan / Katalog (F-04)
    if (Array.isArray(data.benchmarkPrices)) {
      const currentBench = localStorage.getItem('sg_benchmark_prices');
      const newBenchStr = JSON.stringify(data.benchmarkPrices);
      if (currentBench !== newBenchStr) {
        localStorage.setItem('sg_benchmark_prices', newBenchStr);
        hasChanged = true;
        changedFields.catalog = true;
      }
    }

    // 7. Update Tema Warna & Mode Gelap/Terang
    if (typeof data.themeColor === 'string' && data.themeColor.trim()) {
      const currentColor = localStorage.getItem('sg_theme_color');
      if (currentColor !== data.themeColor.trim()) {
        localStorage.setItem('sg_theme_color', data.themeColor.trim());
        hasChanged = true;
        changedFields.theme = true;
      }
    }
    if (data.themeMode === 'dark' || data.themeMode === 'light') {
      const currentMode = localStorage.getItem('sg_theme_mode');
      if (currentMode !== data.themeMode) {
        localStorage.setItem('sg_theme_mode', data.themeMode);
        hasChanged = true;
        changedFields.theme = true;
      }
    }

    this.lastSyncedAt = new Date();
    this.updateStatusBadge('online', this.currentUser ? 'Data Akun Google Terkini' : 'Data cloud terbaru diterapkan');

    // Render ulang seluruh tampilan & modal terbuka secara realtime tanpa refresh manual
    if (hasChanged && window.App) {
      console.log('[FirebaseSync] Memperbarui UI realtime dari data cloud...', changedFields);
      if (typeof App.syncAllFromStorage === 'function') {
        App.syncAllFromStorage({ source: 'cloud', changedFields });
      } else {
        if (typeof App.syncStoreSelectFromStorage === 'function') App.syncStoreSelectFromStorage();
        if (typeof App.renderCart === 'function') App.renderCart();
        if (typeof App.renderSafetyCap === 'function') App.renderSafetyCap();
        if (typeof App.renderHistory === 'function') App.renderHistory();
        if (typeof App.renderCatalog === 'function') App.renderCatalog();
        if (typeof App.updateStats === 'function') App.updateStats();
      }

      if (typeof App.showToast === 'function') {
        const userText = this.currentUser ? `Akun (${this.currentUser.displayName || 'User'})` : 'Cloud';
        App.showToast(`☁️ Data disinkronkan realtime dari ${userText}`, 'success');
      }
    }

    return hasChanged;
  },

  // Push Data Lokal ke Dokumen Firestore (Debounced 350ms) - SRS F-06B
  pushToCloud(immediate = false) {
    if (!this.db) return;
    const docRef = this.getTargetDocRef();
    if (!docRef) return;

    if (this.syncDebounceTimer) {
      clearTimeout(this.syncDebounceTimer);
    }

    const executePush = async () => {
      try {
        this.isSyncing = true;
        this.updateStatusBadge('syncing', 'Menyimpan ke Cloud...');

        const docRef = this.getTargetDocRef();
        if (!docRef) return;

        // Ambil data lokal
        let cartItems = [];
        try {
          cartItems = JSON.parse(localStorage.getItem('sg_cart_items') || '[]');
        } catch (e) {
          cartItems = [];
        }

        let budgetCap = 500000;
        try {
          budgetCap = parseFloat(localStorage.getItem('sg_budget_cap')) || 500000;
        } catch (e) {
          budgetCap = 500000;
        }

        let shoppingHistory = [];
        try {
          shoppingHistory = JSON.parse(localStorage.getItem('sg_shopping_history') || '[]');
        } catch (e) {
          shoppingHistory = [];
        }

        let customStores = [];
        try {
          customStores = JSON.parse(localStorage.getItem('sg_custom_stores') || '[]');
          if (!Array.isArray(customStores)) customStores = [];
        } catch (e) {
          customStores = [];
        }

        let benchmarkPrices = null;
        try {
          const rawBench = localStorage.getItem('sg_benchmark_prices');
          if (rawBench) {
            const parsedBench = JSON.parse(rawBench);
            if (Array.isArray(parsedBench)) benchmarkPrices = parsedBench;
          }
        } catch (e) {
          benchmarkPrices = null;
        }

        const payload = {
          cartItems: cartItems,
          budgetCap: budgetCap,
          shoppingHistory: shoppingHistory,
          customStores: customStores,
          activeStore: localStorage.getItem('sg_active_store') || 'Lotte Mart Grocery - Puri Indah',
          activeDate: localStorage.getItem('sg_active_date') || '',
          themeColor: localStorage.getItem('sg_theme_color') || 'emerald',
          themeMode: localStorage.getItem('sg_theme_mode') || 'dark',
          updatedBy: this.clientId,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
          deviceInfo: navigator.userAgent.substring(0, 80),
          userId: this.currentUser ? this.currentUser.uid : null,
          userEmail: this.currentUser ? this.currentUser.email : null,
          userName: this.currentUser ? (this.currentUser.displayName || 'User') : 'Guest',
          userPhoto: this.currentUser ? this.currentUser.photoURL : null
        };
        if (benchmarkPrices !== null) {
          payload.benchmarkPrices = benchmarkPrices;
        }

        await docRef.set(payload, { merge: true });

        this.isConnected = true;
        this.isSyncing = false;
        this.lastSyncedAt = new Date();
        const successMsg = this.currentUser ? 'Tersimpan di Akun Google Anda' : 'Tersimpan di Cloud Firebase';
        this.updateStatusBadge('online', successMsg);
        console.log(`[FirebaseSync] Berhasil menyimpan data ke ${docRef.path}!`);
      } catch (err) {
        this.isSyncing = false;
        console.error('[FirebaseSync] Gagal push ke cloud:', err);
        this.updateStatusBadge('error', 'Gagal simpan ke cloud: ' + err.message);
      }
    };

    if (immediate) {
      executePush();
    } else {
      this.syncDebounceTimer = setTimeout(executePush, 120);
    }
  },

  // Trigger sync saat keranjang belanja berubah (Akun Login maupun Sesi Bersama)
  syncCart(items) {
    if (!this.getTargetDocRef()) return;
    this.pushToCloud(false);
  },

  // Trigger sync saat batas budget berubah (Akun Login maupun Sesi Bersama)
  syncBudget(cap) {
    if (!this.getTargetDocRef()) return;
    this.pushToCloud(true);
  },

  // Trigger sync saat riwayat transaksi bertambah/berubah (Akun Login maupun Sesi Bersama)
  syncHistory(history) {
    if (!this.getTargetDocRef()) return;
    this.pushToCloud(true);
  },

  // Trigger sync saat database acuan harga/katalog berubah
  syncCatalog(benchmarks) {
    if (!this.getTargetDocRef()) return;
    this.pushToCloud(false);
  },

  // Trigger sync saat preferensi tampilan (tema/mode) berubah
  syncPreferences() {
    if (!this.getTargetDocRef()) return;
    this.pushToCloud(true);
  },



  // Update Status UI (Badge di header dan Modal)
  updateStatusBadge(status, message) {
    const dot = document.getElementById('cloud-status-dot');
    const label = document.getElementById('cloud-status-text');
    const lastSyncEl = document.getElementById('cloud-last-sync-time');

    if (dot) {
      dot.className = 'cloud-status-dot ' + status;
    }

    if (label) {
      label.textContent = message || (status === 'online' ? 'Online' : 'Offline');
      label.className = 'cloud-status-badge ' + status;
    }

    if (lastSyncEl && this.lastSyncedAt) {
      const timeStr = this.lastSyncedAt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      lastSyncEl.textContent = `Terakhir sinkron: ${timeStr}`;
    }
  }
};

window.FirebaseSync = FirebaseSync;
