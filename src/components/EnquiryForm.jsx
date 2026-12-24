import React, { useState } from 'react';
import { SITE } from '../site.js';

const SIDE_FIELDS = [
  { id: 'name', type: 'text', label: 'Your Name', ph: 'Your Name *', req: true, w: '100' },
  { id: 'email', type: 'email', label: 'Email', ph: 'Email *', req: true, w: '100' },
  { id: 'phone', type: 'tel', label: 'Phone', ph: 'Phone', req: false, w: '100' },
  { id: 'message', type: 'textarea', label: 'Message', ph: 'Your Requirement', req: false, w: '100', rows: 4 },
];

/*
  Sends the entry to SITE.formEndpoint when one is configured (JSON POST).
  With no endpoint it opens the visitor's own email app with the entry filled in,
  so nothing is ever reported as sent unless it really was.
*/
export default function EnquiryForm({ fields = SIDE_FIELDS, btn = 'Submit', subject, name = 'Enquiry', showLabels = false, okText, errText, btnW = '100', btnAlign = 'stretch', page }) {
  const [vals, setVals] = useState({});
  const [state, setState] = useState('idle'); // idle | sending | sent | mail | error
  const set = (id) => (e) => setVals((v) => ({ ...v, [id]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const lines = fields.map((f) => `${f.label || f.ph || f.id}: ${vals[f.id] || ''}`);
    const subj = subject || `${name} - ${SITE.short} website`;
    if (SITE.formEndpoint) {
      setState('sending');
      try {
        const r = await fetch(SITE.formEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ form: name, subject: subj, page: page || (typeof location !== 'undefined' ? location.href : ''), fields: vals }),
        });
        if (!r.ok) throw new Error('bad status');
        setState('sent');
        setVals({});
      } catch (err) {
        setState('error');
      }
      return;
    }
    const body = `${lines.join('\n')}\n\nPage: ${typeof location !== 'undefined' ? location.href : ''}`;
    window.location.href = `mailto:${SITE.email}?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(body)}`;
    setState('mail');
  };

  return (
    <form className="ef" onSubmit={submit} noValidate={false}>
      {fields.map((f) => {
        const common = { id: `f-${name}-${f.id}`.replace(/\s+/g, '-'), name: f.id, required: f.req, placeholder: f.ph || undefined, value: vals[f.id] || '', onChange: set(f.id), className: 'ff' };
        return (
          <div className="ef-row" key={f.id} style={{ width: `${f.w || 100}%` }}>
            {showLabels && f.label ? <label htmlFor={common.id}>{f.label}{f.req ? ' *' : ''}</label> : <label htmlFor={common.id} className="sr">{f.label || f.ph}</label>}
            {f.type === 'textarea' ? (
              <textarea rows={f.rows || 4} {...common} />
            ) : f.type === 'select' ? (
              <select {...common}>
                <option value="">{f.ph || 'Select'}</option>
                {String(f.opts || '').split('\n').filter(Boolean).map((o) => <option key={o} value={o.split('|').pop()}>{o.split('|')[0]}</option>)}
              </select>
            ) : (
              <input type={['email', 'tel', 'number', 'url', 'date'].includes(f.type) ? f.type : 'text'} {...common} />
            )}
          </div>
        );
      })}
      <div className={`ef-row ef-btn al-${btnAlign}`} style={{ width: `${btnW || 100}%` }}>
        <button type="submit" className="fbtn" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : btn}</button>
      </div>
      <p className="ef-msg" role="status" aria-live="polite">
        {state === 'sent' && (okText || 'Thank you. Your message has been sent.')}
        {state === 'error' && `${errText || 'The message could not be sent.'} Please email ${SITE.email}.`}
        {state === 'mail' && `Your email app should now be open with the message ready to send to ${SITE.email}.`}
      </p>
    </form>
  );
}
