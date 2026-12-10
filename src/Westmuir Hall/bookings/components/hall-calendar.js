// js/hall-calendar.js
import { GeneratorBase } from 'js/generator-base.js';

class HallCalendar extends GeneratorBase {
  connectedCallback() {
    this.view = 'month'; // 'week' | 'day' land in phase 2
    this.anchor = null; // YYYY-MM-DD; default set from server response.today
    this.data = null; // last response body
    this.addEventListener('click', e => this.onClick(e));
    this.load(this.anchor);
  }

  /**
   * Format a booking's time range for display.
   */
  formatTimeRange(startTime, endTime) {
    if (startTime && endTime) return `${startTime}–${endTime}`;
    if (startTime) return `${startTime}`;
    return 'All day';
  }

  escapeHtml(str) {
    return String(str ?? '').replace(
      /[&<>"']/g,
      ch =>
        ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;',
        })[ch],
    );
  }

  safeHref(url) {
    if (!url) return '';
    try {
      const u = new URL(url, location.href);
      return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : '';
    } catch {
      return '';
    }
  }

  async load(date) {
    const month = (date || new Date().toISOString()).slice(0, 7);
    this.classList.add('is-loading');
    try {
      const res = await fetch(`/api/calendarJson?month=${month}`);
      if (!res.ok) throw new Error('Calendar fetch failed');
      this.data = await res.json();
      this.anchor = this.anchor || this.data.today;
      this.render();
    } catch (err) {
      console.error(err);
      this.innerHTML = `<p class="error-text">⚠️ Unable to load calendar right now.</p>`;
    } finally {
      this.classList.remove('is-loading');
    }
  }

  onClick(e) {
    const nav = e.target.closest('[data-nav]');
    if (nav) {
      const dir = nav.dataset.nav; // 'prev' | 'next'
      const [y, m] = this.data.month.split('-').map(Number);
      const next = new Date(Date.UTC(y, m - 1 + (dir === 'next' ? 1 : -1), 1));
      this.load(next.toISOString().slice(0, 7) + '-01');
      return;
    }
    const dayBtn = e.target.closest('.calendar-day-btn');
    if (dayBtn) {
      e.stopPropagation();
      // preserve existing htmx drilldown behaviour
      const date = dayBtn.dataset.date;
      if (window.htmx) {
        htmx.ajax('GET', `/api/day-bookings?date=${date}`, '#day-bookings-panel');
      }
      return;
    }
  }

  render() {
    const { bookings, month, today } = this.data;
    const [year, monthNum] = month.split('-').map(Number);
    const daysInMonth = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();
    const firstWeekday = (new Date(Date.UTC(year, monthNum - 1, 1)).getUTCDay() + 6) % 7;
    const monthLabel = new Intl.DateTimeFormat('en-GB', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(year, monthNum - 1, 1)));

    const byDate = new Map();
    for (const item of bookings) {
      if (!byDate.has(item.date)) byDate.set(item.date, []);
      byDate.get(item.date).push(item);
    }

    let cells = '';
    for (let i = 0; i < firstWeekday; i++) {
      cells += '<div class="calendar-cell empty" aria-hidden="true"></div>';
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${month}-${String(day).padStart(2, '0')}`;
      const dayEvents = byDate.get(dateStr) || [];
      const isToday = dateStr === today ? ' is-today' : '';
      const eventsHtml = dayEvents.map(ev => this.renderEventCard(ev)).join('');
      cells += `
        <div class="calendar-cell${isToday}" data-date="${dateStr}">
          <button type="button" class="calendar-day-btn" data-date="${dateStr}">
            <span class="day-number">${day}</span>
          </button>
          ${dayEvents.length ? `<ul class="calendar-events">${eventsHtml}</ul>` : ''}
        </div>`;
    }

    this.innerHTML = `
      <div class="hall-calendar">
        <div class="calendar-header">
          <button type="button" class="calendar-nav-btn" data-nav="prev">← Prev</button>
          <h3 class="calendar-title">${monthLabel}</h3>
          <button type="button" class="calendar-nav-btn" data-nav="next">Next →</button>
        </div>
        <div class="calendar-weekdays">
          <span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span>
          <span>Fri</span><span>Sat</span><span>Sun</span>
        </div>
        <div class="calendar-grid">${cells}</div>
      </div>`;
  }

  renderEventCard(ev) {
    const timeText = this.formatTimeRange(ev.start_time, ev.end_time);
    const statusLabel = ev.status === 'tentative' ? 'Hold' : 'Approved';
    const statusClass = ev.status === 'tentative' ? 'status-tentative' : 'status-approved';

    const href = this.safeHref(ev.url);
    const nameHtml = href
      ? `<a href="${this.escapeHtml(href)}" onclick="event.stopPropagation()">${this.escapeHtml(ev.name)}</a>`
      : this.escapeHtml(ev.name);

    const showStatus = ev.status === 'tentative';
    const statusHtml = showStatus ? `<span class="event-status">${statusLabel}</span>` : '';

    return `
  <li class="calendar-event ${statusClass}">
    <span class="event-time">${timeText}</span>
    <span class="event-name">${nameHtml}</span>
    ${statusHtml}
  </li>`;
  }
}

customElements.define('hall-calendar', HallCalendar);
