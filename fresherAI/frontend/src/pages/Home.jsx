import { useState } from "react";
import { motion } from "motion/react";
import { FiMic, FiFileText, FiBarChart2, FiMap, FiMoon, FiSun } from "react-icons/fi";
import { GiArtificialHive } from "react-icons/gi";
import { LoginModal } from "../components/LoginModel";
import { Link } from "react-router-dom";
import img from "../assets/image.png";
import adminDashboardImg from "../assets/image-2.png";


export default function Home({ setUser }) {
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showLoginOptions, setShowLoginOptions] = useState(false);
  const [darkMode, setDarkMode] = useState(false);

  return (
    <div className={`min-h-screen overflow-x-hidden font-sans transition-colors duration-300 ${darkMode ? "bg-[#090e18] text-slate-100" : "bg-[#f5f7fb] text-slate-900"}`}>

      {/* ── NAVBAR ── */}
      <motion.nav
        initial={{ y: -60, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className={`fixed top-0 left-0 right-0 z-50 flex h-16 items-center justify-between border-b px-5 backdrop-blur-xl transition-colors ${darkMode ? "border-white/10 bg-[#090e18]/85" : "border-slate-200/80 bg-white/85"}`}
      >
        {/* Logo */}
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-cyan-500 shadow-lg shadow-indigo-500/25">
            <GiArtificialHive size={18} color="white" />
          </div>
          <span className={`text-sm font-extrabold tracking-tight sm:text-base ${darkMode ? "text-white" : "text-slate-900"}`}>
            Carrer Sphere AI
          </span>
        </div>

        {/* Nav Button */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setDarkMode((isDark) => !isDark)}
            aria-label={`Switch to ${darkMode ? "light" : "dark"} mode`}
            title={`Switch to ${darkMode ? "light" : "dark"} mode`}
            className={`flex h-9 w-9 items-center justify-center rounded-xl border transition ${darkMode ? "border-white/10 bg-white/5 text-amber-300 hover:bg-white/10" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}
          >
            {darkMode ? <FiSun size={16} /> : <FiMoon size={16} />}
          </button>
          <motion.button
            onClick={() => setShowLoginOptions((isOpen) => !isOpen)}
            aria-expanded={showLoginOptions}
            aria-haspopup="menu"
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.97 }}
            className="rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-slate-900/15 transition hover:bg-indigo-700 sm:text-sm"
          >
            Log In →
          </motion.button>
          {showLoginOptions && (
            <div
              role="menu"
              className={`absolute right-5 top-full mt-2 w-48 overflow-hidden rounded-xl border py-1 shadow-xl ${darkMode ? "border-white/10 bg-[#111a2b]" : "border-slate-200 bg-white"}`}
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setShowLoginOptions(false);
                  setShowLoginModal(true);
                }}
                className={`block w-full px-4 py-2.5 text-left text-sm font-medium transition ${darkMode ? "text-slate-100 hover:bg-white/5" : "text-slate-800 hover:bg-slate-50"}`}
              >
                User login
              </button>
              <Link
                to="/admin/login"
                role="menuitem"
                onClick={() => setShowLoginOptions(false)}
                className={`block px-4 py-2.5 text-sm font-medium text-red-600 transition ${darkMode ? "hover:bg-red-500/10" : "hover:bg-red-50"}`}
              >
                Admin sign in
              </Link>
            </div>
          )}
        </div>
      </motion.nav>

      {/* ── HERO ── */}
      <section className={`relative overflow-hidden px-5 pb-16 pt-28 sm:pb-24 sm:pt-36 ${darkMode ? "bg-[#090e18]" : "bg-gradient-to-br from-[#f5f7fb] via-white to-indigo-50/70"}`}>
        <div className={`pointer-events-none absolute -right-36 -top-32 h-[32rem] w-[32rem] rounded-full blur-[100px] ${darkMode ? "bg-indigo-500/15" : "bg-indigo-300/25"}`} />
        <div className={`pointer-events-none absolute -bottom-48 left-0 h-[28rem] w-[28rem] rounded-full blur-[100px] ${darkMode ? "bg-cyan-500/10" : "bg-cyan-200/35"}`} />

        <div className="relative mx-auto grid max-w-6xl items-center gap-12 md:grid-cols-2">
          <div className="text-center md:text-left">

          {/* Badge */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.05 }}
            className={`mb-6 inline-flex items-center rounded-full border px-3.5 py-2 text-xs font-semibold tracking-wide ${darkMode ? "border-indigo-300/20 bg-indigo-400/10 text-indigo-200" : "border-indigo-200 bg-white/80 text-indigo-700 shadow-sm"}`}
          >
            Multi-Agent Interview Platform
          </motion.div>

          {/* Headline */}
          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.12 }}
            className={`mb-5 text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl ${darkMode ? "text-white" : "text-slate-950"}`}
          >
            Prepare Smarter.
            <span className={`block ${darkMode ? "text-indigo-300" : "text-indigo-600"}`}>
              Build Skills.
            </span>
            Get Career-Ready!
          </motion.h1>

          {/* Subtext */}
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.2 }}
            className={`mx-auto mb-7 max-w-lg text-sm leading-7 sm:text-base md:mx-0 ${darkMode ? "text-slate-300" : "text-slate-600"}`}
          >
            CareerSphere AI is an intelligent, AI-powered career development and interview preparation platform designed to help job seekers enhance their skills, optimize resumes, practice interviews, receive personalized AI-driven feedback, and follow tailored career roadmaps to improve their job readiness.
          </motion.p>

          {/* CTA Button */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.28 }}
          >
            <motion.button
              onClick={() => setShowLoginModal(true)}
              whileHover={{ scale: 1.03, boxShadow: "0 16px 40px rgba(79,70,229,0.3)" }}
              whileTap={{ scale: 0.97 }}
              className="relative cursor-pointer overflow-hidden rounded-xl bg-indigo-600 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-600/25 transition-all hover:bg-indigo-700"
            >
              Get started for free →
              <span className="absolute inset-0 bg-gradient-to-br from-white/[0.1] via-transparent to-transparent pointer-events-none rounded-lg" />
            </motion.button>
          </motion.div>
          </div>

          <div className="mx-auto w-full max-w-2xl space-y-5">
            {/* Hero Image */}
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              whileHover={{ y: -6, scale: 1.01 }}
              transition={{ duration: 0.7, delay: 0.2 }}
              className={`relative overflow-hidden rounded-3xl border p-2 shadow-2xl ${darkMode ? "border-white/10 bg-white/[0.04] shadow-black/30" : "border-white bg-white/80 shadow-indigo-900/10"}`}
            >
              <img
                src={img}
                alt="Carrer Sphere AI dashboard preview"
                className="block h-auto w-full rounded-[1.25rem] object-cover"
                onError={(e) => {
                  e.target.src =
                    "https://placehold.co/900x500/F3F4F6/0A0A0A?text=Carrer+Sphere+AI";
                }}
              />
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.55 }}
              className={`overflow-hidden rounded-3xl border p-2 shadow-2xl ${darkMode ? "border-white/10 bg-white/[0.04] shadow-black/30" : "border-white bg-white/80 shadow-indigo-900/10"}`}
            >
              <img
                src={adminDashboardImg}
                alt="Admin dashboard with user, subscription, credit, and platform activity metrics"
                className="block h-auto w-full rounded-[1.25rem] object-cover"
              />
            </motion.div>

            <div className="px-1 text-center">
              <h2 className={`text-lg font-bold tracking-tight ${darkMode ? "text-white" : "text-slate-900"}`}>
                Admin Dashboard
              </h2>
              <p className={`mt-1 text-sm leading-6 ${darkMode ? "text-slate-300" : "text-slate-600"}`}>
                Centralized admin panel for managing users, subscriptions, credits, and monitoring platform activity.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── AGENTS ── */}
      <section className={`py-16 sm:py-20 ${darkMode ? "bg-[#0d1422]" : "bg-white"}`}>
        <div className="mx-auto max-w-6xl px-5 sm:px-6">

          <div className="mb-12 text-center">
            <div className={`mb-4 inline-flex items-center rounded-full border px-3.5 py-2 text-xs font-semibold tracking-wide ${darkMode ? "border-cyan-300/20 bg-cyan-300/10 text-cyan-200" : "border-cyan-200 bg-cyan-50 text-cyan-800"}`}>
              AI Powered Agents
            </div>

            <h2 className={`text-3xl font-extrabold tracking-tight sm:text-4xl ${darkMode ? "text-white" : "text-slate-950"}`}>
              Specialized Agents For
              <span className={`mt-1 block ${darkMode ? "text-cyan-300" : "text-cyan-700"}`}>
                Every Interview Stage
              </span>
            </h2>

            <p className={`mx-auto mt-5 max-w-2xl text-sm leading-7 ${darkMode ? "text-slate-400" : "text-slate-600"}`}>
              Carrer Sphere AI combines multiple AI agents that work together
              to help you build your resume, practice interviews,
              receive detailed feedback, and follow a personalized roadmap
              to land your dream job.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: <FiFileText />,
                title: "Resume Agent",
                desc: "Create ATS-friendly resumes, improve profile strength and maximize interview opportunities.",
              },
              {
                icon: <FiMic />,
                title: "Interview Agent",
                desc: "Conduct realistic HR, Technical and Coding interviews with AI-powered simulations.",
              },
              {
                icon: <FiBarChart2 />,
                title: "Feedback Agent",
                desc: "Get detailed answer analysis, scoring reports and improvement recommendations.",
              },
              {
                icon: <FiMap />,
                title: "Roadmap Agent",
                desc: "Generate personalized learning roadmaps based on goals, skills and performance.",
              },
            ].map((agent, i) => (
              <motion.div
                key={agent.title}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.45, delay: i * 0.08 }}
                whileHover={{ y: -10, scale: 1.02 }}
                className={`group relative overflow-hidden rounded-2xl border p-6 transition-all duration-300 hover:-translate-y-1 ${darkMode ? "border-white/10 bg-[#141e30] shadow-xl shadow-black/20 hover:border-indigo-300/30 hover:shadow-indigo-950/30" : "border-slate-200 bg-white shadow-lg shadow-slate-900/5 hover:border-indigo-200 hover:shadow-xl hover:shadow-indigo-900/10"}`}
              >
                <div className="relative">
                  <div className={`mb-5 flex h-12 w-12 items-center justify-center rounded-xl border text-lg ${darkMode ? "border-indigo-300/15 bg-indigo-300/10 text-indigo-200" : "border-indigo-100 bg-indigo-50 text-indigo-700"}`}>
                    {agent.icon}
                  </div>
                  <h3 className={`mb-2 text-base font-bold ${darkMode ? "text-white" : "text-slate-900"}`}>{agent.title}</h3>
                  <p className={`text-sm leading-6 ${darkMode ? "text-slate-400" : "text-slate-600"}`}>{agent.desc}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Login Modal placeholder */}
      {showLoginModal && (
        <LoginModal onClose={()=>setShowLoginModal(false)} setUser={setUser}/>
      )}

      {/* ── FOOTER ── */}
      <footer className={`border-t py-7 text-center ${darkMode ? "border-white/10 bg-[#090e18]" : "border-slate-200 bg-[#f5f7fb]"}`}>
        <div className="flex items-center justify-center gap-2 mb-1.5">
          <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 to-cyan-500">
            <GiArtificialHive size={11} color="white" />
          </div>
          <span className={`text-xs font-bold ${darkMode ? "text-slate-300" : "text-slate-700"}`}>Carrer Sphere AI</span>
        </div>
        <div className={`text-xs ${darkMode ? "text-slate-500" : "text-slate-500"}`}>© {new Date().getFullYear()} Carrer Sphere AI · All rights reserved</div>
      </footer>

    </div>
  );
}