(() => {
  'use strict';
  const booking = document.querySelector('#booking');
  const date = booking.elements.Datum;
  const time = booking.elements.Uhrzeit;
  const note = document.querySelector('#date-note');
  const initialNote = note.textContent;
  const hours = JSON.parse(booking.dataset.hours); // Monday through Sunday, public holiday
  const vienna = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Vienna', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  });

  // Austrian public holidays. Use UTC for calendar arithmetic across clock changes.
  function holiday(iso, day) {
    if (['01-01','01-06','05-01','08-15','10-26','11-01','12-08','12-25','12-26'].includes(iso.slice(5))) return true;
    // Gregorian Easter (Meeus/Jones/Butcher).
    const y = day.getUTCFullYear(), a = y % 19, b = Math.floor(y / 100), c = y % 100;
    const h = (19*a + b - Math.floor(b/4) - Math.floor((b - Math.floor((b+8)/25) + 1)/3) + 15) % 30;
    const l = (32 + 2*(b%4) + 2*Math.floor(c/4) - h - c%4) % 7;
    const n = h + l - 7*Math.floor((a + 11*h + 22*l)/451) + 114;
    const easter = Date.UTC(y, Math.floor(n/31)-1, n%31+1);
    return [1,39,50,60].includes((day.getTime() - easter)/86400000);
  }

  function checkTime() {
    const parts = Object.fromEntries(vienna.formatToParts(new Date()).map(p => [p.type, p.value]));
    const today = [parts.year, parts.month, parts.day].join('-');
    const now = parts.hour + ':' + parts.minute;
    date.min = today;
    date.setCustomValidity('');
    time.setCustomValidity('');
    note.textContent = initialNote;
    if (!date.value || date.value < today) return;
    const day = date.valueAsDate;
    const special = holiday(date.value, day);
    const slot = hours[special ? 7 : (day.getUTCDay()+6)%7];
    if (!slot) {
      note.textContent = 'Montags bieten wir nur Lieferung an. Bitte wähle einen anderen Tag.';
      date.setCustomValidity(note.textContent);
      return;
    }
    const [open, close] = slot;
    note.textContent = (special ? 'Feiertag' : 'Geöffnet') + ' von ' + open + ' bis ' + close + ' Uhr. Küche bis 22:00 Uhr.';
    if (!time.value) return;
    if (time.value < open || time.value >= close) {
      time.setCustomValidity('Bitte wähle einen Beginn innerhalb der Öffnungszeiten.');
    } else if (date.value === today && time.value <= now) {
      time.setCustomValidity('Bitte wähle eine Uhrzeit in der Zukunft.');
    }
  }

  date.addEventListener('input', checkTime);
  time.addEventListener('input', checkTime);
  checkTime();

  for (const form of document.querySelectorAll('.inquiry-form')) {
    const button = form.querySelector('button');
    const status = form.querySelector('.form-send [role=status]');
    const fallback = form.querySelector('.form-fallback');
    const message = form.elements.Nachricht;
    function validateMessage() {
      if (message) message.setCustomValidity(message.value.trim() ? '' : 'Bitte schreibe uns eine Nachricht.');
    }
    if (message) message.addEventListener('input', validateMessage);
    form.addEventListener('input', () => {
      if (!button.disabled) {
        status.textContent = '';
        fallback.hidden = true;
      }
    });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (button.disabled || form.elements._honey.value) return;
      if (form === booking) checkTime();
      validateMessage();
      if (!form.reportValidity()) return;
      const data = Object.fromEntries(new FormData(form));
      const endpoint = new URL(form.action);
      endpoint.pathname = '/ajax' + endpoint.pathname;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 60000);
      button.disabled = true;
      form.setAttribute('aria-busy', 'true');
      fallback.hidden = true;
      status.textContent = 'Wird gesendet …';
      try {
        const response = await fetch(endpoint, {
          method: 'POST', headers: {'Content-Type': 'application/json', 'Accept': 'application/json'},
          body: JSON.stringify(data), signal: controller.signal
        });
        if (!response.ok) throw new Error('HTTP');
        const result = await response.json();
        if (result.success !== true && result.success !== 'true') throw new Error('Unconfirmed');
        form.reset();
        if (form === booking) checkTime();
        status.textContent = form === booking
          ? 'Danke für deine Anfrage! Bitte warte auf unsere Bestätigung, bevor du den Termin fest einplanst.'
          : 'Danke für deine Nachricht! Wir melden uns bei dir.';
      } catch {
        status.textContent = '';
        fallback.hidden = false;
        fallback.setAttribute('role','alert');
      } finally {
        clearTimeout(timeout);
        button.disabled = false;
        form.removeAttribute('aria-busy');
      }
    });
  }
})();
