const SUPABASE_URL = 'https://supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_nBXtlb4l9LgQ3jemy9Ir4w_TEJT9Unj';

let sb = null;

function refreshIcons() {
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    try { window.lucide.createIcons(); } catch (e) {}
  }
}

const STATE = {
  user: null,
  selectedDate: new Date().toISOString().split('T')[0],
  filter: 'all',
  calMode: 'month',
  calCursor: new Date(),
  tasks: [],
  habits: [],
  habitLogs: [],
  focusSessions: [],
  journal: { content: '', mood: 'calm' },
  settings: {
    pet_type: 'cat',
    pet_name: 'Моти',
    pet_color: '#F3D5C0',
    theme_mode: 'light',
    bg_color: '#F4F3EF',
    card_color: '#FFFFFF',
    accent_color: '#2F5243'
  },
  timer: { seconds: 1500, initial: 1500, running: false, interval: null },
  notifiedIds: new Set()
};

const PRAISE_PHRASES = [
  'Умница! Так держать! ✨',
  'Ещё один шаг к цели! 🌿',
  'Ты сегодня просто супер!',
  'Отличная работа, горжусь тобой! 💛',
  'Прекрасный темп, так держать!'
];

const SUPPORT_PHRASES = [
  'Ну ладно, ничего страшного! Давай попробуем в следующий день 💛',
  'Не расстраивайся, в следующий раз точно получится 🌿',
  'Я верю в тебя! Просто перенесём и сделаем спокойно ✨',
  'Главное — не сдаваться, у тебя всё получится!'
];

function isLocalUser() {
  return !STATE.user || String(STATE.user.id).startsWith('local-');
}

function saveLocalBackup() {
  if (!STATE.user) return;
  const key = 'ritm_data_' + STATE.user.email;
  localStorage.setItem(key, JSON.stringify({
    tasks: STATE.tasks,
    habits: STATE.habits,
    habitLogs: STATE.habitLogs,
    journal: STATE.journal,
    settings: STATE.settings
  }));
}

function loadLocalBackup(email) {
  try {
    const raw = localStorage.getItem('ritm_data_' + email);
    if (!raw) return;
    const d = JSON.parse(raw);
    if (d.tasks) STATE.tasks = d.tasks;
    if (d.habits) STATE.habits = d.habits;
    if (d.habitLogs) STATE.habitLogs = d.habitLogs;
    if (d.journal) STATE.journal = d.journal;
    if (d.settings) STATE.settings = Object.assign({}, STATE.settings, d.settings);
  } catch (e) {}
}

function renderPetSVG(type, color, mood) {
  const c = color || '#F3D5C0';
  const eyes = mood === 'sad'
    ? '<path d="M23 36 Q26 39 29 36" stroke="#232528" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M35 36 Q38 39 41 36" stroke="#232528" stroke-width="2.4" fill="none" stroke-linecap="round"/>'
    : '<circle cx="26" cy="35" r="2.6" fill="#232528"/><circle cx="38" cy="35" r="2.6" fill="#232528"/><circle cx="27" cy="34" r="0.9" fill="#fff"/><circle cx="39" cy="34" r="0.9" fill="#fff"/>';
  const mouth = mood === 'sad'
    ? '<path d="M29 44 Q32 41 35 44" stroke="#232528" stroke-width="2.2" fill="none" stroke-linecap="round"/>'
    : '<path d="M28 42 Q32 46 36 42" stroke="#232528" stroke-width="2.2" fill="none" stroke-linecap="round"/>';
  const cheeks = '<ellipse cx="21" cy="40" rx="3.2" ry="2" fill="#E89B9B" opacity="0.55"/><ellipse cx="43" cy="40" rx="3.2" ry="2" fill="#E89B9B" opacity="0.55"/>';

  const ears = {
    cat: '<polygon points="15,26 19,10 28,21" fill="' + c + '"/><polygon points="49,26 45,10 36,21" fill="' + c + '"/>',
    dog: '<ellipse cx="14" cy="33" rx="5" ry="11" transform="rotate(15 14 33)" fill="' + c + '"/><ellipse cx="50" cy="33" rx="5" ry="11" transform="rotate(-15 50 33)" fill="' + c + '"/>',
    owl: '<polygon points="16,22 18,12 25,19" fill="' + c + '"/><polygon points="48,22 46,12 39,19" fill="' + c + '"/><polygon points="30,38 34,38 32,42" fill="#E5A95C"/>',
    fox: '<polygon points="13,27 17,8 29,20" fill="' + c + '"/><polygon points="51,27 47,8 35,20" fill="' + c + '"/>',
    rabbit: '<ellipse cx="23" cy="14" rx="4.5" ry="13" fill="' + c + '"/><ellipse cx="41" cy="14" rx="4.5" ry="13" fill="' + c + '"/>',
    panda: '<circle cx="17" cy="18" r="6.5" fill="#2F3237"/><circle cx="47" cy="18" r="6.5" fill="#2F3237"/>',
    raccoon: '<polygon points="15,25 19,11 27,20" fill="' + c + '"/><polygon points="49,25 45,11 37,20" fill="' + c + '"/><ellipse cx="26" cy="35" rx="6" ry="4.5" fill="#2F3237" opacity="0.25"/><ellipse cx="38" cy="35" rx="6" ry="4.5" fill="#2F3237" opacity="0.25"/>',
    capybara: '<ellipse cx="18" cy="21" rx="4.5" ry="3.5" fill="' + c + '"/><ellipse cx="46" cy="21" rx="4.5" ry="3.5" fill="' + c + '"/>'
  };

  return '<svg viewBox="0 0 64 64" width="54" height="54">' + (ears[type] || ears.cat) + '<circle cx="32" cy="36" r="19" fill="' + c + '"/>' + cheeks + eyes + mouth + '</svg>';
}

