const root = document.documentElement;
let currentLanguage = localStorage.getItem('language') || 'ar';
const tokenKey = 'ff_token';
const userKey = 'ff_user';
const $ = (id) => document.getElementById(id);
const t = (ar, en) => currentLanguage === 'ar' ? ar : en;
function getToken() { return localStorage.getItem(tokenKey) || ''; }
function getUser() { try { return JSON.parse(localStorage.getItem(userKey) || 'null'); } catch { return null; } }
function setSession(data) { if (data.token) localStorage.setItem(tokenKey, data.token); if (data.user) localStorage.setItem(userKey, JSON.stringify(data.user)); }
function destinationForRole(role, onboardingCompleted = false) {
  if (role === 'freelancer') return onboardingCompleted ? 'freelancer-profile.html' : 'freelancer-onboarding.html';
  if (role === 'admin') return 'admin-dashboard.html';
  return 'client-dashboard.html';
}
function clearSession() { localStorage.removeItem(tokenKey); localStorage.removeItem(userKey); }
if (window.location.pathname.endsWith('/freelancer-profile.html')) {
  const activeUser = getUser();
  if (activeUser?.role === 'freelancer' && !activeUser.onboardingCompleted) {
    window.location.replace('freelancer-onboarding.html');
  }
}
async function api(path, options = {}) {
  if (window.location.protocol === 'file:') {
    throw new Error(t('لا تفتح الموقع بالنقر على index.html مباشرة. شغّل start.bat أولاً ثم افتح http://localhost:4173.','Do not open index.html directly. Run start.bat first, then open http://localhost:4173.'));
  }
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (getToken()) headers.Authorization = `Bearer ${getToken()}`;
  let response;
  try { response = await fetch(path, { ...options, headers }); }
  catch (error) {
    throw new Error(t('تعذر الاتصال بخادم الموقع. شغّل ملف start.bat الموجود داخل مجلد Project وانتظر فتح الموقع، ثم جرّب مرة أخرى.','Could not connect to the app server. Run start.bat inside the Project folder, wait for the site to open, then try again.'));
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || t('حصل خطأ. حاول مرة أخرى.','Something went wrong. Please try again.'));
  return data;
}
function notify(message, type='error') {
  let box = $('appNotice');
  if (!box) { box = document.createElement('div'); box.id='appNotice'; box.className='app-notice'; document.body.appendChild(box); }
  box.textContent = message; box.dataset.type=type; box.classList.add('visible');
  window.clearTimeout(notify.timer); notify.timer=window.setTimeout(()=>box.classList.remove('visible'),4500);
}
function applyTheme(theme) {
  const selectedTheme = theme === 'dark' ? 'dark' : 'light'; root.dataset.theme = selectedTheme; document.body.dataset.theme = selectedTheme; localStorage.setItem('theme', selectedTheme);
  document.querySelectorAll('[data-theme-toggle]').forEach(button => { button.textContent = selectedTheme === 'dark' ? '☀️' : '🌙'; button.setAttribute('aria-label', selectedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'); });
}
function applyLanguage(language) {
  currentLanguage = language === 'en' ? 'en' : 'ar'; root.lang=currentLanguage; root.dir=currentLanguage==='ar'?'rtl':'ltr'; localStorage.setItem('language',currentLanguage);
  document.querySelectorAll('[data-ar][data-en]').forEach(el => { if (!el.dataset.keepMarkup) el.textContent = el.dataset[currentLanguage]; });
  document.querySelectorAll('[data-placeholder-ar][data-placeholder-en]').forEach(el => { el.placeholder = currentLanguage === 'ar' ? el.dataset.placeholderAr : el.dataset.placeholderEn; });
  document.querySelectorAll('[data-set-lang]').forEach(button=>button.classList.toggle('active',button.dataset.setLang===currentLanguage));
  const chatTitle=$('chatTitle'); if(chatTitle) chatTitle.textContent=t('مساعد Freelancer Finder','Freelancer Finder Assistant');
  if ($('chatQuickActions')) renderQuickActions();
}
applyTheme(localStorage.getItem('theme') || 'light');
applyLanguage(currentLanguage);
if (window.location.protocol === 'file:') {
  window.addEventListener('DOMContentLoaded', () => notify(t('لتفعيل التسجيل وكلمة المرور، شغّل start.bat داخل مجلد Project ولا تفتح index.html مباشرة.','To enable registration and passwords, run start.bat inside the Project folder instead of opening index.html directly.'), 'info'));
}
const pageName = location.pathname.split('/').pop();
const clientOnlyPages = ['client-dashboard.html','client-freelancers.html','client-projects.html','client-offers.html','client-chats.html','job-request.html','freelancer-public-profile.html'];
const freelancerOnlyPages = ['freelancer-profile.html','freelancer-portfolio.html','freelancer-opportunities.html','freelancer-messages.html','freelancer-account.html','freelancer-onboarding.html'];
const sharedRolePages = ['community.html'];
const protectedPages = [...clientOnlyPages, ...freelancerOnlyPages, ...sharedRolePages];
if (protectedPages.includes(pageName) && !getToken()) location.replace('index.html');
const initialUser = getUser();

/* Shared community feed: persistent posts, comments, likes and share links. */
let communityPostsCache = [];
let communityGroupsCache = [];
let communityPostImageData = '';
let communityTargetScrolled = false;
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
    host.innerHTML = `<div class="empty-state compact"><span class="empty-state-icon">📝</span><strong>${t('لسه مفيش منشورات هنا','No posts here yet')}</strong><p>${t('ابدأ أول منشور أو غيّر الفلتر عشان تشوف منشورات تانية.','Create the first post or change the filter to see other posts.')}</p></div>`;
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
  }).join('');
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
  const host = $("communityGroupsList"); if (!host) return;
  if (!["client","freelancer"].includes(getUser()?.role)) {
    host.innerHTML = '<p class="muted">' + t("سجّل الدخول بحساب عميل أو فريلانسر لعرض الجروبات.","Sign in as a client or freelancer to view groups.") + '</p>';
    return;
  }
  if (!quiet) host.innerHTML = '<p class="muted">' + t("جاري تحميل الجروبات...","Loading groups...") + '</p>';
  try {
    const { groups = [] } = await api("/api/community/groups");
    communityGroupsCache = groups;
    renderCommunityGroupsFromCache();
  } catch (error) {
    host.innerHTML = '<p class="muted">' + escapeHtml(error.message) + '</p>';
  }
}

