// ===== Constants =====
const DOMAINS = {
  prod: 'example.com',
  stg: 'stg.example.com',
  pr: 'pr-{number}.example.com'
};

const STORAGE_KEY = 'savedUrls';
const HISTORY_KEY = 'inputHistory';

// ===== State =====
let currentEnv = 'prod';
let savedUrls = [];
let inputHistory = {
  testId: [],
  testEnv1: [],
  testEnv2: []
};
let customParams = [];
let customParamId = 0;

// ===== DOM Elements =====
const elements = {
  envButtons: document.querySelectorAll('.env-btn'),
  prInputWrapper: document.getElementById('prInputWrapper'),
  prNumber: document.getElementById('prNumber'),
  testId: document.getElementById('testId'),
  testEnv1: document.getElementById('testEnv1'),
  testEnv2: document.getElementById('testEnv2'),
  generatedUrl: document.getElementById('generatedUrl'),
  copyBtn: document.getElementById('copyBtn'),
  openBtn: document.getElementById('openBtn'),
  saveBtn: document.getElementById('saveBtn'),
  toggleSaved: document.getElementById('toggleSaved'),
  savedList: document.getElementById('savedList'),
  toast: document.getElementById('toast'),
  customParams: document.getElementById('customParams'),
  addParamBtn: document.getElementById('addParamBtn'),
  addParamForm: document.getElementById('addParamForm'),
  newParamName: document.getElementById('newParamName'),
  confirmAddParam: document.getElementById('confirmAddParam'),
  cancelAddParam: document.getElementById('cancelAddParam')
};

// ===== Initialize =====
document.addEventListener('DOMContentLoaded', () => {
  loadSavedUrls();
  loadInputHistory();
  setupEventListeners();
  setupComboBoxes();
  updateGeneratedUrl();
});

// ===== Event Listeners =====
function setupEventListeners() {
  // Environment selection
  elements.envButtons.forEach(btn => {
    btn.addEventListener('click', () => selectEnv(btn.dataset.env));
  });

  // Input changes
  elements.prNumber.addEventListener('input', updateGeneratedUrl);
  elements.testId.addEventListener('input', updateGeneratedUrl);
  elements.testEnv1.addEventListener('input', updateGeneratedUrl);
  elements.testEnv2.addEventListener('input', updateGeneratedUrl);

  // Enter to blur (deselect input) and close dropdown
  const blurOnEnter = (e) => {
    if (e.key === 'Enter') {
      closeAllDropdowns();
      e.target.blur();
    }
  };
  elements.prNumber.addEventListener('keydown', blurOnEnter);
  elements.testId.addEventListener('keydown', blurOnEnter);
  elements.testEnv1.addEventListener('keydown', blurOnEnter);
  elements.testEnv2.addEventListener('keydown', blurOnEnter);

  // Action buttons
  elements.copyBtn.addEventListener('click', copyUrl);
  elements.openBtn.addEventListener('click', openUrl);
  elements.saveBtn.addEventListener('click', saveUrl);

  // Toggle saved list
  elements.toggleSaved.addEventListener('click', toggleSavedList);

  // Add custom param
  elements.addParamBtn.addEventListener('click', showAddParamForm);
  elements.confirmAddParam.addEventListener('click', confirmAddParam);
  elements.cancelAddParam.addEventListener('click', hideAddParamForm);
  elements.newParamName.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') confirmAddParam();
    if (e.key === 'Escape') hideAddParamForm();
  });

  // Close dropdowns when clicking outside
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.combo-box')) {
      closeAllDropdowns();
    }
  });
}

// ===== Combo Box =====
function setupComboBoxes() {
  const comboBoxes = document.querySelectorAll('.combo-box');

  comboBoxes.forEach(comboBox => {
    const input = comboBox.querySelector('.combo-input');
    const dropdown = comboBox.querySelector('.combo-dropdown');
    const field = comboBox.dataset.field;

    // Show dropdown on focus
    input.addEventListener('focus', () => {
      renderDropdown(field, dropdown);
      dropdown.classList.remove('hidden');
    });

    // Save value on blur (with delay for click handling)
    input.addEventListener('blur', () => {
      setTimeout(() => {
        const value = input.value.trim();
        if (value) {
          saveToHistory(field, value);
        }
      }, 200);
    });

    // Filter on input
    input.addEventListener('input', () => {
      renderDropdown(field, dropdown, input.value);
    });
  });
}

