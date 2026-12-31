import crypto from 'crypto';
import Dealer from '../models/Dealer.js';
import Lender from '../models/Lender.js';
import Loan from '../models/Loan.js';
import { ACTOR, CREDIT_DAYS, MIN_LOAN, STAGES } from '../config/constants.js';
import { logActivity } from '../utils/activity.js';
import { httpError } from '../utils/httpError.js';
import { nextLoanNo } from '../utils/loanNo.js';
import { interestFor, quote } from '../utils/money.js';
import { lenderInitials, letterRef, sanctionRef } from '../utils/refs.js';
import { issueOtp, verifyOtpProof } from './otp.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const inr = (n) => '₹' + Number(n).toLocaleString('en-IN');

export const reload = (id) => Loan.findById(id).populate('dealer').populate('lender');

// Audit trail entry for a loan that is already loaded (dealer populated)
const log = (loan, role, text) =>
  logActivity({ dealer: loan.dealer._id, loan: loan._id, role, actor: ACTOR[role], text });

export function assertStage(loan, done, message) {
  if (loan.done !== done) throw httpError(409, message || 'This step is not available for this loan right now');
}

// Moves a loan from stage `fromDone` to the next one. The database checks the stage in the same
// operation, so a double tap or two officers acting together cannot run the same step twice.
async function transition(loan, fromDone, set = {}, extraFilter = {}) {
  const stageKey = STAGES[fromDone].key; // done = 1 finishes 'sanction', done = 2 finishes 'letter' ...
  const updated = await Loan.findOneAndUpdate(
    { _id: loan._id, done: fromDone, ...extraFilter },
    { $set: { ...set, done: fromDone + 1, [`times.${stageKey}`]: new Date() } },
    { returnDocument: 'after' }
  );
  if (!updated) throw httpError(409, 'This step was already done or is not available now');
  return updated;
}

// ---------- Dealer: offers and request ----------

function assertCanBorrow(dealer) {
  if (dealer.status !== 'approved') throw httpError(409, 'Complete your registration first');
  if (!dealer.limit?.sanctioned) throw httpError(409, 'Your limit is pending bank sanction');
  if (dealer.supply !== 'active') throw httpError(409, 'Supply is stopped for your outlet. Clear your dues first');
}

function checkRequest(dealer, amount, days) {
  assertCanBorrow(dealer);
  if (!CREDIT_DAYS.includes(days)) throw httpError(400, `Credit period must be ${CREDIT_DAYS.join(', ')} days`);
  if (amount < MIN_LOAN) throw httpError(400, `Minimum amount is ${inr(MIN_LOAN)}`);
  const available = dealer.limit.sanctioned - dealer.limit.utilised;
  if (amount > available) throw httpError(400, `Amount is more than your available limit (${inr(available)})`);
}

const lenderBrief = (l) => ({ id: l.code, name: l.name, type: l.type, color: l.color, city: l.city, decision: l.decision });

// Offers from the lenders that have an eDFS tie-up with the dealer's OMC
export async function buildOffers(dealer, amount, days) {
  checkRequest(dealer, amount, days);
  const lenders = await Lender.find({ active: true, omcs: dealer.omc }).sort('rate');
  const best = lenders.length ? Math.min(...lenders.map((l) => l.rate)) : null;
  return lenders.map((l) => ({ lender: lenderBrief(l), ...quote(amount, days, l), best: l.rate === best }));
}

export async function createLoan(dealer, { amount, days, lenderId }) {
  checkRequest(dealer, amount, days);

  const running = await Loan.exists({ dealer: dealer._id, done: { $lt: 6 } });
  if (running) throw httpError(409, 'You already have a running loan');

  const lender = await Lender.findOne({ code: lenderId, active: true, omcs: dealer.omc });
  if (!lender) throw httpError(404, 'This lender is not available for your OMC');

  const now = new Date();
  let loan;
  try {
    loan = await Loan.create({
      loanNo: await nextLoanNo(now),
      dealer: dealer._id,
      lender: lender._id,
      requested: { amount, days },
      offer: quote(amount, days, lender),
      done: 1,
      times: { request: now },
    });
  } catch (err) {
    if (err.code === 11000) throw httpError(409, 'You already have a running loan');
    throw err;
  }

  await logActivity({ dealer: dealer._id, loan: loan._id, role: 'dealer', actor: ACTOR.dealer, text: 'Requested eDFS loan' });
  return reload(loan._id);
}

// ---------- Bank: sanction ----------

export async function sanction(loan, user, { amount, rate, days }) {
  assertStage(loan, 1, 'This loan is already sanctioned');
  if (!CREDIT_DAYS.includes(days)) throw httpError(400, `Credit period must be ${CREDIT_DAYS.join(', ')} days`);
  if (amount > loan.requested.amount) throw httpError(400, 'Sanction amount cannot be more than the requested amount');

  const ref = sanctionRef(loan, loan.lender, new Date());
  await transition(loan, 1, { sanction: { amount, rate, days, officer: user.name, ref } });
  await log(loan, 'bank', STAGES[1].label);
  return reload(loan._id);
}

