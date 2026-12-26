# Serial: one fair queue for walk-ins and appointments

A token queue for a small clinic or salon. Staff add customers and call the next one. Customers follow their place and waiting time on a public board or on their own phone, with no login.

| Screen | Address | Who sees it |
|---|---|---|
| Staff desk | `/` | Staff. The only screen that shows names |
| Public board | `/board` | The waiting room. Tokens and waits only |
| My token | `/t/<random id>` | One customer, by QR code or link |

**Live demo:** https://serial-queue.vercel.app

To try it, open the staff desk and press **Load sample day**. Every name in it is made up.

## The problem

The brief asks for two things that can conflict: serve people **in order**, and serve appointments **at their booked time**. If appointments always win, walk-ins can wait all day. If arrival order always wins, a booking means nothing.

## Who is next

The rules are in one file, [`src/lib/queue-rules.ts`](src/lib/queue-rules.ts). They are checked in this order:

1. **Fair turn.** After 2 appointments in a row, the longest-waiting walk-in goes next.
2. **Appointment due.** A checked-in appointment whose time has come goes ahead of walk-ins. If several are due, the earliest booked time goes first.
3. **Protect the appointment.** If serving the next walk-in would make a checked-in appointment more than 10 minutes late, the appointment is called early.
4. **Arrival order.** Otherwise the longest-waiting walk-in goes next. If there are no walk-ins, an appointment that is here early is called.

Two more rules follow from these:

- **Late customers.** An appointment keeps its slot for 10 minutes. After that the customer queues by arrival time, with the walk-ins.
- **Absent customers.** The chair is never kept empty for someone who has not checked in.

Staff see the reason before they call, and it is saved in the queue log.

## How the wait is worked out

The app plays the rest of the day forward. It starts when the current service should end, picks the next customer **with the same rules**, adds the usual length of that service, and repeats.

- Booked customers who have not arrived are assumed to come on time, so walk-ins are not promised a time that a booking will take. The customer's page says when this applies, and shows the booked customer their own estimate too.
- A booking more than 10 minutes overdue stops holding anyone up.
- If a service runs past its usual length, the app assumes 5 more minutes.
- Waits are rounded up to 5 minutes, because the estimate is not more exact than that.
- **The day ahead** on the staff desk draws this forecast to scale, so staff can see why someone is waiting.

## Assumptions

The brief gives no durations or priority rules, so these are my choices. A real client should confirm each one.

| Assumption | Value | Where to change it |
|---|---|---|
| People serving at once | 1 | Needs a rule change |
| Service lengths | 15 to 60 min | `Service` table |
| Late appointment keeps its slot | 10 min | `RULES.graceMinutes` |
| Delay a walk-in may cause an appointment | 10 min | `RULES.maxAppointmentDelay` |
| Appointments in a row before a walk-in | 2 | `RULES.maxAppointmentsInRow` |
| Appointments are booked for today only | | `addTicket` |

## Trade-offs

- **An appointment can still start late.** A fair turn for a walk-in, or a service that overruns, can delay it. In return, no walk-in waits behind an endless line of appointments.
- **A customer's place can move back** when an appointment checks in. The board and phone page say so.
- **Overlapping bookings are allowed with a warning,** because staff may have a good reason.
- **Finishing early can change who is next.** The button always names who would be called now. If someone else is expected at the usual finish time, the desk says so.

## Technical notes

- **Two staff pressing "Call next" together:** each change takes a PostgreSQL lock first, so the second press waits, sees the queue has moved on, and is told so. The tests fail if the lock is removed.
- **Time zone:** Vercel runs in UTC. All times are set to `Asia/Dhaka` in `src/lib/time.ts`.
- **Live updates:** screens refresh every 5 seconds, and stop while the tab is hidden.

## Limits

- **The staff desk has no login.** Anyone with the address can see names and change the queue. That is fine for a demo with made-up names, but not for real customers.
- Service lengths are fixed. A next step is to learn them from finished tickets.
- There are no text messages, and no booking for other days.

## Run it

Needs Node 24 or newer. There is no database to install.

```
npm install
npm run db:local          # keep this running; it starts PostgreSQL and creates the tables
cp .env.example .env
npm run dev               # http://localhost:3000
```

## Test it

```
npm test                  # queue rules and time zone, no database needed
npm run test:db           # saving and locking, needs db:local
npm run build && npm run test:e2e   # real screens, needs db:local
```

The first browser run needs `npx playwright install chromium`.

## Deploy it

1. Create a Neon database. Set `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct) in Vercel.
2. Import the repository in Vercel. `vercel-build` creates the tables, then builds the app.

Built with Next.js 16, TypeScript, Tailwind CSS, Prisma 7, Neon PostgreSQL, Zod, Vitest and Playwright.
