class BookingEditor extends HTMLElement {
  connectedCallback() {
    this.form = this.querySelector('.booking-editor-form');
    this.heading = this.querySelector('.editor-heading');
    this.typeSelect = this.querySelector('[name="is_recurring"]');
    this.deleteBtn = this.querySelector('.btn-delete');
    this.resetBtn = this.querySelector('.btn-reset');
    this.statusEl = this.querySelector('.editor-status');

    this.typeSelect?.addEventListener('change', () => this.syncRecurringVisibility());
    this.resetBtn?.addEventListener('click', () => this.resetForm());
    this.deleteBtn?.addEventListener('click', () => this.handleDelete());
    this.form?.addEventListener('submit', e => this.handleSubmit(e));

    document.addEventListener('edit-booking-request', e => {
      if (e.detail?.booking) {
        this.loadBooking(e.detail.booking);
      }
    });

    this.syncRecurringVisibility();
  }

  syncRecurringVisibility() {
    const isRec = this.typeSelect?.value === '1';
    this.querySelectorAll('.recurring-only').forEach(el => {
      el.hidden = !isRec;
    });
  }

  loadBooking(b) {
    this.form.elements.id.value = b.id ?? '';
    this.form.elements.name.value = b.name ?? '';
    this.form.elements.is_recurring.value = b.is_recurring ? '1' : '0';
    this.form.elements.date.value = b.date ?? '';
    this.form.elements.day_of_week.value = b.day_of_week != null ? String(b.day_of_week) : '1';
    this.form.elements.week_of_month.value = b.week_of_month != null ? String(b.week_of_month) : '';
    this.form.elements.end_date.value = b.end_date ?? '';
    this.form.elements.start_time.value = b.start_time ?? '';
    this.form.elements.end_time.value = b.end_time ?? '';
    this.form.elements.url.value = b.url ?? '';
    this.form.elements.status.value = b.status ?? 'approved';

    this.heading.textContent = `Edit Booking #${b.id}`;
    this.deleteBtn.hidden = false;
    this.statusEl.textContent = '';
    this.syncRecurringVisibility();
    this.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  resetForm() {
    this.form.reset();
    this.form.elements.id.value = '';
    this.heading.textContent = 'Create Booking';
    this.deleteBtn.hidden = true;
    this.statusEl.textContent = '';
    this.syncRecurringVisibility();
  }

  async handleSubmit(e) {
    e.preventDefault();
    const id = this.form.elements.id.value;
    const payload = Object.fromEntries(new FormData(this.form).entries());
    const endpoint = id ? `/admin/booking/${id}` : '/admin/booking';

    this.statusEl.textContent = 'Saving...';
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        this.statusEl.textContent = `⚠️ ${data.error || 'Failed to save booking.'}`;
        return;
      }
      this.statusEl.textContent = `✅ Saved "${data.booking.name}"`;
      this.dispatchEvent(new CustomEvent('booking-saved', { bubbles: true, detail: { booking: data.booking } }));
      if (!id) {
        this.resetForm();
      }
    } catch {
      this.statusEl.textContent = '⚠️ Network error saving booking.';
    }
  }

  async handleDelete() {
    const id = this.form.elements.id.value;
    if (!id || !confirm('Permanently delete this booking?')) return;

    this.statusEl.textContent = 'Deleting...';
    try {
      const res = await fetch(`/admin/booking/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        this.statusEl.textContent = `⚠️ ${data.error || 'Failed to delete booking.'}`;
        return;
      }
      this.dispatchEvent(new CustomEvent('booking-deleted', { bubbles: true, detail: { id: data.deleted } }));
      this.resetForm();
    } catch {
      this.statusEl.textContent = '⚠️ Network error deleting booking.';
    }
  }
}

if (!customElements.get('booking-editor')) {
  customElements.define('booking-editor', BookingEditor);
}
