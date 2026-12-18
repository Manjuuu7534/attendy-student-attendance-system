(() => {
  const app = document.querySelector('#app');
  const toastRegion = document.querySelector('#toastRegion');
  const mobileViewport = window.matchMedia('(max-width: 760px)');
  const state = { admin: null, csrfToken: '', page: 'dashboard', date: localDate(), month: localDate().slice(0, 7), search: '', editing: null, reportType: 'daily' };

  function localDate() {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }).format(new Date());
    return parts;
  }

  function syncSidebarAccessibility() {
    const sidebar = document.querySelector('#sidebar');
    if (!sidebar) return;
    const closed = mobileViewport.matches && !sidebar.classList.contains('sidebar-open');
    sidebar.inert = closed;
    sidebar.setAttribute('aria-hidden', String(closed));
  }
  mobileViewport.addEventListener('change', syncSidebarAccessibility);

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  }

  async function api(path, options = {}) {
    const headers = { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.method && options.method !== 'GET' ? { 'X-CSRF-Token': state.csrfToken } : {}), ...options.headers };
    const response = await fetch(`/api${path}`, { credentials: 'same-origin', ...options, headers });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401 && state.admin) {
      state.admin = null;
      renderLogin();
    }
    if (!response.ok) throw new Error(data.error || 'Request failed. Please try again.');
    return data;
  }

  function toast(message, type = 'success') {
    toastRegion.innerHTML = `<div class="alert alert-${type}" role="status"><span>${escapeHtml(message)}</span><button class="alert-close" type="button" aria-label="Dismiss notification">×</button></div>`;
    toastRegion.querySelector('.alert-close').addEventListener('click', () => { toastRegion.innerHTML = ''; });
    window.setTimeout(() => { toastRegion.innerHTML = ''; }, 5000);
  }

  function icon(name) {
    const paths = {
      dashboard: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="4" rx="1.5"/><rect x="13.5" y="10.5" width="7" height="10" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/>',
      students: '<circle cx="9" cy="8" r="3.5"/><path d="M3.5 20v-1.5a5.5 5.5 0 0 1 11 0V20M16 5a3.5 3.5 0 0 1 0 6.7M17 14a5 5 0 0 1 3.5 4.8V20"/>',
      attendance: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M8 3.5v3M16 3.5v3M3.5 9.5h17M8 14l2.2 2.2 5-5"/>',
      reports: '<path d="M5 3.5h9l5 5V20a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1Z"/><path d="M14 3.5v5h5M8 13h8M8 16.5h8"/>',
      logout: '<path d="M10 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H10M14 8l4 4-4 4M18 12H9"/>',
      calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M8 3.5v3M16 3.5v3M3.5 9.5h17"/>',
    };
    return `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[name] || ''}</svg>`;
  }

  function shell(content) {
    document.body.classList.remove('login-body');
    document.title = `${state.page[0].toUpperCase()}${state.page.slice(1)} | Attendly`;
    const admin = escapeHtml(state.admin?.username || 'Admin');
    const initial = escapeHtml([...admin][0]?.toUpperCase() || 'A');
    const links = [['dashboard', 'Overview'], ['students', 'Students'], ['attendance', 'Attendance'], ['reports', 'Reports']];
    app.innerHTML = `
      <button class="sidebar-scrim" id="sidebarScrim" type="button" aria-label="Close navigation"></button>
      <div class="app-shell">
        <aside class="sidebar" id="sidebar" aria-label="Main navigation">
          <a class="brand" href="#dashboard" aria-label="Attendly overview"><span class="brand-mark" aria-hidden="true">A</span><span>attendly<span class="brand-dot">.</span></span></a>
          <div class="workspace-label">COLLEGE WORKSPACE</div>
          <nav class="nav" aria-label="Workspace">${links.map(([page, label]) => `<a class="nav-link ${state.page === page ? 'active' : ''}" href="#${page}" ${state.page === page ? 'aria-current="page"' : ''}>${icon(page)}${label}</a>`).join('')}</nav>
          <div class="sidebar-bottom">
            <div class="help-card"><span class="help-orb" aria-hidden="true">✦</span><strong>Need a hand?</strong><p>Find setup notes and guidance for your workspace.</p><a href="/README.md">Open the guide <span aria-hidden="true">↗</span></a></div>
            <div class="user-card"><span class="avatar" aria-hidden="true">${initial}</span><span class="user-meta"><strong>${admin}</strong><small>Administrator</small></span><button class="icon-button logout" id="logoutButton" type="button" aria-label="Sign out" title="Sign out">${icon('logout')}</button></div>
          </div>
        </aside>
        <main class="main-content" id="mainContent">
          <header class="topbar"><button class="menu-toggle" id="menuToggle" type="button" aria-label="Open navigation" aria-controls="sidebar" aria-expanded="false"><span></span><span></span><span></span></button><div class="breadcrumb"><span>Workspace</span><span class="breadcrumb-divider" aria-hidden="true">/</span><strong>${escapeHtml(state.page[0].toUpperCase() + state.page.slice(1))}</strong></div><div class="topbar-right"><span class="workspace-status"><i aria-hidden="true"></i>Attendance workspace</span><span class="top-avatar" aria-hidden="true">${initial}</span></div></header>
          <div class="page-wrap">${content}</div>
          <footer class="footer">Attendly <span aria-hidden="true">·</span> Student attendance, made clear.</footer>
        </main>
      </div>`;
    bindShell();
  }

  function bindShell() {
    const sidebar = document.querySelector('#sidebar');
    const menuToggle = document.querySelector('#menuToggle');
    const scrim = document.querySelector('#sidebarScrim');
    const setOpen = open => {
      sidebar.classList.toggle('sidebar-open', open);
      document.body.classList.toggle('navigation-open', open);
      menuToggle.setAttribute('aria-expanded', String(open));
      menuToggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
      syncSidebarAccessibility();
      if (open) sidebar.querySelector('.nav-link')?.focus();
    };
    syncSidebarAccessibility();
    menuToggle.addEventListener('click', () => setOpen(!sidebar.classList.contains('sidebar-open')));
    scrim.addEventListener('click', () => setOpen(false));
    sidebar.querySelectorAll('.nav-link').forEach(link => link.addEventListener('click', () => setOpen(false)));
    document.onkeydown = event => {
      if (event.key === 'Escape' && sidebar.classList.contains('sidebar-open')) { setOpen(false); menuToggle.focus(); }
    };
    document.querySelector('#logoutButton').addEventListener('click', logout);
  }

  async function loadPage() {
    if (!state.admin) return renderLogin();
    state.page = location.hash.replace(/^#\/?/, '') || 'dashboard';
    if (!['dashboard', 'students', 'attendance', 'reports'].includes(state.page)) state.page = 'dashboard';
    try {
      if (state.page === 'dashboard') await renderDashboard();
      if (state.page === 'students') await renderStudents();
      if (state.page === 'attendance') await renderAttendance();
      if (state.page === 'reports') await renderReports();
    } catch (error) { toast(error.message, 'error'); }
  }

  async function renderLogin(errorMessage = '') {
    document.body.classList.add('login-body');
    document.onkeydown = null;
    document.title = 'Sign in | Attendly';
    app.innerHTML = `
      <main class="login-layout" id="mainContent">
        <section class="login-art" aria-labelledby="loginIntroTitle"><a class="brand brand-light" href="#" aria-label="Attendly home"><span class="brand-mark" aria-hidden="true">A</span><span>attendly<span class="brand-dot">.</span></span></a><div class="art-copy"><span class="eyebrow">A CLEARER VIEW OF EVERY DAY</span><h1 id="loginIntroTitle">Every student.<br>Every day.<br><span>On track.</span></h1><p>One calm place to manage attendance and keep your college community moving forward.</p><div class="art-stats" aria-label="Workspace features"><div><strong>01</strong><span>Simple daily<br>check-ins</span></div><i aria-hidden="true"></i><div><strong>02</strong><span>Reports that<br>make sense</span></div></div></div><div class="art-footer">Thoughtfully designed for the people who make learning happen.</div><div class="art-shape shape-one" aria-hidden="true"></div><div class="art-shape shape-two" aria-hidden="true"></div></section>
        <section class="login-panel" aria-labelledby="loginTitle"><div class="login-card"><div class="mobile-brand brand" aria-hidden="true"><span class="brand-mark">A</span><span>attendly<span class="brand-dot">.</span></span></div><span class="eyebrow muted">ADMIN PORTAL</span><h2 id="loginTitle">Welcome back</h2><p class="login-subtitle">Sign in to manage your attendance workspace.</p>${errorMessage ? `<div class="alert alert-error" role="alert">${escapeHtml(errorMessage)}</div>` : ''}<form class="login-form" id="loginForm"><label for="username">Username</label><div class="input-wrap"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/></svg><input id="username" name="username" autocomplete="username" required maxlength="80" placeholder="Enter your username"></div><div class="password-label"><label for="password">Password</label></div><div class="input-wrap"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v2"/></svg><input id="password" name="password" type="password" autocomplete="current-password" required placeholder="Enter your password"><button class="show-password" type="button" aria-label="Show password" aria-pressed="false">Show</button></div><button class="button button-primary button-full" type="submit">Sign in <span aria-hidden="true">→</span></button></form><div class="login-note"><span class="secure-icon" aria-hidden="true">✓</span> Your workspace is private and secure.</div></div><div class="login-bottom">Attendly <span aria-hidden="true">·</span> Made for better school days</div></section>
      </main>`;
    document.querySelector('#loginForm').addEventListener('submit', async event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      try {
        const result = await api('/login', { method: 'POST', body: JSON.stringify({ username: form.get('username'), password: form.get('password') }) });
        state.admin = result.admin;
        state.csrfToken = result.csrfToken;
        history.replaceState(null, '', '#dashboard');
        await loadPage();
      } catch (error) { renderLogin(error.message); }
    });
    document.querySelector('.show-password').addEventListener('click', event => {
      const input = document.querySelector('#password');
      input.type = input.type === 'password' ? 'text' : 'password';
      const visible = input.type === 'text';
      event.currentTarget.textContent = visible ? 'Hide' : 'Show';
      event.currentTarget.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
      event.currentTarget.setAttribute('aria-pressed', String(visible));
    });
  }

  async function logout() {
    try {
      await api('/logout', { method: 'POST', body: '{}' });
      state.admin = null;
      state.csrfToken = '';
      await refreshSession();
      renderLogin();
    } catch (error) { toast(error.message, 'error'); }
  }

  async function renderDashboard() {
    const data = await api(`/dashboard?date=${encodeURIComponent(state.date)}`);
    const { stats } = data;
    const checked = stats.total ? Math.round(stats.marked / stats.total * 100) : 0;
    const percent = stats.total ? Math.round(stats.present / stats.total * 100) : 0;
    const dateLabel = new Intl.DateTimeFormat(undefined, { dateStyle: 'full' }).format(new Date(`${state.date}T12:00:00`));
    shell(`<section class="welcome-row"><div><span class="eyebrow muted">YOUR SCHOOL AT A GLANCE</span><h1>Welcome back, ${escapeHtml(state.admin.username)} <span class="wave" aria-hidden="true">✦</span></h1><p>Here's what's happening with your students today.</p></div><div class="date-chip"><span class="calendar-icon">${icon('calendar')}</span><span><small>TODAY</small><strong>${escapeHtml(dateLabel)}</strong></span></div></section>
      <section class="stats-grid"><article class="stat-card"><div class="stat-top"><span class="stat-label">Total students</span><span class="stat-icon blue">${icon('students')}</span></div><div class="stat-value">${Number(stats.total).toLocaleString()}</div><div class="stat-foot">Enrolled students</div><div class="stat-watermark">${icon('students')}</div></article><article class="stat-card"><div class="stat-top"><span class="stat-label">Present today</span><span class="stat-icon green">✓</span></div><div class="stat-value">${Number(stats.present).toLocaleString()}</div><div class="stat-foot">Checked in today</div><div class="stat-watermark green-watermark">✓</div></article><article class="stat-card"><div class="stat-top"><span class="stat-label">Absent today</span><span class="stat-icon orange">×</span></div><div class="stat-value">${Number(stats.absent).toLocaleString()}</div><div class="stat-foot">Marked absent</div><div class="stat-watermark orange-watermark">×</div></article><article class="stat-card"><div class="stat-top"><span class="stat-label">Attendance rate</span><span class="stat-icon violet">↗</span></div><div class="stat-value">${percent}<small>%</small></div><div class="stat-foot">Of enrolled students</div><div class="stat-watermark violet-watermark">%</div></article></section>
      <section class="content-grid"><article class="panel attendance-panel"><div class="panel-heading"><div><span class="eyebrow muted">DAILY OVERVIEW</span><h2>Today's attendance</h2><p>${stats.marked} of ${stats.total} students marked</p></div><a class="button button-secondary button-small" href="#attendance">Take attendance <span>→</span></a></div><div class="progress-row"><div class="progress-track"><span style="width:${checked}%"></span></div><strong>${checked}%</strong></div><div class="overview-legend"><span><i class="legend-dot present-dot"></i>Present <b>${stats.present}</b></span><span><i class="legend-dot absent-dot"></i>Absent <b>${stats.absent}</b></span><span><i class="legend-dot pending-dot"></i>Not marked <b>${Math.max(0, stats.total - stats.marked)}</b></span></div><div class="overview-note"><span aria-hidden="true">✦</span><div><strong>${stats.total && stats.marked === stats.total ? 'Everyone is accounted for.' : 'A little progress goes a long way.'}</strong><small>${stats.total ? `${Math.max(0, stats.total - stats.marked)} students still need an attendance status today.` : 'Add students to get started with attendance.'}</small></div></div></article><article class="panel quick-panel"><span class="eyebrow muted">QUICK ACTIONS</span><h2>Make it happen</h2><a class="quick-link" href="#attendance"><span class="quick-icon green">✓</span><span><strong>Mark attendance</strong><small>Record today's student status</small></span><b>→</b></a><a class="quick-link" href="#students"><span class="quick-icon blue">＋</span><span><strong>Add a student</strong><small>Grow your student directory</small></span><b>→</b></a><a class="quick-link" href="#reports"><span class="quick-icon violet">▤</span><span><strong>View reports</strong><small>Explore daily and monthly data</small></span><b>→</b></a></article></section>
      <section class="panel recent-panel"><div class="panel-heading"><div><span class="eyebrow muted">LATEST CHECK-INS</span><h2>Recent attendance</h2></div><a class="text-link" href="#reports">View report <span>→</span></a></div>${data.recent.length ? `<div class="table-wrap"><table><thead><tr><th>STUDENT</th><th>ROLL NUMBER</th><th>CLASS</th><th>STATUS</th><th>TIME</th></tr></thead><tbody>${data.recent.map(row => `<tr><td><div class="student-cell"><span class="table-avatar">${escapeHtml([...row.full_name][0].toUpperCase())}</span><strong>${escapeHtml(row.full_name)}</strong></div></td><td class="secondary-cell">${escapeHtml(row.roll_number)}</td><td class="secondary-cell">${escapeHtml(row.class_name)}</td><td><span class="status-pill ${row.status === 'Present' ? 'status-present' : 'status-absent'}"><i></i>${escapeHtml(row.status)}</span></td><td class="secondary-cell">${escapeHtml(new Date(row.marked_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))}</td></tr>`).join('')}</tbody></table></div>` : `<div class="empty-state"><span>◷</span><strong>No attendance marked yet</strong><p>Today's check-ins will show up here after you record them.</p><a class="button button-secondary button-small" href="#attendance">Start taking attendance</a></div>`}</section>`);
  }

  async function renderStudents() {
    const data = await api(`/students?q=${encodeURIComponent(state.search)}`);
    const editing = state.editing && data.students.find(student => String(student.id) === String(state.editing));
    const student = editing || { id: '', full_name: '', roll_number: '', class_name: '', email: '' };
    shell(`<section class="page-heading"><div><span class="eyebrow muted">YOUR COLLEGE DIRECTORY</span><h1>Students</h1><p>Keep student records organized and up to date.</p></div><a class="button button-primary" href="#student-form">＋ Add student</a></section>
      <section class="panel student-form-panel" id="student-form"><div class="panel-heading"><div><span class="eyebrow muted">${editing ? 'UPDATE RECORD' : 'NEW RECORD'}</span><h2>${editing ? 'Edit student' : 'Add a student'}</h2></div>${editing ? '<button class="text-link" type="button" id="cancelEdit">Cancel editing</button>' : ''}</div><form class="student-form" id="studentForm"><label>Full name<input name="full_name" required maxlength="120" value="${escapeHtml(student.full_name)}" placeholder="e.g. Alex Morgan"></label><label>Roll number<input name="roll_number" required maxlength="40" value="${escapeHtml(student.roll_number)}" placeholder="e.g. STU-1006"></label><label>Class<input name="class_name" required maxlength="80" value="${escapeHtml(student.class_name)}" placeholder="e.g. Class 10A"></label><label>Email <span class="optional">(optional)</span><input name="email" type="email" maxlength="254" value="${escapeHtml(student.email || '')}" placeholder="student@example.com"></label><button class="button button-primary" type="submit">${editing ? 'Save changes' : 'Add student'} <span>→</span></button></form></section>
      <section class="panel directory-panel"><div class="panel-heading directory-heading"><div><span class="eyebrow muted">STUDENT DIRECTORY</span><h2>All students <span class="count-badge">${data.students.length}</span></h2></div><form method="get" class="search-form" id="studentSearch"><span aria-hidden="true">⌕</span><input name="q" type="search" value="${escapeHtml(state.search)}" placeholder="Search name or roll no."><button type="submit">Search</button>${state.search ? '<button class="clear-search" type="button" id="clearSearch">Clear</button>' : ''}</form></div>${data.students.length ? `<div class="table-wrap"><table><thead><tr><th>STUDENT</th><th>ROLL NUMBER</th><th>CLASS</th><th>EMAIL</th><th class="align-right">ACTIONS</th></tr></thead><tbody>${data.students.map(row => `<tr><td><div class="student-cell"><span class="table-avatar">${escapeHtml([...row.full_name][0].toUpperCase())}</span><strong>${escapeHtml(row.full_name)}</strong></div></td><td class="secondary-cell">${escapeHtml(row.roll_number)}</td><td><span class="class-chip">${escapeHtml(row.class_name)}</span></td><td class="secondary-cell">${escapeHtml(row.email || '—')}</td><td class="actions-cell"><button class="action-link" type="button" data-edit="${row.id}" aria-label="Edit ${escapeHtml(row.full_name)}">Edit</button><button class="action-link danger-link" type="button" data-delete="${row.id}" data-name="${escapeHtml(row.full_name)}">Delete</button></td></tr>`).join('')}</tbody></table></div>` : `<div class="empty-state"><span>♙</span><strong>${state.search ? 'No matching students' : 'Your directory is ready'}</strong><p>${state.search ? 'Try a different name or roll number.' : 'Add your first student using the form above.'}</p></div>`}<div class="table-footer">Showing ${data.students.length} student${data.students.length === 1 ? '' : 's'}${state.search ? ` matching “${escapeHtml(state.search)}”` : ''}</div></section>`);
    document.querySelector('#studentForm').addEventListener('submit', async event => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(event.currentTarget));
      try {
        await api(editing ? `/students/${editing.id}` : '/students', { method: editing ? 'PUT' : 'POST', body: JSON.stringify(values) });
        state.editing = null;
        toast(editing ? 'Student updated.' : 'Student added.');
        await renderStudents();
      } catch (error) { toast(error.message, 'error'); }
    });
    document.querySelector('#studentSearch').addEventListener('submit', event => { event.preventDefault(); state.search = new FormData(event.currentTarget).get('q').trim(); state.editing = null; renderStudents().catch(error => toast(error.message, 'error')); });
    document.querySelector('#clearSearch')?.addEventListener('click', () => { state.search = ''; renderStudents().catch(error => toast(error.message, 'error')); });
    document.querySelector('#cancelEdit')?.addEventListener('click', () => { state.editing = null; renderStudents().catch(error => toast(error.message, 'error')); });
    document.querySelectorAll('[data-edit]').forEach(button => button.addEventListener('click', async () => { state.editing = button.dataset.edit; try { await renderStudents(); document.querySelector('#student-form')?.scrollIntoView({ behavior: 'smooth' }); } catch (error) { toast(error.message, 'error'); } }));
    document.querySelectorAll('[data-delete]').forEach(button => button.addEventListener('click', async () => {
      if (!window.confirm(`Delete ${button.dataset.name}? Their attendance history will also be removed.`)) return;
      try { await api(`/students/${button.dataset.delete}`, { method: 'DELETE' }); toast('Student deleted.'); await renderStudents(); }
      catch (error) { toast(error.message, 'error'); }
    }));
  }

  async function renderAttendance() {
    const data = await api(`/attendance?date=${encodeURIComponent(state.date)}`);
    const present = data.students.filter(student => student.status === 'Present').length;
    const absent = data.students.filter(student => student.status === 'Absent').length;
    const marked = present + absent;
    const labelDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'full' }).format(new Date(`${state.date}T12:00:00`));
    shell(`<section class="page-heading"><div><span class="eyebrow muted">DAILY CHECK-IN</span><h1>Attendance</h1><p>Record who made it to class.</p></div></section><section class="panel attendance-workspace"><div class="attendance-toolbar"><div><span class="eyebrow muted">ATTENDANCE FOR</span><strong>${escapeHtml(labelDate)}</strong></div><form class="date-form" id="attendanceDateForm"><label for="attendanceDate">Choose date</label><input id="attendanceDate" type="date" name="date" value="${escapeHtml(state.date)}"><button class="button button-secondary button-small">Go</button></form></div><div class="attendance-summary"><span><i class="legend-dot present-dot"></i> Present <strong class="present-count">${present}</strong></span><span><i class="legend-dot absent-dot"></i> Absent <strong class="absent-count">${absent}</strong></span><span class="marked-count">${marked} of ${data.students.length} marked</span></div>${data.students.length ? `<form id="attendanceForm"><div class="table-wrap"><table><thead><tr><th>STUDENT</th><th>ROLL NUMBER</th><th>CLASS</th><th class="attendance-status-heading">MARK STATUS</th></tr></thead><tbody>${data.students.map(row => `<tr class="attendance-row"><td><div class="student-cell"><span class="table-avatar">${escapeHtml([...row.full_name][0].toUpperCase())}</span><strong>${escapeHtml(row.full_name)}</strong></div></td><td class="secondary-cell">${escapeHtml(row.roll_number)}</td><td class="secondary-cell">${escapeHtml(row.class_name)}</td><td><div class="status-toggle" role="group" aria-label="Attendance for ${escapeHtml(row.full_name)}"><label class="toggle-option present-option ${row.status === 'Present' ? 'selected' : ''}"><input type="radio" name="status-${row.id}" value="Present" data-student-id="${row.id}" ${row.status === 'Present' ? 'checked' : ''}><span aria-hidden="true">✓</span> Present</label><label class="toggle-option absent-option ${row.status === 'Absent' ? 'selected' : ''}"><input type="radio" name="status-${row.id}" value="Absent" data-student-id="${row.id}" ${row.status === 'Absent' ? 'checked' : ''}><span aria-hidden="true">×</span> Absent</label></div></td></tr>`).join('')}</tbody></table></div><div class="attendance-submit"><span>Changes are saved when you submit.</span><button class="button button-primary" type="submit">Save attendance <span>→</span></button></div></form>` : '<div class="empty-state"><span>♙</span><strong>No students to check in</strong><p>Add students before taking attendance.</p><a class="button button-primary button-small" href="#students">Add a student</a></div>'}</section>`);
    document.querySelector('#attendanceDateForm').addEventListener('submit', event => { event.preventDefault(); state.date = new FormData(event.currentTarget).get('date'); renderAttendance().catch(error => toast(error.message, 'error')); });
    document.querySelectorAll('.status-toggle input').forEach(input => input.addEventListener('change', () => {
      const group = input.closest('.status-toggle');
      group.querySelectorAll('.toggle-option').forEach(option => option.classList.toggle('selected', option.querySelector('input').checked));
      const values = [...document.querySelectorAll('.status-toggle input:checked')].map(control => control.value);
      document.querySelector('.present-count').textContent = values.filter(value => value === 'Present').length;
      document.querySelector('.absent-count').textContent = values.filter(value => value === 'Absent').length;
      document.querySelector('.marked-count').textContent = `${values.length} of ${data.students.length} marked`;
    }));
    document.querySelector('#attendanceForm')?.addEventListener('submit', async event => {
      event.preventDefault();
      const records = [...document.querySelectorAll('.status-toggle input:checked')].map(input => ({ student_id: Number(input.dataset.studentId), status: input.value }));
      try { await api('/attendance', { method: 'POST', body: JSON.stringify({ date: state.date, records }) }); toast(`Attendance saved for ${labelDate}.`); await renderAttendance(); }
      catch (error) { toast(error.message, 'error'); }
    });
  }

  async function renderReports() {
    const url = state.reportType === 'monthly' ? `/reports?type=monthly&month=${encodeURIComponent(state.month)}` : `/reports?type=daily&date=${encodeURIComponent(state.date)}`;
    const data = await api(url);
    const summary = data.summary;
    const heading = data.type === 'daily' ? new Intl.DateTimeFormat(undefined, { dateStyle: 'full' }).format(new Date(`${data.date}T12:00:00`)) : new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(new Date(`${data.month}-01T12:00:00`));
    shell(`<section class="page-heading"><div><span class="eyebrow muted">INSIGHTS &amp; RECORDS</span><h1>Attendance reports</h1><p>See the full picture, one day or one month at a time.</p></div></section><section class="panel reports-panel"><div class="report-controls"><div class="report-tabs"><button class="report-tab ${data.type === 'daily' ? 'active' : ''}" type="button" data-report="daily">Daily report</button><button class="report-tab ${data.type === 'monthly' ? 'active' : ''}" type="button" data-report="monthly">Monthly report</button></div><form class="date-form" id="reportDateForm"><label for="reportPeriod">Choose ${data.type === 'daily' ? 'date' : 'month'}</label><input id="reportPeriod" type="${data.type === 'daily' ? 'date' : 'month'}" name="period" value="${escapeHtml(data.type === 'daily' ? state.date : state.month)}"><button class="button button-secondary button-small">Apply</button></form></div><div class="report-title-row"><div><span class="eyebrow muted">${data.type === 'daily' ? 'DAILY SUMMARY' : 'MONTHLY SUMMARY'}</span><h2>${escapeHtml(heading)}</h2><p>${data.type === 'daily' ? 'Attendance status for each student.' : 'Attendance totals for each student in this month.'}</p></div><div class="report-rate"><strong>${summary.attendancePercentage}<small>%</small></strong><span>Attendance rate</span></div></div><div class="report-metrics"><div><span class="metric-icon green">P</span><span><small>Present</small><strong>${summary.present}</strong></span></div><div><span class="metric-icon orange">A</span><span><small>Absent</small><strong>${summary.absent}</strong></span></div><div><span class="metric-icon violet">${data.type === 'daily' ? '◷' : 'R'}</span><span><small>${data.type === 'daily' ? 'Not marked' : 'Attendance records'}</small><strong>${data.type === 'daily' ? summary.unmarked : summary.records}</strong></span></div><div><span class="metric-icon blue">S</span><span><small>Students</small><strong>${summary.students}</strong></span></div></div>${data.students.length ? `<div class="table-wrap"><table><thead><tr><th>STUDENT</th><th>ROLL NUMBER</th><th>CLASS</th>${data.type === 'daily' ? '<th>STATUS</th>' : '<th>PRESENT</th><th>ABSENT</th><th>MARKED</th>'}</tr></thead><tbody>${data.students.map(row => `<tr><td><div class="student-cell"><span class="table-avatar">${escapeHtml([...row.full_name][0].toUpperCase())}</span><strong>${escapeHtml(row.full_name)}</strong></div></td><td class="secondary-cell">${escapeHtml(row.roll_number)}</td><td class="secondary-cell">${escapeHtml(row.class_name)}</td>${data.type === 'daily' ? `<td>${row.status ? `<span class="status-pill ${row.status === 'Present' ? 'status-present' : 'status-absent'}"><i></i>${escapeHtml(row.status)}</span>` : '<span class="status-pill status-unmarked"><i></i>Not marked</span>'}</td>` : `<td class="report-number present-number">${row.present_days}</td><td class="report-number absent-number">${row.absent_days}</td><td class="secondary-cell">${row.marked_days}</td>`}</tr>`).join('')}</tbody></table></div>` : '<div class="empty-state"><span>R</span><strong>No student records yet</strong><p>Add students to start generating attendance reports.</p><a class="button button-secondary button-small" href="#students">Go to students</a></div>'}<div class="table-footer">${data.type === 'daily' ? `Daily report includes ${summary.students} students` : `${summary.records} attendance records for ${summary.students} students`}</div></section>`);
    document.querySelectorAll('[data-report]').forEach(button => button.addEventListener('click', () => { state.reportType = button.dataset.report; renderReports().catch(error => toast(error.message, 'error')); }));
    document.querySelector('#reportDateForm').addEventListener('submit', event => {
      event.preventDefault(); const period = new FormData(event.currentTarget).get('period');
      if (data.type === 'daily') state.date = period; else state.month = period;
      renderReports().catch(error => toast(error.message, 'error'));
    });
  }

  async function refreshSession() {
    const session = await api('/session');
    state.admin = session.admin;
    state.csrfToken = session.csrfToken;
    state.date = session.today;
    state.month = session.today.slice(0, 7);
  }

  window.addEventListener('hashchange', () => { loadPage().catch(error => toast(error.message, 'error')); });
  refreshSession().then(() => state.admin ? loadPage() : renderLogin()).catch(() => renderLogin('Unable to connect to PostgreSQL. Check the .env database settings and confirm database/schema.sql has been applied.'));
})();
