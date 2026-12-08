import React from 'react';
import { Link } from 'react-router-dom';
import { Truck, ArrowLeft, Compass } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getRoleHomePath } from '../utils/format';

export default function NotFoundPage() {
  const { isAuthenticated, user } = useAuth();
  const homePath = isAuthenticated ? getRoleHomePath(user?.role) : '/';

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 p-8 shadow-sm text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
          <Compass className="w-7 h-7" />
        </div>
        <div>
          <p className="text-xs font-extrabold uppercase tracking-widest text-orange-500">
            Error 404
          </p>
          <h1 className="mt-1 text-2xl font-extrabold text-slate-900">Route Not Found</h1>
          <p className="mt-2 text-sm text-slate-500">
            The page you requested does not exist or may have moved.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-2">
          <Link
            to={homePath}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            {isAuthenticated ? 'Back to My Dashboard' : 'Back to Home'}
          </Link>
        </div>
        <div className="pt-3 border-t border-slate-100 flex items-center justify-center gap-1.5 text-xs text-slate-400">
          <Truck className="w-3.5 h-3.5" /> SwiftFleet Logistics Platform
        </div>
      </div>
    </div>
  );
}
