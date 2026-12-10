import { Routes, Route, Navigate } from "react-router-dom";
import Layout from "./components/Layout.jsx";
import Login from "./pages/Login.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Clients from "./pages/Clients.jsx";
import ClientDetail from "./pages/ClientDetail.jsx";
import Appointments from "./pages/Appointments.jsx";
import Services from "./pages/Services.jsx";
import Staff from "./pages/Staff.jsx";
import Payments from "./pages/Payments.jsx";
import Finance from "./pages/Finance.jsx";
import Exports from "./pages/Exports.jsx";
import Salons from "./pages/Salons.jsx";
function Protected({ children }) {
  return localStorage.getItem("salon_token") ? children : <Navigate to="/login" />;
}
export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Protected><Layout /></Protected>}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/clients" element={<Clients />} />
        <Route path="/clients/:id" element={<ClientDetail />} />
        <Route path="/appointments" element={<Appointments />} />
        <Route path="/services" element={<Services />} />
        <Route path="/staff" element={<Staff />} />
        <Route path="/payments" element={<Payments />} />
        <Route path="/finance" element={<Finance />} />
        <Route path="/exports" element={<Exports />} />
        <Route path="/salons" element={<Salons />} />
      </Route>
    </Routes>
  );
}
