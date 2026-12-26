// Letter reference numbers, same pattern as the app

// "Partner Bank A" -> "PBA"
export const lenderInitials = (name) =>
  name
    .split(' ')
    .map((w) => w[0])
    .join('');

// "Trichy Retail RO" -> "TRRO" (fully capitalised words keep all their letters)
export const codeOf = (text = '') =>
  text
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (w === w.toUpperCase() ? w : w[0]))
    .join('')
    .toUpperCase();

// "EDFS-2026-1187" -> "1187"
const seq = (loanNo) => loanNo.split('-').pop();

export const sanctionRef = (loan, lender, at) =>
  `${lenderInitials(lender.name)}/SAN/${at.getFullYear()}/${seq(loan.loanNo)}`;

export const letterRef = (loan, dealer, lender) =>
  `${codeOf(dealer.region)}/ABN/RET/e-DFS/${lenderInitials(lender.name)}/${seq(loan.loanNo)}`;