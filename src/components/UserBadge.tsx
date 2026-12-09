import React from 'react';
import { useAuth } from './AuthContext';
import { Shield, User, LogOut } from 'lucide-react';

export const UserBadge: React.FC = () => {
  const { user, userProfile, logout } = useAuth();

  if (!user || !userProfile) return null;

  return (
    <div className="flex items-center gap-3 bg-neutral-100 border border-neutral-200 px-3 py-1.5 rounded-full text-xs">
      <div className="w-6 h-6 bg-emerald-800 text-white rounded-full flex items-center justify-center font-bold">
        {userProfile?.displayName?.[0]?.toUpperCase() || user.email?.[0]?.toUpperCase() || 'U'}
      </div>
      <div className="hidden sm:block text-left">
        <p className="font-semibold text-neutral-800 leading-none">{userProfile?.displayName || user.email}</p>
        <p className="text-[10px] text-emerald-700 capitalize font-medium mt-0.5 flex items-center gap-1">
          <Shield className="w-2.5 h-2.5" /> {userProfile?.role || 'user'}
        </p>
      </div>
      <button
        type="button"
        onClick={() => logout()}
        className="text-neutral-500 hover:text-red-600 transition-colors ml-1 p-1"
        title="Sign Out"
      >
        <LogOut className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
