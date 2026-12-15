import {FirebaseAuthentication} from '@capacitor-firebase/authentication';
import {MailComposer} from '@capawesome/capacitor-mail-composer';
import firebase from 'firebase/compat/app';
import 'firebase/compat/auth';
import 'firebase/compat/firestore';

const CONFIG = window.HF_FIREBASE_CONFIG || {};
const FIREBASE_READY = ['apiKey', 'authDomain', 'projectId', 'appId'].every(key => CONFIG[key]);
const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"]/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[char]));
const SUPPORT_EMAIL = 'rhythmgupta97@gmail.com';
const MAX_SCREENSHOTS = 3;
const MAX_SCREENSHOT_SIZE = 2 * 1024 * 1024;
const MAX_ATTACHMENTS_SIZE = 4 * 1024 * 1024;
const diagnostics = [];
let auth = null;
let db = null;
let authMode = 'email';
let emailMode = 'login';
let confirmation = null;
let recaptcha = null;
let phoneVerificationId = '';
let phoneCodeListener = null;

function redactDiagnostic(message) {
  return String(message)
    .replace(/\beyJ[\w.-]{20,}\b/g, '[redacted token]')
    .replace(/\b[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}\b/g, '[redacted email]')
    .replace(/\+?\d[\d\s().-]{7,}\d/g, '[redacted phone]')
    .replace(/(password|token|apikey|api_key)\s*[:=]\s*\S+/gi, '$1=[redacted]');
}

function logDiagnostic(message) {
  diagnostics.push(`${new Date().toISOString()} ${redactDiagnostic(message).slice(0, 1000)}`);
  if (diagnostics.length > 300) diagnostics.shift();
}

['debug', 'info', 'warn', 'error'].forEach(level => {
  const original = console[level].bind(console);
  console[level] = (...args) => {
    logDiagnostic(`${level}: ${args.map(value => value instanceof Error ? `${value.name}: ${value.message}` : typeof value === 'string' ? value : '[object]').join(' ')}`);
    original(...args);
  };
});

window.addEventListener('error', event => logDiagnostic(`Error: ${event.message} (${event.filename}:${event.lineno})`));
window.addEventListener('unhandledrejection', event => logDiagnostic(`Unhandled rejection: ${event.reason?.message || event.reason || 'unknown error'}`));
window.addEventListener('error', event => {
  if (event.target instanceof HTMLImageElement || event.target instanceof HTMLScriptElement) {
    logDiagnostic(`Resource failed to load: ${event.target.src}`);
  }
}, true);

function toast(message) {
  $('#ov').innerHTML = `<div class=ov><h2>${esc(message)}</h2><button class=pri style="max-width:240px" id=hfToastClose>Okay</button></div>`;
  $('#hfToastClose').onclick = () => $('#ov').innerHTML = '';
}

function readyMessage() {
  return 'Firebase is not configured yet. Add the Firebase web app settings in www/firebase-config.js, then enable Google, email/password, phone, and Firestore in Firebase Console.';
}

function closeSheet() {
  $('#sh').innerHTML = '';
  phoneVerificationId = '';
  if (phoneCodeListener) {
    phoneCodeListener.remove().catch(error => logDiagnostic(`Could not remove phone-auth listener: ${error.message}`));
    phoneCodeListener = null;
  }
  if (recaptcha) {
    try { recaptcha.clear(); } catch (error) { logDiagnostic(`Could not clear reCAPTCHA: ${error.message}`); }
    recaptcha = null;
  }
}