async function loadCommunityFeed({ quiet = false } = {}) {
  const host = $('communityFeed'); if (!host) return;
  if (!['client','freelancer'].includes(getUser()?.role)) {
    host.innerHTML = `<p class="muted">${t('سجّل الدخول بحساب عميل أو فريلانسر لعرض المجتمع.','Sign in as a client or freelancer to view the community.')}</p>`;
    return;
  }
  if (!quiet) host.innerHTML = `<p class="muted">${t('جاري تحميل المنشورات...','Loading posts...')}</p>`;
  try { const { posts = [] } = await api('/api/community/posts'); communityPostsCache = posts; renderCommunityFeedFromCache(); }
  catch (error) { host.innerHTML = `<p class="muted">${escapeHtml(error.message)}</p>`; }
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

if (initialUser && pageName === 'community.html' && !['client','freelancer'].includes(initialUser.role)) location.replace('admin-dashboard.html');
if (initialUser && pageName === 'community.html') {
  document.querySelectorAll('[data-community-nav]').forEach(nav => nav.classList.toggle('hidden', nav.dataset.communityNav !== initialUser.role));
  document.querySelectorAll('[data-community-brand]').forEach(brand => brand.classList.toggle('hidden', brand.dataset.communityBrand !== initialUser.role));
  document.querySelectorAll('[data-community-role]').forEach(action => action.classList.toggle('hidden', action.dataset.communityRole !== initialUser.role));
}
if (pageName === 'community.html' && initialUser) {
  const name = $('communityHeaderName');
  const role = $('communityHeaderRole');
  const avatar = $('communityHeaderAvatar');
  const account = $('communityHeaderAccount');
  if (name) name.textContent = initialUser.name || t('مستخدم Freelancer Finder','Freelancer Finder user');
  if (role) role.textContent = initialUser.role === 'client' ? t('عميل','Client') : t('فريلانسر','Freelancer');
  if (avatar) {
    const initials = String(initialUser.name || 'FF').trim().split(/\s+/).map(part => part[0] || '').join('').slice(0,2).toUpperCase() || 'FF';
    const avatarValue = typeof initialUser.avatar === 'string' ? initialUser.avatar : '';
    if (avatarValue.startsWith('data:image/')) {
      const image = document.createElement('img');
      image.src = avatarValue; image.alt = '';
      avatar.replaceChildren(image);
    } else avatar.textContent = avatarValue || initials;
  }
  if (account) account.href = initialUser.role === 'client' ? 'client-dashboard.html' : 'freelancer-account.html';
}
if (initialUser && pageName === 'freelancer-profile.html' && initialUser.role === 'client') {
  const viewedFreelancerId = new URLSearchParams(location.search).get('id');
  if (viewedFreelancerId) location.replace(`freelancer-public-profile.html?id=${encodeURIComponent(viewedFreelancerId)}`);
  else location.replace('client-dashboard.html');
} else if (initialUser && clientOnlyPages.includes(pageName) && initialUser.role !== 'client') {
  location.replace(initialUser.role === 'freelancer' ? 'freelancer-profile.html' : 'admin-dashboard.html');
} else if (initialUser && freelancerOnlyPages.includes(pageName) && initialUser.role !== 'freelancer') {
  location.replace(initialUser.role === 'client' ? 'client-dashboard.html' : 'admin-dashboard.html');
}
if (initialUser?.role === 'freelancer' && !initialUser.onboardingCompleted && (freelancerOnlyPages.includes(pageName) || sharedRolePages.includes(pageName)) && pageName !== 'freelancer-onboarding.html') {
  location.replace('freelancer-onboarding.html');
}
if (initialUser && pageName === 'freelancer-public-profile.html' && !new URLSearchParams(location.search).get('id')) location.replace('client-dashboard.html');

document.addEventListener('click', async (event) => {
  const themeButton=event.target.closest('[data-theme-toggle]'); if(themeButton){applyTheme(root.dataset.theme==='dark'?'light':'dark');return;}
  const languageButton=event.target.closest('[data-set-lang]'); if(languageButton){applyLanguage(languageButton.dataset.setLang);if($('publicProjectsList'))renderPublicProjectsFromCache();if($('clientProjectProposals'))renderProjects();if($('communityFeed'))renderCommunityFeedFromCache();return;}
  if(event.target.closest('#showRegisterBtn')){$('loginForm')?.classList.add('hidden');$('registerForm')?.classList.remove('hidden');return;}
  if(event.target.closest('#showLoginBtn')){$('registerForm')?.classList.add('hidden');$('loginForm')?.classList.remove('hidden');return;}
  if(event.target.closest('.logout-link')) { event.preventDefault(); try { await api('/api/auth/logout',{method:'POST',body:'{}'}); } catch {} clearSession(); window.location.href='index.html'; }
  if(event.target.closest('[data-forgot-password]')) notify(t('لاستعادة الحساب، تواصل مع إدارة المنصة. خدمة استعادة كلمة المرور بالبريد تحتاج إعدادًا قبل النشر.','For account recovery, contact the platform administrator. Email-based password reset must be configured before launch.'),'info');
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
  const user = getUser();
  if (!user || user.role !== 'freelancer') {
    window.location.replace('index.html');
  } else {
    const nameInput = $('onboardName');
    if (nameInput) nameInput.value = user.name || '';
    const progress = $('onboardingProgress');
    const requiredFields = Array.from(onboardingForm.querySelectorAll('[required]'));
    const updateProgress = () => {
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
        onboardExperience: 'experienceAr', onboardSkills: 'skills', onboardTools: 'tools',
        onboardPortfolio: 'portfolio',
        onboardSamples: 'workSamples', onboardBio: 'bioAr', onboardWorkType: 'workType',
        onboardRate: 'hourlyRate', onboardAvailability: 'availability', onboardHours: 'weeklyHours',
        onboardLanguages: 'languages', onboardResponse: 'responseTimeAr', onboardCommunication: 'communicationPreference'
      };
      Object.entries(map).forEach(([id, key]) => {
        const el = $(id);
        if (!el || profile[key] === undefined || profile[key] === null) return;
        if (el.type === 'checkbox') {
          const values = Array.isArray(profile[key]) ? profile[key] : [];
          onboardingForm.querySelectorAll(`[name="${el.name}"]`).forEach((box) => { box.checked = values.includes(box.value); });
        } else if (Array.isArray(profile[key])) el.value = profile[key].join(', ');
        else el.value = profile[key];
      });
      updateProgress();
    }).catch(() => {});
    onboardingForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!onboardingForm.reportValidity()) return;
      const button = onboardingForm.querySelector('[type="submit"]');
      button.disabled = true;
      button.textContent = t('جاري حفظ الملف...', 'Saving profile...');
      const services = Array.from(onboardingForm.querySelectorAll('[name="onboardServices"]:checked')).map((el) => el.value);
      const payload = {
        name: $('onboardName').value.trim(),
        category: $('onboardSpecialty').value,
        services,
        title: $('onboardSpecialty').selectedOptions[0]?.textContent || $('onboardSpecialty').value,
        experience: $('onboardExperience').value,
        skills: $('onboardSkills').value.trim(),
        tools: $('onboardTools').value.trim(),
        education: '',
        portfolio: $('onboardPortfolio').value.trim(),
        workSamples: $('onboardSamples').value.trim(),
        bio: $('onboardBio').value.trim(),
        workType: $('onboardWorkType').value,
        rate: $('onboardRate').value,
        availability: $('onboardAvailability').value,
        weeklyHours: '',
        languages: $('onboardLanguages').value.trim(),
        responseTime: $('onboardResponse').value,
        communicationPreference: $('onboardCommunication').value
      };
      try {
        const result = await api('/api/freelancer/profile', { method: 'POST', body: JSON.stringify(payload) });
        if (result.user) localStorage.setItem(userKey, JSON.stringify(result.user));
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
}

const profileForm=$('freelancerProfileForm');
if(profileForm){
  const user=getUser(); if(user && user.role!=='freelancer') { notify(t('هذه الصفحة مخصصة لعرض ملفات الفريلانسرز للعملاء.','Clients can view freelancer profiles here.'),'info'); profileForm.closest('.form-panel')?.classList.add('hidden'); }
  if(user && $('profileName') && !$('profileName').value) $('profileName').value=user.name;
  profileForm.addEventListener('submit',async event=>{event.preventDefault(); const button=profileForm.querySelector('[type="submit"]');button.disabled=true;
    try{const data=await api('/api/freelancer/profile',{method:'POST',body:JSON.stringify({name:$('profileName').value,title:$('profileTitle').value,skills:$('profileSkills').value,experience:$('profileExperience').value,rate:$('profileRate').value,availability:$('profileAvailability').value,bio:$('profileBio').value,portfolio:$('profilePortfolio').value,category:$('profileCategory')?.value||'',tools:$('profileTools')?.value||'',education:$('profileEducation')?.value||'',workSamples:$('profileWorkSamples')?.value||'',workType:$('profileWorkType')?.value||'',languages:$('profileLanguages')?.value||'',responseTime:$('profileResponseTime')?.value||''})}); if(data.user)localStorage.setItem(userKey,JSON.stringify(data.user));notify(t('تم حفظ ملفك بنجاح، وأصبح ظاهرًا للعملاء.','Your profile was saved and is now visible to clients.'),'success');setTimeout(()=>window.location.href='freelancer-profile.html',700);}
    catch(error){notify(error.message);}finally{button.disabled=false;}
  });
}

async function renderFreelancers() {
 const container=$('liveFreelancerList'); if(!container)return;
 container.innerHTML=`<div class="empty-state"><span class="empty-state-icon">👥</span><h3>${t('بنبحث عن المواهب المناسبة','Finding the right talent')}</h3><p>${t('جاري تحميل ملفات الفريلانسرز...','Loading freelancer profiles...')}</p></div>`;
 try { const {freelancers=[]}=await api('/api/freelancers');
   const search=($('freelancerSearch')?.value||'').trim().toLowerCase(); const filtered=freelancers.filter(f=>`${f.name} ${f.title} ${f.skills}`.toLowerCase().includes(search));
   const count=$('freelancerCount');if(count)count.textContent=String(freelancers.length);
   if(!filtered.length){container.innerHTML=`<div class="empty-state"><span class="empty-state-icon">${search?'🔎':'🌱'}</span><h3>${search?t('لا توجد نتائج مطابقة','No matching results'):t('لسه مفيش فريلانسرز مسجلين','No freelancers have joined yet')}</h3><p>${search?t('جرّب البحث بكلمة مختلفة.','Try a different search term.'):t('لما فريلانسر يكمل بياناته، ملفه هيظهر هنا تلقائيًا.','When a freelancer completes their profile, it will appear here automatically.')}</p></div>`;return;}
   container.innerHTML=filtered.map(f=>`<article class="freelancer-item live-freelancer-card">${avatarMarkup(f,f.name,'avatar')}<div class="freelancer-info"><strong>${escapeHtml(f.name)}</strong><p>${escapeHtml(f.title)}</p><p class="freelancer-skills">${escapeHtml(f.skills)}</p><small>${t('الخبرة: ','Experience: ')}${escapeHtml(f.experience)}</small></div><div class="freelancer-meta"><span class="rating">${t('السعر','Rate')}: $${Number(f.rate).toLocaleString()}</span><a class="primary-btn" href="freelancer-public-profile.html?id=${encodeURIComponent(f.id)}">${t('عرض الملف','View profile')}</a></div></article>`).join('');
 }catch(error){container.innerHTML=`<div class="empty-state"><h3>${t('تعذر تحميل الفريلانسرز','Could not load freelancers')}</h3><p>${escapeHtml(error.message)}</p></div>`;}
}
function escapeHtml(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function initials(name){return String(name||'FF').split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase()||'FF';}
function avatarMarkup(profile,name,className='avatar'){
 const avatar=typeof profile?.avatar==='string'?profile.avatar:'';
 if(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(avatar)) return `<img class="${className} avatar-image" src="${escapeHtml(avatar)}" alt="${escapeHtml(name||'Profile photo')}" loading="lazy">`;
 return `<span class="${className}">${escapeHtml(initials(name))}</span>`;
}
const freelancerSearch=$('freelancerSearch');if(freelancerSearch)freelancerSearch.addEventListener('input',renderFreelancers);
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

async function renderProfile(){const host=$('publicFreelancerProfile');if(!host)return;try{const {freelancers=[]}=await api('/api/freelancers');const params=new URLSearchParams(location.search);const id=params.get('id');let profile=id?freelancers.find(f=>f.id===id):null;const user=getUser();if(!profile&&user?.role==='freelancer')profile=freelancers.find(f=>f.userId===user.id);if(!profile){host.innerHTML=`<div class="empty-state"><span class="empty-state-icon">🧑‍💼</span><h3>${t('ملفك لسه مش مكتمل','Your profile is not complete yet')}</h3><p>${t('أكمل بياناتك عشان تظهر للعملاء وتبدأ تستقبل فرص مناسبة.','Complete your profile to appear to clients and discover opportunities.')}</p><a class="primary-btn" href="freelancer-profile.html?edit=1">${t('إكمال الملف','Complete profile')}</a></div>`;return;}
 if(user?.role==='freelancer' && !id){[['profileName',profile.name],['profileTitle',profile.title],['profileSkills',profile.skills],['profileExperience',profile.experience],['profileRate',profile.rate],['profileAvailability',profile.availability],['profileBio',profile.bio],['profilePortfolio',profile.portfolio],['profileCategory',profile.category],['profileTools',profile.tools],['profileEducation',profile.education],['profileWorkSamples',profile.workSamples],['profileWorkType',profile.workType],['profileLanguages',profile.languages],['profileResponseTime',profile.responseTime]].forEach(([field,value])=>{const input=$(field);if(input && !input.value)input.value=value??'';});}
 const avatarPreview=$('avatarPreview');
 if(avatarPreview && typeof profile.avatar==='string' && /^data:image\/(?:jpeg|png|webp);base64,/.test(profile.avatar)){avatarPreview.src=profile.avatar;avatarPreview.classList.remove('hidden');$('avatarPreviewPlaceholder')?.classList.add('hidden');}
host.innerHTML=`<div class="profile-top">${avatarMarkup(profile,profile.name,'avatar profile-avatar')}<div><h2>${escapeHtml(profile.name)}</h2><p class="muted">${escapeHtml(profile.title)} · ${escapeHtml(profile.experience)}</p><span class="rating">$${Number(profile.rate).toLocaleString()} ${t('للمشروع/حسب الاتفاق','starting rate')}</span></div></div><p class="profile-bio">${escapeHtml(profile.bio)}</p><div class="profile-tags">${escapeHtml(profile.skills)}</div><p><strong>${t('التوفر: ','Availability: ')}</strong>${escapeHtml(profile.availability||t('غير محدد','Not specified'))}</p>${profile.portfolio?`<p><strong>${t('معرض الأعمال: ','Portfolio: ')}</strong><a href="${/^https?:\/\//i.test(profile.portfolio)?escapeHtml(profile.portfolio):'#'}" target="_blank" rel="noopener">${escapeHtml(profile.portfolio)}</a></p>`:''}${[['التخصص','category'],['الخدمات','services'],['الأدوات','tools'],['التعليم والشهادات','education'],['نماذج الأعمال','workSamples'],['نوع العمل المفضل','workType'],['اللغات','languages'],['مستوى الإنجليزية','englishLevel'],['الساعات الأسبوعية','weeklyHours'],['طريقة التواصل','communicationPreference'],['وقت الرد','responseTime']].filter(([,key])=>profile[key] && (Array.isArray(profile[key]) ? profile[key].length : true)).map(([label,key])=>`<p><strong>${label}: </strong>${escapeHtml(Array.isArray(profile[key])?profile[key].join('، '):profile[key])}</p>`).join('')}${user?.role==='client'?`<div class="live-item-actions profile-contact-actions"><button type="button" class="primary-btn request-freelancer" data-freelancer-user="${escapeHtml(profile.userId)}" data-freelancer-name="${escapeHtml(profile.name)}">${t('تقديم طلب','Send a request')}</button><button type="button" class="secondary-btn start-conversation" data-other-user="${escapeHtml(profile.userId)}" data-other-name="${escapeHtml(profile.name)}">${t('مراسلة','Message')}</button><button type="button" class="icon-btn start-conversation" data-other-user="${escapeHtml(profile.userId)}" data-other-name="${escapeHtml(profile.name)}" aria-label="${t('فتح الشات','Open chat')}" title="${t('فتح الشات','Open chat')}">💬</button></div>`:user?.role==='freelancer'?`<div class="live-item-actions"><a class="primary-btn" href="freelancer-onboarding.html">تعديل بيانات الملف</a></div>`:''}`;}catch(error){host.innerHTML=`<div class="empty-state">${escapeHtml(error.message)}</div>`;}}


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
      if(user){user.avatar=result.avatar;localStorage.setItem(userKey,JSON.stringify(user));}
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
      host.innerHTML = `<div class="empty-state compact"><p>${user?.role === 'client' ? 'الفريلانسر لم يضف مشاريع إلى معرض أعماله بعد.' : 'لم تضف أي مشاريع لأعمالك بعد. أضف مشاريعك الحقيقية لتظهر للعملاء هنا.'}</p></div>`;
      return;
    }
    host.innerHTML = projects.map(project => `<article class="live-item"><strong>${escapeHtml(project.title)}</strong><p class="muted">${escapeHtml(project.category)}</p><p>${escapeHtml(project.description)}</p>${project.link ? `<p><a href="${escapeHtml(project.link)}" target="_blank" rel="noopener noreferrer">عرض المشروع</a></p>` : ''}${user?.role === 'freelancer' && !profileId ? `<div class="live-item-actions"><button type="button" class="secondary-btn delete-portfolio-project" data-project-id="${escapeHtml(project.id)}">حذف المشروع</button></div>` : ''}</article>`).join('');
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
  const labels={profileView:"ملف الفريلانسر",offersView:"تقديم عرض ومتابعته",chatsView:"المحادثة",projectsView:"المشاريع"};
  const icons={profileView:"🧑‍💼",offersView:"📨",chatsView:"💬",projectsView:"📦"};
  order.forEach(id=>{const link=nav?.querySelector(`[data-view="${id}"]`);const view=$(id);if(link&&nav)nav.appendChild(link);if(view&&view.parentElement)view.parentElement.appendChild(view);if(link){const spans=link.querySelectorAll("span");if(spans[0])spans[0].textContent=icons[id];if(spans[1])spans[1].textContent=labels[id];}});
  document.querySelectorAll(".view-section").forEach(v=>v.classList.remove("active"));$("profileView")?.classList.add("active");
  nav?.querySelectorAll(".nav-item").forEach(a=>a.classList.toggle("active",a.dataset.view==="profileView"));
  if($("pageTitle"))$("pageTitle").textContent="ملف الفريلانسر";if(document.querySelector(".small-label"))document.querySelector(".small-label").textContent="مساحة العميل";
  if($("projectsViewHeading"))$("projectsViewHeading").textContent="مشاريعي وطلباتي";if($("offersViewHeading"))$("offersViewHeading").textContent="تقديم عرض ومتابعته";
  renderClientWorkspaceProjects();
  document.addEventListener("click",event=>{if(event.target.closest(".start-conversation")){const tab=nav?.querySelector('[data-view="chatsView"]');if(tab)tab.click();}});
}
async function renderClientWorkspaceProjects(){
  const host=$("availableProjectsList");if(!host||getUser()?.role!=="client"||!new URLSearchParams(location.search).get("id"))return;
  try{const {projects=[]}=await api("/api/projects");if(!projects.length){host.innerHTML='<div class="empty-state compact"><p>لسه ما أضفتش أي مشاريع.</p><a class="primary-btn" href="job-request.html">إنشاء طلب جديد</a></div>';return;}
    const statuses={open:"مفتوح",pending:"قيد المراجعة",in_progress:"قيد التنفيذ",completed:"مكتمل",closed:"مغلق"};
    host.innerHTML=projects.map(p=>`<article class="live-item"><strong>${escapeHtml(p.title)}</strong><p>${escapeHtml(p.category||"غير محدد")} · الميزانية: $${Number(p.budget||0).toLocaleString()}</p><p>${escapeHtml(p.details||"")}</p><p><strong>الحالة:</strong> ${escapeHtml(statuses[p.status]||p.status||"مفتوح")}</p></article>`).join("");
  }catch(error){host.innerHTML=`<p>${escapeHtml(error.message)}</p>`;}
}
document.addEventListener("DOMContentLoaded",setupClientFreelancerWorkspace);

