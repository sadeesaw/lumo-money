"use client";

import { useEffect, useMemo, useState } from "react";
import {
  transactionAccountLabel,
  transactionAmount,
  transactionDate,
  transactionDescription,
} from "../lib/transaction-display";

const money = (value) =>
  `LKR ${Number(value || 0).toLocaleString("en-LK", { maximumFractionDigits: 2 })}`;

export default function Home() {
  const [transactions, setTransactions] = useState([]);
  const [categories, setCategories] = useState([]);
  const [bankProfiles, setBankProfiles] = useState([]);
  const [events, setEvents] = useState([]);
  const [today, setToday] = useState("2026-12-24");
  const [year, setYear] = useState("all");
  const [month, setMonth] = useState("12months");
  const [bank, setBank] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setToday(new Date().toISOString().slice(0, 10));
    async function load() {
      try {
        const response = await fetch("/api/data", { cache: "no-store" });
        if (response.status === 401) {
          window.location.replace("/login");
          return;
        }
        const result = await response.json();
        if (!response.ok) throw new Error(result.message || "Could not load data.");
        setTransactions(result.transactions || []);
        setCategories(result.categories || []);
        setBankProfiles(result.banks || []);
        setEvents(result.events || []);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const categoryById = useMemo(
    () => Object.fromEntries(categories.map((item) => [item.id, item])),
    [categories]
  );

  const yearsInData = transactions.map(transactionDate).filter(Boolean).map((date) => Number(date.slice(0, 4))).filter((item) => item >= 2026);
  const maxYear = Math.max(2026, Number(today.slice(0, 4)), ...yearsInData);
  const years = Array.from({ length: maxYear - 2026 + 1 }, (_, index) => String(2026 + index));
  const banks = [...new Set([
    ...bankProfiles.map((item) => item.name),
    ...transactions.map((item) => item.bank_name).filter(Boolean),
  ])].sort();
  const [todayYear, todayMonth] = today.split("-").map(Number);
  const currentMonth = today.slice(0, 7);
  const rollingStartDate = new Date(todayYear, todayMonth - 12, 1);
  const rollingStart = `${rollingStartDate.getFullYear()}-${String(rollingStartDate.getMonth() + 1).padStart(2, "0")}`;

  const filtered = transactions.filter((item) => {
    const date = transactionDate(item);
    if (!date) return false;
    const transactionYear = date.slice(0, 4);
    const transactionMonth = date.slice(5, 7);
    const matchesYear = year === "all" || transactionYear === year;
    const matchesMonth = month === "12months"
      ? date.slice(0, 7) >= rollingStart && date.slice(0, 7) <= currentMonth
      : month === "all" || transactionMonth === month;
    return matchesYear && matchesMonth && (bank === "all" || item.bank_name === bank);
  });

  const investmentCategoryIds = new Set(categories.filter((item) => item.name.toLowerCase().includes("investment")).map((item) => item.id));
  const totalInvestments = transactions.filter((item) => item.type === "Debit" && investmentCategoryIds.has(item.category_id)).reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const eventTotals = events.map((event) => ({ ...event, total: transactions.filter((item) => item.event_id === event.id && item.type === "Debit").reduce((sum, item) => sum + Number(item.amount || 0), 0) })).filter((event) => event.total > 0).sort((a, b) => b.total - a.total);
  const maxEvent = Math.max(1, ...eventTotals.map((item) => item.total));

  const income = filtered
    .filter((item) => item.type === "Credit")
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const expenses = filtered
    .filter((item) => item.type === "Debit")
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);

  const totals = filtered
    .filter((item) => item.type === "Debit")
    .reduce((result, item) => {
      const name = categoryById[item.category_id]?.name || "Uncategorized";
      result[name] = (result[name] || 0) + Number(item.amount || 0);
      return result;
    }, {});
  const maxCategory = Math.max(1, ...Object.values(totals));

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 text-slate-900 sm:px-6 md:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-emerald-700">SIMPLIFIED FINANCES</p>
            <h1 className="mt-1 text-3xl font-bold">Dashboard</h1>
            <p className="mt-1 text-sm text-slate-500">Your money, updated from bank messages.</p>
          </div>
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
            <select aria-label="Filter by year" value={year} onChange={(e) => setYear(e.target.value)} className="min-h-11 min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm sm:w-32">
              <option value="all">All years</option>
              {years.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
            <select aria-label="Filter by month" value={month} onChange={(e) => setMonth(e.target.value)} className="min-h-11 min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm sm:w-44">
              <option value="12months">Last 12 months</option>
              <option value="all">All months</option>
              {Array.from({ length: 12 }, (_, index) => {
                const value = String(index + 1).padStart(2, "0");
                const label = new Date(2026, index, 1).toLocaleString("en", { month: "long" });
                return <option key={value} value={value}>{label}</option>;
              })}
            </select>
            <select aria-label="Filter by bank" value={bank} onChange={(e) => setBank(e.target.value)} className="col-span-2 min-h-11 min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm sm:col-span-1 sm:w-44">
              <option value="all">All banks</option>
              {banks.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </div>
        </header>

        {loading ? (
          <p className="rounded-2xl bg-white p-6 text-slate-500">Loading transactions...</p>
        ) : error ? (
          <p className="rounded-2xl bg-white p-6 text-rose-600">{error}</p>
        ) : (
          <>
            <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Kpi title="Income" amount={income} />
              <Kpi title="Expenses" amount={expenses} />
              <Kpi title="Net balance" amount={income - expenses} />
              <Kpi title="Total Investments" amount={totalInvestments} />
            </section>

            <section className="mt-5 grid gap-4 lg:grid-cols-5">
              <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm lg:col-span-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-semibold">Recent Transactions</h2>
                    <p className="mt-1 text-sm text-slate-500">{filtered.length} {filtered.length === 1 ? "transaction" : "transactions"}</p>
                  </div>
                  <a href="/transactions" className="rounded-xl px-3 py-2 text-sm font-semibold text-emerald-700">View all</a>
                </div>

                <div className="mt-4 space-y-2">
                  {filtered.slice(0, 6).map((item) => (
                    <div key={item.id} className="flex min-w-0 flex-row flex-wrap items-baseline justify-between gap-x-2 gap-y-1 rounded-xl border border-slate-100 p-3">
                      <div className="min-w-0">
                        <p className="break-words text-sm font-semibold leading-snug">{transactionDescription(item)}</p>
                        <p className="mt-1 break-words text-xs text-slate-500">
                          {transactionDate(item) || "Date not in SMS"} · {item.bank_name} · {item.type}{transactionAccountLabel(item) && <> · {transactionAccountLabel(item)}</>}
                        </p>
                      </div>
                      <span className="whitespace-nowrap text-sm font-semibold">{transactionAmount(item) == null ? "Amount unknown" : money(transactionAmount(item))}</span>
                    </div>
                  ))}
                  {filtered.length === 0 && <p className="py-6 text-sm text-slate-500">No transactions yet.</p>}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm lg:col-span-2">
                <h2 className="font-semibold">Spending By Category</h2>
                <p className="mt-1 text-sm text-slate-500">Debit transactions</p>
                <div className="mt-5 space-y-4">
                  {Object.entries(totals).length === 0 ? (
                    <p className="text-sm text-slate-500">No debit transactions yet.</p>
                  ) : Object.entries(totals).sort((a, b) => b[1] - a[1]).map(([name, amount]) => (
                    <div key={name}>
                      <div className="mb-2 flex justify-between text-sm">
                        <span>{name}</span><span>{money(amount)}</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100">
                        <div className="h-2 rounded-full" style={{ width: `${Math.max(5, amount / maxCategory * 100)}%`, backgroundColor: categories.find((category) => category.name === name)?.color || "#1d3557" }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm lg:col-span-2">
                <h2 className="font-semibold">Event Spending</h2>
                <p className="mt-1 text-sm text-slate-500">All-time spending across months</p>
                <div className="mt-5 space-y-4">
                  {eventTotals.length === 0 ? <p className="text-sm text-slate-500">Create an event and assign transactions to see spending here.</p> : eventTotals.map((event) => (
                    <div key={event.id}>
                      <div className="mb-2 flex justify-between gap-3 text-sm"><span className="break-words">{event.name}</span><span className="whitespace-nowrap">{money(event.total)}</span></div>
                      <div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-slate-800" style={{ width: String(Math.max(5, event.total / maxEvent * 100)) + "%" }} /></div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}

function Kpi({ title, amount }) {
  return (
    <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
      <p className="text-sm text-slate-500">{title}</p>
      <p className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">{money(amount)}</p>
      <p className="mt-1 text-xs text-slate-400">From saved transactions</p>
    </div>
  );
}
