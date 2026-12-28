import User from '../models/User.js';
import Dealer from '../models/Dealer.js';
import Lender from '../models/Lender.js';
import Loan from '../models/Loan.js';
import { OMCS, STAGES } from '../config/constants.js';
import { baseline, useBaseline } from '../config/adminBaseline.js';
import { httpError } from '../utils/httpError.js';
import { loanJson } from '../utils/serializers.js';

const CR = 10000000;
const DAY_MS = 24 * 60 * 60 * 1000;
const MONTHS = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'];

const sum = (a) => a.reduce((x, y) => x + y, 0);
const round1 = (n) => Math.round(n * 10) / 10;
const round2 = (n) => Math.round(n * 100) / 100;
const crText = (n) => `₹${n.toFixed(2)} Cr`;
const monthIdx = (d) => (d.getMonth() + 9) % 12; // Apr = 0 ... Mar = 11
const fyStart = (d) => (d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1); // financial year runs Apr to Mar
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ---------- Dashboard: baseline figures + live data ----------
// Computed in memory, fine for a demo-size database. For thousands of loans move this to
// aggregation pipelines or a cached summary.
export async function dashboard(now = new Date()) {
  const [loans, dealers, lenders] = await Promise.all([
    Loan.find().populate('dealer', 'omc').populate('lender', 'code').lean(),
    Dealer.find({ status: 'approved' }).select('omc behaviour supply approvedAt').lean(),
    Lender.find({ active: true }).sort('rate').lean(),
  ]);
  const b = baseline;
  const thisFy = fyStart(now);
  const amt = (l) => l.disbursement?.amount || 0;

  const funded = loans.filter((l) => l.done >= 5 && l.times?.disburse);
  const fundedFy = funded.filter((l) => fyStart(new Date(l.times.disburse)) === thisFy);
  const liveDisbursed = sum(fundedFy.map(amt));
  const liveOutstanding = sum(loans.filter((l) => l.done === 5).map(amt));

  // monthly disbursement (₹ Cr)
  const monthlyLive = Array(12).fill(0);
  for (const l of fundedFy) monthlyLive[monthIdx(new Date(l.times.disburse))] += amt(l);
  let last = Math.max(Object.keys(b.monthlyCr).length - 1, 0);
  monthlyLive.forEach((v, i) => {
    if (v > 0) last = Math.max(last, i);
  });
  if (!useBaseline) last = Math.max(last, monthIdx(now));
  const monthly = MONTHS.slice(0, last + 1).map((m, i) => [m, round2((b.monthlyCr[m] || 0) + monthlyLive[i] / CR)]);

  // pipeline: loans at each stage
  const pipelineLive = Array(STAGES.length).fill(0);
  for (const l of loans) pipelineLive[l.done - 1] += 1;

  // OMC-wise and lender-wise
  const omcAmt = Object.fromEntries(OMCS.map((o) => [o, 0]));
  const lenderAmt = {};
  for (const l of fundedFy) {
    if (l.dealer?.omc) omcAmt[l.dealer.omc] += amt(l);
    if (l.lender?.code) lenderAmt[l.lender.code] = (lenderAmt[l.lender.code] || 0) + amt(l);
  }
  const countBy = (key, val) => dealers.filter((d) => d[key] === val).length;

  // KPI helpers
  const dealersTotal = b.dealers + dealers.length;
  const activeLive = new Set(loans.map((l) => String(l.dealer?._id))).size;
  const activeTotal = b.activeAccounts + activeLive;
  const newThisMonth = dealers.filter(
    (d) => d.approvedAt && d.approvedAt.getFullYear() === now.getFullYear() && d.approvedAt.getMonth() === now.getMonth()
  ).length;
  const stopped = dealers.filter((d) => d.supply === 'stopped').length;

  const approvals = loans.filter((l) => l.done >= 2 && l.times?.sanction && l.times?.request);
  const liveApprovalDays = approvals.length
    ? sum(approvals.map((l) => (new Date(l.times.sanction) - new Date(l.times.request)) / DAY_MS)) / approvals.length
    : 0;
  const approvalDays = useBaseline ? b.avgApprovalDays : liveApprovalDays;

  const disbursedCr = b.disbursedCr + liveDisbursed / CR;
  const outstandingCr = b.outstandingCr + liveOutstanding / CR;

  return {
    illustrative: useBaseline,
    period: `FY ${thisFy}-${String((thisFy + 1) % 100).padStart(2, '0')} · Apr – ${MONTHS[last]} · all OMCs and partner lenders`,
    headline: { disbursed: crText(disbursedCr), outstanding: crText(outstandingCr) },
    kpis: [
      { label: 'Dealers onboarded', value: String(dealersTotal), note: `+${b.dealersThisMonth + newThisMonth} this month`, tone: 'good' },
      {
        label: 'Active eDFS accounts',
        value: String(activeTotal),
        note: `${dealersTotal ? Math.round((activeTotal / dealersTotal) * 100) : 0}% of dealers`,
        tone: 'good',
      },
      { label: 'Disbursed FY 26-27', value: crText(disbursedCr), note: b.disbursedNote, tone: 'good' },
      { label: 'Outstanding', value: crText(outstandingCr), note: b.outstandingNote, tone: 'muted' },
      { label: 'Stop supply active', value: String(b.stopSupplyActive + stopped), note: b.stopSupplyNote, tone: 'bad' },
      {
        label: 'Avg approval time',
        value: approvalDays ? `${round1(approvalDays)} days` : '—',
        note: useBaseline ? b.avgApprovalNote : '',
        tone: 'good',
      },
    ],
    monthly,
    pipeline: STAGES.map((s, i) => ({ label: s.label, count: b.pipeline[i] + pipelineLive[i] })),
    omc: OMCS.map((name) => ({
      name,
      amountCr: round2(b.omc[name].amountCr + omcAmt[name] / CR),
      dealers: b.omc[name].dealers + countBy('omc', name),
    })),
    lenders: lenders.map((l) => ({
      name: l.name.replace(/^Partner /, ''),
      amountCr: round2((b.lenders[l.code] || 0) + (lenderAmt[l.code] || 0) / CR),
    })),
    behaviour: [
      { label: 'Good', n: b.behaviour.good + countBy('behaviour', 'good') },
      { label: 'Watch', n: b.behaviour.watch + countBy('behaviour', 'watch') },
      { label: 'Bad', n: b.behaviour.bad + countBy('behaviour', 'bad') },
    ],
  };
}

