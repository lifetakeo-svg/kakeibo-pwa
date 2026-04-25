const STORAGE_KEY = 'kakeibo_records_v1';

const categoryMap = {
  支出: [
    '食材費',
    '外食費',
    '日用品',
    '医療費',
    '電気',
    '水道',
    '住居費',
    '旅行費',
    '娯楽',
    '養育費',
    'その他'
  ],
  収入: [
    '給与',
    '賞与',
    '副収入',
    '臨時収入',
    '返金',
    'その他'
  ],
  個人費: [
    '食費',
    '日用品',
    '交通費',
    '通信費',
    '交際費',
    '旅行費',
    '娯楽',
    '保険料',
    'その他'
  ]
};

const dateInput = document.getElementById('date');
const typeSelect = document.getElementById('type');
const categorySelect = document.getElementById('category');
const detailInput = document.getElementById('detail');
const amountInput = document.getElementById('amount');
const personSelect = document.getElementById('person');

const saveBtn = document.getElementById('saveBtn');
const clearBtn = document.getElementById('clearBtn');
const csvBtn = document.getElementById('csvBtn');
const deletePendingBtn = document.getElementById('deletePendingBtn');
const deleteExportedBtn = document.getElementById('deleteExportedBtn');

const pendingTableBody = document.getElementById('pendingTableBody');
const exportedTableBody = document.getElementById('exportedTableBody');

const expenseTotal = document.getElementById('expenseTotal');
const incomeTotal = document.getElementById('incomeTotal');
const personalTotal = document.getElementById('personalTotal');
const balanceTotal = document.getElementById('balanceTotal');

let records = loadRecords();

initialize();

function initialize() {
  migrateLegacyRecords();
  setToday();
  updateCategoryOptions();
  renderAll();

  typeSelect.addEventListener('change', updateCategoryOptions);
  saveBtn.addEventListener('click', saveRecord);
  clearBtn.addEventListener('click', clearForm);
  csvBtn.addEventListener('click', exportCsv);
  deletePendingBtn.addEventListener('click', deletePendingRecords);
  deleteExportedBtn.addEventListener('click', deleteExportedRecords);

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((error) => {
        console.error('Service Worker registration failed:', error);
      });
    });
  }
}

function migrateLegacyRecords() {
  let changed = false;

  records = records.map((record) => {
    const migrated = { ...record };

    if (!Object.prototype.hasOwnProperty.call(migrated, 'exported')) {
      migrated.exported = false;
      changed = true;
    }

    if (!Object.prototype.hasOwnProperty.call(migrated, 'exportedAt')) {
      migrated.exportedAt = '';
      changed = true;
    }

    return migrated;
  });

  if (changed) {
    saveRecords();
  }
}

function setToday() {
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const dd = String(today.getDate()).padStart(2, '0');
  dateInput.value = `${yyyy}-${mm}-${dd}`;
}

function updateCategoryOptions() {
  const type = typeSelect.value;
  const categories = categoryMap[type] || [];

  categorySelect.innerHTML = '';

  if (!type) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = '先に区分を選択してください';
    categorySelect.appendChild(option);
    return;
  }

  const defaultOption = document.createElement('option');
  defaultOption.value = '';
  defaultOption.textContent = '選択してください';
  categorySelect.appendChild(defaultOption);

  categories.forEach((category) => {
    const option = document.createElement('option');
    option.value = category;
    option.textContent = category;
    categorySelect.appendChild(option);
  });
}

function saveRecord() {
  const newRecord = {
    id: crypto.randomUUID(),
    date: dateInput.value,
    type: typeSelect.value,
    category: categorySelect.value,
    detail: detailInput.value.trim(),
    amount: Number(amountInput.value),
    person: personSelect.value,
    exported: false,
    exportedAt: ''
  };

  const validationMessage = validateRecord(newRecord);
  if (validationMessage) {
    alert(validationMessage);
    return;
  }

  const duplicated = records.some((record) =>
    record.date === newRecord.date &&
    record.type === newRecord.type &&
    record.category === newRecord.category &&
    Number(record.amount) === Number(newRecord.amount) &&
    record.person === newRecord.person
  );

  if (duplicated) {
    const proceed = confirm(
      '重複の可能性があるデータがあります。\n' +
      '（日付、区分、項目、金額、対象者が一致）\n\n' +
      'このまま登録しますか？'
    );

    if (!proceed) {
      return;
    }
  }

  records.push(newRecord);
  saveRecords();
  renderAll();
  clearForm(true);
}

function validateRecord(record) {
  if (!record.date) return '日付を入力してください。';
  if (!record.type) return '区分を選択してください。';
  if (!record.category) return '項目を選択してください。';
  if (!Number.isFinite(record.amount) || record.amount < 0) return '金額を正しく入力してください。';
  if (!record.person) return '対象者を選択してください。';
  return '';
}

function clearForm(keepDate = false) {
  if (!keepDate) {
    setToday();
  }
  typeSelect.value = '';
  updateCategoryOptions();
  detailInput.value = '';
  amountInput.value = '';
  personSelect.value = '';
}

function renderAll() {
  renderTable(false);
  renderTable(true);
  renderSummary();
}