function openAccount() {
  const user = auth?.currentUser;
  if (user) {
    $('#sh').innerHTML = `<div class=bd id=hfBackdrop><div class=sx><h2>Account</h2><p class=m>Signed in as ${esc(user.email || user.phoneNumber || user.displayName || user.uid)}</p><p class=m>@${esc(user.uid.slice(0, 8))}</p><button class=pri id=hfSignOut>Log out</button><button class=ghost id=hfCancel>Close</button></div></div>`;
    $('#hfBackdrop').onclick = event => { if (event.target.id === 'hfBackdrop') closeSheet(); };
    $('#hfCancel').onclick = closeSheet;
    $('#hfSignOut').onclick = async () => {
      try { await auth.signOut(); closeSheet(); }
      catch (error) { logDiagnostic(`Sign out failed: ${error.code || error.message}`); toast('Could not log out. Please try again.'); }
    };
    return;
  }
  authMode = 'email';
  emailMode = 'login';
  $('#sh').innerHTML = `<div class=bd id=hfBackdrop><div class=sx>
    <h2>Welcome to HabitForge</h2><p class=m>Sign in to share habits and encourage the community.</p>
    <div class=row><button class=ghost data-auth-mode=email>Email</button><button class=ghost data-auth-mode=phone>Phone</button></div>
    <div id=hfEmailFields><label>Name (for new accounts)</label><input id=hfName autocomplete=name placeholder="Your name"><label>Email</label><input id=hfEmail type=email autocomplete=email placeholder="you@example.com"><label>Password</label><input id=hfPassword type=password autocomplete=current-password placeholder="At least 6 characters"><button class=pri id=hfEmailSubmit>Log in with email</button><button class=ghost id=hfEmailToggle>Create account</button></div>
    <div id=hfPhoneFields hidden><label>Phone number with country code</label><input id=hfPhone type=tel autocomplete=tel placeholder="+1 555 123 4567"><div id=hfRecaptcha></div><button class=pri id=hfPhoneSend>Send verification code</button><div id=hfCodeFields hidden><label>SMS code</label><input id=hfCode inputmode=numeric autocomplete=one-time-code><button class=pri id=hfPhoneVerify>Verify and sign in</button></div></div>
    <button class=pri id=hfGoogle>Continue with Google</button><button class=ghost id=hfCancel>Cancel</button>
    <p class=m id=hfAuthStatus>${FIREBASE_READY ? '' : esc(readyMessage())}</p>
  </div></div>`;
  $('#hfBackdrop').onclick = event => { if (event.target.id === 'hfBackdrop') closeSheet(); };
  $('#hfCancel').onclick = closeSheet;
  $('#hfEmailToggle').onclick = () => {
    emailMode = emailMode === 'login' ? 'signup' : 'login';
    $('#hfName').hidden = emailMode !== 'signup';
    $('#hfEmailSubmit').textContent = emailMode === 'login' ? 'Log in with email' : 'Create account';
    $('#hfEmailToggle').textContent = emailMode === 'login' ? 'Create account' : 'I already have an account';
    $('#hfPassword').autocomplete = emailMode === 'login' ? 'current-password' : 'new-password';
  };
  document.querySelectorAll('[data-auth-mode]').forEach(button => button.onclick = () => {
    authMode = button.dataset.authMode;
    $('#hfEmailFields').hidden = authMode !== 'email';
    $('#hfPhoneFields').hidden = authMode !== 'phone';
  });
  $('#hfEmailSubmit').onclick = emailSignIn;
  $('#hfGoogle').onclick = googleSignIn;
  $('#hfPhoneSend').onclick = sendPhoneCode;
  $('#hfPhoneVerify').onclick = verifyPhoneCode;
  $('#hfName').hidden = true;
  if (!FIREBASE_READY) {
    $('#hfEmailSubmit').disabled = $('#hfEmailToggle').disabled = $('#hfGoogle').disabled = $('#hfPhoneSend').disabled = true;
  }
}

function setAuthStatus(message) {
  const status = $('#hfAuthStatus');
  if (status) status.textContent = message;
}

function authError(error) {
  logDiagnostic(`Authentication failed: ${error.code || error.message || 'unknown error'}`);
  const messages = {
    'auth/invalid-email': 'Enter a valid email address.',
    'auth/weak-password': 'Use a password with at least 6 characters.',
    'auth/email-already-in-use': 'That email already has an account. Log in instead.',
    'auth/user-not-found': 'No account was found for that email.',
    'auth/wrong-password': 'The password is incorrect.',
    'auth/invalid-credential': 'The email or password is incorrect.',
    'auth/invalid-phone-number': 'Enter a phone number with country code, such as +1 555 123 4567.',
    'auth/too-many-requests': 'Too many attempts. Please wait and try again.',
    'auth/operation-not-allowed': 'This sign-in method is not enabled in Firebase Console.',
    'auth/popup-blocked': 'The Google sign-in window was blocked. Allow pop-ups and try again.',
    'auth/unauthorized-domain': 'Add this app domain to the authorized domains in Firebase Console.'
  };
  setAuthStatus(messages[error.code] || 'Sign-in failed. Check your connection and Firebase settings, then try again.');
}

async function emailSignIn() {
  if (!auth) return setAuthStatus(readyMessage());
  const email = $('#hfEmail').value.trim();
  const password = $('#hfPassword').value;
  try {
    if (emailMode === 'signup') {
      const result = await auth.createUserWithEmailAndPassword(email, password);
      const name = $('#hfName').value.trim();
      if (name) await result.user.updateProfile({displayName: name});
    } else {
      await auth.signInWithEmailAndPassword(email, password);
    }
    closeSheet();
  } catch (error) { authError(error); }
}

