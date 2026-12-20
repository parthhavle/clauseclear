import type { AuditResult } from '../types';

const PAGE1 = ['RESIDENTIAL RENTAL AGREEMENT  (Page 1 of 2)', '', 'Tenant: Priya Ramesh Deshmuk', 'PIN: 411081      DOB: 14-03-1996', 'Monthly rent: Rs 18,000     Term: 11 months',
  'Security deposit: Rs 54,000 (3 months)', '', '6. The deposit is NON-REFUNDABLE if the Tenant vacates', '   before 11 months for any reason, including the', "   landlord's failure to repair essential services."];
const PAGE2 = ['RESIDENTIAL RENTAL AGREEMENT  (Page 2 of 2)', '', '9. (fine print) Rent shall increase automatically by 15%', '   on every renewal, without further notice.', '', 'Tenant signature: ____________   Date: ________'];
const ID = ['NATIONAL ID CARD', '', 'Name: PRIYA RAMESH DESHMUKH', 'DOB: 14-03-1996', 'PIN: 411018', 'Valid until: 14-03-2025'];

function draw(lines: string[], bg: string, w = 900, h = lines.length > 8 ? 520 : 420): Promise<Blob> {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d')!; x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = '#111';
  lines.forEach((l, i) => { x.font = i === 0 ? 'bold 28px serif' : '22px serif'; x.fillText(l, 36, 60 + i * 38); });
  return new Promise(r => c.toBlob(b => r(b!), 'image/jpeg', 0.9));
}
export const renderDemoFiles = async () => ({
  pages: [await draw(PAGE1, '#fff'), await draw(PAGE2, '#fff')], id: await draw(ID, '#dbeafe'),
});

/** Offline fallback for stage Wi-Fi failures. Same shape as the live response. */
export const DEMO_SNAPSHOT: AuditResult = {
  documentType: 'Residential Rental Agreement', safetyScore: 24,
  plainSummary: 'This is an 11-month rental at Rs 18,000 a month with a Rs 54,000 deposit. Two clauses put your money at risk: you can lose the whole deposit by leaving early, and the rent jumps 15% every renewal. Your name and PIN code on the form also do not match your ID.',
  redFlags: [
    { severity: 'CRITICAL', pageRef: 'Page 1, clause 6', exactQuote: 'The deposit is NON-REFUNDABLE if the Tenant vacates before 11 months for any reason', plainExplanation: 'Leave early for any reason, even because the landlord will not fix the water or power, and you lose the full deposit.', financialImpact: 'Up to Rs 54,000 lost.', counterProposalScript: 'Hello, before I sign: please change clause 6 so the deposit is refundable, less documented damage, when the landlord fails to repair essential services. Happy to sign once that is updated.' },
    { severity: 'CRITICAL', pageRef: 'Page 2, clause 9', exactQuote: 'Rent shall increase automatically by 15% on every renewal, without further notice.', plainExplanation: 'Your rent rises 15% each renewal with no chance to negotiate or even be told.', financialImpact: 'Rs 18,000 becomes Rs 20,700 next year, about Rs 31,000 more over two renewals.', counterProposalScript: 'Hello, could clause 9 say any increase is capped at 5%, agreed in writing 60 days before renewal? Then I am ready to sign.' },
    { severity: 'INFO', pageRef: 'Page 1', exactQuote: 'Term: 11 months', plainExplanation: 'The term is under a year, so the 15% rise comes into play soon.', financialImpact: 'Renewal paperwork in 11 months.', counterProposalScript: 'Could we set a 24-month term with the rent fixed for the full period?' },
  ],
  idMismatches: [
    { field: 'Surname', idValue: 'DESHMUKH', documentValue: 'Deshmuk', fixInstruction: 'Correct the tenant name on the form to Deshmukh.' },
    { field: 'PIN code', idValue: '411018', documentValue: '411081', fixInstruction: 'The last two digits are swapped. Write 411018.' },
    { field: 'ID expiry', idValue: '14-03-2025', documentValue: '(not on form)', fixInstruction: 'Your ID has expired. Bring a valid ID or the application may be rejected.' },
  ],
  fillGuide: [
    { boxOrSection: 'Tenant name', action: 'WRITE', exactTextToWrite: 'Priya Ramesh Deshmukh', reason: 'Must match your ID letter for letter.' },
    { boxOrSection: 'PIN code', action: 'WRITE', exactTextToWrite: '411018', reason: 'Matches your ID.' },
    { boxOrSection: 'Clause 6 and clause 9', action: 'LEAVE_BLANK', exactTextToWrite: '', reason: 'Do not initial these until the landlord agrees to your changes.' },
    { boxOrSection: 'Tenant signature', action: 'SIGN', exactTextToWrite: '', reason: 'Sign only after the clauses and ID details are fixed.' },
  ],
};