function renderTable(exported) {
  const tableBody = exported ? exportedTableBody : pendingTableBody;
  tableBody.innerHTML = '';

  const targetRecords = records
    .filter((record) => Boolean(record.exported) === exported)
    .sort(sortRecords);

  const colSpan = exported ? 8 : 7;
  const emptyMessage = exported
    ? 'まだ出力済みの記録がありません'
    : 'まだ未出力の記録がありません';

  if (targetRecords.length === 0) {
    tableBody.innerHTML = `
      <tr>
        <td colspan="${colSpan}" class="empty">${emptyMessage}</td>
      </tr>
    `;
    return;
  }

  targetRecords.forEach((record) => {
    const tr = document.createElement('tr');

    if (exported) {
      tr.innerHTML = `
        <td>${escapeHtml(record.date)}</td>
        <td>${escapeHtml(record.type)}</td>
        <td>${escapeHtml(record.category)}</td>
        <td>${escapeHtml(record.detail)}</td>
        <td>${formatNumber(record.amount)}円</td>
        <td>${escapeHtml(record.person)}</td>
        <td>${escapeHtml(formatDateTime(record.exportedAt))}</td>
        <td>
          <button class="row-delete-btn" data-id="${record.id}" type="button">削除</button>
        </td>
      `;
    } else {
      tr.innerHTML = `
        <td>${escapeHtml(record.date)}</td>
        <td>${escapeHtml(record.type)}</td>
        <td>${escapeHtml(record.category)}</td>
        <td>${escapeHtml(record.detail)}</td>
        <td>${formatNumber(record.amount)}円</td>
        <td>${escapeHtml(record.person)}</td>
        <td>
          <button class="row-delete-btn" data-id="${record.id}" type="button">削除</button>
        </td>
      `;
    }

    tableBody.appendChild(tr);
  });

  const deleteButtons = tableBody.querySelectorAll('.row-delete-btn');
  deleteButtons.forEach((button) => {
    button.addEventListener('click', () => {
      deleteRecord(button.dataset.id);
    });
  });
}

function sortRecords(a, b) {
  if (a.date !== b.date) {
    return a.date < b.date ? 1 : -1;
  }

  const aTime = a.exportedAt || '';
  const bTime = b.exportedAt || '';

  if (aTime === bTime) {
    return 0;
  }

  return aTime < bTime ? 1 : -1;
}

function deleteRecord(id) {
  const confirmed = confirm('この記録を削除しますか？');
  if (!confirmed) return;

  records = records.filter((record) => record.id !== id);
  saveRecords();
  renderAll();
}

function deletePendingRecords() {
  const pendingCount = records.filter((record) => !record.exported).length;

  if (pendingCount === 0) {
    alert('削除する未出力の記録がありません。');
    return;
  }

  const confirmed = confirm('未出力の記録を全件削除しますか？');
  if (!confirmed) return;

  records = records.filter((record) => record.exported);
  saveRecords();
  renderAll();
}

function deleteExportedRecords() {
  const exportedCount = records.filter((record) => record.exported).length;

  if (exportedCount === 0) {
    alert('削除する出力済みの記録がありません。');
    return;
  }

  const confirmed = confirm('出力済みの記録を全件削除しますか？');
  if (!confirmed) return;

  records = records.filter((record) => !record.exported);
  saveRecords();
  renderAll();
}

function renderSummary() {
  const expense = records
    .filter((record) => record.type === '支出')
    .reduce((sum, record) => sum + Number(record.amount), 0);

  const income = records
    .filter((record) => record.type === '収入')
    .reduce((sum, record) => sum + Number(record.amount), 0);

  const personal = records
    .filter((record) => record.type === '個人費')
    .reduce((sum, record) => sum + Number(record.amount), 0);

  const balance = income - expense - personal;

  expenseTotal.textContent = `${formatNumber(expense)}円`;
  incomeTotal.textContent = `${formatNumber(income)}円`;
  personalTotal.textContent = `${formatNumber(personal)}円`;
  balanceTotal.textContent = `${formatNumber(balance)}円`;
}

function exportCsv() {
  const pendingRecords = records.filter((record) => !record.exported);

  if (pendingRecords.length === 0) {
    alert('出力する未出力の記録がありません。');
    return;
  }

  const header = ['日付', '区分', '項目', '詳細', '金額', '対象者'];
  const lines = pendingRecords.map((record) => [
    record.date,
    record.type,
    record.category,
    record.detail,
    record.amount,
    record.person
  ]);

  const csvContent = [header, ...lines]
    .map((row) => row.map(csvEscape).join(','))
    .join('\r\n');

  const bom = '\uFEFF';
  const blob = new Blob([bom + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const now = new Date();
  const fileName = `kakeibo_${getDateStamp(now)}_${getTimeStamp(now)}.csv`;

  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);

  const exportedAt = now.toISOString();
  records = records.map((record) => (
    record.exported
      ? record
      : { ...record, exported: true, exportedAt }
  ));

  saveRecords();
  renderAll();

  alert('未出力の記録をCSV出力し、出力済み一覧へ移動しました。');
}

function csvEscape(value) {
  const stringValue = String(value ?? '');
  if (
    stringValue.includes(',') ||
    stringValue.includes('"') ||
    stringValue.includes('\n') ||
    stringValue.includes('\r')
  ) {
    return `"${stringValue.replace(/"/g, '""')}"`;
  }
  return stringValue;
}

function loadRecords() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.error('データ読み込み失敗:', error);
    return [];
  }
}

function saveRecords() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

function formatNumber(value) {
  return Number(value).toLocaleString('ja-JP');
}

function formatDateTime(value) {
  if (!value) return '';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mi = String(date.getMinutes()).padStart(2, '0');

  return `${yyyy}/${mm}/${dd} ${hh}:${mi}`;
}

function getDateStamp(date) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}${mm}${dd}`;
}

function getTimeStamp(date) {
  const hh = String(date.getHours()).padStart(2, '0');
  const mi = String(date.getMinutes()).padStart(2, '0');
  return `${hh}${mi}`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}