// ---------- Dealers ----------

export async function listDealers({ search, status, omc, page, limit }) {
  const filter = {};
  if (status) filter.status = status;
  if (omc) filter.omc = omc;
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ firm: rx }, { sapCode: rx }];
  }

  const [total, dealers] = await Promise.all([
    Dealer.countDocuments(filter),
    Dealer.find(filter)
      .sort('-createdAt')
      .skip((page - 1) * limit)
      .limit(limit),
  ]);

  const stats = await Loan.aggregate([
    { $match: { dealer: { $in: dealers.map((d) => d._id) } } },
    {
      $group: {
        _id: '$dealer',
        count: { $sum: 1 },
        outstanding: { $sum: { $cond: [{ $eq: ['$done', 5] }, '$disbursement.amount', 0] } },
      },
    },
  ]);
  const byDealer = new Map(stats.map((s) => [String(s._id), s]));

  return {
    total,
    page,
    limit,
    dealers: dealers.map((d) => {
      const s = byDealer.get(String(d._id));
      return {
        id: d.id,
        firm: d.firm,
        sap: d.sapCode,
        omc: d.omc,
        region: d.region,
        status: d.status,
        supply: d.supply,
        behaviour: d.behaviour,
        score: d.credit?.score || 0,
        limit: d.limit,
        loans: { count: s?.count || 0, outstanding: s?.outstanding || 0 },
        registeredAt: d.createdAt,
      };
    }),
  };
}

