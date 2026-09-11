const STORAGE_KEY = 'barPosState_v1';

const DEFAULT_MENU = [
  { id: 'm1', name: '참이슬', price: 5000, category: '주류' },
  { id: 'm2', name: '처음처럼', price: 5000, category: '주류' },
  { id: 'm3', name: '카스', price: 5000, category: '주류' },
  { id: 'm4', name: '테라', price: 5000, category: '주류' },
  { id: 'm5', name: '하이볼', price: 8000, category: '주류' },
  { id: 'm6', name: '골뱅이무침', price: 15000, category: '안주' },
  { id: 'm7', name: '감자튀김', price: 8000, category: '안주' },
  { id: 'm8', name: '오돌뼈', price: 18000, category: '안주' },
  { id: 'm9', name: '어묵탕', price: 12000, category: '안주' },
];

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    try { return JSON.parse(raw); } catch (e) { /* fall through */ }
  }
  return {
    tableCount: 8,
    menu: DEFAULT_MENU,
    orders: {},
    sales: [],
  };
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

let state = loadState();
let activeTableId = null;

function uid(prefix) {
  return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function formatWon(n) {
  return n.toLocaleString('ko-KR') + '원';
}

function formatClock(ts) {
  return new Date(ts).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
}

function formatElapsed(startedAt) {
  const totalMin = Math.max(0, Math.floor((Date.now() - startedAt) / 60000));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h}시간 ${m}분 경과` : `${m}분 경과`;
}

function showConfirm(message) {
  return new Promise(resolve => {
    const overlay = document.getElementById('confirmModal');
    const okBtn = document.getElementById('confirmOkBtn');
    const cancelBtn = document.getElementById('confirmCancelBtn');
    document.getElementById('confirmMessage').textContent = message;
    overlay.classList.remove('hidden');

    function cleanup(result) {
      overlay.classList.add('hidden');
      okBtn.removeEventListener('click', onOk);
      cancelBtn.removeEventListener('click', onCancel);
      overlay.removeEventListener('click', onOverlay);
      resolve(result);
    }
    function onOk() { cleanup(true); }
    function onCancel() { cleanup(false); }
    function onOverlay(e) { if (e.target === overlay) cleanup(false); }

    okBtn.addEventListener('click', onOk);
    cancelBtn.addEventListener('click', onCancel);
    overlay.addEventListener('click', onOverlay);
  });
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add('hidden'), 1800);
}

/* ---------- Tabs ---------- */
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
    if (btn.dataset.tab === 'sales') renderSales();
    if (btn.dataset.tab === 'settings') renderSettings();
  });
});

/* ---------- Tables (Order tab) ---------- */
function orderTotal(order) {
  if (!order) return 0;
  return order.items.reduce((sum, it) => sum + it.price * it.qty, 0);
}

function renderTables() {
  const grid = document.getElementById('tablesGrid');
  grid.innerHTML = '';
  for (let i = 1; i <= state.tableCount; i++) {
    const tableId = String(i);
    const order = state.orders[tableId];
    const occupied = order && order.items.length > 0;
    const card = document.createElement('div');
    card.className = 'table-card' + (occupied ? ' occupied' : '');
    card.innerHTML = `
      <div class="num">테이블 ${i}</div>
      <div class="status">${occupied ? '주문중' : '비어있음'}</div>
      ${occupied ? `
        <div class="amount">${formatWon(orderTotal(order))}</div>
        <div class="time-info">${formatClock(order.startedAt)} 시작</div>
        <div class="time-info elapsed">${formatElapsed(order.startedAt)}</div>
      ` : ''}
    `;
    card.addEventListener('click', () => openTableModal(tableId));
    grid.appendChild(card);
  }
}

/* ---------- Order Modal ---------- */
const modal = document.getElementById('orderModal');

function openTableModal(tableId) {
  activeTableId = tableId;
  if (!state.orders[tableId]) {
    state.orders[tableId] = { items: [], startedAt: null };
  }
  document.getElementById('modalTableTitle').textContent = `테이블 ${tableId}`;
  renderMenuPane();
  renderOrderItems();
  modal.classList.remove('hidden');
}

function updateModalTimeInfo() {
  const order = state.orders[activeTableId];
  const el = document.getElementById('modalTimeInfo');
  if (!el) return;
  el.textContent = order && order.startedAt
    ? `${formatClock(order.startedAt)} 시작 · ${formatElapsed(order.startedAt)}`
    : '';
}

function closeModalFn() {
  modal.classList.add('hidden');
  activeTableId = null;
  renderTables();
}

document.getElementById('closeModal').addEventListener('click', closeModalFn);
modal.addEventListener('click', (e) => { if (e.target === modal) closeModalFn(); });

function renderMenuPane() {
  const container = document.getElementById('menuCategories');
  container.innerHTML = '';
  const categories = [...new Set(state.menu.map(m => m.category || '기타'))];
  categories.forEach(cat => {
    const title = document.createElement('div');
    title.className = 'menu-cat-title';
    title.textContent = cat;
    container.appendChild(title);
    state.menu.filter(m => (m.category || '기타') === cat).forEach(m => {
      const btn = document.createElement('button');
      btn.className = 'menu-item-btn';
      btn.innerHTML = `<span>${m.name}</span><span class="price">${formatWon(m.price)}</span>`;
      btn.addEventListener('click', () => addItemToOrder(m));
      container.appendChild(btn);
    });
  });
  if (state.menu.length === 0) {
    container.innerHTML = '<p class="empty-msg">등록된 메뉴가 없습니다. 설정 탭에서 메뉴를 추가하세요.</p>';
  }
}

function addItemToOrder(menuItem) {
  const order = state.orders[activeTableId];
  const isFirstItem = order.items.length === 0;
  const existing = order.items.find(it => it.menuId === menuItem.id);
  if (existing) {
    existing.qty += 1;
  } else {
    order.items.push({ menuId: menuItem.id, name: menuItem.name, price: menuItem.price, qty: 1 });
  }
  if (isFirstItem) order.startedAt = Date.now();
  saveState();
  renderOrderItems();
}

function changeQty(menuId, delta) {
  const order = state.orders[activeTableId];
  const item = order.items.find(it => it.menuId === menuId);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) {
    order.items = order.items.filter(it => it.menuId !== menuId);
  }
  saveState();
  renderOrderItems();
}

function renderOrderItems() {
  const order = state.orders[activeTableId];
  const container = document.getElementById('orderItems');
  container.innerHTML = '';
  if (!order || order.items.length === 0) {
    container.innerHTML = '<p class="empty-msg">담긴 메뉴가 없습니다.</p>';
  } else {
    order.items.forEach(it => {
      const row = document.createElement('div');
      row.className = 'order-item-row';
      row.innerHTML = `
        <span class="name">${it.name}</span>
        <div class="qty-controls">
          <button class="qty-btn" data-action="dec">-</button>
          <span>${it.qty}</span>
          <button class="qty-btn" data-action="inc">+</button>
        </div>
        <span class="subtotal">${formatWon(it.price * it.qty)}</span>
      `;
      row.querySelector('[data-action="dec"]').addEventListener('click', () => changeQty(it.menuId, -1));
      row.querySelector('[data-action="inc"]').addEventListener('click', () => changeQty(it.menuId, 1));
      container.appendChild(row);
    });
  }
  document.getElementById('orderTotal').textContent = formatWon(orderTotal(order));
  updateModalTimeInfo();
}

document.getElementById('cancelOrderBtn').addEventListener('click', async () => {
  const order = state.orders[activeTableId];
  if (!order || order.items.length === 0) { showToast('취소할 주문이 없습니다.'); return; }
  const ok = await showConfirm(`테이블 ${activeTableId}의 주문 내역을 모두 취소할까요?\n(매출에 기록되지 않습니다)`);
  if (!ok) return;
  delete state.orders[activeTableId];
  saveState();
  renderOrderItems();
  showToast('주문이 취소되었습니다.');
});

document.getElementById('completeOrderBtn').addEventListener('click', async () => {
  const order = state.orders[activeTableId];
  if (!order || order.items.length === 0) { showToast('담긴 메뉴가 없습니다.'); return; }
  const total = orderTotal(order);
  const ok = await showConfirm(`테이블 ${activeTableId} 결제를 완료할까요?\n합계: ${formatWon(total)}`);
  if (!ok) return;
  state.sales.push({
    id: uid('sale'),
    tableId: activeTableId,
    items: order.items.map(it => ({ ...it })),
    total,
    completedAt: Date.now(),
  });
  delete state.orders[activeTableId];
  saveState();
  showToast(`테이블 ${activeTableId} 결제 완료 (${formatWon(total)})`);
  closeModalFn();
});

/* ---------- Settings tab ---------- */
function renderSettings() {
  document.getElementById('tableCountInput').value = state.tableCount;
  renderMenuManageList();
  const datalist = document.getElementById('categoryList');
  const categories = [...new Set(state.menu.map(m => m.category || '기타'))];
  datalist.innerHTML = categories.map(c => `<option value="${c}"></option>`).join('');
}

document.getElementById('applyTableCount').addEventListener('click', async () => {
  const val = parseInt(document.getElementById('tableCountInput').value, 10);
  if (!val || val < 1) { showToast('1 이상의 숫자를 입력하세요.'); return; }
  const removedOccupied = Object.keys(state.orders).some(id => Number(id) > val && state.orders[id].items.length > 0);
  if (removedOccupied) {
    const ok = await showConfirm('축소되는 테이블 중 진행중인 주문이 있습니다.\n계속하면 해당 주문은 삭제됩니다. 계속할까요?');
    if (!ok) return;
  }
  Object.keys(state.orders).forEach(id => { if (Number(id) > val) delete state.orders[id]; });
  state.tableCount = val;
  saveState();
  renderTables();
  showToast('테이블 개수가 적용되었습니다.');
});

document.getElementById('menuForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = document.getElementById('menuName').value.trim();
  const price = parseInt(document.getElementById('menuPrice').value, 10);
  const category = document.getElementById('menuCategory').value.trim() || '기타';
  if (!name || isNaN(price) || price < 0) { showToast('메뉴명과 가격을 확인하세요.'); return; }
  state.menu.push({ id: uid('menu'), name, price, category });
  saveState();
  e.target.reset();
  renderSettings();
  showToast('메뉴가 추가되었습니다.');
});

function renderMenuManageList() {
  const container = document.getElementById('menuManageList');
  container.innerHTML = '';
  if (state.menu.length === 0) {
    container.innerHTML = '<p class="empty-msg">등록된 메뉴가 없습니다.</p>';
    return;
  }
  state.menu.forEach(m => {
    const row = document.createElement('div');
    row.className = 'menu-manage-row';
    row.innerHTML = `
      <div class="info">
        <span class="cat-tag">${m.category || '기타'}</span>
        <span>${m.name}</span>
        <span class="price">${formatWon(m.price)}</span>
      </div>
      <button class="btn danger small">삭제</button>
    `;
    row.querySelector('button').addEventListener('click', async () => {
      const ok = await showConfirm(`'${m.name}' 메뉴를 삭제할까요?`);
      if (!ok) return;
      state.menu = state.menu.filter(x => x.id !== m.id);
      saveState();
      renderSettings();
    });
    container.appendChild(row);
  });
}

/* ---------- Sales tab ---------- */
function dateKey(ts) {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function todayKey() {
  return dateKey(Date.now());
}

function renderSales() {
  const dateInput = document.getElementById('salesDate');
  if (!dateInput.value) dateInput.value = todayKey();
  const selected = dateInput.value;

  const daySales = state.sales.filter(s => dateKey(s.completedAt) === selected)
    .sort((a, b) => b.completedAt - a.completedAt);
  const dayTotal = daySales.reduce((sum, s) => sum + s.total, 0);
  const allTotal = state.sales.reduce((sum, s) => sum + s.total, 0);

  document.getElementById('salesDayTotal').textContent = formatWon(dayTotal);
  document.getElementById('salesAllTotal').textContent = formatWon(allTotal);

  const list = document.getElementById('salesList');
  list.innerHTML = '';
  if (daySales.length === 0) {
    list.innerHTML = '<p class="empty-msg">선택한 날짜에 완료된 주문이 없습니다.</p>';
    return;
  }
  daySales.forEach(s => {
    const time = new Date(s.completedAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
    const itemsText = s.items.map(it => `${it.name} x${it.qty}`).join(', ');
    const entry = document.createElement('div');
    entry.className = 'sale-entry';
    entry.innerHTML = `
      <div class="top">
        <span>테이블 ${s.tableId}</span>
        <span class="amount">${formatWon(s.total)}</span>
      </div>
      <div class="meta">${time} 결제완료</div>
      <div class="items">${itemsText}</div>
    `;
    list.appendChild(entry);
  });
}

document.getElementById('salesDate').addEventListener('change', renderSales);

document.getElementById('resetDaySalesBtn').addEventListener('click', async () => {
  const selected = document.getElementById('salesDate').value;
  const hasSales = state.sales.some(s => dateKey(s.completedAt) === selected);
  if (!hasSales) { showToast('선택한 날짜에 삭제할 매출이 없습니다.'); return; }
  const ok = await showConfirm(`${selected} 매출 기록을 모두 삭제할까요?\n(되돌릴 수 없습니다)`);
  if (!ok) return;
  state.sales = state.sales.filter(s => dateKey(s.completedAt) !== selected);
  saveState();
  renderSales();
  showToast(`${selected} 매출 기록이 삭제되었습니다.`);
});

/* ---------- Init ---------- */
renderTables();

setInterval(() => {
  if (document.getElementById('tab-order').classList.contains('active')) renderTables();
  if (!modal.classList.contains('hidden')) updateModalTimeInfo();
}, 30000);
