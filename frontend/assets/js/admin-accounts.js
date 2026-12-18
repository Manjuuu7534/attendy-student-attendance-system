(() => {
  const app = document.querySelector('#app');
  let csrfToken = '';
  async function request(path, options = {}) {
    if (!csrfToken) csrfToken = (await fetch('/api/session', { credentials: 'same-origin' }).then(r => r.json())).csrfToken;
    const response = await fetch(`/api${path}`, { credentials: 'same-origin', ...options, headers: { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.method && options.method !== 'GET' ? { 'X-CSRF-Token': csrfToken } : {}) } });
    const data = await response.json().catch(() => ({})); if (!response.ok) throw Error(data.error || 'Request failed.'); return data;
  }
  async function install() {
    const directory = app.querySelector('.directory-panel');
    if (!directory) return;
    let data; try { data = await request('/students'); } catch { return; }
    const studentForm = app.querySelector('#studentForm');
    if (studentForm && !studentForm.querySelector('[name="department"]')) {
      const classInput = studentForm.querySelector('[name="class_name"]');
      classInput?.parentElement.insertAdjacentHTML('afterend', '<label>Department<input name="department" maxlength="100" placeholder="e.g. Computer Science"></label><label>Study year<input name="study_year" type="number" min="1" max="8" placeholder="1–8"></label>');
      const rollInput = studentForm.querySelector('[name="roll_number"]');
      const syncProfile = () => { const record = data.students.find(s => s.roll_number === rollInput.value.trim()); studentForm.elements.department.value = record?.department || ''; studentForm.elements.study_year.value = record?.study_year || ''; };
      syncProfile(); rollInput.addEventListener('change', syncProfile);
    }
    if (app.querySelector('#studentAccountsPanel')) return;
    const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
    const block = document.createElement('section'); block.className = 'panel student-accounts-panel'; block.id = 'studentAccountsPanel';
    block.innerHTML = `<div class="panel-heading"><div><span class="eyebrow muted">STUDENT ACCESS</span><h2>Login accounts</h2><p>Create a student login or manage an existing account.</p></div></div><div class="table-wrap"><table><thead><tr><th>STUDENT</th><th>ROLL NUMBER</th><th>ACCOUNT</th><th>ACTIONS</th></tr></thead><tbody>${data.students.map(s => `<tr><td>${esc(s.full_name)}</td><td>${esc(s.roll_number)}</td><td><span class="status-pill ${s.has_account ? (s.account_active ? 'status-present' : 'status-absent') : 'status-unmarked'}"><i></i>${s.has_account ? (s.account_active ? 'Active' : 'Inactive') : 'Not created'}</span></td><td class="actions-cell"><button class="action-link" type="button" data-account="${s.id}" data-mode="${s.has_account ? 'reset' : 'create'}">${s.has_account ? 'Reset password' : 'Create login'}</button>${s.has_account ? `<button class="action-link" type="button" data-toggle="${s.id}" data-active="${s.account_active}">${s.account_active ? 'Deactivate' : 'Activate'}</button>` : ''}</td></tr>`).join('')}</tbody></table></div><p class="account-help">Set a temporary password of at least 12 characters and share it with the student securely.</p>`;
    directory.after(block);
    block.querySelectorAll('[data-account]').forEach(button => button.addEventListener('click', async () => {
      const dialog = document.createElement('dialog'); dialog.className = 'account-dialog';
      dialog.innerHTML = `<form class="account-dialog-form"><button type="button" class="account-dialog-close" aria-label="Close">×</button><span class="eyebrow muted">STUDENT ACCESS</span><h2>${button.dataset.mode === 'create' ? 'Create login' : 'Reset password'}</h2><p>Enter a temporary password with at least 12 characters, then confirm it.</p><label>Temporary password<input name="password" type="password" minlength="12" maxlength="72" autocomplete="new-password" required></label><label>Confirm password<input name="confirm" type="password" minlength="12" maxlength="72" autocomplete="new-password" required></label><div class="account-dialog-error" role="alert"></div><div class="account-dialog-actions"><button type="button" class="button button-secondary" data-cancel>Cancel</button><button class="button button-primary">${button.dataset.mode === 'create' ? 'Create account' : 'Reset password'}</button></div></form>`;
      document.body.append(dialog); dialog.showModal();
      const close = () => dialog.close(); dialog.querySelector('[data-cancel]').addEventListener('click', close); dialog.querySelector('.account-dialog-close').addEventListener('click', close); dialog.addEventListener('close', () => dialog.remove(), { once: true });
      dialog.querySelector('form').addEventListener('submit', async event => { event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget)); const errorBox = dialog.querySelector('.account-dialog-error');
        if (values.password !== values.confirm) { errorBox.textContent = 'The passwords do not match.'; return; }
        try { await request(`/students/${button.dataset.account}/account${button.dataset.mode === 'reset' ? '/reset-password' : ''}`, { method: 'POST', body: JSON.stringify({ password: values.password }) }); close(); await refresh(); }
        catch (error) { errorBox.textContent = error.message; }
      });
    }));
    block.querySelectorAll('[data-toggle]').forEach(button => button.addEventListener('click', async () => {
      try { await request(`/students/${button.dataset.toggle}/account/status`, { method: 'PATCH', body: JSON.stringify({ is_active: button.dataset.active !== 'true' }) }); await refresh(); } catch (error) { window.alert(error.message); }
    }));
  }
  async function refresh() { document.querySelector('#studentAccountsPanel')?.remove(); await install(); }
  function addStudentPortalLink() {
    const form = app.querySelector('#loginForm');
    if (!form || app.querySelector('#adminStudentPortalLink')) return;
    const link = document.createElement('a');
    link.id = 'adminStudentPortalLink';
    link.className = 'text-link';
    link.href = '/student-login';
    link.textContent = 'Student sign in →';
    form.after(link);
  }
  new MutationObserver(() => { addStudentPortalLink(); if (app.querySelector('.directory-panel') && !app.querySelector('#studentAccountsPanel')) install(); }).observe(app, { childList: true, subtree: true });
})();
