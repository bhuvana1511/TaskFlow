
const API_BASE = 'https://taskflow-qwcl.onrender.com';

const API = `${API_BASE}/tasks`;
const ACTIVITY_API = `${API_BASE}/activities`;
const SUBTASK_API = `${API_BASE}/subtasks`;
const ATTACHMENT_API = `${API_BASE}/attachments`;
let tasks = [];
let editingId = null;
let calendarDate = new Date();

const PROFILE_KEY = 'taskflow-profile-v1';
let profilePhotoData = '';

let currentCommentsTaskId = null;
let currentSubtasksTaskId = null;
let currentAttachmentsTaskId = null;

const MAX_ATTACHMENT_SIZE = 10 * 1024 * 1024;

const ALLOWED_ATTACHMENT_EXTENSIONS = [
    'pdf', 'doc', 'docx', 'xls', 'xlsx',
    'ppt', 'pptx', 'csv', 'txt',
    'png', 'jpg', 'jpeg', 'gif', 'webp'
];


// ELEMENT HELPER

const $ = (id) => document.getElementById(id);


// DATE HELPERS

function getToday() {
    const date = new Date();

    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function normalizeDate(value) {
    if (!value) return '';

    if (typeof value === 'string') return value.slice(0, 10);

    if (value instanceof Date && !isNaN(value)) {
        return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
    }

    return '';
}

function formatDisplayDate(value) {
    const date = normalizeDate(value);

    if (!date) return 'No due date';

    const [year, month, day] = date.split('-');

    return `${day}/${month}/${year}`;
}

function isOverdue(task) {
    const dueDate = normalizeDate(task.due_date);

    return Boolean(
        dueDate &&
        dueDate < getToday() &&
        task.status !== 'Completed'
    );
}


// HTML SAFETY

function escapeHTML(value = '') {
    return String(value).replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[char]);
}


// THEME MANAGEMENT

function applyTheme(theme) {
    document.body.classList.toggle('dark-mode', theme === 'dark');

    $('themeToggle').textContent =
        theme === 'dark' ? '☀️ Light Mode' : '🌙 Dark Mode';

    localStorage.setItem('taskflow-theme', theme);
}

function setupTheme() {
    const savedTheme = localStorage.getItem('taskflow-theme') || 'light';

    applyTheme(savedTheme);

    $('themeToggle').addEventListener('click', () => {
        const newTheme = document.body.classList.contains('dark-mode')
            ? 'light'
            : 'dark';

        applyTheme(newTheme);
    });
}


// ACTIVITY HISTORY

async function loadActivities() {
    try {
        const response = await fetch(ACTIVITY_API);

        if (!response.ok) {
            throw new Error('Unable to load activities');
        }

        const activities = await response.json();

        renderActivities(activities);

    } catch (error) {
        console.error('Activity history error:', error);

        const list = $('activityList');

        if (list) {
            list.textContent = 'Unable to load activity history.';
        }
    }
}

function renderActivities(activities) {
    const list = $('activityList');

    if (!list) return;

    list.innerHTML = '';

    if (!activities.length) {
        const empty = document.createElement('p');

        empty.className = 'empty-message';
        empty.textContent = 'No activities yet.';

        list.appendChild(empty);
        return;
    }

    const icons = {
        created: '➕',
        updated: '✏️',
        deleted: '🗑️',
        moved: '↔️',
        completed: '✅'
    };

    const labels = {
        created: 'Created task',
        updated: 'Updated task',
        deleted: 'Deleted task',
        moved: 'Moved task',
        completed: 'Completed task'
    };

    activities.forEach(activity => {
        const item = document.createElement('div');
        item.className = 'activity-item';

        const icon = document.createElement('div');
        icon.className = 'activity-icon';
        icon.textContent = icons[activity.action] || '📌';

        const content = document.createElement('div');
        content.className = 'activity-content';

        const heading = document.createElement('h3');

        heading.textContent =
            `${labels[activity.action] || 'Activity'}: ${activity.task_title}`;

        const details = document.createElement('p');
        details.className = 'activity-details';
        details.textContent = activity.details || '';

        const time = document.createElement('small');
        time.className = 'activity-time';

        const date = new Date(activity.created_at);

        time.textContent = isNaN(date)
            ? ''
            : date.toLocaleString();

        content.append(heading, details, time);
        item.append(icon, content);

        list.appendChild(item);
    });
}


// CLEAR ACTIVITY HISTORY

function setupActivityHistory() {
    const clearButton = $('clearActivityBtn');

    if (!clearButton) return;

    clearButton.addEventListener('click', async () => {
        if (!confirm('Are you sure you want to clear all activity history?')) {
            return;
        }

        try {
            const response = await fetch(ACTIVITY_API, {
                method: 'DELETE'
            });

            if (!response.ok) {
                throw new Error('Unable to clear history');
            }

            await loadActivities();

            alert('Activity history cleared successfully!');

        } catch (error) {
            console.error(error);
            alert('Unable to clear activity history.');
        }
    });
}


// LOAD TASKS

async function loadTasks() {
    try {
        const response = await fetch(API);

        if (!response.ok) {
            throw new Error('Unable to load tasks');
        }

        tasks = await response.json();

        updateStatistics();
        updateCompletionProgress();
        updateProfileTaskSummary();
        updateAnalytics();

        renderTasks();
        renderCalendar();

        await loadActivities();

    } catch (error) {
        console.error('Error loading tasks:', error);

        alert('Unable to connect to the TaskFlow server. Please check your backend.');
    }
}


// DASHBOARD STATISTICS

function updateStatistics() {
    const total = tasks.length;

    const todo = tasks.filter(
        task => task.status === 'To Do'
    ).length;

    const progress = tasks.filter(
        task => task.status === 'In Progress'
    ).length;

    const completed = tasks.filter(
        task => task.status === 'Completed'
    ).length;

    const overdue = tasks.filter(
        task => isOverdue(task)
    ).length;

    $('totalTasks').textContent = total;
    $('todoTasks').textContent = todo;
    $('progressTasks').textContent = progress;
    $('completedTasks').textContent = completed;
    $('overdueTasks').textContent = overdue;

    $('todoCount').textContent = todo;
    $('progressCount').textContent = progress;
    $('completedCount').textContent = completed;
}


