'use strict';

const TASKS_KEY = 'task-dashboard.tasks';
const THEME_KEY = 'task-dashboard.theme';

// Lower rank sorts first.
const PRIORITIES = new Map([
  ['high', { label: 'High priority', rank: 0 }],
  ['medium', { label: 'Medium priority', rank: 1 }],
  ['low', { label: 'Low priority', rank: 2 }],
]);
const DEFAULT_PRIORITY = 'medium';

const elements = {
  themeToggle: document.querySelector('#theme-toggle'),
  totalCount: document.querySelector('#total-count'),
  activeCount: document.querySelector('#active-count'),
  completedCount: document.querySelector('#completed-count'),
  form: document.querySelector('#task-form'),
  titleInput: document.querySelector('#task-title'),
  titleError: document.querySelector('#title-error'),
  priorityInput: document.querySelector('#task-priority'),
  search: document.querySelector('#search'),
  priorityFilter: document.querySelector('#priority-filter'),
  filters: document.querySelector('#filters'),
  tasksHeading: document.querySelector('#tasks-heading'),
  list: document.querySelector('#task-list'),
  emptyState: document.querySelector('#empty-state'),
  emptyTitle: document.querySelector('#empty-title'),
  emptyMessage: document.querySelector('#empty-message'),
  clearFilters: document.querySelector('#clear-filters'),
  status: document.querySelector('#status'),
};

const state = {
  tasks: loadTasks(),
  filter: 'all',
  priorityFilter: 'all',
  query: '',
};

/* Storage: every access is guarded because browsers can block localStorage. */

function readStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function isValidTask(task) {
  return (
    task !== null &&
    typeof task === 'object' &&
    typeof task.id === 'string' &&
    typeof task.title === 'string' &&
    typeof task.completed === 'boolean'
  );
}

/* Tasks saved before priorities existed fall back to the default priority. */
function normalizeTask(task) {
  return PRIORITIES.has(task.priority) ? task : { ...task, priority: DEFAULT_PRIORITY };
}

function loadTasks() {
  try {
    const stored = JSON.parse(readStorage(TASKS_KEY));
    return Array.isArray(stored) ? stored.filter(isValidTask).map(normalizeTask) : [];
  } catch {
    return [];
  }
}

/* Saves and re-renders, then announces the change to screen readers. */
function commit(message) {
  const saved = writeStorage(TASKS_KEY, JSON.stringify(state.tasks));
  render();
  elements.status.textContent = saved
    ? message
    : `${message} It could not be saved in this browser.`;
}

/* Task actions */

function normalizeTitle(title) {
  return title.trim().replace(/\s+/g, ' ');
}

/* Returns an error message, or an empty string when the title is valid. */
function validateTitle(title) {
  if (!title) return 'Enter a task title.';
  const isDuplicate = state.tasks.some(
    (task) =>
      !task.completed && normalizeTitle(task.title).toLowerCase() === title.toLowerCase(),
  );
  return isDuplicate ? 'You already have an active task with this title.' : '';
}

function createId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function addTask(title, priority) {
  state.tasks.unshift({ id: createId(), title, priority, completed: false });
  commit(`Task added: ${title}.`);
}

function setTaskCompleted(id, completed) {
  const task = state.tasks.find((item) => item.id === id);
  if (!task) return;
  task.completed = completed;
  commit(`Task marked as ${completed ? 'completed' : 'active'}: ${task.title}.`);
}

function deleteTask(id) {
  const task = state.tasks.find((item) => item.id === id);
  if (!task) return;
  state.tasks = state.tasks.filter((item) => item.id !== id);
  commit(`Task deleted: ${task.title}.`);
}

/* Rendering */

/* Active tasks come first, then higher priority. Ties keep newest first. */
function compareTasks(a, b) {
  return (
    Number(a.completed) - Number(b.completed) ||
    PRIORITIES.get(a.priority).rank - PRIORITIES.get(b.priority).rank
  );
}

function getVisibleTasks() {
  const query = state.query.trim().toLowerCase();
  return state.tasks
    .filter((task) => {
      const matchesFilter =
        state.filter === 'all' || task.completed === (state.filter === 'completed');
      const matchesPriority =
        state.priorityFilter === 'all' || task.priority === state.priorityFilter;
      return matchesFilter && matchesPriority && task.title.toLowerCase().includes(query);
    })
    .sort(compareTasks);
}