function updatePet(mood, customText) {
  const card = document.getElementById('pet-card');
  const box = document.getElementById('pet-svg-box');
  const badge = document.getElementById('pet-name-badge');
  const speech = document.getElementById('pet-speech');
  if (!box) return;

  badge.textContent = STATE.settings.pet_name || 'Моти';
  box.innerHTML = renderPetSVG(STATE.settings.pet_type, STATE.settings.pet_color, mood || 'happy');

  if (customText) {
    speech.textContent = customText;
  } else if (mood === 'praise') {
    speech.textContent = PRAISE_PHRASES[Math.floor(Math.random() * PRAISE_PHRASES.length)];
    card.classList.remove('bounce');
    void card.offsetWidth;
    card.classList.add('bounce');
  } else if (mood === 'sad') {
    speech.textContent = SUPPORT_PHRASES[Math.floor(Math.random() * SUPPORT_PHRASES.length)];
  }
}

function applyThemeSettings() {
  const s = STATE.settings;
  document.body.classList.toggle('dark-theme', s.theme_mode === 'dark');
  if (s.theme_mode === 'light') {
    document.documentElement.style.setProperty('--bg', s.bg_color || '#F4F3EF');
    document.documentElement.style.setProperty('--card', s.card_color || '#FFFFFF');
  } else {
    document.documentElement.style.removeProperty('--bg');
    document.documentElement.style.removeProperty('--card');
  }
  document.documentElement.style.setProperty('--accent', s.accent_color || '#2F5243');
  document.documentElement.style.setProperty('--accent-soft', s.accent_color || '#3E6B5C');
}

function setSyncStatus(online) {
  const btn = document.getElementById('sync-status-btn');
  if (!btn) return;
  btn.innerHTML = '<i data-lucide="' + (online ? 'cloud' : 'cloud-off') + '"></i>';
  btn.style.color = online ? 'var(--accent)' : 'var(--muted)';
  refreshIcons();
}

function fillSettingsForm() {
  const s = STATE.settings;
  document.getElementById('set-pet-type').value = s.pet_type || 'cat';
  document.getElementById('set-pet-name').value = s.pet_name || 'Моти';
  document.getElementById('set-pet-color').value = s.pet_color || '#F3D5C0';
  document.getElementById('set-theme-mode').value = s.theme_mode || 'light';
  document.getElementById('set-bg-color').value = s.bg_color || '#F4F3EF';
  document.getElementById('set-card-color').value = s.card_color || '#FFFFFF';
  document.getElementById('set-accent-color').value = s.accent_color || '#2F5243';
}
function getTasksForDate(dateStr) {
  return STATE.tasks.filter(t => (t.task_date || t.due_date) === dateStr);
}

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
}