async function googleSignIn() {
  if (!auth) return setAuthStatus(readyMessage());
  try {
    if (window.HF_NATIVE) {
      const result = await FirebaseAuthentication.signInWithGoogle({skipNativeAuth: true});
      const idToken = result.credential?.idToken;
      if (!idToken) throw new Error('Google sign-in did not return an ID token.');
      const credential = firebase.auth.GoogleAuthProvider.credential(idToken);
      await auth.signInWithCredential(credential);
      closeSheet();
      return;
    }
    const provider = new firebase.auth.GoogleAuthProvider();
    await auth.signInWithPopup(provider);
    closeSheet();
  } catch (error) {
    authError(error);
    if (error.code === 'auth/operation-not-supported-in-this-environment') {
      setAuthStatus('Google sign-in needs the native Firebase Authentication plugin in the Android build. Email and phone sign-in remain available.');
    }
  }
}

async function sendPhoneCode() {
  if (!auth) return setAuthStatus(readyMessage());
  try {
    if (window.HF_NATIVE) {
      if (phoneCodeListener) await phoneCodeListener.remove();
      phoneVerificationId = '';
      phoneCodeListener = await FirebaseAuthentication.addListener('phoneCodeSent', event => {
        phoneVerificationId = event.verificationId;
        $('#hfCodeFields').hidden = false;
        setAuthStatus('Verification code sent. Check your SMS messages.');
      });
      await FirebaseAuthentication.signInWithPhoneNumber({
        phoneNumber: $('#hfPhone').value.trim(),
        timeout: 0,
        skipNativeAuth: true
      });
      setAuthStatus(phoneVerificationId ? 'Verification code sent. Check your SMS messages.' : 'Requesting an SMS verification code…');
      return;
    }
    if (!recaptcha) recaptcha = new firebase.auth.RecaptchaVerifier('hfRecaptcha', {size: 'invisible'});
    confirmation = await auth.signInWithPhoneNumber($('#hfPhone').value.trim(), recaptcha);
    $('#hfCodeFields').hidden = false;
    setAuthStatus('Verification code sent. Check your SMS messages.');
  } catch (error) { authError(error); }
}

async function verifyPhoneCode() {
  try {
    if (window.HF_NATIVE) {
      if (!phoneVerificationId) throw new Error('Request an SMS code first.');
      const credential = firebase.auth.PhoneAuthProvider.credential(phoneVerificationId, $('#hfCode').value.trim());
      await auth.signInWithCredential(credential);
      if (phoneCodeListener) await phoneCodeListener.remove();
      phoneCodeListener = null;
      phoneVerificationId = '';
      closeSheet();
      return;
    }
    if (!confirmation) throw new Error('Request an SMS code first.');
    await confirmation.confirm($('#hfCode').value.trim());
    closeSheet();
  } catch (error) { authError(error); }
}

