import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Truck, Bike, Building2, ArrowRight, ShieldAlert } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { getRoleHomePath } from '../../utils/format';

export default function RegisterPage() {
  const [searchParams] = useSearchParams();
  const initialRole = searchParams.get('role') === 'business' ? 'business' : 'partner';

  const [accountType, setAccountType] = useState(initialRole);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    address: '',
    city: 'Bengaluru',
    // Partner
    dateOfBirth: '1997-06-15',
    vehicleType: 'bike',
    vehicleNumber: '',
    licenseNumber: '',
    idProofType: 'driving_license',
    idProofNumber: '',
    // Business
    companyName: '',
    contactPerson: '',
    businessCategory: 'retail',
    gstNumber: '',
  });

  const { register } = useAuth();
  const navigate = useNavigate();

  const updateField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const payload =
        accountType === 'partner'
          ? {
              accountType: 'partner',
              name: form.name,
              email: form.email,
              phone: form.phone,
              password: form.password,
              address: form.address,
              city: form.city,
              dateOfBirth: form.dateOfBirth,
              vehicleType: form.vehicleType,
              vehicleNumber: form.vehicleNumber,
              licenseNumber: form.licenseNumber,
              idProofType: form.idProofType,
              idProofNumber: form.idProofNumber,
            }
          : {
              accountType: 'business',
              companyName: form.companyName,
              contactPerson: form.contactPerson,
              name: form.contactPerson,
              email: form.email,
              phone: form.phone,
              password: form.password,
              address: form.address,
              city: form.city,
              businessCategory: form.businessCategory,
              gstNumber: form.gstNumber,
            };

      const data = await register(payload);
      toast.success(data.message || 'Account created!');
      navigate(getRoleHomePath(data.user.role), { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed. Please check all fields.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4 sm:px-6 flex flex-col items-center justify-center">
      <div className="w-full max-w-2xl space-y-6">
        <div className="text-center">
          <Link to="/" className="inline-flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-orange-500 flex items-center justify-center shadow-md">
              <Truck className="w-5 h-5 text-white" />
            </div>
            <span className="text-xl font-extrabold text-slate-900">SwiftFleet</span>
          </Link>
          <h1 className="mt-4 text-2xl sm:text-3xl font-extrabold text-slate-900">
            Create your account
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Select your role to onboard onto the SwiftFleet delivery platform.
          </p>
        </div>

        {/* Role Selector */}
        <div className="grid grid-cols-2 gap-3 p-1.5 bg-slate-200/70 rounded-2xl">
          <button
            type="button"
            onClick={() => {
              setAccountType('partner');
              setError('');
            }}
            className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-bold transition-all ${
              accountType === 'partner'
                ? 'bg-white text-orange-600 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Bike className="w-4 h-4" />
            Delivery Partner
          </button>
          <button
            type="button"
            onClick={() => {
              setAccountType('business');
              setError('');
            }}
            className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-bold transition-all ${
              accountType === 'business'
                ? 'bg-white text-blue-600 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building2 className="w-4 h-4" />
            Business / Logistics
          </button>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
            {error}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-5"
        >
          {accountType === 'partner' ? (
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Full Name *
                </label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => updateField('name', e.target.value)}
                  placeholder="Arjun Nair"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Date of Birth (18+ required) *
                </label>
                <input
                  type="date"
                  required
                  value={form.dateOfBirth}
                  onChange={(e) => updateField('dateOfBirth', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
                />
              </div>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Company Name *
                </label>
                <input
                  required
                  value={form.companyName}
                  onChange={(e) => updateField('companyName', e.target.value)}
                  placeholder="FreshMart Express Hub"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Contact Person *
                </label>
                <input
                  required
                  value={form.contactPerson}
                  onChange={(e) => updateField('contactPerson', e.target.value)}
                  placeholder="Meera Krishnan"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
                />
              </div>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                Email Address *
              </label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => updateField('email', e.target.value)}
                placeholder="name@domain.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                Phone Number *
              </label>
              <input
                required
                value={form.phone}
                onChange={(e) => updateField('phone', e.target.value)}
                placeholder="+91-9845012345"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                {accountType === 'partner' ? 'Residential Address *' : 'Business Hub Address *'}
              </label>
              <input
                required
                value={form.address}
                onChange={(e) => updateField('address', e.target.value)}
                placeholder="12th Main Road, Indiranagar"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                City
              </label>
              <input
                value={form.city}
                onChange={(e) => updateField('city', e.target.value)}
                placeholder="Bengaluru"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
              />
            </div>
          </div>

          {accountType === 'partner' ? (
            <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Vehicle Type
                </label>
                <select
                  value={form.vehicleType}
                  onChange={(e) => updateField('vehicleType', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
                >
                  <option value="bike">Motorcycle / Bike</option>
                  <option value="scooter">Scooter</option>
                  <option value="ev_bike">Electric Two-Wheeler</option>
                  <option value="cycle">Bicycle</option>
                  <option value="van">Mini Van / Tempo</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Vehicle Registration Number
                </label>
                <input
                  value={form.vehicleNumber}
                  onChange={(e) => updateField('vehicleNumber', e.target.value)}
                  placeholder="KA03MN4821"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm uppercase focus:ring-2 focus:ring-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Identity Verification Type
                </label>
                <select
                  value={form.idProofType}
                  onChange={(e) => updateField('idProofType', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
                >
                  <option value="driving_license">Driving License</option>
                  <option value="aadhaar">Aadhaar ID</option>
                  <option value="pan">PAN Card</option>
                  <option value="passport">Passport</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  ID / License Number
                </label>
                <input
                  value={form.idProofNumber}
                  onChange={(e) => updateField('idProofNumber', e.target.value)}
                  placeholder="KA0320180045123"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm uppercase focus:ring-2 focus:ring-blue-600 focus:outline-none"
                />
              </div>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Business Category
                </label>
                <select
                  value={form.businessCategory}
                  onChange={(e) => updateField('businessCategory', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
                >
                  <option value="grocery">Grocery &amp; Supermarkets</option>
                  <option value="pharmacy">Pharmacy &amp; Healthcare</option>
                  <option value="food_beverage">Food &amp; Restaurants</option>
                  <option value="ecommerce">E-Commerce &amp; D2C</option>
                  <option value="retail">Retail Store</option>
                  <option value="documents">Documents &amp; Corporate</option>
                  <option value="logistics">Logistics &amp; Warehousing</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  GST / Tax ID (Optional)
                </label>
                <input
                  value={form.gstNumber}
                  onChange={(e) => updateField('gstNumber', e.target.value)}
                  placeholder="29AABCF1234M1Z5"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm uppercase focus:ring-2 focus:ring-blue-600 focus:outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
              Password (min. 8 characters) *
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={form.password}
              onChange={(e) => updateField('password', e.target.value)}
              placeholder="Create a strong password"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className={`w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-white font-semibold text-sm shadow-sm transition-colors disabled:opacity-60 ${
              accountType === 'partner'
                ? 'bg-orange-500 hover:bg-orange-600'
                : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {submitting
              ? 'Creating account...'
              : accountType === 'partner'
              ? 'Register as Delivery Partner'
              : 'Register Business Account'}
            {!submitting && <ArrowRight className="w-4 h-4" />}
          </button>

          <div className="flex items-start gap-2.5 text-xs text-slate-500 bg-slate-50 p-3 rounded-xl border border-slate-200/70">
            <ShieldAlert className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <span>
              Administrator accounts cannot be publicly registered and are provisioned exclusively
              through secure backend controls.
            </span>
          </div>
        </form>

        <p className="text-center text-sm text-slate-600">
          Already registered?{' '}
          <Link to="/login" className="font-semibold text-blue-600 hover:text-blue-700">
            Sign in here
          </Link>
        </p>
      </div>
    </div>
  );
}
