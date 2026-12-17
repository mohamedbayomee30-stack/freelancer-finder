const root = document.documentElement;
const storedLanguage = (() => { try { return localStorage.getItem('language'); } catch { return null; } })();
let currentLanguage = storedLanguage === 'en' ? 'en' : 'ar';
const tokenKey = 'ff_token';
const userKey = 'ff_user';
const $ = (id) => document.getElementById(id);
const t = (ar, en) => currentLanguage === 'ar' ? ar : en;
function readStoredValue(key) {
  try { const value = localStorage.getItem(key); if (value) return value; } catch {}
  try { return sessionStorage.getItem(key) || ''; } catch { return ''; }
}
function writeStoredValue(key, value) {
  let saved = false;
  for (const storage of [localStorage, sessionStorage]) {
    try { storage.setItem(key, value); saved = true; } catch {}
  }
  return saved;
}
function getToken() { return readStoredValue(tokenKey); }
function getUser() { try { return JSON.parse(readStoredValue(userKey) || 'null'); } catch { return null; } }
function setSession(data) {
  if (!data?.token || !data?.user?.role) throw new Error(t('لم يستطع الموقع تأكيد جلسة الدخول. حاول مرة أخرى.','The app could not confirm your sign-in session. Please try again.'));
  const tokenSaved = writeStoredValue(tokenKey, data.token);
  const userSaved = writeStoredValue(userKey, JSON.stringify(data.user));
  if (!tokenSaved || !userSaved) {
    clearSession();
    throw new Error(t('المتصفح منع حفظ جلسة الدخول. فعّل تخزين الموقع ثم حاول مرة أخرى.','The browser blocked session storage. Enable site storage and try again.'));
  }
}
function destinationForRole(role, onboardingCompleted = false) {
  if (role === 'freelancer') return onboardingCompleted ? 'freelancer-profile.html' : 'freelancer-onboarding.html';
  if (role === 'admin') return 'admin-dashboard.html';
  return 'client-dashboard.html';
}
function clearSession() { for (const storage of [localStorage, sessionStorage]) { try { storage.removeItem(tokenKey); storage.removeItem(userKey); } catch {} } }
// Page access and onboarding redirects are handled only after /api/auth/me
// confirms the current server-side account. Never route from stale cached user data.
async function api(path, options = {}) {
  if (window.location.protocol === 'file:') {
    throw new Error(t('لا تفتح الموقع بالنقر على index.html مباشرة. شغّل start.bat أولاً ثم افتح http://localhost:4173.','Do not open index.html directly. Run start.bat first, then open http://localhost:4173.'));
  }
  const headers = { 'Content-Type': 'application/json', 'Accept-Language': currentLanguage, ...(options.headers || {}) };
  if (getToken()) headers.Authorization = `Bearer ${getToken()}`;
  let response;
  try { response = await fetch(path, { ...options, headers }); }
  catch (error) {
    throw new Error(t('تعذر الاتصال بخادم الموقع. شغّل ملف start.bat الموجود داخل مجلد Project وانتظر فتح الموقع، ثم جرّب مرة أخرى.','Could not connect to the app server. Run start.bat inside the Project folder, wait for the site to open, then try again.'));
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || t('حصل خطأ. حاول مرة أخرى.','Something went wrong. Please try again.'));
    error.status = response.status;
    throw error;
  }
  return data;
}
function notify(message, type='error') {
  let box = $('appNotice');
  if (!box) { box = document.createElement('div'); box.id='appNotice'; box.className='app-notice'; document.body.appendChild(box); }
  box.textContent = message; box.dataset.type=type; box.classList.add('visible');
  window.clearTimeout(notify.timer); notify.timer=window.setTimeout(()=>box.classList.remove('visible'),4500);
}
function applyTheme(theme) {
  const selectedTheme = theme === 'dark' ? 'dark' : 'light';
  root.dataset.theme = selectedTheme;
  document.body.dataset.theme = selectedTheme;
  try { localStorage.setItem('theme', selectedTheme); } catch {}
  document.querySelectorAll('[data-theme-toggle]').forEach(button => {
    button.textContent = selectedTheme === 'dark' ? '☀️' : '🌙';
    const label = selectedTheme === 'dark'
      ? t('تفعيل الوضع الفاتح', 'Switch to light mode')
      : t('تفعيل الوضع الداكن', 'Switch to dark mode');
    button.setAttribute('aria-label', label);
    button.setAttribute('title', label);
  });
}
function applyLocalizedText(element, value) {
  if (!element || element.dataset.keepMarkup === 'true') return;
  // When translated children exist, they own their text. Do not overwrite their markup.
  if (element.querySelector('[data-ar][data-en]')) return;
  const directTextNodes = [...element.childNodes].filter(node => node.nodeType === Node.TEXT_NODE);
  if (element.children.length === 0) {
    element.textContent = value;
    return;
  }
  if (directTextNodes.length) {
    directTextNodes[0].nodeValue = value;
    directTextNodes.slice(1).forEach(node => node.remove());
    return;
  }
  // Preserve icons/SVGs and add the localized caption without replacing child elements.
  element.appendChild(document.createTextNode(value));
}
const localizedPageTitles = {
  'index.html': ['Freelancer Finder | تسجيل الدخول', 'Freelancer Finder | Sign in'],
  'admin-dashboard.html': ['لوحة الإدارة | Freelancer Finder', 'Admin dashboard | Freelancer Finder'],
  'client-chats.html': ['المحادثات | Freelancer Finder', 'Messages | Freelancer Finder'],
  'client-dashboard.html': ['الرئيسية | Freelancer Finder', 'Home | Freelancer Finder'],
  'client-freelancers.html': ['استكشف المستقلين | Freelancer Finder', 'Find freelancers | Freelancer Finder'],
  'client-offers.html': ['الطلبات والعروض | Freelancer Finder', 'Requests and offers | Freelancer Finder'],
  'client-projects.html': ['مشاريعي | Freelancer Finder', 'My projects | Freelancer Finder'],
  'community.html': ['المجتمع | Freelancer Finder', 'Community | Freelancer Finder'],
  'freelancer-account.html': ['ملفي المهني | Freelancer Finder', 'My professional profile | Freelancer Finder'],
  'freelancer-messages.html': ['المحادثات | Freelancer Finder', 'Messages | Freelancer Finder'],
  'freelancer-onboarding.html': ['إعداد ملفك المهني | Freelancer Finder', 'Set up your professional profile | Freelancer Finder'],
  'freelancer-opportunities.html': ['فرص العمل | Freelancer Finder', 'Work opportunities | Freelancer Finder'],
  'freelancer-portfolio.html': ['معرض أعمالي | Freelancer Finder', 'My portfolio | Freelancer Finder'],
  'freelancer-profile.html': ['الرئيسية | Freelancer Finder', 'Home | Freelancer Finder'],
  'freelancer-public-profile.html': ['ملف الفريلانسر | Freelancer Finder', 'Freelancer profile | Freelancer Finder'],
  'job-request.html': ['طلب جديد | Freelancer Finder', 'New project request | Freelancer Finder']
};
function applyLanguage(language, { emit = true } = {}) {
  currentLanguage = language === 'en' ? 'en' : 'ar';
  const currentPage = location.pathname.split('/').pop() || 'index.html';
  const pageTitle = localizedPageTitles[currentPage];
  if (pageTitle) document.title = pageTitle[currentLanguage === 'ar' ? 0 : 1];
  root.lang = currentLanguage;
  root.dir = currentLanguage === 'ar' ? 'rtl' : 'ltr';
  try { localStorage.setItem('language', currentLanguage); } catch {}

  document.querySelectorAll('[data-ar][data-en]').forEach(element => {
    const value = element.dataset[currentLanguage];
    if (typeof value === 'string') applyLocalizedText(element, value);
  });
  document.querySelectorAll('[data-placeholder-ar][data-placeholder-en]').forEach(element => {
    element.placeholder = currentLanguage === 'ar' ? element.dataset.placeholderAr : element.dataset.placeholderEn;
  });
  document.querySelectorAll('[data-aria-ar][data-aria-en]').forEach(element => {
    element.setAttribute('aria-label', currentLanguage === 'ar' ? element.dataset.ariaAr : element.dataset.ariaEn);
  });
  document.querySelectorAll('[data-title-ar][data-title-en]').forEach(element => {
    element.setAttribute('title', currentLanguage === 'ar' ? element.dataset.titleAr : element.dataset.titleEn);
  });
  document.querySelectorAll('[data-alt-ar][data-alt-en]').forEach(element => {
    element.setAttribute('alt', currentLanguage === 'ar' ? element.dataset.altAr : element.dataset.altEn);
  });
  document.querySelectorAll('[data-set-lang]').forEach(button => {
    const active = button.dataset.setLang === currentLanguage;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
    button.setAttribute('aria-label', button.dataset.setLang === 'ar' ? 'العربية' : 'English');
  });

  const drawer = document.querySelector('.ff-glass-drawer');
  const menu = document.querySelector('.ff-menu-toggle');
  const overlay = document.querySelector('.ff-drawer-overlay');
  const bottom = document.querySelector('.ff-bottom-nav');
  if (drawer) {
    drawer.setAttribute('aria-label', t('القائمة الرئيسية', 'Main menu'));
    drawer.querySelectorAll('.nav-item').forEach(link => {
      const label = link.querySelectorAll('span')[1];
      if (label) link.setAttribute('aria-label', label.textContent.trim());
    });
    drawer.querySelector('.logout-link')?.setAttribute('aria-label', t('تسجيل الخروج', 'Log out'));
  }
  menu?.setAttribute('aria-label', t('فتح القائمة', 'Open menu'));
  overlay?.setAttribute('aria-label', t('إغلاق القائمة', 'Close menu'));
  bottom?.setAttribute('aria-label', t('التنقل الرئيسي', 'Main navigation'));
  bottom?.querySelectorAll('.nav-item').forEach(link => {
    const label = link.querySelectorAll('span')[1];
    if (!label) return;
    const translatedLabel = label.textContent.trim();
    link.setAttribute('aria-label', translatedLabel);
    if (link.dataset.homeTab === 'true') {
      const homeTitle = t('الصفحة الرئيسية — أنت متصل', 'Home — connected');
      link.setAttribute('title', homeTitle);
    }
  });

  const chatTitle = $('chatTitle');
  if (chatTitle) chatTitle.textContent = t('مساعد Freelancer Finder', 'Freelancer Finder Assistant');
  updateChatLanguage();
  if ($('chatQuickActions')) renderQuickActions();
  if (emit) document.dispatchEvent(new CustomEvent('ff:languagechange', { detail: { language: currentLanguage } }));
}
document.addEventListener('ff:languagechange', event => {
  const language = event.detail?.language;
  if ((language === 'ar' || language === 'en') && language !== currentLanguage) {
    // Also synchronize pages with a dedicated control (for example, freelancer onboarding).
    applyLanguage(language, { emit: false });
  }
});
window.addEventListener('storage', event => {
  if (event.key === 'language' && (event.newValue === 'ar' || event.newValue === 'en') && event.newValue !== currentLanguage) applyLanguage(event.newValue);
  if (event.key === 'theme' && (event.newValue === 'dark' || event.newValue === 'light')) applyTheme(event.newValue);
});
applyTheme(localStorage.getItem('theme') || 'dark');
applyLanguage(currentLanguage);
if (window.location.protocol === 'file:') {
  window.addEventListener('DOMContentLoaded', () => notify(t('لتفعيل التسجيل وكلمة المرور، شغّل start.bat داخل مجلد Project ولا تفتح index.html مباشرة.','To enable registration and passwords, run start.bat inside the Project folder instead of opening index.html directly.'), 'info'));
}
const pageName = location.pathname.split('/').pop();
const clientOnlyPages = ['client-dashboard.html','client-freelancers.html','client-projects.html','client-offers.html','client-chats.html','job-request.html','freelancer-public-profile.html'];
const freelancerOnlyPages = ['freelancer-profile.html','freelancer-portfolio.html','freelancer-opportunities.html','freelancer-messages.html','freelancer-account.html','freelancer-onboarding.html'];
const sharedRolePages = ['community.html'];
const adminOnlyPages = ['admin-dashboard.html'];
const protectedPages = [...clientOnlyPages, ...freelancerOnlyPages, ...sharedRolePages, ...adminOnlyPages];
const isProtectedPage = protectedPages.includes(pageName);
const cachedUser = getUser();
window.__ffAuthVerified = !isProtectedPage;
function syncCommunityPageState(user) {
  if (pageName !== 'community.html' || !user) return;
  document.querySelectorAll('[data-community-nav]').forEach(nav => nav.classList.toggle('hidden', nav.dataset.communityNav !== user.role));
  document.querySelectorAll('[data-community-brand]').forEach(brand => brand.classList.toggle('hidden', brand.dataset.communityBrand !== user.role));
  document.querySelectorAll('[data-community-role]').forEach(action => action.classList.toggle('hidden', action.dataset.communityRole !== user.role));
  const name = $('communityHeaderName');
  const role = $('communityHeaderRole');
  const avatar = $('communityHeaderAvatar');
  const account = $('communityHeaderAccount');
  if (name) name.textContent = user.name || t('مستخدم Freelancer Finder', 'Freelancer Finder user');
  if (role) role.textContent = user.role === 'client' ? t('عميل', 'Client') : t('فريلانسر', 'Freelancer');
  if (avatar) {
    const initials = String(user.name || 'FF').trim().split(/\s+/).map(part => part[0] || '').join('').slice(0, 2).toUpperCase() || 'FF';
    const avatarValue = typeof user.avatar === 'string' ? user.avatar : '';
    if (avatarValue.startsWith('data:image/')) {
      const image = document.createElement('img');
      image.src = avatarValue;
      image.alt = '';
      avatar.replaceChildren(image);
    } else avatar.textContent = avatarValue || initials;
  }
  if (account) account.href = user.role === 'client' ? 'client-dashboard.html' : 'freelancer-account.html';
}
function enforceAuthenticatedPageAccess(user) {
  if (!user?.role) return false;
  const role = user.role;
  if (!['client', 'freelancer', 'admin'].includes(role)) {
    clearSession();
    window.__ffRouteRedirecting = true;
    location.replace('index.html');
    return true;
  }
  const freelancerId = new URLSearchParams(location.search).get('id');
  let target = '';
  if (pageName === 'freelancer-profile.html' && role === 'client') {
    target = freelancerId ? `freelancer-public-profile.html?id=${encodeURIComponent(freelancerId)}` : 'client-dashboard.html';
  } else if (pageName === 'community.html' && !['client', 'freelancer'].includes(role)) {
    target = 'admin-dashboard.html';
  } else if (clientOnlyPages.includes(pageName) && role !== 'client') {
    target = role === 'freelancer' ? destinationForRole(role, user.onboardingCompleted) : 'admin-dashboard.html';
  } else if (freelancerOnlyPages.includes(pageName) && role !== 'freelancer') {
    target = role === 'client' ? 'client-dashboard.html' : 'admin-dashboard.html';
  } else if (adminOnlyPages.includes(pageName) && role !== 'admin') {
    target = destinationForRole(role, user.onboardingCompleted);
  } else if (role === 'freelancer' && !user.onboardingCompleted &&
    (freelancerOnlyPages.includes(pageName) || sharedRolePages.includes(pageName)) &&
    pageName !== 'freelancer-onboarding.html') {
    target = 'freelancer-onboarding.html';
  } else if (pageName === 'freelancer-public-profile.html' && !freelancerId) {
    target = 'client-dashboard.html';
  }
  if (!target) return false;
  const targetPage = target.split('?')[0];
  if (targetPage === pageName && target === location.pathname.split('/').pop() + location.search) return false;
  window.__ffRouteRedirecting = true;
  location.replace(target);
  return true;
}
function signalAuthReady() {
  document.documentElement.classList.remove('ff-auth-pending');
  window.__ffAuthVerified = true;
  document.dispatchEvent(new Event('ff:auth-verified'));
}
if (isProtectedPage && !getToken()) {
  window.__ffRouteRedirecting = true;
  location.replace('index.html');
} else if (isProtectedPage && getToken()) {
  const activeToken = getToken();
  api('/api/auth/me').then(({ user }) => {
    if (!user) throw new Error('The session endpoint did not return a user.');
    setSession({ token: activeToken, user });
    syncCommunityPageState(user);
    enforceAuthenticatedPageAccess(user);
    signalAuthReady();
  }).catch(error => {
    if (error.status === 401) {
      clearSession();
      window.__ffRouteRedirecting = true;
      location.replace('index.html');
      return;
    }
    syncCommunityPageState(cachedUser);
    notify(t('تعذر التحقق من الجلسة الآن. تأكد أن الخادم يعمل ثم حدّث الصفحة.', 'Could not verify your session. Make sure the server is running, then refresh the page.'));
    signalAuthReady();
  });
}

/* Shared community feed: persistent posts, comments, likes and share links. */
let communityPostsCache = [];
let communityGroupsCache = [];
let communityPostImageData = '';
let communityTargetScrolled = false;
let communityFeedLoading = false;
let communityGroupsLoading = false;
let communityFeedOffset = 0;
let communityFeedHasMore = false;
async function compressCommunityImage(file) {
  if (!file || !['image/jpeg','image/png','image/webp'].includes(file.type)) {
    throw new Error(t('اختَر صورة بصيغة JPG أو PNG أو WebP.','Choose a JPG, PNG, or WebP image.'));
  }
  if (file.size > 8 * 1024 * 1024) throw new Error(t('حجم الصورة الأصلية أكبر من 8 ميجابايت.','The original image must be smaller than 8 MB.'));
  if (typeof createImageBitmap !== 'function') throw new Error(t('المتصفح لا يدعم معالجة الصور هنا.','This browser does not support image processing here.'));
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 960 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.72));
  if (!blob) throw new Error(t('تعذر تجهيز الصورة.','Could not process the image.'));
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(t('تعذر قراءة الصورة.','Could not read the image.')));
    reader.readAsDataURL(blob);
  });
}
function communityRoleName(role) { return role === 'client' ? t('عميل','Client') : t('فريلانسر','Freelancer'); }
function communityDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString(currentLanguage === 'ar' ? 'ar-EG' : 'en-US', { dateStyle:'medium', timeStyle:'short' });
}
function renderCommunityFeedFromCache() {
  const host = $('communityFeed'); if (!host) return;
  const selectedRole = $('communityAuthorFilter')?.value || 'all';
  const query = String($('communitySearch')?.value || '').trim().toLocaleLowerCase();
  const posts = communityPostsCache.filter(post => {
    if (selectedRole !== 'all' && post.authorRole !== selectedRole) return false;
    const searchable = [post.authorName, post.content].map(value => String(value || '').toLocaleLowerCase()).join(' ');
    return !query || searchable.includes(query);
  });
  if (!posts.length) {
    host.innerHTML = `<div class="empty-state compact"><span class="empty-state-icon">📝</span><strong>${t('لسه مفيش منشورات هنا','No posts here yet')}</strong><p>${t('ابدأ أول منشور أو غيّر الفلتر عشان تشوف منشورات تانية.','Create the first post or change the filter to see other posts.')}</p></div>${communityFeedHasMore ? `<div class="community-load-more-wrap"><button type="button" class="secondary-btn community-load-more" data-community-load-more>${t('تحميل منشورات أقدم','Load older posts')}</button></div>` : ''}`;
    return;
  }
  host.innerHTML = posts.map(post => {
    const initial = String(post.authorName || 'FF').trim().split(/\s+/).map(part => part[0] || '').join('').slice(0,2).toUpperCase() || 'FF';
    const avatar = `<div class="community-avatar" aria-hidden="true">${escapeHtml(post.authorAvatar || initial)}</div>`;
    const roleClass = post.authorRole === 'client' ? 'client' : 'freelancer';
    const attachedImage = typeof post.image === 'string' && /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(post.image)
      ? '<div class="community-post-image-wrap"><img class="community-post-image" src="' + escapeHtml(post.image) + '" alt="' + escapeHtml(t('صورة مرفقة بالمنشور','Post image attachment')) + '" loading="lazy"></div>'
      : '';
    const comments = (post.comments || []).map(comment => {
      const commentInitial = String(comment.authorName || 'FF').trim().split(/\s+/).map(part => part[0] || '').join('').slice(0,2).toUpperCase() || 'FF';
      return `<div class="community-comment"><div class="community-comment-avatar" aria-hidden="true">${escapeHtml(comment.authorAvatar || commentInitial)}</div><div class="community-comment-main"><div class="community-comment-bubble"><div class="community-comment-meta"><strong>${escapeHtml(comment.authorName)}</strong><span class="community-role-tag ${comment.authorRole === 'client' ? 'client' : 'freelancer'}">${communityRoleName(comment.authorRole)}</span><time>${escapeHtml(communityDate(comment.createdAt))}</time></div><p>${escapeHtml(comment.content).replace(/\n/g,'<br>')}</p></div>${comment.canDelete ? `<button type="button" class="community-text-action" data-community-delete-comment data-post-id="${escapeHtml(post.id)}" data-comment-id="${escapeHtml(comment.id)}">${t('حذف التعليق','Delete comment')}</button>` : ''}</div></div>`;
    }).join('');
    const postId = escapeHtml(post.id);
    const highlighted = new URLSearchParams(location.search).get('post') === post.id;
    return `<article class="community-post ${highlighted ? 'community-post-highlight' : ''}" id="community-post-${postId}" data-community-post-id="${postId}">
      <header class="community-post-header">${avatar}<div class="community-author"><div class="community-author-line"><strong>${escapeHtml(post.authorName)}</strong><span class="community-role-tag ${roleClass}">${communityRoleName(post.authorRole)}</span></div><time>${escapeHtml(communityDate(post.createdAt))}</time></div>${post.isMine ? `<button class="community-delete-post" type="button" data-community-delete-post data-post-id="${postId}" aria-label="${t('حذف المنشور','Delete post')}" title="${t('حذف المنشور','Delete post')}">×</button>` : ''}</header>
      <div class="community-post-content">${escapeHtml(post.content).replace(/\n/g,'<br>')}</div>
      ${attachedImage}
      <div class="community-post-stats"><span>${Number(post.likeCount)||0} ${t('إعجاب','likes')}</span><span>${Number(post.commentCount)||0} ${t('تعليق','comments')}</span><span>${Number(post.shareCount)||0} ${t('مشاركة','shares')}</span></div>
      <div class="community-post-actions">
        <button type="button" class="community-action ${post.likedByMe ? 'is-liked' : ''}" data-community-like data-post-id="${postId}" aria-pressed="${Boolean(post.likedByMe)}"><span aria-hidden="true">♥</span> ${post.likedByMe ? t('أعجبني','Liked') : t('إعجاب','Like')}</button>
        <button type="button" class="community-action" data-community-focus-comments data-post-id="${postId}"><span aria-hidden="true">💬</span> ${t('تعليق','Comment')}</button>
        <button type="button" class="community-action" data-community-share data-post-id="${postId}"><span aria-hidden="true">↗</span> ${t('مشاركة','Share')}</button>
      </div>
      <section class="community-comments"><div class="community-comments-list">${comments || `<p class="community-no-comments">${t('لا توجد تعليقات بعد. كن أول من يعلّق.','No comments yet. Be the first to comment.')}</p>`}</div>
        <form class="community-comment-form" data-post-id="${postId}"><label class="sr-only" for="comment-${postId}">${t('اكتب تعليقك','Write a comment')}</label><textarea id="comment-${postId}" name="content" rows="1" maxlength="800" required placeholder="${t('اكتب تعليقًا...','Write a comment...')}"></textarea><button type="submit" class="primary-btn">${t('إرسال','Post')}</button></form>
      </section>
    </article>`;
  }).join('') + (communityFeedHasMore ? `<div class="community-load-more-wrap"><button type="button" class="secondary-btn community-load-more" data-community-load-more>${t('تحميل منشورات أقدم','Load older posts')}</button></div>` : '');
  const shareTarget = new URLSearchParams(location.search).get('post');
  const target = shareTarget ? document.getElementById(`community-post-${shareTarget}`) : null;
  if (target && !communityTargetScrolled) { communityTargetScrolled = true; target.scrollIntoView({ behavior:'smooth', block:'center' }); }
}