function renderAllViews() {
  renderTasks();
  renderCalendar();
  renderHabits();
  renderStats();
  document.getElementById('journal-text').value = STATE.journal.content || '';
  document.querySelectorAll('.mood-btn').forEach(b => b.classList.toggle('active', b.dataset.mood === STATE.journal.mood));
  refreshIcons();
}

function renderTasks() {
  const dayTasks = getTasksForDate(STATE.selectedDate);
  const doneCount = dayTasks.filter(t => t.completed).length;
  const totalCount = dayTasks.length;
  const pct = totalCount ? Math.round((doneCount / totalCount) * 100) : 0;

  document.getElementById('progress-text').textContent = doneCount + ' из ' + totalCount + ' задач выполнено';
  document.getElementById('progress-percent').textContent = pct + '%';
  document.getElementById('count-all').textContent = totalCount;

  const circle = document.getElementById('ring-circle');
  if (circle) circle.style.strokeDashoffset = 251.2 - (pct / 100) * 251.2;

  const filtered = dayTasks.filter(t => {
    if (STATE.filter === 'active') return !t.completed;
    if (STATE.filter === 'done') return t.completed;
    return true;
  });

  const list = document.getElementById('task-list');
  if (!filtered.length) {
    list.innerHTML = '<p class="muted" style="text-align:center; padding:18px 0;">На этот день задач пока нет — добавьте первую выше ✨</p>';
    return;
  }

  list.innerHTML = filtered.map(t => {
    const timePart = t.start_time ? '<span>• ⏰ ' + t.start_time.slice(0, 5) + '</span>' : '';
    return '<div class="task-item ' + (t.completed ? 'completed' : '') + '">' +
      '<div class="task-left" onclick="toggleTask(\'' + t.id + '\', ' + (!t.completed) + ')">' +
        '<span class="task-check">' + (t.completed ? '✓' : '') + '</span>' +
        '<div>' +
          '<div class="task-title">' + escapeHtml(t.title) + '</div>' +
          '<div class="task-meta"><span>' + (t.category || 'Личное') + '</span>' + timePart + '</div>' +
        '</div>' +
      '</div>' +
      '<button class="icon-btn" onclick="openEditTask(\'' + t.id + '\')" title="Изменить"><i data-lucide="pencil"></i></button>' +
    '</div>';
  }).join('');
  refreshIcons();
}

window.toggleTask = async function(id, nextState) {
  const item = STATE.tasks.find(t => String(t.id) === String(id));
  if (item) item.completed = nextState;
  renderTasks();
  updatePet(nextState ? 'praise' : 'sad');
  saveLocalBackup();
  if (!isLocalUser() && sb) {
    try { await sb.from('tasks').update({ completed: nextState }).eq('id', id); } catch (e) {}
  }
};

async function addQuickTask(title) {
  if (!title.trim() || !STATE.user) return;
  const payload = {
    id: 'local-' + Date.now(),
    user_id: STATE.user.id,
    title: title.trim(),
    category: 'Личное',
    priority: 'medium',
    task_date: STATE.selectedDate,
    completed: false
  };
  if (!isLocalUser() && sb) {
    try {
      const { data } = await sb.from('tasks').insert({
        user_id: STATE.user.id,
        title: payload.title,
        category: payload.category,
        priority: payload.priority,
        task_date: payload.task_date,
        completed: false
      }).select().single();
      if (data) payload.id = data.id;
    } catch (e) {}
  }
  STATE.tasks.push(payload);
  saveLocalBackup();
  renderTasks();
  renderCalendar();
}

window.openEditTask = function(id) {
  const t = STATE.tasks.find(x => String(x.id) === String(id));
  if (!t) return;
  document.getElementById('task-id').value = t.id;
  document.getElementById('task-title').value = t.title || '';
  document.getElementById('task-category').value = t.category || 'Личное';
  document.getElementById('task-priority').value = t.priority || 'medium';
  document.getElementById('task-date').value = t.task_date || STATE.selectedDate;
  document.getElementById('task-end-date').value = t.end_date || '';
  document.getElementById('task-time').value = t.start_time || '';
  document.getElementById('task-duration').value = t.duration_minutes || 30;
  document.getElementById('task-repeat').value = t.recurrence || 'none';
  document.getElementById('task-notes').value = t.notes || '';
  document.getElementById('delete-task-btn').classList.remove('hidden');
  document.getElementById('task-modal').classList.remove('hidden');
};

