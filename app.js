const SUPABASE_URL = 'https://jwlfhihfbyzbvmtdyvna.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_nBXtlb4l9LgQ3jemy9Ir4w_TEJT9Unj';

let sb = null;

function refreshIcons() {
  if (window.lucide) {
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
    pet_type: 'cat', pet_name: 'Моти', pet_color: '#F3D5C0',
    theme_mode: 'light', bg_color: '#F4F3EF', card_color: '#FFFFFF', accent_color: '#2F5243'
  },
  timer: { seconds: 1500, initial: 1500, running: false, interval: null },
  notifiedIds: new Set()
};

const PRAISE_PHRASES = ['Умница! Так держать! ✨', 'Ещё один шаг к цели! 🌿', 'Ты сегодня просто супер!', 'Отличная работа, горжусь тобой! 💛'];
const SUPPORT_PHRASES = ['Ну ладно, ничего страшного! Давай попробуем в следующий день 💛', 'Не расстраивайся, в следующий раз точно получится 🌿'];

function renderPetSVG(type, color, mood) {
  const c = color || '#F3D5C0';
  const eyes = mood === 'sad' ? '<path d="M23 36 Q26 39 29 36" stroke="#232528" stroke-width="2.4" fill="none"/><path d="M35 36 Q38 39 41 36" stroke="#232528" stroke-width="2.4" fill="none"/>' : '<circle cx="26" cy="35" r="2.6" fill="#232528"/><circle cx="38" cy="35" r="2.6" fill="#232528"/>';
  const mouth = mood === 'sad' ? '<path d="M29 44 Q32 41 35 44" stroke="#232528" stroke-width="2.2" fill="none"/>' : '<path d="M28 42 Q32 46 36 42" stroke="#232528" stroke-width="2.2" fill="none"/>';
  const ears = {
    cat: '<polygon points="15,26 19,10 28,21" fill="' + c + '"/><polygon points="49,26 45,10 36,21" fill="' + c + '"/>',
    dog: '<ellipse cx="14" cy="33" rx="5" ry="11" transform="rotate(15 14 33)" fill="' + c + '"/><ellipse cx="50" cy="33" rx="5" ry="11" transform="rotate(-15 50 33)" fill="' + c + '"/>',
    owl: '<polygon points="16,22 18,12 25,19" fill="' + c + '"/>'
  };
  return '<svg viewBox="0 0 64 64" width="54" height="54">' + (ears[type] || ears.cat) + '<circle cx="32" cy="36" r="19" fill="' + c + '"/>' + eyes + mouth + '</svg>';
}

function updatePet(mood, customText) {
  const box = document.getElementById('pet-svg-box');
  if (!box) return;
  document.getElementById('pet-name-badge').textContent = STATE.settings.pet_name;
  box.innerHTML = renderPetSVG(STATE.settings.pet_type, STATE.settings.pet_color, mood);
  const speech = document.getElementById('pet-speech');
  if (customText) speech.textContent = customText;
  else if (mood === 'praise') speech.textContent = PRAISE_PHRASES[Math.floor(Math.random() * PRAISE_PHRASES.length)];
  else if (mood === 'sad') speech.textContent = SUPPORT_PHRASES[Math.floor(Math.random() * SUPPORT_PHRASES.length)];
}

function applyThemeSettings() {
  const s = STATE.settings;
  document.body.classList.toggle('dark-theme', s.theme_mode === 'dark');
  if (s.theme_mode === 'light') {
    document.documentElement.style.setProperty('--bg', s.bg_color);
    document.documentElement.style.setProperty('--card', s.card_color);
  } else {
    document.documentElement.style.removeProperty('--bg');
    document.documentElement.style.removeProperty('--card');
  }
  document.documentElement.style.setProperty('--accent', s.accent_color);
  document.documentElement.style.setProperty('--accent-soft', s.accent_color);
}

async function initAuth() {
  if (!sb) return;
  const { data: { session } } = await sb.auth.getSession();
  if (session && session.user) onUserSignedIn(session.user);
  else {
    document.getElementById('auth-screen').classList.remove('hidden');
    document.getElementById('app-shell').classList.add('hidden');
  }
  sb.auth.onAuthStateChange((_event, newSession) => {
    if (newSession && newSession.user) onUserSignedIn(newSession.user);
    else {
      STATE.user = null;
      document.getElementById('auth-screen').classList.remove('hidden');
      document.getElementById('app-shell').classList.add('hidden');
    }
  });
}

async function onUserSignedIn(user) {
  STATE.user = user;
  document.getElementById('auth-screen').classList.add('hidden');
  document.getElementById('app-shell').classList.remove('hidden');
  document.getElementById('profile-btn').textContent = (user.email || 'Я')[0].toUpperCase();
  document.getElementById('selected-date').value = STATE.selectedDate;
  await syncAllData();
}

