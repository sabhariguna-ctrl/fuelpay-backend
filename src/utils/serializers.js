import { STAGES } from '../config/constants.js';

const ms = (d) => (d ? new Date(d).getTime() : undefined);

// Dealer -> the shape the app uses (same names as the app's `registration`)
export function dealerJson(d) {
  if (!d) return null;
  const files = {};
  for (const f of d.documents) files[f.key] = { name: f.originalName, size: f.size };

  return {
    id: d.id,
    status: d.status,
    omc: d.omc,
    sap: d.sapCode,
    region: d.region,
    firm: d.firm,
    constitution: d.constitution,
    address: d.address,
    mobile: d.mobile,
    aadhaarLast4: d.kyc?.aadhaarLast4,
    pan: d.kyc?.pan,
    gstin: d.kyc?.gstin,
    files,
    submittedAt: d.submittedAt,
    approvedAt: d.approvedAt,
    supply: d.supply,
    credit: d.credit,
    limit: d.limit,
  };
}

// Loan -> the shape the app uses (same names as the app's `loan`). Times are in milliseconds.
// Expects dealer and lender to be populated.
export function loanJson(l) {
  const dealer = l.dealer?.firm ? l.dealer : null;
  const lender = l.lender?.code ? l.lender : null;
  const t = l.times || {};

  return {
    id: l.loanNo,
    amount: l.requested.amount,
    days: l.requested.days,
    done: l.done,
    times: STAGES.slice(0, l.done).map((s) => ms(t[s.key])),

    lender: lender
      ? {
          id: lender.code,
          name: lender.name,
          type: lender.type,
          color: lender.color,
          city: lender.city,
          rate: l.offer?.rate ?? lender.rate,
        }
      : null,
    offer: l.offer?.rate != null
      ? { rate: l.offer.rate, feePct: l.offer.feePct, fee: l.offer.fee, interest: l.offer.interest, total: l.offer.total, apr: l.offer.apr }
      : null,

    sanction: l.sanction?.amount
      ? { amount: l.sanction.amount, rate: l.sanction.rate, days: l.sanction.days, officer: l.sanction.officer, ref: l.sanction.ref, at: ms(t.sanction) }
      : undefined,
    letter: l.done >= 3 ? { officer: l.letter?.officer, ref: l.letter?.ref, signedAt: ms(t.letter) } : undefined,
    accepted: l.done >= 4 ? { at: ms(t.accept) } : undefined,
    disbursement: l.disbursement?.utr
      ? {
          utr: l.disbursement.utr,
          amount: l.disbursement.amount,
          interest: l.disbursement.interest,
          due: l.disbursement.due,
          at: ms(t.disburse),
          dueAt: ms(l.disbursement.dueAt),
        }
      : undefined,
    repayment: l.done >= 6 ? { at: ms(t.repay), mode: l.repayment?.mode } : undefined,

    defaultAt: ms(l.defaultAt),
    supplyStoppedAt: ms(l.supplyStoppedAt),
    supplyResumedAt: ms(l.supplyResumedAt),

    // Who the dealer is (for the bank and OMC screens)
    dealer: dealer
      ? {
          id: dealer.id,
          firm: dealer.firm,
          sap: dealer.sapCode,
          omc: dealer.omc,
          region: dealer.region,
          address: dealer.address,
          supply: dealer.supply,
          credit: dealer.credit,
          limit: dealer.limit,
        }
      : null,
  };
}