function renderCalendar() {
  const box = document.getElementById('calendar-container');
  const d = STATE.calCursor;
  const year = d.getFullYear();
  const month = d.getMonth();
  const months = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
  document.getElementById('cal-month-title').textContent = months[month] + ' ' + year;

  if (STATE.calMode === 'month') {
    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    let html = '<div class="month-grid">';
    ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].forEach(w => html += '<div style="text-align:center;font-size:12px;font-weight:700;color:var(--muted);">' + w + '</div>');
    for (let i = 0; i < startOffset; i++) html += '<div></div>';
    for (let day = 1; day <= daysInMonth; day++) {
      const ds = year + '-' + String(month + 1).padStart(2,'0') + '-' + String(day).padStart(2,'0');
      const list = getTasksForDate(ds);
      html += '<div class="day-cell" onclick="selectDateFromCal(\'' + ds + '\')"><strong>' + day + '</strong>' + list.slice(0,2).map(t => '<div class="day-pill">' + escapeHtml(t.title) + '</div>').join('') + '</div>';
    }
    box.innerHTML = html + '</div>';
  } else {
    const list = STATE.tasks.filter(t => (t.task_date || '') >= STATE.selectedDate).slice(0, 12);
    box.innerHTML = list.length
      ? list.map(t => '<div class="task-item" style="margin-bottom:8px;"><div><strong>' + t.task_date + ' ' + (t.start_time ? t.start_time.slice(0,5) : '') + '</strong> — ' + escapeHtml(t.title) + '</div><span class="muted">' + (t.category || '') + '</span></div>').join('')
      : '<p class="muted">Нет запланированных задач на ближайшие дни.</p>';
  }
}

window.selectDateFromCal = function(ds) {
  STATE.selectedDate = ds;
  document.getElementById('selected-date').value = ds;
  switchView('today');
  renderTasks();
};

function renderHabits() {
  const wrap = document.getElementById('habits-table');
  if (!STATE.habits.length) {
    wrap.innerHTML = '<p class="muted">Добавьте первую привычку выше — например, «Чтение 20 минут».</p>';
    return;
  }
  const days = ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
  const now = new Date();
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));

  wrap.innerHTML = STATE.habits.map(h => {
    const btns = days.map((label, idx) => {
      const dt = new Date(monday);
      dt.setDate(monday.getDate() + idx);
      const ds = dt.toISOString().split('T')[0];
      const done = STATE.habitLogs.some(l => String(l.habit_id) === String(h.id) && l.log_date === ds);
      return '<button class="habit-day-btn ' + (done ? 'done' : '') + '" onclick="toggleHabit(\'' + h.id + '\',\'' + ds + '\')">' + label + '</button>';
    }).join('');
    return '<div class="habit-row"><strong>' + escapeHtml(h.title || h.name) + '</strong><div class="habit-days">' + btns + '</div></div>';
  }).join('');
}

window.toggleHabit = async function(habitId, ds) {
  const existing = STATE.habitLogs.find(l => String(l.habit_id) === String(habitId) && l.log_date === ds);
  if (existing) {
    STATE.habitLogs = STATE.habitLogs.filter(l => l !== existing);
    if (!isLocalUser() && sb) { try { await sb.from('habit_logs').delete().eq('id', existing.id); } catch (e) {} }
  } else {
    const logItem = { id: 'local-' + Date.now(), user_id: STATE.user.id, habit_id: habitId, log_date: ds };
    if (!isLocalUser() && sb) {
      try {
        const { data } = await sb.from('habit_logs').insert({ user_id: STATE.user.id, habit_id: habitId, log_date: ds }).select().single();
        if (data) logItem.id = data.id;
      } catch (e) {}
    }
    STATE.habitLogs.push(logItem);
    updatePet('praise');
  }
  saveLocalBackup();
  renderHabits();
};

