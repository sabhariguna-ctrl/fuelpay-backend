// Letter content built from the loan data. The app only has to show it.
// Expects loan.dealer and loan.lender to be populated.
const ms = (d) => (d ? new Date(d).getTime() : undefined);
const inr = (n) => '₹' + Number(n).toLocaleString('en-IN');

// 2004-08-27 -> "27-08-2004"
const ddmmyyyy = (d) => {
  if (!d) return '';
  const x = new Date(d);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(x.getUTCDate())}-${p(x.getUTCMonth() + 1)}-${x.getUTCFullYear()}`;
};

export function lettersFor(loan) {
  const out = [];
  const t = loan.times || {};

  if (loan.done >= 2) {
    out.push({
      type: 'sanction',
      title: 'Sanction letter',
      from: loan.lender.name,
      ref: loan.sanction?.ref,
      date: ms(t.sanction),
      status: 'signed',
      actionNeeded: false,
    });
  }
  if (loan.done >= 3) {
    out.push({
      type: 'comfort',
      title: 'Legal comfort letter',
      from: `${loan.dealer.omc}${loan.dealer.region ? ` — ${loan.dealer.region}` : ''}`,
      ref: loan.letter?.ref,
      date: ms(t.letter),
      status: loan.done >= 4 ? 'accepted' : 'issued',
      actionNeeded: loan.done === 3, // the dealer still has to accept it
    });
  }
  return out.map((l) => ({ ...l, loanNo: loan.loanNo }));
}

export function sanctionLetter(loan) {
  const { dealer, lender, sanction } = loan;
  return {
    type: 'sanction',
    ref: sanction.ref,
    date: ms(loan.times.sanction),
    from: { name: lender.name, desk: 'eDFS Desk', city: lender.city },
    to: { firm: dealer.firm, outlet: `${dealer.omc} Retail Outlet`, address: dealer.address },
    title: 'Sanction Letter — Electronic Dealer Financing Scheme (eDFS)',
    subject: `Sanction of eDFS facility of ${inr(sanction.amount)}`,
    application: { no: loan.loanNo, date: ms(loan.times.request) },
    terms: [
      { label: 'Facility', value: `eDFS — inventory funding for MS / HSD purchase from ${dealer.omc}` },
      { label: 'Sanctioned amount', value: inr(sanction.amount) },
      { label: 'Rate', value: `${sanction.rate}% p.a.` },
      { label: 'Credit period', value: `${sanction.days} days` },
    ],
    signedBy: sanction.officer,
  };
}

export function comfortLetter(loan) {
  const { dealer, lender } = loan;
  return {
    type: 'comfort',
    ref: loan.letter.ref,
    date: ms(loan.times.letter),
    issuedBy: { omc: dealer.omc, office: dealer.region },
    issuedVia: 'FuelPay eDFS platform',
    title: 'Legal Comfort Letter on Dealer',
    note: '(Provided without liability)',
    to: { role: 'The Credit Manager', lender: lender.name, desk: 'eDFS Desk', city: lender.city },
    rows: [
      {
        n: 1,
        label: 'Name and address of the dealer',
        value: `M/s. ${dealer.firm}, ${dealer.omc} Retail Outlet${dealer.address ? `, ${dealer.address}` : ''}`,
      },
      { n: 2, label: 'Key person', value: `Aadhaar XXXX XXXX ${dealer.kyc?.aadhaarLast4 || ''}` },
      { n: 3, label: 'Year of appointment of dealer', value: ddmmyyyy(dealer.omcRecords?.appointedOn) },
      { n: 4, label: 'Customer (SAP) code', value: dealer.sapCode },
      { n: 5, label: 'Region code / name', value: dealer.region || '' },
    ],
    // row 6: month-wise sales in KL, Apr to Mar
    monthlySales: (dealer.monthlySales || []).map((s) => ({ fy: s.fy, ms: s.ms, hsd: s.hsd })),
    signedBy: loan.letter.officer,
    accepted: loan.done >= 4 ? { at: ms(loan.times.accept) } : null,
  };
}