// TASK COMPLETION PROGRESS

function updateCompletionProgress() {
    const total = tasks.length;

    const completed = tasks.filter(
        task => task.status === 'Completed'
    ).length;

    const remaining = total - completed;

    const percentage = total === 0
        ? 0
        : Math.round((completed / total) * 100);

    $('completionPercentage').textContent = `${percentage}%`;
    $('completionBar').style.width = `${percentage}%`;

    $('completionText').textContent =
        `${completed} of ${total} tasks completed`;

    $('remainingText').textContent = `${remaining} remaining`;
}


// ANALYTICS DASHBOARD

function updateAnalytics() {
    const total = tasks.length;

    const completed = tasks.filter(
        task => task.status === 'Completed'
    ).length;

    const pending = total - completed;

    const overdue = tasks.filter(
        task => isOverdue(task)
    ).length;

    const completionRate = total === 0
        ? 0
        : Math.round((completed / total) * 100);

    if ($('analyticsTotal')) {
        $('analyticsTotal').textContent = total;
    }

    if ($('analyticsCompleted')) {
        $('analyticsCompleted').textContent = completed;
    }

    if ($('analyticsPending')) {
        $('analyticsPending').textContent = pending;
    }

    if ($('analyticsOverdue')) {
        $('analyticsOverdue').textContent = overdue;
    }

    if ($('analyticsCompletionRate')) {
        $('analyticsCompletionRate').textContent =
            `${completionRate}%`;
    }

    if ($('analyticsCompletionBar')) {
        $('analyticsCompletionBar').style.width =
            `${completionRate}%`;
    }

    const statusCounts = [
        {
            label: 'To Do',
            count: tasks.filter(task => task.status === 'To Do').length,
            className: 'todo'
        },
        {
            label: 'In Progress',
            count: tasks.filter(task => task.status === 'In Progress').length,
            className: 'progress'
        },
        {
            label: 'Completed',
            count: completed,
            className: 'completed'
        }
    ];

    renderAnalyticsBars('statusChart', statusCounts, total);

    const priorityCounts = [
        {
            label: 'High Priority',
            count: tasks.filter(task => task.priority === 'High').length,
            className: 'high'
        },
        {
            label: 'Medium Priority',
            count: tasks.filter(task => task.priority === 'Medium').length,
            className: 'medium'
        },
        {
            label: 'Low Priority',
            count: tasks.filter(task => task.priority === 'Low').length,
            className: 'low'
        }
    ];

    renderAnalyticsBars('priorityChart', priorityCounts, total);

    renderWeeklyAnalytics();

    const insight = $('productivityInsight');

    if (insight) {
        if (total === 0) {
            insight.textContent =
                'Add your first task to start tracking your productivity.';
        } else {
            insight.textContent =
                `You have completed ${completed} out of ${total} tasks ` +
                `(${completionRate}%). You have ${pending} pending tasks ` +
                `and ${overdue} overdue tasks.`;
        }
    }
}


// ANALYTICS HORIZONTAL BARS

function renderAnalyticsBars(containerId, items, total) {
    const container = $(containerId);

    if (!container) return;

    container.innerHTML = '';

    if (total === 0) {
        const empty = document.createElement('p');

        empty.className = 'empty-message';
        empty.textContent = 'No task data available yet.';

        container.appendChild(empty);
        return;
    }

    items.forEach(item => {
        const row = document.createElement('div');
        row.className = 'analytics-bar-row';

        const info = document.createElement('div');
        info.className = 'analytics-bar-info';

        const label = document.createElement('span');
        label.className = 'analytics-bar-label';
        label.textContent = item.label;

        const count = document.createElement('span');
        count.className = 'analytics-bar-count';
        count.textContent = item.count;

        info.append(label, count);

        const track = document.createElement('div');
        track.className = 'analytics-bar-track';

        const fill = document.createElement('div');
        fill.className = `analytics-bar-fill ${item.className}`;

        const percentage = (item.count / total) * 100;

        fill.style.width = `${percentage}%`;

        track.appendChild(fill);
        row.append(info, track);

        container.appendChild(row);
    });
}


// WEEKLY PRODUCTIVITY CHART