function renderDropdown(field, dropdown, filter = '') {
  const history = inputHistory[field] || [];
  const filtered = filter
    ? history.filter(item => item.toLowerCase().includes(filter.toLowerCase()))
    : history;

  if (filtered.length === 0) {
    dropdown.innerHTML = '<div class="combo-empty">履歴がありません</div>';
    return;
  }

  dropdown.innerHTML = filtered.map(item => `
    <div class="combo-item" data-value="${escapeHtml(item)}">
      <span class="combo-item-text">${escapeHtml(item)}</span>
      <button class="combo-item-delete" data-field="${field}" data-value="${escapeHtml(item)}" title="削除">✕</button>
    </div>
  `).join('');

  // Add click handlers
  dropdown.querySelectorAll('.combo-item').forEach(item => {
    item.addEventListener('click', (e) => {
      if (!e.target.classList.contains('combo-item-delete')) {
        const value = item.dataset.value;
        const input = document.getElementById(field);
        input.value = value;
        dropdown.classList.add('hidden');
        updateGeneratedUrl();
      }
    });
  });

  dropdown.querySelectorAll('.combo-item-delete').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteFromHistory(btn.dataset.field, btn.dataset.value);
      renderDropdown(field, dropdown, document.getElementById(field).value);
    });
  });
}

function closeAllDropdowns() {
  document.querySelectorAll('.combo-dropdown').forEach(d => {
    d.classList.add('hidden');
  });
}

async function loadInputHistory() {
  try {
    const result = await chrome.storage.local.get(HISTORY_KEY);
    if (result[HISTORY_KEY]) {
      inputHistory = { ...inputHistory, ...result[HISTORY_KEY] };
    }
  } catch (err) {
    console.error('Failed to load input history:', err);
  }
}

async function saveToHistory(field, value) {
  if (!value) return;

  // Initialize if not exists
  if (!inputHistory[field]) {
    inputHistory[field] = [];
  }

  if (inputHistory[field].includes(value)) return;

  inputHistory[field].unshift(value);

  // Limit to 20 items per field
  if (inputHistory[field].length > 20) {
    inputHistory[field] = inputHistory[field].slice(0, 20);
  }

  await chrome.storage.local.set({ [HISTORY_KEY]: inputHistory });
}

async function deleteFromHistory(field, value) {
  if (!inputHistory[field]) return;
  inputHistory[field] = inputHistory[field].filter(item => item !== value);
  await chrome.storage.local.set({ [HISTORY_KEY]: inputHistory });
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// ===== Custom Parameters =====
function showAddParamForm() {
  elements.addParamForm.classList.remove('hidden');
  elements.addParamBtn.classList.add('hidden');
  elements.newParamName.value = '';
  elements.newParamName.focus();
}

function hideAddParamForm() {
  elements.addParamForm.classList.add('hidden');
  elements.addParamBtn.classList.remove('hidden');
  elements.newParamName.value = '';
}

function confirmAddParam() {
  const paramName = elements.newParamName.value.trim();
  if (!paramName) return;

  const id = ++customParamId;
  customParams.push({ id, key: paramName, value: '' });
  renderCustomParams();
  hideAddParamForm();

  // Focus on the new value input
  setTimeout(() => {
    const valueInput = document.querySelector(`[data-param-id="${id}"] .combo-input`);
    if (valueInput) valueInput.focus();
  }, 50);
}

function renderCustomParams() {
  elements.customParams.innerHTML = customParams.map(param => `
    <div class="custom-param-group" data-param-id="${param.id}">
      <div class="custom-param-label">
        <span>${escapeHtml(param.key)}</span>
        <button class="custom-param-delete" title="削除">✕</button>
      </div>
      <div class="combo-box" data-param-id="${param.id}">
        <input type="text" class="input-field combo-input" value="${escapeHtml(param.value)}" placeholder="値を入力" autocomplete="off">
        <div class="combo-dropdown hidden"></div>
      </div>
    </div>
  `).join('');

  // Add event listeners
  elements.customParams.querySelectorAll('.custom-param-group').forEach(el => {
    const id = parseInt(el.dataset.paramId);
    const param = customParams.find(p => p.id === id);
    const valueInput = el.querySelector('.combo-input');
    const deleteBtn = el.querySelector('.custom-param-delete');
    const dropdown = el.querySelector('.combo-dropdown');

    valueInput.addEventListener('input', () => {
      if (param) param.value = valueInput.value;
      updateGeneratedUrl();
      renderCustomDropdown(param.key, dropdown, valueInput.value);
    });

    valueInput.addEventListener('focus', () => {
      renderCustomDropdown(param.key, dropdown, valueInput.value);
      dropdown.classList.remove('hidden');
    });

    valueInput.addEventListener('blur', () => {
      setTimeout(() => {
        const value = valueInput.value.trim();
        if (value) {
          saveToHistory(`custom_${param.key}`, value);
        }
      }, 200);
    });

    valueInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        dropdown.classList.add('hidden');
        e.target.blur();
      }
    });

    deleteBtn.addEventListener('click', () => {
      customParams = customParams.filter(p => p.id !== id);
      renderCustomParams();
      updateGeneratedUrl();
    });
  });
}