function createTaskElement(task) {
  const item = document.createElement('li');
  item.className = 'task';
  item.classList.toggle('task--completed', task.completed);
  item.dataset.id = task.id;

  const label = document.createElement('label');
  label.className = 'task__label';

  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.className = 'task__checkbox';
  checkbox.checked = task.completed;

  // textContent keeps user input from being parsed as HTML.
  const title = document.createElement('span');
  title.className = 'task__title';
  title.textContent = task.title;

  const badge = document.createElement('span');
  badge.className = `badge badge--${task.priority}`;
  badge.textContent = PRIORITIES.get(task.priority).label;

  const deleteButton = document.createElement('button');
  deleteButton.type = 'button';
  deleteButton.className = 'button button--danger';
  deleteButton.dataset.action = 'delete';
  deleteButton.textContent = 'Delete';
  deleteButton.setAttribute('aria-label', `Delete ${task.title}`);

  label.append(checkbox, title);
  item.append(label, badge, deleteButton);
  return item;
}

function getEmptyState() {
  if (state.tasks.length === 0) {
    return ['No tasks yet', 'Add your first task using the form above.'];
  }
  if (state.query.trim() || state.priorityFilter !== 'all') {
    return ['No matching tasks', 'Try a different search or filter.'];
  }
  if (state.filter === 'active') {
    return ['No active tasks', 'Everything is completed.'];
  }
  return ['No completed tasks', 'Tasks you complete will appear here.'];
}

function renderSummary() {
  const completed = state.tasks.filter((task) => task.completed).length;
  elements.totalCount.textContent = state.tasks.length;
  elements.activeCount.textContent = state.tasks.length - completed;
  elements.completedCount.textContent = completed;
}

function render() {
  const visibleTasks = getVisibleTasks();
  renderSummary();
  elements.list.replaceChildren(...visibleTasks.map(createTaskElement));
  elements.list.hidden = visibleTasks.length === 0;
  elements.emptyState.hidden = visibleTasks.length > 0;

  if (visibleTasks.length === 0) {
    const [title, message] = getEmptyState();
    elements.emptyTitle.textContent = title;
    elements.emptyMessage.textContent = message;
    elements.clearFilters.hidden = state.tasks.length === 0;
  }

  for (const button of elements.filters.querySelectorAll('[data-filter]')) {
    button.setAttribute('aria-pressed', String(button.dataset.filter === state.filter));
  }
}

function showTitleError(message) {
  elements.titleError.textContent = message;
  elements.titleInput.setAttribute('aria-invalid', String(Boolean(message)));
}

/* Theme */

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  elements.themeToggle.setAttribute('aria-pressed', String(theme === 'dark'));
}

function getInitialTheme() {
  const stored = readStorage(THEME_KEY);
  if (stored === 'dark' || stored === 'light') return stored;
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/* Events */

elements.form.addEventListener('submit', (event) => {
  event.preventDefault();
  const title = normalizeTitle(elements.titleInput.value);
  const error = validateTitle(title);
  showTitleError(error);
  if (error) {
    elements.titleInput.focus();
    return;
  }
  addTask(title, elements.priorityInput.value);
  elements.form.reset();
  elements.titleInput.focus();
});

elements.titleInput.addEventListener('input', () => showTitleError(''));

elements.list.addEventListener('change', (event) => {
  const item = event.target.closest('.task');
  if (!item) return;
  const { id } = item.dataset;
  setTaskCompleted(id, event.target.checked);

  // Rendering replaces the list, so put keyboard focus back where it was.
  const checkbox = elements.list.querySelector(`[data-id="${CSS.escape(id)}"] input`);
  (checkbox ?? elements.tasksHeading).focus();
});

elements.list.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action="delete"]');
  if (!button) return;
  deleteTask(button.closest('.task').dataset.id);
  elements.tasksHeading.focus();
});

elements.search.addEventListener('input', () => {
  state.query = elements.search.value;
  render();
});

elements.priorityFilter.addEventListener('change', () => {
  state.priorityFilter = elements.priorityFilter.value;
  render();
});

elements.clearFilters.addEventListener('click', () => {
  state.filter = 'all';
  state.priorityFilter = 'all';
  state.query = '';
  elements.search.value = '';
  elements.priorityFilter.value = 'all';
  render();
  elements.search.focus();
});

elements.filters.addEventListener('click', (event) => {
  const button = event.target.closest('[data-filter]');
  if (!button) return;
  state.filter = button.dataset.filter;
  render();
});

elements.themeToggle.addEventListener('click', () => {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(theme);
  writeStorage(THEME_KEY, theme);
});

applyTheme(getInitialTheme());
render();
