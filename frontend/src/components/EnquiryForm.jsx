import React, { useState } from 'react';
import { SITE } from '../site.js';

const SIDE_FIELDS = [
  { id: 'name', type: 'text', label: 'Your Name', ph: 'Your Name *', req: true, w: '100' },
  { id: 'email', type: 'email', label: 'Email', ph: 'Email *', req: true, w: '100' },
  { id: 'phone', type: 'tel', label: 'Phone', ph: 'Phone', req: false, w: '100' },
  { id: 'message', type: 'textarea', label: 'Message', ph: 'Your Requirement', req: false, w: '100', rows: 4 },
];

// What a field holds, so phones offer the visitor's own saved details.
const AUTO = { name: 'name', email: 'email', tel: 'tel', phone: 'tel', country: 'country-name' };
const autoFor = (f) => AUTO[f.id] || AUTO[f.type] || (/company/i.test(f.label || '') ? 'organization' : /city/i.test(f.label || '') ? 'address-level2' : /country/i.test(f.label || '') ? 'country-name' : undefined);

/*
  Sends the entry to SITE.formEndpoint when one is configured: a JSON POST, or a
  multipart POST (fields "form", "subject", "page", "fields" as JSON, plus the files)
  when the visitor has chosen a file.
  With no endpoint it opens the visitor's own email app with the entry filled in,
  so nothing is ever reported as sent unless it really was. An email link cannot
  carry a file, so the visitor is asked to attach it there.
*/
export default function EnquiryForm({ fields = SIDE_FIELDS, btn = 'Submit', subject, name = 'Enquiry', showLabels = false, okText, errText, btnW = '100', btnAlign = 'stretch', btnSize = 'sm', page }) {
  const [vals, setVals] = useState({});
  const [files, setFiles] = useState({});
  const [state, setState] = useState('idle'); // idle | sending | sent | mail | error
  const set = (id) => (e) => setVals((v) => ({ ...v, [id]: e.target.value }));
  const pick = (id) => (e) => setFiles((v) => ({ ...v, [id]: e.target.files && e.target.files[0] ? e.target.files[0] : null }));
  const chosen = Object.entries(files).filter(([, f]) => f);

  const submit = async (e) => {
    e.preventDefault();
    const lines = fields.map((f) => `${f.label || f.ph || f.id}: ${f.type === 'upload' ? (files[f.id] ? `${files[f.id].name} (attached to this email)` : '') : vals[f.id] || ''}`);
    const subj = subject || `${name} - ${SITE.short} website`;
    if (SITE.formEndpoint) {
      setState('sending');
      try {
        const entry = { form: name, subject: subj, page: page || (typeof location !== 'undefined' ? location.href : ''), fields: vals };
        let req = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entry) };
        if (chosen.length) {
          const fd = new FormData();
          Object.entries(entry).forEach(([k, v]) => fd.append(k, typeof v === 'string' ? v : JSON.stringify(v)));
          chosen.forEach(([id, f]) => fd.append(id, f, f.name));
          req = { method: 'POST', body: fd };
        }
        const r = await fetch(SITE.formEndpoint, req);
        if (!r.ok) throw new Error('bad status');
        setState('sent');
        setVals({});
        setFiles({});
        e.target.reset();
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
        const common = { id: `f-${name}-${f.id}`.replace(/\s+/g, '-'), name: f.id, required: f.req, placeholder: f.ph || undefined, value: vals[f.id] || '', onChange: set(f.id), className: 'ff', autoComplete: autoFor(f) };
        return (
          <div className="ef-row" key={f.id} style={{ width: `${f.w || 100}%` }}>
            {showLabels && f.label ? <label htmlFor={common.id}>{f.label}{f.req ? ' *' : ''}</label> : <label htmlFor={common.id} className="sr">{f.label || f.ph}</label>}
            {f.type === 'upload' ? (
              // a file chooser, with its name shown since it has no placeholder to carry it
              <label className="ff ff-file" htmlFor={common.id}>
                <span>{f.label || 'Upload'}{f.req ? ' *' : ''}</span>
                <input type="file" id={common.id} name={f.id} required={f.req} onChange={pick(f.id)} />
              </label>
            ) : f.type === 'textarea' ? (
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
        <button type="submit" className={`fbtn fbtn-${btnSize || 'sm'}`} disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : btn}</button>
      </div>
      <p className="ef-msg" role="status" aria-live="polite">
        {state === 'sent' && (okText || 'Thank you. Your message has been sent.')}
        {state === 'error' && `${errText || 'The message could not be sent.'} Please email ${SITE.email}.`}
        {state === 'mail' && `Your email app should now be open with the message ready to send to ${SITE.email}.${chosen.length ? ` Please attach ${chosen.map(([, f]) => f.name).join(', ')} to that email before sending.` : ''}`}
      </p>
    </form>
  );
}