function renderCommunityGroupsFromCache() {
  const host = $("communityGroupsList"); if (!host) return;
  if (!communityGroupsCache.length) {
    host.innerHTML = '<div class="empty-state compact"><span class="empty-state-icon">👥</span><strong>' + t("لسه مفيش جروبات","No groups yet") + '</strong><p>' + t("ابدأ بإنشاء أول جروب للمجتمع.","Create the first community group.") + '</p></div>';
    return;
  }
  host.innerHTML = communityGroupsCache.map(group => {
    const topic = group.topic ? '<span class="community-group-topic">' + escapeHtml(group.topic) + '</span>' : "";
    const joined = Boolean(group.joinedByMe);
    return '<article class="community-group-card" data-community-group-id="' + escapeHtml(group.id) + '">' +
      '<header class="community-group-header"><span class="community-group-icon" aria-hidden="true">👥</span><div class="community-group-heading"><strong>' + escapeHtml(group.name) + '</strong>' + topic + '</div></header>' +
      '<p class="community-group-description">' + escapeHtml(group.description).replace(/\n/g,"<br>") + '</p>' +
      '<div class="community-group-meta"><span>' + (Number(group.memberCount)||0) + ' ' + t("عضو","members") + '</span><span>' + (group.isMine ? t("أنشأته أنت","Created by you") : escapeHtml(group.creatorName || "")) + '</span></div>' +
      '<button type="button" class="community-group-join ' + (joined ? "joined" : "") + '" data-community-group-join data-group-id="' + escapeHtml(group.id) + '" aria-pressed="' + joined + '">' + (joined ? t("✓ انضممت للجروب","✓ Joined") : t("انضم للجروب","Join group")) + '</button>' +
    '</article>';
  }).join("");
}
async function loadCommunityGroups({ quiet = false } = {}) {
  const host = $("communityGroupsList"); if (!host || communityGroupsLoading) return;
  if (!["client","freelancer"].includes(getUser()?.role)) {
    host.innerHTML = '<p class="muted">' + t("سجّل الدخول بحساب عميل أو فريلانسر لعرض الجروبات.","Sign in as a client or freelancer to view groups.") + '</p>';
    return;
  }
  if (!quiet) host.innerHTML = '<p class="muted">' + t("جاري تحميل الجروبات...","Loading groups...") + '</p>';
  communityGroupsLoading = true;
  try {
    const { groups = [] } = await api("/api/community/groups");
    communityGroupsCache = groups;
    renderCommunityGroupsFromCache();
  } catch (error) {
    if (!quiet) host.innerHTML = '<p class="muted">' + escapeHtml(error.message) + '</p>';
  } finally {
    communityGroupsLoading = false;
  }
}

async function loadCommunityFeed({ quiet = false, append = false } = {}) {
  const host = $('communityFeed'); if (!host || communityFeedLoading) return;
  if (!['client','freelancer'].includes(getUser()?.role)) {
    host.innerHTML = `<p class="muted">${t('سجّل الدخول بحساب عميل أو فريلانسر لعرض المجتمع.','Sign in as a client or freelancer to view the community.')}</p>`;
    return;
  }
  if (!append) { communityFeedOffset = 0; communityFeedHasMore = false; }
  if (!quiet && !append) host.innerHTML = `<p class="muted">${t('جاري تحميل المنشورات...','Loading posts...')}</p>`;
  communityFeedLoading = true;
  try {
    const offset = append ? communityFeedOffset : 0;
    const { posts = [], hasMore = false, nextOffset } = await api(`/api/community/posts?offset=${offset}&limit=25`);
    communityPostsCache = append ? communityPostsCache.concat(posts) : posts;
    communityFeedOffset = Number.isInteger(nextOffset) ? nextOffset : communityPostsCache.length;
    communityFeedHasMore = Boolean(hasMore);
    renderCommunityFeedFromCache();
  } catch (error) { if (!quiet) host.innerHTML = `<p class="muted">${escapeHtml(error.message)}</p>`; }
  finally { communityFeedLoading = false; }
}
document.addEventListener('input', event => {
  if (event.target.closest('#communityGlobalSearch')) {
    const feedSearch = $('communitySearch');
    if (feedSearch) { feedSearch.value = event.target.value; renderCommunityFeedFromCache(); }
  }
  if (event.target.closest('#communityPostContent')) {
    const counter = $('communityPostCharCount'); if (counter) counter.textContent = String(event.target.value.length);
  }
  if (event.target.closest('#communitySearch')) renderCommunityFeedFromCache();
});
document.addEventListener('change', async event => {
  if (event.target.closest('#communityAuthorFilter')) renderCommunityFeedFromCache();
  if (event.target.closest('#communityPostImageInput')) {
    const file = event.target.files?.[0];
    if (!file) return;
    const input = event.target;
    const button = document.querySelector('[data-community-composer-image]');
    if (button) button.disabled = true;
    try {
      communityPostImageData = await compressCommunityImage(file);
      const preview = $('communityImagePreview');
      const previewImg = $('communityImagePreviewImg');
      if (previewImg) previewImg.src = communityPostImageData;
      if (preview) preview.classList.remove('hidden');
    } catch (error) {
      communityPostImageData = '';
      input.value = '';
      notify(error.message || t('تعذر إضافة الصورة.','Could not attach the image.'), 'error');
    } finally { if (button) button.disabled = false; }
  }
});
document.addEventListener('submit', async event => {
  const groupForm = event.target.closest('#communityGroupForm');
  if (groupForm) {
    event.preventDefault();
    const formData = new FormData(groupForm);
    const payload = {
      name: String(formData.get('name') || '').trim(),
      topic: String(formData.get('topic') || '').trim(),
      description: String(formData.get('description') || '').trim()
    };
    const button = groupForm.querySelector('[type="submit"]'); if (button) button.disabled = true;
    try {
      await api('/api/community/groups', { method:'POST', body:JSON.stringify(payload) });
      groupForm.reset(); groupForm.classList.add('hidden');
      const toggle = document.querySelector('[data-community-toggle-group-form]'); if (toggle) toggle.setAttribute('aria-expanded','false');
      await loadCommunityGroups({ quiet:true });
      notify(t('تم إنشاء الجروب بنجاح.','Group created successfully.'), 'success');
    } catch (error) { notify(error.message); }
    finally { if (button?.isConnected) button.disabled = false; }
    return;
  }
  const postForm = event.target.closest('#communityPostForm');
  if (postForm) {
    event.preventDefault();
    const textarea = postForm.elements.namedItem('content');
    const content = String(textarea?.value || '').trim(); if (!content) return;
    const button = postForm.querySelector('[type="submit"]'); button.disabled = true;
    try {
      await api('/api/community/posts', { method:'POST', body:JSON.stringify({ content, image:communityPostImageData || null }) });
      postForm.reset(); communityPostImageData = '';
      if ($('communityImagePreviewImg')) $('communityImagePreviewImg').removeAttribute('src');
      $('communityImagePreview')?.classList.add('hidden');
      if ($('communityPostImageInput')) $('communityPostImageInput').value = '';
      const counter = $('communityPostCharCount'); if (counter) counter.textContent = '0';
      $('communityAuthorFilter').value = 'all'; $('communitySearch').value = ''; if ($('communityGlobalSearch')) $('communityGlobalSearch').value = '';
      $('communityEmojiPicker')?.classList.add('hidden'); document.querySelector('[data-community-emoji-toggle]')?.setAttribute('aria-expanded','false');
      await loadCommunityFeed({ quiet:true }); notify(t('تم نشر البوست بنجاح.','Your post was published.'), 'success');
    } catch (error) { notify(error.message); }
    finally { if (button.isConnected) button.disabled = false; }
    return;
  }
  const commentForm = event.target.closest('.community-comment-form');
  if (commentForm) {
    event.preventDefault();
    const textarea = commentForm.elements.namedItem('content');
    const content = String(textarea?.value || '').trim(); if (!content) return;
    const button = commentForm.querySelector('[type="submit"]'); button.disabled = true;
    try {
      await api(`/api/community/posts/${encodeURIComponent(commentForm.dataset.postId)}/comments`, { method:'POST', body:JSON.stringify({ content }) });
      await loadCommunityFeed({ quiet:true }); notify(t('تم إضافة تعليقك.','Your comment was added.'), 'success');
    } catch (error) { notify(error.message); }
    finally { if (button.isConnected) button.disabled = false; }
  }
});
document.addEventListener('click', async event => {
  const loadMoreButton = event.target.closest('[data-community-load-more]');
  if (loadMoreButton) {
    loadMoreButton.disabled = true;
    await loadCommunityFeed({ quiet:true, append:true });
    return;
  }
  const imageTool = event.target.closest('[data-community-composer-image]');
  if (imageTool) { $('communityPostImageInput')?.click(); return; }
  const removeImage = event.target.closest('[data-community-remove-image]');
  if (removeImage) {
    communityPostImageData = '';
    if ($('communityPostImageInput')) $('communityPostImageInput').value = '';
    if ($('communityImagePreviewImg')) $('communityImagePreviewImg').removeAttribute('src');
    $('communityImagePreview')?.classList.add('hidden');
    return;
  }
  const emojiToggle = event.target.closest('[data-community-emoji-toggle]');
  if (emojiToggle) {
    const picker = $('communityEmojiPicker');
    if (!picker) return;
    const open = picker.classList.contains('hidden');
    picker.classList.toggle('hidden', !open);
    emojiToggle.setAttribute('aria-expanded', String(open));
    return;
  }
  const emojiChoice = event.target.closest('[data-community-emoji]');
  if (emojiChoice) {
    const textarea = $('communityPostContent');
    if (textarea) {
      const emoji = emojiChoice.dataset.communityEmoji || '';
      const start = textarea.selectionStart ?? textarea.value.length;
      const end = textarea.selectionEnd ?? start;
      textarea.setRangeText(emoji, start, end, 'end');
      textarea.dispatchEvent(new Event('input', { bubbles:true }));
      textarea.focus();
    }
    $('communityEmojiPicker')?.classList.add('hidden');
    document.querySelector('[data-community-emoji-toggle]')?.setAttribute('aria-expanded','false');
    return;
  }
  const linkTool = event.target.closest('[data-community-link-insert]');
  if (linkTool) {
    const rawUrl = window.prompt(t('اكتب الرابط الذي تريد إضافته للمنشور','Enter the link to add to your post'));
    if (!rawUrl || !rawUrl.trim()) return;
    let link = rawUrl.trim();
    if (!/^https?:\/\//i.test(link)) link = 'https://' + link;
    try {
      const parsed = new URL(link);
      if (!['http:','https:'].includes(parsed.protocol)) throw new Error('Unsupported link protocol');
      const textarea = $('communityPostContent');
      if (textarea) {
        const start = textarea.selectionStart ?? textarea.value.length;
        const end = textarea.selectionEnd ?? start;
        const prefix = textarea.value && start === textarea.value.length && !textarea.value.endsWith(' ') && !textarea.value.endsWith('\n') ? '\n' : '';
        textarea.setRangeText(prefix + parsed.href, start, end, 'end');
        textarea.dispatchEvent(new Event('input', { bubbles:true }));
        textarea.focus();
      }
    } catch {
      notify(t('الرابط غير صحيح.','The link is not valid.'), 'error');
    }
    return;
  }
  const focusComposer = event.target.closest('[data-community-focus-composer]');
  if (focusComposer) {
    const composer = $('communityPostContent');
    composer?.scrollIntoView({ behavior:'smooth', block:'center' });
    composer?.focus({ preventScroll:true });
    return;
  }
  const toggleGroupForm = event.target.closest('[data-community-toggle-group-form]');
  if (toggleGroupForm) {
    const form = $('communityGroupForm'); if (!form) return;
    const willOpen = form.classList.contains('hidden');
    form.classList.toggle('hidden', !willOpen);
    toggleGroupForm.setAttribute('aria-expanded', String(willOpen));
    if (willOpen) {
      form.scrollIntoView({ behavior:'smooth', block:'nearest' });
      form.querySelector('input[name="name"]')?.focus({ preventScroll:true });
    }
    return;
  }
  const groupJoinButton = event.target.closest('[data-community-group-join]');
  if (groupJoinButton) {
    groupJoinButton.disabled = true;
    try {
      const result = await api('/api/community/groups/' + encodeURIComponent(groupJoinButton.dataset.groupId) + '/join', { method:'POST', body:'{}' });
      await loadCommunityGroups({ quiet:true });
      notify(result.joined ? t('انضممت للجروب.','You joined the group.') : t('غادرت الجروب.','You left the group.'), 'success');
    } catch (error) { notify(error.message); }
    finally { if (groupJoinButton.isConnected) groupJoinButton.disabled = false; }
    return;
  }
  const likeButton = event.target.closest('[data-community-like]');
  if (likeButton) {
    likeButton.disabled = true;
    try { await api(`/api/community/posts/${encodeURIComponent(likeButton.dataset.postId)}/like`, { method:'POST', body:'{}' }); await loadCommunityFeed({ quiet:true }); }
    catch (error) { notify(error.message); }
    finally { if (likeButton.isConnected) likeButton.disabled = false; }
    return;
  }
  const commentButton = event.target.closest('[data-community-focus-comments]');
  if (commentButton) { document.getElementById(`community-post-${commentButton.dataset.postId}`)?.querySelector('.community-comment-form textarea')?.focus(); return; }
  const shareButton = event.target.closest('[data-community-share]');
  if (shareButton) {
    shareButton.disabled = true;
    try {
      const post = communityPostsCache.find(item => item.id === shareButton.dataset.postId);
      if (!post) throw new Error(t('المنشور غير موجود.','Post not found.'));
      const url = new URL('community.html', location.href); url.searchParams.set('post', post.id);
      const shareData = { title:'Freelancer Finder Community', text:String(post.content || '').slice(0,180), url:url.toString() };
      if (typeof navigator.share === 'function') await navigator.share(shareData);
      else if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(url.toString());
      else { const manualCopy = window.prompt(t('انسخ رابط المنشور التالي لمشاركته','Copy this post link to share it'), url.toString()); if (manualCopy === null) return; }
      await api(`/api/community/posts/${encodeURIComponent(post.id)}/share`, { method:'POST', body:'{}' });
      notify(t('تم تجهيز رابط المنشور للمشاركة.','The post link is ready to share.'), 'success');
      await loadCommunityFeed({ quiet:true });
    } catch (error) { if (error?.name !== 'AbortError') notify(error.message || t('تعذرت مشاركة المنشور.','Could not share the post.')); }
    finally { if (shareButton.isConnected) shareButton.disabled = false; }
    return;
  }
  const deletePostButton = event.target.closest('[data-community-delete-post]');
  if (deletePostButton) {
    if (!window.confirm(t('هل تريد حذف هذا المنشور نهائيًا؟','Delete this post permanently?'))) return;
    deletePostButton.disabled = true;
    try { await api(`/api/community/posts/${encodeURIComponent(deletePostButton.dataset.postId)}`, { method:'DELETE' }); await loadCommunityFeed({ quiet:true }); notify(t('تم حذف المنشور.','Post deleted.'), 'success'); }
    catch (error) { notify(error.message); }
    finally { if (deletePostButton.isConnected) deletePostButton.disabled = false; }
    return;
  }
  const deleteCommentButton = event.target.closest('[data-community-delete-comment]');
  if (deleteCommentButton) {
    if (!window.confirm(t('هل تريد حذف التعليق؟','Delete this comment?'))) return;
    deleteCommentButton.disabled = true;
    try { await api(`/api/community/posts/${encodeURIComponent(deleteCommentButton.dataset.postId)}/comments/${encodeURIComponent(deleteCommentButton.dataset.commentId)}`, { method:'DELETE' }); await loadCommunityFeed({ quiet:true }); notify(t('تم حذف التعليق.','Comment deleted.'), 'success'); }
    catch (error) { notify(error.message); }
    finally { if (deleteCommentButton.isConnected) deleteCommentButton.disabled = false; }
  }
});



document.addEventListener('click', async (event) => {
  const themeButton=event.target.closest('[data-theme-toggle]'); if(themeButton){applyTheme(root.dataset.theme==='dark'?'light':'dark');return;}
  const languageButton = event.target.closest('[data-set-lang]');
  if (languageButton) { applyLanguage(languageButton.dataset.setLang); return; }
  if(event.target.closest('#showRegisterBtn')){$('loginForm')?.classList.add('hidden');$('registerForm')?.classList.remove('hidden');return;}
  if(event.target.closest('#showLoginBtn')){$('registerForm')?.classList.add('hidden');$('loginForm')?.classList.remove('hidden');return;}
  if(event.target.closest('.logout-link')) { event.preventDefault(); try { await api('/api/auth/logout',{method:'POST',body:'{}'}); } catch {} clearSession(); window.location.href='index.html'; }
  if(event.target.closest('[data-forgot-password]')) notify(t('لاستعادة الحساب، تواصل مع إدارة المنصة. خدمة استعادة كلمة المرور بالبريد تحتاج إعدادًا قبل النشر.','For account recovery, contact the platform administrator. Email-based password reset must be configured before launch.'),'info');
});

document.addEventListener('ff:languagechange', () => {
  if ($('publicProjectsList')) renderPublicProjectsFromCache();
  if ($('liveFreelancerList')) renderFreelancers();
  if ($('clientProjectProposals')) renderProjects();
  if ($('communityFeed')) renderCommunityFeedFromCache();
  if ($('clientOffers') || $('freelancerOffers')) renderLiveOffers();
  if ($('clientChats') || $('freelancerChats')) renderConversationContacts();
  if ($('availableProjectsList')) renderClientWorkspaceProjects();
  if ($('publicFreelancerProfile')) renderProfile();
  if ($('freelancerPortfolioProjects')) renderFreelancerPortfolio();
  if ($('communityGroupsList')) renderCommunityGroupsFromCache();
});

const loginForm=$('loginForm');
if(loginForm) loginForm.addEventListener('submit',async event=>{
  event.preventDefault(); const button=loginForm.querySelector('[type="submit"]'); button.disabled=true;
  try { const data=await api('/api/auth/login',{method:'POST',body:JSON.stringify({email:$('emailInput').value.trim(),password:$('passwordInput').value})}); setSession(data); window.location.href=destinationForRole(data.user?.role, data.user?.onboardingCompleted); }
  catch(error){notify(error.message);} finally {button.disabled=false;}
});
const registerForm=$('registerForm');
if(registerForm) registerForm.addEventListener('submit',async event=>{
  event.preventDefault(); const button=registerForm.querySelector('[type="submit"]'); button.disabled=true;
  try { const data=await api('/api/auth/register',{method:'POST',body:JSON.stringify({name:$('registerName').value.trim(),email:$('registerEmail').value.trim(),role:$('accountType').value,password:$('registerPassword').value})}); setSession(data); window.location.href=destinationForRole(data.user?.role, data.user?.onboardingCompleted); }
  catch(error){notify(error.message);} finally {button.disabled=false;}
});

const onboardingForm = $('freelancerOnboardingForm');
if (onboardingForm) {
  const nameInput = $('onboardName');
  const cachedOnboardingUser = getUser();
  if (nameInput) nameInput.value = cachedOnboardingUser?.name || '';
  // Refresh the name from the verified server session, not an old browser cache.
  document.addEventListener('ff:auth-verified', () => {
    const verifiedUser = getUser();
    if (nameInput && verifiedUser?.role === 'freelancer') nameInput.value = verifiedUser.name || '';
  }, { once: true });
    const progress = $('onboardingProgress');
    const requiredFields = Array.from(onboardingForm.querySelectorAll('[required]'));
    const updateProgress = () => {
      if (window.__ffUpdateOnboardingProgress) return window.__ffUpdateOnboardingProgress();
      const completedFields = requiredFields.filter((field) => {
        if (field.type === 'checkbox') return onboardingForm.querySelectorAll(`[name="${field.name}"]:checked`).length > 0;
        return String(field.value || '').trim() !== '';
      }).length;
      const servicesCompleted = onboardingForm.querySelectorAll('[name="onboardServices"]:checked').length > 0 ? 1 : 0;
      if (progress) {
        const percent = Math.round(((completedFields + servicesCompleted) / (requiredFields.length + 1)) * 100);
        progress.style.width = `${percent}%`;
        $('onboardingProgressText').textContent = `${percent}%`;
      }
    };
    onboardingForm.addEventListener('input', updateProgress);
    onboardingForm.addEventListener('change', updateProgress);
    // Load any saved answers if the user returns to this page.
    api('/api/freelancer/profile').then(({ profile }) => {
      if (!profile) return;
      const map = {
        onboardName: 'name', onboardSpecialty: 'category', onboardServices: 'services',
        onboardExperience: currentLanguage === 'en' ? 'experienceEn' : 'experienceAr', onboardSkills: 'skills', onboardTools: 'tools',
        onboardPortfolio: 'portfolio',
        onboardSamples: 'workSamples', onboardBio: currentLanguage === 'en' ? 'bioEn' : 'bioAr',
        onboardWorkType: currentLanguage === 'en' ? 'workTypeEn' : 'workTypeAr',
        onboardRate: 'hourlyRate', onboardAvailability: currentLanguage === 'en' ? 'availabilityEn' : 'availabilityAr', onboardHours: 'weeklyHours',
        onboardLanguages: 'languages', onboardResponse: currentLanguage === 'en' ? 'responseTimeEn' : 'responseTimeAr',
        onboardCommunication: currentLanguage === 'en' ? 'communicationPreferenceEn' : 'communicationPreferenceAr'
      };
      Object.entries(map).forEach(([id, key]) => {
        const el = $(id);
        if (!el || profile[key] === undefined || profile[key] === null) return;
        if (el.type === 'checkbox') {
          const values = Array.isArray(profile[key]) ? profile[key] : [];
          onboardingForm.querySelectorAll(`[name="${el.name}"]`).forEach((box) => {
            const visibleLabel = box.closest('.choice-option')?.textContent?.trim() || '';
            box.checked = values.includes(box.value) || values.includes(visibleLabel);
          });
        } else if (Array.isArray(profile[key])) el.value = profile[key].join(', ');
        else el.value = profile[key];
      });
      updateProgress();
    }).catch(() => {});
    onboardingForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (window.__ffValidateOnboarding && !window.__ffValidateOnboarding()) return;
      const button = onboardingForm.querySelector('[type="submit"]');
      button.disabled = true;
      button.textContent = t('جاري حفظ الملف...', 'Saving profile...');
      const selectedLabel = (id) => {
        const field = $(id);
        return field?.selectedOptions?.[0]?.textContent?.trim() || field?.value || '';
      };
      const services = Array.from(onboardingForm.querySelectorAll('[name="onboardServices"]:checked'))
        .map(el => el.closest('.choice-option')?.textContent?.trim() || el.value);
      const payload = {
        language: currentLanguage,
        name: $('onboardName').value.trim(),
        category: $('onboardSpecialty').value,
        services,
        title: selectedLabel('onboardSpecialty'),
        experience: selectedLabel('onboardExperience'),
        skills: $('onboardSkills').value.trim(),
        tools: $('onboardTools').value.trim(),
        education: '',
        portfolio: $('onboardPortfolio').value.trim(),
        workSamples: $('onboardSamples').value.trim(),
        bio: $('onboardBio').value.trim(),
        workType: selectedLabel('onboardWorkType'),
        rate: $('onboardRate').value,
        availability: selectedLabel('onboardAvailability'),
        weeklyHours: '',
        languages: $('onboardLanguages').value.trim(),
        responseTime: selectedLabel('onboardResponse'),
        communicationPreference: selectedLabel('onboardCommunication'),
        onboardingAnswers: window.__ffCollectOnboardingAnswers ? window.__ffCollectOnboardingAnswers() : {}
      };
      try {
        const result = await api('/api/freelancer/profile', { method: 'POST', body: JSON.stringify(payload) });
        if (result.user) writeStoredValue(userKey, JSON.stringify(result.user));
        notify(t('تم حفظ إجاباتك بنجاح! جاري فتح لوحة الفريلانسر.','Your answers were saved! Opening your freelancer dashboard.'), 'success');
        setTimeout(() => { window.location.href = 'freelancer-profile.html'; }, 650);
      } catch (error) {
        notify(error.message || t('لم نتمكن من حفظ الإجابات. حاول مرة أخرى.','Could not save your answers. Please try again.'));
      } finally {
        button.disabled = false;
        button.textContent = t('حفظ الإجابات والدخول إلى الموقع', 'Save answers and enter the platform');
      }
    });
  updateProgress();
}