function renderCustomDropdown(paramKey, dropdown, filter = '') {
  const historyKey = `custom_${paramKey}`;
  const history = inputHistory[historyKey] || [];
  const filtered = filter
    ? history.filter(item => item.toLowerCase().includes(filter.toLowerCase()))
    : history;

  if (filtered.length === 0) {
    dropdown.innerHTML = '<div class="combo-empty">履歴がありません</div>';
    return;
  }

  dropdown.innerHTML = filtered.map(item => `
    <div class="combo-item" data-value="${escapeHtml(item)}">
      <span class="combo-item-text">${escapeHtml(item)}</span>
      <button class="combo-item-delete" data-key="${historyKey}" data-value="${escapeHtml(item)}" title="削除">✕</button>
    </div>
  `).join('');

  dropdown.querySelectorAll('.combo-item').forEach(item => {
    item.addEventListener('click', (e) => {
      if (!e.target.classList.contains('combo-item-delete')) {
        const value = item.dataset.value;
        const valueInput = dropdown.closest('.combo-box').querySelector('.param-value');
        valueInput.value = value;
        dropdown.classList.add('hidden');

        // Update state
        const paramId = parseInt(dropdown.closest('.custom-param').dataset.paramId);
        const param = customParams.find(p => p.id === paramId);
        if (param) param.value = value;
        updateGeneratedUrl();
      }
    });
  });

  dropdown.querySelectorAll('.combo-item-delete').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteFromHistory(btn.dataset.key, btn.dataset.value);
      renderCustomDropdown(paramKey, dropdown, dropdown.closest('.combo-box').querySelector('.param-value').value);
    });
  });
}

function getCustomParamsData() {
  return customParams
    .filter(p => p.key.trim())
    .map(p => ({ key: p.key.trim(), value: p.value.trim() }));
}

function setCustomParams(params) {
  customParams = (params || []).map(p => ({
    id: ++customParamId,
    key: p.key || '',
    value: p.value || ''
  }));
  renderCustomParams();
}

// ===== Environment Selection =====
function selectEnv(env) {
  currentEnv = env;

  // Update button states
  elements.envButtons.forEach(btn => {
    btn.classList.toggle('active', btn.dataset.env === env);
  });

  // Show/hide PR input
  if (env === 'pr') {
    elements.prInputWrapper.classList.remove('hidden');
    elements.prNumber.focus();
  } else {
    elements.prInputWrapper.classList.add('hidden');
  }

  updateGeneratedUrl();
}

// ===== URL Generation =====
function generateUrl() {
  let domain = DOMAINS[currentEnv];

  // Handle PR environment
  if (currentEnv === 'pr') {
    const prNum = elements.prNumber.value.trim();
    if (!prNum) return null;
    domain = domain.replace('{number}', prNum);
  }

  // Build base URL
  let url = `https://${domain}`;

  // Build query parameters
  const params = new URLSearchParams();

  const testId = elements.testId.value.trim();
  if (testId) params.append('testid', testId);

  const testEnv1 = elements.testEnv1.value.trim();
  if (testEnv1) params.append('test_env1', testEnv1);

  const testEnv2 = elements.testEnv2.value.trim();
  if (testEnv2) params.append('test_env2', testEnv2);

  // Add custom params
  getCustomParamsData().forEach(p => {
    if (p.key) params.append(p.key, p.value);
  });

  const queryString = params.toString();
  if (queryString) {
    url += '?' + queryString;
  }

  return url;
}

function updateGeneratedUrl() {
  const url = generateUrl();

  if (url) {
    elements.generatedUrl.textContent = url;
    elements.generatedUrl.classList.remove('placeholder');
  } else {
    elements.generatedUrl.textContent = currentEnv === 'pr'
      ? 'PR番号を入力してください'
      : 'URLがここに表示されます';
    elements.generatedUrl.classList.add('placeholder');
  }
}

// ===== Actions =====
async function copyUrl() {
  const url = generateUrl();
  if (!url) {
    showToast('URLを生成できません', 'error');
    return;
  }

  try {
    await navigator.clipboard.writeText(url);
    showToast('コピーしました！', 'success');

    // Visual feedback
    elements.copyBtn.style.transform = 'scale(0.95)';
    setTimeout(() => {
      elements.copyBtn.style.transform = '';
    }, 100);
  } catch (err) {
    showToast('コピーに失敗しました', 'error');
  }
}

function openUrl() {
  const url = generateUrl();
  if (!url) {
    showToast('URLを生成できません', 'error');
    return;
  }

  chrome.tabs.create({ url });
}

