# FuelPay eDFS

Dealer financing demo: a React Native app (`frontend/`) and a Node + Express + MongoDB API (`backend/`).
Four roles use one loan: dealer, bank, OMC officer and admin.

## Run it

Backend (terminal 1):
```
cd backend
npm install
copy .env.example .env      (then fill in MONGODB_URI and JWT_SECRET)
npm run seed                (lenders, 12 loan products, demo staff)
npm run dev
```
Check: http://localhost:5000/api/health

Frontend (terminal 2):
```
cd frontend
npm install
npx expo start -c
```
Phone and PC must be on the same Wi-Fi. If the app cannot find the server, create `frontend/.env`
with `EXPO_PUBLIC_API_URL=http://<PC-IP>:5000/api` and restart Expo.

## Demo logins (demo mode only)

| Who | How |
|---|---|
| Dealer | SAP code + mobile + OTP (demo OTP is `4826`) |
| New dealer | "New dealer? Register" then mobile OTP, 3 register steps |
| Bank, OMC officer, admin | Profile tab, "Demo roles" |

## OTP modes

`OTP_MODE=demo` (OTP 4826, Expo Go), `OTP_MODE=firebase` (Firebase Phone Auth, 6 digit OTP, needs
`FIREBASE_PROJECT_ID`, see `Frontend/FIREBASE_SETUP.md`), `OTP_MODE=sms` (MSG91 / Twilio, optional).

## Check everything works
```
cd backend
npm run smoke
```
Runs the whole loan flow (request to repay, default, permissions) and prints PASS / FAIL.

## Folders

| Folder | What |
|---|---|
| `backend/src/models` | Database shapes (Dealer, Loan, Lender, LoanProduct, User, Otp, ActivityLog) |
| `backend/src/services` | Business rules (registration, loan stages, admin numbers, OTP) |
| `backend/src/routes` | API routes |
| `backend/src/seed` | Baseline data (`npm run seed`) |
| `frontend/src/api` | Calls to the server |
| `frontend/src/store` | Auth (login), Loan (current loan), Case (dealer profile) |
| `frontend/src/screens` | App screens |

## Settings (`backend/.env`)

See `.env.example`. These are demo switches and must be OFF in production
(the server refuses to start otherwise): `OTP_MODE=demo`, `ALLOW_DEMO_LOGIN`,
`AUTO_APPROVE_REGISTRATION`, `ADMIN_BASELINE`.

## What is demo today

OTP (always 4826), the 6 verification checks, credit score and limit given on approval,
payments (disburse / repay only change status), admin baseline numbers, bank and OMC panel texts.
Real versions need an SMS provider, KYC / PAN / GST / bureau APIs, a payment gateway, e-sign
and lender / OMC integrations, plus RBI digital lending and data protection compliance.

## Before going live

- New `JWT_SECRET`, `NODE_ENV=production`, all demo switches off
- HTTPS only (the app must call an `https://` address)
- MongoDB user with least rights, Atlas IP allow-list instead of "anywhere"
- Uploaded documents on private cloud storage, not local disk
- Backups, monitoring, log retention
- `.env` and `uploads/` never in git