function renderWeeklyAnalytics() {
    const container = $('weeklyChart');

    if (!container) return;

    container.innerHTML = '';

    const days = [];

    for (let i = 6; i >= 0; i--) {
        const date = new Date();

        date.setHours(0, 0, 0, 0);
        date.setDate(date.getDate() - i);

        const dateKey =
            `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

        days.push({
            date: dateKey,
            label: date.toLocaleDateString('en-US', {
                weekday: 'short'
            }),
            count: 0
        });
    }

    tasks.forEach(task => {
        if (!task.created_at) return;

        const createdDate = new Date(
            String(task.created_at).replace(' ', 'T')
        );

        if (isNaN(createdDate)) return;

        const dateKey =
            `${createdDate.getFullYear()}-${String(createdDate.getMonth() + 1).padStart(2, '0')}-${String(createdDate.getDate()).padStart(2, '0')}`;

        const matchingDay = days.find(
            day => day.date === dateKey
        );

        if (matchingDay) {
            matchingDay.count++;
        }
    });

    const maximum = Math.max(
        ...days.map(day => day.count),
        1
    );

    const hasData = days.some(day => day.count > 0);

    if (!hasData) {
        const empty = document.createElement('p');

        empty.className = 'empty-message';
        empty.textContent =
            'No task creation data available for the last seven days.';

        container.appendChild(empty);
        return;
    }

    days.forEach(day => {
        const column = document.createElement('div');
        column.className = 'weekly-bar-column';

        const count = document.createElement('span');
        count.className = 'weekly-bar-count';
        count.textContent = day.count;

        const track = document.createElement('div');
        track.className = 'weekly-bar-track';

        const bar = document.createElement('div');
        bar.className = 'weekly-bar';

        const height = (day.count / maximum) * 100;

        bar.style.height = `${height}%`;

        const label = document.createElement('span');
        label.className = 'weekly-bar-label';
        label.textContent = day.label;

        track.appendChild(bar);
        column.append(count, track, label);

        container.appendChild(column);
    });
}


// REFRESH ANALYTICS

function setupAnalytics() {
    const refreshButton = $('refreshAnalytics');

    if (!refreshButton) return;

    refreshButton.addEventListener('click', async () => {
        refreshButton.disabled = true;
        refreshButton.textContent = 'Refreshing...';

        await loadTasks();

        refreshButton.disabled = false;
        refreshButton.textContent = '↻ Refresh Analytics';
    });
}


// SEARCH AND FILTER

function getFilteredTasks() {
    const search = $('searchInput').value.toLowerCase().trim();
    const priority = $('filterPriority').value;

    return tasks.filter(task => {
        const matchesSearch =
            (task.title || '').toLowerCase().includes(search) ||
            (task.description || '').toLowerCase().includes(search);

        const matchesPriority =
            priority === 'All' || task.priority === priority;

        return matchesSearch && matchesPriority;
    });
}


// RENDER TASKS

function renderTasks() {
    const todoList = $('todoList');
    const progressList = $('progressList');
    const completedList = $('completedList');

    todoList.innerHTML = '';
    progressList.innerHTML = '';
    completedList.innerHTML = '';

    getFilteredTasks().forEach(task => {
        const card = createTaskCard(task);

        if (task.status === 'To Do') {
            todoList.appendChild(card);
        } else if (task.status === 'In Progress') {
            progressList.appendChild(card);
        } else if (task.status === 'Completed') {
            completedList.appendChild(card);
        }
    });

    [todoList, progressList, completedList].forEach(list => {
        if (!list.children.length) {
            list.innerHTML = '<p class="empty-message">No tasks here</p>';
        }
    });
}


// CREATE TASK CARD

function createTaskCard(task) {
    const card = document.createElement('div');

    const overdue = isOverdue(task);

    card.className = `task-card ${overdue ? 'overdue-card' : ''}`;
    card.draggable = true;
    card.dataset.id = task.id;

    const title = escapeHTML(task.title || '');
    const description = escapeHTML(task.description || '');
    const priority = escapeHTML(task.priority || 'Medium');
    const status = escapeHTML(task.status || 'To Do');

    const dueDate = normalizeDate(task.due_date);

    card.innerHTML = `
        <h3>${title}</h3>

        <p>${description || 'No description provided'}</p>

        <div class="task-meta">
            <span class="priority ${priority}">${priority} Priority</span>
            <span class="status-label">${status}</span>
            ${overdue ? '<span class="overdue-label">⚠ Overdue</span>' : ''}
        </div>

        <div class="due-date ${overdue ? 'overdue-date' : ''}">
            ${dueDate
                ? `Due: ${formatDisplayDate(dueDate)}${overdue ? ' — Past deadline' : ''}`
                : 'No due date'}
        </div>

        <div class="task-actions">
            <button type="button" class="edit-btn">Edit</button>
            <button type="button" class="comments-btn">💬 Comments</button>
            <button type="button" class="checklist-btn">☑️ Checklist</button>
            <button type="button" class="attachments-btn">📎 Attachments</button>
            <button type="button" class="delete-btn">Delete</button>
        </div>
    `;

    card.querySelector('.edit-btn').addEventListener('click', () => {
        editTask(task.id);
    });

    card.querySelector('.comments-btn').addEventListener('click', () => {
        openComments(task.id);
    });

    card.querySelector('.checklist-btn').addEventListener('click', () => {
        openSubtasks(task.id);
    });

    card.querySelector('.attachments-btn').addEventListener('click', () => {
        openAttachments(task.id);
    });

    card.querySelector('.delete-btn').addEventListener('click', () => {
        deleteTask(task.id);
    });

    return card;
}


// DRAG AND DROP

function setupDragAndDrop() {
    document.querySelectorAll('.task-list').forEach(list => {
        list.addEventListener('dragstart', event => {
            const card = event.target.closest('.task-card');

            if (!card) return;

            event.dataTransfer.setData('text/plain', card.dataset.id);
            event.dataTransfer.effectAllowed = 'move';

            card.classList.add('dragging');
        });

        list.addEventListener('dragend', event => {
            const card = event.target.closest('.task-card');

            if (card) {
                card.classList.remove('dragging');
            }

            document.querySelectorAll('.column').forEach(column => {
                column.classList.remove('drag-over');
            });
        });
    });

    document.querySelectorAll('.column').forEach(column => {
        column.addEventListener('dragover', event => {
            event.preventDefault();
            column.classList.add('drag-over');
        });

        column.addEventListener('dragleave', event => {
            if (!column.contains(event.relatedTarget)) {
                column.classList.remove('drag-over');
            }
        });

        column.addEventListener('drop', async event => {
            event.preventDefault();

            column.classList.remove('drag-over');

            const taskId = event.dataTransfer.getData('text/plain');
            const newStatus = column.dataset.status;

            if (taskId && newStatus) {
                await updateTaskStatus(taskId, newStatus);
            }
        });
    });
}


// UPDATE TASK STATUS

async function updateTaskStatus(id, status) {
    const task = tasks.find(
        item => String(item.id) === String(id)
    );

    if (!task || task.status === status) return;

    try {
        const response = await fetch(`${API}/${id}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                title: task.title,
                description: task.description,
                priority: task.priority,
                status,
                due_date: normalizeDate(task.due_date) || null
            })
        });

        if (!response.ok) {
            throw new Error('Unable to update task status');
        }

        await loadTasks();

    } catch (error) {
        console.error(error);
        alert('Could not move the task. Please try again.');
    }
}


// CALENDAR