async function saveUrl() {
  const url = generateUrl();
  if (!url) {
    showToast('URLを生成できません', 'error');
    return;
  }

  const savedItem = {
    id: Date.now(),
    url: url,
    env: currentEnv,
    prNumber: currentEnv === 'pr' ? elements.prNumber.value.trim() : null,
    testId: elements.testId.value.trim(),
    testEnv1: elements.testEnv1.value.trim(),
    testEnv2: elements.testEnv2.value.trim(),
    customParams: getCustomParamsData(),
    createdAt: new Date().toISOString()
  };

  savedUrls.unshift(savedItem);

  // Limit to 20 saved URLs
  if (savedUrls.length > 20) {
    savedUrls = savedUrls.slice(0, 20);
  }

  await chrome.storage.local.set({ [STORAGE_KEY]: savedUrls });
  renderSavedUrls();
  showToast('保存しました！', 'success');

  // Expand saved list if collapsed
  if (elements.savedList.classList.contains('collapsed')) {
    toggleSavedList();
  }
}

// ===== Saved URLs =====
async function loadSavedUrls() {
  try {
    const result = await chrome.storage.local.get(STORAGE_KEY);
    savedUrls = result[STORAGE_KEY] || [];
    renderSavedUrls();
  } catch (err) {
    console.error('Failed to load saved URLs:', err);
    savedUrls = [];
  }
}

function renderSavedUrls() {
  if (savedUrls.length === 0) {
    elements.savedList.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📭</div>
        <div class="empty-text">保存したURLはありません</div>
      </div>
    `;
    return;
  }

  const html = savedUrls.map(item => {
    const envLabels = { prod: '本番', stg: 'STG', pr: `PR#${item.prNumber}` };
    const date = new Date(item.createdAt);
    const dateStr = `${date.getMonth() + 1}/${date.getDate()} ${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;

    return `
      <div class="saved-item fade-in" data-id="${item.id}">
        <div class="saved-info">
          <div class="saved-name">
            <span class="saved-env-badge">${envLabels[item.env]}</span>
          </div>
          <div class="saved-url">${item.url}</div>
          <div class="saved-date">${dateStr}</div>
        </div>
        <div class="saved-actions">
          <button class="saved-btn copy-saved-btn" title="コピー" data-url="${item.url}">📋</button>
          <button class="saved-btn load-btn" title="上のフォームに反映" data-id="${item.id}">✏️</button>
          <button class="saved-btn delete-btn" title="削除" data-id="${item.id}">🗑️</button>
        </div>
      </div>
    `;
  }).join('');

  elements.savedList.innerHTML = html;

  // Add event listeners to saved items
  elements.savedList.querySelectorAll('.load-btn').forEach(btn => {
    btn.addEventListener('click', () => loadSavedUrl(btn.dataset.id));
  });

  elements.savedList.querySelectorAll('.copy-saved-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      await navigator.clipboard.writeText(btn.dataset.url);
      showToast('コピーしました！', 'success');
    });
  });

  elements.savedList.querySelectorAll('.delete-btn').forEach(btn => {
    btn.addEventListener('click', () => deleteSavedUrl(btn.dataset.id));
  });
}

function loadSavedUrl(id) {
  const item = savedUrls.find(u => u.id === parseInt(id));
  if (!item) return;

  // Set environment
  selectEnv(item.env);

  // Set values
  if (item.prNumber) elements.prNumber.value = item.prNumber;
  elements.testId.value = item.testId || '';
  elements.testEnv1.value = item.testEnv1 || '';
  elements.testEnv2.value = item.testEnv2 || '';

  // Set custom params
  setCustomParams(item.customParams || []);

  updateGeneratedUrl();
  showToast('フォームに反映！', 'success');
}

async function deleteSavedUrl(id) {
  if (!confirm('この環境を削除しますか？')) return;

  savedUrls = savedUrls.filter(u => u.id !== parseInt(id));
  await chrome.storage.local.set({ [STORAGE_KEY]: savedUrls });
  renderSavedUrls();
  showToast('削除しました', 'success');
}

function toggleSavedList() {
  elements.savedList.classList.toggle('collapsed');
  elements.toggleSaved.classList.toggle('expanded');
}

// ===== Toast Notification =====
function showToast(message, type = 'success') {
  const toast = elements.toast;
  const icon = toast.querySelector('.toast-icon');
  const messageEl = toast.querySelector('.toast-message');

  icon.textContent = type === 'success' ? '✓' : '✕';
  messageEl.textContent = message;

  toast.classList.remove('hidden');
  toast.classList.add('show');

  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => {
      toast.classList.add('hidden');
    }, 300);
  }, 2000);
}
