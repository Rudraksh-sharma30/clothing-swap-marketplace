import { Link, Route, Routes } from 'react-router-dom';
import Navbar from './components/Navbar.jsx';
import { AdminRoute, GuestOnlyRoute, ProtectedRoute } from './components/RouteGuards.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Home from './pages/Home.jsx';
import ItemDetail from './pages/ItemDetail.jsx';
import SwapRequestPage from './pages/SwapRequestPage.jsx';
import Chat from './pages/Chat.jsx';
import Dashboard from './pages/Dashboard.jsx';
import ListingForm from './pages/ListingForm.jsx';
import Admin from './pages/Admin.jsx';

function NotFound() {
  return (
    <div className="mx-auto max-w-md py-20 text-center">
      <p className="text-5xl" aria-hidden="true">🧦</p>
      <h1 className="mt-4 text-2xl font-bold text-gray-900">Page not found</h1>
      <p className="mt-2 text-gray-600">This page has gone missing, like the other sock.</p>
      <Link to="/" className="btn-primary mt-6">
        Back to listings
      </Link>
    </div>
  );
}

export default function App() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/listings/:id" element={<ItemDetail />} />

          <Route element={<GuestOnlyRoute />}>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
          </Route>

          <Route element={<ProtectedRoute />}>
            <Route path="/swap/new/:listingId" element={<SwapRequestPage />} />
            <Route path="/swaps/:id/chat" element={<Chat />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/dashboard/listings/new" element={<ListingForm />} />
            <Route path="/dashboard/listings/:id/edit" element={<ListingForm />} />
          </Route>

          <Route element={<AdminRoute />}>
            <Route path="/admin" element={<Admin />} />
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <footer className="border-t border-gray-200 bg-white py-6 text-center text-xs text-gray-500">
        SwapMarket · Swap, don&apos;t shop. Values are estimates from category × brand tier × condition.
      </footer>
    </div>
  );
}
