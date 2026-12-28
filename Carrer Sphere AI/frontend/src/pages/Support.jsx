import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiArrowLeft, FiBell, FiSend } from "react-icons/fi";
import { getAnnouncements, getSupportRequests, submitSupportRequest } from "../api/user.api";

const fieldClass = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100";
const dateTime = (value) => value ? new Date(value).toLocaleString() : "";

export default function Support({ user }) {
  const navigate = useNavigate();
  const [tickets, setTickets] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [category, setCategory] = useState("support");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadInbox = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [ticketData, announcementData] = await Promise.all([
        getSupportRequests(),
        getAnnouncements(),
      ]);
      setTickets(ticketData.tickets);
      setAnnouncements(announcementData.announcements);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to load support and notifications.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadInbox(); }, [loadInbox]);

  const submit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    setSuccess("");
    try {
      await submitSupportRequest({ subject, message, category });
      setSubject("");
      setMessage("");
      setSuccess("Your request was submitted. Admin replies will appear below.");
      await loadInbox();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to submit support request.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#f4f6fb] px-4 py-6 text-slate-900 sm:px-6">
      <div className="mx-auto max-w-5xl">
        <button type="button" onClick={() => navigate("/dashboard")} className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-slate-900">
          <FiArrowLeft /> Back to dashboard
        </button>
        <div className="mb-6">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-600">Carrer Sphere AI</p>
          <h1 className="mt-1 text-3xl font-bold">Support & notifications</h1>
          <p className="mt-2 text-sm text-slate-500">Send feedback, report a problem, or check your request replies.</p>
        </div>
        {error && <p role="alert" className="mb-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
        {success && <p role="status" className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{success}</p>}
        <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <form onSubmit={submit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-semibold">Create a request</h2>
            <label className="block text-sm font-medium text-slate-600">Request type
              <select className={`${fieldClass} mt-1.5`} value={category} onChange={(event) => setCategory(event.target.value)}>
                <option value="support">Support request</option><option value="feedback">Feedback</option><option value="complaint">Complaint</option>
              </select>
            </label>
            <label className="block text-sm font-medium text-slate-600">Subject
              <input className={`${fieldClass} mt-1.5`} required minLength="3" maxLength="120" value={subject} onChange={(event) => setSubject(event.target.value)} />
            </label>
            <label className="block text-sm font-medium text-slate-600">Message
              <textarea className={`${fieldClass} mt-1.5`} required minLength="5" maxLength="5000" rows="6" value={message} onChange={(event) => setMessage(event.target.value)} />
            </label>
            <button disabled={submitting} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
              <FiSend />{submitting ? "Submitting..." : "Submit request"}
            </button>
          </form>

          <div className="space-y-5">
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-4"><FiBell className="text-indigo-600" /><h2 className="font-semibold">Platform announcements</h2></div>
              {loading ? <p className="p-5 text-sm text-slate-400">Loading announcements...</p> : announcements.length ? (
                <div className="divide-y divide-slate-100">
                  {announcements.map((item) => (
                    <article key={item._id} className="px-5 py-4">
                      <div className="flex items-center justify-between gap-2"><h3 className="font-semibold">{item.title}</h3><span className="rounded-full bg-indigo-50 px-2 py-1 text-[10px] font-semibold uppercase text-indigo-700">{item.type}</span></div>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">{item.message}</p>
                      <p className="mt-2 text-xs text-slate-400">{dateTime(item.startsAt)}</p>
                    </article>
                  ))}
                </div>
              ) : <p className="p-5 text-sm text-slate-400">No current announcements.</p>}
            </section>

            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 px-5 py-4"><h2 className="font-semibold">Your requests</h2><p className="mt-1 text-xs text-slate-400">{user?.email}</p></div>
              {loading ? <p className="p-5 text-sm text-slate-400">Loading requests...</p> : tickets.length ? (
                <div className="max-h-[440px] divide-y divide-slate-100 overflow-y-auto">
                  {tickets.map((ticket) => (
                    <article key={ticket._id} className="px-5 py-4">
                      <div className="flex items-start justify-between gap-3"><h3 className="font-semibold">{ticket.subject}</h3><span className="rounded-full bg-slate-100 px-2 py-1 text-xs capitalize text-slate-600">{ticket.status.replace("_", " ")}</span></div>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-5 text-slate-600">{ticket.message}</p>
                      <p className="mt-2 text-xs capitalize text-slate-400">{ticket.category} · {dateTime(ticket.createdAt)}</p>
                      {ticket.adminReply && <p className="mt-3 rounded-xl bg-indigo-50 p-3 text-sm text-indigo-900"><strong>Admin reply:</strong><br />{ticket.adminReply}</p>}
                    </article>
                  ))}
                </div>
              ) : <p className="p-5 text-sm text-slate-400">No support requests yet.</p>}
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}
