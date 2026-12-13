/* Additive interactions only. Existing application logic remains in script.js unchanged. */
document.addEventListener('click', (event) => {
  const shortcut = event.target.closest('[data-ff-open-view]');
  if (!shortcut) return;
  const viewId = shortcut.dataset.ffOpenView;
  const existingNav = document.querySelector(`.side-nav .nav-item[data-view="${viewId}"]`);
  if (existingNav) existingNav.click();
});