// Dealer profile (admin view)
export async function dealerProfile(id) {
  const d = await Dealer.findById(id);
  if (!d) throw httpError(404, 'Dealer not found');

  const loans = await Loan.find({ dealer: d._id }).populate('lender', 'code name').lean();
  const funded = loans.filter((l) => l.done >= 5);
  const amt = (l) => l.disbursement?.amount || 0;
  const totalTransacted = sum(funded.map(amt));

  const repaid = loans.filter((l) => l.done === 6 && l.times?.repay && l.times?.disburse);
  const avgRepaymentDays = repaid.length
    ? Math.round(sum(repaid.map((l) => (new Date(l.times.repay) - new Date(l.times.disburse)) / DAY_MS)) / repaid.length)
    : null;

  const byLender = {};
  for (const l of funded) byLender[l.lender.name] = (byLender[l.lender.name] || 0) + amt(l);

  return {
    dealer: {
      id: d.id,
      firm: d.firm,
      omc: d.omc,
      sap: d.sapCode,
      region: d.region,
      address: d.address,
      since: d.omcRecords?.appointedOn ? new Date(d.omcRecords.appointedOn).getUTCFullYear() : null,
      status: d.status,
      supply: d.supply,
      behaviour: d.behaviour,
      avgRepaymentDays,
      credit: d.credit,
      limit: d.limit,
    },
    stats: {
      totalTransacted,
      loansTaken: funded.length,
      loansTotal: totalTransacted,
      currentOutstanding: d.limit?.utilised || 0,
      limitUtilisationPct: d.limit?.sanctioned ? Math.round((d.limit.utilised / d.limit.sanctioned) * 100) : 0,
      limitSanctioned: d.limit?.sanctioned || 0,
      stopSupplyEvents: loans.filter((l) => l.supplyStoppedAt).length,
      stopSupplyActive: d.supply === 'stopped' ? 1 : 0,
    },
    monthlySales: (d.monthlySales || []).map((s) => ({ fy: s.fy, ms: s.ms, hsd: s.hsd })),
    omcWise: [{ omc: d.omc, amount: totalTransacted }],
    lenderWise: Object.entries(byLender).map(([name, amount]) => ({
      name: name.replace(/^Partner /, ''),
      amount,
      pct: totalTransacted ? Math.round((amount / totalTransacted) * 100) : 0,
    })),
    documents: d.documents.map((x) => ({ key: x.key, name: x.originalName, size: x.size, uploadedAt: x.uploadedAt })),
  };
}

// ---------- Applications and stop supply ----------

export async function applications({ stage, page, limit }) {
  const filter = stage ? { done: stage } : {};

  const [total, loans, groups] = await Promise.all([
    Loan.countDocuments(filter),
    Loan.find(filter)
      .sort('-createdAt')
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('dealer')
      .populate('lender'),
    Loan.aggregate([{ $group: { _id: '$done', n: { $sum: 1 } } }]),
  ]);

  const counts = STAGES.map((s, i) => ({ stage: i + 1, label: s.label, count: groups.find((g) => g._id === i + 1)?.n || 0 }));
  return { total, page, limit, counts, loans: loans.map(loanJson) };
}

// Loans where the bank raised a default. state: 'default_raised' (OMC has not confirmed) or 'stopped'.
export async function stopSupplyList() {
  const loans = await Loan.find({ done: 5, defaultAt: { $ne: null } })
    .sort('-defaultAt')
    .populate('dealer')
    .populate('lender');
  return loans.map((l) => ({ ...loanJson(l), state: l.dealer.supply === 'stopped' ? 'stopped' : 'default_raised' }));
}

// Banks and OMCs the admin can open the dashboard as ("View as"), with the loans waiting for each.
export async function viewOptions() {
  const lenders = await Lender.find({ active: true }).sort('code');
  const staff = await User.find({ role: { $in: ['bank', 'omc'] }, active: true }).select('name role lender omc');

  const banks = await Promise.all(
    lenders.map(async (l) => ({
      key: `bank:${l.code}`,
      id: l.code,
      name: l.name,
      type: l.type,
      pending: await Loan.countDocuments({ lender: l._id, done: { $in: [1, 4] } }),
      total: await Loan.countDocuments({ lender: l._id }),
      staff: staff.filter((s) => s.role === 'bank' && String(s.lender) === String(l._id)).map((s) => s.name),
    }))
  );

  const omcs = await Promise.all(
    OMCS.map(async (code) => {
      const ids = await Dealer.find({ omc: code }).distinct('_id');
      return {
        key: `omc:${code}`,
        id: code,
        name: code,
        pending: await Loan.countDocuments({ dealer: { $in: ids }, done: 2 }),
        total: await Loan.countDocuments({ dealer: { $in: ids } }),
        dealers: ids.length,
        staff: staff.filter((s) => s.role === 'omc' && s.omc === code).map((s) => s.name),
      };
    })
  );

  return { banks, omcs };
}
