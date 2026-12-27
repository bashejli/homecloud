document.getElementById('changePassword').onclick = async () => {
  const result = document.getElementById('passwordResult');
  const current = document.getElementById('current');
  const password = document.getElementById('newPassword');
  const res = await fetch('/api/password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ current: current.value, password: password.value }),
  });
  const data = await res.json();
  result.textContent = res.ok ? 'Password changed.' : data.error;
  if (res.ok) current.value = password.value = '';
};