function createChatWidget(){
 const widget=document.createElement('div');widget.className='chat-widget';widget.id='chatWidget';
 widget.innerHTML=`<button class="chat-toggle" id="chatToggle" type="button" aria-label="Open chat">💬</button><section class="chat-panel" id="chatPanel" aria-label="Freelancer Finder guided help"><header class="chat-header"><div class="chat-title"><span class="dot"></span><span id="chatTitle"></span></div><button class="chat-theme-btn" type="button" data-theme-toggle aria-label="Toggle theme">🌙</button></header><div class="chat-body" id="chatMessages" aria-live="polite"></div><div class="chat-quick-actions" id="chatQuickActions"></div></section>`;
 document.body.appendChild(widget);applyLanguage(currentLanguage);
 addChatMessage(t('أهلًا بك! اختار موضوع من الأزرار، وهتظهر لك إجابة وخيارات تانية.','Welcome! Choose a topic below to get an answer and more options.'),'bot');
 renderQuickActions();$('chatToggle').addEventListener('click',()=>widget.classList.toggle('open'));
}
const chatContent={
 guest:[
  {id:'login',ar:'تسجيل الدخول',en:'Sign in',answerAr:'افتح صفحة الدخول، واكتب البريد الإلكتروني وكلمة المرور المسجلين، ثم اضغط «تسجيل الدخول». لو البيانات غير صحيحة، راجع البريد وكلمة المرور وحاول مرة أخرى.',answerEn:'Open the sign-in page, enter your registered email and password, then choose Sign in. If it fails, check your email and password and try again.',next:['forgot','register','role']},
  {id:'forgot',ar:'نسيت كلمة المرور',en:'Forgot password',answerAr:'استعادة كلمة المرور بالبريد الإلكتروني تحتاج إعداد خدمة بريد آمنة. في النسخة الحالية، تواصل مع إدارة المنصة للمساعدة، ولا تشارك كلمة مرورك مع أي شخص.',answerEn:'Email password recovery requires a secure email service to be configured. For now, contact the platform administrator. Never share your password.',next:['login','register']},
  {id:'register',ar:'إنشاء حساب جديد',en:'Create an account',answerAr:'من صفحة البداية اختار «إنشاء حساب»، واكتب الاسم والبريد وكلمة مرور لا تقل عن 8 أحرف، ثم حدد نوع الحساب. العميل ينشئ طلبات، والفريلانسر يعرض مهاراته وخبرته.',answerEn:'Choose Create account, enter your name and email, use a password of at least 8 characters, then select an account type. Clients post projects; freelancers publish their skills and experience.',next:['role','login']},
  {id:'role',ar:'أختار عميل ولا فريلانسر؟',en:'Client or freelancer?',answerAr:'اختار «عميل» لو عايز تطلب خدمة وتتابع المشاريع. اختار «فريلانسر» لو عايز تعرض مهاراتك وسعرك وتظهر في قائمة المستقلين بعد إكمال ملفك.',answerEn:'Choose Client to hire and manage projects. Choose Freelancer to publish your skills and rate; your profile appears to clients after you complete it.',next:['register','login']}
 ],
 client:[
  {id:'find',ar:'إزاي ألاقي فريلانسر؟',en:'Find a freelancer',answerAr:'قائمة المستقلين بتبدأ فارغة. كل فريلانسر يسجل ويكمل ملفه بيظهر تلقائيًا هنا. استخدم البحث بالاسم أو المسمى أو المهارات، وافتح «عرض الملف» للتفاصيل.',answerEn:'The freelancer list starts empty. Each freelancer appears automatically after registering and completing their profile. Search by name, title, or skills and open View profile for details.',next:['request','counts','login']},
  {id:'request',ar:'إزاي أعمل طلب مشروع؟',en:'Create a project request',answerAr:'اختار «طلب جديد»، وحدد عنوان المشروع والمجال والميزانية والموعد النهائي والتفاصيل، ثم أرسل الطلب. هيتحفظ في حسابك ويظهر في «مشاريعي»، والأرقام هتتحدث حسب بياناتك الفعلية.',answerEn:'Choose New request, enter the project title, category, budget, deadline, and details, then submit. It is saved to your account and appears under My projects; dashboard numbers update from your actual data.',next:['counts','find','login']},
  {id:'counts',ar:'الأرقام والطلبات بتتحسب إزاي؟',en:'How are dashboard numbers counted?',answerAr:'إجمالي الطلبات هو عدد المشاريع المحفوظة في حسابك. الطلبات المفتوحة هي التي حالتها مفتوح، وقيد التنفيذ يعرض المشاريع التي حالتها قيد التنفيذ. الحساب الجديد يبدأ بصفر، والعدد يزيد بعد حفظ كل طلب جديد.',answerEn:'Total requests counts projects saved to your account. Open requests counts open projects; In progress counts projects marked in progress. A new account starts at zero and updates after each saved request.',next:['request','find','account']},
  {id:'account',ar:'الدخول وحسابي',en:'Sign-in and account',answerAr:'تأكد أنك داخل بحساب العميل الصحيح. الطلبات خاصة بالحساب الذي أنشأها، ولن تظهر مشاريع حساب آخر. استخدم تسجيل الخروج ثم سجّل الدخول بالبريد الصحيح لو احتجت تبدّل الحساب.',answerEn:'Make sure you are signed into the correct client account. Projects belong to the account that created them. Log out and sign in with the correct email to switch accounts.',next:['request','counts','account']}
 ],
 freelancer:[
  {id:'profile',ar:'إكمال ملفي',en:'Complete my profile',answerAr:'املأ الاسم الظاهر والمسمى المهني والمهارات والخبرة والسعر والنبذة، وحدد التوفر. اضغط «حفظ الملف وإظهاره للعملاء». لا يظهر ملفك للعملاء قبل حفظ البيانات المطلوبة بنجاح.',answerEn:'Complete your display name, professional title, skills, experience, rate, bio, and availability. Choose Save profile and show to clients. Your profile is not listed until the required information is saved successfully.',next:['visibility','edit','login']},
  {id:'visibility',ar:'إمتى ملفي يظهر للعميل؟',en:'When will clients see my profile?',answerAr:'بعد حفظ الملف بنجاح، يتم تحديث قائمة المستقلين ويظهر ملفك للعميل. لو لم يظهر، تأكد من نجاح الحفظ وحدّث لوحة العميل.',answerEn:'After your profile saves successfully, the freelancer list updates and your profile becomes visible to clients. If it does not appear, confirm the save succeeded and refresh the client dashboard.',next:['profile','edit']},
  {id:'edit',ar:'تعديل بياناتي',en:'Edit my details',answerAr:'افتح صفحة ملف الفريلانسر، عدّل الحقول المطلوبة، ثم احفظ مرة أخرى. يتم تحديث نفس الملف بدل إنشاء نسخة مكررة.',answerEn:'Open the freelancer profile page, edit the fields you want, and save again. Your existing profile is updated instead of creating a duplicate.',next:['profile','visibility']},
  {id:'opportunities',ar:'إزاي أجهز نفسي للفرص؟',en:'Improve my profile',answerAr:'اكتب مسمى واضح، وأضف المهارات الأساسية مفصولة بفواصل، وحدد خبرتك وسعرك وتوفرك، واكتب نبذة عملية وأضف رابط معرض أعمال صالح إن وجد.',answerEn:'Use a clear professional title, list key skills separated by commas, set your experience, rate and availability, write a practical bio, and add a valid portfolio link if available.',next:['profile','visibility']}
 ]
};
function getChatRole(){const user=getUser();if(!user)return 'guest';return user.role==='freelancer'?'freelancer':user.role==='client'?'client':'guest';}
function chatItem(id){return Object.values(chatContent).flat().find(item=>item.id===id);}
function addChatMessage(message,type){const messages=$('chatMessages');if(!messages)return;const node=document.createElement('div');node.className=`msg ${type}`;node.textContent=message;messages.appendChild(node);messages.scrollTop=messages.scrollHeight;}
function renderQuickActions(ids){const host=$('chatQuickActions');if(!host)return;const role=getChatRole();const options=ids?ids.map(chatItem).filter(Boolean):chatContent[role];host.innerHTML=options.map(item=>`<button type="button" class="chat-chip" data-chat-choice="${item.id}">${escapeHtml(currentLanguage==='ar'?item.ar:item.en)}</button>`).join('')+`<button type="button" class="chat-chip chat-home" data-chat-home="1">${t('القائمة الرئيسية','Main menu')}</button>`;
 host.querySelectorAll('[data-chat-choice]').forEach(button=>button.addEventListener('click',()=>{const item=chatItem(button.dataset.chatChoice);if(!item)return;addChatMessage(currentLanguage==='ar'?item.ar:item.en,'user');addChatMessage(currentLanguage==='ar'?item.answerAr:item.answerEn,'bot');renderQuickActions(item.next);}));
 host.querySelector('[data-chat-home]')?.addEventListener('click',()=>{addChatMessage(t('القائمة الرئيسية','Main menu'),'user');addChatMessage(t('اختار السؤال المناسب من الاختيارات التالية.','Choose a topic from the options below.'),'bot');renderQuickActions();});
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
    try { await api('/api/offers',{method:'POST',body:JSON.stringify({freelancerUserId:userId,title:$('freelancerRequestTitleInput').value.trim(),details:$('freelancerRequestDetails').value.trim(),budget:Number($('freelancerRequestBudget').value)||0})}); modal.remove(); notify(t('تم إرسال طلبك للفريلانسر، وسيظهر في قائمة الطلبات باسـمك.','Your request was sent and will appear in the freelancer’s requests list under your name.'),'success'); await renderLiveOffers(); setTimeout(()=>window.location.href='client-offers.html',700); const offersTab=document.querySelector('[data-view=\"offersView\"]'); if(offersTab) offersTab.click(); }
    catch(error){notify(error.message);} finally {button.disabled=false;}
  });
}

