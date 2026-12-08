import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getRoleHomePath } from '../utils/format';

export default function UnauthorizedPage() {
  const { user, isAuthenticated } = useAuth();
  const safePath = isAuthenticated ? getRoleHomePath(user?.role) : '/login';

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 p-8 shadow-sm text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <div>
          <p className="text-xs font-extrabold uppercase tracking-widest text-rose-600">
            Error 403 — Access Denied
          </p>
          <h1 className="mt-1 text-2xl font-extrabold text-slate-900">Unauthorized Portal</h1>
          <p className="mt-2 text-sm text-slate-500">
            Your current role ({user?.role || 'guest'}) does not have permission to view this
            section. Permissions are enforced on both the client and backend API.
          </p>
        </div>
        <Link
          to={safePath}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          {isAuthenticated ? 'Return to My Portal' : 'Sign In'}
        </Link>
      </div>
    </div>
  );
}
