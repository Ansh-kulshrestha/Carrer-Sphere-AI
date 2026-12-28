import { lazy, Suspense, useEffect, useState } from "react";
import { Route, Routes, Navigate, useLocation } from "react-router-dom";

import Home from "./pages/Home";
import Dashbord from "./pages/Dashbord";

import Roadmap from "./pages/Roadmap";
import Scorer from "./pages/Scorer";
import ResumeBuilder from "./pages/ResumeBuilder";
import Pricing from "./pages/Pricing";
import InterviewStart from "./pages/InterviewStart";
import InterviewPage from "./pages/InterviewPage";
import InterviewReport from "./pages/InterviewReport";
import { getCurrentUser } from "./api/user.api";
import { setResume } from "./redux/resumeSlice";
import { getResume } from "./api/resume.api";
import { useDispatch } from "react-redux";

const AdminLogin = lazy(() => import("./pages/AdminLogin"));
const AdminPanel = lazy(() => import("./pages/AdminPanel"));
const Support = lazy(() => import("./pages/Support"));




function App() {

  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const dispatch = useDispatch()
  const location = useLocation();
  const isAdminPath = location.pathname.startsWith("/admin");

  useEffect(() => {
   if (isAdminPath) return;

   const getUser = async () => {
    const data = await getCurrentUser()
    setUser(data?.user)

    setLoading(false)

   }
   getUser()

  

  }, [isAdminPath]);

  useEffect(()=>{
     if (isAdminPath) return;
     const fetchResume = async () => {
      try {
        const response = await getResume();
        dispatch(setResume(response?.data ?? null));
      } catch (error) {
        console.error(
          "Failed to fetch resume:",
          error.response?.data || error.message
        );
        dispatch(setResume(null));
      }
       };

   fetchResume()
  },[dispatch, isAdminPath])



  if (loading && !isAdminPath) {
    return (
      <div className="fixed top-0 left-0 w-full z-[9999]">
        <div className="h-1 bg-white animate-pulse w-full" />
      </div>
    );
  }

  return (
    <Routes>

      <Route path="/admin/login" element={<Suspense fallback={<div className="p-8 text-center text-slate-500">Loading admin sign in...</div>}><AdminLogin /></Suspense>} />
      <Route path="/admin" element={<Suspense fallback={<div className="p-8 text-center text-slate-500">Loading admin panel...</div>}><AdminPanel /></Suspense>} />
      <Route path="/support" element={user ? <Suspense fallback={<div className="p-8 text-center text-slate-500">Loading support...</div>}><Support user={user} /></Suspense> : <Navigate to="/" replace />} />

      <Route
        path="/"
        element={
          user
            ? <Navigate to="/dashboard" replace />
            : <Home user={user} setUser={setUser} />
        }
      />

      <Route
        path="/dashboard"
        element={
          user
            ? <Dashbord user={user} setUser={setUser} />
            : <Navigate to="/" replace />
        }
      />
      <Route
        path="/interview"
        element={
          user
            ? <InterviewStart user={user} setUser={setUser} />
            : <Navigate to="/" replace />
        }
      />

      <Route
        path="/interview/:id"
        element={
          user
            ? <InterviewPage user={user} setUser={setUser} />
            : <Navigate to="/" replace />
        }
      />

      <Route
        path="/interview/:id/report"
        element={
          user
            ? <InterviewReport user={user} setUser={setUser} />
            : <Navigate to="/" replace />
        }
      />



      <Route
        path="/resume"
        element={
          user
            ? <ResumeBuilder user={user} setUser={setUser} />
            : <Navigate to="/" replace />
        }
      />

      <Route
        path="/roadmap"
        element={
          user
            ? <Roadmap user={user} setUser={setUser} />
            : <Navigate to="/" replace />
        }
      />

      <Route
        path="/scorer"
        element={
          user
            ? <Scorer user={user} setUser={setUser} />
            : <Navigate to="/" replace />
        }
      />
      <Route
        path="/pricing"
        element={
          user
            ? <Pricing user={user} setUser={setUser} />
            : <Navigate to="/" replace />
        }
      />



    </Routes>
  );
}

export default App;