async function syncAllData() {
  if (!STATE.user || !sb) return;
  try {
    const uid = STATE.user.id;
    const [tRes, hRes, hlRes, jRes, sRes] = await Promise.all([
      sb.from('tasks').select('*').eq('user_id', uid).order('created_at', { ascending: true }),
      sb.from('habits').select('*').eq('user_id', uid),
      sb.from('habit_logs').select('*').eq('user_id', uid),
      sb.from('journal_entries').select('*').eq('user_id', uid).eq('entry_date', STATE.selectedDate).maybeSingle(),
      sb.from('user_settings').select('*').eq('user_id', uid).maybeSingle()
    ]);
    STATE.tasks = tRes.data || [];
    STATE.habits = hRes.data || [];
    STATE.habitLogs = hlRes.data || [];
    if (jRes.data) STATE.journal = { content: jRes.data.content || '', mood: jRes.data.mood || 'calm' };
    if (sRes.data) { STATE.settings = { ...STATE.settings, ...sRes.data }; }
    applyThemeSettings();
    renderAllViews();
  } catch (err) { console.warn('Sync error:', err); }
}

function renderAllViews() {
  renderTasks();
  renderCalendar();
  renderHabits();
  renderStats();
  document.getElementById('journal-text').value = STATE.journal.content || '';
  refreshIcons();
}

function renderTasks() {
  const dayTasks = STATE.tasks.filter(t => (t.task_date || t.due_date) === STATE.selectedDate);
  const doneCount = dayTasks.filter(t => t.completed).length;
  const totalCount = dayTasks.length;
  const pct = totalCount ? Math.round((doneCount / totalCount) * 100) : 0;
  document.getElementById('progress-text').textContent = doneCount + ' из ' + totalCount + ' задач выполнено';
  document.getElementById('progress-percent').textContent = pct + '%';
  document.getElementById('ring-circle').style.strokeDashoffset = 251.2 - (pct / 100) * 251.2;

  const list = document.getElementById('task-list');
  const filtered = dayTasks.filter(t => STATE.filter === 'active' ? !t.completed : STATE.filter === 'done' ? t.completed : true);
  
  if (!filtered.length) {
    list.innerHTML = '<p class="muted" style="text-align:center; padding:18px 0;">На этот день задач нет ✨</p>';
    return;
  }
  list.innerHTML = filtered.map(t => `
    <div class="task-item ${t.completed ? 'completed' : ''}">
      <div class="task-left" onclick="toggleTask('${t.id}', ${!t.completed})">
        <span class="task-check">${t.completed ? '✓' : ''}</span>
        <div>
          <div class="task-title">${t.title}</div>
          <div class="task-meta"><span>${t.category || 'Личное'}</span></div>
        </div>
      </div>
      <button class="icon-btn" onclick="openEditTask('${t.id}')"><i data-lucide="pencil"></i></button>
    </div>`).join('');
  refreshIcons();
}

async function toggleTask(id, nextState) {
  const item = STATE.tasks.find(t => String(t.id) === String(id));
  if (item) item.completed = nextState;
  renderTasks();
  if (sb) await sb.from('tasks').update({ completed: nextState }).eq('id', id);
}

async function addQuickTask(title) {
  if (!title.trim() || !STATE.user || !sb) return;
  const { data } = await sb.from('tasks').insert({
    user_id: STATE.user.id, title: title.trim(), category: 'Личное', task_date: STATE.selectedDate, completed: false
  }).select().single();
  if (data) STATE.tasks.push(data);
  renderTasks();
}

function openEditTask(id) {
  const t = STATE.tasks.find(x => String(x.id) === String(id));
  if (!t) return;
  document.getElementById('task-id').value = t.id;
  document.getElementById('task-title').value = t.title || '';
  document.getElementById('task-date').value = t.task_date || STATE.selectedDate;
  document.getElementById('task-category').value = t.category || 'Личное';
  document.getElementById('delete-task-btn').classList.remove('hidden');
  document.getElementById('task-modal').classList.remove('hidden');
}

