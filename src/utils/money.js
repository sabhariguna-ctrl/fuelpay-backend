// All money calculations live here (server is the source of truth, same formulas as the app)
export const interestFor = (amount, ratePct, days) => Math.round((amount * (ratePct / 100) * days) / 365);

export const feeFor = (amount, feePct) => Math.round((amount * feePct) / 100);

// APR = (interest + fees) / amount, scaled to a full year
export const aprFor = (amount, interest, fee, days) =>
  Number((((interest + fee) / amount) * (365 / days) * 100).toFixed(2));

export function quote(amount, days, lender) {
  const interest = interestFor(amount, lender.rate, days);
  const fee = feeFor(amount, lender.feePct);
  return {
    rate: lender.rate,
    feePct: lender.feePct,
    fee,
    interest,
    total: amount + interest + fee,
    apr: aprFor(amount, interest, fee, days),
  };
}