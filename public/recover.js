document.getElementById('recover').onclick = async () => {
  const input = document.getElementById('password');
  const res = await fetch('/api/recover', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: input.value }),
  });
  const data = await res.json();
  document.getElementById('message').textContent = res.ok
    ? `Password changed. Your username is "${data.username}".`
    : data.error;
  if (res.ok) input.value = '';
};