function renderCalendar() {
    const grid = $('calendarGrid');

    grid.innerHTML = '';

    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();

    $('calendarMonth').textContent =
        calendarDate.toLocaleString('default', {
            month: 'long'
        }) + ` ${year}`;

    ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].forEach(day => {
        const heading = document.createElement('div');

        heading.className = 'calendar-day calendar-day-name';
        heading.textContent = day;

        grid.appendChild(heading);
    });

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    for (let i = 0; i < firstDay; i++) {
        const empty = document.createElement('div');

        empty.className = 'calendar-day empty';

        grid.appendChild(empty);
    }

    for (let day = 1; day <= daysInMonth; day++) {
        const cell = document.createElement('div');

        cell.className = 'calendar-day';

        const dateString =
            `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

        if (dateString === getToday()) {
            cell.classList.add('today');
        }

        const dateLabel = document.createElement('div');

        dateLabel.className = 'calendar-date';
        dateLabel.textContent = day;

        cell.appendChild(dateLabel);

        tasks.filter(
            task => normalizeDate(task.due_date) === dateString
        ).forEach(task => {
            const taskLabel = document.createElement('div');

            taskLabel.className = 'calendar-task';

            if (isOverdue(task)) {
                taskLabel.classList.add('overdue');
            }

            taskLabel.textContent = task.title;
            taskLabel.title = task.title;

            cell.appendChild(taskLabel);
        });

        grid.appendChild(cell);
    }
}


// CALENDAR NAVIGATION

$('prevMonth').addEventListener('click', () => {
    calendarDate.setMonth(calendarDate.getMonth() - 1);
    renderCalendar();
});

$('nextMonth').addEventListener('click', () => {
    calendarDate.setMonth(calendarDate.getMonth() + 1);
    renderCalendar();
});


// TASK MODAL

function openModal() {
    $('taskModal').classList.add('show');
}

function closeModal() {
    $('taskModal').classList.remove('show');

    $('taskForm').reset();

    editingId = null;

    $('formTitle').textContent = 'Add New Task';
}

$('addTaskBtn').addEventListener('click', () => {
    closeModal();

    $('formTitle').textContent = 'Add New Task';

    openModal();
});

$('closeModal').addEventListener('click', closeModal);
$('cancelBtn').addEventListener('click', closeModal);

$('taskModal').addEventListener('click', event => {
    if (event.target === $('taskModal')) {
        closeModal();
    }
});


// EDIT TASK

function editTask(id) {
    const task = tasks.find(
        item => String(item.id) === String(id)
    );

    if (!task) return;

    editingId = id;

    $('formTitle').textContent = 'Edit Task';

    $('title').value = task.title || '';
    $('description').value = task.description || '';
    $('priority').value = task.priority || 'Medium';
    $('status').value = task.status || 'To Do';
    $('dueDate').value = normalizeDate(task.due_date);

    openModal();
}


// SAVE TASK

$('taskForm').addEventListener('submit', async event => {
    event.preventDefault();

    const taskData = {
        title: $('title').value.trim(),
        description: $('description').value.trim(),
        priority: $('priority').value,
        status: $('status').value,
        due_date: $('dueDate').value || null
    };

    if (!taskData.title) {
        alert('Please enter a task title.');
        return;
    }

    try {
        const url = editingId
            ? `${API}/${editingId}`
            : API;

        const method = editingId ? 'PUT' : 'POST';

        const response = await fetch(url, {
            method,
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(taskData)
        });

        if (!response.ok) {
            throw new Error('Unable to save task');
        }

        closeModal();

        await loadTasks();

    } catch (error) {
        console.error(error);

        alert('Unable to save the task. Please try again.');
    }
});


// DELETE TASK

async function deleteTask(id) {
    if (!confirm('Are you sure you want to delete this task?')) {
        return;
    }

    try {
        const response = await fetch(`${API}/${id}`, {
            method: 'DELETE'
        });

        if (!response.ok) {
            throw new Error('Unable to delete task');
        }

        await loadTasks();

    } catch (error) {
        console.error(error);

        alert('Unable to delete the task. Please try again.');
    }
}


// SEARCH AND FILTER

$('searchInput').addEventListener('input', renderTasks);
$('filterPriority').addEventListener('change', renderTasks);


// TASK COMMENTS

async function openComments(taskId) {
    const task = tasks.find(
        item => String(item.id) === String(taskId)
    );

    if (!task) return;

    currentCommentsTaskId = taskId;

    $('commentsTaskTitle').textContent = task.title;
    $('commentInput').value = '';
    $('commentCharCount').textContent = '0 / 1000';
    $('commentMessage').textContent = '';

    $('commentsModal').classList.add('show');

    await loadComments(taskId);
}

function closeComments() {
    $('commentsModal').classList.remove('show');

    currentCommentsTaskId = null;

    $('commentForm').reset();
    $('commentMessage').textContent = '';
    $('commentCharCount').textContent = '0 / 1000';
}

$('closeComments').addEventListener('click', closeComments);

$('commentsModal').addEventListener('click', event => {
    if (event.target === $('commentsModal')) {
        closeComments();
    }
});

async function loadComments(taskId) {
    const list = $('commentsList');

    list.innerHTML =
        '<p class="empty-message">Loading comments...</p>';

    try {
        const response = await fetch(
            `${API}/${taskId}/comments`
        );

        if (!response.ok) {
            throw new Error('Unable to load comments');
        }

        const comments = await response.json();

        if (String(currentCommentsTaskId) !== String(taskId)) {
            return;
        }

        renderComments(comments);

    } catch (error) {
        console.error('Comments loading error:', error);

        if (String(currentCommentsTaskId) === String(taskId)) {
            list.textContent =
                'Unable to load comments. Please try again.';
        }
    }
}

function renderComments(comments) {
    const list = $('commentsList');

    list.innerHTML = '';

    if (!comments.length) {
        const empty = document.createElement('p');

        empty.className = 'empty-message';
        empty.textContent =
            'No comments yet. Be the first to comment!';

        list.appendChild(empty);
        return;
    }

    comments.forEach(comment => {
        const item = document.createElement('div');
        item.className = 'comment-item';

        const avatar = document.createElement('div');
        avatar.className = 'comment-avatar';

        const profile = getSavedProfile();

        avatar.textContent = profile.name
            ? profile.name.charAt(0).toUpperCase()
            : '👤';

        const body = document.createElement('div');
        body.className = 'comment-body';

        const text = document.createElement('p');

        text.className = 'comment-text';
        text.textContent = comment.comment;

        const time = document.createElement('small');
        time.className = 'comment-time';

        const date = new Date(comment.created_at);

        time.textContent = isNaN(date)
            ? ''
            : date.toLocaleString();

        body.append(text, time);

        const deleteButton = document.createElement('button');

        deleteButton.type = 'button';
        deleteButton.className = 'comment-delete';
        deleteButton.textContent = 'Delete';

        deleteButton.addEventListener('click', () => {
            deleteComment(comment.id);
        });

        item.append(avatar, body, deleteButton);

        list.appendChild(item);
    });
}

$('commentForm').addEventListener('submit', async event => {
    event.preventDefault();

    if (!currentCommentsTaskId) return;

    const comment = $('commentInput').value.trim();

    if (!comment) {
        $('commentMessage').textContent =
            'Please write a comment.';

        return;
    }

    const button = $('addCommentBtn');

    button.disabled = true;
    button.textContent = 'Adding...';

    try {
        const response = await fetch(
            `${API}/${currentCommentsTaskId}/comments`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ comment })
            }
        );

        if (!response.ok) {
            throw new Error('Unable to add comment');
        }

        $('commentInput').value = '';
        $('commentCharCount').textContent = '0 / 1000';

        $('commentMessage').textContent =
            'Comment added successfully!';

        await loadComments(currentCommentsTaskId);

    } catch (error) {
        console.error('Add comment error:', error);

        $('commentMessage').textContent =
            'Unable to add comment. Please try again.';

    } finally {
        button.disabled = false;
        button.textContent = '+ Add Comment';
    }
});

async function deleteComment(commentId) {
    if (!confirm('Are you sure you want to delete this comment?')) {
        return;
    }

    if (!currentCommentsTaskId) return;

    try {
        const response = await fetch(
            `${API_BASE}/comments/${commentId}`,
            {
                method: 'DELETE'
            }
        );

        if (!response.ok) {
            throw new Error('Unable to delete comment');
        }

        await loadComments(currentCommentsTaskId);

        $('commentMessage').textContent =
            'Comment deleted successfully!';

    } catch (error) {
        console.error('Delete comment error:', error);

        $('commentMessage').textContent =
            'Unable to delete comment. Please try again.';
    }
}

$('commentInput').addEventListener('input', () => {
    const length = $('commentInput').value.length;

    $('commentCharCount').textContent = `${length} / 1000`;
});


// SUBTASKS AND CHECKLISTS

async function openSubtasks(taskId) {
    const task = tasks.find(
        item => String(item.id) === String(taskId)
    );

    if (!task) return;

    currentSubtasksTaskId = taskId;

    $('subtasksTaskTitle').textContent = task.title;
    $('subtaskInput').value = '';
    $('subtaskMessage').textContent = '';

    $('subtasksModal').classList.add('show');

    await loadSubtasks(taskId);
}

function closeSubtasks() {
    $('subtasksModal').classList.remove('show');

    currentSubtasksTaskId = null;

    $('subtaskForm').reset();
    $('subtaskMessage').textContent = '';

    $('subtasksList').innerHTML =
        '<p class="empty-message">No checklist items yet. Add your first subtask!</p>';

    $('subtasksProgressText').textContent = '0 / 0 completed';
    $('subtasksProgressBar').style.width = '0%';
}

$('closeSubtasks').addEventListener('click', closeSubtasks);

$('closeSubtasksBottom').addEventListener('click', closeSubtasks);

$('subtasksModal').addEventListener('click', event => {
    if (event.target === $('subtasksModal')) {
        closeSubtasks();
    }
});

async function loadSubtasks(taskId) {
    const list = $('subtasksList');

    list.innerHTML =
        '<p class="empty-message">Loading checklist...</p>';

    try {
        const response = await fetch(
            `${API}/${taskId}/subtasks`
        );

        if (!response.ok) {
            throw new Error('Unable to load checklist');
        }

        const subtasks = await response.json();

        if (String(currentSubtasksTaskId) !== String(taskId)) {
            return;
        }

        renderSubtasks(subtasks);

    } catch (error) {
        console.error('Checklist loading error:', error);

        if (String(currentSubtasksTaskId) === String(taskId)) {
            list.textContent =
                'Unable to load checklist. Please try again.';
        }
    }
}

function isSubtaskCompleted(subtask) {
    return (
        subtask.is_completed === true ||
        subtask.is_completed === 1 ||
        subtask.is_completed === '1'
    );
}

function renderSubtasks(subtasks) {
    const list = $('subtasksList');

    list.innerHTML = '';

    const completedCount = subtasks.filter(
        subtask => isSubtaskCompleted(subtask)
    ).length;

    const total = subtasks.length;

    const percentage = total === 0
        ? 0
        : Math.round((completedCount / total) * 100);

    $('subtasksProgressText').textContent =
        `${completedCount} / ${total} completed`;

    $('subtasksProgressBar').style.width =
        `${percentage}%`;

    if (total === 0) {
        const empty = document.createElement('p');

        empty.className = 'empty-message';
        empty.textContent =
            'No checklist items yet. Add your first subtask!';

        list.appendChild(empty);
        return;
    }

    subtasks.forEach(subtask => {
        const completed = isSubtaskCompleted(subtask);

        const item = document.createElement('div');

        item.className = `subtask-item ${completed ? 'completed' : ''}`;
        item.dataset.id = subtask.id;

        const checkbox = document.createElement('input');

        checkbox.type = 'checkbox';
        checkbox.className = 'subtask-checkbox';
        checkbox.checked = completed;
        checkbox.setAttribute(
            'aria-label',
            `Mark ${subtask.title} as ${completed ? 'incomplete' : 'completed'}`
        );

        checkbox.addEventListener('change', () => {
            toggleSubtask(subtask.id, checkbox.checked);
        });

        const title = document.createElement('span');

        title.className = 'subtask-title';
        title.textContent = subtask.title;

        const actions = document.createElement('div');

        actions.className = 'subtask-actions';

        const editButton = document.createElement('button');

        editButton.type = 'button';
        editButton.textContent = '✏️';
        editButton.title = 'Edit checklist item';

        editButton.addEventListener('click', () => {
            editSubtask(subtask);
        });

        const deleteButton = document.createElement('button');

        deleteButton.type = 'button';
        deleteButton.className = 'subtask-delete';
        deleteButton.textContent = '🗑️';
        deleteButton.title = 'Delete checklist item';

        deleteButton.addEventListener('click', () => {
            deleteSubtask(subtask.id);
        });

        actions.append(editButton, deleteButton);

        item.append(checkbox, title, actions);

        list.appendChild(item);
    });
}

$('subtaskForm').addEventListener('submit', async event => {
    event.preventDefault();

    if (!currentSubtasksTaskId) return;

    const title = $('subtaskInput').value.trim();

    if (!title) {
        $('subtaskMessage').textContent =
            'Please enter a checklist item.';

        return;
    }

    const button = $('addSubtaskBtn');

    button.disabled = true;
    button.textContent = 'Adding...';

    try {
        const taskId = currentSubtasksTaskId;

        const response = await fetch(
            `${API}/${taskId}/subtasks`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ title })
            }
        );

        if (!response.ok) {
            throw new Error('Unable to add checklist item');
        }

        $('subtaskInput').value = '';
        $('subtaskMessage').textContent = '';

        await loadSubtasks(taskId);
        await loadActivities();

    } catch (error) {
        console.error('Add subtask error:', error);

        $('subtaskMessage').textContent =
            'Unable to add checklist item. Please try again.';

    } finally {
        button.disabled = false;
        button.textContent = '+ Add';
    }
});

async function toggleSubtask(subtaskId, isCompleted) {
    if (!currentSubtasksTaskId) return;

    const taskId = currentSubtasksTaskId;

    try {
        const response = await fetch(
            `${SUBTASK_API}/${subtaskId}`,
            {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    is_completed: isCompleted
                })
            }
        );

        if (!response.ok) {
            throw new Error('Unable to update checklist item');
        }

        await loadSubtasks(taskId);
        await loadActivities();

    } catch (error) {
        console.error('Toggle subtask error:', error);

        $('subtaskMessage').textContent =
            'Unable to update checklist item. Please try again.';

        await loadSubtasks(taskId);
    }
}

async function editSubtask(subtask) {
    const updatedTitle = prompt(
        'Edit checklist item:',
        subtask.title
    );

    if (updatedTitle === null) return;

    const title = updatedTitle.trim();

    if (!title) {
        alert('Checklist item cannot be empty.');
        return;
    }

    if (title === subtask.title) return;

    try {
        const response = await fetch(
            `${SUBTASK_API}/${subtask.id}`,
            {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ title })
            }
        );

        if (!response.ok) {
            throw new Error('Unable to edit checklist item');
        }

        await loadSubtasks(currentSubtasksTaskId);
        await loadActivities();

    } catch (error) {
        console.error('Edit subtask error:', error);

        $('subtaskMessage').textContent =
            'Unable to edit checklist item. Please try again.';
    }
}

async function deleteSubtask(subtaskId) {
    if (!confirm('Are you sure you want to delete this checklist item?')) {
        return;
    }

    if (!currentSubtasksTaskId) return;

    const taskId = currentSubtasksTaskId;

    try {
        const response = await fetch(
            `${SUBTASK_API}/${subtaskId}`,
            {
                method: 'DELETE'
            }
        );

        if (!response.ok) {
            throw new Error('Unable to delete checklist item');
        }

        await loadSubtasks(taskId);
        await loadActivities();

    } catch (error) {
        console.error('Delete subtask error:', error);

        $('subtaskMessage').textContent =
            'Unable to delete checklist item. Please try again.';
    }
}


// FILE ATTACHMENTS

async function openAttachments(taskId) {
    const task = tasks.find(
        item => String(item.id) === String(taskId)
    );

    if (!task) return;

    currentAttachmentsTaskId = taskId;

    $('attachmentsTaskTitle').textContent = task.title;
    $('attachmentMessage').textContent = '';
    $('attachmentInput').value = '';

    $('attachmentsModal').classList.add('show');

    await loadAttachments(taskId);
}

function closeAttachments() {
    $('attachmentsModal').classList.remove('show');

    currentAttachmentsTaskId = null;

    $('attachmentInput').value = '';
    $('attachmentMessage').textContent = '';

    $('attachmentList').innerHTML =
        '<p class="empty-message">No attachments yet. Upload your first file!</p>';

    $('attachmentCount').textContent = '0 files';
}

$('closeAttachments').addEventListener('click', closeAttachments);

$('closeAttachmentsBottom').addEventListener('click', closeAttachments);

$('attachmentsModal').addEventListener('click', event => {
    if (event.target === $('attachmentsModal')) {
        closeAttachments();
    }
});


// LOAD ATTACHMENTS

async function loadAttachments(taskId) {
    const list = $('attachmentList');

    list.innerHTML =
        '<p class="empty-message">Loading attachments...</p>';

    try {
        const response = await fetch(
            `${API}/${taskId}/attachments`
        );

        if (!response.ok) {
            throw new Error('Unable to load attachments');
        }

        const attachments = await response.json();

        if (String(currentAttachmentsTaskId) !== String(taskId)) {
            return;
        }

        renderAttachments(attachments);

    } catch (error) {
        console.error('Attachment loading error:', error);

        if (String(currentAttachmentsTaskId) === String(taskId)) {
            list.textContent =
                'Unable to load attachments. Please try again.';
        }
    }
}


// FILE SIZE FORMAT

function formatFileSize(bytes) {
    if (!bytes) return '0 Bytes';

    const units = ['Bytes', 'KB', 'MB', 'GB'];

    const index = Math.floor(
        Math.log(bytes) / Math.log(1024)
    );

    const size = bytes / Math.pow(1024, index);

    return `${size.toFixed(index === 0 ? 0 : 2)} ${units[index]}`;
}


// FILE ICON

function getAttachmentIcon(filename) {
    const extension = filename.split('.').pop().toLowerCase();

    const icons = {
        pdf: '📕',
        doc: '📘',
        docx: '📘',
        xls: '📗',
        xlsx: '📗',
        ppt: '📙',
        pptx: '📙',
        csv: '📊',
        txt: '📄',
        png: '🖼️',
        jpg: '🖼️',
        jpeg: '🖼️',
        gif: '🖼️',
        webp: '🖼️'
    };

    return icons[extension] || '📎';
}


// RENDER ATTACHMENTS

function renderAttachments(attachments) {
    const list = $('attachmentList');

    list.innerHTML = '';

    $('attachmentCount').textContent =
        `${attachments.length} ${attachments.length === 1 ? 'file' : 'files'}`;

    if (!attachments.length) {
        const empty = document.createElement('p');

        empty.className = 'empty-message';
        empty.textContent =
            'No attachments yet. Upload your first file!';

        list.appendChild(empty);
        return;
    }

    attachments.forEach(attachment => {
        const item = document.createElement('div');

        item.className = 'attachment-item';

        const info = document.createElement('div');

        info.className = 'attachment-info';

        const icon = document.createElement('span');

        icon.className = 'attachment-icon';
        icon.textContent = getAttachmentIcon(
            attachment.original_name
        );

        const details = document.createElement('div');

        details.className = 'attachment-details';

        const name = document.createElement('strong');

        name.textContent = attachment.original_name;
        name.title = attachment.original_name;

        const size = document.createElement('small');

        size.textContent = formatFileSize(
            attachment.file_size
        );

        details.append(name, size);
        info.append(icon, details);

        const actions = document.createElement('div');

        actions.className = 'attachment-actions';

        const previewButton = document.createElement('button');

        previewButton.type = 'button';
        previewButton.textContent = '👁️';
        previewButton.title = 'Preview file';

        previewButton.addEventListener('click', () => {
            previewAttachment(attachment.id);
        });

        const downloadButton = document.createElement('button');

        downloadButton.type = 'button';
        downloadButton.textContent = '⬇️';
        downloadButton.title = 'Download file';

        downloadButton.addEventListener('click', () => {
            downloadAttachment(attachment.id);
        });

        const deleteButton = document.createElement('button');

        deleteButton.type = 'button';
        deleteButton.textContent = '🗑️';
        deleteButton.className = 'attachment-delete';
        deleteButton.title = 'Delete attachment';

        deleteButton.addEventListener('click', () => {
            deleteAttachment(attachment.id);
        });

        actions.append(
            previewButton,
            downloadButton,
            deleteButton
        );

        item.append(info, actions);

        list.appendChild(item);
    });
}


// UPLOAD ATTACHMENT

async function uploadAttachment(file) {
    if (!currentAttachmentsTaskId || !file) return;

    const extension = file.name.split('.').pop().toLowerCase();

    if (!ALLOWED_ATTACHMENT_EXTENSIONS.includes(extension)) {
        $('attachmentMessage').textContent =
            'This file type is not supported.';

        return;
    }

    if (file.size > MAX_ATTACHMENT_SIZE) {
        $('attachmentMessage').textContent =
            'File size must be 10 MB or less.';

        return;
    }

    const taskId = currentAttachmentsTaskId;

    const formData = new FormData();

    formData.append('file', file);

    const browseButton = $('attachmentBrowseBtn');

    browseButton.disabled = true;
    browseButton.textContent = 'Uploading...';

    $('attachmentMessage').textContent = 'Uploading your file...';

    try {
        const response = await fetch(
            `${API}/${taskId}/attachments`,
            {
                method: 'POST',
                body: formData
            }
        );

        const result = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(
                result.error || result.message || 'Unable to upload file'
            );
        }

        $('attachmentMessage').textContent =
            'File uploaded successfully!';

        await loadAttachments(taskId);
        await loadActivities();

    } catch (error) {
        console.error('Attachment upload error:', error);

        $('attachmentMessage').textContent =
            error.message || 'Unable to upload file. Please try again.';

    } finally {
        browseButton.disabled = false;
        browseButton.textContent = '📁 Choose Files';

        $('attachmentInput').value = '';
    }
}


// BROWSE FILES

$('attachmentBrowseBtn').addEventListener('click', event => {
    event.stopPropagation();

    $('attachmentInput').click();
});

$('attachmentDropZone').addEventListener('click', event => {
    if (event.target.closest('#attachmentBrowseBtn')) return;

    $('attachmentInput').click();
});

$('attachmentDropZone').addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();

        $('attachmentInput').click();
    }
});

$('attachmentInput').addEventListener('change', event => {
    const file = event.target.files[0];

    if (file) {
        uploadAttachment(file);
    }
});


// DRAG AND DROP FILE UPLOAD

const attachmentDropZone = $('attachmentDropZone');

['dragenter', 'dragover'].forEach(eventName => {
    attachmentDropZone.addEventListener(eventName, event => {
        event.preventDefault();

        attachmentDropZone.classList.add('drag-active');
    });
});

['dragleave', 'drop'].forEach(eventName => {
    attachmentDropZone.addEventListener(eventName, event => {
        event.preventDefault();

        attachmentDropZone.classList.remove('drag-active');
    });
});

attachmentDropZone.addEventListener('drop', event => {
    const file = event.dataTransfer.files[0];

    if (file) {
        uploadAttachment(file);
    }
});


// PREVIEW ATTACHMENT

function previewAttachment(attachmentId) {
    const url = `${ATTACHMENT_API}/${attachmentId}/view`;

    window.open(url, '_blank', 'noopener');
}


// DOWNLOAD ATTACHMENT

function downloadAttachment(attachmentId) {
    const url = `${ATTACHMENT_API}/${attachmentId}/download`;

    const link = document.createElement('a');

    link.href = url;
    link.download = '';

    document.body.appendChild(link);

    link.click();

    link.remove();
}


// DELETE ATTACHMENT

async function deleteAttachment(attachmentId) {
    if (!confirm('Are you sure you want to delete this attachment?')) {
        return;
    }

    if (!currentAttachmentsTaskId) return;

    const taskId = currentAttachmentsTaskId;

    try {
        const response = await fetch(
            `${ATTACHMENT_API}/${attachmentId}`,
            {
                method: 'DELETE'
            }
        );

        if (!response.ok) {
            throw new Error('Unable to delete attachment');
        }

        $('attachmentMessage').textContent =
            'Attachment deleted successfully!';

        await loadAttachments(taskId);
        await loadActivities();

    } catch (error) {
        console.error('Delete attachment error:', error);

        $('attachmentMessage').textContent =
            'Unable to delete attachment. Please try again.';
    }
}


// USER PROFILE

function getSavedProfile() {
    try {
        return JSON.parse(
            localStorage.getItem(PROFILE_KEY)
        ) || {};

    } catch (error) {
        console.error('Unable to read profile:', error);
        return {};
    }
}

function renderProfilePhoto(photo) {
    const avatar = $('profileAvatar');

    avatar.innerHTML = '';

    if (photo) {
        const img = document.createElement('img');

        img.src = photo;
        img.alt = 'Profile photo';

        avatar.appendChild(img);

    } else {
        avatar.textContent = '👤';
    }
}

function updateProfileButton(name) {
    $('profileToggle').textContent = name
        ? `👤 ${name}`
        : '👤 My Profile';
}

function loadProfileForm() {
    const profile = getSavedProfile();

    $('profileName').value = profile.name || '';
    $('profileEmail').value = profile.email || '';
    $('profileJob').value = profile.job || '';
    $('profilePhone').value = profile.phone || '';
    $('profileBio').value = profile.bio || '';

    profilePhotoData = profile.photo || '';

    renderProfilePhoto(profilePhotoData);

    updateProfileButton(profile.name || '');

    $('profileMessage').textContent = '';

    updateProfileTaskSummary();
}

function openProfile() {
    loadProfileForm();

    $('profileModal').classList.add('show');
}

function closeProfile() {
    $('profileModal').classList.remove('show');

    $('profileForm').reset();

    const profile = getSavedProfile();

    profilePhotoData = profile.photo || '';

    renderProfilePhoto(profilePhotoData);
}

function updateProfileTaskSummary() {
    const total = tasks.length;

    const completed = tasks.filter(
        task => task.status === 'Completed'
    ).length;

    $('profileTotal').textContent = total;
    $('profileCompleted').textContent = completed;
    $('profilePending').textContent = total - completed;
}

function setupProfilePhoto() {
    $('profilePhoto').addEventListener('change', event => {
        const file = event.target.files[0];

        if (!file) return;

        const allowedTypes = [
            'image/jpeg',
            'image/png',
            'image/webp'
        ];

        if (!allowedTypes.includes(file.type)) {
            alert('Please select a JPG, PNG or WebP image.');

            event.target.value = '';

            return;
        }

        if (file.size > 1024 * 1024) {
            alert('Please choose an image smaller than 1 MB.');

            event.target.value = '';

            return;
        }

        const reader = new FileReader();

        reader.onload = () => {
            profilePhotoData = reader.result;

            renderProfilePhoto(profilePhotoData);
        };

        reader.onerror = () => {
            alert('Unable to read this image. Please try another one.');
        };

        reader.readAsDataURL(file);
    });
}

function setupProfile() {
    $('profileToggle').addEventListener('click', openProfile);

    $('closeProfile').addEventListener('click', closeProfile);
    $('cancelProfile').addEventListener('click', closeProfile);

    $('profileModal').addEventListener('click', event => {
        if (event.target === $('profileModal')) {
            closeProfile();
        }
    });

    setupProfilePhoto();

    $('removePhoto').addEventListener('click', () => {
        profilePhotoData = '';

        $('profilePhoto').value = '';

        renderProfilePhoto('');
    });

    $('profileForm').addEventListener('submit', event => {
        event.preventDefault();

        const profile = {
            name: $('profileName').value.trim(),
            email: $('profileEmail').value.trim(),
            job: $('profileJob').value.trim(),
            phone: $('profilePhone').value.trim(),
            bio: $('profileBio').value.trim(),
            photo: profilePhotoData
        };

        if (!profile.name) {
            $('profileMessage').textContent =
                'Please enter your name.';

            return;
        }

        try {
            localStorage.setItem(
                PROFILE_KEY,
                JSON.stringify(profile)
            );

            updateProfileButton(profile.name);

            $('profileMessage').textContent =
                'Profile saved successfully!';

            setTimeout(() => {
                $('profileModal').classList.remove('show');
            }, 900);

        } catch (error) {
            console.error('Profile save failed:', error);

            $('profileMessage').textContent =
                'Unable to save. Try removing the photo or using a smaller image.';
        }
    });

    const profile = getSavedProfile();

    updateProfileButton(profile.name || '');
}


// ESCAPE KEY FOR MODALS

document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;

    if ($('attachmentsModal').classList.contains('show')) {
        closeAttachments();
    } else if ($('subtasksModal').classList.contains('show')) {
        closeSubtasks();
    } else if ($('commentsModal').classList.contains('show')) {
        closeComments();
    } else if ($('profileModal').classList.contains('show')) {
        closeProfile();
    } else if ($('taskModal').classList.contains('show')) {
        closeModal();
    }
});


// START APPLICATION

setupTheme();
setupDragAndDrop();
setupProfile();
setupActivityHistory();
setupAnalytics();

loadTasks();