// ---------- OMC: comfort letter ----------

export async function issueComfortLetter(loan, user) {
  assertStage(loan, 2, 'The comfort letter can be issued only after the bank sanctions the loan');
  if (loan.dealer.supply !== 'active') throw httpError(409, 'Supply is stopped for this outlet');

  await transition(loan, 2, {
    letter: { officer: user.name, ref: letterRef(loan, loan.dealer, loan.lender) },
  });
  await log(loan, 'omc', STAGES[2].label);
  return reload(loan._id);
}

// ---------- Dealer: accept with OTP e-sign ----------

export async function requestAcceptOtp(loan, user) {
  assertStage(loan, 3, 'There is no comfort letter waiting for your acceptance');
  return issueOtp(user.mobile, 'esign');
}

export async function acceptLetter(loan, user, proof) {
  assertStage(loan, 3, 'There is no comfort letter waiting for your acceptance');
  await verifyOtpProof(user.mobile, 'esign', proof);
  await transition(loan, 3, { accepted: { aadhaarLast4: loan.dealer.kyc?.aadhaarLast4 } });
  await log(loan, 'dealer', STAGES[3].label);
  return reload(loan._id);
}

// ---------- Bank: disburse ----------

export async function disburse(loan) {
  assertStage(loan, 4, 'The dealer has not accepted the comfort letter yet');

  const s = loan.sanction;
  const interest = interestFor(s.amount, s.rate, s.days);
  const now = Date.now();
  const utr = `${lenderInitials(loan.lender.name)}N${crypto.randomInt(100000000, 1000000000)}`;

  await transition(loan, 4, {
    disbursement: { utr, amount: s.amount, interest, due: s.amount + interest, dueAt: new Date(now + s.days * DAY_MS) },
  });
  await Dealer.updateOne({ _id: loan.dealer._id }, { $inc: { 'limit.utilised': s.amount } });
  await log(loan, 'bank', STAGES[4].label);
  return reload(loan._id);
}

// ---------- Dealer: repay ----------

export async function repay(loan, mode) {
  assertStage(loan, 5, 'There is nothing to repay right now');
  const amount = loan.disbursement.amount;

  await transition(loan, 5, { repayment: { mode } });
  // Limit comes back. Two plain updates (an update pipeline is not allowed in this Mongoose version).
  await Dealer.updateOne({ _id: loan.dealer._id }, { $inc: { 'limit.utilised': -amount } });
  await Dealer.updateOne({ _id: loan.dealer._id, 'limit.utilised': { $lt: 0 } }, { $set: { 'limit.utilised': 0 } }); // never below zero
  await log(loan, 'dealer', STAGES[5].label);

  // Repaying lifts the stop-supply automatically
  const resumed = await Dealer.findOneAndUpdate({ _id: loan.dealer._id, supply: 'stopped' }, { $set: { supply: 'active' } });
  if (resumed) {
    await Loan.updateOne({ _id: loan._id }, { $set: { supplyResumedAt: new Date() } });
    await log(loan, 'omc', 'Supply resumed');
  }
  return reload(loan._id);
}

// ---------- Default and stop supply ----------

export async function raiseDefault(loan) {
  assertStage(loan, 5, 'A default can be raised only for a disbursed loan');
  const updated = await Loan.findOneAndUpdate(
    { _id: loan._id, done: 5, defaultAt: null },
    { $set: { defaultAt: new Date() } },
    { returnDocument: 'after' }
  );
  if (!updated) throw httpError(409, 'A default is already raised for this loan');
  await log(loan, 'bank', 'Default raised, OMC notified');
  return reload(loan._id);
}

export async function stopSupply(loan) {
  assertStage(loan, 5, 'Supply can be stopped only for a disbursed loan');
  if (!loan.defaultAt) throw httpError(409, 'The bank has not raised a default for this loan');

  const stopped = await Dealer.findOneAndUpdate({ _id: loan.dealer._id, supply: 'active' }, { $set: { supply: 'stopped' } });
  if (!stopped) throw httpError(409, 'Supply is already stopped');

  await Loan.updateOne({ _id: loan._id }, { $set: { supplyStoppedAt: new Date() } });
  await log(loan, 'omc', 'Supply stopped');
  return reload(loan._id);
}

export async function resumeSupply(loan) {
  if (!loan.supplyStoppedAt || loan.supplyResumedAt) throw httpError(409, 'Supply is not stopped for this loan');
  await Dealer.updateOne({ _id: loan.dealer._id }, { $set: { supply: 'active' } });
  await Loan.updateOne({ _id: loan._id }, { $set: { supplyResumedAt: new Date() } });
  await log(loan, 'omc', 'Supply resumed');
  return reload(loan._id);
}