function renderStats() {
  const cats = ['Работа', 'Личное', 'Здоровье', 'Семья'];
  const totalDone = STATE.tasks.filter(t => t.completed).length || 1;
  document.getElementById('stats-bars').innerHTML = cats.map(c => {
    const count = STATE.tasks.filter(t => t.completed && t.category === c).length;
    const pct = Math.round((count / totalDone) * 100);
    return '<div><div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700;"><span>' + c + '</span><span>' + count + ' вып.</span></div><div class="stat-bar-bg"><div class="stat-bar-fill" style="width:' + pct + '%"></div></div></div>';
  }).join('');
}

function updateTimerDisplay() {
  const m = String(Math.floor(STATE.timer.seconds / 60)).padStart(2, '0');
  const s = String(STATE.timer.seconds % 60).padStart(2, '0');
  document.getElementById('timer-display').textContent = m + ':' + s;
}

function sendPushNotification(title, body) {
  if ('serviceWorker' in navigator && Notification.permission === 'granted') {
    navigator.serviceWorker.ready.then(reg => {
      reg.showNotification(title, { body: body, vibrate: [200, 100, 200] });
    });
  } else if ('Notification' in window && Notification.permission === 'granted') {
    new Notification(title, { body: body });
  }
}

function checkScheduledNotifications() {
  const now = new Date();
  const todayStr = now.toISOString().split('T')[0];
  const hhmm = String(now.getHours()).padStart(2,'0') + ':' + String(now.getMinutes()).padStart(2,'0');
  STATE.tasks.forEach(t => {
if (!t.completed && t.task_date === todayStr && t.start_time && t.start_time.slice(0,5) === hhmm) {
const key = t.id + '_' + hhmm;
if (!STATE.notifiedIds.has(key)) {
STATE.notifiedIds.add(key);
sendPushNotification('Ритм — Напоминание', t.title);
}
}
});
}
function switchView(viewName) {
document.querySelectorAll('.view-section').forEach(s => s.classList.remove('active'));
const target = document.getElementById('view-' + viewName);
if (target) target.classList.add('active');
document.querySelectorAll('.nav-item, .bnav-item').forEach(b => b.classList.toggle('active', b.dataset.view === viewName));
document.getElementById('more-sheet').classList.add('hidden');
}
async function onUserSignedIn(user) {
STATE.user = user;
document.getElementById('auth-screen').classList.add('hidden');
document.getElementById('app-shell').classList.remove('hidden');
document.getElementById('profile-btn').textContent = (user.email || 'Я')[0].toUpperCase();
document.getElementById('selected-date').value = STATE.selectedDate;
loadLocalBackup(user.email);
fillSettingsForm();
applyThemeSettings();
renderAllViews();
const todayStr = new Date().toISOString().split('T')[0];
const hasOverdue = STATE.tasks.some(t => !t.completed && (t.task_date || t.due_date) < todayStr);
updatePet(hasOverdue ? 'sad' : 'happy', hasOverdue ? null : 'Привет! Я ' + STATE.settings.pet_name + ', готов помогать ✨');
await syncAllData();
}
async function syncAllData() {
if (!STATE.user || isLocalUser() || !sb) {
setSyncStatus(false);
return;
}
try {
const uid = STATE.user.id;
const [tRes, hRes, hlRes, jRes, sRes] = await Promise.all([
sb.from('tasks').select('').eq('user_id', uid).order('created_at', { ascending: true }),
sb.from('habits').select('').eq('user_id', uid),
sb.from('habit_logs').select('').eq('user_id', uid),
sb.from('journal_entries').select('').eq('user_id', uid).eq('entry_date', STATE.selectedDate).maybeSingle(),
sb.from('user_settings').select('*').eq('user_id', uid).maybeSingle()
]);
if (tRes.error) throw tRes.error;
STATE.tasks = tRes.data || [];
STATE.habits = hRes.data || [];
STATE.habitLogs = hlRes.data || [];
if (jRes.data) STATE.journal = { content: jRes.data.content || '', mood: jRes.data.mood || 'calm' };
if (sRes.data) {
STATE.settings = Object.assign({}, STATE.settings, sRes.data);
fillSettingsForm();
}
setSyncStatus(true);
applyThemeSettings();
renderAllViews();
saveLocalBackup();
} catch (err) {
setSyncStatus(false);
}
}
async function initAuth() {
const savedLocal = localStorage.getItem('ritm_local_user');
if (savedLocal) {
onUserSignedIn({ id: 'local-' + savedLocal, email: savedLocal });
return;
}
if (sb) {
try {
const { data: { session } } = await sb.auth.getSession();
if (session && session.user) {
onUserSignedIn(session.user);
return;
}
} catch (e) {}
}
document.getElementById('auth-screen').classList.remove('hidden');
document.getElementById('app-shell').classList.add('hidden');
}
document.addEventListener('DOMContentLoaded', () => {
if (window.supabase && typeof window.supabase.createClient === 'function') {
try {
sb = window.supabase.createClient('https://' + 'jwlfhihfbyzbvmtdyvna' + '.supabase.co', SUPABASE_ANON_KEY, {
auth: { persistSession: true, autoRefreshToken: true, storage: window.localStorage }
});
} catch (e) {}
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('service-worker.js');
refreshIcons();
let isSignup = false;
document.getElementById('tab-login').onclick = () => {
isSignup = false;
document.getElementById('tab-login').classList.add('active');
document.getElementById('tab-signup').classList.remove('active');
document.getElementById('auth-submit-btn').textContent = 'Войти';
};
document.getElementById('tab-signup').onclick = () => {
isSignup = true;
document.getElementById('tab-signup').classList.add('active');
document.getElementById('tab-login').classList.remove('active');
document.getElementById('auth-submit-btn').textContent = 'Создать аккаунт';
};
document.getElementById('auth-form').onsubmit = async (e) => {
e.preventDefault();
const email = document.getElementById('auth-email').value.trim() || 'user@ritm.app';
const password = document.getElementById('auth-password').value || '123456';
document.getElementById('auth-message').textContent = 'Входим в Ритм...';
if (sb) {
try {
const res = isSignup ? await sb.auth.signUp({ email, password }) : await sb.auth.signInWithPassword({ email, password });
if (res && res.data && res.data.user && res.data.session) {
onUserSignedIn(res.data.user);
return;
}
} catch (err) {}
}
localStorage.setItem('ritm_local_user', email);
onUserSignedIn({ id: 'local-' + email, email: email });
};
document.querySelectorAll('[data-view]').forEach(btn => btn.onclick = () => switchView(btn.dataset.view));
document.querySelectorAll('[data-jump]').forEach(btn => btn.onclick = () => switchView(btn.dataset.jump));
document.getElementById('more-menu-btn').onclick = () => document.getElementById('more-sheet').classList.remove('hidden');
document.querySelectorAll('.close-modal').forEach(b => b.onclick = () => document.querySelectorAll('.modal-overlay').forEach(m => m.classList.add('hidden')));
document.getElementById('selected-date').onchange = (e) => { STATE.selectedDate = e.target.value; renderTasks(); };
document.getElementById('quick-add-form').onsubmit = (e) => {
e.preventDefault();
const inp = document.getElementById('quick-task-input');
addQuickTask(inp.value);
inp.value = '';
};
document.getElementById('open-task-modal-btn').onclick = () => {
document.getElementById('task-form').reset();
document.getElementById('task-id').value = '';
document.getElementById('task-date').value = STATE.selectedDate;
document.getElementById('delete-task-btn').classList.add('hidden');
document.getElementById('task-modal').classList.remove('hidden');
};
document.getElementById('task-form').onsubmit = async (e) => {
e.preventDefault();
const id = document.getElementById('task-id').value;
const payload = {
id: id || ('local-' + Date.now()),
user_id: STATE.user.id,
title: document.getElementById('task-title').value.trim(),
category: document.getElementById('task-category').value,
priority: document.getElementById('task-priority').value,
task_date: document.getElementById('task-date').value,
end_date: document.getElementById('task-end-date').value || null,
start_time: document.getElementById('task-time').value || null,
duration_minutes: Number(document.getElementById('task-duration').value) || 30,
recurrence: document.getElementById('task-repeat').value,
notes: document.getElementById('task-notes').value,
completed: false
};
if (id) {
const idx = STATE.tasks.findIndex(t => String(t.id) === String(id));
if (idx >= 0) STATE.tasks[idx] = Object.assign({}, STATE.tasks[idx], payload);
if (!isLocalUser() && sb) { try { await sb.from('tasks').update(payload).eq('id', id); } catch (e) {} }
} else {
STATE.tasks.push(payload);
if (!isLocalUser() && sb) { try { await sb.from('tasks').insert(payload); } catch (e) {} }
}
saveLocalBackup();
document.getElementById('task-modal').classList.add('hidden');
renderAllViews();
};
document.getElementById('delete-task-btn').onclick = async () => {
const id = document.getElementById('task-id').value;
if (id) {
STATE.tasks = STATE.tasks.filter(t => String(t.id) !== String(id));
if (!isLocalUser() && sb) { try { await sb.from('tasks').delete().eq('id', id); } catch (e) {} }
}
saveLocalBackup();
document.getElementById('task-modal').classList.add('hidden');
renderAllViews();
};
document.querySelectorAll('.filter-row .chip[data-filter]').forEach(c => c.onclick = () => {
document.querySelectorAll('.filter-row .chip[data-filter]').forEach(x => x.classList.remove('active'));
c.classList.add('active');
STATE.filter = c.dataset.filter;
renderTasks();
});
document.getElementById('rollover-btn').onclick = async () => {
const tomorrow = new Date(STATE.selectedDate);
tomorrow.setDate(tomorrow.getDate() + 1);
const nextStr = tomorrow.toISOString().split('T')[0];
STATE.tasks.forEach(t => { if ((t.task_date || '') === STATE.selectedDate && !t.completed) t.task_date = nextStr; });
saveLocalBackup();
updatePet('sad', 'Ничего страшного! Перенесли на завтра — сделаем со свежими силами 💛');
renderAllViews();
};
document.getElementById('habit-form').onsubmit = async (e) => {
e.preventDefault();
const inp = document.getElementById('habit-input');
if (!inp.value.trim()) return;
const h = { id: 'local-' + Date.now(), user_id: STATE.user.id, title: inp.value.trim() };
STATE.habits.push(h);
if (!isLocalUser() && sb) { try { await sb.from('habits').insert({ user_id: STATE.user.id, title: h.title }); } catch (e) {} }
saveLocalBackup();
inp.value = '';
renderHabits();
};
document.getElementById('timer-start').onclick = () => {
if (STATE.timer.running) return;
STATE.timer.running = true;
STATE.timer.interval = setInterval(() => {
if (STATE.timer.seconds > 0) {
STATE.timer.seconds--;
updateTimerDisplay();
} else {
clearInterval(STATE.timer.interval);
STATE.timer.running = false;
sendPushNotification('Ритм — Фокус завершён!', 'Отличная сессия! Сделайте небольшой перерыв.');
updatePet('praise', 'Невероятная концентрация! Ты молодец ✨');
}
}, 1000);
};
document.getElementById('timer-pause').onclick = () => { clearInterval(STATE.timer.interval); STATE.timer.running = false; };
document.getElementById('timer-reset').onclick = () => { clearInterval(STATE.timer.interval); STATE.timer.running = false; STATE.timer.seconds = STATE.timer.initial; updateTimerDisplay(); };
document.querySelectorAll('.timer-presets .chip').forEach(b => b.onclick = () => {
document.querySelectorAll('.timer-presets .chip').forEach(x => x.classList.remove('active'));
b.classList.add('active');
STATE.timer.initial = Number(b.dataset.mins) * 60;
STATE.timer.seconds = STATE.timer.initial;
updateTimerDisplay();
});
document.getElementById('save-journal-btn').onclick = async () => {
STATE.journal.content = document.getElementById('journal-text').value;
saveLocalBackup();
if (!isLocalUser() && sb) {
try { await sb.from('journal_entries').upsert({ user_id: STATE.user.id, entry_date: STATE.selectedDate, content: STATE.journal.content, mood: STATE.journal.mood }); } catch (e) {}
}
updatePet('praise', 'Запись сохранена в дневник 🌿');
};
document.querySelectorAll('.mood-btn').forEach(b => b.onclick = () => {
STATE.journal.mood = b.dataset.mood;
document.querySelectorAll('.mood-btn').forEach(x => x.classList.remove('active'));
b.classList.add('active');
});
document.getElementById('save-settings-btn').onclick = async () => {
STATE.settings = Object.assign({}, STATE.settings, {
pet_type: document.getElementById('set-pet-type').value,
pet_name: document.getElementById('set-pet-name').value.trim() || 'Моти',
pet_color: document.getElementById('set-pet-color').value,
theme_mode: document.getElementById('set-theme-mode').value,
bg_color: document.getElementById('set-bg-color').value,
card_color: document.getElementById('set-card-color').value,
accent_color: document.getElementById('set-accent-color').value
});
saveLocalBackup();
applyThemeSettings();
updatePet('praise', 'Привет! Я ' + STATE.settings.pet_name + ' ✨');
if (!isLocalUser() && sb) { try { await sb.from('user_settings').upsert(Object.assign({ user_id: STATE.user.id }, STATE.settings)); } catch (e) {} }
};
document.getElementById('req-notif-btn').onclick = () => Notification.requestPermission();
document.getElementById('test-notif-btn').onclick = () => setTimeout(() => sendPushNotification('Ритм — Тест', 'Уведомления работают отлично! ✨'), 5000);
document.getElementById('export-json-btn').onclick = () => {
const blob = new Blob([JSON.stringify({ tasks: STATE.tasks, habits: STATE.habits, habitLogs: STATE.habitLogs, journal: STATE.journal, settings: STATE.settings }, null, 2)], { type: 'application/json' });
const a = document.createElement('a');
a.href = URL.createObjectURL(blob);
a.download = 'ritm-backup-' + STATE.selectedDate + '.json';
a.click();
};
document.getElementById('import-json-input').onchange = (e) => {
const file = e.target.files[0];
if (!file) return;
const reader = new FileReader();
reader.onload = () => {
try {
const d = JSON.parse(reader.result);
if (d.tasks) STATE.tasks = d.tasks;
if (d.habits) STATE.habits = d.habits;
if (d.habitLogs) STATE.habitLogs = d.habitLogs;
if (d.settings) STATE.settings = Object.assign({}, STATE.settings, d.settings);
saveLocalBackup();
applyThemeSettings();
renderAllViews();
updatePet('praise', 'Резервная копия успешно восстановлена! ✨');
} catch (err) {}
};
reader.readAsText(file);
};
document.getElementById('cal-prev').onclick = () => { STATE.calCursor.setMonth(STATE.calCursor.getMonth() - 1); renderCalendar(); };
document.getElementById('cal-next').onclick = () => { STATE.calCursor.setMonth(STATE.calCursor.getMonth() + 1); renderCalendar(); };
document.getElementById('cal-today').onclick = () => { STATE.calCursor = new Date(); renderCalendar(); };
document.getElementById('cal-mode-month').onclick = () => { STATE.calMode = 'month'; renderCalendar(); };
document.getElementById('cal-mode-3day').onclick = () => { STATE.calMode = '3day'; renderCalendar(); };
document.getElementById('cal-mode-gantt').onclick = () => { STATE.calMode = 'gantt'; renderCalendar(); };
document.getElementById('logout-btn').onclick = () => {
localStorage.removeItem('ritm_local_user');
if (sb) { try { sb.auth.signOut(); } catch (e) {} }
location.reload();
};
window.addEventListener('online', syncAllData);
document.addEventListener('visibilitychange', () => { if (!document.hidden) syncAllData(); });
setInterval(syncAllData, 15000);
setInterval(checkScheduledNotifications, 20000);
initAuth();
});
window.addEventListener('load', function() {
  var tLog = document.getElementById('tab-login');
  var tReg = document.getElementById('tab-signup');
  var form = document.getElementById('auth-form');
  var btn = document.getElementById('auth-submit-btn');
  if (tLog && tReg && btn) {
    tLog.onclick = function() { tLog.classList.add('active'); tReg.classList.remove('active'); btn.textContent = 'Войти'; };
    tReg.onclick = function() { tReg.classList.add('active'); tLog.classList.remove('active'); btn.textContent = 'Создать аккаунт'; };
  }
  if (form) {
    form.onsubmit = function(e) {
      e.preventDefault();
      var em = document.getElementById('auth-email').value || 'user@ritm.app';
      document.getElementById('auth-screen').classList.add('hidden');
      document.getElementById('app-shell').classList.remove('hidden');
      document.getElementById('profile-btn').textContent = em.charAt(0).toUpperCase();
    };
  }
});
