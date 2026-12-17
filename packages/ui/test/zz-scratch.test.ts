import { it } from 'vitest';
it('probe', () => {
  const out: string[] = [];
  for (const loc of ['ar', 'ar-EG', 'ar-AE', 'he', 'fa', 'ur', 'en-IN']) {
    for (const v of [-1200, 1200]) {
      const s = new Intl.NumberFormat(loc, { style: 'currency', currency: 'INR', signDisplay: 'exceptZero' }).format(v);
      document.body.innerHTML = `<div dir="rtl" lang="${loc}" style="font:16px monospace;width:400px"><span id=a>${s}</span></div>`;
      const sp = document.getElementById('a')!; const t = sp.firstChild!;
      const r = document.createRange(); const rects: string[] = [];
      for (let i = 0; i < s.length; i++) { r.setStart(t, i); r.setEnd(t, i + 1); const b = r.getBoundingClientRect(); rects.push(`${s.codePointAt(i)!.toString(16)}@${Math.round(b.left)}`); }
      out.push(`${loc} ${v}: ${JSON.stringify(s)} ${rects.join(' ')}`);
    }
  }
  throw new Error('PROBE\n' + out.join('\n'));
});