const profileForm=$('freelancerProfileForm');
if(profileForm){
  const user=getUser();
  if(user && $('profileName') && !$('profileName').value) $('profileName').value=user.name;
  profileForm.addEventListener('submit',async event=>{event.preventDefault(); const button=profileForm.querySelector('[type="submit"]');button.disabled=true;
    try{const data=await api('/api/freelancer/profile',{method:'POST',body:JSON.stringify({language:currentLanguage,name:$('profileName').value,title:$('profileTitle').value,skills:$('profileSkills').value,experience:$('profileExperience').value,rate:$('profileRate').value,availability:$('profileAvailability').value,bio:$('profileBio').value,portfolio:$('profilePortfolio').value,category:$('profileCategory')?.value||'',tools:$('profileTools')?.value||'',education:$('profileEducation')?.value||'',workSamples:$('profileWorkSamples')?.value||'',workType:$('profileWorkType')?.value||'',languages:$('profileLanguages')?.value||'',responseTime:$('profileResponseTime')?.value||''})}); if(data.user)writeStoredValue(userKey,JSON.stringify(data.user));notify(t('تم حفظ ملفك بنجاح، وأصبح ظاهرًا للعملاء.','Your profile was saved and is now visible to clients.'),'success');setTimeout(()=>window.location.href='freelancer-profile.html',700);}
    catch(error){notify(error.message);}finally{button.disabled=false;}
  });
}

async function renderFreelancers() {
 const searchParams=new URLSearchParams(location.search);const searchInput=$('freelancerSearch');if(searchInput&&searchParams.has('q')&&searchInput.dataset.queryApplied!=='true'){searchInput.value=searchParams.get('q')||'';searchInput.dataset.queryApplied='true';}
 const container=$('liveFreelancerList'); if(!container)return;
 container.innerHTML=`<div class="empty-state"><span class="empty-state-icon">👥</span><h3>${t('بنبحث عن المواهب المناسبة','Finding the right talent')}</h3><p>${t('جاري تحميل ملفات الفريلانسرز...','Loading freelancer profiles...')}</p></div>`;
 try {
   const {freelancers=[]}=await api(`/api/freelancers?language=${encodeURIComponent(currentLanguage)}`);
   const search=String($('freelancerSearch')?.value||'').trim().toLocaleLowerCase();
   const minRating=Number($('freelancerMinRating')?.value||0);
   const minPriceText=String($('freelancerMinPrice')?.value||'').trim();
   const maxPriceText=String($('freelancerMaxPrice')?.value||'').trim();
   const minPrice=minPriceText===''?null:Number(minPriceText);
   const maxPrice=maxPriceText===''?null:Number(maxPriceText);
   const sortMode=$('freelancerSort')?.value||'recommended';
   let filtered=freelancers.filter(f=>{
     const searchable=`${f.name||''} ${f.title||''} ${f.skills||''}`.toLocaleLowerCase();
     if(search && !searchable.includes(search))return false;
     const reviewCount=Number(f.reviewCount||0);
     const rating=reviewCount>0?Number(f.rating||0):0;
     const price=Number(f.rate||0);
     if(minRating>0 && (reviewCount===0 || rating<minRating))return false;
     if(minPrice!==null && Number.isFinite(minPrice) && price<minPrice)return false;
     if(maxPrice!==null && Number.isFinite(maxPrice) && price>maxPrice)return false;
     return true;
   });
   if(sortMode==='rating') filtered.sort((a,b)=>Number(b.reviewCount?b.rating:0)-Number(a.reviewCount?a.rating:0)||Number(a.rate||0)-Number(b.rate||0));
   else if(sortMode==='price-asc') filtered.sort((a,b)=>Number(a.rate||0)-Number(b.rate||0));
   else if(sortMode==='price-desc') filtered.sort((a,b)=>Number(b.rate||0)-Number(a.rate||0));
   const count=$('freelancerResultsCount');
   if(count)count.textContent=t(`عدد النتائج: ${filtered.length} من ${freelancers.length}`,`Results: ${filtered.length} of ${freelancers.length}`);
   if(!filtered.length){
     container.innerHTML=`<div class="empty-state"><span class="empty-state-icon">🔎</span><h3>${t('لا توجد نتائج مطابقة','No matching freelancers')}</h3><p>${t('جرّب تعديل كلمات البحث أو نطاق السعر أو أقل تقييم.','Try changing the search, price range, or minimum rating.')}</p></div>`;
     return;
   }
   container.innerHTML=filtered.map(f=>{
     const reviewCount=Number(f.reviewCount||0);
     const rating=reviewCount>0?Number(f.rating||0):0;
     const fullStars=Math.max(0,Math.min(5,Math.round(rating)));
     const stars='★'.repeat(fullStars)+'☆'.repeat(5-fullStars);
     const ratingMarkup=reviewCount>0
       ? `<div class="freelancer-rating" aria-label="${rating.toFixed(1)} out of 5"><span class="rating-stars">${stars}</span><strong>${rating.toFixed(1)}/5</strong><small>(${reviewCount} ${t('تقييم','reviews')})</small></div>`
       : `<div class="freelancer-rating freelancer-not-rated"><span class="rating-stars">☆☆☆☆☆</span><small>${t('لا توجد تقييمات بعد','Not rated yet')}</small></div>`;
     return `<article class="freelancer-item live-freelancer-card">${avatarMarkup(f,f.name,'avatar')}<div class="freelancer-info"><strong>${escapeHtml(f.name)}</strong><p>${escapeHtml(f.title)}</p><p class="freelancer-skills">${escapeHtml(f.skills)}</p><small>${t('الخبرة: ','Experience: ')}${escapeHtml(f.experience)}</small>${ratingMarkup}</div><div class="freelancer-meta"><span class="rating">${t('السعر','Rate')}: ${Number(f.rate||0).toLocaleString(currentLanguage==='ar'?'ar-EG':'en-US')} / ${t('ساعة','hr')}</span><a class="primary-btn freelancer-profile-link" data-freelancer-profile-link href="freelancer-public-profile.html?id=${encodeURIComponent(f.id)}">${t('عرض الملف والتقييمات','View profile & reviews')}</a></div></article>`;
   }).join('');
 }catch(error){container.innerHTML=`<div class="empty-state"><h3>${t('تعذر تحميل الفريلانسرز','Could not load freelancers')}</h3><p>${escapeHtml(error.message)}</p></div>`;}
}
function escapeHtml(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function initials(name){return String(name||'FF').split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase()||'FF';}
function avatarMarkup(profile,name,className='avatar'){
 const avatar=typeof profile?.avatar==='string'?profile.avatar:'';
 if(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(avatar)) return `<img class="${className} avatar-image" src="${escapeHtml(avatar)}" alt="${escapeHtml(name||'Profile photo')}" loading="lazy">`;
 return `<span class="${className}">${escapeHtml(initials(name))}</span>`;
}
['freelancerSearch','freelancerMinPrice','freelancerMaxPrice'].forEach(id=>$(id)?.addEventListener('input',renderFreelancers));
['freelancerMinRating','freelancerSort'].forEach(id=>$(id)?.addEventListener('change',renderFreelancers));
renderFreelancers();

const jobRequestForm=$('jobRequestForm');
if(jobRequestForm)jobRequestForm.addEventListener('submit',async event=>{event.preventDefault();const button=jobRequestForm.querySelector('[type="submit"]');button.disabled=true;
 try{await api('/api/projects',{method:'POST',body:JSON.stringify({title:$('projectTitle').value,category:$('category').value,budget:$('budget').value,deadline:$('deadline').value,details:$('details').value})});jobRequestForm.reset();notify(t('تم حفظ طلب المشروع بنجاح. سيتم فتح صفحة مشاريعي الآن.','Project request saved. Opening your projects page.'),'success');setTimeout(()=>window.location.href='client-projects.html',850);}
 catch(error){notify(error.message);}finally{button.disabled=false;}
});
async function renderProjects(){
 const body=$('clientProjectsBody');if(!body)return;
 try{
  const {projects=[]}=await api('/api/projects');
  const count=$('projectCount'),openCount=$('openProjectCount'),activeCount=$('activeProjectCount');
  if(count)count.textContent=String(projects.length);
  const normalizedStatus=p=>String(p.status||'open').toLowerCase().replaceAll('-','_').replaceAll(' ','_');
  const open=projects.filter(p=>['open','pending'].includes(normalizedStatus(p))).length;
  const active=projects.filter(p=>['in_progress','active'].includes(normalizedStatus(p))).length;
  if(openCount)openCount.textContent=String(open);
  if(activeCount)activeCount.textContent=String(active);
  if(!projects.length){
    body.innerHTML=`<tr><td colspan="4"><div class="empty-state compact"><span class="empty-state-icon">📭</span><strong>${t('لسه ما أنشأتش أي مشاريع','You have not created any projects yet')}</strong><p>${t('ابدأ بإرسال طلب مشروع جديد عشان تلاقي الفريلانسر المناسب.','Create a project request to find the right freelancer.')}</p><a class="link-btn" href="job-request.html">${t('إنشاء أول مشروع','Create first project')}</a></div></td></tr>`;
  } else {
    body.innerHTML=projects.map(p=>{const status=normalizedStatus(p);const label=status==='completed'?t('مكتمل','Completed'):(['in_progress','active'].includes(status)?t('قيد التنفيذ','In progress'):(status==='closed'?t('مغلق','Closed'):t('مفتوح','Open')));return `<tr><td>${escapeHtml(p.title)}</td><td>${escapeHtml(p.category)}</td><td><span class="badge ${status==='completed'?'accepted':(['in_progress','active'].includes(status)?'in-progress':'pending')}">${label}</span></td><td>${Number(p.budget).toLocaleString()}</td></tr>`;}).join('');
  }
  await renderClientProjectProposals(projects);
 }catch(error){
  body.innerHTML=`<tr><td colspan="4">${escapeHtml(error.message)}</td></tr>`;
  const proposalHost=$('clientProjectProposals');if(proposalHost)proposalHost.innerHTML=`<p class="muted">${escapeHtml(error.message)}</p>`;
 }
}
renderProjects();

async function renderClientProjectProposals(projects){
 const host=$('clientProjectProposals');if(!host)return;
 if(!Array.isArray(projects)||!projects.length){host.innerHTML=`<div class="empty-state compact"><p>${t('لا توجد عروض حتى الآن. عندما يقدم فريلانسر عرضًا على أحد مشاريعك سيظهر هنا.','No proposals yet. Proposals submitted to your projects will appear here.')}</p></div>`;return;}
 try{
  const items=await Promise.all(projects.map(async project=>{
    const {proposals=[]}=await api(`/api/projects/${encodeURIComponent(project.id)}/proposals`);
    return {...project,proposals};
  }));
  const withProposals=items.filter(project=>project.proposals.length);
  if(!withProposals.length){host.innerHTML=`<div class="empty-state compact"><p>${t('لا توجد عروض حتى الآن. عندما يقدم فريلانسر عرضًا على أحد مشاريعك سيظهر هنا.','No proposals yet. Proposals submitted to your projects will appear here.')}</p></div>`;return;}
  host.innerHTML=withProposals.map(project=>{
    const projectStatus=String(project.status||'open').toLowerCase().replaceAll('-','_').replaceAll(' ','_');
    const projectLabel=projectStatus==='completed'?t('مكتمل','Completed'):(['in_progress','active'].includes(projectStatus)?t('قيد التنفيذ','In progress'):t('مفتوح','Open'));
    const proposalCards=project.proposals.map(proposal=>{
      const proposalStatus=String(proposal.status||'submitted').toLowerCase();
      const proposalLabel=proposalStatus==='accepted'?t('مقبول','Accepted'):(proposalStatus==='rejected'?t('غير مختار','Not selected'):t('بانتظار قرارك','Awaiting your decision'));
      const canAccept=projectStatus==='open'&&proposalStatus==='submitted';
      return `<div class="live-item"><strong>${escapeHtml(proposal.freelancerName||t('فريلانسر','Freelancer'))}</strong><p><strong>${t('السعر المقترح: ','Proposed price: ')}$</strong>${Number(proposal.bidAmount).toLocaleString()}</p><p><strong>${t('مدة التنفيذ: ','Delivery time: ')}${Number(proposal.deliveryDays)} ${t('يوم','days')}</strong></p><p>${escapeHtml(proposal.coverLetter||'')}</p><p><strong>${t('الحالة: ','Status: ')}</strong>${proposalLabel}</p>${canAccept?`<div class="live-item-actions"><button type="button" class="primary-btn accept-project-proposal" data-proposal-id="${escapeHtml(proposal.id)}">${t('قبول العرض','Accept proposal')}</button></div>`:''}</div>`;
    }).join('');
    return `<article class="live-item"><div><strong>${escapeHtml(project.title)}</strong><p class="muted">${escapeHtml(project.category||'')} · ${Number(project.budget||0).toLocaleString()} · ${projectLabel}</p></div><div class="live-items">${proposalCards}</div></article>`;
  }).join('');
 }catch(error){host.innerHTML=`<p class="muted">${escapeHtml(error.message)}</p>`;}
}

async function renderProfile(){
 const host=$('publicFreelancerProfile');
 if(!host)return;
 try{
  const params=new URLSearchParams(location.search);
  const id=params.get('id');
  const user=getUser();
  let profile=null;
  let profileReviews=[];
  if(id){
   const result=await api(`/api/freelancers/${encodeURIComponent(id)}?language=${encodeURIComponent(currentLanguage)}`);
   profile=result.freelancer||null;
   profileReviews=Array.isArray(result.reviews)?result.reviews:[];
  }else if(user?.role==='freelancer'){
   const {freelancers=[]}=await api('/api/freelancers');
   profile=freelancers.find(item=>item.userId===user.id)||null;
  }
  if(!profile){
   host.innerHTML=`<div class="empty-state"><span class="empty-state-icon">🧑‍💼</span><h3>${t('ملفك لسه مش مكتمل','Your profile is not complete yet')}</h3><p>${t('أكمل بياناتك عشان تظهر للعملاء وتبدأ تستقبل فرص مناسبة.','Complete your profile to appear to clients and discover opportunities.')}</p><a class="primary-btn" href="freelancer-profile.html?edit=1">${t('إكمال الملف','Complete profile')}</a></div>`;
   return;
  }
  if(user?.role==='freelancer'&&!id){
   [['profileName',profile.name],['profileTitle',profile.title],['profileSkills',profile.skills],['profileExperience',profile.experience],['profileRate',profile.rate],['profileAvailability',profile.availability],['profileBio',profile.bio],['profilePortfolio',profile.portfolio],['profileCategory',profile.category],['profileTools',profile.tools],['profileEducation',profile.education],['profileWorkSamples',profile.workSamples],['profileWorkType',profile.workType],['profileLanguages',profile.languages],['profileResponseTime',profile.responseTime]].forEach(([field,value])=>{const input=$(field);if(input&&!input.value)input.value=value??'';});
  }
  const avatarPreview=$('avatarPreview');
  if(avatarPreview&&typeof profile.avatar==='string'&&/^data:image\/(?:jpeg|png|webp);base64,/.test(profile.avatar)){
   avatarPreview.src=profile.avatar;avatarPreview.classList.remove('hidden');$('avatarPreviewPlaceholder')?.classList.add('hidden');
  }
  const ratingCount=Number(profile.reviewCount||profileReviews.length||0);
  const ratingValue=ratingCount>0?Number(profile.rating||0):0;
  const profileRating=ratingCount>0
   ? `<div class="profile-rating-summary"><span class="rating-stars">${'★'.repeat(Math.max(0,Math.min(5,Math.round(ratingValue))))}${'☆'.repeat(5-Math.max(0,Math.min(5,Math.round(ratingValue))))}</span><strong>${ratingValue.toFixed(1)}/5</strong><small>(${ratingCount} ${t('تقييم','reviews')})</small></div>`
   : `<div class="profile-rating-summary freelancer-not-rated"><span class="rating-stars">☆☆☆☆☆</span><small>${t('لم يحصل على تقييمات بعد','Not rated yet')}</small></div>`;
  host.innerHTML=`<div class="profile-top">${avatarMarkup(profile,profile.name,'avatar profile-avatar')}<div><h2>${escapeHtml(profile.name)}</h2><p class="muted">${escapeHtml(profile.title)} · ${escapeHtml(profile.experience)}</p><span class="rating">${Number(profile.rate).toLocaleString()} ${t('للمشروع/حسب الاتفاق','starting rate')}</span>${profileRating}</div></div><p class="profile-bio">${escapeHtml(profile.bio)}</p><div class="profile-tags">${escapeHtml(profile.skills)}</div><p><strong>${t('التوفر: ','Availability: ')}</strong>${escapeHtml(profile.availability||t('غير محدد','Not specified'))}</p>${profile.portfolio?`<p><strong>${t('معرض الأعمال: ','Portfolio: ')}</strong><a href="${/^https?:\/\//i.test(profile.portfolio)?escapeHtml(profile.portfolio):'#'}" target="_blank" rel="noopener noreferrer">${escapeHtml(profile.portfolio)}</a></p>`:''}${[[t('التخصص','Specialty'),'categoryDisplay'],[t('الخدمات','Services'),'services'],[t('الأدوات','Tools'),'tools'],[t('التعليم والشهادات','Education and certificates'),'education'],[t('نماذج الأعمال','Work samples'),'workSamples'],[t('نوع العمل المفضل','Preferred work type'),'workType'],[t('اللغات','Languages'),'languages'],[t('مستوى الإنجليزية','English level'),'englishLevel'],[t('الساعات الأسبوعية','Weekly hours'),'weeklyHours'],[t('طريقة التواصل','Communication preference'),'communicationPreference'],[t('وقت الرد','Response time'),'responseTime']].filter(([,key])=>profile[key]&&(Array.isArray(profile[key])?profile[key].length:true)).map(([label,key])=>`<p><strong>${label}: </strong>${escapeHtml(Array.isArray(profile[key])?profile[key].join('، '):profile[key])}</p>`).join('')}${user?.role==='client'?`<div class="live-item-actions profile-contact-actions"><button type="button" class="primary-btn request-freelancer" data-freelancer-user="${escapeHtml(profile.userId)}" data-freelancer-name="${escapeHtml(profile.name)}">${t('تقديم طلب','Send a request')}</button><button type="button" class="secondary-btn start-conversation" data-other-user="${escapeHtml(profile.userId)}" data-other-name="${escapeHtml(profile.name)}">${t('مراسلة','Message')}</button><button type="button" class="icon-btn start-conversation" data-other-user="${escapeHtml(profile.userId)}" data-other-name="${escapeHtml(profile.name)}" aria-label="${t('فتح الشات','Open chat')}" title="${t('فتح الشات','Open chat')}">💬</button><a class="secondary-btn" href="#freelancerReviews">${t('التقييمات','Reviews')}</a></div>`:user?.role==='freelancer'?`<div class="live-item-actions"><a class="primary-btn" href="freelancer-onboarding.html">${t('تعديل بيانات الملف','Edit profile details')}</a></div>`:''}`;
  const reviewsHost=$('freelancerReviews');
  if(reviewsHost){
   const sortedReviews=profileReviews.slice().sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
   let eligibleEngagements=[];
   let eligibilityError='';
   if(user?.role==='client'&&id){
    try{
     const result=await api(`/api/freelancers/${encodeURIComponent(id)}/review-eligibility`);
     eligibleEngagements=Array.isArray(result.engagements)?result.engagements:[];
    }catch(error){
     eligibilityError=error.message||t('تعذر التحقق من أهلية التقييم الآن.','Could not check review eligibility right now.');
     console.warn('Could not load completed engagements for reviews.',error);
    }
   }
   const reviewCards=sortedReviews.length?sortedReviews.map(review=>{
    const score=Math.max(0,Math.min(5,Number(review.rating)||0));
    const stars='★'.repeat(score)+'☆'.repeat(5-score);
    const date=review.createdAt?new Date(review.createdAt).toLocaleDateString(currentLanguage==='ar'?'ar-EG':'en-US'):'';
    const engagement=review.engagementTitle?`<small class="freelancer-review-engagement">${t('التعامل: ','Engagement: ')}${escapeHtml(review.engagementTitle)}</small>`:'';
    return `<article class="freelancer-review-card"><div class="freelancer-review-head"><strong>${escapeHtml(review.authorName||t('عميل','Client'))}</strong><span class="rating-stars">${stars}</span><b>${score}/5</b></div><p>${escapeHtml(review.comment||'')}</p>${engagement}<small>${escapeHtml(date)}</small></article>`;
   }).join(''):`<div class="empty-state compact"><span class="empty-state-icon">⭐</span><strong>${t('لا توجد تقييمات حتى الآن','No reviews yet')}</strong><p>${t('ستظهر هنا آراء العملاء بعد اكتمال تعاملاتهم مع الفريلانسر.','Client feedback will appear here after they complete work with this freelancer.')}</p></div>`;
   const eligibilityNote=eligibilityError
    ? `<p class="freelancer-review-note">${escapeHtml(eligibilityError)}</p>`
    : user?.role==='client'&&!eligibleEngagements.length
     ? `<p class="freelancer-review-note">${t('يمكنك التقييم بعد اكتمال مشروع أو طلب تعاملت فيه مع الفريلانسر.','You can leave a review after completing a project or request with this freelancer.')}</p>`
     : '';
   const reviewForm=eligibleEngagements.length?`<form id="freelancerReviewForm" class="freelancer-review-form"><h3>${t('قيّم تجربتك مع الفريلانسر','Review your experience')}</h3><div class="field"><label for="reviewEngagementId">${t('اختار التعامل المكتمل','Choose the completed engagement')}</label><select id="reviewEngagementId" name="engagementId" required>${eligibleEngagements.map(item=>`<option value="${escapeHtml(item.id)}" data-engagement-type="${escapeHtml(item.type)}">${escapeHtml(item.title||t('تعامل مكتمل','Completed engagement'))} · ${item.type==='offer'?t('طلب مباشر','Direct request'):t('مشروع','Project')}</option>`).join('')}</select></div><div class="field"><label>${t('تقييمك من 5 نجوم','Your rating out of 5 stars')}</label><div class="freelancer-review-star-picker" role="radiogroup" aria-label="${t('اختر تقييمًا من نجمة إلى خمس نجوم','Choose one to five stars')}" data-review-star-picker>${[1,2,3,4,5].map(score=>`<button type="button" class="freelancer-review-star ${score<=5?'is-selected':''}" role="radio" aria-checked="${score===5?'true':'false'}" aria-label="${score} ${t('من 5 نجوم','out of 5 stars')}" data-review-rating="${score}" tabindex="${score===5?'0':'-1'}">★</button>`).join('')}</div><input type="hidden" name="rating" value="5"></div><div class="field"><label for="reviewComment">${t('اكتب تعليقك عن التعامل','Write a comment about the experience')}</label><textarea id="reviewComment" name="comment" rows="4" maxlength="3000" required placeholder="${t('احكيلنا عن جودة الشغل، الالتزام، والتواصل مع الفريلانسر...','Share your experience with work quality, reliability, and communication...')}"></textarea></div><button type="submit" class="primary-btn">${t('إرسال التقييم','Submit review')}</button></form>`:'';
   reviewsHost.innerHTML=`<div class="freelancer-reviews-summary"><strong>${ratingCount>0?ratingValue.toFixed(1):'—'}/5</strong><span class="rating-stars">${ratingCount>0?'★'.repeat(Math.max(0,Math.min(5,Math.round(ratingValue))))+'☆'.repeat(5-Math.max(0,Math.min(5,Math.round(ratingValue)))):'☆☆☆☆☆'}</span><small>${ratingCount} ${t('تقييم','reviews')}</small></div><div class="freelancer-reviews-list">${reviewCards}</div>${eligibilityNote}${reviewForm}`;
   const reviewFormNode=$('freelancerReviewForm');
   if(reviewFormNode){
    const ratingInput=reviewFormNode.elements.rating;
    const ratingButtons=[...reviewFormNode.querySelectorAll('[data-review-rating]')];
    const setReviewRating=value=>{
     const score=Math.max(1,Math.min(5,Number(value)||5));
     ratingInput.value=String(score);
     ratingButtons.forEach(button=>{
      const buttonScore=Number(button.dataset.reviewRating);
      button.classList.toggle('is-selected',buttonScore<=score);
      button.setAttribute('aria-checked',String(buttonScore===score));
      button.tabIndex=buttonScore===score?0:-1;
     });
    };
    ratingButtons.forEach(button=>button.addEventListener('click',()=>setReviewRating(button.dataset.reviewRating)));
    const ratingPicker=reviewFormNode.querySelector('[data-review-star-picker]');
    ratingPicker?.addEventListener('keydown',event=>{
     if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
     event.preventDefault();
     const current=Number(ratingInput.value)||5;
     const next=event.key==='Home'?1:event.key==='End'?5:Math.max(1,Math.min(5,current+(event.key==='ArrowRight'?1:-1)));
     setReviewRating(next);
     ratingButtons.find(button=>Number(button.dataset.reviewRating)===next)?.focus();
    });
    reviewFormNode.addEventListener('submit',async event=>{
     event.preventDefault();
     const button=reviewFormNode.querySelector('[type="submit"]');button.disabled=true;
     const selected=reviewFormNode.elements.engagementId.selectedOptions[0];
     const payload={
      engagementType:selected?.dataset.engagementType||'project',
      engagementId:reviewFormNode.elements.engagementId.value,
      targetUserId:profile.userId,
      rating:Number(ratingInput.value),
      comment:reviewFormNode.elements.comment.value.trim()
     };
     try{
      await api('/api/reviews',{method:'POST',body:JSON.stringify(payload)});
      notify(t('شكرًا لك! تم حفظ تقييمك.','Thank you! Your review has been saved.'),'success');
      await renderProfile();
     }catch(error){notify(error.message);}
     finally{if(button.isConnected)button.disabled=false;}
    });
   }
  }
 }catch(error){
  host.innerHTML=`<div class="empty-state"><p>${escapeHtml(error.message)}</p><a class="secondary-btn" href="client-freelancers.html">${t('العودة لقائمة المستقلين','Back to freelancers')}</a></div>`;
 }
}

const avatarUploadForm=$('avatarUploadForm');
if(avatarUploadForm){
  const input=$('avatarFile');
  const preview=$('avatarPreview');
  const placeholder=$('avatarPreviewPlaceholder');
  let preparedAvatar='';
  if(input) input.addEventListener('change',async()=>{
    preparedAvatar='';
    const file=input.files?.[0];
    if(!file){preview?.classList.add('hidden');placeholder?.classList.remove('hidden');return;}
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)){
      notify(t('اختار صورة بصيغة JPG أو PNG أو WebP.','Choose a JPG, PNG, or WebP image.'));
      input.value='';return;
    }
    if(file.size>5*1024*1024){
      notify(t('حجم الصورة أكبر من 5 ميجابايت. اختار صورة أصغر.','Image is over 5 MB. Choose a smaller file.'));
      input.value='';return;
    }
    try{
      if(typeof createImageBitmap!=='function') throw new Error(t('المتصفح لا يدعم تجهيز الصورة. جرّب متصفحًا أحدث.','This browser cannot process the image. Try a newer browser.'));
      const bitmap=await createImageBitmap(file);
      const scale=Math.min(1,560/Math.max(bitmap.width,bitmap.height));
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));
      canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      const context=canvas.getContext('2d');
      if(!context) throw new Error(t('تعذر تجهيز الصورة.','Could not process the image.'));
      context.fillStyle='#ffffff';context.fillRect(0,0,canvas.width,canvas.height);
      context.drawImage(bitmap,0,0,canvas.width,canvas.height);
      bitmap.close?.();
      preparedAvatar=canvas.toDataURL('image/jpeg',0.78);
      if(preparedAvatar.length>700000) throw new Error(t('حجم الصورة بعد التجهيز ما زال كبيرًا. اختار صورة أبسط.','The processed image is still too large. Choose a simpler image.'));
      if(preview){preview.src=preparedAvatar;preview.classList.remove('hidden');}
      placeholder?.classList.add('hidden');
    }catch(error){
      preparedAvatar='';input.value='';notify(error.message||t('تعذر فتح الصورة.','Could not open this image.'));
    }
  });
  avatarUploadForm.addEventListener('submit',async event=>{
    event.preventDefault();
    if(!preparedAvatar){notify(t('اختار صورة واعمل معاينة لها الأول.','Choose a photo and wait for its preview first.'));return;}
    const button=avatarUploadForm.querySelector('[type="submit"]');
    if(button)button.disabled=true;
    try{
      const result=await api('/api/freelancer/avatar',{method:'POST',body:JSON.stringify({avatar:preparedAvatar})});
      const user=getUser();
      if(user){user.avatar=result.avatar;writeStoredValue(userKey,JSON.stringify(user));}
      notify(t('تم حفظ صورة البروفايل بنجاح.','Profile photo saved successfully.'),'success');
      if(input)input.value='';
      preparedAvatar='';
      await renderProfile();
    }catch(error){notify(error.message);}
    finally{if(button)button.disabled=false;}
  });
}