function conversationHost(){return $('conversationBox')&&$('conversationMessages')&&$('conversationForm')?{box:$('conversationBox'),messages:$('conversationMessages'),form:$('conversationForm'),input:$('conversationInput')}:null;}
async function openConversation(otherId, otherName, quiet=false) {
  const host=conversationHost(); if(!host)return; activeConversationUser={id:otherId,name:otherName}; host.box.classList.remove('hidden'); if(!quiet) host.messages.innerHTML='<p class="muted">جاري تحميل الرسائل...</p>';
  try { const {messages=[]}=await api(`/api/messages?with=${encodeURIComponent(otherId)}`); host.messages.innerHTML=messages.length?messages.map(m=>`<div class="conversation-message ${m.fromId===getUser()?.id?'mine':''}"><strong>${escapeHtml(m.fromName)}</strong><div>${escapeHtml(m.message)}</div><small>${new Date(m.createdAt).toLocaleString()}</small></div>`).join(''):'<p class="muted">لا توجد رسائل بعد. ابدأ المحادثة الآن.</p>'; host.messages.scrollTop=host.messages.scrollHeight; if(!quiet) host.input.focus(); }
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

async function renderLiveOffers(){
  const host=$('clientOffers')||$('freelancerOffers'); if(!host)return;
  try {
    const {offers=[]}=await api('/api/offers');
    if(!offers.length){host.innerHTML='<div class="empty-state compact"><p>لا توجد طلبات أو عروض حتى الآن.</p></div>';return;}
    const isClient=getUser()?.role==='client';
    const statusLabels={new:'طلب جديد — بانتظار عرض الفريلانسر',offered:'تم تقديم عرض — بانتظار قرار العميل',accepted:'مقبول',declined:'مرفوض',in_progress:'قيد التنفيذ',completed:'مكتمل'};
    host.innerHTML=offers.map(o=>{
      const otherId=isClient?o.freelancerUserId:o.clientId;
      const otherName=isClient?o.freelancerName:o.clientName;
      const quote = o.status !== 'new' && o.freelancerOfferAmount != null ? `<div class="offer-quote"><p><strong>عرض الفريلانسر:</strong> $${Number(o.freelancerOfferAmount).toLocaleString()}</p><p><strong>مدة التنفيذ:</strong> ${Number(o.freelancerDeliveryDays)} يوم</p><p>${escapeHtml(o.freelancerOfferMessage||'')}</p></div>` : '';
      const submitForm = !isClient && o.status === 'new' ? `<form class="freelancer-quote-form job-form" data-offer-id="${escapeHtml(o.id)}"><div class="field"><label>السعر المقترح</label><input name="amount" type="number" min="1" step="0.01" required></div><div class="field"><label>مدة التنفيذ بالأيام</label><input name="deliveryDays" type="number" min="1" max="365" step="1" required></div><div class="field"><label>رسالتك للعميل</label><textarea name="message" rows="3" maxlength="3000" required placeholder="اشرح ما ستقدمه للعميل"></textarea></div><button type="submit" class="primary-btn">إرسال العرض للعميل</button></form>` : '';
      const clientDecision = isClient && o.status === 'offered' ? `<button type="button" class="primary-btn offer-status" data-offer-id="${escapeHtml(o.id)}" data-status="accepted">قبول عرض الفريلانسر</button><button type="button" class="secondary-btn offer-status" data-offer-id="${escapeHtml(o.id)}" data-status="declined">رفض العرض</button>` : '';
      const progress = isClient && o.status === 'accepted' ? `<button type="button" class="primary-btn offer-status" data-offer-id="${escapeHtml(o.id)}" data-status="in_progress">بدء التنفيذ</button>` : (isClient && o.status === 'in_progress' ? `<button type="button" class="primary-btn offer-status" data-offer-id="${escapeHtml(o.id)}" data-status="completed">تحديد كمكتمل</button>` : '');
      return `<article class="live-item"><strong>${escapeHtml(o.title)}</strong><p>${escapeHtml(isClient?'الفريلانسر: '+o.freelancerName:'العميل: '+o.clientName)}</p><p>${escapeHtml(o.details)}</p>${o.budget?`<p><strong>ميزانية العميل:</strong> $${Number(o.budget).toLocaleString()}</p>`:''}<p><strong>الحالة:</strong> ${escapeHtml(statusLabels[o.status]||o.status)}</p>${quote}<div class="live-item-actions"><button type="button" class="secondary-btn start-conversation" data-other-user="${escapeHtml(otherId)}" data-other-name="${escapeHtml(otherName)}">فتح المحادثة</button>${clientDecision}${progress}</div>${submitForm}</article>`;
    }).join('');
  } catch(error){host.innerHTML=`<p>${escapeHtml(error.message)}</p>`;}
}
async function renderConversationContacts(){
  const host=$('clientChats')||$('freelancerChats'); if(!host)return;
  try { const {contacts=[]}=await api('/api/conversations');
    if(!contacts.length){host.innerHTML='<p class="muted">ابدأ مراسلة من ملف الفريلانسر أو من مشروع متاح. ستظهر المحادثات هنا.</p>';return;}
    host.innerHTML=contacts.map(contact=>`<div class="live-item"><strong>${escapeHtml(contact.name)}</strong><div class="live-item-actions"><button type="button" class="primary-btn start-conversation" data-other-user="${escapeHtml(contact.id)}" data-other-name="${escapeHtml(contact.name)}">فتح المحادثة</button></div></div>`).join('');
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
  const statusButton=event.target.closest('.offer-status'); if(statusButton){try{await api(`/api/offers/${encodeURIComponent(statusButton.dataset.offerId)}`,{method:'PATCH',body:JSON.stringify({status:statusButton.dataset.status})});notify('تم تحديث حالة العرض.','success');await renderLiveOffers();await renderConversationContacts();}catch(error){notify(error.message);}return;}
});
document.addEventListener('submit',async event=>{const liveConversationForm=event.target.closest('#conversationForm');if(!liveConversationForm)return;event.preventDefault();if(!activeConversationUser)return;const input=liveConversationForm.querySelector('#conversationInput');const message=input.value.trim();if(!message)return;const button=liveConversationForm.querySelector('[type=submit]');button.disabled=true;try{await api('/api/messages',{method:'POST',body:JSON.stringify({toId:activeConversationUser.id,message})});input.value='';await openConversation(activeConversationUser.id,activeConversationUser.name);}catch(error){notify(error.message);}finally{button.disabled=false;}});
if(getToken()){
  renderLiveOffers();
  renderConversationContacts();
  if($('publicProjectsList'))loadPublicProjects();
  if($('communityFeed')){loadCommunityFeed();loadCommunityGroups();}
  const messageParams=new URLSearchParams(location.search);
  const otherId=messageParams.get('with');
  if(otherId && conversationHost()) openConversation(otherId,messageParams.get('name')||t('مستخدم','User'));
}

// Refresh incoming offers and an open conversation while the app is running.
window.setInterval(()=>{ if(!document.hidden && getToken()){ renderLiveOffers(); renderConversationContacts(); if($('publicProjectsList')&&!$('publicProjectsList').contains(document.activeElement))loadPublicProjects(); if($('communityFeed')&&!document.activeElement?.closest('.community-comment-form')&&!document.activeElement?.closest('#communityPostForm'))loadCommunityFeed({quiet:true}); if($('communityGroupsList'))loadCommunityGroups({quiet:true}); if(activeConversationUser) openConversation(activeConversationUser.id,activeConversationUser.name,true); } }, 7000);
// Freelancer-owned portfolio is separate from client-created job requests.
const portfolioForm = $('portfolioProjectForm');
if (portfolioForm) portfolioForm.addEventListener('submit', async event => {
  event.preventDefault();
  const button = portfolioForm.querySelector('[type="submit"]'); button.disabled = true;
  try {
    await api('/api/freelancer/portfolio', { method: 'POST', body: JSON.stringify({ title: $('portfolioTitle').value.trim(), category: $('portfolioCategory').value.trim(), description: $('portfolioDescription').value.trim(), link: $('portfolioLink').value.trim() }) });
    portfolioForm.reset(); notify('تمت إضافة المشروع إلى معرض أعمالك.','success'); await renderFreelancerPortfolio();
  } catch (error) { notify(error.message); } finally { button.disabled = false; }
});

document.addEventListener('click', async event => {
  const deleteButton = event.target.closest('.delete-portfolio-project');
  if (deleteButton) {
    if (!confirm('هل تريد حذف هذا المشروع من معرض أعمالك؟')) return;
    try { await api(`/api/freelancer/portfolio/${encodeURIComponent(deleteButton.dataset.projectId)}`, { method: 'DELETE' }); notify('تم حذف المشروع.','success'); await renderFreelancerPortfolio(); }
    catch (error) { notify(error.message); }
  }
});

document.addEventListener('submit', async event => {
  const quoteForm = event.target.closest('.freelancer-quote-form');
  if (!quoteForm) return;
  event.preventDefault(); const button = quoteForm.querySelector('[type="submit"]'); button.disabled = true;
  try {
    await api(`/api/offers/${encodeURIComponent(quoteForm.dataset.offerId)}/submit-offer`, { method: 'POST', body: JSON.stringify({ amount: Number(quoteForm.elements.amount.value), deliveryDays: Number(quoteForm.elements.deliveryDays.value), message: quoteForm.elements.message.value.trim() }) });
    notify('تم إرسال عرضك للعميل بنجاح.','success'); await renderLiveOffers();
  } catch (error) { notify(error.message); } finally { button.disabled = false; }
});

// Role-aware ordering: clients see profile, request tracking, chat, then the freelancer portfolio.
document.addEventListener('DOMContentLoaded', () => {
  const user = getUser(); const profileId = new URLSearchParams(location.search).get('id');
  if (user?.role === 'client' && profileId) {
    const nav = document.querySelector('.side-nav');
    const navMap = { profileView: ['🧑‍💼','ملف الفريلانسر'], offersView: ['📨','تقديم طلب ومتابعته'], chatsView: ['💬','المحادثة'], projectsView: ['🗂️','مشاريع الفريلانسر'] };
    ['profileView','offersView','chatsView','projectsView'].forEach(id => {
      const link = nav?.querySelector(`[data-view="${id}"]`); const section = $(id);
      if (link) { link.querySelector('span').textContent = navMap[id][0]; link.querySelectorAll('span')[1].textContent = navMap[id][1]; nav.appendChild(link); }
      if (section) section.parentElement.appendChild(section);
    });
    const profileLink = nav?.querySelector('[data-view="profileView"]'); profileLink?.classList.add('active');
    nav?.querySelectorAll('.nav-item').forEach(link => link.classList.toggle('active', link.dataset.view === 'profileView'));
    document.querySelectorAll('.view-section').forEach(section => section.classList.toggle('active', section.id === 'profileView'));
    const title = $('pageTitle'); if (title) title.textContent = 'ملف الفريلانسر';
    const form = $('portfolioProjectForm'); if (form) form.classList.add('hidden');
    const offersHeading = $('offersViewHeading'); if (offersHeading) offersHeading.textContent = 'تقديم الطلب ومتابعة عرض الفريلانسر';
    const projectsHeading = $('projectsViewHeading'); if (projectsHeading) projectsHeading.textContent = 'مشاريع الفريلانسر ومعرض أعماله';
  }
  renderFreelancerPortfolio();
});
