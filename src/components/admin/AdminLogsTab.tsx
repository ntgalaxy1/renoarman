import React from 'react';
import { Activity, RefreshCw } from 'lucide-react';
import { AdminLogRecord, Language } from '../../types/store';

interface AdminLogsTabProps {
  lang: Language;
  logs: AdminLogRecord[];
  entityFilter: string;
  isLoading: boolean;
  onEntityFilterChange: (entity: string) => void;
  onRefresh: () => void;
}

export const AdminLogsTab: React.FC<AdminLogsTabProps> = ({
  lang,
  logs,
  entityFilter,
  isLoading,
  onEntityFilterChange,
  onRefresh,
}) => {
  const entities = [
    { id: 'all', label: { fa: 'همه رویدادها', tr: 'Tümü', en: 'All Events' } },
    { id: 'admin', label: { fa: 'امنیت و ورود مدیر', tr: 'Yönetici & Güvenlik', en: 'Admin & Auth' } },
    { id: 'part', label: { fa: 'قطعات و قیمت‌گذاری', tr: 'Parça & Fiyat', en: 'Parts & Pricing' } },
    { id: 'category', label: { fa: 'دسته‌بندی‌ها', tr: 'Kategoriler', en: 'Categories' } },
    { id: 'order', label: { fa: 'سفارش‌ها و ارسال', tr: 'Siparişler', en: 'Orders' } },
    { id: 'payment', label: { fa: 'پرداخت‌ها', tr: 'Ödemeler', en: 'Payments' } },
    { id: 'user', label: { fa: 'کاربران', tr: 'Kullanıcılar', en: 'Users' } },
  ];

  return (
    <section data-testid="admin-logs-tab" className="space-y-4 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#111622] border border-slate-800 rounded-2xl p-4 min-w-0">
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
          {entities.map((ent) => (
            <button
              key={ent.id}
              type="button"
              onClick={() => onEntityFilterChange(ent.id)}
              className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                entityFilter === ent.id
                  ? 'btn-3d-amber'
                  : 'bg-[#090C12] border border-slate-800 text-slate-300'
              }`}
            >
              {ent.label[lang]}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl btn-3d-dark text-xs font-bold cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#F7C300] ${isLoading ? 'animate-spin' : ''}`} />
          <span>{lang === 'fa' ? 'بروزرسانی گزارش' : 'Refresh Logs'}</span>
        </button>
      </div>

      {logs.length === 0 ? (
        <div className="rounded-2xl bg-[#111622] border border-slate-800 p-8 text-center text-xs text-slate-400">
          {lang === 'fa' ? 'هنوز رویدادی ثبت نشده است.' : 'No admin activity logs yet.'}
        </div>
      ) : (
        <div className="space-y-2 min-w-0">
          {logs.map((log) => (
            <div
              key={log.id}
              className="rounded-xl bg-[#111622] border border-slate-800 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs min-w-0"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <Activity className="w-4 h-4 text-[#F7C300] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span dir="ltr" className="px-1.5 py-0.5 rounded bg-slate-800 text-[#F7C300] font-mono text-[10px] font-bold">
                      {log.action}
                    </span>
                    <span dir="ltr" className="text-[11px] font-mono text-slate-400">
                      {log.adminEmail}
                    </span>
                  </div>
                  <p className="text-slate-200 mt-1 break-words">{log.summary}</p>
                </div>
              </div>
              <div dir="ltr" className="text-[11px] font-mono text-slate-400 shrink-0">
                {log.createdAt ? new Date(log.createdAt).toLocaleString(lang === 'fa' ? 'fa-IR' : 'en-GB') : ''}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
