const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const ORDINALS = ['', '1st', '2nd', '3rd', '4th', '5th'];

class BookingSelector extends HTMLElement {
  connectedCallback() {
    this.bookings = [];
    this.page = 1;
    this.pageSize = 15;

    this.searchInput = this.querySelector('.selector-search');
    this.statusSelect = this.querySelector('.selector-status');
    this.typeSelect = this.querySelector('.selector-type');
    this.listEl = this.querySelector('.selector-list');
    this.paginationEl = this.querySelector('.selector-pagination');
    this.prevBtn = this.querySelector('.btn-prev');
    this.nextBtn = this.querySelector('.btn-next');
    this.pageInfo = this.querySelector('.page-info');

    this.searchInput?.addEventListener('input', () => {
      this.page = 1;
      this.render();
    });
    this.statusSelect?.addEventListener('change', () => {
      this.page = 1;
      this.render();
    });
    this.typeSelect?.addEventListener('change', () => {
      this.page = 1;
      this.render();
    });
    this.prevBtn?.addEventListener('click', () => {
      if (this.page > 1) {
        this.page--;
        this.render();
      }
    });
    this.nextBtn?.addEventListener('click', () => {
      this.page++;
      this.render();
    });

    document.addEventListener('booking-saved', () => this.fetchBookings());
    document.addEventListener('booking-deleted', () => this.fetchBookings());

    this.fetchBookings();
  }

  async fetchBookings() {
    try {
      const res = await fetch('/admin/bookings');
      const data = await res.json();
      this.bookings = data.bookings || [];
      this.render();
    } catch {
      this.listEl.innerHTML = '<p>⚠️ Unable to load bookings.</p>';
    }
  }

  formatSchedule(b) {
    const time = b.start_time && b.end_time ? `${b.start_time}–${b.end_time}` : 'All day';
    if (b.is_recurring) {
      const freq = b.week_of_month
        ? `Monthly (${ORDINALS[b.week_of_month] || `${b.week_of_month}th`} ${DAYS[b.day_of_week]})`
        : `Weekly (${DAYS[b.day_of_week]})`;
      return `↻ ${freq} (${time})`;
    }
    return `${b.date} (${time})`;
  }

  render() {
    const q = (this.searchInput?.value || '').trim().toLowerCase();
    const statusFilter = this.statusSelect?.value || '';
    const typeFilter = this.typeSelect?.value || '';

    const filtered = this.bookings.filter(b => {
      if (statusFilter && b.status !== statusFilter) return false;
      if (typeFilter !== '' && String(b.is_recurring ? 1 : 0) !== typeFilter) return false;
      if (q && !`${b.name} ${b.email} ${b.date}`.toLowerCase().includes(q)) return false;
      return true;
    });

    const totalPages = Math.max(1, Math.ceil(filtered.length / this.pageSize));
    if (this.page > totalPages) this.page = totalPages;

    const start = (this.page - 1) * this.pageSize;
    const slice = filtered.slice(start, start + this.pageSize);

    if (slice.length === 0) {
      this.listEl.innerHTML = '<p>No matching bookings found.</p>';
      this.paginationEl.hidden = true;
      return;
    }

    this.listEl.innerHTML = '';
    for (const b of slice) {
      const item = document.createElement('div');
      item.className = `selector-item status-${b.status}`;
      item.setAttribute('role', 'listitem');

      const top = document.createElement('div');
      top.className = 'selector-item-top';
      const title = document.createElement('strong');
      title.textContent = `${this.formatSchedule(b)} — ${b.name}`;
      const badge = document.createElement('span');
      badge.className = `badge badge-${b.status}`;
      badge.textContent = b.status;
      top.append(title, badge);

      const actions = document.createElement('div');
      actions.className = 'selector-item-actions';

      const quick = document.createElement('div');
      quick.className = 'selector-quick-actions';
      for (const [label, targetStatus, cls] of [
        ['Approve', 'approved', 'btn-approve-action'],
        ['Deny', 'denied', 'btn-deny-action'],
        ['Cancel', 'cancelled', 'btn-cancel-action'],
      ]) {
        if (b.status === targetStatus) continue;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = cls;
        btn.textContent = label;
        btn.addEventListener('click', () => this.updateStatus(b.id, targetStatus));
        quick.appendChild(btn);
      }

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-edit-action';
      editBtn.textContent = 'Select / Edit';
      editBtn.addEventListener('click', () => {
        this.dispatchEvent(new CustomEvent('edit-booking-request', { bubbles: true, detail: { booking: b } }));
      });

      actions.append(quick, editBtn);
      item.append(top, actions);
      this.listEl.appendChild(item);
    }

    this.paginationEl.hidden = totalPages <= 1;
    this.pageInfo.textContent = `Page ${this.page} of ${totalPages} (${filtered.length} total)`;
    this.prevBtn.disabled = this.page <= 1;
    this.nextBtn.disabled = this.page >= totalPages;
  }

  async updateStatus(id, status) {
    try {
      const res = await fetch(`/admin/booking/${id}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        await this.fetchBookings();
      }
    } catch {
      // ignore
    }
  }
}

if (!customElements.get('booking-selector')) {
  customElements.define('booking-selector', BookingSelector);
}