async function renderFreelancerPortfolio() {
  const host = $('freelancerPortfolioProjects');
  if (!host) return;
  const user = getUser();
  const profileId = new URLSearchParams(location.search).get('id');
  const form = $('portfolioProjectForm');
  if (form) form.classList.toggle('hidden', user?.role !== 'freelancer' || Boolean(profileId));
  try {
    const endpoint = user?.role === 'client' && profileId
      ? `/api/freelancers/${encodeURIComponent(profileId)}/portfolio`
      : '/api/freelancer/portfolio';
    const { projects = [] } = await api(endpoint);
    if (!projects.length) {
      host.innerHTML = `<div class="empty-state compact"><p>${user?.role === 'client' ? t('الفريلانسر لم يضف مشاريع إلى معرض أعماله بعد.','This freelancer has not added any portfolio projects yet.') : t('لم تضف أي مشاريع لأعمالك بعد. أضف مشاريعك الحقيقية لتظهر للعملاء هنا.','You have not added any portfolio projects yet. Add your real work so clients can discover it.')}</p></div>`;
      return;
    }
    host.innerHTML = projects.map(project => `<article class="live-item"><strong>${escapeHtml(project.title)}</strong><p class="muted">${escapeHtml(project.category)}</p><p>${escapeHtml(project.description)}</p>${project.link ? `<p><a href="${escapeHtml(project.link)}" target="_blank" rel="noopener noreferrer">${t('عرض المشروع','View project')}</a></p>` : ''}${user?.role === 'freelancer' && !profileId ? `<div class="live-item-actions"><button type="button" class="secondary-btn delete-portfolio-project" data-project-id="${escapeHtml(project.id)}">${t('حذف المشروع','Delete project')}</button></div>` : ''}</article>`).join('');
  } catch (error) {
    host.innerHTML = `<p class="muted">${escapeHtml(error.message)}</p>`;
  }
}

renderProfile();

// Client-facing workspace on a freelancer profile; freelancer dashboard remains unchanged.
function setupClientFreelancerWorkspace(){
  const user=getUser(); const params=new URLSearchParams(location.search);
  if(user?.role!=="client"||!params.get("id")||!$("profileView")) return;
  const nav=document.querySelector(".side-nav");
  nav?.querySelector('[data-view="freelancerHomeView"]')?.classList.add("hidden");
  $("freelancerHomeView")?.classList.remove("active");
  const order=["profileView","offersView","chatsView","projectsView"];
  const icons={profileView:"🧑‍💼",offersView:"📨",chatsView:"💬",projectsView:"📦"};
  const labels={profileView:t("ملف الفريلانسر","Freelancer profile"),offersView:t("تقديم عرض ومتابعته","Submit and track an offer"),chatsView:t("المحادثة","Conversation"),projectsView:t("المشاريع","Projects")};
  order.forEach(id=>{const link=nav?.querySelector(`[data-view="${id}"]`);const view=$(id);if(link&&nav)nav.appendChild(link);if(view&&view.parentElement)view.parentElement.appendChild(view);if(link){const spans=link.querySelectorAll("span");if(spans[0])spans[0].textContent=icons[id];if(spans[1])spans[1].textContent=labels[id];}});
  document.querySelectorAll(".view-section").forEach(v=>v.classList.remove("active"));$("profileView")?.classList.add("active");
  nav?.querySelectorAll(".nav-item").forEach(a=>a.classList.toggle("active",a.dataset.view==="profileView"));
  const updateClientProfileLabels=()=>{
    const currentLabels={profileView:t("ملف الفريلانسر","Freelancer profile"),offersView:t("تقديم عرض ومتابعته","Submit and track an offer"),chatsView:t("المحادثة","Conversation"),projectsView:t("المشاريع","Projects")};
    nav?.querySelectorAll(".nav-item").forEach(link=>{const id=link.dataset.view;if(!currentLabels[id])return;const spans=link.querySelectorAll("span");if(spans[1])spans[1].textContent=currentLabels[id];});
    if($("pageTitle"))$("pageTitle").textContent=t("ملف الفريلانسر","Freelancer profile");
    const smallLabel=document.querySelector(".small-label");if(smallLabel)smallLabel.textContent=t("مساحة العميل","Client workspace");
    if($("projectsViewHeading"))$("projectsViewHeading").textContent=t("مشاريعي وطلباتي","My projects and requests");
    if($("offersViewHeading"))$("offersViewHeading").textContent=t("تقديم عرض ومتابعته","Submit and track an offer");
  };
  updateClientProfileLabels();
  document.addEventListener('ff:languagechange', updateClientProfileLabels);
  renderClientWorkspaceProjects();
  document.addEventListener("click",event=>{if(event.target.closest(".start-conversation")){const tab=nav?.querySelector('[data-view="chatsView"]');if(tab)tab.click();}});
}
async function renderClientWorkspaceProjects(){
  const host=$("availableProjectsList");if(!host||getUser()?.role!=="client"||!new URLSearchParams(location.search).get("id"))return;
  try{const {projects=[]}=await api("/api/projects");if(!projects.length){host.innerHTML=`<div class="empty-state compact"><p>${t("لسه ما أضفتش أي مشاريع.","You haven't added any projects yet.")}</p><a class="primary-btn" href="job-request.html">${t("إنشاء طلب جديد","Create a new request")}</a></div>`;return;}
    const statuses={open:t("مفتوح","Open"),pending:t("قيد المراجعة","Under review"),in_progress:t("قيد التنفيذ","In progress"),completed:t("مكتمل","Completed"),closed:t("مغلق","Closed")};
    host.innerHTML=projects.map(p=>`<article class="live-item"><strong>${escapeHtml(p.title)}</strong><p>${escapeHtml(p.category||t("غير محدد","Not specified"))} · ${t("الميزانية","Budget")}: ${Number(p.budget||0).toLocaleString()}</p><p>${escapeHtml(p.details||"")}</p><p><strong>${t("الحالة","Status")}:</strong> ${escapeHtml(statuses[p.status]||p.status||t("مفتوح","Open"))}</p></article>`).join("");
  }catch(error){host.innerHTML=`<p>${escapeHtml(error.message)}</p>`;}
}
document.addEventListener("DOMContentLoaded",setupClientFreelancerWorkspace);

let activeChatMode='faq';
let chatBusy=false;
const aiChatSuggestions={
 guest:{
  faq:[['ما الخدمات التي تقدمها المنصة؟','What does the platform offer?'],['كيف أبدأ كعميل أو فريلانسر؟','How do I start as a client or freelancer?'],['كيف أنشر أول مشروع؟','How do I post my first project?']],
  guidance:[['إرشاد خطوة بخطوة لإنشاء حساب','Guide me through creating an account'],['كيف أختار نوع الحساب المناسب؟','Help me choose an account type']]
 },
 client:{
  faq:[['كيف أجد فريلانسر مناسبًا لمشروعي؟','How do I find the right freelancer?'],['كيف أقارن بين عروض المستقلين؟','How should I compare freelancer proposals?'],['كيف أقدّر ميزانية مشروعي؟','How can I estimate my project budget?']],
  guidance:[['أرشدني خطوة بخطوة لنشر مشروع','Guide me step by step through posting a project'],['أرشدني لمراجعة العروض وإدارة المشروع','Guide me through reviewing proposals and managing a project']]
 },
 freelancer:{
  faq:[['كيف أحسّن فرص قبولي؟','How can I improve my chances of getting hired?'],['كيف أكتب Proposal احترافيًا؟','How do I write a professional proposal?'],['كيف أحدد سعرًا مناسبًا؟','How should I set a fair price?']],
  guidance:[['أرشدني لتحسين ملفي الشخصي','Guide me through improving my profile'],['أرشدني للتقديم على مشروع مناسب','Guide me through applying to a suitable project']]
 }
};
const aiChatStoragePrefix='ff_ai_conversations:';
let aiChatConversations=[];
let aiCurrentConversation=null;
let aiChatOwner='';

function createChatWidget(){
 const widget=document.createElement('div');widget.className='chat-widget';widget.id='chatWidget';
 widget.innerHTML=`<button class="chat-toggle" id="chatToggle" type="button" aria-label="Open assistant" aria-expanded="false">💬</button><section class="chat-panel" id="chatPanel" aria-label="Freelancer Finder AI assistant"><header class="chat-header"><div class="chat-title"><span class="dot"></span><div><strong id="chatTitle"></strong><small id="chatSubtitle"></small></div></div><div class="chat-header-actions"><button class="chat-tool-btn" id="chatNew" type="button" title="New conversation">＋</button><button class="chat-tool-btn" id="chatHistoryToggle" type="button" aria-expanded="false" title="Conversation history">◷</button><button class="chat-theme-btn" type="button" data-theme-toggle aria-label="Toggle theme">🌙</button><button class="chat-close-btn" id="chatClose" type="button">×</button></div><div class="chat-history-menu" id="chatHistoryMenu" hidden></div></header><div class="chat-intro"><span class="chat-hybrid-badge" id="chatHybridBadge"></span><p id="chatIntroText"></p><small class="chat-privacy-note" id="chatPrivacyNote"></small></div><div class="chat-mode-tabs" id="chatModeTabs" role="tablist"><button type="button" class="active" data-chat-mode="faq" role="tab" aria-selected="true"></button><button type="button" data-chat-mode="guidance" role="tab" aria-selected="false"></button></div><div class="chat-body" id="chatMessages" aria-live="polite" aria-relevant="additions"></div><div class="chat-suggestions-label" id="chatSuggestionsLabel"></div><div class="chat-quick-actions" id="chatQuickActions"></div><form class="chat-composer" id="chatComposer"><input id="chatInput" type="text" maxlength="4000" autocomplete="off"><button type="submit" class="chat-send">➤</button></form><footer class="chat-footer" id="chatFooter"></footer></section>`;
 document.body.appendChild(widget);
 loadAiConversations();
 applyLanguage(currentLanguage);
 renderChatThread();
 renderChatHistory();
 renderQuickActions();
 $('chatToggle').addEventListener('click',()=>{const open=widget.classList.toggle('open');$('chatToggle').setAttribute('aria-expanded',String(open));if(open)$('chatInput')?.focus();});
 $('chatClose').addEventListener('click',()=>{widget.classList.remove('open');$('chatToggle').setAttribute('aria-expanded','false');$('chatToggle').focus();});
 $('chatNew').addEventListener('click',()=>startNewAiConversation());
 $('chatHistoryToggle').addEventListener('click',()=>{const menu=$('chatHistoryMenu');menu.hidden=!menu.hidden;$('chatHistoryToggle').setAttribute('aria-expanded',String(!menu.hidden));});
 widget.querySelectorAll('[data-chat-mode]').forEach(button=>button.addEventListener('click',()=>setChatMode(button.dataset.chatMode)));
 const chatComposer=$('chatComposer');
 const chatInput=$('chatInput');
 // Keep Enter inside the assistant from triggering page-level handlers or navigation.
 chatInput.addEventListener('keydown',event=>{
  if(event.key==='Enter' && !event.shiftKey && !event.isComposing){
   event.preventDefault();
   event.stopPropagation();
   chatComposer.requestSubmit();
  }
 });
 chatComposer.addEventListener('submit',async event=>{
  event.preventDefault();
  event.stopPropagation();
  const input=$('chatInput');
  const question=input.value.trim();
  if(!question || chatBusy)return;
  input.value='';
  await answerFreeChat(question);
 });
 loadAiAssistantStatus();
}