function renderCalendar() {
  const box = document.getElementById('calendar-container');
  const d = STATE.calCursor;
  const y = d.getFullYear(), m = d.getMonth();
  const months = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
  document.getElementById('cal-month-title').textContent = months[m] + ' ' + y;

  let html = '<div class="month-grid">';
  ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].forEach(w => html += `<div style="text-align:center;font-size:12px;font-weight:700;color:var(--muted);">${w}</div>`);
  const firstDay = new Date(y, m, 1);
  const offset = (firstDay.getDay() + 6) % 7;
  for (let i = 0; i < offset; i++) html += '<div></div>';
  const days = new Date(y, m + 1, 0).getDate();
  for (let day = 1; day <= days; day++) {
    const ds = `${y}-${String(m+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
    const pills = STATE.tasks.filter(t => t.task_date === ds).slice(0,2).map(t => `<div class="day-pill">${t.title}</div>`).join('');
    html += `<div class="day-cell" onclick="selectDateFromCal('${ds}')"><strong>${day}</strong>${pills}</div>`;
  }
  box.innerHTML = html + '</div>';
}

window.selectDateFromCal = function(ds) {
  STATE.selectedDate = ds;
  document.getElementById('selected-date').value = ds;
  switchView('today');
  renderTasks();
};

function renderHabits() {
  const wrap = document.getElementById('habits-table');
  if (!STATE.habits.length) { wrap.innerHTML = '<p class="muted">Добавьте первую привычку выше.</p>'; return; }
  const days = ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
  const now = new Date(); const monday = new Date(now); monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));

  wrap.innerHTML = STATE.habits.map(h => {
    const btns = days.map((label, idx) => {
      const dt = new Date(monday); dt.setDate(monday.getDate() + idx);
      const ds = dt.toISOString().split('T')[0];
      const done = STATE.habitLogs.some(l => String(l.habit_id) === String(h.id) && l.log_date === ds);
      return `<button class="habit-day-btn ${done?'done':''}" onclick="toggleHabit('${h.id}','${ds}')">${label}</button>`;
    }).join('');
    return `<div class="habit-row"><strong>${h.title}</strong><div class="habit-days">${btns}</div></div>`;
  }).join('');
}

window.toggleHabit = async function(habitId, ds) {
  if (!STATE.user || !sb) return;
  const existing = STATE.habitLogs.find(l => String(l.habit_id) === String(habitId) && l.log_date === ds);
  if (existing) {
    STATE.habitLogs = STATE.habitLogs.filter(l => l !== existing);
    await sb.from('habit_logs').delete().eq('id', existing.id);
  } else {
    const { data } = await sb.from('habit_logs').insert({ user_id: STATE.user.id, habit_id: habitId, log_date: ds }).select().single();
    if (data) STATE.habitLogs.push(data);
    updatePet('praise');
  }
  renderHabits();
};

function renderStats() {
  const cats = ['Работа', 'Личное', 'Здоровье', 'Семья'];
  const total = STATE.tasks.filter(t => t.completed).length || 1;
  document.getElementById('stats-bars').innerHTML = cats.map(c => {
    const count = STATE.tasks.filter(t => t.completed && t.category === c).length;
    const pct = Math.round((count / total) * 100);
    return `<div><div style="display:flex;justify-content:space-between;font-size:13px;"><span>${c}</span><span>${count} вып.</span></div><div class="stat-bar-bg"><div class="stat-bar-fill" style="width:${pct}%"></div></div></div>`;
  }).join('');
}

function updateTimerDisplay() {
  const m = String(Math.floor(STATE.timer.seconds / 60)).padStart(2, '0');
  const s = String(STATE.timer.seconds % 60).padStart(2, '0');
  document.getElementById('timer-display').textContent = m + ':' + s;
}

function switchView(v) {
  document.querySelectorAll('.view-section').forEach(s => s.classList.remove('active'));
  const target = document.getElementById('view-' + v);
  if (target) target.classList.add('active');
  document.querySelectorAll('.nav-item, .bnav-item').forEach(b => b.classList.toggle('active', b.dataset.view === v));
  document.getElementById('more-sheet').classList.add('hidden');
}

document.addEventListener('DOMContentLoaded', () => {
  if (window.supabase) {
    sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storage: window.localStorage }
    });
  }
  refreshIcons();

  let isSignup = false;
  document.getElementById('tab-login').onclick = () => {
    isSignup = false; document.getElementById('tab-login').classList.add('active'); document.getElementById('tab-signup').classList.remove('active'); document.getElementById('auth-submit-btn').textContent = 'Войти';
  };
  document.getElementById('tab-signup').onclick = () => {
    isSignup = true; document.getElementById('tab-signup').classList.add('active'); document.getElementById('tab-login').classList.remove('active'); document.getElementById('auth-submit-btn').textContent = 'Создать аккаунт';
  };

  document.getElementById('auth-form').onsubmit = async (e) => {
    e.preventDefault();
    const email = document.getElementById('auth-email').value.trim();
    const password = document.getElementById('auth-password').value;
    const msg = document.getElementById('auth-message');
    
    if (!sb) { msg.textContent = 'Ошибка сети (Supabase не загружен)'; return; }
    msg.style.color = 'var(--accent)'; msg.textContent = 'Подключаемся...';
    
    try {
      const redirectUrl = window.location.origin + window.location.pathname;
      
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Сервер не отвечает. Проверьте интернет.')), 10000)
      );

      const authPromise = isSignup 
        ? sb.auth.signUp({ email, password, options: { emailRedirectTo: redirectUrl } }) 
        : sb.auth.signInWithPassword({ email, password });
      
      const res = await Promise.race([authPromise, timeoutPromise]);
      
      if (res.error) throw res.error;
      msg.style.color = 'green'; 
      msg.textContent = isSignup ? 'Готово! Проверьте почту.' : 'Успех!';
    } catch (err) {
      console.error(err);
      msg.style.color = 'red'; 
      msg.textContent = 'Ошибка: ' + (err.message || 'Неизвестно');
    }
  };

  document.querySelectorAll('[data-view]').forEach(btn => btn.onclick = () => switchView(btn.dataset.view));
  document.querySelectorAll('[data-jump]').forEach(btn => btn.onclick = () => switchView(btn.dataset.jump));
  document.getElementById('more-menu-btn').onclick = () => document.getElementById('more-sheet').classList.remove('hidden');
  document.querySelectorAll('.close-modal').forEach(b => b.onclick = () => document.querySelectorAll('.modal-overlay').forEach(m => m.classList.add('hidden')));
  document.getElementById('selected-date').onchange = (e) => { STATE.selectedDate = e.target.value; renderTasks(); };

  document.getElementById('quick-add-form').onsubmit = (e) => {
    e.preventDefault();
    const inp = document.getElementById('quick-task-input');
    addQuickTask(inp.value); inp.value = '';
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
    if (!STATE.user || !sb) return;
    const id = document.getElementById('task-id').value;
    const payload = {
      user_id: STATE.user.id,
      title: document.getElementById('task-title').value.trim(),
      category: document.getElementById('task-category').value,
      task_date: document.getElementById('task-date').value
    };
    if (id) await sb.from('tasks').update(payload).eq('id', id);
    else await sb.from('tasks').insert(payload);
    document.getElementById('task-modal').classList.add('hidden');
    await syncAllData();
  };

  document.getElementById('delete-task-btn').onclick = async () => {
    const id = document.getElementById('task-id').value;
    if (id && sb) await sb.from('tasks').delete().eq('id', id);
    document.getElementById('task-modal').classList.add('hidden');
    await syncAllData();
  };

  document.getElementById('habit-form').onsubmit = async (e) => {
    e.preventDefault();
    const inp = document.getElementById('habit-input');
    if (!inp.value.trim() || !STATE.user || !sb) return;
    await sb.from('habits').insert({ user_id: STATE.user.id, title: inp.value.trim() });
    inp.value = ''; await syncAllData();
  };

  document.getElementById('timer-start').onclick = () => {
    if (STATE.timer.running) return;
    STATE.timer.running = true;
    STATE.timer.interval = setInterval(() => {
      if (STATE.timer.seconds > 0) { STATE.timer.seconds--; updateTimerDisplay(); }
      else { clearInterval(STATE.timer.interval); STATE.timer.running = false; }
    }, 1000);
  };
  document.getElementById('timer-pause').onclick = () => { clearInterval(STATE.timer.interval); STATE.timer.running = false; };
  document.getElementById('timer-reset').onclick = () => { clearInterval(STATE.timer.interval); STATE.timer.running = false; STATE.timer.seconds = STATE.timer.initial; updateTimerDisplay(); };

  document.querySelectorAll('.timer-presets .chip').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('.timer-presets .chip').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      STATE.timer.initial = Number(b.dataset.mins) * 60;
      STATE.timer.seconds = STATE.timer.initial; updateTimerDisplay();
    };
  });

  document.getElementById('save-journal-btn').onclick = async () => {
    if (!STATE.user || !sb) return;
    await sb.from('journal_entries').upsert({ user_id: STATE.user.id, entry_date: STATE.selectedDate, content: document.getElementById('journal-text').value, mood: STATE.journal.mood });
    updatePet('praise', 'Запись сохранена 🌿');
  };

  document.querySelectorAll('.mood-btn').forEach(b => {
    b.onclick = () => { STATE.journal.mood = b.dataset.mood; document.querySelectorAll('.mood-btn').forEach(x => x.classList.remove('active')); b.classList.add('active'); };
  });

  document.getElementById('logout-btn').onclick = () => { if (sb) sb.auth.signOut(); };
  document.getElementById('cal-prev').onclick = () => { STATE.calCursor.setMonth(STATE.calCursor.getMonth() - 1); renderCalendar(); };
  document.getElementById('cal-next').onclick = () => { STATE.calCursor.setMonth(STATE.calCursor.getMonth() + 1); renderCalendar(); };

  if (sb) initAuth();
});