function composePost(kind, title, detail) {
  if (!auth?.currentUser) {
    openAccount();
    toast(FIREBASE_READY ? 'Log in to share with the community.' : readyMessage());
    return;
  }
  $('#sh').innerHTML = `<div class=bd id=hfBackdrop><div class=sx><h2>Share ${esc(kind)}</h2><label>Title</label><input id=hfPostTitle maxlength=100 value="${esc(title)}"><label>Your note</label><textarea id=hfPostText maxlength=500>${esc(detail)}</textarea><p class=m>Public to the HabitForge community. Avoid sharing sensitive personal information.</p><button class=pri id=hfPostSubmit>Post to community</button><button class=ghost id=hfCancel>Cancel</button><p class=m id=hfPostStatus></p></div></div>`;
  $('#hfBackdrop').onclick = event => { if (event.target.id === 'hfBackdrop') closeSheet(); };
  $('#hfCancel').onclick = closeSheet;
  $('#hfPostSubmit').onclick = async () => {
    const user = auth?.currentUser;
    if (!user || !db) return setPostStatus(FIREBASE_READY ? 'Sign in before posting.' : readyMessage());
    const titleValue = $('#hfPostTitle').value.trim();
    const text = $('#hfPostText').value.trim();
    if (!titleValue || !text) return setPostStatus('Add a title and a short note before posting.');
    try {
      await db.collection('posts').add({
        authorId: user.uid,
        handle: user.uid.slice(0, 8),
        kind,
        title: titleValue,
        text,
        likes: [],
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      closeSheet();
      if (window.HF?.onFeedChanged) window.HF.onFeedChanged();
      toast('Shared with the community.');
    } catch (error) {
      logDiagnostic(`Post creation failed: ${error.code || error.message}`);
      setPostStatus('Could not publish. Check your connection and Firestore rules.');
    }
  };
}

function setPostStatus(message) {
  const status = $('#hfPostStatus');
  if (status) status.textContent = message;
}

function safeDate(timestamp) {
  try {
    const date = timestamp?.toDate ? timestamp.toDate() : new Date(timestamp);
    if (!Number.isFinite(date.getTime())) return 'Just now';
    return date.toLocaleString();
  } catch { return 'Just now'; }
}

async function renderSocialFeed(container) {
  if (!container) return;
  if (!FIREBASE_READY) {
    container.innerHTML = `<div class=card>${esc(readyMessage())}</div>`;
    return;
  }
  if (!auth?.currentUser) {
    container.innerHTML = '<div class=card>Log in to see community posts and like habits.</div>';
    return;
  }
  try {
    const snapshot = await db.collection('posts').orderBy('createdAt', 'desc').limit(50).get();
    if (!auth?.currentUser || !document.querySelector('#social-feed')) return;
    const userId = auth.currentUser.uid;
    const posts = snapshot.docs.map(doc => ({id: doc.id, ...doc.data()}));
    container.innerHTML = posts.map(post => {
      const likes = Array.isArray(post.likes) ? post.likes : [];
      const liked = likes.includes(userId);
      return `<article class=card><div class=socialmeta><span>@${esc(post.handle || post.authorId?.slice(0,8) || 'member')}</span><time>${esc(safeDate(post.createdAt))}</time></div><div class=socialtype>${esc(post.kind || 'habit')}</div><h2>${esc(post.title)}</h2><p>${esc(post.text)}</p><div class=row><button class="ghost ${liked?'liked':''}" data-like="${esc(post.id)}" ${liked?'aria-pressed=true':''}>${liked?'♥':'♡'} ${likes.length} likes</button><button class=ghost data-post-share="${esc(post.id)}">Share</button></div></article>`;
    }).join('') || '<div class=card>No posts yet. Share a small win or idea to start the feed.</div>';
  } catch (error) {
    logDiagnostic(`Community feed load failed: ${error.code || error.message}`);
    container.innerHTML = '<div class=card>Could not load the community feed. Check Firestore access and your connection.</div>';
  }
}

async function likePost(postId) {
  const user = auth?.currentUser;
  if (!user || !db) return openAccount();
  const ref = db.collection('posts').doc(postId);
  try {
    await db.runTransaction(async transaction => {
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists) throw new Error('This post is no longer available.');
      const likes = Array.isArray(snapshot.data().likes) ? snapshot.data().likes : [];
      const next = likes.includes(user.uid) ? likes.filter(id => id !== user.uid) : [...likes, user.uid];
      transaction.update(ref, {likes: next});
    });
    const feed = $('#social-feed');
    if (feed) renderSocialFeed(feed);
  } catch (error) {
    logDiagnostic(`Like update failed: ${error.code || error.message}`);
    toast('Could not update the like. Please try again.');
  }
}

async function sharePost(postId) {
  try {
    const snapshot = await db.collection('posts').doc(postId).get();
    if (!snapshot.exists) return toast('This post is no longer available.');
    const post = snapshot.data();
    const text = `${post.title}\n${post.text}\n— @${post.handle || 'HabitForge member'} · HabitForge`;
    if (navigator.share) await navigator.share({title: post.title, text});
    else if (navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      toast('Post copied to clipboard.');
    } else toast(text);
  } catch (error) {
    if (error.name !== 'AbortError') {
      logDiagnostic(`Sharing post failed: ${error.message}`);
      toast('Could not share this post. Please try again.');
    }
  }
}

document.addEventListener('click', event => {
  const target = event.target.closest('[data-auth-mode],[data-like],[data-post-share]');
  if (!target) return;
  if (target.dataset.authMode) {
    event.preventDefault();
    return;
  }
  if (target.dataset.like) likePost(target.dataset.like);
  if (target.dataset.postShare) sharePost(target.dataset.postShare);
});

document.addEventListener('click', event => {
  if (event.target.id === 'hfSupport') submitSupport();
});

function openSupport() {
  $('#sh').innerHTML = `<div class=bd id=hfBackdrop><div class=sx><h2>Contact support</h2><p class=m>Send feedback, a suggestion, or report a problem to ${SUPPORT_EMAIL}.</p><label>What can we help with?</label><select id=hfSupportType><option>Feedback</option><option>Suggestion</option><option>Report an issue</option></select><label>Details</label><textarea id=hfSupportMessage maxlength=4000 placeholder="Tell us what happened or what could be better"></textarea><label>Screenshots (up to 3 files, 2 MB each)</label><input id=hfScreenshots type=file accept="image/*" multiple><p class=m id=hfFileStatus>No screenshots selected. Diagnostic logs will be included.</p><button class=pri id=hfSupport>Continue to email</button><button class=ghost id=hfCancel>Cancel</button></div></div>`;
  $('#hfBackdrop').onclick = event => { if (event.target.id === 'hfBackdrop') closeSheet(); };
  $('#hfCancel').onclick = closeSheet;
  $('#hfScreenshots').onchange = event => {
    const files = [...event.target.files];
    const total = files.reduce((sum, file) => sum + file.size, 0);
    if (files.length > MAX_SCREENSHOTS || files.some(file => !file.type.startsWith('image/')) || files.some(file => file.size > MAX_SCREENSHOT_SIZE) || total > MAX_ATTACHMENTS_SIZE) {
      event.target.value = '';
      $('#hfFileStatus').textContent = 'Choose up to 3 images. Each must be 2 MB or less (4 MB total).';
      return;
    }
    $('#hfFileStatus').textContent = files.length ? `${files.length} screenshot${files.length === 1 ? '' : 's'} selected (${(total / 1024 / 1024).toFixed(1)} MB).` : 'No screenshots selected. Diagnostic logs will be included.';
  };
}

async function submitSupport() {
  const message = $('#hfSupportMessage').value.trim();
  if (!message) return toast('Add a few details so we can help.');
  const screenshots = [...$('#hfScreenshots').files];
  if (screenshots.length > MAX_SCREENSHOTS || screenshots.some(file => file.size > MAX_SCREENSHOT_SIZE) || screenshots.reduce((sum, file) => sum + file.size, 0) > MAX_ATTACHMENTS_SIZE) {
    return toast('Screenshots exceed the attachment limits. Choose up to 3 images, 2 MB each and 4 MB total.');
  }
  const category = $('#hfSupportType').value;
  const user = auth?.currentUser;
  const body = `${message}\n\n---\nCategory: ${category}\nUser ID: ${user?.uid || 'not signed in'}\nApp version: 1.0.0`;
  const logText = diagnostics.slice(-200).join('\n') || 'No diagnostic errors captured in this session.';
  const logFile = new File([logText], 'habitforge-diagnostics.txt', {type: 'text/plain'});
  const files = [logFile, ...screenshots];
  if (window.HF_NATIVE) {
    try {
      const {canCompose} = await MailComposer.canComposeMail();
      if (!canCompose) return toast('No email app is configured on this device.');
      const attachments = await Promise.all(files.map(async file => ({
        name: file.name,
        data: await fileToBase64(file)
      })));
      closeSheet();
      await MailComposer.composeMail({
        to: [SUPPORT_EMAIL],
        subject: `HabitForge ${category}`,
        body,
        attachments
      });
      return;
    } catch (error) {
      logDiagnostic(`Opening support email failed: ${error.message}`);
      return toast('Could not open an email composer. Check that an email app is installed and try again.');
    }
  }
  if (navigator.share && navigator.canShare?.({files})) {
    try {
      await navigator.share({title: `HabitForge ${category}`, text: `To: ${SUPPORT_EMAIL}\n\n${body}`, files});
      closeSheet();
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
      logDiagnostic(`Support share failed: ${error.message}`);
    }
  }
  closeSheet();
  const mailBody = `${body}\n\n--- Recent diagnostic logs ---\n${logText.slice(-12000)}${screenshots.length ? '\n\nYour email app does not support automatic attachment from this app. Please attach the selected screenshots manually.' : ''}`;
  window.location.href = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`HabitForge ${category}`)}&body=${encodeURIComponent(mailBody)}`;
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(reader.error || new Error('Could not read attachment.'));
    reader.readAsDataURL(file);
  });
}

function initSocial() {
  if (FIREBASE_READY) {
    try {
      if (!firebase.apps.length) firebase.initializeApp(CONFIG);
      auth = firebase.auth();
      db = firebase.firestore();
      auth.onAuthStateChanged(user => {
        window.HF.currentUser = user;
        window.dispatchEvent(new Event('hf-auth-change'));
        if (window.HF.onFeedChanged) window.HF.onFeedChanged();
      });
    } catch (error) {
      logDiagnostic(`Firebase initialization failed: ${error.message}`);
    }
  }
  window.HF = {
    currentUser: null,
    openAccount,
    openSupport,
    composePost,
    renderFeed: renderSocialFeed,
    onFeedChanged: () => {
      const container = $('#social-feed');
      if (container) renderSocialFeed(container);
    }
  };
}

window.HF = window.HF || {};
window.HF_LOG_DIAGNOSTICS = () => diagnostics.slice();
export {initSocial, renderSocialFeed};