function currentAiChatOwner(){
 const user=getUser();
 if(user?.id)return `user:${user.id}`;
 let guestId=localStorage.getItem('ff_ai_guest_id');
 if(!guestId){guestId=globalThis.crypto?.randomUUID?.()||`guest-${Date.now()}-${Math.random().toString(36).slice(2)}`;localStorage.setItem('ff_ai_guest_id',guestId);}
 return `guest:${guestId}`;
}
function saveAiConversations(){
 if(!aiChatOwner)return;
 try{
  if(aiCurrentConversation){aiCurrentConversation.updatedAt=Date.now();if(!aiChatConversations.some(item=>item.id===aiCurrentConversation.id))aiChatConversations.unshift(aiCurrentConversation);}
  aiChatConversations=aiChatConversations.slice().sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0)).slice(0,10);
  localStorage.setItem(aiChatStoragePrefix+aiChatOwner,JSON.stringify(aiChatConversations));
 }catch(error){console.warn('AI chat history could not be saved in this browser.',error);}
}
function loadAiConversations(){
 aiChatOwner=currentAiChatOwner();
 try{
  const saved=JSON.parse(localStorage.getItem(aiChatStoragePrefix+aiChatOwner)||'[]');
  aiChatConversations=Array.isArray(saved)?saved.filter(item=>item&&typeof item.id==='string'&&Array.isArray(item.messages)).slice(0,10):[];
 }catch{aiChatConversations=[];}
 aiCurrentConversation=aiChatConversations[0]||null;
 if(!aiCurrentConversation)startNewAiConversation(false);
}
function startNewAiConversation(announce=true){
 if(aiCurrentConversation?.messages?.length)saveAiConversations();
 aiCurrentConversation={id:globalThis.crypto?.randomUUID?.()||`chat-${Date.now()}-${Math.random().toString(36).slice(2)}`,title:t('محادثة جديدة','New conversation'),messages:[],updatedAt:Date.now()};
 renderChatThread();
 renderChatHistory();
 if(announce)addChatMessage(t('ابدأ محادثة جديدة. اكتب سؤالك أو اختر اقتراحًا.','New conversation started. Ask a question or choose a suggestion.'),'bot');
}
function renderChatThread(){
 const host=$('chatMessages');if(!host)return;host.replaceChildren();
 for(const message of aiCurrentConversation?.messages||[])addChatMessage(message.content,message.role==='user'?'user':'bot');
}
function renderChatHistory(){
 const host=$('chatHistoryMenu');if(!host)return;host.replaceChildren();
 const entries=aiChatConversations.slice().sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0));
 if(!entries.length){const empty=document.createElement('p');empty.className='chat-history-empty';empty.textContent=t('لا توجد محادثات سابقة','No previous conversations');host.appendChild(empty);return;}
 for(const conversation of entries){
  const button=document.createElement('button');button.type='button';button.className='chat-history-item';button.textContent=conversation.title||t('محادثة جديدة','New conversation');button.setAttribute('aria-current',String(conversation.id===aiCurrentConversation?.id));
  button.addEventListener('click',()=>{saveAiConversations();aiCurrentConversation=aiChatConversations.find(item=>item.id===conversation.id)||conversation;$('chatHistoryMenu').hidden=true;$('chatHistoryToggle').setAttribute('aria-expanded','false');renderChatThread();renderChatHistory();});
  host.appendChild(button);
 }
}
function updateChatLanguage(){
 const set=(id,ar,en)=>{const node=$(id);if(node)node.textContent=t(ar,en);};
 set('chatTitle','مساعد Freelancer Finder','Freelancer Finder Assistant');
 const subtitle=$('chatSubtitle');if(subtitle)subtitle.textContent=aiAssistantConfigured===false?t('يلزم إعداد المساعد','AI setup required'):aiAssistantConfigured===true?t('إعداد Gemini موجود · تُختبر الخدمة عند الإرسال','Gemini key configured · service checked on send'):t('مساعد AI · دعم المنصة','AI assistant · platform support');
 set('chatHybridBadge','✦ مساعد متخصص للمنصة','✦ Platform AI assistant');
 set('chatIntroText','اسأل بطريقتك، أو تابع سؤالك السابق. أقدر أساعدك في استخدام المنصة والمشاريع والملفات والعروض.','Ask in your own words or follow up. I can help with the platform, projects, profiles, and proposals.');
 set('chatPrivacyNote','تُرسل رسالتك إلى Google Gemini لتوليد الرد. تجنب مشاركة كلمات المرور أو البيانات الحساسة.','Your message is sent to Google Gemini to generate a reply. Do not share passwords or sensitive information.');
 set('chatSuggestionsLabel','أسئلة مقترحة','Suggested questions');
 set('chatFooter','Freelancer Finder · '+t('مساعد المنصة','Platform assistant'),'Freelancer Finder · Platform assistant');
 $('chatClose')?.setAttribute('aria-label',t('إغلاق المساعد','Close assistant'));
 $('chatToggle')?.setAttribute('aria-label',t('فتح المساعد','Open assistant'));
 $('chatInput')?.setAttribute('placeholder',t('اكتب سؤالك هنا...','Type your question...'));
 $('chatInput')?.setAttribute('aria-label',t('اكتب سؤالك هنا','Type your question'));
 $('chatNew')?.setAttribute('aria-label',t('محادثة جديدة','New conversation'));
 $('chatNew')?.setAttribute('title',t('محادثة جديدة','New conversation'));
 $('chatHistoryToggle')?.setAttribute('aria-label',t('سجل المحادثات','Conversation history'));
 $('chatHistoryToggle')?.setAttribute('title',t('سجل المحادثات','Conversation history'));
 $('chatHistoryToggle')?.setAttribute('aria-expanded',String($('chatHistoryMenu')&&!$('chatHistoryMenu').hidden));
 const send=$('chatComposer')?.querySelector('[type="submit"]');send?.setAttribute('aria-label',t('إرسال السؤال','Send question'));
 const tabs=$('chatModeTabs')?.querySelectorAll('[data-chat-mode]');if(tabs?.[0])tabs[0].textContent=t('الأسئلة الشائعة','FAQs');if(tabs?.[1])tabs[1].textContent=t('إرشاد المنصة','Platform guide');
}
let aiAssistantConfigured=null;
async function loadAiAssistantStatus(){
 try{const status=await api('/api/assistant/status');aiAssistantConfigured=Boolean(status.configured);}
 catch{aiAssistantConfigured=null;}
 updateChatLanguage();
}
function getChatRole(){const user=getUser();if(!user)return 'guest';return user.role==='freelancer'?'freelancer':user.role==='client'?'client':'guest';}
function setChatMode(mode){
 activeChatMode=mode==='guidance'?'guidance':'faq';
 document.querySelectorAll('[data-chat-mode]').forEach(button=>{const selected=button.dataset.chatMode===activeChatMode;button.classList.toggle('active',selected);button.setAttribute('aria-selected',String(selected));});
 renderQuickActions();
}
function renderQuickActions(){
 const host=$('chatQuickActions');if(!host)return;host.replaceChildren();
 const role=getChatRole();const groups=aiChatSuggestions[role]||aiChatSuggestions.guest;const items=groups[activeChatMode]||groups.faq;
 for(const [arabic,english] of items){
  const button=document.createElement('button');button.type='button';button.className='chat-chip';button.textContent=currentLanguage==='ar'?arabic:english;
  button.addEventListener('click',()=>answerFreeChat(currentLanguage==='ar'?arabic:english));host.appendChild(button);
 }
}
function formatChatMarkdown(value){
 const escape=(text)=>escapeHtml(text);
 const inline=(text)=>escape(text)
  .replace(/`([^`]+)`/g,'<code>$1</code>')
  .replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>')
  .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g,'$1<em>$2</em>');
 const lines=String(value??'').replace(/\r\n?/g,'\n').split('\n');
 const output=[];let listType='';
 const closeList=()=>{if(listType){output.push(`</${listType}>`);listType='';}};
 for(const line of lines){
  const unordered=line.match(/^\s*[-*]\s+(.+)$/);
  const ordered=line.match(/^\s*\d+[.)]\s+(.+)$/);
  const heading=line.match(/^\s{0,3}#{1,3}\s+(.+)$/);
  if(unordered||ordered){
   const nextType=unordered?'ul':'ol';
   if(listType!==nextType){closeList();listType=nextType;output.push(`<${listType}>`);}
   output.push(`<li>${inline((unordered||ordered)[1])}</li>`);
  }else{
   closeList();
   if(heading)output.push(`<h4>${inline(heading[1])}</h4>`);
   else if(line.trim())output.push(`<p>${inline(line)}</p>`);
  }
 }
 closeList();
 return output.join('');
}
function addChatMessage(message,type){
 const host=$('chatMessages');if(!host)return null;const node=document.createElement('div');node.className=`msg ${type}`;
 if(type==='bot')node.innerHTML=formatChatMarkdown(message);else node.textContent=message;
 host.appendChild(node);host.scrollTop=host.scrollHeight;return node;
}
function addChatLoading(){
 const host=$('chatMessages');if(!host)return null;const node=document.createElement('div');node.className='msg bot chat-loading';node.setAttribute('aria-label',t('المساعد يكتب','Assistant is typing'));node.innerHTML='<span></span><span></span><span></span>';host.appendChild(node);host.scrollTop=host.scrollHeight;return node;
}
function aiChatError(error){
 const messages={
  AI_NOT_CONFIGURED:['المساعد الذكي غير مفعّل بعد. على مدير الموقع إعداد GEMINI_API_KEY في ملف .env على الخادم ثم إعادة تشغيله.','The AI assistant is not configured. The site administrator must set GEMINI_API_KEY in the server .env file and restart the app.'],
  AI_INVALID_API_KEY:['مفتاح Gemini غير صالح أو غير مسموح له بالوصول. راجع إعداد المفتاح في ملف .env.','The Gemini API key is invalid or does not have access. Check the key in the server .env file.'],
  AI_MODEL_UNAVAILABLE:['نموذج Gemini المحدد غير متاح لهذا المفتاح أو المشروع. راجع GEMINI_MODEL وإمكانية الوصول للنموذج.','The selected Gemini model is unavailable to this key or project. Check GEMINI_MODEL and model access.'],
  AI_NETWORK_ERROR:['تعذر الاتصال بخدمة Gemini. تحقق من الإنترنت وحاول مرة أخرى.','Could not connect to Gemini. Check your internet connection and try again.'],
  AI_RATE_LIMITED:['Gemini فرض حدًا مؤقتًا على سرعة الطلبات. انتظر قليلًا ثم حاول مرة أخرى.','Gemini temporarily rate-limited requests. Wait briefly, then try again.'],
  AI_APP_RATE_LIMITED:['وصلت إلى الحد المحلي للمحادثة (60 محاولة في الدقيقة). أوقف الإرسال لمدة دقيقة ثم جرّب مرة واحدة. هذا الحد من التطبيق وليس من Gemini.','The local app chat limit (60 attempts per minute) was reached. Stop sending for one minute, then try once. This limit is from the app, not Gemini.'],
  AI_QUOTA_EXCEEDED:['مفتاح Gemini موجود، لكن المشروع وصل إلى حد الاستخدام أو الحصة المجانية. راجع حدود الاستخدام في Google AI Studio؛ قد تحتاج الانتظار حتى تجدد الحصة أو استخدام خطة أخرى.','The Gemini key is present, but the project may have exhausted its free-tier quota or usage limits. Check the AI Studio rate limits; wait for quota reset or use an eligible plan.'],
  AI_CONTENT_BLOCKED:['لم يتمكن Gemini من الرد على هذه الصياغة بسبب فلاتر السلامة. أعد صياغة السؤال وحاول مرة أخرى.','Gemini could not answer this wording due to safety filters. Rephrase your question and try again.'],
  AI_PROVIDER_ERROR:['تعذر على خدمة الذكاء الاصطناعي تجهيز الرد الآن. حاول مرة أخرى بعد قليل.','The AI service could not generate a reply. Please try again shortly.'],
  AI_TIMEOUT:['استغرق الرد وقتًا أطول من المتوقع. حاول مرة أخرى.','The AI response took too long. Please try again.'],
  AI_REQUEST_TOO_LARGE:['الرسالة طويلة جدًا. اكتب سؤالًا أقصر وحاول مرة أخرى.','The message is too long. Shorten it and try again.']
 };
 return messages[error?.message]?.[currentLanguage==='ar'?0:1]||error?.message||t('تعذر إرسال الرسالة. حاول مرة أخرى.','Could not send the message. Please try again.');
}
async function answerFreeChat(question){
 if(chatBusy||!question.trim())return;
 if(!aiChatOwner)loadAiConversations();
 if(!aiCurrentConversation)startNewAiConversation(false);
 chatBusy=true;const input=$('chatInput');const send=$('chatComposer')?.querySelector('[type="submit"]');if(send)send.disabled=true;
 const userMessage={role:'user',content:question.trim()};aiCurrentConversation.messages.push(userMessage);
 if(aiCurrentConversation.title===t('محادثة جديدة','New conversation'))aiCurrentConversation.title=question.trim().slice(0,48);
 addChatMessage(userMessage.content,'user');saveAiConversations();renderChatHistory();
 const pending=addChatLoading();
 try{
  const result=await api('/api/assistant/chat',{method:'POST',body:JSON.stringify({
   message:userMessage.content,history:aiCurrentConversation.messages.slice(0,-1).slice(-20),
   conversation_id:aiCurrentConversation.id,language:currentLanguage
  })});
  if(pending)pending.remove();
  aiCurrentConversation.messages.push({role:'assistant',content:result.answer});
  addChatMessage(result.answer,'bot');saveAiConversations();renderChatHistory();
 }catch(error){
  if(pending)pending.remove();
  addChatMessage(aiChatError(error),'bot');
 }finally{
  chatBusy=false;if(send)send.disabled=false;input?.focus();
 }
}

createChatWidget();


// Added live offers and persistent client/freelancer conversations.
let activeConversationUser = null;
function openFreelancerRequestForm(userId, name) {
  document.getElementById('freelancerRequestModal')?.remove();
  const modal = document.createElement('div'); modal.id='freelancerRequestModal'; modal.className='request-modal-backdrop';
  modal.innerHTML=`<section class="panel request-modal" role="dialog" aria-modal="true" aria-labelledby="freelancerRequestTitle"><div class="panel-header"><h2 id="freelancerRequestTitle">${t('تقديم طلب إلى','Send a request to')} ${escapeHtml(name)}</h2><button type="button" class="icon-btn" data-close-request aria-label="${t('إغلاق','Close')}">×</button></div><form id="freelancerRequestForm" class="job-form"><div class="field"><label for="freelancerRequestTitleInput">${t('عنوان الطلب','Request title')}</label><input id="freelancerRequestTitleInput" maxlength="160" required placeholder="${t('مثال: تصميم هوية بصرية','e.g. Design a visual identity')}"></div><div class="field"><label for="freelancerRequestDetails">${t('مواصفات الطلب بالتفصيل','Request specifications')}</label><textarea id="freelancerRequestDetails" rows="6" maxlength="5000" required placeholder="${t('اكتب المطلوب، المواصفات، الملفات أو النتائج المتوقعة وأي تفاصيل مهمة...','Describe the requirements, specifications, expected deliverables, and any important details...')}"></textarea></div><div class="field"><label for="freelancerRequestBudget">${t('الميزانية المقترحة (اختياري)','Proposed budget (optional)')}</label><input id="freelancerRequestBudget" type="number" min="0" step="0.01" value="0"></div><div class="live-item-actions"><button type="submit" class="primary-btn">${t('إرسال الطلب','Send request')}</button><button type="button" class="secondary-btn" data-close-request>${t('إلغاء','Cancel')}</button></div></form></section>`;
  document.body.appendChild(modal);
  modal.querySelectorAll('[data-close-request]').forEach(button=>button.addEventListener('click',()=>modal.remove()));
  modal.addEventListener('click',event=>{if(event.target===modal)modal.remove();});
  modal.querySelector('#freelancerRequestForm').addEventListener('submit',async event=>{
    event.preventDefault(); const form=event.currentTarget; const button=form.querySelector('[type="submit"]'); button.disabled=true;
    try { await api('/api/offers',{method:'POST',body:JSON.stringify({freelancerUserId:userId,title:$('freelancerRequestTitleInput').value.trim(),details:$('freelancerRequestDetails').value.trim(),budget:Number($('freelancerRequestBudget').value)||0})}); modal.remove(); notify(t('تم إرسال طلبك للفريلانسر، وسيظهر في قائمة الطلبات باسـمك.','Your request was sent and will appear in the freelancer’s requests list under your name.'),'success'); await renderLiveOffers(); const offersTab=document.querySelector('[data-view=\"offersView\"]'); if(offersTab) offersTab.click(); else window.location.assign('client-offers.html'); }
    catch(error){notify(error.message);} finally {button.disabled=false;}
  });
}

function conversationHost(){return $('conversationBox')&&$('conversationMessages')&&$('conversationForm')?{box:$('conversationBox'),messages:$('conversationMessages'),form:$('conversationForm'),input:$('conversationInput')}:null;}
async function openConversation(otherId, otherName, quiet=false) {
  const host=conversationHost(); if(!host)return; activeConversationUser={id:otherId,name:otherName}; host.box.classList.remove('hidden'); if(!quiet) host.messages.innerHTML='<p class="muted">جاري تحميل الرسائل...</p>';
  try { const {messages=[]}=await api(`/api/messages?with=${encodeURIComponent(otherId)}`); host.messages.innerHTML=messages.length?messages.map(m=>`<div class="conversation-message ${m.fromId===getUser()?.id?'mine':''}"><strong>${escapeHtml(m.fromName)}</strong><div>${escapeHtml(m.message)}</div><small>${new Date(m.createdAt).toLocaleString(currentLanguage==='ar'?'ar-EG':'en-US')}</small></div>`).join(''):`<p class="muted">${t('لا توجد رسائل بعد. ابدأ المحادثة الآن.','No messages yet. Start the conversation now.')}</p>`; host.messages.scrollTop=host.messages.scrollHeight; if(!quiet) host.input.focus(); }
  catch(error){host.messages.innerHTML=`<p>${escapeHtml(error.message)}</p>`;}
}
let publicProjectsCache = [];

function renderPublicProjectsFromCache(){
  const host=$('publicProjectsList');if(!host)return;
  const search=String($('publicProjectSearch')?.value||'').trim().toLowerCase();
  const category=$('publicProjectCategory')?.value||'all';
  const projects=publicProjectsCache.filter(project=>{
    if(String(project.status||'').toLowerCase()!=='open')return false;
    if(category!=='all'){
      const aliases={
        'تطوير المواقع':['تطوير المواقع','web development'],
        'التصميم':['التصميم','design'],
        'التسويق':['التسويق','marketing'],
        'الكتابة والترجمة':['الكتابة والترجمة','writing and translation']
      };
      const accepted=(aliases[category]||[category]).map(value=>value.toLowerCase());
      if(!accepted.includes(String(project.category||'').toLowerCase()))return false;
    }
    const searchable=[project.title,project.category,project.details,project.clientName].map(value=>String(value||'').toLowerCase()).join(' ');
    return !search||searchable.includes(search);
  });
  if(!projects.length){
    host.innerHTML=`<div class="empty-state compact"><span class="empty-state-icon">🔎</span><strong>${t('لا توجد مشاريع عامة مطابقة حاليًا','No matching public projects right now')}</strong><p>${t('جرّب تغيير كلمات البحث أو المجال، أو ارجع لاحقًا لمشاهدة المشاريع الجديدة.','Try another search or category, or check again later for new projects.')}</p></div>`;
    return;
  }
  host.innerHTML=projects.map(project=>{
    const alreadySubmitted=Boolean(project.hasSubmittedProposal);
    const deadlineDate=project.deadline?new Date(`${project.deadline}T00:00:00`):null;
    const deadlineLabel=deadlineDate&&!Number.isNaN(deadlineDate.getTime())?deadlineDate.toLocaleDateString(currentLanguage==='ar'?'ar-EG':'en-US'):t('غير محدد','Not specified');
    const submitForm=alreadySubmitted
      ? `<p class="muted"><strong>✓ ${t('تم تقديم عرضك لهذا المشروع بالفعل','You have already submitted a proposal for this project')}</strong></p>`
      : `<form class="job-form public-project-proposal-form" data-project-id="${escapeHtml(project.id)}"><div class="field"><label>${t('السعر الذي تقترحه بالدولار','Your proposed price (USD)')}</label><input name="bidAmount" type="number" min="1" step="0.01" required></div><div class="field"><label>${t('مدة التنفيذ بالأيام','Delivery time in days')}</label><input name="deliveryDays" type="number" min="1" max="365" step="1" required></div><div class="field"><label>${t('رسالة للعميل','Message to the client')}</label><textarea name="coverLetter" rows="3" maxlength="5000" required placeholder="${t('اشرح خبرتك وخطة تنفيذ المشروع...','Describe your experience and how you would deliver the project...')}"></textarea></div><button type="submit" class="primary-btn">${t('إرسال عرضي','Submit proposal')}</button></form>`;
    return `<article class="live-item"><div class="project-feed-title"><strong>${escapeHtml(project.title)}</strong><span class="badge pending">${t('مفتوح','Open')}</span></div><p><strong>${t('المجال: ','Category: ')}</strong>${escapeHtml(project.category||t('غير محدد','Not specified'))}</p><p><strong>${t('العميل: ','Client: ')}</strong>${escapeHtml(project.clientName||t('عميل المنصة','Platform client'))}</p><p><strong>${t('ميزانية العميل: ','Client budget: ')}$</strong>${Number(project.budget||0).toLocaleString()}</p><p><strong>${t('الموعد النهائي: ','Deadline: ')}</strong>${deadlineLabel}</p><p>${escapeHtml(project.details||'')}</p>${submitForm}</article>`;
  }).join('');
}

async function loadPublicProjects(){
  const host=$('publicProjectsList');if(!host)return;
  if(getUser()?.role!=='freelancer'){host.innerHTML=`<p class="muted">${t('سجّل الدخول بحساب فريلانسر لمشاهدة المشاريع العامة.','Sign in with a freelancer account to view public projects.')}</p>`;return;}
  host.innerHTML=`<p class="muted">${t('جاري تحميل المشاريع العامة...','Loading public projects...')}</p>`;
  try{
    const {projects=[]}=await api('/api/projects?status=open');
    publicProjectsCache=projects.filter(project=>String(project.status||'').toLowerCase()==='open');
    renderPublicProjectsFromCache();
  }catch(error){host.innerHTML=`<p class="muted">${escapeHtml(error.message)}</p>`;}
}

document.addEventListener('input',event=>{if(event.target.closest('#publicProjectSearch'))renderPublicProjectsFromCache();});
document.addEventListener('change',event=>{if(event.target.closest('#publicProjectCategory'))renderPublicProjectsFromCache();});
document.addEventListener('submit',async event=>{
  const form=event.target.closest('.public-project-proposal-form');if(!form)return;
  event.preventDefault();
  const button=form.querySelector('[type="submit"]');
  button.disabled=true;
  const projectId=form.dataset.projectId;
  const proposal={
    bidAmount:Number(form.elements.namedItem('bidAmount').value),
    deliveryDays:Number(form.elements.namedItem('deliveryDays').value),
    coverLetter:String(form.elements.namedItem('coverLetter').value||'').trim()
  };
  try{
    await api(`/api/projects/${encodeURIComponent(projectId)}/proposals`,{method:'POST',body:JSON.stringify(proposal)});
    publicProjectsCache=publicProjectsCache.map(project=>project.id===projectId?{...project,hasSubmittedProposal:true}:project);
    renderPublicProjectsFromCache();
    notify(t('تم إرسال عرضك للعميل بنجاح.','Your proposal was sent to the client successfully.'),'success');
  }catch(error){notify(error.message);}
  finally{if(button.isConnected)button.disabled=false;}
});

async function renderLiveOffers({force = false} = {}){
  const host=$('clientOffers')||$('freelancerOffers'); if(!host)return;
  // The 15-second background refresh must never replace an offer form while
  // the freelancer is typing; doing so discards all three unsent fields.
  const activeElement = document.activeElement;
  const quoteForms = [...host.querySelectorAll('.freelancer-quote-form')];
  const editingQuote = quoteForms.some(form => activeElement && form.contains(activeElement));
  const hasQuoteDraft = quoteForms.some(form =>
    ['amount', 'deliveryDays', 'message'].some(name =>
      String(form.elements.namedItem(name)?.value || '').trim() !== ''
    )
  );
  if ((editingQuote || hasQuoteDraft) && !force) return;
  try {
    const {offers=[]}=await api('/api/offers');
    if(!offers.length){host.innerHTML=`<div class="empty-state compact"><p>${t('لا توجد طلبات أو عروض حتى الآن.','There are no requests or offers yet.')}</p></div>`;return;}
    const isClient=getUser()?.role==='client';
    const statusLabels={new:t('طلب جديد — بانتظار عرض الفريلانسر','New request — waiting for freelancer offer'),offered:t('تم تقديم عرض — بانتظار قرار العميل','Offer submitted — waiting for client decision'),accepted:t('مقبول','Accepted'),declined:t('مرفوض','Declined'),in_progress:t('قيد التنفيذ','In progress'),completed:t('مكتمل','Completed')};
    host.innerHTML=offers.map(o=>{
      const otherId=isClient?o.freelancerUserId:o.clientId;
      const otherName=isClient?o.freelancerName:o.clientName;
      const quote=o.status!=='new'&&o.freelancerOfferAmount!=null?`<div class="offer-quote"><p><strong>${t('عرض الفريلانسر:',"Freelancer's offer:")}</strong> $${Number(o.freelancerOfferAmount).toLocaleString()}</p><p><strong>${t('مدة التنفيذ:','Delivery time:')}</strong> ${Number(o.freelancerDeliveryDays)} ${t('يوم','days')}</p><p>${escapeHtml(o.freelancerOfferMessage||'')}</p></div>`:'';
      const submitForm=!isClient&&o.status==='new'?`<form class="freelancer-quote-form job-form" data-offer-id="${escapeHtml(o.id)}"><div class="field"><label>${t('السعر المقترح','Proposed price')}</label><input name="amount" type="number" min="1" step="0.01" required></div><div class="field"><label>${t('مدة التنفيذ بالأيام','Delivery time in days')}</label><input name="deliveryDays" type="number" min="1" max="365" step="1" required></div><div class="field"><label>${t('رسالتك للعميل','Your message to the client')}</label><textarea name="message" rows="3" maxlength="3000" required placeholder="${t('اشرح ما ستقدمه للعميل','Describe what you will deliver to the client')}"></textarea></div><button type="submit" class="primary-btn">${t('إرسال العرض للعميل','Send offer to client')}</button></form>`:'';
      const clientDecision=isClient&&o.status==='offered'?`<button type="button" class="primary-btn offer-status" data-offer-id="${escapeHtml(o.id)}" data-status="accepted">${t('قبول عرض الفريلانسر','Accept freelancer offer')}</button><button type="button" class="secondary-btn offer-status" data-offer-id="${escapeHtml(o.id)}" data-status="declined">${t('رفض العرض','Decline offer')}</button>`:'';
      const progress=isClient&&o.status==='accepted'?`<button type="button" class="primary-btn offer-status" data-offer-id="${escapeHtml(o.id)}" data-status="in_progress">${t('بدء التنفيذ','Start work')}</button>`:(isClient&&o.status==='in_progress'?`<button type="button" class="primary-btn offer-status" data-offer-id="${escapeHtml(o.id)}" data-status="completed">${t('تحديد كمكتمل','Mark as completed')}</button>`:'');
      const partyLabel=isClient?t('الفريلانسر:','Freelancer:'):t('العميل:','Client:');
      return `<article class="live-item"><strong>${escapeHtml(o.title)}</strong><p>${escapeHtml(partyLabel+' '+(otherName||''))}</p><p>${escapeHtml(o.details)}</p>${o.budget?`<p><strong>${t('ميزانية العميل:','Client budget:')}</strong> $${Number(o.budget).toLocaleString()}</p>`:''}<p><strong>${t('الحالة:','Status:')}</strong> ${escapeHtml(statusLabels[o.status]||o.status)}</p>${quote}<div class="live-item-actions"><button type="button" class="secondary-btn start-conversation" data-other-user="${escapeHtml(otherId)}" data-other-name="${escapeHtml(otherName)}">${t('فتح المحادثة','Open conversation')}</button>${clientDecision}${progress}</div>${submitForm}</article>`;
    }).join('');
  } catch(error){host.innerHTML=`<p>${escapeHtml(error.message)}</p>`;}
}
async function renderConversationContacts(){
  const host=$('clientChats')||$('freelancerChats'); if(!host)return;
  try { const {contacts=[]}=await api('/api/conversations');
    if(!contacts.length){host.innerHTML=`<p class="muted">${t('ابدأ مراسلة من ملف الفريلانسر أو من مشروع متاح. ستظهر المحادثات هنا.','Start a conversation from a freelancer profile or an available project. Your conversations will appear here.')}</p>`;return;}
    host.innerHTML=contacts.map(contact=>`<div class="live-item"><strong>${escapeHtml(contact.name)}</strong><div class="live-item-actions"><button type="button" class="primary-btn start-conversation" data-other-user="${escapeHtml(contact.id)}" data-other-name="${escapeHtml(contact.name)}">${t('فتح المحادثة','Open conversation')}</button></div></div>`).join('');
  }catch(error){host.innerHTML=`<p>${escapeHtml(error.message)}</p>`;}
}
document.addEventListener('click',async event=>{
  const acceptProposalButton=event.target.closest('.accept-project-proposal');
  if(acceptProposalButton){
    acceptProposalButton.disabled=true;
    try{
      await api(`/api/proposals/${encodeURIComponent(acceptProposalButton.dataset.proposalId)}/accept`,{method:'POST',body:JSON.stringify({gatewayProvider:'demo_simulation',countryCode:'EG'})});
      notify(t('تم قبول العرض في الوضع التجريبي. لم يتم تحصيل أي أموال حقيقية.','Proposal accepted in demo mode. No real payment was collected.'),'success');
      await renderProjects();
    }catch(error){notify(error.message);}
    finally{if(acceptProposalButton.isConnected)acceptProposalButton.disabled=false;}
    return;
  }
  const offerButton=event.target.closest('.offer-to-freelancer, .request-freelancer'); if(offerButton){openFreelancerRequestForm(offerButton.dataset.freelancerUser,offerButton.dataset.freelancerName);return;}
  const chatButton=event.target.closest('.start-conversation'); if(chatButton){
    if(!conversationHost()){
      const destination=getUser()?.role==='client'?'client-chats.html':'freelancer-messages.html';
      const params=new URLSearchParams({with:chatButton.dataset.otherUser||'',name:chatButton.dataset.otherName||''});
      window.location.href=`${destination}?${params.toString()}`;
      return;
    }
    await openConversation(chatButton.dataset.otherUser,chatButton.dataset.otherName);return;
  }
  const statusButton=event.target.closest('.offer-status'); if(statusButton){try{await api(`/api/offers/${encodeURIComponent(statusButton.dataset.offerId)}`,{method:'PATCH',body:JSON.stringify({status:statusButton.dataset.status})});notify(t('تم تحديث حالة العرض.','Offer status updated.'),'success');await renderLiveOffers();await renderConversationContacts();}catch(error){notify(error.message);}return;}
});
document.addEventListener('submit',async event=>{const liveConversationForm=event.target.closest('#conversationForm');if(!liveConversationForm)return;event.preventDefault();if(!activeConversationUser)return;const input=liveConversationForm.querySelector('#conversationInput');const message=input.value.trim();if(!message)return;const button=liveConversationForm.querySelector('[type=submit]');button.disabled=true;try{await api('/api/messages',{method:'POST',body:JSON.stringify({toId:activeConversationUser.id,message})});input.value='';await openConversation(activeConversationUser.id,activeConversationUser.name);}catch(error){notify(error.message);}finally{button.disabled=false;}});
function setupFreelancerStatsPanel(){
  const toggle=$('ffFreelancerStatsToggle');
  const panel=$('ffFreelancerStatsPanel');
  if(!toggle||!panel||toggle.dataset.bound==='true')return;
  toggle.dataset.bound='true';
  const closeButton=$('ffFreelancerStatsClose');
  const close=()=>{
    panel.hidden=true;
    toggle.setAttribute('aria-expanded','false');
  };
  toggle.addEventListener('click',()=>{
    const open=panel.hidden;
    panel.hidden=!open;
    toggle.setAttribute('aria-expanded',String(open));
    if(open)closeButton?.focus();
  });
  closeButton?.addEventListener('click',()=>{
    close();
    toggle.focus();
  });
  document.addEventListener('click',event=>{
    if(!panel.hidden&&!panel.contains(event.target)&&!toggle.contains(event.target))close();
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!panel.hidden){
      close();
      toggle.focus();
    }
  });
}
setupFreelancerStatsPanel();

async function loadFreelancerHomeSummary(){
  const toggle=$('ffFreelancerStatsToggle');
  if(!toggle||getUser()?.role!=='freelancer')return;
  try{
    const summary=await api('/api/freelancer/dashboard-summary');
    const formatCount=value=>Number(value||0).toLocaleString(currentLanguage==='ar'?'ar-EG':'en-US');
    const setMetric=(id,value)=>{
      const node=$(id);
      if(node)node.textContent=formatCount(value);
    };
    setMetric('ffHomePortfolioCount',summary.portfolioCount);
    setMetric('ffHomeOpportunityCount',summary.opportunitiesCount);
    setMetric('ffHomeConversationCount',summary.conversationsCount);
    setMetric('ffHomeVisiblePortfolio',summary.portfolioCount);
    setMetric('ffHomeVisibleOpportunities',summary.opportunitiesCount);
    setMetric('ffHomeVisibleConversations',summary.conversationsCount);
    renderFreelancerWorkspaceExtras(summary);
    const homeUser=getUser()||{}, homeName=$('ffHomeUserName'), avatar=$('ffHomeAvatar');
    if(homeName)homeName.textContent=homeUser.name||t('صانع الإنجاز','Achiever');
    if(avatar){
      const avatarValue=typeof homeUser.avatar==='string'?homeUser.avatar:'';
      if(/^data:image\/(?:jpeg|png|webp);base64,/.test(avatarValue)){
        const image=document.createElement('img');image.src=avatarValue;image.alt='';avatar.replaceChildren(image);
      }else avatar.textContent=avatarValue||String(homeUser.name||'FF').trim().split(/\s+/).map(part=>part[0]||'').join('').slice(0,2).toUpperCase()||'FF';
    }

    const completion=Math.max(0,Math.min(100,Number(summary.profileCompletion)||0));
    const answered=Math.max(0,Math.min(60,Number(summary.profileQuestionsAnswered)||0));
    const total=60;
    const percent=completion.toLocaleString(currentLanguage==='ar'?'ar-EG':'en-US');
    const answeredText=formatCount(answered);
    const totalText=formatCount(total);
    const percentNode=$('ffHomeProfilePercent');
    const answeredNode=$('ffHomeProfileAnswered');
    const progress=$('ffHomeProfileProgress');
    const bar=$('ffHomeProfileBar');
    if(percentNode)percentNode.textContent=percent+'%';
    if(answeredNode)answeredNode.textContent=currentLanguage==='ar'
      ? `الإجابات المحفوظة: ${answeredText} من ${totalText} سؤالًا`
      : `Saved answers: ${answeredText} of ${totalText} questions`;
    if(progress){
      progress.setAttribute('aria-valuenow',String(completion));
      progress.setAttribute('aria-valuetext',`${answered} of ${total} questions answered`);
      progress.setAttribute('aria-label',t('نسبة إجابات الملف المهني','Profile answers completion'));
    }
    if(bar)bar.style.width=`${completion}%`;
    const vp=$('ffHomeVisiblePercent'), va=$('ffHomeVisibleAnswered'), vr=$('ffHomeVisibleProgressRing');
    if(vp)vp.textContent=percent+'%';
    if(va)va.textContent=answeredText+' / '+totalText;
    if(vr){vr.style.setProperty('--ff-home-progress',completion+'%');vr.setAttribute('aria-label',t('اكتمال الملف '+completion+'%','Profile completion '+completion+'%'));}
    toggle.setAttribute('aria-label',t('ملخص إحصائيات حسابي','My account statistics'));
    toggle.setAttribute('title',t('ملخص إحصائيات حسابي','My account statistics'));
    $('ffFreelancerStatsPanel')?.setAttribute('aria-label',t('ملخص حسابك','Your account summary'));
    $('ffFreelancerStatsClose')?.setAttribute('aria-label',t('إغلاق','Close'));
  }catch(error){
    console.warn('Could not load freelancer dashboard summary.',error);
    const message=t('تعذر تحميل الإحصائيات حاليًا','Dashboard metrics are temporarily unavailable');
    ['ffHomePortfolioCount','ffHomeOpportunityCount','ffHomeConversationCount','ffHomeProfilePercent','ffHomeProfileAnswered'].forEach(id=>{
      const node=$(id);if(node)node.textContent=message;
    });
  }
}
function renderFreelancerWorkspaceExtras(summary){
  const formatCount=value=>Number(value||0).toLocaleString(currentLanguage==='ar'?'ar-EG':'en-US');
  const portfolioHost=$('ffHomePortfolioPreview'), opportunitiesHost=$('ffHomeLatestOpportunities');
  const activityHost=$('ffHomeRecentActivity'), achievementsHost=$('ffHomeAchievements');
  const portfolio=Array.isArray(summary.portfolioPreview)?summary.portfolioPreview:[];
  if(portfolioHost)portfolioHost.innerHTML=portfolio.length?portfolio.map(item=>`<a class="ff-home-mini-project" href="freelancer-portfolio.html"><span class="ff-home-mini-project-icon">▧</span><span><strong>${escapeHtml(item.title||t('مشروع من أعمالي','Portfolio project'))}</strong><small>${escapeHtml(item.category||t('مشروع منشور','Published project'))}</small></span><span class="ff-home-mini-arrow">↗</span></a>`).join(''):`<div class="ff-home-empty-state"><span>🗂️</span><p>${t('معرض أعمالك لسه فاضي. أضف أول مشروع حقيقي ليظهر هنا.','Your portfolio is empty. Add your first real project to feature it here.')}</p><a href="freelancer-portfolio.html">${t('أضف مشروعًا','Add a project')}</a></div>`;
  const opportunities=Array.isArray(summary.latestOpportunities)?summary.latestOpportunities:[];
  if(opportunitiesHost)opportunitiesHost.innerHTML=opportunities.length?opportunities.map(item=>`<a class="ff-home-opportunity" href="freelancer-opportunities.html"><span class="ff-home-opportunity-mark">✦</span><span class="ff-home-opportunity-copy"><strong>${escapeHtml(item.title||t('فرصة عمل جديدة','New opportunity'))}</strong><small>${escapeHtml(item.category||t('مجال غير محدد','Unspecified category'))} · ${t('ميزانية','Budget')} $ ${formatCount(item.budget||0)}</small></span><span class="ff-home-mini-arrow">↗</span></a>`).join(''):`<div class="ff-home-empty-state"><span>💼</span><p>${t('لا توجد فرص عامة مفتوحة حاليًا. ارجع لاحقًا لمتابعة الجديد.','There are no open public opportunities right now. Check back for new listings.')}</p><a href="freelancer-opportunities.html">${t('تصفح الفرص','Browse opportunities')}</a></div>`;
  const activity=Array.isArray(summary.recentActivity)?summary.recentActivity:[];
  if(activityHost)activityHost.innerHTML=activity.length?activity.map(item=>{const message=item.type==='message';const offer=item.type==='offer';const icon=message?'💬':offer?'📨':'🗂️';const label=message?t('نشاط محادثة','Conversation activity'):offer?t('طلب عميل','Client request'):t('إضافة إلى معرض الأعمال','Portfolio update');const detail=item.title||(message?t('تم تحديث محادثة','A conversation was updated'):offer?t('طلب جديد','New request'):t('مشروع جديد','New project'));const date=item.createdAt?new Date(item.createdAt):null;const dateText=date&&!Number.isNaN(date.getTime())?date.toLocaleDateString(currentLanguage==='ar'?'ar-EG':'en-US',{day:'numeric',month:'short'}):'';return `<div class="ff-home-activity-item"><span class="ff-home-activity-icon">${icon}</span><span class="ff-home-activity-copy"><small>${label}</small><strong>${escapeHtml(detail)}</strong></span><time>${escapeHtml(dateText)}</time></div>`;}).join(''):`<div class="ff-home-empty-state"><span>✨</span><p>${t('لسه مفيش نشاط حديث. تحديثاتك هتظهر هنا مع استخدام المنصة.','No recent activity yet. Your updates will appear here as you use the platform.')}</p></div>`;
  const completed=Math.max(0,Number(summary.completedProjects)||0),portfolioCount=Math.max(0,Number(summary.portfolioCount)||0),completion=Math.max(0,Number(summary.profileCompletion)||0);
  const achievements=[{icon:'🧭',title:t('ملف مكتمل','Complete profile'),unlocked:completion>=100,detail:t('أكمل إجابات الملف الستين','Complete all 60 profile questions')},{icon:'🗂️',title:t('أول عمل منشور','First portfolio item'),unlocked:portfolioCount>=1,detail:t('أضف أول مشروع لمعرض أعمالك','Publish your first portfolio project')},{icon:'🏆',title:t('صاحب إنجازات','Project achiever'),unlocked:completed>=5,detail:t('أكمل 5 مشاريع على المنصة','Complete 5 platform projects')}];
  if(achievementsHost)achievementsHost.innerHTML=achievements.map(item=>`<article class="ff-home-achievement ${item.unlocked?'is-unlocked':'is-locked'}"><span>${item.icon}</span><div><strong>${item.title}</strong><small>${item.unlocked?t('تم فتح الإنجاز','Achievement unlocked'):item.detail}</small></div><b>${item.unlocked?'✓':'○'}</b></article>`).join('');
  const rating=Number(summary.rating)||0,reviews=Math.max(0,Number(summary.reviewCount)||0);
  if($('ffHomeRatingValue'))$('ffHomeRatingValue').textContent=reviews?rating.toFixed(1)+'/5':t('غير مُقيّم','Not rated');
  if($('ffHomeReviewCount'))$('ffHomeReviewCount').textContent=formatCount(reviews);
  if($('ffHomeCompletedProjects'))$('ffHomeCompletedProjects').textContent=formatCount(completed);
  if($('ffHomeRatingBar'))$('ffHomeRatingBar').style.width=reviews?`${Math.max(0,Math.min(100,rating/5*100))}%`:'0%';
}
document.addEventListener('ff:languagechange',()=>{
  if($('ffFreelancerStatsToggle'))loadFreelancerHomeSummary();
});

if(getToken()){
  if(pageName==='freelancer-profile.html')loadFreelancerHomeSummary();
  renderLiveOffers();
  renderConversationContacts();
  if($('publicProjectsList'))loadPublicProjects();
  if($('communityFeed')){loadCommunityFeed();loadCommunityGroups();}
  const messageParams=new URLSearchParams(location.search);
  const otherId=messageParams.get('with');
  if(otherId && conversationHost()) openConversation(otherId,messageParams.get('name')||t('مستخدم','User'));
}

// Refresh incoming offers and an open conversation while the app is running.
window.setInterval(()=>{ if(!document.hidden && getToken()){ renderLiveOffers(); renderConversationContacts(); if($('publicProjectsList')&&!$('publicProjectsList').contains(document.activeElement))loadPublicProjects(); if(activeConversationUser) openConversation(activeConversationUser.id,activeConversationUser.name,true); } }, 15000);
// Freelancer-owned portfolio is separate from client-created job requests.
const portfolioForm = $('portfolioProjectForm');
if (portfolioForm) portfolioForm.addEventListener('submit', async event => {
  event.preventDefault();
  const button = portfolioForm.querySelector('[type="submit"]'); button.disabled = true;
  try {
    await api('/api/freelancer/portfolio', { method: 'POST', body: JSON.stringify({ title: $('portfolioTitle').value.trim(), category: $('portfolioCategory').value.trim(), description: $('portfolioDescription').value.trim(), link: $('portfolioLink').value.trim() }) });
    portfolioForm.reset(); notify(t('تمت إضافة المشروع إلى معرض أعمالك.','Project added to your portfolio.'),'success'); await renderFreelancerPortfolio();
  } catch (error) { notify(error.message); } finally { button.disabled = false; }
});

document.addEventListener('click', async event => {
  const deleteButton = event.target.closest('.delete-portfolio-project');
  if (deleteButton) {
    if (!confirm('هل تريد حذف هذا المشروع من معرض أعمالك؟')) return;
    try { await api(`/api/freelancer/portfolio/${encodeURIComponent(deleteButton.dataset.projectId)}`, { method: 'DELETE' }); notify(t('تم حذف المشروع.','Project deleted.'),'success'); await renderFreelancerPortfolio(); }
    catch (error) { notify(error.message); }
  }
});

document.addEventListener('submit', async event => {
  const quoteForm = event.target.closest('.freelancer-quote-form');
  if (!quoteForm) return;
  event.preventDefault(); const button = quoteForm.querySelector('[type="submit"]'); button.disabled = true;
  try {
    await api(`/api/offers/${encodeURIComponent(quoteForm.dataset.offerId)}/submit-offer`, { method: 'POST', body: JSON.stringify({ amount: Number(quoteForm.elements.amount.value), deliveryDays: Number(quoteForm.elements.deliveryDays.value), message: quoteForm.elements.message.value.trim() }) });
    notify(t('تم إرسال عرضك للعميل بنجاح.','Your offer was sent to the client.'),'success'); await renderLiveOffers({force:true});
  } catch (error) { notify(error.message); } finally { button.disabled = false; }
});

// Portfolio rendering is independent of the client-view navigation setup above.
document.addEventListener('DOMContentLoaded', () => { renderFreelancerPortfolio(); });


/* Guided question flows */
(() => {
 const make=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;};
 const valOf=w=>{const c=[...w.querySelectorAll('input[type="checkbox"]')];if(c.length)return c.filter(x=>x.checked).map(x=>x.value);const e=w.querySelector('input,select,textarea');return e?String(e.value||'').trim():'';};
 const extras=[["ما نوع العملاء أو القطاعات التي تفضّل العمل معها؟","Which clients or industries do you prefer to work with?","text"],["ما حجم المشروع المناسب لك غالبًا؟","What project size suits you best?","select",["مشروعات صغيرة","مشروعات متوسطة","مشروعات كبيرة","كل الأحجام","Small","Medium","Large","Any size"]],["ما أهم نقطة تميّزك عن مستقلين آخرين؟","What is your strongest differentiator?","textarea"],["كيف تبدأ عادةً تنفيذ مشروع جديد؟","How do you usually start a new project?","textarea"],["كيف تحدد نطاق العمل قبل البدء؟","How do you define project scope before starting?","textarea"],["ما طريقة تقسيم المشروع إلى مراحل؟","How do you break a project into milestones?","textarea"],["كم عدد التعديلات التي تتضمنها عروضك عادةً؟","How many revisions do your offers usually include?","select",["تعديل واحد","تعديلان","3 تعديلات","حسب الاتفاق","One","Two","Three","As agreed"]],["ما نظام التسعير الذي تفضله؟","Which pricing model do you prefer?","select",["بالساعة","سعر ثابت للمشروع","حسب المرحلة","مرن حسب المشروع","Hourly","Fixed price","Per milestone","Flexible"]],["ما أيام العمل المناسبة لك؟","Which days are you usually available?","text"],["ما المنطقة الزمنية أو مواعيد العمل المعتادة؟","What is your time zone or usual working schedule?","text"],["هل تفضّل الاجتماعات أم التواصل الكتابي؟","Do you prefer meetings or written communication?","select",["التواصل الكتابي","اجتماعات قصيرة","الاثنان حسب الحاجة","Written communication","Short meetings","Both as needed"]],["كيف تتعامل مع الملاحظات والتعديلات؟","How do you handle feedback and revisions?","textarea"],["هل تستطيع العمل ضمن فريق؟ وما دورك المفضل؟","Can you work in a team, and what role do you prefer?","textarea"],["ما نوع الملفات أو المخرجات التي تسلّمها عادةً؟","What deliverables or file formats do you usually provide?","text"],["ما هدفك المهني الأهم خلال السنة القادمة؟","What is your main professional goal for the next year?","textarea"]],privateQs=[["ما نوع المشروعات التي تستمتع بتنفيذها أكثر؟","What projects do you enjoy working on most?","textarea"],["ما القطاعات التي لديك خبرة أو اهتمام بها؟","Which industries have you worked in or are interested in?","text"],["ما أفضل إنجاز مهني حققته؟","What is your strongest professional achievement?","textarea"],["ما المشكلة التي تحب مساعدة العملاء في حلها؟","What client problem do you most enjoy solving?","textarea"],["ما المهارة التي تعمل على تطويرها حاليًا؟","Which skill are you currently improving?","text"],["ما الأدوات التي تتقنها بدرجة متقدمة؟","Which tools do you use at an advanced level?","text"],["هل لديك شهادات أو دورات مرتبطة بتخصصك؟","Do you have relevant certificates or courses?","textarea"],["ما أسلوبك في تقدير الوقت اللازم للمشروع؟","How do you estimate project timelines?","textarea"],["ما متوسط مدة تنفيذ مشروعك المعتاد؟","What is the typical duration of your projects?","select",["أقل من أسبوع","أسبوع إلى شهر","شهر إلى 3 أشهر","أكثر من 3 أشهر","Under a week","1 week to 1 month","1–3 months","Over 3 months"]],["ما الوقت الذي تفضّل بدء يوم العمل فيه؟","When do you prefer to start your workday?","text"],["هل تفضّل العمل الفردي أم ضمن فريق؟","Do you prefer working alone or in a team?","select",["فردي","ضمن فريق","الاثنان","Alone","In a team","Both"]],["كيف تضمن جودة العمل قبل التسليم؟","How do you ensure quality before delivery?","textarea"],["كيف تتعامل مع ضغط المواعيد النهائية؟","How do you handle tight deadlines?","textarea"],["ما المعلومات التي تحتاجها من العميل قبل البدء؟","What information do you need from a client before starting?","textarea"],["كيف تفضّل استلام ملاحظات العميل؟","How do you prefer to receive client feedback?","select",["رسائل مكتوبة","مكالمة قصيرة","ملاحظات على الملفات","أي طريقة واضحة","Written messages","Short call","Comments on files","Any clear format"]],["ما أكثر شيء قد يؤخر تنفيذ المشروع؟","What is most likely to delay a project?","text"],["ما مدى مرونتك في تعديل نطاق المشروع؟","How flexible are you with scope changes?","select",["بالاتفاق على تكلفة ووقت إضافيين","مرن ضمن النطاق الأصلي","حسب الحالة","With extra time and cost agreed","Within the original scope","Case by case"]],["ما طريقة التسليم التي تستخدمها عادةً؟","How do you usually deliver completed work?","text"],["هل تقدم دعمًا بعد تسليم المشروع؟","Do you provide support after delivery?","select",["نعم","لفترة محددة","حسب الاتفاق","لا","Yes","For a limited period","As agreed","No"]],["ما المدة المناسبة للدعم بعد التسليم؟","What post-delivery support period works for you?","text"],["ما نوع العملاء الذين تحقق معهم أفضل تعاون؟","What type of clients do you collaborate best with?","textarea"],["ما توقعاتك من العميل أثناء تنفيذ المشروع؟","What do you expect from clients during a project?","textarea"],["هل تقبل اتفاقيات عدم الإفصاح؟","Are you comfortable signing NDAs?","select",["نعم","حسب الشروط","لا","Yes","Depending on terms","No"]],["ما حدود مشاركة أعمالك في معرض أعمالك؟","What are your preferences for showing work in your portfolio?","textarea"],["ما أسلوب التواصل الذي يساعدك على التركيز؟","What communication style helps you focus?","text"],["ما عدد المشروعات التي تستطيع إدارتها بالتوازي؟","How many projects can you manage at once?","number"],["ما الحد الأدنى المناسب لقيمة المشروع؟","What is your minimum suitable project budget?","number"],["ما نوع التعاون طويل المدى الذي تفضله؟","What long-term collaboration do you prefer?","textarea"],["ما هدفك من العمل الحر خلال العام القادم؟","What is your freelancing goal for the next year?","textarea"],["هل هناك معلومة أخرى تساعدنا على ترشيحك للمشروعات المناسبة؟","Is there anything else that helps us match you with suitable projects?","textarea"]],form=document.getElementById('freelancerOnboardingForm');
 if(form&&!form.dataset.ffWizardReady){
  form.dataset.ffWizardReady='1';
  const fields=[...form.querySelectorAll('.onboarding-field')],sections=[...form.querySelectorAll('.onboarding-section')],actions=form.querySelector('.onboarding-actions');
  const w=make('section','ff-wizard');w.id='ffOnboardingWizard';const meta=make('div','ff-wizard-meta'),counter=make('span','ff-wizard-counter'),heading=make('h2','ff-wizard-title'),hint=make('p','ff-wizard-hint'),host=make('div','ff-wizard-steps'),nav=make('div','ff-wizard-nav'),back=make('button','secondary-btn',t('السابق','Previous')),next=make('button','primary-btn',t('التالي','Next'));
  back.type=next.type='button';meta.append(counter);nav.append(back,next);w.append(meta,heading,hint,host,nav);form.insertBefore(w,actions);
  const steps=[];
  fields.forEach((field,i)=>{const label=field.querySelector('label,.field-label'),step=make('section','ff-wizard-step');step.dataset.answerKey='onboarding_'+String(i+1).padStart(2,'0');field.classList.add('ff-wizard-field');step.append(field);host.append(step);steps.push({step,field,title:(label?.textContent||'').replace(/\s+/g,' ').trim(),extra:false});});
  extras.forEach((q,i)=>{const n=fields.length+i+1,step=make('section','ff-wizard-step'),field=make('div','onboarding-field full ff-wizard-field'),label=make('label','',t(q[0],q[1]));label.htmlFor='ffOnbExtra'+n;let input;
   if(q[2]==='textarea'){input=make('textarea');input.rows=4;}else if(q[2]==='select'){input=make('select');const blank=make('option','',t('اختار إجابة','Choose an answer'));blank.value='';input.append(blank);const half=Math.floor(q[3].length/2);(currentLanguage==='en'?q[3].slice(half):q[3].slice(0,half)).forEach(v=>{const o=make('option','',v);o.value=v;input.append(o);});}else{input=make('input');input.type='text';}
   input.id=label.htmlFor;input.placeholder=t('اكتب إجابتك هنا...','Write your answer here...');field.append(label,input);step.dataset.answerKey='onboarding_'+String(n).padStart(2,'0');step.append(field);host.append(step);steps.push({step,field,title:q[0],extra:true,q});
  });
  sections.forEach(s=>{s.hidden=true;s.setAttribute('aria-hidden','true');});if(actions)w.after(actions);
  let index=0;
  const update=()=>{const n=steps.filter(s=>{const v=valOf(s.field);return Array.isArray(v)?v.length>0:String(v).trim()!=='';}).length,p=Math.round(n/steps.length*100),bar=document.getElementById('onboardingProgress'),txt=document.getElementById('onboardingProgressText');if(bar)bar.style.width=p+'%';if(txt)txt.textContent=n+' / '+steps.length;};window.__ffUpdateOnboardingProgress=update;
  const show=i=>{index=Math.max(0,Math.min(steps.length-1,i));steps.forEach((s,j)=>s.step.hidden=j!==index);counter.textContent=t('السؤال ','Question ')+(index+1)+' / '+steps.length;heading.textContent=steps[index].title||t('السؤال '+(index+1),'Question '+(index+1));hint.textContent=steps[index].extra?t('السؤال اختياري ويمكنك تخطيه.','This question is optional; you can skip it.'):t('جاوب على السؤال الحالي ثم انتقل للسؤال التالي.','Answer this question, then continue.');back.disabled=index===0;next.hidden=index===steps.length-1;if(actions)actions.hidden=index!==steps.length-1;update();};
  const valid=s=>{const c=s.field.querySelectorAll('[name="onboardServices"]');if(c.length&&![...c].some(x=>x.checked)){notify(t('اختار خدمة واحدة على الأقل قبل المتابعة.','Choose at least one service before continuing.'));return false;}for(const e of s.step.querySelectorAll('input[required],select[required],textarea[required]')){if(e.type==='checkbox')continue;if(!e.checkValidity()){e.reportValidity();return false;}}return true;};
  window.__ffCollectOnboardingAnswers=()=>Object.fromEntries(steps.map(s=>[s.step.dataset.answerKey,valOf(s.field)]));
  window.__ffValidateOnboarding=()=>{for(let i=0;i<steps.length;i++){show(i);if(!valid(steps[i]))return false;}show(steps.length-1);return true;};
  back.addEventListener('click',()=>show(index-1));next.addEventListener('click',()=>{if(valid(steps[index]))show(index+1);});host.addEventListener('input',update);host.addEventListener('change',update);
  host.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.tagName!=='TEXTAREA'&&e.target.type!=='checkbox'){e.preventDefault();if(index<steps.length-1)next.click();else actions?.querySelector('[type="submit"]')?.click();}});
  api('/api/freelancer/profile').then(({profile})=>{const saved=profile?.onboardingAnswers||{};steps.forEach(s=>{if(!s.extra)return;const e=s.field.querySelector('input,select,textarea'),v=saved[s.step.dataset.answerKey];if(e&&v!==undefined)e.value=Array.isArray(v)?v.join(', '):String(v??'');});update();}).catch(update);
  document.addEventListener('ff:languagechange', () => { steps.forEach(s => { if (s.extra) { const label = s.field.querySelector('label'); if (label) label.textContent = t(s.q[0], s.q[1]); } }); show(index); });show(0);
 }
 const main=document.querySelector('.main-content');
 if(main&&document.getElementById('avatarUploadForm')&&!document.getElementById('ffExtraProfileWizard')){
  const section=make('section','panel ff-private-profile-panel');section.id='ffExtraProfileWizard';section.append(make('h2','',t('أسئلة إضافية عن ملفك المهني','Additional professional profile questions')),make('p','muted',t('30 سؤالًا اختياريًا، سؤال واحد في كل شاشة. إجاباتك خاصة بحسابك ولا تظهر للعملاء.','30 optional questions, one per screen. Your answers are private and are not shown to clients.')));
  const prog=make('div','ff-private-progress'),count=make('span','ff-private-progress-text','0 / 30'),track=make('div','ff-private-track'),bar=make('div','ff-private-bar');track.append(bar);prog.append(count,track);section.append(prog);
  const counter=make('span','ff-wizard-counter'),title=make('h3','ff-wizard-title'),host=make('div','ff-private-control'),nav=make('div','ff-wizard-nav'),prev=make('button','secondary-btn',t('السابق','Previous')),save=make('button','primary-btn',t('حفظ والمتابعة','Save & continue'));prev.type=save.type='button';nav.append(prev,save);section.append(counter,title,host,nav);
  const profile=document.getElementById('profileView');if(profile)profile.before(section);else main.append(section);
  const answers={};let idx=0,control=null,key=()=>'q'+String(idx+1).padStart(2,'0');
  const progress=()=>{const n=privateQs.filter((_,i)=>String(answers['q'+String(i+1).padStart(2,'0')]||'').trim()!=='').length;count.textContent=n+' / 30';bar.style.width=(n/30*100)+'%';};
  const render=()=>{const q=privateQs[idx];counter.textContent=t('السؤال ','Question ')+(idx+1)+' / 30';title.textContent=t(q[0],q[1]);host.replaceChildren();if(q[2]==='select'){control=make('select','ff-private-input');const blank=make('option','',t('اختار إجابة','Choose an answer'));blank.value='';control.append(blank);const half=Math.floor(q[3].length/2);(currentLanguage==='en'?q[3].slice(half):q[3].slice(0,half)).forEach(v=>{const o=make('option','',v);o.value=v;control.append(o);});}else{control=make(q[2]==='textarea'?'textarea':'input','ff-private-input');if(q[2]==='number'){control.type='number';control.min='0';}else if(q[2]!=='textarea')control.type='text';if(q[2]==='textarea')control.rows=5;}control.placeholder=t('اكتب إجابتك هنا...','Write your answer here...');control.value=answers[key()]||'';control.addEventListener('input',()=>{answers[key()]=control.value;progress();});control.addEventListener('change',()=>{answers[key()]=control.value;progress();});host.append(control);prev.disabled=idx===0;save.textContent=idx===29?t('حفظ الإجابات وإنهاء','Save answers & finish'):t('حفظ والمتابعة','Save & continue');progress();};
  const persist=async()=>{answers[key()]=String(control?.value||'').trim();try{await api('/api/freelancer/profile/answers',{method:'POST',body:JSON.stringify({answers:{[key()]:answers[key()]}})});return true;}catch(e){notify(e.message||t('تعذر حفظ الإجابة. حاول مرة أخرى.','Could not save this answer. Please try again.'));return false;}};
  prev.addEventListener('click',()=>{answers[key()]=control?.value||'';idx=Math.max(0,idx-1);render();});save.addEventListener('click',async()=>{save.disabled=true;const ok=await persist();save.disabled=false;if(!ok)return;if(idx<29){idx++;render();}else notify(t('تم حفظ إجاباتك الخاصة بنجاح.','Your private answers have been saved.'),'success');});
  host.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.tagName!=='TEXTAREA'){e.preventDefault();save.click();}});
  api('/api/freelancer/profile').then(({profile})=>{if(profile?.privateProfileAnswers)Object.entries(profile.privateProfileAnswers).forEach(([k,v])=>{answers[k]=Array.isArray(v)?v.join(', '):String(v??'');});render();}).catch(render);
  document.addEventListener('ff:languagechange', render);
 }
})();


/* Decorative globe for the existing workspace hero. No navigation or page behavior is replaced. */
function enhanceWorkspaceDashboardGlobe(rootNode = document) {
  const panels = [];
  if (rootNode?.nodeType === 1 && rootNode.matches?.('.ff-added-welcome')) panels.push(rootNode);
  rootNode?.querySelectorAll?.('.ff-added-welcome').forEach(panel => panels.push(panel));
  panels.forEach(panel => {
    if (panel.querySelector('.ff-welcome-globe')) return;
    const globe = document.createElement('div');
    globe.className = 'ff-welcome-globe';
    globe.setAttribute('aria-hidden', 'true');
    globe.innerHTML = '<span class="ff-welcome-orbit ff-welcome-orbit-one"></span>' +
      '<span class="ff-welcome-orbit ff-welcome-orbit-two"></span>' +
      '<span class="ff-welcome-globe-core"><svg viewBox="0 0 220 220" focusable="false">' +
      '<path class="ff-welcome-land" d="M24 69 42 48 69 42 81 54 76 69 94 77 90 93 72 99 64 119 49 125 40 112 27 106Z"/>' +
      '<path class="ff-welcome-land" d="m103 30 17-11 24 8 8 16-12 14-22-3-17-9Z"/>' +
      '<path class="ff-welcome-land" d="m111 95 21-8 21 13 3 22-13 15-8 31-17 26-11-19 3-26-12-22Z"/>' +
      '<path class="ff-welcome-land" d="m161 61 18-8 22 14 9 24-15 12-13-12-18-3Z"/>' +
      '<path class="ff-welcome-grid" d="M18 110h184M27 73h166M27 147h166M110 17v186"/>' +
      '<ellipse class="ff-welcome-grid" cx="110" cy="110" rx="43" ry="92"/>' +
      '<ellipse class="ff-welcome-grid" cx="110" cy="110" rx="76" ry="92"/>' +
      '<ellipse class="ff-welcome-grid" cx="110" cy="110" rx="92" ry="32"/>' +
      '<circle class="ff-welcome-globe-rim" cx="110" cy="110" r="92"/></svg></span>' +
      '<span class="ff-welcome-orbit-dot"></span>' +
      '<span class="ff-welcome-globe-chip ff-welcome-globe-chip-one">✦</span>' +
      '<span class="ff-welcome-globe-chip ff-welcome-globe-chip-two">⌘</span>';
    panel.prepend(globe);
  });
}
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => enhanceWorkspaceDashboardGlobe(), { once: true });
} else {
  enhanceWorkspaceDashboardGlobe();
}

/* One canonical glass workspace shell. Navigation is built from the verified account role. */
function setupWorkspaceNavigation() {
  if (isProtectedPage && getToken() && !window.__ffAuthVerified) {
    document.addEventListener('ff:auth-verified', setupWorkspaceNavigation, { once: true });
    return;
  }
  if (window.__ffRouteRedirecting) return;

  const dashboard = document.querySelector('.dashboard');
  const currentRole = getUser()?.role;
  if (!dashboard || !['client', 'freelancer', 'admin'].includes(currentRole)) return;
  if (document.querySelector('.ff-bottom-nav') || document.querySelector('.ff-glass-drawer')) return;

  const menus = {
    freelancer: [
      { icon: '🏠', href: 'freelancer-profile.html', ar: 'الرئيسية', en: 'Home' },
      { icon: '🗂️', href: 'freelancer-portfolio.html', ar: 'معرض أعمالي', en: 'My portfolio' },
      { icon: '💼', href: 'freelancer-opportunities.html', ar: 'فرص العمل', en: 'Work opportunities' },
      { icon: '🌐', href: 'community.html', ar: 'المجتمع والمنشورات', en: 'Community feed' },
      { icon: '💬', href: 'freelancer-messages.html', ar: 'المحادثات', en: 'Messages' },
      { icon: '🧑‍💼', href: 'freelancer-account.html', ar: 'ملفي المهني', en: 'My profile' }
    ],
    client: [
      { icon: '🏠', href: 'client-dashboard.html', ar: 'الرئيسية', en: 'Home' },
      { icon: '👥', href: 'client-freelancers.html', ar: 'استكشف المستقلين', en: 'Find freelancers' },
      { icon: '📁', href: 'client-projects.html', ar: 'مشاريعي', en: 'My projects' },
      { icon: '📋', href: 'client-offers.html', ar: 'الطلبات والعروض', en: 'Requests and offers' },
      { icon: '🌐', href: 'community.html', ar: 'المجتمع والمنشورات', en: 'Community feed' },
      { icon: '💬', href: 'client-chats.html', ar: 'المحادثات', en: 'Messages' },
      { icon: '＋', href: 'job-request.html', ar: 'طلب مشروع', en: 'New project' }
    ],
    admin: [
      { icon: '🛡️', href: 'admin-dashboard.html', ar: 'لوحة الإدارة', en: 'Admin dashboard' },
      { icon: '👥', href: 'client-dashboard.html', ar: 'لوحة العميل', en: 'Client dashboard' },
      { icon: '📦', href: 'job-request.html', ar: 'طلب جديد', en: 'New request' },
      { icon: '🧑‍💼', href: 'freelancer-profile.html', ar: 'ملف الفريلانسر', en: 'Freelancer profile' }
    ]
  };
  const items = menus[currentRole];
  const activeItem = items.find(item => item.href === pageName) ||
    (pageName === 'freelancer-public-profile.html' ? items.find(item => item.href === 'client-freelancers.html') : null);

  const drawer = document.createElement('aside');
  drawer.id = 'ffWorkspaceDrawer';
  drawer.className = 'sidebar ff-glass-drawer';
  drawer.setAttribute('aria-label', t('القائمة الرئيسية', 'Main menu'));

  const brand = document.createElement('a');
  brand.className = 'sidebar-brand';
  brand.href = items[0].href;
  brand.setAttribute('aria-label', 'Freelancer Finder');
  brand.innerHTML = '<span class="logo" aria-hidden="true">F</span><strong>Freelancer Finder</strong>';

  const nav = document.createElement('nav');
  nav.className = 'side-nav';
  nav.setAttribute('aria-label', t('التنقل الرئيسي', 'Main navigation'));
  items.forEach(item => {
    const isActive = activeItem === item;
    const link = document.createElement('a');
    link.className = 'nav-item' + (isActive ? ' active' : '');
    link.href = item.href;
    if (isActive) link.setAttribute('aria-current', 'page');
    const icon = document.createElement('span');
    icon.textContent = item.icon;
    icon.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.dataset.ar = item.ar;
    label.dataset.en = item.en;
    label.textContent = t(item.ar, item.en);
    link.setAttribute('aria-label', t(item.ar, item.en));
    link.append(icon, label);
    nav.append(link);
  });

  const logout = document.createElement('a');
  logout.className = 'secondary-btn logout-link ff-compact-logout';
  logout.href = 'index.html';
  logout.setAttribute('aria-label', t('تسجيل الخروج', 'Log out'));
  logout.innerHTML = '<span class="ff-logout-icon" aria-hidden="true">↪</span><span data-ar="تسجيل الخروج" data-en="Log out">' + t('تسجيل الخروج', 'Log out') + '</span>';
  drawer.append(brand, nav, logout);

  // Replace, rather than clone, the old HTML sidebar. There is exactly one brand and one menu.
  dashboard.classList.add('ff-nav-ready');
  document.body.classList.add('ff-workspace-mode');
  dashboard.prepend(drawer);

  const topbar = document.querySelector('.main-content .topbar');
  const tools = topbar?.querySelector('.page-tools');
  const menu = document.createElement('button');
  menu.type = 'button';
  menu.className = 'ff-menu-toggle';
  menu.setAttribute('aria-label', t('فتح القائمة', 'Open menu'));
  menu.setAttribute('aria-controls', drawer.id);
  menu.setAttribute('aria-expanded', 'false');
  menu.innerHTML = '<span></span><span></span><span></span>';
  if (tools) tools.prepend(menu);
  else if (topbar) topbar.prepend(menu);
  else document.querySelector('.main-content')?.prepend(menu);

  const headingWrap = topbar?.firstElementChild;
  const pageHeading = headingWrap?.querySelector('h1');
  if (headingWrap) headingWrap.classList.add('ff-page-heading');
  const pageChip = document.createElement('span');
  pageChip.className = 'ff-page-title-chip';
  const pageChipIcon = document.createElement('span');
  pageChipIcon.className = 'ff-page-title-icon';
  pageChipIcon.setAttribute('aria-hidden', 'true');
  pageChipIcon.textContent = activeItem?.icon || '✦';
  const pageChipText = document.createElement('span');
  pageChipText.className = 'ff-page-title-text';
  pageChipText.textContent = pageHeading?.textContent?.trim() || document.title.split('|')[0].trim();
  pageChip.append(pageChipIcon, pageChipText);
  if (tools) tools.append(pageChip);
  const refreshPageChip = () => {
    if (pageHeading) pageChipText.textContent = pageHeading.textContent.trim();
  };
  document.addEventListener('ff:languagechange', refreshPageChip);

  const overlay = document.createElement('button');
  overlay.type = 'button';
  overlay.className = 'ff-drawer-overlay';
  overlay.setAttribute('aria-label', t('إغلاق القائمة', 'Close menu'));
  document.body.append(overlay);

  const closeMenu = () => {
    document.body.classList.remove('ff-menu-open');
    menu.setAttribute('aria-expanded', 'false');
  };
  menu.addEventListener('click', () => {
    const open = document.body.classList.toggle('ff-menu-open');
    menu.setAttribute('aria-expanded', String(open));
  });
  overlay.addEventListener('click', closeMenu);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeMenu();
  });
  drawer.querySelectorAll('a').forEach(link => link.addEventListener('click', closeMenu));

  const bottom = document.createElement('nav');
  bottom.className = 'ff-bottom-nav';
  bottom.setAttribute('aria-label', t('التنقل الرئيسي', 'Main navigation'));
  nav.querySelectorAll('a.nav-item').forEach(source => {
    const link = source.cloneNode(true);
    link.removeAttribute('style');
    const label = link.querySelectorAll('span')[1];
    if (label) link.setAttribute('aria-label', label.textContent.trim());
    const navLabel = (label?.textContent || '').trim().toLowerCase();
    if (/الرئيسية|home/.test(navLabel)) {
      link.dataset.homeTab = 'true';
      link.title = t('الصفحة الرئيسية — أنت متصل', 'Home — connected');
    }
    bottom.append(link);
  });
  document.body.append(bottom);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setupWorkspaceNavigation, { once: true });
else setupWorkspaceNavigation();


/* Attach a measured SVG perimeter to each icon frame and the glass dock.
   The dash travels by true path length, so its linear speed stays consistent through corners. */
function setupPremiumNeonEdges() {
  if (window.__ffPremiumNeonEdgesReady || !document.body) return;
  window.__ffPremiumNeonEdgesReady = true;
  const selector = [
    '.ff-bottom-nav',
    '.ff-bottom-nav .nav-item > span:first-child',
    '.ff-glass-drawer .nav-item > span:first-child',
    '.ff-added-shortcut-icon',
    '.stat-icon',
    '.ff-page-title-icon',
    '.community-tool-button',
    '.community-group-icon',
    '.ff-menu-toggle',
    '.icon-btn',
    '.lang-btn',
    '.logo'
  ].join(',');
  const svgNS = 'http://www.w3.org/2000/svg';
  let edgeId = 0;

  function createSvg(target) {
    if (target.dataset.ffNeonEdgeReady === 'true') return;
    target.dataset.ffNeonEdgeReady = 'true';
    target.classList.add('ff-neon-edge-host');

    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', 'ff-neon-edge-svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');

    const defs = document.createElementNS(svgNS, 'defs');
    const gradient = document.createElementNS(svgNS, 'linearGradient');
    const id = 'ffNeonGradient' + (++edgeId);
    gradient.setAttribute('id', id);
    gradient.setAttribute('x1', '0%');
    gradient.setAttribute('y1', '0%');
    gradient.setAttribute('x2', '100%');
    gradient.setAttribute('y2', '100%');

    [
      ['0%', '#4deaff', '0.22'],
      ['34%', '#a8f7ff', '1'],
      ['52%', '#ffffff', '1'],
      ['72%', '#73dfff', '0.96'],
      ['100%', '#a98aff', '0.2']
    ].forEach(([offset, color, opacity]) => {
      const stop = document.createElementNS(svgNS, 'stop');
      stop.setAttribute('offset', offset);
      stop.setAttribute('stop-color', color);
      stop.setAttribute('stop-opacity', opacity);
      gradient.appendChild(stop);
    });

    const railGradient = document.createElementNS(svgNS, 'linearGradient');
    railGradient.setAttribute('id', id + 'Rail');
    railGradient.setAttribute('x1', '0%');
    railGradient.setAttribute('y1', '0%');
    railGradient.setAttribute('x2', '100%');
    railGradient.setAttribute('y2', '100%');
    [['0%', '#39dfff', '0.26'], ['55%', '#75aaff', '0.2'], ['100%', '#aa7aff', '0.28']].forEach(([offset, color, opacity]) => {
      const stop = document.createElementNS(svgNS, 'stop');
      stop.setAttribute('offset', offset);
      stop.setAttribute('stop-color', color);
      stop.setAttribute('stop-opacity', opacity);
      railGradient.appendChild(stop);
    });

    const filter = document.createElementNS(svgNS, 'filter');
    filter.setAttribute('id', id + 'Blur');
    filter.setAttribute('x', '-60%');
    filter.setAttribute('y', '-60%');
    filter.setAttribute('width', '220%');
    filter.setAttribute('height', '220%');
    const blur = document.createElementNS(svgNS, 'feGaussianBlur');
    blur.setAttribute('stdDeviation', '2.1');
    filter.appendChild(blur);

    defs.append(gradient, railGradient, filter);
    svg.appendChild(defs);

    const makePath = (className) => {
      const path = document.createElementNS(svgNS, 'path');
      path.setAttribute('class', className);
      path.setAttribute('vector-effect', 'non-scaling-stroke');
      return path;
    };
    const rail = makePath('ff-edge-rail');
    rail.setAttribute('stroke', 'url(#' + id + 'Rail)');
    const glow = makePath('ff-edge-glow');
    glow.setAttribute('stroke', 'url(#' + id + ')');
    glow.setAttribute('filter', 'url(#' + id + 'Blur)');
    const runner = makePath('ff-edge-runner');
    runner.setAttribute('stroke', 'url(#' + id + ')');
    const core = makePath('ff-edge-core');

    svg.append(rail, glow, runner, core);
    target.appendChild(svg);

    const update = () => {
      const rect = target.getBoundingClientRect();
      const width = Math.max(0, rect.width);
      const height = Math.max(0, rect.height);
      if (width < 12 || height < 12) return;

      const style = getComputedStyle(target);
      const border = Math.max(1, parseFloat(style.borderTopWidth) || 1);
      const inset = Math.max(1.25, border * 0.5 + 0.35);
      const rawRadius = parseFloat(style.borderTopLeftRadius) || 12;
      const radius = Math.max(2, Math.min(rawRadius, width / 2, height / 2) - inset);
      const x1 = inset;
      const y1 = inset;
      const x2 = Math.max(x1 + 1, width - inset);
      const y2 = Math.max(y1 + 1, height - inset);
      const r = Math.min(radius, (x2 - x1) / 2, (y2 - y1) / 2);
      const d = [
        'M', x1 + r, y1,
        'H', x2 - r,
        'Q', x2, y1, x2, y1 + r,
        'V', y2 - r,
        'Q', x2, y2, x2 - r, y2,
        'H', x1 + r,
        'Q', x1, y2, x1, y2 - r,
        'V', y1 + r,
        'Q', x1, y1, x1 + r, y1,
        'Z'
      ].join(' ');

      svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
      [rail, glow, runner, core].forEach(path => path.setAttribute('d', d));
      const length = runner.getTotalLength();
      if (!Number.isFinite(length) || length <= 0) return;

      // A shared physical speed in CSS pixels per second avoids speed jumps at corners.
      const dashLength = Math.min(46, Math.max(25, length * 0.18));
      const coreLength = Math.min(10, dashLength * 0.28);
      const duration = Math.max(0.8, length / 72);
      svg.style.setProperty('--ff-edge-end', (-length) + 'px');
      svg.style.setProperty('--ff-edge-dash', dashLength + 'px');
      svg.style.setProperty('--ff-edge-gap', Math.max(1, length - dashLength) + 'px');
      svg.style.setProperty('--ff-edge-core-gap', Math.max(1, length - coreLength) + 'px');
      svg.style.setProperty('--ff-edge-duration', duration + 's');

      glow.setAttribute('stroke-dasharray', dashLength + ' ' + Math.max(1, length - dashLength));
      runner.setAttribute('stroke-dasharray', dashLength + ' ' + Math.max(1, length - dashLength));
      core.setAttribute('stroke-dasharray', coreLength + ' ' + Math.max(1, length - coreLength));
    };

    update();
    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(update);
      observer.observe(target);
    } else {
      window.addEventListener('resize', update, { passive: true });
    }
  }

  const scan = node => {
    if (!node || node.nodeType !== 1) return;
    if (node.matches(selector)) createSvg(node);
    node.querySelectorAll(selector).forEach(createSvg);
  };
  scan(document.body);

  const observer = new MutationObserver(records => {
    records.forEach(record => record.addedNodes.forEach(scan));
  });
  observer.observe(document.body, { childList: true, subtree: true });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', setupPremiumNeonEdges, { once: true });
} else {
  setupPremiumNeonEdges();
}


/* Client dashboard: live account data only; no freelancer onboarding questionnaire. */
async function loadClientDashboard(){
  if(!$('clientDashboardFreelancers')||getUser()?.role!=='client')return;
  const user=getUser();
  const name=$('clientDashboardName');
  if(name)name.textContent=user?.name||t('بك','there');
  const setCount=(id,value)=>{const node=$(id);if(node)node.textContent=Number(value||0).toLocaleString(currentLanguage==='ar'?'ar-EG':'en-US');};
  const empty=(message)=>'<div class="client-dashboard-empty">'+message+'</div>';
  try{
    const [projectData,offerData,chatData,freelancerData]=await Promise.all([
      api('/api/projects'),api('/api/offers'),api('/api/conversations'),api('/api/freelancers?language='+encodeURIComponent(currentLanguage))
    ]);
    const projects=Array.isArray(projectData.projects)?projectData.projects:[];
    const offers=Array.isArray(offerData.offers)?offerData.offers:[];
    const contacts=Array.isArray(chatData.contacts)?chatData.contacts:[];
    const freelancers=Array.isArray(freelancerData.freelancers)?freelancerData.freelancers:[];
    const active=projects.filter(p=>['in_progress','active'].includes(String(p.status||'').toLowerCase().replaceAll('-','_')));
    const awaiting=offers.filter(o=>['offered'].includes(String(o.status||'')));
    setCount('clientStatProjects',projects.length);setCount('clientStatActive',active.length);
    setCount('clientStatOffers',awaiting.length);setCount('clientStatChats',contacts.length);
    const talentHost=$('clientDashboardFreelancers');
    const recommended=[...freelancers].sort((a,b)=>(Number(b.reviewCount||0)>0?Number(b.rating||0):0)-(Number(a.reviewCount||0)>0?Number(a.rating||0):0)||Number(b.reviewCount||0)-Number(a.reviewCount||0)).slice(0,3);
    talentHost.innerHTML=recommended.length?recommended.map(f=>{
      const rating=Number(f.rating||0),reviews=Number(f.reviewCount||0);
      const skills=Array.isArray(f.skills)?f.skills.join(' · '):String(f.skills||'');
      return '<article class="client-talent-card">'+avatarMarkup(f,f.name,'client-talent-avatar')+'<div class="client-talent-info"><strong>'+escapeHtml(f.name||t('فريلانسر','Freelancer'))+'</strong><p>'+escapeHtml(f.title||f.categoryDisplay||'')+'</p><small>'+escapeHtml(skills)+'</small><div class="client-talent-rating">'+(reviews?('★ '+rating.toFixed(1)+' · '+reviews+' '+t('تقييم','reviews')):t('عضو جديد · لا توجد تقييمات بعد','New member · Not rated yet'))+'</div></div><div class="client-talent-actions"><span>$'+Number(f.rate||0).toLocaleString(currentLanguage==='ar'?'ar-EG':'en-US')+' / '+t('ساعة','hr')+'</span><a class="primary-btn" href="freelancer-public-profile.html?id='+encodeURIComponent(f.id)+'">'+t('عرض الملف','View profile')+'</a></div></article>';
    }).join(''):empty(t('لسه مفيش فريلانسرز أكملوا ملفاتهم. جرّب تاني قريب.','No completed freelancer profiles yet. Check back soon.'));
    const projectHost=$('clientDashboardProjects');
    const statusMap={open:t('مفتوح','Open'),pending:t('قيد المراجعة','Pending'),in_progress:t('قيد التنفيذ','In progress'),'in-progress':t('قيد التنفيذ','In progress'),active:t('قيد التنفيذ','In progress'),completed:t('مكتمل','Completed'),closed:t('مغلق','Closed')};
    projectHost.innerHTML=projects.length?[...projects].sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||''))).slice(0,4).map(p=>'<article class="client-project-row"><div class="client-project-mark">▣</div><div class="client-project-copy"><strong>'+escapeHtml(p.title||t('مشروع بدون عنوان','Untitled project'))+'</strong><small>'+escapeHtml(p.category||'')+' · $'+Number(p.budget||0).toLocaleString(currentLanguage==='ar'?'ar-EG':'en-US')+'</small></div><span class="client-project-status">'+escapeHtml(statusMap[p.status]||p.status||t('مفتوح','Open'))+'</span></article>').join(''):empty('<span>'+t('لسه ما أنشأتش مشاريع.','You have not created a project yet.')+'</span> <a href="job-request.html">'+t('ابدأ مشروعك الآن','Start a project')+'</a>');
    const activity=[];
    projects.forEach(p=>activity.push({date:p.updatedAt||p.createdAt,title:t('تم إنشاء مشروع: ','Project created: ')+(p.title||''),kind:'project'}));
    offers.forEach(o=>activity.push({date:o.updatedAt||o.createdAt,title:(o.status==='offered'?t('وصلك عرض من ','You received an offer from '):t('تحديث طلب مع ','Request update with '))+(o.freelancerName||''),kind:'offer'}));
    activity.sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
    const activityHost=$('clientDashboardActivity');
    activityHost.innerHTML=activity.length?activity.slice(0,5).map(item=>'<div class="client-activity-row"><span class="client-activity-dot '+item.kind+'"></span><div><strong>'+escapeHtml(item.title)+'</strong><small>'+escapeHtml(item.date?new Date(item.date).toLocaleDateString(currentLanguage==='ar'?'ar-EG':'en-US'):'')+'</small></div></div>').join(''):empty(t('مفيش نشاط لسه. أول ما تبدأ مشروع أو تستقبل عرض هتلاقي التحديثات هنا.','No activity yet. Project and offer updates will appear here.'));
  }catch(error){
    ['clientDashboardFreelancers','clientDashboardProjects','clientDashboardActivity'].forEach(id=>{const node=$(id);if(node)node.innerHTML=empty(escapeHtml(error.message));});
  }
}
function setupClientDashboardSearch(){
  const form=$('clientDashboardSearchForm'),input=$('clientDashboardSearch');
  if(!form||form.dataset.bound==='true')return;
  form.dataset.bound='true';
  form.addEventListener('submit',event=>{event.preventDefault();const query=String(input?.value||'').trim();window.location.href='client-freelancers.html'+(query?'?q='+encodeURIComponent(query):'');});
}
if($('clientDashboardFreelancers')){
  setupClientDashboardSearch();
  document.addEventListener('ff:auth-verified',loadClientDashboard,{once:true});
  document.addEventListener('ff:languagechange',loadClientDashboard);
}
