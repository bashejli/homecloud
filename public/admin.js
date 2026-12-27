async function showAdminLink() {
  const { user } = await (await fetch('/api/status')).json();
  document.getElementById('usersLink').hidden = user?.role !== 'admin';
}

new MutationObserver(showAdminLink)
  .observe(document.getElementById('manager'), { attributes: true });