"use client";

import { useEffect, useState } from "react";
import { generateTemplateFromSms } from "../../lib/template-generator";
import { matchTemplate } from "../../lib/template-matcher";

const emptyForm = {
  name: "",
  sender_id: "",
  credit_template: "",
  credit_default_category_id: "",
  credit_account_endings: "",
  debit_template: "",
  debit_default_category_id: "",
  debit_card_endings: "",
};

export default function BanksPage() {
  const [banks, setBanks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState("");
  const [creditSample, setCreditSample] = useState("");
  const [debitSample, setDebitSample] = useState("");
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadBanks() {
    const response = await fetch("/api/banks", { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "Could not load banks.");
    setBanks(result.banks || []);
    setCategories(result.categories || []);
  }

  useEffect(() => {
    loadBanks().catch((err) => setError(err.message));
  }, []);

  function updateField(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  function generate(type) {
    setError("");
    setNotice("");
    const sample = type === "Credit" ? creditSample : debitSample;
    const key = type === "Credit" ? "credit_template" : "debit_template";

    if (!sample.trim()) {
      setError(`Paste a ${type.toLowerCase()} SMS first.`);
      return;
    }

    const template = generateTemplateFromSms(sample, type);
    const fields = matchTemplate(template, sample);
    setForm((current) => ({ ...current, [key]: template }));

    if (!fields || !fields.amount) {
      setPreview(null);
      setError("Template generated, but the amount was not detected. Review the template.");
      return;
    }

    setPreview({ type, template, fields });
    setNotice(`${type} template generated. Review it, then test it.`);
  }

  function test(type) {
    const sample = type === "Credit" ? creditSample : debitSample;
    const template = type === "Credit" ? form.credit_template : form.debit_template;
    const fields = matchTemplate(template, sample);

    if (!fields) {
      setPreview(null);
      setError("Template did not match the pasted SMS. Check the wording and spaces.");
      return;
    }

    setError("");
    setPreview({ type, template, fields });
    setNotice(`${type} template matched the sample.`);
  }

  function startEdit(bank) {
    setEditingId(bank.id);
    setForm({
      name: bank.name || "",
      sender_id: bank.sender_id || "",
      credit_template: bank.credit_template || "",
      credit_default_category_id: bank.credit_default_category_id || "",
      credit_account_endings: (bank.credit_account_endings || []).join(", "),
      debit_template: bank.debit_template || "",
      debit_default_category_id: bank.debit_default_category_id || "",
      debit_card_endings: (bank.debit_card_endings || []).join(", "),
    });
    setCreditSample("");
    setDebitSample("");
    setPreview(null);
    setNotice(`Editing ${bank.name}.`);
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEdit() {
    setEditingId("");
    setForm(emptyForm);
    setCreditSample("");
    setDebitSample("");
    setPreview(null);
    setError("");
    setNotice("");
  }

  async function saveBank(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);

    try {
      const response = await fetch("/api/banks", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, id: editingId || undefined }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Could not save bank.");

      const savedName = result.bank.name;
      setEditingId("");
      setForm(emptyForm);
      setCreditSample("");
      setDebitSample("");
      setPreview(null);
      setNotice(`${savedName} profile saved.`);
      await loadBanks();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteBank(bank) {
    if (!window.confirm(`Delete the ${bank.name} bank profile?`)) return;

    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/banks", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: bank.id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Could not delete bank.");

      if (editingId === bank.id) cancelEdit();
      setNotice(`${bank.name} profile deleted.`);
      await loadBanks();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-5 py-8 text-slate-900 md:px-8">
      <div className="mx-auto max-w-5xl">
        <a href="/" className="text-sm font-medium text-emerald-700">← Dashboard</a>
        <header className="mb-8 mt-4">
          <p className="text-sm font-semibold text-emerald-700">LUMO MONEY</p>
          <h1 className="mt-1 text-3xl font-bold">Banks & Templates</h1>
          <p className="mt-1 text-sm text-slate-500">
            Paste one sample SMS for each type to generate editable templates.
          </p>
        </header>

        <form onSubmit={saveBank} className="space-y-6 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold">{editingId ? "Edit Bank Profile" : "Add Bank Profile"}</h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Bank name" name="name" value={form.name} onChange={updateField} placeholder="Commercial Bank" required />
            <Field label="Sender ID (optional)" name="sender_id" value={form.sender_id} onChange={updateField} placeholder="COMBANK" />
          </div>

          <TemplateSection
            type="Credit"
            sample={creditSample}
            setSample={setCreditSample}
            templateName="credit_template"
            categoryName="credit_default_category_id"
            endingName="credit_account_endings"
            endingLabel="Account endings (last 4 digits)"
            form={form}
            categories={categories}
            onChange={updateField}
            onGenerate={() => generate("Credit")}
            onTest={() => test("Credit")}
          />

          <TemplateSection
            type="Debit"
            sample={debitSample}
            setSample={setDebitSample}
            templateName="debit_template"
            categoryName="debit_default_category_id"
            endingName="debit_card_endings"
            endingLabel="Card endings (last 4 digits)"
            form={form}
            categories={categories}
            onChange={updateField}
            onGenerate={() => generate("Debit")}
            onTest={() => test("Debit")}
          />

          {preview && (
            <div className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-950">
              <p className="font-semibold">{preview.type} preview</p>
              <p className="mt-2 break-words"><strong>Template:</strong> {preview.template}</p>
              <pre className="mt-2 overflow-auto">{JSON.stringify(preview.fields, null, 2)}</pre>
            </div>
          )}

          {error && <p className="text-sm text-rose-600">{error}</p>}
          {notice && <p className="text-sm text-emerald-700">{notice}</p>}

          <div className="flex gap-3">
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-emerald-700 px-5 py-3 font-semibold text-white disabled:opacity-60"
            >
              {busy ? "Saving..." : editingId ? "Update bank profile" : "Save bank profile"}
            </button>
            {editingId && (
              <button type="button" onClick={cancelEdit} className="rounded-lg border px-5 py-3">
                Cancel
              </button>
            )}
          </div>
        </form>

        <section className="mt-8 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold">Saved Bank Profiles</h2>
          {banks.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">No banks added yet.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {banks.map((bank) => (
                <article key={bank.id} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold">{bank.name}</h3>
                      <p className="mt-1 text-sm text-slate-500">Sender ID: {bank.sender_id || "Not set"}</p>
                    </div>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => startEdit(bank)} className="rounded-lg border px-3 py-2 text-sm">
                        Edit
                      </button>
                      <button type="button" onClick={() => deleteBank(bank)} className="rounded-lg border border-rose-200 px-3 py-2 text-sm text-rose-700">
                        Delete
                      </button>
                    </div>
                  </div>
                  <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                    <p><strong>Credit:</strong> {bank.credit_template || "Not set"}</p>
                    <p><strong>Debit:</strong> {bank.debit_template || "Not set"}</p>
                    <p><strong>Credit account endings:</strong> {(bank.credit_account_endings || []).join(", ") || "Not set"}</p>
                    <p><strong>Debit card endings:</strong> {(bank.debit_card_endings || []).join(", ") || "Not set"}</p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function Field({ label, ...props }) {
  return (
    <label className="block text-sm font-medium">
      {label}
      <input {...props} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2" />
    </label>
  );
}

function TemplateSection({ type, sample, setSample, templateName, categoryName, endingName, endingLabel, form, categories, onChange, onGenerate, onTest }) {
  return (
    <section className="rounded-xl border border-slate-200 p-4">
      <h3 className="font-semibold">{type} SMS</h3>
      <label className="mt-3 block text-sm font-medium">
        {endingLabel}
        <input
          name={endingName}
          value={form[endingName]}
          onChange={onChange}
          inputMode="numeric"
          autoComplete="off"
          placeholder="e.g. 1234, 5678"
          className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2"
        />
        <span className="mt-1 block text-xs font-normal text-slate-500">Enter one or more 4-digit endings, separated by commas. Do not enter the full number.</span>
      </label>
      <textarea
        value={sample}
        onChange={(event) => setSample(event.target.value)}
        rows={3}
        placeholder={`Paste one ${type.toLowerCase()} SMS here`}
        className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2"
      />
      <button type="button" onClick={onGenerate} className="mt-3 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white">
        Generate {type.toLowerCase()} template
      </button>

      <label className="mt-4 block text-sm font-medium">
        Generated template (editable)
        <textarea
          name={templateName}
          value={form[templateName]}
          onChange={onChange}
          rows={2}
          className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2"
        />
      </label>

      <label className="mt-3 block text-sm font-medium">
        Default category
        <select
          name={categoryName}
          value={form[categoryName]}
          onChange={onChange}
          className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
        >
          <option value="">Choose a category</option>
          {categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>

      <button type="button" onClick={onTest} className="mt-3 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium">
        Test {type.toLowerCase()} template
      </button>
    </section>
  );
}
